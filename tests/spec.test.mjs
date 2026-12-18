import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSpec, fmtDelta, checklistItems } from '../src/lib/spec.js';
import { SEED } from '../src/data/seed.js';
import fs from 'node:fs';

const meta = (m) => JSON.parse(fs.readFileSync(new URL(`../src/data/models/${m}.json`, import.meta.url)));
const tee = SEED.styles[0], chino = SEED.styles[1];

test('tee v1 has the front neck 1.5 cm too deep; v2 is in tolerance', () => {
  const v1 = compareSpec(tee.spec, meta('tee-v1').poms);
  assert.equal(v1.out, 1);
  const bad = v1.rows.find((r) => r.status === 'out');
  assert.equal(bad.code, 'NECK_DROP_F'); assert.equal(bad.delta, 1.5);
  const v2 = compareSpec(tee.spec, meta('tee-v2').poms);
  assert.equal(v2.out, 0); assert.equal(v2.ok, tee.spec.length);
});
test('chino v1 inseam is 2.5 cm short', () => {
  const r = compareSpec(chino.spec, meta('trousers-v1').poms).rows.find((x) => x.code === 'INSEAM');
  assert.equal(r.status, 'out'); assert.equal(r.delta, -2.5);
});
test('tolerance edge counts as in', () => {
  const r = compareSpec([{ code: 'A', spec_cm: 50, tol: 1 }], [{ code: 'A', measured_cm: 51 }]).rows[0];
  assert.equal(r.status, 'ok');
});
test('missing measurement is flagged, not passed', () => {
  const s = compareSpec([{ code: 'A', spec_cm: 50, tol: 1 }], []);
  assert.equal(s.missing, 1); assert.equal(s.rows[0].status, 'missing');
});
test('every POM has callout anchors in the demo models', () => {
  for (const m of ['tee-v2', 'trousers-v2']) for (const p of meta(m).poms) assert.equal(p.a.length + p.b.length, 6, `${m} ${p.code}`);
});
test('delta formatting', () => { assert.equal(fmtDelta(1.5), '+1.5'); assert.equal(fmtDelta(-2.5), '−2.5'); assert.equal(fmtDelta(0), '±0'); });
test('checklist has fabric, colour, trims, construction plus one line per POM', () => {
  assert.equal(checklistItems(tee).length, 4 + tee.spec.length);
});
