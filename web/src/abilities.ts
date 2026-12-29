// Ability -> role taxonomy for the scouting filters.
// "placeable" = set-and-forget sentinel-style utility called out in the brief
// (Cypher trips, Killjoy bots/turret, Chamber trips, Deadlock sensor, Vyse vine).

export type Role = 'placeable' | 'recon' | 'smoke' | 'flash' | 'stall' | 'other';

export const ROLE_LABEL: Record<Role, string> = {
  placeable: 'Placeable',
  recon: 'Recon',
  smoke: 'Smoke',
  flash: 'Flash',
  stall: 'Walls & stall',
  other: 'Other utility',
};

export const ROLE_HINT: Record<Role, string> = {
  placeable: 'Traps, bots and tripwires — Cypher, Killjoy, Chamber, Deadlock, Vyse',
  recon: 'Information-gathering utility — Sova, Fade, Cypher cam, Tejo drone, Skye',
  smoke: 'Vision-blocking smoke placement',
  flash: 'Flash / nearsight setups',
  stall: 'Walls, area denial and space-taking utility',
  other: 'Mobility, damage and signature utility',
};

const PLACEABLE = new Set([
  'trapwire', 'cyber-cage', 'alarmbot', 'turret', 'trademark', 'sonic-sensor', 'razorvine',
]);

const RECON = new Set([
  'recon-bolt', 'owl-drone', 'spycam', 'haunt', 'prowler', 'stealth-drone', 'trailblazer', 'guided-salvo',
]);

const SMOKE = new Set([
  'dark-cover', 'stars', 'toxic-screen', 'sky-smoke', 'cloudburst', 'ruse', 'viper\'s-pit', 'cove', 'cascade',
]);

const FLASH = new Set([
  'paranoia', 'arc-rose', 'blindside', 'flashpoint', 'flash-drive', 'guiding-light', 'curveball', 'dizzy', 'leer', 'fakeout',
]);

const STALL = new Set([
  'shear', 'barrier-mesh', 'barrier-orb', 'steel-garden', 'gravnet', 'snake-bite', 'incendiary', 'hot-hands', 'blaze',
  'poison-cloud', 'nanoswarm', 'mosh-pit', 'fast-lane', 'high-tide', 'armageddon', 'aftershock', 'saturate', 'slow-orb',
  'gravity-well', 'frag-ment', 'undercut', 'meddle', 'seize', 'shock-bolt', 'nova-pulse', 'boom-bot',
]);

export function roleOf(ability: string): Role {
  const a = (ability || '').toLowerCase();
  if (PLACEABLE.has(a)) return 'placeable';
  if (RECON.has(a)) return 'recon';
  if (SMOKE.has(a)) return 'smoke';
  if (FLASH.has(a)) return 'flash';
  if (STALL.has(a)) return 'stall';
  return 'other';
}

export const AGENT_DISPLAY: Record<string, string> = {
  'kay/o': 'KAY/O', killjoy: 'Killjoy', 'iso': 'Iso', 'viper': 'Viper', 'gekko': 'Gekko', 'waylay': 'Waylay',
  'tejo': 'Tejo', 'clove': 'Clove', 'deadlock': 'Deadlock', 'vyse': 'Vyse', 'fade': 'Fade', 'harbor': 'Harbor',
  'astra': 'Astra', 'breach': 'Breach', 'brimstone': 'Brimstone', 'chamber': 'Chamber', 'cypher': 'Cypher',
  'jett': 'Jett', 'neon': 'Neon', 'omen': 'Omen', 'phoenix': 'Phoenix', 'raze': 'Raze', 'reyna': 'Reyna',
  'sage': 'Sage', 'skye': 'Skye', 'sova': 'Sova', 'yoru': 'Yoru',
};

