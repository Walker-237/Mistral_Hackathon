"""Score the agent against one or more hand-labeled sets.

Usage:
  python run.py eval                                   # data/labels.csv, tag "after_fixes"
  python run.py eval --labels data/labels.csv data/labels_v2.csv
  python run.py eval --labels data/holdout_labels.csv --tenders data/holdout_tenders.json --tag holdout

A labels file has columns profile_id, idweb, label (go | no-go) and optionally reason.
The agent runs once per pair (results cached per code/prompt version: re-scoring a new label file costs no API call).
Compared: always no-go, keyword baseline, the original agent run (eval/results.csv, if present) and the current agent.
"""
import argparse
import hashlib
import json
import time
from pathlib import Path

import pandas as pd

from tenderwatch import boamp, decide as decide_mod, extract as extract_mod, llm, rules
from tenderwatch.baseline import baseline
from tenderwatch.config import EVAL_TENDERS, LABELS_PATH, MISTRAL_MODEL, ROOT, load_profiles
from tenderwatch.decide import analyze
from tenderwatch.extract import extract

ORIGINAL_RUN = ROOT / "eval" / "results.csv"  # the first agent run, before the error analysis


def norm_label(x):
    x = str(x).strip().lower().replace("_", "-").replace(" ", "-")
    return {"go": "go", "no-go": "no-go", "nogo": "no-go"}.get(x)


def short_hash(*parts) -> str:
    return hashlib.sha1("".join(parts).encode()).hexdigest()[:8]


