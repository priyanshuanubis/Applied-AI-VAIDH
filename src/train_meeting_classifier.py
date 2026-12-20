"""Task 4 Part 2: Contextual 12-role semantic span classifier for legal meetings."""

from __future__ import annotations

import json
import random
import re
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.config import LOGS_DIR, MEETINGS_DIR, MODELS_DIR, TASK4_DIR, resolve_pack_path

BASE_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
MAX_LENGTH = 96
SEED = 42


def set_seed(seed: int = SEED) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def load_label_schema() -> Tuple[List[str], Dict[str, int], Dict[int, str]]:
    schema = json.loads((MEETINGS_DIR / "label_schema.json").read_text(encoding="utf-8"))
    labels = [item["name"] for item in sorted(schema["labels"], key=lambda x: x["id"])]
    name_to_id = {item["name"]: item["id"] for item in schema["labels"]}
    id_to_name = {item["id"]: item["name"] for item in schema["labels"]}
    return labels, name_to_id, id_to_name


def parse_transcript_turns(transcript_text: str) -> List[Dict[str, Any]]:
    """Parse numbered turns [M01] Speaker: ... with exact character spans from a meeting .txt file."""
    turn_pat = re.compile(r"^\[(M\d+)\]\s+([^:]+):\s*", re.MULTILINE)
    matches = list(turn_pat.finditer(transcript_text))
    turns: List[Dict[str, Any]] = []
    for idx, m in enumerate(matches):
        t_start = m.start()
        body_start = m.end()
        t_end = matches[idx + 1].start() if idx + 1 < len(matches) else len(transcript_text)
        turns.append(
            {
                "turn_id": m.group(1),
                "speaker": m.group(2).strip(),
                "start": t_start,
                "body_start": body_start,
                "end": t_end,
                "full_turn": transcript_text[t_start:t_end].strip(),
                "body": transcript_text[body_start:t_end].strip(),
            }
        )
    return turns


def build_span_context(
    transcript_text: str,
    turns: List[Dict[str, Any]],
    span: Dict[str, Any],
) -> Tuple[str, str]:
    """Construct (target_span_input, surrounding_meeting_context) using only transcript text & span boundaries."""
    s_start = int(span["offset_start"])
    s_end = int(span["offset_end"])
    span_text = transcript_text[s_start:s_end]
    speaker = span["speaker"]

    # Locate enclosing turn by offset
    t_idx = None
    for idx, t in enumerate(turns):
        if t["start"] <= s_start <= t["end"]:
            t_idx = idx
            break

    if t_idx is not None:
        curr = turns[t_idx]
        before_in_turn = transcript_text[curr["body_start"] : s_start].strip()
        after_in_turn = transcript_text[s_end : curr["end"]].strip()
        prev_turn = turns[t_idx - 1]["full_turn"][:220] if t_idx > 0 else "START_OF_MEETING"
        next_turn = turns[t_idx + 1]["full_turn"][:220] if t_idx + 1 < len(turns) else "END_OF_MEETING"
    else:
        before_in_turn = transcript_text[max(0, s_start - 150) : s_start].strip()
        after_in_turn = transcript_text[s_end : min(len(transcript_text), s_end + 150)].strip()
        prev_turn = ""
        next_turn = ""

    text_a = f"{speaker}: {span_text}"
    text_b = (
        f"Prev: {prev_turn[:100]} | Before: {before_in_turn[-80:]} | "
        f"After: {after_in_turn[:80]} | Next: {next_turn[:100]}"
    )
    return text_a, text_b


def load_meeting_examples(split_name: str, name_to_id: Dict[str, int]) -> List[Dict[str, Any]]:
    """Load split JSONL and resolve full transcript context from each row's source_file."""
    jsonl_path = MEETINGS_DIR / f"{split_name}.jsonl"
    examples: List[Dict[str, Any]] = []
    with open(jsonl_path, encoding="utf-8") as f:
        for line in f:
            row = json.loads(line)
            src_path = resolve_pack_path(row["source_file"])
            transcript = src_path.read_text(encoding="utf-8")
            turns = parse_transcript_turns(transcript)
            for sp in row["spans"]:
                # Verify boundary invariant without exposing gold label to features
                assert transcript[sp["offset_start"] : sp["offset_end"]] == sp["text"], (
                    f"Span text mismatch in {row['meeting_id']} {sp['span_id']}"
                )
                text_a, text_b = build_span_context(transcript, turns, sp)
                examples.append(
                    {
                        "meeting_id": row["meeting_id"],
                        "source_file": row["source_file"],
                        "span_id": sp["span_id"],
                        "turn_id": sp["turn_id"],
                        "speaker": sp["speaker"],
                        "offset_start": sp["offset_start"],
                        "offset_end": sp["offset_end"],
                        "text": sp["text"],
                        "text_a": text_a,
                        "text_b": text_b,
                        "label_name": sp["label"],
                        "label_id": name_to_id[sp["label"]],
                    }
                )
    return examples


