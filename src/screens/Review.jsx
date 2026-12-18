import { useEffect, useRef, useState } from 'react';
import * as store from '../data/store.js';
import Workspace from '../ui/Workspace.jsx';
import * as Ic from '../ui/icons.jsx';

// Public, no-login review page. The token in the URL is the only key.
export default function Review({ token }) {
  const [data, setData] = useState(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => store.subscribe(() => setTick((t) => t + 1)), []);
  const counted = useRef(null);
  useEffect(() => {
    const first = counted.current !== token; counted.current = token;
    store.getReview(token, { countOpen: first }).then(setData);
  }, [token, tick]);
  useEffect(() => { if (data?.style) document.title = `${data.style.code} ${data.style.name} · 3D sample review`; }, [data]);
  if (data === undefined) return null;
  if (!data) return (
    <div className="page" style={{ maxWidth: 520, textAlign: 'center', paddingTop: 80 }}>
      <Ic.Hanger size={40} />
      <h1 style={{ margin: '10px 0' }}>This review link is not active</h1>
      <p className="muted">It may have been replaced by a newer link. Ask the factory to send it again.</p>
    </div>
  );
  const { style } = data;
  return (
    <>
      <header className="bhead">
        <span className="brand"><Ic.Hanger /><b>Sample Room</b></span>
        <span className="from">3D sample from <b>{style.exporter.name}</b><br />for {style.buyer.company}</span>
      </header>
      <Workspace key={style.id} style={style} role="buyer" />
    </>
  );
}
