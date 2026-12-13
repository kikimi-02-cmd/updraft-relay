// Updraft Relay — screen, input, storage and drawing. The rules live in core.js.
import {
  WORLD_W, VAPOR_MAX, ROUND_SECONDS, newRound, step, autopilotWants, recordRound,
  loadDay, emptyDay, dayKeyOf, metres, callsign,
} from './core.js';
import { drawText, drawTextCentered, textWidth } from './font.js';
import { COLOR, TYPE, MOTION, applyCssTokens } from './tokens.js';
import { createSound } from './sound.js';

const W = 320; // = SCREEN.w in tokens.js
const H = 180; // = SCREEN.h
const DT = 1 / 60;
const STORE_KEY = 'updraft-relay:v1';

const PAL = COLOR;
const BANDS = [
  { from: -1e9, color: PAL.pale },
  { from: 600, color: PAL.mid },
  { from: 1500, color: PAL.deep },
  { from: 2500, color: PAL.night },
];

const params = new URLSearchParams(location.search);
const AUTOPILOT = params.get('autopilot') === '1';
const roundParam = Number(params.get('round'));
const ROUND = roundParam >= 10 && roundParam <= 120 ? roundParam : ROUND_SECONDS;

const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;
applyCssTokens();

function fit() {
  const scale = Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H)));
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}
addEventListener('resize', fit);
fit();

// ---------- storage (this machine only, no network) ----------
function today() {
  return dayKeyOf(new Date());
}
function readDay() {
  try {
    return loadDay(localStorage.getItem(STORE_KEY), today());
  } catch {
    return emptyDay(today());
  }
}
function writeDay(d) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(d));
  } catch {
    /* storage full or blocked: the game keeps running from memory */
  }
}
if (params.get('reset') === '1') writeDay(emptyDay(today()));

// ---------- state ----------
let day = readDay();
let screen = 'title';
let screenT = 0;
let round = null;
let result = null;
let cam = 0;
let pressQueued = false;
let particles = [];
let resetTaps = [];
const sound = createSound();

function go(next) {
  screen = next;
  screenT = 0;
}

// ---------- input: one button ----------
function press() {
  sound.unlock();
  pressQueued = true;
}
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyM') {
    sound.toggle();
    return;
  }
  if (e.code === 'Backspace' && screen === 'title') {
    const now = performance.now();
    resetTaps = [...resetTaps.filter((t) => now - t < 2000), now];
    if (resetTaps.length >= 3) {
      day = emptyDay(today());
      writeDay(day);
      resetTaps = [];
    }
    return;
  }
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
    e.preventDefault();
    press();
  }
});
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  press();
});

// ---------- per-frame update ----------
function update() {
  const p = pressQueued;
  pressQueued = false;
  screenT += DT;

  if (screen === 'title') {
    if (day.day !== today()) day = readDay();
    if (p || (AUTOPILOT && screenT > 2)) {
      round = newRound(day.runs + 1, day.sky, ROUND);
      cam = 0;
      particles = [];
      go('count');
    }
  } else if (screen === 'count') {
    if (screenT >= MOTION.countdown) go('play');
  } else if (screen === 'play') {
    const wants = AUTOPILOT ? autopilotWants(round) : p;
    round = step(round, wants, DT);
    for (const ev of round.events) {
      spawn(ev);
      sound.play(ev.type, metres(ev.y ?? round.climber.y));
    }
    if (round.done) {
      const r = recordRound(day, round);
      day = r.day;
      writeDay(day);
      result = { rank: r.rank, of: r.of, peakM: metres(round.peak), lifts: round.lifts, perfects: round.perfects, planted: round.planted, run: round.run };
      go('result');
    }
  } else if (screen === 'result') {
    if ((p && screenT > MOTION.resultLock) || screenT > MOTION.resultAuto) go('title');
  }

  const target = round ? round.climber.y - 70 : 0;
  cam += (Math.max(-12, target) - cam) * MOTION.cameraEase;
  particles = particles
    .map((q) => ({ ...q, t: q.t + DT, y: q.y + q.vy * DT, x: q.x + q.vx * DT }))
    .filter((q) => q.t < q.life);
}

