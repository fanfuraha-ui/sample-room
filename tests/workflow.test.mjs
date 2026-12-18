import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove, nextActions, currentStatus, cycleDays } from '../src/lib/workflow.js';

test('happy path: draft -> sent -> approved', () => {
  assert.equal(canMove('draft', 'sent', 'exporter', { latestVersion: 1 }).ok, true);
  assert.equal(canMove('sent', 'approved', 'buyer', {}).ok, true);
});
test('cannot send without a model', () => {
  const r = canMove('draft', 'sent', 'exporter', { latestVersion: 0 });
  assert.equal(r.ok, false); assert.match(r.reason, /Upload a 3D model/);
});
test('only the buyer approves; exporter cannot', () => {
  assert.equal(canMove('sent', 'approved', 'exporter', {}).ok, false);
});
test('re-send after changes needs a newer version', () => {
  assert.equal(canMove('changes_requested', 'sent', 'exporter', { latestVersion: 1, reviewedVersion: 1 }).ok, false);
  assert.equal(canMove('changes_requested', 'sent', 'exporter', { latestVersion: 2, reviewedVersion: 1 }).ok, true);
});
test('approval with open pins is a soft stop unless forced', () => {
  const r = canMove('sent', 'approved', 'buyer', { openPins: 2 });
  assert.equal(r.ok, false); assert.equal(r.soft, true);
  assert.equal(canMove('sent', 'approved', 'buyer', { openPins: 2, force: true }).ok, true);
});
test('no jumping from draft straight to approved', () => {
  assert.equal(canMove('draft', 'approved', 'buyer', {}).ok, false);
});
test('nextActions lists what each role may do', () => {
  assert.deepEqual(nextActions('sent', 'buyer', {}).map((a) => a.to), ['changes_requested', 'approved']);
  assert.deepEqual(nextActions('approved', 'exporter', {}).map((a) => a.to), ['draft']);
});
test('status and cycle time come from the event log', () => {
  const ev = [
    { to: 'draft', at: '2026-12-01T08:00:00Z' },
    { to: 'sent', version: 1, at: '2026-12-02T08:00:00Z' },
    { to: 'changes_requested', version: 1, at: '2026-12-03T08:00:00Z' },
    { to: 'sent', version: 2, at: '2026-12-04T08:00:00Z' },
    { to: 'approved', version: 2, at: '2026-12-05T20:00:00Z' },
  ];
  const s = currentStatus(ev);
  assert.equal(s.status, 'approved'); assert.equal(s.reviewedVersion, 2); assert.equal(s.approvedAt, '2026-12-05T20:00:00Z');
  assert.equal(cycleDays(ev), 3.5);
});
