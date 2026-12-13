Add sound effects to this game. Constraints:
- Use only the Web Audio API with oscillators and short envelopes. Do not add any audio files and do not load anything from the network.
- Put pure helpers (for example: which sound to play for which game event, pitch from altitude) in a new file src/sound-core.js with no DOM access, and add tests for them in test/sound-core.test.js using node:test. `npm test` must still pass.
- Play a short sound for these events that already exist in src/core.js step(): 'plant', 'perfect', 'lift', 'vapor', 'end'. Pitch of 'plant' and 'perfect' should rise a little with altitude.
- Audio must start only after the first button press (browsers block audio before a user gesture).
- Add a mute toggle on the M key, shown as a small "SOUND ON/OFF" text on the title screen using the existing drawText from src/font.js (only use characters the font has).
- Do not change the rules in src/core.js.
