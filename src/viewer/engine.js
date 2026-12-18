// GarmentViewer: plain Three.js, no React. Loaded lazily so the first page
// paint never waits for the 3D code (about 170 KB gzipped with three.js).
//
// Contract for model files (artist upload guide, also in the report):
//  - glTF 2.0 binary (.glb), metres, Y up, garment front facing +Z
//  - materials named "fabric*" take the colourway colour and fabric texture;
//    any other material (trims, labels, buttons) keeps its own look
//  - meshopt or Draco compression welcome; both decoders are self-hosted
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { fabricMaps } from './fabrics.js';

const _Y = new THREE.Vector3(0, 1, 0);

export class GarmentViewer {
  constructor(host, { onPick, onProgress } = {}) {
    this.host = host;
    this.onPick = onPick;
    this.onProgress = onProgress;
    this.pins = [];
    this.callouts = [];
    this.pinMode = false;
    this.fabricKind = 'jersey';
    this.color = '#a9aaa8';
    this.trimColor = null;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping; // Khronos PBR Neutral: keeps colourway colours true
    r.toneMappingExposure = 1.0;
    host.appendChild(r.domElement);
    r.domElement.className = 'gv-canvas';

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, minDistance: 0.35, maxDistance: 4.5, enablePan: true, screenSpacePanning: true });
    this.controls.addEventListener('change', () => this.requestRender());

    // Light like a photo studio: a softbox environment for reflections and sheen, one soft
    // shadow-casting key light so folds and seams read as depth, a cool rim to separate
    // the garment from the backdrop.
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.38;
    pm.dispose();
    this.scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8a8378, 0.12));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    const key = (this.key = new THREE.DirectionalLight(0xfff1de, 2.8));
    key.position.set(-1.4, 2.2, 2.0);
    key.castShadow = true;
    const q = (window.innerWidth < 700 || window.devicePixelRatio < 1.5) ? 1024 : 2048;
    key.shadow.mapSize.set(q, q);
    Object.assign(key.shadow.camera, { left: -0.8, right: 0.8, top: 1.1, bottom: -0.3, near: 0.5, far: 6 });
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.007; key.shadow.radius = 5;
    this.scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xdfe8ff, 1.3); rim.position.set(1.8, 1.2, -2.0); this.scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(1.5, 0.2, 2.0); this.scene.add(fill);
    // The studio turns with the camera, like a product on a turntable: whichever side the
    // buyer looks at is lit the way a photographer would light it.
    this._rig = [[key, key.position.clone()], [rim, rim.position.clone()], [fill, fill.position.clone()]];

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.overlay = document.createElement('div');
    this.overlay.className = 'gv-overlay';
    host.appendChild(this.overlay);
    this.calloutGroup = new THREE.Group();
    this.root.add(this.calloutGroup);

    this.ray = new THREE.Raycaster();
    this._down = null;
    r.domElement.addEventListener('pointerdown', (e) => { this._down = [e.clientX, e.clientY, performance.now()]; });
    r.domElement.addEventListener('pointerup', (e) => this._click(e));

    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(host);
    this.resize();
    this._loop = this._loop.bind(this);
    this._frame = requestAnimationFrame(this._loop);
    this._dirty = true;
  }

  resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  requestRender() { this._dirty = true; }

  _loop() {
    this._frame = requestAnimationFrame(this._loop);
    const moved = this.controls.update();
    if (!this._dirty && !moved) return;   // render on demand: idle viewer costs nothing
    this._dirty = false;
    const t = this.controls.target, c = this.camera.position;
    const az = Math.atan2(c.x - t.x, c.z - t.z);
    for (const [light, p0] of this._rig) { light.position.copy(p0).applyAxisAngle(_Y, az); light.target.position.set(0, 0, 0); light.target.updateMatrixWorld(); }
    this.renderer.render(this.scene, this.camera);
    this._placeOverlay();
  }

  async load(url, { bytes } = {}) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const draco = new DRACOLoader(); // decoder files are bundled and only fetched for Draco models
    loader.setDRACOLoader(draco);
    const gltf = await new Promise((res, rej) => loader.load(url, res, (ev) => {
      const total = ev.total || bytes || 0;
      if (this.onProgress && total) this.onProgress(Math.min(1, ev.loaded / total));
    }, rej));
    draco.dispose();
    if (this.model) { this.root.remove(this.model); this._disposeTree(this.model); }
    this.model = gltf.scene;
    this.meshes = [];
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      this.meshes.push(o);
      o.castShadow = true; o.receiveShadow = true;
      const name = (o.material?.name || '').toLowerCase();
      // fabric* = main body fabric; trim* keeps its own look; anything else (rib, band) is self-coloured
      o.userData.role = name.startsWith('fabric') ? 'fabric' : name.startsWith('trim') ? 'trim' : name.startsWith('thread') ? 'thread' : 'band';
      o.userData.original = o.material;
    });
    // Centre on the floor line, keep model units (metres) so measurements stay true.
    const box = new THREE.Box3().setFromObject(this.model);
    const c = box.getCenter(new THREE.Vector3());
    this.model.position.set(-c.x, -box.min.y, -c.z);
    this.root.add(this.model);
    this.size = box.getSize(new THREE.Vector3());
    this._addShadow();
    this.applyLook();
    this.frame();
    return { triangles: this.triangleCount() };
  }

  triangleCount() {
    let t = 0;
    for (const m of this.meshes || []) t += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    return t;
  }

  frame(view = 'front') {
    const s = this.size || new THREE.Vector3(1, 1, 1);
    // fit both height and width (sleeves) with a margin for the toolbars
    const vfov = (this.camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const dist = Math.max(s.y / (2 * Math.tan(vfov / 2)), s.x / (2 * Math.tan(hfov / 2))) * 1.42 + s.z / 2;
    const target = new THREE.Vector3(0, s.y / 2, 0);
    const dirs = { front: [0.32, 0.12, 1], back: [-0.25, 0.12, -1], side: [1, 0.1, 0.05] };
    const d = new THREE.Vector3(...dirs[view]).normalize().multiplyScalar(dist);
    this.camera.position.copy(target).add(d);
    this.controls.target.copy(target);
    this.controls.update();
    this.requestRender();
  }

  setLook({ color, fabric, trimColor } = {}) {
    if (color) this.color = color;
    if (fabric) this.fabricKind = fabric;
    if (trimColor !== undefined) this.trimColor = trimColor;
    this.applyLook();
  }

  applyLook() {
    if (!this.meshes) return;
    const maps = fabricMaps(this.fabricKind);
    const bandMaps = fabricMaps(this.fabricKind === 'twill' ? 'twill' : 'rib');
    for (const m of this.meshes) {
      const role = m.userData.role;
      if (role === 'trim') continue;
      if (role === 'thread') {
        const tm = m.userData.thread || (m.userData.thread = new THREE.MeshPhysicalMaterial({ roughness: 0.55, sheen: 1, sheenRoughness: 0.3 }));
        tm.color.set(this.color).lerp(new THREE.Color('#ffffff'), 0.12);
        tm.sheenColor.set('#ffffff'); m.material = tm; m.castShadow = false;
        continue;
      }
      const mat = m.userData.cloth || (m.userData.cloth = clothMaterial());
      mat.color.set(this.color);
      // cotton sheen: a soft, slightly lighter halo at grazing angles
      mat.sheenColor.set(this.color).lerp(new THREE.Color('#ffffff'), 0.3).multiplyScalar(0.8);
      const mp = role === 'band' ? bandMaps : maps;
      mat.map = mp.map;
      mat.userData.uNormal.value = mp.normal;
      mat.userData.uHasAO.value = m.geometry.attributes._ao ? 1 : 0;
      // tile sizes: jersey 48 wales per 4.2 cm (about 11 per cm, a 28-gauge knit), twill 40 wales per 3.8 cm
      mat.userData.uScale.value = role === 'band' ? 22 : this.fabricKind === 'twill' ? 26 : 24;
      mat.userData.uBump.value = this.fabricKind === 'twill' ? 2.0 : 1.8;
      mat.needsUpdate = true;
      m.material = mat;
    }
    this.requestRender();
  }

  // ----- pins -----
  setPins(pins) { this.pins = pins || []; this._rebuildPins(); }
  setPinMode(on) { this.pinMode = on; this.renderer.domElement.style.cursor = on ? 'crosshair' : ''; }

  _rebuildPins() {
    this.overlay.querySelectorAll('.gv-pin').forEach((n) => n.remove());
    for (const p of this.pins) {
      const el = document.createElement('button');
      el.className = 'gv-pin' + (p.active ? ' is-active' : '') + (p.resolved ? ' is-resolved' : '');
      el.textContent = p.label;
      el.title = p.title || '';
      el.onclick = () => p.onClick && p.onClick();
      p.el = el;
      this.overlay.appendChild(el);
    }
    this.requestRender();
  }

  _click(e) {
    if (!this._down) return;
    const [x0, y0, t0] = this._down; this._down = null;
    if (Math.hypot(e.clientX - x0, e.clientY - y0) > 6 || performance.now() - t0 > 600) return; // was a drag
    if (!this.pinMode || !this.model) return;
    const hit = this._hit(e.clientX, e.clientY);
    if (!hit) return;
    const local = this.model.worldToLocal(hit.point.clone());
    const n = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 0, 1);
    this.onPick && this.onPick({ p: local.toArray().map((v) => +v.toFixed(4)), n: n.toArray().map((v) => +v.toFixed(3)) });
  }

  _hit(cx, cy) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    return this.ray.intersectObjects(this.meshes || [], false)[0];
  }

  // ----- measurement callouts -----
  setCallouts(list, visible = true) {
    this.callouts = list || [];
    this.calloutsVisible = visible;
    this.calloutGroup.clear();
    this.overlay.querySelectorAll('.gv-callout').forEach((n) => n.remove());
    if (!this.model) return;
    for (const c of this.callouts) {
      const a = new THREE.Vector3(...c.a), b = new THREE.Vector3(...c.b);
      const col = c.status === 'out' ? 0xc8361f : 0x1d1c1a;
      const g = new THREE.BufferGeometry().setFromPoints([a, b]);
      const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color: col, dashSize: 0.012, gapSize: 0.007, depthTest: false, transparent: true, opacity: 0.9 }));
      line.computeLineDistances();
      line.renderOrder = 10;
      const ends = new THREE.Group();
      for (const v of [a, b]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
        dot.position.copy(v); dot.renderOrder = 11; ends.add(dot);
      }
      const grp = new THREE.Group(); grp.add(line, ends);
      grp.position.copy(this.model.position);
      grp.visible = visible && (!this.focusCode || this.focusCode === c.code);
      this.calloutGroup.add(grp);
      const el = document.createElement('div');
      el.className = 'gv-callout' + (c.status === 'out' ? ' is-out' : '');
      el.innerHTML = `<b>${c.short}</b> ${c.text}`;
      this.overlay.appendChild(el);
      c.el = el; c.mid = a.clone().add(b).multiplyScalar(0.5); c.grp = grp;
    }
    this.requestRender();
  }

  focusCallout(code) {
    this.focusCode = code || null;
    for (const c of this.callouts) if (c.grp) c.grp.visible = this.calloutsVisible && (!code || code === c.code);
    this.requestRender();
  }

  _placeOverlay() {
    if (!this.model) return;
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    const camPos = this.camera.position;
    const toScreen = (v) => { const p = v.clone().project(this.camera); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h, p.z]; };
    for (const p of this.pins) {
      if (!p.el) continue;
      const world = this.model.localToWorld(new THREE.Vector3(...p.p));
      const [x, y, z] = toScreen(world);
      // occluded when something sits between the camera and the pin
      const dir = world.clone().sub(camPos); const dist = dir.length();
      this.ray.set(camPos, dir.normalize());
      const hit = this.ray.intersectObjects(this.meshes, false)[0];
      const hidden = hit && hit.distance < dist - 0.012;
      p.el.style.transform = `translate(${x}px, ${y}px)`;
      p.el.classList.toggle('is-hidden', !!hidden || z > 1);
    }
    for (const c of this.callouts) {
      if (!c.el) continue;
      const vis = c.grp && c.grp.visible;
      c.el.style.display = vis ? '' : 'none';
      if (!vis) continue;
      const [x, y] = toScreen(this.model.localToWorld(c.mid.clone()));
      c.el.style.transform = `translate(${x}px, ${y}px)`;
    }
  }

  _addShadow() {
    if (this.shadow) this.root.remove(this.shadow);
    const sz = this.size;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShadowMaterial({ opacity: 0.16 }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = -0.002; this.shadow.receiveShadow = true;
    this.root.add(this.shadow);
    // soft contact blob under the hem so the garment does not float
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(40,32,20,0.28)'); grd.addColorStop(1, 'rgba(40,32,20,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * 1.05, sz.z * 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = -0.004;
    this.root.add(this.blob);
    this.key.target.position.set(0, sz.y * 0.5, 0);
    this.key.position.set(-sz.x * 0.7, sz.y * 2.6 + 0.4, sz.y * 1.3);
  }

  snapshot(type = 'image/webp', q = 0.82) {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL(type, q);
  }

  _disposeTree(o) {
    o.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); } });
  }

  dispose() {
    cancelAnimationFrame(this._frame);
    this._ro.disconnect();
    this.controls.dispose();
    if (this.model) this._disposeTree(this.model);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.overlay.remove();
  }
}

