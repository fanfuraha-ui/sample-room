import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inspectGlb, sha256 } from '../src/lib/glb.js';

const load = (m) => { const b = fs.readFileSync(new URL(`../public/models/${m}.glb`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

test('demo models pass the low-bandwidth checks', () => {
  for (const m of ['tee-v1', 'tee-v2', 'trousers-v1', 'trousers-v2']) {
    const r = inspectGlb(load(m));
    assert.equal(r.ok, true, m);
    assert.equal(r.compressed, true, m);
    assert.equal(r.hasFabric, true, m);
    assert.ok(r.bytes < 300 * 1024, `${m} under 300 KB`);
    assert.ok(r.triangles > 10000 && r.triangles < 60000, `${m} triangles ${r.triangles}`);
    assert.deepEqual(r.issues, [], m);
  }
});
test('rejects a non-GLB file', () => {
  const r = inspectGlb(new TextEncoder().encode('%PDF-1.7 not a model at all').buffer);
  assert.equal(r.ok, undefined); assert.match(r.issues[0].text, /Not a .glb/);
});
test('flags heavy, uncompressed models', () => {
  const json = { asset: { version: '2.0' }, meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ count: 300000 }, { count: 900000 }], materials: [{ name: 'Material.001' }] };
  const js = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (js.length % 4)) % 4;
  const buf = new ArrayBuffer(20 + js.length + pad);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, buf.byteLength, true);
  dv.setUint32(12, js.length + pad, true); dv.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buf, 20).set(js); for (let i = 0; i < pad; i++) new Uint8Array(buf)[20 + js.length + i] = 0x20;
  const r = inspectGlb(buf);
  assert.equal(r.triangles, 300000);
  assert.equal(r.ok, false);
  const t = r.issues.map((i) => i.text).join(' | ');
  assert.match(t, /triangles/); assert.match(t, /not compressed/); assert.match(t, /fabric/);
});
test('sha256 is stable', async () => {
  assert.equal(await sha256(new TextEncoder().encode('abc').buffer), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
