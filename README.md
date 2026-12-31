# Curling Clash — Championship Ice

A polished, offline-playable curling game in a single HTML file.
You play red against the blue AI over 3 ends, 6 stones each per end,
with real curling scoring (only the team closest to the button scores).

## How to play

Open `game/index.html` in a desktop browser — no build step, no network needed.

- Drag back and release to throw (longer drag = more power)
- Curl slider controls how much the stone bends
- Hold SPACE (or the sweep button) while sliding to sweep:
  the stone travels further and curls less
- Arrow keys aim, Enter throws
- Knock the opponent's stones out with takeouts; the AI will try the same

## Files

- `game/index.html` — self-contained offline build (open and play): physics, AI, canvas rendering, input, sound
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — make.fun kit library, unchanged
- `screenshots/` — screenshots of the game
- `serve.ts` — local static server (`node serve.ts`)
- `LICENSE` — MIT

## Features

- Ice friction, rotation curl (bends more as it slows), elastic stone collisions
- Arena scene: crowd stands, ad boards, spotlights, glossy ice with tracks
- 3D-looking granite stones with handles, highlights and reflections
- Sweeping broom animation with ice spray, collision sparks and screen shake
- Score popups, confetti celebration, synthesized sound effects
- Large, clear scoreboard UI

![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)
![rank](https://make.fun/badge/best-curling-game-20261228-2125/aplotWang/curling-clash/rank.svg)
![reward](https://make.fun/badge/best-curling-game-20261228-2125/aplotWang/curling-clash/reward.svg)

Entry for [Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125) on make.fun.
