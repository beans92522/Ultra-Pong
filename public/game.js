// Shared game logic. Used by the Node server (online play) and by the
// browser (bot mode runs fully on the player's device, zero server load).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PongGame = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 800, H = 500;
  const PADDLE_W = 12, PADDLE_H = 90, INSET = 20, PADDLE_SPEED = 960;
  const BALL_R = 8, BALL_START = 390, BALL_MAX = 960, GROWTH = 1.05;
  const WIN_SCORE = 7, TICK = 1 / 60;
  const WAITING = 0, COUNT = 1, PLAY = 2, OVER = 3;

  const LEFT_FACE = INSET + PADDLE_W;
  const RIGHT_FACE = W - INSET - PADDLE_W;
  const MAX_STEP = PADDLE_SPEED * TICK;

  // Center bumper dimensions for modifier 8 (big arena wall)
  const BUMPER_W = 34, BUMPER_H = 240;
  const BUMPER_L = W / 2 - BUMPER_W / 2;
  const BUMPER_R = W / 2 + BUMPER_W / 2;
  const BUMPER_T = H / 2 - BUMPER_H / 2;
  const BUMPER_B = H / 2 + BUMPER_H / 2;

  const MODIFIERS = [
    { id: 0, name: 'TURBO BALL',   tag: 'Blistering serve & high cap' },
    { id: 1, name: 'SHRINKER',     tag: 'Huge start, shrinks fast per hit' },
    { id: 2, name: 'MEGA BALL',    tag: 'Massive wrecking ball' },
    { id: 3, name: 'PINPOINT',     tag: 'Razor-thin ball' },
    { id: 4, name: 'TALL PADDLES', tag: 'Towering paddles' },
    { id: 5, name: 'STUBBY',       tag: 'Tiny paddles' },
    { id: 6, name: 'RICOCHET',     tag: 'Wild speed bursts & wall flips' },
    { id: 7, name: 'CURVEBALL',    tag: 'Heavy mid-air bend' },
    { id: 8, name: 'BUMPER',       tag: 'Massive center wall & boost' },
    { id: 9, name: 'HYPER RAMP',   tag: 'Extreme speed gain per hit' },
  ];

  function pickModifier(excludeId) {
    let next = (Math.random() * MODIFIERS.length) | 0;
    if (next === excludeId) next = (next + 1 + ((Math.random() * (MODIFIERS.length - 1)) | 0)) % MODIFIERS.length;
    return next;
  }

  function getBallRadius(modId) {
    if (modId === 2) return 24;
    if (modId === 3) return 3.5;
    return BALL_R;
  }

  function getPaddleHeightFromMod(modId, hits) {
    if (modId === 1) {
      return Math.max(28, 175 - (hits || 0) * 22);
    }
    if (modId === 4) return 170;
    if (modId === 5) return 38;
    return PADDLE_H;
  }

  function getPaddleHeight(g, side) {
    return getPaddleHeightFromMod(g.mod, g.hits ? g.hits[side] : 0);
  }

  function create() {
    return {
      bx: W / 2, by: H / 2, vx: 0, vy: 0,
      p: [H / 2, H / 2],
      t: [H / 2, H / 2],
      s: [0, 0],
      hits: [0, 0],
      mod: 0,
      rollSeq: 0,
      curveDir: 1,
      status: WAITING, cd: 0, winner: -1, dir: 1,
    };
  }

  function applyRoundModifier(g, modId) {
    g.mod = modId;
    g.rollSeq = (g.rollSeq + 1) & 255;
    g.hits[0] = 0;
    g.hits[1] = 0;
    g.curveDir = Math.random() < 0.5 ? 1 : -1;
  }

  function serve(g, dir, modId) {
    applyRoundModifier(g, modId);
    g.bx = W / 2; g.by = H / 2; g.vx = 0; g.vy = 0;
    g.dir = dir; g.status = COUNT; g.cd = 1.35;
  }

  function start(g) {
    g.s[0] = g.s[1] = 0;
    g.p[0] = g.p[1] = g.t[0] = g.t[1] = H / 2;
    g.winner = -1;
    g.rollSeq = 0;
    const firstMod = (Math.random() * MODIFIERS.length) | 0;
    serve(g, Math.random() < 0.5 ? 1 : -1, firstMod);
  }

  function step(g) {
    for (let i = 0; i < 2; i++) {
      const half = getPaddleHeight(g, i) * 0.5;
      let target = g.t[i];
      if (target < half) target = half;
      else if (target > H - half) target = H - half;
      const d = target - g.p[i];
      g.p[i] += d > MAX_STEP ? MAX_STEP : d < -MAX_STEP ? -MAX_STEP : d;
    }

    if (g.status === COUNT) {
      g.cd -= TICK;
      if (g.cd <= 0) {
        const a = Math.random() * 0.7 - 0.35;
        let speed = BALL_START;
        if (g.mod === 0) speed = 780;
        else if (g.mod === 6) speed = 470;
        g.vx = Math.cos(a) * speed * g.dir;
        g.vy = Math.sin(a) * speed;
        g.status = PLAY;
      }
      return;
    }
    if (g.status !== PLAY) return;

    const r = getBallRadius(g.mod);

    if (g.mod === 7) {
      g.vy += g.curveDir * 460 * TICK;
    }

    g.bx += g.vx * TICK;
    g.by += g.vy * TICK;

    if (g.by < r) {
      g.by = r;
      g.vy = Math.abs(g.vy);
      if (g.mod === 7) g.curveDir = 1;
      if (g.mod === 6) {
        const sp = Math.min(1350, Math.hypot(g.vx, g.vy) * 1.18);
        const ang = Math.atan2(g.vy, g.vx) + (Math.random() * 0.36 - 0.08);
        g.vx = Math.cos(ang) * sp;
        g.vy = Math.max(140, Math.sin(ang) * sp);
      }
    } else if (g.by > H - r) {
      g.by = H - r;
      g.vy = -Math.abs(g.vy);
      if (g.mod === 7) g.curveDir = -1;
      if (g.mod === 6) {
        const sp = Math.min(1350, Math.hypot(g.vx, g.vy) * 1.18);
        const ang = Math.atan2(g.vy, g.vx) + (Math.random() * 0.36 - 0.28);
        g.vx = Math.cos(ang) * sp;
        g.vy = Math.min(-140, Math.sin(ang) * sp);
      }
    }

    // Modifier 8: Large center bumper deflection + speed kick
    if (g.mod === 8 && g.bx + r > BUMPER_L && g.bx - r < BUMPER_R && g.by + r > BUMPER_T && g.by - r < BUMPER_B) {
      const overlapL = (g.bx + r) - BUMPER_L;
      const overlapR = BUMPER_R - (g.bx - r);
      const overlapT = (g.by + r) - BUMPER_T;
      const overlapB = BUMPER_B - (g.by - r);
      const minX = overlapL < overlapR ? overlapL : overlapR;
      const minY = overlapT < overlapB ? overlapT : overlapB;
      if (minX < minY) {
        if (overlapL < overlapR) { g.bx = BUMPER_L - r; g.vx = -Math.abs(g.vx); }
        else { g.bx = BUMPER_R + r; g.vx = Math.abs(g.vx); }
      } else {
        if (overlapT < overlapB) { g.by = BUMPER_T - r; g.vy = -Math.abs(g.vy); }
        else { g.by = BUMPER_B + r; g.vy = Math.abs(g.vy); }
      }
      const boost = Math.min(1350, Math.hypot(g.vx, g.vy) * 1.15);
      const ang = Math.atan2(g.vy, g.vx);
      g.vx = Math.cos(ang) * boost;
      g.vy = Math.sin(ang) * boost;
    }

    // Paddle collisions using current round heights
    const half0 = getPaddleHeight(g, 0) * 0.5;
    const half1 = getPaddleHeight(g, 1) * 0.5;

    if (g.vx < 0 && g.bx - r <= LEFT_FACE && g.bx + r >= INSET) {
      const off = (g.by - g.p[0]) / half0;
      if (off >= -1.15 && off <= 1.15) {
        g.hits[0] = (g.hits[0] + 1) & 255;
        bounce(g, off, 1, LEFT_FACE + r);
      }
    } else if (g.vx > 0 && g.bx + r >= RIGHT_FACE && g.bx - r <= W - INSET) {
      const off = (g.by - g.p[1]) / half1;
      if (off >= -1.15 && off <= 1.15) {
        g.hits[1] = (g.hits[1] + 1) & 255;
        bounce(g, off, -1, RIGHT_FACE - r);
      }
    }

    let scorer = -1;
    if (g.bx < -r) scorer = 1;
    else if (g.bx > W + r) scorer = 0;

    if (scorer >= 0) {
      if (++g.s[scorer] >= WIN_SCORE) {
        g.status = OVER;
        g.winner = scorer;
        g.vx = g.vy = 0;
      } else {
        const nextMod = pickModifier(g.mod);
        serve(g, scorer === 0 ? -1 : 1, nextMod);
      }
    }
  }

  function bounce(g, off, dirX, x) {
    let mult = GROWTH;
    let cap = BALL_MAX;
    if (g.mod === 9) { mult = 1.24; cap = 1400; }
    else if (g.mod === 0) { mult = 1.05; cap = 1450; }
    else if (g.mod === 6) { mult = 1.12; cap = 1350; }

    let sp = Math.hypot(g.vx, g.vy) * mult;
    if (sp > cap) sp = cap;
    const clampedOff = off < -1 ? -1 : off > 1 ? 1 : off;
    const ang = clampedOff * (Math.PI / 3);
    g.vx = Math.cos(ang) * sp * dirX;
    g.vy = Math.sin(ang) * sp;
    g.bx = x;
    if (g.mod === 7) g.curveDir = -g.curveDir;
  }

  // ---------- Bot ----------
  const BOTS = {
    easy:   { speed: 260, react: 0.28, err: 52 },
    medium: { speed: 440, react: 0.14, err: 24 },
    hard:   { speed: 650, react: 0.06, err: 10 },
  };

  function createBot(level) {
    return { c: BOTS[level] || BOTS.medium, timer: 0, aim: H / 2, y: H / 2, off: 0, wasToward: false };
  }

  function predict(g, faceX) {
    if (g.vx === 0) return g.by;
    const t = (faceX - g.bx) / g.vx;
    if (t < 0) return g.by;
    const r = getBallRadius(g.mod);
    const span = H - 2 * r;
    let y = (g.by + g.vy * t - r) % (2 * span);
    if (y < 0) y += 2 * span;
    if (y > span) y = 2 * span - y;
    return y + r;
  }

  function botUpdate(bot, g, side, dt) {
    const toward = g.status === PLAY && (side === 1 ? g.vx > 0 : g.vx < 0);
    if (toward && !bot.wasToward) bot.off = (Math.random() * 2 - 1) * bot.c.err;
    bot.wasToward = toward;

    bot.timer -= dt;
    if (bot.timer <= 0) {
      bot.timer = bot.c.react;
      bot.aim = toward
        ? predict(g, side === 1 ? RIGHT_FACE - BALL_R : LEFT_FACE + BALL_R) + bot.off
        : H / 2;
    }
    const d = bot.aim - bot.y, m = bot.c.speed * dt;
    bot.y += d > m ? m : d < -m ? -m : d;
    g.t[side] = bot.y;
  }

  return {
    W, H, PADDLE_W, PADDLE_H, INSET, BALL_R, TICK,
    BUMPER_W, BUMPER_H, MODIFIERS,
    WAITING, COUNT, PLAY, OVER,
    create, start, step, getBallRadius, getPaddleHeight, getPaddleHeightFromMod, createBot, botUpdate,
  };
});
```[cite: 2]

---

### `server.js`

```javascript
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const Game = require('./public/game.js');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const LOCAL_STORE_FILE = path.join(DATA_DIR, 'store.json');

