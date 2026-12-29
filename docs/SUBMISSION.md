# SkyScout — Devpost submission text

## Title
**SkyScout — Tactical Scouting for Cloud9 VALORANT**

## Elevator pitch (≤ 200 chars)
Turn GRID telemetry into coach-ready VALORANT intel: utility heatmaps named by callout and Operator profiles with evidence for every claim.

## Track / category
Category 1 (VAL/GC): **VALORANT Tactical Scouting, Utility Placement & Operator Profiler**

---

## Inspiration

A VALORANT coach’s week is full of VOD scrubbing. *Where does this team put their Cypher trips on
Lotus? Who buys the Operator, and do they peek early or hold deep?* The answers live in the GRID
match feeds — but as gigabytes of compressed events, not as something a coach can read in ten seconds
before a match.

We wanted to turn that raw telemetry into the two questions in the brief: **utility placement** and the
**Operator profiler** — on the real minimap, with the exact callout name, a clear share, the round
denominator, and the sample size behind it. Every finding gets a confidence label and a counter call,
so a coach can act on it (or dismiss it when the sample is thin) in one glance.

## What it does

### Utility Placement
- **Heatmap + scatter** of ability casts on the actual VALORANT minimap, using the caster’s interpolated
  position at the moment of the cast from the GRID ability supplement.
- Filters for **team** (any opponent, or **Cloud9 / Cloud9 GC self-scout**), **map**, **side**
  (Defence / Attack / Both), **utility type** (Placeable, Recon, Smoke, Flash, Walls & stall, Other),
  **agent**, **ability**, **player** and **round-time window** (Setup, 0–20s, 20–40s, 40–60s, 60s+).
- **Ranked hotspots** from grid-based clustering, each named by the nearest official map callout
  (“B Site”, “C Main”, “A Main”) with share, casts, rounds, games, matches and the main ability/agent.
- **Auto-generated Scout notes** written like a coach’s brief, e.g.
  *“42% of MIBR’s placeable utility on Lotus (defence) lands at B Site — mostly Razorvine on Vyse”
  (76 of 181 casts · 46 rounds · 7 games · 7 matches · High confidence)* — plus a concrete **Counter**
  line (pre-clear with recon/flash, steer the execute, etc.).
- Ability mix, who-casts-it (agents/players) and round-timing breakdowns.

### Operator Profiler
- **Kill map** with killer→victim **sightlines**, coloured by time into the round (0–20 / 20–40 / 40–60 / 60s+).
- KPIs: OP/Odin kills, rounds with an OP kill, **Operator possession** (round-start inventory from the
  end-of-freezetime full-state snapshot) and **average set-up depth** in metres from the team’s spawn
  centroid.
- **Holder table**: who holds it, which agent, kills, hold rounds, average depth, dominant timing pattern.
- Notes for **tempo** (early-peek vs mid/late-round), **main holder**, **set-up depth**
  (forward / mid / anchor) and **economy tell** (how often they buy/hold the OP) — each with evidence,
  confidence and a counter.

### Methodology
An in-app tab that explains every computation, the confidence thresholds and the honest limits.

---

## How we built it

**Data pipeline — Python 3.12 (`pipeline/build_data.py`)**
- Streams each GRID `events_<series>_grid.jsonl.zst` feed with `zstandard` (no full decompression to disk).
- Joins every `player-used-ability` event by `grid_event_id` to the ability supplement and takes the
  interpolated caster position; follows the supplement’s quality rules (`gap_exceeded` → nearer frame;
  1 Hz VCT Americas 2025 handled automatically).
- Converts GRID world coordinates to minimap pixels with Riot’s map transform from valorant-api.com
  (`px = y·xMultiplier + xScalarToAdd`, `py = x·yMultiplier + yScalarToAdd` — GRID x/y are swapped
  relative to the transform; validating all 300 callouts land inside the 1024 px minimap).
- Parses `round-ended-freezetime` full-state snapshots for per-round sides, player→agent maps,
  round-start inventories (Operator/Odin possession) and **spawn centroids**; round time is measured
  from the end of freeze time.
- Tracks kills through `player-killed-player` weapon deltas (`operator`, `odin`) with killer/victim
  positions; drops rolled-back games (`series-!started-game`) and non-valid sessions.
- Parallel `ProcessPoolExecutor` workers; the 130-series full build (322 games, 6,794 rounds,
  **240,554 casts**, 1,503 OP/Odin kills, 2,301 holds) finishes in ~3–5 minutes and writes one 35 MB JSON.

**Web app — React 19 + TypeScript + Vite (`web/`)**
- No chart libraries: a Canvas 2D renderer draws the minimap, a separable-Gaussian density heatmap
  (128² grid, custom colour ramp), scatter overlays, sightlines and kill markers.
- Deterministic, client-side analytics: filtering, hotspot clustering (44 px grid, 8-neighbour flood
  fill), evidence denominators from the round index, and template-free insight generation that only
  states what the numbers support.
- Custom dark “scouting room” design system (Inter + JetBrains Mono, electric blue accents), responsive
  down to mobile widths, keyboard-accessible controls with `aria-pressed`/focus states.
- `pipeline/serve.py` serves the built app against a **full local dataset** on localhost; the hosted
  demo on GitHub Pages ships a 10-series excerpt so judges can click through with no setup.

