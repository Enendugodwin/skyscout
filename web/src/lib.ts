import {
  Cast, Dataset, Game, Hold, Kill, MapMeta, Round, Callout,
} from './types';
import {
  abilityName, agentName, roleOf, Role, ROLE_LABEL, SIDE_LABEL,
} from './abilities';

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------
export async function loadDataset(): Promise<Dataset> {
  const params = new URLSearchParams(window.location.search);
  const base = new URL('.', window.location.href).href;
  const dataUrl = params.get('data') || `${base}demo-data.json`;
  const res = await fetch(dataUrl, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load ${dataUrl} (${res.status})`);
  return (await res.json()) as Dataset;
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------
export interface Lookups {
  teamName: (id: string) => string;
  playerName: (id: string) => string;
  gameById: Map<string, Game>;
  /** key `${teamId}|${map}|${side}` -> rounds where that team played that side on that map */
  roundsByTeamMapSide: Map<string, Round[]>;
  roundByKey: Map<string, Round>;
}

export function buildLookups(data: Dataset): Lookups {
  const teamIdName = new Map(data.teams.map((t) => [t.id, t.name]));
  const gameById = new Map(data.games.map((g) => [g.id, g]));
  const roundsByTeamMapSide = new Map<string, Round[]>();
  const roundByKey = new Map<string, Round>();
  const add = (key: string, r: Round) => {
    const arr = roundsByTeamMapSide.get(key);
    if (arr) arr.push(r); else roundsByTeamMapSide.set(key, [r]);
  };
  for (const r of data.rounds) {
    const g = gameById.get(r.g);
    if (!g) continue;
    roundByKey.set(`${r.g}:${r.n}`, r);
    if (r.d) add(`${r.d}|${g.m}|d`, r);
    if (r.a) add(`${r.a}|${g.m}|a`, r);
  }
  return {
    teamName: (id) => teamIdName.get(id) || id || '—',
    playerName: (id) => data.players[id]?.n || id || '—',
    gameById,
    roundsByTeamMapSide,
    roundByKey,
  };
}

export function roundsForTeamMap(l: Lookups, teamId: string, map: string, side: 'd' | 'a' | 'both'): Round[] {
  if (side === 'both') {
    return [
      ...(l.roundsByTeamMapSide.get(`${teamId}|${map}|d`) || []),
      ...(l.roundsByTeamMapSide.get(`${teamId}|${map}|a`) || []),
    ];
  }
  return l.roundsByTeamMapSide.get(`${teamId}|${map}|${side}`) || [];
}

// ---------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------
export type TimeWindow = 'all' | 'setup' | '0-20' | '20-40' | '40-60' | '60+';

export const TIME_WINDOWS: { id: TimeWindow; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'setup', label: 'Setup' },
  { id: '0-20', label: '0–20s' },
  { id: '20-40', label: '20–40s' },
  { id: '40-60', label: '40–60s' },
  { id: '60+', label: '60s+' },
];

export function timeBucket(rt: number | null): TimeWindow {
  if (rt == null) return 'all';
  if (rt < 0) return 'setup';
  if (rt < 20) return '0-20';
  if (rt < 40) return '20-40';
  if (rt < 60) return '40-60';
  return '60+';
}

export function inTimeWindow(rt: number | null, win: TimeWindow): boolean {
  if (win === 'all') return true;
  if (rt == null) return false;
  return timeBucket(rt) === win;
}

export const TIME_LABEL: Record<string, string> = {
  all: 'All round times',
  setup: 'Setup (pre-round)',
  '0-20': 'First 20 seconds',
  '20-40': '20–40 seconds',
  '40-60': '40–60 seconds',
  '60+': '60s+',
};

// ---------------------------------------------------------------------------
// Maps / callouts
// ---------------------------------------------------------------------------
export function nearestCallout(m: MapMeta | undefined, x: number, y: number): { callout: Callout | null; dist: number } {
  if (!m || !m.callouts?.length) return { callout: null, dist: Infinity };
  let best: Callout | null = null;
  let bd = Infinity;
  for (const c of m.callouts) {
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return { callout: best, dist: Math.sqrt(bd) };
}

export function calloutLabel(c: Callout | null): string {
  if (!c) return 'Unknown';
  const sup = (c.s || '').trim();
  const nm = c.n || '';
  if (nm.toLowerCase() === 'spawn') return `${sup.replace(' Side', '')} Spawn`;
  if (!sup) return nm;
  if (sup === 'A' || sup === 'B' || sup === 'C') return `${sup} ${nm}`;
  if (sup.toLowerCase() === 'mid') return nm.toLowerCase().startsWith('mid') ? nm : `Mid ${nm}`;
  return `${nm} (${sup})`;
}

export function spotName(m: MapMeta | undefined, x: number, y: number): string {
  const { callout, dist } = nearestCallout(m, x, y);
  if (!callout || dist > 260) return 'off-callout area';
  return calloutLabel(callout);
}

export function metersPerPx(m: MapMeta | undefined): number {
  if (!m) return 0;
  return 1 / (Math.abs(m.xm) * 100 * 1024);
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------
export const pct = (n: number, d: number) => (d <= 0 ? 0 : Math.round((n / d) * 100));

export function pctLabel(n: number, d: number): string {
  if (d <= 0) return '—';
  const p = (n / d) * 100;
  return p >= 10 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`;
}

export function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

export function topOf<T>(counts: Map<T, number>): [T, number][] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

export function majority<T>(counts: Map<T, number>, fallback: T): T {
  let best = fallback; let bn = -1;
  for (const [k, v] of counts) if (v > bn) { bn = v; best = k; }
  return best;
}

// ---------------------------------------------------------------------------
// Clustering / hotspots
// ---------------------------------------------------------------------------
const CELL = 44; // ~5.5 m cells on a 1024px minimap

export interface Hotspot {
  id: number;
  x: number;
  y: number;
  count: number;
  share: number;
  rounds: number;
  games: number;
  matches: number;
  radius: number;
  callout: string;
  superRegion: string;
  players: { id: string; name: string; n: number }[];
  agents: { agent: string; n: number }[];
  abilities: { ability: string; n: number }[];
}

interface PointLike { x: number; y: number; g: string; r: number; p: string; a: string; b?: string }

export function clusterPoints(
  pts: PointLike[],
  mapMeta: MapMeta | undefined,
  gameById: Map<string, Game>,
  playerName: (id: string) => string,
  maxClusters = 6,
): Hotspot[] {
  if (!pts.length) return [];
  const cells = new Map<number, number[]>();
  const key = (gx: number, gy: number) => gx * 1000 + gy;
  for (let i = 0; i < pts.length; i++) {
    const gx = Math.floor(pts[i].x / CELL);
    const gy = Math.floor(pts[i].y / CELL);
    const k = key(gx, gy);
    const arr = cells.get(k);
    if (arr) arr.push(i); else cells.set(k, [i]);
  }
  const visited = new Set<number>();
  const clusters: number[][] = [];
  for (const start of cells.keys()) {
    if (visited.has(start)) continue;
    const stack = [start];
    visited.add(start);
    const members: number[] = [];
    while (stack.length) {
      const k = stack.pop()!;
      const gx = Math.floor(k / 1000);
      const gy = k % 1000;
      members.push(...(cells.get(k) || []));
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const nk = key(gx + dx, gy + dy);
          if (cells.has(nk) && !visited.has(nk)) {
            visited.add(nk);
            stack.push(nk);
          }
        }
      }
    }
    clusters.push(members);
  }
  clusters.sort((a, b) => b.length - a.length);
  const total = pts.length;
  const out: Hotspot[] = [];
  for (const idxs of clusters) {
    if (out.length >= maxClusters) break;
    if (idxs.length < 2 && total > 4) continue;
    let sx = 0; let sy = 0;
    const roundSet = new Set<string>();
    const gameSet = new Set<string>();
    const seriesSet = new Set<string>();
    const pCount = new Map<string, number>();
    const aCount = new Map<string, number>();
    const bCount = new Map<string, number>();
    for (const i of idxs) {
      const p = pts[i];
      sx += p.x; sy += p.y;
      roundSet.add(`${p.g}:${p.r}`);
      gameSet.add(p.g);
      const gm = gameById.get(p.g);
      if (gm) seriesSet.add(gm.s);
      pCount.set(p.p, (pCount.get(p.p) || 0) + 1);
      aCount.set(p.a, (aCount.get(p.a) || 0) + 1);
      if (p.b) bCount.set(p.b, (bCount.get(p.b) || 0) + 1);
    }
    const cx = sx / idxs.length;
    const cy = sy / idxs.length;
    let radius = 0;
    for (const i of idxs) radius = Math.max(radius, Math.hypot(pts[i].x - cx, pts[i].y - cy));
    const nc = nearestCallout(mapMeta, cx, cy);
    out.push({
      id: out.length + 1,
      x: cx,
      y: cy,
      count: idxs.length,
      share: idxs.length / total,
      rounds: roundSet.size,
      games: gameSet.size,
      matches: seriesSet.size,
      radius: Math.max(18, radius),
      callout: calloutLabel(nc.callout),
      superRegion: nc.callout?.s || '',
      players: topOf(pCount).slice(0, 4).map(([id, n]) => ({ id, name: playerName(id), n })),
      agents: topOf(aCount).slice(0, 4).map(([agent, n]) => ({ agent, n })),
      abilities: topOf(bCount).slice(0, 4).map(([ability, n]) => ({ ability, n })),
    });
  }
  return out;
}

