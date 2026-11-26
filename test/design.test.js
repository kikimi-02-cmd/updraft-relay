import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { COLOR } from '../src/tokens.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('colours are defined only in tokens.js (DESIGN.md contract)', () => {
  const files = [...readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js') && f !== 'tokens.js').map((f) => `src/${f}`), 'index.html', 'board.html'];
  for (const f of files) assert.doesNotMatch(read(f), /#[0-9a-fA-F]{6}\b/, f);
});

test('the palette has exactly eight colours and DESIGN.md lists each one', () => {
  const design = read('DESIGN.md');
  assert.equal(Object.keys(COLOR).length, 8);
  for (const [name, hex] of Object.entries(COLOR)) {
    assert.ok(design.includes(`--${name}`), name);
    assert.ok(design.includes(hex), hex);
  }
});