const ABILITY_DISPLAY: Record<string, string> = {
  trapwire: 'Trapwire', 'cyber-cage': 'Cyber Cage', alarmbot: 'Alarm Bot', turret: 'Turret',
  trademark: 'Trademark', 'sonic-sensor': 'Sonic Sensor', razorvine: 'Razorvine', 'recon-bolt': 'Recon Bolt',
  'owl-drone': 'Owl Drone', spycam: 'Spycam', haunt: 'Haunt', prowler: 'Prowler', 'stealth-drone': 'Stealth Drone',
  'dark-cover': 'Dark Cover', stars: 'Nebula (Stars)', 'sky-smoke': 'Sky Smoke', 'toxic-screen': 'Toxic Screen',
  cloudburst: 'Cloudburst', ruse: 'Ruse', "viper's-pit": "Viper's Pit", 'shear': 'Shear', 'barrier-mesh': 'Barrier Mesh',
  'barrier-orb': 'Barrier Orb', 'steel-garden': 'Steel Garden', gravnet: 'Gravnet', 'snake-bite': 'Snake Bite',
  'nanoswarm': 'Nanoswarm', 'fast-lane': 'Fast Lane', 'high-tide': 'High Tide', 'arc-rose': 'Arc Rose',
  'flashpoint': 'Flashpoint', 'flash-drive': 'Flash Drive', 'guiding-light': 'Guiding Light', 'blindside': 'Blindside',
  paranoia: 'Paranoia', 'headhunter': 'Headhunter', 'rendezvous': 'Rendezvous', 'seize': 'Seize', 'haunt ': 'Haunt',
};

export function agentName(agent: string): string {
  const a = (agent || '').toLowerCase();
  return AGENT_DISPLAY[a] || (a ? a.slice(0, 1).toUpperCase() + a.slice(1) : 'Unknown');
}

export function abilityName(ability: string): string {
  const a = (ability || '').toLowerCase();
  if (ABILITY_DISPLAY[a]) return ABILITY_DISPLAY[a];
  return a
    .split(/[-_ ]/)
    .filter(Boolean)
    .map((w) => w.slice(0, 1).toUpperCase() + w.slice(1))
    .join(' ');
}

// Distinct hues for ability scatter / breakdowns (agent-select palette).
export const ABILITY_COLORS = [
  '#4cc9ff', '#ff4655', '#3ee6b0', '#ffb84d', '#a99bff', '#ff8a4c', '#ff7a9a', '#ffd166', '#5eead4', '#ff9f6e',
  '#93c5fd', '#ff6a5e',
];

export const SIDE_LABEL: Record<string, string> = { d: 'Defence', a: 'Attack', both: 'Both sides' };

export const ROLE_COLOR: Record<Role, string> = {
  placeable: '#4cc9ff',
  recon: '#a99bff',
  smoke: '#9aa0a6',
  flash: '#ffb84d',
  stall: '#ff8a4c',
  other: '#6f747c',
};

const AGENT_COLORS = ['#4cc9ff', '#ff4655', '#3ee6b0', '#ffb84d', '#a99bff', '#ff8a4c', '#ff7a9a', '#5eead4'];

export function agentColor(index: number): string {
  return AGENT_COLORS[Math.abs(index) % AGENT_COLORS.length];
}

const slugify = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const AGENT_ICON_ALIAS: Record<string, string> = { 'kay/o': 'kay-o' };

export function agentIcon(agent: string): string {
  const a = (agent || '').toLowerCase();
  return `icons/agents/${AGENT_ICON_ALIAS[a] || slugify(a)}.png`;
}

const ABILITY_ICON_ALIAS: Record<string, string> = {
  stars: 'nebula',
  'nebula-dissipate': 'nebula',
  "hunter's-fury": 'hunter-s-fury',
  "viper's-pit": 'viper-s-pit',
  'light-speed': 'lightspeed',
  cascade: 'high-tide',
};

const NO_ABILITY_ICON = new Set(['armageddon', 'special-delivery']);

export function abilityIcon(ability: string): string | null {
  const a = (ability || '').toLowerCase();
  if (NO_ABILITY_ICON.has(a)) return null;
  return `icons/abilities/${ABILITY_ICON_ALIAS[a] || slugify(a)}.png`;
}
