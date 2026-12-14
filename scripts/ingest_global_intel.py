#!/usr/bin/env python3
"""CLI entrypoint to refresh open-source intelligence feeds and build GitHub Pages bundle."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from sentinel_pulse.pipeline import build_pages_bundle, run_ingest_pipeline


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest open safety feeds and assemble static site.")
    parser.add_argument("--data-dir", type=Path, default=Path("data"))
    parser.add_argument("--web-dir", type=Path, default=Path("web"))
    parser.add_argument("--output-dir", type=Path, default=Path("dist"))
    parser.add_argument("--skip-network", action="store_true", help="Build strictly from cached local data")
    args = parser.parse_args()

    meta = run_ingest_pipeline(data_dir=args.data_dir, skip_network=args.skip_network)
    site = build_pages_bundle(web_dir=args.web_dir, data_dir=args.data_dir, output_dir=args.output_dir)
    print(json.dumps({"site": str(site), "counts": meta["counts"]}, indent=2))


if __name__ == "__main__":
    main()
