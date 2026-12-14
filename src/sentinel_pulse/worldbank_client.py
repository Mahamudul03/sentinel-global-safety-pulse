"""World Bank API client for historical official homicide rates (VC.IHR.PSRC.P5)."""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request

LOGGER = logging.getLogger(__name__)

WB_URL = (
    "https://api.worldbank.org/v2/country/all/indicator/VC.IHR.PSRC.P5"
    "?date=2018:2024&format=json&per_page=1000"
)
WB_PRIORITY_URL = (
    "https://api.worldbank.org/v2/country/"
    "BGD;USA;GBR;CAN;IND;CHN;JPN;KOR;SGP;MYS;AUS;DEU;FRA;ARE;SAU;BRA;ZAF;NGA;TUR;SWE;NLD;IDN;PAK"
    "/indicator/VC.IHR.PSRC.P5?date=2015:2024&format=json&per_page=400"
)
USER_AGENT = "SentinelGlobalSafetyPulse/0.1 (+https://github.com/Mahamudul03)"


def parse_worldbank_payload(payload: object) -> dict[str, dict[str, object]]:
    """Aggregate multi-year World Bank intentional homicide data by ISO-3 and country name."""
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
        return {}

    countries: dict[str, dict[str, object]] = {}
    for rec in payload[1]:
        iso3 = str(rec.get("countryiso3code") or "").strip()
        country_name = str((rec.get("country") or {}).get("value") or "").strip()
        year = str(rec.get("date") or "").strip()
        val = rec.get("value")
        if not iso3 or len(iso3) != 3 or val is None or not year:
            continue
        entry = countries.setdefault(
            iso3,
            {"iso3": iso3, "country": country_name, "series": []},
        )
        entry["series"].append({"year": int(year), "rate_per_100k": round(float(val), 2)})

    for entry in countries.values():
        series = sorted(entry["series"], key=lambda x: x["year"])
        entry["series"] = series
        entry["latest_year"] = series[-1]["year"] if series else None
        entry["latest_rate"] = series[-1]["rate_per_100k"] if series else None

    return countries


def fetch_worldbank_homicides(timeout: int = 35) -> dict[str, dict[str, object]]:
    """Fetch live historical homicide rates per 100k, merging priority nations with global series."""
    merged: dict[str, dict[str, object]] = {}
    for url in (WB_URL, WB_PRIORITY_URL):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                payload = json.loads(resp.read().decode("utf-8", "replace"))
            merged.update(parse_worldbank_payload(payload))
        except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
            LOGGER.debug("World Bank endpoint %s failed: %s", url, exc)
    if not merged:
        raise TimeoutError("World Bank homicide indicator endpoints unavailable")
    return merged
