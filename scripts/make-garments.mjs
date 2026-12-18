// Builds the demo garments (T-shirt, chino trousers) as small, compressed GLB files.
//
// This script stands in for the 3D artist in the demo. Every panel is built as
// a parametric surface (rings of vertices, like a pattern piece wrapped around a
// form) straight from the size-M / size-32 spec sheet in src/data/seed.js, so the
// models are true to the measurements. Sleeves and legs are separate tubes that
// pass into the body, the way a set-in sleeve sits in an armhole. Seams get
// folded hem bands, a rib neckband, waistband, fly, belt loops and welt pockets.
//
// Output per model: public/models/<name>.glb (meshopt-compressed) and src/data/models/<name>.json
// (file size, triangle count, measured value and callout anchors per point of measure).
//
// Usage: node scripts/make-garments.mjs              -> all models
//        node scripts/make-garments.mjs tee-v1       -> one model
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt, reorder, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'public', 'models');
const META = path.join(ROOT, 'src', 'data', 'models');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ---------- mesh builder ----------
class Part {
  constructor(material) { this.material = material; this.P = []; this.UV = []; this.I = []; }
  // grid of rows x cols points from f(i, j) -> [x,y,z]; wrap closes the columns into a tube
  grid(rows, cols, f, { wrap = true, flip = false, auto = true } = {}) {
    const base = this.P.length / 3;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const p = f(i, j); this.P.push(p[0], p[1], p[2]);
      this.UV.push(j / cols, i / (rows - 1));
    }
    const jn = wrap ? cols : cols - 1;
    const start = this.I.length;
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < jn; j++) {
      const a = base + i * cols + j, b = base + i * cols + ((j + 1) % cols), c = a + cols, d = b + cols;
      if (flip) this.I.push(a, b, c, b, d, c); else this.I.push(a, c, b, b, c, d);
    }
    // Make every wrapped tube face outwards whatever the direction it was built in:
    // normals should point away from the tube's own centre, on average.
    if (wrap && auto) {
      let cx = 0, cy = 0, cz = 0; const n = rows * cols;
      for (let k = 0; k < n; k++) { cx += this.P[(base + k) * 3]; cy += this.P[(base + k) * 3 + 1]; cz += this.P[(base + k) * 3 + 2]; }
      cx /= n; cy /= n; cz /= n;
      let score = 0;
      for (let k = start; k < this.I.length; k += 3) {
        const a = this.I[k] * 3, b = this.I[k + 1] * 3, c = this.I[k + 2] * 3, P = this.P;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        // measure outwards in the horizontal plane of the tube (ignore the tube's own axis drift)
        const mx = (P[a] + P[b] + P[c]) / 3 - cx, mz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - cz, my = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - cy;
        score += nx * mx + ny * my + nz * mz;
      }
      if (score < 0) for (let k = start; k < this.I.length; k += 3) { const t = this.I[k + 1]; this.I[k + 1] = this.I[k + 2]; this.I[k + 2] = t; }
    }
    return this;
  }
  // thin tube along a polyline: topstitch lines, seams. Sits on the cloth surface.
  tube(pts, r = 0.0008, sides = 5) {
    const base = this.P.length / 3;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; d = d.map((v) => v / l);
      const [u, w] = tubeFrame(d);
      for (let j = 0; j < sides; j++) {
        const th = (j / sides) * TAU, c = Math.cos(th) * r, sn = Math.sin(th) * r;
        this.P.push(pts[i][0] + u[0] * c + w[0] * sn, pts[i][1] + u[1] * c + w[1] * sn, pts[i][2] + u[2] * c + w[2] * sn);
        this.UV.push(j / sides, i / (n - 1));
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
      const a = base + i * sides + j, b = base + i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
      this.I.push(a, c, b, b, c, d);
    }
    return this;
  }
  box(center, ex, ey, ez, rotY = 0) {
    const base = this.P.length / 3;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = sx * ex, lz = sz * ez;
      this.P.push(center[0] + lx * cs + lz * sn, center[1] + sy * ey, center[2] - lx * sn + lz * cs);
      this.UV.push((sx + 1) / 2, (sy + 1) / 2);
    }
    const q = (a, b, c, d) => this.I.push(base + a, base + b, base + c, base + a, base + c, base + d);
    q(0, 1, 3, 2); q(4, 6, 7, 5); q(0, 4, 5, 1); q(2, 3, 7, 6); q(0, 2, 6, 4); q(1, 5, 7, 3);
    return this;
  }
}

function normals(P, I) {
  const N = new Float32Array(P.length);
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v] += nx; N[v + 1] += ny; N[v + 2] += nz; }
  }
  for (let v = 0; v < N.length; v += 3) { const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1; N[v] /= l; N[v + 1] /= l; N[v + 2] /= l; }
  return N;
}

