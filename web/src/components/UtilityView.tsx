import { useEffect, useMemo, useState } from 'react';
import { Dataset } from '../types';
import {
  Lookups, UtilityFilters, TimeWindow, runUtilityAnalysis, teamOptions, mapsForTeam,
  abilityOptionsFor, agentOptionsFor, utilityPlayerOptions, TIME_WINDOWS, TIME_LABEL, bestUtilitySlice,
} from '../lib';
import {
  abilityName, agentName, roleOf, Role, ROLE_LABEL, ROLE_HINT, ABILITY_COLORS, agentColor,
} from '../abilities';
import MapCanvas from './MapCanvas';
import { Card, Field, SelectField, Segmented, Chips, InsightCard, BarRow, Empty, EvChip, Briefing, Collapsible, ActiveChips, AgentIcon, AbilityIcon } from './ui';
import { pctLabel, fmt } from '../lib';

interface Props { data: Dataset; l: Lookups; defaultTeamId: string }

const ROLES: (Role | 'all')[] = ['all', 'placeable', 'recon', 'smoke', 'flash', 'stall', 'other'];

export default function UtilityView({ data, l, defaultTeamId }: Props) {
  const initial = useMemo(() => {
    const b = bestUtilitySlice(data, l);
    return b.team ? b : { team: defaultTeamId, map: '' };
  }, [data, l, defaultTeamId]);
  const [teamId, setTeamId] = useState(initial.team);
  const [mapId, setMapId] = useState(initial.map);
  const [side, setSide] = useState<'d' | 'a' | 'both'>('d');
  const [role, setRole] = useState<Role | 'all'>('placeable');
  const [agent, setAgent] = useState('');
  const [ability, setAbility] = useState('');
  const [player, setPlayer] = useState('');
  const [time, setTime] = useState<TimeWindow>('all');
  const [view, setView] = useState<'heat' | 'scatter' | 'both'>('heat');
  const [activeHotspot, setActiveHotspot] = useState<number | null>(null);
  const [hoverHotspot, setHoverHotspot] = useState<number | null>(null);

  const teams = useMemo(() => teamOptions(data), [data]);
  const mapOpts = useMemo(() => mapsForTeam(data, teamId, side), [data, teamId, side]);
  const map = mapOpts.some((m) => m.id === mapId) ? mapId : (mapOpts[0]?.id || Object.keys(data.maps)[0]);
  const mapMeta = data.maps[map];

  // effective filter values that still exist for the current scope
  const agentOpts = useMemo(() => agentOptionsFor(data, { teamId, map, side, role, agent: '', ability: '', player: '', time }), [data, teamId, map, side, role]);
  const effAgent = agentOpts.some((a) => a.id === agent) ? agent : '';
  const abilityOpts = useMemo(() => abilityOptionsFor(data, { teamId, map, side, role, agent: effAgent, ability: '', player: '', time }), [data, teamId, map, side, role, effAgent]);
  const effAbility = abilityOpts.some((a) => a.id === ability) ? ability : '';
  const playerOpts = useMemo(() => utilityPlayerOptions(data, { teamId, map, side, role, agent: effAgent, ability: effAbility, player: '', time }), [data, teamId, map, side, role, effAgent, effAbility]);
  const effPlayer = playerOpts.some((p) => p.id === player) ? player : '';

  const filters: UtilityFilters = { teamId, map, side, role, agent: effAgent, ability: effAbility, player: effPlayer, time };
  const res = useMemo(() => runUtilityAnalysis(data, l, filters), [data, l, teamId, map, side, role, effAgent, effAbility, effPlayer, time]);

  useEffect(() => { setActiveHotspot(null); }, [teamId, map, side, role, effAgent, effAbility, effPlayer, time]);

  const teamName = l.teamName(teamId);
  const isSelf = /^cloud9/i.test(teamName);
  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of data.casts) {
      if (c.t !== teamId || c.m !== map) continue;
      if (side !== 'both' && c.s !== side) continue;
      if (effAgent && c.a !== effAgent) continue;
      if (effPlayer && c.p !== effPlayer) continue;
      const r = roleOf(c.b);
      counts[r] = (counts[r] || 0) + 1;
      counts.all = (counts.all || 0) + 1;
    }
    return counts;
  }, [data, teamId, map, side, effAgent, effPlayer]);

  const shownHotspot = activeHotspot ?? hoverHotspot;
  const topAbilities = res.byAbility.slice(0, 8);
  const abilityColor = (ab: string) => ABILITY_COLORS[Math.max(0, topAbilities.findIndex((x) => x.ability === ab)) % ABILITY_COLORS.length];
  const dots = res.casts.map((c) => ({ x: c.x, y: c.y, color: abilityColor(c.b) }));

  const reset = () => { setSide('d'); setRole('placeable'); setAgent(''); setAbility(''); setPlayer(''); setTime('all'); };

  const chips: { label: string; onRemove: () => void }[] = [];
  chips.push({ label: side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides', onRemove: () => setSide('both') });
  chips.push({ label: role === 'all' ? 'All utility' : ROLE_LABEL[role], onRemove: () => { setRole('all'); setAgent(''); setAbility(''); setPlayer(''); } });
  if (effAgent) chips.push({ label: agentName(effAgent), onRemove: () => { setAgent(''); setAbility(''); setPlayer(''); } });
  if (effAbility) chips.push({ label: abilityName(effAbility), onRemove: () => { setAbility(''); setPlayer(''); } });
  if (effPlayer) chips.push({ label: l.playerName(effPlayer), onRemove: () => setPlayer('') });
  if (time !== 'all') chips.push({ label: TIME_LABEL[time], onRemove: () => setTime('all') });

  const sideLabelTxt = side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides';
  const roleLabelTxt = role === 'all' ? 'All utility' : ROLE_LABEL[role];

  return (
    <div className="workspace">
      <aside className="filters" aria-label="Utility filters">
        <div className="filters-head">
          <span className="eyebrow">Filters</span>
          <button type="button" className="linkbtn" onClick={reset}>Reset</button>
        </div>

        <Collapsible title="Target" summary={`${teamName} · ${mapMeta?.name || ''}`}>
          <SelectField
            label="Team to scout"
            value={teamId}
            onChange={(v) => { setTeamId(v); setMapId(''); setAgent(''); setAbility(''); setPlayer(''); }}
            options={teams.map((t) => ({ value: t.id, label: t.name }))}
            hint={isSelf ? 'Self-scout — Cloud9’s own tendencies' : 'Opponent scouting view'}
          />

          <Field label="Map" hint="Maps ordered by sample size">
            <div className="mapchips">
              {mapOpts.slice(0, 10).map((m) => (
                <button key={m.id} type="button" className={`mapchip${m.id === map ? ' active' : ''}`} aria-pressed={m.id === map} onClick={() => setMapId(m.id)}>
                  <span>{m.name}</span>
                  <span className="mapchip-n">{fmt(m.casts)}</span>
                </button>
              ))}
            </div>
          </Field>
        </Collapsible>

        <Collapsible title="Scope" summary={`${sideLabelTxt} · ${TIME_LABEL[time]}`}>
          <Field label="Side">
            <Segmented ariaLabel="Side" value={side} onChange={(v) => { setSide(v); }} options={[
              { value: 'd', label: 'Defence' }, { value: 'a', label: 'Attack' }, { value: 'both', label: 'Both' },
            ]} />
          </Field>

          <Field label="Round time" hint="Seconds after freeze time ends (Setup = placed before the round starts)">
            <Chips ariaLabel="Round time" value={time} onChange={setTime} options={TIME_WINDOWS.map((w) => ({ value: w.id, label: w.label }))} />
          </Field>
        </Collapsible>

        <Collapsible title="Utility & player" summary={roleLabelTxt}>
          <Field label="Utility type" hint={role === 'all' ? 'All abilities in the supplementary feed' : ROLE_HINT[role]}>
            <div className="rolelist">
              {ROLES.map((r) => (
                <button key={r} type="button" className={`rolechip${role === r ? ' active' : ''}`} aria-pressed={role === r} onClick={() => { setRole(r); setAgent(''); setAbility(''); setPlayer(''); }}>
                  <span className={`roledot role-${r}`} />
                  <span className="rolechip-label">{r === 'all' ? 'All utility' : ROLE_LABEL[r]}</span>
                  <span className="rolechip-n">{fmt(roleCounts[r] || 0)}</span>
                </button>
              ))}
            </div>
          </Field>

          <SelectField label="Agent" value={effAgent} onChange={(v) => { setAgent(v); setAbility(''); setPlayer(''); }} options={[
            { value: '', label: `All agents` },
            ...agentOpts.map((a) => ({ value: a.id, label: `${a.name} (${a.n})` })),
          ]} />

          <SelectField label="Ability" value={effAbility} onChange={(v) => { setAbility(v); setPlayer(''); }} options={[
            { value: '', label: 'All abilities' },
            ...abilityOpts.map((a) => ({ value: a.id, label: `${a.name} (${a.n})` })),
          ]} />

          <SelectField label="Player" value={effPlayer} onChange={setPlayer} options={[
            { value: '', label: 'All players' },
            ...playerOpts.map((p) => ({ value: p.id, label: `${p.name} (${p.n})` })),
          ]} />
        </Collapsible>

        <div className="sidebar-note">
          <strong>{isSelf ? 'Self-scout' : 'Scout target'}:</strong> {teamName} · {mapMeta?.name} · {side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides'}.
          {' '}Evidence updates live with every filter.
        </div>
      </aside>

      <section className="stage">
        <div className="stage-head">
          <div>
            <div className="eyebrow">{isSelf ? 'Self-scout' : 'Opponent scout'} · Utility placement</div>
            <h2 className="stage-title">{teamName} <span className="accent">on {mapMeta?.name}</span></h2>
            <p className="stage-sub">
              {abilityName(effAbility || '') !== '' ? `${abilityName(effAbility)} · ` : role === 'all' ? '' : `${ROLE_LABEL[role]} · `}
              {side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides'} · {TIME_LABEL[time]}
            </p>
          </div>
          <div className="ev-row" aria-label="Sample evidence">
            <EvChip>{fmt(res.casts.length)} casts</EvChip>
            <EvChip>{res.roundsWithCasts}/{fmt(res.roundsTotal)} rounds</EvChip>
            <EvChip>{res.gamesWithCasts} games</EvChip>
            <EvChip>{res.matchesWithCasts} matches</EvChip>
          </div>
        </div>

        <ActiveChips
          items={chips}
          onClear={() => { setSide('both'); setRole('all'); setTime('all'); setAgent(''); setAbility(''); setPlayer(''); }}
        />

        {res.insights[0] && (
          <Briefing
            ins={res.insights[0]}
            tag={side === 'd' ? 'Defensive gameplan' : side === 'a' ? 'Attacking gameplan' : 'Scouting briefing'}
            context={`${teamName} · ${mapMeta?.name} · ${side === 'd' ? 'Defence' : side === 'a' ? 'Attack' : 'Both sides'} · ${role === 'all' ? 'All utility' : ROLE_LABEL[role]} · ${TIME_LABEL[time]}`}
            onDrill={res.hotspots.length ? () => {
              setActiveHotspot(res.hotspots[0].id);
              setView((v) => (v === 'scatter' ? 'both' : v));
              window.setTimeout(() => document.querySelector('.map-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
            } : undefined}
          />
        )}

        <div className="main-grid">
          <Card className="map-card" title="Placement heatmap" right={
            <div className="viewtoggle" role="group" aria-label="Map overlay">
              {(['heat', 'scatter', 'both'] as const).map((v) => (
                <button key={v} type="button" className={`viewbtn${view === v ? ' active' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>
                  {v === 'heat' ? 'Heatmap' : v === 'scatter' ? 'Scatter' : 'Both'}
                </button>
              ))}
            </div>
          }>
            {res.casts.length === 0 ? (
              <Empty>
                No {role === 'all' ? 'utility' : ROLE_LABEL[role].toLowerCase()} casts match this slice.
                Try <button type="button" className="linkbtn inline" onClick={() => { setTime('all'); setRole('all'); }}>widening the filters</button>.
              </Empty>
            ) : (
              <>
                <MapCanvas
                  imgUrl={`./${mapMeta?.img || ''}`}
                  mapName={mapMeta?.name || map}
                  heatPoints={res.casts}
                  dots={dots}
                  showHeat={view !== 'scatter'}
                  showDots={view !== 'heat'}
                  hotspots={res.hotspots}
                  activeHotspot={activeHotspot}
                  onHotspotClick={setActiveHotspot}
                  onHotspotHover={setHoverHotspot}
                />
                <div className="map-foot">
                  <div className={`heatlegend${view === 'scatter' ? ' dim' : ''}`}>
                    <span>Low</span><i className="heatscale" /><span>High density</span>
                  </div>
                  {view !== 'heat' && topAbilities.length > 0 && (
                    <div className="dotlegend">
                      {topAbilities.slice(0, 5).map((a) => (
                        <span key={a.ability} className="dotlegend-item"><i style={{ background: abilityColor(a.ability) }} />{abilityName(a.ability)}</span>
                      ))}
                    </div>
                  )}
                </div>
                {res.hotspots.length > 0 && (
                  <div className="map-readout">
                    {shownHotspot ? (
                      (() => {
                        const h = res.hotspots.find((x) => x.id === shownHotspot);
                        if (!h) return null;
                        return (
                          <div className="readout-body">
                            <span className="readout-num">#{h.id}</span>
                            <div>
                              <div className="readout-title">{h.callout} — {pctLabel(h.count, res.casts.length)} of casts</div>
                              <div className="readout-sub">
                                {h.count} casts · {h.rounds} rounds · {h.games} games · {h.matches} matches
                                {h.abilities[0] ? ` · mainly ${abilityName(h.abilities[0].ability)}` : ''}
                                {h.agents[0] ? ` on ${agentName(h.agents[0].agent)}` : ''}
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="readout-hint">Showing {res.hotspots.length} hotspot{res.hotspots.length === 1 ? '' : 's'} — top cluster holds {pctLabel(res.hotspots[0].count, res.casts.length)} of casts at {res.hotspots[0].callout}. Click a pin for evidence.</div>
                    )}
                  </div>
                )}
              </>
            )}
          </Card>

          <div className="side-col">
            <Card title={<><span className="spark">✦</span> Scout notes</>} right={<span className="auto-badge">auto-generated from evidence</span>} className="notes-card">
              {res.insights.length === 0 ? (
                <Empty>Pick a slice with casts to generate scouting notes.</Empty>
              ) : res.insights.length === 1 ? (
                <Empty>That’s the headline call for this slice — widen a filter (all round times, both sides, or all utility) to surface supporting notes.</Empty>
              ) : (
                <div className="insight-list">
                  {res.insights.slice(1).map((ins) => <InsightCard key={ins.id} ins={ins} />)}
                </div>
              )}
            </Card>

            <Card title="Hotspot ranking" right={<span className="muted-small">grid-clustered · 44px cells</span>}>
              {res.hotspots.length === 0 ? <Empty>No clusters for this slice.</Empty> : (
                <div className="htable" role="table" aria-label="Hotspot ranking">
                  <div className="htable-row htable-head" role="row">
                    <span>#</span><span>Location (nearest callout)</span><span>Share</span><span>Casts</span><span>Rounds</span><span>Main utility</span>
                  </div>
                  {res.hotspots.map((h) => (
                    <button key={h.id} type="button" role="row" className={`htable-row${activeHotspot === h.id ? ' active' : ''}`} onClick={() => setActiveHotspot(activeHotspot === h.id ? null : h.id)}>
                      <span className="hrank">{h.id}</span>
                      <span className="hcall">{h.callout}</span>
                      <span className="hshare"><i style={{ width: `${Math.max(6, h.share * 100)}%` }} />{pctLabel(h.count, res.casts.length)}</span>
                      <span>{h.count}</span>
                      <span>{h.rounds}</span>
                      <span className="hutil">{h.abilities[0] ? <><AbilityIcon ability={h.abilities[0].ability} size={16} /> {abilityName(h.abilities[0].ability)}</> : '—'}</span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>

        <div className="mini-grid">
          <Card title="Ability mix" right={<span className="muted-small">{fmt(res.casts.length)} casts</span>}>
            {topAbilities.length === 0 ? <Empty>—</Empty> : (
              <div className="barlist">
                {topAbilities.slice(0, 6).map((a) => (
                  <BarRow key={a.ability} label={<span className="barwithicon"><AbilityIcon ability={a.ability} />{abilityName(a.ability)}</span>} value={a.n} right={`${a.n} · ${pctLabel(a.n, res.casts.length)}`} share={a.share} color={abilityColor(a.ability)} />
                ))}
              </div>
            )}
          </Card>
          <Card title="Who casts it" right={<span className="muted-small">agents</span>}>
            {res.byAgent.length === 0 ? <Empty>—</Empty> : (
              <div className="barlist">
                {res.byAgent.slice(0, 6).map((a, i) => (
                  <BarRow key={a.agent} label={<span className="barwithicon"><AgentIcon agent={a.agent} />{agentName(a.agent)}</span>} value={a.n} right={`${a.n} · ${pctLabel(a.n, res.casts.length)}`} share={a.share} color={agentColor(i)} />
                ))}
              </div>
            )}
          </Card>
          <Card title="Round timing" right={<span className="muted-small">{res.roundsWithCasts} rounds with casts</span>}>
            <div className="barlist">
              {res.timeBuckets.map((b) => (
                <BarRow key={b.id} label={b.label} value={b.n} right={`${b.n} · ${pctLabel(b.n, res.casts.length)}`} share={b.share} color={({ setup: '#3ee6b0', '0-20': '#ff4655', '20-40': '#ffb84d', '40-60': '#4cc9ff', '60+': '#a99bff' } as Record<string, string>)[b.id] || '#4cc9ff'} />
              ))}
            </div>
          </Card>
        </div>

        {res.byPlayer.length > 0 && (
          <div className="footline">
            <span className="eyebrow">Top casters</span>
            {res.byPlayer.map((p) => <span key={p.id} className="ev-chip">{p.name} · {p.n} casts</span>)}
            <span className="footline-note">Round denominators: {res.roundsTotal ? fmt(res.roundsTotal) : 0} rounds for {teamName} on {mapMeta?.name} ({side === 'd' ? 'defence' : side === 'a' ? 'attack' : 'both sides'}).</span>
          </div>
        )}
      </section>
    </div>
  );
}
