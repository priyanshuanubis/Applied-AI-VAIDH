"""Task 4 Part 2: Generate source-linked Client A meeting minutes from predicted semantic roles."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from src.config import MEETINGS_DIR, MODELS_DIR, TASK4_DIR, resolve_pack_path
from src.train_meeting_classifier import (
    MAX_LENGTH,
    build_span_context,
    load_label_schema,
    parse_transcript_turns,
)


def predict_meeting_spans(
    meeting_id: str = "matter-a-meeting",
    split_file: str = "public_eval",
    model_dir: Optional[Path] = None,
) -> List[Dict[str, Any]]:
    """Run the saved fine-tuned meeting classifier on a meeting's spans (never reading gold labels)."""
    model_path = model_dir or (MODELS_DIR / "meeting_classifier")
    if not model_path.exists():
        raise FileNotFoundError(f"[MEETING_MODEL_MISSING] Saved meeting classifier not found at {model_path}")

    _, name_to_id, id_to_name = load_label_schema()
    rows = [json.loads(l) for l in open(MEETINGS_DIR / f"{split_file}.jsonl", encoding="utf-8")]
    target = next((r for r in rows if r["meeting_id"] == meeting_id), None)
    if target is None:
        raise ValueError(f"Meeting {meeting_id} not found in {split_file}.jsonl")

    transcript = resolve_pack_path(target["source_file"]).read_text(encoding="utf-8")
    turns = parse_transcript_turns(transcript)

    text_a_list, text_b_list, meta = [], [], []
    for sp in target["spans"]:
        ta, tb = build_span_context(transcript, turns, sp)
        text_a_list.append(ta)
        text_b_list.append(tb)
        meta.append(sp)

    tokenizer = AutoTokenizer.from_pretrained(model_path)
    model = AutoModelForSequenceClassification.from_pretrained(model_path)
    model.eval()

    enc = tokenizer(
        text_a_list,
        text_b_list,
        padding=True,
        truncation=True,
        max_length=MAX_LENGTH,
        return_tensors="pt",
    )
    with torch.no_grad():
        logits = model(input_ids=enc["input_ids"], attention_mask=enc["attention_mask"]).logits
        probs = torch.softmax(logits, dim=-1)
        pred_ids = torch.argmax(logits, dim=-1).tolist()

    out = []
    for sp, pid, pr in zip(meta, pred_ids, probs.tolist()):
        out.append(
            {
                "meeting_id": meeting_id,
                "source_file": target["source_file"],
                "span_id": sp["span_id"],
                "turn_id": sp["turn_id"],
                "speaker": sp["speaker"],
                "offset_start": sp["offset_start"],
                "offset_end": sp["offset_end"],
                "text": sp["text"],
                "predicted_role": id_to_name[pid],
                "confidence": round(max(pr), 4),
            }
        )
    return out


def _extract_assignee(span_text: str, speaker: str, turn_spans: List[Dict[str, Any]]) -> str:
    """Extract responsible person ONLY when explicitly stated; otherwise preserve 'not stated'."""
    low = span_text.lower()
    turn_text_all = " ".join(s["text"].lower() for s in turn_spans)
    # Explicit refusal/unassigned statement
    if "not assigned" in turn_text_all or "unassigned" in turn_text_all or "not assume" in turn_text_all:
        return "not stated"

    # Explicit named addressee in imperative/request ("Arjun, please ...")
    m_named = re.match(r"^(Nisha|Arjun|Meera)\s*,", span_text)
    if m_named:
        return m_named.group(1)

    # First-person commitment ("I will ...", "I accept ...")
    if re.search(r"\b(i will|i'll|i accept)\b", low):
        return speaker

    # Collective commitment ("We will ...")
    if re.search(r"\bwe will\b", low):
        return "Meeting team (collective)"

    return "not stated"


