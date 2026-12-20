# Vaidh — Applied AI Legal Assistant

**Live Web Demo:** https://glen-melanospermous-adolescently.ngrok-free.dev *(active when the local Streamlit + `ngrok` tunnel is running; see [Section 4](#4-web-deployment-hosting-beyond-localhost) for permanent cloud deployment via Docker / Hugging Face Spaces)*

Local, CPU-runnable legal document analysis, retrieval, GraphRAG, reranking, claim-verification, and meeting-understanding application built for the **Exploration Lab, IIT Kanpur — Applied AI Developer Assignment**.

No paid APIs, GPUs, or external logins are required. All predictions, evaluations, logs, and checkpoints are reproducible locally.

---

## 1. Repository Layout

- `app.py` — 5-tab Streamlit workbench covering Tasks 1–5 (`1 · PDF, OCR & NER`, `2 · Legal Search & GraphRAG`, `3 · Reranker & Ablation`, `4 · Evidence, Claims & Minutes`, `5 · Dependability & Benchmarks`).
- `src/`
  - `config.py` — Central path resolver (`Data/` and `artifacts/`).
  - `pdf_processor.py` — Native PDF extraction (`pymupdf`), corruption detection (empty layers & Devanagari CMap anomalies), EasyOCR fallback, and CER computation.
  - `ner.py` — Legal NER (`AMOUNT`, `DATE`, `LAW_REFERENCE`, `PERSON_ORG`) with exact character offsets and Precision/Recall/F1 evaluation.
  - `registry.py` — SHA-256 duplicate detection (`statute_contract_source_hi_duplicate.pdf`), `v1`/`v2` revision tracking, and strict `matter_id` client isolation.
  - `corpus.py` — Exact-offset chunker over all 244 records / 1,000,000 words without recleaning supplied text.
  - `search.py` — Full-corpus Sparse (`BM25Okapi`), Dense (`BAAI/bge-small-en-v1.5`), Hybrid (`RRF k=60`), metadata filter enforcement, dynamic Q10 petition question derivation, and Recall@5 / MRR@5 scoring.
  - `qa.py` — Automatic 3–5 sentence cited answer generator surfacing limiting/opposing evidence and insufficiency.
  - `graphrag.py` — Source-backed 12-record NetworkX Knowledge Graph with Act-qualified section disambiguation and Graph OFF vs ON evaluation.
  - `build_task3_dataset.py` — Builds and leakage-checks 70 checked question–passage pairs across `train` case families (50 train / 20 held-out validation).
  - `train_reranker.py` — Trains and ablates cross-encoder rerankers (`Pairwise MarginRankingLoss` vs `Pointwise BCEWithLogitsLoss`) on `sentence-transformers/all-MiniLM-L6-v2`, freezes both checkpoints, and evaluates both on Hybrid top-20 pools for Q01–Q10.
  - `claims.py` — Dynamic Client A payment field extraction (`petition.pdf`, `response_v1.pdf`, `response_v2.pdf`) and `C01–C09` claim verification with `matter_id` enforcement.
  - `train_meeting_classifier.py` — Evaluates initial 12-label head and fine-tunes contextual `sentence-transformers/all-MiniLM-L6-v2` (top 2 layers + 12-label head) on 80 train / 10 dev / 10 `public_eval` meetings using full transcript context from `source_file`.
  - `minutes.py` — Generates source-linked Client A meeting minutes preserving `"not stated"` assignees/deadlines, held/rejected decisions, and tentative suggestions.
  - `benchmark.py` — Task 5 client isolation, revision, simulated failure checks, and before/after latency & RAM optimization benchmark.
  - `generate_report.py` — Generates `Technical_Report.pdf` (<=2 pages) directly from measured artifact JSONs.
- `Data/` — Supplied student-pack dataset (`clean_corpus/`, `raw_pdfs/`, `matters/`, `meetings/`, `evaluation/`, `references/`, manifests).
- `artifacts/` — Saved corpus chunks, dense index (`dense_embeddings.npy`), Task 1–5 JSON results, and trained model checkpoints (`artifacts/models/`).
- `logs/` — Training and evaluation logs (`task2_eval.log`, `reranker_training.log`, `meeting_training.log`, `task5_benchmark.log`).

---

## 2. Software, Hardware & Setup

- **Tested Hardware:** AMD Ryzen 5 5600U (6 cores / 12 threads), 16 GB RAM, CPU-only (Windows 11).
- **Software:** Python 3.11+ (tested on Python 3.11.15).
- **Data Placement:** Place the extracted student-pack `Data/` directory at the repository root (`./Data/`).

Install dependencies in a clean virtual environment:
```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
```

**First-Run Model Downloads & Preparation Time (CPU):**
- EasyOCR English & Hindi models (~100 MB download on first OCR run): ~3 min for Task 1 sample pages.
- `BAAI/bge-small-en-v1.5` (~133 MB): ~12 min one-time CPU encoding of all 7,381 corpus chunks (cached thereafter in `artifacts/task2/dense_embeddings.npy`; subsequent Task 2 runs take ~34 s).
- `sentence-transformers/all-MiniLM-L6-v2` (~90 MB): ~3.5 min for Task 3 reranker validation + retraining; ~10–12 min for Task 4 contextual meeting classifier training.

