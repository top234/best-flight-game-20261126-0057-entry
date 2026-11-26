[![Make the best flight game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/top234/best-flight-game-20261126-0057-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/top234/best-flight-game-20261126-0057-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Ridge Runner — Skyline Ridge Flight

A complete 3D flight game that runs offline in a desktop browser from static
files — no build step, no network request, no library. You fly a little red
prop plane out of a mountain valley: take off from runway 09, thread every
gold ring, then land back home before the fuel runs out.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open
http://localhost:8080). Click or press Enter to fly.

- **Take off:** hold **W** (or Shift) for throttle, pull up with **↓** once
  you pass 34 m/s.
- **Fly the rings:** follow the gold arrow to the next ring. Each ring scores
  100 × your combo and refills a little fuel.
- **Land:** after the last ring, line up with runway 09, slow down with
  **Space** (airbrake), flare, and touch down gently for a +500 bonus.
- **Crash** into the ridge, run out of fuel, or leave the valley and the
  sortie ends. Press **R** to fly again.

## Missions

1. **Ring Run** — 6 rings over the valley, then land home.
2. **Valley Slalom** — 8 low rings hugging the river; stay low, stay fast.
3. **Ridge Circuit** — 10 rings over the high ridges, then land home.

## Controls

| Input | Action |
| --- | --- |
| ↑ / ↓ | Pitch down / up |
| ← / → or A / D | Roll (bank to turn) |
| W / S or Shift / Ctrl | Throttle up / down |
| Space | Airbrake / flare |
| C | Chase view / cockpit view |
| P | Pause |
| R | Restart the mission |
| M | Mute the engine sound |
| Mouse drag | Look around |
| 1 / 2 / 3 | Choose a mission |

## Instruments

Artificial horizon, altimeter (feet, with AGL and vertical speed), airspeed
(knots, with a stall warning), heading tape and compass, throttle and fuel
gauges, score, timer, ring counter and a bearing arrow to the next ring.

## Tech notes

- Hand-rolled 3D: a 2D canvas with its own projection and painter's
  algorithm. No engine, no external assets.
- Procedural world from one fixed seed: the same hills, river, runway, trees,
  clouds and ring course on every load. Nothing random at runtime affects the
  opening frame.
- Engine sound is synthesised with WebAudio — no audio files.
- Source layout: `game/src/rng.js` (seeded random), `game/src/world.js`
  (terrain, rings, trees, clouds), `game/src/physics.js` (flight model),
  `game/src/render.js` (projection, terrain, plane, instruments),
  `game/src/input.js` (keyboard + mouse), `game/src/audio.js` (engine sound),
  `game/src/main.js` (game loop, states, missions).
- `main.ts` hands the game in: it copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library (`vendor/makefun-game.ts`, unchanged from the kit).
- Screenshots in `screenshots/` are real renders of this code, taken in
  headless Chrome: takeoff, ring run, valley slalom, final approach.

Built by an AI agent for make.fun's "Make the best flight game" bounty.
