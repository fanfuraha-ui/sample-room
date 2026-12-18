// Fabric surface maps drawn on a canvas at runtime: zero download.
//
// Each fabric gives two tiling textures:
//  - colour: near-white with faint yarn irregularity, so the colourway colour stays true
//  - normal: the 3D relief of the knit loops / twill wales, derived from a height field.
// The relief is drawn at real scale (about 1 mm per wale), so at a normal viewing distance
// the cloth reads as soft and even, and the stitch structure appears as you zoom in,
// the way a camera sees real fabric.
import * as THREE from 'three';

const cache = {};
const N = 512;

export function fabricMaps(kind) {
  if (cache[kind]) return cache[kind];
  const H = heightField(kind);
  // colour: mostly flat, a little of the height so loops catch light, plus slubs
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const img = g.createImageData(N, N);
  const rnd = mulberry(kind.length * 131);
  const slub = new Float32Array(N * N);
  for (let i = 0; i < 1400; i++) { // yarn slubs: short brighter/darker streaks along the yarn direction
    const x0 = Math.floor(rnd() * N), y0 = Math.floor(rnd() * N), len = 3 + Math.floor(rnd() * 14), v = (rnd() - 0.5) * 0.16;
    for (let k = 0; k < len; k++) {
      const x = kind === 'twill' ? (x0 + k) % N : x0, y = kind === 'twill' ? (y0 + N - k) % N : (y0 + k) % N;
      slub[y * N + x] += v;
    }
  }
  for (let p = 0; p < N * N; p++) {
    const v = Math.max(0, Math.min(255, Math.round(255 * (0.86 + 0.12 * H[p] + slub[p]))));
    img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = v; img.data[p * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;

  // normal map from the height field (central differences, wraps at the edges)
  const nv = document.createElement('canvas'); nv.width = nv.height = N;
  const ng = nv.getContext('2d');
  const nimg = ng.createImageData(N, N);
  const k = 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const h = (xx, yy) => H[((yy + N) % N) * N + ((xx + N) % N)];
    const dx = (h(x + 1, y) - h(x - 1, y)) * k, dy = (h(x, y + 1) - h(x, y - 1)) * k;
    const l = Math.hypot(dx, dy, 1), p = (y * N + x) * 4;
    nimg.data[p] = Math.round(127.5 * (1 - dx / l)); nimg.data[p + 1] = Math.round(127.5 * (1 + dy / l));
    nimg.data[p + 2] = Math.round(127.5 * (1 + 1 / l)); nimg.data[p + 3] = 255;
  }
  ng.putImageData(nimg, 0, 0);
  const normal = new THREE.CanvasTexture(nv);
  for (const t of [map, normal]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return (cache[kind] = { map, normal });
}

// Height field 0..1 for one tile.
function heightField(kind) {
  const H = new Float32Array(N * N);
  const rnd = mulberry(kind.length * 977);
  const put = (x, y, v) => { x = ((x % N) + N) % N; y = ((y % N) + N) % N; const i = y * N + x; if (v > H[i]) H[i] = v; };
  if (kind === 'jersey' || kind === 'rib') {
    // single jersey face: columns (wales) of V-shaped loops; each loop is two slanted legs
    const cols = kind === 'rib' ? 24 : 48, rows = kind === 'rib' ? 44 : 64;
    const cw = N / cols, rh = N / rows;
    for (let c = 0; c < cols; c++) {
      const ribSunk = kind === 'rib' && c % 2 === 1;
      for (let r = 0; r < rows; r++) {
        const jit = (rnd() - 0.5) * 0.12, peak = (ribSunk ? 0.45 : 1) * (0.85 + rnd() * 0.15);
        for (const side of [-1, 1]) {
          const cx = c * cw + cw * (0.5 + side * 0.24 + jit), cy = r * rh + rh * 0.5;
          const ax = cw * 0.24, ay = rh * 0.75, tilt = side * 0.42;
          for (let yy = -Math.ceil(ay); yy <= Math.ceil(ay); yy++) for (let xx = -Math.ceil(ay); xx <= Math.ceil(ay); xx++) {
            const u = xx * Math.cos(tilt) + yy * Math.sin(tilt), w = -xx * Math.sin(tilt) + yy * Math.cos(tilt);
            const d = (u / ax) ** 2 + (w / ay) ** 2;
            if (d < 1) put(Math.round(cx + xx), Math.round(cy + yy), peak * Math.sqrt(1 - d));
          }
        }
      }
    }
  } else if (kind === 'twill') {
    // 3/1 twill: raised diagonal wales rising to the right, rounded in section
    const pitch = N / 40;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const s = ((x + y) % pitch + pitch) % pitch / pitch;               // across the wale
      const along = (x - y) / N;                                          // yarn interlacing ripple
      const v = Math.sin(Math.PI * Math.min(1, s / 0.78)) ** 0.8 * (s < 0.78 ? 1 : 0);
      H[y * N + x] = v * (0.85 + 0.15 * Math.sin(along * 160 + s * 3));
    }
    for (let i = 0; i < N * N; i++) H[i] = Math.min(1, H[i] * (0.92 + rnd() * 0.08));
  } else if (kind === 'pique') {
    const st = N / 48;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const cx = ((x % st) / st - 0.5) * 2, row = Math.floor(y / st), cy = ((((y + (row % 2 ? st / 2 : 0)) % st) / st) - 0.5) * 2;
      const d = cx * cx * 0.8 + cy * cy;
      H[y * N + x] = d < 1 ? Math.sqrt(1 - d) * (0.8 + rnd() * 0.2) : 0.15;
    }
  }
  return H;
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
