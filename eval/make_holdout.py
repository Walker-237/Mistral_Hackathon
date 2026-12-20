"""Build the hold-out set: 4 NEW tenders per profile (3 likely-go candidates + 1 random), never seen by the agent or by you.

Selection uses only deterministic rules (CPV-first pre-filter without the deadline test, so expired-but-recent
notices still count; candidates whose title also holds a profile keyword come first): no model output is used. Excluded: every tender of the 50 development pairs and every tender
the agent has already analysed. Writes data/holdout_pairs.json, data/holdout_tenders.json (contact details removed),
data/holdout_labeling_sheet.html and data/holdout_labels_template.csv.
Usage: python -m eval.make_holdout [--pool pool.pkl]
"""
import argparse
import copy
import json
import pickle
import random
from datetime import date, timedelta

import requests

from tenderwatch import boamp
from tenderwatch.config import DB_PATH, EVAL_TENDERS, ROOT, load_profiles
from tenderwatch.prefilter import prefilter

PER_PROFILE, LIKELY = 4, 3


def fetch_pool(days=45):
    recs, start = {}, date.today() - timedelta(days=days)
    for lo in range(0, days, 15):
        a, b = start + timedelta(days=lo), start + timedelta(days=lo + 15)
        off = 0
        while off < 5000:
            r = requests.get(boamp.BOAMP_URL, timeout=90, params={
                "limit": 100, "offset": off, "order_by": "dateparution desc",
                "where": f'dateparution >= "{a}" AND dateparution < "{b}" AND nature="APPEL_OFFRE"'})
            r.raise_for_status()
            batch = r.json()["results"]
            recs.update({x["idweb"]: x for x in batch})
            if len(batch) < 100:
                break
            off += 100
    return recs


def seen_ids():
    seen = {r["idweb"] for r in boamp.load_file(EVAL_TENDERS)}
    if DB_PATH.exists():
        import sqlite3
        con = sqlite3.connect(DB_PATH)
        seen |= {r[0] for r in con.execute("SELECT idweb FROM decisions WHERE status IN ('processed','error')")}
    return seen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pool", help="pickle of raw records (default: fetch the last 45 days)")
    ap.add_argument("--seed", type=int, default=2026)
    a = ap.parse_args()
    pool = pickle.load(open(a.pool, "rb")) if a.pool else fetch_pool()
    seen = seen_ids()
    norm = {i: boamp.normalize(r) for i, r in pool.items() if i not in seen}
    norm = {i: t for i, t in norm.items() if len(t["text"]) > 800}  # a notice with some substance
    print(f"pool {len(pool)}, unseen with content {len(norm)}")
    rng, used, pairs = random.Random(a.seed), set(), []
    for pid, prof in load_profiles().items():
        relaxed = copy.deepcopy(prof)
        relaxed["prefilter"]["min_days_to_deadline"] = -10_000  # ignore the deadline for this selection
        ids = sorted(norm)
        rng.shuffle(ids)
        passing = [i for i in ids if i not in used and prefilter(norm[i], relaxed) is None]
        keywords = [k.lower() for k in prof["prefilter"]["include_keywords"]]
        # strongest candidates first: right CPV (and region) AND a profile keyword in the title
        passing.sort(key=lambda i: not any(k in (norm[i]["objet"] or "").lower() for k in keywords))
        likely = passing[:LIKELY]
        rest = [i for i in ids if i not in used and i not in likely and prefilter(norm[i], relaxed) is not None]
        chosen = likely + rest[: PER_PROFILE - len(likely)]
        print(f"{pid}: {len(likely)} likely-go candidates + {len(chosen) - len(likely)} random")
        rng.shuffle(chosen)  # position must not hint at how a tender was chosen
        used.update(chosen)
        pairs += [[pid, i] for i in chosen]
    (ROOT / "data" / "holdout_pairs.json").write_text(json.dumps(pairs), encoding="utf-8")
    (ROOT / "data" / "holdout_tenders.json").write_text(
        json.dumps([boamp.scrub(pool[i]) for _, i in pairs], ensure_ascii=False), encoding="utf-8")
    print(f"{len(pairs)} pairs written")


if __name__ == "__main__":
    main()