export type Confidence = 'High' | 'Medium' | 'Low';

export function confidenceOf(casts: number, rounds: number, matches: number): Confidence {
  if (casts >= 20 && rounds >= 10 && matches >= 2) return 'High';
  if (casts >= 8 && rounds >= 4) return 'Medium';
  return 'Low';
}

export interface Insight {
  id: string;
  kicker: string;
  title: string;
  body: string;
  evidence: string[];
  confidence: Confidence;
  tip?: string;
  tone: 'blue' | 'violet' | 'amber' | 'green';
}

// ---------------------------------------------------------------------------
// Utility analysis
// ---------------------------------------------------------------------------
export interface UtilityFilters {
  teamId: string;
  map: string;
  side: 'd' | 'a' | 'both';
  role: Role | 'all';
  agent: string;
  ability: string;
  player: string;
  time: TimeWindow;
}

export interface UtilityResult {
  casts: Cast[];
  roundsTotal: number;
  gamesTotal: number;
  matchesTotal: number;
  roundsWithCasts: number;
  gamesWithCasts: number;
  matchesWithCasts: number;
  hotspots: Hotspot[];
  byAbility: { ability: string; n: number; share: number }[];
  byAgent: { agent: string; n: number; share: number }[];
  byPlayer: { id: string; name: string; n: number }[];
  timeBuckets: { id: TimeWindow; label: string; n: number; share: number }[];
  sideSplit: { d: number; a: number };
  insights: Insight[];
  evidenceLine: string;
}

