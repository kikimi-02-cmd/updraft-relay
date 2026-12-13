# Guidelines for Junie — Updraft Relay

- Plain HTML5 Canvas + ES modules. No dependencies, no build step, nothing loaded from the network.
- Game rules live in `src/core.js` and are pure (no DOM). Do not change the rules unless the task says so.
- Every pure helper gets a `node:test` test in `test/`. `npm test` must pass before you finish.
- Visual tokens (colors, spacing, motion) come from `DESIGN.md`; text is drawn with `drawText` from `src/font.js` and may only use characters that font defines.
- Controls stay one-button (Space / click / tap). Keep a full round under 3 minutes.
