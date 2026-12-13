import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSound } from '../src/sound.js';
import { soundForEvent } from '../src/sound-core.js';
import { drawText } from '../src/font.js';
import { COLOR } from '../src/tokens.js';

class Param {
  calls = [];
  setValueAtTime(value, time) { this.calls.push(['set', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.calls.push(['ramp', value, time]); }
}

class Node {
  connect(node) { this.connected = node; }
  disconnect() { this.disconnected = true; }
}

class FakeAudioContext {
  static instances = [];
  constructor() {
    this.state = 'suspended';
    this.currentTime = 10;
    this.destination = {};
    this.gains = [];
    this.oscillators = [];
    FakeAudioContext.instances.push(this);
  }
  createGain() {
    const node = new Node();
    node.gain = new Param();
    this.gains.push(node);
    return node;
  }
  createOscillator() {
    const node = new Node();
    node.frequency = new Param();
    node.start = (time) => { node.started = time; };
    node.stop = (time) => { node.stopped = time; };
    this.oscillators.push(node);
    return node;
  }
  resume() {
    this.state = 'running';
    this.resumes = (this.resumes || 0) + 1;
    return Promise.resolve();
  }
}

test('sounds require an unlock, use short envelopes, and mute immediately', () => {
  FakeAudioContext.instances = [];
  const sound = createSound(FakeAudioContext);
  sound.play('plant', 100);
  sound.toggle();
  sound.play('perfect', 100);
  assert.equal(FakeAudioContext.instances.length, 0);

  sound.unlock();
  const audio = FakeAudioContext.instances[0];
  assert.equal(audio.resumes, 1);
  assert.equal(audio.gains[0].gain.value, 0);
  sound.play('plant', 100);
  assert.equal(audio.oscillators.length, 0);

  sound.toggle();
  assert.equal(sound.enabled, true);
  assert.deepEqual(audio.gains[0].gain.calls.at(-1), ['set', 1, 10]);
  sound.play('bounce', 100);
  assert.equal(audio.oscillators.length, 0);
  for (const type of ['plant', 'perfect', 'lift', 'vapor', 'end']) {
    const config = soundForEvent(type, 100);
    sound.play(type, 100);
    const osc = audio.oscillators.at(-1);
    const envelope = audio.gains.at(-1);
    assert.equal(osc.type, config.wave);
    assert.deepEqual(osc.frequency.calls, [['set', config.frequency, 10], ['ramp', config.endFrequency, 10 + config.duration]]);
    assert.equal(osc.started, 10);
    assert.equal(osc.stopped, 10 + config.duration);
    assert.deepEqual(envelope.gain.calls, [['set', 0.0001, 10], ['ramp', 0.05, 10.005], ['ramp', 0.0001, 10 + config.duration]]);
    assert.equal(osc.connected, envelope);
    assert.equal(envelope.connected, audio.gains[0]);
    osc.onended();
    assert.ok(osc.disconnected && envelope.disconnected);
  }
  assert.equal(audio.oscillators.length, 5);
  sound.toggle();
  assert.deepEqual(audio.gains[0].gain.calls.at(-1), ['set', 0, 10]);
  sound.play('end', 0);
  assert.equal(audio.oscillators.length, 5);
  audio.state = 'suspended';
  sound.unlock();
  assert.equal(audio.resumes, 2);
  assert.equal(FakeAudioContext.instances.length, 1);
});

test('unavailable audio does not break the game', () => {
  const absent = createSound(null);
  assert.doesNotThrow(() => { absent.unlock(); absent.toggle(); absent.play('plant', 0); });
  const broken = createSound(class { constructor() { throw new Error('unavailable'); } });
  assert.doesNotThrow(() => { broken.unlock(); broken.play('end', 0); });
});

test('autopilot stays silent until a game button, and M only toggles sound', async (t) => {
  FakeAudioContext.instances = [];
  const listeners = {};
  const canvasListeners = {};
  let badge = [];
  const context = {
    fillRect(x, y, w, h) {
      if (x === 5 && y === 5 && w === 50 && h === 9) badge = [];
      if (this.fillStyle === COLOR.shade && x >= 6 && x < 50 && y >= 7 && y < 12 && w === 1 && h === 1) badge.push([x, y]);
    },
  };
  const canvas = { style: {}, getContext: () => context, addEventListener: (type, cb) => { canvasListeners[type] = cb; } };
  let nextFrame;
  const globals = {
    AudioContext: FakeAudioContext,
    location: { search: '?autopilot=1&round=10' },
    document: { getElementById: () => canvas, documentElement: { style: { setProperty() {} } } },
    window: {}, innerWidth: 960, innerHeight: 540,
    localStorage: { getItem: () => null, setItem() {} },
    addEventListener: (type, cb) => { listeners[type] = cb; },
    requestAnimationFrame: (cb) => { nextFrame = cb; },
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  await import('../src/game.js');
  let now = performance.now();
  const advance = (frames) => {
    for (let i = 0; i < frames; i++) {
      now += 1000 / 60;
      nextFrame(now);
    }
  };
  const key = (code, repeat = false) => listeners.keydown({ code, repeat, preventDefault() {} });

  key('KeyM');
  advance(1);
  assert.equal(window.__updraft.screen, 'title');
  assert.equal(FakeAudioContext.instances.length, 0);
  const expectedBadge = (text) => {
    const pixels = [];
    drawText({ fillRect: (x, y) => pixels.push([x, y]) }, text, 6, 7, COLOR.shade);
    return pixels;
  };
  assert.deepEqual(badge, expectedBadge('M SOUND OFF'));
  key('KeyM', true);
  advance(1);
  assert.deepEqual(badge, expectedBadge('M SOUND OFF'));
  key('KeyM');
  advance(1);
  assert.deepEqual(badge, expectedBadge('M SOUND ON'));
  advance(330);
  assert.equal(window.__updraft.screen, 'play');
  assert.equal(FakeAudioContext.instances.length, 0);
  key('KeyM');
  assert.equal(FakeAudioContext.instances.length, 0);
  key('Space');
  assert.equal(FakeAudioContext.instances.length, 1);
  const audio = FakeAudioContext.instances[0];
  advance(120);
  assert.equal(audio.oscillators.length, 0);
  key('KeyM', true);
  advance(60);
  assert.equal(audio.oscillators.length, 0);
  key('KeyM');
  canvasListeners.pointerdown({ preventDefault() {} });
  let round = window.__updraft.round;
  Object.assign(round.climber, { x: 160, y: 3000, vy: 0 });
  Object.assign(round, { planted: 0, cooldown: 0, vapor: 3 });
  let before = audio.oscillators.length;
  advance(2);
  assert.equal(audio.oscillators[before].frequency.calls[0][1], soundForEvent('perfect', 299).frequency);

  round = window.__updraft.round;
  Object.assign(round.climber, { x: 160, y: 3000, vy: 60 });
  Object.assign(round, { planted: 2, cooldown: 0, vapor: 3 });
  before = audio.oscillators.length;
  advance(2);
  assert.equal(audio.oscillators[before].frequency.calls[0][1], soundForEvent('plant', 299).frequency);

  round = window.__updraft.round;
  Object.assign(round, { cooldown: 1, vapor: 2, regenAcc: 100 });
  before = audio.oscillators.length;
  advance(2);
  assert.equal(audio.oscillators[before].frequency.calls[0][1], soundForEvent('vapor', 0).frequency);

  round = window.__updraft.round;
  Object.assign(round.climber, { x: 160, y: 3000, vy: -100 });
  Object.assign(round, { cooldown: 1, vapor: 3, clouds: [{ x: 160, y: 2999, w: 48, owner: 99 }] });
  before = audio.oscillators.length;
  advance(2);
  assert.equal(audio.oscillators[before].frequency.calls[0][1], soundForEvent('lift', 0).frequency);

  advance(600);
  assert.equal(window.__updraft.screen, 'result');
  assert.ok(audio.oscillators.length > 1, 'autopilot events and end make sounds after a gesture');
  const end = soundForEvent('end', 0);
  assert.equal(audio.oscillators.at(-1).frequency.calls[0][1], end.frequency);
});