const GH_TOKEN = process.env.GITHUB_TOKEN || '';
const GH_REPO = process.env.GITHUB_REPO || '';
const GH_BRANCH = process.env.GITHUB_BRANCH || 'main';
const GH_PATH = 'data/store.json';

// ---------- In-Memory Static File Cache ----------
const CACHE = new Map();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function preload(relPath) {
  const full = path.join(PUBLIC, relPath);
  if (fs.existsSync(full)) {
    CACHE.set('/' + relPath, {
      data: fs.readFileSync(full),
      type: MIME[path.extname(relPath)] || 'application/octet-stream',
    });
  }
}
preload('index.html');
preload('game.js');

// ---------- Persistent Store (GitHub + Local Fallback) ----------
let store = { leaderboard: {}, players: {} };
let ghFileSha = null;
let storeDirty = false;
let isSyncing = false;

function normalizeStore(raw) {
  const out = { leaderboard: {}, players: {} };
  if (raw && typeof raw === 'object') {
    if (raw.leaderboard && typeof raw.leaderboard === 'object') {
      for (const [k, v] of Object.entries(raw.leaderboard)) {
        const tag = String(k).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        if (tag.length === 5 && typeof v === 'number' && Number.isFinite(v) && v > 0) {
          out.leaderboard[tag] = Math.floor(v);
        }
      }
    }
    if (raw.players && typeof raw.players === 'object') {
      let count = 0;
      for (const [pid, pdata] of Object.entries(raw.players)) {
        if (count++ >= 500) break;
        const cleanId = String(pid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
        if (!cleanId || !pdata || typeof pdata !== 'object') continue;
        const rawPts = pdata.points !== undefined ? pdata.points : pdata.coins;
        const rawCharges = pdata.doubleCharges !== undefined ? pdata.doubleCharges : pdata.shrinkCharges;
        out.players[cleanId] = {
          points: Math.max(0, Math.min(999999, Math.floor(Number(rawPts) || 0))),
          doubleCharges: Math.max(0, Math.min(999, Math.floor(Number(rawCharges) || 0))),
        };
      }
    }
  }
  return out;
}

function writeLocalStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(store));
  } catch (_) {}
}