const ROLE_TIP: Record<Role, string> = {
  placeable:
    'Pre-clear that spot with recon or a flash before hitting the site — or steer the execute to the opposite side of the map.',
  recon:
    'Their info utility lands here early. Break the line of sight, bait the util, or play away from the info window.',
  smoke:
    'Smokes here telegraph a default execute lane. Contest the lane early or stack the other site.',
  flash:
    'Expect a flash-to-entry setup from this spot. Play anti-flash (cover / turn) or pre-place utility to deny the push.',
  stall:
    'Stall utility goes down here first — don’t walk into it; wait it out or clear it with utility from range.',
  other:
    'Treat this as a timing tell: the same utility shows up in the same place when this team sets up.',
};

export function runUtilityAnalysis(data: Dataset, l: Lookups, f: UtilityFilters): UtilityResult {
  const mapMeta = data.maps[f.map];
  const baseRounds = roundsForTeamMap(l, f.teamId, f.map, f.side);
  const roundSet = new Set(baseRounds.map((r) => `${r.g}:${r.n}`));
  const gamesTotalSet = new Set(baseRounds.map((r) => r.g));
  const matchesTotalSet = new Set([...gamesTotalSet].map((g) => l.gameById.get(g)?.s).filter(Boolean) as string[]);

  const casts = data.casts.filter((c) =>
    c.t === f.teamId && c.m === f.map &&
    (f.side === 'both' || c.s === f.side) &&
    (f.role === 'all' || roleOf(c.b) === f.role) &&
    (!f.agent || c.a === f.agent) &&
    (!f.ability || c.b === f.ability) &&
    (!f.player || c.p === f.player) &&
    inTimeWindow(c.rt, f.time) &&
    roundSet.has(`${c.g}:${c.r}`));

  const roundsWith = new Set(casts.map((c) => `${c.g}:${c.r}`));
  const gamesWith = new Set(casts.map((c) => c.g));
  const matchesWith = new Set(casts.map((c) => l.gameById.get(c.g)?.s).filter(Boolean) as string[]);
  const total = casts.length;

  const hotspots = clusterPoints(casts, mapMeta, l.gameById, l.playerName, 6);

  const countBy = (fn: (c: Cast) => string) => {
    const m = new Map<string, number>();
    for (const c of casts) m.set(fn(c), (m.get(fn(c)) || 0) + 1);
    return topOf(m);
  };
  const byAbility = countBy((c) => c.b).slice(0, 8).map(([ability, n]) => ({ ability, n, share: n / total }));
  const byAgent = countBy((c) => c.a).slice(0, 8).map(([agent, n]) => ({ agent, n, share: n / total }));
  const byPlayer = countBy((c) => c.p).slice(0, 6).map(([id, n]) => ({ id, name: l.playerName(id), n, share: n / total }));

  const bucketCounts: Record<string, number> = { setup: 0, '0-20': 0, '20-40': 0, '40-60': 0, '60+': 0 };
  for (const c of casts) bucketCounts[timeBucket(c.rt)] += 1;
  const timeBuckets = (['setup', '0-20', '20-40', '40-60', '60+'] as TimeWindow[]).map((id) => ({
    id, label: TIME_LABEL[id], n: bucketCounts[id] || 0, share: total ? (bucketCounts[id] || 0) / total : 0,
  }));
  const sideSplit = { d: casts.filter((c) => c.s === 'd').length, a: casts.filter((c) => c.s === 'a').length };

  const confidence = confidenceOf(total, roundsWith.size, matchesWith.size);
  const sideLabel = SIDE_LABEL[f.side].toLowerCase();
  const roleText = f.ability ? abilityName(f.ability) : f.role === 'all' ? 'utility' : `${ROLE_LABEL[f.role].toLowerCase()} utility`;
  const teamName = l.teamName(f.teamId);
  const mapName = mapMeta?.name || f.map;

  const insights: Insight[] = [];
  if (total > 0 && hotspots.length) {
    const h = hotspots[0];
    const leadAbility = h.abilities[0]?.ability;
    const leadAgent = h.agents[0]?.agent;
    insights.push({
      id: 'hotspot-1',
      kicker: 'Primary pattern',
      title: `${h.callout} is the hot spot`,
      body: `${pctLabel(h.count, total)} of ${teamName}’s ${roleText} on ${mapName} (${sideLabel}) lands at ${h.callout}${leadAbility ? ` — mostly ${abilityName(leadAbility)}` : ''}${leadAgent ? ` on ${agentName(leadAgent)}` : ''}. Expect it there.`,
      evidence: [
        `${h.count} of ${fmt(total)} casts`,
        `${h.rounds} rounds`,
        `${h.games} games · ${h.matches} matches`,
      ],
      confidence,
      tip: ROLE_TIP[f.role === 'all' ? 'other' : f.role],
      tone: 'blue',
    });
    if (hotspots.length > 1 && hotspots[1].share >= 0.12) {
      const h2 = hotspots[1];
      insights.push({
        id: 'hotspot-2',
        kicker: 'Secondary pattern',
        title: `${h2.callout} is the second cluster`,
        body: `${pctLabel(h2.count, total)} of casts (${h2.count}) also group at ${h2.callout}${h2.abilities[0] ? ` — ${abilityName(h2.abilities[0].ability)}` : ''}. Together the top two spots hold ${pctLabel(h.count + h2.count, total)} of this utility.`,
        evidence: [`${h2.count} casts`, `${h2.rounds} rounds`, `${h2.games} games`],
        confidence: confidenceOf(h2.count, h2.rounds, h2.matches),
        tone: 'violet',
      });
    }
    const sortedBuckets = [...timeBuckets].filter((b) => b.id !== 'all' && b.n > 0).sort((a, b) => b.n - a.n);
    if (sortedBuckets.length) {
      const tb = sortedBuckets[0];
      const setupN = bucketCounts.setup || 0;
      let body: string;
      let title: string;
      if (tb.id === 'setup' && total >= 4) {
        title = 'Set-up heavy';
        body = `${pctLabel(setupN, total)} of these casts happen before the round starts — this team pre-places its utility during freeze time.`;
      } else if (tb.id === '0-20') {
        title = 'Early-round utility';
        body = `${pctLabel(tb.n, total)} of casts land in the first 20 seconds — the utility is part of their opening set-up.`;
      } else if (tb.id === '20-40') {
        title = 'Mid-round utility';
        body = `${pctLabel(tb.n, total)} of casts come between 20 and 40 seconds — expect this utility as the round develops.`;
      } else {
        title = `Timing: ${tb.label}`;
        body = `${pctLabel(tb.n, total)} of casts (${tb.n}) land in the ${tb.label.toLowerCase()} window.`;
      }
      insights.push({
        id: 'timing',
        kicker: 'Timing tell',
        title,
        body,
        evidence: [
          `Setup ${pctLabel(setupN, total)}`,
          `0–20s ${pctLabel(bucketCounts['0-20'] || 0, total)}`,
          `20–40s ${pctLabel(bucketCounts['20-40'] || 0, total)}`,
          `40s+ ${pctLabel((bucketCounts['40-60'] || 0) + (bucketCounts['60+'] || 0), total)}`,
        ],
        confidence,
        tone: 'amber',
      });
    }
    if (byAgent.length) {
      const topA = byAgent[0];
      const topB = byAbility[0];
      insights.push({
        id: 'composition',
        kicker: 'Who runs it',
        title: `${agentName(topA.agent)} drives the set-up`,
        body: `${pctLabel(topA.n, total)} of casts come from ${agentName(topA.agent)}${byPlayer[0] ? ` — ${byPlayer[0].name} is the most frequent caster (${byPlayer[0].n})` : ''}. Top ability: ${abilityName(topB.ability)} (${pctLabel(topB.n, total)}).`,
        evidence: [
          `${agentName(topA.agent)} ${topA.n} casts`,
          `${abilityName(topB.ability)} ${topB.n} casts`,
        ],
        confidence,
        tone: 'green',
      });
    }
  }
  if (total > 0 && confidence === 'Low') {
    insights.push({
      id: 'sample-warning',
      kicker: 'Evidence check',
      title: 'Thin sample — treat as a lead, not a rule',
      body: `Only ${total} cast${total === 1 ? '' : 's'} in ${roundsWith.size} round${roundsWith.size === 1 ? '' : 's'} match this filter. Widen the time window, side, or pick another map before calling it a tendency.`,
      evidence: [`${fmt(total)} casts`, `${roundsWith.size} rounds`, `${matchesWith.size} matches`],
      confidence,
      tone: 'amber',
    });
  }

  return {
    casts, roundsTotal: baseRounds.length, gamesTotal: gamesTotalSet.size, matchesTotal: matchesTotalSet.size,
    roundsWithCasts: roundsWith.size, gamesWithCasts: gamesWith.size, matchesWithCasts: matchesWith.size,
    hotspots, byAbility, byAgent, byPlayer, timeBuckets, sideSplit, insights,
    evidenceLine: `${fmt(total)} casts · ${roundsWith.size} of ${fmt(baseRounds.length)} ${f.side === 'both' ? '' : sideLabel + ' '}rounds · ${gamesWith.size} games · ${matchesWith.size} matches`,
  };
}

