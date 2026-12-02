import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height, smooth, R as WORLD_R } from './terrain.mjs';

const $ = id => document.getElementById(id);
const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#22b8cf', '#f783ac'];
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------- Menü ----------
let color = COLORS[Math.floor(Math.random() * COLORS.length)];
COLORS.forEach(c => {
  const d = document.createElement('div');
  d.className = 'col' + (c === color ? ' sel' : '');
  d.style.background = c;
  d.onclick = () => { color = c; [...$('cols').children].forEach(x => x.classList.remove('sel')); d.classList.add('sel'); };
  $('cols').appendChild(d);
});
$('name').value = localStorage.getItem('cg_name') || '';
$('play').onclick = start;

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 500);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a7a3a, 1.0);
const sun = new THREE.DirectionalLight(0xfff1d0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 260;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
const moon = new THREE.DirectionalLight(0x8fa8ff, 0);
scene.add(hemi, sun, sun.target, moon);

const rand = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const lm = (extra = {}) => new THREE.MeshLambertMaterial({ flatShading: true, ...extra });
const vcMat = lm({ vertexColors: true });

// ---------- Gelände ----------
const WATER = 0;
{
  const SIZE = (WORLD_R + 80) * 2, SEG = 230;
  const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const sand = new THREE.Color(0xe8d9a0), deep = new THREE.Color(0xa8946a), g1 = new THREE.Color(0x7ccf55), g2 = new THREE.Color(0x4f9f3c);
  const rock = new THREE.Color(0x8d9399), snow = new THREE.Color(0xf4f7fb);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = height(x, z);
    pos.setY(i, h);
    const n = (Math.sin(x * 0.31) * Math.sin(z * 0.27) + 1) / 2;
    if (h < -0.6) c.copy(deep);
    else if (h < 0.7) c.copy(deep).lerp(sand, smooth(-0.6, 0.1, h));
    else { c.copy(g1).lerp(g2, n * 0.8 + smooth(1, 6, h) * 0.3); c.lerp(sand, 1 - smooth(0.7, 1.4, h)); }
    if (h > 7) c.lerp(rock, smooth(7, 8.2, h));
    if (h > 9.2) c.lerp(snow, smooth(9.2, 9.8, h));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, vcMat); m.receiveShadow = true; scene.add(m);
}
const waterMat = new THREE.MeshPhongMaterial({ color: 0x2f9ae0, transparent: true, opacity: 0.78, shininess: 90, specular: 0xffffff, flatShading: true });
const water = new THREE.Mesh(new THREE.PlaneGeometry(700, 700, 70, 70).rotateX(-Math.PI / 2), waterMat);
const farWater = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), waterMat); farWater.position.y = -0.35; scene.add(farWater);
water.position.y = WATER - 0.05; scene.add(water);

// ---------- Himmel ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(0x3b8fe0) }, bot: { value: new THREE.Color(0xbfe6ff) } },
  vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 p; void main(){ float h = clamp(normalize(p).y*1.4+0.1,0.0,1.0); gl_FragColor = vec4(mix(bot, top, pow(h,0.7)),1.0); }',
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), skyMat); sky.renderOrder = -10; scene.add(sky);
const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false }));
scene.add(sunDisc, moonDisc);
const starGeo = new THREE.BufferGeometry();
{
  const a = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    const u = rand() * 2 - 1, t = rand() * 6.283, r = Math.sqrt(1 - u * u);
    a[i * 3] = Math.cos(t) * r * 380; a[i * 3 + 1] = Math.abs(u) * 380; a[i * 3 + 2] = Math.sin(t) * r * 380;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
scene.add(stars);
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false });
const clouds = [];
for (let i = 0; i < 28; i++) {
  const g = new THREE.Group();
  for (let j = 0; j < 5; j++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(6 + rand() * 6, 1), cloudMat);
    s.position.set((j - 2) * 9 + rand() * 4, rand() * 3, rand() * 8); s.scale.y = 0.55; g.add(s);
  }
  g.position.set((rand() - 0.5) * 520, 70 + rand() * 30, (rand() - 0.5) * 520); scene.add(g); clouds.push(g);
}

