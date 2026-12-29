export interface Callout {
  n: string; // region name
  s: string; // super region: A / B / C / Mid / Attacker Side / Defender Side
  x: number;
  y: number;
}

export interface MapMeta {
  name: string;
  img: string;
  xm: number;
  ym: number;
  xs: number;
  ys: number;
  callouts: Callout[];
}

export interface Team {
  id: string;
  name: string;
}

export interface PlayerInfo {
  n: string;
  t: string;
}

export interface Game {
  id: string;
  s: string; // series id
  d: string; // date (YYYY-MM-DD)
  e: string; // event
  m: string; // map
  p: string; // patch
  t1: string;
  t2: string;
  s1: number;
  s2: number;
  w: string; // winner team id
  st: string; // stage
}

export interface Round {
  g: string; // game id
  n: number; // round number
  a: string; // attacker team id
  d: string; // defender team id
  w: string; // winner team id
  sp?: { a?: [number, number]; d?: [number, number] }; // spawn centroids in minimap px
}

export interface Cast {
  g: string;
  m: string;
  r: number;
  t: string;
  p: string;
  a: string; // agent
  b: string; // ability
  s: 'a' | 'd';
  x: number;
  y: number;
  rt: number | null; // seconds from end of freeze time (negative = pre-round)
}

export interface Kill {
  g: string;
  m: string;
  r: number;
  t: string;
  p: string;
  a: string;
  s: 'a' | 'd';
  w: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  vp: string;
  vt: string;
  va: string;
  rt: number | null;
}

export interface Hold {
  g: string;
  m: string;
  r: number;
  t: string;
  p: string;
  a: string;
  s: 'a' | 'd';
  w: string;
}

export interface DatasetMeta {
  generated_at: string;
  source: string;
  sample: boolean;
  series: string[];
  series_count: number;
  game_count: number;
  round_count: number;
  cast_count: number;
  kill_count: number;
  hold_count: number;
  events: string[];
  date_from: string;
  date_to: string;
}

export interface Dataset {
  meta: DatasetMeta;
  maps: Record<string, MapMeta>;
  teams: Team[];
  players: Record<string, PlayerInfo>;
  games: Game[];
  rounds: Round[];
  casts: Cast[];
  kills: Kill[];
  holds: Hold[];
}