// ---------------------------------------------------------------------------
// Operator profiler analysis
// ---------------------------------------------------------------------------
export interface OperatorFilters {
  teamId: string;
  map: string;
  side: 'd' | 'a' | 'both';
  player: string;
  weapon: 'operator' | 'odin' | 'all';
  time: TimeWindow;
}

export interface OperatorResult {
  kills: Kill[];
  holds: Hold[];
  roundsTotal: number;
  roundsWithKill: number;
  roundsWithHold: number;
  gamesTotal: number;
  matchesTotal: number;
  gamesWithKill: number;
  matchesWithKill: number;
  killSideSplit: { d: number; a: number };
  timeBuckets: { id: TimeWindow; label: string; n: number; share: number }[];
  depth: { n: number; avg: number; forward: number; mid: number; anchor: number };
  holders: {
    id: string; name: string; agents: { agent: string; n: number }[];
    kills: number; holds: number; holdRounds: number; avgDepth: number | null; buckets: Record<string, number>;
  }[];
  insights: Insight[];
  evidenceLine: string;
}

export const DEPTH_FORWARD = 45; // metres from own spawn centroid (top ~quartile of defender OP kills)
export const DEPTH_ANCHOR = 30; // metres — inside this = deep anchor angle

export function depthLabel(m: number | null): string {
  if (m == null) return '—';
  if (m >= DEPTH_FORWARD) return 'Forward / aggressive angle';
  if (m >= DEPTH_ANCHOR) return 'Mid-depth hold';
  return 'Deep anchor / passive angle';
}

