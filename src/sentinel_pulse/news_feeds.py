"""Multi-outlet English news & hazard RSS ingest with lightweight gazetteer geocoding."""

from __future__ import annotations

import email.utils
import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import UTC

from .taxonomy import classify_text_signal, severity_score
from .verification import normalize_domain, score_verification

USER_AGENT = "SentinelGlobalSafetyPulse/0.1 (+https://github.com/Mahamudul03)"

RSS_SOURCES: list[dict[str, str]] = [
    {
        "id": "gnews_crime_global",
        "name": "Google News Crime Wire",
        "url": "https://news.google.com/rss/search?q=(crime+OR+robbery+OR+shooting+OR+assault+OR+murder+OR+arrested)+when:1d&hl=en-US&gl=US&ceid=US:en",
        "region": "Global",
    },
    {
        "id": "gnews_cyber_fraud",
        "name": "Cyber & Fraud Wire",
        "url": "https://news.google.com/rss/search?q=(fraud+OR+scam+OR+cybercrime+OR+phishing+OR+ransomware+OR+extortion)+when:1d&hl=en-US&gl=US&ceid=US:en",
        "region": "Global",
    },
    {
        "id": "gnews_bd_crime",
        "name": "Bangladesh Crime Wire",
        "url": "https://news.google.com/rss/search?q=(Bangladesh+crime+OR+Dhaka+police+OR+arrest+OR+robbery+OR+fraud)+when:3d&hl=en&gl=BD&ceid=BD:en",
        "region": "Bangladesh",
    },
    {
        "id": "gnews_bribery_disinfo",
        "name": "Bribery & Hoax Watch",
        "url": "https://news.google.com/rss/search?q=(bribery+OR+extortion+OR+corruption+arrest+OR+%22fact+check%22+hoax)+when:2d&hl=en-US&gl=US&ceid=US:en",
        "region": "Global",
    },
    {
        "id": "dailystar_crime",
        "name": "Daily Star Crime & Justice",
        "url": "https://www.thedailystar.net/news/bangladesh/crime-justice/rss.xml",
        "region": "Bangladesh",
    },
    {"id": "dhaka_tribune", "name": "Dhaka Tribune", "url": "https://www.dhakatribune.com/feed/bangladesh", "region": "Bangladesh"},
    {"id": "bbc_world", "name": "BBC World", "url": "https://feeds.bbci.co.uk/news/world/rss.xml", "region": "Global"},
    {"id": "bbc_asia", "name": "BBC Asia", "url": "https://feeds.bbci.co.uk/news/world/asia/rss.xml", "region": "Asia"},
    {"id": "aljazeera", "name": "Al Jazeera", "url": "https://www.aljazeera.com/xml/rss/all.xml", "region": "Global"},
    {"id": "prothomalo_en", "name": "Prothom Alo EN", "url": "https://en.prothomalo.com/feed", "region": "Bangladesh"},
]

