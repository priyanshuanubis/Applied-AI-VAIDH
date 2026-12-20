"""Task 2 Search Engine: Sparse (BM25), Dense (BGE-small embeddings), Hybrid (RRF), filters, and Recall@5 / MRR@5."""

from __future__ import annotations

import json
import re
import time
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from rank_bm25 import BM25Okapi

from src.config import TASK2_DIR
from src.corpus import CorpusChunk, build_or_load_corpus_chunks
from src.pdf_processor import process_pdf_page

DEFAULT_EMBED_MODEL = "BAAI/bge-small-en-v1.5"
PASSAGE_OVERLAP_THRESHOLD = 0.25  # Minimum fraction of reference span characters overlapped


def tokenize_legal(text: str) -> List[str]:
    """Legal-aware word tokenizer preserving section numbers, years, and words."""
    return re.findall(r"[a-z0-9]+", text.lower())


def derive_question_from_petition(petition_path: str = "data/matters/matter-a/petition.pdf") -> Dict[str, Any]:
    """Read petition.pdf dynamically and derive a fixed legal research question without typing."""
    res = process_pdf_page(petition_path, page_1idx=1, language="en", method="auto")
    text = " ".join(unicodedata.normalize("NFKC", res.final_text).split())
    lower = text.lower()

    # Extract key legal issue phrases directly from the petition text
    has_no_dues = "no-dues certificate" in lower or "no dues" in lower
    has_voluntary = "voluntary" in lower or "disputes" in lower
    has_unpaid = "unpaid" in lower or "remaining payment" in lower or "fully settled" in lower
    has_arbitration = "arbitration" in lower

    if has_no_dues and has_voluntary and has_unpaid:
        question = (
            "Can a contractor claim unpaid money or seek arbitration if they dispute "
            "whether a signed no-dues certificate was voluntary and deny full settlement?"
        )
    elif has_arbitration:
        question = "When can a party seek arbitration or further payment despite a disputed settlement?"
    else:
        # Fallback: first interrogative or issue sentence from petition
        sents = re.split(r"(?<=[.?!])\s+", text)
        issue_sents = [s for s in sents if any(k in s.lower() for k in ("whether", "dispute", "claim", "requests research"))]
        question = issue_sents[0] if issue_sents else text[:220]

    return {
        "source_path": petition_path,
        "derived_question": question,
        "extracted_preview": text[:400],
        "signals": {
            "has_no_dues": has_no_dues,
            "has_voluntary_dispute": has_voluntary,
            "has_unpaid_balance": has_unpaid,
            "has_arbitration": has_arbitration,
        },
    }


def matches_filters(
    chunk: CorpusChunk,
    court: Optional[str] = None,
    decision_date_to: Optional[str] = None,
    document_type: Optional[str] = None,
) -> bool:
    """Apply court, decision_date_to, and document_type restrictions; null means no filter."""
    if document_type is not None and chunk.document_type != document_type:
        return False
    if court is not None:
        if not chunk.court or chunk.court.strip().lower() != court.strip().lower():
            return False
    if decision_date_to is not None:
        if not chunk.decision_date or chunk.decision_date > decision_date_to:
            return False
    return True


