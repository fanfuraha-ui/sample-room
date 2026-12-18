import * as store from '../data/store.js';
import { useData } from '../ui/useData.js';
import { EVENTS, waLink, mailLink } from '../lib/notify.js';
import { fmtDateTime } from '../lib/format.js';
import * as Ic from '../ui/icons.jsx';

export default function Outbox() {
  const list = useData(store.listNotifications);
  if (!list) return <div className="page faint">Loading…</div>;
  return (
    <div className="page" style={{ maxWidth: 900 }}>
      <div className="page-head"><div className="grow"><div className="eyebrow">Email and WhatsApp alerts</div><h1>Notifications</h1></div></div>
      <div className="note">
        {store.mode === 'demo'
          ? <>Demo mode: alerts are written here instead of being sent. Tap <b>WhatsApp</b> or <b>Email</b> to send one yourself; it opens with the text filled in. With Supabase connected, the <span className="mono">notify</span> function sends them automatically (Resend for email, WhatsApp Cloud API for WhatsApp).</>
          : <>Sent automatically by the notify function. Failed sends can be retried here.</>}
      </div>
      <div className="styles">
        {list.map((n) => (
          <div key={n.id} className="ntf">
            <div className={`ch ${n.channel}`}>{n.channel === 'whatsapp' ? <Ic.Whats /> : <Ic.Mail />}</div>
            <div>
              <div><b>{EVENTS[n.event]}</b> <span className="small muted">→ {n.to}</span></div>
              <div className="small faint">{n.subject}</div>
              <div className="txt">{n.text}</div>
            </div>
            <div className="acts">
              <span className="small faint nowrap">{fmtDateTime(n.at)}</span>
              <span className="stamp ink" style={{ transform: 'none' }}>{n.status}</span>
              {n.channel === 'whatsapp'
                ? <a className="btn sm" href={waLink(n.to, n.text)} target="_blank" rel="noreferrer" onClick={() => store.markNotification(n.id, 'sent by hand')}>WhatsApp</a>
                : <a className="btn sm" href={mailLink(n.to, n.subject, n.text)} onClick={() => store.markNotification(n.id, 'sent by hand')}>Email</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