def _extract_deadline(span: Dict[str, Any], turn_spans: List[Dict[str, Any]]) -> str:
    """Associate a DEADLINE span only if explicitly stated in the same turn; otherwise 'not stated'."""
    turn_text_all = " ".join(s["text"].lower() for s in turn_spans)
    if "not set a deadline" in turn_text_all or "no deadline" in turn_text_all or "have not agreed a deadline" in turn_text_all or "leave both fields unassigned" in turn_text_all:
        return "not stated"

    for s in turn_spans:
        if s["predicted_role"] == "DEADLINE":
            dm = re.search(r"\b\d{1,2}\s+[A-Z][a-z]+\s+\d{4}\b", s["text"])
            return dm.group(0) if dm else s["text"]

    dm_self = re.search(r"\bby\s+(\d{1,2}\s+[A-Z][a-z]+\s+\d{4})\b", span["text"])
    if dm_self:
        return dm_self.group(1)

    return "not stated"


def generate_client_a_minutes(predictions: Optional[List[Dict[str, Any]]] = None) -> Dict[str, Any]:
    """Generate structured, source-linked minutes for Client A from predicted semantic roles."""
    preds = predictions if predictions is not None else predict_meeting_spans("matter-a-meeting", "public_eval")

    # Group spans by turn_id so later/surrounding turn context informs assignees, deadlines, and non-commitments
    by_turn: Dict[str, List[Dict[str, Any]]] = {}
    for p in preds:
        by_turn.setdefault(p["turn_id"], []).append(p)

    statements: List[Dict[str, Any]] = []
    decisions: List[Dict[str, Any]] = []
    required_documents: List[Dict[str, Any]] = []
    pending_actions: List[Dict[str, Any]] = []
    tentative_suggestions: List[Dict[str, Any]] = []
    risks: List[Dict[str, Any]] = []
    deadlines_events: List[Dict[str, Any]] = []
    open_questions: List[Dict[str, Any]] = []

    for p in preds:
        role = p["predicted_role"]
        turn_spans = by_turn[p["turn_id"]]
        turn_low = " ".join(s["text"].lower() for s in turn_spans)
        citation = {
            "turn_id": p["turn_id"],
            "span_id": p["span_id"],
            "speaker": p["speaker"],
            "offset_start": p["offset_start"],
            "offset_end": p["offset_end"],
            "source_file": p["source_file"],
            "quote": p["text"],
            "predicted_role": role,
        }

        if role in {"FACT", "LEGAL_REFERENCE", "LEGAL_INTERPRETATION"}:
            statements.append(citation)
        elif role == "DECISION":
            # Detect non-authorisation / deferred / held decisions
            status = "held_or_rejected" if any(k in p["text"].lower() for k in ("not agreed", "no one is authorised", "keep any draft", "not approving")) else "agreed"
            decisions.append({**citation, "status": status})
        elif role == "DOCUMENT_STATUS":
            required_documents.append(citation)
        elif role == "ACTION_ITEM":
            # Do not convert tentative suggestions into active actions if speaker explicitly disclaims commitment
            if "not a commitment" in turn_low or "suggestion for discussion" in turn_low:
                tentative_suggestions.append({**citation, "note": "Disclaimed as tentative suggestion, not active action"})
                continue
            assignee = _extract_assignee(p["text"], p["speaker"], turn_spans)
            deadline = _extract_deadline(p, turn_spans)
            pending_actions.append(
                {
                    "action": p["text"],
                    "assignee": assignee,
                    "deadline": deadline,
                    **citation,
                }
            )
        elif role == "RECOMMENDATION":
            tentative_suggestions.append(citation)
        elif role == "RISK":
            risks.append(citation)
        elif role in {"DEADLINE", "SCHEDULED_EVENT"}:
            deadlines_events.append(citation)
        elif role == "OPEN_QUESTION":
            open_questions.append(citation)

    minutes = {
        "meeting_id": "matter-a-meeting",
        "matter_id": "matter-a",
        "source_file": "data/meetings/client_a_meeting.txt",
        "total_spans_classified": len(preds),
        "relevant_statements": statements,
        "decisions": decisions,
        "required_documents_and_gaps": required_documents,
        "pending_actions": pending_actions,
        "tentative_suggestions_not_actions": tentative_suggestions,
        "risks": risks,
        "deadlines_and_events": deadlines_events,
        "open_questions": open_questions,
        "predicted_spans": preds,
    }
    (TASK4_DIR / "client_a_minutes.json").write_text(
        json.dumps(minutes, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return minutes
