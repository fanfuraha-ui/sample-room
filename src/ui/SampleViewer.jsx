import { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../data/store.js';
import { fmtKB } from '../lib/format.js';
import { fmtCm, fmtDelta } from '../lib/spec.js';
import * as Ic from './icons.jsx';

// On 2G or with Data Saver on, show the poster and wait for a tap before
// downloading three.js and the model. Everyone else gets the 3D straight away.
function slowLink() {
  const c = navigator.connection;
  return !!(c && (c.saveData || ['slow-2g', '2g'].includes(c.effectiveType)));
}

const POSTERS = { 'tee-v1': 'posters/tee.webp', 'tee-v2': 'posters/tee.webp', 'trousers-v1': 'posters/trousers.webp', 'trousers-v2': 'posters/trousers.webp' };

/**
 * props: asset, style, color, pins [{id,label,p,resolved,active}], specRows (compareSpec rows),
 * measure (bool), focusCode, pinMode, onPick({p,n}), onPinClick(id)
 */
export default function SampleViewer({ asset, style, color, pins, specRows, measure, focusCode, pinMode, onPick, onPinClick, onReady }) {
  const host = useRef(null);
  const viewer = useRef(null);
  const [state, setState] = useState(slowLink() ? 'waiting' : 'loading');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const pinClickRef = useRef(onPinClick); pinClickRef.current = onPinClick;

  // create engine + load model
  useEffect(() => {
    if (state === 'waiting' || !asset) return;
    let dead = false;
    setState('loading'); setProgress(0); setError(null);
    (async () => {
      try {
        const { GarmentViewer } = await import('../viewer/engine.js');
        if (dead) return;
        if (!viewer.current) viewer.current = new GarmentViewer(host.current, { onPick: (x) => pickRef.current && pickRef.current(x), onProgress: setProgress });
        const url = await assetUrl(asset);
        if (!url) throw new Error('Model file not found on this device.');
        await viewer.current.load(url, { bytes: asset.bytes });
        if (dead) return;
        setState('ready');
        onReady && onReady(viewer.current);
      } catch (e) {
        if (!dead) { setError(e.message || String(e)); setState('error'); }
      }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset?.id, state === 'waiting']);

  useEffect(() => () => { viewer.current && viewer.current.dispose(); viewer.current = null; }, []);

  useEffect(() => { if (state === 'ready') viewer.current.setLook({ color, fabric: style.fabric_kind }); }, [state, color, style.fabric_kind]);
  useEffect(() => { if (state === 'ready') viewer.current.setPinMode(!!pinMode); }, [state, pinMode]);
  useEffect(() => {
    if (state !== 'ready') return;
    viewer.current.setPins((pins || []).map((p) => ({ ...p, onClick: () => pinClickRef.current && pinClickRef.current(p.id) })));
  }, [state, pins]);
  useEffect(() => {
    if (state !== 'ready') return;
    const list = (specRows || []).filter((r) => r.anchors).map((r) => ({
      code: r.code, a: r.anchors.a, b: r.anchors.b, status: r.status,
      short: r.label.split(/[ ,]/)[0], text: `${fmtCm(r.measured)}${r.status === 'out' ? ` (${fmtDelta(r.delta)})` : ''}`,
    }));
    viewer.current.setCallouts(list, !!measure);
    viewer.current.focusCallout(focusCode);
  }, [state, specRows, measure, focusCode]);

  return (
    <div className="gv" ref={host} data-state={state}>
      {state !== 'ready' && (
        <div className="loadcard">
          <div className="inner">
            {POSTERS[asset?.model] && <img src={POSTERS[asset.model]} alt={`${style.name}, still image`} />}
            {state === 'waiting' && (
              <>
                <p className="muted small">Slow connection or Data Saver detected. The still above is under 20 KB.</p>
                <button className="btn primary" onClick={() => setState('loading')}><Ic.Rotate /> Load 3D sample ({fmtKB((asset?.bytes || 0) + 175000)})</button>
              </>
            )}
            {state === 'loading' && (
              <>
                <div className="loadbar"><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
                <div className="small faint mono">Loading 3D sample · {fmtKB(asset?.bytes || 0)}</div>
              </>
            )}
            {state === 'error' && <p className="err">Could not open the model: {error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
