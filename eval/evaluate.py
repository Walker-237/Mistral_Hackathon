"""Compare agent decisions and a keyword baseline with hand labels (data/labels.csv).

labels.csv columns: profile_id, idweb, label (go | no-go) [other columns ignored]
Usage: python -m eval.evaluate [--labels data/labels.csv]
The agent is run on every labeled pair (pre-filter bypassed: we measure the decision quality itself).
"""
import argparse
import hashlib
import json
import time

import pandas as pd

from tenderwatch import boamp, decide as decide_mod, extract as extract_mod, llm
from tenderwatch.baseline import baseline
from tenderwatch.config import EVAL_TENDERS, LABELS_PATH, MISTRAL_MODEL, ROOT, load_profiles
from tenderwatch.decide import decide
from tenderwatch.extract import extract


def norm_label(x):
    x = str(x).strip().lower().replace("_", "-").replace(" ", "-")
    return {"go": "go", "no-go": "no-go", "nogo": "no-go"}.get(x)


def prf(df, col):
    tp = ((df[col] == "go") & (df.label == "go")).sum()
    fp = ((df[col] == "go") & (df.label == "no-go")).sum()
    fn = ((df[col] == "no-go") & (df.label == "go")).sum()
    p = tp / (tp + fp) if tp + fp else float("nan")
    r = tp / (tp + fn) if tp + fn else float("nan")
    return p, r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels", default=str(LABELS_PATH))
    ap.add_argument("--limit", type=int, help="only the first N labeled pairs (results.md is not overwritten)")
    a = ap.parse_args()
    start = time.monotonic()

    labels = pd.read_csv(a.labels, dtype=str).fillna("")
    labels["label"] = labels["label"].map(norm_label)
    if labels["label"].isna().any():
        raise SystemExit("Some labels are empty/invalid: use 'go' or 'no-go' in data/labels.csv")
    if a.limit:
        labels = labels.head(a.limit)
    if "reason" not in labels:
        labels["reason"] = ""
    profiles = load_profiles()
    tenders = {t["idweb"]: t for t in map(boamp.normalize, boamp.load_file(EVAL_TENDERS))}

    version = hashlib.sha1((extract_mod.SYSTEM + decide_mod.SYSTEM + MISTRAL_MODEL).encode()).hexdigest()[:8]
    cache_path = ROOT / "data" / f"eval_cache_{version}.json"  # a prompt or model change starts a new cache
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {"ex": {}, "dec": {}}
    out = []
    for i, row in labels.iterrows():
        t, prof = tenders[row.idweb], profiles[row.profile_id]
        k = f"{row.profile_id}|{row.idweb}"
        if row.idweb not in cache["ex"]:
            cache["ex"][row.idweb] = extract(t)
        if k not in cache["dec"]:
            cache["dec"][k] = decide(cache["ex"][row.idweb], prof, t)
        cache_path.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
        d = cache["dec"][k]
        out.append({"profile_id": row.profile_id, "idweb": row.idweb, "objet": (t["objet"] or "")[:90],
                    "label": row.label, "agent": d["decision"], "confidence": d["confidence"], "baseline": baseline(t, prof),
                    "your_reason": row.reason, "reasons": " | ".join(d.get("reasons", []))})
        print(f"[{i + 1}/{len(labels)}] {k}: label={row.label} agent={d['decision']} baseline={out[-1]['baseline']}")
    df = pd.DataFrame(out)

    lines = ["# Evaluation results", "", f"{len(df)} labeled (profile, tender) pairs, {df.profile_id.nunique()} profiles.", ""]
    rows = []
    for name, g in [("**ALL**", df)] + [(profiles[p]["name"], g) for p, g in df.groupby("profile_id")]:
        pa, ra = prf(g, "agent")
        pb, rb = prf(g, "baseline")
        rows.append({"profile": name, "n": len(g), "agent agreement": f"{(g.agent == g.label).mean():.0%}",
                     "baseline agreement": f"{(g.baseline == g.label).mean():.0%}",
                     "agent go-precision": f"{pa:.0%}", "agent go-recall": f"{ra:.0%}",
                     "baseline go-precision": f"{pb:.0%}", "baseline go-recall": f"{rb:.0%}"})
    lines += [pd.DataFrame(rows).to_markdown(index=False), ""]
    for col in ("agent", "baseline"):
        lines += [f"## Confusion matrix: {col} (rows = your label)", "",
                  pd.crosstab(df.label, df[col]).to_markdown(), ""]
    err = df[df.agent != df.label]
    lines += [f"## Agent errors ({len(err)})", ""]
    for _, e in err.iterrows():
        lines.append(f"- **{e.profile_id}** `{e.idweb}` {e.objet}: label **{e.label}** ({e.your_reason or 'no reason given'}), agent **{e.agent}** ({e.confidence} confidence): {e.reasons}")
    text = "\n".join(lines)
    print("\n" + text)
    if not a.limit:
        (ROOT / "eval" / "results.md").write_text(text, encoding="utf-8")
        df.to_csv(ROOT / "eval" / "results.csv", index=False)
    llm.report(time.monotonic() - start)


if __name__ == "__main__":
    main()