// Soft drape: low-frequency waves pushed along the surface normal.
function waves(seed, n, fmin, fmax) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => {
    const th = rnd() * TAU, ph = Math.acos(2 * rnd() - 1);
    return { d: [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)], f: mix(fmin, fmax, rnd()), o: rnd() * TAU };
  });
}
function drape(part, amp, seed, folds = null, rumple = 0.00035, mask = null) {
  const W = waves(seed, 8, 8, 30);
  const F = waves(seed + 7, 10, 55, 120); // small rumples a few cm across: cloth is never perfectly smooth
  const disp = (x, y, z) => {
    let s = 0, r = 0;
    for (const w of W) s += Math.sin((x * w.d[0] + y * w.d[1] + z * w.d[2]) * w.f + w.o);
    for (const w of F) r += Math.sin((x * w.d[0] + y * w.d[1] + z * w.d[2]) * w.f + w.o);
    const a = amp(x, y, z) * s / W.length + (folds ? folds(x, y, z) : 0) + rumple * r / Math.sqrt(F.length);
    return a * (mask ? mask(x, y, z) : 1);
  };
  const P = part.P, N = normals(P, part.I);
  for (let v = 0; v < P.length; v += 3) {
    const a = disp(P[v], P[v + 1], P[v + 2]);
    P[v] += N[v] * a; P[v + 1] += N[v + 1] * a; P[v + 2] += N[v + 2] * a;
  }
  return disp;
}
// Lay a stitch line on draped cloth: move each point by the same drape the panel got,
// along the horizontal direction away from the panel's axis (cx(y), cz).
function onCloth(pts, disp, cx = () => 0, cz = 0) {
  return pts.map(([x, y, z]) => {
    const dx = x - cx(y), dz = z - cz, l = Math.hypot(dx, dz) || 1, a = disp(x, y, z);
    return [x + (dx / l) * a, y, z + (dz / l) * a];
  });
}

// superellipse point: front centre at theta = 0, +x at theta = pi/2
function se(a, b, th, p = 2.3) {
  const s = Math.sin(th), c = Math.cos(th);
  return [a * Math.sign(s) * Math.abs(s) ** (2 / p), b * Math.sign(c) * Math.abs(c) ** (2 / p)];
}
// fold profile: round ridges, sharp creases (mean about zero)
const crease = (s) => Math.sqrt(Math.abs(Math.sin(s))) - 0.6;
// orthonormal frame around a tube axis d
function tubeFrame(d) {
  // reference axis: whichever world axis is least parallel to d (never degenerate)
  const ax = [Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])];
  const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : ax[2] > 0.9 ? [0, 1, 0] : [0, 0, 1];
  let u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
  const lu = Math.hypot(...u); u = u.map((x) => x / lu);
  const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return [u, w];
}

