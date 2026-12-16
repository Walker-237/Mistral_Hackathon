"""Sequential Mistral calls with throttling, 429 backoff, token accounting and cost estimate."""
import json
import os
import random
import time

import httpx2 as httpx  # HTTP library used by the mistralai SDK

from .config import MIN_INTERVAL, MISTRAL_MODEL, PRICE_IN, PRICE_OUT, ROOT, get_api_key

MAX_ATTEMPTS = 8
USAGE = {"calls": 0, "prompt_tokens": 0, "completion_tokens": 0, "retries": 0, "waited_s": 0.0, "api_s": 0.0}
RATE_HEADERS: dict = {}

_client = None
_last_call = 0.0


def _keep_rate_headers(response):
    RATE_HEADERS.update({k: v for k, v in response.headers.items() if "ratelimit" in k.lower() or k.lower() == "retry-after"})


def client():
    global _client
    if _client is None:
        from mistralai.client import Mistral

        key = get_api_key()
        if not key:
            raise RuntimeError("MISTRAL_API_KEY missing: copy .env.example to .env and set your key.")
        _client = Mistral(api_key=key, client=httpx.Client(event_hooks={"response": [_keep_rate_headers]}, timeout=120))
    return _client


def _sleep(seconds: float):
    USAGE["waited_s"] += seconds
    time.sleep(seconds)


def complete(messages: list, log=print, **kwargs):
    """One chat completion, never in parallel, retried on rate limits and transient errors."""
    global _last_call
    c = client()
    for attempt in range(1, MAX_ATTEMPTS + 1):
        gap = MIN_INTERVAL - (time.monotonic() - _last_call)
        if gap > 0:
            _sleep(gap)
        start = time.monotonic()
        try:
            r = c.chat.complete(model=MISTRAL_MODEL, messages=messages, **kwargs)
        except Exception as e:
            _last_call = time.monotonic()
            status = getattr(e, "status_code", None)
            retryable = status == 429 or (status or 500) >= 500
            if not retryable or attempt == MAX_ATTEMPTS:
                raise
            try:
                delay = float(RATE_HEADERS.get("retry-after", ""))
            except ValueError:
                delay = min(2 ** attempt, 60) + random.random()
            USAGE["retries"] += 1
            log(f"  ... API {status or type(e).__name__}, retry {attempt}/{MAX_ATTEMPTS - 1} in {delay:.0f}s")
            _sleep(delay)
            continue
        _last_call = time.monotonic()
        USAGE["calls"] += 1
        USAGE["api_s"] += _last_call - start
        USAGE["prompt_tokens"] += r.usage.prompt_tokens or 0
        USAGE["completion_tokens"] += r.usage.completion_tokens or 0
        return r


def chat_json(system: str, user: str) -> dict:
    """JSON-mode call at temperature 0; one extra try if the model returns invalid JSON."""
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    for attempt in (1, 2):
        r = complete(messages, temperature=0, response_format={"type": "json_object"})
        try:
            return json.loads(r.choices[0].message.content)
        except json.JSONDecodeError:
            if attempt == 2:
                raise


def cost_usd() -> float:
    return USAGE["prompt_tokens"] / 1e6 * PRICE_IN + USAGE["completion_tokens"] / 1e6 * PRICE_OUT


def report(elapsed_s: float, log=print):
    """Print and append the usage of this run to data/usage_log.jsonl."""
    log(f"Mistral: {USAGE['calls']} calls, {USAGE['prompt_tokens']} input + {USAGE['completion_tokens']} output tokens, "
        f"{USAGE['retries']} retries | {elapsed_s:.0f}s total ({USAGE['api_s']:.0f}s API, {USAGE['waited_s']:.0f}s waiting) "
        f"| est. list-price cost ${cost_usd():.4f} ({MISTRAL_MODEL})")
    with open(ROOT / "data" / "usage_log.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "model": MISTRAL_MODEL, "elapsed_s": round(elapsed_s, 1),
                            "cost_usd": round(cost_usd(), 6), **{k: round(v, 1) for k, v in USAGE.items()}}) + "\n")


def check() -> bool:
    """Cheapest possible call, to verify the key and show the model and rate limits."""
    start = time.monotonic()
    try:
        r = complete([{"role": "user", "content": "Reply with: OK"}], max_tokens=5, temperature=0)
    except Exception as e:
        print(f"FAILED: {str(e)[:300]}")
        if getattr(e, "status_code", None) == 402:
            print("The key is recognised but its workspace has no API plan: activate one (free 'Experiment' plan "
                  "is enough) at https://console.mistral.ai/ under Subscription/Billing, then retry.")
        return False
    print(f"OK: key works. Model requested: {MISTRAL_MODEL} | served: {r.model}")
    print(f"Reply: {r.choices[0].message.content!r} | {r.usage.prompt_tokens}+{r.usage.completion_tokens} tokens "
          f"| {time.monotonic() - start:.1f}s")
    for k, v in sorted(RATE_HEADERS.items()):
        print(f"  {k}: {v}")
    return True
