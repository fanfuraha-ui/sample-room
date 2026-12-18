import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, waLink } from '../src/lib/notify.js';
import { SEED } from '../src/data/seed.js';

const base = { style: SEED.styles[0], exporter: SEED.exporter, buyer: SEED.buyer, link: 'https://x/#/r/abc' };
test('sharing goes to the buyer by email and WhatsApp with the link', () => {
  const m = compose('shared', { ...base, actor: { name: 'Wanjiru', role: 'exporter' } });
  assert.deepEqual(m.map((x) => [x.channel, x.audience]), [['email', 'buyer'], ['whatsapp', 'buyer']]);
  assert.ok(m[0].text.includes('https://x/#/r/abc'));
});
test('buyer comment goes to the factory; factory reply goes to the buyer', () => {
  assert.ok(compose('commented', { ...base, actor: { name: 'Dana', role: 'buyer' }, body: 'hi' }).every((x) => x.audience === 'exporter'));
  assert.ok(compose('commented', { ...base, actor: { name: 'Wanjiru', role: 'exporter' }, body: 'hi' }).every((x) => x.audience === 'buyer'));
});
test('approval reaches the factory on WhatsApp first', () => {
  const m = compose('approved', { ...base, actor: { name: 'Dana Ortiz', role: 'buyer' }, version: 2, body: 'Go' });
  assert.equal(m[0].channel, 'whatsapp'); assert.match(m[0].subject, /APPROVED/);
});
test('wa.me link strips formatting from the number', () => {
  assert.equal(waLink('+254 700 000 101', 'a b'), 'https://wa.me/254700000101?text=a%20b');
});
