import { useEffect, useMemo, useState } from 'react';
import { Dataset } from '../types';
import {
  Lookups, TimeWindow, runOperatorAnalysis, teamOptions, mapsForTeam, operatorPlayerOptions,
  TIME_WINDOWS, TIME_LABEL, timeBucket, depthLabel, DEPTH_FORWARD, DEPTH_ANCHOR, pctLabel, fmt,
} from '../lib';
import { agentName, agentColor } from '../abilities';
import MapCanvas from './MapCanvas';
import { Card, Field, SelectField, Segmented, Chips, InsightCard, BarRow, Empty, EvChip, Briefing, Collapsible, ActiveChips, AgentIcon } from './ui';

interface Props { data: Dataset; l: Lookups; defaultTeamId: string }

const BUCKET_COLOR: Record<string, string> = {
  setup: '#9aa0a6',
  '0-20': '#ff4655',
  '20-40': '#ffb84d',
  '40-60': '#3ee6b0',
  '60+': '#4cc9ff',
  all: '#9aa0a6',
};

function rgba(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16); const g = parseInt(h.slice(2, 4), 16); const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function bestOperatorSlice(data: Dataset, l: Lookups): { team: string; map: string } {
  const counts = new Map<string, { n: number; team: string; map: string }>();
  for (const k of data.kills) {
    if (k.s !== 'd' || k.w !== 'operator') continue;
    const key = `${k.t}|${k.m}`;
    const cur = counts.get(key) || { n: 0, team: k.t, map: k.m };
    cur.n += 1; counts.set(key, cur);
  }
  const all = [...counts.values()];
  const opp = all.filter((x) => !/^cloud9/i.test(l.teamName(x.team)));
  const pool = opp.length ? opp : all;
  pool.sort((a, b) => b.n - a.n);
  return pool[0] ? { team: pool[0].team, map: pool[0].map } : { team: '', map: '' };
}

