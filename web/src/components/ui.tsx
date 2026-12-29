import { ReactNode, useState } from 'react';
import { Insight } from '../lib';
import { agentIcon, abilityIcon } from '../abilities';

export function AgentIcon({ agent, size = 20 }: { agent?: string; size?: number }) {
  if (!agent) return null;
  return <img className="aicon" src={agentIcon(agent)} width={size} height={size} alt="" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />;
}

export function AbilityIcon({ ability, size = 18 }: { ability?: string; size?: number }) {
  const src = ability ? abilityIcon(ability) : null;
  if (!src) return null;
  return <img className="aicon" src={src} width={size} height={size} alt="" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />;
}

export function Collapsible({ title, summary, defaultOpen = true, children }: { title: string; summary?: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`fsec${open ? ' open' : ''}`}>
      <button type="button" className="fsec-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="fsec-title">{title}</span>
        {!open && summary ? <span className="fsec-sum">{summary}</span> : null}
        <svg className="fsec-caret" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" /></svg>
      </button>
      {open && <div className="fsec-body">{children}</div>}
    </div>
  );
}

export function ActiveChips({ items, onClear }: { items: { label: string; onRemove: () => void }[]; onClear?: () => void }) {
  if (!items.length) return null;
  return (
    <div className="activechips" aria-label="Active filters">
      <span className="activechips-label">Active scope</span>
      {items.map((c, i) => (
        <button key={i} type="button" className="achip" onClick={c.onRemove} title={`Remove ${c.label}`}>
          {c.label}<span className="achip-x" aria-hidden="true">×</span>
        </button>
      ))}
      {onClear && <button type="button" className="linkbtn inline" onClick={onClear}>Clear all</button>}
    </div>
  );
}

export interface Opt { value: string; label: string }

export function Card({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="card-head">
          {title && <h3 className="card-title">{title}</h3>}
          {right && <div className="card-right">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <div className="field-label">{label}</div>
      {children}
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function SelectField({
  label, value, onChange, options, hint, ariaLabel,
}: { label: string; value: string; onChange: (v: string) => void; options: Opt[]; hint?: string; ariaLabel?: string }) {
  return (
    <Field label={label} hint={hint}>
      <div className="select-wrap">
        <select className="select" value={value} aria-label={ariaLabel || label} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <svg className="select-caret" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
    </Field>
  );
}

export function Segmented<T extends string>({
  options, value, onChange, ariaLabel, small = false,
}: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; ariaLabel: string; small?: boolean }) {
  return (
    <div className={`seg${small ? ' seg-small' : ''}`} role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`seg-btn${value === o.value ? ' active' : ''}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}{typeof o.count === 'number' ? <span className="seg-count">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string>({
  options, value, onChange, ariaLabel,
}: { options: { value: T; label: string; count?: number; title?: string }[]; value: T; onChange: (v: T) => void; ariaLabel: string }) {
  return (
    <div className="pillwrap" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          className={`pill${value === o.value ? ' active' : ''}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}{typeof o.count === 'number' ? <span className="pill-count">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function ConfidenceBadge({ level }: { level: Insight['confidence'] }) {
  const tip = 'Sample-based confidence, not share-based. High: 20+ casts/kills, 10+ rounds and 2+ matches. Medium: 8+ casts and 4+ rounds. Below that is Thin sample. A 90% pattern from 3 casts is still thin.';
  return <span className={`conf conf-${level.toLowerCase()}`} title={tip}>{level === 'Low' ? 'Thin sample' : `${level} confidence`}</span>;
}

export function InsightCard({ ins }: { ins: Insight }) {
  return (
    <article className={`insight tone-${ins.tone}`}>
      <div className="insight-top">
        <span className="insight-kicker">{ins.kicker}</span>
        <ConfidenceBadge level={ins.confidence} />
      </div>
      <h4 className="insight-title">{ins.title}</h4>
      <p className="insight-body">{ins.body}</p>
      <div className="ev-chips">
        {ins.evidence.map((e, i) => <span key={i} className="ev-chip">{e}</span>)}
      </div>
      {ins.tip && (
        <div className="insight-tip">
          <span className="tip-label">Counter</span>
          <span>{ins.tip}</span>
        </div>
      )}
    </article>
  );
}

export function EvChip({ children }: { children: ReactNode }) {
  return <span className="ev-chip">{children}</span>;
}

export function Briefing({ ins, tag, context, onDrill }: { ins: Insight; tag: string; context: string; onDrill?: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const text = `${tag} — ${context}\n${ins.title}\n${ins.body}\nEvidence: ${ins.evidence.join(' · ')} · ${ins.confidence} confidence${ins.tip ? `\nCoach's counter: ${ins.tip}` : ''}\n— SkyScout`;
    try {
      navigator.clipboard?.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => {});
    } catch { /* clipboard unavailable */ }
  };
  return (
    <section className={`briefing tone-${ins.tone}`} aria-label="Tactical briefing">
      <div className="briefing-main">
        <div className="briefing-kicker">
          <span className="briefing-tag">{tag}</span>
          <span className="briefing-context">{context}</span>
          <span className="briefing-actions">
            {onDrill && <button type="button" className="drillbtn" onClick={onDrill} title="Jump to the evidence on the map">View on map ↓</button>}
            <button type="button" className="copybtn" onClick={copy} title="Copy this briefing as text for a coach's notes">{copied ? 'Copied ✓' : 'Copy briefing'}</button>
          </span>
        </div>
        <h3 className="briefing-title">{ins.title}</h3>
        <p className="briefing-body">{ins.body}</p>
        <div className="ev-chips">
          {ins.evidence.map((e, i) => <span key={i} className="ev-chip">{e}</span>)}
          <ConfidenceBadge level={ins.confidence} />
        </div>
      </div>
      {ins.tip && (
        <div className="briefing-counter">
          <span className="tip-label">Coach’s counter</span>
          <p>{ins.tip}</p>
        </div>
      )}
    </section>
  );
}

export function BarRow({ label, value, share, color = '#4cc9ff', right }: { label: ReactNode; value?: number; share: number; color?: string; right?: string }) {
  return (
    <div className="barrow">
      <div className="barrow-top">
        <span className="barrow-label">{label}</span>
        <span className="barrow-val">{right ?? (typeof value === 'number' ? value : `${Math.round(share * 100)}%`)}</span>
      </div>
      <div className="barrow-track"><div className="barrow-fill" style={{ width: `${Math.max(2, Math.min(100, share * 100))}%`, background: color }} /></div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