export function runOperatorAnalysis(data: Dataset, l: Lookups, f: OperatorFilters): OperatorResult {
  const mapMeta = data.maps[f.map];
  const mpp = metersPerPx(mapMeta);
  const baseRounds = roundsForTeamMap(l, f.teamId, f.map, f.side);
  const roundSet = new Set(baseRounds.map((r) => `${r.g}:${r.n}`));
  const gamesTotalSet = new Set(baseRounds.map((r) => r.g));
  const matchesTotalSet = new Set([...gamesTotalSet].map((g) => l.gameById.get(g)?.s).filter(Boolean) as string[]);

  const baseKills = data.kills.filter((k) =>
    k.t === f.teamId && k.m === f.map &&
    (f.weapon === 'all' || k.w === f.weapon) &&
    (!f.player || k.p === f.player) &&
    roundSet.has(`${k.g}:${k.r}`));
  const kills = baseKills.filter((k) =>
    (f.side === 'both' || k.s === f.side) && inTimeWindow(k.rt, f.time));
  const holds = data.holds.filter((h) =>
    h.t === f.teamId && h.m === f.map &&
    (f.weapon === 'all' || h.w === f.weapon) &&
    (f.side === 'both' || h.s === f.side) &&
    (!f.player || h.p === f.player) &&
    roundSet.has(`${h.g}:${h.r}`));

  const killRounds = new Set(kills.map((k) => `${k.g}:${k.r}`));
  const holdRounds = new Set(holds.map((h) => `${h.g}:${h.r}`));
  const gamesWithKill = new Set(kills.map((k) => k.g));
  const matchesWithKill = new Set(kills.map((k) => l.gameById.get(k.g)?.s).filter(Boolean) as string[]);

  const killSideSplit = {
    d: baseKills.filter((k) => k.s === 'd' && inTimeWindow(k.rt, f.time)).length,
    a: baseKills.filter((k) => k.s === 'a' && inTimeWindow(k.rt, f.time)).length,
  };

  const bucketCounts: Record<string, number> = { '0-20': 0, '20-40': 0, '40-60': 0, '60+': 0, setup: 0 };
  for (const k of kills) bucketCounts[timeBucket(k.rt)] += 1;
  const timeBuckets = (['0-20', '20-40', '40-60', '60+'] as TimeWindow[]).map((id) => ({
    id, label: TIME_LABEL[id], n: bucketCounts[id] || 0, share: kills.length ? (bucketCounts[id] || 0) / kills.length : 0,
  }));

  // depth from the killer's own spawn centroid (recorded at the end of freeze time)
  let depthN = 0; let depthSum = 0; let forward = 0; let mid = 0; let anchor = 0;
  const killDepths = new WeakMap<Kill, number>();
  const holderMap = new Map<string, {
    kills: number; agentCount: Map<string, number>;
  }>();
  for (const k of kills) {
    const r = l.roundByKey.get(`${k.g}:${k.r}`);
    const sp = r?.sp?.[k.s];
    if (sp) {
      const d = Math.hypot(k.x - sp[0], k.y - sp[1]) * mpp;
      killDepths.set(k, d);
      depthN += 1; depthSum += d;
      if (d >= DEPTH_FORWARD) forward += 1; else if (d >= DEPTH_ANCHOR) mid += 1; else anchor += 1;
    }
    const hm = holderMap.get(k.p) || { kills: 0, agentCount: new Map<string, number>() };
    hm.kills += 1;
    hm.agentCount.set(k.a, (hm.agentCount.get(k.a) || 0) + 1);
    holderMap.set(k.p, hm);
  }
  const holdByPlayer = new Map<string, { holds: number; rounds: Set<string>; agents: Map<string, number> }>();
  for (const h of holds) {
    const hp = holdByPlayer.get(h.p) || { holds: 0, rounds: new Set<string>(), agents: new Map<string, number>() };
    hp.holds += 1; hp.rounds.add(`${h.g}:${h.r}`);
    hp.agents.set(h.a, (hp.agents.get(h.a) || 0) + 1);
    holdByPlayer.set(h.p, hp);
    if (!holderMap.has(h.p)) holderMap.set(h.p, { kills: 0, agentCount: new Map([[h.a, 1]]) });
  }
  const holderIds = new Set<string>([...holderMap.keys(), ...holdByPlayer.keys()]);
  const holders = [...holderIds].map((id) => {
    const hm = holderMap.get(id)!;
    const hp = holdByPlayer.get(id);
    const agentCount = new Map<string, number>();
    for (const [a, n] of hm.agentCount) agentCount.set(a, (agentCount.get(a) || 0) + n);
    for (const [a, n] of hp?.agents || []) agentCount.set(a, (agentCount.get(a) || 0) + n);
    const myKills = kills.filter((k) => k.p === id && killDepths.has(k));
    const avg = myKills.length ? myKills.reduce((s, k) => s + (killDepths.get(k) || 0), 0) / myKills.length : null;
    const buckets: Record<string, number> = {};
    for (const k of kills) if (k.p === id) buckets[timeBucket(k.rt)] = (buckets[timeBucket(k.rt)] || 0) + 1;
    return {
      id, name: l.playerName(id),
      agents: topOf(agentCount).slice(0, 3).map(([agent, n]) => ({ agent, n })),
      kills: hm.kills, holds: hp?.holds || 0, holdRounds: hp?.rounds.size || 0, avgDepth: avg, buckets,
    };
  }).sort((a, b) => (b.kills + b.holds) - (a.kills + a.holds));

  const depth = { n: depthN, avg: depthN ? depthSum / depthN : 0, forward, mid, anchor };
  const confidence = confidenceOf(kills.length, killRounds.size, matchesWithKill.size);
  const teamName = l.teamName(f.teamId);
  const mapName = mapMeta?.name || f.map;
  const sideLabel = SIDE_LABEL[f.side].toLowerCase();

  const insights: Insight[] = [];
  if (kills.length > 0) {
    const totalKills = killSideSplit.d + killSideSplit.a;
    const defShare = totalKills ? killSideSplit.d / totalKills : 0;
    const ins = kills.length;
    const p2020 = timeBuckets[0].n;
    insights.push({
      id: 'op-tempo',
      kicker: 'Tempo',
      title: p2020 >= kills.length / 2
        ? 'Early-peek Operator'
        : timeBuckets[1].n >= kills.length / 2 ? 'Mid-round Operator' : 'Late-round Operator',
      body: `${pctLabel(p2020, ins)} of ${teamName}’s ${f.weapon === 'all' ? 'Operator/Odin' : abilityWeapon(f.weapon)} kills on ${mapName} (${sideLabel}) come in the first 20 seconds${defShare >= 0.6 ? ` — and ${Math.round(defShare * 100)}% of all their OP kills are on defence` : ''}.`,
      evidence: [
        `${ins} kills · ${killRounds.size} rounds · ${kills.length ? pctLabel(killRounds.size, Math.max(baseRounds.length, 1)) : '0%'} of rounds`,
        `${gamesWithKill.size} games · ${matchesWithKill.size} matches`,
      ],
      confidence,
      tip: p2020 >= ins / 2
        ? 'They take the Operator into early duels. Deny the long angle with a smoke or drone first, or send a flash into the lane before crossing.'
        : 'The Operator is not an early-peek crutch here — respect the mid-round hold and use utility to clear the angle before taking space.',
      tone: 'blue',
    });
    if (holders.length) {
      const top = holders[0];
      const topAgent = top.agents[0]?.agent;
      insights.push({
        id: 'op-holder',
        kicker: 'Main holder',
        title: `${top.name}${topAgent ? ` (${agentName(topAgent)})` : ''} owns the Operator`,
        body: `${top.name} has ${top.kills} OP kill${top.kills === 1 ? '' : 's'} and held the Operator at the start of ${top.holdRounds} round${top.holdRounds === 1 ? '' : 's'} in this slice${top.avgDepth != null ? ` — average depth ${Math.round(top.avgDepth)} m from spawn (${depthLabel(top.avgDepth).toLowerCase()})` : ''}.`,
        evidence: [
          `${top.kills} kills`,
          `${top.holdRounds} hold rounds`,
          `${top.holds} hold entries`,
        ],
        confidence: confidenceOf(top.kills + top.holds, top.holdRounds, matchesWithKill.size),
        tone: 'violet',
      });
    }
    if (depthN >= 3) {
      const avg = depth.avg;
      insights.push({
        id: 'op-depth',
        kicker: 'Set-up depth',
        title: `${depthLabel(avg)}`,
        body: `Operator kills average ${Math.round(avg)} m from the team’s spawn point. ${pctLabel(forward, depthN)} of kills are ${DEPTH_FORWARD} m+ forward (aggressive angles), ${pctLabel(anchor, depthN)} are inside ${DEPTH_ANCHOR} m (deep anchor).`,
        evidence: [
          `${depthN} kills located`,
          `Avg ${Math.round(avg)} m`,
          `Forward ${forward} · Mid ${mid} · Anchor ${anchor}`,
        ],
        confidence,
        tip: avg >= DEPTH_FORWARD
          ? 'This is a forward Operator. Trade it early or force it off the angle with utility before taking map control.'
          : 'This is a deep Operator. Flash or recon it off the site angle, or stretch the round to pull the Anchor out of position.',
        tone: 'amber',
      });
    }
    const holdRoundsCount = holdRounds.size;
    if (baseRounds.length) {
      insights.push({
        id: 'op-possession',
        kicker: 'Economy tell',
        title: holdRoundsCount ? `They hold the Operator in ${pctLabel(holdRoundsCount, baseRounds.length)} of rounds` : 'No Operator holds in this slice',
        body: holdRoundsCount
          ? `${teamName} had an Operator/Odin in ${holdRoundsCount} of ${baseRounds.length} ${sideLabel} rounds on ${mapName} — ${holders.filter((h) => h.holds > 0).slice(0, 2).map((h) => `${h.name} (${h.holdRounds})`).join(', ')}.`
          : `No round-start Operator possession was recorded for this filter — the kills here come from picked-up weapons or other filters.`,
        evidence: [`${holdRoundsCount} of ${baseRounds.length} rounds`, `${holds.length} hold entries`],
        confidence: confidenceOf(holds.length, holdRoundsCount, matchesWithKill.size),
        tip: holdRoundsCount >= baseRounds.length / 2
          ? 'They buy it almost every round. Rig a site-wide flash/execute on the anti-eco or force the Operator player to waste utility early.'
          : 'It is not an every-round buy — check the economy: their OP rounds are the ones to slow down and play for picks.',
        tone: 'green',
      });
    }
  }
  if (kills.length > 0 && confidence === 'Low') {
    insights.push({
      id: 'op-sample',
      kicker: 'Evidence check',
      title: 'Thin sample — treat as a lead, not a rule',
      body: `Only ${kills.length} kill${kills.length === 1 ? '' : 's'} in ${killRounds.size} round${killRounds.size === 1 ? '' : 's'} match this filter. Widen side, time, or map to firm it up.`,
      evidence: [`${kills.length} kills`, `${killRounds.size} rounds`, `${matchesWithKill.size} matches`],
      confidence,
      tone: 'amber',
    });
  }

  return {
    kills, holds, roundsTotal: baseRounds.length, roundsWithKill: killRounds.size, roundsWithHold: holdRoundsCountSafe(holds),
    gamesTotal: gamesTotalSet.size, matchesTotal: matchesTotalSet.size, gamesWithKill: gamesWithKill.size, matchesWithKill: matchesWithKill.size,
    killSideSplit, timeBuckets, depth, holders, insights,
    evidenceLine: `${kills.length} OP kills · ${killRounds.size} of ${fmt(baseRounds.length)} rounds · ${gamesWithKill.size} games · ${matchesWithKill.size} matches`,
  };
}