export default function OperatorView({ data, l, defaultTeamId }: Props) {
  const initial = useMemo(() => {
    const b = bestOperatorSlice(data, l);
    return b.team ? b : { team: defaultTeamId, map: '' };
  }, [data, l, defaultTeamId]);
  const [teamId, setTeamId] = useState(initial.team);
  const [mapId, setMapId] = useState(initial.map);
  const [side, setSide] = useState<'d' | 'a' | 'both'>('d');
  const [weapon, setWeapon] = useState<'operator' | 'odin' | 'all'>('operator');
  const [player, setPlayer] = useState('');
  const [time, setTime] = useState<TimeWindow>('all');

  const teams = useMemo(() => teamOptions(data), [data]);
  const mapOpts = useMemo(() => mapsForTeam(data, teamId, 'both'), [data, teamId]);
  const map = mapOpts.some((m) => m.id === mapId) ? mapId : (mapOpts[0]?.id || Object.keys(data.maps)[0]);
  const mapMeta = data.maps[map];

  const playerOpts = useMemo(() => operatorPlayerOptions(data, teamId, map, side, weapon), [data, teamId, map, side, weapon]);
  const effPlayer = playerOpts.some((p) => p.id === player) ? player : '';

  const filters = { teamId, map, side, player: effPlayer, weapon, time };
  const res = useMemo(() => runOperatorAnalysis(data, l, filters), [data, l, teamId, map, side, effPlayer, weapon, time]);

  const teamName = l.teamName(teamId);
  const isSelf = /^cloud9/i.test(teamName);
  const weaponLabel = weapon === 'all' ? 'Operator + Odin' : weapon === 'operator' ? 'Operator' : 'Odin';

  const markers = res.kills.map((k) => ({ x: k.x, y: k.y, color: BUCKET_COLOR[timeBucket(k.rt)] || BUCKET_COLOR.all }));
  const lines = res.kills.map((k) => ({ x1: k.x, y1: k.y, x2: k.vx, y2: k.vy, color: rgba(BUCKET_COLOR[timeBucket(k.rt)] || BUCKET_COLOR.all, 0.45) }));

  const reset = () => { setSide('d'); setWeapon('operator'); setPlayer(''); setTime('all'); };

  const possessionPct = res.roundsTotal ? res.roundsWithHold / res.roundsTotal : 0;
  const sideTxt = side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides';
  const chips: { label: string; onRemove: () => void }[] = [];
  chips.push({ label: sideTxt, onRemove: () => { setSide('both'); setPlayer(''); } });
  chips.push({ label: weaponLabel, onRemove: () => { setWeapon('all'); setPlayer(''); } });
  if (effPlayer) chips.push({ label: l.playerName(effPlayer), onRemove: () => setPlayer('') });
  if (time !== 'all') chips.push({ label: TIME_LABEL[time], onRemove: () => setTime('all') });

  return (
    <div className="workspace">
      <aside className="filters" aria-label="Operator filters">
        <div className="filters-head">
          <span className="eyebrow">Filters</span>
          <button type="button" className="linkbtn" onClick={reset}>Reset</button>
        </div>

        <Collapsible title="Target" summary={`${teamName} · ${mapMeta?.name || ''}`}>
          <SelectField
            label="Team to scout"
            value={teamId}
            onChange={(v) => { setTeamId(v); setMapId(''); setPlayer(''); }}
            options={teams.map((t) => ({ value: t.id, label: t.name }))}
            hint={isSelf ? 'Self-scout — Cloud9’s own Operator habits' : 'Opponent scouting view'}
          />

          <Field label="Map" hint="Maps ordered by sample size">
            <div className="mapchips">
              {mapOpts.slice(0, 10).map((m) => (
                <button key={m.id} type="button" className={`mapchip${m.id === map ? ' active' : ''}`} aria-pressed={m.id === map} onClick={() => { setMapId(m.id); setPlayer(''); }}>
                  <span>{m.name}</span>
                  <span className="mapchip-n">{fmt(m.casts)}</span>
                </button>
              ))}
            </div>
          </Field>
        </Collapsible>

        <Collapsible title="Scope" summary={`${sideTxt} · ${weaponLabel} · ${TIME_LABEL[time]}`}>
          <Field label="Side">
            <Segmented ariaLabel="Side" value={side} onChange={(v) => { setSide(v); setPlayer(''); }} options={[
              { value: 'd', label: 'Defence' }, { value: 'a', label: 'Attack' }, { value: 'both', label: 'Both' },
            ]} />
          </Field>

          <Field label="Weapon">
            <Segmented ariaLabel="Weapon" value={weapon} onChange={(v) => { setWeapon(v); setPlayer(''); }} options={[
              { value: 'operator', label: 'Operator' }, { value: 'odin', label: 'Odin' }, { value: 'all', label: 'Both' },
            ]} />
          </Field>

          <Field label="Round time" hint="Seconds after freeze time ends">
            <Chips ariaLabel="Round time" value={time} onChange={setTime} options={TIME_WINDOWS.filter((w) => w.id !== 'setup').map((w) => ({ value: w.id, label: w.label }))} />
          </Field>
        </Collapsible>

        <Collapsible title="Holder" summary={effPlayer ? l.playerName(effPlayer) : 'All players'}>
          <SelectField label="Holder" value={effPlayer} onChange={setPlayer} options={[
            { value: '', label: 'All players' },
            ...playerOpts.map((p) => ({ value: p.id, label: `${p.name}${p.n ? ` · ${p.n} kills` : ''}${p.h ? ` · ${p.h} hold rounds` : ''}` })),
          ]} />
        </Collapsible>

        <div className="sidebar-note">
          <strong>Depth</strong> is measured in metres from the team’s spawn point (centroid at the end of freeze time):
          {' '}<span className="depth-forward">forward</span> ≥ {DEPTH_FORWARD} m, <span className="depth-mid">mid</span> {DEPTH_ANCHOR}–{DEPTH_FORWARD} m, <span className="depth-anchor">anchor</span> &lt; {DEPTH_ANCHOR} m.
        </div>
      </aside>

      <section className="stage">
        <div className="stage-head">
          <div>
            <div className="eyebrow">{isSelf ? 'Self-scout' : 'Opponent scout'} · Operator profiler</div>
            <h2 className="stage-title">{teamName} <span className="accent">on {mapMeta?.name}</span></h2>
            <p className="stage-sub">
              {weaponLabel} · {side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides'} · {TIME_LABEL[time]}
              {effPlayer ? ` · ${l.playerName(effPlayer)}` : ''}
            </p>
          </div>
          <div className="ev-row" aria-label="Sample evidence">
            <EvChip>{res.kills.length} OP kills</EvChip>
            <EvChip>{res.roundsWithKill}/{fmt(res.roundsTotal)} rounds</EvChip>
            <EvChip>{res.gamesWithKill} games</EvChip>
            <EvChip>{res.matchesWithKill} matches</EvChip>
          </div>
        </div>

        <ActiveChips
          items={chips}
          onClear={() => { setSide('both'); setWeapon('all'); setTime('all'); setPlayer(''); }}
        />

        <div className="kpi-row">
          <div className="kpi">
            <div className="kpi-label">{weaponLabel} kills</div>
            <div className="kpi-value">{fmt(res.kills.length)}</div>
            <div className="kpi-sub">{pctLabel(res.kills.length, Math.max(1, res.roundsTotal))} per round · {res.roundsWithKill} rounds</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Rounds with an OP kill</div>
            <div className="kpi-value">{pctLabel(res.roundsWithKill, res.roundsTotal)}</div>
            <div className="kpi-sub">{res.roundsWithKill} of {fmt(res.roundsTotal)} {side === 'both' ? '' : side === 'd' ? 'defence ' : 'attack '}rounds</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Operator possession</div>
            <div className="kpi-value">{pctLabel(res.roundsWithHold, res.roundsTotal)}</div>
            <div className="kpi-sub">{res.roundsWithHold} of {fmt(res.roundsTotal)} round-starts with {weapon === 'odin' ? 'an Odin' : 'an OP'}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Average set-up depth</div>
            <div className="kpi-value">{res.depth.n ? `${Math.round(res.depth.avg)} m` : '—'}</div>
            <div className="kpi-sub">{res.depth.n ? depthLabel(res.depth.avg) : 'not enough located kills'}</div>
          </div>
        </div>

        {res.insights[0] && (
          <Briefing
            ins={res.insights[0]}
            tag="Operator briefing"
            context={`${teamName} · ${mapMeta?.name} · ${weaponLabel} · ${side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides'} · ${TIME_LABEL[time]}`}
            onDrill={() => document.querySelector('.map-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          />
        )}

        <div className="main-grid">
          <Card className="map-card" title="Operator kill map" right={<span className="muted-small">killer → victim sightline</span>}>
            {res.kills.length === 0 ? (
              <Empty>
                No {weaponLabel} kills match this slice.
                Try <button type="button" className="linkbtn inline" onClick={() => { setTime('all'); setSide('both'); }}>widening the filters</button>.
              </Empty>
            ) : (
              <>
                <MapCanvas
                  imgUrl={`./${mapMeta?.img || ''}`}
                  mapName={mapMeta?.name || map}
                  markers={markers}
                  lines={lines}
                  showHeat={false}
                  showDots={false}
                />
                <div className="map-foot">
                  <div className="dotlegend">
                    {(['0-20', '20-40', '40-60', '60+'] as TimeWindow[]).map((b) => (
                      <span key={b} className="dotlegend-item"><i style={{ background: BUCKET_COLOR[b] }} />{TIME_LABEL[b]}</span>
                    ))}
                  </div>
                </div>
                <div className="map-readout">
                  <div className="readout-hint">
                    {res.kills.length} kill{res.kills.length === 1 ? '' : 's'} plotted · ring = kill position, line = shot to the victim · colour = time into the round.
                    {res.killSideSplit.d + res.killSideSplit.a > 0 && (
                      <> Defence: {pctLabel(res.killSideSplit.d, res.killSideSplit.d + res.killSideSplit.a)} · Attack: {pctLabel(res.killSideSplit.a, res.killSideSplit.d + res.killSideSplit.a)}.</>
                    )}
                  </div>
                </div>
              </>
            )}
          </Card>

          <div className="side-col">
            <Card title={<><span className="spark">✦</span> Operator profile notes</>} right={<span className="auto-badge">auto-generated from evidence</span>} className="notes-card">
              {res.insights.length === 0 ? (
                <Empty>Pick a slice with Operator kills to generate notes.</Empty>
              ) : res.insights.length === 1 ? (
                <Empty>That’s the headline call for this slice — widen a filter (all round times, both sides, or both weapons) to surface supporting notes.</Empty>
              ) : (
                <div className="insight-list">
                  {res.insights.slice(1).map((ins) => <InsightCard key={ins.id} ins={ins} />)}
                </div>
              )}
            </Card>

            <Card title="Operator holders" right={<span className="muted-small">click a row to filter</span>}>
              {res.holders.length === 0 ? <Empty>No Operator holds or kills in this slice.</Empty> : (
                <div className="htable htable-holders" role="table" aria-label="Operator holders">
                  <div className="htable-row htable-head" role="row">
                    <span>Player</span><span>Agent</span><span>Kills</span><span>Hold rounds</span><span>Avg depth</span><span>Pattern</span>
                  </div>
                  {res.holders.slice(0, 6).map((h) => {
                    const topBucket = Object.entries(h.buckets).sort((a, b) => b[1] - a[1])[0]?.[0];
                    return (
                      <button key={h.id} type="button" role="row" className={`htable-row${effPlayer === h.id ? ' active' : ''}`} onClick={() => setPlayer(effPlayer === h.id ? '' : h.id)}>
                        <span className="hplayer"><AgentIcon agent={h.agents[0]?.agent} size={22} />{h.name}</span>
                        <span>{h.agents[0] ? agentName(h.agents[0].agent) : '—'}</span>
                        <span>{h.kills}</span>
                        <span>{h.holdRounds}</span>
                        <span>{h.avgDepth != null ? `${Math.round(h.avgDepth)} m` : '—'}</span>
                        <span className="hutil">{topBucket ? TIME_LABEL[topBucket] : '—'}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </div>

        <div className="mini-grid">
          <Card title="Time to kill" right={<span className="muted-small">{res.kills.length} kills</span>}>
            <div className="barlist">
              {res.timeBuckets.map((b) => (
                <BarRow key={b.id} label={b.label} value={b.n} right={`${b.n} · ${pctLabel(b.n, res.kills.length)}`} share={b.share} color={BUCKET_COLOR[b.id]} />
              ))}
            </div>
          </Card>
          <Card title="Set-up depth" right={<span className="muted-small">from own spawn centroid</span>}>
            {res.depth.n === 0 ? <Empty>Not enough located kills.</Empty> : (
              <div className="barlist">
                <BarRow label={`Forward (≥ ${DEPTH_FORWARD} m)`} value={res.depth.forward} right={`${res.depth.forward} · ${pctLabel(res.depth.forward, res.depth.n)}`} share={res.depth.forward / res.depth.n} color="#ff4655" />
                <BarRow label={`Mid (${DEPTH_ANCHOR}–${DEPTH_FORWARD} m)`} value={res.depth.mid} right={`${res.depth.mid} · ${pctLabel(res.depth.mid, res.depth.n)}`} share={res.depth.mid / res.depth.n} color="#ffb84d" />
                <BarRow label={`Anchor (< ${DEPTH_ANCHOR} m)`} value={res.depth.anchor} right={`${res.depth.anchor} · ${pctLabel(res.depth.anchor, res.depth.n)}`} share={res.depth.anchor / res.depth.n} color="#3ee6b0" />
                <div className="depth-avg">Average depth <strong>{Math.round(res.depth.avg)} m</strong> · {depthLabel(res.depth.avg)}</div>
              </div>
            )}
          </Card>
          <Card title="Side split & possession" right={<span className="muted-small">all round times</span>}>
            <div className="barlist">
              <BarRow label="OP kills on defence" value={res.killSideSplit.d} right={`${res.killSideSplit.d} · ${pctLabel(res.killSideSplit.d, res.killSideSplit.d + res.killSideSplit.a)}`} share={res.killSideSplit.d / Math.max(1, res.killSideSplit.d + res.killSideSplit.a)} color="#4cc9ff" />
              <BarRow label="OP kills on attack" value={res.killSideSplit.a} right={`${res.killSideSplit.a} · ${pctLabel(res.killSideSplit.a, res.killSideSplit.d + res.killSideSplit.a)}`} share={res.killSideSplit.a / Math.max(1, res.killSideSplit.d + res.killSideSplit.a)} color="#a99bff" />
              <BarRow label="Rounds holding an OP/Odin" value={res.roundsWithHold} right={`${res.roundsWithHold} · ${pctLabel(res.roundsWithHold, res.roundsTotal)}`} share={possessionPct} color="#3ee6b0" />
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
