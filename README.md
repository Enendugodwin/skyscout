# SkyScout

### Tactical scouting for Cloud9 VALORANT — GRID telemetry → coach-ready utility heatmaps and Operator profiles.

**Cloud9 × JetBrains · Sky's The Limit 2026 — Category 1 (VAL/GC): VALORANT Tactical Scouting, Utility Placement & Operator Profiler**

[![Live demo — Vercel](https://img.shields.io/badge/live%20demo-Vercel-38bdf8)](https://skyscout-three.vercel.app/)
[![Live demo — GitHub Pages](https://img.shields.io/badge/live%20demo-GitHub%20Pages-6f747c)](https://enendugodwin.github.io/skyscout/)
[![Category](https://img.shields.io/badge/category-VAL%2FGC%20Tactical%20Scouting-a78bfa)](https://cloud9.devpost.com/)
[![Licence](https://img.shields.io/badge/licence-MIT-34d399)](LICENSE)

![SkyScout utility placement heatmap](docs/screenshots/1-utility-heatmap.png)

SkyScout turns the official GRID match feeds into answers a Cloud9 coach can act on in seconds:

- **Where does an opponent place their Sentinel utility?** — a heatmap and ranked hotspots on the real
  minimap, named with official map callouts (“B Site”, “C Main”), with the evidence behind every claim
  (casts, rounds, games, matches).
- **Who holds the Operator, where and when?** — OP kill map with killer→victim sightlines, round-time
  tempo, round-start possession rate, the main holder, and how deep from their spawn they take the fight.
- **What should we do about it?** — every auto-generated scout note carries a one-line **Counter** call.

▶ **Try it now:** [skyscout-three.vercel.app](https://skyscout-three.vercel.app/) · mirror: [enendugodwin.github.io/skyscout](https://enendugodwin.github.io/skyscout/) *(hosted demo uses a 10-series Cloud9 excerpt — see below)*

🎬 **Demo video (YouTube, 2:43):** <https://youtu.be/1QBdxZOIjD4> · local file: `demo_video/SkyScout_demo.mp4` — storyboard in [`docs/VIDEO_PLAN_CHATGPT.md`](docs/VIDEO_PLAN_CHATGPT.md)

🏆 **Devpost submission:** <https://devpost.com/software/skyscout-tactical-scouting-for-cloud9-valorant> — Cloud9 × JetBrains *Sky’s The Limit 2026*, Category 1 (submitted)

| Utility Placement | Operator Profiler |
| --- | --- |
| ![Utility placement](docs/screenshots/3-utility-both-sides.png) | ![Operator profiler](docs/screenshots/4-operator-profiler.png) |

---

## What is in here

| Path | What |
| --- | --- |
| `pipeline/build_data.py` | Streams GRID feeds + ability supplements → one compact JSON dataset for the UI |
| `pipeline/maps.py` | Map transforms (world → minimap), callout table, minimap image download |
| `pipeline/map_callouts.json` | 300 official callout points across 13 maps (from valorant-api.com) |
| `pipeline/serve.py` | Serves the built app + a locally built full dataset on localhost |
| `scripts/fetch_grid_subset.py` | Optional helper: fetches a subset of the GRID starter repo over HTTPS |
| `web/` | React 19 + TypeScript + Vite front-end (Canvas 2D heatmap, no chart libs) |
| `docs/` | Screenshots, methodology, Devpost text, bonus AI-workflow case study, video script |
| `.idea/` | JetBrains PyCharm run configurations for every step (committed intentionally) |

---

## Run it locally on the full dataset

The GRID data is licensed **only for building this hackathon project** and must never be committed
(see `docs/` and the repo’s `AGENTS.md`). SkyScout never ships it; you point the pipeline at your own
local clone.

```bash
# 1. Get the data next to this repo (never inside it)
git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git ../stl-hackathon-2026-grid-starter

# 2. Python deps (Python 3.10+; on 3.14+ you can drop zstandard and use the stdlib)
python -m venv .venv
.venv/Scripts/activate              # Windows   |   source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt

# 3. Build the analytics dataset (VCT Americas 2025 + Masters Toronto = 130 series)
python pipeline/build_data.py --events "VCT Americas|Masters Toronto" --out ../derived/full-data.json

# 4. Build the web app and serve it against your full dataset
cd web && npm install && npm run build && cd ..
python pipeline/serve.py --data ../derived/full-data.json --port 8765
# open http://127.0.0.1:8765/?data=/data.json
```

Want a different slice? `--events` is a regex over `val/series.csv`:

```bash
python pipeline/build_data.py --events "Game Changers NA" --out ../derived/gc-na.json     # Cloud9 GC
python pipeline/build_data.py --sample --out web/public/demo-data.json                    # hosted demo excerpt
```

The pipeline is parallel (`--workers N`). On this machine the 130-series full build takes ~3–5 minutes
(240,554 ability casts, 6,794 rounds, 1,503 Operator/Odin kills, 2,301 Operator holds).

### Hosted demo vs full build

- The **hosted demo** on GitHub Pages ships `web/public/demo-data.json`, a small excerpt derived from
  **10 Cloud9 VCT Americas 2025 series** (25 games, 19,536 casts) — just enough to click through every
  view. The header shows a *Demo excerpt* badge.
- Run steps 1–4 above for the **full local build** (130 series). The header shows *Full local build*.
  Nothing is uploaded; `pipeline/serve.py` only listens on localhost.

---

## Features

### Utility Placement
- Heatmap + scatter/both overlays on the actual minimap, using the ability supplement’s caster position
  at cast time (interpolated 3D position, 5 Hz).
- Filters: team (opponent or **Cloud9 self-scout**), map, side, utility type
  (Placeable · Recon · Smoke · Flash · Walls & stall · Other), agent, ability, player, round-time window
  (Setup · 0–20s · 20–40s · 40–60s · 60s+).
- Grid-clustered hotspots (44 px cells ≈ 5–6 m, 8-neighbour flood fill) with share, casts, rounds, games,
  matches, main ability/agent — ranked in a table and pinned on the map.
- Auto-generated **Scout notes**: primary/secondary hotspots, timing tell, who casts it, each with
  evidence chips, a confidence label and a concrete counter.
- Ability mix, agent mix and round-timing breakdowns.

### Operator Profiler
- OP/Odin kill map with killer → victim sightlines, coloured by time into the round; filter by team,
  map, side, weapon, holder and round-time window.
- KPI strip: OP kills, rounds with an OP kill, **Operator possession** (round-start inventory from the
  freezetime full-state snapshot) and **average set-up depth** in metres from the team’s spawn centroid.
- Operator holders table (kills, hold rounds, average depth, dominant timing pattern).
- Tempo, holder, depth and economy notes with counters.

### Methodology view
An in-app page that spells out every computation, confidence thresholds, definitions and honest limits.

---

## How the numbers are made (short version)

1. **Stream** each `val/events_<series>_grid.jsonl.zst` feed line by line and **join** each
   `player-used-ability` event by `grid_event_id` to the matching supplement cast.
2. **Map** GRID world coordinates (cm) to minimap pixels with Riot’s map transform from
   valorant-api.com (GRID x/y are swapped relative to it):
   `px = y·xMultiplier + xScalarToAdd`, `py = x·yMultiplier + yScalarToAdd`, ×1024.
3. **Rounds** come from `round-ended-freezetime` full-state snapshots: side assignments, player agents,
   round-start inventories (Operator/Odin possession) and spawn centroids. Round time = seconds after
   freeze time ends.
4. **Hotspots**: filtered casts → 44 px grid → 8-neighbour connected clusters, ranked by share; each is
   named by the nearest official callout (300 callouts across 13 maps).
5. **Depth**: metres from the killing team’s spawn centroid — forward ≥ 45 m, mid 30–45 m, anchor < 30 m.
6. **Evidence & confidence**: every insight lists casts/kills, rounds, games and matches.
   High = ≥ 20 casts, ≥ 10 rounds, ≥ 2 matches; Medium = ≥ 8 casts and ≥ 4 rounds; below that is flagged
   as a *thin sample*.
7. **Hygiene**: only `session_valid = True` games from `meta/games.csv`; rolled-back games
   (`series-!started-game`) are dropped; `gap_exceeded` supplement records use the nearer frame.

Full write-up: [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) and the in-app Methodology tab.

---

## JetBrains tooling

The project is configured for **JetBrains PyCharm**; the `.idea/` folder (run configurations, module
settings) is committed as evidence.

| Run configuration (`.idea/runConfigurations/`) | What it runs |
| --- | --- |
| `Pipeline — Build full dataset` | `python pipeline/build_data.py --events "VCT Americas\|Masters Toronto" --out ../derived/full-data.json` |
| `Pipeline — Build demo excerpt` | `python pipeline/build_data.py --sample --out web/public/demo-data.json` |
| `Serve — Full dataset on localhost` | `python pipeline/serve.py --data ../derived/full-data.json --port 8765` |
| `Web — Vite dev server` | `npm run dev` in `web/` |

See [`docs/JETBRAINS.md`](docs/JETBRAINS.md) for which JetBrains tools were used and what each did, and
[`docs/BONUS_AI_WORKFLOW.md`](docs/BONUS_AI_WORKFLOW.md) for the optional *Best AI-Powered Workflow Story*
case study.

---

## Data, licence and credits

- **Match data:** [Cloud9 × JetBrains Sky’s The Limit 2026 GRID starter](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) —
  proprietary, licensed for hackathon use only. Not redistributed here; `demo-data.json` is a small
  excerpt kept only to demonstrate the project to judges.
- **Map minimaps, callout points and transforms:** [valorant-api.com](https://valorant-api.com) (Riot Games assets,
  fan-project use). VALORANT and Riot Games are trademarks of Riot Games, Inc. This project is not
  endorsed by Riot Games, Cloud9 or JetBrains.
- **Code:** MIT (see [`LICENSE`](LICENSE)).

## The team

Built by **Enendu Godwin** ([@enendugodwin](https://devpost.com/enendugodwin)) for the Cloud9 × JetBrains
*Sky’s The Limit 2026* hackathon, Category 1.
