// Who hears about what, and the words they get. The same templates run in the
// Supabase edge function (supabase/functions/notify) for real email and WhatsApp.

export const EVENTS = {
  shared: 'Sample shared',
  new_version: 'New version',
  commented: 'New comment',
  changes_requested: 'Changes requested',
  approved: 'Approved',
};

/** Returns a list of {channel, to, audience, subject, text}. */
export function compose(event, { style, exporter, buyer, link, actor, body, version }) {
  const tag = `${style.code} ${style.name}`;
  const out = [];
  const toBuyer = (subject, text) => {
    if (buyer?.email) out.push({ channel: 'email', to: buyer.email, audience: 'buyer', subject, text });
    if (buyer?.whatsapp) out.push({ channel: 'whatsapp', to: buyer.whatsapp, audience: 'buyer', subject, text });
  };
  const toExporter = (subject, text) => {
    if (exporter?.whatsapp) out.push({ channel: 'whatsapp', to: exporter.whatsapp, audience: 'exporter', subject, text });
    if (exporter?.email) out.push({ channel: 'email', to: exporter.email, audience: 'exporter', subject, text });
  };
  if (event === 'shared' || event === 'new_version') {
    const what = event === 'shared' ? 'is ready for your review' : `version ${version} is ready for your review`;
    toBuyer(`${tag}: 3D sample ${event === 'shared' ? 'ready' : 'v' + version}`,
      `Hello ${buyer?.name?.split(' ')[0] || ''}, the 3D sample for ${tag} ${what}. Rotate it, switch colourways, pin comments and approve here, no login needed: ${link}\n\n${exporter.name}`);
  } else if (event === 'commented') {
    const text = `${actor.name} commented on ${tag}: "${trim(body)}" ${link}`;
    if (actor.role === 'buyer') toExporter(`${tag}: new buyer comment`, text);
    else toBuyer(`${tag}: reply from ${exporter.name}`, text);
  } else if (event === 'changes_requested') {
    toExporter(`${tag}: changes requested`, `${actor.name} requested changes on ${tag} v${version}: "${trim(body)}" ${link}`);
  } else if (event === 'approved') {
    toExporter(`${tag}: APPROVED`, `${actor.name} approved ${tag} v${version}${body ? `: "${trim(body)}"` : ''}. Audit record: ${link}`);
  }
  return out;
}

const trim = (s = '', n = 140) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Click-to-send fallbacks that work with no backend at all. */
export function waLink(to, text) { return `https://wa.me/${(to || '').replace(/[^\d]/g, '')}?text=${encodeURIComponent(text)}`; }
export function mailLink(to, subject, text) { return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`; }
