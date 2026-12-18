// Fabric surface textures drawn on a canvas at runtime: zero download.
// Near-white so the colourway colour stays true; contrast carries the weave.
import * as THREE from 'three';

const cache = {};

export function fabricTexture(kind) {
  if (cache[kind]) return cache[kind];
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = '#f1f1f1';
  g.fillRect(0, 0, N, N);
  const rnd = mulberry(kind.length * 977);
  const shade = (v, a = 1) => `rgba(${v},${v},${v},${a})`;

  if (kind === 'jersey' || kind === 'rib') {
    // knit loops: columns of small V shapes (wales); rib adds deep channels between pairs
    const cols = kind === 'rib' ? 16 : 24, rows = kind === 'rib' ? 30 : 24;
    const cw = N / cols, rh = N / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = c * cw, y = r * rh;
        const v = 205 + Math.floor(rnd() * 30);
        g.fillStyle = shade(v);
        g.beginPath();
        g.ellipse(x + cw * 0.3, y + rh * 0.5, cw * 0.28, rh * 0.62, 0.38, 0, Math.PI * 2);
        g.ellipse(x + cw * 0.7, y + rh * 0.5, cw * 0.28, rh * 0.62, -0.38, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = shade(255, 0.55);
        g.fillRect(x + cw * 0.22, y + rh * 0.2, cw * 0.12, rh * 0.45);
        g.fillRect(x + cw * 0.64, y + rh * 0.2, cw * 0.12, rh * 0.45);
      }
      if (kind === 'rib' && c % 2 === 1) { g.fillStyle = shade(150, 0.55); g.fillRect(c * cw + cw - 2, 0, 3, N); }
    }
  } else if (kind === 'twill') {
    // 3/1 twill: diagonal wales rising to the right
    g.lineCap = 'round';
    for (let i = -N; i < N * 2; i += 8) {
      g.strokeStyle = shade(196 + Math.floor(rnd() * 22)); g.lineWidth = 4.2;
      g.beginPath(); g.moveTo(i, N); g.lineTo(i + N, 0); g.stroke();
      g.strokeStyle = shade(252, 0.7); g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(i + 2.5, N); g.lineTo(i + N + 2.5, 0); g.stroke();
    }
  } else if (kind === 'pique') {
    for (let y = 0; y < N; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < N; x += 8) {
      g.fillStyle = shade(200 + Math.floor(rnd() * 25));
      g.beginPath(); g.arc(x + 4, y + 4, 2.6, 0, Math.PI * 2); g.fill();
    }
  }
  // slubs and yarn irregularity so tiling is not visible
  for (let i = 0; i < 900; i++) {
    g.fillStyle = shade(rnd() > 0.5 ? 255 : 170, 0.08 + rnd() * 0.08);
    g.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 3, 1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (cache[kind] = t);
}

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
