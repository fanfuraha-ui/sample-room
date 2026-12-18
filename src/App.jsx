import { lazy, Suspense, useEffect, useState } from 'react';
import * as store from './data/store.js';
import { Toaster } from './ui/bits.jsx';
import * as Ic from './ui/icons.jsx';
import Dashboard from './screens/Dashboard.jsx';

const StyleRoom = lazy(() => import('./screens/StyleRoom.jsx'));
const Review = lazy(() => import('./screens/Review.jsx'));
const Intake = lazy(() => import('./screens/Intake.jsx'));
const Artist = lazy(() => import('./screens/Artist.jsx'));
const Outbox = lazy(() => import('./screens/Outbox.jsx'));

// Hash routes so the build runs from any static host (GitHub Pages included)
// and a review link is a plain URL: …/#/r/<token>
function useRoute() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => { const f = () => setHash(location.hash || '#/'); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return hash.slice(1).split('/').filter(Boolean);
}

export default function App() {
  const r = useRoute();
  const [role, setRole] = useState(() => localStorage.getItem('sr.role') || 'exporter');
  useEffect(() => { localStorage.setItem('sr.role', role); }, [role]);
  const exp = store.exporterProfile();
  const actor = role === 'artist'
    ? { name: 'Brian Otieno', role: 'artist', email: 'studio@riftvalley-apparel.example' }
    : { name: exp.contact_name, role: 'exporter', email: exp.email };

  // Buyer review link: its own minimal chrome, no navigation into the factory side.
  if (r[0] === 'r') return <Suspense fallback={null}><Review token={r[1]} /><Toaster /></Suspense>;

  const at = r[0] || '';
  return (
    <>
      <header className="top">
        <a className="brand" href="#/"><Ic.Hanger /><b>Sample Room</b><small>3D sampling</small></a>
        <nav className="nav">
          <a href="#/" className={at === '' || at === 'style' ? 'on' : ''}>Styles</a>
          <a href="#/new" className={at === 'new' ? 'on' : ''}>New tech pack</a>
          <a href="#/artist" className={at === 'artist' ? 'on' : ''}>3D desk</a>
          <a href="#/outbox" className={at === 'outbox' ? 'on' : ''}>Notifications</a>
        </nav>
        <div className="who">
          {store.mode === 'demo' && <span className="demo-flag" title="Data lives in this browser">Demo</span>}
          <span>Signed in as</span>
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Switch user">
            <option value="exporter">{exp.contact_name} · Merchandiser</option>
            <option value="artist">Brian Otieno · 3D artist</option>
          </select>
        </div>
      </header>
      <Suspense fallback={<div className="page faint">Loading…</div>}>
        {at === '' && <Dashboard />}
        {at === 'style' && <StyleRoom id={r[1]} actor={actor} />}
        {at === 'new' && <Intake actor={actor} />}
        {at === 'artist' && <Artist styleId={r[1]} actor={actor} />}
        {at === 'outbox' && <Outbox />}
      </Suspense>
      <Toaster />
    </>
  );
}
