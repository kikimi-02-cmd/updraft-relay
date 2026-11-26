// Second-monitor leaderboard. Open board.html in a second window of the same browser
// on the booth machine; it updates the moment a round ends. No network is used.
import { loadDay, dayKeyOf, callsign } from './core.js';
import { drawText, drawTextCentered } from './font.js';
import { COLOR, TYPE, applyCssTokens } from './tokens.js';

const W = 320;
const H = 180;
const STORE_KEY = 'updraft-relay:v1';
const C = COLOR;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;
applyCssTokens();
function fit() {
  const s = Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H)));
  canvas.style.width = `${W * s}px`;
  canvas.style.height = `${H * s}px`;
}
addEventListener('resize', fit);
fit();

function read() {
  try {
    return loadDay(localStorage.getItem(STORE_KEY), dayKeyOf(new Date()));
  } catch {
    return loadDay(null, dayKeyOf(new Date()));
  }
}

function render() {
  const d = read();
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.deep;
  ctx.fillRect(8, 8, W - 16, H - 16);
  drawTextCentered(ctx, "TODAY'S HIGHEST PILOTS", W / 2, 14, C.gold, TYPE.label);
  drawTextCentered(ctx, `${d.runs} PILOTS HAVE BUILT ${d.skyBuiltM}M OF SKY`, W / 2, 30, C.shade);
  if (!d.board.length) drawTextCentered(ctx, 'NO FLIGHTS YET', W / 2, 80, C.cream, TYPE.label);
  d.board.forEach((e, i) => {
    const y = 42 + i * 12;
    const col = i === 0 ? C.gold : C.cream;
    drawText(ctx, `${String(i + 1).padStart(2, ' ')}.`, 30, y, col, TYPE.label);
    drawText(ctx, callsign(e.run), 62, y, col, TYPE.label);
    drawText(ctx, `${e.peakM}M`, 178, y, col, TYPE.label);
    const helped = d.assists[e.run] || 0;
    if (helped) drawText(ctx, `+${helped} LIFTS GIVEN`, 230, y + 3, C.shade);
  });
}
addEventListener('storage', render);
setInterval(render, 2000);
render();
