// Data layer. Screens call these functions only; they never touch storage
// directly, so swapping demo storage for Supabase is one file (./supabase.js).
//
// Demo mode keeps one JSON document in localStorage (tables mirror the SQL
// schema) and uploaded files in IndexedDB. Two tabs of the same browser see
// each other's changes, so an exporter tab and a buyer tab can be shown side by side.
import { SEED } from './seed.js';
import { compose } from '../lib/notify.js';
import { canMove, currentStatus } from '../lib/workflow.js';
import teeV1 from './models/tee-v1.json';
import teeV2 from './models/tee-v2.json';
import trV1 from './models/trousers-v1.json';
import trV2 from './models/trousers-v2.json';

export const MODEL_META = { 'tee-v1': teeV1, 'tee-v2': teeV2, 'trousers-v1': trV1, 'trousers-v2': trV2 };
const KEY = 'sr.db.v1';
const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 9);
const now = () => new Date().toISOString();
const listeners = new Set();

let db = null;

function seedDb() {
  const d = {
    exporters: [{ ...SEED.exporter }],
    buyers: [{ id: 'buy-hp', ...SEED.buyer }],
    styles: [], spec_rows: [], assets: [], review_links: [], comments: [], events: [], checks: [], notifications: [], files: [],
  };
  for (const s of SEED.styles) {
    const { spec, ...rest } = s;
    d.styles.push({ ...rest, exporter_id: SEED.exporter.id, buyer_id: 'buy-hp', created_at: SEED.events.find((e) => e.style_id === s.id)?.at });
    spec.forEach((r, i) => d.spec_rows.push({ style_id: s.id, order: i, ...r }));
  }
  for (const a of SEED.assets) {
    const m = MODEL_META[a.model];
    d.assets.push({ ...a, url: `models/${m.file}`, bytes: m.bytes, triangles: m.triangles, poms: m.poms, uploaded_by: SEED.artist.name, sha256: null });
  }
  for (const e of SEED.events) {
    const asset = e.asset && d.assets.find((x) => x.id === e.asset);
    d.events.push({ id: uid('ev'), style_id: e.style_id, from: null, to: e.to, asset_id: e.asset || null, version: asset?.version || null, actor_name: e.actor, actor_role: e.role, note: e.note, at: e.at, user_agent: 'seed', sha256: null });
  }
  for (const l of SEED.links) d.review_links.push({ id: uid('lnk'), ...l, revoked: false, opened_at: null, opens: 0 });
  for (const c of SEED.comments) d.comments.push({ id: c.id, style_id: c.style_id, asset_id: c.asset_id, author_name: c.author, author_role: c.role, body: c.body, pin: c.pin || null, reply_to: c.reply_to || null, resolved: c.id === 'c1', at: c.at });
  for (const n of SEED.notifications) {
    const style = d.styles.find((s) => s.id === n.style_id);
    const msgs = compose(n.event, { style, exporter: SEED.exporter, buyer: SEED.buyer, link: '(review link)', actor: n.event === 'shared' ? { name: SEED.exporter.contact_name, role: 'exporter' } : { name: SEED.buyer.name, role: 'buyer' }, body: '', version: 1 });
    const m = msgs.find((x) => x.channel === n.channel) || msgs[0];
    d.notifications.push({ id: uid('ntf'), style_id: n.style_id, event: n.event, channel: n.channel, to: n.to, subject: m?.subject, text: m?.text, status: 'simulated', at: n.at });
  }
  return d;
}

function load() {
  if (db) return db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db || !db.styles) { db = seedDb(); save(false); }
  return db;
}
function save(emit = true) {
  localStorage.setItem(KEY, JSON.stringify(db));
  if (emit) listeners.forEach((f) => f());
}
window.addEventListener('storage', (e) => { if (e.key === KEY) { db = null; load(); listeners.forEach((f) => f()); } });

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function resetDemo() { localStorage.removeItem(KEY); db = null; load(); idbClear(); listeners.forEach((f) => f()); }
export const mode = 'demo';