// ---------- Objekte (instanziert = schnell) ----------
function part(geo, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  geo.scale(sx, sy, sz); geo.translate(x, y, z);
  if (geo.index) geo = geo.toNonIndexed();
  const col = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  geo.deleteAttribute('uv');
  return geo;
}
const GEO = {
  tree: mergeGeometries([
    part(new THREE.CylinderGeometry(0.3, 0.5, 2.6, 6), 0x8b5a2b, 0, 1.3),
    part(new THREE.IcosahedronGeometry(1.9, 0), 0x3fae4f, 0, 3.6, 0, 1, 0.9, 1),
    part(new THREE.IcosahedronGeometry(1.3, 0), 0x57c15f, 0.5, 4.9, 0.2),
  ]),
  pine: mergeGeometries([
    part(new THREE.CylinderGeometry(0.25, 0.4, 2, 6), 0x7a4e24, 0, 1),
    part(new THREE.ConeGeometry(2.1, 3, 7), 0x1f7a3a, 0, 3.3),
    part(new THREE.ConeGeometry(1.6, 2.6, 7), 0x2a9248, 0, 4.9),
    part(new THREE.ConeGeometry(1.0, 2.2, 7), 0x38a85a, 0, 6.3),
  ]),
  rock: mergeGeometries([
    part(new THREE.DodecahedronGeometry(1.2, 0), 0x9aa0a6, 0, 0.6, 0, 1.2, 0.8, 1.1),
    part(new THREE.DodecahedronGeometry(0.6, 0), 0x868c92, 0.9, 0.3, 0.3),
  ]),
  bush: mergeGeometries([
    part(new THREE.IcosahedronGeometry(0.95, 1), 0x2f9e44, 0, 0.7, 0, 1, 0.8, 1),
    ...[0, 1, 2, 3, 4, 5, 6].map(i => part(new THREE.IcosahedronGeometry(0.17, 0), 0xe03131, Math.cos(i * 0.9) * 0.85, 0.8 + (i % 3) * 0.25, Math.sin(i * 0.9) * 0.85)),
  ]),
};
const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
const resInst = new Map(); // id -> {mesh, idx, m, x, z, rad}
const RAD = { tree: 0.6, pine: 0.55, rock: 1.4, bush: 0.85 };
const grid = new Map(), CELL = 8;
const cellKey = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
function nearbyRes(x, z) {
  const out = [], cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = grid.get((cx + i) + ',' + (cz + j)); if (a) out.push(...a); }
  return out;
}
// Spieler kann nicht durch Bäume, Steine, Büsche und Feuer laufen
function collide(x, z) {
  for (const r of nearbyRes(x, z)) {
    if (r.hidden) continue;
    const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz), min = r.rad + 0.45;
    if (d < min && d > 0.001) { x = r.x + dx / d * min; z = r.z + dz / d * min; }
  }
  for (const f of fireObj.values()) {
    const dx = x - f.position.x, dz = z - f.position.z, d = Math.hypot(dx, dz);
    if (d < 1.5 && d > 0.001) { x = f.position.x + dx / d * 1.5; z = f.position.z + dz / d * 1.5; }
  }
  return [x, z];
}
function buildResources(list) {
  const groups = { tree: [], pine: [], rock: [], bush: [] };
  for (const r of list) groups[r.type === 'tree' ? (r.id % 3 === 0 ? 'pine' : 'tree') : r.type].push(r);
  for (const [k, arr] of Object.entries(groups)) {
    if (!arr.length) continue;
    const mesh = new THREE.InstancedMesh(GEO[k], vcMat, arr.length);
    mesh.castShadow = k !== 'bush'; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const d = new THREE.Object3D();
    arr.forEach((r, i) => {
      const s = 0.85 + rand() * 0.55;
      d.position.set(r.x, height(r.x, r.z) - 0.1, r.z); d.rotation.y = rand() * 6.28;
      d.scale.setScalar(s); d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      const e = { id: r.id, mesh, idx: i, m: d.matrix.clone(), hidden: false, x: r.x, z: r.z, type: r.type, rad: RAD[k] * s };
      resInst.set(r.id, e);
      const key = cellKey(r.x, r.z); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(e);
    });
    scene.add(mesh);
  }
}
function setDead(deadSet) {
  const touched = new Set();
  for (const [id, r] of resInst) {
    const dead = deadSet.has(id);
    if (dead !== r.hidden) { r.hidden = dead; r.mesh.setMatrixAt(r.idx, dead ? zeroM : r.m); touched.add(r.mesh); }
  }
  touched.forEach(m => { m.instanceMatrix.needsUpdate = true; });
}
// Gras & Blumen
{
  const gg = mergeGeometries([0, 1, 2].map(i => part(new THREE.ConeGeometry(0.1, 0.7, 3), 0x66c24a, Math.cos(i * 2.1) * 0.15, 0.35, Math.sin(i * 2.1) * 0.15)));
  const N = isTouch ? 3500 : 7000, im = new THREE.InstancedMesh(gg, vcMat, N), d = new THREE.Object3D(), cc = new THREE.Color();
  let n = 0;
  while (n < N) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 125, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < 0.9) continue;
    d.position.set(x, h - 0.05, z); d.rotation.y = rand() * 6; d.scale.setScalar(0.7 + rand() * 0.9); d.updateMatrix();
    im.setMatrixAt(n, d.matrix); im.setColorAt(n, cc.setHSL(0.27 + rand() * 0.06, 0.55, 0.38 + rand() * 0.15)); n++;
  }
  im.frustumCulled = false; scene.add(im);
  const fg = new THREE.IcosahedronGeometry(0.18, 0), fm = new THREE.MeshLambertMaterial({ flatShading: true });
  const fi = new THREE.InstancedMesh(fg, fm, 600); n = 0;
  const pal = [0xffd43b, 0xff8787, 0xf06595, 0xffffff, 0xb197fc];
  while (n < 600) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 120, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height(x, z);
    if (h < 1) continue;
    d.position.set(x, h + 0.35, z); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix();
    fi.setMatrixAt(n, d.matrix); fi.setColorAt(n, cc.setHex(pal[n % 5])); n++;
  }
  fi.frustumCulled = false; scene.add(fi);
}

