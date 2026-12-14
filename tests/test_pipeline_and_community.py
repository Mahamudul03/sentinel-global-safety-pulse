"""Integration tests for cached pipeline ingest, static build, and PII scrubbing."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from process_community_issue import append_report

from sentinel_pulse.pipeline import build_pages_bundle, run_ingest_pipeline


def test_cached_pipeline_and_site_bundle(tmp_path: Path):
    data_dir = tmp_path / "data"
    web_dir = tmp_path / "web"
    out_dir = tmp_path / "dist"
    web_dir.mkdir()
    (web_dir / "index.html").write_text("<html><body>Sentinel</body></html>", encoding="utf-8")

    meta = run_ingest_pipeline(data_dir=data_dir, skip_network=True)
    meta2 = run_ingest_pipeline(data_dir=data_dir, skip_network=True)
    assert meta["counts"] == meta2["counts"]
    assert meta["counts"]["emergency_countries"] >= 20
    assert (data_dir / "emergency_directory.json").exists()
    assert (data_dir / "meta.json").exists()

    site = build_pages_bundle(web_dir=web_dir, data_dir=data_dir, output_dir=out_dir)
    assert (site / "index.html").exists()
    assert (site / "data" / "meta.json").exists()


def test_community_issue_pii_redaction(tmp_path: Path):
    reports_path = tmp_path / "community_reports.json"
    issue_body = """Please publish this report:
```json
{
  "category": "bribery_extortion",
  "title": "Bribery demand near checkpoint john@example.com",
  "notes": "Call +8801712345678 or visit https://spam.invalid",
  "place": "Dhaka, Bangladesh",
  "lat": 23.8103,
  "lon": 90.4125,
  "recorded_utc": "2026-12-14T08:00:00Z"
}
```
"""
    rec = append_report(issue_body, issue_number=42, reports_path=reports_path)
    assert rec["id"] == "community-issue-42"
    assert "[redacted-email]" in str(rec["title"])
    assert "[redacted-phone]" in str(rec["notes"])
    assert "[link-removed]" in str(rec["notes"])
    saved = json.loads(reports_path.read_text(encoding="utf-8"))
    assert len(saved) == 1
