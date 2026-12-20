"""Deterministic go/no-go rules, applied before the LLM decision. A rule never guesses: unknown means 'to verify'."""


def _number(x):
    try:
        return float(str(x).replace(" ", "").replace(",", "."))
    except (TypeError, ValueError):
        return None


def region_rule(tender: dict, profile: dict) -> str | None:
    """No-go reason if the company works on site only and none of the notice's departments is covered."""
    regions = profile.get("regions") or []
    depts = [d for d in (tender.get("dept") or "").split(",") if d]
    if regions and depts and not profile.get("remote_ok") and not any(d in regions for d in depts):
        return (f"Zone non couverte : départements de l'avis {', '.join(depts)}; "
                f"départements couverts par l'entreprise {', '.join(regions)}")
    return None


def amount_rule(extraction: dict, profile: dict) -> tuple[str, str] | tuple[None, None]:
    """('block', reason) if the stated amount exceeds the cap, ('verify', note) if unknown or lot-dependent."""
    cap = _number(profile.get("max_contract_eur"))
    if not cap:
        return None, None
    value = _number(extraction.get("estimated_value_eur"))
    lots = [_number(l.get("estimated_value_eur")) for l in extraction.get("lots") or [] if isinstance(l, dict)]
    lots = [v for v in lots if v and v > 0]
    if value is None or value <= 0:
        return "verify", f"Montant estimé non indiqué : vérifier qu'il reste sous le plafond de {cap:,.0f} €"
    if value <= cap:
        return None, None
    fitting = [v for v in lots if v <= cap]
    if len(lots) > 1 and fitting:
        return "verify", (f"Montant total {value:,.0f} € au-dessus du plafond de {cap:,.0f} €, mais {len(fitting)} lot(s) "
                          f"individuel(s) en dessous : vérifier si l'on peut candidater par lot")
    return "block", f"Montant estimé {value:,.0f} € supérieur au plafond de {cap:,.0f} € de l'entreprise"