// ---------- Feuer, Schleim, Spieler ----------
const M = { skin: lm({ color: 0xffd0a0 }), pants: lm({ color: 0x3b5bdb }), hair: lm({ color: 0x5c3b1e }), wood: lm({ color: 0x8b5a2b }), stone: lm({ color: 0x9aa0a6 }), black: new THREE.MeshBasicMaterial({ color: 0x111111 }), white: new THREE.MeshBasicMaterial({ color: 0xffffff }), slime: lm({ color: 0x74c0fc, transparent: true, opacity: 0.92 }), fire: new THREE.MeshBasicMaterial({ color: 0xff8c00 }), fire2: new THREE.MeshBasicMaterial({ color: 0xffd43b }), log: lm({ color: 0x6b4423 }) };

function makeFire() {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 5), M.log);
    l.rotation.z = Math.PI / 2; l.rotation.y = i * 0.65; l.position.y = 0.15; l.castShadow = true; g.add(l);
  }
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), M.stone);
    s.position.set(Math.cos(i * 1.05) * 1.1, 0.12, Math.sin(i * 1.05) * 1.1); g.add(s);
  }
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 6), M.fire); f.position.y = 0.95; f.name = 'flame'; g.add(f);
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 6), M.fire2); f2.position.y = 0.75; f2.name = 'flame2'; g.add(f2);
  const sp = new THREE.BufferGeometry(), sa = new Float32Array(24 * 3);
  for (let i = 0; i < 24; i++) { sa[i * 3] = (Math.random() - 0.5) * 0.6; sa[i * 3 + 1] = Math.random() * 3; sa[i * 3 + 2] = (Math.random() - 0.5) * 0.6; }
  sp.setAttribute('position', new THREE.BufferAttribute(sa, 3));
  const sparks = new THREE.Points(sp, new THREE.PointsMaterial({ color: 0xffc04d, size: 0.14, transparent: true, depthWrite: false }));
  sparks.name = 'sparks'; g.add(sparks);
  const light = new THREE.PointLight(0xff9933, 6, 26, 1.6); light.position.y = 1.6; g.add(light);
  const ring = new THREE.Mesh(new THREE.RingGeometry(8.6, 9, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.3, depthWrite: false }));
  ring.position.y = 0.4; g.add(ring);
  return g;
}
function makeSlime() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), M.slime); b.scale.y = 0.75; b.position.y = 0.65; b.name = 'body'; b.castShadow = true; g.add(b);
  for (const s of [-0.3, 0.3]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), M.white); e.position.set(s, 0.95, 0.72);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), M.black); p.position.set(s, 0.95, 0.86); g.add(e, p);
  }
  return g;
}
function nameSprite(text, big) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 72;
  const x = c.getContext('2d'); x.font = 'bold 40px system-ui'; x.textAlign = 'center';
  x.lineWidth = 7; x.strokeStyle = '#000b'; x.strokeText(text, 192, 50); x.fillStyle = '#fff'; x.fillText(text, 192, 50);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
  s.scale.set(big ? 5 : 3.6, big ? 0.94 : 0.68, 1); s.renderOrder = 10; return s;
}
function limb(w, h, mat, x, y, pivotY = 0) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, 0);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat); m.position.y = -h / 2 + pivotY; m.castShadow = true; pivot.add(m); return pivot;
}
function makePlayer(p) {
  const g = new THREE.Group(), shirt = lm({ color: p.c });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.5), shirt); body.position.y = 1.55; body.castShadow = true; g.add(body);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.3), lm({ color: 0xc2824a })); pack.position.set(0, 1.55, -0.38); pack.castShadow = true; g.add(pack);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), M.skin); head.position.y = 2.4; head.castShadow = true; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10, 0, 6.283, 0, 1.45), M.hair); hair.position.y = 2.42; hair.rotation.x = -0.15; g.add(hair);
  for (const s of [-0.16, 0.16]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), M.black); e.position.set(s, 2.4, 0.38); g.add(e);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 4, 10, Math.PI), M.black); smile.position.set(0, 2.28, 0.4); smile.rotation.z = Math.PI; g.add(smile);
  const legL = limb(0.3, 0.9, M.pants, -0.22, 1.05), legR = limb(0.3, 0.9, M.pants, 0.22, 1.05);
  const armL = limb(0.24, 0.85, M.skin, -0.55, 1.95), armR = limb(0.24, 0.85, M.skin, 0.55, 1.95);
  // Spitzhacke
  const tool = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), M.wood); stick.rotation.x = Math.PI / 2; stick.position.set(0, -0.8, 0.3);
  const headT = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.1), M.stone); headT.position.set(0, -0.8, 0.72); headT.castShadow = true;
  tool.add(stick, headT); armR.add(tool);
  g.add(legL, legR, armL, armR);
  const lab = nameSprite(p.n); lab.position.y = 3.3; g.add(lab);
  g.userData = { legL, legR, armL, armR, ph: 0, lab };
  return g;
}
function animChar(g, speed, dt, attacking, now) {
  const u = g.userData; u.ph += speed * dt * 1.5;
  const k = Math.min(1, speed / 4), s = Math.sin(u.ph) * 0.9 * k;
  u.legL.rotation.x = s; u.legR.rotation.x = -s; u.armL.rotation.x = -s * 0.8;
  u.armR.rotation.x = attacking ? -1.3 + Math.sin(now * 18) * 0.9 : s * 0.8;
  g.children[0].position.y = 1.55 + Math.abs(Math.sin(u.ph)) * 0.06 * k;
}

