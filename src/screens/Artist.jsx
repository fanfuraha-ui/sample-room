import { useMemo, useState } from 'react';
import * as store from '../data/store.js';
import { useData } from '../ui/useData.js';
import { inspectGlb, sha256 } from '../lib/glb.js';
import { LIMITS } from '../lib/limits.js';
import { compareSpec, fmtCm, fmtDelta } from '../lib/spec.js';
import { fmtKB, ago } from '../lib/format.js';
import { StatusStamp, toast } from '../ui/bits.jsx';
import * as Ic from '../ui/icons.jsx';

// The 3D artist's desk: a queue of styles that need a model, an upload form that
// checks the file against the low-bandwidth targets, and the optimisation guide.
export default function Artist({ styleId, actor }) {
  const styles = useData(store.listStyles);
  if (!styles) return <div className="page faint">Loading…</div>;
  const style = styleId && styles.find((s) => s.id === styleId);
  if (style) return <Upload style={style} actor={actor} />;
  const needs = styles.filter((s) => !s.latest || (s.status === 'changes_requested' && s.latest.version <= s.reviewedVersion));
  const rest = styles.filter((s) => !needs.includes(s));
  return (
    <div className="page">
      <div className="page-head"><div className="grow"><div className="eyebrow">For the 3D artist</div><h1>3D desk</h1></div></div>
      <h2 style={{ margin: '4px 0 12px' }}>Needs a model <span className="faint mono small">{needs.length}</span></h2>
      <div className="queue">
        {needs.map((s) => <QCard key={s.id} s={s} />)}
        {needs.length === 0 && <p className="muted">Queue is clear.</p>}
      </div>
      <h2 style={{ margin: '28px 0 12px' }}>All styles</h2>
      <div className="queue">{rest.map((s) => <QCard key={s.id} s={s} />)}</div>
      <Guide />
    </div>
  );
}

function QCard({ s }) {
  const lastCR = [...s.events].reverse().find((e) => e.to === 'changes_requested');
  const why = !s.latest ? { t: 'New tech pack, no model yet', c: '' } : s.status === 'changes_requested' && s.latest.version <= s.reviewedVersion ? { t: `Buyer: "${lastCR?.note || 'changes requested'}"`, c: 'pin' } : null;
  return (
    <div className="qcard">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span className="mono small faint">{s.code}</span><StatusStamp status={s.status} /></div>
      <b>{s.name}</b>
      <span className="small muted">{s.fabric}</span>
      {why && <div className={`why ${why.c}`}>{why.t}</div>}
      <span className="small faint">{s.latest ? `Latest v${s.latest.version}, ${ago(s.latest.created_at)}` : `Tech pack added ${ago(s.created_at)}`}</span>
      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
        <a className="btn sm primary" href={`#/artist/${s.id}`}><Ic.Upload /> Upload v{(s.latest?.version || 0) + 1}</a>
        <a className="btn sm" href={`#/style/${s.id}`}>Open</a>
      </div>
    </div>
  );
}

// Demo shortcut: model files that ship with the app, for trying the upload flow.
const SAMPLE_FILES = { 'sty-p220': 'trousers-v2', 'sty-t101': 'tee-v2' };

