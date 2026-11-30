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
const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000, 1, 1).rotateX(-Math.PI / 2), waterMat);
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
const resInst = new Map(); // id -> {mesh, idx, m}
function buildResources(list) {
  const groups = { tree: [], pine: [], rock: [], bush: [] };
  for (const r of list) groups[r.type === 'tree' ? (r.id % 3 === 0 ? 'pine' : 'tree') : r.type].push(r);
  for (const [k, arr] of Object.entries(groups)) {
    if (!arr.length) continue;
    const mesh = new THREE.InstancedMesh(GEO[k], vcMat, arr.length);
    mesh.castShadow = k !== 'bush'; mesh.receiveShadow = true; mesh.frustumCulled = false;
    const d = new THREE.Object3D();
    arr.forEach((r, i) => {
      d.position.set(r.x, height(r.x, r.z) - 0.1, r.z); d.rotation.y = rand() * 6.28;
      d.scale.setScalar(0.85 + rand() * 0.55); d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix); resInst.set(r.id, { mesh, idx: i, m: d.matrix.clone(), hidden: false });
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

// ---------- Netzwerk / Zustand ----------
let ws, myId = null, FIRE_R = 9, DAY_LEN = 240, R = WORLD_R;
const others = new Map(), mons = new Map(), fireObj = new Map();
const me = { x: 0, z: 0, ry: 0, obj: null, y: 0 };
let last = null, started = false, atkT = 0;

function start() {
  const name = $('name').value.trim() || 'Spieler';
  localStorage.setItem('cg_name', name);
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
    $('btns').style.display = 'flex';
    started = true; requestAnimationFrame(loop);
  } else if (m.t === 'full') {
    alert('Der Server ist voll. Versuch es gleich nochmal!'); location.reload();
  } else if (m.t === 'respawn') { me.x = m.x; me.z = m.z; log('Autsch! Du bist wieder am Start. Probier es nochmal 💪'); }
  else if (m.t === 'msg') log(m.text);
  else if (m.t === 'chat') { log(`💬 ${m.name}: ${m.text}`); const o = m.id === myId ? me.obj : others.get(m.id)?.obj; if (o) addBubble(o, m.text); }
  else if (m.t === 's') onSnap(m);
}

let timeNow = 0, nights = 0, hpPrev = 10;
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
  if (h.hp < hpPrev) { $('hit').style.opacity = 0.35; setTimeout(() => $('hit').style.opacity = 0, 200); }
  hpPrev = h.hp;
  $('hp').textContent = '❤️ ' + h.hp; $('food').textContent = '🍖 ' + h.hunger;
  $('inv').textContent = `🪵${h.inv.wood} 🪨${h.inv.stone} 🫐${h.inv.berry}`;
  const p = (timeNow % DAY_LEN) / DAY_LEN;
  $('clock').textContent = (p > 0.55 && p < 0.92 ? '🌙 Nacht' : '☀️ Tag') + ` · 🏆${nights}`;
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
function act(t) { if (t === 'hit') atkT = 0.4; if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t })); }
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
  water.position.x = camera.position.x; water.position.z = camera.position.z;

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
    f.scale.y = 1 + Math.sin(now * 12) * 0.2; f.scale.x = f.scale.z = 1 + Math.cos(now * 9) * 0.1; f2.scale.y = 1 + Math.cos(now * 15) * 0.25;
  }
  renderer.render(scene, camera);
}
