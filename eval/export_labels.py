"""Build the labeling set: 5 profiles x 10 real BOAMP tenders = 50 pairs.

Per profile: 7 tenders that look plausible (pass the cheap pre-filter, so go AND no-go are likely)
plus 3 random others (easy no-go). Fixed seed => reproducible. Writes:
  data/eval_tenders.json    raw BOAMP records (committed, so the eval stays reproducible after deadlines pass)
  data/labels_template.csv  fill the `label` column with go / no-go, save as data/labels.csv
Usage: python -m eval.export_labels [--days 10] [--per-profile 10]
"""
import argparse
import csv
import json
import random
from datetime import date, timedelta

from tenderwatch import boamp
from tenderwatch.config import LABELS_TEMPLATE, ROOT, load_profiles


def plausible(t, profile):
    cfg = profile["prefilter"]
    return any((t["cpv"] or "").startswith(p) for p in cfg["cpv_prefixes"]) or any(
        k.lower() in (t["objet"] or "").lower() for k in cfg["include_keywords"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=10)
    ap.add_argument("--per-profile", type=int, default=10)
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    rng = random.Random(a.seed)

    raw = boamp.fetch_since(date.today() - timedelta(days=a.days), max_records=3000)
    norm = {r["idweb"]: (r, boamp.normalize(r)) for r in raw}
    print(f"{len(norm)} notices fetched")
    used, rows, keep = set(), [], {}
    n_plaus = round(a.per_profile * 0.7)
    for pid, prof in load_profiles().items():
        ids = sorted(norm)
        rng.shuffle(ids)
        pl = [i for i in ids if i not in used and plausible(norm[i][1], prof)][:n_plaus]
        others = [i for i in ids if i not in used and i not in pl][: a.per_profile - len(pl)]
        if len(pl) < n_plaus:
            print(f"  ! only {len(pl)} plausible tenders for {pid}; increase --days")
        for i in pl + others:
            used.add(i)
            t = norm[i][1]
            keep[i] = norm[i][0]
            rows.append([pid, i, "", t["objet"], t["buyer"], t["dept"], t["deadline"], t["url"]])
    (ROOT / "data" / "eval_tenders.json").write_text(json.dumps(list(keep.values()), ensure_ascii=False), encoding="utf-8")
    with open(LABELS_TEMPLATE, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["profile_id", "idweb", "label", "objet", "buyer", "dept", "deadline", "url"])
        w.writerows(rows)
    print(f"{len(rows)} pairs written to {LABELS_TEMPLATE}. Fill 'label' (go / no-go), save as data/labels.csv")


if __name__ == "__main__":
    main()
