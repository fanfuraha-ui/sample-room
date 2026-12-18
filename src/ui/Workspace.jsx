import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as store from '../data/store.js';
import { compareSpec, checklistItems, fmtCm, fmtDelta } from '../lib/spec.js';
import { STATUS, nextActions } from '../lib/workflow.js';
import { fmtDateTime, fmtStamp, fmtKB, initials, ago } from '../lib/format.js';
import { StatusStamp, Modal, toast, IdentityModal, useReviewer } from './bits.jsx';
import { waLink, mailLink } from '../lib/notify.js';
import * as Ic from './icons.jsx';

const SampleViewer = lazy(() => import('./SampleViewer.jsx'));

/**
 * The split view: 3D sample on the left, specs and comments on the right.
 * role: 'exporter' (merchandiser workspace) or 'buyer' (public review link).
 */
export default function Workspace({ style, role, actor: exporterActor }) {
  const [versionId, setVersionId] = useState(style.latest?.id);
  const asset = style.assets.find((a) => a.id === versionId) || style.latest;
  const [colorIdx, setColorIdx] = useState(0);
  const [tab, setTab] = useState('spec');
  const [measure, setMeasure] = useState(false);
  const [focusCode, setFocusCode] = useState(null);
  const [pinMode, setPinMode] = useState(false);
  const [draftPin, setDraftPin] = useState(null);
  const [activeComment, setActiveComment] = useState(null);
  const [decision, setDecision] = useState(null); // 'approved' | 'changes_requested'
  const [askId, setAskId] = useState(null);
  const [reviewer, setReviewer] = useReviewer();
  const viewerRef = useRef(null);

  useEffect(() => { setVersionId(style.latest?.id); }, [style.latest?.id]);
  const actor = role === 'buyer' ? reviewer : exporterActor;
  const color = style.colors[colorIdx] || style.colors[0];
  const spec = useMemo(() => compareSpec(style.spec, asset?.poms || []), [style.spec, asset]);
  const isLatest = asset && asset.id === style.latest?.id;

  // pins for the version on screen, numbered in the order they were made
  const versionComments = style.comments.filter((c) => c.asset_id === asset?.id);
  const pinned = versionComments.filter((c) => c.pin);
  const pinNo = Object.fromEntries(pinned.map((c, i) => [c.id, i + 1]));
  const pins = useMemo(() => {
    const list = pinned.map((c) => ({ id: c.id, label: String(pinNo[c.id]), p: c.pin.p, resolved: c.resolved, active: c.id === activeComment, title: c.body }));
    if (draftPin) list.push({ id: 'draft', label: '+', p: draftPin.p, active: true });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style.comments, asset?.id, activeComment, draftPin]);
  const openPins = pinned.filter((c) => !c.resolved).length;

  const needIdentity = (then) => { if (actor) then(actor); else setAskId(() => then); };

  const onPick = (pin) => { setDraftPin(pin); setPinMode(false); setTab('comments'); };
  const onPinClick = (id) => { if (id === 'draft') return; setActiveComment(id); setTab('comments'); setTimeout(() => document.getElementById('c-' + id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50); };

  const link = style.links[0];
  const url = link ? store.reviewUrl(link.token) : null;
  const actions = role === 'exporter' ? nextActions(style.status, 'exporter', { latestVersion: style.latest?.version || 0, reviewedVersion: style.reviewedVersion }) : [];

  async function move(to, note) {
    try {
      await store.moveStatus(style.id, to, { actor, note, force: true });
      toast(to === 'sent' ? 'Sent. The buyer has been notified.' : `Status: ${STATUS[to].label}`);
    } catch (e) { toast(e.message); }
  }

  return (
    <div className={`ws ${role}`}>
      <section className="stage" aria-label="3D sample viewer">
        <Suspense fallback={<div className="loadcard"><div className="small faint mono">Opening viewer…</div></div>}>
          {asset ? (
            <SampleViewer asset={asset} style={style} color={color.hex} pins={pins} specRows={spec.rows} measure={measure}
              focusCode={focusCode} pinMode={pinMode} onPick={onPick} onPinClick={onPinClick} onReady={(v) => (viewerRef.current = v)} />
          ) : (
            <div className="loadcard"><div className="inner"><Ic.Box size={40} /><p className="muted">No 3D model yet. The 3D artist sees this style in their queue.</p></div></div>
          )}
        </Suspense>
        {asset && (
          <>
            <div className="stage-top">
              <div className="vselect">
                <label className="faint small" htmlFor="ver">Version </label>
                <select id="ver" value={asset.id} onChange={(e) => { setVersionId(e.target.value); setDraftPin(null); setActiveComment(null); }}>
                  {[...style.assets].reverse().map((a) => <option key={a.id} value={a.id}>v{a.version}{a.id === style.latest.id ? ' (latest)' : ''}</option>)}
                </select>
              </div>
              <div style={{ flex: 1 }} />
              <div className="toolgroup views">
                {['front', 'back', 'side'].map((v) => <button key={v} className="btn" onClick={() => viewerRef.current?.frame(v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
              </div>
              <div className="toolgroup">
                <button className={`btn${measure ? ' on' : ''}`} onClick={() => { setMeasure(!measure); setFocusCode(null); }} title="Show measurement callouts"><Ic.Ruler /> Measure</button>
                <button className={`btn${pinMode ? ' on' : ''}`} onClick={() => needIdentity(() => { setPinMode(!pinMode); setDraftPin(null); })} title="Tap the garment to pin a comment"><Ic.Pin /> Pin</button>
              </div>
            </div>
            <div className="stage-bottom">
              <div className="colorways" role="radiogroup" aria-label="Colourways">
                {style.colors.map((c, i) => (
                  <button key={c.code} role="radio" aria-checked={i === colorIdx} aria-label={c.name} className={`cw${i === colorIdx ? ' on' : ''}`} style={{ background: c.hex }} onClick={() => setColorIdx(i)} />
                ))}
                <div className="cw-name">{color.name}<small>{color.code} · {color.pantone}</small></div>
              </div>
              {pinMode && <div className="pinhint">Tap the garment where your comment applies</div>}
              <div className="small faint mono fileinfo" style={{ background: 'rgba(251,249,244,.85)', padding: '3px 8px', borderRadius: 4 }}>
                {fmtKB(asset.bytes)} · {asset.triangles?.toLocaleString()} tris · {asset.source_tool}
              </div>
            </div>
          </>
        )}
      </section>

      <aside className="side">
        <div className="side-head">
          <div className="eyebrow">{style.code} · {style.season} · {role === 'buyer' ? style.exporter.name : `for ${style.buyer.company}`}</div>
          <h1>{style.name}</h1>
          <div className="row">
            <StatusStamp status={style.status} big />
            <span className="small muted">{style.status === 'approved' ? `v${style.latest.version} approved ${fmtDateTime(style.approvedAt)}` : `since ${ago(style.since)}`}</span>
            {!isLatest && <span className="small" style={{ color: 'var(--pin)' }}>Viewing older v{asset.version}</span>}
          </div>
          {role === 'buyer' && style.status === 'sent' && isLatest && (
            <div className="actions">
              <button className="btn ok" onClick={() => needIdentity(() => setDecision('approved'))}><Ic.Check /> Approve v{asset.version}</button>
              <button className="btn danger" onClick={() => needIdentity(() => setDecision('changes_requested'))}>Request changes</button>
            </div>
          )}
          {role === 'buyer' && style.status !== 'sent' && (
            <p className="small muted" style={{ margin: '10px 0 0' }}>
              {style.status === 'changes_requested' ? 'You asked for changes. You will get a message when the next version is ready.' : style.status === 'approved' ? 'Approved. The record is under History.' : 'Draft, not yet sent for review.'}
            </p>
          )}
          {role === 'exporter' && (
            <div className="actions">
              {actions.map((a) => (
                <button key={a.to} className={`btn ${a.to === 'sent' ? 'primary' : ''}`} disabled={!a.ok} title={a.reason || ''}
                  onClick={() => move(a.to, a.to === 'draft' ? 'Re-opened by exporter' : `Version ${style.latest?.version} sent`)}>
                  {a.to === 'sent' ? <><Ic.Send /> Send v{style.latest?.version || ''} to buyer</> : a.to === 'draft' ? 'Re-open' : STATUS[a.to].label}
                </button>
              ))}
              {url && <button className="btn" onClick={() => { navigator.clipboard?.writeText(url); toast('Review link copied'); }}><Ic.Link /> Copy link</button>}
              {url && <a className="btn" href={waLink(style.buyer.whatsapp, `3D sample for ${style.code} ${style.name}: ${url}`)} target="_blank" rel="noreferrer"><Ic.Whats /> WhatsApp</a>}
              {url && <a className="btn ghost" href={url} target="_blank" rel="noreferrer"><Ic.Eye /> Buyer view</a>}
              {!actions.find((a) => a.ok) && style.status === 'changes_requested' && <span className="small muted">Waiting for the 3D artist to upload v{(style.latest?.version || 0) + 1}.</span>}
              {style.status === 'sent' && <span className="small muted" style={{ alignSelf: 'center' }}>Waiting for {style.buyer.name.split(' ')[0]} to approve or request changes.{link?.opens ? ` Link opened ${link.opens}×.` : ''}</span>}
            </div>
          )}
        </div>
        <nav className="tabs" role="tablist">
          {[
            ['spec', 'Spec check', spec.out ? { n: spec.out, hot: true } : null],
            ['comments', 'Comments', { n: versionComments.length, hot: openPins > 0 && role === 'exporter' }],
            ['history', 'History', null],
            ['techpack', 'Tech pack', null],
          ].map(([k, label, c]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {label}{c && c.n > 0 && <span className={`count${c.hot ? ' hot' : ''}`}>{c.n}</span>}
            </button>
          ))}
        </nav>
        <div className="side-body">
          {tab === 'spec' && <SpecTab style={style} asset={asset} spec={spec} focusCode={focusCode} onFocus={(c) => { setMeasure(true); setFocusCode(c === focusCode ? null : c); }} role={role} actor={actor} needIdentity={needIdentity} />}
          {tab === 'comments' && (
            <CommentsTab style={style} asset={asset} comments={versionComments} pinNo={pinNo} role={role} actor={actor} needIdentity={needIdentity}
              draftPin={draftPin} clearPin={() => setDraftPin(null)} startPin={() => needIdentity(() => setPinMode(true))}
              active={activeComment} setActive={(id) => { setActiveComment(id); }} />
          )}
          {tab === 'history' && <HistoryTab style={style} />}
          {tab === 'techpack' && <TechPackTab style={style} />}
        </div>
      </aside>

      {askId && <IdentityModal preset={null} onClose={() => setAskId(null)} onDone={(me) => { setReviewer(me); const f = askId; setAskId(null); f(me); }} />}
      {decision && <DecisionModal kind={decision} style={style} asset={asset} spec={spec} openPins={openPins} actor={actor} onClose={() => setDecision(null)} />}
    </div>
  );
}

function SpecTab({ style, asset, spec, focusCode, onFocus, role, actor, needIdentity }) {
  const items = checklistItems(style);
  const checks = Object.fromEntries(style.checks.filter((c) => c.asset_id === asset?.id).map((c) => [c.key, c]));
  const done = items.filter((i) => checks[i.key]).length;
  return (
    <>
      <div className={`summary${spec.out ? ' bad' : ''}`}>
        <span><span className="dot ok" />{spec.ok} in tolerance</span>
        <span><span className="dot out" />{spec.out} out</span>
        {spec.missing > 0 && <span><span className="dot missing" />{spec.missing} not measured</span>}
        <span className="faint small" style={{ marginLeft: 'auto' }}>size {style.base_size} · cm</span>
      </div>
      <table className="spec">
        <thead><tr><th>Point of measure</th><th className="num">Spec</th><th className="num">Tol</th><th className="num">3D</th><th className="num">Δ</th></tr></thead>
        <tbody>
          {spec.rows.map((r) => (
            <tr key={r.code} className={focusCode === r.code ? 'focus' : ''} onClick={() => onFocus(r.code)} title={r.anchors ? 'Show on the model' : ''}>
              <td><span className={`dot ${r.status}`} />{r.label}<span className="how">{r.how}</span></td>
              <td className="num">{fmtCm(r.spec_cm)}</td>
              <td className="num faint">±{r.tol}</td>
              <td className="num">{fmtCm(r.measured)}</td>
              <td className={`num delta ${r.status}`}>{fmtDelta(r.delta)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small faint" style={{ margin: '6px 0 18px' }}>3D values are measured on the model by the 3D artist (flat, half circumference where the spec says flat). Click a row to see it on the garment.</p>

      <h3>Review checklist <span className="faint small mono">{done}/{items.length}</span></h3>
      <ul className="checklist">
        {items.map((it) => {
          const c = checks[it.key];
          const row = it.pom && spec.rows.find((r) => r.code === it.pom);
          return (
            <li key={it.key}>
              <input type="checkbox" id={'ck-' + it.key} checked={!!c} disabled={role !== 'buyer'}
                onChange={(e) => needIdentity((me) => store.setCheck(style.id, asset.id, it.key, e.target.checked, me))} />
              <label htmlFor={'ck-' + it.key}>{it.label}{row && row.status === 'out' && <span className="delta out"> · 3D {fmtCm(row.measured)}</span>}</label>
              {c && <span className="by">{c.by.split(' ')[0]} · {fmtDateTime(c.at)}</span>}
            </li>
          );
        })}
      </ul>
      {role !== 'buyer' && <p className="small faint">The buyer ticks these on the review link; you see their progress here.</p>}
    </>
  );
}

function CommentsTab({ style, asset, comments, pinNo, role, actor, needIdentity, draftPin, clearPin, startPin, active, setActive }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const top = comments.filter((c) => !c.reply_to);
  const replies = (id) => comments.filter((c) => c.reply_to === id);
  const [replyTo, setReplyTo] = useState(null);
  const ta = useRef(null);
  useEffect(() => { if (draftPin) ta.current?.focus(); }, [draftPin]);

  async function post() {
    needIdentity(async (me) => {
      setBusy(true);
      await store.addComment({ styleId: style.id, assetId: asset.id, body: text.trim(), pin: draftPin, replyTo }, me);
      setText(''); clearPin(); setReplyTo(null); setBusy(false);
      toast(role === 'buyer' ? 'Comment posted. The factory has been notified.' : 'Reply posted. The buyer has been notified.');
    });
  }
  const pinCount = Object.keys(pinNo).length;
  return (
    <>
      <div className="composer">
        {replyTo && <div className="small muted">Replying to {comments.find((c) => c.id === replyTo)?.author_name} <button className="linkish" onClick={() => setReplyTo(null)}>cancel</button></div>}
        <textarea ref={ta} placeholder={draftPin ? `Pin ${pinCount + 1} placed. What should change here?` : 'Comment on this version…'} value={text} onChange={(e) => setText(e.target.value)} aria-label="Comment" />
        <div className="bar">
          {draftPin ? <span className="tagpin">● Pin {pinCount + 1} on the garment <button className="linkish" onClick={clearPin}>remove</button></span>
            : <button className="btn sm" onClick={startPin}><Ic.Pin /> Pin to a spot</button>}
          <span className="grow" />
          <button className="btn primary sm" disabled={!text.trim() || busy} onClick={post}>Post</button>
        </div>
      </div>
      {top.length === 0 && <p className="empty small">No comments on v{asset.version} yet.</p>}
      {top.map((c) => (
        <div key={c.id}>
          <Comment c={c} n={pinNo[c.id]} active={active === c.id} onPin={() => setActive(c.id === active ? null : c.id)}
            onReply={() => { setReplyTo(c.id); ta.current?.focus(); }}
            onResolve={role === 'exporter' && c.pin ? () => store.setResolved(c.id, !c.resolved) : null} />
          {replies(c.id).map((r) => <Comment key={r.id} c={r} reply />)}
        </div>
      ))}
      {style.assets.length > 1 && <p className="small faint">Comments belong to a version. Switch version (top left of the model) to read older ones.</p>}
    </>
  );
}

function Comment({ c, n, active, onPin, onReply, onResolve, reply }) {
  return (
    <div id={'c-' + c.id} className={`comment${reply ? ' reply' : ''}${active ? ' active' : ''}`}>
      <div className={`avatar ${c.author_role}`}>{initials(c.author_name)}</div>
      <div>
        <div className="meta">
          <b>{c.author_name}</b><span>{c.author_role === 'buyer' ? 'Buyer' : c.author_role === 'artist' ? '3D artist' : 'Factory'}</span><span>{fmtDateTime(c.at)}</span>
          {n && <button className={`pinref${c.resolved ? ' resolved' : ''}`} onClick={onPin} title="Show pin on the model">Pin {n}</button>}
          {c.resolved && <span className="small">resolved</span>}
        </div>
        <p>{c.body}</p>
        <div className="meta">
          {onReply && <button className="linkish" onClick={onReply}>Reply</button>}
          {onResolve && <button className="linkish" onClick={onResolve}>{c.resolved ? 'Re-open' : 'Mark resolved'}</button>}
        </div>
      </div>
    </div>
  );
}

function HistoryTab({ style }) {
  const appr = [...style.events].reverse().find((e) => e.to === 'approved');
  const tone = { approved: 'ok', changes_requested: 'pin', sent: 'tape' };
  return (
    <>
      {style.status === 'approved' && appr && (
        <div className="cert">
          <h3><Ic.Stamp /> Approval record</h3>
          <dl>
            <dt>Style</dt><dd>{style.code} {style.name}</dd>
            <dt>Version</dt><dd>v{appr.version}</dd>
            <dt>Approved by</dt><dd>{appr.actor_name}{appr.actor_email ? ` <${appr.actor_email}>` : ''}</dd>
            <dt>Time</dt><dd>{fmtStamp(appr.at)}</dd>
            <dt>Model SHA-256</dt><dd>{appr.sha256 || '—'}</dd>
            {appr.note && <><dt>Note</dt><dd>{appr.note}</dd></>}
          </dl>
          <button className="btn sm" style={{ marginTop: 10 }} onClick={() => window.print()}>Print / save as PDF</button>
        </div>
      )}
      <ol className="timeline">
        {[...style.events].reverse().map((e) => (
          <li key={e.id} className={tone[e.to] || ''}>
            <div><StatusStamp status={e.to} /> {e.version && <span className="mono small">v{e.version}</span>}</div>
            <div className="small" style={{ marginTop: 4 }}><b>{e.actor_name}</b> <span className="faint">({e.actor_role})</span>{e.note ? ` · ${e.note}` : ''}</div>
            <div className="when">{fmtStamp(e.at)}</div>
            {e.sha256 && <div className="hash">sha256 {e.sha256.slice(0, 24)}…</div>}
          </li>
        ))}
      </ol>
      <h3 style={{ marginTop: 10 }}>Versions</h3>
      <ul className="plain">
        {[...style.assets].reverse().map((a) => <li key={a.id}><b>v{a.version}</b> · {fmtDateTime(a.created_at)} · {a.uploaded_by} · {fmtKB(a.bytes)} — {a.note}</li>)}
      </ul>
    </>
  );
}

function TechPackTab({ style }) {
  const openPdf = async () => {
    const blob = await store.techPackBlob(style.tech_pack.key);
    if (blob) window.open(URL.createObjectURL(blob), '_blank'); else toast('The PDF is stored on the device that uploaded it (demo mode).');
  };
  return (
    <>
      <dl className="kv">
        <dt>Category</dt><dd>{style.category}</dd>
        <dt>Sizes</dt><dd>{style.size_range} (sample size {style.base_size})</dd>
        <dt>Fabric</dt><dd>{style.fabric}</dd>
        <dt>Buyer</dt><dd>{style.buyer.name}, {style.buyer.company}</dd>
        <dt>Factory</dt><dd>{style.exporter.name}, {style.exporter.town}</dd>
        {style.tech_pack && <><dt>Tech pack PDF</dt><dd><button className="linkish" onClick={openPdf}><Ic.Doc size={13} /> {style.tech_pack.name}</button> <span className="faint small">{fmtKB(style.tech_pack.bytes)}</span></dd></>}
      </dl>
      <h3>Colourways</h3>
      <table className="spec" style={{ margin: '6px 0 16px' }}>
        <tbody>{style.colors.map((c) => <tr key={c.code}><td><span className="sw" style={{ background: c.hex, display: 'inline-block', verticalAlign: -2, marginRight: 8 }} />{c.name}</td><td className="mono small">{c.code}</td><td className="mono small">{c.pantone}</td></tr>)}</tbody>
      </table>
      <h3>Trims</h3>
      <ul className="plain">{style.trims.map((t) => <li key={t}>{t}</li>)}</ul>
      <h3>Construction</h3>
      <ul className="plain">{style.construction.map((t) => <li key={t}>{t}</li>)}</ul>
    </>
  );
}

function DecisionModal({ kind, style, asset, spec, openPins, actor, onClose }) {
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState(null);
  const approve = kind === 'approved';
  async function go() {
    try {
      await store.moveStatus(style.id, kind, { actor, note, force: true });
      toast(approve ? 'Approved. The factory has been notified.' : 'Changes requested. The factory has been notified.');
      onClose();
    } catch (e) { setErr(e.message); }
  }
  return (
    <Modal title={approve ? `Approve ${style.code} v${asset.version}` : `Request changes on v${asset.version}`} onClose={onClose}>
      {approve && (spec.out > 0 || openPins > 0) && (
        <div className="note" style={{ borderColor: 'var(--pin)', background: '#fff7f5' }}>
          {spec.out > 0 && <div>{spec.out} measurement(s) are out of tolerance.</div>}
          {openPins > 0 && <div>{openPins} pinned comment(s) are still open.</div>}
          You can still approve; this will be on the record.
        </div>
      )}
      <div className="field">
        <label htmlFor="dn">{approve ? 'Note (optional)' : 'What needs to change?'}</label>
        <textarea id="dn" className="inp" rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={approve ? 'e.g. Approved for bulk in all four colourways' : 'e.g. Raise front neck to 9 cm, see pin 1'} />
      </div>
      {approve && (
        <label className="confirm"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
          <span>I, <b>{actor.name}</b> ({actor.email}), approve this 3D sample (v{asset.version}) against tech pack {style.code}. The time, version and file fingerprint will be recorded.</span>
        </label>
      )}
      {err && <p className="err">{err}</p>}
      <div className="bar">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className={`btn ${approve ? 'ok' : 'danger'}`} disabled={approve ? !sure : !note.trim()} onClick={go}>{approve ? 'Approve' : 'Send request'}</button>
      </div>
    </Modal>
  );
}