// ---------- Effekte: Ziel-Ring, Partikel, Schwebetext, Wackeln ----------
const marker = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, depthWrite: false }));
marker.visible = false; scene.add(marker);
let target = null;
function findTarget() {
  let best = null, bd = 3.4;
  for (const o of mons.values()) { const d = Math.hypot(o.obj.position.x - me.x, o.obj.position.z - me.z); if (d < bd) { bd = d; best = { x: o.obj.position.x, z: o.obj.position.z, rad: 1, mon: true }; } }
  if (best) return best;
  for (const r of nearbyRes(me.x, me.z)) {
    if (r.hidden) continue;
    const d = Math.hypot(r.x - me.x, r.z - me.z); if (d < bd) { bd = d; best = { x: r.x, z: r.z, rad: r.rad + 0.4, r }; }
  }
  return best;
}
const PCOL = { tree: 0x8b5a2b, rock: 0x9aa0a6, bush: 0xe03131, mon: 0x74c0fc };
const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16), pMats = {};
const parts = [];
function burst(x, y, z, col, n = 10) {
  pMats[col] ||= new THREE.MeshLambertMaterial({ color: col });
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(pGeo, pMats[col]); m.position.set(x, y, z); scene.add(m);
    parts.push({ m, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.5) * 6, life: 0.8 });
  }
}
const floats = [];
function floatText(text, x, y, z) {
  const s = nameSprite(text, true); s.position.set(x, y, z); scene.add(s); floats.push({ s, life: 1.4 });
}
const wobble = new Map();
const tmpM = new THREE.Matrix4(), sclM = new THREE.Matrix4();
function updateEffects(dt, now) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt; p.vy -= 14 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt; p.m.rotation.x += dt * 8;
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.life -= dt; f.s.position.y += dt * 1.5; f.s.material.opacity = Math.min(1, f.life * 2);
    if (f.life <= 0) { scene.remove(f.s); floats.splice(i, 1); }
  }
  for (const [r, t] of wobble) {
    const nt = t - dt;
    if (nt <= 0 || r.hidden) { wobble.delete(r); if (!r.hidden) r.mesh.setMatrixAt(r.idx, r.m); }
    else { wobble.set(r, nt); const k = 1 + Math.sin(nt * 50) * 0.08 * (nt / 0.3); sclM.makeScale(k, 2 - k, k); tmpM.copy(r.m).multiply(sclM); r.mesh.setMatrixAt(r.idx, tmpM); }
    r.mesh.instanceMatrix.needsUpdate = true;
  }
  target = me.obj ? findTarget() : null;
  marker.visible = !!target;
  if (target) {
    marker.position.set(target.x, Math.max(height(target.x, target.z), WATER) + 0.15, target.z);
    marker.scale.setScalar(target.rad * (1 + Math.sin(now * 6) * 0.06));
  }
  $('bHit').style.background = target ? '#ffe066dd' : '';
}
function onHitFx() {
  if (!target) return;
  const y = Math.max(height(target.x, target.z), 0) + 1;
  if (target.mon) { burst(target.x, y, target.z, PCOL.mon, 12); sfx.boing(); return; }
  burst(target.x, y, target.z, PCOL[target.r.type], 8);
  wobble.set(target.r, 0.3);
  sfx[target.r.type === 'rock' ? 'clack' : target.r.type === 'bush' ? 'rustle' : 'chop']();
}

// ---------- Sounds (selbst erzeugt, keine Dateien) ----------
let AC = null, muted = false;
function initAudio() { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); AC.resume(); } catch { } }
function tone(f, dur, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!AC || muted) return;
  const t0 = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.2, freq = 1000) {
  if (!AC || muted) return;
  const b = AC.createBuffer(1, AC.sampleRate * dur, AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(AC.destination); s.start();
}
const sfx = {
  chop: () => { noise(0.12, 0.5, 700); tone(140, 0.1, 'triangle', 0.15); },
  clack: () => { noise(0.08, 0.5, 2500); tone(420, 0.06, 'square', 0.05); },
  rustle: () => noise(0.2, 0.35, 3000),
  boing: () => tone(300, 0.25, 'sine', 0.2, 300),
  pop: () => tone(700, 0.1, 'triangle', 0.12, 400),
  eat: () => { noise(0.07, 0.3, 1800); setTimeout(() => noise(0.07, 0.3, 1500), 110); },
  build: () => { tone(260, 0.15, 'triangle', 0.15); tone(390, 0.15, 'triangle', 0.15, 0, 0.12); tone(520, 0.25, 'triangle', 0.15, 0, 0.24); },
  hurt: () => tone(220, 0.25, 'sawtooth', 0.08, -120),
  night: () => [523, 440, 349].forEach((f, i) => tone(f, 0.5, 'sine', 0.12, 0, i * 0.25)),
  day: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.4, 'sine', 0.12, 0, i * 0.15)),
};