PLACE_GAZETTEER: dict[str, tuple[str, float, float]] = {
    "dhaka": ("Dhaka, Bangladesh", 23.8103, 90.4125),
    "bangladesh": ("Dhaka, Bangladesh", 23.8103, 90.4125),
    "chattogram": ("Chattogram, Bangladesh", 22.3569, 91.7832),
    "chittagong": ("Chattogram, Bangladesh", 22.3569, 91.7832),
    "rangpur": ("Rangpur, Bangladesh", 25.7439, 89.2752),
    "sylhet": ("Sylhet, Bangladesh", 24.8949, 91.8687),
    "khulna": ("Khulna, Bangladesh", 22.8456, 89.5403),
    "gazipur": ("Gazipur, Bangladesh", 23.9999, 90.4203),
    "narayanganj": ("Narayanganj, Bangladesh", 23.6238, 90.5000),
    "cumilla": ("Cumilla, Bangladesh", 23.4607, 91.1809),
    "rajshahi": ("Rajshahi, Bangladesh", 24.3745, 88.6042),
    "barishal": ("Barishal, Bangladesh", 22.7010, 90.3535),
    "mymensingh": ("Mymensingh, Bangladesh", 24.7471, 90.4203),
    "cox's bazar": ("Cox's Bazar, Bangladesh", 21.4272, 92.0058),
    "london": ("London, UK", 51.5074, -0.1278),
    "manchester": ("Manchester, UK", 53.4808, -2.2426),
    "uk": ("London, UK", 51.5074, -0.1278),
    "britain": ("London, UK", 51.5074, -0.1278),
    "new york": ("New York, USA", 40.7128, -74.0060),
    "chicago": ("Chicago, USA", 41.8781, -87.6298),
    "los angeles": ("Los Angeles, USA", 34.0522, -118.2437),
    "miami": ("Miami, USA", 25.7617, -80.1918),
    "houston": ("Houston, USA", 29.7604, -95.3698),
    "atlanta": ("Atlanta, USA", 33.7490, -84.3880),
    "washington": ("Washington DC, USA", 38.9072, -77.0369),
    "california": ("Los Angeles, USA", 34.0522, -118.2437),
    "texas": ("Austin, USA", 30.2672, -97.7431),
    "florida": ("Miami, USA", 25.7617, -80.1918),
    "usa": ("Washington DC, USA", 38.9072, -77.0369),
    "us": ("Washington DC, USA", 38.9072, -77.0369),
    "india": ("New Delhi, India", 28.6139, 77.2090),
    "delhi": ("New Delhi, India", 28.6139, 77.2090),
    "mumbai": ("Mumbai, India", 19.0760, 72.8777),
    "bengaluru": ("Bengaluru, India", 12.9716, 77.5946),
    "kolkata": ("Kolkata, India", 22.5726, 88.3639),
    "pakistan": ("Islamabad, Pakistan", 33.6844, 73.0479),
    "karachi": ("Karachi, Pakistan", 24.8607, 67.0011),
    "lahore": ("Lahore, Pakistan", 31.5204, 74.3587),
    "china": ("Beijing, China", 39.9042, 116.4074),
    "beijing": ("Beijing, China", 39.9042, 116.4074),
    "shanghai": ("Shanghai, China", 31.2304, 121.4737),
    "hong kong": ("Hong Kong", 22.3193, 114.1694),
    "tokyo": ("Tokyo, Japan", 35.6762, 139.6503),
    "japan": ("Tokyo, Japan", 35.6762, 139.6503),
    "seoul": ("Seoul, South Korea", 37.5665, 126.9780),
    "singapore": ("Singapore", 1.3521, 103.8198),
    "malaysia": ("Kuala Lumpur, Malaysia", 3.1390, 101.6869),
    "kuala lumpur": ("Kuala Lumpur, Malaysia", 3.1390, 101.6869),
    "thailand": ("Bangkok, Thailand", 13.7563, 100.5018),
    "bangkok": ("Bangkok, Thailand", 13.7563, 100.5018),
    "manila": ("Manila, Philippines", 14.5995, 120.9842),
    "philippines": ("Manila, Philippines", 14.5995, 120.9842),
    "indonesia": ("Jakarta, Indonesia", -6.2088, 106.8456),
    "sydney": ("Sydney, Australia", -33.8688, 151.2093),
    "melbourne": ("Melbourne, Australia", -37.8136, 144.9631),
    "australia": ("Canberra, Australia", -35.2809, 149.1300),
    "paris": ("Paris, France", 48.8566, 2.3522),
    "france": ("Paris, France", 48.8566, 2.3522),
    "berlin": ("Berlin, Germany", 52.5200, 13.4050),
    "germany": ("Berlin, Germany", 52.5200, 13.4050),
    "madrid": ("Madrid, Spain", 40.4168, -3.7038),
    "spain": ("Madrid, Spain", 40.4168, -3.7038),
    "rome": ("Rome, Italy", 41.9028, 12.4964),
    "italy": ("Rome, Italy", 41.9028, 12.4964),
    "ukraine": ("Kyiv, Ukraine", 50.4501, 30.5234),
    "russia": ("Moscow, Russia", 55.7558, 37.6173),
    "gaza": ("Gaza", 31.5017, 34.4668),
    "israel": ("Jerusalem", 31.7683, 35.2137),
    "iran": ("Tehran, Iran", 35.6892, 51.3890),
    "syria": ("Damascus, Syria", 33.5138, 36.2765),
    "sudan": ("Khartoum, Sudan", 15.5007, 32.5599),
    "brazil": ("Brasília, Brazil", -15.7975, -47.8919),
    "colombia": ("Bogotá, Colombia", 4.7110, -74.0721),
    "haiti": ("Port-au-Prince, Haiti", 18.5944, -72.3074),
    "san jose": ("San Jose, USA", 37.3382, -121.8863),
    "mexico": ("Mexico City, Mexico", 19.4326, -99.1332),
    "canada": ("Ottawa, Canada", 45.4215, -75.6972),
    "toronto": ("Toronto, Canada", 43.6532, -79.3832),
    "nigeria": ("Abuja, Nigeria", 9.0765, 7.3986),
    "kenya": ("Nairobi, Kenya", -1.2921, 36.8219),
    "egypt": ("Cairo, Egypt", 30.0444, 31.2357),
    "south africa": ("Johannesburg, South Africa", -26.2041, 28.0473),
    "dubai": ("Dubai, UAE", 25.2048, 55.2708),
    "saudi": ("Riyadh, Saudi Arabia", 24.7136, 46.6753),
    "myanmar": ("Yangon, Myanmar", 16.8409, 96.1735),
}