async function loadRemoteStore() {
  try {
    if (fs.existsSync(LOCAL_STORE_FILE)) {
      store = normalizeStore(JSON.parse(fs.readFileSync(LOCAL_STORE_FILE, 'utf8')));
    }
  } catch (_) {}

  if (!GH_TOKEN || !GH_REPO || typeof fetch !== 'function') return;

  try {
    const url = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + GH_PATH + '?ref=' + encodeURIComponent(GH_BRANCH);
    const res = await fetch(url, {
      headers: {
        Authorization: 'Bearer ' + GH_TOKEN,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'pong-render-app',
      },
    });
    if (res.ok) {
      const json = await res.json();
      ghFileSha = json.sha || null;
      if (json.content) {
        const decoded = Buffer.from(json.content, 'base64').toString('utf8');
        store = normalizeStore(JSON.parse(decoded));
        writeLocalStore();
      }
    }
  } catch (err) {
    console.warn('GitHub store load skipped:', err.message);
  }
}

async function flushStoreToGitHub() {
  if (!storeDirty || isSyncing) return;
  writeLocalStore();

  if (!GH_TOKEN || !GH_REPO || typeof fetch !== 'function') {
    storeDirty = false;
    return;
  }

  isSyncing = true;
  storeDirty = false;
  try {
    const contentB64 = Buffer.from(JSON.stringify(store, null, 2)).toString('base64');
    const url = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + GH_PATH;

    if (!ghFileSha) {
      const getRes = await fetch(url + '?ref=' + encodeURIComponent(GH_BRANCH), {
        headers: {
          Authorization: 'Bearer ' + GH_TOKEN,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'pong-render-app',
        },
      });
      if (getRes.ok) {
        const gJson = await getRes.json();
        ghFileSha = gJson.sha || null;
      }
    }

    const body = {
      message: 'Update pong leaderboard & player store',
      content: contentB64,
      branch: GH_BRANCH,
    };
    if (ghFileSha) body.sha = ghFileSha;

    const putRes = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + GH_TOKEN,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'pong-render-app',
      },
      body: JSON.stringify(body),
    });

    if (putRes.ok) {
      const pJson = await putRes.json();
      if (pJson.content && pJson.content.sha) ghFileSha = pJson.content.sha;
    } else if (putRes.status === 409) {
      ghFileSha = null;
      storeDirty = true;
    }
  } catch (err) {
    console.warn('GitHub store sync failed, will retry:', err.message);
    storeDirty = true;
  } finally {
    isSyncing = false;
  }
}

setInterval(flushStoreToGitHub, 5000);

function getPlayer(rawId) {
  const pid = String(rawId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (!pid) return null;
  if (!store.players[pid]) {
    store.players[pid] = { points: 0, doubleCharges: 0 };
    storeDirty = true;
  }
  return store.players[pid];
}

function getTopLeaderboard() {
  return Object.entries(store.leaderboard)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, wins]) => ({ name, wins }));
}

function recordWin(rawName) {
  const name = String(rawName || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (name.length !== 5) return null;
  store.leaderboard[name] = (store.leaderboard[name] || 0) + 1;

  const entries = Object.entries(store.leaderboard);
  if (entries.length > 100) {
    entries.sort((a, b) => b[1] - a[1]);
    store.leaderboard = Object.fromEntries(entries.slice(0, 100));
  }
  storeDirty = true;
  return getTopLeaderboard();
}

function readJsonBody(req, maxBytes, cb) {
  let body = '';
  let aborted = false;
  req.on('data', (chunk) => {
    if (aborted) return;
    body += chunk;
    if (body.length > maxBytes) {
      aborted = true;
      req.destroy();
    }
  });
  req.on('end', () => {
    if (aborted) return;
    try {
      cb(null, JSON.parse(body || '{}'));
    } catch (e) {
      cb(e);
    }
  });
}

const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];

  if (urlPath === '/api/leaderboard' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(getTopLeaderboard()));
  }

  if (urlPath === '/api/win' && req.method === 'POST') {
    return readJsonBody(req, 256, (err, data) => {
      if (err) { res.writeHead(400); return res.end(); }
      const top = recordWin(data.name);
      if (!top) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Name must be 5 letters/numbers' }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(top));
    });
  }

  if (urlPath === '/api/player' && req.method === 'GET') {
    const params = new URL(req.url, 'http://localhost').searchParams;
    const p = getPlayer(params.get('id'));
    if (!p) { res.writeHead(400); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(p));
  }

  if (urlPath === '/api/match-reward' && req.method === 'POST') {
    return readJsonBody(req, 512, (err, data) => {
      if (err) { res.writeHead(400); return res.end(); }
      const p = getPlayer(data.playerId);
      if (!p) { res.writeHead(400); return res.end(); }
      const delta = data.won ? 10 : 5;
      p.points = Math.min(999999, p.points + delta);
      storeDirty = true;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ points: p.points, doubleCharges: p.doubleCharges, earned: delta }));
    });
  }

  if (urlPath === '/api/shop/buy-double' && req.method === 'POST') {
    return readJsonBody(req, 512, (err, data) => {
      if (err) { res.writeHead(400); return res.end(); }
      const p = getPlayer(data.playerId);
      if (!p) { res.writeHead(400); return res.end(); }
      if (p.points < 10) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Not enough Pong Points (need 10)' }));
      }
      p.points -= 10;
      p.doubleCharges = Math.min(999, p.doubleCharges + 1);
      storeDirty = true;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ points: p.points, doubleCharges: p.doubleCharges }));
    });
  }

  if (urlPath === '/api/use-double' && req.method === 'POST') {
    return readJsonBody(req, 512, (err, data) => {
      if (err) { res.writeHead(400); return res.end(); }
      const p = getPlayer(data.playerId);
      if (!p) { res.writeHead(400); return res.end(); }
      if (p.doubleCharges <= 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'No Double Paddle power-ups in inventory' }));
      }
      p.doubleCharges -= 1;
      storeDirty = true;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ points: p.points, doubleCharges: p.doubleCharges }));
    });
  }

  const key = urlPath === '/' ? '/index.html' : urlPath;
  const cached = CACHE.get(key);
  if (cached) {
    res.writeHead(200, {
      'Content-Type': cached.type,
      'Cache-Control': key === '/index.html' ? 'no-cache' : 'public, max-age=3600',
    });
    return res.end(cached.data);
  }

  res.writeHead(404);
  res.end('Not found');
});

