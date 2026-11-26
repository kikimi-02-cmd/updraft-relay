// Booth fairness check: does playing later in the day give a higher score, and does skill matter?
//   node tools/fairness.mjs            -> 100 pilots in one day, table + summary
//   node tools/fairness.mjs 300 --json -> other day length, machine-readable summary
// Pilots are scripted "human" players: each aims for the top of the jump but presses with a timing
// error (a different spread per pilot = skill). Everything is seeded, so the numbers are repeatable.
import * as c from '../src/core.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A scripted human: aims for the top of each jump, misses by a random error of about `spread` seconds. */
export function humanPolicy(r, spread) {
  let planned = null;
  return (s) => {
    const cl = s.climber;
    if (s.done) return false;
    if (planned === null && cl.vy > 0 && cl.y > 0) {
      const err = (r() + r() + r() - 1.5) * spread * 2; // roughly bell-shaped, sd about `spread`
      planned = s.t + cl.vy / c.GRAVITY + err;
    }
    if (planned !== null && s.t >= planned) {
      planned = null;
      return true;
    }
    return false;
  };
}

export function pilotSpread(run, seed = 42) {
  return 0.03 + rng(seed * 7919 + run)() * 0.17; // 0.03 s (sharp) .. 0.20 s (first-timer)
}

function play(run, sky, seed) {
  const r = rng(seed * 104729 + run);
  const policy = humanPolicy(r, pilotSpread(run, seed));
  let s = c.newRound(run, sky);
  while (!s.done) s = c.step(s, policy(s), 1 / 60);
  return s;
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
function ranks(a) {
  const r = new Array(a.length);
  a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]).forEach(([, i], k) => { r[i] = k; });
  return r;
}
function pearson(a, b) {
  const ma = mean(a);
  const mb = mean(b);
  let n = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    n += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? n / Math.sqrt(da * db) : 0;
}
const spearman = (a, b) => pearson(ranks(a), ranks(b));

/** Play one booth day of `n` pilots and summarise the order bias and the weight of skill. */
export function boothDay(n = 100, seed = 42) {
  let day = c.emptyDay('sim');
  const rows = [];
  for (let run = 1; run <= n; run++) {
    const s = play(run, day.sky, seed);
    rows.push({ run, spread: pilotSpread(run, seed), peakM: c.metres(s.peak), solo: c.metres(play(run, c.openingSky(), seed).peak) });
    day = c.recordRound(day, s).day;
  }
  const peaks = rows.map((x) => x.peakM);
  const first10 = mean(peaks.slice(0, 10));
  const rest = mean(peaks.slice(10));
  const top10 = [...rows].sort((a, b) => b.peakM - a.peakM || a.run - b.run).slice(0, 10).map((x) => x.run);
  return {
    pilots: n,
    first10Mean: Math.round(first10),
    restMean: Math.round(rest),
    firstVsRest: +(first10 / rest).toFixed(2),
    orderVsScore: +spearman(rows.map((x) => x.run), peaks).toFixed(2),
    skillVsScore: +spearman(rows.map((x) => -x.spread), peaks).toFixed(2),
    top10FromFirstHalf: top10.filter((r) => r <= n / 2).length,
    deciles: Array.from({ length: Math.ceil(n / 10) }, (_, i) => Math.round(mean(peaks.slice(i * 10, i * 10 + 10)))),
    soloMean: Math.round(mean(rows.map((x) => x.solo))),
    relayMean: Math.round(mean(peaks)),
    rows,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2]) || 100;
  const out = boothDay(n);
  if (process.argv.includes('--json')) {
    const { rows, ...summary } = out;
    console.log(JSON.stringify(summary));
  } else {
    console.log(`pilots ${out.pilots}`);
    out.deciles.forEach((m, i) => console.log(`  pilots ${i * 10 + 1}-${i * 10 + 10}: mean ${m} m`));
    console.log(`first 10 mean ${out.first10Mean} m / the rest ${out.restMean} m (ratio ${out.firstVsRest})`);
    console.log(`order vs score (Spearman): ${out.orderVsScore}   skill vs score: ${out.skillVsScore}`);
    console.log(`top 10 from the first half of the day: ${out.top10FromFirstHalf} / 10`);
    console.log(`same pilots on the opening sky alone: mean ${out.soloMean} m; in the relay: ${out.relayMean} m`);
  }
}
