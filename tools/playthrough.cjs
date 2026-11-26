// Plays one full booth round in a real browser and saves screenshots (and optionally the demo video).
//   node tools/playthrough.cjs                -> screenshots + checks
//   node tools/playthrough.cjs --video DIR    -> also records the demo video (webm) into DIR
// The round is flown by the built-in autopilot (?autopilot=1) in real time, no fast-forward.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const root = path.join(__dirname, '..');
const outDir = path.join(root, '..', 'media');
const args = process.argv.slice(2);
const videoDir = args.includes('--video') ? path.resolve(args[args.indexOf('--video') + 1]) : null;
const port = 8000 + Math.floor(Math.random() * 900);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function seedDay(runs) {
  const core = await import(path.join(root, 'src', 'core.js'));
  let day = core.emptyDay(core.dayKeyOf(new Date()));
  for (let run = 1; run <= runs; run++) {
    let s = core.newRound(run, day.sky);
    while (!s.done) s = core.step(s, core.autopilotWants(s), 1 / 60);
    day = core.recordRound(day, s).day;
  }
  return day;
}

async function waitFor(page, fn, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await page.evaluate(fn)) return;
    await sleep(100);
  }
  throw new Error(`timed out waiting for ${label}`);
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const server = spawn(process.execPath, [path.join(root, 'tools', 'serve.mjs')], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  await sleep(600);
  const browser = await chromium.launch();
  const errors = [];
  try {
    const day = await seedDay(5); // five earlier pilots, simulated with the same rules
    const context = await browser.newContext({
      viewport: { width: 960, height: 540 },
      deviceScaleFactor: 1,
      ...(videoDir ? { recordVideo: { dir: videoDir, size: { width: 960, height: 540 } } } : {}),
    });
    await context.addInitScript((d) => {
      if (!localStorage.getItem('updraft-relay:v1')) localStorage.setItem('updraft-relay:v1', d);
    }, JSON.stringify(day));
    context.on('request', (req) => {
      if (!req.url().startsWith(`http://localhost:${port}/`)) errors.push(`outside request: ${req.url()}`);
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const cap = (t) => page.evaluate((x) => { window.__caption = x; }, t);

    // title (attract)
    await page.goto(`http://localhost:${port}/index.html`);
    await cap('A BOOTH GAME: ONE BUTTON, 75 SECONDS, ONE PILOT AT A TIME');
    await sleep(1500);
    await page.screenshot({ path: path.join(outDir, '01-title.png') });
    await cap('EACH DAY STARTS ON A MORNING SKY, SO PILOT 1 IS NOT BEHIND');
    await sleep(2500);

    // start with the one button, then let the autopilot fly the round
    await page.goto(`http://localhost:${port}/index.html?autopilot=1`);
    await cap('THE CLOUDS ON SCREEN WERE LEFT BY THE 5 PILOTS BEFORE');
    await waitFor(page, () => window.__updraft.screen === 'play', 10000, 'play');
    await sleep(4000);
    await cap('PRESS AT THE TOP OF A JUMP: A WIDE CLOUD THAT COSTS NO VAPOR');
    await sleep(14000);
    await cap('LAND ON EARLIER PILOTS\' CLOUDS: THEY GET A LIFT POINT');
    await sleep(14000);
    await page.screenshot({ path: path.join(outDir, '02-play.png') });
    await cap('HIGHER UP: FASTER DRIFT, A NARROWER WIDE WINDOW');
    await sleep(14000);
    await cap('');
    await waitFor(page, () => window.__updraft.screen === 'result', 60000, 'result');
    await cap('CLEAR SCORE SCREEN, THEN IT RESETS FOR THE NEXT PILOT');
    await sleep(2500);
    await page.screenshot({ path: path.join(outDir, '03-result.png') });
    const result = await page.evaluate(() => window.__updraft.result);
    await waitFor(page, () => window.__updraft.screen === 'title' || window.__updraft.screen === 'count', 15000, 'reset to title');
    const after = await page.evaluate(() => ({ runs: window.__updraft.day.runs, sky: window.__updraft.day.sky.length }));

    // second monitor board, same machine, no network
    await page.goto(`http://localhost:${port}/board.html`);
    await sleep(4000);
    await page.screenshot({ path: path.join(outDir, '04-board.png') });
    await context.close();

    if (result.peakM <= 0) throw new Error('no climb');
    if (!(result.perfects > 0 && result.planted > result.perfects)) throw new Error('expected both wide and thin clouds');
    if (after.runs !== 6) throw new Error(`expected 6 runs saved, got ${after.runs}`);
    if (errors.length) throw new Error(errors.join('\n'));
    console.log(JSON.stringify({ ok: true, result, after }));
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
