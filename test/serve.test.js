import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('booth server answers a malformed path with 400 and keeps running', async () => {
  const port = 9100 + Math.floor(Math.random() * 500);
  const server = spawn(process.execPath, [fileURLToPath(new URL('../tools/serve.mjs', import.meta.url))], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  try {
    let ok = false;
    for (let i = 0; i < 50 && !ok; i++) {
      await new Promise((r) => setTimeout(r, 100));
      ok = await fetch(`http://localhost:${port}/`).then((r) => r.ok, () => false);
    }
    assert.ok(ok, 'server started');
    assert.equal((await fetch(`http://localhost:${port}/%`)).status, 400);
    assert.equal((await fetch(`http://localhost:${port}/board.html`)).status, 200);
    assert.equal((await fetch(`http://localhost:${port}/nope.js`)).status, 404);
  } finally {
    server.kill();
  }
});
