"""Task 3 Passage Reranker: Cross-encoder training, held-out validation, controlled ablation, and frozen public eval."""

from __future__ import annotations

import json
import random
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np
import torch
import torch.nn as nn
from transformers import AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.config import LOGS_DIR, MODELS_DIR, TASK2_DIR, TASK3_DIR
from src.search import PASSAGE_OVERLAP_THRESHOLD, score_retrieval_results

BACKBONE_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
MAX_LEN = 224
SEED = 42


def set_seed(seed: int = SEED) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def load_checked_pairs() -> List[Dict[str, Any]]:
    path = TASK3_DIR / "checked_pairs.jsonl"
    return [json.loads(l) for l in open(path, encoding="utf-8")]


def compute_val_mrr_at_5(rows: List[Dict[str, Any]], scores: List[float]) -> Dict[str, Any]:
    """Compute MRR@5 and Recall@5 averaged across held-out validation questions."""
    by_q: Dict[str, List[Tuple[float, int]]] = {}
    for r, sc in zip(rows, scores):
        by_q.setdefault(r["question_id"], []).append((sc, int(r["label"])))

    mrrs = []
    recalls = []
    per_q = {}
    for qid, items in sorted(by_q.items()):
        items.sort(key=lambda x: -x[0])
        top5 = items[:5]
        total_pos = sum(lbl for _, lbl in items)
        hits_top5 = sum(lbl for _, lbl in top5)
        first_rank = next((idx for idx, (_, lbl) in enumerate(top5, start=1) if lbl == 1), None)
        mrr = (1.0 / first_rank) if first_rank is not None else 0.0
        rec = (hits_top5 / total_pos) if total_pos > 0 else 0.0
        mrrs.append(mrr)
        recalls.append(rec)
        per_q[qid] = {"mrr_at_5": round(mrr, 4), "recall_at_5": round(rec, 4)}

    return {
        "val_mrr_at_5": round(sum(mrrs) / max(len(mrrs), 1), 4),
        "val_recall_at_5": round(sum(recalls) / max(len(recalls), 1), 4),
        "per_question": per_q,
    }


@torch.no_grad()
def score_pairs(model, tokenizer, pairs: List[Tuple[str, str]], batch_size: int = 16) -> List[float]:
    model.eval()
    scores: List[float] = []
    for i in range(0, len(pairs), batch_size):
        batch = pairs[i : i + batch_size]
        enc = tokenizer(
            [q for q, _ in batch],
            [p for _, p in batch],
            padding=True,
            truncation=True,
            max_length=MAX_LEN,
            return_tensors="pt",
        )
        logits = model(**enc).logits.squeeze(-1)
        scores.extend(logits.tolist())
    return scores