def load_cache(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def run_agent(pairs, tenders, profiles, limit=None):
    """Decision for every (profile, tender) pair, with extraction and decision caches."""
    code = "".join(Path(m.__file__).read_text(encoding="utf-8") for m in (decide_mod, rules))
    ex_path = ROOT / "data" / f"eval_cache_ex_{short_hash(extract_mod.SYSTEM, MISTRAL_MODEL)}.json"
    dec_path = ROOT / "data" / f"eval_cache_dec_{short_hash(code, extract_mod.SYSTEM, MISTRAL_MODEL)}.json"
    ex_cache, dec_cache = load_cache(ex_path), load_cache(dec_path)
    out = []
    for n, (pid, idweb) in enumerate(pairs[:limit] if limit else pairs, 1):
        t, prof, key = tenders[idweb], profiles[pid], f"{pid}|{idweb}"

        def get_extraction():
            if idweb not in ex_cache:
                ex_cache[idweb] = extract(t)
                ex_path.write_text(json.dumps(ex_cache, ensure_ascii=False), encoding="utf-8")
            return ex_cache[idweb]

        if key not in dec_cache:
            dec_cache[key] = analyze(t, prof, get_extraction)
            dec_path.write_text(json.dumps(dec_cache, ensure_ascii=False), encoding="utf-8")
        d = dec_cache[key]
        out.append({"profile_id": pid, "idweb": idweb, "objet": (t["objet"] or "")[:90], "agent": d["decision"],
                    "decided_by": d.get("decided_by", "llm"), "confidence": d["confidence"],
                    "reasons": " | ".join(d.get("reasons", [])), "to_verify": " | ".join(d.get("to_verify", [])),
                    "baseline": baseline(t, prof)})
        print(f"[{n}] {key}: agent={d['decision']} ({out[-1]['decided_by']}) baseline={out[-1]['baseline']}")
    return pd.DataFrame(out)


def prf(g, col):
    tp = ((g[col] == "go") & (g.label == "go")).sum()
    fp = ((g[col] == "go") & (g.label == "no-go")).sum()
    fn = ((g[col] == "no-go") & (g.label == "go")).sum()
    return (tp / (tp + fp) if tp + fp else float("nan")), (tp / (tp + fn) if tp + fn else float("nan"))


def score_tables(df, profiles, systems):
    """One row per system, columns overall + per profile; and go precision / recall."""
    groups = [("ALL", df)] + [(profiles[p]["name"], g) for p, g in df.groupby("profile_id")]
    agree, goes = [], []
    for name, col in systems:
        row, row2 = {"system": name}, {"system": name}
        for gname, g in groups:
            ok = (g[col] == g.label).sum()
            row[gname] = f"{ok}/{len(g)} ({ok / len(g):.0%})"
        p, r = prf(df, col)
        row2.update({"go precision": "n/a" if p != p else f"{p:.0%}", "go recall": "n/a" if r != r else f"{r:.0%}",
                     "go answers": int((df[col] == "go").sum())})
        agree.append(row)
        goes.append(row2)
    return pd.DataFrame(agree), pd.DataFrame(goes)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--labels", nargs="+", default=[str(LABELS_PATH)])
    ap.add_argument("--tenders", default=str(EVAL_TENDERS))
    ap.add_argument("--tag", default="after_fixes")
    ap.add_argument("--limit", type=int, help="only the first N pairs; nothing is written")
    a = ap.parse_args()
    start = time.monotonic()

    label_sets = {}
    for path in a.labels:
        df = pd.read_csv(path, dtype=str, encoding="utf-8-sig").fillna("")
        df["label"] = df["label"].map(norm_label)
        if df["label"].isna().any():
            raise SystemExit(f"{path}: empty or invalid labels (use go / no-go)")
        if "reason" not in df:
            df["reason"] = ""
        label_sets[Path(path).stem] = df
    first = next(iter(label_sets.values()))
    pairs = list(zip(first.profile_id, first.idweb))
    for name, df in label_sets.items():
        assert set(zip(df.profile_id, df.idweb)) == set(pairs), f"{name}: not the same pairs as the first label file"

    profiles = load_profiles()
    tenders = {t["idweb"]: t for t in map(boamp.normalize, boamp.load_file(a.tenders))}
    res = run_agent(pairs, tenders, profiles, a.limit)
    if a.limit:
        llm.report(time.monotonic() - start)
        return
    res["always_no_go"] = "no-go"
    if ORIGINAL_RUN.exists() and a.tag != "holdout":
        old = pd.read_csv(ORIGINAL_RUN, dtype=str)[["profile_id", "idweb", "agent"]].rename(columns={"agent": "agent_v1"})
        res = res.merge(old, on=["profile_id", "idweb"], how="left")
    systems = [("Always no-go", "always_no_go"), ("Keyword baseline", "baseline")]
    if "agent_v1" in res:
        systems.append(("Agent, original run", "agent_v1"))
    systems.append(("Agent, after error analysis" if a.tag != "holdout" else "Agent", "agent"))

    lines = [f"# Evaluation: {a.tag}", "", f"{len(res)} (profile, tender) pairs, {res.profile_id.nunique()} profiles. "
             f"Agent decided by rule: {(res.decided_by == 'rule').sum()}, by the LLM: {(res.decided_by == 'llm').sum()}.", ""]
    for name, labels in label_sets.items():
        df = res.merge(labels[["profile_id", "idweb", "label", "reason"]], on=["profile_id", "idweb"])
        agree, goes = score_tables(df, profiles, systems)
        lines += [f"## Labels: {name} ({(df.label == 'go').sum()} go / {(df.label == 'no-go').sum()} no-go)", "",
                  "Agreement with your labels", "", agree.to_markdown(index=False), "",
                  "Go answers", "", goes.to_markdown(index=False), "",
                  "Confusion matrix, current agent (rows = your label)", "", pd.crosstab(df.label, df.agent).to_markdown(), ""]
        err = df[df.agent != df.label]
        lines += [f"### Disagreements with {name} ({len(err)})", ""]
        for _, e in err.iterrows():
            lines.append(f"- **{e.profile_id}** `{e.idweb}` {e.objet}: label **{e.label}** "
                         f"({e.reason or 'no reason given'}), agent **{e.agent}** [{e.decided_by}, {e.confidence} confidence]: "
                         f"{e.reasons[:420]}" + (f" | to verify: {e.to_verify[:160]}" if e.to_verify else ""))
        lines.append("")
    text = "\n".join(lines)
    print("\n" + text)
    (ROOT / "eval" / f"results_{a.tag}.md").write_text(text, encoding="utf-8")
    res.to_csv(ROOT / "eval" / f"results_{a.tag}.csv", index=False)
    llm.report(time.monotonic() - start)


if __name__ == "__main__":
    main()