class MeetingSpanDataset(Dataset):
    def __init__(self, examples: List[Dict[str, Any]], tokenizer, max_length: int = MAX_LENGTH):
        self.examples = examples
        self.encodings = tokenizer(
            [e["text_a"] for e in examples],
            [e["text_b"] for e in examples],
            padding=False,
            truncation=True,
            max_length=max_length,
        )
        self.labels = [e["label_id"] for e in examples]

    def __len__(self) -> int:
        return len(self.examples)

    def __getitem__(self, idx: int) -> Dict[str, Any]:
        return {
            "input_ids": self.encodings["input_ids"][idx],
            "attention_mask": self.encodings["attention_mask"][idx],
            "labels": self.labels[idx],
        }


def make_collate_fn(pad_token_id: int):
    def collate_fn(batch: List[Dict[str, Any]]) -> Dict[str, torch.Tensor]:
        max_len = max(len(x["input_ids"]) for x in batch)
        input_ids = []
        attention_mask = []
        labels = []
        for x in batch:
            pad_len = max_len - len(x["input_ids"])
            input_ids.append(x["input_ids"] + [pad_token_id] * pad_len)
            attention_mask.append(x["attention_mask"] + [0] * pad_len)
            labels.append(x["labels"])
        return {
            "input_ids": torch.tensor(input_ids, dtype=torch.long),
            "attention_mask": torch.tensor(attention_mask, dtype=torch.long),
            "labels": torch.tensor(labels, dtype=torch.long),
        }

    return collate_fn


def compute_12class_metrics(
    y_true: List[int],
    y_pred: List[int],
    label_names: List[str],
) -> Dict[str, Any]:
    """Compute fixed-order 12-class macro-F1 and per-class precision/recall/F1/counts (0 for undefined)."""
    per_class = []
    f1s = []
    for cid, cname in enumerate(label_names):
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == cid and p == cid)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != cid and p == cid)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == cid and p != cid)
        support = sum(1 for t in y_true if t == cid)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * tp / (2 * tp + fp + fn)) if (2 * tp + fp + fn) > 0 else 0.0
        f1s.append(f1)
        per_class.append(
            {
                "id": cid,
                "label": cname,
                "support": support,
                "tp": tp,
                "fp": fp,
                "fn": fn,
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1": round(f1, 4),
            }
        )
    macro_f1 = sum(f1s) / len(label_names)
    acc = sum(1 for t, p in zip(y_true, y_pred) if t == p) / max(len(y_true), 1)
    return {
        "macro_f1": round(macro_f1, 4),
        "accuracy": round(acc, 4),
        "total_spans": len(y_true),
        "per_class": per_class,
    }


@torch.no_grad()
def predict_model(model, loader: DataLoader) -> Tuple[List[int], List[List[float]]]:
    model.eval()
    preds: List[int] = []
    probs_all: List[List[float]] = []
    for batch in loader:
        logits = model(input_ids=batch["input_ids"], attention_mask=batch["attention_mask"]).logits
        probs = torch.softmax(logits, dim=-1)
        preds.extend(torch.argmax(logits, dim=-1).tolist())
        probs_all.extend(probs.tolist())
    return preds, probs_all


