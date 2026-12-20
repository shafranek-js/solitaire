# Solitaire

A lightweight Klondike Solitaire game for desktop and mobile, built with vanilla HTML, CSS and JavaScript. No runtime framework, account or backend required.

**[Play Solitaire](https://shafranek-js.github.io/solitaire/)**

[![Regression tests](https://github.com/shafranek-js/solitaire/actions/workflows/test.yml/badge.svg)](https://github.com/shafranek-js/solitaire/actions/workflows/test.yml)
[![Browser tests](https://github.com/shafranek-js/solitaire/actions/workflows/browser.yml/badge.svg)](https://github.com/shafranek-js/solitaire/actions/workflows/browser.yml)

## Features

- Draw 1 and Draw 3 Klondike; Standard and simplified Vegas scoring.
- Verified solvable New Game deals, with a background solver replenishing a local queue. Random Deal is optional and may be unsolvable.
- Daily Challenge based on a deterministic selection of verified deals; 10,000 verified seeds per draw mode, with a 10,000-day rotation.
- Drag and drop, tap to move, Undo, Redo, Replay, move counter and automatic game saving.
- Ranked hints, Solver Hint and sequential Auto Finish when a direct completion is available.
- Poker and Bridge SVG decks, Classic and Minimal vector faces, customizable backs and table colors.
- Adaptive stack spacing, left-handed layout, optional sounds and reduced motion.
- Local statistics, achievements, optional timer and offline support after successful caching.

## Controls

| Action | Control |
| --- | --- |
| Draw or recycle | Click the stock |
| Move | Drag a card or tap to auto-move |
| Next hint | Space or H (when focus is outside interactive controls) |
| Undo | Ctrl/Cmd+Z |
| Redo | Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y |
| Settings | Gear button |
| Auto Finish | Finish button when available |

## Run locally

Clone or download the entire repository, not just index.html. Serve it over HTTP:

```sh
python3 -m http.server 8765
```

Open http://localhost:8765/. Service workers require HTTPS or localhost. The hosted version can be installed where the browser supports PWA installation. Offline use requires an initial successful online load.

## Architecture

- `index.html`: game engine, interface and persistence.
- `solver.js`, `solver-worker.js`: search from arbitrary game positions.
- `deal-solver-worker.js`: optimized seeded deal search.
- `deal-provider.js`: verified deal queue and independent solution replay.
- `verified-deals.js`: 20,000 independently replay-verified seeds stored as compact bitsets.
- `sw.js`, `manifest.webmanifest`: offline application and PWA metadata.
- `assets/cards/`: card artwork.

## Testing

```sh
node --test tests/solver.test.cjs tests/engine.test.cjs tests/provider.test.cjs
npm install --no-save @playwright/test@1.56.1
npx playwright install
# Start the local HTTP server in a separate terminal.
npx playwright test tests/browser.spec.cjs --browser=all --workers=1
```

CI runs regression tests and browser tests on Chromium, Firefox and WebKit. Physical iOS devices are not covered by this matrix.

## Privacy

Game state, preferences, statistics and deal queues are stored locally using localStorage and IndexedDB. No account, analytics or game-state upload is implemented. Clearing browser storage removes local progress.

## Credits and licensing

Forked from [jhatzimalis/solitaire](https://github.com/jhatzimalis/solitaire). Application code is distributed under the MIT license; see [LICENSE](LICENSE).

The bundled Poker and Bridge artwork comes from [Adrian Kennard's playing-card collection](https://www.me.uk/cards/). Artwork licensing is separate from the application code; see the upstream collection for its CC0 terms and exceptions.