// ---------- Friedliche Tiere (Hasen) ----------
const animals = [];
{
  const furs = [0xffffff, 0xc8a27a, 0x8d6e63, 0xe9ecef];
  for (let i = 0; i < 30; i++) {
    const fur = lm({ color: furs[i % 4] }), g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), fur); b.scale.set(1, 0.85, 1.25); b.position.y = 0.35;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), fur); h.position.set(0, 0.62, 0.38);
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.05), fur); e1.position.set(-0.08, 0.92, 0.34); e1.rotation.z = 0.15;
    const e2 = e1.clone(); e2.position.x = 0.08; e2.rotation.z = -0.15;
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), M.white); tail.position.set(0, 0.4, -0.45);
    const ey = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 4), M.black); ey.position.set(-0.1, 0.67, 0.56); const ey2 = ey.clone(); ey2.position.x = 0.1;
    g.add(b, h, e1, e2, tail, ey, ey2); b.castShadow = true;
    let x, z; do { const a = rand() * 6.283, r = 15 + rand() * 100; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (height(x, z) < 1);
    g.position.set(x, height(x, z), z); scene.add(g);
    animals.push({ g, x, z, dir: rand() * 6.283, t: 0, ph: 0, sp: 0 });
  }
}
function updateAnimals(dt, day) {
  for (const a of animals) {
    a.g.visible = day;
    if (!day) continue;
    const dme = me.obj ? Math.hypot(a.x - me.x, a.z - me.z) : 99;
    if (dme > 90) continue;
    a.t -= dt;
    if (dme < 6) { a.dir = Math.atan2(a.x - me.x, a.z - me.z); a.sp = 6; }
    else if (a.t <= 0) { a.t = 1 + Math.random() * 3; a.dir += (Math.random() - 0.5) * 2.5; a.sp = Math.random() < 0.4 ? 0 : 1.8; }
    const nx = a.x + Math.sin(a.dir) * a.sp * dt, nz = a.z + Math.cos(a.dir) * a.sp * dt;
    if (height(nx, nz) < 0.8 || Math.hypot(nx, nz) > 125) { a.dir += Math.PI; a.t = 1; }
    else { a.x = nx; a.z = nz; }
    if (a.sp > 0) a.ph += dt * (a.sp > 3 ? 14 : 8); else a.ph = 0;
    a.g.position.set(a.x, height(a.x, a.z) + Math.abs(Math.sin(a.ph)) * 0.35, a.z);
    a.g.rotation.y = a.dir;
  }
}

// ---------- Minikarte ----------
const mapC = document.createElement('canvas'), MAPS = isTouch ? 104 : 140;
mapC.width = mapC.height = MAPS;
Object.assign(mapC.style, { position: 'fixed', top: '52px', right: '8px', width: MAPS + 'px', height: MAPS + 'px', borderRadius: '50%', border: '3px solid #fffc', boxShadow: '0 3px 10px #0005', zIndex: 5, pointerEvents: 'none', display: 'none' });
document.body.appendChild(mapC);
const mapX = mapC.getContext('2d'), MAPW = WORLD_R + 15;
const mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MAPS;
{
  const x = mapBase.getContext('2d'), img = x.createImageData(MAPS, MAPS);
  for (let j = 0; j < MAPS; j++) for (let i = 0; i < MAPS; i++) {
    const wx = (i / MAPS * 2 - 1) * MAPW, wz = (j / MAPS * 2 - 1) * MAPW, h = height(wx, wz), k = (j * MAPS + i) * 4;
    const c = h < 0 ? [70, 150, 220] : h < 0.8 ? [230, 215, 160] : h > 7.5 ? [150, 155, 160] : [90 + h * 6, 175 - h * 6, 70];
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
let mapT = 0;
function drawMap(dt) {
  if ((mapT += dt) < 0.15) return; mapT = 0;
  const toM = (x, z) => [(x / MAPW + 1) / 2 * MAPS, (z / MAPW + 1) / 2 * MAPS];
  mapX.drawImage(mapBase, 0, 0);
  const dot = (x, z, c, r) => { const [a, b] = toM(x, z); mapX.fillStyle = c; mapX.beginPath(); mapX.arc(a, b, r, 0, 6.283); mapX.fill(); };
  for (const f of fireObj.values()) dot(f.position.x, f.position.z, '#ff922b', 3);
  for (const o of mons.values()) dot(o.obj.position.x, o.obj.position.z, '#4dabf7', 2);
  for (const o of others.values()) dot(o.obj.position.x, o.obj.position.z, '#fff', 3);
  if (me.obj) {
    const [a, b] = toM(me.x, me.z);
    mapX.save(); mapX.translate(a, b); mapX.rotate(-me.ry + Math.PI);
    mapX.fillStyle = '#ff2d55'; mapX.strokeStyle = '#fff'; mapX.lineWidth = 1.5;
    mapX.beginPath(); mapX.moveTo(0, -6); mapX.lineTo(4.5, 5); mapX.lineTo(-4.5, 5); mapX.closePath(); mapX.fill(); mapX.stroke(); mapX.restore();
  }
}

// ---------- Netzwerk / Zustand ----------
let ws, myId = null, FIRE_R = 9, DAY_LEN = 240, R = WORLD_R;
const others = new Map(), mons = new Map(), fireObj = new Map();
const me = { x: 0, z: 0, ry: 0, obj: null, y: 0 };
let last = null, started = false, atkT = 0;

function start() {
  const name = $('name').value.trim() || 'Spieler';
  localStorage.setItem('cg_name', name);
  initAudio();
  $('play').disabled = true; $('play').textContent = 'Verbinde…';
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, color }));
  ws.onmessage = e => onMsg(JSON.parse(e.data));
  ws.onclose = () => { if (started) log('Verbindung weg. Seite neu laden 🔄'); else { $('play').disabled = false; $('play').textContent = "Los geht's!"; } };
}