function spawn(ev) {
  if (ev.type === 'plant' || ev.type === 'perfect') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      particles.push({ kind: 'dot', x: ev.x, y: ev.y, vx: Math.cos(a) * 30, vy: Math.sin(a) * 12, t: 0, life: MOTION.puffLife });
    }
    if (ev.type === 'perfect') particles.push({ kind: 'text', text: 'WIDE! FREE', color: PAL.gold, x: ev.x, y: ev.y + 24, vx: 0, vy: 18, t: 0, life: MOTION.wideLife });
  } else if (ev.type === 'lift') {
    particles.push({ kind: 'text', text: `LIFT ${String(ev.owner).padStart(3, '0')}`, color: PAL.cream, x: ev.x, y: ev.y + 12, vx: 0, vy: 20, t: 0, life: MOTION.liftLife });
  }
}

// ---------- drawing ----------
const sy = (worldY) => Math.round(H - (worldY - cam)) - 20;

function hash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function drawSky() {
  for (let y = 0; y < H; y++) {
    const alt = cam + (H - 20 - y);
    let color = BANDS[0].color;
    for (let i = 1; i < BANDS.length; i++) {
      const d = alt - BANDS[i].from;
      // a few dithered rows at each band edge instead of a smooth gradient
      if (d >= 6 || (d >= 0 && y % 2 === 0) || (d >= -6 && y % 4 === 0)) color = BANDS[i].color;
    }
    ctx.fillStyle = color;
    ctx.fillRect(0, y, W, 1);
  }
  // stars appear where the sky gets dark
  const top = Math.floor((cam + H) / 16);
  const bottom = Math.floor(cam / 16) - 1;
  for (let row = bottom; row <= top; row++) {
    const worldY = row * 16;
    if (worldY < 1400) continue;
    for (let col = 0; col < W / 16; col++) {
      const r = hash(col, row);
      if (r > 0.82) {
        ctx.fillStyle = r > 0.96 ? PAL.gold : PAL.shade;
        ctx.fillRect(col * 16 + Math.floor(hash(row, col) * 15), sy(worldY + Math.floor(r * 15)), 1, 1);
      }
    }
  }
}

function drawGround() {
  const g = sy(0);
  if (g > H + 10) return;
  for (let x = 0; x < W; x++) {
    const hill = Math.round(4 + 3 * Math.sin(x / 23) + 2 * Math.sin(x / 7 + 1));
    ctx.fillStyle = PAL.deep;
    ctx.fillRect(x, g + 1 - hill + 4, 1, H);
  }
  ctx.fillStyle = PAL.night;
  ctx.fillRect(0, g + 9, W, H);
}

function cloudColors(c, run) {
  if (c.owner === run) return [PAL.cream, PAL.shade];
  if (c.life >= 3) return [PAL.cream, PAL.shade];
  if (c.life === 2) return [PAL.shade, PAL.pale];
  return [PAL.pale, PAL.mid];
}

function drawCloud(c, run) {
  const y = sy(c.y);
  if (y < -8 || y > H + 8) return;
  const x0 = Math.round(c.x - c.w / 2);
  const [top, under] = cloudColors(c, run);
  ctx.fillStyle = top;
  ctx.fillRect(x0 + 2, y, c.w - 4, 1);
  ctx.fillRect(x0, y + 1, c.w, 2);
  ctx.fillStyle = under;
  ctx.fillRect(x0 + 1, y + 3, c.w - 2, 1);
  ctx.fillRect(x0 + 3, y + 4, c.w - 6, 1);
  // bumps
  ctx.fillStyle = top;
  ctx.fillRect(x0 + Math.floor(c.w * 0.25), y - 1, 4, 1);
  ctx.fillRect(x0 + Math.floor(c.w * 0.6), y - 2, 5, 2);
  if (c.perfect) {
    ctx.fillStyle = PAL.gold;
    ctx.fillRect(Math.round(c.x), y - 4, 1, 1);
  }
}

