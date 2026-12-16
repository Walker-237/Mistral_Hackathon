"""Step 2: Mistral reads the notice and extracts structured JSON (independent of the company)."""
from .llm import chat_json

SYSTEM = """Tu es un analyste expert des marchés publics français. On te donne le texte brut d'un avis BOAMP.
Extrais UNIQUEMENT ce qui est écrit dans l'avis. Si une information est absente, mets null (ou [] pour une liste).
N'invente jamais. Si l'avis renvoie au règlement de consultation (RC) sans détail, mets null et note-le dans "notes".
Réponds avec un objet JSON de cette forme exacte :
{
 "object": "objet du marché en une phrase",
 "buyer": "acheteur",
 "buyer_sector": "collectivité territoriale | État | santé | enseignement | autre",
 "deadline": "date limite de remise des offres ISO 8601 ou null",
 "estimated_value_eur": nombre ou null,
 "contract_duration": "texte ou null",
 "location": "lieu d'exécution ou null",
 "lots": [{"number": "1", "title": "...", "estimated_value_eur": nombre ou null}],
 "requirements": {
   "certifications": ["certifications/qualifications/labels exigés"],
   "min_annual_revenue_eur": nombre ou null,
   "references": [{"sector": "...", "count": nombre, "max_age_years": nombre ou null, "description": "..."}],
   "other": ["autres conditions de capacité (effectifs, assurances, habilitations...)"]
 },
 "required_documents": ["pièces à fournir par le candidat, telles qu'écrites dans l'avis"],
 "award_criteria": "critères d'attribution résumés ou null",
 "conditions_deferred_to_rc": true si les conditions de participation (capacités, références, certifications) sont renvoyées au RC/DCE, sinon false,
 "notes": "ambiguïtés, informations renvoyées au RC/DCE"
}"""


def extract(tender: dict) -> dict:
    return chat_json(SYSTEM, f"Avis BOAMP {tender['idweb']} :\n\n{tender['text']}")