function onMsg(m) {
  if (m.t === 'welcome') {
    myId = m.id; R = m.R; FIRE_R = m.FIRE_R; DAY_LEN = m.DAY_LEN;
    buildResources(m.res);
    $('menu').style.display = 'none'; $('hud').style.display = 'flex';
    if (isTouch) { $('joy').style.display = 'block'; $('chatbtn').style.display = 'block'; }
    $('btns').style.display = 'flex'; mapC.style.display = 'block';
    started = true; requestAnimationFrame(loop);
  } else if (m.t === 'full') {
    alert('Der Server ist voll. Versuch es gleich nochmal!'); location.reload();
  } else if (m.t === 'respawn') { me.x = m.x; me.z = m.z; log('Autsch! Du bist wieder am Start. Probier es nochmal 💪'); }
  else if (m.t === 'msg') log(m.text);
  else if (m.t === 'chat') { log(`💬 ${m.name}: ${m.text}`); const o = m.id === myId ? me.obj : others.get(m.id)?.obj; if (o) addBubble(o, m.text); }
  else if (m.t === 's') onSnap(m);
}

let timeNow = 0, nights = 0, hpPrev = 10, prevInv = null, prevHunger = 10, wasNight = null;
function onSnap(s) {
  timeNow = s.time; nights = s.nights;
  const seen = new Set();
  for (const p of s.p) {
    seen.add(p.id);
    if (p.id === myId) {
      if (!me.obj) { me.obj = makePlayer(p); scene.add(me.obj); }
      continue;
    }
    let o = others.get(p.id);
    if (!o) { o = { obj: makePlayer(p), tx: p.x, tz: p.z, tr: p.r, atk: 0, sp: 0 }; o.obj.position.set(p.x, height(p.x, p.z), p.z); scene.add(o.obj); others.set(p.id, o); }
    o.tx = p.x; o.tz = p.z; o.tr = p.r; o.atk = p.a;
  }
  for (const [id, o] of others) if (!seen.has(id)) { scene.remove(o.obj); others.delete(id); }
  const ms = new Set();
  for (const m of s.m) {
    ms.add(m.id);
    let o = mons.get(m.id);
    if (!o) { o = { obj: makeSlime(), tx: m.x, tz: m.z }; o.obj.position.set(m.x, 0, m.z); scene.add(o.obj); mons.set(m.id, o); }
    o.tx = m.x; o.tz = m.z;
  }
  for (const [id, o] of mons) if (!ms.has(id)) { scene.remove(o.obj); mons.delete(id); }
  const fs = new Set();
  for (const f of s.f) { fs.add(f.id); if (!fireObj.has(f.id)) { const o = makeFire(); o.position.set(f.x, height(f.x, f.z), f.z); scene.add(o); fireObj.set(f.id, o); } }
  for (const [id, o] of fireObj) if (!fs.has(id)) { scene.remove(o); fireObj.delete(id); }
  setDead(new Set(s.d));
  const h = s.me;
  if (h.hp < hpPrev) { $('hit').style.opacity = 0.35; setTimeout(() => $('hit').style.opacity = 0, 200); sfx.hurt(); }
  if (prevInv && me.obj) {
    const y = me.y + 3.6; let any = false;
    for (const [k, ic] of [['wood', '🪵'], ['stone', '🪨'], ['berry', '🫐']]) {
      const d = h.inv[k] - prevInv[k];
      if (d > 0) { floatText(`+${d} ${ic}`, me.x, y, me.z); any = true; }
    }
    if (any) sfx.pop();
    if (h.inv.berry < prevInv.berry && h.hunger > prevHunger) sfx.eat();
    if (h.inv.wood <= prevInv.wood - 5) sfx.build();
  }
  prevInv = { ...h.inv }; prevHunger = h.hunger;
  hpPrev = h.hp;
  $('hp').textContent = '❤️ ' + h.hp; $('food').textContent = '🍖 ' + h.hunger;
  $('inv').textContent = `🪵${h.inv.wood} 🪨${h.inv.stone} 🫐${h.inv.berry}`;
  const p = (timeNow % DAY_LEN) / DAY_LEN;
  const night = p > 0.55 && p < 0.92;
  if (wasNight !== null && night !== wasNight) (night ? sfx.night : sfx.day)();
  wasNight = night;
  $('clock').textContent = (night ? '🌙 Nacht' : '☀️ Tag') + ` · 🏆${nights}`;
}

