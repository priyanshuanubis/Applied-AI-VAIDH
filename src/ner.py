"""Task 1 Named Entity Recognition (NER) for legal documents (English & Hindi)."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Tuple


@dataclass
class EntitySpan:
    """Extracted entity with exact character offsets in the source text."""

    text: str
    label: str  # AMOUNT | DATE | LAW_REFERENCE | PERSON_ORG
    offset_start: int
    offset_end: int
    method: str = "rule"

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# Currency amounts (INR, Rs., ₹, रुपये)
_AMOUNT_PATTERNS = [
    r"(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d{1,2})?(?:/-)?",
    r"[\d,]+(?:\.\d{1,2})?\s*(?:रुपये|रुपए|rupees|lakh|lakhs|crore|crores)",
]

# Dates (e.g., 28 March 2026, 05/05/2005, 1997-08-05, 25 अप्रैल, 1872)
_MONTHS_EN = (
    r"(?:January|February|March|April|May|June|July|August|September|October|November|December|"
    r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)"
)
_MONTHS_HI = r"(?:जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|नवंबर|दिसंबर)"

_DATE_PATTERNS = [
    rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+{_MONTHS_EN},?\s+\d{{4}}\b",
    rf"\b{_MONTHS_EN}\s+\d{{1,2}},?\s+\d{{4}}\b",
    rf"\b\d{{1,2}}\s+{_MONTHS_HI},?\s+\d{{4}}\b",
    r"\b\d{4}-\d{2}-\d{2}\b",
    r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b",
]

# Law references: Sections, Articles, Orders/Rules, Named Acts, Citations
_LAW_PATTERNS = [
    r"\b(?:Section|Sections|Sec\.?|s\.?|Article|Art\.?)\s+\d+[A-Za-z]?(?:\(\d+\))?(?:\([a-z]+\))?(?:\s+(?:and|&|to)\s+\d+[A-Za-z]?)?(?:\s+of\s+(?:the\s+)?[A-Z][A-Za-z\s,]+Act(?:,\s*\d{4})?)?",
    r"\bOrder\s+[IVXLCDM]+\s+Rule\s+\d+(?:\s+of\s+(?:the\s+)?[A-Z][A-Za-z\s,]+(?:,\s*\d{4})?)?",
    r"\b(?:Indian Contract Act,\s*1872|Arbitration and Conciliation Act,\s*1996|Limitation Act,\s*1963|Transfer of Property Act,\s*1882|Sale of Goods Act,\s*1930|Code of Civil Procedure,\s*1908|Specific Relief Act,\s*1963|Bharatiya Sakshya Adhiniyam,\s*2023|Industrial Disputes Act,\s*1947|Registration Act,\s*1908)\b",
    r"धारा\s+\d+[क-ह]?(?:\(\d+\))?",
    r"भारतीय\s+संविदा\s+अधिनियम,?\s*1872",
]

# Named organisations / parties (corporate suffixes + common synthetic matter entities + capitalized party phrases)
_ORG_SUFFIX = (
    r"(?:Components|Assemblies|Trading|Devices|Limited|Ltd\.?|Pvt\.?\s*Ltd\.?|Corporation|Corp\.?|"
    r"Association|Bank|Enterprises|Industries|Authority|Union of India|State of [A-Z][a-z]+|"
    r"High Court(?: of [A-Z][a-z]+)?|Supreme Court(?: of India)?)"
)
_ORG_PATTERNS = [
    rf"\b[A-Z][A-Za-z&.\-]+(?:\s+[A-Z][A-Za-z&.\-]+){{0,4}}\s+{_ORG_SUFFIX}\b",
    r"\b(?:Supreme Court of India|Government of India)\b",
]


def _collect_matches(
    text: str,
    patterns: List[str],
    label: str,
    flags: int = 0,
) -> List[EntitySpan]:
    spans: List[EntitySpan] = []
    for pat in patterns:
        for m in re.finditer(pat, text, flags):
            val = m.group(0).strip()
            if not val:
                continue
            start = m.start()
            end = m.end()
            # Trim trailing whitespace from span end
            while end > start and text[end - 1].isspace():
                end -= 1
            while start < end and text[start].isspace():
                start += 1
            if end > start:
                spans.append(
                    EntitySpan(
                        text=text[start:end],
                        label=label,
                        offset_start=start,
                        offset_end=end,
                        method="regex_legal_ner",
                    )
                )
    return spans


def extract_entities(text: str) -> List[EntitySpan]:
    """Extract non-overlapping AMOUNT, DATE, LAW_REFERENCE, and PERSON_ORG entities with exact offsets."""
    if not text:
        return []

    candidates: List[EntitySpan] = []
    # Priority order for overlap resolution: AMOUNT > DATE > LAW_REFERENCE > PERSON_ORG
    candidates.extend(_collect_matches(text, _AMOUNT_PATTERNS, "AMOUNT", flags=re.IGNORECASE))
    candidates.extend(_collect_matches(text, _DATE_PATTERNS, "DATE", flags=0))
    candidates.extend(_collect_matches(text, _LAW_PATTERNS, "LAW_REFERENCE", flags=0))
    candidates.extend(_collect_matches(text, _ORG_PATTERNS, "PERSON_ORG", flags=0))

    # Deduplicate and resolve overlaps (prefer higher priority, then longer span)
    priority = {"AMOUNT": 4, "DATE": 3, "LAW_REFERENCE": 2, "PERSON_ORG": 1}
    candidates.sort(key=lambda s: (-priority[s.label], -(s.offset_end - s.offset_start), s.offset_start))

    accepted: List[EntitySpan] = []
    for cand in candidates:
        overlaps = any(
            not (cand.offset_end <= ex.offset_start or cand.offset_start >= ex.offset_end)
            for ex in accepted
        )
        if not overlaps:
            accepted.append(cand)

    accepted.sort(key=lambda s: s.offset_start)
    return accepted


def evaluate_ner(
    predicted: List[EntitySpan],
    gold: List[Tuple[int, int, str]],
) -> Dict[str, Any]:
    """Evaluate exact (offset_start, offset_end, label) precision, recall, and F1."""
    pred_set = {(e.offset_start, e.offset_end, e.label) for e in predicted}
    gold_set = set(gold)
    tp = len(pred_set & gold_set)
    fp = len(pred_set - gold_set)
    fn = len(gold_set - pred_set)
    precision = tp / len(pred_set) if pred_set else 0.0
    recall = tp / len(gold_set) if gold_set else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "pred_count": len(pred_set),
        "gold_count": len(gold_set),
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "missed": sorted(gold_set - pred_set),
        "extra": sorted(pred_set - gold_set),
    }
