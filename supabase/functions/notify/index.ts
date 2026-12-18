// Supabase Edge Function: sends the email / WhatsApp alerts.
// Trigger: Database Webhook on INSERT into public.notifications (Dashboard →
// Database → Webhooks → "notifications insert" → this function).
// Secrets: RESEND_API_KEY, MAIL_FROM ("Sample Room <samples@yourdomain>"),
//          WA_TOKEN, WA_PHONE_ID (WhatsApp Cloud API), WA_TEMPLATE (approved
//          template with one body parameter, e.g. "sample_update"), APP_URL.
// The wording comes from _shared/notify.js, the same file the app uses.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { compose } from '../_shared/notify.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const APP_URL = Deno.env.get('APP_URL') ?? '';

async function sendEmail(to: string, subject: string, text: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key) return { ok: false, error: 'RESEND_API_KEY not set' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: Deno.env.get('MAIL_FROM'), to: [to], subject, text }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, provider_id: j.id } : { ok: false, error: j.message ?? r.statusText };
}

// Business-initiated WhatsApp messages must use an approved template; the
// composed text goes in as the template's single body parameter.
async function sendWhatsApp(to: string, text: string) {
  const token = Deno.env.get('WA_TOKEN'), phoneId = Deno.env.get('WA_PHONE_ID');
  if (!token || !phoneId) return { ok: false, error: 'WhatsApp secrets not set' };
  const r = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: to.replace(/[^\d]/g, ''), type: 'template',
      template: { name: Deno.env.get('WA_TEMPLATE') ?? 'sample_update', language: { code: 'en' },
        components: [{ type: 'body', parameters: [{ type: 'text', text: text.slice(0, 1000) }] }] },
    }),
  });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, provider_id: j.messages?.[0]?.id } : { ok: false, error: j.error?.message ?? r.statusText };
}

Deno.serve(async (req) => {
  const payload = await req.json();
  const n = payload.record;                     // the inserted notifications row
  if (!n || n.status !== 'queued') return new Response('skip');

  const { data: style } = await db.from('styles').select('id, code, name, exporter:exporters(*), buyer:buyers(*)').eq('id', n.style_id).single();
  const { data: link } = await db.from('review_links').select('token').eq('style_id', n.style_id).eq('revoked', false).limit(1).maybeSingle();
  const url = link ? `${APP_URL}#/r/${link.token}` : APP_URL;

  const msgs = compose(n.event, {
    style, exporter: style.exporter, buyer: style.buyer, link: url,
    actor: { name: n.actor_name, role: n.actor_role }, body: n.body ?? '', version: n.version,
  });
  const deliveries = [];
  for (const m of msgs) {
    const res = m.channel === 'email' ? await sendEmail(m.to, m.subject, m.text) : await sendWhatsApp(m.to, m.text);
    deliveries.push({ channel: m.channel, to: m.to, ...res });
  }
  const okCount = deliveries.filter((d) => d.ok).length;
  const status = okCount === deliveries.length ? 'sent' : okCount ? 'partial' : 'failed';
  await db.from('notifications').update({ status, deliveries, sent_at: new Date().toISOString() }).eq('id', n.id);
  return Response.json({ status, deliveries });
});
