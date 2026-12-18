import { useState } from 'react';
import * as store from '../data/store.js';
import { LIMITS } from '../lib/limits.js';
import { SEED } from '../data/seed.js';
import { toast } from '../ui/bits.jsx';
import * as Ic from '../ui/icons.jsx';

// Starting blocks so a merchandiser edits numbers instead of typing 9 rows.
const BLOCKS = {
  tee: { label: 'T-shirt block', from: SEED.styles[0] },
  trousers: { label: 'Trousers block', from: SEED.styles[1] },
};
const blankRow = () => ({ code: '', label: '', how: '', spec_cm: '', tol: 1 });

export default function Intake({ actor }) {
  const [f, setF] = useState({ code: '', name: '', season: 'SS27', category: 'Knit top', base_size: 'M', size_range: 'S-XXL', fabric: '', fabric_kind: 'jersey', trims: '', construction: '' });
  const [colors, setColors] = useState([{ code: '', name: '', hex: '#a9aaa8', pantone: '' }]);
  const [spec, setSpec] = useState([blankRow(), blankRow(), blankRow()]);
  const [pdf, setPdf] = useState(null);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function useBlock(k) {
    const s = BLOCKS[k].from;
    setF({ ...f, category: s.category, base_size: s.base_size, size_range: s.size_range, fabric: f.fabric || s.fabric, fabric_kind: s.fabric_kind,
      trims: f.trims || s.trims.join('\n'), construction: f.construction || s.construction.join('\n') });
    setSpec(s.spec.map((r) => ({ ...r })));
  }
  function pickPdf(e) {
    const file = e.target.files[0]; if (!file) return;
    if (file.type !== 'application/pdf') { setErr('Tech pack must be a PDF.'); return; }
    if (file.size > LIMITS.techPackMaxMB * 1048576) { setErr(`PDF is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${LIMITS.techPackMaxMB} MB; export it with "reduce file size".`); return; }
    setErr(null); setPdf(file);
  }
  async function save() {
    const rows = spec.filter((r) => r.label && r.spec_cm !== '').map((r, i) => ({ ...r, code: r.code || 'POM' + (i + 1), spec_cm: +r.spec_cm, tol: +r.tol || 0.5 }));
    const cols = colors.filter((c) => c.name);
    if (!f.code || !f.name) return setErr('Style number and name are needed.');
    if (!cols.length) return setErr('Add at least one colourway.');
    if (rows.length < 3) return setErr('Add at least 3 measurements to the spec sheet.');
    const id = await store.createStyle({ ...f, colors: cols.map((c, i) => ({ ...c, code: c.code || 'C' + (i + 1) })), spec: rows,
      trims: f.trims.split('\n').map((x) => x.trim()).filter(Boolean), construction: f.construction.split('\n').map((x) => x.trim()).filter(Boolean), techPackFile: pdf }, actor);
    toast('Tech pack saved. It is now in the 3D desk queue.');
    location.hash = '#/style/' + id;
  }

  return (
    <div className="page" style={{ maxWidth: 1000 }}>
      <div className="page-head">
        <div className="grow"><div className="eyebrow">Step 1 of 3 · tech pack → 3D model → buyer review</div><h1>New tech pack</h1></div>
        <span className="small muted">Start from:</span>
        {Object.entries(BLOCKS).map(([k, b]) => <button key={k} className="btn sm" onClick={() => useBlock(k)}>{b.label}</button>)}
      </div>
      <div className="card">
        <label className={`drop${pdf ? ' has' : ''}`} style={{ display: 'block' }}>
          <input type="file" accept="application/pdf" onChange={pickPdf} hidden />
          {pdf ? <><Ic.Doc /> <b>{pdf.name}</b> · {(pdf.size / 1048576).toFixed(1)} MB attached <span className="small muted">(click to replace)</span></>
            : <><Ic.Upload /> <b>Attach the tech pack PDF</b><div className="small muted">Up to {LIMITS.techPackMaxMB} MB. The 3D artist works from it; the form below is what the buyer checks against.</div></>}
        </label>

        <div className="section"><h2>Style</h2></div>
        <div className="form-grid">
          <div className="field"><label htmlFor="code">Style no.</label><input id="code" value={f.code} onChange={set('code')} placeholder="KTX-T102" /></div>
          <div className="field span2"><label htmlFor="name">Style name</label><input id="name" value={f.name} onChange={set('name')} placeholder="Women's boxy tee" /></div>
          <div className="field"><label htmlFor="season">Season</label><input id="season" value={f.season} onChange={set('season')} /></div>
          <div className="field"><label htmlFor="cat">Category</label><select id="cat" value={f.category} onChange={set('category')}>{['Knit top', 'Woven top', 'Woven bottom', 'Knit bottom', 'Dress', 'Outerwear'].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div className="field"><label htmlFor="bs">Sample size</label><input id="bs" value={f.base_size} onChange={set('base_size')} /></div>
          <div className="field"><label htmlFor="sr">Size range</label><input id="sr" value={f.size_range} onChange={set('size_range')} /></div>
          <div className="field"><label htmlFor="buyer">Buyer</label><select id="buyer" value={f.buyer_id || store.buyers()[0].id} onChange={set('buyer_id')}>{store.buyers().map((b) => <option key={b.id} value={b.id}>{b.company}</option>)}</select></div>
          <div className="field span4"><label htmlFor="fab">Fabric</label><input id="fab" value={f.fabric} onChange={set('fabric')} placeholder="100% cotton single jersey, 180 g/m²" /></div>
          <div className="field"><label htmlFor="fk">Fabric surface in 3D</label><select id="fk" value={f.fabric_kind} onChange={set('fabric_kind')}><option value="jersey">Jersey knit</option><option value="pique">Piqué</option><option value="twill">Twill</option></select></div>
        </div>

        <div className="section"><h2>Colourways</h2><span className="small muted">Shown as swatches in the 3D viewer</span></div>
        <table className="grid-table"><thead><tr><th style={{ width: 60 }}>Colour</th><th>Name</th><th style={{ width: 110 }}>Code</th><th style={{ width: 150 }}>Pantone</th><th style={{ width: 30 }} /></tr></thead>
          <tbody>{colors.map((c, i) => (
            <tr key={i}>
              <td><input type="color" value={c.hex} onChange={(e) => setColors(colors.map((x, j) => j === i ? { ...x, hex: e.target.value } : x))} style={{ padding: 2, height: 34 }} aria-label="Colour" /></td>
              <td><input value={c.name} onChange={(e) => setColors(colors.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} placeholder="Heather grey" aria-label="Colour name" /></td>
              <td><input value={c.code} onChange={(e) => setColors(colors.map((x, j) => j === i ? { ...x, code: e.target.value } : x))} placeholder="HGR" aria-label="Colour code" /></td>
              <td><input value={c.pantone} onChange={(e) => setColors(colors.map((x, j) => j === i ? { ...x, pantone: e.target.value } : x))} placeholder="17-4402 TCX" aria-label="Pantone" /></td>
              <td><button className="btn ghost sm" onClick={() => setColors(colors.filter((_, j) => j !== i))} aria-label="Remove colour"><Ic.X /></button></td>
            </tr>))}
          </tbody></table>
        <button className="btn sm" style={{ marginTop: 6 }} onClick={() => setColors([...colors, { code: '', name: '', hex: '#777777', pantone: '' }])}><Ic.Plus /> Colourway</button>

        <div className="section"><h2>Spec sheet</h2><span className="small muted">Size {f.base_size}, centimetres, flat measurements</span></div>
        <table className="grid-table"><thead><tr><th style={{ width: 110 }}>Code</th><th>Point of measure</th><th>How to measure</th><th style={{ width: 90 }}>Spec cm</th><th style={{ width: 80 }}>Tol ±</th><th style={{ width: 30 }} /></tr></thead>
          <tbody>{spec.map((r, i) => {
            const upd = (k) => (e) => setSpec(spec.map((x, j) => j === i ? { ...x, [k]: e.target.value } : x));
            return (
              <tr key={i}>
                <td><input value={r.code} onChange={upd('code')} placeholder="CHEST" aria-label="Code" /></td>
                <td><input value={r.label} onChange={upd('label')} placeholder="Chest width" aria-label="Point of measure" /></td>
                <td><input value={r.how} onChange={upd('how')} placeholder="2.5 cm below armhole" aria-label="How to measure" /></td>
                <td><input type="number" step="0.1" value={r.spec_cm} onChange={upd('spec_cm')} aria-label="Spec cm" /></td>
                <td><input type="number" step="0.1" value={r.tol} onChange={upd('tol')} aria-label="Tolerance" /></td>
                <td><button className="btn ghost sm" onClick={() => setSpec(spec.filter((_, j) => j !== i))} aria-label="Remove row"><Ic.X /></button></td>
              </tr>);
          })}</tbody></table>
        <button className="btn sm" style={{ marginTop: 6 }} onClick={() => setSpec([...spec, blankRow()])}><Ic.Plus /> Measurement</button>

        <div className="section"><h2>Trims and construction</h2></div>
        <div className="form-grid">
          <div className="field span2"><label htmlFor="tr">Trims, one per line</label><textarea id="tr" value={f.trims} onChange={set('trims')} placeholder={'Woven main label\n1x1 rib neckband'} /></div>
          <div className="field span2"><label htmlFor="cn">Construction notes, one per line</label><textarea id="cn" value={f.construction} onChange={set('construction')} placeholder={'Coverstitch hem 2 cm\nShoulder tape'} /></div>
        </div>
        {err && <p className="err">{err}</p>}
        <div style={{ display: 'flex', gap: 10, marginTop: 20, alignItems: 'center' }}>
          <button className="btn primary" onClick={save}>Save tech pack</button>
          <span className="small muted">Saved as Draft. The 3D artist gets it in their queue.</span>
        </div>
      </div>
    </div>
  );
}
