"""Central paths and configuration for the Vaidh Applied AI application."""

from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent

# Resolve Data directory (supports either Data/ or data/)
DATA_DIR = ROOT_DIR / "Data"
if not DATA_DIR.exists():
    DATA_DIR = ROOT_DIR / "data"

CLEAN_CORPUS_DIR = DATA_DIR / "clean_corpus"
RAW_PDFS_DIR = DATA_DIR / "raw_pdfs"
MATTERS_DIR = DATA_DIR / "matters"
MEETINGS_DIR = DATA_DIR / "meetings"
EVAL_DIR = DATA_DIR / "evaluation"
REFERENCES_DIR = DATA_DIR / "references"

ARTIFACTS_DIR = ROOT_DIR / "artifacts"
TASK1_DIR = ARTIFACTS_DIR / "task1"
TASK2_DIR = ARTIFACTS_DIR / "task2"
TASK3_DIR = ARTIFACTS_DIR / "task3"
TASK4_DIR = ARTIFACTS_DIR / "task4"
TASK5_DIR = ARTIFACTS_DIR / "task5"
MODELS_DIR = ARTIFACTS_DIR / "models"
CACHE_DIR = ARTIFACTS_DIR / "cache"
LOGS_DIR = ROOT_DIR / "logs"

for _d in [
    ARTIFACTS_DIR,
    TASK1_DIR,
    TASK2_DIR,
    TASK3_DIR,
    TASK4_DIR,
    TASK5_DIR,
    MODELS_DIR,
    CACHE_DIR,
    LOGS_DIR,
]:
    _d.mkdir(parents=True, exist_ok=True)


def resolve_pack_path(rel_path: str) -> Path:
    """Resolve a student-pack relative path (e.g. 'data/meetings/...') against ROOT_DIR."""
    p = Path(rel_path)
    if p.is_absolute():
        return p
    # Normalize leading data/ or Data/
    parts = list(p.parts)
    if parts and parts[0].lower() == "data":
        return DATA_DIR.joinpath(*parts[1:])
    return ROOT_DIR / p
