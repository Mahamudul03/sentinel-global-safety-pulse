# Sentinel Global Safety & OSINT Pulse

Open-source global geospatial safety-signal, multi-wire news intelligence, emergency contact directory, and rumor verification observatory — hosted cleanly on GitHub Pages with scheduled GitHub Actions ingestion.

- **Live Website:** https://mahamudul03.github.io/sentinel-global-safety-pulse/
- **Public Repository:** https://github.com/Mahamudul03/sentinel-global-safety-pulse

## Data Sources & Verification Honesty

> **Methodological Disclosure:** There is no single free global police 911/blotter feed covering every country in real time. All map hazard scores and wire feeds here represent **Open-Source Media & Community Signals**, clearly separated from official national crime statistics.

- **Geolocated Global Events (15-min stream):** [GDELT Project v2](https://www.gdeltproject.org/) (`lastupdate.txt` -> `export.CSV.zip`) ingested via scheduled GitHub Actions every 20 minutes.
- **International & Regional News Wires:** BBC World, BBC Asia, Al Jazeera English, CNN World, The Daily Star, Prothom Alo English, and GDACS RSS feeds.
- **Historical Official Context:** World Bank Open Data API (`VC.IHR.PSRC.P5`, intentional homicides per 100,000 people).
- **Live Street-Level UK Crime Feed:** `data.police.uk` open API (active when inspecting UK viewports).
- **Emergency & Defense Contacts:** Curated verified national hotline directory across 24+ major countries + on-demand OpenStreetMap Overpass API scan for real local police stations, fire stations, and hospitals.
- **Privacy & Anonymous Community Signals:**
  - Opt-in browser geolocation and functional preference storage (`EN / বাংলা`, countdown cadence, local timezone display via `Intl.DateTimeFormat`).
  - Immediate browser local preview + moderated GitHub Issue intake (`community-report.yml`) that scrubs accidental emails/phone numbers/URLs before updating `data/community_reports.json`.

## Local Development

```bash
python -m pip install pytest ruff
python -m pip install -e . --no-deps
pytest -v
python scripts/ingest_global_intel.py --data-dir data --web-dir web --output-dir dist
```
