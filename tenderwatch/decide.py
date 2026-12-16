"""Steps 3-5: go/no-go against one company profile, business-unit routing and document checklist."""
import json

from .llm import chat_json

SYSTEM = """Tu es le responsable des appels d'offres d'une PME française. Tu décides si elle doit répondre à un marché public.
Tu reçois (1) le profil de l'entreprise, (2) les informations extraites de l'avis.

Règles de décision :
- "no-go" si une exigence ÉLIMINATOIRE n'est pas remplie : certification/qualification exigée que l'entreprise n'a pas (cf. "certifications" vs "not_certified"), nombre de références exigées dans un secteur supérieur à ce que l'entreprise possède, chiffre d'affaires minimum exigé supérieur au sien, montant dépassant sa capacité (max_contract_eur), prestation hors de ses services ou dans "excluded_services", zone d'exécution hors de ses régions si une présence sur site est nécessaire.
- Une exigence absente de l'avis ou renvoyée au règlement de consultation n'est PAS éliminatoire : ne la suppose pas.
- "go" si l'objet correspond clairement aux services de l'entreprise et qu'aucune exigence éliminatoire connue n'est manquante. En cas de doute réel, baisse "confidence" plutôt que d'inventer un blocage.
- "reasons" : 2 à 4 raisons courtes et factuelles citant les chiffres (ex. "exige 3 références santé, l'entreprise en a 0").
- "business_unit" : nom EXACT d'une unité du profil si go, sinon null.
- "checklist" : si go, liste ordonnée des pièces à déposer : celles de l'avis + les pièces standard (DC1/DC2 ou DUME, Kbis, attestations fiscales et sociales, assurance RC pro, mémoire technique, offre de prix/BPU...) ; sinon [].
Réponds avec un objet JSON : {"decision": "go"|"no-go", "confidence": 0..1, "reasons": [...], "business_unit": ..., "checklist": [...]}"""


def decide(extraction: dict, profile: dict) -> dict:
    p = {k: v for k, v in profile.items() if k != "prefilter"}
    user = (
        f"PROFIL ENTREPRISE:\n{json.dumps(p, ensure_ascii=False, indent=1)}\n\n"
        f"AVIS EXTRAIT:\n{json.dumps(extraction, ensure_ascii=False, indent=1)}"
    )
    out = chat_json(SYSTEM, user)
    out["decision"] = "go" if str(out.get("decision", "")).lower().replace("_", "-") == "go" else "no-go"
    if out["decision"] == "no-go":
        out["business_unit"], out["checklist"] = None, []
    return out