// ---------- T-shirt ----------
function tee(spec, opts = {}) {
  const cm = (c) => c / 100;
  const top = cm(spec.HPS_LEN);
  const halfChest = cm(spec.CHEST) / 2, halfHem = cm(spec.HEM) / 2;
  const shoulderX = cm(spec.SHOULDER) / 2, neckX = cm(spec.NECK_W) / 2;
  const frontDrop = cm(spec.NECK_DROP_F + (opts.neckError || 0)), backDrop = 0.022;
  const shoulderY = top - 0.04;
  const armY = shoulderY - cm(spec.ARMHOLE) * 0.86;
  const slope = (top - shoulderY) / (shoulderX - neckX);
  // The spec gives flat (laid-out) widths. On a form the tube is round, so solve the
  // ellipse whose circumference is twice the flat width: a tee with a 52 cm chest is
  // about 39 cm wide seen from the front, not 52. (Modelling it at flat width is what
  // makes a 3D tee look like a box.)
  const SEP = 2.15;
  const ell = (half) => { const c = 4 * half, k = 0.7, h = ((1 - k) / (1 + k)) ** 2; const A = c / (Math.PI * (1 + k) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)))); return [A, A * k]; };
  const flatHalf = (y) => mix(halfHem, halfChest, sstep(0, armY, y));
  const chestY = armY - 0.025;
  // torso shape: chest sits forward, shoulder blades behind
  const torso = (y, front) => front ? 1 + 0.07 * Math.exp(-(((y - chestY) / 0.13) ** 2)) : 1 + 0.045 * Math.exp(-(((y - armY - 0.03) / 0.11) ** 2));
  const halfW = (y) => ell(flatHalf(Math.min(y, armY)))[0];
  const depth = (y, front = true) => ell(flatHalf(Math.min(y, armY)))[1] * torso(y, front);
  const neckZ = 0.072;                       // half depth of the neck opening
  const ringPt = (y, th, off = 0) => { const [ux, uz] = se(1, 1, th, SEP); return [ux * (halfW(y) + off), y, uz * (depth(y, uz >= 0) + off) + 0.004]; };
  // top edge of every column: shoulder seam outside the neck, neckline inside it
  const necklineY = (x, front) => { const f = clamp(1 - (x / neckX) ** 2, 0, 1); return top - (front ? frontDrop : backDrop) * f ** 0.6; };
  const topY = (x, front) => Math.abs(x) >= neckX ? top - slope * (Math.abs(x) - neckX) : necklineY(x, front);

  const body = new Part('fabric');
  const COLS = 144, ROWS = 96;
  body.grid(ROWS, COLS, (i, j) => {
    const th = (j / COLS) * TAU;
    const [ux, uz] = se(1, 1, th, SEP);
    const s = i / (ROWS - 1);
    const xTop = ux * shoulderX;
    const front = uz >= 0;
    // the outer shoulder corner rolls down into the sleeve cap instead of standing proud
    const yEnd = topY(xTop, front) - 0.018 * sstep(shoulderX - 0.06, shoulderX, Math.abs(xTop)) ** 2;
    const y = s * yEnd;
    // above the armhole the panel widens to the shoulder point (the sleeve covers this)
    const up = y > armY ? sstep(armY, yEnd, y) : 0;
    const x = mix(ux * halfW(y), xTop * 0.97, up);
    // Shoulders: front and back roll over a rounded shoulder and meet at the seam (no ridge).
    // Neck: the upper chest curves back into the neck opening and meets the rib exactly.
    const seam = sstep(neckX * 0.9, neckX * 1.15, Math.abs(xTop));
    const zT = Math.abs(xTop) < neckX ? Math.sign(uz) * neckZ * Math.sqrt(1 - (xTop / neckX) ** 2) : 0;
    const R = mix(0.15, 0.085, seam), rr = clamp((y - (yEnd - R)) / R, 0, 1);
    const prof = Math.sqrt(1 - rr * rr);
    const z = zT + (uz * depth(y, front) - zT) * prof;
    return [x, y, z + 0.004];
  });

  // sleeves: tubes that start inside the armhole, angled down like a garment on a form
  const ang = ((opts.sleeveAngle ?? 42) * Math.PI) / 180;
  const sleeveLen = cm(spec.SLV_LEN);
  const sleeveR = cm(spec.SLV_OPEN) / Math.PI;
  const armR = (shoulderY - armY) * 0.44;
  const bicepR = sleeveR * 1.14;
  const sleeves = new Part('fabric');
  const bands = new Part('fabric');
  let right = null;
  for (const side of [-1, 1]) {
    const A = [side * (shoulderX - 0.07), shoulderY - armR * 0.68, 0.0];
    const d = [side * Math.cos(ang), -Math.sin(ang), 0];
    const L = sleeveLen + 0.06;
    const [u, w] = tubeFrame(d);
    const R = 48, S = 28;
    const ring = (t, th, rr) => {
      // the open end of the tube is tucked inside the body, narrower, so it never shows
      const r = rr ?? mix(mix(armR, bicepR, sstep(0, 0.55, t)), sleeveR, sstep(0.35, 1, t)) * mix(0.7, 1, sstep(0, 0.12, t));
      const c = [A[0] + d[0] * L * t, A[1] + d[1] * L * t, A[2]];
      const a = Math.cos(th) * r * 0.92, b = Math.sin(th) * r * 0.9;
      return [c[0] + u[0] * a + w[0] * b, c[1] + u[1] * a + w[1] * b, c[2] + u[2] * a + w[2] * b];
    };
    const flip = side > 0;
    sleeves.grid(S, R, (i, j) => ring(i / (S - 1), (j / R) * TAU), { flip });
    // 2 cm coverstitched hem: outer band then an inner fold
    bands.grid(4, R, (i, j) => {
      const th = (j / R) * TAU;
      if (i === 0) return ring(1 - 0.02 / L, th, sleeveR + 0.0025);
      if (i === 1) return ring(1, th, sleeveR + 0.0025);
      if (i === 2) return ring(1, th, sleeveR - 0.0025);
      return ring(1 - 0.025 / L, th, sleeveR - 0.003);
    }, { flip });
    if (side > 0) right = { A, d, L, u, w };
  }
  // bottom hem band
  bands.grid(4, COLS, (i, j) => {
    const y = [0.02, 0, 0, 0.025][i];
    return ringPt(y, (j / COLS) * TAU, i < 2 ? 0.0026 : -0.0026);
  });
  // 1x1 rib neckband, 2 cm, following the neck opening and folding inside
  const rib = new Part('rib');
  const NR = 80;
  const neckPt = (k, down, inward) => {
    const th = (k / NR) * TAU;
    const x = Math.sin(th) * neckX;
    const front = Math.cos(th) >= 0;
    const zEdge = Math.cos(th) * neckZ;
    return [x * (1 - inward * 3), necklineY(x, front) - down, zEdge * (1 - inward * 4) + 0.004];
  };
  rib.grid(4, NR, (i, k) => [neckPt(k, 0.02, -0.0006), neckPt(k, 0, -0.0006), neckPt(k, 0, 0.002), neckPt(k, 0.022, 0.003)][i]);

  // Folds. Cloth folds are not sine waves: ridges are broad and round, valleys are tight
  // creases. crease() gives that profile. Vertical drapes hang from the chest, diagonal
  // drag lines pull into the underarm, the hem ripples a little where it is free.
  const aW = halfW(armY);
  const teeFolds = (x, y, z) => {
    const ax = Math.abs(x), front = z > 0 ? 1 : 0.75;
    const hang = crease(x * 46 + 0.9 + Math.sin(y * 7 + z * 5) * 1.3) * 0.0026 * sstep(armY - 0.02, armY - 0.18, y) * sstep(0.0, 0.16, y);
    const pull = crease((y * 0.8 + ax * 1.1) * 95 + z * 6) * 0.0024 * Math.exp(-(((y - armY + 0.035) / 0.07) ** 2)) * sstep(aW * 0.45, aW * 0.95, ax);
    const hem = crease(x * 60 + z * 30 + y * 20) * 0.0018 * sstep(0.1, 0, y);
    return (hang + pull + hem) * front;
  };
  const bodyDisp = drape(body, (x, y) => 0.0018 * (1 + 0.9 * sstep(0.22, 0, y)) * (1 - sstep(armY, top, y) * 0.7), 11, teeFolds);
  // sleeves: a few soft drag lines from the underarm, compression ripples near the hem
  drape(sleeves, () => 0.0014, 5, (x, y, z) => crease((Math.abs(x) * 0.6 + y) * 85 + z * 14) * 0.0022 * sstep(shoulderX - 0.02, shoulderX + 0.06, Math.abs(x)));

  // stitching: tone-on-tone thread, a hair above the cloth
  const th2 = new Part('thread');
  const ringAt = (yy, off, n = 140) => Array.from({ length: n + 1 }, (_, j) => ringPt(yy, (j / n) * TAU, off));
  th2.tube(onCloth(ringAt(0.0165, 0.0012), bodyDisp, () => 0, 0.004), 0.0007); th2.tube(onCloth(ringAt(0.0215, 0.0012), bodyDisp, () => 0, 0.004), 0.0007);          // hem coverstitch, two rows
  for (const side of [-1, 1]) {                                                                    // side seams
    th2.tube(onCloth(Array.from({ length: 30 }, (_, i) => { const yy = 0.02 + (armY - 0.02) * i / 29; return [side * (halfW(yy) + 0.0009), yy, 0.004]; }), bodyDisp, () => 0, 0.004), 0.0009);
  }
  th2.tube(Array.from({ length: 81 }, (_, k) => neckPt(k, 0.0235, -0.0004)), 0.0007);            // neckband topstitch


  const eC = [right.A[0] + right.d[0] * right.L, right.A[1] + right.d[1] * right.L, 0];
  const poms = [
    { code: 'CHEST', measured_cm: spec.CHEST, a: [-halfW(chestY), chestY, depth(chestY) + 0.008], b: [halfW(chestY), chestY, depth(chestY) + 0.008] },
    { code: 'HPS_LEN', measured_cm: spec.HPS_LEN, a: [-neckX - 0.01, top - 0.004, 0.03], b: [-neckX - 0.01, 0, depth(0) + 0.008] },
    { code: 'SHOULDER', measured_cm: spec.SHOULDER, a: [-shoulderX, shoulderY + 0.004, 0.025], b: [shoulderX, shoulderY + 0.004, 0.025] },
    { code: 'SLV_LEN', measured_cm: spec.SLV_LEN, a: [shoulderX, shoulderY + 0.006, 0.02], b: [eC[0] + right.w[0] * sleeveR, eC[1] + right.w[1] * sleeveR, 0.02] },
    { code: 'SLV_OPEN', measured_cm: spec.SLV_OPEN, a: [eC[0] + right.w[0] * sleeveR, eC[1] + right.w[1] * sleeveR, sleeveR * 0.8], b: [eC[0] - right.w[0] * sleeveR, eC[1] - right.w[1] * sleeveR, sleeveR * 0.8] },
    { code: 'ARMHOLE', measured_cm: spec.ARMHOLE, a: [shoulderX, shoulderY, 0.07], b: [halfW(armY), armY, 0.07] },
    { code: 'HEM', measured_cm: spec.HEM, a: [-halfW(0), 0.01, depth(0) + 0.008], b: [halfW(0), 0.01, depth(0) + 0.008] },
    { code: 'NECK_W', measured_cm: spec.NECK_W, a: [-neckX, top + 0.006, 0.0], b: [neckX, top + 0.006, 0.0] },
    { code: 'NECK_DROP_F', measured_cm: +(spec.NECK_DROP_F + (opts.neckError || 0)).toFixed(1), a: [0, top, neckZ + 0.014], b: [0, top - frontDrop, neckZ + 0.014] },
  ];
  // a tee is shot on an invisible form, clear of the floor: no floor occlusion on the hem
  return { parts: [body, sleeves, bands, rib, th2], poms, floorAO: false };
}

