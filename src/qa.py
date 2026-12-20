"""Task 2 Automatic Cited Answer Generator (3-5 sentences, opposing evidence, insufficiency detection)."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from src.search import tokenize_legal


def _split_sentences(text: str) -> List[str]:
    clean = " ".join(text.split())
    sents = re.split(r"(?<=[.?!])\s+(?=[A-Z0-9(\[\"'])", clean)
    return [s.strip() for s in sents if len(s.strip().split()) >= 6]


def _sentence_relevance(
    sentence: str,
    q_tokens: set[str],
    passage_rank: int,
) -> tuple[float, float]:
    s_tokens = set(tokenize_legal(sentence))
    if not s_tokens:
        return 0.0, 0.0
    overlap = len(q_tokens & s_tokens) / max(len(q_tokens), 1)
    if overlap == 0.0:
        return 0.0, 0.0
    # Slight bonus for legal operative markers and higher passage rank only when topical overlap exists
    legal_bonus = 0.15 if any(
        w in sentence.lower()
        for w in ("section", "entitled", "reasonable", "compensation", "not", "bar", "barred", "dispute", "prove", "court", "held", "voluntary", "coercion")
    ) else 0.0
    rank_bonus = 0.15 / passage_rank
    return overlap + legal_bonus + rank_bonus, overlap


def _is_limiting_or_opposing(sentence: str) -> bool:
    low = sentence.lower()
    cues = (
        "not barred",
        "cannot be",
        "binding and valid",
        "voluntary",
        "no threat",
        "no coercion",
        "free choice",
        "limiting",
        "except",
        "unless",
        "however",
        "not exceeding",
        "does not lead to",
        "mere failure",
        "refuse",
        "time-barred",
        "timebarred",
    )
    return any(c in low for c in cues)


def generate_cited_answer(
    question: str,
    passages: List[Dict[str, Any]],
    max_sentences: int = 5,
    min_overlap_threshold: float = 0.12,
) -> Dict[str, Any]:
    """Produce a 3-5 sentence cited answer from retrieved passages, surfacing limiting evidence or insufficiency."""
    if not passages:
        return {
            "sufficient": False,
            "answer_text": "The supplied sources returned no matching passages under the active filters, so the question cannot be answered from the available records.",
            "sentences": [],
            "limiting_evidence_included": False,
        }

    q_tokens = {
        t
        for t in tokenize_legal(question)
        if t not in {"what", "when", "where", "which", "does", "can", "how", "the", "and", "for", "from", "with", "that", "this", "into", "about", "there", "their", "they"}
    }

    scored_sents: List[Dict[str, Any]] = []
    seen_texts = set()
    for rank, p in enumerate(passages[:8], start=1):
        for sent in _split_sentences(p["text"]):
            key = sent[:80].lower()
            if key in seen_texts:
                continue
            seen_texts.add(key)
            rel, lex_ov = _sentence_relevance(sent, q_tokens, rank)
            scored_sents.append(
                {
                    "sentence": sent,
                    "score": rel,
                    "lexical_overlap": lex_ov,
                    "document_id": p["document_id"],
                    "title": p.get("title", p["document_id"]),
                    "chunk_id": p["chunk_id"],
                    "offset_start": p["offset_start"],
                    "offset_end": p["offset_end"],
                    "pdf_page": p.get("pdf_page"),
                    "pdf_path": p.get("pdf_path"),
                    "from_graph": bool(p.get("from_graph", False)),
                    "is_limiting": _is_limiting_or_opposing(sent),
                }
            )

    if not scored_sents:
        return {
            "sufficient": False,
            "answer_text": "The retrieved passages do not contain complete sentences sufficient to answer this question.",
            "sentences": [],
            "limiting_evidence_included": False,
        }

    scored_sents.sort(key=lambda x: -x["score"])
    best_lex = max(s["lexical_overlap"] for s in scored_sents)
    if best_lex < min_overlap_threshold:
        return {
            "sufficient": False,
            "answer_text": (
                "Insufficient evidence in the supplied sources: the retrieved passages do not directly address "
                f"the key terms of the question (best lexical overlap={best_lex:.2f})."
            ),
            "sentences": [],
            "limiting_evidence_included": False,
        }

    # Select diverse sentences (preferring distinct documents and at least one limiting/opposing sentence if available)
    selected: List[Dict[str, Any]] = []
    used_docs: Dict[str, int] = {}
    for item in scored_sents:
        if len(selected) >= max_sentences - 1:
            break
        if used_docs.get(item["document_id"], 0) >= 2:
            continue
        selected.append(item)
        used_docs[item["document_id"]] = used_docs.get(item["document_id"], 0) + 1

    # Ensure limiting/opposing evidence or graph evidence is represented if present
    has_limiting = any(s["is_limiting"] for s in selected)
    if not has_limiting:
        lim_cand = next((s for s in scored_sents if s["is_limiting"] and s not in selected), None)
        if lim_cand is not None:
            selected.append(lim_cand)
            has_limiting = True

    # Fill up to min(max_sentences, len(scored_sents))
    for item in scored_sents:
        if len(selected) >= max_sentences:
            break
        if item not in selected:
            selected.append(item)

    # Format 3-5 sentences with inline citations
    formatted_parts = []
    for idx, s in enumerate(selected, start=1):
        tag = f"[{s['document_id']}" + (f" p.{s['pdf_page']}" if s.get("pdf_page") else "") + (" (Graph)" if s.get("from_graph") else "") + "]"
        formatted_parts.append(f"{s['sentence']} {tag}")

    return {
        "sufficient": True,
        "answer_text": " ".join(formatted_parts),
        "sentences": selected,
        "limiting_evidence_included": has_limiting,
    }
