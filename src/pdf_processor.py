"""Task 1 PDF processing: native extraction, corruption detection, EasyOCR fallback, and CER evaluation."""

from __future__ import annotations

import re
import time
import unicodedata
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pymupdf
from rapidfuzz.distance import Levenshtein

from src.config import resolve_pack_path

_READERS: Dict[str, Any] = {}


def get_easyocr_reader(lang: str = "en"):
    """Lazily initialize EasyOCR reader on CPU."""
    key = "hi" if lang == "hi" else "en"
    if key not in _READERS:
        import easyocr

        langs = ["hi", "en"] if key == "hi" else ["en"]
        _READERS[key] = easyocr.Reader(langs, gpu=False, verbose=False)
    return _READERS[key]


@dataclass
class ExtractionResult:
    """Structured result from extracting text from a single PDF page."""

    path: str
    page: int
    language: str
    method_requested: str
    method_used: str
    native_text: str
    ocr_text: str
    final_text: str
    is_corrupted: bool
    corruption_reason: str
    switched_to_ocr: bool
    latency_ms: float
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def detect_text_corruption(text: str, language: str = "auto") -> Tuple[bool, str]:
    """Detect empty image-only pages, replacement glyphs, CID tokens, or broken Hindi font CMaps."""
    stripped = text.strip()
    if not stripped:
        return True, "Empty native text layer (image-only or scanned PDF page)."

    if "\ufffd" in text or "(cid:" in text.lower():
        return True, "Contains Unicode replacement characters or unresolved (cid:) font codes."

    # Check Devanagari script anomalies (e.g. legacy KrutiDev/broken ToUnicode CMap in IndiaCode Hindi PDFs)
    devanagari_chars = re.findall(r"[\u0900-\u097F]", text)
    if language == "hi" or len(devanagari_chars) > 20:
        # 1. Word-initial short-i matra '\u093f' (ि) is invalid in well-formed Unicode Devanagari
        #    (in broken PDF CMaps, visual left-side matra gets emitted before space/consonant or 'िह', 'िून्', 'वव', 'कक')
        bad_initial_matra = len(re.findall(r"(?:^|[\s(\[\"'])\u093f", text))
        # 2. Suspicious frequent broken glyphs in IndiaCode Hindi PDFs:
        #    'कक' (for कि), 'विवि' (for विधि), 'िून्' (for शून्य), 'पि' / 'िह' / 'प्रितणिीय'
        bad_patterns = len(
            re.findall(
                r"(?:\u0915\u0915|\u093f\u0939|\u093f\u0942|\u0923\u093f|\u0935\u093f\u0935\u093f\u0924)",
                text,
            )
        )
        # 3. High ratio of 'ि' (\u093f) vs 'ा' (\u093e) or space before halant/matra
        bad_space_matra = len(re.findall(r"\s[\u093e-\u094d\u0902\u0903]", text))
        total_anomalies = bad_initial_matra + bad_patterns + bad_space_matra
        if total_anomalies >= 3:
            return (
                True,
                f"Detected corrupted Devanagari font CMap ({bad_initial_matra} word-initial 'ि' matras, "
                f"{bad_patterns} broken ligature sequences, {bad_space_matra} detached matras).",
            )

    # Check if English text has abnormally high non-printable or gibberish ratio
    if language == "en":
        printable = sum(1 for c in stripped if c.isprintable() or c in "\n\r\t")
        if printable / max(len(stripped), 1) < 0.90:
            return True, "Low printable character ratio in native extraction."

    return False, "Native text passed integrity checks."


def render_pdf_page(path: str | Path, page_1idx: int, dpi: int = 220) -> np.ndarray:
    """Render a 1-indexed physical PDF page to an RGB numpy array."""
    p = resolve_pack_path(str(path))
    doc = pymupdf.open(str(p))
    if page_1idx < 1 or page_1idx > len(doc):
        raise ValueError(f"Requested page {page_1idx} out of range (1..{len(doc)}) for {p.name}")
    pix = doc[page_1idx - 1].get_pixmap(dpi=dpi)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        img = img[:, :, :3]
    elif pix.n == 1:
        img = np.repeat(img, 3, axis=2)
    return img.copy()


def extract_native_text(path: str | Path, page_1idx: int) -> str:
    """Extract selectable native text from a 1-indexed physical PDF page."""
    p = resolve_pack_path(str(path))
    doc = pymupdf.open(str(p))
    if page_1idx < 1 or page_1idx > len(doc):
        raise ValueError(f"Requested page {page_1idx} out of range (1..{len(doc)}) for {p.name}")
    return doc[page_1idx - 1].get_text("text")


