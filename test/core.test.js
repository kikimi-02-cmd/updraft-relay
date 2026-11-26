import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../src/core.js';
import { boothDay } from '../tools/fairness.mjs';

const DT = 1 / 60;
function playRound(run, sky, policy = c.autopilotWants, duration = c.ROUND_SECONDS) {
  let s = c.newRound(run, sky, duration);
  let frames = 0;
  while (!s.done) {
    s = c.step(s, policy(s, frames), DT);
    frames++;
  }
  return { s, frames };
}

test('a round always ends at its time limit', () => {
  const { s, frames } = playRound(1, []);
  assert.equal(s.done, true);
  assert.equal(s.t, c.ROUND_SECONDS);
  assert.ok(Math.abs(frames - c.ROUND_SECONDS * 60) <= 1);
});

test('step does not change the state it was given', () => {
  const s0 = c.newRound(1, [{ id: 1, x: 160, y: 30, w: 40, owner: 0, life: 3, perfect: false }]);
  const snapshot = JSON.stringify(s0);
  c.step(s0, true, DT);
  c.step(c.step(s0, false, 0.4), true, DT);
  assert.equal(JSON.stringify(s0), snapshot);
});

test('cloud width: widest at the top of a jump, thinnest when fast', () => {
  assert.equal(c.cloudWidth(0), 48);
  assert.equal(c.cloudWidth(500), 18);
  assert.ok(c.cloudWidth(60) > c.cloudWidth(120));
  assert.equal(c.isPerfect(10), true);
  assert.equal(c.isPerfect(-80), false);
  assert.equal(c.cloudLife(true), 5);
  assert.equal(c.cloudLife(false), 3);
});

test('difficulty rises with altitude and is capped', () => {
  const low = c.difficulty(0);
  const mid = c.difficulty(200);
  const sky = c.difficulty(100000);
  assert.ok(mid.speed > low.speed && mid.regen > low.regen);
  assert.equal(sky.speed, 95);
  assert.equal(sky.regen, 2.4);
});

test('planting uses one vapor and cannot fire twice from one press', () => {
  let s = c.newRound(1, []);
  s = c.step(s, false, 0.3); // in the air
  const before = s.vapor;
  s = c.step(s, true, DT);
  assert.equal(s.vapor, before - 1);
  assert.equal(s.planted, 1);
  s = c.step(s, true, DT); // still in cooldown
  assert.equal(s.planted, 1);
});

test('no vapor, no cloud; vapor comes back over time', () => {
  let s = { ...c.newRound(1, []), vapor: 0 };
  s = c.step(s, false, 0.3);
  s = c.step(s, true, DT);
  assert.equal(s.planted, 0);
  for (let i = 0; i < 120; i++) s = c.step(s, false, DT);
  assert.ok(s.vapor >= 1);
});

test('landing on an earlier pilot\'s cloud counts as a lift for that pilot', () => {
  const sky = [{ id: 5, x: 160, y: 40, w: 48, owner: 7, life: 3, perfect: true }];
  let s = { ...c.newRound(8, sky), climber: { x: 160, y: 60, dir: 1, vy: -10 } };
  for (let i = 0; i < 30 && s.lifts === 0; i++) s = c.step(s, false, DT);
  assert.equal(s.lifts, 1);
  assert.deepEqual(s.liftedOwners, { 7: 1 });
  assert.ok(s.climber.vy > 0);
});

test('pressing at the top of each jump climbs higher than random pressing', () => {
  const good = playRound(1, []).s;
  const random = playRound(1, [], (s, f) => f % 40 === 0).s;
  assert.ok(c.metres(good.peak) > c.metres(random.peak));
  assert.ok(c.metres(good.peak) >= 50);
});

test('the relay: a pilot climbs higher on the sky left by the pilots before', () => {
  // a pilot who presses on a steady beat instead of at the top of the jump
  const beat = (s, f) => f % 40 === 0;
  const alone = c.metres(playRound(9, [], beat).s.peak);
  let day = c.emptyDay('2027-01-12');
  for (let run = 1; run <= 4; run++) day = c.recordRound(day, playRound(run, day.sky).s).day;
  const relayed = playRound(5, day.sky, beat).s;
  assert.ok(c.metres(relayed.peak) > alone, `alone ${alone} relayed ${c.metres(relayed.peak)}`);
  assert.ok(relayed.lifts > 0);
  assert.equal(day.runs, 4);
  assert.ok(Object.keys(day.assists).length > 0);
});

test('a WIDE cloud costs no vapor; a mistimed one costs one', () => {
  let s = c.newRound(1, []);
  while (!(s.climber.y > 0 && s.climber.vy < 10)) s = c.step(s, false, DT); // the top of the first jump
  const wide = c.step(s, true, DT);
  assert.equal(wide.perfects, 1);
  assert.equal(wide.vapor, c.VAPOR_MAX);
  let r = c.step(c.newRound(1, []), false, 0.05); // still rising fast
  r = c.step(r, true, DT);
  assert.equal(r.perfects, 0);
  assert.equal(r.vapor, c.VAPOR_MAX - 1);
});

