"""Document registry: SHA-256 duplicate detection, revision tracking, and strict client isolation."""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

from src.config import DATA_DIR, resolve_pack_path


@dataclass
class RegisteredDocument:
    """Metadata record for a tracked public or private matter document."""

    document_id: str
    version_id: str
    matter_id: Optional[str]
    scope: str  # "shared_public" | "private_matter"
    path: str
    title: str
    language: str
    sha256: str
    is_duplicate: bool = False
    duplicate_of_path: Optional[str] = None
    revision_of: Optional[str] = None
    superseded_by: Optional[str] = None
    active: bool = True

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def compute_file_sha256(path: Path) -> str:
    """Compute SHA-256 hex digest of raw file bytes."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


class DocumentRegistry:
    """Manages public/client documents, duplicate uploads, versions, and matter isolation."""

    def __init__(self, manifest_path: Optional[Path] = None):
        self.manifest_path = manifest_path or (DATA_DIR / "document_manifest.json")
        self.records: List[RegisteredDocument] = []
        self.sha_to_canonical: Dict[str, RegisteredDocument] = {}
        self.active_response_version: str = "v1"
        self._load_manifest()

    def _load_manifest(self) -> None:
        raw = json.loads(self.manifest_path.read_text(encoding="utf-8"))

        for entry in raw.get("public_raw_documents", []):
            p = resolve_pack_path(entry["path"])
            actual_sha = compute_file_sha256(p) if p.exists() else entry.get("sha256", "")
            is_dup = "duplicate_of" in entry or (actual_sha in self.sha_to_canonical)
            dup_of = entry.get("duplicate_of")
            if not dup_of and actual_sha in self.sha_to_canonical:
                dup_of = self.sha_to_canonical[actual_sha].path
            rec = RegisteredDocument(
                document_id=entry["document_id"],
                version_id=entry.get("version_id", "v1"),
                matter_id=None,
                scope="shared_public",
                path=entry["path"],
                title=p.name,
                language=entry.get("language", "en"),
                sha256=actual_sha,
                is_duplicate=is_dup,
                duplicate_of_path=dup_of,
                active=True,
            )
            self.records.append(rec)
            if actual_sha and actual_sha not in self.sha_to_canonical:
                self.sha_to_canonical[actual_sha] = rec

        # Track client documents and revision chain
        matter_entries = raw.get("private_matter_documents", [])
        # Map (document_id, revision_of) -> newer version_id
        superseded_map: Dict[tuple, str] = {}
        for entry in matter_entries:
            if entry.get("revision_of"):
                superseded_map[(entry["document_id"], entry["revision_of"])] = entry["version_id"]

        for entry in matter_entries:
            p = resolve_pack_path(entry["path"])
            actual_sha = compute_file_sha256(p) if p.exists() else entry.get("sha256", "")
            doc_id = entry["document_id"]
            ver_id = entry.get("version_id", "v1")
            rec = RegisteredDocument(
                document_id=doc_id,
                version_id=ver_id,
                matter_id=entry["matter_id"],
                scope="private_matter",
                path=entry["path"],
                title=entry.get("title", p.name),
                language=entry.get("language", "en"),
                sha256=actual_sha,
                is_duplicate=False,
                revision_of=entry.get("revision_of"),
                superseded_by=superseded_map.get((doc_id, ver_id)),
                active=bool(entry.get("active_at_start", True)),
            )
            self.records.append(rec)
            if actual_sha and actual_sha not in self.sha_to_canonical:
                self.sha_to_canonical[actual_sha] = rec

    def set_matter_a_response_version(self, version_id: str) -> None:
        """Switch Client A's active response version between 'v1' and 'v2', keeping v1 linkable."""
        if version_id not in {"v1", "v2"}:
            raise ValueError(f"Unsupported response version: {version_id}")
        self.active_response_version = version_id
        for rec in self.records:
            if rec.document_id == "matter-a-response" and rec.matter_id == "matter-a":
                rec.active = rec.version_id == version_id

    def check_upload_identity(self, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """Check whether uploaded bytes match an existing canonical file (exact SHA-256 duplicate check)."""
        sha = hashlib.sha256(file_bytes).hexdigest()
        canonical = self.sha_to_canonical.get(sha)
        if canonical is not None:
            return {
                "filename": filename,
                "sha256": sha,
                "status": "duplicate_exact_bytes",
                "is_duplicate": True,
                "canonical_document_id": canonical.document_id,
                "canonical_version_id": canonical.version_id,
                "canonical_path": canonical.path,
                "scope": canonical.scope,
                "matter_id": canonical.matter_id,
                "message": (
                    f"Recognised identical content under alias '{filename}'. "
                    f"Matched canonical document '{canonical.document_id}' ({canonical.path}) by SHA-256; "
                    "retaining alias without duplicating index records."
                ),
            }
        return {
            "filename": filename,
            "sha256": sha,
            "status": "new_unique_content",
            "is_duplicate": False,
            "canonical_document_id": None,
            "canonical_path": None,
            "message": f"New unique content ({len(file_bytes)} bytes, SHA-256 {sha[:12]}...).",
        }

    def list_accessible_documents(self, active_matter: Optional[str]) -> List[RegisteredDocument]:
        """Enforce client isolation: return shared_public docs plus only active_matter's private docs."""
        out: List[RegisteredDocument] = []
        for rec in self.records:
            if rec.scope == "shared_public":
                out.append(rec)
            elif active_matter and rec.matter_id == active_matter:
                out.append(rec)
        return out

    def get_document(
        self,
        document_id: str,
        version_id: Optional[str] = None,
        requesting_matter: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Fetch a specific document/version while strictly enforcing matter isolation and revision warnings."""
        matches = [
            r
            for r in self.records
            if r.document_id == document_id and (version_id is None or r.version_id == version_id)
        ]
        if not matches:
            return {
                "allowed": False,
                "error": f"Document '{document_id}' (version={version_id}) not found.",
                "record": None,
            }
        # Prefer active if version_id omitted
        rec = next((m for m in matches if m.active), matches[0])

        if rec.scope == "private_matter" and rec.matter_id != requesting_matter:
            return {
                "allowed": False,
                "error": (
                    f"[CLIENT_ISOLATION_DENIED] Active client '{requesting_matter}' cannot access "
                    f"private document '{document_id}' belonging to '{rec.matter_id}'."
                ),
                "record": None,
            }

        # Check if a newer copy exists (and whether it is active or available)
        newer_notice = None
        if rec.superseded_by:
            newer_notice = (
                f"Notice: This citation opens original version '{rec.version_id}' ({Path(rec.path).name}). "
                f"A newer corrected copy '{rec.superseded_by}' exists."
            )

        return {
            "allowed": True,
            "error": None,
            "record": rec,
            "newer_version_notice": newer_notice,
        }