function Upload({ style, actor }) {
  const [file, setFile] = useState(null);
  const [buf, setBuf] = useState(null);
  const [rep, setRep] = useState(null);
  const [measured, setMeasured] = useState({});
  const [anchors, setAnchors] = useState({});
  const [tool, setTool] = useState('Blender 4.x');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [demoModel, setDemoModel] = useState(null);
  const next = (style.latest?.version || 0) + 1;
  const lastCR = [...style.events].reverse().find((e) => e.to === 'changes_requested');

  async function take(name, arrayBuffer) {
    if (arrayBuffer.byteLength > LIMITS.glbMaxMB * 1048576) { setRep({ ok: false, bytes: arrayBuffer.byteLength, issues: [{ level: 'error', text: `File is over ${LIMITS.glbMaxMB} MB. Optimise it first (guide below).` }], materials: [], textures: [], extensions: [] }); return; }
    setFile({ name }); setBuf(arrayBuffer); setRep(inspectGlb(arrayBuffer)); setDemoModel(null);
  }
  async function pick(e) { const f = e.target.files[0]; if (f) take(f.name, await f.arrayBuffer()); }
  async function useSample() {
    const m = SAMPLE_FILES[style.id];
    const ab = await (await fetch(`models/${m}.glb`)).arrayBuffer();
    await take(`${m}.glb`, ab);
    setDemoModel(m);
    const meta = store.MODEL_META[m];
    setMeasured(Object.fromEntries(meta.poms.map((p) => [p.code, p.measured_cm])));
    setAnchors(Object.fromEntries(meta.poms.map((p) => [p.code, { a: p.a, b: p.b }])));
    setTool('Blender 4.2 (procedural block)');
    setNote(lastCR ? `Fixed: ${lastCR.note}` : 'First sample from tech pack');
  }
  const poms = style.spec.map((r) => ({ code: r.code, measured_cm: measured[r.code] === '' || measured[r.code] == null ? null : +measured[r.code], ...(anchors[r.code] || {}) }));
  const check = useMemo(() => compareSpec(style.spec, poms), [style.spec, measured]); // eslint-disable-line

  async function publish() {
    setBusy(true);
    const hash = await sha256(buf);
    await store.addAsset(style.id, { file, buffer: buf, sha256: hash, report: rep, poms, source_tool: tool, note, model: demoModel }, actor);
    toast(`v${next} published. ${style.status === 'draft' ? 'The merchandiser can now send it.' : 'Buyer notified.'}`);
    location.hash = '#/style/' + style.id;
  }

  return (
    <div className="page" style={{ maxWidth: 1060 }}>
      <a className="btn ghost sm" href="#/artist"><Ic.Back /> 3D desk</a>
      <div className="page-head" style={{ marginTop: 8 }}>
        <div className="grow"><div className="eyebrow">{style.code} · upload version {next}</div><h1>{style.name}</h1></div>
        <StatusStamp status={style.status} big />
      </div>
      {lastCR && style.status === 'changes_requested' && <div className="note"><b>Buyer asked:</b> {lastCR.note} <span className="faint small">({lastCR.actor_name})</span></div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 18 }} className="upgrid">
        <div className="card">
          <label className={`drop${rep?.ok ? ' has' : ''}`} style={{ display: 'block' }}>
            <input type="file" accept=".glb,model/gltf-binary" onChange={pick} hidden />
            {file ? <><Ic.Box /> <b>{file.name}</b> · {fmtKB(rep?.bytes || 0)}</> : <><Ic.Upload /> <b>Choose a .glb file</b><div className="small muted">glTF Binary from Blender, CLO 3D, Browzwear or Marvelous Designer. Max {LIMITS.glbMaxMB} MB.</div></>}
          </label>
          {SAMPLE_FILES[style.id] && !file && <button className="btn sm" style={{ marginTop: 10 }} onClick={useSample}>Use the demo file ({SAMPLE_FILES[style.id]}.glb)</button>}
          {rep && (
            <div className="report" style={{ marginTop: 14 }}>
              <div className="line"><span className="k">Size</span><span className="mono">{fmtKB(rep.bytes)}</span></div>
              <div className="line"><span className="k">Triangles</span><span className="mono">{rep.triangles?.toLocaleString() ?? '—'}</span></div>
              <div className="line"><span className="k">Materials</span><span className="mono small">{rep.materials.join(', ') || '—'}</span></div>
              <div className="line"><span className="k">Textures</span><span className="mono small">{rep.textures.length ? rep.textures.map((t) => `${t.width || '?'}×${t.height || '?'}`).join(', ') : 'none (fabric drawn by the viewer)'}</span></div>
              <div className="line"><span className="k">Compression</span><span className="mono small">{rep.compressed ? rep.extensions.filter((e) => /meshopt|draco/i.test(e)).join(', ') : 'none'}</span></div>
              {rep.issues.length === 0 && <div className="issue good"><Ic.Check /> Ready for buyers on mobile data.</div>}
              {rep.issues.map((i, k) => <div key={k} className={`issue ${i.level}`}>{i.level === 'error' ? <Ic.X /> : '!'} {i.text}</div>)}
            </div>
          )}
          <div className="field" style={{ marginTop: 14 }}><label htmlFor="tool">Made with</label>
            <select id="tool" value={tool} onChange={(e) => setTool(e.target.value)}>
              {['Blender 4.x', 'Blender 4.2 (procedural block)', 'CLO 3D (glTF export)', 'Browzwear VStitcher (glTF export)', 'Marvelous Designer (glTF export)', 'Other'].map((x) => <option key={x}>{x}</option>)}
            </select></div>
          <div className="field" style={{ marginTop: 10 }}><label htmlFor="note">What changed</label><input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Front neck drop corrected to 9 cm" /></div>
        </div>
        <div className="card">
          <h3>Measured on the 3D model</h3>
          <p className="small muted" style={{ marginTop: 2 }}>Use your tool's measure tape (CLO: Avatar measure / Blender: MeasureIt). Flat values, cm.</p>
          <table className="spec">
            <thead><tr><th>POM</th><th className="num">Spec</th><th className="num" style={{ width: 90 }}>3D</th><th className="num">Δ</th></tr></thead>
            <tbody>{check.rows.map((r) => (
              <tr key={r.code} style={{ cursor: 'default' }}>
                <td><span className={`dot ${r.status}`} />{r.label}</td>
                <td className="num">{fmtCm(r.spec_cm)} <span className="faint">±{r.tol}</span></td>
                <td className="num"><input className="inp" style={{ padding: '4px 6px', textAlign: 'right', fontFamily: 'var(--mono)' }} type="number" step="0.1" value={measured[r.code] ?? ''} onChange={(e) => setMeasured({ ...measured, [r.code]: e.target.value })} aria-label={`3D ${r.label}`} /></td>
                <td className={`num delta ${r.status}`}>{fmtDelta(r.delta)}</td>
              </tr>))}</tbody>
          </table>
          {check.out > 0 && <p className="err small">{check.out} measurement(s) out of tolerance. The buyer will see this in red.</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 16, alignItems: 'center' }}>
            <button className="btn primary" disabled={!rep?.ok || busy || check.missing === check.rows.length} onClick={publish}><Ic.Upload /> Publish v{next}</button>
            {!rep && <span className="small muted">Choose a file first.</span>}
          </div>
        </div>
      </div>
      <Guide />
    </div>
  );
}