// ---------- Chino trousers ----------
function trousers(spec, opts = {}) {
  const cm = (c) => c / 100;
  const inseamCm = spec.INSEAM + (opts.inseamError || 0);
  const crotchY = cm(inseamCm);
  const waistY = crotchY + cm(spec.F_RISE);
  // flat measure = half circumference; solve the ellipse radius a for a given aspect k (Ramanujan)
  const ellR = (flat, k) => { const c = 2 * cm(flat); const h = ((1 - k) / (1 + k)) ** 2; const a = c / (Math.PI * (1 + k) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)))); return [a, a * k]; };
  const [wa, wb] = ellR(spec.WAIST, 0.68);
  const [ha, hb] = ellR(spec.HIP, 0.68);
  const thighR = cm(spec.THIGH) / Math.PI, kneeR = cm(spec.KNEE) / Math.PI, hemR = cm(spec.LEG_OPEN) / Math.PI;
  const hipY = crotchY + 0.09;
  const kneeY = crotchY / 2 + 0.02;
  const legX0 = ha - thighR * 1.02, legX1 = legX0 + 0.02;
  const legC = (y) => mix(legX1, legX0, clamp(y / crotchY, 0, 1) ** 1.5);
  const legR = (y) => y > kneeY ? mix(kneeR, thighR, sstep(kneeY, crotchY, y) ** 0.7) : mix(hemR, kneeR, (y / kneeY) ** 1.1);

  // point on a leg (side -1 / +1) at height y, angle th (0 = front), pushed out by off; includes the pressed crease
  const legPt = (side, y, th, off = 0) => {
    const r = legR(Math.min(y, crotchY)) + off;
    const thc = Math.atan2(Math.sin(th), Math.cos(th));
    const crease = Math.exp(-((thc / 0.1) ** 2)) * 0.004 * sstep(crotchY - 0.03, crotchY - 0.14, y);
    return [side * legC(y) + Math.sin(th) * r, y, Math.cos(th) * r * LZ(Math.min(y, crotchY)) + crease + 0.005];
  };
  const legs = new Part('fabric');
  const COLS = 64, ROWS = 80;
  const legTop = crotchY + 0.02;
  // leg section: nearly round at the thigh, a little flatter (pressed) towards the hem
  const LZ = (y) => mix(0.92, 1.0, sstep(kneeY, crotchY, y));
  for (const side of [-1, 1]) {
    legs.grid(ROWS, COLS, (i, j) => legPt(side, (i / (ROWS - 1)) * legTop, (j / COLS) * TAU));
  }
  // distance from the centre line to the outside of the two legs along direction th (ray vs two ellipses)
  const legsRadius = (y, th) => {
    const r = legR(Math.min(y, crotchY)), sx = Math.sin(th), cz = Math.cos(th);
    let best = 0;
    for (const cx of [-legC(y), legC(y)]) {
      const lz = LZ(Math.min(y, crotchY)), A = sx * sx / (r * r) + cz * cz / (lz * lz * r * r), B = -2 * sx * cx / (r * r), C = cx * cx / (r * r) - 1;
      const disc = B * B - 4 * A * C;
      if (disc >= 0) best = Math.max(best, (-B + Math.sqrt(disc)) / (2 * A));
    }
    return best;
  };
  // seat: superellipse at the waist and hip, melting into the outline of the two legs at the crotch
  const seat = new Part('fabric');
  const seatBottom = crotchY;
  const SC = 128;
  // point on the seat surface at height y, angle th (0 = front centre, pi/2 = right side)
  const seatPoint = (y, th) => {
    const t = sstep(waistY - 0.038, hipY, y);
    const [sx, sz] = se(mix(wa, ha, t), mix(wb, hb, t), th, 2.25);
    // back: the seat curves out; front: stays flatter from the waistband down (no hip bulge)
    const bell = Math.sin(Math.PI * clamp((waistY - y) / (waistY - seatBottom), 0, 1));
    const seatFull = sz < 0 ? 1 + 0.07 * bell : 1 - 0.15 * bell;
    let x = sx, z = sz * seatFull;
    const k = sstep(hipY + 0.05, seatBottom - 0.01, y) ** 1.3;
    if (k > 0) {
      const rl = legsRadius(y, th), rs = Math.hypot(x, z), r = mix(rs, rl, k);
      x = Math.sin(th) * r; z = Math.cos(th) * r;
    }
    return [x, z];
  };
  // front surface height z at a given x (bisection on the angle): used to lay fly and pocket lines on the cloth
  const frontZ = (y, x) => {
    const sg = x < 0 ? -1 : 1; let lo = 0, hi = Math.PI / 2;
    for (let it = 0; it < 24; it++) { const m = (lo + hi) / 2; if (Math.abs(seatPoint(y, m)[0]) < Math.abs(x)) lo = m; else hi = m; }
    return seatPoint(y, sg * (lo + hi) / 2)[1];
  };
  seat.grid(56, SC, (i, j) => {
    const y = mix(seatBottom - 0.008, waistY - 0.038, (i / 55) ** 0.85);
    const [x, z] = seatPoint(y, (j / SC) * TAU);
    return [x, y, z + 0.005];
  });
  // crotch gusset: closes the seat between the legs, just above the crotch point
  const crotch = new Part('fabric');
  crotch.grid(6, SC, (i, j) => {
    const th = (j / SC) * TAU; const r = legsRadius(seatBottom, th) * (1 - i / 5);
    return [Math.sin(th) * r, seatBottom + 0.004 * (i / 5), Math.cos(th) * r + 0.005];
  }, { flip: true, auto: false });
  // waistband: 4 cm, slightly proud, with the inner facing showing at the top edge
  const band = new Part('band');
  band.grid(4, 112, (i, j) => {
    const y = [waistY - 0.04, waistY, waistY, waistY - 0.025][i];
    const off = i < 2 ? 0.0028 : -0.002;
    const [x, z] = se(wa + off, wb + off, (j / 112) * TAU, 2.25);
    return [x, y, z + 0.004];
  });
  // finished hems: the cloth turns at the floor line and runs 3 cm back up inside the leg
  for (const side of [-1, 1]) {
    band.grid(3, COLS, (i, j) => { const th = (j / COLS) * TAU; return [legPt(side, 0, th), legPt(side, 0, th, -0.002), legPt(side, 0.03, th, -0.0022)][i]; });
  }
  // belt loops, fly shield, back welt pockets, button
  const trim = new Part('band');
  for (const ang of [-0.5, 0.5, -1.6, 1.6, Math.PI]) {
    const [x, z] = se(wa + 0.005, wb + 0.005, ang, 2.25);
    trim.box([x, waistY - 0.02, z + 0.004], 0.005, 0.024, 0.0022, ang);
  }
  const fly = new Part('fabric');
  const flyX = (s, j) => mix(-0.003, 0.034 * (1 - sstep(0.62, 1, s) * 0.85), j / 5);
  const flyY = (s) => mix(waistY - 0.04, crotchY + 0.045, s);
  fly.grid(18, 6, (i, j) => {
    const s = i / 17, x = flyX(s, j), y = flyY(s) + (j / 5) * 0.012 * sstep(0.62, 1, s);
    return [x, y, frontZ(y, x) + 0.0075];
  }, { wrap: false });
  for (const side of [-1, 1]) {
    for (const dy of [0, 0.009]) {
      const y = waistY - 0.088 - dy;
      const t = sstep(waistY - 0.038, hipY, y);
      const zb = -(mix(wb, hb, t) * (1 + 0.07 * Math.sin(Math.PI * (waistY - y) / (waistY - seatBottom)))) - 0.003;
      trim.box([side * 0.082, y, zb], 0.066, 0.0036, 0.002, -side * 0.26);
    }
  }
  const button = new Part('trim_button');
  button.grid(3, 20, (i, j) => {
    const th = (j / 20) * TAU; const r = [0.0001, 0.0085, 0.009][i];
    return [Math.sin(th) * r, waistY - 0.02 + Math.cos(th) * r, wb + 0.0075 - i * 0.0012];
  }, { flip: true });

  const amp = (x, y) => 0.0013 + 0.002 * sstep(crotchY - 0.02, crotchY - 0.12, y) * sstep(0.28, 0.42, y) + 0.0028 * sstep(0.13, 0, y);
  // folds: cloth stacking above the hem, whiskers radiating from the crotch, soft knee creases
  const legFolds = (x, y, z) => {
    const sd = x < 0 ? -1 : 1, lx = x - sd * legC(Math.min(y, crotchY)), ang = Math.atan2(lx, z);
    const stack = crease(y * 92 + ang * 2.2) * 0.0034 * sstep(0.2, 0.02, y);
    const whisk = crease((y * 0.9 + lx * sd * 1.6) * 110 + z * 6) * 0.0024 * Math.exp(-(((y - crotchY + 0.07) / 0.07) ** 2)) * (z > 0 ? 1 : 0.6);
    const knee = crease(y * 70 + z * 20) * 0.0019 * Math.exp(-(((y - kneeY) / 0.07) ** 2)) * (z < 0 ? 1.4 : 0.8);
    return stack + whisk + knee;
  };
  // the 3 cm hem is a stiff double layer: folds fade out just above it so it stays clean
  const hemMask = (x, y) => sstep(0.034, 0.075, y);
  const legDisp = drape(legs, amp, 23, legFolds, 0.00035, hemMask);
  const seatDisp = drape(seat, amp, 23, legFolds);

  // stitching
  const th2 = new Part('thread');
  const bandRing = (yy, off) => Array.from({ length: 113 }, (_, j) => { const [x, z] = se(wa + off, wb + off, (j / 112) * TAU, 2.25); return [x, yy, z + 0.004]; });
  th2.tube(bandRing(waistY - 0.004, 0.0044), 0.0007); th2.tube(bandRing(waistY - 0.0365, 0.0044), 0.0007);          // waistband topstitch
  th2.tube(Array.from({ length: 24 }, (_, i) => { const s = i / 23, y = flyY(s) + 0.012 * sstep(0.62, 1, s), x = flyX(s, 5); return [x + 0.003, y, frontZ(y, x) + 0.0105]; }), 0.0007); // fly J-stitch
  for (const sd of [-1, 1]) {
    th2.tube(Array.from({ length: 20 }, (_, i) => { const u = i / 19, y = mix(waistY - 0.046, waistY - 0.2, u), x = sd * mix(wa * 0.6, ha * 0.99, u ** 1.2); return [x, y, frontZ(y, x) + 0.0042]; }), 0.0007); // slant pocket opening
    th2.tube(Array.from({ length: 40 }, (_, i) => { const y = 0.026 + (waistY - 0.05) * i / 39; const p = y < crotchY ? legPt(sd, y, sd * Math.PI / 2, 0.0008) : [seatPoint(y, sd * Math.PI / 2)[0] + sd * 0.0008, y, 0.005]; return onCloth([p], y < crotchY ? legDisp : seatDisp, (yy) => (yy < crotchY ? sd * legC(yy) : 0), 0.005)[0]; }), 0.0008); // side seams
    // (inseams are plain overlocked seams on the inner leg: no visible topstitch)
    for (const hy of [0.026, 0.0305]) th2.tube(Array.from({ length: 65 }, (_, j) => legPt(sd, hy, (j / 64) * TAU, 0.0011)), 0.0006); // hem stitching
  }

  const poms = [
    { code: 'WAIST', measured_cm: spec.WAIST, a: [-wa - 0.004, waistY - 0.02, wb * 0.5], b: [wa + 0.004, waistY - 0.02, wb * 0.5] },
    { code: 'HIP', measured_cm: spec.HIP, a: [-ha, hipY, hb * 0.6], b: [ha, hipY, hb * 0.6] },
    { code: 'F_RISE', measured_cm: spec.F_RISE, a: [0.05, waistY, wb + 0.01], b: [0.05, crotchY, thighR * 0.8] },
    { code: 'INSEAM', measured_cm: +inseamCm.toFixed(1), a: [-(legX0 - thighR * 0.9), crotchY - 0.004, 0.035], b: [-(legX1 - hemR), 0.004, 0.035] },
    { code: 'THIGH', measured_cm: spec.THIGH, a: [legX0 - thighR, crotchY - 0.025, thighR * 0.7], b: [legX0 + thighR, crotchY - 0.025, thighR * 0.7] },
    { code: 'KNEE', measured_cm: spec.KNEE, a: [legC(kneeY) - kneeR, kneeY, kneeR * 0.75], b: [legC(kneeY) + kneeR, kneeY, kneeR * 0.75] },
    { code: 'LEG_OPEN', measured_cm: spec.LEG_OPEN, a: [legX1 - hemR, 0.004, hemR * 0.75], b: [legX1 + hemR, 0.004, hemR * 0.75] },
  ];
  return { parts: [legs, seat, crotch, band, trim, fly, button, th2], poms };
}


