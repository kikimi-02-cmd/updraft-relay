import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soundForEvent } from '../src/sound-core.js';

const events = ['plant', 'perfect', 'lift', 'vapor', 'end'];
const waves = ['sine', 'square', 'sawtooth', 'triangle'];

test('each supported event has a distinct, short oscillator configuration', () => {
  const sounds = events.map((type) => soundForEvent(type, 0));
  for (const sound of sounds) {
    assert.deepEqual(Object.keys(sound).sort(), ['duration', 'endFrequency', 'frequency', 'wave']);
    assert.ok(Number.isFinite(sound.frequency) && sound.frequency > 0);
    assert.ok(Number.isFinite(sound.endFrequency) && sound.endFrequency > 0);
    assert.ok(sound.duration > 0 && sound.duration <= 0.35);
    assert.ok(waves.includes(sound.wave));
  }
  assert.equal(new Set(sounds.map((sound) => JSON.stringify(sound))).size, events.length);
});

test('unsupported event types return null without coercion', () => {
  for (const type of ['bounce', '', 'Plant', '__proto__', 'constructor', null, undefined, 0, {}, Symbol('plant')]) {
    assert.equal(soundForEvent(type, 100), null);
  }
});

test('plant and perfect pitches rise modestly with altitude and saturate', () => {
  for (const type of ['plant', 'perfect']) {
    const ground = soundForEvent(type, 0);
    const middle = soundForEvent(type, 300);
    const high = soundForEvent(type, 600);
    for (const key of ['frequency', 'endFrequency']) {
      assert.ok(ground[key] < middle[key] && middle[key] < high[key], `${type} ${key}`);
      assert.ok(high[key] <= ground[key] * 1.5, `${type} ${key} rise`);
    }
    assert.deepEqual(soundForEvent(type, -1), ground);
    assert.deepEqual(soundForEvent(type, -Number.MAX_VALUE), ground);
    assert.deepEqual(soundForEvent(type, 601), high);
    assert.deepEqual(soundForEvent(type, Number.MAX_VALUE), high);
  }
});

test('missing, nonfinite and nonnumeric altitude defaults to ground level', () => {
  for (const type of events) {
    const ground = soundForEvent(type, 0);
    for (const altitude of [undefined, NaN, Infinity, -Infinity, null, '300', {}, 1n]) {
      assert.deepEqual(soundForEvent(type, altitude), ground, `${type} with ${String(altitude)}`);
    }
    assert.deepEqual(soundForEvent(type), ground);
  }
});

test('other events are altitude-independent and results cannot mutate future sounds', () => {
  for (const type of ['lift', 'vapor', 'end']) {
    assert.deepEqual(soundForEvent(type, 600), soundForEvent(type, 0));
  }
  for (const type of events) {
    const expected = soundForEvent(type, 100);
    const sound = soundForEvent(type, 100);
    assert.notEqual(sound, expected);
    sound.frequency = -1;
    assert.deepEqual(soundForEvent(type, 100), expected);
  }
});