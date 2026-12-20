"""Task 1 legal corpus loader and exact-offset passage chunker (244 records / 1,000,000 words)."""

from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

from src.config import CLEAN_CORPUS_DIR, TASK1_DIR


@dataclass
class CorpusChunk:
    """A passage chunk preserving exact zero-based Unicode offsets into the untouched source document."""

    chunk_id: str
    document_id: str
    case_family_id: str
    split: str
    document_type: str
    title: str
    court: Optional[str]
    decision_date: Optional[str]
    text_sha256: str
    offset_start: int
    offset_end: int
    text: str
    word_count: int
    pdf_page: Optional[int] = None
    pdf_path: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def load_corpus_documents() -> List[Dict[str, Any]]:
    """Load all 244 clean_corpus records and merge split metadata without altering text."""
    docs_path = CLEAN_CORPUS_DIR / "documents.jsonl"
    splits_path = CLEAN_CORPUS_DIR / "splits.jsonl"

    split_map: Dict[str, Dict[str, str]] = {}
    with open(splits_path, encoding="utf-8") as f:
        for line in f:
            row = json.loads(line)
            split_map[row["document_id"]] = row

    docs: List[Dict[str, Any]] = []
    with open(docs_path, encoding="utf-8") as f:
        for line in f:
            doc = json.loads(line)
            sp = split_map.get(doc["document_id"], {})
            doc["split"] = sp.get("split", "unknown")
            docs.append(doc)
    return docs


def _resolve_pdf_page(doc: Dict[str, Any], start: int, end: int) -> tuple[Optional[int], Optional[str]]:
    """Map a chunk offset range in a statutory extract to its physical PDF page and file path."""
    page_map = doc.get("page_map") or []
    if not page_map:
        return None, None
    mid = (start + end) // 2
    best_page = None
    for entry in page_map:
        if entry["offset_start"] <= mid <= entry["offset_end"]:
            best_page = entry["page"]
            break
    if best_page is None:
        # fallback to overlap
        for entry in page_map:
            if not (end <= entry["offset_start"] or start >= entry["offset_end"]):
                best_page = entry["page"]
                break

    doc_id = doc["document_id"]
    pdf_rel = None
    if doc_id == "statute-contract-extract":
        pdf_rel = "data/raw_pdfs/statute-contract_source_en.pdf"
    elif doc_id == "statute-arbitration-extract":
        pdf_rel = "data/raw_pdfs/statute-arbitration_source_en.pdf"
    elif doc_id == "statute-limitation-extract":
        pdf_rel = "data/raw_pdfs/statute-limitation_source_en.pdf"
    return best_page, pdf_rel


def _find_sentence_spans(text: str) -> List[tuple[int, int]]:
    """Split text into sentence/paragraph spans with exact character offsets in the untouched text."""
    spans: List[tuple[int, int]] = []
    # Split on paragraph breaks or sentence-ending punctuation followed by whitespace
    # Keep exact slices of original text so doc['text'][s:e] matches verbatim
    pattern = re.compile(r"(?:\n\s*\n+|(?<=[.?!।])\s+(?=[A-Z0-9(\[\"']))")
    last = 0
    for m in pattern.finditer(text):
        end = m.start()
        if end > last:
            seg = text[last:end]
            if seg.strip():
                spans.append((last, end))
        last = m.end()
    if last < len(text) and text[last:].strip():
        spans.append((last, len(text)))
    return spans


def chunk_document(
    doc: Dict[str, Any],
    target_words: int = 160,
    max_words: int = 220,
    overlap_sentences: int = 1,
) -> List[CorpusChunk]:
    """Chunk one document into overlapping sentence-aligned passages with exact character offsets."""
    text = doc["text"]
    sent_spans = _find_sentence_spans(text)
    if not sent_spans:
        return []

    # If a single sentence span is longer than max_words (e.g. unpunctuated block), sub-split on whitespace
    refined_spans: List[tuple[int, int]] = []
    for s, e in sent_spans:
        seg = text[s:e]
        words = list(re.finditer(r"\S+", seg))
        if len(words) <= max_words:
            refined_spans.append((s, e))
        else:
            step = target_words
            idx = 0
            while idx < len(words):
                sub_start = s + words[idx].start()
                end_word_idx = min(idx + max_words - 1, len(words) - 1)
                sub_end = s + words[end_word_idx].end()
                refined_spans.append((sub_start, sub_end))
                if end_word_idx == len(words) - 1:
                    break
                idx += step

    chunks: List[CorpusChunk] = []
    i = 0
    chunk_idx = 0
    while i < len(refined_spans):
        w_count = 0
        j = i
        while j < len(refined_spans):
            s_j, e_j = refined_spans[j]
            sent_w = len(text[s_j:e_j].split())
            if j > i and (w_count + sent_w) > max_words:
                break
            w_count += sent_w
            j += 1
            if w_count >= target_words:
                break

        c_start = refined_spans[i][0]
        c_end = refined_spans[j - 1][1]
        c_text = text[c_start:c_end]
        pdf_page, pdf_path = _resolve_pdf_page(doc, c_start, c_end)
        chunks.append(
            CorpusChunk(
                chunk_id=f"{doc['document_id']}__c{chunk_idx:04d}",
                document_id=doc["document_id"],
                case_family_id=doc["case_family_id"],
                split=doc.get("split", "unknown"),
                document_type=doc["document_type"],
                title=doc["title"],
                court=doc.get("court"),
                decision_date=doc.get("decision_date"),
                text_sha256=doc["text_sha256"],
                offset_start=c_start,
                offset_end=c_end,
                text=c_text,
                word_count=len(c_text.split()),
                pdf_page=pdf_page,
                pdf_path=pdf_path,
            )
        )
        chunk_idx += 1
        if j >= len(refined_spans):
            break
        next_i = max(i + 1, j - overlap_sentences)
        i = next_i

    return chunks


def build_or_load_corpus_chunks(force_rebuild: bool = False) -> tuple[List[Dict[str, Any]], List[CorpusChunk]]:
    """Build or load cached passage chunks for all 244 corpus records."""
    docs = load_corpus_documents()
    cache_path = TASK1_DIR / "corpus_chunks.jsonl"
    if cache_path.exists() and not force_rebuild:
        chunks: List[CorpusChunk] = []
        with open(cache_path, encoding="utf-8") as f:
            for line in f:
                chunks.append(CorpusChunk(**json.loads(line)))
        return docs, chunks

    chunks = []
    for doc in docs:
        chunks.extend(chunk_document(doc))

    with open(cache_path, "w", encoding="utf-8") as f:
        for ch in chunks:
            f.write(json.dumps(ch.to_dict(), ensure_ascii=False) + "\n")

    return docs, chunks
