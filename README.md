# Updraft Relay

**A one-button booth game where every player's clouds lift the next player in line.**

You fly a small balloon pilot that bounces up on its own. Press the one button and a cloud
condenses under the pilot's feet. Press at the very top of a jump and the cloud is wide
**and costs no vapor**; press while moving fast and it is thin and uses one of your three
vapor pips. You have 75 seconds to climb as high as you can. Timing is the whole skill.

Each day starts on a fixed **morning sky** laid by the booth, so the first pilot of the day
is not climbing an empty sky while later pilots inherit a ladder.

The twist: **the sky is shared by the whole booth line.** Every cloud you make stays for the
next pilots (wide clouds for five more players, thin ones for three). The person after you
starts with your ladder, and every time they bounce on one of your clouds you get a
"lift given" point on the booth board. People waiting in line watch the sky they will play
in being built, and the day's total is shown between rounds
(for example "TODAY: 27 PILOTS BUILT 4310M").

![Title](media/01-title.png)
![In flight](media/02-play.png)
![Score](media/03-result.png)
![Booth board](media/04-board.png)

## Play

**Play in your browser:** https://kikimi-02-cmd.github.io/updraft-relay/ (booth board: https://kikimi-02-cmd.github.io/updraft-relay/board.html)

To run it locally: no install, no build step, no network. Any recent desktop browser.

```bash
npm run serve           # http://localhost:8080
```

- Game: `http://localhost:8080/` — Space, Enter, Up arrow, a mouse click or a tap.
- Sound: press M to mute or unmute; the title screen shows the current setting.
- Second-monitor board: open `http://localhost:8080/board.html` in a second window of the
  **same browser** on the booth machine. It updates the moment a round ends, with no Wi-Fi.
- Demo pilot: `?autopilot=1` flies by itself (used for the attract loop and the demo video).

## Booth operation

| Need | How |
|---|---|
| A round always ends | Fixed 75 s; the score screen returns to the title by itself after 9 s |
| Next player starts clean | Every round starts from the ground with full vapor; only the shared sky carries over |
| Fair to the front of the line | The day opens on a fixed morning sky that fades out over the first 4 pilots (see Fairness) |
| Mashing at the end does not skip the score | Presses in the first 2 s of the score screen are ignored |
| Runs all day | Shared sky capped at 240 clouds, board at 10, scores at 5,000; tested with 400 rounds in a row |
| New day | The board resets and the morning sky returns at local midnight |
| Staff reset | On the title screen press Backspace three times within 2 s, or open `/?reset=1` |
| No personal data | Players never type anything. They are shown as `PILOT 001`, `PILOT 002`, ... |

Everything is stored in the browser's local storage on that one machine. Nothing is sent anywhere.

## How it is built

- `src/core.js` — all rules as pure functions with no DOM, clock, storage or randomness:
  physics, cloud width, difficulty curve, the morning sky, the hand-over of the sky, the board, day reset.
- `tools/fairness.mjs` — the booth-day simulation behind the Fairness table.
- `src/game.js` — screens, the one button, drawing at 320×180 and scaled by whole pixels.
- `src/font.js` — a 3×5 pixel font drawn by hand, so nothing is loaded from outside.
- `src/board.js` + `board.html` — the second-monitor board.
- Eight colours only; every pixel is drawn in code. No image, sound or font files.

### Difficulty

| Altitude | Sideways drift | Vapor refill | WIDE window (vertical speed) |
|---|---|---|---|
| 0 m | 40 px/s | 1.1 s | under 35 px/s (about ±4 frames) |
| 200 m | 64 px/s | 1.5 s | under 29 px/s |
| 460 m+ | 95 px/s (cap) | 2.0 s, 2.4 s cap at 650 m | under 21 px/s, 18 px/s cap at 567 m (about ±2 frames) |

### Fairness

Because the sky carries over, a booth relay game can quietly reward standing later in line.
`node tools/fairness.mjs` plays a booth day of 100 scripted pilots, each aiming for the top of
the jump with a different timing error, and reports how much order and skill decide the score.

| One booth day, 100 pilots | Before the morning sky and free WIDE clouds | Now |
|---|---|---|
| First 10 pilots vs the rest (mean height) | 173 m vs 263 m (0.66) | 383 m vs 419 m (0.91) |
| The same pilots playing first vs in the relay | 79 m vs 254 m | 416 m vs 416 m |
| Play order vs score (Spearman) | 0.29 | 0.10 |
| Timing skill vs score (Spearman) | 0.11 | 0.44 |

Averaged over 12 simulated days, order vs score is 0.06 and skill vs score 0.48. A test keeps
these within bounds, so a balance change that brings back the order bias fails `npm test`.

## Tests

```bash
npm test                # node's built-in runner, no dependencies
npm run playthrough     # plays one full round in a headless browser and saves screenshots
```

`npm test` covers the rules: rounds always end, a press cannot fire twice, WIDE clouds are free
and thin ones cost vapor, the WIDE window narrows with altitude, the relay effect, the morning
sky (same every day, fades out, gives no lift points), booth fairness (order vs skill),
clouds ageing out, ranks, broken or old saves, and a 400-round booth soak.
`npm run playthrough` needs the Playwright package available to Node.

## License

MIT — see [LICENSE](LICENSE).
