"""Steps 3-5: go/no-go against one company profile, business-unit routing and document checklist."""
import json
import re
import unicodedata

from . import rules
from .llm import chat_json

THIN_NOTICE_CHARS = 2500
NOTICE_CHARS = 12000
RC_CHECK = "Conditions de participation (capacités, références, certifications) : à lire dans le RC/DCE"
PURCHASE_TYPES = ("service", "licence_ou_fourniture", "travaux")
CONFIDENCE = ("high", "medium", "low")

SYSTEM = """Tu es le responsable des appels d'offres d'une PME française. Tu décides si elle doit répondre à un marché public.
Tu reçois (1) le profil de l'entreprise, (2) les informations extraites de l'avis, (3) le texte de l'avis.

Étape 1 - Qu'est-ce qui est acheté ? Classe l'objet principal du marché avant toute autre analyse :
 "service" (une prestation), "licence_ou_fourniture" (achat de licences, d'abonnements, de matériel ou de produits), "travaux" (bâtiment, génie civil).
Juge d'après ce que l'acheteur paie, pas d'après un mot du titre.
Puis : si ce qui est acheté ne fait pas partie de ce que l'entreprise vend (cf. "services" et "excluded_services"), c'est "no-go". Revendre des licences ou fournir des produits n'est pas une prestation, sauf si le profil le prévoit.

Étape 2 - Exigences éliminatoires ("no-go" si l'une est écrite dans l'avis et non remplie) : certification ou qualification exigée non détenue, nombre de références exigé dans un secteur supérieur à celui du profil, chiffre d'affaires minimum supérieur, montant supérieur à max_contract_eur, présence sur site hors des régions couvertes.

Étape 3 - Sinon "go" si l'objet correspond clairement aux services de l'entreprise.

Règles de preuve, impératives :
- Chaque raison s'appuie sur une citation EXACTE, copiée mot pour mot, soit du texte de l'avis ("source": "avis"), soit d'une valeur du profil ("source": "profil").
- N'invente jamais un lieu, une exigence, un secteur ni une capacité de l'entreprise. Ce qui n'est écrit nulle part n'existe pas.
- Une exigence renvoyée au règlement de consultation (RC/DCE) ou absente n'est ni remplie ni non remplie : mets-la dans "to_verify" au lieu de la supposer.

Confiance :
 "high" : l'avis détaille l'objet et les exigences, la décision repose sur des faits écrits.
 "medium" : l'objet est clair mais une partie des informations utiles manque ou prête à interprétation.
 "low" : avis succinct, ou les conditions de participation sont renvoyées au RC.

Autres champs :
- "business_unit" : nom EXACT d'une unité du profil si go, sinon null.
- "checklist" : si go, pièces à déposer : celles de l'avis + les pièces standard (DC1/DC2 ou DUME, Kbis, attestations fiscales et sociales, assurance RC pro, mémoire technique, offre de prix) ; sinon [].

Réponds avec un objet JSON, dans cet ordre :
{"purchase_type": "service"|"licence_ou_fourniture"|"travaux",
 "decision": "go"|"no-go",
 "reasons": [{"text": "raison courte et factuelle", "source": "avis"|"profil", "quote": "citation exacte"}],  (1 à 4 ; seulement des raisons qui justifient réellement la décision, aucune pour remplir)
 "to_verify": ["point à vérifier dans le RC/DCE"],
 "confidence": "high"|"medium"|"low",
 "business_unit": ..., "checklist": [...]}"""


def _norm(s) -> str:
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def _quote_found(quote: str, source: str) -> bool:
    """True if the quote is in the source. JSON-style quotes ('"key": ["a", "b"]') are checked value by value."""
    strings = [v for v, is_key in re.findall(r'"([^"]*)"(\s*:)?', quote) if not is_key and _norm(v)]
    return all(_norm(v) and _norm(v) in source for v in strings or [quote])


def format_reasons(reasons: list, notice: str, profile: dict) -> list[str]:
    """Render reasons with their citation, and flag any quote that is not really in the cited source."""
    sources = {"avis": _norm(notice), "profil": _norm(json.dumps(profile, ensure_ascii=False))}
    out = []
    for r in reasons:
        if not isinstance(r, dict):
            out.append(f"{r} [sans citation]")
            continue
        source = "profil" if r.get("source") == "profil" else "avis"
        quote = str(r.get("quote") or "").strip()
        found = _quote_found(quote, sources[source])
        out.append(f"{r.get('text', '')} [{source} : « {quote} »]" + ("" if found else " ⚠ citation non vérifiée"))
    return out


def confidence_level(model_value, extraction: dict, notice: str) -> str:
    """The model proposes a level; a thin notice or conditions deferred to the RC force 'low'."""
    if len(notice) < THIN_NOTICE_CHARS or extraction.get("conditions_deferred_to_rc"):
        return "low"
    value = str(model_value).lower()
    return value if value in CONFIDENCE else "low"


def rule_result(reason: str, confidence: str, to_verify=()) -> dict:
    return {"decision": "no-go", "decided_by": "rule", "purchase_type": None, "confidence": confidence,
            "reasons": [f"{reason} [règle déterministe, appliquée avant le LLM]"], "to_verify": list(to_verify),
            "business_unit": None, "checklist": []}


def analyze(tender: dict, profile: dict, get_extraction) -> dict:
    """Full decision for one (tender, profile): region rule, extraction, amount rule, then the LLM."""
    reason = rules.region_rule(tender, profile)
    if reason:
        return rule_result(reason, "medium")  # BOAMP department codes are publication codes: not always the work site
    return decide(get_extraction(), profile, tender)


def decide(extraction: dict, profile: dict, tender: dict) -> dict:
    p = {k: v for k, v in profile.items() if k != "prefilter"}
    notice = tender.get("text") or ""
    kind, note = rules.amount_rule(extraction, profile)
    if kind == "block":
        return rule_result(note, "high", [RC_CHECK] if extraction.get("conditions_deferred_to_rc") else [])
    user = (
        f"PROFIL ENTREPRISE:\n{json.dumps(p, ensure_ascii=False, indent=1)}\n\n"
        f"CODES DÉPARTEMENT DE L'AVIS (BOAMP) : {tender.get('dept') or 'inconnus'}\n\n"
        f"AVIS EXTRAIT:\n{json.dumps(extraction, ensure_ascii=False, indent=1)}\n\n"
        f"TEXTE DE L'AVIS:\n{notice[:NOTICE_CHARS]}"
    )
    out = chat_json(SYSTEM, user)
    out["decided_by"] = "llm"
    out["decision"] = "go" if str(out.get("decision", "")).lower().replace("_", "-") == "go" else "no-go"
    if out.get("purchase_type") not in PURCHASE_TYPES:
        out["purchase_type"] = None
    out["reasons"] = format_reasons(out.get("reasons") or [], notice, p)
    out["to_verify"] = out.get("to_verify") or []
    if extraction.get("conditions_deferred_to_rc") and not out["to_verify"]:
        out["to_verify"] = [RC_CHECK]  # guaranteed by code, not left to the model
    if kind == "verify":
        out["to_verify"].append(note)
    out["confidence"] = confidence_level(out.get("confidence"), extraction, notice)
    if out["decision"] == "no-go":
        out["business_unit"], out["checklist"] = None, []
    return out
