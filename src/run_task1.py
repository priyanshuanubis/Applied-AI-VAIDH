"""Run Task 1 pipeline: PDF extraction, corruption switching, OCR CER, NER evaluation, duplicate check, and corpus chunking."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.config import DATA_DIR, REFERENCES_DIR, TASK1_DIR, resolve_pack_path
from src.corpus import build_or_load_corpus_chunks
from src.ner import evaluate_ner, extract_entities
from src.pdf_processor import compute_cer, process_pdf_page
from src.registry import DocumentRegistry


def main() -> None:
    req = json.loads((DATA_DIR / "required_inputs.json").read_text(encoding="utf-8"))
    registry = DocumentRegistry()

    # 1. Process 4 public PDF sample pages + 5 client PDFs
    pdf_outputs = []
    for item in req["pdf_processing_samples"]:
        for pg in item["pages"]:
            res = process_pdf_page(
                item["path"],
                page_1idx=pg,
                language=item["language"],
                method="auto",
            )
            ents = [e.to_dict() for e in extract_entities(res.final_text)]
            pdf_outputs.append({**res.to_dict(), "entities": ents})

    client_paths = req["client_files"]["client_a"] + req["client_files"]["client_b"]
    for cpath in client_paths:
        res = process_pdf_page(cpath, page_1idx=1, language="en", method="auto")
        ents = [e.to_dict() for e in extract_entities(res.final_text)]
        pdf_outputs.append({**res.to_dict(), "entities": ents})

    # 2. Duplicate check on Hindi duplicate
    dup_info = req["duplicate_check"]
    dup_bytes = resolve_pack_path(dup_info["alias"]).read_bytes()
    dup_check_res = registry.check_upload_identity(dup_bytes, Path(dup_info["alias"]).name)

    # 3. Revision check on Client A
    old_link = registry.get_document("matter-a-response", version_id="v1", requesting_matter="matter-a")
    registry.set_matter_a_response_version("v2")
    old_link_after_v2 = registry.get_document("matter-a-response", version_id="v1", requesting_matter="matter-a")
    active_after_v2 = registry.get_document("matter-a-response", version_id=None, requesting_matter="matter-a")

    # 4. OCR CER against ocr_ground_truth.jsonl
    ocr_refs = [json.loads(l) for l in open(REFERENCES_DIR / "ocr_ground_truth.jsonl", encoding="utf-8")]
    cer_results = []
    for ref in ocr_refs:
        match = next(
            (o for o in pdf_outputs if o["path"] == ref["path"] and o["page"] == ref["page"]),
            None,
        )
        assert match is not None, f"Missing OCR output for {ref['path']}"
        metrics = compute_cer(match["final_text"], ref["reference_text"])
        cer_results.append(
            {
                "document_id": ref["document_id"],
                "language": ref["language"],
                "path": ref["path"],
                "page": ref["page"],
                "prediction": match["final_text"],
                "reference": ref["reference_text"],
                **metrics,
            }
        )

    # 5. Checked NER evaluation on Client A petition.pdf + response_v1.pdf (gold spans verified directly on native text)
    ner_gold_cases = []
    for doc_path in ["data/matters/matter-a/petition.pdf", "data/matters/matter-a/response_v1.pdf"]:
        rec = next(o for o in pdf_outputs if o["path"] == doc_path)
        txt = rec["final_text"]
        pred_ents = extract_entities(txt)
        # Construct checked gold list directly from exact substring occurrences in txt
        if doc_path.endswith("petition.pdf"):
            expected_items = [
                ("Aster Components", "PERSON_ORG"),
                ("Horizon Assemblies", "PERSON_ORG"),
                ("INR 480,000", "AMOUNT"),
                ("12 February 2026", "DATE"),
                ("15 March 2026", "DATE"),
                ("INR 80,000", "AMOUNT"),
                ("INR 400,000", "AMOUNT"),
                ("INR 80,000", "AMOUNT"),  # 2nd occurrence
                ("29 March 2026", "DATE"),
            ]
        else:
            expected_items = [
                ("Horizon Assemblies", "PERSON_ORG"),
                ("Aster Components", "PERSON_ORG"),
                ("INR 480,000", "AMOUNT"),
                ("INR 480,000", "AMOUNT"),  # 2nd occurrence
                ("28 March 2026", "DATE"),
                ("29 March 2026", "DATE"),
            ]
        gold_spans = []
        search_from = {}
        for substr, lbl in expected_items:
            start_idx = search_from.get(substr, 0)
            pos = txt.find(substr, start_idx)
            assert pos != -1, f"Gold entity {substr!r} not found in {doc_path}"
            gold_spans.append((pos, pos + len(substr), lbl))
            search_from[substr] = pos + len(substr)

        ev = evaluate_ner(pred_ents, gold_spans)
        ner_gold_cases.append({"path": doc_path, **ev})

    total_tp = sum(c["tp"] for c in ner_gold_cases)
    total_fp = sum(c["fp"] for c in ner_gold_cases)
    total_fn = sum(c["fn"] for c in ner_gold_cases)
    p = total_tp / (total_tp + total_fp) if (total_tp + total_fp) else 0.0
    r = total_tp / (total_tp + total_fn) if (total_tp + total_fn) else 0.0
    f1 = 2 * p * r / (p + r) if (p + r) else 0.0

    # 6. Build and verify 244-record / 1M-word corpus chunks
    docs, chunks = build_or_load_corpus_chunks(force_rebuild=True)
    doc_by_id = {d["document_id"]: d for d in docs}
    for ch in chunks:
        assert doc_by_id[ch.document_id]["text"][ch.offset_start : ch.offset_end] == ch.text, (
            f"Offset mismatch in {ch.chunk_id}"
        )
    covered_docs = {ch.document_id for ch in chunks}
    assert len(covered_docs) == 244, f"Expected 244 docs, got {len(covered_docs)}"

    summary = {
        "pdf_outputs": pdf_outputs,
        "duplicate_check": dup_check_res,
        "revision_check": {
            "before_update_v1_notice": old_link["newer_version_notice"],
            "after_update_v1_notice": old_link_after_v2["newer_version_notice"],
            "after_update_active_version": active_after_v2["record"].version_id,
            "after_update_active_path": active_after_v2["record"].path,
        },
        "ocr_cer_evaluation": cer_results,
        "ner_evaluation": {
            "sample_docs": len(ner_gold_cases),
            "gold_entities_total": total_tp + total_fn,
            "pred_entities_total": total_tp + total_fp,
            "tp": total_tp,
            "fp": total_fp,
            "fn": total_fn,
            "precision": p,
            "recall": r,
            "f1": f1,
            "per_doc": ner_gold_cases,
        },
        "corpus_chunking": {
            "records_covered": len(covered_docs),
            "total_source_words": sum(d["word_count"] for d in docs),
            "total_chunks": len(chunks),
            "avg_chunk_words": sum(c.word_count for c in chunks) / len(chunks),
            "offset_integrity_verified": True,
        },
    }

    out_path = TASK1_DIR / "task1_results.json"
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Task 1 completed successfully!")
    print("OCR CER:", [(c["document_id"], round(c["exact_cer"], 4), round(c["ws_norm_cer"], 4)) for c in cer_results])
    print("NER F1:", round(f1, 4), "P:", round(p, 4), "R:", round(r, 4))
    print("Duplicate check:", dup_check_res["status"], "->", dup_check_res["canonical_document_id"])
    print("Corpus:", summary["corpus_chunking"])


if __name__ == "__main__":
    main()