const rooms = new Map();
let waiting = null;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function makeCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += CHARS[(Math.random() * CHARS.length) | 0];
  } while (rooms.has(code));
  return code;
}

function sendJSON(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function newRoom(isQuick) {
  const buf = Buffer.allocUnsafe(18);
  buf[0] = 1;
  const room = {
    code: makeCode(),
    quick: isQuick,
    players: [null, null],
    g: Game.create(),
    rematch: [false, false],
    buf,
    lastSig: '',
  };
  rooms.set(room.code, room);
  return room;
}

function startMatch(room) {
  Game.start(room.g);
  room.rematch[0] = room.rematch[1] = false;
  room.lastSig = '';
  sendJSON(room.players[0], { t: 'start', side: 0, mod: room.g.mod, rollSeq: room.g.rollSeq });
  sendJSON(room.players[1], { t: 'start', side: 1, mod: room.g.mod, rollSeq: room.g.rollSeq });
}

function leaveRoom(ws) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  const idx = room.players.indexOf(ws);
  if (idx >= 0) room.players[idx] = null;
  if (waiting === room) waiting = null;
  const other = room.players[0] || room.players[1];
  if (other) {
    sendJSON(other, { t: 'left' });
    other.room = null;
  }
  rooms.delete(room.code);
}

function joinRoom(ws, room) {
  const slot = room.players[0] ? 1 : 0;
  room.players[slot] = ws;
  ws.room = room;
  ws.side = slot;
  if (room.players[0] && room.players[1]) {
    if (waiting === room) waiting = null;
    startMatch(room);
  } else {
    sendJSON(ws, { t: 'wait', code: room.code, quick: room.quick });
  }
}

setInterval(() => {
  if (rooms.size === 0) return;
  for (const room of rooms.values()) {
    const p0 = room.players[0], p1 = room.players[1];
    if (!p0 || !p1) continue;

    const g = room.g;
    Game.step(g);

    const b = room.buf;
    const cdOrWin = g.status === Game.OVER ? g.winner : Math.ceil(Math.max(0, g.cd));
    const bx10 = (g.bx * 10) | 0;
    const by10 = (g.by * 10) | 0;
    const p010 = (g.p[0] * 10) | 0;
    const p110 = (g.p[1] * 10) | 0;

    // Skip duplicate snapshots during static OVER state
    const sig = `${g.status}|${g.s[0]}|${g.s[1]}|${cdOrWin}|${g.mod}|${g.rollSeq}|${g.hits[0]}|${g.hits[1]}|${bx10}|${by10}|${p010}|${p110}`;
    if (sig === room.lastSig) continue;
    room.lastSig = sig;

    b[1] = g.status;
    b[2] = g.s[0];
    b[3] = g.s[1];
    b.writeInt8(cdOrWin, 4);
    b[5] = g.mod & 255;
    b[6] = g.hits[0] & 255;
    b[7] = g.hits[1] & 255;
    b.writeInt16LE(bx10, 8);
    b.writeInt16LE(by10, 10);
    b.writeInt16LE(p010, 12);
    b.writeInt16LE(p110, 14);
    b[16] = g.rollSeq & 255;
    b[17] = 0;

    if (p0.readyState === 1) p0.send(b);
    if (p1.readyState === 1) p1.send(b);
  }
}, 1000 / 60);

const wss = new WebSocketServer({ server, maxPayload: 64, perMessageDeflate: false });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw, isBinary) => {
    if (isBinary) {
      if (raw.length === 3 && raw[0] === 2 && ws.room) {
        ws.room.g.t[ws.side] = raw.readUInt16LE(1) / 10;
      }
      return;
    }

    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.t === 'quick') {
      leaveRoom(ws);
      if (waiting && waiting.players[0] && waiting.players[0].readyState === 1) {
        joinRoom(ws, waiting);
      } else {
        waiting = newRoom(true);
        joinRoom(ws, waiting);
      }
    } else if (msg.t === 'create') {
      leaveRoom(ws);
      joinRoom(ws, newRoom(false));
    } else if (msg.t === 'join') {
      leaveRoom(ws);
      const code = String(msg.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room || (room.players[0] && room.players[1]) || room.quick) {
        sendJSON(ws, { t: 'error', msg: 'Room not found or already full.' });
      } else {
        joinRoom(ws, room);
      }
    } else if (msg.t === 'rematch') {
      const room = ws.room;
      if (room && room.g.status === Game.OVER && room.players[0] && room.players[1]) {
        room.rematch[ws.side] = true;
        if (room.rematch[0] && room.rematch[1]) startMatch(room);
        else sendJSON(room.players[1 - ws.side], { t: 'rematch_asked' });
      }
    } else if (msg.t === 'leave') {
      leaveRoom(ws);
    }
  });

  ws.on('close', () => leaveRoom(ws));
});

setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 25000);