// 7x8 pilot: a small round balloon pilot with a scarf
const PILOT = [
  '..eee..',
  '.eeeee.',
  'eecccee',
  'ecdcdce',
  '.ccccc.',
  '..ggg..',
  '.c...c.',
  '.......',
];
function drawPilot(c) {
  const map = { e: PAL.ember, c: PAL.cream, d: PAL.night, g: PAL.gold };
  const x0 = Math.round(c.x) - 3;
  const y0 = sy(c.y) - 8;
  const rising = c.vy > 40;
  for (let r = 0; r < PILOT.length; r++) {
    let row = PILOT[r];
    if (r === 6 && rising) row = 'c.....c';
    for (let i = 0; i < row.length; i++) {
      const k = row[c.dir > 0 ? i : row.length - 1 - i];
      if (map[k]) {
        ctx.fillStyle = map[k];
        ctx.fillRect(x0 + i, y0 + r, 1, 1);
      }
    }
  }
}

function drawParticles() {
  for (const q of particles) {
    if (q.kind === 'dot') {
      ctx.fillStyle = PAL.cream;
      ctx.fillRect(Math.round(q.x), sy(q.y), 1, 1);
    } else {
      drawTextCentered(ctx, q.text, q.x, sy(q.y), q.color);
    }
  }
}

function panel(x, y, w, h) {
  ctx.fillStyle = PAL.night;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PAL.deep;
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}

function drawHud() {
  const left = Math.max(0, round.duration - round.t);
  panel(4, 4, 34, 11);
  drawText(ctx, `${Math.ceil(left)}S`, 8, 7, left < 10 ? PAL.ember : PAL.cream);
  const alt = `${metres(round.climber.y)}M`;
  panel(W / 2 - 34, 3, 68, 22);
  drawTextCentered(ctx, alt, W / 2, 5, PAL.cream, TYPE.label);
  drawTextCentered(ctx, `BEST ${metres(round.peak)}M`, W / 2, 17, PAL.gold);
  // vapor pips
  for (let i = 0; i < VAPOR_MAX; i++) {
    const x = W - 10 - i * 9;
    ctx.fillStyle = PAL.night;
    ctx.fillRect(x - 1, 4, 8, 9);
    ctx.fillStyle = i < round.vapor ? PAL.cream : PAL.deep;
    ctx.fillRect(x, 6, 6, 5);
  }
  if (AUTOPILOT) {
    panel(4, 17, 61, 9);
    drawText(ctx, 'AUTOPILOT DEMO', 6, 19, PAL.shade);
  }
}

function drawWorld() {
  drawSky();
  drawGround();
  const run = round ? round.run : day.runs + 1;
  const clouds = round ? round.clouds : day.sky;
  for (const c of clouds) drawCloud(c, run);
  drawParticles();
  if (round && (screen === 'play' || screen === 'count')) drawPilot(round.climber);
}

