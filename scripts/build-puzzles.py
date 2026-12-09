#!/usr/bin/env python3
"""Build a compact Lichess puzzle subset for the training app.

Source (CC0): https://database.lichess.org/lichess_db_puzzle.csv.zst
The download is cached under data/cache/ and is not committed.

Re-run:
    python3 scripts/build-puzzles.py

The sample is deterministic for a given CSV and SEED: each puzzle is assigned
to one theme bucket and kept with reservoir sampling, biased toward the
400–899 rating band a beginner actually plays.
"""

from __future__ import annotations

import csv
import json
import random
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data" / "cache" / "lichess_db_puzzle.csv.zst"
OUT = ROOT / "public" / "puzzles.json"
URL = "https://database.lichess.org/lichess_db_puzzle.csv.zst"
SEED = 20261209

MIN_RATING = 400
MAX_RATING = 1400
LOW_MAX = 899
MIN_POPULARITY = 20
MAX_RD = 140
MIN_PLAYS = 40

# Totals per theme. About 70% are drawn from the easier band.
QUOTAS = {
    "mateIn1": 350,
    "mateIn2": 400,
    "backRankMate": 120,
    "hangingPiece": 500,
    "fork": 450,
    "pin": 220,
    "skewer": 140,
    "discoveredAttack": 140,
    "trappedPiece": 120,
    "mate": 180,
    "general": 1400,
}
PRIORITY = [
    "mateIn1",
    "mateIn2",
    "backRankMate",
    "hangingPiece",
    "fork",
    "pin",
    "skewer",
    "discoveredAttack",
    "trappedPiece",
    "mate",
    "general",
]


def download() -> None:
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    if CACHE.exists() and CACHE.stat().st_size > 1_000_000:
        print(f"using cached {CACHE} ({CACHE.stat().st_size} bytes)", flush=True)
        return
    print(f"downloading {URL}", flush=True)
    tmp = CACHE.with_suffix(".zst.part")
    urllib.request.urlretrieve(URL, tmp)
    tmp.replace(CACHE)
    print(f"saved {CACHE.stat().st_size} bytes", flush=True)


def bucket_for(themes: set[str]) -> str:
    for key in PRIORITY:
        if key == "general":
            return "general"
        if key == "mate":
            if "mate" in themes:
                return "mate"
            continue
        if key in themes:
            return key
    return "general"


def main() -> None:
    download()
    rng = random.Random(SEED)
    targets: dict[tuple[str, str], int] = {}
    for name, total in QUOTAS.items():
        low = round(total * 0.7)
        targets[(name, "low")] = low
        targets[(name, "high")] = total - low

    pools: dict[tuple[str, str], list[list]] = {key: [] for key in targets}
    seen: dict[tuple[str, str], int] = {key: 0 for key in targets}
    scanned = 0
    matched = 0

    proc = subprocess.Popen(
        ["zstd", "-d", "-c", "--quiet", str(CACHE)],
        stdout=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    assert proc.stdout is not None
    reader = csv.DictReader(proc.stdout)
    required = {"PuzzleId", "FEN", "Moves", "Rating", "RatingDeviation", "Popularity", "NbPlays", "Themes"}
    if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
        sys.exit(f"unexpected CSV header: {reader.fieldnames}")

    for row in reader:
        scanned += 1
        if scanned % 250_000 == 0:
            print(f"scanned {scanned:,} matched {matched:,}", flush=True)
        try:
            rating = int(row["Rating"])
            rd = int(row["RatingDeviation"])
            popularity = int(row["Popularity"])
            plays = int(row["NbPlays"])
        except (TypeError, ValueError):
            continue
        if rating < MIN_RATING or rating > MAX_RATING:
            continue
        if rd > MAX_RD or popularity < MIN_POPULARITY or plays < MIN_PLAYS:
            continue
        moves = (row["Moves"] or "").strip()
        parts = moves.split()
        if len(parts) < 2 or len(parts) > 12:
            continue
        if any(len(m) < 4 or len(m) > 5 for m in parts):
            continue
        themes = [t for t in (row["Themes"] or "").split() if t and t != "veryLong"]
        if not themes:
            continue
        theme_set = set(themes)
        name = bucket_for(theme_set)
        band = "low" if rating <= LOW_MAX else "high"
        key = (name, band)
        matched += 1
        seen[key] += 1
        item = [row["PuzzleId"], row["FEN"], moves, rating, " ".join(themes)]
        pool = pools[key]
        cap = targets[key]
        if len(pool) < cap:
            pool.append(item)
        else:
            slot = rng.randrange(seen[key])
            if slot < cap:
                pool[slot] = item

    code = proc.wait()
    if code != 0:
        sys.exit(f"zstd exited {code}")

    puzzles: list[list] = []
    counts: dict[str, int] = {}
    for key in targets:
        pool = pools[key]
        rng.shuffle(pool)
        puzzles.extend(pool)
        counts[f"{key[0]}:{key[1]}"] = len(pool)

    rng.shuffle(puzzles)
    payload = {
        "license": "CC0",
        "source": URL,
        "seed": SEED,
        "filters": {
            "minRating": MIN_RATING,
            "maxRating": MAX_RATING,
            "lowMax": LOW_MAX,
            "minPopularity": MIN_POPULARITY,
            "maxRatingDeviation": MAX_RD,
            "minPlays": MIN_PLAYS,
        },
        "quotas": QUOTAS,
        "scanned": scanned,
        "matched": matched,
        "counts": counts,
        "count": len(puzzles),
        # [id, fen, uci moves, rating, themes separated by spaces]
        "puzzles": puzzles,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes, {len(puzzles)} puzzles)", flush=True)
    for key, cap in targets.items():
        label = f"{key[0]}:{key[1]}"
        print(f"  {label}: {counts[label]}/{cap}", flush=True)


if __name__ == "__main__":
    main()
