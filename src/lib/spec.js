// Spec check: tech pack measurement vs what the 3D sample measures.

export function compareSpec(specRows, poms = []) {
  const byCode = Object.fromEntries(poms.map((p) => [p.code, p]));
  const rows = specRows.map((r) => {
    const m = byCode[r.code];
    const measured = m && m.measured_cm != null ? +m.measured_cm : null;
    const delta = measured == null ? null : +(measured - r.spec_cm).toFixed(1);
    const status = measured == null ? 'missing' : Math.abs(delta) <= r.tol + 1e-9 ? 'ok' : 'out';
    return { ...r, measured, delta, status, anchors: m && m.a ? { a: m.a, b: m.b } : null };
  });
  const count = (s) => rows.filter((r) => r.status === s).length;
  return { rows, ok: count('ok'), out: count('out'), missing: count('missing') };
}

export const fmtCm = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));
export const fmtDelta = (d) => (d == null ? '' : d === 0 ? '±0' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(1));

/** Checklist the buyer ticks off for a version: each POM plus the non-measurement items. */
export function checklistItems(style) {
  return [
    { key: 'fabric', label: `Fabric reads as specified: ${style.fabric}` },
    { key: 'colour', label: `Colourways match: ${style.colors.map((c) => c.name).join(', ')}` },
    { key: 'trims', label: `Trims present: ${style.trims.length} items` },
    { key: 'construction', label: 'Construction details visible (hems, bands, seams)' },
    ...style.spec.map((r) => ({ key: 'pom:' + r.code, label: `${r.label} ${r.spec_cm} cm ±${r.tol}`, pom: r.code })),
  ];
}
