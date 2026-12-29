import { Dataset } from '../types';
import { fmt, DEPTH_FORWARD, DEPTH_ANCHOR } from '../lib';
import { Card } from './ui';

export default function MethodologyView({ data }: { data: Dataset }) {
  const m = data.meta;
  return (
    <div className="method">
      <div className="stage-head">
        <div>
          <div className="eyebrow">How it works</div>
          <h2 className="stage-title">Methodology <span className="accent">&amp; evidence</span></h2>
          <p className="stage-sub">What SkyScout computes, how each number is produced, and where the data comes from.</p>
        </div>
      </div>

      <div className="mini-grid method-grid-4">
        <div className="kpi"><div className="kpi-label">Series</div><div className="kpi-value">{fmt(m.series_count)}</div><div className="kpi-sub">{m.date_from} → {m.date_to}</div></div>
        <div className="kpi"><div className="kpi-label">Games</div><div className="kpi-value">{fmt(m.game_count)}</div><div className="kpi-sub">{Object.keys(data.maps).length} maps in the map table</div></div>
        <div className="kpi"><div className="kpi-label">Rounds</div><div className="kpi-value">{fmt(m.round_count)}</div><div className="kpi-sub">with side + spawn data</div></div>
        <div className="kpi"><div className="kpi-label">Ability casts</div><div className="kpi-value">{fmt(m.cast_count)}</div><div className="kpi-sub">{fmt(m.kill_count)} OP/Odin kills · {fmt(m.hold_count)} holds</div></div>
      </div>

      {m.sample && (
        <div className="notice">
          <strong>Demo excerpt.</strong> This deployed build ships a small excerpt of {m.series_count} series ({fmt(m.game_count)} games) so the UI is clickable without redistributing the dataset.
          For the full corpus, clone the GRID starter data and run the pipeline locally — the app reads the generated JSON through <code>?data=</code> or the bundled local server.
        </div>
      )}

      <div className="method-grid">
        <Card title="1 · Read &amp; join">
          <p>
            The pipeline streams each GRID <code>events_&lt;series&gt;_grid.jsonl.zst</code> feed line by line. Every
            <code> player-used-ability</code> event is joined by <code>grid_event_id</code> to the matching entry in the
            VALORANT ability supplement, which carries the caster’s interpolated 3D position at the moment of the cast
            (5 Hz movement samples; 1 Hz for VCT Americas 2025, handled by the supplement’s quality rules).
          </p>
        </Card>
        <Card title="2 · Put it on the map">
          <p>
            GRID world coordinates (cm) are converted to minimap pixels with Riot’s map transform from
            valorant-api.com: <code>px = y · xMultiplier + xScalarToAdd</code>, <code>py = x · yMultiplier + yScalarToAdd</code> × 1024.
            Every hotspot is named by the nearest official map callout (300 callouts across the map set) so results read
            like coach language — “A Main”, “B Site”, “Mid Top”.
          </p>
        </Card>
        <Card title="3 · Round context">
          <p>
            Rounds come from <code>round-ended-freezetime</code> full-state snapshots: each round’s side assignments, player
            agents, round-start inventories (Operator/Odin possession) and spawn centroids. Round time is seconds after
            freeze time ends, so pre-round placements are labelled <strong>Setup</strong> and everything else is bucketed
            0–20 s, 20–40 s, 40–60 s, 60 s+.
          </p>
        </Card>
        <Card title="4 · Hotspots &amp; evidence">
          <p>
            Filtered casts are binned onto a 44 px grid (≈ 5–6 m per cell) and connected with 8-neighbour flood fill; each
            cluster is a hotspot ranked by share of casts. Every insight shows its sample: casts, distinct rounds, games and
            matches. <strong>High</strong> confidence = ≥ 20 casts, ≥ 10 rounds, ≥ 2 matches; <strong>Medium</strong> = ≥ 8 casts
            and ≥ 4 rounds; anything smaller is flagged as a <strong>thin sample</strong>. Confidence is <strong>sample-based,
            not share-based</strong> — it measures how much evidence and spread (rounds, games, matches) sits behind a pattern,
            so a 90% share from three casts is still thin. Insights are computed observations; the headline, wording and counter
            are generated from those numbers, never the other way round.
          </p>
        </Card>
        <Card title="5 · Operator profiler">
          <p>
            Kills are <code>player-killed-player</code> events whose weapon delta is <code>operator</code> or <code>odin</code>;
            sightlines are straight lines from the killer’s to the victim’s recorded position at the kill event — where the duel
            happened, not a pre-aim angle. <strong>Possession</strong> counts round-start inventories containing
            an Operator/Odin. <strong>Set-up depth</strong> is the distance in metres from the killing team’s spawn centroid
            (mean of the five player positions at the end of freeze time): forward ≥ {DEPTH_FORWARD} m, mid {DEPTH_ANCHOR}–{DEPTH_FORWARD} m,
            anchor &lt; {DEPTH_ANCHOR} m.
          </p>
        </Card>
        <Card title="6 · Data hygiene">
          <p>
            Only VALORANT series listed in <code>meta/games.csv</code> with <code>session_valid = True</code> are counted.
            Rolled-back games (<code>series-!started-game</code>) are dropped. The GRID data itself is never committed or
            redistributed — the pipeline writes a derived JSON to an ignored folder, and the local server feeds it to this UI.
            Hosted map imagery, callout points and transforms are from valorant-api.com (Riot Games assets, fan-project use).
          </p>
        </Card>
      </div>

      <Card title="Honest limits">
        <ul className="limits">
          <li><strong>No landing-location reconstruction.</strong> Placement heatmaps use the caster’s position at cast time (plus a soft density kernel), which is the truthful signal in the supplement. Ability landing spots and line-ups are not reconstructed.</li>
          <li><strong>Small slices are noisy.</strong> One map, one side and one agent can be a handful of rounds — confidence labels and round denominators are shown everywhere so a coach can judge before acting.</li>
          <li><strong>Proxied possession.</strong> Round-start inventory is a buy/possession proxy — it does not track mid-round pickups or drops.</li>
          <li><strong>Sample scope.</strong> The local full build in our demo covers the 130 VCT Americas 2025 + Masters Toronto series (322 games, 240,554 casts); the hosted demo is a 10-series Cloud9 excerpt. The pipeline accepts any subset of the GRID starter repo, including Game Changers and League of Legends feeds.</li>
        </ul>
      </Card>

      <Card title="Built with">
        <p className="builtwith">
          <span className="ev-chip">Python 3.12</span>
          <span className="ev-chip">zstandard</span>
          <span className="ev-chip">React 19</span>
          <span className="ev-chip">TypeScript</span>
          <span className="ev-chip">Vite</span>
          <span className="ev-chip">Canvas 2D</span>
          <span className="ev-chip">JetBrains PyCharm</span>
          <span className="ev-chip">GRID starter data</span>
          <span className="ev-chip">valorant-api.com</span>
        </p>
        <p className="muted-small">
          Source: <code>github.com/Enendugodwin/skyscout</code> · Data licence: hackathon-only, never redistributed ·
          Map assets © Riot Games via valorant-api.com; not endorsed by Riot Games or Cloud9.
        </p>
      </Card>
    </div>
  );
}
