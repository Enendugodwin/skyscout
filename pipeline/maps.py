"""VALORANT map metadata used to place GRID coordinates on the minimap.

The affine transforms and minimap images come from the community valorant-api.com
map metadata (Riot Games assets). GRID's world coordinates use x/y swapped
relative to valorant-api's transform:
    pixel_x = y * xMultiplier + xScalarToAdd      (0..1 of the minimap width)
    pixel_y = x * yMultiplier + yScalarToAdd      (0..1 of the minimap height)
validated against GRID map bounds on Fracture.
"""
from __future__ import annotations

import json
import os
import urllib.request
from pathlib import Path

# name -> (uuid, xMultiplier, yMultiplier, xScalarToAdd, yScalarToAdd)
MAPS: dict[str, tuple[str, float, float, float, float]] = {
    "ascent": ("7eaecc1b-4337-bbf6-6ab9-04b8f06b3319", 0.00007, -0.00007, 0.813895, 0.573242),
    "split": ("d960549e-485c-e861-8d71-aa9d1aed12a2", 0.000078, -0.000078, 0.842188, 0.697578),
    "fracture": ("b529448b-4d60-346e-e89e-00a4c527a405", 0.000078, -0.000078, 0.556952, 1.155886),
    "bind": ("2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba", 0.000059, -0.000059, 0.576941, 0.967566),
    "breeze": ("2fb9a4fd-47b8-4e7d-a969-74b4046ebd53", 0.00007, -0.00007, 0.465123, 0.833078),
    "abyss": ("224b0a95-48b9-f703-1bd8-67aca101a61f", 0.000081, -0.000081, 0.5, 0.5),
    "lotus": ("2fe4ed3a-450a-948b-6d6b-e89a78e680a9", 0.000072, -0.000072, 0.454789, 0.917752),
    "sunset": ("92584fbe-486a-b1b2-9faa-39b0f486b498", 0.000078, -0.000078, 0.5, 0.515625),
    "pearl": ("fd267378-4d1d-484f-ff52-77821ed10dc2", 0.000078, -0.000078, 0.480469, 0.916016),
    "summit": ("756da597-416b-c0f2-f47b-afbdf28670bc", 0.000075, -0.000075, 0.047401, 0.978891),
    "icebox": ("e2ad5c54-4114-a870-9641-8ea21279579a", 0.000072, -0.000072, 0.460214, 0.304687),
    "corrode": ("1c18ab1f-420d-0d8b-71d0-77ad3c439115", 0.00007, -0.00007, 0.526158, 0.5),
    "haven": ("2bee0dc9-4ffe-519b-1cbd-7fbe763a6047", 0.000075, -0.000075, 1.09345, 0.642728),
}

DISPLAY = {
    "ascent": "Ascent", "split": "Split", "fracture": "Fracture", "bind": "Bind",
    "breeze": "Breeze", "abyss": "Abyss", "lotus": "Lotus", "sunset": "Sunset",
    "pearl": "Pearl", "summit": "Summit", "icebox": "Icebox", "corrode": "Corrode",
    "haven": "Haven",
}

MAPS_DIR = Path(__file__).resolve().parent.parent / "web" / "public" / "maps"


def transform(map_name: str, gx: float, gy: float) -> tuple[float, float]:
    """GRID (x, y) in game units -> normalized minimap pixel coordinates (0..1)."""
    info = MAPS.get((map_name or "").lower())
    if not info:
        return 0.5, 0.5
    _, xm, ym, xs, ys = info
    px = gy * xm + xs
    py = gx * ym + ys
    return px, py


def load_callouts() -> dict:
    """Callout points per map (normalized to the 1024px minimap), from valorant-api.com."""
    p = Path(__file__).resolve().parent / "map_callouts.json"
    if not p.exists():
        return {}
    return json.loads(p.read_text(encoding="utf-8"))


def map_table() -> dict:
    """Metadata embedded in the dataset for the frontend."""
    callouts = load_callouts()
    return {
        k: {
            "name": DISPLAY.get(k, k.title()),
            "img": f"maps/{k}.png",
            "xm": v[1], "ym": v[2], "xs": v[3], "ys": v[4],
            "callouts": callouts.get(k, []),
        }
        for k, v in MAPS.items()
    }


def fetch_images(out_dir: Path | None = None) -> int:
    """Download the minimap display icons into web/public/maps."""
    dest = Path(out_dir) if out_dir else MAPS_DIR
    dest.mkdir(parents=True, exist_ok=True)
    n = 0
    for name, (uuid, *_rest) in MAPS.items():
        p = dest / f"{name}.png"
        if p.exists() and p.stat().st_size > 1000:
            n += 1
            continue
        url = f"https://media.valorant-api.com/maps/{uuid}/displayicon.png"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "skyscout/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                p.write_bytes(r.read())
            n += 1
        except Exception as e:  # noqa: BLE001
            print(f"  ! map image {name}: {e}")
    return n


if __name__ == "__main__":
    print(f"downloaded/available map images: {fetch_images()}")