// ---------- reads ----------
function hydrate(style) {
  const d = load();
  const spec = d.spec_rows.filter((r) => r.style_id === style.id).sort((a, b) => a.order - b.order);
  const assets = d.assets.filter((a) => a.style_id === style.id).sort((a, b) => a.version - b.version);
  const events = d.events.filter((e) => e.style_id === style.id).sort((a, b) => a.at.localeCompare(b.at));
  const comments = d.comments.filter((c) => c.style_id === style.id).sort((a, b) => a.at.localeCompare(b.at));
  const links = d.review_links.filter((l) => l.style_id === style.id && !l.revoked);
  const st = currentStatus(events);
  return { ...style, spec, assets, latest: assets[assets.length - 1] || null, events, comments, links, ...st,
    exporter: d.exporters.find((x) => x.id === style.exporter_id), buyer: d.buyers.find((b) => b.id === style.buyer_id),
    checks: d.checks.filter((c) => c.style_id === style.id) };
}

export async function listStyles() { const d = load(); return d.styles.map(hydrate).sort((a, b) => (b.since || '').localeCompare(a.since || '')); }
export async function getStyle(id) { const s = load().styles.find((x) => x.id === id); return s ? hydrate(s) : null; }
export async function getReview(token, { countOpen = false } = {}) {
  const d = load();
  const link = d.review_links.find((l) => l.token === token && !l.revoked);
  if (!link) return null;
  if (countOpen) { link.opens += 1; link.opened_at = link.opened_at || now(); save(false); }
  return { link, style: await getStyle(link.style_id) };
}
export async function listNotifications() { return [...load().notifications].sort((a, b) => b.at.localeCompare(a.at)); }
export function exporterProfile() { return load().exporters[0]; }
export function buyers() { return load().buyers; }

export function reviewUrl(token) { return `${location.origin}${location.pathname}#/r/${token}`; }

// ---------- writes ----------
function notify(event, style, extra) {
  const d = load();
  const link = d.review_links.find((l) => l.style_id === style.id && !l.revoked);
  const msgs = compose(event, { style, exporter: style.exporter, buyer: style.buyer, link: link ? reviewUrl(link.token) : '', ...extra });
  for (const m of msgs) d.notifications.push({ id: uid('ntf'), style_id: style.id, event, ...m, status: 'simulated', at: now() });
}

export async function createStyle(input, actor) {
  const d = load();
  const id = uid('sty');
  const { spec, techPackFile, ...rest } = input;
  let tech_pack = null;
  if (techPackFile) { tech_pack = { name: techPackFile.name, bytes: techPackFile.size, key: uid('file') }; await idbPut(tech_pack.key, techPackFile); }
  d.styles.push({ id, ...rest, tech_pack, exporter_id: d.exporters[0].id, buyer_id: input.buyer_id || d.buyers[0].id, created_at: now() });
  spec.forEach((r, i) => d.spec_rows.push({ style_id: id, order: i, ...r }));
  d.events.push({ id: uid('ev'), style_id: id, from: null, to: 'draft', actor_name: actor.name, actor_role: 'exporter', note: 'Tech pack uploaded', at: now(), user_agent: navigator.userAgent });
  save();
  return id;
}

export async function addAsset(styleId, { file, buffer, sha256, report, poms, source_tool, note, model }, actor) {
  const d = load();
  const prev = d.assets.filter((a) => a.style_id === styleId);
  const version = prev.length ? Math.max(...prev.map((a) => a.version)) + 1 : 1;
  const id = uid('ast');
  await idbPut(id, new Blob([buffer], { type: 'model/gltf-binary' }));
  d.assets.push({ id, style_id: styleId, version, url: null, model: model || null, file_name: file?.name, bytes: buffer.byteLength, triangles: report.triangles, poms, sha256, source_tool, note, uploaded_by: actor.name, created_at: now() });
  const style = hydrate(d.styles.find((s) => s.id === styleId));
  if (style.status !== 'draft') notify('new_version', style, { version });
  save();
  return id;
}

export async function assetUrl(asset) {
  if (asset.url) return asset.url;
  const blob = await idbGet(asset.id);
  return blob ? URL.createObjectURL(blob) : null;
}