// Cloth: physical material with sheen; fabric texture projected from three sides
// (triplanar) so any model works, with or without UVs. Inside of the garment is darker.
function clothMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.88, metalness: 0, sheen: 1, sheenRoughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1 });
  mat.userData.uScale = { value: 20 };
  mat.userData.uBump = { value: 1 };
  mat.userData.uNormal = { value: null };
  mat.userData.uHasAO = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTexScale = mat.userData.uScale;
    sh.uniforms.uBump = mat.userData.uBump;
    sh.uniforms.uWeave = mat.userData.uNormal;
    sh.uniforms.uHasAO = mat.userData.uHasAO;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 _ao;\nvarying vec2 vAO;\nvarying vec3 vTriPos;\nvarying vec3 vTriN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTriPos = position;\nvTriN = normal;\nvAO = _ao;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vTriPos;
varying vec3 vTriN;
varying vec2 vAO;
uniform float uTexScale;
uniform float uBump;
uniform float uHasAO;
uniform sampler2D uWeave;
float srAO = 1.0;
vec3 srW;
vec2 srUX; vec2 srUY; vec2 srUZ;`)
      .replace('#include <map_fragment>', `
  // triplanar projection in model space (metres): the weave keeps its real size on every panel
  srW = pow(abs(normalize(vTriN)), vec3(6.0)); srW /= (srW.x + srW.y + srW.z);
  srUX = vTriPos.zy * uTexScale; srUY = vTriPos.xz * uTexScale; srUZ = vTriPos.xy * uTexScale;
