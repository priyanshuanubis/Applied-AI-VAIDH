"""Run Task 2 pipeline: build Sparse/Dense/Hybrid indexes, evaluate Q01-Q10, run GraphRAG off vs on, and save pools."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.config import EVAL_DIR, LOGS_DIR, TASK2_DIR
from src.graphrag import GRAPH_EVAL_QUERY_IDS, LegalKnowledgeGraph
from src.qa import generate_cited_answer
from src.search import (
    PASSAGE_OVERLAP_THRESHOLD,
    LegalSearchEngine,
    derive_question_from_petition,
    score_retrieval_results,
)


def main() -> None:
    t_start = time.perf_counter()
    engine = LegalSearchEngine(build_dense_if_missing=True)
    coverage = engine.coverage_stats()

    queries = [json.loads(l) for l in open(EVAL_DIR / "retrieval_queries.jsonl", encoding="utf-8")]
    refs_raw = [json.loads(l) for l in open(EVAL_DIR / "retrieval_reference_passages.jsonl", encoding="utf-8")]
    ref_map = {r["query_id"]: r["relevant_passages"] for r in refs_raw}

    # Derive Q10 question dynamically from petition.pdf and keep it fixed across all methods
    q10_info = derive_question_from_petition("data/matters/matter-a/petition.pdf")

    per_query_eval = []
    hybrid_pools = {}
    method_totals = {
        m: {"p_recall": [], "p_mrr": [], "d_recall": [], "d_mrr": []}
        for m in ("sparse", "dense", "hybrid")
    }

    for q in queries:
        qid = q["query_id"]
        q_text = q10_info["derived_question"] if q["input_type"] == "petition" else q["question"]
        court = q.get("court")
        date_to = q.get("decision_date_to")
        doc_type = q.get("document_type")
        refs = ref_map[qid]

        sp_res = engine.search_sparse(q_text, top_k=20, court=court, decision_date_to=date_to, document_type=doc_type)
        de_res = engine.search_dense(q_text, top_k=20, court=court, decision_date_to=date_to, document_type=doc_type)
        hy_res = engine.search_hybrid(q_text, top_k=20, court=court, decision_date_to=date_to, document_type=doc_type)

        hybrid_pools[qid] = {
            "query_id": qid,
            "question": q_text,
            "input_type": q["input_type"],
            "court": court,
            "decision_date_to": date_to,
            "document_type": doc_type,
            "candidates": hy_res,
        }

        sp_score = score_retrieval_results(sp_res, refs, k=5)
        de_score = score_retrieval_results(de_res, refs, k=5)
        hy_score = score_retrieval_results(hy_res, refs, k=5)

        for m, sc in (("sparse", sp_score), ("dense", de_score), ("hybrid", hy_score)):
            method_totals[m]["p_recall"].append(sc["passage_recall_at_k"])
            method_totals[m]["p_mrr"].append(sc["passage_mrr_at_k"])
            method_totals[m]["d_recall"].append(sc["doc_recall_at_k"])
            method_totals[m]["d_mrr"].append(sc["doc_mrr_at_k"])

        ans = generate_cited_answer(q_text, hy_res[:5], max_sentences=5)

        per_query_eval.append(
            {
                "query_id": qid,
                "question": q_text,
                "filters": {"court": court, "decision_date_to": date_to, "document_type": doc_type},
                "sparse_top1_doc": sp_res[0]["document_id"] if sp_res else None,
                "dense_top1_doc": de_res[0]["document_id"] if de_res else None,
                "hybrid_top1_doc": hy_res[0]["document_id"] if hy_res else None,
                "sparse": sp_score,
                "dense": de_score,
                "hybrid": hy_score,
                "hybrid_cited_answer": ans,
            }
        )

    averages = {}
    for m, vals in method_totals.items():
        n = len(vals["p_recall"])
        averages[m] = {
            "passage_recall_at_5": sum(vals["p_recall"]) / n,
            "passage_mrr_at_5": sum(vals["p_mrr"]) / n,
            "doc_recall_at_5": sum(vals["d_recall"]) / n,
            "doc_mrr_at_5": sum(vals["d_mrr"]) / n,
        }

    # GraphRAG evaluation: Graph OFF vs Graph ON for 3 chosen cases (Q01, Q09, Q10)
    kg = LegalKnowledgeGraph(engine.docs, engine.chunks)
    graph_eval = []
    for qid in GRAPH_EVAL_QUERY_IDS:
        pool_info = hybrid_pools[qid]
        q_text = pool_info["question"]
        court = pool_info["court"]
        date_to = pool_info["decision_date_to"]
        doc_type = pool_info["document_type"]
        refs = ref_map[qid]

        base_hy = pool_info["candidates"]
        base_score = score_retrieval_results(base_hy, refs, k=5)
        base_answer = generate_cited_answer(q_text, base_hy[:5], max_sentences=5)

        g_out = kg.retrieve_via_graph(
            q_text,
            seed_results=base_hy,
            court=court,
            decision_date_to=date_to,
            document_type=doc_type,
        )
        fused_hy = kg.fuse_with_search(base_hy, g_out["graph_chunks"], top_k=20)
        on_score = score_retrieval_results(fused_hy, refs, k=5)
        on_answer = generate_cited_answer(q_text, fused_hy[:5], max_sentences=5)

        graph_eval.append(
            {
                "query_id": qid,
                "question": q_text,
                "filters": {"court": court, "decision_date_to": date_to, "document_type": doc_type},
                "graph_off_score": base_score,
                "graph_on_score": on_score,
                "seed_nodes": g_out["seed_nodes"],
                "examined_paths": g_out["examined_paths"],
                "graph_chunks_added_count": len(g_out["graph_chunks"]),
                "graph_off_answer": base_answer,
                "graph_on_answer": on_answer,
            }
        )

    graph_summary_avg = {
        "graph_off_passage_recall_at_5": sum(g["graph_off_score"]["passage_recall_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_off_passage_mrr_at_5": sum(g["graph_off_score"]["passage_mrr_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_off_doc_recall_at_5": sum(g["graph_off_score"]["doc_recall_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_off_doc_mrr_at_5": sum(g["graph_off_score"]["doc_mrr_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_on_passage_recall_at_5": sum(g["graph_on_score"]["passage_recall_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_on_passage_mrr_at_5": sum(g["graph_on_score"]["passage_mrr_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_on_doc_recall_at_5": sum(g["graph_on_score"]["doc_recall_at_k"] for g in graph_eval) / len(graph_eval),
        "graph_on_doc_mrr_at_5": sum(g["graph_on_score"]["doc_mrr_at_k"] for g in graph_eval) / len(graph_eval),
    }

    (TASK2_DIR / "hybrid_top20_pools.json").write_text(
        json.dumps(hybrid_pools, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    out = {
        "matching_rule": {
            "document_level": "Exact document_id match after deduplicating retrieved results before top-5.",
            "passage_level": f"Same document_id and text_sha256 with >= {PASSAGE_OVERLAP_THRESHOLD:.0%} reference character-span overlap; each reference counted once.",
        },
        "coverage": coverage,
        "q10_petition_derivation": q10_info,
        "averages_10_queries": averages,
        "per_query": per_query_eval,
        "graph_metadata": kg.summary(),
        "graph_eval_3_cases": graph_eval,
        "graph_eval_averages": graph_summary_avg,
        "elapsed_seconds": round(time.perf_counter() - t_start, 2),
    }
    (TASK2_DIR / "task2_results.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    (LOGS_DIR / "task2_eval.log").write_text(
        json.dumps({"averages": averages, "graph_avg": graph_summary_avg, "coverage": coverage}, indent=2),
        encoding="utf-8",
    )
    print("Task 2 completed in", out["elapsed_seconds"], "s")
    print("Coverage:", coverage)
    print("10-query averages:", json.dumps(averages, indent=2))
    print("Graph 3-case averages:", json.dumps(graph_summary_avg, indent=2))


if __name__ == "__main__":
    main()