function holdRoundsCountSafe(holds: Hold[]): number {
  return new Set(holds.map((h) => `${h.g}:${h.r}`)).size;
}

function abilityWeapon(w: string): string {
  return w === 'operator' ? 'Operator' : w === 'odin' ? 'Odin' : 'Operator/Odin';
}

// option lists -------------------------------------------------------------
export interface TeamOption { id: string; name: string; casts: number; games: number }

/** Pick a rich opening slice: the opponent (non-Cloud9) team + map with the most
 *  distinct placeable abilities on defence, then the largest sample. */
export function bestUtilitySlice(data: Dataset, l: Lookups): { team: string; map: string } {
  const groups = new Map<string, { team: string; map: string; n: number; abilities: Set<string> }>();
  for (const c of data.casts) {
    if (c.s !== 'd' || roleOf(c.b) !== 'placeable') continue;
    const key = `${c.t}|${c.m}`;
    const g = groups.get(key) || { team: c.t, map: c.m, n: 0, abilities: new Set<string>() };
    g.n += 1; g.abilities.add(c.b);
    groups.set(key, g);
  }
  const all = [...groups.values()].map((g) => ({ team: g.team, map: g.map, n: g.n, distinct: g.abilities.size }));
  const opp = all.filter((g) => !/^cloud9/i.test(l.teamName(g.team)));
  const pool = (opp.length ? opp : all).filter((g) => g.n >= 12);
  const ranked = (pool.length ? pool : opp.length ? opp : all).sort((a, b) => b.distinct - a.distinct || b.n - a.n);
  return ranked[0] ? { team: ranked[0].team, map: ranked[0].map } : { team: '', map: '' };
}

