# SkyScout — Methodology

This document describes exactly what SkyScout computes from the GRID data, how each number is
produced, and its limits. The same content is summarised in the in-app **Methodology** tab.

## 1. Data scope (full local build)

| Quantity | Value |
| --- | --- |
| Series | 130 (VCT Americas 2025 Kickoff / Stage 1 / Stage 2 + VALORANT Masters Toronto) |
| Games (maps) | 322 |
| Rounds | 6,794 |
| Ability casts (joined to supplement) | 240,554 |
| Operator / Odin kills | 1,503 (Operator 1,206 · Odin 297) |
| Round-start Operator/Odin holds | 2,301 |
| Dates | 2025-01-16 → 2025-08-31 |
| Maps | 13 in map table; 11 seen in this slice |

The **hosted demo** ships a 10-series Cloud9 excerpt (25 games, 533 rounds, 19,536 casts) so the app
is clickable without redistributing the GRID data. Only series listed in `meta/games.csv` with
`session_valid = True` are counted; rolled-back games (`series-!started-game`) are dropped.

## 2. Pipeline (`pipeline/build_data.py`)

1. **Read index** — `val/series.csv` selects series (default `--events "VCT Americas|Masters Toronto"`).
2. **Load supplement** — for every line in `val-ability-supplements/<series>.jsonl.zst` with
   `in_grid = true` and a non-null ability, keep `grid_event_id → (ability, x, y)`.
   Position choice follows the supplement’s quality rules:
   - `ok` / `missing_after` / `missing_before`: use `interpolated.position`;
   - `gap_exceeded`: do **not** use the interpolated value; use whichever of `frame_before` /
     `frame_after` has the smaller `|offset_ms|`;
   - no position available → cast is skipped.
3. **Stream feed** — one line = one GRID envelope. Per event:
   - full-state snapshots (`includesFullState`) update game→map, team names, player→agent;
   - `series-started-game` sets the current game; `series-!started-game` marks it rolled back;
   - `game-started-round` / `round-started-freezetime` track the round number (from the **round**
     actor/target, not the per-round `freezetime-1` segment id);
   - `round-ended-freezetime` records the **action start** timestamp and reads the full-state snapshot:
     each team’s side for that round, each player’s character, position (spawn area) and round-start
     inventory (items with id `operator` / `odin`);
   - `team-won-round` gives the round winner;
   - `player-used-ability` joins by `event.id` to the supplement → cast record with current game,
     round, side, team, player, agent, ability, raw position;
   - `player-killed-player` reads the weapon delta (`actor.stateDelta.game.weaponKills`); kills whose
     weapon is `operator` or `odin` record killer/victim positions, sides, agents and round.
4. **Finalise** — round time = event timestamp − action start of that round (negative values are
   pre-round **Setup** casts). Coordinates are transformed to minimap pixels (§3).
5. **Merge** — games metadata (date, event, map, patch, teams, scores, winner) comes from
   `meta/games.csv`; team names are made canonical with `meta/teams.csv` (feed names like `MIBR (1)`
   are used only as fallback).

Workers run in `ProcessPoolExecutor`; the 130-series full build takes ~3–5 minutes on a desktop CPU.

## 3. Coordinates on the minimap

GRID positions are centimetres in the map’s game-space `(x, y, z)`. Riot’s map transform (published via
valorant-api.com) expects the axes swapped relative to GRID:

```
px = y · xMultiplier + xScalarToAdd      # 0..1 across the 1024 px minimap
py = x · yMultiplier + yScalarToAdd      # 0..1 down the minimap
pixel = round(value · 1024)
```

Validation:
- All **300 callouts** across the 13 maps land inside 1024×1024 using this formula.
- 240,548 of 240,554 casts (99.997%) fall inside the minimap; the 6 outliers are spawn-area casts.
- Early check on Fracture: the direct (un-swapped) transform pushed points off-map into the corner.

Callout names come from valorant-api.com’s map metadata (`regionName` + `superRegionName`), stored in
`pipeline/map_callouts.json`. A hotspot or kill is named by the **nearest callout** to its centroid
(distance > 260 px → “off-callout area”). Display: `A Main`, `B Site`, `Mid Top`, `Attacker Spawn`, etc.

## 4. Utility Placement