def train_reranker_config(
    train_rows: List[Dict[str, Any]],
    objective: str,  # "pairwise_margin" | "pointwise_bce"
    epochs: int = 4,
    lr: float = 4e-5,
    val_rows: List[Dict[str, Any]] | None = None,
    save_dir: Path | None = None,
) -> Dict[str, Any]:
    """Train one reranker configuration (fixing architecture, seed, lr, epochs; changing only objective)."""
    set_seed(SEED)
    tokenizer = AutoTokenizer.from_pretrained(BACKBONE_MODEL)
    model = AutoModelForSequenceClassification.from_pretrained(BACKBONE_MODEL, num_labels=1)

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    bce_loss = nn.BCEWithLogitsLoss()
    margin_loss = nn.MarginRankingLoss(margin=1.0)

    # Group train rows by question_id for pairwise sampling
    by_q: Dict[str, Dict[str, List[Dict[str, Any]]]] = {}
    for r in train_rows:
        grp = by_q.setdefault(r["question_id"], {"pos": [], "neg": []})
        if r["label"] == 1:
            grp["pos"].append(r)
        else:
            grp["neg"].append(r)

    pairwise_triples = []
    for qid, grp in by_q.items():
        for pos in grp["pos"]:
            for neg in grp["neg"]:
                pairwise_triples.append((pos["question"], pos["exact_passage"], neg["exact_passage"]))

    epoch_logs = []
    t0 = time.perf_counter()

    for ep in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        steps = 0

        if objective == "pairwise_margin":
            random.shuffle(pairwise_triples)
            bs = 8
            for i in range(0, len(pairwise_triples), bs):
                batch = pairwise_triples[i : i + bs]
                enc_pos = tokenizer(
                    [b[0] for b in batch],
                    [b[1] for b in batch],
                    padding=True,
                    truncation=True,
                    max_length=MAX_LEN,
                    return_tensors="pt",
                )
                enc_neg = tokenizer(
                    [b[0] for b in batch],
                    [b[2] for b in batch],
                    padding=True,
                    truncation=True,
                    max_length=MAX_LEN,
                    return_tensors="pt",
                )
                s_pos = model(**enc_pos).logits.squeeze(-1)
                s_neg = model(**enc_neg).logits.squeeze(-1)
                y = torch.ones_like(s_pos)
                loss = margin_loss(s_pos, s_neg, y)
                optimizer.zero_grad()
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                optimizer.step()
                total_loss += float(loss.item())
                steps += 1
        elif objective == "pointwise_bce":
            shuffled = list(train_rows)
            random.shuffle(shuffled)
            bs = 8
            for i in range(0, len(shuffled), bs):
                batch = shuffled[i : i + bs]
                enc = tokenizer(
                    [r["question"] for r in batch],
                    [r["exact_passage"] for r in batch],
                    padding=True,
                    truncation=True,
                    max_length=MAX_LEN,
                    return_tensors="pt",
                )
                logits = model(**enc).logits.squeeze(-1)
                labels = torch.tensor([float(r["label"]) for r in batch], dtype=torch.float32)
                loss = bce_loss(logits, labels)
                optimizer.zero_grad()
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                optimizer.step()
                total_loss += float(loss.item())
                steps += 1
        else:
            raise ValueError(f"Unknown objective: {objective}")

        log_entry: Dict[str, Any] = {
            "epoch": ep,
            "avg_loss": round(total_loss / max(steps, 1), 4),
        }
        if val_rows is not None:
            v_scores = score_pairs(model, tokenizer, [(r["question"], r["exact_passage"]) for r in val_rows])
            v_metrics = compute_val_mrr_at_5(val_rows, v_scores)
            log_entry.update(v_metrics)
        epoch_logs.append(log_entry)

    if save_dir is not None:
        save_dir.mkdir(parents=True, exist_ok=True)
        model.save_pretrained(save_dir)
        tokenizer.save_pretrained(save_dir)

    return {
        "objective": objective,
        "backbone": BACKBONE_MODEL,
        "epochs": epochs,
        "lr": lr,
        "train_seconds": round(time.perf_counter() - t0, 2),
        "epoch_logs": epoch_logs,
        "model": model,
        "tokenizer": tokenizer,
    }