export function teamOptions(data: Dataset): TeamOption[] {
  const castsBy = new Map<string, number>();
  for (const c of data.casts) castsBy.set(c.t, (castsBy.get(c.t) || 0) + 1);
  const gamesBy = new Map<string, number>();
  for (const g of data.games) {
    gamesBy.set(g.t1, (gamesBy.get(g.t1) || 0) + 1);
    gamesBy.set(g.t2, (gamesBy.get(g.t2) || 0) + 1);
  }
  return data.teams
    .map((t) => ({ id: t.id, name: t.name, casts: castsBy.get(t.id) || 0, games: gamesBy.get(t.id) || 0 }))
    .filter((t) => t.casts > 0)
    .sort((a, b) => b.games - a.games || b.casts - a.casts);
}

export function mapsForTeam(data: Dataset, teamId: string, side: 'd' | 'a' | 'both'): { id: string; name: string; casts: number }[] {
  const counts = new Map<string, number>();
  for (const c of data.casts) {
    if (c.t !== teamId) continue;
    if (side !== 'both' && c.s !== side) continue;
    counts.set(c.m, (counts.get(c.m) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, casts]) => ({ id, name: data.maps[id]?.name || id, casts }))
    .sort((a, b) => b.casts - a.casts);
}

export function abilityOptionsFor(data: Dataset, f: UtilityFilters): { id: string; name: string; n: number; role: Role }[] {
  const counts = new Map<string, number>();
  for (const c of data.casts) {
    if (c.t !== f.teamId || c.m !== f.map) continue;
    if (f.side !== 'both' && c.s !== f.side) continue;
    if (f.role !== 'all' && roleOf(c.b) !== f.role) continue;
    if (f.agent && c.a !== f.agent) continue;
    if (f.player && c.p !== f.player) continue;
    counts.set(c.b, (counts.get(c.b) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n, name: abilityName(id), role: roleOf(id) }));
}

