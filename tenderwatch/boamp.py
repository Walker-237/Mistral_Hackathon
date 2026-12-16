"""BOAMP open data (OpenDataSoft v2.1 API, no key needed). Dataset: boamp (DILA)."""
import json
import re
from datetime import date, timedelta

import requests

from .config import BOAMP_URL

PAGE = 100
MAX_TEXT = 24000


def fetch_since(since: date, max_records: int = 2000) -> list[dict]:
    """Fetch tender notices ('appel d'offres') published on/after `since`."""
    where = f'dateparution >= "{since.isoformat()}" AND nature = "APPEL_OFFRE"'
    out, offset = [], 0
    while offset < max_records:
        r = requests.get(
            BOAMP_URL,
            params={"limit": PAGE, "offset": offset, "where": where, "order_by": "dateparution desc"},
            timeout=60,
        )
        r.raise_for_status()
        batch = r.json().get("results", [])
        out += batch
        if len(batch) < PAGE:
            break
        offset += PAGE
    return out


_CONTACT_KEY = re.compile(r"(?i)mail|contact|fax|^tel|telephone|^mel$")
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE = re.compile(r"(?<!\d)(?:\+33[ .\-]?(?:\(0\))?|0)[1-9](?:[ .\-]?\d{2}){4}(?!\d)")


def scrub(rec: dict) -> dict:
    """Remove contact names, emails and phone numbers before a raw record is committed to the repo."""
    def walk(node):
        if isinstance(node, dict):
            return {k: walk(v) for k, v in node.items() if not _CONTACT_KEY.search(k)}
        if isinstance(node, list):
            return [walk(v) for v in node]
        if isinstance(node, str):
            return _PHONE.sub("[tel]", _EMAIL.sub("[email]", node))
        return node

    out = {}
    for k, v in rec.items():
        if k in ("donnees", "gestion") and isinstance(v, str):
            out[k] = json.dumps(walk(json.loads(v)), ensure_ascii=False)
        else:
            out[k] = walk(v)
    return out


def load_file(path) -> list[dict]:
    """Offline fallback: a JSON list of raw BOAMP records saved from the API."""
    return json.loads(open(path, encoding="utf-8").read())


def _flatten(node, path=(), lines=None):
    """Flatten the nested notice JSON into short 'parent.key: value' lines.

    Handles both national forms and EU eForms (XML-like JSON): namespace prefixes, XML attributes
    ('@...') and the '#text' level are dropped so the text stays compact.
    """
    if lines is None:
        lines = []
    if isinstance(node, dict):
        for k, v in node.items():
            if k.startswith("@"):
                continue
            _flatten(v, path if k == "#text" else path + (k.split(":")[-1],), lines)
    elif isinstance(node, list):
        for v in node:
            _flatten(v, path, lines)
    elif node not in ("", None):
        lines.append(f"{'.'.join(path[-2:])}: {node}")
    return lines


def _find(node, key):
    """First value for `key` anywhere in the nested structure."""
    if isinstance(node, dict):
        if key in node:
            return node[key]
        for v in node.values():
            r = _find(v, key)
            if r is not None:
                return r
    elif isinstance(node, list):
        for v in node:
            r = _find(v, key)
            if r is not None:
                return r
    return None


def _cpv(donnees):
    """Main CPV code: national forms use 'classPrincipale', eForms use MainCommodityClassification."""
    cpv = _find(donnees, "classPrincipale")
    if cpv is None:
        main = _find(donnees, "cac:MainCommodityClassification")
        cpv = _find(main, "cbc:ItemClassificationCode") if main else None
    if isinstance(cpv, list):
        cpv = cpv[0] if cpv else None
    if isinstance(cpv, dict):
        cpv = cpv.get("#text")
    return str(cpv) if cpv else None


def normalize(rec: dict) -> dict:
    """Map a raw BOAMP record to our flat tender dict."""
    try:
        donnees = json.loads(rec["donnees"]) if isinstance(rec.get("donnees"), str) else (rec.get("donnees") or {})
    except json.JSONDecodeError:
        donnees = {}
    cpv = _cpv(donnees)
    text = "\n".join(dict.fromkeys(_flatten(donnees)))[:MAX_TEXT]
    dept = rec.get("code_departement") or []
    return {
        "idweb": rec["idweb"],
        "dateparution": rec.get("dateparution"),
        "deadline": rec.get("datelimitereponse"),
        "objet": rec.get("objet"),
        "buyer": rec.get("nomacheteur"),
        "dept": ",".join(dept) if isinstance(dept, list) else dept,
        "cpv": cpv,
        "url": rec.get("url_avis"),
        "text": f"OBJET: {rec.get('objet')}\nACHETEUR: {rec.get('nomacheteur')}\n{text}",
    }


def default_since() -> date:
    return date.today() - timedelta(days=1)