def evaluate_frozen_rerankers_on_public(
    preferred_config: str,
    model_dirs: Dict[str, Path],
) -> Dict[str, Any]:
    """Score the exact same Hybrid top-20 candidate pools with both frozen rerankers on Q01-Q10."""
    pools = json.loads((TASK2_DIR / "hybrid_top20_pools.json").read_text(encoding="utf-8"))
    refs_raw = [json.loads(l) for l in open(ROOT / "Data" / "evaluation" / "retrieval_reference_passages.jsonl", encoding="utf-8")]
    ref_map = {r["query_id"]: r["relevant_passages"] for r in refs_raw}

    # Load frozen models
    loaded = {}
    for cfg_name, mdir in model_dirs.items():
        tok = AutoTokenizer.from_pretrained(mdir)
        mdl = AutoModelForSequenceClassification.from_pretrained(mdir)
        loaded[cfg_name] = (mdl, tok)

    per_query = []
    agg = {
        "hybrid": {"p_rec": [], "p_mrr": [], "d_rec": [], "d_mrr": []},
        "pairwise_margin": {"p_rec": [], "p_mrr": [], "d_rec": [], "d_mrr": []},
        "pointwise_bce": {"p_rec": [], "p_mrr": [], "d_rec": [], "d_mrr": []},
    }

    for qid in sorted(pools.keys()):
        pool = pools[qid]
        q_text = pool["question"]
        cands = pool["candidates"][:20]
        refs = ref_map[qid]

        hy_score = score_retrieval_results(cands, refs, k=5)
        agg["hybrid"]["p_rec"].append(hy_score["passage_recall_at_k"])
        agg["hybrid"]["p_mrr"].append(hy_score["passage_mrr_at_k"])
        agg["hybrid"]["d_rec"].append(hy_score["doc_recall_at_k"])
        agg["hybrid"]["d_mrr"].append(hy_score["doc_mrr_at_k"])

        q_entry: Dict[str, Any] = {
            "query_id": qid,
            "question": q_text,
            "pool_size": len(cands),
            "hybrid": hy_score,
            "hybrid_top5": [
                {"chunk_id": c["chunk_id"], "document_id": c["document_id"], "score": round(c["score"], 4)}
                for c in cands[:5]
            ],
        }

        pairs = [(q_text, c["text"]) for c in cands]
        for cfg_name, (mdl, tok) in loaded.items():
            r_scores = score_pairs(mdl, tok, pairs)
            reranked = []
            for c, rs in zip(cands, r_scores):
                item = dict(c)
                item["rerank_score"] = float(rs)
                reranked.append(item)
            reranked.sort(key=lambda x: -x["rerank_score"])
            for rank, item in enumerate(reranked, start=1):
                item["rank"] = rank

            sc = score_retrieval_results(reranked, refs, k=5)
            agg[cfg_name]["p_rec"].append(sc["passage_recall_at_k"])
            agg[cfg_name]["p_mrr"].append(sc["passage_mrr_at_k"])
            agg[cfg_name]["d_rec"].append(sc["doc_recall_at_k"])
            agg[cfg_name]["d_mrr"].append(sc["doc_mrr_at_k"])

            q_entry[cfg_name] = sc
            q_entry[f"{cfg_name}_top5"] = [
                {
                    "chunk_id": c["chunk_id"],
                    "document_id": c["document_id"],
                    "rerank_score": round(c["rerank_score"], 4),
                    "orig_hybrid_rank": c.get("rank"),
                }
                for c in reranked[:5]
            ]

        per_query.append(q_entry)

    averages = {}
    for m, vals in agg.items():
        n = len(vals["p_rec"])
        averages[m] = {
            "passage_recall_at_5": round(sum(vals["p_rec"]) / n, 4),
            "passage_mrr_at_5": round(sum(vals["p_mrr"]) / n, 4),
            "doc_recall_at_5": round(sum(vals["d_rec"]) / n, 4),
            "doc_mrr_at_5": round(sum(vals["d_mrr"]) / n, 4),
        }

    return {
        "preferred_config_from_validation": preferred_config,
        "matching_rule": f"Same document_id & text_sha256 with >= {PASSAGE_OVERLAP_THRESHOLD:.0%} reference span overlap (plus deduplicated document-level top-5).",
        "averages_10_queries": averages,
        "per_query": per_query,
    }


