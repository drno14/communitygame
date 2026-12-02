// Community-Survival – Server (Express + WebSocket)
const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');

const app = express();
app.use('/three-addons', express.static(path.join(__dirname, 'node_modules/three/examples/jsm')));
app.use('/three', express.static(path.join(__dirname, 'node_modules/three/build')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_, res) => res.send('ok'));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

let R = 145;                // Weltradius (kommt aus terrain.mjs)
let T = null;               // Gelände-Funktionen
const DAY_LEN = 240;        // Sekunden pro Tag
const MAX_PLAYERS = 40;
const FIRE_R = 9;           // Schutzradius Lagerfeuer
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- Welt ----------
let nextId = 1;
const resources = [];
function spawnRes(type, n, minDist) {
  for (let i = 0; i < n; i++) {
    for (let tries = 0; tries < 40; tries++) {
      const a = rnd(0, Math.PI * 2), d = Math.sqrt(rnd(minDist * minDist, 120 * 120));
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (T.height(x, z) < 0.9) continue; // nicht im Wasser
      resources.push({ id: nextId++, type, x, z, hp: type === 'bush' ? 1 : 3, dead: 0 });
      break;
    }
  }
}

const players = new Map();   // ws -> player
const monsters = [];
const fires = [];
let time = DAY_LEN * 0.25;   // Start am Morgen
let nights = 0;
let wasNight = false;
const isNight = () => { const p = (time % DAY_LEN) / DAY_LEN; return p > 0.55 && p < 0.92; };

const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#22b8cf', '#f783ac'];
const clean = s => String(s || '').replace(/[<>]/g, '').trim().slice(0, 14);

function newPlayer(name, color) {
  return {
    id: nextId++, name: clean(name) || 'Spieler', color: COLORS.includes(color) ? color : COLORS[0],
    x: rnd(-3, 3), z: rnd(-3, 3), ry: 0, hp: 10, hunger: 10, hungerT: 0, hitT: 0, atk: 0, inv0: 0,
    inv: { wood: 0, stone: 0, berry: 0 }, score: 0,
  };
}
function respawn(p) {
  p.x = rnd(-3, 3); p.z = rnd(-3, 3); p.hp = 10; p.hunger = 10;
}
function send(ws, o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }
function broadcast(o) { const s = JSON.stringify(o); for (const ws of players.keys()) if (ws.readyState === 1) ws.send(s); }
const nearFire = (x, z) => fires.some(f => Math.hypot(f.x - x, f.z - z) < FIRE_R);

wss.on('connection', ws => {
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    let p = players.get(ws);
    if (m.t === 'join') {
      if (p) return;
      if (players.size >= MAX_PLAYERS) return send(ws, { t: 'full' });
      p = newPlayer(m.name, m.color);
      players.set(ws, p);
      send(ws, { t: 'welcome', id: p.id, R, DAY_LEN, FIRE_R, res: resources.map(r => ({ id: r.id, type: r.type, x: r.x, z: r.z })) });
      broadcast({ t: 'msg', text: `${p.name} ist dabei! 👋` });
      return;
    }
    if (!p) return;
    if (m.t === 'move') {
      const x = +m.x, z = +m.z, ry = +m.ry;
      if (!isFinite(x) || !isFinite(z)) return;
      const d = Math.hypot(x, z);
      const k = d > R ? R / d : 1;
      p.x = x * k; p.z = z * k; p.ry = isFinite(ry) ? ry : 0;
    } else if (m.t === 'hit') {
      if (p.atk > 0) return;
      p.atk = 0.4;
      // Ziel: Monster zuerst, dann Ressource
      let best = null, bd = 3.4;
      for (const mo of monsters) { const d = Math.hypot(mo.x - p.x, mo.z - p.z); if (d < bd) { bd = d; best = { mo }; } }
      if (!best) for (const r of resources) {
        if (r.dead) continue;
        const d = Math.hypot(r.x - p.x, r.z - p.z);
        if (d < bd) { bd = d; best = { r }; }
      }
      if (!best) return;
      if (best.mo) {
        best.mo.hp--; best.mo.kb = 0.4;
        const dx = best.mo.x - p.x, dz = best.mo.z - p.z, l = Math.hypot(dx, dz) || 1;
        best.mo.vx = dx / l * 14; best.mo.vz = dz / l * 14;
        if (best.mo.hp <= 0) { monsters.splice(monsters.indexOf(best.mo), 1); p.score++; p.inv.berry += 0; send(ws, { t: 'msg', text: 'Schleim besiegt! ✨' }); }
      } else {
        const r = best.r; r.hp--;
        if (r.type === 'tree') p.inv.wood++;
        else if (r.type === 'rock') p.inv.stone++;
        else p.inv.berry += 2;
        if (r.hp <= 0) { r.dead = 40; }
      }
    } else if (m.t === 'eat') {
      if (p.inv.berry > 0 && p.hunger < 10) { p.inv.berry--; p.hunger = Math.min(10, p.hunger + 3); }
    } else if (m.t === 'build') {
      if (p.inv.wood >= 5 && p.inv.stone >= 2 && fires.length < 30) {
        p.inv.wood -= 5; p.inv.stone -= 2;
        fires.push({ id: nextId++, x: p.x + Math.sin(p.ry) * 2, z: p.z + Math.cos(p.ry) * 2 });
        broadcast({ t: 'msg', text: `${p.name} hat ein Lagerfeuer gebaut! 🔥` });
      } else send(ws, { t: 'msg', text: 'Du brauchst 5 Holz und 2 Steine 🪵🪨' });
    } else if (m.t === 'chat') {
      const text = String(m.text || '').replace(/[<>]/g, '').slice(0, 60);
      if (text) broadcast({ t: 'chat', id: p.id, name: p.name, text });
    }
  });
  ws.on('close', () => {
    const p = players.get(ws);
    if (p) { players.delete(ws); broadcast({ t: 'msg', text: `${p.name} ist gegangen.` }); }
  });
});

