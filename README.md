# cider-vale-drift-cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/wingxxh11/cider-vale-drift-cup/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/wingxxh11/cider-vale-drift-cup/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Cider Vale Drift Cup is an original browser kart racer: 8 named karts on a starting grid, 3 laps over two hand-laid circuits (Orchard Vale and Lantern Hollow), drift charging with two boost tiers, comeback item boxes (cider boost, apple rocket, hay bale, magnet glove, bubble shield), boost pads, off-track drag, a signed dirt shortcut through the apple rows, live position/lap standings, a minimap, countdown lights and a results podium. Pure canvas and WebAudio, no assets and no network requests; the source is split into one-job modules under `game/src/` (config, track, physics, ai, items, render, hud, input, audio, main).

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 — WASD/arrows drive, Shift drifts, E uses an item
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
