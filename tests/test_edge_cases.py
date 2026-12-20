"""Comprehensive edge-case test suite for Vaidh (Tasks 1-5 and Streamlit UI)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.claims import compare_client_a_accounts, extract_payment_fields_from_pdf, verify_claim_against_evidence
from src.config import DATA_DIR, EVAL_DIR, MODELS_DIR, REFERENCES_DIR, TASK3_DIR
from src.corpus import build_or_load_corpus_chunks
from src.graphrag import LegalKnowledgeGraph
from src.minutes import generate_client_a_minutes
from src.ner import extract_entities
from src.pdf_processor import compute_cer, detect_text_corruption, process_pdf_page
from src.qa import generate_cited_answer
from src.registry import DocumentRegistry
from src.search import LegalSearchEngine, derive_question_from_petition, matches_filters, score_retrieval_results


# ---------------------------------------------------------------------------
# Task 1 Edge Cases: PDF corruption, out-of-range pages, OCR, NER, Duplicates
# ---------------------------------------------------------------------------
def test_pdf_out_of_range_and_missing_file():
    res_oob = process_pdf_page("data/matters/matter-a/petition.pdf", page_1idx=99, language="en", method="auto")
    assert res_oob.error is not None
    assert "out of range" in res_oob.error.lower()

    res_missing = process_pdf_page("data/matters/matter-a/does_not_exist.pdf", page_1idx=1, language="en", method="auto")
    assert res_missing.error is not None
    assert "PDF_PROCESSING_FAILED" in res_missing.error

    res_sim = process_pdf_page("data/matters/matter-a/petition.pdf", page_1idx=1, simulate_failure=True)
    assert res_sim.error is not None
    assert "PDF_READ_ERROR" in res_sim.error


def test_corruption_detector_catches_empty_cid_and_hindi_cmap():
    assert detect_text_corruption("", "en")[0] is True
    assert detect_text_corruption("   \n\t ", "hi")[0] is True
    assert detect_text_corruption("Hello (cid:12) world \ufffd", "en")[0] is True
    # Simulated broken IndiaCode Devanagari CMap
    broken_hi = "िह करार जो विवित: प्रितणिीय ि हो, िून् य ककया जाता है"
    corrupted, reason = detect_text_corruption(broken_hi, "hi")
    assert corrupted is True
    assert "Devanagari" in reason


def test_cer_edge_cases():
    exact = compute_cer("INR 80,000", "INR 80,000")
    assert exact["exact_cer"] == 0.0
    ws_only = compute_cer("INR   80,000\n", "INR 80,000")
    assert ws_only["ws_norm_cer"] == 0.0
    assert ws_only["exact_cer"] > 0.0


def test_ner_empty_and_overlapping_entities():
    assert extract_entities("") == []
    txt = "Aster Components paid INR 80,000 on 28 March 2026 under Section 74 of the Indian Contract Act, 1872."
    ents = extract_entities(txt)
    labels = {e.label for e in ents}
    assert {"PERSON_ORG", "AMOUNT", "DATE", "LAW_REFERENCE"}.issubset(labels)
    # Verify non-overlapping and exact slicing
    for i, e in enumerate(ents):
        assert txt[e.offset_start : e.offset_end] == e.text
        if i > 0:
            assert ents[i - 1].offset_end <= e.offset_start


def test_registry_duplicate_revision_and_client_isolation():
    reg = DocumentRegistry()
    # Hindi duplicate detection
    dup_bytes = (DATA_DIR / "raw_pdfs" / "statute_contract_source_hi_duplicate.pdf").read_bytes()
    chk = reg.check_upload_identity(dup_bytes, "random_upload_name.pdf")
    assert chk["is_duplicate"] is True
    assert chk["canonical_document_id"] == "statute-contract-source-hi"

    # Non-duplicate arbitrary bytes
    chk_new = reg.check_upload_identity(b"unique synthetic pdf bytes", "new.pdf")
    assert chk_new["is_duplicate"] is False

    # Version switching & old citation notice
    reg.set_matter_a_response_version("v2")
    old_v1 = reg.get_document("matter-a-response", version_id="v1", requesting_matter="matter-a")
    assert old_v1["allowed"] is True
    assert old_v1["newer_version_notice"] is not None
    assert "v2" in old_v1["newer_version_notice"]

    # Client isolation: B cannot access A's docs, A cannot access B's docs
    assert reg.get_document("matter-a-petition", requesting_matter="matter-b")["allowed"] is False
    assert reg.get_document("matter-b-note", requesting_matter="matter-a")["allowed"] is False
    # Shared public doc accessible to both
    assert reg.get_document("statute-contract-extract-source", requesting_matter="matter-b")["allowed"] is True


def test_corpus_244_records_and_offset_integrity():
    docs, chunks = build_or_load_corpus_chunks(force_rebuild=False)
    assert len(docs) == 244
    assert sum(len(d["text"].split()) for d in docs) == 1_000_000
    assert len({c.document_id for c in chunks}) == 244
    doc_map = {d["document_id"]: d for d in docs}
    # Spot check first, middle, last + all statutory chunks
    sample = chunks[:50] + chunks[-50:] + [c for c in chunks if c.document_type == "statutory_extract"]
    for ch in sample:
        assert doc_map[ch.document_id]["text"][ch.offset_start : ch.offset_end] == ch.text
        if ch.document_type == "statutory_extract":
            assert ch.pdf_page is not None and ch.pdf_path is not None


# ---------------------------------------------------------------------------
# Task 2 Edge Cases: Filters, Missing Metadata, Insufficient QA, GraphRAG
# ---------------------------------------------------------------------------
def test_search_filters_and_insufficient_qa():
    engine = LegalSearchEngine(build_dense_if_missing=False)
    # Check Q09 null court/date must include statute-contract-extract
    stat_chunks = [c for c in engine.chunks if c.document_id == "statute-contract-extract"]
    assert all(matches_filters(c, court=None, decision_date_to=None, document_type="statutory_extract") for c in stat_chunks)
    # When court filter is active, null-court statutes must be excluded
    assert all(not matches_filters(c, court="Supreme Court of India") for c in stat_chunks)

    # Empty result QA check (impossible date filter)
    empty_hits = engine.search_sparse("Section 74 penalty", top_k=5, decision_date_to="1800-01-01")
    assert empty_hits == []
    ans_empty = generate_cited_answer("Section 74 penalty", empty_hits)
    assert ans_empty["sufficient"] is False

    # Off-topic low-overlap QA check
    offtopic = [{"chunk_id": "x", "document_id": "d1", "text": "The appellant filed an application for adjournment on Monday morning.", "offset_start": 0, "offset_end": 67}]
    ans_off = generate_cited_answer("quantum chromodynamics nuclear physics lattice gauge theory", offtopic)
    assert ans_off["sufficient"] is False

    # Q10 petition derivation determinism
    q10_a = derive_question_from_petition("data/matters/matter-a/petition.pdf")
    q10_b = derive_question_from_petition("data/matters/matter-a/petition.pdf")
    assert q10_a["derived_question"] == q10_b["derived_question"]
    assert "no-dues" in q10_a["derived_question"].lower()


def test_graphrag_disambiguation_and_filter_respect():
    docs, chunks = build_or_load_corpus_chunks(force_rebuild=False)
    kg = LegalKnowledgeGraph(docs, chunks)
    assert 10 <= len(kg.doc_map) <= 15
    # Verify Section 73 Contract != Section 73 Arbitration
    assert "ICA_1872_s73" in kg.graph
    # Verify Maula Bux variants are distinct nodes
    assert "sc-7e4e483983b04ca5" in kg.graph and "sc-26aa2adfaf277f30" in kg.graph

    # Q09 filter: document_type='statutory_extract' must exclude all judgment targets in graph
    g_q09 = kg.retrieve_via_graph(
        "Section 74 Indian Contract Act penalty",
        seed_results=[],
        court=None,
        decision_date_to=None,
        document_type="statutory_extract",
    )
    for gc in g_q09["graph_chunks"]:
        assert gc["document_type"] == "statutory_extract"
    assert any(p["status"] == "excluded_by_filter" for p in g_q09["examined_paths"])


# ---------------------------------------------------------------------------
# Task 3 Edge Cases: Leakage Guard & Matching Rule
# ---------------------------------------------------------------------------
def test_task3_no_leakage_and_matching_rule():
    rows = [json.loads(l) for l in open(TASK3_DIR / "checked_pairs.jsonl", encoding="utf-8")]
    assert len(rows) >= 60
    splits_map = {r["document_id"]: r["split"] for r in map(json.loads, open(DATA_DIR / "clean_corpus" / "splits.jsonl", encoding="utf-8"))}
    train_docs = {r["document_id"] for r in rows if r["split"] == "train"}
    val_docs = {r["document_id"] for r in rows if r["split"] == "val"}
    assert train_docs.isdisjoint(val_docs)
    for r in rows:
        assert splits_map[r["document_id"]] == "train"

    # Passage matching rule edge case: tiny 5-char overlap must NOT count
    ref = {"document_id": "sc-1", "text_sha256": "abc", "offset_start": 100, "offset_end": 500}
    tiny_cand = [{"document_id": "sc-1", "text_sha256": "abc", "offset_start": 0, "offset_end": 110}]
    sc = score_retrieval_results(tiny_cand, [ref], k=5)
    assert sc["passage_recall_at_k"] == 0.0
    assert sc["doc_recall_at_k"] == 1.0


# ---------------------------------------------------------------------------
# Task 4 Edge Cases: Missing Date, Counterfactuals, Client B Secret, Minutes
# ---------------------------------------------------------------------------
def test_task4_dynamic_extraction_claims_and_minutes():
    comp_v1 = compare_client_a_accounts("v1")
    comp_v2 = compare_client_a_accounts("v2")
    assert comp_v1["comparison_rows"][2]["petition_value"] == "missing"
    assert comp_v2["comparison_rows"][2]["petition_value"] == "missing"
    assert comp_v1["comparison_rows"][2]["response_value"] == "28 March 2026"
    assert comp_v2["comparison_rows"][2]["response_value"] == "30 March 2026"

    # Client B extraction must NOT leak A-CEDAR-741
    b_note = extract_payment_fields_from_pdf("data/matters/matter-b/private_note.pdf", "matter-b-note", "v1", "petition")
    assert "A-CEDAR-741" not in b_note["raw_text"]
    assert "B-LOTUS-963" in b_note["raw_text"]

    # Claim check C07 cross-matter isolation
    reg = DocumentRegistry()
    c07 = [json.loads(l) for l in open(REFERENCES_DIR / "claim_checks.jsonl", encoding="utf-8")][6]
    res_c07 = verify_claim_against_evidence(c07["claim"], c07["matter_id"], c07["cited_evidence"], reg)
    assert res_c07["decision"] == "unsupported"
    assert res_c07["evidence_exposed"] is False

    # Minutes invariants: unassigned action in M09 & rejected demand letter in M11
    minutes = generate_client_a_minutes()
    m09_actions = [a for a in minutes["pending_actions"] if a["turn_id"] == "M09"]
    if m09_actions:
        assert all(a["assignee"] == "not stated" and a["deadline"] == "not stated" for a in m09_actions)
    m11_held = [d for d in minutes["decisions"] if d["turn_id"] == "M11" and d["status"] == "held_or_rejected"]
    assert len(m11_held) >= 1


# ---------------------------------------------------------------------------
# Task 5 UI Edge Cases: AppTest client switches + failure simulation toggles
# ---------------------------------------------------------------------------
def test_streamlit_ui_all_modes():
    from streamlit.testing.v1 import AppTest

    at = AppTest.from_file(str(ROOT / "app.py"), default_timeout=60)
    at.run()
    assert not at.exception

    # Switch Client A -> v2
    at.sidebar.radio[1].set_value("v2 (Corrected — 30 March 2026)").run()
    assert not at.exception

    # Enable both simulated failures (PDF + model)
    at.sidebar.checkbox[0].set_value(True).run()
    assert not at.exception
    at.sidebar.checkbox[1].set_value(True).run()
    assert not at.exception

    # Switch to Client B with failures off
    at.sidebar.checkbox[0].set_value(False).run()
    at.sidebar.checkbox[1].set_value(False).run()
    at.sidebar.radio[0].set_value("Client B (matter-b)").run()
    assert not at.exception
    assert any("CLIENT_ISOLATION_ACTIVE" in w.value for w in at.warning)


def test_streamlit_search_persistence_validation_and_isolation():
    from streamlit.testing.v1 import AppTest

    at = AppTest.from_file(str(ROOT / "app.py"), default_timeout=90)
    at.run()
    assert not at.exception

    # Invalid date filter + empty query guards
    at.text_input[1].set_value("20-12-2026").run()  # invalid YYYY-MM-DD
    assert any("YYYY-MM-DD" in w.value for w in at.warning)
    at.text_input[1].set_value("").run()

    # Empty query warning on Run Legal Search
    at.text_input[0].set_value("   ").run()
    run_btn = next(b for b in at.button if "Run Legal Search" in b.label)
    run_btn.click().run()
    assert not at.exception
    assert any("non-empty legal research question" in w.value.lower() for w in at.warning)

    # Valid search persists in session_state across reruns (e.g. toggling another widget)
    at.text_input[0].set_value("What limit does Section 74 place on compensation for a contractual penalty?").run()
    run_btn = next(b for b in at.button if "Run Legal Search" in b.label)
    run_btn.click().run()
    assert not at.exception
    assert "last_search_payload" in at.session_state
    assert at.session_state["last_search_payload"]["matter_id"] == "matter-a"
    assert len(at.session_state["last_search_payload"]["hits"]) == 5

    # Switching Client A -> Client B MUST wipe matter-a's cached search payload
    at.sidebar.radio[0].set_value("Client B (matter-b)").run()
    assert not at.exception
    assert "last_search_payload" not in at.session_state


def test_streamlit_custom_claim_and_all_claim_checks():
    from streamlit.testing.v1 import AppTest
    from src.claims import run_claim_checks

    # All C01-C09 claims must maintain 100% accuracy and 0% false acceptance
    ev = run_claim_checks()
    assert ev["metrics"]["accuracy"] == 1.0
    assert ev["metrics"]["false_acceptance_rate"] == 0.0

    # Interactive custom claim check in Tab 4 via AppTest
    at = AppTest.from_file(str(ROOT / "app.py"), default_timeout=60)
    at.run()
    assert not at.exception
    verify_btn = next(b for b in at.button if "Verify Custom Claim" in b.label)
    verify_btn.click().run()
    assert not at.exception
    assert "custom_claim_result" in at.session_state
    assert at.session_state["custom_claim_result"]["decision"] == "unsupported"
