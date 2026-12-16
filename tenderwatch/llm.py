import json
import os
import time

from .config import MISTRAL_MODEL

_client = None


def client():
    global _client
    if _client is None:
        from mistralai.client import Mistral

        key = os.getenv("MISTRAL_API_KEY")
        if not key:
            raise RuntimeError("MISTRAL_API_KEY missing: copy .env.example to .env and set your key.")
        _client = Mistral(api_key=key)
    return _client


def chat_json(system: str, user: str, retries: int = 3) -> dict:
    """Call Mistral in JSON mode and return the parsed object (temperature 0 for reproducibility)."""
    last = None
    for attempt in range(retries):
        try:
            r = client().chat.complete(
                model=MISTRAL_MODEL,
                temperature=0,
                response_format={"type": "json_object"},
                messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            )
            return json.loads(r.choices[0].message.content)
        except Exception as e:  # rate limit, transient network, bad JSON
            last = e
            time.sleep(2 ** attempt)
    raise RuntimeError(f"Mistral call failed after {retries} attempts: {last}")