function drawTitle() {
  // attract: slowly pan up the shared sky
  const tallest = day.sky.reduce((m, c) => Math.max(m, c.y), 0);
  const span = Math.max(0, tallest - 100);
  cam = span > 0 ? (Math.sin(screenT / MOTION.attractPan - Math.PI / 2) * 0.5 + 0.5) * span : 0;
  round = null;
  drawSky();
  drawGround();
  for (const c of day.sky) drawCloud(c, day.runs + 1);
  panel(4, 4, 52, 11);
  drawText(ctx, sound.enabled ? 'M SOUND ON' : 'M SOUND OFF', 6, 7, PAL.shade);
  panel(60, 22, 200, 46);
  drawTextCentered(ctx, 'UPDRAFT RELAY', W / 2, 28, PAL.cream, TYPE.title);
  drawTextCentered(ctx, 'YOUR CLOUDS LIFT THE NEXT PILOT IN LINE', W / 2, 50, PAL.shade);
  drawTextCentered(ctx, 'ONE BUTTON. 75 SECONDS.', W / 2, 58, PAL.shade);
  if (Math.floor(screenT * MOTION.blinkHz) % 2 === 0) drawTextCentered(ctx, 'PRESS SPACE OR TAP TO FLY', W / 2, 80, PAL.night);
  panel(90, 96, 140, 62);
  drawTextCentered(ctx, `TODAY: ${day.runs} PILOTS BUILT ${day.skyBuiltM}M`, W / 2, 100, PAL.gold);
  const top = day.board.slice(0, 5);
  if (!top.length) drawTextCentered(ctx, 'BE THE FIRST TO FLY TODAY', W / 2, 116, PAL.cream);
  top.forEach((e, i) => {
    drawText(ctx, `${i + 1}. ${callsign(e.run)}`, 100, 110 + i * 9, PAL.cream);
    drawText(ctx, `${e.peakM}M`, 196, 110 + i * 9, PAL.cream);
  });
}

function drawResult() {
  drawWorld();
  panel(50, 20, 220, 130);
  drawTextCentered(ctx, callsign(result.run), W / 2, 27, PAL.shade);
  drawTextCentered(ctx, `${result.peakM}M`, W / 2, 38, PAL.gold, TYPE.score);
  drawTextCentered(ctx, `RANK ${result.rank} OF ${result.of} TODAY`, W / 2, 64, PAL.cream, TYPE.label);
  drawTextCentered(ctx, `EARLIER PILOTS LIFTED YOU ${result.lifts}X`, W / 2, 84, PAL.cream);
  drawTextCentered(ctx, `YOU LEFT ${result.perfects} WIDE CLOUDS FOR THE NEXT PILOT`, W / 2, 94, PAL.cream);
  drawTextCentered(ctx, `TIMING: ${result.perfects} OF ${result.planted} PRESSES WERE WIDE`, W / 2, 104, PAL.gold);
  const tips = result.perfects * 2 < result.planted
    ? 'TIP: PRESS AT THE TOP OF A JUMP. WIDE CLOUDS ARE FREE'
    : 'TIP: LAND ON OLD CLOUDS TO SAVE YOUR VAPOR';
  drawTextCentered(ctx, tips, W / 2, 116, PAL.shade);
  if (screenT > MOTION.resultLock && Math.floor(screenT * MOTION.blinkHz) % 2 === 0) drawTextCentered(ctx, 'PRESS FOR THE NEXT PILOT', W / 2, 132, PAL.gold);
}

function drawCaption() {
  const text = window.__caption;
  if (!text) return;
  ctx.fillStyle = PAL.night;
  ctx.fillRect(0, H - 14, W, 14);
  drawTextCentered(ctx, text, W / 2, H - 10, PAL.cream);
}

function draw() {
  if (screen === 'title') {
    drawTitle();
  } else if (screen === 'count') {
    drawWorld();
    drawHud();
    const n = MOTION.countdown - Math.floor(screenT);
    drawTextCentered(ctx, String(n), W / 2, 60, PAL.cream, TYPE.countdown);
    const hint = 'PRESS AT THE TOP OF A JUMP: WIDE CLOUDS ARE FREE';
    const hw = textWidth(hint) + 8;
    panel(Math.round(W / 2 - hw / 2), 97, hw, 11);
    drawTextCentered(ctx, hint, W / 2, 100, PAL.cream);
  } else if (screen === 'play') {
    drawWorld();
    drawHud();
  } else {
    drawResult();
  }
  drawCaption();
}

// ---------- fixed-step loop ----------
let last = performance.now();
let acc = 0;
function frame(now) {
  acc += Math.min(0.25, (now - last) / 1000);
  last = now;
  while (acc >= DT) {
    update();
    acc -= DT;
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// read-only view for automated checks
window.__updraft = {
  get screen() { return screen; },
  get round() { return round; },
  get day() { return day; },
  get result() { return result; },
  worldWidth: WORLD_W,
};