---

## 3. Commands to Reproduce All Checks & Run the App

Run from the repository root:

```bash
# Task 1: PDF/OCR extraction, CER, NER eval, duplicate check, and 244-record chunking
python src/run_task1.py

# Task 2: Build/load Dense + Sparse + Hybrid indexes, run Q01-Q10 & GraphRAG OFF vs ON
python src/run_task2.py

# Task 3: Build 70 checked pairs (with leakage assertions) & run reranker ablation + public eval
python src/build_task3_dataset.py
python -u src/train_reranker.py

# Task 4: Run dynamic payment comparison & C01-C09 claim verification, train/eval meeting classifier & generate Client A minutes
python src/claims.py
python -u src/train_meeting_classifier.py
python -c "from src.minutes import generate_client_a_minutes; generate_client_a_minutes()"

# Task 5: Run client isolation, revision, failure simulation, and before/after latency/RAM benchmark
python src/benchmark.py

# Generate <=2-page Technical Report PDF from measured outputs
python src/generate_report.py

# Run edge-case & UI test suite
pytest tests/test_edge_cases.py -v

# Launch the interactive Vaidh UI locally
streamlit run app.py
```

---

## 4. Web Deployment (Hosting Beyond Localhost)

Vaidh loads EasyOCR, `BAAI/bge-small-en-v1.5`, and two `all-MiniLM-L6-v2` checkpoints (~1.2–1.8 GB RSS at peak), so **16 GB RAM free Hugging Face Spaces (Docker SDK)** or a **2+ GB RAM container host** is recommended over 1 GB RAM shared tiers. Note: verify assignment data-sharing restrictions before publishing any supplied `Data/` files to a public repository.

### Option A: Hugging Face Spaces (Recommended Free 16 GB RAM Cloud Host)
1. Create a new **Space** on Hugging Face and select **Docker** as the Space SDK (Streamlit-over-Docker is configured in [`Dockerfile`](Dockerfile) listening on port `7860` with healthcheck `/_stcore/health`).
2. Push this repository (including `artifacts/` or set Git LFS for `artifacts/models/*.safetensors` > 10 MB and `.npy` files) to the Space remote:
   ```bash
   git lfs install
   git lfs track "*.safetensors" "*.npy" "*.pdf"
   git push <hf-space-remote> main
   ```
3. Wait for the Docker build to pass; your app will be live at `https://huggingface.co/spaces/<username>/<space-name>`.

### Option B: Docker Container (Render / Railway / Cloud VM / Local Docker)
```bash
docker build -t vaidh-legal-ai .
docker run -p 8501:7860 vaidh-legal-ai
# Open http://localhost:8501
```

### Option C: Instant Public URL from Localhost (`ngrok`)
```bash
streamlit run app.py --server.headless true
ngrok config add-authtoken <YOUR_NGROK_TOKEN>
ngrok http 8501
```

**Resetting the Demo:**
- Delete `artifacts/cache/` or toggle **Active Client Matter** (`Client A` / `Client B`) and **Client A Active Reply Version** (`v1` / `v2`) in the Streamlit sidebar (`v1` is selected by default on fresh app startup).
- To rebuild all indexes/models from scratch, clear `artifacts/` and re-run the commands above in order.

---

## 4. Key Assumptions, Design Choices & Limitations

1. **Passage Matching Rule (Tasks 2–3):** Passage-level Recall@5 and MRR@5 require the same `document_id`, same `text_sha256`, and >=25% character overlap of the reference passage span (each reference counted at most once). Document-level metrics deduplicate `document_id` before taking the top 5.
2. **Metadata Filtering:** When a query specifies `court` or `decision_date_to`, records with `null` metadata (statutory extracts) are excluded. When `court` and `decision_date_to` are `null` (e.g., Q09), statutory extracts remain eligible.
3. **OCR Error Characteristics:** On `controlled_ocr_hi_scan.pdf`, EasyOCR outputs Devanagari numerals (`४,८०,०००`) and pipe characters (`|`) instead of ASCII digits (`4,80,000`) and danda (`।`), producing ~9.8% ws-normalized CER despite preserving negation (`नहीं`) and amounts.
4. **Reranker Dataset Scale:** With 70 checked pairs across 14 `train`-split questions (50 train / 20 held-out val), fine-tuning a freshly initialized head on `all-MiniLM-L6-v2` improved Document MRR@5 with `pointwise_bce` (`0.8083 -> 0.8450`) while underperforming Hybrid on fine-grained passage MRR@5 (`0.4950 -> 0.1333`) due to limited training pairs and 1-epoch validation tie selection.
5. **Reused Libraries & AI Assistance:** Built using `pymupdf`, `pypdf`, `easyocr`, `rank-bm25`, `sentence-transformers`, `transformers`, `torch`, `networkx`, `rapidfuzz`, `psutil`, `reportlab`, and `streamlit`. AI coding assistance was used to structure modules, boilerplate, and documentation; all data checks, training runs, and evaluation outputs were executed and verified locally.