**JetBrains tooling**
- Configured for **JetBrains PyCharm Community 2025.3** (installed for this build); `.idea/` with run
  configurations for the pipeline, the local server and the web dev server is committed (see `docs/JETBRAINS.md`).
- An AI coding assistant was used for generation and review; the bonus workflow story is in
  `docs/BONUS_AI_WORKFLOW.md`.

---

## Challenges we ran into

- **World → minimap coordinates.** GRID positions are in centimetres and use x/y swapped relative to
  valorant-api’s transform. Applying the transform directly threw points into the bottom-right corner
  of the map; swapping the axes and checking all 300 callouts against the 1024 px minimap confirmed the
  right mapping.
- **Abilities *that* happened vs *where*.** GRID only records that an ability was used. The supplement’s
  interpolated position is the truthful placement signal — but it is the caster’s position, not the
  landing location. We label it that way everywhere instead of pretending to reconstruct line-ups.
- **Round context.** The feed has no “current round” on every event: freezetime segment IDs reset each
  round (`freezetime-1`), and round numbers must be read from the round actor. Sides swap at halftime,
  so attacker/defender is taken from each round’s snapshot, not the game-level state.
- **Operator possession is not a kill.** Kills alone miss the economy question, so we read round-start
  inventories from the freezetime snapshot for possession and use kills for positioning — and state in
  the methodology that this is a buy/hold proxy.
- **Noisy small samples.** One map + one side + one agent can be a handful of rounds. Every insight
  shows its denominators and a confidence badge; thin samples are labelled, never hidden.
- **Performance.** Parsing 130 compressed feeds with ~15–100 MB uncompressed each is heavy; streaming,
  skipping full-state snapshots we don’t need, and multiprocessing brought the full build to ~3–5 min.

---

## Accomplishments we’re proud of

- A coach can answer “where do they trap / where do they OP?” in **two clicks**, with callout names,
  percentages, rounds, games, matches and a counter call.
- **Every number is traceable** to the GRID fields: ability supplement join, round snapshot, weapon
  delta or inventory. No fabricated precision: thin samples wear a badge.
- Covers **130 VCT Americas 2025 + Masters Toronto series** (322 games, 6,794 rounds, 240,554 casts,
  13 maps, 300 callouts) and includes **Cloud9 self-scout** by switching the team.
- Works on a **10-series excerpt** hosted on GitHub Pages and on the **full local clone** through
  `?data=/data.json` — without ever committing or redistributing the GRID data.
- A polished, responsive, dependency-light analyst interface — heatmap, scatter, ranked hotspots,
  evidence-rich scout notes, Operator sightlines, holder table, methodology page.

## What we learned

- In esports scouting, **evidence is the product**. A percentage without its round denominator is a
  rumour; showing `n casts · rounds · games · matches` and a confidence badge changes the conversation.
- **Coordinates are a contract.** Getting one axis swap wrong looks plausible on a scatter plot and is
  totally wrong; validating against official callouts caught it.
- **Position is not landing.** Be explicit about what a data source actually measures — coaches trust
  honesty more than a fake line-up.
- Coach-friendly wording matters: “B Site”, “Setup heavy”, “Forward / aggressive angle” reads faster
  than a coordinate grid.

## What’s next

- **Anti-strat generator**: recommend specific clears/line-ups for the top hotspot per map using site
  geometry and Cloud9’s own agent pool, and score suggested counters.
- **Landing-location inference** for placeable utility (trajectory + map geometry) with an explicit
  uncertainty band, clearly separated from measured cast positions.
- **Trend mode**: compare a team’s setup across patches/events and flag changes over time.
- **Full corpus** including Game Changers NA/EMEA/LATAM/BR (Cloud9 GC) and League of Legends macro/draft
  tooling on the same pipeline.
- Shareable scouting reports (PDF/PNG) and multi-team comparison boards for the analyst room.

---

## Built with

`python` · `zstandard` · `react` · `typescript` · `vite` · `canvas-2d` · `pycharm` · `grid-data` ·
`valorant-api` · `html5` · `css`

## Links

- **Live demo (hosted excerpt):** https://skyscout-three.vercel.app/ · mirror https://enendugodwin.github.io/skyscout/
- **Demo video (YouTube, 2:43):** https://youtu.be/1QBdxZOIjD4
- **Source code (MIT):** https://github.com/Enendugodwin/skyscout
- **Methodology:** `docs/METHODOLOGY.md` + in-app Methodology tab
- **JetBrains tooling:** `docs/JETBRAINS.md`
- **Bonus — Best AI-Powered Workflow Story:** `docs/BONUS_AI_WORKFLOW.md`
- **Data:** GRID Sky’s The Limit 2026 starter (not redistributed); map assets/callouts from valorant-api.com

## How to try it

- **Hosted:** open the live demo → **Utility Placement** tab (default: MIBR on Lotus, placeable defence).
  Click pin #1, toggle *Scatter/Both*, switch team to **Cloud9** for self-scout, then open **Operator
  Profiler** (default: MIBR on Split — aspas on Jett) and click a holder row or a time bucket.
- **Full data locally:** follow the README — clone the GRID starter repo next to the project, run
  `python pipeline/build_data.py --events "VCT Americas|Masters Toronto" --out ../derived/full-data.json`
  then `python pipeline/serve.py --data ../derived/full-data.json --port 8765` and open
  `http://127.0.0.1:8765/?data=/data.json`.
