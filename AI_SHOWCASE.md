# How Junie added sound to a game it didn't write

**Project:** Updraft Relay, a one-button booth game ([play it](https://kikimi-02-cmd.github.io/updraft-relay/))
**JetBrains tool:** AI Coding Agent Junie (CLI, headless, in GitHub Actions)

## The situation

The game was finished and silent. Its rules were tested and measured: a simulation of 100 pilots checks that standing late in line doesn't decide your score. Adding sound touches the input code, the main loop and the title screen. We wanted an agent to do that without moving anything we had measured.

There was one more trap, and our task file never mentions it. The game can fly itself as a demo, and browsers refuse to play sound until a person presses something. The demo's own presses must not count as that first press.

## The setup

One workflow, started by hand: [`junie.yml`](.github/workflows/junie.yml) installs the Junie CLI, gives it one task file, runs `npm test`, and pushes the result to its own branch. Junie also reads five short [guidelines](.junie/guidelines.md), such as "Game rules live in `src/core.js` and are pure (no DOM)."

## The prompt that worked

This is the whole [task file](.junie/tasks/sound-effects.md), word for word:

> Add sound effects to this game. Constraints:
>
> - Use only the Web Audio API with oscillators and short envelopes. Do not add any audio files and do not load anything from the network.
> - Put pure helpers (for example: which sound to play for which game event, pitch from altitude) in a new file src/sound-core.js with no DOM access, and add tests for them in test/sound-core.test.js using node:test. `npm test` must still pass.
> - Play a short sound for these events that already exist in src/core.js step(): 'plant', 'perfect', 'lift', 'vapor', 'end'. Pitch of 'plant' and 'perfect' should rise a little with altitude.
> - Audio must start only after the first button press (browsers block audio before a user gesture).
> - Add a mute toggle on the M key, shown as a small "SOUND ON/OFF" text on the title screen using the existing drawText from src/font.js (only use characters the font has).
> - Do not change the rules in src/core.js.

It names the events, the new file and the one file that is off limits. It gives the reason where the reason matters.

## What came back

| | |
|---|---|
| Files changed | 6 (+367 / −1 lines) |
| New sound code | 84 lines in two files |
| New tests | 269 lines |
| Lines changed in the rules file | **0** |
| Tests passing | 33 of 33 |

## The moment worth sharing

We asked for tests of the pure helpers. Junie also wrote [one we didn't ask for](test/sound.test.js). It starts the real game inside Node with a fake screen and a fake audio device, then plays it:

- The demo pilot flies on its own, and **no audio device is opened** until a person presses the button.
- Pressing M switches the label but doesn't count as that first press. Holding M down doesn't flicker it.
- A perfect cloud, an ordinary cloud, a refilled vapor pip, a lift from an earlier player and the end of the round each play the right pitch.

That is our trap, written down as a test. If someone breaks it later, `npm test` fails.

It also made sound optional for the game itself: if the browser has no audio, or opening it throws an error, the round goes on.

## What we checked, and what we said no to

The job ran every test before it pushed the branch, and we merged that branch without changing a line. The next day we opened the live page: the sound label was there and the console had no errors. For this write-up we compared the versions again, and `src/core.js` is identical.

We didn't have to reject anything Junie wrote, because the "no" came first. "Do not change the rules" is there for a reason: one friendly balance tweak could have brought back the advantage of standing late in line.

## What we would ask for next

Reading the test again, we saw a gap that was ours, not Junie's. Once a person has pressed the button, the demo pilot makes sound too. On a booth machine that runs all day, the demo should stay silent. We never wrote that in the task, so Junie never built it.

## What we would do again

1. Keep the rules in one pure file, and tell the agent that file is off limits.
2. Name the events and files it should use.
3. Give the reason for a limit, not only the limit.
4. Run the tests in the same job, and let the agent push only to its own branch.

*The first playable version of the game was written with another AI coding agent (Claude Code). Junie added the sound on top of it.*
