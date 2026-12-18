// Reads a .glb without a 3D engine: header, JSON chunk, triangle count, material
// names, texture sizes and compression. Used on the 3D artist upload screen to
// check a model against LIMITS before it reaches a buyer on a slow connection.
import { LIMITS } from './limits.js';

export function inspectGlb(buf) {
  const dv = new DataView(buf);
  const out = { bytes: buf.byteLength, issues: [], materials: [], textures: [], extensions: [] };
  if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) { out.issues.push({ level: 'error', text: 'Not a .glb file (binary glTF). Export as glTF Binary.' }); return out; }
  out.version = dv.getUint32(4, true);
  const jsonLen = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) { out.issues.push({ level: 'error', text: 'GLB has no JSON chunk.' }); return out; }
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  let binStart = 20 + jsonLen;
  binStart += 8; // BIN chunk header
  out.extensions = json.extensionsUsed || [];
  out.compressed = out.extensions.some((e) => e === 'EXT_meshopt_compression' || e === 'KHR_draco_mesh_compression');
  out.materials = (json.materials || []).map((m) => m.name || '(unnamed)');
  let tris = 0;
  for (const mesh of json.meshes || []) for (const p of mesh.primitives || []) {
    if (p.mode != null && p.mode !== 4) continue;
    const acc = json.accessors[p.indices ?? p.attributes.POSITION];
    tris += Math.floor((acc?.count || 0) / 3);
  }
  out.triangles = tris;
  for (const img of json.images || []) {
    const t = { mime: img.mimeType || '', name: img.name || '' };
    if (img.bufferView != null) {
      const bv = json.bufferViews[img.bufferView];
      const bytes = new Uint8Array(buf, binStart + (bv.byteOffset || 0), bv.byteLength);
      Object.assign(t, imageSize(bytes));
      t.bytes = bv.byteLength;
    }
    out.textures.push(t);
  }
  out.hasFabric = out.materials.some((n) => n.toLowerCase().startsWith('fabric'));

  const mb = out.bytes / 1048576;
  if (mb > LIMITS.glbMaxMB) out.issues.push({ level: 'error', text: `${mb.toFixed(1)} MB is over the ${LIMITS.glbMaxMB} MB limit.` });
  else if (mb > LIMITS.glbTargetMB) out.issues.push({ level: 'warn', text: `${mb.toFixed(1)} MB. Aim for under ${LIMITS.glbTargetMB} MB so buyers on mobile data can open it.` });
  if (tris > LIMITS.trisMax) out.issues.push({ level: 'error', text: `${tris.toLocaleString()} triangles. Decimate to under ${LIMITS.trisTarget.toLocaleString()}.` });
  else if (tris > LIMITS.trisTarget) out.issues.push({ level: 'warn', text: `${tris.toLocaleString()} triangles. Under ${LIMITS.trisTarget.toLocaleString()} keeps phones smooth.` });
  for (const t of out.textures) {
    const side = Math.max(t.width || 0, t.height || 0);
    if (side > LIMITS.textureMax) out.issues.push({ level: 'error', text: `Texture ${t.name || ''} is ${t.width}×${t.height}. Maximum ${LIMITS.textureMax} px.` });
    else if (side > LIMITS.textureTarget) out.issues.push({ level: 'warn', text: `Texture ${t.name || ''} is ${t.width}×${t.height}. ${LIMITS.textureTarget} px is enough for fabric detail.` });
  }
  if (!out.compressed) out.issues.push({ level: 'warn', text: 'Mesh is not compressed. Run gltfpack -cc or gltf-transform optimize to cut size by 60-80%.' });
  if (!out.hasFabric) out.issues.push({ level: 'warn', text: 'No material named "fabric". Colourway switching will not recolour this model.' });
  out.ok = !out.issues.some((i) => i.level === 'error');
  return out;
}

function imageSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { width: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], height: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xc3) return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
  }
  if (b[8] === 0x57 && b[9] === 0x45) { // WEBP VP8X/VP8
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (b[15] === 0x58) return { width: 1 + (dv.getUint32(24, true) & 0xffffff), height: 1 + (dv.getUint32(27, true) & 0xffffff) };
    if (b[15] === 0x20) return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
  }
  return {};
}

export async function sha256(buf) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