def train_and_evaluate(epochs: int = 5, lr: float = 1e-4, batch_size: int = 64) -> Dict[str, Any]:
    """Evaluate initial 12-label head, fine-tune on train, select best checkpoint on dev, and score public_eval."""
    torch.set_num_threads(6)
    set_seed(SEED)
    label_names, name_to_id, id_to_name = load_label_schema()

    train_ex = load_meeting_examples("train", name_to_id)
    dev_ex = load_meeting_examples("dev", name_to_id)
    eval_ex = load_meeting_examples("public_eval", name_to_id)

    # Assert Client A is in public_eval and NOT in train/dev
    assert all(e["meeting_id"] != "matter-a-meeting" for e in train_ex + dev_ex)

    tokenizer = AutoTokenizer.from_pretrained(BASE_MODEL_NAME)
    train_ds = MeetingSpanDataset(train_ex, tokenizer)
    dev_ds = MeetingSpanDataset(dev_ex, tokenizer)
    eval_ds = MeetingSpanDataset(eval_ex, tokenizer)

    collate_fn = make_collate_fn(tokenizer.pad_token_id or 0)
    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, collate_fn=collate_fn)
    dev_loader = DataLoader(dev_ds, batch_size=64, shuffle=False, collate_fn=collate_fn)
    eval_loader = DataLoader(eval_ds, batch_size=64, shuffle=False, collate_fn=collate_fn)

    # 1. Initial baseline model (pretrained backbone + freshly initialized 12-label head)
    set_seed(SEED)
    model = AutoModelForSequenceClassification.from_pretrained(
        BASE_MODEL_NAME,
        num_labels=len(label_names),
        id2label=id_to_name,
        label2id=name_to_id,
    )
    init_preds, _ = predict_model(model, eval_loader)
    init_metrics = compute_12class_metrics([e["label_id"] for e in eval_ex], init_preds, label_names)
    print(f"Initial baseline public_eval macro-F1: {init_metrics['macro_f1']:.4f}", flush=True)

    # Fine-tune upper transformer layers (layers 4-5) + pooler + 12-label classification head
    for name, param in model.named_parameters():
        if any(f"encoder.layer.{i}." in name for i in (0, 1, 2, 3)) or "embeddings." in name:
            param.requires_grad = False

    # Class-balanced loss weights (mild sqrt inverse-frequency weighting to boost rare roles like RISK/SCHEDULED_EVENT)
    counts = np.bincount([e["label_id"] for e in train_ex], minlength=len(label_names)).astype(np.float32)
    weights = np.sqrt(counts.sum() / np.maximum(counts, 1.0))
    weights = weights / weights.mean()
    loss_fn = nn.CrossEntropyLoss(weight=torch.tensor(weights, dtype=torch.float32))

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    total_steps = len(train_loader) * epochs
    scheduler = get_linear_schedule_with_warmup(optimizer, num_warmup_steps=int(0.1 * total_steps), num_training_steps=total_steps)

    save_dir = MODELS_DIR / "meeting_classifier"
    save_dir.mkdir(parents=True, exist_ok=True)

    best_dev_f1 = -1.0
    best_epoch = 0
    history = []
    dev_true = [e["label_id"] for e in dev_ex]

    t0 = time.perf_counter()
    for ep in range(1, epochs + 1):
        model.train()
        ep_loss = 0.0
        for batch in train_loader:
            optimizer.zero_grad()
            logits = model(input_ids=batch["input_ids"], attention_mask=batch["attention_mask"]).logits
            loss = loss_fn(logits, batch["labels"])
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            ep_loss += float(loss.item()) * len(batch["labels"])

        avg_loss = ep_loss / len(train_ex)
        dev_preds, _ = predict_model(model, dev_loader)
        dev_metrics = compute_12class_metrics(dev_true, dev_preds, label_names)
        history.append(
            {
                "epoch": ep,
                "train_loss": round(avg_loss, 4),
                "dev_macro_f1": dev_metrics["macro_f1"],
                "dev_accuracy": dev_metrics["accuracy"],
            }
        )
        print(f"Epoch {ep}/{epochs} | train_loss={avg_loss:.4f} | dev_macro_f1={dev_metrics['macro_f1']:.4f}", flush=True)
        if dev_metrics["macro_f1"] > best_dev_f1:
            best_dev_f1 = dev_metrics["macro_f1"]
            best_epoch = ep
            model.save_pretrained(save_dir)
            tokenizer.save_pretrained(save_dir)

    train_seconds = round(time.perf_counter() - t0, 2)

    # 2. Reload best dev-selected checkpoint and evaluate on public_eval
    best_model = AutoModelForSequenceClassification.from_pretrained(save_dir)
    ft_preds, ft_probs = predict_model(best_model, eval_loader)
    eval_true = [e["label_id"] for e in eval_ex]
    ft_metrics = compute_12class_metrics(eval_true, ft_preds, label_names)
    print(f"Fine-tuned (best epoch {best_epoch}) public_eval macro-F1: {ft_metrics['macro_f1']:.4f}")

    # Save detailed per-span predictions for public_eval
    pred_rows = []
    for ex, p_init, p_ft, pr_ft in zip(eval_ex, init_preds, ft_preds, ft_probs):
        pred_rows.append(
            {
                "meeting_id": ex["meeting_id"],
                "source_file": ex["source_file"],
                "span_id": ex["span_id"],
                "turn_id": ex["turn_id"],
                "speaker": ex["speaker"],
                "offset_start": ex["offset_start"],
                "offset_end": ex["offset_end"],
                "text": ex["text"],
                "gold_label": ex["label_name"],
                "initial_pred_label": id_to_name[p_init],
                "finetuned_pred_label": id_to_name[p_ft],
                "finetuned_confidence": round(max(pr_ft), 4),
            }
        )

    summary = {
        "base_model": BASE_MODEL_NAME,
        "max_length": MAX_LENGTH,
        "seed": SEED,
        "epochs": epochs,
        "lr": lr,
        "batch_size": batch_size,
        "best_dev_epoch": best_epoch,
        "best_dev_macro_f1": best_dev_f1,
        "train_seconds": train_seconds,
        "splits": {
            "train_meetings": 80,
            "train_spans": len(train_ex),
            "dev_meetings": 10,
            "dev_spans": len(dev_ex),
            "public_eval_meetings": 10,
            "public_eval_spans": len(eval_ex),
        },
        "initial_explanation": (
            f"Pretrained {BASE_MODEL_NAME} encoder with a newly initialized 12-label linear classification head (seed={SEED}). "
            "Uses the exact same span+context input formatting and label mapping as the fine-tuned model."
        ),
        "history": history,
        "initial_public_eval": init_metrics,
        "finetuned_public_eval": ft_metrics,
    }

    (TASK4_DIR / "meeting_eval_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (TASK4_DIR / "meeting_eval_predictions.json").write_text(
        json.dumps(pred_rows, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    (LOGS_DIR / "meeting_training.log").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


if __name__ == "__main__":
    train_and_evaluate()
