// Updraft Relay — game rules as pure functions.
// Nothing in this file touches the DOM, the clock, storage or randomness,
// so every rule can be tested and replayed exactly.

export const WORLD_W = 320;
export const MARGIN = 6;
export const GRAVITY = 520; // px / s^2, pulls down
export const BOUNCE_V = 260; // px / s, upward speed after landing
export const VAPOR_MAX = 3;
export const ROUND_SECONDS = 75;
export const PLANT_COOLDOWN = 0.12; // s, stops double plants from one press
export const SKY_CAP = 240; // clouds kept for the next players
export const BOARD_SIZE = 10;
export const SCORE_CAP = 5000; // scores kept per day for ranking
export const PX_PER_M = 10;
export const PERFECT_V = 35; // WIDE window at the ground (px/s of vertical speed)
export const PERFECT_MIN = 18; // narrowest WIDE window, high up
export const OPENING_TOP = 4400; // px (260 m): height of the booth's morning sky
export const OPENING_GAP = 55; // px between its rows (one bounce is about 65 px)
export const OPENING_PER_ROW = 3;
export const OPENING_W = 48;
export const OPENING_LIFE = 4; // its clouds last 1-4 pilots, so it hands over gradually

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Altitude in whole metres for a height in pixels. */
export function metres(px) {
  return Math.max(0, Math.floor(px / PX_PER_M));
}

/**
 * How hard the sky is at a given altitude.
 * Higher up the pilot drifts sideways faster and vapor comes back slower.
 */
export function difficulty(altM) {
  const m = Math.max(0, altM);
  return {
    speed: Math.min(40 + m * 0.12, 95),
    regen: Math.min(1.1 + m / 500, 2.4),
    // how close to the top of the jump a press must be to count as WIDE (|vertical speed| below this)
    window: Math.max(PERFECT_MIN, PERFECT_V - m * 0.03),
  };
}

/** A cloud made close to the top of a jump is wide; one made while moving fast is thin. */
export function cloudWidth(vy) {
  const r = clamp(1 - Math.abs(vy) / 180, 0, 1);
  return Math.round(18 + 30 * r);
}

/** A WIDE press: close enough to the top of the jump. The window narrows higher up. */
export function isPerfect(vy, altM = 0) {
  return Math.abs(vy) < difficulty(altM).window;
}

/** Perfect clouds stay in the sky for five more players, others for three. */
export function cloudLife(perfect) {
  return perfect ? 5 : 3;
}

/** A fresh round. `skyClouds` are the clouds left by earlier players. */
export function newRound(run, skyClouds = [], duration = ROUND_SECONDS) {
  let nextId = 1;
  for (const c of skyClouds) nextId = Math.max(nextId, (c.id || 0) + 1);
  return {
    run,
    duration,
    t: 0,
    done: false,
    climber: { x: WORLD_W / 2, y: 0, dir: 1, vy: BOUNCE_V },
    vapor: VAPOR_MAX,
    regenAcc: 0,
    cooldown: 0,
    clouds: skyClouds.map((c) => ({ ...c })),
    nextId,
    peak: 0,
    bounces: 0,
    lifts: 0,
    liftedOwners: {},
    perfects: 0,
    planted: 0,
    events: [],
  };
}

/**
 * Advance the round by `dt` seconds. `press` is true on the frame the one button goes down.
 * Returns a new state; the old one is not changed.
 */
export function step(prev, press, dt) {
  if (prev.done) return prev;
  const s = {
    ...prev,
    climber: { ...prev.climber },
    liftedOwners: prev.liftedOwners,
    events: [],
  };
  const c = s.climber;
  s.t = Math.min(prev.t + dt, prev.duration);
  s.cooldown = Math.max(0, prev.cooldown - dt);

  const diff = difficulty(metres(c.y));

  // vapor comes back over time
  if (s.vapor < VAPOR_MAX) {
    s.regenAcc = prev.regenAcc + dt;
    if (s.regenAcc >= diff.regen) {
      s.vapor += 1;
      s.regenAcc -= diff.regen;
      s.events.push({ type: 'vapor' });
    }
  } else {
    s.regenAcc = 0;
  }

  // the one button: condense a cloud under the pilot's feet
  if (press && s.vapor >= 1 && s.cooldown === 0 && c.y > 0) {
    const perfect = isPerfect(c.vy, metres(c.y));
    const cloud = {
      id: s.nextId,
      x: c.x,
      y: c.y - 1,
      w: cloudWidth(c.vy),
      owner: s.run,
      life: cloudLife(perfect),
      perfect,
    };
    s.clouds = [...prev.clouds, cloud];
    s.nextId = prev.nextId + 1;
    // the skill reward: a WIDE cloud costs no vapor, so good timing climbs faster
    if (!perfect) s.vapor -= 1;
    s.cooldown = PLANT_COOLDOWN;
    s.planted = prev.planted + 1;
    if (perfect) s.perfects = prev.perfects + 1;
    s.events.push({ type: perfect ? 'perfect' : 'plant', x: cloud.x, y: cloud.y });
  }

  // motion
  c.vy -= GRAVITY * dt;
  let ny = c.y + c.vy * dt;
  let nx = c.x + c.dir * diff.speed * dt;
  if (nx < MARGIN) {
    nx = MARGIN;
    c.dir = 1;
  } else if (nx > WORLD_W - MARGIN) {
    nx = WORLD_W - MARGIN;
    c.dir = -1;
  }

  // landing only while falling: the highest cloud whose top we crossed
  if (c.vy <= 0) {
    let best = null;
    for (const cl of s.clouds) {
      if (cl.y <= c.y && cl.y >= ny && Math.abs(nx - cl.x) <= cl.w / 2 + 2) {
        if (!best || cl.y > best.y) best = cl;
      }
    }
    if (best) {
      ny = best.y;
      c.vy = BOUNCE_V;
      s.bounces = prev.bounces + 1;
      if (best.owner !== s.run && best.owner > 0) {
        s.lifts = prev.lifts + 1;
        s.liftedOwners = { ...prev.liftedOwners, [best.owner]: (prev.liftedOwners[best.owner] || 0) + 1 };
        s.events.push({ type: 'lift', x: nx, y: ny, owner: best.owner });
      } else {
        s.events.push({ type: 'bounce', x: nx, y: ny });
      }
    }
  }
  if (ny <= 0) {
    ny = 0;
    c.vy = BOUNCE_V;
  }
  c.x = nx;
  c.y = ny;
  s.peak = Math.max(prev.peak, ny);
  if (s.t >= s.duration) {
    s.done = true;
    s.events.push({ type: 'end' });
  }
  return s;
}

