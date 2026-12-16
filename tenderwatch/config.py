import json
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

DB_PATH = Path(os.getenv("TENDERS_DB", ROOT / "data" / "tenders.db"))
PROFILES_DIR = ROOT / "data" / "profiles"
LABELS_PATH = ROOT / "data" / "labels.csv"
LABELS_TEMPLATE = ROOT / "data" / "labels_template.csv"

MISTRAL_MODEL = os.getenv("MISTRAL_MODEL", "mistral-small-latest")
BOAMP_URL = "https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records"


def load_profiles() -> dict[str, dict]:
    """All company profiles in data/profiles/*.json, keyed by id."""
    profiles = {}
    for p in sorted(PROFILES_DIR.glob("*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        profiles[d["id"]] = d
    return profiles
