"""Optional local JSON API server connecting the React frontend directly to Python engines."""

from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.corpus import build_or_load_corpus_chunks
from src.graphrag import LegalKnowledgeGraph
from src.qa import generate_cited_answer
from src.search import LegalSearchEngine


_ENGINE: LegalSearchEngine | None = None
_KG: LegalKnowledgeGraph | None = None


def get_backend_engines():
    global _ENGINE, _KG
    if _ENGINE is None:
        _ENGINE = LegalSearchEngine(build_dense_if_missing=False)
    if _KG is None:
        docs, chunks = build_or_load_corpus_chunks(force_rebuild=False)
        _KG = LegalKnowledgeGraph(docs, chunks)
    return _ENGINE, _KG


class VaidhAPIHandler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:
        if self.path == "/api/health":
            self._send_json(200, {"status": "ok", "service": "vaidh-python-api"})
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if self.path != "/api/search":
            self._send_json(404, {"error": "Not found"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        req = json.loads(self.rfile.read(length).decode("utf-8"))
        query = req.get("query", "").strip()
        method = req.get("method", "hybrid")
        use_graph = bool(req.get("useGraph", False))
        court = req.get("court") or None
        date_to = req.get("decisionDateTo") or None
        doc_type = req.get("documentType") or None

        engine, kg = get_backend_engines()
        if method == "sparse":
            hits = engine.search_sparse(query, top_k=5, court=court, decision_date_to=date_to, document_type=doc_type)
        elif method == "dense":
            hits = engine.search_dense(query, top_k=5, court=court, decision_date_to=date_to, document_type=doc_type)
        else:
            hits = engine.search_hybrid(query, top_k=10, court=court, decision_date_to=date_to, document_type=doc_type)

        graph_info = None
        if use_graph:
            graph_info = kg.retrieve_via_graph(
                query, seed_results=hits, court=court, decision_date_to=date_to, document_type=doc_type
            )
            hits = kg.fuse_with_search(hits, graph_info["graph_chunks"], top_k=5)

        hits_top5 = hits[:5]
        ans = generate_cited_answer(query, hits_top5, max_sentences=5)
        self._send_json(
            200,
            {
                "query_id": req.get("presetId") or "LIVE",
                "question": query,
                "is_petition_derived": False,
                "filters": {
                    "court": court,
                    "decision_date_to": date_to,
                    "document_type": doc_type,
                    "includes_null_metadata": court is None and date_to is None,
                },
                "hits": hits_top5,
                "answer": ans,
                "graph_info": graph_info,
            },
        )


def main() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 8000), VaidhAPIHandler)
    print("Vaidh Python API listening on http://127.0.0.1:8000")
    server.serve_forever()


if __name__ == "__main__":
    main()