export async function assetHash(asset) {
  if (asset.sha256) return asset.sha256;
  const { sha256 } = await import('../lib/glb.js');
  const buf = await (await fetch(await assetUrl(asset))).arrayBuffer();
  const h = await sha256(buf);
  const d = load(); const a = d.assets.find((x) => x.id === asset.id); if (a) { a.sha256 = h; save(false); }
  return h;
}

export async function ensureLink(styleId) {
  const d = load();
  let l = d.review_links.find((x) => x.style_id === styleId && !x.revoked);
  if (!l) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    const token = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, (c) => ({ '+': 'k', '/': 'r', '=': '' }[c]));
    l = { id: uid('lnk'), style_id: styleId, token, created_at: now(), revoked: false, opened_at: null, opens: 0 };
    d.review_links.push(l); save();
  }
  return l;
}

export async function revokeLink(styleId) {
  const d = load();
  d.review_links.filter((x) => x.style_id === styleId).forEach((l) => (l.revoked = true));
  save();
}

/** Status change. Throws with a readable reason when the workflow forbids it. */
export async function moveStatus(styleId, to, { actor, note, force }) {
  const d = load();
  const style = hydrate(d.styles.find((s) => s.id === styleId));
  const openPins = style.comments.filter((c) => c.pin && !c.resolved && c.asset_id === style.latest?.id).length;
  const check = canMove(style.status, to, actor.role, { latestVersion: style.latest?.version || 0, reviewedVersion: style.reviewedVersion, openPins, force });
  if (!check.ok) { const e = new Error(check.reason); e.soft = check.soft; throw e; }
  if (to === 'sent') await ensureLink(styleId);
  const sha = style.latest ? await assetHash(style.latest) : null;
  const d2 = load();
  d2.events.push({ id: uid('ev'), style_id: styleId, from: style.status, to, asset_id: style.latest?.id || null, version: style.latest?.version || null,
    actor_name: actor.name, actor_email: actor.email || null, actor_role: actor.role, note: note || '', at: now(), user_agent: navigator.userAgent, sha256: sha });
  const fresh = hydrate(d2.styles.find((s) => s.id === styleId));
  if (to === 'sent') notify(style.reviewedVersion ? 'new_version' : 'shared', fresh, { version: fresh.latest.version });
  if (to === 'changes_requested' || to === 'approved') notify(to, fresh, { actor, body: note, version: fresh.latest?.version });
  save();
}

export async function addComment({ styleId, assetId, body, pin, replyTo }, actor) {
  const d = load();
  const c = { id: uid('cmt'), style_id: styleId, asset_id: assetId, author_name: actor.name, author_email: actor.email || null, author_role: actor.role, body, pin: pin || null, reply_to: replyTo || null, resolved: false, at: now() };
  d.comments.push(c);
  notify('commented', hydrate(d.styles.find((s) => s.id === styleId)), { actor, body });
  save();
  return c;
}

export async function setResolved(commentId, resolved) {
  const d = load(); const c = d.comments.find((x) => x.id === commentId); if (c) c.resolved = resolved; save();
}

export async function setCheck(styleId, assetId, key, checked, actor) {
  const d = load();
  d.checks = d.checks.filter((c) => !(c.style_id === styleId && c.asset_id === assetId && c.key === key));
  if (checked) d.checks.push({ style_id: styleId, asset_id: assetId, key, by: actor.name, at: now() });
  save();
}

export async function markNotification(id, status) {
  const d = load(); const n = d.notifications.find((x) => x.id === id); if (n) n.status = status; save();
}

export async function techPackBlob(key) { return idbGet(key); }

// ---------- IndexedDB for files ----------
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('sample-room', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbPut(k, v) { const x = await idb(); return new Promise((res, rej) => { const t = x.transaction('files', 'readwrite'); t.objectStore('files').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbGet(k) { const x = await idb(); return new Promise((res) => { const r = x.transaction('files').objectStore('files').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }
async function idbClear() { try { const x = await idb(); x.transaction('files', 'readwrite').objectStore('files').clear(); } catch { /* ignore */ } }