function log(t) {
  const d = document.createElement('div'); d.textContent = t; $('log').appendChild(d);
  while ($('log').children.length > 5) $('log').firstChild.remove();
  setTimeout(() => d.remove(), 7000);
}
function addBubble(obj, text) {
  const s = nameSprite(text.slice(0, 22), true); s.position.y = 4; obj.add(s);
  setTimeout(() => obj.remove(s), 4000);
}

// ---------- Eingabe ----------
const keys = {};
let yaw = 0, pitch = 0.4;
let joyVec = { x: 0, y: 0 };
addEventListener('keydown', e => {
  if (document.activeElement === $('chat')) { if (e.key === 'Enter') sendChat(); if (e.key === 'Escape') closeChat(); return; }
  if (!started || e.repeat && e.code !== 'Space') return;
  keys[e.code] = true;
  if (e.code === 'Space') { act('hit'); e.preventDefault(); }
  if (e.code === 'KeyE') act('eat');
  if (e.code === 'KeyF') act('build');
  if (e.code === 'Enter') { $('chatrow').style.display = 'flex'; $('chat').focus(); }
});
addEventListener('keyup', e => keys[e.code] = false);
function act(t) { if (t === 'hit') { if (atkT > 0) return; atkT = 0.4; onHitFx(); } if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t })); }
function sendChat() { const v = $('chat').value.trim(); if (v) ws.send(JSON.stringify({ t: 'chat', text: v })); closeChat(); }
function closeChat() { $('chat').value = ''; $('chat').blur(); $('chatrow').style.display = 'none'; }
$('send').onclick = sendChat;
$('chatbtn').onclick = () => { $('chatrow').style.display = 'flex'; $('chat').focus(); };
for (const [id, t] of [['bHit', 'hit'], ['bEat', 'eat'], ['bFire', 'build']]) {
  $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); act(t); });
}

let lookId = null, lx = 0, ly = 0;
addEventListener('pointerdown', e => {
  if (!started || e.target.closest('#btns,#joy,#chatrow,#chatbtn')) return;
  lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
});
addEventListener('pointermove', e => {
  if (e.pointerId !== lookId) return;
  yaw -= (e.clientX - lx) * 0.006; pitch = Math.max(0.05, Math.min(1.25, pitch + (e.clientY - ly) * 0.005));
  lx = e.clientX; ly = e.clientY;
});
addEventListener('pointerup', e => { if (e.pointerId === lookId) lookId = null; });

let joyId = null;
const joy = $('joy');
function joyMove(e) {
  const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy), max = 50;
  if (l > max) { dx = dx / l * max; dy = dy / l * max; }
  $('knob').style.transform = `translate(${dx}px,${dy}px)`;
  joyVec = { x: dx / max, y: dy / max };
}
joy.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = e => { if (e.pointerId === joyId) { joyId = null; joyVec = { x: 0, y: 0 }; $('knob').style.transform = ''; } };
joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);

