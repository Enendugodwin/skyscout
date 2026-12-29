#!/usr/bin/env python3
"""Download VALORANT agent portraits and ability icons from valorant-api.com.

Assets are Riot Games imagery (fan-project use, same source as the map minimaps).
Stored under web/public/icons/{agents,abilities}/<slug>.png and embedded in the UI.

    python pipeline/fetch_icons.py
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_AGENTS = ROOT / "web" / "public" / "icons" / "agents"
OUT_ABILITIES = ROOT / "web" / "public" / "icons" / "abilities"


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "skyscout/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def save(url: str | None, dest: Path) -> bool:
    if not url:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 500:
        return True
    try:
        dest.write_bytes(fetch(url))
        return True
    except Exception as e:  # noqa: BLE001
        print(f"  ! {dest.name}: {e}")
        return False


def main() -> int:
    data = json.loads(fetch("https://valorant-api.com/v1/agents?isPlayableCharacter=true"))["data"]
    agent_map: dict[str, str] = {}
    ability_map: dict[str, str] = {}
    for a in data:
        key = slug(a.get("displayName") or "")
        icon = a.get("displayIconSmall") or a.get("displayIcon")
        if key and save(icon, OUT_AGENTS / f"{key}.png"):
            agent_map[key] = f"icons/agents/{key}.png"
        for ab in a.get("abilities") or []:
            if not ab.get("displayIcon"):
                continue
            akey = slug(ab.get("displayName") or "")
            if not akey:
                continue
            if save(ab.get("displayIcon"), OUT_ABILITIES / f"{akey}.png"):
                ability_map[akey] = f"icons/abilities/{akey}.png"
    (ROOT / "pipeline" / "icon_index.json").write_text(
        json.dumps({"agents": agent_map, "abilities": ability_map}, separators=(",", ":")), encoding="utf-8"
    )
    a_count = len(list(OUT_AGENTS.glob("*.png")))
    b_count = len(list(OUT_ABILITIES.glob("*.png")))
    size = sum(p.stat().st_size for p in ROOT.joinpath("web", "public", "icons").rglob("*.png")) / 1048576
    print(f"agents: {a_count}  abilities: {b_count}  ({size:.1f} MB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
