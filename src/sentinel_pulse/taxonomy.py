"""Crime, safety-signal, and disinformation taxonomy with adaptive keyword extraction."""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Iterable

CATEGORY_DEFS: dict[str, dict[str, str]] = {
    "violent_assault": {
        "color": "#f43f5e",
        "en": "Violent Crime & Assault",
        "bn": "সহিংস অপরাধ ও হামলা",
    },
    "robbery_theft": {
        "color": "#fb923c",
        "en": "Robbery, Theft & Burglary",
        "bn": "ডাকাতি, ছিনতাই ও চুরি",
    },
    "fraud_cyber": {
        "color": "#a78bfa",
        "en": "Fraud, Cyber & Financial Crime",
        "bn": "প্রতারণা, সাইবার ও আর্থিক অপরাধ",
    },
    "bribery_extortion": {
        "color": "#facc15",
        "en": "Bribery, Usury & Extortion",
        "bn": "ঘুষ, সুদ, চাঁদাবাজি ও দুর্নীতি",
    },
    "unrest_security": {
        "color": "#38bdf8",
        "en": "Civil Unrest & Security Alert",
        "bn": "অস্থিরতা ও নিরাপত্তা সতর্কতা",
    },
    "rumor_disinfo": {
        "color": "#e879f9",
        "en": "Rumor / Hoax / Fact-Check Alert",
        "bn": "গুজব ও ভুয়া তথ্য সতর্কতা",
    },
}

CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "bribery_extortion": (
        "bribery",
        "bribe",
        "extortion",
        "racketeering",
        "kickback",
        "corruption",
        "graft",
        "blackmail",
        "protection money",
        "chandabaji",
        "embezzled",
        "money laundering",
    ),
    "fraud_cyber": (
        "fraud",
        "scam",
        "scammer",
        "phishing",
        "cybercrime",
        "cyber attack",
        "cyberattack",
        "ransomware",
        "embezzlement",
        "laundering",
        "ponzi",
        "crypto scam",
        "identity theft",
        "counterfeit",
        "data breach",
        "financial crime",
    ),
    "robbery_theft": (
        "robbery",
        "robbed",
        "robber",
        "heist",
        "burglary",
        "burglar",
        "carjacking",
        "mugging",
        "theft",
        "larceny",
        "looting",
        "shoplifting",
        "snatching",
        "hijack",
        "pickpocket",
    ),
    "violent_assault": (
        "homicide",
        "murder",
        "shooting",
        "gunfire",
        "gunman",
        "stabbing",
        "assault",
        "kidnapping",
        "kidnapped",
        "abduction",
        "killing",
        "manslaughter",
        "terror",
        "bombing",
        "armed attack",
        "shootout",
        "arson",
    ),
    "rumor_disinfo": (
        "rumor",
        "rumour",
        "hoax",
        "fake news",
        "misinformation",
        "disinformation",
        "deepfake",
        "fact-check",
        "fact check",
        "fabricated",
    ),
    "unrest_security": (
        "protest",
        "riot",
        "unrest",
        "clash",
        "curfew",
        "lockdown",
        "police operation",
        "arrested",
        "arrest",
        "detained",
        "indicted",
        "charged",
        "trafficking",
        "smuggling",
        "syndicate",
        "gang",
        "crackdown",
        "crime",
        "police",
    ),
}

BASE_KEYWORDS: tuple[str, ...] = (
    "crime",
    "robbery",
    "bribery",
    "extortion",
    "fraud",
    "cybercrime",
    "scam",
    "homicide",
    "assault",
    "protest",
    "riot",
    "rumor",
    "misinformation",
    "police",
)

_STOPWORDS = {
    "about", "after", "again", "against", "amid", "among", "another", "around",
    "articles", "because", "before", "being", "between", "calls", "could", "daily",
    "during", "every", "family", "first", "found", "from", "further", "global", "green",
    "have", "hours", "house", "into", "large", "latest", "local", "magnitude", "might",
    "month", "months", "more", "national", "notification", "orange", "over", "people",
    "report", "reported", "reports", "said", "saying", "says", "several", "should",
    "since", "some", "state", "states", "that", "their", "there", "these", "they",
    "thing", "think", "this", "those", "three", "through", "today", "under", "until",
    "using", "video", "watch", "were", "what", "when", "where", "which", "while",
    "will", "with", "world", "would", "years", "year", "news", "breaking", "update",
    "forest", "fire", "wildfire", "earthquake", "anniversary", "south", "north",
    "east", "west", "australia", "india", "china", "times", "post", "daily",
}


def classify_text_signal(text: str, cameo_code: str = "") -> tuple[str | None, list[str]]:
    """Classify headline/URL/CAMEO text into a safety category and matched keywords."""
    lower = (text or "").lower()
    matched: list[str] = []
    scores: dict[str, int] = {k: 0 for k in CATEGORY_DEFS}

    for category, words in CATEGORY_KEYWORDS.items():
        for word in words:
            if re.search(rf"\b{re.escape(word)}\b", lower):
                matched.append(word)
                scores[category] += 1 if word in ("crime", "police", "arrested") else 3

    # Priority boost for explicit GDELT CAMEO root/sub-codes when URL lacks keywords
    code = (cameo_code or "").strip()
    if code.startswith(("18", "19", "20")):
        scores["violent_assault"] += 2
    elif code.startswith(("14", "17")):
        scores["unrest_security"] += 1

    best_cat, best_score = max(scores.items(), key=lambda kv: kv[1])
    if best_score <= 0:
        return None, []
    return best_cat, sorted(set(matched))


def severity_score(category: str, cameo_code: str = "", num_sources: int = 1, avg_tone: float = 0.0) -> int:
    """Compute a transparent 10-95 severity heuristic from event class and spread."""
    base = {
        "violent_assault": 68,
        "robbery_theft": 54,
        "bribery_extortion": 52,
        "fraud_cyber": 48,
        "unrest_security": 50,
        "rumor_disinfo": 42,
    }.get(category, 40)
    spread_bonus = min(18, max(0, (num_sources - 1) * 3))
    tone_penalty = min(10, int(max(0.0, -avg_tone)))
    code_bonus = 5 if cameo_code.startswith(("19", "20")) else 0
    return max(15, min(95, base + spread_bonus + tone_penalty + code_bonus))


def extract_trending_keywords(texts: Iterable[str], limit: int = 12) -> list[dict[str, int | str]]:
    """Extract emerging safety-adjacent tokens alongside base monitored keywords."""
    counts: Counter[str] = Counter()
    for text in texts:
        tokens = re.findall(r"[a-zA-Z]{4,}", (text or "").lower())
        for tok in set(tokens):
            if tok not in _STOPWORDS:
                counts[tok] += 1

    base_set = set(BASE_KEYWORDS)
    trending = [
        {"keyword": word, "count": count, "kind": "base" if word in base_set else "adaptive"}
        for word, count in counts.most_common(limit * 3)
        if count >= 2
    ]
    return trending[:limit]
