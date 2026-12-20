"""Build the blind labeling material (default: data/eval_pairs.json + data/eval_tenders.json).

Writes data/labeling_sheet.html (click go / no-go, type a reason, download labels.csv) and
data/labels_template.csv. No agent or model output is used: tender facts are read straight from the notice.
Usage: python -m eval.make_labeling_sheet [--pairs P --tenders T --sheet S --template C --name NAME]
"""
import argparse
import csv
import html
import json
import re

from tenderwatch import boamp
from tenderwatch.config import EVAL_TENDERS, LABELS_TEMPLATE, ROOT, load_profiles

PAIRS = ROOT / "data" / "eval_pairs.json"
SHEET = ROOT / "data" / "labeling_sheet.html"
HINT = ("Décidez d'après le profil à gauche : services, « Ne fait pas », certifications, zone, montant max. "
        "Répondez comme si la date limite n'était pas dépassée.")
REQUIREMENT = re.compile(r"(?i)capacite|selectioncriteria|qualification|qualibat|certif|habilitation|chiffre d.affaires|"
                         r"r[ée]f[ée]rences?\b|\bHDS\b|\bISO ?\d|agr[ée]ment")
NOISE = re.compile(r"(?i)URI|DocumentReference|Appeal|PostalAddress|listName|TypeCode|recours|tribunal")


def values(raw: str) -> str:
    """Estimated amounts found in the notice, whatever the form schema."""
    found = []

    def walk(node, inside=False):
        if isinstance(node, dict):
            for k, v in node.items():
                if not k.startswith("@"):
                    walk(v, inside or bool(re.search(r"(?i)estimat|valeur$|OverallContractAmount", k)))
        elif isinstance(node, list):
            for v in node:
                walk(v, inside)
        elif inside and re.fullmatch(r"\d+([.,]\d+)?", str(node).strip()):
            amount = float(str(node).replace(",", "."))
            if amount >= 1000:
                found.append(f"{amount:,.0f} €".replace(",", " "))

    walk(json.loads(raw))
    return ", ".join(dict.fromkeys(found)) or "non indiquée"


def facts(rec: dict) -> dict:
    t = boamp.normalize(rec)
    lines = t["text"].split("\n")[2:]
    pick = lambda rx: [x for x in lines if rx.search(x) and not NOISE.search(x)]
    descriptions = pick(re.compile(r"(?i)description|intitule|ProcurementProject\.Name"))
    return {
        **t,
        "value": values(rec["donnees"]),
        "descriptions": list(dict.fromkeys(x.split(": ", 1)[-1][:1500] for x in descriptions))[:8],
        "requirements": list(dict.fromkeys(x.split(": ", 1)[-1] for x in pick(REQUIREMENT)))[:10],
    }


def ul(items, empty="—"):
    return "<ul>" + "".join(f"<li>{html.escape(str(i))}</li>" for i in items) + "</ul>" if items else f"<p>{empty}</p>"


def profile_card(p):
    refs = ", ".join(f"{k} : {v}" for k, v in p["references_by_sector"].items())
    return f"""<div class="card profile"><h3>{html.escape(p['name'])} — {html.escape(p['sector'])}</h3>
<p><b>Effectif</b> {p['team_size']} · <b>CA</b> {p['revenue_eur']:,} € · <b>Marché max</b> {p['max_contract_eur']:,} €<br>
<b>Zone</b> {', '.join(p['regions']) or 'toute la France'} · <b>À distance</b> {'oui' if p['remote_ok'] else 'non'}</p>
<b>Services</b>{ul(p['services'])}<b>Ne fait pas</b>{ul(p['excluded_services'])}
<p><b>Certifications</b> : {html.escape(', '.join(p['certifications']))}<br>
<b>Non détenues</b> : {html.escape(', '.join(p['not_certified']))}<br><b>Références (3 ans)</b> : {html.escape(refs)}</p></div>"""


