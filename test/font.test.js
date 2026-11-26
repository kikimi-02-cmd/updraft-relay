import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLYPHS, textWidth } from '../src/font.js';

test('every glyph is a 3x5 bitmap', () => {
  for (const [ch, g] of Object.entries(GLYPHS)) assert.match(g, /^[01]{15}$/, ch);
});

test('every on-screen string uses glyphs the font has', () => {
  const src = ['game.js', 'board.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  const literals = [...src.matchAll(/'([A-Z0-9 .:!#/+?<>-]{4,})'/g)].map((m) => m[1]);
  assert.ok(literals.length > 5);
  for (const s of literals) for (const ch of s) assert.ok(GLYPHS[ch], `missing glyph ${ch} in "${s}"`);
});

test('captions in the demo script use glyphs the font has', () => {
  const src = readFileSync(new URL('../tools/playthrough.cjs', import.meta.url), 'utf8');
  const caps = [...src.matchAll(/cap\((['"])(.*?)\1\)/g)].map((m) => m[2].replace(/\\'/g, "'"));
  assert.ok(caps.length > 3);
  for (const s of caps) for (const ch of s) assert.ok(GLYPHS[ch], `missing glyph ${ch} in "${s}"`);
});

test('textWidth', () => {
  assert.equal(textWidth(''), 0);
  assert.equal(textWidth('AB'), 7);
  assert.equal(textWidth('AB', 2), 14);
});
