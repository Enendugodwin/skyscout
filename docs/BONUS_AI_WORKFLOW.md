# Bonus — Best AI-Powered Workflow Story

**SkyScout: from 975 MB of GRID feeds to a coach-ready scouting console in one build session**
*How an AI coding assistant + JetBrains PyCharm turned an unfamiliar telemetry format into a working
Category 1 tool.*

## The challenge

The GRID VALORANT starter is ~1 GB of zstd-compressed JSON-Lines feeds, an ability supplement with
interpolated 3D cast positions, and CSV metadata — with a data contract that is easy to get subtly
wrong (partial `seriesState` merges, rolled-back games, per-round freezetime segments that all share
`id: freezetime-1`, 1 Hz movement in VCT Americas 2025, ability *casts* not ability *landings*).
On top of that we had to build a full analytics UI, host a demo without redistributing licensed data,
and ship a defensible methodology.

## The workflow

1. **Schema discovery by conversation, not by reading 200 MB.** The assistant streamed one feed and one
   supplement and printed trimmed, field-level samples (event types, `seriesState` shapes, weapon-kill
   deltas, inventory items). It then wrote the pipeline incrementally and checked every assumption
   against the data: e.g. which event carries the round number, where kill weapons live
   (`stateDelta.game.weaponKills`), and that round-start OPs show up in the freezetime inventory.
2. **Fast feedback loops caught real bugs.**
   - First round-time output was thousands of seconds negative — the assistant spotted that
     `freezetime-1` resets every round, fixed the round-number extraction, and verified the median
     first-kill time dropped to a sane ~47 s.
   - The first map overlay put every Fracture cast in the bottom-right corner of the minimap. The
     assistant generated quick PIL overlays from the raw points, compared them against the official
     minimap, found GRID x/y are swapped relative to valorant-api's transform, and validated the fix
     against **all 300 callouts** (100% inside the minimap) and 240,554 casts (99.997% in bounds).
3. **Generate, inspect, refine the UI in the real browser.** The assistant wrote the React/TypeScript
   dashboard (Canvas 2D heatmap, hotspot pins, sightlines, insight cards) and drove it through a real
   headless browser — screenshots, DOM assertions, console capture — iterating on layout, contrast,
   default slices and wording (e.g. picking a rich opening slice automatically instead of the first
   team in the list).
4. **Evidence-first content.** Insight copy was written as templates bound strictly to computed
   evidence chips and confidence thresholds — the AI never writes a number the pipeline did not
   compute. Thin samples are labelled, not smoothed over.
5. **PyCharm as the control room.** JetBrains PyCharm Community opens the repo with shared run
   configurations for each step (build full dataset, build demo excerpt, serve localhost, web dev /
   production build) and the project `.venv`, so the human can re-run or inspect any stage without
   remembering CLI flags. `.idea/` is committed.

## What AI + JetBrains accelerated

| Without assistance | With the workflow |
| --- | --- |
| Days reading the GRID contract and probing schemas by hand | Field-level schema understood in the first minutes |
| Coordinate-transform debugging by trial and error | Bug found in one overlay image, proven against 300 callouts |
| Hand-writing chart code and layout CSS | Canvas heatmap + full responsive UI generated and iterated from screenshots |
| Manual “is this sample big enough?” judgement | Confidence thresholds + evidence chips generated for every insight |

## What stayed human / deliberate

- Choosing what *not* to claim: cast position ≠ landing location; possession = round-start inventory
  proxy; 1 Hz series are less precise. These limits are printed in the app’s Methodology tab.
- The scouting definitions (what is “placeable”, what counts as forward depth, the 44 px hotspot
  grid, confidence cut-offs) and the product taste — evidence first, counter call for every pattern.
- Data licence hygiene: no GRID files committed; the hosted demo uses a 10-series excerpt; the full
  build runs locally against the user's clone.

**Result:** one parallel Python pipeline, a dependency-light React/Canvas app, a hosted 10-series
demo, a full local 130-series build (322 games · 6,794 rounds · 240,554 casts), and a methodology a
coach can audit — delivered in the time it usually takes to read the data documentation.