loadRemoteStore().finally(() => {
  server.listen(PORT, () => console.log('Pong server listening on ' + PORT));
});
```[cite: 5]

---

### `index.html`

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0f3b3a">
<title>Pong Online</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Rubik:wght@500;700;900&display=swap" rel="stylesheet">
<script src="/game.js"></script>
<style>
  :root {
    --table: #0f3b3a;
    --line: #e9f2ec;
    --ball: #ff9f1c;
    --you: #ffd23f;
    --them: #ff6b6b;
    --ink: #f4fbf6;
    --panel: #14504d;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; height: 100%; overflow: hidden;
    background: var(--table); color: var(--ink);
    font-family: 'Rubik', system-ui, sans-serif;
    overscroll-behavior: none;
    -webkit-user-select: none; user-select: none;
    -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;
  }
  canvas { position: fixed; inset: 0; width: 100%; height: 100%; touch-action: none; display: block; }

  #mod-hud {
    position: fixed;
    top: calc(env(safe-area-inset-top, 0px) + 12px);
    left: 12px;
    z-index: 30;
    display: none;
    flex-direction: column;
    gap: 2px;
    padding: 7px 13px;
    background: rgba(20, 80, 77, 0.92);
    border: 2px solid var(--ball);
    border-radius: 14px;
    box-shadow: 0 3px 0 #0a2c2b;
    pointer-events: none;
  }
  #mod-name { font-weight: 900; font-size: 13px; color: var(--ball); letter-spacing: 0.6px; }
  #mod-tag { font-weight: 500; font-size: 11px; color: var(--ink); opacity: 0.9; }

  #hud {
    position: fixed; top: calc(env(safe-area-inset-top, 0px) + 10px); left: 0; right: 0;
    display: none; justify-content: center; gap: 14px; align-items: baseline;
    padding: 6px; pointer-events: none; font-weight: 900; font-size: 30px;
  }
  #hud .you { color: var(--you); }
  #hud .them { color: var(--them); }
  #hud .dash { opacity: .4; }

  #mod-banner {
    position: fixed;
    top: calc(env(safe-area-inset-top, 0px) + 64px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 25;
    display: none;
    padding: 6px 16px;
    border-radius: 999px;
    background: rgba(8, 36, 35, 0.92);
    border: 2px solid var(--you);
    color: var(--you);
    font-weight: 900;
    font-size: 14px;
    letter-spacing: 0.5px;
    pointer-events: none;
    white-space: nowrap;
  }

  #admin-box {
    position: fixed;
    top: calc(env(safe-area-inset-top, 0px) + 12px);
    right: 12px;
    z-index: 30;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }
  #admin-code {
    width: 112px;
    padding: 7px 10px;
    font: 700 13px 'Rubik', system-ui, sans-serif;
    text-transform: uppercase;
    letter-spacing: 2px;
    color: var(--ink);
    background: rgba(20, 80, 77, 0.92);
    border: 2px solid var(--panel);
    border-radius: 10px;
    outline: none;
    -webkit-user-select: text; user-select: text;
  }
  #admin-code:focus { border-color: var(--you); }
  #admin-code.active { border-color: var(--ball); color: var(--you); }
  #admin-status { font-size: 11px; font-weight: 700; letter-spacing: 1px; color: var(--ball); min-height: 14px; }

  #hack-btn {
    position: fixed;
    bottom: calc(env(safe-area-inset-bottom, 0px) + 18px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 25;
    display: none;
    width: auto;
    margin: 0;
    padding: 10px 20px;
    font-size: 14px;
    border-radius: 999px;
    background: var(--ball);
    color: var(--table);
    box-shadow: 0 4px 0 #b36b09;
  }
  #hack-menu { z-index: 40; }
  .hack-card {
    background: var(--panel);
    border: 2px solid var(--ball);
    border-radius: 18px;
    padding: 22px;
    width: min(360px, 100%);
    text-align: center;
  }
  .toggle-btn { background: var(--table); color: var(--them); border: 2px solid var(--them); }
  .toggle-btn.on { background: var(--you); color: var(--table); border-color: var(--you); }

  #big {
    position: fixed; inset: 0; display: none; align-items: center; justify-content: center;
    font-size: min(30vw, 200px); font-weight: 900; color: var(--ball);
    pointer-events: none; text-shadow: 0 6px 0 rgba(0,0,0,.25);
  }

  .overlay {
    position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
    padding: 20px; background: rgba(8, 36, 35, .92); z-index: 10;
  }
  .overlay.hidden { display: none; }
  .card { width: min(420px, 100%); text-align: center; max-height: 92vh; overflow-y: auto; padding-top: 24px; }
  h1 { font-size: clamp(44px, 12vw, 72px); font-weight: 900; margin: 0 0 6px; letter-spacing: -2px; line-height: 1; }
  h1 .dot { color: var(--ball); }
  h2 { font-size: 28px; font-weight: 900; margin: 0 0 12px; color: var(--ball); }
  p.sub { margin: 0 0 18px; opacity: .8; font-size: 16px; }
  button {
    display: block; width: 100%; padding: 13px; margin: 8px 0;
    font: 700 17px 'Rubik', system-ui, sans-serif; color: var(--table);
    background: var(--you); border: 0; border-radius: 14px; cursor: pointer;
    box-shadow: 0 5px 0 #b8941f; transition: transform .05s, box-shadow .05s;
  }
  button:active { transform: translateY(4px); box-shadow: 0 1px 0 #b8941f; }
  button.alt { background: var(--panel); color: var(--ink); box-shadow: 0 5px 0 #0a2c2b; }
  button.alt:active { box-shadow: 0 1px 0 #0a2c2b; }
  .join { display: flex; gap: 10px; margin-top: 10px; }
  .join input {
    flex: 1; min-width: 0; padding: 12px; font: 700 19px 'Rubik', sans-serif; text-align: center;
    text-transform: uppercase; letter-spacing: 5px; color: var(--ink);
    background: transparent; border: 2px solid var(--panel); border-radius: 14px; outline: none;
    -webkit-user-select: text; user-select: text;
  }
  .join input:focus { border-color: var(--you); }
  .join button { width: auto; margin: 0; padding: 12px 20px; }
  .code { font-size: 54px; font-weight: 900; letter-spacing: 10px; color: var(--ball); margin: 8px 0 18px; }
  .msg { min-height: 20px; color: var(--them); font-weight: 500; margin-top: 8px; font-size: 14px; }
  .hint { opacity: .75; font-size: 14px; margin: 4px 0 0; }
  .result { font-size: 44px; font-weight: 900; margin: 0 0 14px; }
</style>
</head>
<body>
<canvas id="c"></canvas>

<div id="mod-hud">
  <span id="mod-name">TURBO BALL</span>
  <span id="mod-tag">Blistering serve &amp; high cap</span>
</div>

<div id="hud"><span class="you" id="s-you">0</span><span class="dash">–</span><span class="them" id="s-them">0</span></div>
<div id="mod-banner"></div>
<div id="big"></div>

<div id="admin-box">
  <input id="admin-code" maxlength="12" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false">
  <div id="admin-status"></div>
</div>

<button id="hack-btn" type="button">Hack Menu</button>

<div class="overlay hidden" id="hack-menu">
  <div class="hack-card">
    <h2>Hack Menu</h2>
    <p class="sub" style="margin-bottom:14px;">Toggle paddle assistance during match.</p>
    <button id="autotrack-toggle" class="toggle-btn" type="button">Auto Tracking: OFF</button>
    <button class="alt" id="hack-close" type="button" style="margin-top:12px;">Close</button>
  </div>
</div>

<div class="overlay" id="menu">
  <div class="card">
    <h1>Pong<span class="dot">.</span></h1>
    <p class="sub">10 modifiers · New roll every point</p>
    <button id="quick">Find a match</button>
    <button class="alt" id="create">Host a game</button>
    <button class="alt" id="bot-open">Play vs Bot</button>
    <div class="join">
      <input id="code" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters">
      <button class="alt" id="join">Join</button>
    </div>
    <div class="msg" id="menu-msg"></div>
  </div>
</div>

<div class="overlay hidden" id="bot-menu">
  <div class="card">
    <h2>Select Bot</h2>
    <p class="sub">Runs locally on your device — zero lag.</p>
    <button class="alt" data-diff="easy">Easy Bot</button>
    <button data-diff="medium">Medium Bot</button>
    <button class="alt" data-diff="hard">Hard Bot</button>
    <button class="alt" id="bot-back" style="margin-top:16px">Back</button>
  </div>
</div>

<div class="overlay hidden" id="waiting">
  <div class="card">
    <p class="sub" id="wait-title">Waiting for an opponent…</p>
    <div id="invite">
      <div class="code" id="room-code">----</div>
      <button id="share">Share invite link</button>
      <p class="hint">Or have your friend enter the code.</p>
    </div>
    <button class="alt" id="cancel">Cancel</button>
  </div>
</div>

<div class="overlay hidden" id="end">
  <div class="card">
    <div class="result" id="result"></div>
    <button id="rematch">Play again</button>
    <button class="alt" id="menu-btn">Back to menu</button>
    <p class="hint" id="end-hint"></p>
  </div>
</div>

<script>
(() => {
  const G = window.PongGame;
  const W = G.W, H = G.H, PADDLE_W = G.PADDLE_W, INSET = G.INSET, TICK = G.TICK;
  const LEFT_FACE = INSET + PADDLE_W, RIGHT_FACE = W - INSET - PADDLE_W;
  const MAX_PADDLE_STEP = 960 * TICK;
  const COLORS = { table: '#0f3b3a', line: '#e9f2ec', ball: '#ff9f1c', you: '#ffd23f', them: '#ff6b6b' };

  const $ = (id) => document.getElementById(id);
  const canvas = $('c'), ctx = canvas.getContext('2d', { alpha: false });
  const screens = { menu: $('menu'), bot: $('bot-menu'), waiting: $('waiting'), end: $('end') };

  let ws = null, side = 0, inGame = false, mode = 'online';
  let botDiff = 'medium', botGame = null, botAI = null, botAccum = 0, lastFrame = 0;
  let lastSent = 0, lastSentY = -1, lastY = -1, targetY = H / 2, roomCode = '';
  let isAdmin = false, autoTrack = false, bannerTimer = 0, lastRollSig = '';
  let lastHudYou = -1, lastHudThem = -1, lastCdText = '';

  const state = {
    bx: W / 2, by: H / 2,
    p: [H / 2, H / 2],
    srvP: [H / 2, H / 2],
    s: [0, 0],
    hits: [0, 0],
    mod: 0,
    rollSeq: 0,
    st: G.COUNT, cd: 0, w: -1,
  };

  let dpr = 1, vw = 0, vh = 0, portrait = false, scale = 1, ox = 0, oy = 0;
  const moveBuf = new Uint8Array(3);
  const moveView = new DataView(moveBuf.buffer);
  moveBuf[0] = 2;

  function syncModifierHUD(modId, rollSeq, announce) {
    const info = G.MODIFIERS[modId] || G.MODIFIERS[0];
    $('mod-name').textContent = info.name;
    $('mod-tag').textContent = info.tag;
    const sig = `${modId}:${rollSeq}`;
    if (announce && sig !== lastRollSig) {
      lastRollSig = sig;
      const banner = $('mod-banner');
      banner.textContent = `MODIFIER: ${info.name} — ${info.tag}`;
      banner.style.display = 'block';
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { banner.style.display = 'none'; }, 2100);
    }
  }

  function syncAdminUI() {
    $('admin-code').classList.toggle('active', isAdmin);
    $('admin-status').textContent = isAdmin ? 'ADMIN' : '';
    $('hack-btn').style.display = (isAdmin && inGame) ? 'block' : 'none';
    if (!isAdmin) {
      autoTrack = false;
      updateAutoTrackBtn();
      $('hack-menu').classList.add('hidden');
    }
  }

  function updateAutoTrackBtn() {
    const btn = $('autotrack-toggle');
    btn.textContent = `Auto Tracking: ${autoTrack ? 'ON' : 'OFF'}`;
    btn.classList.toggle('on', autoTrack);
  }

  $('admin-code').addEventListener('input', () => {
    const val = $('admin-code').value.trim().toLowerCase();
    const onMainMenu = !screens.menu.classList.contains('hidden');
    if (val === 'hsdxd') { isAdmin = true; syncAdminUI(); }
    else if (val === 'fries') { isAdmin = false; syncAdminUI(); }
    else if (onMainMenu && val.length > 0 && isAdmin) { isAdmin = false; syncAdminUI(); }
  });

  $('hack-btn').onclick = () => { if (isAdmin && inGame) $('hack-menu').classList.remove('hidden'); };
  $('hack-close').onclick = () => $('hack-menu').classList.add('hidden');
  $('autotrack-toggle').onclick = () => {
    if (!isAdmin) return;
    autoTrack = !autoTrack;
    updateAutoTrackBtn();
    if (autoTrack) lastY = -1;
  };

  function show(name) {
    for (const k in screens) screens[k].classList.toggle('hidden', k !== name);
    const playing = name === null;
    $('hud').style.display = playing ? 'flex' : 'none';
    $('mod-hud').style.display = playing ? 'flex' : 'none';
    if (!playing) {
      $('big').style.display = 'none';
      $('mod-banner').style.display = 'none';
      $('hack-btn').style.display = 'none';
      $('hack-menu').classList.add('hidden');
    }
  }

  function showGame() {
    show(null);
    syncAdminUI();
  }

  function connect(then) {
    if (ws && ws.readyState === 1) return then();
    if (ws && ws.readyState === 0) { ws.addEventListener('open', then, { once: true }); return; }
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);
    ws.binaryType = 'arraybuffer';
    ws.addEventListener('open', then, { once: true });
    ws.addEventListener('message', onMessage);
    ws.addEventListener('close', () => {
      if (mode === 'online' && screens.menu.classList.contains('hidden')) {
        inGame = false;
        show('menu');
        $('menu-msg').textContent = 'Connection lost. Try again.';
      }
    });
    ws.addEventListener('error', () => { $('menu-msg').textContent = 'Could not reach server.'; });
  }
  function sendJSON(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

  function activePaddleHeight(idx) {
    if (mode === 'bot' && botGame) return G.getPaddleHeight(botGame, idx);
    return G.getPaddleHeightFromMod(state.mod, state.hits[idx] || 0);
  }

  function sendMove(y) {
    const half = activePaddleHeight(side) * 0.5;
    const clamped = Math.max(half, Math.min(H - half, y));
    targetY = clamped;
    if (mode === 'bot') {
      if (botGame) botGame.t[0] = clamped;
      return;
    }
    const now = performance.now();
    if (ws && ws.readyState === 1 && (Math.abs(clamped - lastSentY) >= 0.4 || now - lastSent >= 32)) {
      moveView.setUint16(1, (clamped * 10) | 0, true);
      ws.send(moveBuf);
      lastSent = now;
      lastSentY = clamped;
    }
  }

  function onMessage(ev) {
    if (ev.data instanceof ArrayBuffer) {
      if (mode !== 'online') return;
      const v = new DataView(ev.data);
      if (v.getUint8(0) !== 1) return;
      state.st = v.getUint8(1);
      state.s[0] = v.getUint8(2);
      state.s[1] = v.getUint8(3);
      const cw = v.getInt8(4);
      if (state.st === G.OVER) state.w = cw; else state.cd = cw;
      const mod = v.getUint8(5);
      state.hits[0] = v.getUint8(6);
      state.hits[1] = v.getUint8(7);
      state.bx = v.getInt16(8, true) / 10;
      state.by = v.getInt16(10, true) / 10;
      state.srvP[0] = v.getInt16(12, true) / 10;
      state.srvP[1] = v.getInt16(14, true) / 10;
      const rollSeq = v.byteLength >= 17 ? v.getUint8(16) : 0;

      const modChanged = mod !== state.mod || rollSeq !== state.rollSeq;
      state.mod = mod;
      state.rollSeq = rollSeq;
      if (modChanged) {
        syncModifierHUD(mod, rollSeq, true);
      }
      updateHud();
      return;
    }

    const m = JSON.parse(ev.data);
    switch (m.t) {
      case 'wait':
        $('invite').style.display = m.quick ? 'none' : 'block';
        $('wait-title').textContent = m.quick ? 'Looking for an opponent…' : 'Waiting for your friend…';
        $('room-code').textContent = m.code;
        roomCode = m.code;
        show('waiting');
        break;
      case 'start':
        mode = 'online'; side = m.side; inGame = true; lastY = -1; lastSentY = -1; lastRollSig = '';
        lastHudYou = -1; lastHudThem = -1; lastCdText = '';
        targetY = H / 2;
        state.p[0] = state.p[1] = state.srvP[0] = state.srvP[1] = H / 2;
        state.mod = m.mod || 0; state.rollSeq = m.rollSeq || 0;
        state.hits[0] = 0; state.hits[1] = 0;
        syncModifierHUD(state.mod, state.rollSeq, true);
        showGame(); resize();
        break;
      case 'left':
        inGame = false;
        $('result').textContent = 'Opponent left';
        $('result').style.color = COLORS.ink;
        $('rematch').style.display = 'none';
        $('end-hint').textContent = '';
        show('end');
        break;
      case 'rematch_asked': $('end-hint').textContent = 'Your opponent wants a rematch.'; break;
      case 'error': $('menu-msg').textContent = m.msg; show('menu'); break;
    }
  }

  function updateHud() {
    const you = state.s[side], them = state.s[1 - side];
    if (you !== lastHudYou) { $('s-you').textContent = you; lastHudYou = you; }
    if (them !== lastHudThem) { $('s-them').textContent = them; lastHudThem = them; }
    const big = $('big');
    if (state.st === G.COUNT) {
      const txt = state.cd > 0 ? String(Math.ceil(state.cd)) : '';
      if (txt !== lastCdText) { big.textContent = txt; lastCdText = txt; }
      big.style.display = 'flex';
    } else {
      if (lastCdText !== '') { big.style.display = 'none'; lastCdText = ''; }
    }
    if (state.st === G.OVER && inGame) {
      inGame = false;
      const won = state.w === side;
      $('result').textContent = won ? 'You win!' : 'You lose';
      $('result').style.color = won ? COLORS.you : COLORS.them;
      $('rematch').style.display = 'block';
      $('rematch').disabled = false;
      $('rematch').textContent = 'Play again';
      $('end-hint').textContent = '';
      setTimeout(() => show('end'), 450);
    }
  }

  function startBot(diff) {
    mode = 'bot'; botDiff = diff; side = 0; inGame = true; lastY = -1; lastSentY = -1; lastRollSig = '';
    lastHudYou = -1; lastHudThem = -1; lastCdText = '';
    targetY = H / 2;
    botGame = G.create();
    botAI = G.createBot(diff);
    G.start(botGame);
    state.mod = botGame.mod; state.rollSeq = botGame.rollSeq;
    syncModifierHUD(state.mod, state.rollSeq, true);
    botAccum = 0; lastFrame = performance.now();
    showGame(); resize();
  }

  $('bot-open').onclick = () => show('bot');
  $('bot-back').onclick = () => show('menu');
  document.querySelectorAll('#bot-menu [data-diff]').forEach((btn) => {
    btn.onclick = () => startBot(btn.dataset.diff);
  });

  $('quick').onclick = () => { mode = 'online'; $('menu-msg').textContent = ''; connect(() => sendJSON({ t: 'quick' })); };
  $('create').onclick = () => { mode = 'online'; $('menu-msg').textContent = ''; connect(() => sendJSON({ t: 'create' })); };
  $('join').onclick = joinFromInput;
  $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinFromInput(); });
  function joinFromInput() {
    const code = $('code').value.trim();
    if (code.length < 4) { $('menu-msg').textContent = 'Enter the 4-letter code.'; return; }
    mode = 'online'; $('menu-msg').textContent = '';
    connect(() => sendJSON({ t: 'join', code }));
  }
  $('cancel').onclick = () => { sendJSON({ t: 'leave' }); show('menu'); history.replaceState(null, '', location.pathname); };
  $('menu-btn').onclick = () => { if (mode === 'online') sendJSON({ t: 'leave' }); inGame = false; show('menu'); };
  $('rematch').onclick = () => {
    if (mode === 'bot') { startBot(botDiff); return; }
    sendJSON({ t: 'rematch' });
    $('rematch').disabled = true; $('rematch').textContent = 'Waiting for opponent…';
  };
  $('share').onclick = async () => {
    const url = `${location.origin}/?room=${roomCode}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Pong', text: 'Play Pong with me!', url });
      else { await navigator.clipboard.writeText(url); $('share').textContent = 'Link copied!'; setTimeout(() => $('share').textContent = 'Share invite link', 1500); }
    } catch (_) {}
  };

  const params = new URLSearchParams(location.search);
  if (params.get('room')) {
    $('code').value = params.get('room').toUpperCase().slice(0, 4);
    history.replaceState(null, '', location.pathname);
    $('menu-msg').style.color = '#f4fbf6';
    $('menu-msg').textContent = 'Joining your friend…';
    setTimeout(joinFromInput, 100);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = vw * dpr; canvas.height = vh * dpr;
    portrait = vh > vw;
    const topPad = 78;
    if (portrait) {
      scale = Math.min(vw / H, (vh - topPad) / W);
      ox = (vw - H * scale) / 2; oy = topPad + (vh - topPad - W * scale) / 2;
    } else {
      scale = Math.min(vw / W, (vh - topPad) / H);
      ox = (vw - W * scale) / 2; oy = topPad + (vh - topPad - H * scale) / 2;
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 100));
  resize();

  function applyTransform() {
    const s = scale * dpr, x = ox * dpr, y = oy * dpr;
    if (!portrait) ctx.setTransform(s, 0, 0, s, x, y);
    else if (side === 0) ctx.setTransform(0, -s, s, 0, x, y + W * s);
    else ctx.setTransform(0, s, -s, 0, x + H * s, y);
  }

  function stepOnlinePaddles() {
    const r = G.getBallRadius(state.mod);
    for (let i = 0; i < 2; i++) {
      const h = activePaddleHeight(i);
      const half = h * 0.5;
      const goal = i === side ? Math.max(half, Math.min(H - half, targetY)) : state.srvP[i];
      const diff = goal - state.p[i];
      const blend = i === side ? 0.55 : 0.42;
      let next = Math.abs(diff) <= MAX_PADDLE_STEP ? goal : state.p[i] + diff * blend;

      // Prevent visual ball-through-paddle phasing near either paddle face
      const nearLeft = i === 0 && state.bx - r <= LEFT_FACE + 4 && state.bx + r >= INSET - 2;
      const nearRight = i === 1 && state.bx + r >= RIGHT_FACE - 4 && state.bx - r <= W - INSET + 2;
      if ((nearLeft || nearRight) && Math.abs(state.by - next) <= half * 1.15) {
        const authDiff = state.srvP[i] - next;
        if (Math.abs(authDiff) > 2) next += authDiff * 0.65;
      }
      state.p[i] = Math.max(half, Math.min(H - half, next));
    }
  }

  function draw(now) {
    if (!lastFrame) lastFrame = now || performance.now();
    const currentNow = now || performance.now();
    const dt = Math.min((currentNow - lastFrame) / 1000, 0.05);
    lastFrame = currentNow;

    if (inGame && isAdmin && autoTrack) {
      const trackY = mode === 'bot' && botGame ? botGame.by : state.by;
      const sendNow = performance.now();
      if (Math.abs(trackY - lastY) > 0.5 && (mode === 'bot' || sendNow - lastSent > 12)) {
        sendMove(trackY);
        lastY = trackY;
      }
    }

    if (mode === 'bot' && inGame && botGame) {
      botAccum += dt;
      while (botAccum >= TICK) {
        G.botUpdate(botAI, botGame, 1, TICK);
        G.step(botGame);
        botAccum -= TICK;
      }
      state.bx = botGame.bx; state.by = botGame.by;
      state.p[0] = botGame.p[0]; state.p[1] = botGame.p[1];
      state.s[0] = botGame.s[0]; state.s[1] = botGame.s[1];
      state.hits[0] = botGame.hits[0]; state.hits[1] = botGame.hits[1];
      if (botGame.mod !== state.mod || botGame.rollSeq !== state.rollSeq) {
        state.mod = botGame.mod; state.rollSeq = botGame.rollSeq;
        syncModifierHUD(state.mod, state.rollSeq, true);
      }
      state.st = botGame.status; state.cd = botGame.cd; state.w = botGame.winner;
      updateHud();
    } else if (mode === 'online' && inGame) {
      stepOnlinePaddles();
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.table;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    applyTransform();

    ctx.fillStyle = '#134744';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = COLORS.line; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.setLineDash([16, 14]);
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    if (state.mod === 8) {
      ctx.fillStyle = '#267873';
      ctx.strokeStyle = COLORS.line;
      ctx.lineWidth = 2;
      const bx = W / 2 - G.BUMPER_W / 2;
      const by = H / 2 - G.BUMPER_H / 2;
      ctx.fillRect(bx, by, G.BUMPER_W, G.BUMPER_H);
      ctx.strokeRect(bx, by, G.BUMPER_W, G.BUMPER_H);
    }

    const pad = (idx, x) => {
      const h = activePaddleHeight(idx);
      const yTop = state.p[idx] - h / 2;
      ctx.fillStyle = idx === side ? COLORS.you : COLORS.them;
      ctx.fillRect(x, yTop, PADDLE_W, h);

      // Visual cue for per-player Shrinker / Tall / Stubby modifiers
      if (state.mod === 1 || state.mod === 4 || state.mod === 5) {
        ctx.strokeStyle = state.mod === 1 ? '#ffffff' : '#ff9f1c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.5, yTop + 0.5, PADDLE_W - 1, h - 1);
      }
    };
    pad(0, INSET);
    pad(1, W - INSET - PADDLE_W);

    const r = G.getBallRadius(state.mod);
    ctx.fillStyle = COLORS.ball;
    ctx.beginPath(); ctx.arc(state.bx, state.by, r, 0, Math.PI * 2); ctx.fill();

    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  function pointerToLogicalY(e) {
    if (!portrait) return (e.clientY - oy) / scale;
    const a = (e.clientX - ox) / scale;
    return side === 0 ? a : H - a;
  }
  function onPointer(e) {
    if (!inGame || autoTrack) return;
    e.preventDefault();
    const y = Math.max(0, Math.min(H, pointerToLogicalY(e)));
    const now = performance.now();
    if (mode === 'bot' || (now - lastSent > 10 && Math.abs(y - lastY) > 0.4)) {
      sendMove(y); lastY = y;
    }
  }
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onPointer(e); });
  canvas.addEventListener('pointermove', onPointer);

  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (document.activeElement === $('admin-code') || document.activeElement === $('code')) return;
    keys[e.key] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.key] = false; });
  setInterval(() => {
    if (!inGame || autoTrack) return;
    const up = keys.ArrowUp || keys.w, down = keys.ArrowDown || keys.s;
    if (up || down) {
      const cur = lastY >= 0 ? lastY : state.p[side];
      const y = Math.max(0, Math.min(H, cur + (down ? 16 : -16)));
      lastY = y; sendMove(y);
    }
  }, 16);

  document.addEventListener('touchmove', (e) => { if (inGame) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
})();
</script>
</body>
</html>
```[cite: 1]
