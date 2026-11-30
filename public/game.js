import * as THREE from 'three';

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

// ---------- Three.js ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 400);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const hemi = new THREE.HemisphereLight(0xffffff, 0x557733, 1.0);
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(30, 50, 20);
scene.add(hemi, sun);

const mat = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
const M = {
  grass: mat(0x6bc34a), trunk: mat(0x8b5a2b), leaf: mat(0x2f9e44), rock: mat(0x9aa0a6),
  bush: mat(0x37b24d), berry: mat(0xe03131), slime: mat(0x74c0fc), fire: new THREE.MeshBasicMaterial({ color: 0xff8c00 }),
  log: mat(0x6b4423), skin: mat(0xffd8a8), white: new THREE.MeshBasicMaterial({ color: 0xffffff }), black: new THREE.MeshBasicMaterial({ color: 0x111111 }),
};

let R = 90;
const ground = new THREE.Mesh(new THREE.CircleGeometry(R + 6, 48).rotateX(-Math.PI / 2), M.grass);
scene.add(ground);
// Wasserring außen
const water = new THREE.Mesh(new THREE.RingGeometry(R + 6, 400, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x339af0 }));
water.position.y = -0.2; scene.add(water);
// Blumen zur Deko
{
  const g = new THREE.SphereGeometry(0.15, 5, 4);
  for (let i = 0; i < 250; i++) {
    const m = new THREE.Mesh(g, mat([0xffd43b, 0xff8787, 0xf06595, 0xffffff][i % 4]));
    const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * R;
    m.position.set(Math.cos(a) * d, 0.12, Math.sin(a) * d); scene.add(m);
  }
}

function makeTree() {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.4, 6), M.trunk); t.position.y = 1.2;
  const l1 = new THREE.Mesh(new THREE.ConeGeometry(2, 3, 7), M.leaf); l1.position.y = 3.6;
  const l2 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 7), M.leaf); l2.position.y = 5;
  g.add(t, l1, l2); g.scale.setScalar(0.8 + Math.random() * 0.5); g.rotation.y = Math.random() * 6; return g;
}
function makeRock() {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2, 0), M.rock);
  m.scale.set(1 + Math.random() * 0.5, 0.7 + Math.random() * 0.4, 1 + Math.random() * 0.5); m.position.y = 0.6; m.rotation.y = Math.random() * 6;
  const g = new THREE.Group(); g.add(m); return g;
}
function makeBush() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), M.bush); b.position.y = 0.7; b.scale.y = 0.8; g.add(b);
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), M.berry);
    const a = i * 1.05; s.position.set(Math.cos(a) * 0.8, 0.8 + (i % 2) * 0.3, Math.sin(a) * 0.8); g.add(s);
  }
  return g;
}
function makeFire() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 5), M.log);
    l.rotation.z = Math.PI / 2; l.rotation.y = i * 0.8; l.position.y = 0.15; g.add(l);
  }
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.4, 6), M.fire); f.position.y = 0.9; f.name = 'flame'; g.add(f);
  const light = new THREE.PointLight(0xff9933, 2.5, 22); light.position.y = 1.6; g.add(light);
  const ring = new THREE.Mesh(new THREE.RingGeometry(8.6, 9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.35 }));
  ring.position.y = 0.05; g.add(ring);
  return g;
}
function makeSlime() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), M.slime); b.scale.y = 0.75; b.position.y = 0.65; b.name = 'body'; g.add(b);
  for (const s of [-0.3, 0.3]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), M.white); e.position.set(s, 0.9, 0.75);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), M.black); p.position.set(s, 0.9, 0.88); g.add(e, p);
  }
  return g;
}
function nameSprite(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'); x.font = 'bold 34px system-ui'; x.textAlign = 'center';
  x.lineWidth = 6; x.strokeStyle = '#000a'; x.strokeText(text, 128, 44); x.fillStyle = '#fff'; x.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
  s.scale.set(3, 0.75, 1); s.renderOrder = 10; return s;
}
function makePlayer(p) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.7, 4, 10), mat(p.c)); body.position.y = 0.95; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), M.skin); head.position.y = 1.15 + 0.7; g.add(head);
  for (const s of [-0.15, 0.15]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), M.black); e.position.set(s, 1.9, 0.34); g.add(e); }
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.8), M.skin); arm.position.set(0.5, 1.2, 0.3); arm.name = 'arm'; g.add(arm);
  const tool = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.7), M.log); tool.position.set(0, 0, 0.6); arm.add(tool);
  const lab = nameSprite(p.n); lab.position.y = 2.7; g.add(lab);
  return g;
}