#ifdef USE_MAP
  vec4 tex = texture2D(map, srUX) * srW.x + texture2D(map, srUY) * srW.y + texture2D(map, srUZ) * srW.z;
  // large-scale dye / pile variation so flat areas are not perfectly uniform
  float lowv = 0.5 + 0.5 * sin(vTriPos.x * 31.0 + sin(vTriPos.y * 23.0) * 2.0) * sin(vTriPos.z * 27.0 + vTriPos.y * 9.0);
  diffuseColor.rgb *= mix(0.96, 1.03, lowv) * tex.rgb;
#endif
  // baked ambient occlusion: outside of the cloth or inside, whichever face we see
  srAO = uHasAO > 0.5 ? (gl_FrontFacing ? vAO.x : vAO.y) : 1.0;
  if (!gl_FrontFacing) diffuseColor.rgb *= 0.72;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    // triplanar normal map, "whiteout" blend onto the model-space surface normal
    vec3 n0 = normalize(vTriN) * faceDirection;
    vec3 tX = texture2D(uWeave, srUX).xyz * 2.0 - 1.0;
    vec3 tY = texture2D(uWeave, srUY).xyz * 2.0 - 1.0;
    vec3 tZ = texture2D(uWeave, srUZ).xyz * 2.0 - 1.0;
    tX.xy *= uBump; tY.xy *= uBump; tZ.xy *= uBump;
    tX = vec3(tX.xy + n0.zy, abs(tX.z) * n0.x);
    tY = vec3(tY.xy + n0.xz, abs(tY.z) * n0.y);
    tZ = vec3(tZ.xy + n0.xy, abs(tZ.z) * n0.z);
    vec3 nm = normalize(tX.zyx * srW.x + tY.xzy * srW.y + tZ.xyz * srW.z);
    normal = normalize((viewMatrix * vec4(nm, 0.0)).xyz);
  }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= srAO;
  reflectedLight.indirectSpecular *= srAO * srAO;
  reflectedLight.directDiffuse *= mix(1.0, srAO, 0.6);
  reflectedLight.directSpecular *= srAO;`);
  };
  return mat;
}
