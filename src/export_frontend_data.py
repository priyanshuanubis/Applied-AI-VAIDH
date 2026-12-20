"""Export verified Task 1-5 artifacts and PDF page PNGs for the React frontend."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.claims import compare_client_a_accounts, extract_payment_fields_from_pdf
from src.config import (
    DATA_DIR,
    EVAL_DIR,
    TASK1_DIR,
    TASK2_DIR,
    TASK3_DIR,
    TASK4_DIR,
    TASK5_DIR,
)
from src.corpus import build_or_load_corpus_chunks
from src.graphrag import LegalKnowledgeGraph
from src.pdf_processor import process_pdf_page, render_pdf_page
from src.qa import generate_cited_answer
from src.registry import DocumentRegistry
from src.search import LegalSearchEngine, derive_question_from_petition


def _safe_slug(doc_id: str, version_id: str, page: int) -> str:
    return f"{doc_id}_{version_id}_p{page}".replace("/", "_").replace(" ", "_")


def export_bundle() -> Path:
    out_dir = ROOT / "frontend" / "src" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    img_dir = ROOT / "frontend" / "public" / "pdf_pages"
    img_dir.mkdir(parents=True, exist_ok=True)

    registry = DocumentRegistry()
    t1 = json.loads((TASK1_DIR / "task1_results.json").read_text(encoding="utf-8"))
    t2 = json.loads((TASK2_DIR / "task2_results.json").read_text(encoding="utf-8"))
    t3 = json.loads((TASK3_DIR / "task3_results.json").read_text(encoding="utf-8"))
    t3_summary = json.loads((TASK3_DIR / "dataset_summary.json").read_text(encoding="utf-8"))
    t3_pairs = [json.loads(l) for l in open(TASK3_DIR / "checked_pairs.jsonl", encoding="utf-8")]
    t4_p1 = json.loads((TASK4_DIR / "task4_part1_claims.json").read_text(encoding="utf-8"))
    t4_p2 = json.loads((TASK4_DIR / "meeting_eval_summary.json").read_text(encoding="utf-8"))
    minutes = json.loads((TASK4_DIR / "client_a_minutes.json").read_text(encoding="utf-8"))
    t5 = json.loads((TASK5_DIR / "task5_results.json").read_text(encoding="utf-8"))

    # 1. Documents + PNG renders matching Task 1 required pages + 5 client PDFs
    documents_out: List[Dict[str, Any]] = []
    t1_by_path = {p["path"]: p for p in t1["pdf_outputs"]}

    for reg_rec in registry.records:
        if reg_rec.is_duplicate:
            continue
        if "statute-contract_source_en" in reg_rec.path:
            page = 31
        elif "statute_contract_source_hi.pdf" in reg_rec.path:
            page = 2
        elif "controlled_ocr" in reg_rec.path or reg_rec.scope == "private_matter":
            page = 1
        else:
            continue

        doc_id = reg_rec.document_id
        ver_id = reg_rec.version_id
        lang = reg_rec.language
        scope = reg_rec.scope
        matter_id = reg_rec.matter_id

        slug = _safe_slug(doc_id, ver_id, page)
        png_path = img_dir / f"{slug}.png"
        if not png_path.exists():
            from PIL import Image

            arr = render_pdf_page(reg_rec.path, page_1idx=page, dpi=145)
            Image.fromarray(arr).save(png_path)

        cached = t1_by_path.get(reg_rec.path)
        if cached:
            auto_res = cached
        else:
            r = process_pdf_page(reg_rec.path, page_1idx=page, language=lang, method="auto")
            from src.ner import extract_entities

            auto_res = {
                "path": reg_rec.path,
                "page": page,
                "language": lang,
                "method_used": r.method_used,
                "native_text": r.native_text,
                "ocr_text": r.ocr_text,
                "final_text": r.final_text,
                "is_corrupted": r.is_corrupted,
                "corruption_reason": r.corruption_reason,
                "switched_to_ocr": r.switched_to_ocr,
                "entities": [e.__dict__ for e in extract_entities(r.final_text)],
            }

        documents_out.append(
            {
                "document_id": doc_id,
                "version_id": ver_id,
                "title": Path(reg_rec.path).name,
                "path": reg_rec.path,
                "page": page,
                "language": lang,
                "scope": scope,
                "matter_id": matter_id,
                "sha256": reg_rec.sha256,
                "preview_url": f"/pdf_pages/{slug}.png",
                "method_used": auto_res["method_used"],
                "native_text": auto_res["native_text"],
                "ocr_text": auto_res.get("ocr_text", ""),
                "final_text": auto_res["final_text"],
                "is_corrupted": auto_res["is_corrupted"],
                "corruption_reason": auto_res["corruption_reason"],
                "switched_to_ocr": auto_res["switched_to_ocr"],
                "entities": auto_res["entities"],
            }
        )

    # 2. Search queries (Q01-Q10) with live engine + GraphRAG + Reranked top 5
    engine = LegalSearchEngine(build_dense_if_missing=False)
    docs_corpus, chunks_corpus = build_or_load_corpus_chunks(force_rebuild=False)
    kg = LegalKnowledgeGraph(docs_corpus, chunks_corpus)
    q10 = derive_question_from_petition("data/matters/matter-a/petition.pdf")

    eval_qs = [json.loads(l) for l in open(EVAL_DIR / "retrieval_queries.jsonl", encoding="utf-8")]
    t3_per_q = {q["query_id"]: q for q in t3["public_eval_10_queries"]["per_query"]}
    chunk_by_id = {c.chunk_id: c for c in chunks_corpus}
    chunk_by_span = {(c.document_id, c.offset_start, c.offset_end): c for c in chunks_corpus}
    doc_meta_by_id = {d["document_id"]: d for d in docs_corpus}

    search_presets: List[Dict[str, Any]] = []
    for q in eval_qs:
        qid = q["query_id"]
        qtext = q10["derived_question"] if qid == "Q10" else q["question"]
        court = q.get("court")
        d_to = q.get("decision_date_to")
        dtype = q.get("document_type")

        sparse_hits = engine.search_sparse(qtext, top_k=5, court=court, decision_date_to=d_to, document_type=dtype)
        dense_hits = engine.search_dense(qtext, top_k=5, court=court, decision_date_to=d_to, document_type=dtype)
        hybrid_pool = engine.search_hybrid(qtext, top_k=20, court=court, decision_date_to=d_to, document_type=dtype)
        hybrid_top5 = hybrid_pool[:5]

        graph_info = kg.retrieve_via_graph(
            qtext, seed_results=hybrid_pool[:10], court=court, decision_date_to=d_to, document_type=dtype
        )
        graph_fused = kg.fuse_with_search(hybrid_pool[:10], graph_info["graph_chunks"], top_k=5)

        raw_rerank = t3_per_q.get(qid, {}).get("pointwise_bce_top5", hybrid_top5)
        rerank_top5 = []
        for idx, rh in enumerate(raw_rerank):
            cid = rh.get("chunk_id")
            key = (rh.get("document_id"), rh.get("offset_start"), rh.get("offset_end"))
            ch = chunk_by_id.get(cid) if cid else chunk_by_span.get(key)
            dm = doc_meta_by_id.get(rh.get("document_id", ""), {})
            merged = dict(rh)
            merged["rank"] = rh.get("rank", idx + 1)
            merged["chunk_id"] = cid or (ch.chunk_id if ch else f"{rh.get('document_id')}_rr_{idx}")
            merged["title"] = rh.get("title") or dm.get("title", "")
            merged["text"] = rh.get("text") or (ch.text if ch else "")
            merged["score"] = float(rh.get("score") if rh.get("score") is not None else rh.get("rerank_score", 0.0))
            merged["offset_start"] = rh.get("offset_start") if rh.get("offset_start") is not None else (ch.offset_start if ch else 0)
            merged["offset_end"] = rh.get("offset_end") if rh.get("offset_end") is not None else (ch.offset_end if ch else 0)
            merged["court"] = rh.get("court") if "court" in rh else dm.get("court")
            merged["decision_date"] = rh.get("decision_date") if "decision_date" in rh else dm.get("decision_date")
            merged["document_type"] = rh.get("document_type") if "document_type" in rh else dm.get("document_type")
            merged["pdf_path"] = rh.get("pdf_path") or (ch.pdf_path if ch else None)
            merged["pdf_page"] = rh.get("pdf_page") or (ch.pdf_page if ch else None)
            rerank_top5.append(merged)
        ans_hybrid = generate_cited_answer(qtext, hybrid_top5, max_sentences=5)
        ans_graph = generate_cited_answer(qtext, graph_fused, max_sentences=5)

        def _slim_hits(lst: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
            return [
                {
                    "rank": h.get("rank", idx + 1),
                    "chunk_id": h.get("chunk_id"),
                    "document_id": h.get("document_id"),
                    "title": h.get("title", ""),
                    "text": h.get("text", ""),
                    "score": round(float(h.get("score", 0.0)), 4),
                    "method": h.get("method", "hybrid"),
                    "from_graph": bool(h.get("from_graph", False)),
                    "offset_start": h.get("offset_start"),
                    "offset_end": h.get("offset_end"),
                    "court": h.get("court"),
                    "decision_date": h.get("decision_date"),
                    "document_type": h.get("document_type"),
                    "pdf_path": h.get("pdf_path"),
                    "pdf_page": h.get("pdf_page"),
                }
                for idx, h in enumerate(lst)
            ]

        search_presets.append(
            {
                "query_id": qid,
                "question": qtext,
                "is_petition_derived": qid == "Q10",
                "filters": {
                    "court": court,
                    "decision_date_to": d_to,
                    "document_type": dtype,
                    "includes_null_metadata": court is None and d_to is None,
                },
                "sparse_top5": _slim_hits(sparse_hits),
                "dense_top5": _slim_hits(dense_hits),
                "hybrid_top5": _slim_hits(hybrid_top5),
                "reranked_top5": _slim_hits(rerank_top5),
                "graph_top5": _slim_hits(graph_fused),
                "answer_hybrid": ans_hybrid,
                "answer_graph": ans_graph,
                "graph_info": {
                    "seed_nodes": graph_info["seed_nodes"],
                    "examined_paths": graph_info["examined_paths"],
                    "ambiguous_entity_notes": graph_info["ambiguous_entity_notes"],
                },
            }
        )

    # 3. Client A meeting transcript merged with ALL predicted span roles from minutes
    import re

    raw_lines = [
        line.strip()
        for line in (DATA_DIR / "meetings" / "client_a_meeting.txt").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    roles_by_turn: Dict[str, List[str]] = {}
    for bucket in (
        "decisions",
        "pending_actions",
        "tentative_suggestions_not_actions",
        "relevant_statements",
        "required_documents_and_gaps",
        "deadlines_and_events",
        "risks",
    ):
        for entry in minutes.get(bucket, []):
            tid = entry.get("turn_id")
            role = entry.get("predicted_role")
            if tid and role:
                roles_by_turn.setdefault(tid, [])
                if role not in roles_by_turn[tid]:
                    roles_by_turn[tid].append(role)

    transcript_turns = []
    for ln in raw_lines:
        m = re.match(r"^\[(M\d+)\]\s+([^:]+):\s*(.+)$", ln)
        if not m:
            continue
        turn_id, speaker, body = m.group(1), m.group(2).strip(), m.group(3).strip()
        t_roles = roles_by_turn.get(turn_id, ["OTHER"])
        transcript_turns.append(
            {
                "turn_id": turn_id,
                "speaker": speaker,
                "text": body,
                "predicted_role": t_roles[0],
                "roles": t_roles,
            }
        )

    bundle = {
        "library": t2["coverage"],
        "documents": documents_out,
        "duplicate_example": t1["duplicate_check"],
        "task1_eval": {
            "ocr_cer_evaluation": t1["ocr_cer_evaluation"],
            "ner_evaluation": t1["ner_evaluation"],
        },
        "search": {
            "averages_10_queries": t2["averages_10_queries"],
            "graph_eval_averages": t2["graph_eval_averages"],
            "presets": search_presets,
            "graph_subgraph_nodes": len(kg.graph.nodes),
            "graph_subgraph_edges": len(kg.graph.edges),
        },
        "reranker": {
            "ablation_description": t3["ablation_description"],
            "dataset_summary": t3_summary,
            "checked_pairs": t3_pairs,
            "validation_selection": t3["validation_selection"],
            "public_eval_10_queries": {
                "preferred_config_from_validation": t3["public_eval_10_queries"]["preferred_config_from_validation"],
                "averages_10_queries": t3["public_eval_10_queries"]["averages_10_queries"],
                "per_query": [
                    {
                        "query_id": pq["query_id"],
                        "hybrid": pq["hybrid"],
                        "pairwise_margin": pq["pairwise_margin"],
                        "pointwise_bce": pq["pointwise_bce"],
                        "hybrid_top1": pq["hybrid_top5"][0]["document_id"] if pq.get("hybrid_top5") else None,
                        "reranked_top1": pq["pointwise_bce_top5"][0]["document_id"] if pq.get("pointwise_bce_top5") else None,
                    }
                    for pq in t3["public_eval_10_queries"]["per_query"]
                ],
            },
        },
        "matter": {
            "client_a_v1": compare_client_a_accounts("v1"),
            "client_a_v2": compare_client_a_accounts("v2"),
            "client_b": {
                "matter_id": "matter-b",
                "note": extract_payment_fields_from_pdf("data/matters/matter-b/private_note.pdf", "matter-b-note", "v1", "petition"),
                "response": extract_payment_fields_from_pdf("data/matters/matter-b/response.pdf", "matter-b-response", "v1", "response"),
            },
            "claim_checks": t4_p1,
            "meeting_eval": t4_p2,
            "client_a_transcript": transcript_turns,
            "client_a_minutes": minutes,
        },
        "system": t5,
    }

    bundle_path = out_dir / "vaidhBundle.json"
    bundle_path.write_text(json.dumps(bundle, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Exported frontend bundle to {bundle_path} ({bundle_path.stat().st_size / 1024:.1f} KB)")
    return bundle_path


if __name__ == "__main__":
    export_bundle()