export function agentOptionsFor(data: Dataset, f: UtilityFilters): { id: string; name: string; n: number }[] {
  const counts = new Map<string, number>();
  for (const c of data.casts) {
    if (c.t !== f.teamId || c.m !== f.map) continue;
    if (f.side !== 'both' && c.s !== f.side) continue;
    if (f.role !== 'all' && roleOf(c.b) !== f.role) continue;
    counts.set(c.a, (counts.get(c.a) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n, name: agentName(id) }));
}

export function utilityPlayerOptions(data: Dataset, f: UtilityFilters): { id: string; name: string; n: number }[] {
  const counts = new Map<string, number>();
  for (const c of data.casts) {
    if (c.t !== f.teamId || c.m !== f.map) continue;
    if (f.side !== 'both' && c.s !== f.side) continue;
    if (f.role !== 'all' && roleOf(c.b) !== f.role) continue;
    if (f.agent && c.a !== f.agent) continue;
    counts.set(c.p, (counts.get(c.p) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n, name: data.players[id]?.n || id }));
}

export function operatorPlayerOptions(data: Dataset, teamId: string, map: string, side: 'd' | 'a' | 'both', weapon: 'operator' | 'odin' | 'all'): { id: string; name: string; n: number; h: number }[] {
  const kills = new Map<string, number>();
  const holdRounds = new Map<string, Set<string>>();
  for (const k of data.kills) {
    if (k.t !== teamId || k.m !== map) continue;
    if (side !== 'both' && k.s !== side) continue;
    if (weapon !== 'all' && k.w !== weapon) continue;
    kills.set(k.p, (kills.get(k.p) || 0) + 1);
  }
  for (const h of data.holds) {
    if (h.t !== teamId || h.m !== map) continue;
    if (side !== 'both' && h.s !== side) continue;
    if (weapon !== 'all' && h.w !== weapon) continue;
    const s = holdRounds.get(h.p) || new Set<string>();
    s.add(`${h.g}:${h.r}`);
    holdRounds.set(h.p, s);
  }
  const ids = new Set<string>([...kills.keys(), ...holdRounds.keys()]);
  return [...ids]
    .map((id) => ({ id, name: data.players[id]?.n || id, n: kills.get(id) || 0, h: holdRounds.get(id)?.size || 0 }))
    .sort((a, b) => (b.n + b.h) - (a.n + a.h));
}
