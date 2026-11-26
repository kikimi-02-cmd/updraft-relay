# DESIGN.md — Updraft Relay

Design contract for the game and the booth board.
Code form: `src/tokens.js`. Colours, type scales, spacing and motion values are defined only there;
`test/design.test.js` fails if a raw colour appears anywhere else.

## 1. Visual Theme & Atmosphere
- Direction (one only): **brutally minimal** — flat pixel art, eight colours, no gradients, no glow, no photos, no drop shadows.
- Mood: a quiet evening sky that gets darker and starrier as the booth builds it higher.
- It must not look machine-generated: no smooth gradients, no glossy UI, no stock icons. Every pixel is placed in code.

## 2. Color Palette & Roles
Exposed to the HTML pages as CSS variables by `applyCssTokens()`; the canvas reads the same constants.

| Token | Value | Role |
|---|---|---|
| `--night` | `#16142e` | page background, outlines, panel borders, top sky |
| `--deep` | `#2c2f63` | panel fill, high sky, hills |
| `--mid` | `#55609f` | mid sky, oldest clouds |
| `--pale` | `#93abd8` | ground-level sky |
| `--cream` | `#f4ecd6` | clouds, primary text |
| `--shade` | `#c6b6d8` | cloud undersides, secondary text |
| `--ember` | `#ee8648` | the pilot, last-10-seconds timer |
| `--gold` | `#ffd75e` | scores, rank 1, "WIDE!", wide-cloud sparkle |

Text always sits on a `--deep` panel or the `--night` caption bar, so it reads on every sky band.

## 3. Typography Rules
- One face: the hand-drawn 3×5 pixel font in `src/font.js` (display, body and numbers). No font files.
- Scales (`TYPE`): body 1, label 2, title 3, score 4, countdown 6. Whole pixels only.
- Upper case only. Every character used on screen must exist in the font (`test/font.test.js`).

## 4. Component Stylings
- **Panel**: `--night` 1px border, `--deep` fill. Used for HUD boxes, title card, result card.
- **HUD**: timer (top left), altitude + best (top centre), three vapor pips (top right; filled `--cream`, empty `--deep`).
- **Button**: there is no on-screen button; the whole screen is the button. Prompt text blinks at `blinkHz`.
- **Modal / result card**: centred panel with callsign, score (score scale, `--gold`), rank (label scale), two facts, one tip.
- **Caption bar** (demo video only): full-width `--night` strip at the bottom.
- **Board row**: rank, callsign, metres at label scale; "+N LIFTS GIVEN" at body scale in `--shade`.

## 5. Layout Principles
- Internal screen 320×180 (`SCREEN`), scaled by whole numbers to fit the display, centred, letterboxed in `--night`.
- Grid: 4px (`SPACE.edge`); 8px gaps between blocks (`SPACE.gap`); text rows 9px apart (`SPACE.lineHeight`). An 8pt grid maps to 2 internal pixels at the usual 4× booth scale.
- Safe area: HUD stays within 4px of the edges; nothing important in the bottom 14px (caption bar).

## 6. Depth & Elevation
- No shadows. Depth is shown only by colour: newer clouds `--cream`, older ones fade through `--shade` to `--pale`/`--mid`.
- Panels sit above the world; particles and the pilot sit above clouds.

## 7. Do's and Don'ts
- Do: keep to the eight tokens; keep all motion on whole pixels; keep one button.
- Don't: add gradients, blur, anti-aliased shapes, emoji, logos or other brands' names; add a second input; ask players to type anything.

## 8. Responsive Behavior
- Any landscape screen: largest whole-number scale that fits; booth target 1920×1080 (scale 6).
- Touch target: the whole canvas. Keyboard: Space, Enter, Up. Mouse: any click.
- Portrait phones still work (smaller scale); the booth is the design target.

## 9. Agent Prompt Guide
- "Use only `COLOR`/`ROLE`, `TYPE`, `SPACE`, `MOTION` from `src/tokens.js`. Do not write a hex colour anywhere else. Put any new rule in `src/core.js` as a pure function with a test. Draw text with `drawText` from `src/font.js` and only characters the font has. Run `npm test` before committing."

## 10. Motion & Feedback System
| Token | Value | Used for |
|---|---|---|
| `blinkHz` | 2 | prompt text blink |
| `cameraEase` | 0.12 / frame | camera follow |
| `puffLife` | 0.35 s | cloud-made puff |
| `wideLife` | 0.8 s | "WIDE!" rising text |
| `liftLife` | 0.9 s | "LIFT 004" rising text |
| `resultLock` | 2 s | score screen ignores presses |
| `resultAuto` | 9 s | score screen returns to title |
| `countdown` | 3 s | 3-2-1 |
| `attractPan` | 6 s | title screen sky pan period |

Feedback mapping: press → puff (+ "WIDE! FREE" if at the top of the jump, and the vapor pip stays full); landing on an earlier pilot's cloud → "LIFT nnn"; last 10 s → timer turns `--ember`.

## 11. Game-Specific Tokens
- Resource: **vapor** (max 3 pips), refills over time (slower with altitude). A WIDE press costs no vapor; a thin one costs one pip.
- WIDE window: vertical speed under 35 px/s at the ground, narrowing to 18 px/s high up (`difficulty().window`).
- Morning sky: a fixed ladder of booth-owned clouds (owner 0) that opens every day and fades out over the first 4 pilots. Bounces on it are not lifts.
- Score screen shows timing as "TIMING: N OF M PRESSES WERE WIDE" in `--gold`.
- Cloud states: *wide* (lasts 5 more players, gold sparkle) / *thin* (3 players); colour fades with remaining life.
- Score: metres (best altitude this round). Social score: lifts given to later pilots.
- HUD hierarchy: altitude > timer > vapor > best.
