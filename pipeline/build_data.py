#!/usr/bin/env python3
"""SkyScout data pipeline.

Streams the VALORANT GRID feeds (+ ability supplements) of a local clone of the
Sky's The Limit 2026 starter data and writes one compact JSON dataset that the
SkyScout web app loads. The GRID data files themselves are never copied or
modified - only aggregates and coordinates needed for scouting are derived, and
the output must stay out of git (see .gitignore and the data licence).

Usage:
    python pipeline/build_data.py --data-dir ../stl-hackathon-2026-grid-starter \
        --events "VCT Americas|Masters Toronto" --out ../derived/full-data.json
    python pipeline/build_data.py --sample --out web/public/demo-data.json
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import csv
import io
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from maps import MAPS, map_table, transform

try:
    import zstandard
except ImportError:  # Python 3.14+
    zstandard = None
    from compression import zstd as _zstd  # type: ignore

ROOT = Path(__file__).resolve().parent.parent

# Ten Cloud9 VCT Americas 2025 series used for the small hosted demo excerpt
# (Cloud9 against six different opponents). The hosted app is clickable without
# redistributing the dataset; the full local build covers all 130 series.
SAMPLE_SERIES = [
    "2748746",  # NRG vs Cloud9            - Kickoff 2025
    "2748750",  # Cloud9 vs G2 Esports     - Kickoff 2025
    "2748754",  # Cloud9 vs MIBR           - Kickoff 2025
    "2775953",  # Cloud9 vs NRG            - Stage 1 2025
    "2775964",  # Cloud9 vs Leviatán       - Stage 1 2025
    "2775970",  # Cloud9 vs MIBR           - Stage 1 2025
    "2775977",  # G2 Esports vs Cloud9     - Stage 1 2025
    "2775984",  # Sentinels vs Cloud9      - Stage 1 Playoffs 2025
    "2819690",  # Sentinels vs Cloud9      - Stage 2 2025
    "2843062",  # Cloud9 vs Sentinels      - Stage 2 Playoffs 2025
]

WEAPONS = ("operator", "odin")


def parse_ts(s: str) -> int:
    # 2025-01-18T00:01:25.252Z
    return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp() * 1000)


def cast_position(d: dict) -> dict | None:
    """Best position for a supplement cast, following the supplement quality rules."""
    q = d.get("quality")
    if q == "gap_exceeded":
        frames = [f for f in (d.get("frame_before"), d.get("frame_after")) if f]
        if not frames:
            return None
        return min(frames, key=lambda f: abs(f.get("offset_ms", 1e9))).get("position")
    it = d.get("interpolated")
    if it and it.get("position"):
        return it["position"]
    return None


def open_lines(path: Path):
    if zstandard is not None:
        return zstandard.open(str(path), "rt", encoding="utf-8")
    return _zstd.open(str(path), "rt", encoding="utf-8")


def process_series(job: tuple[dict, str]) -> dict:
    row, data_dir = job
    ddir = Path(data_dir)
    sid = row["series_id"]
    feed_path = ddir / row["file"]
    supp_rel = (row.get("ability_supplement") or "").strip()

    # 1. Supplement: grid_event_id -> (ability, grid x, grid y)
    supp: dict[str, tuple[str, float, float]] = {}
    if supp_rel:
        sp = ddir / supp_rel
        if sp.exists():
            with open_lines(sp) as f:
                for line in f:
                    d = json.loads(line)
                    if not d.get("in_grid") or not d.get("ability"):
                        continue
                    pos = cast_position(d)
                    if not pos:
                        continue
                    supp[d["grid_event_id"]] = (d["ability"], float(pos["x"]), float(pos["y"]))

    games_meta: dict[str, dict] = {}
    game_team_names: dict[str, dict] = {}
    players: dict[str, str] = {}
    player_agent: dict[tuple[str, str], str] = {}
    player_team: dict[tuple[str, str], str] = {}
    rounds: dict[tuple[str, int], dict] = {}
    casts_raw: list[dict] = []
    kills_raw: list[dict] = []
    holds: list[dict] = []

    cur_game: str | None = None
    cur_round = 0
    rolled: set[str] = set()
    has_feed = feed_path.exists()
    if not has_feed:
        return {"series_id": sid, "error": "feed missing", "casts": [], "kills": [], "holds": [],
                "rounds": [], "games": {}, "players": {}, "teams": {}}

    with open_lines(feed_path) as f:
        for line in f:
            env = json.loads(line)
            ts = parse_ts(env["occurredAt"])
            for e in env["events"]:
                t = e["type"]
                if t == "series-!started-game":
                    tg = e.get("target") or {}
                    gid = tg.get("id")
                    if gid:
                        rolled.add(gid)
                        games_meta.pop(gid, None)
                        if cur_game == gid:
                            cur_game = None
                    continue

                if e.get("includesFullState") and e.get("seriesState"):
                    ss = e["seriesState"]
                    for g in ss.get("games") or []:
                        gid = g.get("id")
                        if not gid:
                            continue
                        gm = games_meta.setdefault(gid, {})
                        mp = (g.get("map") or {}).get("name")
                        if mp:
                            gm["map"] = mp
                        for tm in g.get("teams") or []:
                            tid = tm.get("id")
                            if tid and tm.get("name"):
                                game_team_names.setdefault(gid, {})[tid] = tm.get("name")
                            for p in tm.get("players") or []:
                                pid = p.get("id")
                                if not pid:
                                    continue
                                if p.get("name"):
                                    players[pid] = p["name"]
                                ch = (p.get("character") or {}).get("name")
                                if ch:
                                    player_agent[(gid, pid)] = ch
                                if tid:
                                    player_team[(gid, pid)] = tid

                if t == "series-started-game":
                    cur_game = (e.get("target") or {}).get("id")
                    cur_round = 0
                    continue

                if t in ("game-started-round", "round-started-freezetime"):
                    a = e.get("actor") or {}
                    tg = e.get("target") or {}
                    if a.get("type") == "game" and a.get("id"):
                        cur_game = a.get("id")
                    rn = None
                    if tg.get("type") == "round":
                        rn = (tg.get("state") or {}).get("sequenceNumber")
                    if not rn and a.get("type") == "round":
                        rn = (a.get("state") or {}).get("sequenceNumber")
                        if not rn:
                            m = re.search(r"(\d+)$", a.get("id") or "")
                            rn = int(m.group(1)) if m else None
                    if rn:
                        cur_round = int(rn)
                    continue

                if t == "round-ended-freezetime":
                    a = e.get("actor") or {}
                    rn = (a.get("state") or {}).get("sequenceNumber")
                    if not rn:
                        m = re.search(r"(\d+)$", a.get("id") or "")
                        rn = int(m.group(1)) if m else cur_round
                    rn = int(rn)
                    cur_round = rn
                    gid = cur_game
                    if gid:
                        r = rounds.setdefault((gid, rn), {"g": gid, "n": rn, "a": None, "d": None, "w": None})
                        r["act"] = ts
                        ss = e.get("seriesState")
                        if ss:
                            pos_acc: dict[str, list[float]] = {}
                            for g in ss.get("games") or []:
                                if g.get("id") != gid:
                                    continue
                                for tm in g.get("teams") or []:
                                    tid = tm.get("id")
                                    side = tm.get("side")
                                    if side == "attacker":
                                        r["a"] = tid
                                    elif side == "defender":
                                        r["d"] = tid
                                    for p in tm.get("players") or []:
                                        pid = p.get("id")
                                        ch = (p.get("character") or {}).get("name")
                                        if ch:
                                            player_agent[(gid, pid)] = ch
                                        pos = p.get("position") or {}
                                        if side in ("attacker", "defender") and "x" in pos and "y" in pos:
                                            acc = pos_acc.setdefault(side, [0.0, 0.0, 0])
                                            acc[0] += float(pos["x"])
                                            acc[1] += float(pos["y"])
                                            acc[2] += 1
                                        inv = ((p.get("inventory") or {}).get("items") or [])
                                        for it in inv:
                                            iid = (it.get("id") or "").lower()
                                            if iid in WEAPONS:
                                                holds.append({
                                                    "g": gid, "r": rn, "t": tid, "p": pid,
                                                    "a": ch or player_agent.get((gid, pid), "?"),
                                                    "s": (side or "")[:1], "w": iid,
                                                })
                            if pos_acc:
                                r["sp_raw"] = {}
                                for k, acc in pos_acc.items():
                                    if acc[2] > 0:
                                        r["sp_raw"]["a" if k == "attacker" else "d"] = [acc[0] / acc[2], acc[1] / acc[2]]
                    continue

                if t == "team-won-round":
                    a = e.get("actor") or {}
                    tg = e.get("target") or {}
                    rn = (tg.get("state") or {}).get("sequenceNumber") or cur_round
                    gid = cur_game
                    if gid and rn:
                        rk = (gid, int(rn))
                        r = rounds.setdefault(rk, {"g": gid, "n": int(rn), "a": None, "d": None, "w": None})
                        r["w"] = a.get("id")
                    continue

                if t == "player-used-ability":
                    gid = cur_game
                    if not gid or gid in rolled:
                        continue
                    sd = supp.get(e.get("id"))
                    if not sd:
                        continue
                    a = e.get("actor") or {}
                    ast = a.get("state") or {}
                    pid = a.get("id")
                    agent = player_agent.get((gid, pid))
                    if not agent:
                        continue
                    ab, gx, gy = sd
                    side = (ast.get("side") or "")[:1] or None
                    team = ast.get("teamId") or player_team.get((gid, pid))
                    casts_raw.append({
                        "g": gid, "r": cur_round, "t": team, "p": pid, "a": agent, "b": ab,
                        "s": side, "gx": gx, "gy": gy, "ts": ts,
                    })
                    continue

                if t == "player-killed-player":
                    gid = cur_game
                    if not gid or gid in rolled:
                        continue
                    a = e.get("actor") or {}
                    tg = e.get("target") or {}
                    adelta = (a.get("stateDelta") or {}).get("game") or {}
                    wk = adelta.get("weaponKills") or {}
                    if not wk:
                        continue
                    weapon = next(iter(wk.keys())).lower()
                    if weapon not in WEAPONS:
                        continue
                    ast = a.get("state") or {}
                    tst = tg.get("state") or {}
                    apos = (ast.get("game") or {}).get("position") or {}
                    tpos = (tst.get("game") or {}).get("position") or {}
                    if "x" not in apos or "x" not in tpos:
                        continue
                    pid = a.get("id")
                    vid = tg.get("id")
                    kills_raw.append({
                        "g": gid, "r": cur_round, "t": ast.get("teamId") or player_team.get((gid, pid)),
                        "p": pid, "a": player_agent.get((gid, pid), "?"),
                        "s": (ast.get("side") or "")[:1] or None,
                        "w": weapon, "gx": float(apos["x"]), "gy": float(apos["y"]),
                        "vgx": float(tpos["x"]), "vgy": float(tpos["y"]),
                        "vp": vid, "vt": tst.get("teamId"), "va": player_agent.get((gid, vid), "?"),
                        "ts": ts,
                    })
                    continue

    # ---- finalise coordinates + round times ---------------------------------
    def finish(items: list[dict], kind: str) -> list[dict]:
        out = []
        for c in items:
            gid = c["g"]
            mp = (games_meta.get(gid) or {}).get("map")
            if not mp:
                continue
            rk = rounds.get((gid, c["r"]))
            act = rk.get("act") if rk else None
            rt = round((c["ts"] - act) / 1000.0, 1) if act else None
            px, py = transform(mp, c["gx"], c["gy"])
            if kind == "cast":
                out.append({"g": gid, "m": mp, "r": c["r"], "t": c["t"], "p": c["p"], "a": c["a"],
                            "b": c["b"], "s": c["s"], "x": round(px * 1024), "y": round(py * 1024), "rt": rt})
            else:
                vx, vy = transform(mp, c["vgx"], c["vgy"])
                out.append({"g": gid, "m": mp, "r": c["r"], "t": c["t"], "p": c["p"], "a": c["a"],
                            "s": c["s"], "w": c["w"], "x": round(px * 1024), "y": round(py * 1024),
                            "vx": round(vx * 1024), "vy": round(vy * 1024), "vp": c["vp"],
                            "vt": c["vt"], "va": c["va"], "rt": rt})
        return out

    casts = finish(casts_raw, "cast")
    kills = finish(kills_raw, "kill")
    for h in holds:
        h["m"] = (games_meta.get(h["g"]) or {}).get("map") or ""

    # Fill missing sides from the round's attacker/defender teams
    for c in casts + kills + holds:
        if not c.get("s"):
            rk = rounds.get((c["g"], c["r"]))
            if rk:
                c["s"] = "a" if c["t"] == rk.get("a") else "d"
            else:
                c["s"] = "d"

    rlist = []
    for r in rounds.values():
        item = {"g": r["g"], "n": r["n"], "a": r["a"], "d": r["d"], "w": r["w"]}
        mp = (games_meta.get(r["g"]) or {}).get("map")
        sp_raw = r.get("sp_raw")
        if sp_raw and mp:
            sp = {}
            for k, xy in sp_raw.items():
                px, py = transform(mp, xy[0], xy[1])
                sp[k] = [round(px * 1024), round(py * 1024)]
            item["sp"] = sp
        rlist.append(item)

    return {
        "series_id": sid,
        "games": games_meta,
        "team_names": game_team_names,
        "players": players,
        "casts": casts,
        "kills": kills,
        "holds": holds,
        "rounds": rlist,
        "supp_loaded": len(supp),
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default=os.environ.get("STL_DATA_DIR", str(ROOT.parent / "stl-hackathon-2026-grid-starter")))
    ap.add_argument("--out", default=str(ROOT.parent / "derived" / "full-data.json"))
    ap.add_argument("--events", default="VCT Americas|Masters Toronto", help="regex against series.csv event")
    ap.add_argument("--sample", action="store_true", help="build the small hosted demo excerpt instead")
    ap.add_argument("--workers", type=int, default=max(1, min(8, (os.cpu_count() or 4) - 1)))
    args = ap.parse_args()

    data_dir = Path(args.data_dir).resolve()
    out_path = Path(args.out).resolve()
    series_csv = data_dir / "val" / "series.csv"
    if not series_csv.exists():
        print(f"missing {series_csv} - run scripts/fetch_grid_subset.py or clone the GRID starter repo", file=sys.stderr)
        return 1
    with open(series_csv, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    if args.sample:
        wanted = [r for r in rows if r["series_id"] in SAMPLE_SERIES]
        # keep only the ones that actually exist in the data dir
        wanted = [r for r in wanted if (data_dir / r["file"]).exists()]
    else:
        pat = re.compile(args.events)
        wanted = [r for r in rows if pat.search(r["event"]) and (data_dir / r["file"]).exists()]

    if not wanted:
        print("no matching series found in data dir", file=sys.stderr)
        return 1
    print(f"validating {len(wanted)} series from {data_dir} with {args.workers} workers ...")
    t0 = time.time()

    results: list[dict] = []
    jobs = [(r, str(data_dir)) for r in wanted]
    if args.workers <= 1:
        for j in jobs:
            results.append(process_series(j))
    else:
        with cf.ProcessPoolExecutor(max_workers=args.workers) as ex:
            fut = {ex.submit(process_series, j): j for j in jobs}
            for i, f in enumerate(cf.as_completed(fut), 1):
                try:
                    results.append(f.result())
                except Exception as e:  # noqa: BLE001
                    print(f"  ! series failed: {e}")
                if i % 10 == 0 or i == len(jobs):
                    print(f"  parsed {i}/{len(jobs)} series  ({time.time() - t0:.0f}s)")

    # ---- merge --------------------------------------------------------------
    merged_games: dict[str, dict] = {}
    merged_team_names: dict[str, dict] = {}
    players: dict[str, dict] = {}
    casts: list[dict] = []
    kills: list[dict] = []
    holds: list[dict] = []
    rounds: list[dict] = []
    for res in results:
        for gid, gm in (res.get("games") or {}).items():
            merged_games[gid] = gm
        for gid, teams in (res.get("team_names") or {}).items():
            merged_team_names.setdefault(gid, {}).update(teams)
        for pid, name in (res.get("players") or {}).items():
            players.setdefault(pid, {"n": name})
        casts.extend(res.get("casts") or [])
        kills.extend(res.get("kills") or [])
        holds.extend(res.get("holds") or [])
        rounds.extend(res.get("rounds") or [])

    sid_to_row = {r["series_id"]: r for r in wanted}

    # canonical team names + games metadata from meta/
    meta_teams: dict[str, str] = {}
    teams_csv = data_dir / "meta" / "teams.csv"
    if teams_csv.exists():
        with open(teams_csv, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r.get("title") == "val":
                    meta_teams[r["team_id"]] = r["name"]
    games_csv = data_dir / "meta" / "games.csv"
    games_meta_meta: dict[str, dict] = {}
    if games_csv.exists():
        with open(games_csv, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r.get("title") != "val" or r.get("series_id") not in sid_to_row:
                    continue
                if (r.get("session_valid") or "").strip() != "True":
                    continue
                gid = r["game_id"]
                games_meta_meta[gid] = r

    # Keep only events for valid games that meta lists (when meta has them)
    if games_meta_meta:
        allowed = set(games_meta_meta) & set(merged_games)
    else:
        allowed = set(merged_games)

    casts = [c for c in casts if c["g"] in allowed]
    kills = [k for k in kills if k["g"] in allowed]
    holds = [h for h in holds if h["g"] in allowed]
    rounds = [r for r in rounds if r["g"] in allowed]

    games = []
    team_ids: set[str] = set()
    for gid in sorted(allowed):
        r = games_meta_meta.get(gid)
        gm = merged_games.get(gid, {})
        if r:
            t1, t2 = r["team1_id"], r["team2_id"]
            w = r.get("winner_team_id") or ""
            games.append({
                "id": gid, "s": r["series_id"], "d": (r.get("started_at") or "")[:10],
                "e": sid_to_row[r["series_id"]]["event"], "m": (r.get("map") or "").lower(),
                "p": r.get("patch") or "", "t1": t1, "t2": t2,
                "s1": int(r.get("team1_score") or 0), "s2": int(r.get("team2_score") or 0), "w": w,
                "st": r.get("stage") or "",
            })
            team_ids.update([t1, t2])
        else:
            mp = (gm.get("map") or "").lower()
            games.append({"id": gid, "s": "", "d": "", "e": "", "m": mp, "p": "", "t1": "", "t2": "", "s1": 0, "s2": 0, "w": "", "st": ""})

    # team names: meta canonical, fallback to feed names
    fallback_names: dict[str, str] = {}
    for gid, names in merged_team_names.items():
        for tid, nm in names.items():
            if tid and tid not in fallback_names and nm:
                fallback_names[tid] = nm
    for c in casts + kills + holds:
        if c.get("t"):
            team_ids.add(c["t"])
        if c.get("vt"):
            team_ids.add(c["vt"])
    teams = []
    for tid in sorted(team_ids, key=lambda x: (meta_teams.get(x, fallback_names.get(x, x)) or "")):
        nm = meta_teams.get(tid) or fallback_names.get(tid) or tid
        teams.append({"id": tid, "name": nm})

    # player -> latest team seen in events
    for c in casts + kills + holds:
        pid = c.get("p")
        if pid:
            p = players.setdefault(pid, {"n": pid})
            if c.get("t"):
                p["t"] = c["t"]
    for pid, p in players.items():
        if "t" not in p:
            p["t"] = ""

    # keep only players referenced
    used_pids = {c["p"] for c in casts} | {k["p"] for k in kills} | {h["p"] for h in holds} | {k.get("vp") for k in kills if k.get("vp")}
    players = {pid: players[pid] for pid in used_pids if pid in players}

    events = sorted({g["e"] for g in games if g["e"]})
    dates = sorted({g["d"] for g in games if g["d"]})
    dataset = {
        "meta": {
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source": "GRID Sky's The Limit 2026 starter data (VALORANT) + val-ability-supplements",
            "sample": bool(args.sample),
            "series": sorted({g["s"] for g in games if g["s"]}),
            "series_count": len(wanted),
            "game_count": len(games),
            "round_count": len(rounds),
            "cast_count": len(casts),
            "kill_count": len(kills),
            "hold_count": len(holds),
            "events": events,
            "date_from": dates[0] if dates else "",
            "date_to": dates[-1] if dates else "",
        },
        "maps": map_table(),
        "teams": teams,
        "players": players,
        "games": games,
        "rounds": rounds,
        "casts": casts,
        "kills": kills,
        "holds": holds,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(out_path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(dataset, f, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp, out_path)
    size_mb = out_path.stat().st_size / 1048576
    print(f"wrote {out_path} ({size_mb:.1f} MB)")
    print(f"  series={dataset['meta']['series_count']} games={len(games)} rounds={len(rounds)} casts={len(casts)} kills={len(kills)} holds={len(holds)}")
    print(f"  total {time.time() - t0:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
