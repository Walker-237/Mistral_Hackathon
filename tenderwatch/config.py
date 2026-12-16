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
EVAL_TENDERS = ROOT / "data" / "eval_tenders.json"
DEMO_PATH = Path(os.getenv("DEMO_RESULTS", ROOT / "data" / "demo_results.json"))

MISTRAL_MODEL = os.getenv("MISTRAL_MODEL", "mistral-small-latest")
MIN_INTERVAL = float(os.getenv("MISTRAL_MIN_INTERVAL", "1.5"))  # seconds between calls
PRICE_IN = float(os.getenv("MISTRAL_PRICE_IN", "0.15"))    # USD per 1M input tokens
PRICE_OUT = float(os.getenv("MISTRAL_PRICE_OUT", "0.60"))  # USD per 1M output tokens
BOAMP_URL = "https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records"


def get_api_key() -> str | None:
    """Streamlit secrets first (cloud deployment), then environment / .env."""
    try:
        import streamlit as st

        if "MISTRAL_API_KEY" in st.secrets:
            return st.secrets["MISTRAL_API_KEY"]
    except Exception:  # no streamlit, or no secrets file
        pass
    key = os.getenv("MISTRAL_API_KEY")
    return None if key == "your-key-here" else key


def load_profiles() -> dict[str, dict]:
    """All company profiles in data/profiles/*.json, keyed by id."""
    profiles = {}
    for p in sorted(PROFILES_DIR.glob("*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        profiles[d["id"]] = d
    return profiles
