#!/usr/bin/env python3
"""Fetch a subset of the Sky's The Limit 2026 GRID starter data over HTTPS.

The official way to get the data is to clone the GRID starter repo next to this
project (see README). This helper exists for slow or flaky git clones: it pulls
only the series you need directly from the public repository into the same
directory layout, so ``STL_DATA_DIR`` works unchanged.

Data is licensed for hackathon use only and must stay out of git (see
.gitignore). This script never writes inside the project repository unless you
point --data-dir there.

Examples:
    python scripts/fetch_grid_subset.py --events "VCT Americas|Masters Toronto"
    python scripts/fetch_grid_subset.py --sample      # 8 Cloud9 matches
    python scripts/fetch_grid_subset.py --list-events
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import csv
import io
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

REPO = "cloud9esports/stl-hackathon-2026-grid-starter"
BRANCH = "main"
BASE = f"https://raw.githubusercontent.com/{REPO}/{BRANCH}/"

META_FILES = [
    "meta/tournaments.csv",
    "meta/teams.csv",
    "meta/players.csv",
    "meta/characters.csv",
    "meta/games.csv",
    "meta/rosters.csv",
]

# Ten Cloud9 VALORANT series (vs six opponents) used for the small hosted demo excerpt.
SAMPLE_SERIES = [
    "2748746", "2748750", "2748754", "2775953", "2775964",
    "2775970", "2775977", "2775984", "2819690", "2843062",
]


def fetch_bytes(rel: str, retries: int = 4, timeout: int = 180) -> bytes | None:
    url = BASE + rel
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "skyscout-data-fetch/1.0"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if attempt == retries - 1:
                raise
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    return None


def fetch_to_file(rel: str, dest: Path, retries: int = 4) -> bool:
    if dest.exists() and dest.stat().st_size > 0:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    url = BASE + rel
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "skyscout-data-fetch/1.0"})
            with urllib.request.urlopen(req, timeout=300) as r, open(tmp, "wb") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
            os.replace(tmp, dest)
            return True
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
        except Exception:
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    return False


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default=os.environ.get("STL_DATA_DIR", "../stl-hackathon-2026-grid-starter"))
    ap.add_argument("--events", default="VCT Americas|Masters Toronto", help="regex matched against the event column")
    ap.add_argument("--sample", action="store_true", help="fetch only the 8 series used by the hosted demo")
    ap.add_argument("--list-events", action="store_true")
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()

    data_dir = Path(args.data_dir).resolve()
    series_text = fetch_bytes("val/series.csv")
    if series_text is None:
        print("could not read val/series.csv", file=sys.stderr)
        return 1
    rows = list(csv.DictReader(io.StringIO(series_text.decode("utf-8"))))
    if args.list_events:
        counts: dict[str, int] = {}
        for r in rows:
            counts[r["event"]] = counts.get(r["event"], 0) + 1
        for k in sorted(counts):
            print(f"{counts[k]:3d}  {k}")
        return 0

    if args.sample:
        wanted = [r for r in rows if r["series_id"] in SAMPLE_SERIES]
    else:
        pat = re.compile(args.events)
        wanted = [r for r in rows if pat.search(r["event"])]
    print(f"data dir: {data_dir}")
    print(f"selected {len(wanted)} series")

    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "val").mkdir(exist_ok=True)
    (data_dir / "meta").mkdir(exist_ok=True)
    (data_dir / "val" / "series.csv").write_bytes(series_text)

    # meta + small files
    jobs: list[tuple[str, Path]] = []
    for m in META_FILES:
        jobs.append((m, data_dir / m))
    for r in wanted:
        jobs.append((r["file"], data_dir / r["file"]))
        supp = (r.get("ability_supplement") or "").strip()
        if supp:
            jobs.append((supp, data_dir / supp))

    t0 = time.time()
    done = 0
    missing = 0
    total_bytes = 0
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(fetch_to_file, rel, dest): rel for rel, dest in jobs}
        for fut in cf.as_completed(futs):
            rel = futs[fut]
            try:
                ok = fut.result()
                done += 1
                p = data_dir / rel
                if p.exists():
                    total_bytes += p.stat().st_size
                if not ok:
                    missing += 1
                if done % 20 == 0 or done == len(jobs):
                    print(f"  {done}/{len(jobs)} files  ({total_bytes / 1048576:.1f} MB in {time.time() - t0:.0f}s)")
            except Exception as e:  # noqa: BLE001
                missing += 1
                print(f"  ! {rel}: {e}")
    print(f"done: {done - missing} files, {missing} missing/unavailable, {total_bytes / 1048576:.1f} MB, {time.time() - t0:.0f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