// ---------- baked ambient occlusion ----------
// Studio photos get their depth from soft contact shadows: inside the neck, under the arms,
// between the legs, in fold valleys. We bake that once here so phones pay nothing for it.
// The garment is voxelised (4 mm cells) and each vertex casts 40 rays into the cell grid,
// once on the outside of the cloth and once on the inside (R = outside, G = inside).
function bakeAO(allParts, { cell = 0.004, floor = true } = {}) {
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of allParts) for (let v = 0; v < p.P.length; v += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.P[v + k]); mx[k] = Math.max(mx[k], p.P[v + k]); }
  mn = mn.map((v) => v - 0.2); mx = mx.map((v) => v + 0.2);
  const D = mx.map((v, k) => Math.ceil((v - mn[k]) / cell));
  const G = new Uint8Array(D[0] * D[1] * D[2]);
  const idx = (x, y, z) => (Math.floor((z - mn[2]) / cell) * D[1] + Math.floor((y - mn[1]) / cell)) * D[0] + Math.floor((x - mn[0]) / cell);
  // splat every triangle densely enough that the shell is watertight in the grid
  for (const p of allParts) {
    const P = p.P, I = p.I;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const l = Math.max(Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]));
      const n = Math.max(1, Math.ceil(l / (cell * 0.5)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, w = j / n, s = 1 - u - w;
        G[idx(P[a] * s + P[b] * u + P[c] * w, P[a + 1] * s + P[b + 1] * u + P[c + 1] * w, P[a + 2] * s + P[b + 2] * u + P[c + 2] * w)] = 1;
      }
    }
  }
  // the floor occludes too: the hem and trouser cuffs sit on it
  const floorY = floor ? mn[1] + 0.2 : -1e9;
  const RAYS = 40, MAXD = 0.16;
  const dirs = [];
  for (let k = 0; k < RAYS; k++) { // cosine-weighted Fibonacci hemisphere around +Z, rotated per vertex
    const r = Math.sqrt((k + 0.5) / RAYS), ph = k * 2.39996323;
    dirs.push([r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - r * r)]);
  }
  const trace = (o, n) => {
    const [u, w] = tubeFrame(n);
    let occ = 0;
    for (const d of dirs) {
      const rx = u[0] * d[0] + w[0] * d[1] + n[0] * d[2], ry = u[1] * d[0] + w[1] * d[1] + n[1] * d[2], rz = u[2] * d[0] + w[2] * d[1] + n[2] * d[2];
      for (let s = cell * 2.2; s < MAXD; s += cell * 0.9) {
        const x = o[0] + rx * s, y = o[1] + ry * s, z = o[2] + rz * s;
        if (y < floorY) { occ += 0.5 * (1 - (s / MAXD) ** 1.5); break; }
        if (G[idx(x, y, z)]) { occ += 1 - (s / MAXD) ** 1.5; break; }
      }
    }
    return 1 - occ / RAYS;
  };
  return (P, N) => {
    const AO = new Uint8Array((P.length / 3) * 2);
    for (let v = 0, q = 0; v < P.length; v += 3, q += 2) {
      const o = [P[v], P[v + 1], P[v + 2]], n = [N[v], N[v + 1], N[v + 2]];
      AO[q] = Math.round(255 * trace(o, n));
      AO[q + 1] = Math.round(255 * trace(o, n.map((x) => -x)));
    }
    return AO;
  };
}

