import { useState } from 'react';
import * as store from '../data/store.js';
import { useData } from '../ui/useData.js';
import { StatusStamp, Swatches } from '../ui/bits.jsx';
import { STATUS, cycleDays } from '../lib/workflow.js';
import { ago } from '../lib/format.js';
import * as Ic from '../ui/icons.jsx';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const THUMBS = { 'tee-v1': 'posters/tee.webp', 'tee-v2': 'posters/tee.webp', 'trousers-v1': 'posters/trousers.webp', 'trousers-v2': 'posters/trousers.webp' };

export default function Dashboard() {
  const styles = useData(store.listStyles);
  const [filter, setFilter] = useState('all');
  if (!styles) return <div className="page faint">Loading…</div>;
  const shown = styles.filter((s) => filter === 'all' || s.status === filter);
  const waiting3d = styles.filter((s) => !s.latest || (s.status === 'changes_requested' && s.latest.version <= s.reviewedVersion)).length;
  const openComments = styles.reduce((n, s) => n + s.comments.filter((c) => c.author_role === 'buyer' && !c.resolved && !s.comments.some((r) => r.reply_to === c.id)).length, 0);
  const cycles = styles.map((s) => cycleDays(s.events)).filter((x) => x != null);
  const sentAt = styles.filter((s) => s.status === 'sent');
  return (
    <div className="page">
      <div className="page-head">
        <div className="grow">
          <div className="eyebrow">{store.exporterProfile().name}</div>
          <h1>Styles in sampling</h1>
        </div>
        <a className="btn primary" href="#/new"><Ic.Plus /> New tech pack</a>
      </div>
      <div className="stats">
        <div><b>{sentAt.length}</b><span>with buyers now</span></div>
        <div><b>{openComments}</b><span>buyer comments to answer</span></div>
        <div><b>{waiting3d}</b><span>waiting for 3D</span></div>
        <div><b>{cycles.length ? (cycles.reduce((a, b) => a + b, 0) / cycles.length).toFixed(1) + ' d' : '—'}</b><span>sent → approved, average</span></div>
      </div>
      <div className="filters">
        {['all', ...Object.keys(STATUS)].map((k) => (
          <button key={k} className={`chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>
            {k === 'all' ? `All ${styles.length}` : `${STATUS[k].label} ${styles.filter((s) => s.status === k).length}`}
          </button>
        ))}
      </div>
      <div className="styles">
        <div className="shead"><span /><span>Style</span><span>Buyer</span><span>3D sample</span><span>Status</span><span /></div>
        {shown.map((s) => (
          <a key={s.id} className="srow" href={`#/style/${s.id}`}>
            <div className="thumb">{s.latest && THUMBS[s.latest.model] ? <img src={THUMBS[s.latest.model]} alt="" loading="lazy" /> : <Ic.Hanger size={30} style={{ color: '#b0a894' }} />}</div>
            <div>
              <div className="code">{s.code} · {s.season}</div>
              <div className="name">{s.name}</div>
              <Swatches colors={s.colors} />
            </div>
            <div className="hide-m"><div>{s.buyer.company}</div><div className="small muted">{s.buyer.name}</div></div>
            <div className="hide-m small">{s.latest ? <>v{s.latest.version} · {plural(s.comments.filter((c) => c.asset_id === s.latest.id).length, 'comment')}</> : <span className="faint">No model yet</span>}</div>
            <div><StatusStamp status={s.status} /><div className="small faint" style={{ marginTop: 5 }}>{ago(s.since)}</div></div>
            <span className="faint hide-m">›</span>
          </a>
        ))}
        {shown.length === 0 && <div className="empty">Nothing here.</div>}
      </div>
      <p className="small faint" style={{ marginTop: 18 }}>
        Demo data lives in this browser. <button className="linkish" onClick={() => { if (confirm('Reset demo data to the starting state?')) store.resetDemo(); }}>Reset demo</button>
      </p>
    </div>
  );
}