def main() -> None:
    all_rows = load_checked_pairs()
    train_rows = [r for r in all_rows if r["split"] == "train"]
    val_rows = [r for r in all_rows if r["split"] == "val"]

    # Step 1: Validation comparison across controlled ablation (pairwise_margin vs pointwise_bce)
    print("Running validation ablation (train=50 rows / 10 questions, val=20 rows / 4 held-out families)...", flush=True)
    val_pw = train_reranker_config(train_rows, objective="pairwise_margin", epochs=4, lr=4e-5, val_rows=val_rows)
    val_pt = train_reranker_config(train_rows, objective="pointwise_bce", epochs=4, lr=4e-5, val_rows=val_rows)

    # Choose best epoch and preferred ablation strictly by held-out validation MRR@5
    best_pw_ep = max(val_pw["epoch_logs"], key=lambda x: x["val_mrr_at_5"])
    best_pt_ep = max(val_pt["epoch_logs"], key=lambda x: x["val_mrr_at_5"])

    if best_pw_ep["val_mrr_at_5"] >= best_pt_ep["val_mrr_at_5"]:
        preferred = "pairwise_margin"
        chosen_epochs = best_pw_ep["epoch"]
    else:
        preferred = "pointwise_bce"
        chosen_epochs = best_pt_ep["epoch"]

    print(
        f"Validation best -> pairwise_margin: MRR@5={best_pw_ep['val_mrr_at_5']} (ep {best_pw_ep['epoch']}), "
        f"pointwise_bce: MRR@5={best_pt_ep['val_mrr_at_5']} (ep {best_pt_ep['epoch']}). "
        f"Selected: {preferred} (epochs={chosen_epochs})."
    )

    # Step 2: Retrain BOTH configurations on all 70 checked training pairs with validation-selected epochs & freeze
    pw_dir = MODELS_DIR / "reranker_pairwise"
    pt_dir = MODELS_DIR / "reranker_pointwise"
    final_pw = train_reranker_config(all_rows, objective="pairwise_margin", epochs=chosen_epochs, lr=4e-5, save_dir=pw_dir)
    final_pt = train_reranker_config(all_rows, objective="pointwise_bce", epochs=chosen_epochs, lr=4e-5, save_dir=pt_dir)

    # Step 3: Evaluate both frozen models on the exact same Hybrid top-20 candidate pools for Q01-Q10
    public_eval = evaluate_frozen_rerankers_on_public(
        preferred_config=preferred,
        model_dirs={"pairwise_margin": pw_dir, "pointwise_bce": pt_dir},
    )

    results = {
        "ablation_description": "Single controlled change: training objective (Pairwise MarginRankingLoss vs Pointwise BCEWithLogitsLoss) holding backbone (sentence-transformers/all-MiniLM-L6-v2), lr (4e-5), seed (42), max_len (224), and dataset identical.",
        "reference_method": "Burges et al. (2005) RankNet / Pairwise Margin Ranking vs Pointwise Cross-Entropy for Neural Passage Reranking (Nogueira & Cho, 2019).",
        "validation_selection": {
            "pairwise_margin_logs": val_pw["epoch_logs"],
            "pointwise_bce_logs": val_pt["epoch_logs"],
            "best_pairwise_val_mrr_at_5": best_pw_ep["val_mrr_at_5"],
            "best_pointwise_val_mrr_at_5": best_pt_ep["val_mrr_at_5"],
            "preferred_configuration": preferred,
            "chosen_epochs": chosen_epochs,
        },
        "retrain_full_70_logs": {
            "pairwise_margin": {"train_seconds": final_pw["train_seconds"], "epoch_logs": final_pw["epoch_logs"], "checkpoint_dir": str(pw_dir.relative_to(ROOT))},
            "pointwise_bce": {"train_seconds": final_pt["train_seconds"], "epoch_logs": final_pt["epoch_logs"], "checkpoint_dir": str(pt_dir.relative_to(ROOT))},
        },
        "public_eval_10_queries": public_eval,
    }

    (TASK3_DIR / "task3_results.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    (LOGS_DIR / "reranker_training.log").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Public 10-query reranker comparison:")
    print(json.dumps(public_eval["averages_10_queries"], indent=2))


if __name__ == "__main__":
    main()