// ---------- Netzwerk / Zustand ----------
let ws, myId = null, FIRE_R = 9, DAY_LEN = 240;
const resObj = new Map(), resData = new Map(), others = new Map(), mons = new Map(), fireObj = new Map();
const me = { x: 0, z: 0, ry: 0, obj: null };
let last = null, started = false;
const bubbles = [];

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
    for (const r of m.res) {
      const o = r.type === 'tree' ? makeTree() : r.type === 'rock' ? makeRock() : makeBush();
      o.position.set(r.x, 0, r.z); scene.add(o); resObj.set(r.id, o); resData.set(r.id, r);
    }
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
    if (!o) { o = { obj: makePlayer(p), tx: p.x, tz: p.z, tr: p.r, atk: 0 }; o.obj.position.set(p.x, 0, p.z); scene.add(o.obj); others.set(p.id, o); }
    o.tx = p.x; o.tz = p.z; o.tr = p.r; o.atk = p.a;
  }
  for (const [id, o] of others) if (!seen.has(id)) { scene.remove(o.obj); others.delete(id); }
  // Monster
  const ms = new Set();
  for (const m of s.m) {
    ms.add(m.id);
    let o = mons.get(m.id);
    if (!o) { o = { obj: makeSlime(), tx: m.x, tz: m.z }; o.obj.position.set(m.x, 0, m.z); scene.add(o.obj); mons.set(m.id, o); }
    o.tx = m.x; o.tz = m.z;
  }
  for (const [id, o] of mons) if (!ms.has(id)) { scene.remove(o.obj); mons.delete(id); }
  // Feuer
  const fs = new Set();
  for (const f of s.f) { fs.add(f.id); if (!fireObj.has(f.id)) { const o = makeFire(); o.position.set(f.x, 0, f.z); scene.add(o); fireObj.set(f.id, o); } }
  for (const [id, o] of fireObj) if (!fs.has(id)) { scene.remove(o); fireObj.delete(id); }
  // Ressourcen
  const dead = new Set(s.d);
  for (const [id, o] of resObj) o.visible = !dead.has(id);
  // HUD
  const h = s.me;
  if (h.hp < hpPrev) { $('hit').style.opacity = 0.35; setTimeout(() => $('hit').style.opacity = 0, 200); }
  hpPrev = h.hp;
  $('hp').textContent = '❤️ ' + h.hp; $('food').textContent = '🍖 ' + h.hunger;
  $('inv').textContent = `🪵${h.inv.wood} 🪨${h.inv.stone} 🫐${h.inv.berry}`;
  const p = (timeNow % DAY_LEN) / DAY_LEN;
  const night = p > 0.55 && p < 0.92;
  $('clock').textContent = (night ? '🌙 Nacht' : '☀️ Tag') + ` · 🏆${nights}`;
  $('night').style.opacity = 0;
}

function log(t) {
  const d = document.createElement('div'); d.textContent = t; $('log').appendChild(d);
  while ($('log').children.length > 5) $('log').firstChild.remove();
  setTimeout(() => d.remove(), 7000);
}
function addBubble(obj, text) {
  const s = nameSprite(text.slice(0, 22)); s.position.y = 3.4; s.scale.set(4.5, 1.1, 1); obj.add(s);
  setTimeout(() => obj.remove(s), 4000);
}

// ---------- Eingabe ----------
const keys = {};
let yaw = 0, pitch = 0.45;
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
function act(t) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t })); }
function sendChat() { const v = $('chat').value.trim(); if (v) ws.send(JSON.stringify({ t: 'chat', text: v })); closeChat(); }
function closeChat() { $('chat').value = ''; $('chat').blur(); $('chatrow').style.display = 'none'; }
$('send').onclick = sendChat;
$('chatbtn').onclick = () => { $('chatrow').style.display = 'flex'; $('chat').focus(); };
for (const [id, t] of [['bHit', 'hit'], ['bEat', 'eat'], ['bFire', 'build']]) {
  $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); act(t); });
}

