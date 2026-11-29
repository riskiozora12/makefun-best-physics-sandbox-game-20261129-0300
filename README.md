# GIRDERWORKS — Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/riskiozora12/makefun-best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/riskiozora12/makefun-best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game that runs in a desktop browser from static files, no network. Build a bridge out of wood beams, steel beams and cables, then drive a motor cart across the gap — or watch it all collapse into the chasm.

## How to play

- **Build mode:** drag with the mouse to place beams between grid points. Keys 1–7 switch tools: wood beam, steel beam, cable, weight ball, wheel, thruster, eraser. Anchors (gold dots) on the cliff lips hold your structure.
- **Play:** press Space (or the PLAY button). Gravity, strain and snap physics take over — beams glow green → amber → red as they load, and snap when overstretched.
- **Goal:** get the cart to the green flag on the far cliff. Distance is scored in metres; the best run is shown in the HUD. Press R to rebuild.
- **Presets:** Starter Bridge (half built — finish it), From Scratch (empty gap), Wobbly Tower (brace the tower, then cross).

## The physics

A hand-written Verlet point-and-link engine (`game/src/physics.js`): points, distance constraints with per-material break strain, tension-only cables, circle-vs-segment terrain collision, and motor wheels. No engine or library is used — everything is original code.

## Run it

Serve `game/` with any static server and open `index.html` in desktop Chrome, for example:

```sh
npx serve game
# or: python3 -m http.server -d game
```

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `buildDossier`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Built for the make.fun bounty [Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) — try make.fun yourself: https://make.fun/?ref=wt28nn7m
