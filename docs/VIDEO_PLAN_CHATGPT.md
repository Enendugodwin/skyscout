# SkyScout demo video — production plan (from ChatGPT review thread)

Target **2:50**, 1920×1080, 30 fps, narrated (~140 wpm). Creative direction: a VALORANT broadcast + serious
engineering product demo. Tell the story of a coach scouting an opponent, not a feature tour.

## Storyboard (7 scenes)

| # | Time | On screen / clicks | Voice-over |
| --- | --- | --- | --- |
| 1 | 0:00–0:12 | Dark charcoal + SkyScout logo/coral accent → intro card: `SKYSCOUT`, `CLOUD VALORANT SCOUTING CONSOLE`, `CLOUD9 × JETBRAINS — SKY'S THE LIMIT 2026`. Transition into Utility Placement. | "Competitive VALORANT is won through preparation, information and execution. But understanding an opponent's tendencies across multiple matches takes time. SkyScout turns match telemetry into actionable tactical intelligence, helping coaches scout smarter and prepare better." |
| 2 | 0:12–0:48 | Utility Placement (already active): MIBR (1) on Lotus, defence default. Show ACTIVE SCOPE chips. Let the tactical briefing hero settle; move slowly over headline + evidence chips. Do not change filters. | "Let's start with MIBR on Lotus. SkyScout analyses their observed utility placements and immediately surfaces the most important defensive pattern. B Site is the hot spot. Forty-two percent of their placeable utility casts land here: seventy-six casts across forty-six rounds, seven games and seven matches. This is not just a heatmap. It's a tactical finding supported by evidence, with an explicit confidence assessment." (numbers: 42%, 76 of 181 casts, 46 rounds, 7 games, 7 matches) |
| 3 | 0:48–1:22 | Move to the placement heatmap. Click `VIEW ON MAP` (or its scroll). Hover hotspot 1 → show readout; click hotspot 1 to lock; briefly hover hotspot 2. Make hover and click visibly distinct; move cursor slowly. | "The map shows exactly where these patterns occur. Each numbered pin represents a hotspot, and the density reveals where utility consistently concentrates. Selecting a hotspot brings its supporting evidence into view. Coaches can explore individual patterns rather than relying on a single aggregate statistic. The map is interactive, with both mouse and keyboard navigation supported." |
| 4 | 1:22–1:48 | Show Scout Notes: secondary pattern (C Main), timing tell (Set-up heavy), agent distribution/portraits. Finish on the Coach's Counter briefing. | "SkyScout goes beyond location. It identifies secondary clusters, reveals when utility is deployed, and shows which agents drive the setup. Here, the evidence points to a setup-heavy defensive approach, with most utility placed before the round begins. The coaching recommendation is straightforward: pre-clear B with recon or flash, or redirect the execute to the opposite side." |
| 5 | 1:48–2:23 | Click **Operator Profiler** → MIBR on Split. Let the Operator Briefing hero appear. Show KPI strip (Operator kills 32, rounds with an OP kill 26%, Operator possession 45%, average set-up depth 33 m). Move down to the kill map; highlight one killer→victim sightline. Show holder table + agent portraits (aspas Jett etc.). | "SkyScout also profiles Operator behaviour. Switching to MIBR on Split reveals a different dimension of opponent scouting. The KPI strip summarises Operator kills, rounds involving Operator kills, possession and average setup depth. The kill map visualises recorded killer-to-victim positions, with sightlines organised by time bucket. The holder table then identifies the players behind the activity. Coaches can use this information to understand Operator tendencies and prepare their approach." |
| 6 | 2:23–2:40 | Click **Methodology**. Show dataset coverage (130 series, 322 games, 6,794 rounds, 240,554 casts), confidence criteria, raw observation vs generated recommendation, Operator sightline definition. | "Every insight is grounded in recorded observations. Confidence is sample-based, not simply percentage-based. SkyScout separates measured telemetry from generated interpretations and recommendations. Operator sightlines represent recorded kill-event positions, not assumed pre-aim angles. This makes the analysis more transparent and easier to evaluate." |
| 7 | 2:40–2:50 | Fade to logo/outro card: `SKYSCOUT` / `SCOUT SMARTER. DRAFT SHARPER.` / `CLOUD9 × JETBRAINS · SKY'S THE LIMIT 2026` / `VALORANT TACTICAL SCOUTING` / `UTILITY PLACEMENT · OPERATOR PROFILING · TACTICAL INTELLIGENCE`. 2 s clean hold. | "SkyScout. Scout smarter. Draft sharper. Turning match telemetry into a competitive advantage." |

## Recording checklist

- Headless Chromium, **1920×1080**, deviceScaleFactor 1, 30 fps, browser zoom 100%, hide scrollbars.
- Record the **actual running app** (local full build `http://127.0.0.1:8765/?data=/data.json` shows the
  Full local build chip; GitHub Pages is the 10-series excerpt). No fake screenshots/animations.
- Visible recording-only cursor (small coral highlight) driven by Playwright mouse events; smooth moves;
  pause 500–800 ms before clicks; keep cursor off important text while narrating.
- Wait for render after each tab/filter change; hover state before locked selection.
- Overlay system: small uppercase coral scene title, white subtitles, bottom-centred captions on a
  semi-transparent charcoal bar (white, ~38–42 px, max 2 lines, bottom margin 75–90 px); transitions
  250–400 ms; intro/outro dark charcoal + coral.
- Avoid: excessive zooming, fast scrolling, devtools, bookmarks/personal tabs, loading spinners, network
  errors, cursor wandering, overpowering music, fake claims/statistics.

## Technical steps

1. **Narration** — 7 TTS clips, one consistent voice (Microsoft Hazel Desktop, ~1.05 rate), sentence by
   sentence for exact caption timing → `audio/scene-01..07.wav` + `timing.json` (48 kHz).
2. **Preflight** — load the app, confirm `document.fonts.ready`, header chip "FULL LOCAL BUILD", briefing
   headline rendered, no console errors.
3. **Record** — Playwright per scene: deterministic clicks/selects (`getByText('Operator Profiler')`, tab
   buttons, hotspot pin button, holder row, team `<select>`), record video at 1080p; reload URL per scene
   for deterministic state; hold final state.
4. **Synchronise** — align each TTS clip with its scene; keep natural hold rather than slowing voice.
5. **Assemble** — normalise clips (`scale=1920:1080,fps=30,format=yuv420p`, libx264 crf 18), concat,
   burned-in ASS captions + titles, intro/outro cards, audio mix → `output/SkyScout_demo.mp4`.
6. **Validate** — ffprobe (duration 150–179 s, 1920×1080, 30 fps, h264 + AAC), extract 5 contact-sheet
   frames; no black frames, readable captions, UI visible, no error/loading state.

## YouTube

- Public (not unlisted), ≤ 3:00. Title: `SkyScout — Cloud9 VALORANT tactical scouting from GRID telemetry (demo)`.
- Description + tags: see `docs/YOUTUBE_DESCRIPTION.md`.
- Pre-submit: duration, visibility, audio levels, captions legible, no private info, link works,
  then fill the Devpost video URL (project + hackathon) and submit.
