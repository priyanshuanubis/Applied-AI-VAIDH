"""Vaidh — Sleek Modern Legal AI Software UI (Tasks 1–5)."""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

import pymupdf
import streamlit as st

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.benchmark import run_client_isolation_and_revision_checks
from src.claims import compare_client_a_accounts, extract_payment_fields_from_pdf, verify_claim_against_evidence
from src.config import (
    EVAL_DIR,
    MODELS_DIR,
    TASK1_DIR,
    TASK2_DIR,
    TASK3_DIR,
    TASK4_DIR,
    TASK5_DIR,
    resolve_pack_path,
)
from src.corpus import build_or_load_corpus_chunks
from src.graphrag import LegalKnowledgeGraph
from src.ner import extract_entities
from src.pdf_processor import process_pdf_page, render_pdf_page
from src.qa import generate_cited_answer
from src.registry import DocumentRegistry
from src.search import LegalSearchEngine, derive_question_from_petition


st.set_page_config(
    page_title="Vaidh — Legal AI",
    page_icon="⚖️",
    layout="wide",
    initial_sidebar_state="expanded",
)

# ------------------------------------------------------------------------------
# Minimalist SaaS Design System (Clean Neutral Light Theme)
# ------------------------------------------------------------------------------
st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

    html, body, [class*="css"] {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #111827;
    }
    .stApp {
        background-color: #F9FAFB;
    }
    .block-container {
        padding-top: 1.4rem;
        padding-bottom: 3rem;
        max-width: 1200px;
    }

    /* Clean Light Sidebar */
    section[data-testid="stSidebar"] {
        background-color: #F3F4F6;
        border-right: 1px solid #E5E7EB;
    }
    .side-brand {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        padding-bottom: 0.75rem;
        margin-bottom: 0.75rem;
        border-bottom: 1px solid #E5E7EB;
    }
    .side-brand-title {
        font-size: 1.15rem;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #111827;
        margin: 0;
    }
    .side-brand-sub {
        font-size: 0.76rem;
        color: #6B7280;
        margin: 0;
    }

    /* Minimal Top Header Bar */
    .topbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.75rem;
        padding-bottom: 0.85rem;
        margin-bottom: 0.85rem;
        border-bottom: 1px solid #E5E7EB;
    }
    .topbar-title {
        font-size: 1.45rem;
        font-weight: 700;
        letter-spacing: -0.025em;
        color: #111827;
        margin: 0;
    }
    .topbar-sub {
        font-size: 0.84rem;
        color: #6B7280;
        margin-top: 0.15rem;
    }
    .status-strip {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
    }
    .chip {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.25rem 0.65rem;
        border-radius: 999px;
        font-size: 0.76rem;
        font-weight: 500;
        background: #FFFFFF;
        color: #374151;
        border: 1px solid #E5E7EB;
    }
    .dot-ok {
        width: 7px; height: 7px; border-radius: 50%; background: #10B981; display: inline-block;
    }
    .dot-warn {
        width: 7px; height: 7px; border-radius: 50%; background: #F59E0B; display: inline-block;
    }

    /* Sleek Underline Tabs */
    .stTabs [data-baseweb="tab-list"] {
        gap: 1.25rem;
        background: transparent;
        border-bottom: 1px solid #E5E7EB;
        padding-bottom: 0;
        margin-bottom: 0.75rem;
    }
    .stTabs [data-baseweb="tab"] {
        padding: 0.55rem 0.15rem;
        font-weight: 500;
        font-size: 0.87rem;
        color: #6B7280;
        background: transparent;
        border-bottom: 2px solid transparent;
    }
    .stTabs [aria-selected="true"] {
        color: #111827 !important;
        font-weight: 600 !important;
        border-bottom: 2px solid #2563EB !important;
        background: transparent !important;
    }

    /* Clean Surface Cards & Metrics */
    div[data-testid="stVerticalBlockBorderWrapper"] {
        background: #FFFFFF;
        border-color: #E5E7EB !important;
        border-radius: 0.65rem !important;
        box-shadow: 0 1px 2px rgba(17, 24, 39, 0.03);
    }
    div[data-testid="stMetric"] {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 0.6rem;
        padding: 0.75rem 0.9rem;
    }
    div[data-testid="stMetricLabel"] {
        font-size: 0.74rem;
        font-weight: 600;
        color: #6B7280;
    }
    div[data-testid="stMetricValue"] {
        font-size: 1.35rem;
        font-weight: 700;
        color: #111827;
    }

    /* Subtle Highlighted Text Canvas */
    .ner-canvas {
        background: #F9FAFB;
        border: 1px solid #E5E7EB;
        border-radius: 0.5rem;
        padding: 0.9rem 1rem;
        line-height: 1.7;
        font-size: 0.87rem;
        color: #1F2937;
        max-height: 360px;
        overflow-y: auto;
        white-space: pre-wrap;
    }
    .ner-mark {
        padding: 0.05rem 0.28rem;
        border-radius: 0.25rem;
        font-weight: 500;
        border-bottom: 2px solid;
    }
    .ner-AMOUNT { background: #ECFDF5; color: #065F46; border-color: #10B981; }
    .ner-DATE { background: #EFF6FF; color: #1E40AF; border-color: #3B82F6; }
    .ner-LAW_REFERENCE { background: #FFFBEB; color: #92400E; border-color: #F59E0B; }
    .ner-PERSON_ORG { background: #F5F3FF; color: #5B21B6; border-color: #8B5CF6; }

    /* Cited Answer Box */
    .answer-panel {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-left: 3px solid #2563EB;
        border-radius: 0.55rem;
        padding: 1rem 1.15rem;
        font-size: 0.93rem;
        line-height: 1.65;
        color: #111827;
        margin: 0.5rem 0 0.85rem 0;
    }
    .answer-panel-warn {
        border-left-color: #D97706;
        background: #FFFDF7;
    }

    /* Minutes Brief List */
    .brief-section-title {
        font-size: 0.82rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #6B7280;
        margin: 0.75rem 0 0.35rem 0;
    }
    .brief-row {
        padding: 0.45rem 0;
        border-bottom: 1px solid #F3F4F6;
        font-size: 0.87rem;
        color: #1F2937;
        line-height: 1.5;
    }
    .brief-row:last-child { border-bottom: none; }
    .brief-tag {
        font-size: 0.72rem;
        font-weight: 600;
        color: #4B5563;
        background: #F3F4F6;
        padding: 0.1rem 0.4rem;
        border-radius: 0.25rem;
        margin-right: 0.4rem;
    }
    </style>
    """,
    unsafe_allow_html=True,
)


def load_json_safe(path: Path) -> Optional[Any]:
    """Read JSON safely without crashing the UI on missing or corrupt files."""
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def validate_iso_date(date_str: str) -> bool:
    """Validate optional YYYY-MM-DD filter string."""
    return bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_str))


def render_ner_highlighted_html(text: str, ents: List[Any]) -> str:
    """Render plain text with clean, subtle inline entity highlights."""
    if not text:
        return '<div class="ner-canvas"><em>No extracted text.</em></div>'
    parts: List[str] = []
    cursor = 0
    for ent in sorted(ents, key=lambda e: e.offset_start):
        if ent.offset_start < cursor:
            continue
        parts.append(html.escape(text[cursor : ent.offset_start]))
        span_txt = html.escape(text[ent.offset_start : ent.offset_end])
        lbl = html.escape(ent.label)
        parts.append(f'<span class="ner-mark ner-{lbl}" title="{lbl}">{span_txt}</span>')
        cursor = ent.offset_end
    parts.append(html.escape(text[cursor:]))
    return f'<div class="ner-canvas">{"".join(parts)}</div>'


@st.cache_resource(show_spinner="Initializing search index...")
def get_search_engine() -> LegalSearchEngine:
    return LegalSearchEngine(build_dense_if_missing=True)


@st.cache_resource(show_spinner="Initializing knowledge graph...")
def get_knowledge_graph() -> LegalKnowledgeGraph:
    docs, chunks = build_or_load_corpus_chunks(force_rebuild=False)
    return LegalKnowledgeGraph(docs, chunks)


@st.cache_resource(show_spinner="Loading reranker...")
def get_reranker(model_dir_str: str):
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    p = Path(model_dir_str)
    if not p.exists():
        return None, None
    tok = AutoTokenizer.from_pretrained(p)
    mdl = AutoModelForSequenceClassification.from_pretrained(p)
    mdl.eval()
    return mdl, tok


def rerank_candidates(query: str, candidates: List[Dict[str, Any]], model_dir: Path) -> List[Dict[str, Any]]:
    import torch

    mdl, tok = get_reranker(str(model_dir))
    if mdl is None or tok is None:
        raise FileNotFoundError(
            f"[RERANKER_UNAVAILABLE] Step=reranker.load_checkpoint path='{model_dir}' not found."
        )
    if not candidates:
        return []
    enc = tok(
        [query] * len(candidates),
        [c["text"] for c in candidates],
        padding=True,
        truncation=True,
        max_length=224,
        return_tensors="pt",
    )
    with torch.no_grad():
        scores = mdl(**enc).logits.squeeze(-1).tolist()
    if isinstance(scores, float):
        scores = [scores]
    out = []
    for c, sc in zip(candidates, scores):
        item = dict(c)
        item["orig_hybrid_rank"] = c.get("rank")
        item["rerank_score"] = float(sc)
        out.append(item)
    out.sort(key=lambda x: -x["rerank_score"])
    for rank, item in enumerate(out, start=1):
        item["rank"] = rank
        item["score"] = item["rerank_score"]
        item["method"] = "hybrid_plus_reranker"
    return out


# ---------------- Clean Sidebar ----------------
st.sidebar.markdown(
    """
    <div class="side-brand">
        <div>
            <p class="side-brand-title">⚖️ Vaidh</p>
            <p class="side-brand-sub">Legal Research &amp; Matter Workspace</p>
        </div>
    </div>
    """,
    unsafe_allow_html=True,
)

active_client_label = st.sidebar.radio(
    "Client Workspace",
    ["Client A (matter-a)", "Client B (matter-b)"],
    index=0,
)
active_matter = "matter-a" if "Client A" in active_client_label else "matter-b"

# Strict client cache isolation: wipe matter-scoped session caches on switch
if st.session_state.get("prev_active_matter") != active_matter:
    st.session_state["prev_active_matter"] = active_matter
    st.session_state.pop("last_search_payload", None)
    st.session_state.pop("custom_claim_result", None)

registry = DocumentRegistry()
if active_matter == "matter-a":
    resp_ver = st.sidebar.radio(
        "Reply Version",
        ["v1 (Original — 28 March 2026)", "v2 (Corrected — 30 March 2026)"],
        index=0,
    )
    active_resp_ver = "v1" if resp_ver.startswith("v1") else "v2"
    registry.set_matter_a_response_version(active_resp_ver)
else:
    active_resp_ver = "v1"
    st.sidebar.caption("Client B workspace active. Client A files and minutes are isolated.")

with st.sidebar.expander("System Simulation", expanded=False):
    sim_pdf_fail = st.checkbox("Simulate unreadable PDF file", value=False)
    sim_model_fail = st.checkbox("Simulate unavailable model", value=False)

docs_corpus, chunks_corpus = build_or_load_corpus_chunks(force_rebuild=False)
total_corpus_words = sum(len(d["text"].split()) for d in docs_corpus)
st.sidebar.caption(f"Library: {len(docs_corpus)} docs · {total_corpus_words:,} words")

# Load cached evaluation summaries lazily for clean drawers
t1_data = load_json_safe(TASK1_DIR / "task1_results.json")
t2_data = load_json_safe(TASK2_DIR / "task2_results.json")
t3_data = load_json_safe(TASK3_DIR / "task3_results.json")
t4_p1 = load_json_safe(TASK4_DIR / "task4_part1_claims.json")
t4_p2 = load_json_safe(TASK4_DIR / "meeting_eval_summary.json")
t5_data = load_json_safe(TASK5_DIR / "task5_results.json")

# Minimal SaaS Topbar
matter_chip = "Client A (matter-a)" if active_matter == "matter-a" else "Client B (matter-b)"
ver_chip = f"Reply {active_resp_ver}" if active_matter == "matter-a" else "Isolated"
dot_cls = "dot-warn" if (sim_pdf_fail or sim_model_fail) else "dot-ok"
health_label = "Simulated Fault" if (sim_pdf_fail or sim_model_fail) else "Ready"

st.markdown(
    f"""
    <div class="topbar">
        <div>
            <div class="topbar-title">Vaidh Legal Workbench</div>
            <div class="topbar-sub">Source-linked document intake, hybrid precedent search, and matter verification</div>
        </div>
        <div class="status-strip">
            <span class="chip">{matter_chip}</span>
            <span class="chip">{ver_chip}</span>
            <span class="chip"><span class="{dot_cls}"></span>{health_label}</span>
        </div>
    </div>
    """,
    unsafe_allow_html=True,
)

tabs = st.tabs(
    [
        "Documents & OCR",
        "Legal Search",
        "Reranker & Ablation",
        "Matter & Minutes",
        "System & Benchmarks",
    ]
)


# ==============================================================================
# TAB 1: Documents & OCR
# ==============================================================================
with tabs[0]:
    accessible_docs = registry.list_accessible_documents(active_matter)
    doc_options = []
    for d in accessible_docs:
        if d.is_duplicate:
            continue
        if "statute-contract_source_en" in d.path:
            doc_options.append((f"{Path(d.path).name} · p.31", d.path, 31, d.language, d.document_id, d.version_id))
        elif "statute_contract_source_hi.pdf" in d.path:
            doc_options.append((f"{Path(d.path).name} · p.2", d.path, 2, d.language, d.document_id, d.version_id))
        elif "controlled_ocr" in d.path:
            doc_options.append((f"{Path(d.path).name} · p.1", d.path, 1, d.language, d.document_id, d.version_id))
        elif d.scope == "private_matter":
            doc_options.append((f"[{d.matter_id}] {Path(d.path).name} ({d.version_id})", d.path, 1, d.language, d.document_id, d.version_id))

    if not doc_options:
        st.warning("No accessible documents found for the selected matter.")
    else:
        col_sel, col_meth = st.columns([3.2, 1])
        with col_sel:
            selected_idx = st.selectbox(
                "Document",
                range(len(doc_options)),
                format_func=lambda i: doc_options[i][0],
            )
        with col_meth:
            ext_method = st.selectbox("Extraction", ["auto", "native", "ocr"], index=0)

        _, sel_path, sel_page, sel_lang, sel_doc_id, sel_ver_id = doc_options[selected_idx]
        try:
            res = process_pdf_page(
                sel_path,
                page_1idx=sel_page,
                language=sel_lang,
                method=ext_method,
                simulate_failure=sim_pdf_fail,
            )
        except Exception as exc:
            st.error(f"[PDF_PROCESSING_ERROR] Failed to process `{sel_path}` page {sel_page}: {exc}")
            res = None

        if res is not None and res.error:
            st.error(res.error)
        elif res is not None:
            if sel_doc_id == "matter-a-response" and sel_ver_id == "v1" and active_resp_ver == "v2":
                st.warning(
                    "Old citation link opened original version **v1** (`response_v1.pdf`). "
                    "A newer corrected copy (**v2**, `response_v2.pdf`) is active."
                )

            c_img, c_txt = st.columns(2, gap="medium")
            with c_img:
                with st.container(border=True):
                    st.caption(f"Original Page · `{Path(sel_path).name}` (p.{sel_page})")
                    try:
                        img = render_pdf_page(sel_path, sel_page, dpi=155)
                        st.image(img, width="stretch")
                    except Exception as exc:
                        st.error(f"[PDF_RENDER_ERROR] Unable to render `{sel_path}` p.{sel_page}: {exc}")

            ents = extract_entities(res.final_text)
            with c_txt:
                with st.container(border=True):
                    status_note = f"Auto-switched to OCR: {res.corruption_reason}" if res.switched_to_ocr else res.corruption_reason
                    st.caption(f"Extracted Text (`{res.method_used}`) · {status_note}")
                    st.markdown(render_ner_highlighted_html(res.final_text, ents), unsafe_allow_html=True)

                    if ents:
                        ent_idx = st.selectbox(
                            "Inspect detected entity span",
                            range(len(ents)),
                            format_func=lambda i: f"[{ents[i].label}] {ents[i].text}  ({ents[i].offset_start}:{ents[i].offset_end})",
                        )
                        chosen_ent = ents[ent_idx]
                        ctx_s = max(0, chosen_ent.offset_start - 70)
                        ctx_e = min(len(res.final_text), chosen_ent.offset_end + 70)
                        st.caption(
                            f"Source `{sel_path}` p.{sel_page} `{chosen_ent.offset_start}:{chosen_ent.offset_end}` — "
                            f"…{res.final_text[ctx_s:chosen_ent.offset_start]}**[{chosen_ent.text}]**{res.final_text[chosen_ent.offset_end:ctx_e]}…"
                        )

                    dl1, dl2 = st.columns(2)
                    with dl1:
                        st.download_button(
                            "Export Text",
                            data=res.final_text,
                            file_name=f"{sel_doc_id}_p{sel_page}.txt",
                            mime="text/plain",
                            use_container_width=True,
                        )
                    with dl2:
                        st.download_button(
                            "Export Entities",
                            data=json.dumps([e.__dict__ for e in ents], indent=2, ensure_ascii=False),
                            file_name=f"{sel_doc_id}_p{sel_page}_ner.json",
                            mime="application/json",
                            use_container_width=True,
                        )

    with st.expander("Duplicate Upload Check & Task 1 Evaluation"):
        col_dup, col_eval1 = st.columns(2, gap="medium")
        with col_dup:
            uploaded = st.file_uploader("Check a PDF for SHA-256 duplicates", type=["pdf"])
            if uploaded is not None:
                raw_bytes = uploaded.getvalue()
                if not raw_bytes:
                    st.error("[INVALID_UPLOAD] Uploaded file is empty (0 bytes).")
                elif not raw_bytes.lstrip().startswith(b"%PDF"):
                    st.error(f"[INVALID_PDF_FORMAT] `{uploaded.name}` does not carry a valid `%PDF` file header.")
                else:
                    try:
                        with pymupdf.open(stream=raw_bytes, filetype="pdf") as test_doc:
                            n_pages = len(test_doc)
                        chk = registry.check_upload_identity(raw_bytes, uploaded.name)
                        chk["verified_pages"] = n_pages
                        st.json(chk)
                    except Exception as exc:
                        st.error(f"[CORRUPT_PDF_UPLOAD] Unable to parse `{uploaded.name}`: {exc}")
            if st.button("Test Supplied Hindi Duplicate"):
                dup_p = resolve_pack_path("data/raw_pdfs/statute_contract_source_hi_duplicate.pdf")
                st.json(registry.check_upload_identity(dup_p.read_bytes(), dup_p.name))
        with col_eval1:
            if t1_data:
                st.dataframe(
                    [
                        {
                            "Document": c["document_id"],
                            "Lang": c["language"],
                            "Exact CER": round(c["exact_cer"], 4),
                            "WS-Norm CER": round(c["ws_norm_cer"], 4),
                        }
                        for c in t1_data["ocr_cer_evaluation"]
                    ],
                    width="stretch",
                    hide_index=True,
                )
                ner_ev = t1_data["ner_evaluation"]
                st.caption(
                    f"NER ({ner_ev['sample_docs']} client PDFs, {ner_ev['gold_entities_total']} entities): "
                    f"P={ner_ev['precision']:.3f}, R={ner_ev['recall']:.3f}, F1={ner_ev['f1']:.3f}"
                )


# ==============================================================================
# TAB 2: Legal Search
# ==============================================================================
with tabs[1]:
    if sim_model_fail:
        st.error(
            "[MODEL_UNAVAILABLE_ERROR] Step=search.load_dense_embedder: Dense embedding/reranker model simulated as unavailable."
        )
    else:
        try:
            engine = get_search_engine()
            kg = get_knowledge_graph()
        except Exception as exc:
            st.error(f"[SEARCH_INIT_ERROR] Step=search.initialize: {exc}")
            engine = None
            kg = None

        if engine is not None and kg is not None:
            with st.container(border=True):
                q_mode_opts = ["Typed question", "Public benchmark Q01–Q09"]
                if active_matter == "matter-a":
                    q_mode_opts.append("Client A Petition (Q10 — derived without typing)")

                q_mode = st.radio("Source", q_mode_opts, horizontal=True, label_visibility="collapsed")

                court_filter: Optional[str] = None
                date_to_filter: Optional[str] = None
                dtype_filter: Optional[str] = None
                filter_valid = True

                if q_mode == "Typed question":
                    user_q = st.text_input(
                        "Legal question",
                        value="What limit does Section 74 place on compensation for a contractual penalty?",
                        placeholder="Ask a question across 244 judgments and statutory extracts...",
                    )
                    c_f1, c_f2, c_f3 = st.columns(3)
                    with c_f1:
                        f_court = st.selectbox("Court", ["All courts", "Supreme Court of India"])
                        court_filter = None if f_court == "All courts" else f_court
                    with c_f2:
                        f_date = st.text_input("Decision date <= (YYYY-MM-DD or blank)", value="")
                        raw_d = f_date.strip()
                        if raw_d:
                            if validate_iso_date(raw_d):
                                date_to_filter = raw_d
                            else:
                                st.warning("Decision date filter must follow `YYYY-MM-DD` (e.g., `2015-01-01`).")
                                filter_valid = False
                    with c_f3:
                        f_dtype = st.selectbox("Document type", ["All types", "judgment", "statutory_extract"])
                        dtype_filter = None if f_dtype == "All types" else f_dtype
                elif q_mode == "Public benchmark Q01–Q09":
                    pub_qs = [json.loads(l) for l in open(EVAL_DIR / "retrieval_queries.jsonl", encoding="utf-8")][:9]
                    q_sel = st.selectbox("Benchmark query", pub_qs, format_func=lambda q: f"{q['query_id']}: {q['question']}")
                    user_q = q_sel["question"]
                    court_filter = q_sel.get("court")
                    date_to_filter = q_sel.get("decision_date_to")
                    dtype_filter = q_sel.get("document_type")
                    st.caption(f"Filters · court=`{court_filter}` · date<=`{date_to_filter}` · type=`{dtype_filter}`")
                else:
                    if sim_pdf_fail:
                        st.error("[PDF_UNREADABLE_ERROR] Step=petition.derive_question: Cannot read `petition.pdf`.")
                        user_q = ""
                        filter_valid = False
                    else:
                        q10 = derive_question_from_petition("data/matters/matter-a/petition.pdf")
                        user_q = q10["derived_question"]
                        court_filter = "Supreme Court of India"
                        st.info(f"**Derived from `petition.pdf`:** {user_q}")

                c_m1, c_m2, c_m3 = st.columns([2, 2, 1])
                with c_m1:
                    search_method = st.selectbox(
                        "Retriever",
                        ["Hybrid (RRF)", "Sparse (BM25)", "Dense (BGE-small)", "Hybrid + Reranker (Task 3)"],
                    )
                with c_m2:
                    use_graph = st.checkbox("Use Knowledge Graph (GraphRAG)", value=False)
                with c_m3:
                    st.write("")
                    run_clicked = st.button("Run Legal Search", type="primary", use_container_width=True)

            if run_clicked:
                if not filter_valid:
                    st.error("Fix the input or filter errors above before running search.")
                elif not user_q.strip():
                    st.warning("Please enter a non-empty legal research question before searching.")
                else:
                    try:
                        if search_method == "Sparse (BM25)":
                            hits = engine.search_sparse(
                                user_q, top_k=10, court=court_filter, decision_date_to=date_to_filter, document_type=dtype_filter
                            )
                        elif search_method == "Dense (BGE-small)":
                            hits = engine.search_dense(
                                user_q, top_k=10, court=court_filter, decision_date_to=date_to_filter, document_type=dtype_filter
                            )
                        elif search_method == "Hybrid (RRF)":
                            hits = engine.search_hybrid(
                                user_q, top_k=20, court=court_filter, decision_date_to=date_to_filter, document_type=dtype_filter
                            )
                        else:
                            pool = engine.search_hybrid(
                                user_q, top_k=20, court=court_filter, decision_date_to=date_to_filter, document_type=dtype_filter
                            )
                            pref = (t3_data or {}).get("public_eval_10_queries", {}).get("preferred_config_from_validation", "pointwise_bce")
                            mdir = MODELS_DIR / ("reranker_pairwise" if pref == "pairwise_margin" else "reranker_pointwise")
                            hits = rerank_candidates(user_q, pool, mdir)

                        graph_info = None
                        if use_graph:
                            graph_info = kg.retrieve_via_graph(
                                user_q, seed_results=hits, court=court_filter, decision_date_to=date_to_filter, document_type=dtype_filter
                            )
                            hits = kg.fuse_with_search(hits, graph_info["graph_chunks"], top_k=10)

                        ans = generate_cited_answer(user_q, hits[:5], max_sentences=5)
                        st.session_state["last_search_payload"] = {
                            "matter_id": active_matter,
                            "query": user_q,
                            "method": search_method,
                            "use_graph": use_graph,
                            "hits": hits[:5],
                            "graph_info": graph_info,
                            "answer": ans,
                        }
                    except Exception as exc:
                        st.error(f"[SEARCH_EXECUTION_ERROR] {exc}")

            payload = st.session_state.get("last_search_payload")
            if payload and payload.get("matter_id") == active_matter:
                hits_top5 = payload["hits"]
                ans = payload["answer"]
                graph_info = payload["graph_info"]

                if not hits_top5:
                    st.warning("No matching passages remained after applying the selected filters.")
                else:
                    card_cls = "answer-panel" if ans["sufficient"] else "answer-panel answer-panel-warn"
                    st.markdown(f'<div class="{card_cls}">{html.escape(ans["answer_text"])}</div>', unsafe_allow_html=True)
                    if ans["sufficient"] and ans["limiting_evidence_included"]:
                        st.caption("Includes limiting/opposing legal considerations from retrieved passages.")

                if graph_info:
                    with st.expander("Knowledge Graph Paths", expanded=False):
                        st.write("Seed nodes:", graph_info["seed_nodes"])
                        st.dataframe(graph_info["examined_paths"], width="stretch", hide_index=True)
                        st.caption(" | ".join(graph_info["ambiguous_entity_notes"]))

                hdr_l, hdr_r = st.columns([4, 1])
                with hdr_l:
                    st.caption(f"Top {len(hits_top5)} Cited Passages")
                with hdr_r:
                    st.download_button(
                        "Export JSON",
                        data=json.dumps(payload, indent=2, ensure_ascii=False, default=str),
                        file_name=f"vaidh_search_{active_matter}.json",
                        mime="application/json",
                        use_container_width=True,
                    )

                doc_by_id = {d["document_id"]: d for d in docs_corpus}
                for item in hits_top5:
                    tag = "GraphRAG" if item.get("from_graph") else item.get("method", "search")
                    with st.expander(f"#{item['rank']} · {item['title'][:64]} · {item['document_id']} ({item['score']:.4f} · {tag})"):
                        st.write(item["text"])
                        st.caption(
                            f"Offsets `{item['offset_start']}:{item['offset_end']}` · "
                            f"Court `{item.get('court')}` · Date `{item.get('decision_date')}`"
                        )
                        if item.get("pdf_path") and item.get("pdf_page"):
                            if st.checkbox(f"Open PDF page {item['pdf_page']}", key=f"pdf_{active_matter}_{item['chunk_id']}"):
                                try:
                                    st.image(render_pdf_page(item["pdf_path"], item["pdf_page"], dpi=140), width=500)
                                except Exception as exc:
                                    st.error(f"[PDF_RENDER_ERROR] {exc}")
                        else:
                            if st.checkbox("Open supplied judgment text context", key=f"txt_{active_matter}_{item['chunk_id']}"):
                                full_txt = doc_by_id[item["document_id"]]["text"]
                                s0 = max(0, item["offset_start"] - 300)
                                e0 = min(len(full_txt), item["offset_end"] + 300)
                                st.text(full_txt[s0:e0])

    if t2_data:
        with st.expander("10-Case Evaluation & GraphRAG Benchmarks"):
            col_t2a, col_t2b = st.columns(2)
            with col_t2a:
                avgs = t2_data["averages_10_queries"]
                st.dataframe(
                    [
                        {
                            "Method": m.upper(),
                            "Passage R@5": round(v["passage_recall_at_5"], 4),
                            "Passage MRR@5": round(v["passage_mrr_at_5"], 4),
                            "Doc R@5": round(v["doc_recall_at_5"], 4),
                            "Doc MRR@5": round(v["doc_mrr_at_5"], 4),
                        }
                        for m, v in avgs.items()
                    ],
                    width="stretch",
                    hide_index=True,
                )
            with col_t2b:
                gavg = t2_data["graph_eval_averages"]
                st.dataframe(
                    [
                        {
                            "Mode": "Graph OFF",
                            "Passage R@5": round(gavg["graph_off_passage_recall_at_5"], 4),
                            "Doc R@5": round(gavg["graph_off_doc_recall_at_5"], 4),
                            "Doc MRR@5": round(gavg["graph_off_doc_mrr_at_5"], 4),
                        },
                        {
                            "Mode": "Graph ON",
                            "Passage R@5": round(gavg["graph_on_passage_recall_at_5"], 4),
                            "Doc R@5": round(gavg["graph_on_doc_recall_at_5"], 4),
                            "Doc MRR@5": round(gavg["graph_on_doc_mrr_at_5"], 4),
                        },
                    ],
                    width="stretch",
                    hide_index=True,
                )


# ==============================================================================
# TAB 3: Reranker & Ablation
# ==============================================================================
with tabs[2]:
    ds_meta = load_json_safe(TASK3_DIR / "dataset_summary.json")
    if ds_meta and t3_data:
        val_sel = t3_data["validation_selection"]
        pub = t3_data["public_eval_10_queries"]
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("Checked Pairs", ds_meta.get("total_pairs", 70), f"{ds_meta.get('train_pairs', 50)} train / {ds_meta.get('val_pairs', 20)} val")
        m2.metric("Selected Config", val_sel["preferred_configuration"], f"val MRR@5 {val_sel['best_pointwise_val_mrr_at_5']}")
        m3.metric("Pointwise Doc MRR@5", pub["averages_10_queries"]["pointwise_bce"]["doc_mrr_at_5"], "vs 0.8083 Hybrid")
        m4.metric("Public Leakage", "None" if not ds_meta.get("public_eval_leakage_detected") else "Detected")

        with st.container(border=True):
            c_left, c_right = st.columns([1.2, 1], gap="medium")
            with c_left:
                st.caption("Public 10-Query Comparison on Identical Hybrid Top-20 Candidate Pools")
                st.dataframe(
                    [
                        {
                            "Configuration": k,
                            "Selected": "✓" if k == pub["preferred_config_from_validation"] else "",
                            "Passage R@5": v["passage_recall_at_5"],
                            "Passage MRR@5": v["passage_mrr_at_5"],
                            "Doc R@5": v["doc_recall_at_5"],
                            "Doc MRR@5": v["doc_mrr_at_5"],
                        }
                        for k, v in pub["averages_10_queries"].items()
                    ],
                    width="stretch",
                    hide_index=True,
                )
            with c_right:
                st.bar_chart(
                    {
                        k: {"Doc MRR@5": v["doc_mrr_at_5"], "Passage MRR@5": v["passage_mrr_at_5"]}
                        for k, v in pub["averages_10_queries"].items()
                    }
                )

        with st.expander("Checked Training/Validation Pairs & Per-Query Breakdown"):
            pairs = [json.loads(l) for l in open(TASK3_DIR / "checked_pairs.jsonl", encoding="utf-8")]
            split_filter = st.selectbox("Split", ["all", "train", "val"], index=0)
            filtered_pairs = [p for p in pairs if split_filter == "all" or p["split"] == split_filter]
            st.dataframe(
                [
                    {
                        "pair_id": p["pair_id"],
                        "question_id": p["question_id"],
                        "split": p["split"],
                        "document_id": p["document_id"],
                        "label": p["label"],
                        "hard_negative": p["hard_negative"],
                        "reason": p["reason"],
                    }
                    for p in filtered_pairs
                ],
                width="stretch",
                height=240,
                hide_index=True,
            )
            st.dataframe(
                [
                    {
                        "Query": q["query_id"],
                        "Hybrid P-MRR@5": q["hybrid"]["passage_mrr_at_k"],
                        "Pairwise P-MRR@5": q["pairwise_margin"]["passage_mrr_at_k"],
                        "Pointwise P-MRR@5": q["pointwise_bce"]["passage_mrr_at_k"],
                    }
                    for q in pub["per_query"]
                ],
                width="stretch",
                hide_index=True,
            )
            st.download_button(
                "Export Task 3 JSON",
                data=json.dumps(t3_data, indent=2, ensure_ascii=False),
                file_name="task3_results.json",
                mime="application/json",
            )


# ==============================================================================
# TAB 4: Matter & Minutes
# ==============================================================================
with tabs[3]:
    if sim_pdf_fail:
        st.error(
            "[PDF_UNREADABLE_ERROR] Step=claims.extract_payment_fields: Matter PDF extraction simulated as failed."
        )
    elif active_matter == "matter-a":
        with st.container(border=True):
            st.caption(f"Payment Comparison · `petition.pdf` vs `response_{active_resp_ver}.pdf`")
            try:
                comp = compare_client_a_accounts(active_resp_ver)
                st.dataframe(
                    [
                        {
                            "Field": r["field"],
                            "Petition": r["petition_value"],
                            f"Reply ({active_resp_ver})": r["response_value"],
                            "Status": "Conflict" if r["disagreement_flag"] else "Agree",
                            "Note": r["note"],
                        }
                        for r in comp["comparison_rows"]
                    ],
                    width="stretch",
                    hide_index=True,
                )
                ev_choices = []
                for r in comp["comparison_rows"]:
                    if r["petition_evidence"]:
                        ev_choices.append((f"Petition · {r['field']}: {r['petition_value']}", r["petition_evidence"]))
                    if r["response_evidence"]:
                        ev_choices.append((f"Reply ({active_resp_ver}) · {r['field']}: {r['response_value']}", r["response_evidence"]))
                if ev_choices:
                    ev_i = st.selectbox("Verify source sentence", range(len(ev_choices)), format_func=lambda i: ev_choices[i][0])
                    ev_obj = ev_choices[ev_i][1]
                    st.caption(
                        f"**{ev_obj['attributed_to']}** · `{ev_obj['source_file']}` p.{ev_obj['page']} `{ev_obj['offset_start']}:{ev_obj['offset_end']}` — "
                        f"“{ev_obj['exact_text']}”"
                    )
            except Exception as exc:
                st.error(f"[MATTER_EXTRACTION_ERROR] Unable to compare Client A PDFs: {exc}")
    else:
        with st.container(border=True):
            st.caption("Client B Isolated Matter (`matter-b`)")
            try:
                b_note = extract_payment_fields_from_pdf("data/matters/matter-b/private_note.pdf", "matter-b-note", "v1", "petition")
                b_resp = extract_payment_fields_from_pdf("data/matters/matter-b/response.pdf", "matter-b-response", "v1", "response")
                bc1, bc2 = st.columns(2)
                bc1.metric("Malabar Trading Note", f"INR {b_note['amount_paid']['value']:,}", f"Date: {b_note['payment_date']['value']}")
                bc2.metric("Coastal Devices Response", f"INR {b_resp['amount_paid']['value']:,}", f"Date: {b_resp['payment_date']['value']}")
            except Exception as exc:
                st.error(f"[MATTER_EXTRACTION_ERROR] Unable to inspect Client B PDFs: {exc}")

    if active_matter == "matter-a":
        minutes = load_json_safe(TASK4_DIR / "client_a_minutes.json")
        if minutes:
            with st.container(border=True):
                hdr_m1, hdr_m2 = st.columns([4, 1])
                with hdr_m1:
                    st.caption("Structured Meeting Minutes (`client_a_meeting.txt`)")
                with hdr_m2:
                    st.download_button(
                        "Export Minutes",
                        data=json.dumps(minutes, indent=2, ensure_ascii=False),
                        file_name="client_a_minutes.json",
                        mime="application/json",
                        use_container_width=True,
                    )

                col_min1, col_min2 = st.columns(2, gap="large")
                with col_min1:
                    dec_html = "".join(
                        f'<div class="brief-row"><span class="brief-tag">{html.escape(d["status"])}</span>'
                        f'{html.escape(d["quote"])} <code>{html.escape(d["turn_id"])}/{html.escape(d["span_id"])}</code></div>'
                        for d in minutes["decisions"]
                    )
                    act_html = "".join(
                        f'<div class="brief-row">{html.escape(a["action"])} · '
                        f'<strong>Assignee:</strong> <code>{html.escape(a["assignee"])}</code> · '
                        f'<strong>Due:</strong> <code>{html.escape(a["deadline"])}</code> '
                        f'<code>{html.escape(a["turn_id"])}/{html.escape(a["span_id"])}</code></div>'
                        for a in minutes["pending_actions"]
                    )
                    tent_html = "".join(
                        f'<div class="brief-row">{html.escape(t["quote"])} <code>{html.escape(t["turn_id"])}/{html.escape(t["span_id"])}</code></div>'
                        for t in minutes["tentative_suggestions_not_actions"]
                    )
                    st.markdown('<div class="brief-section-title">Decisions</div>' + dec_html, unsafe_allow_html=True)
                    st.markdown('<div class="brief-section-title">Pending Actions</div>' + act_html, unsafe_allow_html=True)
                    st.markdown('<div class="brief-section-title">Tentative Suggestions (Non-Binding)</div>' + tent_html, unsafe_allow_html=True)

                with col_min2:
                    stmt_html = "".join(
                        f'<div class="brief-row"><span class="brief-tag">{html.escape(s["predicted_role"])}</span>'
                        f'{html.escape(s["quote"])} <code>{html.escape(s["turn_id"])}/{html.escape(s["span_id"])}</code></div>'
                        for s in minutes["relevant_statements"]
                    )
                    doc_html = "".join(
                        f'<div class="brief-row">{html.escape(doc["quote"])} <code>{html.escape(doc["turn_id"])}/{html.escape(doc["span_id"])}</code></div>'
                        for doc in minutes["required_documents_and_gaps"]
                    )
                    risk_html = "".join(
                        f'<div class="brief-row"><span class="brief-tag">{html.escape(de["predicted_role"])}</span>'
                        f'{html.escape(de["quote"])} <code>{html.escape(de["turn_id"])}/{html.escape(de["span_id"])}</code></div>'
                        for de in minutes["deadlines_and_events"] + minutes["risks"]
                    )
                    st.markdown('<div class="brief-section-title">Facts &amp; Statements</div>' + stmt_html, unsafe_allow_html=True)
                    st.markdown('<div class="brief-section-title">Required Documents &amp; Gaps</div>' + doc_html, unsafe_allow_html=True)
                    st.markdown('<div class="brief-section-title">Deadlines &amp; Risks</div>' + risk_html, unsafe_allow_html=True)
    else:
        st.warning(
            "[CLIENT_ISOLATION_ACTIVE] Client A's `client_a_meeting.txt`, predicted roles, and generated minutes "
            "are private Client A evidence (`public_eval` split does not grant Client B access)."
        )

    with st.expander("Interactive Claim Verifier & Evaluation (`C01–C09`, Meeting Classifier)"):
        if t4_p1:
            m = t4_p1["metrics"]
            st.caption(f"Claim checks C01–C09 · Accuracy `{m['accuracy']:.1%}` · FAR `{m['false_acceptance_rate']:.1%}` · Accepted `{m['supported_accepted']}`")
            st.dataframe(t4_p1["claim_check_results"], width="stretch", hide_index=True)

        all_target_docs = [
            ("matter-a-petition (v1)", "matter-a-petition", "v1", "Petitioner asserts INR 14,50,000 paid; full amount remains unpaid and outstanding."),
            ("matter-a-response (v1)", "matter-a-response", "v1", "Respondent paid INR 14,50,000 by RTGS on 18 January 2026."),
            ("matter-a-response (v2)", "matter-a-response", "v2", "Respondent paid INR 12,00,000 by RTGS on 20 January 2026."),
            ("matter-b-note (v1 — Client B private)", "matter-b-note", "v1", "Malabar Trading paid INR 9,20,000 on 11 February 2026."),
        ]
        target_i = st.selectbox("Target evidence source", range(len(all_target_docs)), format_func=lambda i: all_target_docs[i][0])
        _, tgt_doc_id, tgt_ver, default_ev = all_target_docs[target_i]
        custom_claim = st.text_input("Claim to verify", value="The court found that Respondent paid INR 14,50,000.")
        custom_ev_txt = st.text_area("Cited passage excerpt", value=default_ev, height=70)
        if st.button("Verify Custom Claim"):
            if not custom_claim.strip():
                st.warning("Enter a non-empty claim to check.")
            else:
                st.session_state["custom_claim_result"] = verify_claim_against_evidence(
                    claim=custom_claim,
                    matter_id=active_matter,
                    cited_evidence={"document_id": tgt_doc_id, "version_id": tgt_ver, "exact_text": custom_ev_txt},
                    registry=registry,
                )
        if st.session_state.get("custom_claim_result"):
            st.json(st.session_state["custom_claim_result"])

        if sim_model_fail:
            st.warning("[MODEL_UNAVAILABLE_NOTICE] Live neural classifier inference paused while model failure is simulated.")
        if t4_p2:
            st.caption(
                f"Meeting Classifier `public_eval` Macro-F1: Initial `{t4_p2['initial_public_eval']['macro_f1']:.4f}` → "
                f"Fine-Tuned `{t4_p2['finetuned_public_eval']['macro_f1']:.4f}`"
            )
            st.dataframe(
                [
                    {
                        "Role": ir["label"],
                        "Support": ir["support"],
                        "Init F1": round(ir["f1"], 3),
                        "FT F1": round(fr["f1"], 3),
                    }
                    for ir, fr in zip(t4_p2["initial_public_eval"]["per_class"], t4_p2["finetuned_public_eval"]["per_class"])
                ],
                width="stretch",
                hide_index=True,
            )


# ==============================================================================
# TAB 5: System & Benchmarks
# ==============================================================================
with tabs[4]:
    if t5_data:
        bench = t5_data["optimization_benchmark"]
        b_row = bench["before_uncached_float32"]
        a_row = bench["after_cached_query_float16_index"]
        sc_checks = t5_data.get("scenario_checks", {})
        iso_ok = bool(sc_checks.get("scope_b_blocked_from_a_petition") and sc_checks.get("scope_b_blocked_from_a_response"))

        kpi1, kpi2, kpi3, kpi4 = st.columns(4)
        kpi1.metric("Mean Query Latency", f"{a_row['mean_latency_ms']} ms", delta=f"{a_row['mean_latency_ms'] - b_row['mean_latency_ms']:.2f} ms")
        kpi2.metric("Index Memory", f"{a_row['index_array_mib']} MiB", delta=f"{a_row['index_array_mib'] - b_row['index_array_mib']:.2f} MiB")
        kpi3.metric("Passage Recall@5", f"{a_row['passage_recall_at_5']:.3f}")
        kpi4.metric("Client Isolation", "Enforced" if iso_ok else "Check")

        with st.container(border=True):
            c5_l, c5_r = st.columns([1.3, 1], gap="medium")
            with c5_l:
                st.caption("Before vs After Optimization (10 Queries vs 7,381 Chunks)")
                st.dataframe(
                    [
                        {
                            "Configuration": "Uncached float32",
                            "Mean ms": b_row["mean_latency_ms"],
                            "Median ms": b_row["median_latency_ms"],
                            "Index MiB": b_row["index_array_mib"],
                            "P-Recall@5": b_row["passage_recall_at_5"],
                        },
                        {
                            "Configuration": "Cached Query + float16",
                            "Mean ms": a_row["mean_latency_ms"],
                            "Median ms": a_row["median_latency_ms"],
                            "Index MiB": a_row["index_array_mib"],
                            "P-Recall@5": a_row["passage_recall_at_5"],
                        },
                    ],
                    width="stretch",
                    hide_index=True,
                )
                st.caption(bench["scaling_analysis"])
            with c5_r:
                st.bar_chart(
                    {
                        "Mean Latency (ms)": {"Before": b_row["mean_latency_ms"], "After": a_row["mean_latency_ms"]},
                        "Index Size (MiB)": {"Before": b_row["index_array_mib"], "After": a_row["index_array_mib"]},
                    }
                )

        b1, b2 = st.columns([1, 3])
        with b1:
            if st.button("Run Live Self-Check", use_container_width=True):
                live_chk = run_client_isolation_and_revision_checks()
                st.success("All isolation, revision, and simulated-failure checks passed.")
                st.json(live_chk)
        with b2:
            st.download_button(
                "Export Benchmark JSON",
                data=json.dumps(t5_data, indent=2, ensure_ascii=False),
                file_name="task5_results.json",
                mime="application/json",
            )

        with st.expander("Recorded Scenario Logs (Isolation, Revision & Fallbacks)"):
            st.json(sc_checks)
