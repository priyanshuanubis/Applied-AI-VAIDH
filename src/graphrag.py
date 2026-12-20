"""Task 2 Part 2: Source-backed Knowledge Graph & GraphRAG over 12 public corpus records."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional, Tuple

import networkx as nx

from src.config import TASK2_DIR
from src.corpus import CorpusChunk
from src.search import matches_filters

# Fixed 12-record subset from the 244-record public corpus (judgments + 3 statutory extracts)
GRAPH_RECORD_IDS: List[str] = [
    "statute-contract-extract",
    "statute-arbitration-extract",
    "statute-limitation-extract",
    "sc-796c056cd27c4167",  # Fateh Chand vs Balkishan Das (1963) - Q01
    "sc-7e4e483983b04ca5",  # Maula Bux vs Union Of India (1969) - Q02
    "sc-26aa2adfaf277f30",  # Maula Bux vs Union Of India (Uoi) (1969) - similar name
    "sc-2438a5933b0f5db1",  # ONGC vs Saw Pipes (2003) - Q03
    "sc-efbf193a24e75f12",  # R.L. Kalathia vs State of Gujarat (2011) - Q04/Q10
    "sc-ab2a746e4d3deaf9",  # National Insurance vs Boghara Polyfab (2008) - Q10 opposing
    "sc-cda23a965265eca6",  # K.K. Modi vs K.N. Modi (1998) - Q08
    "sc-abaf0e20b5b849c1",  # BSNL vs Nortel Networks (2021) - Q06
    "sc-8fcec41b4f558d04",  # Satyabrata Ghose vs Mugneeram (1953) - Q07
]

# Three chosen evaluation cases including Q09
GRAPH_EVAL_QUERY_IDS = ["Q01", "Q09", "Q10"]


def _find_supporting_span(text: str, pattern: str, window_before: int = 80, window_after: int = 180) -> Optional[Tuple[int, int, str]]:
    """Locate an exact verbatim supporting passage in doc['text'] with zero-based offsets."""
    m = re.search(pattern, text, re.IGNORECASE | re.DOTALL)
    if not m:
        return None
    s = max(0, m.start() - window_before)
    e = min(len(text), m.end() + window_after)
    return s, e, text[s:e]


class LegalKnowledgeGraph:
    """Small source-backed NetworkX graph for GraphRAG over 12 public corpus records."""

    def __init__(self, docs: List[Dict[str, Any]], chunks: List[CorpusChunk]):
        self.doc_map: Dict[str, Dict[str, Any]] = {d["document_id"]: d for d in docs if d["document_id"] in GRAPH_RECORD_IDS}
        self.chunks_by_doc: Dict[str, List[CorpusChunk]] = {}
        for ch in chunks:
            if ch.document_id in GRAPH_RECORD_IDS:
                self.chunks_by_doc.setdefault(ch.document_id, []).append(ch)
        self.graph = nx.MultiDiGraph()
        self.ambiguous_entity_notes: List[str] = []
        self._build_graph()

    def _add_edge_with_evidence(
        self,
        src: str,
        dst: str,
        relation: str,
        doc_id: str,
        pattern: str,
        note: str = "",
    ) -> None:
        doc = self.doc_map.get(doc_id)
        if not doc:
            return
        span = _find_supporting_span(doc["text"], pattern)
        if span is None:
            return
        s, e, excerpt = span
        self.graph.add_edge(
            src,
            dst,
            relation=relation,
            document_id=doc_id,
            offset_start=s,
            offset_end=e,
            supporting_passage=excerpt,
            note=note,
        )

    def _build_graph(self) -> None:
        # 1. Document nodes (Case / Statute)
        for did, doc in self.doc_map.items():
            ntype = "Statute" if doc["document_type"] == "statutory_extract" else "Case"
            self.graph.add_node(
                did,
                node_type=ntype,
                label=doc["title"],
                court=doc.get("court"),
                decision_date=doc.get("decision_date"),
                document_type=doc["document_type"],
            )

        # 2. Disambiguated Law Section nodes (Act-qualified so Section 73 Contract != Section 73 Arbitration)
        law_sections = {
            "ICA_1872_s74": ("Indian Contract Act, 1872 :: Section 74", "statute-contract-extract", r"74\.\s*Compensation for breach of contract where penalty stipulated for"),
            "ICA_1872_s73": ("Indian Contract Act, 1872 :: Section 73", "statute-contract-extract", r"73\.\s*Compensation for loss or damage caused by breach of contract"),
            "ARB_1996_s7": ("Arbitration and Conciliation Act, 1996 :: Section 7", "statute-arbitration-extract", r"7\.\s*Arbitration agreement"),
            "ARB_1996_s11": ("Arbitration and Conciliation Act, 1996 :: Section 11", "statute-arbitration-extract", r"11\.\s*Appointment of arbitrators"),
            "LIM_1963_s137": ("Limitation Act, 1963 :: Section 3 / Article 137", "statute-limitation-extract", r"Bar of limitation|period of limitation"),
        }
        for sec_id, (label, stat_id, pat) in law_sections.items():
            self.graph.add_node(sec_id, node_type="LawSection", label=label, statute_id=stat_id)
            self._add_edge_with_evidence(
                sec_id,
                stat_id,
                relation="DEFINED_IN",
                doc_id=stat_id,
                pattern=pat,
                note="Qualified by parent Act name to prevent cross-statute section collision.",
            )

        # 3. Legal Concept nodes
        concepts = {
            "CONCEPT_PENALTY": "Reasonable Compensation & Penalty Cap",
            "CONCEPT_NODUES": "No-Dues Certificate / Accord & Satisfaction",
            "CONCEPT_FRUSTRATION": "Frustration / Impossibility (Section 56)",
            "CONCEPT_ARB_AGREEMENT": "Arbitration Agreement Attributes",
        }
        for cid, label in concepts.items():
            self.graph.add_node(cid, node_type="LegalConcept", label=label)

        # 4. Source-backed Case -> LawSection and Case -> Case / LegalConcept links
        self._add_edge_with_evidence(
            "sc-796c056cd27c4167",
            "ICA_1872_s74",
            "CITES_SECTION",
            "sc-796c056cd27c4167",
            r"s\.\s*74 of the Indian Contract Act",
        )
        self._add_edge_with_evidence(
            "sc-796c056cd27c4167",
            "CONCEPT_PENALTY",
            "INTERPRETS_CONCEPT",
            "sc-796c056cd27c4167",
            r"reasonable compensation not exceeding the penalty stipulated",
        )
        self._add_edge_with_evidence(
            "sc-7e4e483983b04ca5",
            "ICA_1872_s74",
            "CITES_SECTION",
            "sc-7e4e483983b04ca5",
            r"Indian Contract Act.*?s\.\s*74",
        )
        self._add_edge_with_evidence(
            "sc-7e4e483983b04ca5",
            "sc-796c056cd27c4167",
            "CITES_PRECEDENT",
            "sc-7e4e483983b04ca5",
            r"Fateh Chand",
            note="Mentioned in Maula Bux; citation indicates reference, not blanket endorsement.",
        )
        self._add_edge_with_evidence(
            "sc-26aa2adfaf277f30",
            "ICA_1872_s74",
            "CITES_SECTION",
            "sc-26aa2adfaf277f30",
            r"Section 74 of the Contract Act",
        )
        self._add_edge_with_evidence(
            "sc-2438a5933b0f5db1",
            "ICA_1872_s74",
            "CITES_SECTION",
            "sc-2438a5933b0f5db1",
            r"Section 74 of the Contract Act",
        )
        self._add_edge_with_evidence(
            "sc-2438a5933b0f5db1",
            "ICA_1872_s73",
            "CITES_SECTION",
            "sc-2438a5933b0f5db1",
            r"Section 73 and 74 of the Indian Contract Act",
        )
        self._add_edge_with_evidence(
            "sc-2438a5933b0f5db1",
            "CONCEPT_PENALTY",
            "INTERPRETS_CONCEPT",
            "sc-2438a5933b0f5db1",
            r"genuine pre-estimate of damages",
        )
        self._add_edge_with_evidence(
            "sc-efbf193a24e75f12",
            "CONCEPT_NODUES",
            "INTERPRETS_CONCEPT",
            "sc-efbf193a24e75f12",
            r'cannot reject the same on\s+the ground of issuance of "No Due Certificate"|not be an absolute bar to a contractor',
        )
        self._add_edge_with_evidence(
            "sc-ab2a746e4d3deaf9",
            "CONCEPT_NODUES",
            "INTERPRETS_CONCEPT",
            "sc-ab2a746e4d3deaf9",
            r"accord and satisfaction is binding and valid and there cannot be any subsequent claim",
            note="Limiting/opposing illustration when settlement is voluntary without coercion.",
        )
        self._add_edge_with_evidence(
            "sc-ab2a746e4d3deaf9",
            "ARB_1996_s11",
            "CITES_SECTION",
            "sc-ab2a746e4d3deaf9",
            r"Section 11",
        )
        self._add_edge_with_evidence(
            "sc-cda23a965265eca6",
            "ARB_1996_s7",
            "CITES_SECTION",
            "sc-cda23a965265eca6",
            r"Section 7 Arbitration and Conciliation Act",
        )
        self._add_edge_with_evidence(
            "sc-cda23a965265eca6",
            "CONCEPT_ARB_AGREEMENT",
            "INTERPRETS_CONCEPT",
            "sc-cda23a965265eca6",
            r"attributes which must be present for an agreement to be considered as an arbitration agreement",
        )
        self._add_edge_with_evidence(
            "sc-abaf0e20b5b849c1",
            "ARB_1996_s11",
            "CITES_SECTION",
            "sc-abaf0e20b5b849c1",
            r"Section 11 of the Arbitration and Conciliation Act",
        )
        self._add_edge_with_evidence(
            "sc-abaf0e20b5b849c1",
            "LIM_1963_s137",
            "CITES_SECTION",
            "sc-abaf0e20b5b849c1",
            r"Limitation Act",
        )
        self._add_edge_with_evidence(
            "sc-8fcec41b4f558d04",
            "CONCEPT_FRUSTRATION",
            "INTERPRETS_CONCEPT",
            "sc-8fcec41b4f558d04",
            r"physical or literal impossibility",
        )

        self.ambiguous_entity_notes = [
            "Disambiguated 'Section 73' in ONGC vs Saw Pipes (sc-2438a5933b0f5db1): Arbitration Act s.73 (conciliation settlement) is NOT merged with Indian Contract Act s.73 (breach damages).",
            "Kept 'Maula Bux vs Union Of India' (sc-7e4e483983b04ca5) and 'Maula Bux vs Union Of India (Uoi)' (sc-26aa2adfaf277f30) as separate document nodes keyed by document_id.",
            "Missing metadata on statutes (court=None, decision_date=None): statutes are included when filters are null (e.g. Q09) and excluded when a court or decision_date_to filter is active (e.g. Q01, Q10).",
        ]

    def _find_best_chunk(self, doc_id: str, pattern: str) -> Optional[CorpusChunk]:
        chunks = self.chunks_by_doc.get(doc_id, [])
        if not chunks:
            return None
        doc = self.doc_map.get(doc_id)
        if doc:
            m = re.search(pattern, doc["text"], re.IGNORECASE | re.DOTALL)
            if m:
                mid = (m.start() + m.end()) // 2
                for ch in chunks:
                    if ch.offset_start <= mid <= ch.offset_end:
                        return ch
        return chunks[0]

    def retrieve_via_graph(
        self,
        query: str,
        seed_results: List[Dict[str, Any]],
        court: Optional[str] = None,
        decision_date_to: Optional[str] = None,
        document_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Follow graph paths from query cues and top baseline docs, respecting all metadata filters."""
        q_low = query.lower()
        examined_paths: List[Dict[str, Any]] = []
        retrieved_chunks: List[Dict[str, Any]] = []
        seen_chunk_ids = set()

        # Identify seed nodes from query cues + top 3 seed results
        seed_nodes: List[str] = []
        if "74" in q_low and "contract" in q_low:
            seed_nodes.append("ICA_1872_s74")
        if "73" in q_low and "contract" in q_low:
            seed_nodes.append("ICA_1872_s73")
        if "no-dues" in q_low or "no due" in q_low or "discharge" in q_low or "settlement" in q_low:
            seed_nodes.append("CONCEPT_NODUES")
        if "arbitration" in q_low:
            seed_nodes.append("ARB_1996_s11")
        for r in seed_results[:3]:
            if r["document_id"] in self.graph and r["document_id"] not in seed_nodes:
                seed_nodes.append(r["document_id"])

        # Traverse 1-2 hops from seed nodes
        for seed in seed_nodes:
            # Outgoing & incoming edges
            neighbors = list(self.graph.out_edges(seed, data=True)) + [
                (u, v, d) for u, v, d in self.graph.in_edges(seed, data=True)
            ]
            for u, v, edge_data in neighbors:
                target = v if u == seed else u
                target_attrs = self.graph.nodes[target]

                # Hop 1 -> if target is LawSection or LegalConcept, hop 2 to linked documents
                if target_attrs.get("node_type") in {"LawSection", "LegalConcept"}:
                    hop2_edges = list(self.graph.out_edges(target, data=True)) + [
                        (x, y, d) for x, y, d in self.graph.in_edges(target, data=True)
                    ]
                    for hu, hv, hdata in hop2_edges:
                        doc_node = hv if hu == target else hu
                        if doc_node == seed or doc_node not in self.doc_map:
                            continue
                        path_str = f"{seed} -[{edge_data['relation']}]-> {target} -[{hdata['relation']}]-> {doc_node}"
                        ch = self._find_best_chunk(doc_node, r'Merely because the contractor has issued "No Due Certificate"|reasonable compensation not exceeding|74\. Compensation for breach|discharge voucher|Section 73')
                        if ch is None:
                            examined_paths.append({"path": path_str, "status": "no_chunk_found", "evidence": edge_data["supporting_passage"][:200]})
                            continue
                        if not matches_filters(ch, court=court, decision_date_to=decision_date_to, document_type=document_type):
                            examined_paths.append(
                                {
                                    "path": path_str,
                                    "status": "excluded_by_filter",
                                    "reason": f"Target {doc_node} (court={ch.court}, date={ch.decision_date}, type={ch.document_type}) violates active filters.",
                                    "evidence": edge_data["supporting_passage"][:200],
                                }
                            )
                            continue
                        examined_paths.append(
                            {
                                "path": path_str,
                                "status": "retrieved",
                                "target_chunk_id": ch.chunk_id,
                                "edge_1_doc": edge_data["document_id"],
                                "edge_1_offsets": [edge_data["offset_start"], edge_data["offset_end"]],
                                "edge_1_evidence": edge_data["supporting_passage"][:240],
                                "edge_2_evidence": hdata["supporting_passage"][:240],
                            }
                        )
                        if ch.chunk_id not in seen_chunk_ids:
                            seen_chunk_ids.add(ch.chunk_id)
                            retrieved_chunks.append(
                                {
                                    **ch.to_dict(),
                                    "from_graph": True,
                                    "graph_path": path_str,
                                    "graph_evidence": edge_data["supporting_passage"][:240],
                                    "score": 0.035,
                                    "method": "graph_link",
                                }
                            )
                elif target in self.doc_map:
                    path_str = f"{seed} -[{edge_data['relation']}]-> {target}"
                    ch = self._find_best_chunk(target, r'Merely because the contractor has issued "No Due Certificate"|reasonable compensation not exceeding|74\. Compensation for breach|accord and satisfaction is binding|Section 73')
                    if ch and matches_filters(ch, court=court, decision_date_to=decision_date_to, document_type=document_type):
                        examined_paths.append(
                            {
                                "path": path_str,
                                "status": "retrieved",
                                "target_chunk_id": ch.chunk_id,
                                "edge_1_doc": edge_data["document_id"],
                                "edge_1_offsets": [edge_data["offset_start"], edge_data["offset_end"]],
                                "edge_1_evidence": edge_data["supporting_passage"][:240],
                            }
                        )
                        if ch.chunk_id not in seen_chunk_ids:
                            seen_chunk_ids.add(ch.chunk_id)
                            retrieved_chunks.append(
                                {
                                    **ch.to_dict(),
                                    "from_graph": True,
                                    "graph_path": path_str,
                                    "graph_evidence": edge_data["supporting_passage"][:240],
                                    "score": 0.035,
                                    "method": "graph_link",
                                }
                            )
                    else:
                        examined_paths.append(
                            {
                                "path": path_str,
                                "status": "excluded_by_filter",
                                "reason": f"Target {target} excluded by court/date/type filters.",
                                "evidence": edge_data["supporting_passage"][:200],
                            }
                        )

        return {
            "seed_nodes": seed_nodes,
            "examined_paths": examined_paths,
            "graph_chunks": retrieved_chunks,
            "ambiguous_entity_notes": self.ambiguous_entity_notes,
        }

    def fuse_with_search(
        self,
        base_results: List[Dict[str, Any]],
        graph_chunks: List[Dict[str, Any]],
        top_k: int = 20,
    ) -> List[Dict[str, Any]]:
        """Combine baseline search results with filtered graph-retrieved passages cleanly.

        Strategy: Keep rank 1 anchor from base_results, then interleave novel graph-discovered
        passages (from documents or sections not already in top 2) into ranks 2-4 so useful
        multi-hop links surface inside @5 while preserving baseline diversity.
        """
        # Prioritize concept/statute-driven graph discoveries (e.g. No-Dues / Section 74) and only inject novel documents not already in top-5
        existing_ids = {r["chunk_id"] for r in base_results[:5]}
        existing_docs = {r["document_id"] for r in base_results[:5]}
        novel_graph = [g for g in graph_chunks if g["chunk_id"] not in existing_ids and g["document_id"] not in existing_docs]
        novel_graph.sort(key=lambda g: (0 if "CONCEPT_" in g.get("graph_path", "") or "ICA_" in g.get("graph_path", "") else 1))
        if not novel_graph:
            return base_results[:top_k]

        combined: List[Dict[str, Any]] = []
        if base_results:
            combined.append(base_results[0])
        for g in novel_graph[:2]:
            combined.append(g)
        seen = {c["chunk_id"] for c in combined}
        for r in base_results:
            if r["chunk_id"] not in seen:
                combined.append(r)
                seen.add(r["chunk_id"])
        for rank, item in enumerate(combined[:top_k], start=1):
            item = dict(item)
            item["rank"] = rank
            combined[rank - 1] = item
        return combined[:top_k]

    def summary(self) -> Dict[str, Any]:
        return {
            "record_ids": GRAPH_RECORD_IDS,
            "num_records": len(self.doc_map),
            "num_nodes": self.graph.number_of_nodes(),
            "num_edges": self.graph.number_of_edges(),
            "eval_query_ids": GRAPH_EVAL_QUERY_IDS,
            "ambiguous_entity_notes": self.ambiguous_entity_notes,
        }