// ---------- Spielschleife ----------
const DT = 0.05;
setInterval(() => {
  time += DT;
  const night = isNight();
  if (wasNight && !night) { nights++; broadcast({ t: 'msg', text: `🌅 Die Nacht ist vorbei! Gemeinsam überlebt: ${nights}` }); }
  if (!wasNight && night) broadcast({ t: 'msg', text: '🌙 Es wird dunkel – geht zu einem Lagerfeuer!' });
  wasNight = night;

  for (const r of resources) if (r.dead > 0) { r.dead -= DT; if (r.dead <= 0) { r.dead = 0; r.hp = r.type === 'bush' ? 1 : 3; } }

  // Monster erscheinen nachts
  const pl = [...players.values()];
  if (night && pl.length) {
    const cap = Math.min(30, 3 + pl.length * 2);
    if (monsters.length < cap && Math.random() < 0.25) {
      const t = pl[Math.floor(Math.random() * pl.length)];
      const a = rnd(0, Math.PI * 2), d = rnd(28, 40);
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
      if (Math.hypot(x, z) < R - 10 && T.height(x, z) > 0.4 && !nearFire(x, z)) monsters.push({ id: nextId++, x, z, hp: 2, vx: 0, vz: 0, kb: 0, cd: 0 });
    }
  } else if (!night) {
    // Morgens lösen sich Schleime auf
    if (monsters.length && Math.random() < 0.3) monsters.splice(Math.floor(Math.random() * monsters.length), 1);
  }

  // Monster-Bewegung: langsam & niedlich, nur 1 Herz Schaden mit Pause
  for (const mo of monsters) {
    mo.cd = Math.max(0, mo.cd - DT);
    if (mo.kb > 0) { mo.kb -= DT; mo.x += mo.vx * DT; mo.z += mo.vz * DT; continue; }
    let t = null, td = 1e9;
    for (const p of pl) { const d = Math.hypot(p.x - mo.x, p.z - mo.z); if (d < td) { td = d; t = p; } }
    if (!t) continue;
    let dx = t.x - mo.x, dz = t.z - mo.z;
    // vom Feuer weglaufen
    for (const f of fires) {
      const fd = Math.hypot(mo.x - f.x, mo.z - f.z);
      if (fd < FIRE_R) { dx = mo.x - f.x; dz = mo.z - f.z; }
    }
    const l = Math.hypot(dx, dz) || 1;
    const sp = td < 30 ? 2.6 : 0;
    mo.x += dx / l * sp * DT; mo.z += dz / l * sp * DT;
    if (td < 1.6 && mo.cd === 0 && t.inv0 === 0 && !nearFire(t.x, t.z)) {
      // 1 Herz Schaden, dann 2 Sekunden Schutz; der Schleim hüpft zurück
      t.hp -= 1; t.inv0 = 2; mo.cd = 3;
      mo.kb = 0.35; mo.vx = -dx / l * 12; mo.vz = -dz / l * 12;
    }
  }

  for (const p of pl) {
    p.atk = Math.max(0, p.atk - DT);
    p.inv0 = Math.max(0, p.inv0 - DT);
    p.hungerT += DT;
    if (p.hungerT > 14) { p.hungerT = 0; if (p.hunger > 0) p.hunger--; else p.hp -= 1; }
    // Heilung am Feuer
    if (nearFire(p.x, p.z) && p.hp < 10 && p.hunger > 0) { p.hitT += DT; if (p.hitT > 2) { p.hitT = 0; p.hp++; } }
    if (p.hp <= 0) {
      respawn(p);
      for (const [ws, q] of players) if (q === p) send(ws, { t: 'respawn', x: p.x, z: p.z });
    }
  }
}, DT * 1000);

// Schnappschüsse 10x pro Sekunde
setInterval(() => {
  if (!players.size) return;
  const base = {
    t: 's', time, nights,
    p: [...players.values()].map(p => ({ id: p.id, n: p.name, c: p.color, x: +p.x.toFixed(2), z: +p.z.toFixed(2), r: +p.ry.toFixed(2), a: p.atk > 0 ? 1 : 0 })),
    m: monsters.map(m => ({ id: m.id, x: +m.x.toFixed(2), z: +m.z.toFixed(2) })),
    f: fires,
    d: resources.filter(r => r.dead).map(r => r.id),
  };
  for (const [ws, p] of players) {
    if (ws.readyState === 1) ws.send(JSON.stringify({ ...base, me: { hp: p.hp, hunger: p.hunger, inv: p.inv, score: p.score } }));
  }
}, 100);

// Tote Verbindungen aufräumen
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
}, 30000);

const PORT = process.env.PORT || 3000;
import('./public/terrain.mjs').then(mod => {
  T = mod; R = mod.R;
  spawnRes('tree', 280, 10);
  spawnRes('rock', 100, 12);
  spawnRes('bush', 100, 6);
  server.listen(PORT, () => console.log(`Community-Survival läuft auf Port ${PORT}`));
});
