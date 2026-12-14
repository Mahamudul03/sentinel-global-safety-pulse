"""End-to-end intelligence pipeline & static GitHub Pages bundle assembler."""

from __future__ import annotations

import json
import shutil
import urllib.error
import zipfile
from datetime import UTC, datetime
from pathlib import Path

from .emergency_data import EMERGENCY_DIRECTORY
from .gdelt_client import fetch_latest_gdelt_events
from .news_feeds import fetch_all_news_feeds
from .taxonomy import BASE_KEYWORDS, CATEGORY_DEFS, extract_trending_keywords
from .worldbank_client import fetch_worldbank_homicides


def _load_json_if_exists(path: Path, default: object) -> object:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return default
    return default


def run_ingest_pipeline(data_dir: Path, skip_network: bool = False) -> dict[str, object]:
    """Run global GDELT + news + World Bank ingest and persist static JSON artifacts."""
    data_dir.mkdir(parents=True, exist_ok=True)
    now_utc = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

    cached_events = _load_json_if_exists(data_dir / "events.json", [])
    cached_news = _load_json_if_exists(data_dir / "news.json", [])
    cached_wb = _load_json_if_exists(data_dir / "worldbank_homicide.json", {})
    community_reports = _load_json_if_exists(data_dir / "community_reports.json", [])
    traffic_summary = _load_json_if_exists(
        data_dir / "traffic_summary.json",
        {
            "updated_utc": now_utc,
            "repo_views_14d": None,
            "repo_unique_visitors_14d": None,
            "note": "Populated automatically when GitHub Actions workflow runs with repo traffic scope or analytics integration.",
        },
    )

    gdelt_events: list[dict[str, object]] = (
        [
            e
            for e in cached_events
            if isinstance(e, dict) and str(e.get("source_type") or "") == "gdelt_v2"
        ]
        if isinstance(cached_events, list)
        else []
    )
    gdelt_source = "cached"
    if not skip_network:
        try:
            gdelt_events, gdelt_source = fetch_latest_gdelt_events(max_events=160)
        except (urllib.error.URLError, TimeoutError, OSError, zipfile.BadZipFile, RuntimeError) as exc:
            gdelt_source = f"fallback ({type(exc).__name__})"

    news_articles: list[dict[str, object]] = list(cached_news) if isinstance(cached_news, list) else []
    news_status: dict[str, str] = {"mode": "cached"}
    if not skip_network:
        try:
            news_articles, news_status = fetch_all_news_feeds()
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            news_status = {"error": type(exc).__name__}

    wb_data: dict[str, object] = dict(cached_wb) if isinstance(cached_wb, dict) else {}
    wb_status = "cached"
    if not skip_network:
        try:
            wb_data = fetch_worldbank_homicides()
            wb_status = f"live ({len(wb_data)} countries)"
        except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
            wb_status = f"fallback ({type(exc).__name__})"

    # Prioritize crime & safety matched articles cleanly so general non-crime noise never saturates
    matched_news = [a for a in news_articles if isinstance(a, dict) and a.get("safety_matched")]
    filtered_news = matched_news if len(matched_news) >= 18 else news_articles
    filtered_news = sorted(filtered_news, key=lambda a: str(a.get("published_utc") or ""), reverse=True)

    # Combine geolocated safety news items with GDELT map points for unified geospatial canvas
    geo_news = [
        {
            "id": a["id"],
            "source_type": f"news_{a['source_id']}",
            "category": a["category"],
            "keywords": a["keywords"],
            "title": a["title"],
            "place": a["place"],
            "lat": a["lat"],
            "lon": a["lon"],
            "severity": a["severity"],
            "verification": a["verification"],
            "url": a["url"],
            "published_utc": a["published_utc"],
        }
        for a in filtered_news
        if a.get("lat") is not None and a.get("lon") is not None
    ]
    seen_ids: set[str] = set()
    map_events: list[dict[str, object]] = []
    for item in geo_news + gdelt_events:
        item_id = str(item.get("id") or "")
        if item_id and item_id in seen_ids:
            continue
        if item_id:
            seen_ids.add(item_id)
        map_events.append(item)

    map_events.sort(key=lambda e: str(e.get("published_utc") or ""), reverse=True)
    news_articles = filtered_news

    corpus_texts = [str(e.get("title", "")) for e in map_events] + [str(n.get("title", "")) for n in news_articles]
    trending_keywords = extract_trending_keywords(corpus_texts, limit=14)

    meta = {
        "generated_utc": now_utc,
        "gdelt_source": gdelt_source,
        "news_sources": news_status,
        "worldbank_status": wb_status,
        "counts": {
            "map_events": len(map_events),
            "gdelt_events": len(gdelt_events),
            "news_articles": len(news_articles),
            "community_reports": len(community_reports) if isinstance(community_reports, list) else 0,
            "emergency_countries": len(EMERGENCY_DIRECTORY),
            "worldbank_countries": len(wb_data),
        },
        "base_keywords": list(BASE_KEYWORDS),
        "trending_keywords": trending_keywords,
        "categories": CATEGORY_DEFS,
    }

    (data_dir / "events.json").write_text(json.dumps(map_events, indent=2), encoding="utf-8")
    (data_dir / "news.json").write_text(json.dumps(news_articles, indent=2), encoding="utf-8")
    (data_dir / "worldbank_homicide.json").write_text(json.dumps(wb_data, indent=2), encoding="utf-8")
    (data_dir / "emergency_directory.json").write_text(json.dumps(EMERGENCY_DIRECTORY, indent=2), encoding="utf-8")
    (data_dir / "community_reports.json").write_text(json.dumps(community_reports, indent=2), encoding="utf-8")
    (data_dir / "traffic_summary.json").write_text(json.dumps(traffic_summary, indent=2), encoding="utf-8")
    (data_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def build_pages_bundle(web_dir: Path, data_dir: Path, output_dir: Path) -> Path:
    """Assemble clean static GitHub Pages output directory from web/ and data/."""
    if output_dir.exists():
        shutil.rmtree(output_dir)
    shutil.copytree(web_dir, output_dir)
    target_data = output_dir / "data"
    shutil.copytree(data_dir, target_data, dirs_exist_ok=True)
    return output_dir
