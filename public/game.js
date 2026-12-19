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
