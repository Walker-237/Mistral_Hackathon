import json

import pandas as pd
import streamlit as st

from tenderwatch.config import load_profiles
from tenderwatch.db import connect

st.set_page_config(page_title="TenderWatch", layout="wide")
profiles = load_profiles()
st.title("TenderWatch: appels d'offres à traiter")

pid = st.sidebar.selectbox("Entreprise", list(profiles), format_func=lambda p: f"{profiles[p]['name']} ({profiles[p]['sector']})")
show = st.sidebar.radio("Afficher", ["go", "no-go", "tous"])
st.sidebar.caption(profiles[pid]["description"])

with connect() as con:
    rows = con.execute(
        "SELECT t.*, d.status, d.filter_reason, d.decision, d.confidence, d.reasons, d.business_unit, d.checklist, "
        "d.baseline_decision FROM decisions d JOIN tenders t USING(idweb) WHERE d.profile_id=? "
        "ORDER BY t.deadline", (pid,)).fetchall()

done = [r for r in rows if r["status"] == "processed"]
c = st.columns(3)
c[0].metric("Avis analysés", len(rows))
c[1].metric("Écartés par le pré-filtre", sum(r["status"] == "filtered" for r in rows))
c[2].metric("GO", sum(r["decision"] == "go" for r in done))

if not done:
    st.info("Aucune décision pour l'instant. Lancez `python run.py`.")
for r in done:
    if show != "tous" and r["decision"] != show:
        continue
    badge = "🟢 GO" if r["decision"] == "go" else "🔴 NO-GO"
    with st.expander(f"{badge}  |  {r['objet'][:110]}  |  limite {str(r['deadline'])[:10]}"):
        a, b = st.columns(2)
        a.markdown(f"**Acheteur** : {r['buyer']}  \n**Département** : {r['dept']}  \n"
                   f"**Confiance** : {r['confidence']}  \n[Avis BOAMP]({r['url']})")
        if r["business_unit"]:
            b.markdown(f"**Unité routée** : {r['business_unit']}")
        st.markdown("**Raisons**\n" + "\n".join(f"- {x}" for x in json.loads(r["reasons"] or "[]")))
        if r["decision"] == "go":
            st.markdown("**Pièces à déposer**\n" + "\n".join(f"- [ ] {x}" for x in json.loads(r["checklist"] or "[]")))
        if r["extraction"]:
            with st.popover("Extraction JSON"):
                st.json(json.loads(r["extraction"]))
