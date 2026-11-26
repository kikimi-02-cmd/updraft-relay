// Design tokens for Updraft Relay. The ONLY place colours, type sizes, spacing and motion
// values are defined (DESIGN.md is the contract; this file is its code form).
// Canvas drawing cannot read CSS variables, so the game reads these constants directly and
// applyCssTokens() publishes the colours as CSS variables for the HTML pages.

export const COLOR = Object.freeze({
  night: '#16142e', // deepest sky, outlines, panel borders
  deep: '#2c2f63', // panels, high sky, hills
  mid: '#55609f', // mid sky, faded clouds
  pale: '#93abd8', // ground-level sky
  cream: '#f4ecd6', // clouds, main text
  shade: '#c6b6d8', // cloud undersides, secondary text
  ember: '#ee8648', // the pilot, time warning
  gold: '#ffd75e', // score, highlights, "WIDE!"
});

// role -> colour (use roles in code, not raw colour names, where a role exists)
export const ROLE = Object.freeze({
  textPrimary: COLOR.cream,
  textSecondary: COLOR.shade,
  textHighlight: COLOR.gold,
  textWarning: COLOR.ember,
  panelFill: COLOR.deep,
  panelBorder: COLOR.night,
  pageBackground: COLOR.night,
});

// 3x5 pixel font scales (whole pixels only)
export const TYPE = Object.freeze({ body: 1, label: 2, title: 3, score: 4, countdown: 6 });

// layout in internal pixels (320x180 screen); 4px grid with a 1px panel border
export const SPACE = Object.freeze({ edge: 4, gap: 8, panelBorder: 1, lineHeight: 9 });
export const SCREEN = Object.freeze({ w: 320, h: 180 });

// motion in seconds
export const MOTION = Object.freeze({
  blinkHz: 2,
  cameraEase: 0.12,
  puffLife: 0.35,
  wideLife: 0.8,
  liftLife: 0.9,
  resultLock: 2,
  resultAuto: 9,
  countdown: 3,
  attractPan: 6,
});

export function applyCssTokens(doc = globalThis.document) {
  if (!doc) return;
  for (const [k, v] of Object.entries(COLOR)) doc.documentElement.style.setProperty(`--${k}`, v);
}
