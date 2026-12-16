import json
import sqlite3
from contextlib import contextmanager

from .config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS tenders (
    idweb TEXT PRIMARY KEY,
    dateparution TEXT, deadline TEXT, objet TEXT, buyer TEXT, dept TEXT,
    cpv TEXT, url TEXT, text TEXT,
    extraction TEXT,                     -- JSON from Mistral (profile-independent)
    extract_error TEXT,
    fetched_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS decisions (
    idweb TEXT, profile_id TEXT,
    status TEXT,                         -- filtered | processed | error
    filter_reason TEXT,
    decision TEXT,                       -- go | no-go
    confidence TEXT,                     -- high | medium | low
    purchase_type TEXT,                  -- service | licence_ou_fourniture | travaux
    to_verify TEXT,                      -- JSON list
    reasons TEXT,                        -- JSON list
    business_unit TEXT,
    checklist TEXT,                      -- JSON list
    baseline_decision TEXT,
    error TEXT,
    processed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (idweb, profile_id)
);
"""


# one row per (tender, profile) decision, as shown by the dashboard
QUERY = (
    "SELECT d.profile_id, d.status, d.decision, d.confidence, d.reasons, d.purchase_type, d.to_verify, d.business_unit, d.checklist, "
    "t.idweb, t.objet, t.buyer, t.dept, t.deadline, t.url, t.extraction "
    "FROM decisions d JOIN tenders t USING(idweb) ORDER BY t.deadline"
)


@contextmanager
def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    have = {r["name"] for r in con.execute("PRAGMA table_info(decisions)")}
    for col in ("purchase_type", "to_verify"):  # databases created by an earlier version
        if col not in have:
            con.execute(f"ALTER TABLE decisions ADD COLUMN {col} TEXT")
    try:
        yield con
        con.commit()
    finally:
        con.close()


def upsert_tender(con, t: dict) -> bool:
    """Insert a tender if unseen. Returns True when new; already-known ones are skipped."""
    if con.execute("SELECT 1 FROM tenders WHERE idweb=?", (t["idweb"],)).fetchone():
        return False
    cols = ["idweb", "dateparution", "deadline", "objet", "buyer", "dept", "cpv", "url", "text"]
    con.execute(
        f"INSERT INTO tenders ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})",
        [t.get(c) for c in cols],
    )
    return True


def dumps(x) -> str:
    return json.dumps(x, ensure_ascii=False)
