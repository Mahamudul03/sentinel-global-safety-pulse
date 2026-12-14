"""Unit tests for GDELT CSV parser, RSS feed parser, and World Bank parser."""

from sentinel_pulse.gdelt_client import parse_export_csv_text, slug_to_summary
from sentinel_pulse.news_feeds import parse_rss_xml
from sentinel_pulse.worldbank_client import parse_worldbank_payload


def _make_gdelt_row(cameo: str, lat: str, lon: str, place: str, url: str) -> str:
    cols = [""] * 61
    cols[0] = "123456789"
    cols[1] = "20261214"
    cols[26] = cameo
    cols[30] = "-5.2"
    cols[31] = "8"
    cols[32] = "3"
    cols[34] = "-4.1"
    cols[52] = place
    cols[53] = "BG"
    cols[56] = lat
    cols[57] = lon
    cols[60] = url
    return "\t".join(cols)


def test_parse_gdelt_export_csv_filters_and_scores():
    row_ok = _make_gdelt_row(
        "180",
        "23.8103",
        "90.4125",
        "Dhaka, Bangladesh",
        "https://www.thedailystar.net/news/armed-robbery-investigated-dhaka-99123",
    )
    row_bad = _make_gdelt_row(
        "010",
        "0.0",
        "0.0",
        "Nowhere",
        "https://example.com/sports-match-highlight",
    )
    events = parse_export_csv_text(f"{row_ok}\n{row_bad}")
    assert len(events) == 1
    ev = events[0]
    assert ev["category"] == "robbery_theft"
    assert ev["place"] == "Dhaka, Bangladesh"
    assert ev["published_utc"] == "2026-12-14T00:00:00Z"
    assert "robbery" in slug_to_summary(str(ev["url"])).lower()


def test_parse_rss_xml_assigns_gazetteer_coords():
    xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>Test Wire</title>
      <item>
        <title>Police probe major cybercrime scam targeting bank users in Dhaka</title>
        <link>https://www.thedailystar.net/news/cybercrime-scam-dhaka</link>
        <description>Authorities warned citizens about phishing messages.</description>
        <pubDate>Mon, 14 Dec 2026 07:30:00 GMT</pubDate>
      </item>
    </channel></rss>"""
    articles = parse_rss_xml(xml, source_id="dailystar", source_name="The Daily Star", region="Bangladesh")
    assert len(articles) == 1
    art = articles[0]
    assert art["category"] == "fraud_cyber"
    assert art["lat"] == 23.8103
    assert art["published_utc"] == "2026-12-14T07:30:00Z"


def test_parse_worldbank_homicide_payload():
    sample = [
        {"page": 1},
        [
            {"countryiso3code": "BGD", "country": {"value": "Bangladesh"}, "date": "2021", "value": 2.3},
            {"countryiso3code": "BGD", "country": {"value": "Bangladesh"}, "date": "2022", "value": 2.4},
            {"countryiso3code": "", "country": {"value": "Aggregate"}, "date": "2022", "value": None},
        ],
    ]
    parsed = parse_worldbank_payload(sample)
    assert "BGD" in parsed
    assert parsed["BGD"]["latest_year"] == 2022
    assert parsed["BGD"]["latest_rate"] == 2.4