/**
 * The demo pilot: presses near the top of most jumps, and early on every third press
 * (a thin cloud that costs vapor), so the demo shows both kinds of cloud like a real player.
 * Used for attract mode and the video.
 */
export function autopilotWants(s) {
  const c = s.climber;
  if (s.done || s.vapor < 1 || s.cooldown > 0 || c.y <= 0) return false;
  if (s.planted % 3 === 2) return c.vy < 80 && c.vy > 40;
  return c.vy < 12 && c.vy > -25;
}

/**
 * Hand the sky to the next player: older clouds lose one life, this player's clouds join,
 * and the sky is capped so a long day can never grow it without limit.
 */
export function commitSky(skyClouds, round) {
  const aged = skyClouds
    .filter((c) => c.owner !== round.run)
    .map((c) => ({ ...c, life: c.life - 1 }))
    .filter((c) => c.life > 0);
  const mine = round.clouds.filter((c) => c.owner === round.run).map((c) => ({ ...c }));
  const all = [...aged, ...mine];
  return all.length > SKY_CAP ? all.slice(all.length - SKY_CAP) : all;
}

/** Record a finished round on today's board. Returns the new day record and the player's rank. */
export function recordRound(day, round) {
  const peakM = metres(round.peak);
  const entry = { run: round.run, peakM, perfects: round.perfects, lifts: round.lifts };
  const board = [...day.board, entry]
    .sort((a, b) => b.peakM - a.peakM || a.run - b.run)
    .slice(0, BOARD_SIZE);
  const scores = [...day.scores, peakM];
  const trimmed = scores.length > SCORE_CAP ? scores.slice(scores.length - SCORE_CAP) : scores;
  const rank = 1 + trimmed.filter((v) => v > peakM).length;
  const assists = { ...day.assists };
  for (const [owner, n] of Object.entries(round.liftedOwners)) {
    assists[owner] = (assists[owner] || 0) + n;
  }
  return {
    day: {
      ...day,
      runs: Math.max(day.runs, round.run),
      sky: commitSky(day.sky, round),
      board,
      scores: trimmed,
      assists,
      skyBuiltM: day.skyBuiltM + peakM,
    },
    rank,
    of: trimmed.length,
  };
}

export function emptyDay(dayKey) {
  return { v: 1, day: dayKey, runs: 0, sky: openingSky(), board: [], scores: [], assists: {}, skyBuiltM: 0 };
}

/** Local calendar day, e.g. "2027-01-12". */
export function dayKeyOf(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Read the saved day. Anything broken or from another day starts a clean day. */
export function loadDay(raw, dayKey) {
  try {
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || d.day !== dayKey) return emptyDay(dayKey);
    if (!Array.isArray(d.sky) || !Array.isArray(d.board) || !Array.isArray(d.scores)) return emptyDay(dayKey);
    return { ...emptyDay(dayKey), ...d };
  } catch {
    return emptyDay(dayKey);
  }
}

/** Short label shown instead of a name: no personal data is ever asked for. */
export function callsign(run) {
  return `PILOT ${String(run).padStart(3, '0')}`;
}

// Fixed numbers so the morning sky is the same every day (no randomness in the rules).
function unit(i, salt) {
  let h = (i * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The booth's morning sky: a fixed ladder laid by the booth itself (owner 0) before the first pilot.
 * Without it the first pilots of the day would climb an empty sky while later pilots inherit a ladder.
 * It fades out over the first pilots (like any cloud) as their own clouds take its place.
 */
export function openingSky(opts = {}) {
  const { top = OPENING_TOP, gap = OPENING_GAP, perRow = OPENING_PER_ROW } = opts;
  const out = [];
  let id = 1;
  for (let row = 1; row * gap <= top; row++) {
    for (let k = 0; k < perRow; k++) {
      const lane = (WORLD_W - 2 * MARGIN) / perRow;
      out.push({
        id: id++,
        x: Math.round(MARGIN + lane * (k + 0.2 + 0.6 * unit(row, k + 1))),
        y: row * gap,
        w: OPENING_W,
        owner: 0,
        life: 1 + ((row + k) % OPENING_LIFE),
        perfect: false,
      });
    }
  }
  return out;
}