def _group_ocr_lines(results: List[Tuple[Any, str, float]], y_tol_ratio: float = 0.5) -> str:
    """Group EasyOCR bounding-box results into reading-order lines."""
    if not results:
        return ""
    items = []
    for bbox, text, conf in results:
        ys = [pt[1] for pt in bbox]
        xs = [pt[0] for pt in bbox]
        y_mid = sum(ys) / 4.0
        h = max(ys) - min(ys)
        x_min = min(xs)
        items.append((y_mid, x_min, max(h, 8.0), text.strip()))
    items.sort(key=lambda t: (t[0], t[1]))

    lines: List[List[Tuple[float, float, float, str]]] = []
    for item in items:
        if not lines:
            lines.append([item])
            continue
        prev_line = lines[-1]
        prev_y = sum(x[0] for x in prev_line) / len(prev_line)
        prev_h = sum(x[2] for x in prev_line) / len(prev_line)
        if abs(item[0] - prev_y) <= max(prev_h, item[2]) * y_tol_ratio:
            prev_line.append(item)
        else:
            lines.append([item])

    out_lines = []
    for line in lines:
        line.sort(key=lambda t: t[1])
        out_lines.append(" ".join(tok[3] for tok in line if tok[3]))
    return "\n".join(out_lines)


def extract_ocr_text(path: str | Path, page_1idx: int, language: str = "en", dpi: int = 250) -> str:
    """Render page image and extract text with EasyOCR."""
    img = render_pdf_page(path, page_1idx, dpi=dpi)
    reader = get_easyocr_reader(language)
    results = reader.readtext(img, detail=1, paragraph=False)
    return _group_ocr_lines(results)


def process_pdf_page(
    path: str | Path,
    page_1idx: int,
    language: str = "en",
    method: str = "auto",
    dpi: int = 250,
    simulate_failure: bool = False,
) -> ExtractionResult:
    """Process a single PDF page with native extraction, corruption check, and optional OCR fallback."""
    t0 = time.perf_counter()
    path_str = str(path)
    if simulate_failure:
        return ExtractionResult(
            path=path_str,
            page=page_1idx,
            language=language,
            method_requested=method,
            method_used="none",
            native_text="",
            ocr_text="",
            final_text="",
            is_corrupted=True,
            corruption_reason="Simulated failure requested.",
            switched_to_ocr=False,
            latency_ms=(time.perf_counter() - t0) * 1000.0,
            error="[PDF_READ_ERROR] Simulated unreadable PDF file at step: pdf_processor.process_pdf_page",
        )

    try:
        native_text = extract_native_text(path, page_1idx)
        is_corrupted, reason = detect_text_corruption(native_text, language=language)

        ocr_text = ""
        switched = False
        if method == "ocr" or (method == "auto" and is_corrupted):
            ocr_text = extract_ocr_text(path, page_1idx, language=language, dpi=dpi)
            method_used = "ocr"
            final_text = ocr_text
            switched = method == "auto" and is_corrupted
        else:
            method_used = "native"
            final_text = native_text

        return ExtractionResult(
            path=path_str,
            page=page_1idx,
            language=language,
            method_requested=method,
            method_used=method_used,
            native_text=native_text,
            ocr_text=ocr_text,
            final_text=final_text,
            is_corrupted=is_corrupted,
            corruption_reason=reason,
            switched_to_ocr=switched,
            latency_ms=(time.perf_counter() - t0) * 1000.0,
            error=None,
        )
    except Exception as exc:
        return ExtractionResult(
            path=path_str,
            page=page_1idx,
            language=language,
            method_requested=method,
            method_used="failed",
            native_text="",
            ocr_text="",
            final_text="",
            is_corrupted=True,
            corruption_reason=str(exc),
            switched_to_ocr=False,
            latency_ms=(time.perf_counter() - t0) * 1000.0,
            error=f"[PDF_PROCESSING_FAILED] Step=process_pdf_page file={path_str} page={page_1idx}: {exc}",
        )


def normalise_text_for_cer(text: str, collapse_ws: bool = True) -> str:
    """NFKC Unicode normalisation with optional whitespace collapsing."""
    norm = unicodedata.normalize("NFKC", text)
    if collapse_ws:
        norm = " ".join(norm.split())
    return norm


def compute_cer(prediction: str, reference: str) -> Dict[str, Any]:
    """Compute exact and whitespace-normalised Character Error Rate (CER)."""
    raw_dist = Levenshtein.distance(prediction, reference)
    raw_len = max(len(reference), 1)

    pred_ws = normalise_text_for_cer(prediction, collapse_ws=True)
    ref_ws = normalise_text_for_cer(reference, collapse_ws=True)
    ws_dist = Levenshtein.distance(pred_ws, ref_ws)
    ws_len = max(len(ref_ws), 1)

    return {
        "exact_edit_distance": raw_dist,
        "exact_ref_chars": len(reference),
        "exact_cer": raw_dist / raw_len,
        "ws_norm_edit_distance": ws_dist,
        "ws_norm_ref_chars": len(ref_ws),
        "ws_norm_cer": ws_dist / ws_len,
        "normalisation_rule": "NFKC Unicode normalization + collapse all whitespace runs to single ASCII space",
    }
