"""GDELT Project 2.0 15-minute live geolocated event stream client."""

from __future__ import annotations

import csv
import io
import re
import urllib.request
import zipfile
from urllib.parse import urlparse

from .taxonomy import classify_text_signal, severity_score
from .verification import normalize_domain, score_verification

LASTUPDATE_URL = "https://data.gdeltproject.org/gdeltv2/lastupdate.txt"
USER_AGENT = "SentinelGlobalSafetyPulse/0.1 (+https://github.com/Mahamudul03)"


def slug_to_summary(url: str) -> str:
    """Extract a readable summary phrase from an article URL slug when no title is embedded."""
    path = urlparse(url or "").path.strip("/")
    if not path:
        return "Global news event report"
    seg = max(path.split("/"), key=len)
    seg = re.sub(r"\.(html?|php|aspx?|cms)$", "", seg, flags=re.IGNORECASE)
    seg = re.sub(r"[-_]+", " ", seg)
    seg = re.sub(r"\b\d{5,}\b", "", seg).strip()
    if len(seg) < 8:
        return f"Event report on {normalize_domain(url) or 'news wire'}"
    return seg[:140].strip().capitalize()


def parse_export_csv_text(csv_text: str, max_events: int = 160) -> list[dict[str, object]]:
    """Parse raw GDELT 2.0 export CSV text into safety-classified geospatial signals."""
    events: list[dict[str, object]] = []
    seen_coords_titles: set[tuple[str, float, float]] = set()
    reader = csv.reader(io.StringIO(csv_text), delimiter="\t")

    for row in reader:
        if len(row) <= 60:
            continue
        event_id = row[0].strip()
        sqldate = row[1].strip()
        cameo = row[26].strip()
        place = row[52].strip()
        fips_country = row[53].strip()
        lat_raw, lon_raw = row[56].strip(), row[57].strip()
        source_url = row[60].strip()

        if not lat_raw or not lon_raw or not source_url or not place:
            continue
        try:
            lat = round(float(lat_raw), 4)
            lon = round(float(lon_raw), 4)
            goldstein = float(row[30] or 0.0)
            num_mentions = int(float(row[31] or 1))
            num_sources = int(float(row[32] or 1))
            avg_tone = float(row[34] or 0.0)
        except ValueError:
            continue

        if lat == 0.0 and lon == 0.0:
            continue

        summary = slug_to_summary(source_url)
        category, keywords = classify_text_signal(f"{summary} {source_url}", cameo_code=cameo)
        if not category:
            continue

        dedupe_key = (normalize_domain(source_url), round(lat, 2), round(lon, 2))
        if dedupe_key in seen_coords_titles:
            continue
        seen_coords_titles.add(dedupe_key)

        ver = score_verification(summary, url=source_url, num_sources=num_sources)
        sev = severity_score(category, cameo_code=cameo, num_sources=num_sources, avg_tone=avg_tone)
        dateadded = row[59].strip()
        if len(dateadded) == 14 and dateadded.isdigit():
            iso_date = (
                f"{dateadded[:4]}-{dateadded[4:6]}-{dateadded[6:8]}"
                f"T{dateadded[8:10]}:{dateadded[10:12]}:{dateadded[12:14]}Z"
            )
        elif len(sqldate) == 8:
            iso_date = f"{sqldate[:4]}-{sqldate[4:6]}-{sqldate[6:8]}T00:00:00Z"
        else:
            iso_date = ""

        events.append(
            {
                "id": f"gdelt-{event_id}",
                "source_type": "gdelt_v2",
                "category": category,
                "keywords": keywords,
                "title": summary,
                "place": place,
                "fips_country": fips_country,
                "lat": lat,
                "lon": lon,
                "cameo_code": cameo,
                "goldstein": round(goldstein, 2),
                "avg_tone": round(avg_tone, 2),
                "num_mentions": num_mentions,
                "num_sources": num_sources,
                "severity": sev,
                "verification": ver,
                "url": source_url,
                "published_utc": iso_date,
            }
        )

    events.sort(
        key=lambda item: (str(item["published_utc"]), int(item["severity"]), int(item["num_sources"])),
        reverse=True,
    )
    return events[:max_events]


def fetch_latest_gdelt_events(max_events: int = 240, timeout: int = 20) -> tuple[list[dict[str, object]], str]:
    """Download latest GDELT v2 export zip referenced by lastupdate.txt and parse safety signals."""
    req = urllib.request.Request(LASTUPDATE_URL, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        manifest = resp.read().decode("utf-8", "replace")

    export_url = ""
    for line in manifest.splitlines():
        parts = line.strip().split()
        if len(parts) >= 3 and parts[2].endswith(".export.CSV.zip"):
            export_url = parts[2].replace("http://", "https://", 1)
            break

    if not export_url:
        raise RuntimeError("No export.CSV.zip URL found in GDELT lastupdate.txt")

    zip_req = urllib.request.Request(export_url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(zip_req, timeout=timeout) as zresp:
        raw_zip = zresp.read()

    with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
        csv_name = zf.namelist()[0]
        csv_text = zf.read(csv_name).decode("utf-8", "replace")

    return parse_export_csv_text(csv_text, max_events=max_events), export_url