function Guide() {
  return (
    <div className="card guide" style={{ marginTop: 24 }}>
      <h2>Model guide: built for a buyer on a phone</h2>
      <p className="muted">Buyers open links on hotel Wi-Fi and phones; merchandisers upload from Athi River on shared lines. Every megabyte counts twice.</p>
      <table>
        <thead><tr><th>What</th><th>Target</th><th>Hard limit</th><th>Why</th></tr></thead>
        <tbody>
          <tr><td>File size (.glb)</td><td>under {LIMITS.glbTargetMB} MB</td><td>{LIMITS.glbMaxMB} MB</td><td>3 MB opens in ~10 s on a 3G link</td></tr>
          <tr><td>Triangles</td><td>20k–{(LIMITS.trisTarget / 1000)}k</td><td>{LIMITS.trisMax / 1000}k</td><td>CLO exports are often 300k+; decimate, cloth reads fine at 40k</td></tr>
          <tr><td>Textures</td><td>{LIMITS.textureTarget} px, JPEG or WebP</td><td>{LIMITS.textureMax} px</td><td>The viewer draws knit and twill itself; only prints and labels need images</td></tr>
          <tr><td>Compression</td><td>meshopt or Draco</td><td>—</td><td>Cuts geometry 60–80%</td></tr>
          <tr><td>Materials</td><td>main fabric named <code>fabric</code>; trims <code>trim_…</code></td><td>—</td><td>Colourway switching recolours <code>fabric</code> and bands, keeps trims</td></tr>
          <tr><td>Units / axes</td><td>metres, Y up, front facing +Z</td><td>—</td><td>Callouts and pins line up</td></tr>
        </tbody>
      </table>
      <h3>Free tools</h3>
      <p><b>Blender</b> (free): model or import, then File → Export → glTF 2.0 (.glb), tick <i>Compression</i> and <i>Apply modifiers</i>. Decimate with the Decimate modifier (ratio 0.2–0.4) first.<br />
        <b>CLO 3D / Browzwear</b> (paid, often at buying offices): export glTF/GLB with "Thin" fabric, single UV tile, then optimise below.</p>
      <span className="lbl">Optimise any .glb from the command line</span>
      <code className="codeblock">npx gltfpack -i sample.glb -o sample-web.glb -cc -tc -si 0.4{'\n'}# or{'\n'}npx @gltf-transform/cli optimize sample.glb sample-web.glb --compress meshopt --texture-compress webp --texture-size 1024</code>
    </div>
  );
}
