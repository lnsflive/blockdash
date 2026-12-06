<p align="center">
  <a href="public/art/logo.png"><img src="public/art/logo.png" width="250" alt="Block Dash logo"></a>
</p>

<h1 align="center">Block Dash</h1>

<p align="center">Steer through moving walls, collect stars, and keep your streak as the course speeds up.</p>

<p align="center"><a href="https://jaimegonzalezjr.com/games/blockdash/">Play Block Dash</a> · <a href="#run-locally">Run locally</a></p>

## Index

- [Screenshots](#screenshots)
- [Overview](#overview)
- [Features](#features)
- [Tools and environment](#tools-and-environment)
- [Process](#process)
- [Run locally](#run-locally)
- [Verification](#verification)
- [Credits](#credits)

## Screenshots

<table>
  <tr>
    <td><a href="docs/screenshots/menu.png"><img src="docs/readme/screenshots/menu.png" width="130" alt="Block Dash start menu with 2D selected and Keyboard and Touch controls"></a></td>
    <td><a href="docs/screenshots/gameplay.png"><img src="docs/readme/screenshots/gameplay.png" width="130" alt="Overhead 2D run with three stars collected and another star ahead"></a></td>
    <td><a href="docs/screenshots/crash.png"><img src="docs/readme/screenshots/crash.png" width="130" alt="Particles at a 2D wall impact with two lives left"></a></td>
    <td><a href="docs/screenshots/phone.png"><img src="docs/readme/screenshots/phone.png" width="130" alt="Portrait 2D run with touch steering zones and a pause button"></a></td>
    <td><a href="docs/screenshots/3d-gameplay.png"><img src="docs/readme/screenshots/3d-gameplay.png" width="130" alt="Chase view of the runner approaching a gold star between purple walls"></a></td>
    <td><a href="docs/screenshots/3d-crash.png"><img src="docs/readme/screenshots/3d-crash.png" width="130" alt="Orange particles scatter as the 3D runner hits a wall"></a></td>
    <td><a href="docs/screenshots/3d-streak.png"><img src="docs/readme/screenshots/3d-streak.png" width="130" alt="The floor grid flashes as gold particles surround the runner at a streak of five"></a></td>
  </tr>
</table>

Select an image for the full gameplay capture. [Capture notes](docs/screenshots/README.md).

## Overview

Block Dash is a browser arcade game. Jaime Gonzalez created the original Unity game and artwork. The browser port starts in an overhead 2D view. Choose 3D on the start screen to play the same course with a chase camera.

## Features

- **Classic** is selected by default. Use the arrow keys or A and D on a keyboard, or hold either side of the playfield on a touchscreen.
- **Hard** starts the runner moving left or right toward the first star. Press Space or tap the playfield to reverse direction.
- Press Esc to pause with Keyboard controls. Touch mode also shows an on-screen pause button.
- **3D** requires WebGL. You can return to 2D from the start screen.
- Each star earns one point. Five consecutive pickups pulse the grid and play a riff. A wall hit clears the streak and briefly slows the run.
- The synthesized soundtrack speeds up and adds layers as the run gets faster. It drops out during collision slowdown and returns at full speed.
- Each combination of difficulty, view, and controls has a browser-local best score. The main menu shows the highest record and the combination that earned it.

## Tools and environment

| Purpose | Tools |
| --- | --- |
| Application | JavaScript, HTML, CSS, and Vite |
| Rendering | Canvas 2D, Babylon.js, and WebGL |
| Sound | Web Audio API |
| Verification | Node.js simulation and Chromium browser checks |

## Process

The gameplay state in `src/game.js` handles movement, scoring, wall hits, and slowdown. The overhead Canvas 2D view and the Babylon.js chase view draw from the same game state. The soundtrack follows run speed and pauses during slowdown. The original Unity project supplied the movement rules and artwork.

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

Vite writes the build to `dist/`. Serve that directory with a static web server.

## Verification

```sh
npm run build
node scripts/simulate-steering.mjs
```

The simulation estimates reachable gap shifts across 116 speeds using the game's pickup and collision logic. Its reaction and steering profiles are modeled assumptions.

Chromium checks covered the default 2D view, keyboard and touch steering, switching views, the shared best score, wall hits, and the five-star streak. With WebGL disabled, the game displays a message and lets you return to 2D.

## Credits

- Game and original artwork by Jaime Gonzalez. [Cover and logo notes](docs/cover-art/README.md).
- Costa Rica typeface by Rafael Ferran i Peralta. [SIL Open Font License](public/licenses/costarica-ofl.txt).
- [Babylon.js license](public/licenses/babylonjs-license.md) and [notices](public/licenses/babylonjs-notice.md).
