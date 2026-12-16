"""Cheap, deterministic pre-filter (per profile): no LLM call is spent on obviously irrelevant notices."""
from datetime import datetime, timedelta, timezone


def prefilter(t: dict, profile: dict) -> str | None:
    """Return None if the tender passes, else a short rejection reason."""
    cfg = profile["prefilter"]
    # CPV code first; keywords in the object are only a fallback for notices without a code.
    cpv = t.get("cpv")
    if cpv:
        if not any(cpv.startswith(p) for p in cfg["cpv_prefixes"]):
            return f"hors périmètre (CPV {cpv})"
    else:
        objet = (t.get("objet") or "").lower()
        if not any(k.lower() in objet for k in cfg["include_keywords"]):
            return "hors périmètre (pas de CPV, aucun mot-clé dans l'objet)"

    if t.get("deadline"):
        try:
            dl = datetime.fromisoformat(t["deadline"].replace("Z", "+00:00"))
            if dl.tzinfo is None:
                dl = dl.replace(tzinfo=timezone.utc)
            if dl < datetime.now(timezone.utc) + timedelta(days=cfg["min_days_to_deadline"]):
                return "date limite trop proche ou dépassée"
        except ValueError:
            pass

    regions = profile.get("regions") or []
    depts = [d for d in (t.get("dept") or "").split(",") if d]
    if regions and depts and not profile.get("remote_ok") and not any(d in regions for d in depts):
        return f"hors zone géographique ({t['dept']})"
    return None
