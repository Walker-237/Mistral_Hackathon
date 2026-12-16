"""Daily job: fetch -> store -> prefilter (per profile) -> extract (once) -> decide (per profile)."""
import json
from datetime import date

from . import boamp
from .baseline import baseline
from .config import load_profiles
from .db import connect, dumps, upsert_tender
from .decide import decide
from .extract import extract
from .prefilter import prefilter


def get_extraction(con, t) -> dict:
    """Extraction is profile-independent, so it is computed once per tender and cached."""
    if t["extraction"]:
        return json.loads(t["extraction"])
    ex = extract(dict(t))
    con.execute("UPDATE tenders SET extraction=?, extract_error=NULL WHERE idweb=?", (dumps(ex), t["idweb"]))
    con.commit()
    return ex


def process(con, t, profile, log=print):
    pid = profile["id"]
    base = baseline(dict(t), profile)
    reason = prefilter(dict(t), profile)
    if reason:
        con.execute(
            "INSERT OR REPLACE INTO decisions (idweb, profile_id, status, filter_reason, decision, baseline_decision) "
            "VALUES (?,?,?,?,?,?)", (t["idweb"], pid, "filtered", reason, "no-go", base))
        return
    try:
        res = decide(get_extraction(con, t), profile)
        con.execute(
            "INSERT OR REPLACE INTO decisions (idweb, profile_id, status, decision, confidence, reasons, "
            "business_unit, checklist, baseline_decision) VALUES (?,?,?,?,?,?,?,?,?)",
            (t["idweb"], pid, "processed", res["decision"], res.get("confidence"), dumps(res.get("reasons", [])),
             res.get("business_unit"), dumps(res.get("checklist", [])), base))
    except Exception as e:
        log(f"  ! {t['idweb']} / {pid}: {e}")
        con.execute(
            "INSERT OR REPLACE INTO decisions (idweb, profile_id, status, error, baseline_decision) VALUES (?,?,?,?,?)",
            (t["idweb"], pid, "error", str(e)[:500], base))
    con.commit()


def run(since: date | None = None, records: list[dict] | None = None, log=print):
    profiles = load_profiles()
    since = since or boamp.default_since()
    records = records if records is not None else boamp.fetch_since(since)
    with connect() as con:
        new = sum(upsert_tender(con, boamp.normalize(r)) for r in records)
        con.commit()
        log(f"{len(records)} notices fetched, {new} new")
        for pid, profile in profiles.items():
            rows = con.execute(
                "SELECT * FROM tenders t WHERE NOT EXISTS (SELECT 1 FROM decisions d WHERE d.idweb=t.idweb "
                "AND d.profile_id=? AND d.status!='error')", (pid,)).fetchall()
            for t in rows:
                process(con, t, profile, log)
            log(f"[{pid}] processed {len(rows)} tenders")
        con.commit()
