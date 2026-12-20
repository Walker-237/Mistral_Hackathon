import json
import os

import streamlit as st

from tenderwatch.config import DB_PATH, DEMO_PATH, load_profiles
from tenderwatch.db import QUERY, connect

st.set_page_config(page_title="TenderWatch", layout="wide")


def secret(name):
    try:
        return st.secrets.get(name)
    except Exception:  # no secrets file locally
        return None


def live_rows():
    if not DB_PATH.exists():
        return []
    with connect() as con:
        return [dict(r) for r in con.execute(QUERY)]


LEVELS = {"high": "élevée", "medium": "moyenne", "low": "faible"}
TYPES = {"service": "prestation de service", "licence_ou_fourniture": "licence / fourniture", "travaux": "travaux"}

profiles = load_profiles()
st.title("TenderWatch : appels d'offres à traiter")

# Demo mode: pre-computed results from a JSON file, no database and no API call.
rows = live_rows()
forced = str(secret("DEMO_MODE") or os.getenv("DEMO_MODE") or "") == "1"
if DEMO_PATH.exists() and (forced or not rows):
    demo = True  # public deployment: no local database, the pre-computed file is the only source
else:
    demo = DEMO_PATH.exists() and st.sidebar.toggle("Mode démo (résultats pré-calculés)", value=False)
if demo:
    rows = json.loads(DEMO_PATH.read_text(encoding="utf-8"))
    st.caption("Mode démo : résultats calculés à l'avance, aucun appel à l'API.")

pid = st.sidebar.selectbox("Entreprise", list(profiles), format_func=lambda p: f"{profiles[p]['name']} ({profiles[p]['sector']})")
show = st.sidebar.radio("Afficher", ["go", "no-go", "tous"])
st.sidebar.caption(profiles[pid]["description"])

rows = [r for r in rows if r["profile_id"] == pid]
done = [r for r in rows if r["status"] == "processed"]
c = st.columns(3)
c[0].metric("Avis vus", len(rows))
c[1].metric("Écartés par le pré-filtre", sum(r["status"] == "filtered" for r in rows))
c[2].metric("GO", sum(r["decision"] == "go" for r in done))

if not done:
    st.info("Aucune décision pour l'instant. Lancez `python run.py`.")
for r in done:
    if show != "tous" and r["decision"] != show:
        continue
    badge = "🟢 GO" if r["decision"] == "go" else "🔴 NO-GO"
    with st.expander(f"{badge} (confiance {LEVELS.get(r['confidence'], '?')})  |  {(r['objet'] or '')[:100]}  |  limite {str(r['deadline'])[:10]}"):
        a, b = st.columns(2)
        a.markdown(f"**Acheteur** : {r['buyer']}  \n**Département** : {r['dept']}  \n"
                   f"**Objet acheté** : {TYPES.get(r.get('purchase_type'), '?')}  \n"
                   f"**Confiance** : {LEVELS.get(r['confidence'], '?')}  \n[Avis BOAMP]({r['url']})")
        to_verify = json.loads(r.get("to_verify") or "[]")
        if r["business_unit"]:
            b.markdown(f"**Unité routée** : {r['business_unit']}")
        st.markdown("**Raisons**\n" + "\n".join(f"- {x}" for x in json.loads(r["reasons"] or "[]")))
        if to_verify:
            st.markdown("**À vérifier dans le RC/DCE**\n" + "\n".join(f"- {x}" for x in to_verify))
        if r["decision"] == "go":
            st.markdown("**Pièces à déposer**\n" + "\n".join(f"- {x}" for x in json.loads(r["checklist"] or "[]")))
        if r["extraction"]:
            with st.popover("Extraction JSON"):
                st.json(json.loads(r["extraction"]))