// ---------- Hauptschleife ----------
let sendT = 0;
const cA = new THREE.Color(), cB = new THREE.Color();
const SKY = { dayTop: new THREE.Color(0x3b8fe0), dayBot: new THREE.Color(0xbfe6ff), nightTop: new THREE.Color(0x03050f), nightBot: new THREE.Color(0x141c3c), dusk: new THREE.Color(0xff9966) };
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - (last ?? t)) / 1000); last = t;
  const now = t / 1000;

  // Tageszeit
  const p = (timeNow % DAY_LEN) / DAY_LEN, a = p * Math.PI * 2 - 0.3;
  const sunY = Math.sin(a), k = Math.max(0, Math.min(1, sunY * 2.2 + 0.35));
  const dusk = Math.max(0, 1 - Math.abs(sunY) * 3.5);
  cA.copy(SKY.nightTop).lerp(SKY.dayTop, k); cB.copy(SKY.nightBot).lerp(SKY.dayBot, k).lerp(SKY.dusk, dusk * 0.65);
  skyMat.uniforms.top.value.copy(cA); skyMat.uniforms.bot.value.copy(cB);
  scene.background = cB; scene.fog = new THREE.Fog(cB.clone(), 70, 280);
  hemi.intensity = 0.4 + 0.7 * k; sun.intensity = 2.2 * k + 0.05;
  sun.color.set(0xfff1d0).lerp(new THREE.Color(0xff9a55), dusk * 0.7);
  moon.intensity = 0.55 * (1 - k);
  stars.material.opacity = Math.max(0, 1 - k * 2.2);
  cloudMat.color.setScalar(0.25 + 0.75 * k).lerp(new THREE.Color(0xffc9a0), dusk * 0.25);
  const dir = new THREE.Vector3(Math.cos(a), sunY, 0.35).normalize();

  if (me.obj) {
    let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joyVec.x;
    let iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joyVec.y;
    const l = Math.hypot(ix, iz);
    const inWater = height(me.x, me.z) < -0.15;
    let speed = 0;
    if (l > 0.1) {
      if (l > 1) { ix /= l; iz /= l; }
      speed = (inWater ? 4 : 8) * Math.min(1, l);
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const mx = rx * ix - fx * iz, mz = rz * ix - fz * iz;
      me.x += mx * speed * dt / Math.min(1, l); me.z += mz * speed * dt / Math.min(1, l);
      [me.x, me.z] = collide(me.x, me.z);
      const d = Math.hypot(me.x, me.z); if (d > R) { me.x *= R / d; me.z *= R / d; }
      let dr = Math.atan2(mx, mz) - me.ry; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); me.ry += dr * Math.min(1, dt * 14);
    }
    atkT = Math.max(0, atkT - dt);
    const gy = Math.max(height(me.x, me.z), WATER - 0.35);
    me.y += (gy - me.y) * Math.min(1, dt * 18);
    me.obj.position.set(me.x, me.y - (inWater ? 0.5 : 0), me.z);
    me.obj.rotation.y = me.ry;
    animChar(me.obj, speed, dt, atkT > 0, now);
    if (ws.readyState === 1 && (sendT += dt) > 0.05) { sendT = 0; ws.send(JSON.stringify({ t: 'move', x: me.x, z: me.z, ry: me.ry })); }

    const cd = 12;
    const cx = me.x + Math.sin(yaw) * Math.cos(pitch) * cd, cz = me.z + Math.cos(yaw) * Math.cos(pitch) * cd;
    const cy = Math.max(me.y + 2 + Math.sin(pitch) * cd, height(cx, cz) + 1.4);
    camera.position.set(cx, cy, cz); camera.lookAt(me.x, me.y + 2, me.z);

    sun.position.set(me.x + dir.x * 120, me.y + dir.y * 120 + 10, me.z + dir.z * 120); sun.target.position.set(me.x, me.y, me.z);
    moon.position.set(me.x - dir.x * 100, me.y + 80, me.z - dir.z * 100);
    moon.target = sun.target;
    sun.castShadow = k > 0.05;
  }
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  sunDisc.position.copy(camera.position).addScaledVector(dir, 340); moonDisc.position.copy(camera.position).addScaledVector(dir, -340);
  sunDisc.visible = dir.y > -0.1; moonDisc.visible = dir.y < 0.1;
  for (const c of clouds) { c.position.x += dt * 1.5; if (c.position.x > 280) c.position.x = -280; }
  water.position.x = Math.round(camera.position.x / 10) * 10; water.position.z = Math.round(camera.position.z / 10) * 10;
  farWater.position.x = camera.position.x; farWater.position.z = camera.position.z;
  {
    const wp = water.geometry.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const wx = wp.getX(i) + water.position.x, wz = wp.getZ(i) + water.position.z;
      wp.setY(i, Math.sin(wx * 0.12 + now * 1.2) * 0.12 + Math.sin(wz * 0.1 + now * 1.5) * 0.1);
    }
    wp.needsUpdate = true; water.geometry.computeVertexNormals();
  }
  updateEffects(dt, now);
  updateAnimals(dt, k > 0.3);
  drawMap(dt);

  const lerp = (a, b, f) => a + (b - a) * f;
  for (const o of others.values()) {
    const g = o.obj, px = g.position.x, pz = g.position.z;
    g.position.x = lerp(px, o.tx, 0.25); g.position.z = lerp(pz, o.tz, 0.25);
    const gy = Math.max(height(g.position.x, g.position.z), WATER - 0.35); g.position.y = gy - (gy < -0.15 ? 0.5 : 0);
    let dr = o.tr - g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); g.rotation.y += dr * 0.25;
    o.sp = lerp(o.sp, Math.hypot(g.position.x - px, g.position.z - pz) / Math.max(dt, 0.001), 0.2);
    animChar(g, o.sp, dt, o.atk, now);
  }
  for (const o of mons.values()) {
    const g = o.obj, dx = o.tx - g.position.x, dz = o.tz - g.position.z;
    g.position.x += dx * 0.25; g.position.z += dz * 0.25;
    if (Math.hypot(dx, dz) > 0.02) g.rotation.y = Math.atan2(dx, dz);
    g.getObjectByName('body').scale.y = 0.75 + Math.sin(now * 6 + g.id) * 0.1;
    g.position.y = Math.max(height(g.position.x, g.position.z), WATER) + Math.abs(Math.sin(now * 4 + g.id)) * 0.3;
  }
  for (const o of fireObj.values()) {
    const f = o.getObjectByName('flame'), f2 = o.getObjectByName('flame2');
    const spk = o.getObjectByName('sparks').geometry.attributes.position;
    for (let i = 0; i < spk.count; i++) {
      let y = spk.getY(i) + dt * (1.5 + (i % 5) * 0.3);
      if (y > 3.2) { y = 0.5; spk.setX(i, (Math.random() - 0.5) * 0.6); spk.setZ(i, (Math.random() - 0.5) * 0.6); }
      spk.setY(i, y); spk.setX(i, spk.getX(i) + Math.sin(now * 3 + i) * dt * 0.3);
    }
    spk.needsUpdate = true;
    f.scale.y = 1 + Math.sin(now * 12) * 0.2; f.scale.x = f.scale.z = 1 + Math.cos(now * 9) * 0.1; f2.scale.y = 1 + Math.cos(now * 15) * 0.25;
  }
  renderer.render(scene, camera);
}
