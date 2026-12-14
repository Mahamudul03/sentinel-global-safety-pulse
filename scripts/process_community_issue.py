#!/usr/bin/env python3
"""Sanitize and append a moderated GitHub Issue payload into data/community_reports.json."""

from __future__ import annotations

import json
import os
import re
from datetime import UTC, datetime
from pathlib import Path

ALLOWED_CATEGORIES = {
    "bribery_extortion",
    "robbery_theft",
    "fraud_cyber",
    "violent_assault",
    "unrest_security",
    "rumor_disinfo",
}

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"\+?\d[\d\s\-()]{6,}\d")
URL_RE = re.compile(r"https?://\S+")


def redact_pii(text: str) -> str:
    """Remove accidental emails, phone numbers, or raw links before public storage."""
    cleaned = EMAIL_RE.sub("[redacted-email]", text or "")
    cleaned = PHONE_RE.sub("[redacted-phone]", cleaned)
    cleaned = URL_RE.sub("[link-removed]", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_json_block(issue_body: str) -> dict[str, object]:
    """Parse JSON payload enclosed in a ```json ... ``` fence from an issue body."""
    match = re.search(r"```json\s*(\{.*?\})\s*```", issue_body or "", re.DOTALL)
    if not match:
        raise ValueError("Missing ```json {...} ``` payload in issue body")
    return json.loads(match.group(1))


def append_report(issue_body: str, issue_number: int, reports_path: Path) -> dict[str, object]:
    """Validate, scrub PII, and append report safely."""
    raw = extract_json_block(issue_body)
    category = str(raw.get("category") or "").strip()
    if category not in ALLOWED_CATEGORIES:
        raise ValueError(f"Unsupported category: {category}")

    lat = float(raw["lat"])
    lon = float(raw["lon"])
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        raise ValueError("Coordinates out of valid range")

    now_utc = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    record = {
        "id": f"community-issue-{issue_number}",
        "source_type": "community_anonymous",
        "category": category,
        "title": redact_pii(str(raw.get("title") or "Anonymous safety signal"))[:120],
        "notes": redact_pii(str(raw.get("notes") or ""))[:320],
        "place": redact_pii(str(raw.get("place") or "Reported location"))[:100],
        "lat": round(lat, 4),
        "lon": round(lon, 4),
        "published_utc": str(raw.get("recorded_utc") or now_utc)[:25],
        "verification": {
            "tier": "SINGLE_SOURCE",
            "confidence_score": 25,
            "source_count": 1,
            "reasons": ["Anonymous community experience (moderated, unverified)"],
        },
        "severity": 45,
    }

    existing: list[dict[str, object]] = []
    if reports_path.exists():
        existing = json.loads(reports_path.read_text(encoding="utf-8"))
    if not any(r.get("id") == record["id"] for r in existing):
        existing.insert(0, record)
    reports_path.write_text(json.dumps(existing[:250], indent=2), encoding="utf-8")
    return record


def main() -> None:
    body = os.environ.get("ISSUE_BODY", "")
    issue_num = int(os.environ.get("ISSUE_NUMBER", "0"))
    out = append_report(body, issue_num, Path("data/community_reports.json"))
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
