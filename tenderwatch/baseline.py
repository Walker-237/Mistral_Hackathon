"""Keyword-only baseline: what a classic alert on boamp.fr would do. No LLM, no profile reasoning."""


def baseline(tender: dict, profile: dict) -> str:
    cfg = profile["prefilter"]
    objet = (tender.get("objet") or "").lower()
    text = (tender.get("text") or "").lower()
    if any(k.lower() in objet for k in cfg.get("exclude_keywords", [])):
        return "no-go"
    hit = any(k.lower() in objet or k.lower() in text for k in cfg["include_keywords"])
    return "go" if hit else "no-go"