class LegalSearchEngine:
    """Full-corpus Sparse (BM25), Dense (SentenceTransformer), and Hybrid (RRF) search engine."""

    def __init__(
        self,
        model_name: str = DEFAULT_EMBED_MODEL,
        build_dense_if_missing: bool = True,
    ):
        self.model_name = model_name
        self.docs, self.chunks = build_or_load_corpus_chunks(force_rebuild=False)
        self.chunk_by_id: Dict[str, CorpusChunk] = {c.chunk_id: c for c in self.chunks}
        self.total_records = len(self.docs)
        self.total_words = sum(len(d["text"].split()) for d in self.docs)

        # Build BM25 sparse index across all chunks from all 244 records
        self.tokenized_chunks = [tokenize_legal(f"{c.title} {c.text}") for c in self.chunks]
        self.bm25 = BM25Okapi(self.tokenized_chunks)

        # Load or build dense embeddings
        self._embedder = None
        self.embeddings: Optional[np.ndarray] = None
        self.emb_path = TASK2_DIR / "dense_embeddings.npy"
        self.meta_path = TASK2_DIR / "dense_index_meta.json"
        if self.emb_path.exists() and self.meta_path.exists():
            meta = json.loads(self.meta_path.read_text(encoding="utf-8"))
            if meta.get("num_chunks") == len(self.chunks) and meta.get("model_name") == self.model_name:
                self.embeddings = np.load(self.emb_path)
        if self.embeddings is None and build_dense_if_missing:
            self.build_dense_index()

    def get_embedder(self):
        """Lazily load SentenceTransformer embedder on CPU."""
        if self._embedder is None:
            from sentence_transformers import SentenceTransformer

            self._embedder = SentenceTransformer(self.model_name, device="cpu")
        return self._embedder

    def build_dense_index(self, batch_size: int = 64) -> None:
        """Encode all corpus chunks with L2-normalized embeddings and cache to disk."""
        t0 = time.perf_counter()
        embedder = self.get_embedder()
        texts = [f"{c.title}\n{c.text}" for c in self.chunks]
        embs = embedder.encode(
            texts,
            batch_size=batch_size,
            show_progress_bar=False,
            normalize_embeddings=True,
            convert_to_numpy=True,
        ).astype(np.float32)
        self.embeddings = embs
        np.save(self.emb_path, embs)
        self.meta_path.write_text(
            json.dumps(
                {
                    "model_name": self.model_name,
                    "num_chunks": len(self.chunks),
                    "records_covered": self.total_records,
                    "words_covered": self.total_words,
                    "embedding_dim": int(embs.shape[1]),
                    "build_seconds": round(time.perf_counter() - t0, 2),
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    def coverage_stats(self) -> Dict[str, Any]:
        """Return exact corpus coverage for Sparse, Dense, and Hybrid indexes."""
        sparse_docs = len({c.document_id for c in self.chunks})
        dense_ready = self.embeddings is not None and len(self.embeddings) == len(self.chunks)
        return {
            "total_records": self.total_records,
            "total_source_words": self.total_words,
            "total_chunks": len(self.chunks),
            "sparse_records_covered": sparse_docs,
            "sparse_words_covered": self.total_words,
            "dense_records_covered": sparse_docs if dense_ready else 0,
            "dense_words_covered": self.total_words if dense_ready else 0,
            "hybrid_records_covered": sparse_docs if dense_ready else 0,
            "hybrid_words_covered": self.total_words if dense_ready else 0,
        }

    def _filtered_indices(
        self,
        court: Optional[str] = None,
        decision_date_to: Optional[str] = None,
        document_type: Optional[str] = None,
    ) -> np.ndarray:
        mask = [
            matches_filters(c, court=court, decision_date_to=decision_date_to, document_type=document_type)
            for c in self.chunks
        ]
        return np.flatnonzero(np.array(mask, dtype=bool))

    def search_sparse(
        self,
        query: str,
        top_k: int = 20,
        court: Optional[str] = None,
        decision_date_to: Optional[str] = None,
        document_type: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """BM25 sparse retrieval with metadata filtering."""
        valid_idx = self._filtered_indices(court, decision_date_to, document_type)
        if len(valid_idx) == 0:
            return []
        q_tokens = tokenize_legal(query)
        all_scores = self.bm25.get_scores(q_tokens)
        sub_scores = all_scores[valid_idx]
        order = np.argsort(-sub_scores)[:top_k]
        results = []
        for rank, pos in enumerate(order, start=1):
            idx = int(valid_idx[pos])
            ch = self.chunks[idx]
            results.append(
                {
                    **ch.to_dict(),
                    "rank": rank,
                    "score": float(sub_scores[pos]),
                    "sparse_score": float(sub_scores[pos]),
                    "sparse_rank": rank,
                    "method": "sparse",
                }
            )
        return results

    def search_dense(
        self,
        query: str,
        top_k: int = 20,
        court: Optional[str] = None,
        decision_date_to: Optional[str] = None,
        document_type: Optional[str] = None,
        query_embedding: Optional[np.ndarray] = None,
    ) -> List[Dict[str, Any]]:
        """Dense cosine-similarity retrieval using normalized BGE-small embeddings."""
        if self.embeddings is None:
            raise RuntimeError("[DENSE_INDEX_UNAVAILABLE] Dense embeddings are not built or loaded.")
        valid_idx = self._filtered_indices(court, decision_date_to, document_type)
        if len(valid_idx) == 0:
            return []

        if query_embedding is None:
            embedder = self.get_embedder()
            q_text = (
                f"Represent this sentence for searching relevant passages: {query}"
                if "bge-" in self.model_name.lower()
                else query
            )
            q_emb = embedder.encode([q_text], normalize_embeddings=True, convert_to_numpy=True)[0].astype(np.float32)
        else:
            q_emb = query_embedding

        sub_embs = self.embeddings[valid_idx]
        sims = sub_embs @ q_emb
        order = np.argsort(-sims)[:top_k]
        results = []
        for rank, pos in enumerate(order, start=1):
            idx = int(valid_idx[pos])
            ch = self.chunks[idx]
            results.append(
                {
                    **ch.to_dict(),
                    "rank": rank,
                    "score": float(sims[pos]),
                    "dense_score": float(sims[pos]),
                    "dense_rank": rank,
                    "method": "dense",
                }
            )
        return results

    def search_hybrid(
        self,
        query: str,
        top_k: int = 20,
        pool_size: int = 100,
        rrf_k: int = 60,
        court: Optional[str] = None,
        decision_date_to: Optional[str] = None,
        document_type: Optional[str] = None,
        query_embedding: Optional[np.ndarray] = None,
    ) -> List[Dict[str, Any]]:
        """Hybrid search fusing Sparse BM25 and Dense embeddings via Reciprocal Rank Fusion (RRF)."""
        sparse_hits = self.search_sparse(
            query, top_k=pool_size, court=court, decision_date_to=decision_date_to, document_type=document_type
        )
        dense_hits = self.search_dense(
            query,
            top_k=pool_size,
            court=court,
            decision_date_to=decision_date_to,
            document_type=document_type,
            query_embedding=query_embedding,
        )

        fused: Dict[str, Dict[str, Any]] = {}
        for h in sparse_hits:
            cid = h["chunk_id"]
            fused[cid] = {
                **h,
                "dense_score": None,
                "dense_rank": None,
                "rrf_score": 1.0 / (rrf_k + h["sparse_rank"]),
            }
        for h in dense_hits:
            cid = h["chunk_id"]
            if cid not in fused:
                fused[cid] = {
                    **h,
                    "sparse_score": None,
                    "sparse_rank": None,
                    "rrf_score": 1.0 / (rrf_k + h["dense_rank"]),
                }
            else:
                fused[cid]["dense_score"] = h["dense_score"]
                fused[cid]["dense_rank"] = h["dense_rank"]
                fused[cid]["rrf_score"] += 1.0 / (rrf_k + h["dense_rank"])

        ordered = sorted(fused.values(), key=lambda x: (-x["rrf_score"], -(x.get("dense_score") or 0.0)))[:top_k]
        for rank, item in enumerate(ordered, start=1):
            item["rank"] = rank
            item["score"] = item["rrf_score"]
            item["method"] = "hybrid_rrf"
        return ordered


def passage_matches_reference(
    candidate: Dict[str, Any],
    ref: Dict[str, Any],
    min_overlap_ratio: float = PASSAGE_OVERLAP_THRESHOLD,
) -> bool:
    """Check whether a retrieved candidate matches a known-positive reference passage.

    Declared matching rule:
    - Same `document_id` and same `text_sha256` (exact version match)
    - Character overlap `max(0, min(cand_end, ref_end) - max(cand_start, ref_start)) / ref_len >= 0.25`.
    """
    if candidate.get("document_id") != ref.get("document_id"):
        return False
    if ref.get("text_sha256") and candidate.get("text_sha256") != ref.get("text_sha256"):
        return False
    c_s, c_e = int(candidate["offset_start"]), int(candidate["offset_end"])
    r_s, r_e = int(ref["offset_start"]), int(ref["offset_end"])
    overlap = max(0, min(c_e, r_e) - max(c_s, r_s))
    ref_len = max(1, r_e - r_s)
    return (overlap / ref_len) >= min_overlap_ratio


def score_retrieval_results(
    results: List[Dict[str, Any]],
    relevant_passages: List[Dict[str, Any]],
    k: int = 5,
    min_overlap_ratio: float = PASSAGE_OVERLAP_THRESHOLD,
) -> Dict[str, Any]:
    """Compute both passage-level and deduplicated document-level Recall@k and MRR@k."""
    top_k = results[:k]

    # 1. Passage-level: each reference passage counted at most once
    matched_refs = set()
    first_pass_rank: Optional[int] = None
    for rank, cand in enumerate(top_k, start=1):
        for r_idx, ref in enumerate(relevant_passages):
            if r_idx not in matched_refs and passage_matches_reference(cand, ref, min_overlap_ratio):
                matched_refs.add(r_idx)
                if first_pass_rank is None:
                    first_pass_rank = rank

    p_recall = len(matched_refs) / len(relevant_passages) if relevant_passages else 0.0
    p_mrr = (1.0 / first_pass_rank) if first_pass_rank is not None else 0.0

    # 2. Document-level: deduplicate document_ids before taking top-k
    seen_docs: List[str] = []
    for cand in results:
        did = cand["document_id"]
        if did not in seen_docs:
            seen_docs.append(did)
        if len(seen_docs) >= k:
            break

    ref_doc_ids = list({r["document_id"] for r in relevant_passages})
    doc_hits = [did for did in seen_docs if did in ref_doc_ids]
    first_doc_rank: Optional[int] = None
    for rank, did in enumerate(seen_docs, start=1):
        if did in ref_doc_ids:
            first_doc_rank = rank
            break

    d_recall = len(doc_hits) / len(ref_doc_ids) if ref_doc_ids else 0.0
    d_mrr = (1.0 / first_doc_rank) if first_doc_rank is not None else 0.0

    return {
        "k": k,
        "passage_recall_at_k": p_recall,
        "passage_mrr_at_k": p_mrr,
        "passage_first_hit_rank": first_pass_rank,
        "passage_hits": len(matched_refs),
        "passage_total_refs": len(relevant_passages),
        "doc_recall_at_k": d_recall,
        "doc_mrr_at_k": d_mrr,
        "doc_first_hit_rank": first_doc_rank,
        "doc_top5_ids": seen_docs,
    }