// Kamera drehen: Maus ziehen oder Touch rechts
let lookId = null, lx = 0, ly = 0;
addEventListener('pointerdown', e => {
  if (!started || e.target.closest('#btns,#joy,#chatrow,#chatbtn')) return;
  if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.35 && e.clientY > innerHeight * 0.4) return;
  lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
});
addEventListener('pointermove', e => {
  if (e.pointerId !== lookId) return;
  yaw -= (e.clientX - lx) * 0.006; pitch = Math.max(0.1, Math.min(1.2, pitch + (e.clientY - ly) * 0.005));
  lx = e.clientX; ly = e.clientY;
});
addEventListener('pointerup', e => { if (e.pointerId === lookId) lookId = null; });

// Joystick
let joyId = null;
const joy = $('joy');
function joyMove(e) {
  const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy), max = 50;
  if (l > max) { dx = dx / l * max; dy = dy / l * max; }
  $('knob').style.transform = `translate(${dx}px,${dy}px)`;
  joyVec = { x: dx / max, y: dy / max };
}
joy.addEventListener('pointerdown', e => { e.preventDefault(); joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = e => { if (e.pointerId === joyId) { joyId = null; joyVec = { x: 0, y: 0 }; $('knob').style.transform = ''; } };
joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);

// ---------- Hauptschleife ----------
let sendT = 0, bob = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - (last ?? t)) / 1000); last = t;

  // Tag/Nacht
  const p = (timeNow % DAY_LEN) / DAY_LEN;
  const sunA = Math.sin(p * Math.PI * 2 - 0.3);       // >0 = Tag
  const k = Math.max(0, Math.min(1, sunA * 2 + 0.4));
  const sky = new THREE.Color(0x0b1030).lerp(new THREE.Color(0x87ceeb), k);
  scene.background = sky; scene.fog = new THREE.Fog(sky, 40, 150);
  hemi.intensity = 0.25 + 0.8 * k; sun.intensity = 0.15 + 1.25 * k;

  if (me.obj) {
    // Bewegung relativ zur Kamera
    let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joyVec.x;
    let iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joyVec.y;
    const l = Math.hypot(ix, iz);
    if (l > 0.1) {
      if (l > 1) { ix /= l; iz /= l; }
      const sp = 8 * dt;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);    // vorwärts
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);     // rechts
      const mx = rx * ix - fx * iz, mz = rz * ix - fz * iz;
      me.x += mx * sp; me.z += mz * sp;
      const d = Math.hypot(me.x, me.z); if (d > R) { me.x *= R / d; me.z *= R / d; }
      me.ry = Math.atan2(mx, mz); bob += dt * 12;
    }
    me.obj.position.set(me.x, Math.abs(Math.sin(bob)) * (l > 0.1 ? 0.15 : 0), me.z);
    me.obj.rotation.y = me.ry;
    const arm = me.obj.getObjectByName('arm');
    if (arm) arm.rotation.x = -Math.max(0, Math.sin(performance.now() / 60)) * 0.0;
    if (ws.readyState === 1 && (sendT += dt) > 0.05) { sendT = 0; ws.send(JSON.stringify({ t: 'move', x: me.x, z: me.z, ry: me.ry })); }

    const cd = 11;
    camera.position.set(me.x + Math.sin(yaw) * Math.cos(pitch) * cd, 1.5 + Math.sin(pitch) * cd, me.z + Math.cos(yaw) * Math.cos(pitch) * cd);
    camera.lookAt(me.x, 1.5, me.z);
  }
  const lerp = (a, b, f) => a + (b - a) * f;
  for (const o of others.values()) {
    const g = o.obj; g.position.x = lerp(g.position.x, o.tx, 0.25); g.position.z = lerp(g.position.z, o.tz, 0.25);
    let dr = o.tr - g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); g.rotation.y += dr * 0.25;
  }
  const now = performance.now() / 1000;
  for (const o of mons.values()) {
    const g = o.obj; const dx = o.tx - g.position.x, dz = o.tz - g.position.z;
    g.position.x += dx * 0.25; g.position.z += dz * 0.25;
    if (Math.hypot(dx, dz) > 0.02) g.rotation.y = Math.atan2(dx, dz);
    g.getObjectByName('body').scale.y = 0.75 + Math.sin(now * 6 + g.id) * 0.1;
    g.position.y = Math.abs(Math.sin(now * 4)) * 0.3;
  }
  for (const o of fireObj.values()) { const f = o.getObjectByName('flame'); f.scale.y = 1 + Math.sin(now * 12) * 0.2; f.scale.x = f.scale.z = 1 + Math.cos(now * 9) * 0.1; }
  renderer.render(scene, camera);
}