def tender_card(n, pid, f):
    key = f"{pid}|{f['idweb']}"
    return f"""<section class="pair" data-key="{key}">
<div class="card tender"><h3>{n}. {html.escape(f['objet'] or '')}</h3>
<p><b>Acheteur</b> {html.escape(f['buyer'] or '?')} · <b>Département(s)</b> {f['dept'] or '?'}<br>
<b>Montant estimé</b> {f['value']} · <b>Date limite</b> {str(f['deadline'])[:10]} · <a href="{f['url']}" target="_blank">avis BOAMP</a></p>
<b>Objet et lots</b>{ul(f['descriptions'])}<b>Exigences repérées dans l'avis</b>{ul(f['requirements'], 'Aucune détaillée (voir le règlement de consultation)')}
<details><summary>Texte complet de l'avis</summary><pre>{html.escape(f['text'])}</pre></details>
<div class="answer"><label><input type="radio" name="{key}" value="go"> GO</label>
<label><input type="radio" name="{key}" value="no-go"> NO-GO</label>
<input type="text" class="reason" placeholder="Pourquoi ? (une phrase)"></div></div></section>"""


PAGE = """<!doctype html><html lang="fr"><meta charset="utf-8"><title>Labeling 50 paires</title>
<style>body{font:15px system-ui;margin:0 auto;max-width:1200px;padding:16px;background:#f5f5f5}
.group{display:grid;grid-template-columns:340px 1fr;gap:16px;margin-bottom:32px}.card{background:#fff;border-radius:8px;padding:12px 16px;margin-bottom:12px}
.profile{position:sticky;top:60px;max-height:85vh;overflow:auto}pre{white-space:pre-wrap;font-size:12px}
.answer{border-top:1px solid #ddd;padding-top:10px}.answer label{margin-right:16px;font-weight:600}.reason{width:60%}
#bar{position:sticky;top:0;background:#222;color:#fff;padding:10px;border-radius:6px;z-index:1}</style>
<div id="bar"><span id="count"></span> <button onclick="save()">Télécharger __FILE__</button>
&nbsp;__HINT__</div>
__BODY__
<script>
const STORE="__STORE__", pairs=[...document.querySelectorAll(".pair")];
let data={}; try{data=JSON.parse(localStorage.getItem(STORE))||{}}catch(e){}
const count=()=>document.getElementById("count").textContent=pairs.filter(p=>data[p.dataset.key]?.label).length+" / "+pairs.length+" labellisés.";
pairs.forEach(p=>{const k=p.dataset.key, r=p.querySelector(".reason"), d=data[k]||{};
 if(d.label)p.querySelector(`input[value="${d.label}"]`).checked=true; r.value=d.reason||"";
 p.addEventListener("input",()=>{data[k]={label:p.querySelector("input[type=radio]:checked")?.value||"",reason:r.value};
  try{localStorage.setItem(STORE,JSON.stringify(data))}catch(e){} count();});});
count();
function save(){const q=s=>'"'+String(s).replace(/"/g,'""')+'"';
 const rows=["profile_id,idweb,label,reason",...pairs.map(p=>{const k=p.dataset.key,d=data[k]||{};
  return [...k.split("|"),d.label||"",q(d.reason||"")].join(",")})];
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\\ufeff"+rows.join("\\r\\n")],{type:"text/csv"}));
 a.download="__FILE__";a.click();}
</script></html>"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pairs", default=str(PAIRS))
    ap.add_argument("--tenders", default=str(EVAL_TENDERS))
    ap.add_argument("--sheet", default=str(SHEET))
    ap.add_argument("--template", default=str(LABELS_TEMPLATE))
    ap.add_argument("--name", default="labels", help="name of the CSV the sheet downloads (without .csv)")
    a = ap.parse_args()
    profiles = load_profiles()
    records = {r["idweb"]: r for r in boamp.load_file(a.tenders)}
    pairs = json.loads(open(a.pairs, encoding="utf-8").read())
    body, rows, n = [], [], 0
    for pid, prof in profiles.items():
        cards = []
        for idweb in [i for p, i in pairs if p == pid]:
            n += 1
            f = facts(records[idweb])
            cards.append(tender_card(n, pid, f))
            rows.append([pid, idweb, "", "", f["objet"], f["buyer"], f["dept"], f["deadline"], f["url"]])
        body.append(f'<div class="group"><div>{profile_card(prof)}</div><div>{"".join(cards)}</div></div>')
    page = (PAGE.replace("__BODY__", "".join(body)).replace("__HINT__", HINT)
            .replace("__STORE__", f"tw-{a.name}").replace("__FILE__", f"{a.name}.csv"))
    open(a.sheet, "w", encoding="utf-8").write(page)
    with open(a.template, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow(["profile_id", "idweb", "label", "reason", "objet", "buyer", "dept", "deadline", "url"])
        w.writerows(rows)
    print(f"{n} pairs -> {a.sheet} and {a.template}")


if __name__ == "__main__":
    main()
