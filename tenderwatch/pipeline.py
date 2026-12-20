"""Daily job: fetch -> store -> prefilter (per profile) -> extract (once) -> decide (per profile)."""
import json
import time
from datetime import date

from . import boamp, llm
from .baseline import baseline
from .config import DEMO_PATH, EVAL_TENDERS, LABELS_PATH, load_profiles
from .db import QUERY, connect, dumps, upsert_tender
from .decide import analyze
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


def process(con, t, profile, log=print, use_prefilter=True):
    pid = profile["id"]
    base = baseline(dict(t), profile)
    reason = prefilter(dict(t), profile) if use_prefilter else None
    if reason:
        con.execute(
            "INSERT OR REPLACE INTO decisions (idweb, profile_id, status, filter_reason, decision, baseline_decision) "
            "VALUES (?,?,?,?,?,?)", (t["idweb"], pid, "filtered", reason, "no-go", base))
        return
    try:
        res = analyze(dict(t), profile, lambda: get_extraction(con, t))
        con.execute(
            "INSERT OR REPLACE INTO decisions (idweb, profile_id, status, decision, confidence, reasons, "
            "business_unit, checklist, baseline_decision, purchase_type, to_verify) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (t["idweb"], pid, "processed", res["decision"], res.get("confidence"), dumps(res.get("reasons", [])),
             res.get("business_unit"), dumps(res.get("checklist", [])), base,
             res.get("purchase_type"), dumps(res.get("to_verify", []))))
    except Exception as e:
        log(f"  ! {t['idweb']} / {pid}: {e}")
        con.execute(
            "INSERT OR REPLACE INTO decisions (idweb, profile_id, status, error, baseline_decision) VALUES (?,?,?,?,?)",
            (t["idweb"], pid, "error", str(e)[:500], base))
    con.commit()


def show(con, idweb, pid, log=print):
    r = con.execute("SELECT t.objet, t.buyer, t.url, t.extraction, d.* FROM decisions d JOIN tenders t USING(idweb) "
                    "WHERE d.idweb=? AND d.profile_id=?", (idweb, pid)).fetchone()
    log(f"\n=== {idweb} | {r['buyer']} | {r['objet']}\n{r['url']}")
    if r["status"] == "error":
        log(f"ERROR: {r['error']}")
        return
    log("EXTRACTION: " + json.dumps(json.loads(r["extraction"]), ensure_ascii=False, indent=2))
    log(f"BOUGHT: {r['purchase_type']}\nDECISION: {r['decision'].upper()} (confidence {r['confidence']}) | unit: {r['business_unit']}")
    for x in json.loads(r["reasons"] or "[]"):
        log(f"  - {x}")
    log(f"TO VERIFY: {json.loads(r['to_verify'] or '[]')}")
    log(f"CHECKLIST: {json.loads(r['checklist'] or '[]')}")


def export_demo(log=print):
    """Snapshot the decisions in SQLite to data/demo_results.json, used by the public demo (no API calls)."""
    with connect() as con:
        rows = [dict(r) for r in con.execute(QUERY)]
    done = sum(r["status"] == "processed" for r in rows)
    if not done:
        log("Nothing to export: run the pipeline first (python run.py).")
        return
    DEMO_PATH.write_text(dumps(rows), encoding="utf-8")
    log(f"{done} decisions ({len(rows)} rows) written to {DEMO_PATH}")


def rerun(ids: list[str], profile_id: str, log=print):
    """Re-extract and re-decide stored tenders (after a prompt change), bypassing the pre-filter."""
    start = time.monotonic()
    profile = load_profiles()[profile_id]
    with connect() as con:
        for idweb in ids:
            con.execute("UPDATE tenders SET extraction=NULL WHERE idweb=?", (idweb,))
            t = con.execute("SELECT * FROM tenders WHERE idweb=?", (idweb,)).fetchone()
            if t is None:
                log(f"{idweb}: not in the database")
                continue
            process(con, t, profile, log, use_prefilter=False)
            show(con, idweb, profile_id, log)
            log(f"PRE-FILTER today: {prefilter(dict(t), profile) or 'passes'}")
    llm.report(time.monotonic() - start, log)


def refilter(log=print):
    """Re-apply the current pre-filter rules to stored rejections. No API call."""
    with connect() as con:
        con.execute("DELETE FROM decisions WHERE status='filtered'")
        n = 0
        for pid, profile in load_profiles().items():
            rows = con.execute("SELECT * FROM tenders t WHERE NOT EXISTS (SELECT 1 FROM decisions d "
                               "WHERE d.idweb=t.idweb AND d.profile_id=?)", (pid,)).fetchall()
            for t in rows:
                if prefilter(dict(t), profile):
                    process(con, t, profile, log)
                    n += 1
    log(f"{n} pre-filter rejections recorded with the current rules")


def run(since: date | None = None, records: list[dict] | None = None, profile_id: str | None = None,
        limit: int | None = None, log=print):
    """`limit` = max number of tenders sent to Mistral per profile (test mode)."""
    start = time.monotonic()
    profiles = load_profiles()
    if profile_id:
        profiles = {profile_id: profiles[profile_id]}
    since = since or boamp.default_since()
    records = records if records is not None else boamp.fetch_since(since)
    held_out = set()
    if not LABELS_PATH.exists() and EVAL_TENDERS.exists():  # stay blind until the eval pairs are labeled
        held_out = {r["idweb"] for r in boamp.load_file(EVAL_TENDERS)}
    with connect() as con:
        new = sum(upsert_tender(con, boamp.normalize(r)) for r in records)
        con.commit()
        log(f"{len(records)} notices fetched, {new} new")
        for pid, profile in profiles.items():
            rows = con.execute(
                "SELECT * FROM tenders t WHERE NOT EXISTS (SELECT 1 FROM decisions d WHERE d.idweb=t.idweb "
                "AND d.profile_id=? AND d.status!='error') ORDER BY dateparution DESC, idweb DESC", (pid,)).fetchall()
            analysed = []
            for t in rows:
                if t["idweb"] in held_out:
                    continue
                if limit and len(analysed) >= limit and prefilter(dict(t), profile) is None:
                    continue
                if prefilter(dict(t), profile) is None:
                    analysed.append(t["idweb"])
                    log(f"[{pid}] analysing {t['idweb']}: {(t['objet'] or '')[:80]}")
                process(con, t, profile, log)
            con.commit()
            log(f"[{pid}] {len(rows)} tenders pre-filtered, {len(analysed)} sent to Mistral")
            if limit:
                for idweb in analysed:
                    show(con, idweb, pid, log)
    llm.report(time.monotonic() - start, log)
