import { useEffect, useMemo, useState } from 'react';
import { Dataset } from './types';
import { loadDataset, buildLookups, teamOptions, fmt } from './lib';
import UtilityView from './components/UtilityView';
import OperatorView from './components/OperatorView';
import MethodologyView from './components/MethodologyView';

type Tab = 'utility' | 'operator' | 'method';

const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: 'utility', label: 'Utility Placement', hint: 'Where abilities land — heatmaps & hotspots' },
  { id: 'operator', label: 'Operator Profiler', hint: 'Who holds the OP, where and when' },
  { id: 'method', label: 'Methodology', hint: 'How the numbers are made' },
];

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4655" />
          <stop offset="1" stopColor="#ff8a4c" />
        </linearGradient>
      </defs>
      <path d="M20 2.5 35.2 11v18L20 37.5 4.8 29V11L20 2.5Z" fill="none" stroke="url(#lg)" strokeWidth="2.6" />
      <circle cx="20" cy="20" r="8.2" fill="none" stroke="#3ee6b0" strokeWidth="2.2" />
      <circle cx="20" cy="20" r="2.6" fill="#4cc9ff" />
      <path d="M20 6.5v6M20 27.5v6M6.5 20h6M27.5 20h6" stroke="#ff4655" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

export default function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('utility');

  useEffect(() => {
    let alive = true;
    loadDataset().then((d) => { if (alive) setData(d); }).catch((e) => { if (alive) setErr(String(e?.message || e)); });
    return () => { alive = false; };
  }, []);

  const l = useMemo(() => (data ? buildLookups(data) : null), [data]);
  const defaultTeam = useMemo(() => {
    if (!data) return '';
    const ts = teamOptions(data);
    const nrg = ts.find((t) => /^nrg$/i.test(t.name));
    return nrg?.id || ts.find((t) => !/^cloud9/i.test(t.name))?.id || ts[0]?.id || '';
  }, [data]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div>
            <div className="brand-name">SkyScout</div>
            <div className="brand-sub">Cloud9 VALORANT scouting console</div>
          </div>
        </div>
        <nav className="tabs" aria-label="Views">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={`tab${tab === t.id ? ' active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)} title={t.hint}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="topmeta">
          {data && (
            <span className={`scope-chip${data.meta.sample ? ' sample' : ''}`} title="Dataset loaded in this build">
              <i className="dot" />
              {data.meta.sample ? 'Demo excerpt' : 'Full local build'} · {fmt(data.meta.series_count)} series · {fmt(data.meta.game_count)} games
            </span>
          )}
        </div>
      </header>

      <div className="briefbar">
        <span className="brief-display">Scout smarter. <em>Draft sharper.</em></span>
        <span className="brief-tag">Cloud9 × JetBrains · Sky’s The Limit 2026</span>
        <span className="brief-tag alt">Category 1 · VAL/GC Tactical Scouting</span>
        <span className="brief-text">GRID telemetry → <strong>utility heatmaps</strong> &amp; <strong>Operator profiles</strong>.</span>
      </div>

      <main className="main">
        {err && (
          <div className="loadbox error">
            <h2>Could not load the dataset</h2>
            <p>{err}</p>
            <p className="muted-small">Build it with <code>python pipeline/build_data.py --out web/public/demo-data.json</code> or pass <code>?data=&lt;url&gt;</code>.</p>
          </div>
        )}
        {!err && !data && (
          <div className="loadbox">
            <div className="loader" />
            <p>Loading scouting data…</p>
          </div>
        )}
        {data && l && (
          <>
            {tab === 'utility' && <UtilityView data={data} l={l} defaultTeamId={defaultTeam} />}
            {tab === 'operator' && <OperatorView data={data} l={l} defaultTeamId={defaultTeam} />}
            {tab === 'method' && <MethodologyView data={data} />}
          </>
        )}
      </main>

      <footer className="footer">
        <span>SkyScout · built for the Cloud9 × JetBrains <em>Sky’s The Limit 2026</em> hackathon, Category 1.</span>
        <span className="footer-right">Data: GRID hackathon starter (not redistributed) · Map imagery &amp; callouts: Riot Games via valorant-api.com · Not affiliated with Riot Games or Cloud9.</span>
      </footer>
    </div>
  );
}
