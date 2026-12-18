import { useEffect, useState } from 'react';
import { STATUS } from '../lib/workflow.js';

export function StatusStamp({ status, big }) {
  const s = STATUS[status] || STATUS.draft;
  return <span className={`stamp ${s.tone}${big ? ' big' : ''}`}>{s.label}</span>;
}

export function Modal({ title, children, onClose, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={wide ? { width: 'min(640px,100%)' } : null} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

let toastSet = null;
export function toast(msg) { toastSet && toastSet(msg); }
export function Toaster() {
  const [m, setM] = useState(null);
  useEffect(() => { toastSet = (x) => { setM(x); clearTimeout(toastSet.t); toastSet.t = setTimeout(() => setM(null), 2600); }; }, []);
  return m ? <div className="toast" role="status">{m}</div> : null;
}

export function Swatches({ colors }) {
  return <div className="swatches">{colors.map((c) => <span key={c.code} className="sw" style={{ background: c.hex }} title={c.name} />)}</div>;
}

/** Remembers who is reviewing (buyer side has no login). */
export function useReviewer() {
  const [me, setMe] = useState(() => { try { return JSON.parse(localStorage.getItem('sr.reviewer')); } catch { return null; } });
  const save = (v) => { localStorage.setItem('sr.reviewer', JSON.stringify(v)); setMe(v); };
  return [me, save];
}

export function IdentityModal({ onDone, onClose, reason, preset }) {
  const [name, setName] = useState(preset?.name || '');
  const [email, setEmail] = useState(preset?.email || '');
  return (
    <Modal title="Who is reviewing?" onClose={onClose}>
      <p className="muted small">{reason || 'Your name goes on comments and on the approval record. No account needed.'}</p>
      <div className="field"><label htmlFor="rv-name">Name</label><input id="rv-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
      <div className="field"><label htmlFor="rv-email">Work email</label><input id="rv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="bar">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!name.trim() || !/\S+@\S+\.\S+/.test(email)} onClick={() => onDone({ name: name.trim(), email: email.trim(), role: 'buyer' })}>Continue</button>
      </div>
    </Modal>
  );
}
