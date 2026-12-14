"""Multi-source verification and transparent rumor/fraud signal scoring."""

from __future__ import annotations

import re
from urllib.parse import urlparse

OFFICIAL_SUFFIXES = (".gov", ".gov.uk", ".gov.bd", ".edu", ".int", ".mil")
ESTABLISHED_OUTLETS = {
    "bbc.co.uk",
    "bbc.com",
    "aljazeera.com",
    "cnn.com",
    "reuters.com",
    "apnews.com",
    "thedailystar.net",
    "dhakatribune.com",
    "gdacs.org",
    "police.uk",
    "data.police.uk",
    "reliefweb.int",
    "worldbank.org",
}
FACTCHECK_DOMAINS = {
    "rumorscanner.com",
    "snopes.com",
    "factcheck.org",
    "politifact.com",
    "boomlive.in",
    "afp.com",
}
SENSATIONAL_PHRASES = (
    "shocking",
    "share before deleted",
    "100% true",
    "breaking secret",
    "exposed!!!",
    "watch before removed",
    "miracle",
    "guaranteed money",
)


def normalize_domain(url: str) -> str:
    """Return canonical lowercase host without leading www."""
    if not url:
        return ""
    host = (urlparse(url).hostname or "").lower()
    return host.removeprefix("www.")


def title_signature(title: str) -> set[str]:
    """Tokenize title into normalized 4+ character content words for overlap checks."""
    return {t for t in re.findall(r"[a-z0-9]{4,}", (title or "").lower())}


def score_verification(
    title: str,
    url: str = "",
    num_sources: int = 1,
    peer_titles: list[tuple[str, str]] | None = None,
) -> dict[str, object]:
    """Score verification tier transparently without opaque black-box claims."""
    domain = normalize_domain(url)
    reasons: list[str] = []
    score = 30

    is_factcheck = any(domain == d or domain.endswith("." + d) for d in FACTCHECK_DOMAINS)
    is_official = any(domain.endswith(suf) for suf in OFFICIAL_SUFFIXES)
    is_established = any(domain == d or domain.endswith("." + d) for d in ESTABLISHED_OUTLETS)

    if is_official:
        score += 40
        reasons.append("Official government/institutional domain")
    elif is_established:
        score += 30
        reasons.append(f"Recognized outlet ({domain})")
    elif domain:
        reasons.append(f"External domain ({domain})")

    if is_factcheck or any(w in (title or "").lower() for w in ("fact check", "fact-check", "rumor", "hoax", "fake")):
        reasons.append("Matched rumor / fact-check terminology")

    # Cross-outlet headline similarity overlap across peer articles
    sig = title_signature(title)
    corroborating_domains: set[str] = {domain} if domain else set()
    if peer_titles and sig:
        for peer_domain, peer_title in peer_titles:
            if not peer_domain or peer_domain == domain:
                continue
            overlap = len(sig & title_signature(peer_title))
            if overlap >= 3:
                corroborating_domains.add(peer_domain)

    effective_sources = max(num_sources, len(corroborating_domains))
    if effective_sources >= 3:
        score += 25
        reasons.append(f"Corroborated across {effective_sources} sources")
    elif effective_sources == 2:
        score += 15
        reasons.append("Corroborated across 2 sources")
    else:
        reasons.append("Single observed source")

    lower_title = (title or "").lower()
    sensational_hits = [p for p in SENSATIONAL_PHRASES if p in lower_title]
    if title and title.count("!") >= 2:
        sensational_hits.append("Multiple exclamation marks")
    if sensational_hits:
        score -= 25
        reasons.append("Sensationalist / viral bait cues detected")

    score = max(5, min(98, score))

    if is_factcheck or sensational_hits or "rumor" in lower_title or "hoax" in lower_title:
        tier = "DISINFO_ALERT"
    elif score >= 65:
        tier = "CORROBORATED"
    else:
        tier = "SINGLE_SOURCE"

    return {
        "tier": tier,
        "confidence_score": score,
        "source_count": effective_sources,
        "domain": domain,
        "reasons": reasons,
    }