def strip_html(text: str) -> str:
    """Remove HTML markup cleanly from RSS descriptions."""
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text or "")).strip()


def match_place(text: str, default_region: str = "Global") -> tuple[str, float, float] | None:
    """Find best matching place centroid in gazetteer from headline/summary text."""
    lower = (text or "").lower()
    for token, coords in PLACE_GAZETTEER.items():
        if re.search(rf"\b{re.escape(token)}\b", lower):
            return coords
    if default_region == "Bangladesh":
        return PLACE_GAZETTEER["bangladesh"]
    return None


def to_iso_utc(pub_date: str) -> str:
    """Convert RFC-2822 RSS date string into ISO-8601 UTC format."""
    if not pub_date:
        return ""
    try:
        dt = email.utils.parsedate_to_datetime(pub_date.strip())
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (TypeError, ValueError):
        return ""


def parse_rss_xml(
    xml_text: str,
    source_id: str,
    source_name: str,
    region: str = "Global",
    limit: int = 20,
) -> list[dict[str, object]]:
    """Parse RSS XML items into structured news records."""
    root = ET.fromstring(xml_text)
    items: list[dict[str, object]] = []

    for item in root.findall(".//item")[:limit]:
        title_el = item.find("title")
        link_el = item.find("link")
        desc_el = item.find("description")
        pub_el = item.find("pubDate")
        src_el = item.find("source")
        title = strip_html("".join(title_el.itertext()) if title_el is not None else "")
        link = ("".join(link_el.itertext()) if link_el is not None else "").strip()
        desc = strip_html("".join(desc_el.itertext()) if desc_el is not None else "")
        pub_raw = "".join(pub_el.itertext()) if pub_el is not None else ""
        if not title or not link:
            continue

        resolved_source = source_name
        resolved_domain = normalize_domain(link)
        if src_el is not None:
            src_name_raw = strip_html("".join(src_el.itertext()))
            src_url_attr = (src_el.attrib.get("url") or "").strip()
            if src_name_raw:
                resolved_source = src_name_raw
                suffix = f" - {src_name_raw}"
                if title.endswith(suffix):
                    title = title[: -len(suffix)].strip()
            if src_url_attr:
                resolved_domain = normalize_domain(src_url_attr) or resolved_domain

        combined = f"{title}. {desc}"
        category, keywords = classify_text_signal(combined)
        geo = match_place(combined, default_region=region)

        items.append(
            {
                "id": f"rss-{source_id}-{abs(hash((title, link))) % 10_000_000}",
                "source_id": source_id,
                "source_name": resolved_source,
                "region": region,
                "title": title,
                "summary": desc[:260],
                "url": link,
                "domain": resolved_domain,
                "published_utc": to_iso_utc(pub_raw),
                "category": category or "unrest_security",
                "safety_matched": category is not None,
                "keywords": keywords,
                "place": geo[0] if geo else region,
                "lat": geo[1] if geo else None,
                "lon": geo[2] if geo else None,
            }
        )
    return items


def fetch_all_news_feeds(timeout: int = 15, per_source_limit: int = 18) -> tuple[list[dict[str, object]], dict[str, str]]:
    """Fetch public RSS feeds cleanly and attach multi-outlet corroboration scores."""
    all_articles: list[dict[str, object]] = []
    source_status: dict[str, str] = {}

    for src in RSS_SOURCES:
        try:
            req = urllib.request.Request(src["url"], headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                xml_text = resp.read().decode("utf-8", "replace")
            parsed = parse_rss_xml(
                xml_text,
                source_id=src["id"],
                source_name=src["name"],
                region=src["region"],
                limit=per_source_limit,
            )
            all_articles.extend(parsed)
            source_status[src["name"]] = f"ok ({len(parsed)})"
        except (urllib.error.URLError, TimeoutError, ET.ParseError, OSError) as exc:
            source_status[src["name"]] = f"error: {type(exc).__name__}"

    peer_pairs = [(str(a["domain"]), str(a["title"])) for a in all_articles]
    for art in all_articles:
        resolved_ref = f"https://{art['domain']}" if art.get("domain") else str(art["url"])
        ver = score_verification(str(art["title"]), url=resolved_ref, num_sources=1, peer_titles=peer_pairs)
        art["verification"] = ver
        art["severity"] = severity_score(str(art["category"]), num_sources=int(ver["source_count"]))

    all_articles.sort(
        key=lambda a: (1 if a["safety_matched"] else 0, str(a["published_utc"])),
        reverse=True,
    )
    return all_articles, source_status