- **Filtered casts**: team, map, side (or both), utility role, agent, ability, player, round-time window.
   - Role taxonomy (`web/src/abilities.ts`): **Placeable** = `trapwire, cyber-cage, alarmbot, turret,
     trademark, sonic-sensor, razorvine` (the brief’s Sentinel-style utility: Cypher, Killjoy, Chamber,
     Deadlock, Vyse); **Recon** = `recon-bolt, owl-drone, spycam, haunt, prowler, stealth-drone,
     trailblazer, guided-salvo`; **Smoke**, **Flash**, **Walls & stall**, **Other** cover the rest.
   - Round-time buckets: `Setup` (rt < 0 s, i.e. before freeze time ends), `0–20`, `20–40`, `40–60`, `60+`.
- **Heatmap**: casts are accumulated on a 128×128 grid over the 1024 px minimap, blurred with a
  separable Gaussian (σ ≈ 2 cells ≈ 2 m) and rendered with a cyan → blue → yellow → orange → red ramp
  on a canvas (`screen` blend over the dimmed minimap). Scatter mode draws each cast as a dot coloured
  by ability.
- **Hotspots**: casts are binned into **44 px cells (≈ 5–6 m)** and connected by 8-neighbour flood fill.
  Each cluster (≥ 2 casts, or ≥ 1 when the slice has ≤ 4 casts) reports:
  centroid, share of filtered casts, distinct rounds (`game:round`), games, matches (series), players,
  agents, abilities, and the nearest callout to the centroid. Top 6 clusters are ranked by size.
- **Round denominator**: rounds where the selected team played that map on that side, from the round
  table (`attackerTeam` / `defenderTeam` per round). “75/115 rounds” means casts occurred in 75 of 115
  defensive rounds.

## 5. Operator Profiler

- **Kill**: `player-killed-player` where the actor’s weapon-kill delta is `operator` or `odin`.
  Kill position = killer `state.game.position`, victim position = target `state.game.position`,
  mapped to the minimap; the line between them is a sightline. `rt` gives the time bucket.
- **Possession**: a round counts as holding an OP/Odin if any player of the team has an inventory item
  `operator` or `odin` in the round’s `round-ended-freezetime` snapshot. It is a round-start buy/hold
  proxy (mid-round pickups/drops are not tracked).
- **Set-up depth**: for each kill, Euclidean distance (metres) between the kill position and the
  killing team’s **spawn centroid** for that round (mean of the five player positions at the end of
  freeze time). Scale: `1 px = 1 / (|xMultiplier| · 100 · 1024)` metres (≈ 0.12–0.16 m/px).
  Classes: **Forward / aggressive angle** ≥ 45 m, **Mid-depth hold** 30–45 m, **Anchor** < 30 m.
  These thresholds sit around the 25th percentile (26 m) and median-to-upper (38–45 m) of defender OP
  kill depths across the full build.
- **Side split** is computed over the team/map/weapon/holder/time slice ignoring the side filter, so the
  defence-vs-attack ratio stays informative even when you filter to defence.
- **Holder table**: per player — OP kills, rounds holding the OP, average depth (kills with a spawn
  centroid), dominant time bucket, agents. Click a row to filter to that player.

## 6. Evidence & confidence

Every insight shows its evidence chips:

- utility: casts involved, distinct rounds, games, matches;
- operator: kills, rounds with a kill (and % of side rounds), games, matches.

Confidence thresholds (both views):

| Label | Requirement |
| --- | --- |
| **High** | casts/kills ≥ 20, rounds ≥ 10, matches ≥ 2 |
| **Medium** | casts/kills ≥ 8, rounds ≥ 4 |
| **Thin sample** | anything smaller — explicitly flagged in the notes |

The insight text is template-based from the computed numbers; it never asserts a tendency that the
filtered data does not show, and it shows “0% / —” instead of inventing values.

## 7. Known limits

- **Caster position, not landing position.** We do not reconstruct where a trapwire or smoke lands;
  the supplement measures where the caster stood. Treat hotspots as *where the utility is played from*.
- **Low-rate movement.** VCT Americas 2025 samples movement at 1 Hz (others 5 Hz); the supplement’s
  quality flags handle this, but positions are less precise in those series.
- **Proxy possession.** Round-start inventory ≠ full economy reconstruction.
- **Small slices.** One map/side/agent can be a handful of rounds; use the confidence label.
- **Patch context.** Data spans 2025 patches (10.x); map/agent balance changes over time are not
  modelled. The event and date range are shown in the header/methodology.
- **No live data.** SkyScout reads historical feeds only; it never contacts game servers.