test('the WIDE window narrows with altitude', () => {
  assert.equal(c.isPerfect(30, 0), true);
  assert.equal(c.isPerfect(30, 400), false);
  assert.equal(c.difficulty(100000).window, c.PERFECT_MIN);
  assert.ok(c.difficulty(0).window > c.difficulty(300).window);
});

test('the morning sky: same every day, owned by the booth, no lift points, fits the sky cap', () => {
  const a = c.openingSky();
  assert.deepEqual(a, c.openingSky());
  assert.ok(a.length > 0 && a.length <= c.SKY_CAP);
  assert.ok(a.every((cl) => cl.owner === 0 && cl.life >= 1 && cl.x >= c.MARGIN && cl.x <= c.WORLD_W - c.MARGIN));
  assert.deepEqual(c.emptyDay('d').sky, a);
  // landing on a booth cloud is a bounce, not a lift for some pilot
  let s = { ...c.newRound(1, a), climber: { x: a[0].x, y: a[0].y + 20, dir: 1, vy: -10 } };
  for (let i = 0; i < 30 && s.bounces === 0; i++) s = c.step(s, false, DT);
  assert.equal(s.bounces, 1);
  assert.equal(s.lifts, 0);
  // it fades out after a few pilots
  let day = c.emptyDay('d');
  for (let run = 1; run <= c.OPENING_LIFE; run++) day = c.recordRound(day, playRound(run, day.sky, c.autopilotWants, 10).s).day;
  assert.equal(day.sky.filter((cl) => cl.owner === 0).length, 0);
});

test('booth fairness: playing later in the day is no big advantage, and skill decides', () => {
  const d = boothDay(100);
  // the same pilots playing first (morning sky only) get almost what they get later in the day
  assert.ok(d.soloMean / d.relayMean > 0.85, JSON.stringify({ solo: d.soloMean, relay: d.relayMean }));
  assert.ok(Math.abs(d.orderVsScore) < 0.2, `order vs score ${d.orderVsScore}`);
  assert.ok(d.skillVsScore > 0.3, `skill vs score ${d.skillVsScore}`);
});

test('commitSky ages old clouds and drops them when their life runs out', () => {
  const sky = [
    { id: 1, x: 10, y: 10, w: 20, owner: 1, life: 1, perfect: false },
    { id: 2, x: 20, y: 20, w: 20, owner: 1, life: 3, perfect: false },
  ];
  const round = { run: 2, clouds: [...sky, { id: 3, x: 30, y: 30, w: 30, owner: 2, life: 5, perfect: true }] };
  const next = c.commitSky(sky, round);
  assert.deepEqual(next.map((x) => [x.id, x.life]), [[2, 2], [3, 5]]);
});

test('booth soak: 400 rounds in a day keep storage bounded', () => {
  let day = c.emptyDay('2027-01-12');
  for (let run = 1; run <= 400; run++) {
    const { s } = playRound(run, day.sky, c.autopilotWants, 12);
    day = c.recordRound(day, s).day;
    assert.ok(day.sky.length <= c.SKY_CAP);
    assert.ok(day.board.length <= c.BOARD_SIZE);
  }
  assert.equal(day.scores.length, 400);
  const sorted = [...day.board].sort((a, b) => b.peakM - a.peakM);
  assert.deepEqual(day.board, sorted);
  assert.ok(JSON.stringify(day).length < 200000);
});

test('rank counts only strictly higher scores', () => {
  let day = c.emptyDay('d');
  const mk = (run, peak) => ({ run, peak, perfects: 0, lifts: 0, liftedOwners: {}, clouds: [] });
  day = c.recordRound(day, mk(1, 500)).day;
  day = c.recordRound(day, mk(2, 300)).day;
  const r = c.recordRound(day, mk(3, 500));
  assert.equal(r.rank, 1);
  assert.equal(r.of, 3);
  assert.equal(r.day.board[0].run, 1);
});

test('loadDay starts clean on a new day or broken data', () => {
  const good = JSON.stringify({ ...c.emptyDay('2027-01-12'), runs: 9 });
  assert.equal(c.loadDay(good, '2027-01-12').runs, 9);
  assert.equal(c.loadDay(good, '2027-01-13').runs, 0);
  assert.equal(c.loadDay('{nope', '2027-01-12').runs, 0);
  assert.equal(c.loadDay(null, '2027-01-12').runs, 0);
  assert.deepEqual(c.loadDay(JSON.stringify({ v: 1, day: '2027-01-12', sky: 'x' }), '2027-01-12').sky, c.openingSky());
  assert.deepEqual(c.loadDay(good, '2027-01-13').sky, c.openingSky());
});

test('dayKeyOf and callsign', () => {
  assert.equal(c.dayKeyOf(new Date(2027, 0, 5)), '2027-01-05');
  assert.equal(c.callsign(7), 'PILOT 007');
  assert.equal(c.metres(-5), 0);
  assert.equal(c.metres(129), 12);
});
