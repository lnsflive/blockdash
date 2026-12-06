<p align="center">
  <a href="public/art/logo.png"><img src="public/art/logo.png" width="250" alt="Block Dash logo"></a>
</p>

<h1 align="center">Block Dash</h1>

<p align="center">Steer through moving walls, collect stars, and keep your streak as the course speeds up.</p>

<p align="center"><a href="https://jaimegonzalezjr.com/games/blockdash/">Play Block Dash</a> · <a href="#run-locally">Run locally</a></p>

## Index

- [Overview](#overview)
- [Features](#features)
- [Tools and environment](#tools-and-environment)
- [Process](#process)
- [Run locally](#run-locally)
- [Verification](#verification)
- [Credits](#credits)

## Overview

Block Dash is a browser arcade game. Jaime Gonzalez created the original Unity game and artwork. The Babylon.js port preserves the overhead view, moving walls, and star scoring.

## Features

- **Keyboard** uses the arrow keys or A and D to steer, and Esc to pause.
- **Touch** uses either half of the playfield to steer. Touch and Tilt show an on-screen pause button.
- **Tilt** uses device orientation. It requires a supported device and a secure browser context. Grant motion permission when the browser asks.
- Each star earns one point. Five consecutive pickups pulse the grid and play a riff. A wall hit clears the streak and briefly slows the run.
- The synthesized soundtrack speeds up and adds layers as the run gets faster. It drops out during collision slowdown and returns at full speed.
- Keyboard and Touch share a best score in browser storage. Tilt keeps a separate best score.

## Tools and environment

| Purpose | Tools |
| --- | --- |
| Application | JavaScript, HTML, CSS, and Vite |
| Rendering | Babylon.js and WebGL |
| Sound | Web Audio API |
| Verification | Node.js simulation and Chromium browser checks |

## Process

The gameplay state in `src/game.js` handles movement, scoring, wall hits, and slowdown. Babylon.js draws the course from that state. The soundtrack follows run speed and pauses during slowdown. The original Unity project supplied the movement rules and artwork.

## Run locally

Use Node.js 20.19 or later in the 20.x line, or Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To build and preview the static site, run:

```sh
npm run build
npm run preview
```

Vite writes the build to `dist/`. Serve that directory with a static web server. Use HTTPS to test motion controls on a phone.

## Verification

```sh
npm run build
node scripts/simulate-steering.mjs
```

The simulation estimates reachable gap shifts across 116 speeds using the game's pickup and collision logic. Its reaction and steering profiles are modeled assumptions.

Chromium checks covered keyboard and touch steering, score persistence, collision slowdown, the streak reward, and the soundtrack. Tilt input and permission fallback were checked with simulated sensor input.

## Credits

- Game and original artwork by Jaime Gonzalez.
- Costa Rica typeface by Rafael Ferran i Peralta. [SIL Open Font License](public/licenses/costarica-ofl.txt).
- [Babylon.js license](public/licenses/babylonjs-license.md) and [notices](public/licenses/babylonjs-notice.md).