// ---------- write GLB ----------
async function build(name, g) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const byMat = {};
  for (const p of g.parts) (byMat[p.material] ||= []).push(p);
  const mesh = doc.createMesh(name);
  let tris = 0;
  const ao = bakeAO(g.parts, { floor: g.floorAO !== false });
  const look = { thread: [0.9, 0.6], fabric: [0.82, 0.9], band: [0.82, 0.92], rib: [0.82, 0.95], trim_button: [0.55, 0.5] };
  for (const [mat, parts] of Object.entries(byMat)) {
    const P = [], UV = [], I = [];
    for (const p of parts) { const base = P.length / 3; P.push(...p.P); UV.push(...p.UV); for (const i of p.I) I.push(i + base); }
    const N = normals(P, I);
    tris += I.length / 3;
    const [c, rough] = look[mat];
    const material = doc.createMaterial(mat).setBaseColorFactor(mat === 'trim_button' ? [0.33, 0.25, 0.17, 1] : [c, c, c, 1])
      .setRoughnessFactor(rough).setMetallicFactor(0).setDoubleSided(true);
    mesh.addPrimitive(doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(UV)).setBuffer(buf))
      .setAttribute('_AO', doc.createAccessor().setType('VEC2').setArray(ao(P, N)).setNormalized(true).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf))
      .setMaterial(material));
  }
  doc.createScene('garment').addChild(doc.createNode(name).setMesh(mesh));
  doc.getRoot().getAsset().generator = '3D Sample Room demo garment builder (parametric panels, meshopt)';
  await MeshoptEncoder.ready;
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const glb = await io.writeBinary(doc);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${name}.glb`), glb);
  const meta = { file: `${name}.glb`, bytes: glb.length, triangles: tris,
    poms: g.poms.map((p) => ({ ...p, a: p.a.map((v) => +v.toFixed(4)), b: p.b.map((v) => +v.toFixed(4)) })) };
  // the app imports this (sizes, triangle count, callouts) so it never has to download it separately
  fs.mkdirSync(META, { recursive: true });
  fs.writeFileSync(path.join(META, `${name}.json`), JSON.stringify(meta, null, 1) + '\n');
  console.log(`${name}: ${tris} triangles, ${(glb.length / 1024).toFixed(0)} KB`);
}

const { SEED } = await import(path.join(ROOT, 'src', 'data', 'seed.js'));
const specOf = (code) => Object.fromEntries(SEED.styles.find((s) => s.code === code).spec.map((r) => [r.code, r.spec_cm]));
const jobs = {
  'tee-v1': () => build('tee-v1', tee(specOf('KTX-T101'), { neckError: 1.5 })),
  'tee-v2': () => build('tee-v2', tee(specOf('KTX-T101'))),
  'trousers-v1': () => build('trousers-v1', trousers(specOf('KTX-P220'), { inseamError: -2.5 })),
  'trousers-v2': () => build('trousers-v2', trousers(specOf('KTX-P220'))),
};
export { tee, trousers };
if (process.argv[1] && process.argv[1].endsWith('make-garments.mjs')) {
  const only = process.argv[2];
  for (const [k, fn] of Object.entries(jobs)) if (!only || only === k) await fn();
}
