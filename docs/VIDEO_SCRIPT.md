# SkyScout — 3-minute demo video script

Target: **2:45–2:55**, public on YouTube, 1080p screen recording + voice-over. Record the **full local
build** (`pipeline/serve.py` on `:8765/?data=/data.json`) so the numbers are from the 130-series
dataset — mention the hosted demo if you show it.

| Time | Screen | Voice-over (≈ 140 wpm) |
| --- | --- | --- |
| 0:00–0:10 | SkyScout landing — Utility Placement default (MIBR on Lotus) | “Coaches spend hours scrubbing VOD to find where an opponent puts their trapwires, and where their star Operator sets up. SkyScout answers both from GRID telemetry — in one screen.” |
| 0:10–0:30 | Hover the heatmap; click pin #1 → readout card; show notes | “Here’s MIBR on Lotus, defence. SkyScout reads the ability supplement, maps every cast onto the real minimap and names the nearest callout. B Site is the hot spot — 42% of their placeable utility, 76 casts across 46 rounds and 7 matches. Every claim shows its evidence and a confidence label.” |
| 0:30–0:50 | Toggle Scatter / Both; change utility type to Recon, then Smokes; set round-time to Setup | “Filter by side, utility type, agent, ability, player or round time. Every filter recomputes the heatmap, the ranked hotspots, the ability mix and the auto-generated scout notes — with a counter call for each pattern.” |
| 0:50–1:10 | Clear filters; switch team to **Cloud9** (Self-scout); pick a map; show notes | “Switch the target to Cloud9 and it becomes a self-scout: our own set-up tendencies, to see what opponents can exploit before they do.” |
| 1:10–1:55 | Operator Profiler tab (MIBR on Split default); hover map; click a holder row; set 0–20s | “On the Operator tab: MIBR on Split. Thirty-two Operator kills, a kill in 26% of defensive rounds, and they hold the OP in 45% of round starts. Each ring is a kill, the line is the shot to the victim, coloured by time into the round. aspas on Jett is the main holder — 33-metre average depth from spawn, mid-depth hold. Click a holder to isolate them, or filter to the first 20 seconds to see the peek timing.” |
| 1:55–2:25 | Methodology tab, scroll the 6 cards | “The Methodology tab keeps us honest: GRID feed events joined to the spatial supplement, Riot’s map transform for pixel positions, 44-pixel grid clustering for hotspots, round-time from freeze-time snapshots. Thin samples are flagged, not dressed up — and the GRID data itself is never committed or redistributed.” |
| 2:25–2:50 | Terminal: `index` → `pipeline/build_data.py` log → `serve.py`; VS Code/PyCharm run configs | “Under the hood: a parallel Python pipeline streams 130 VCT Americas and Masters series — 322 games, 240,554 casts — into one compact JSON. PyCharm run configurations drive the pipeline, the local server and the web app. The hosted demo ships a ten-match excerpt so you can click through it.” |
| 2:50–2:58 | Back to the app, click between tabs | “SkyScout — scout every tendency. Open source, MIT. Link below.” |

### Recording checklist
- 1920×1080, browser at 100% zoom, **no bookmarks bar / notifications**. Hide the Windows taskbar.
- Start on the Utility tab with the full-data build already loaded (130 series badge visible).
- One click per idea; don’t scroll randomly. Pause 0.5 s on each insight card after filters change.
- Speak the evidence numbers — that is the differentiator.
- Export ≤ 3:00 on YouTube as **public** (not unlisted), title: `SkyScout — Cloud9 VALORANT scouting from GRID telemetry (demo)`.
- Description: repo link, hosted demo link, hackathon line, data/asset credits.
