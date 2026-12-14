"""Unit tests for safety taxonomy classification and verification scoring."""

from sentinel_pulse.taxonomy import (
    classify_text_signal,
    extract_trending_keywords,
    severity_score,
)
from sentinel_pulse.verification import normalize_domain, score_verification


def test_classify_bribery_and_cyber_signals():
    cat, kws = classify_text_signal("Anti-corruption raid reveals municipal bribery and extortion ring")
    assert cat == "bribery_extortion"
    assert "bribery" in kws and "extortion" in kws

    cat2, _ = classify_text_signal("Major ransomware phishing scam hits regional bank")
    assert cat2 == "fraud_cyber"


def test_classify_cameo_fallback_violent():
    cat, _ = classify_text_signal("Unclassified street report near station", cameo_code="190")
    assert cat == "violent_assault"


def test_trending_keywords_marks_base_vs_adaptive():
    corpus = [
        "Organized cybercrime extortion ring arrested in port city",
        "Ports face fresh cybercrime ransomware wave and extortion threats",
        "Ransomware alert spreads across ports this week",
    ]
    top = extract_trending_keywords(corpus, limit=8)
    words = {item["keyword"]: item for item in top}
    assert words["cybercrime"]["kind"] == "base"
    assert words["ransomware"]["kind"] == "adaptive"
    assert words["ransomware"]["count"] == 2


def test_verification_corroboration_and_disinfo():
    peers = [
        ("bbc.co.uk", "Central bank reports major phishing fraud ring busted in London"),
        ("reuters.com", "London police bust central bank phishing fraud network"),
    ]
    res = score_verification(
        "Major phishing fraud ring busted in central London bank",
        url="https://www.aljazeera.com/news/2026/12/london-fraud-ring",
        num_sources=1,
        peer_titles=peers,
    )
    assert res["tier"] == "CORROBORATED"
    assert int(res["source_count"]) >= 2

    hoax = score_verification(
        "SHOCKING! Share before deleted!! Fake rumor spreading online!",
        url="https://unknown-blog.example/post",
        num_sources=1,
    )
    assert hoax["tier"] == "DISINFO_ALERT"
    assert normalize_domain("https://www.bbc.co.uk/news") == "bbc.co.uk"
    assert 15 <= severity_score("violent_assault", cameo_code="190", num_sources=5, avg_tone=-6.5) <= 95
