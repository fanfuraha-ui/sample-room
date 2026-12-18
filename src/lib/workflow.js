// Approval workflow: Draft -> Sent -> Changes requested -> Sent (new version) -> Approved.
// Every change is written as an event row (who, when, which model version, file hash),
// so the latest event is the status and the full list is the audit trail.

export const STATUS = {
  draft: { label: 'Draft', tone: 'ink' },
  sent: { label: 'Sent', tone: 'tape' },
  changes_requested: { label: 'Changes requested', tone: 'pin' },
  approved: { label: 'Approved', tone: 'ok' },
};

// [from, to, who may do it]
const RULES = [
  ['draft', 'sent', 'exporter'],
  ['sent', 'changes_requested', 'buyer'],
  ['sent', 'approved', 'buyer'],
  ['changes_requested', 'sent', 'exporter'],
  ['approved', 'draft', 'exporter'], // re-open, e.g. buyer asks for a late change
];

/**
 * Can `role` move a style from `from` to `to`?
 * ctx.latestVersion: newest model version; ctx.reviewedVersion: version the buyer last decided on
 * Returns { ok, reason }.
 */
export function canMove(from, to, role, ctx = {}) {
  const rule = RULES.find(([f, t]) => f === from && t === to);
  if (!rule) return { ok: false, reason: `A style cannot go from ${STATUS[from]?.label || from} to ${STATUS[to]?.label || to}.` };
  if (rule[2] !== role) return { ok: false, reason: `Only the ${rule[2]} can do this.` };
  if (to === 'sent' && !ctx.latestVersion) return { ok: false, reason: 'Upload a 3D model before sending.' };
  if (from === 'changes_requested' && to === 'sent' && !(ctx.latestVersion > (ctx.reviewedVersion || 0)))
    return { ok: false, reason: 'Upload a new model version with the requested changes first.' };
  if (to === 'approved' && ctx.openPins > 0 && !ctx.force)
    return { ok: false, reason: `${ctx.openPins} pinned comment(s) are still open.`, soft: true };
  return { ok: true };
}

export function nextActions(status, role, ctx) {
  return RULES.filter(([f, , r]) => f === status && r === role).map(([, t]) => ({ to: t, ...canMove(status, t, role, { ...ctx, force: true }) }));
}

/** Current status = last event; also returns the version the buyer last decided on. */
export function currentStatus(events) {
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const last = sorted[sorted.length - 1];
  const decided = sorted.filter((e) => e.to === 'changes_requested' || e.to === 'approved').pop();
  return { status: last ? last.to : 'draft', since: last?.at, reviewedVersion: decided?.version || 0, approvedAt: last?.to === 'approved' ? last.at : null };
}

/** Days between first send and approval (the number the validation plan tracks). */
export function cycleDays(events) {
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const first = sorted.find((e) => e.to === 'sent');
  const appr = sorted.filter((e) => e.to === 'approved').pop();
  if (!first || !appr) return null;
  return +((Date.parse(appr.at) - Date.parse(first.at)) / 86400000).toFixed(1);
}
