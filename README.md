# Shadow Lamp Generator

A web app that designs a 3D-printable **wall shadow lamp**:

- a square **background plate** that hangs against the wall, with optional raised **relief** from an SVG,
- a hollow **tower** in the middle carrying an LED at its tip,
- four **walls** around the plate, cut so that the light throws your **shadow SVG** onto the wall around the lamp.

## Documentation

- [User guide](docs/USER_GUIDE.md): drawing SVGs, settings, printing and assembly, troubleshooting
- [Specifications](docs/SPECIFICATIONS.md): requirements, geometry, validation rules, acceptance criteria
- [Architecture](docs/ARCHITECTURE.md): pipeline, modules, design decisions, tests
- [Contributing](CONTRIBUTING.md): adding a language, code changes, tests

## Getting started

Everything runs in the browser: there is no backend, no account and no API key. Your SVGs and models never leave
your computer.

### Requirements

- [Node.js](https://nodejs.org/) **22.12 or later** (an LTS release such as 22 or 24 is fine), which includes `npm`.
  Check with `node --version`.
- A recent desktop browser with WebGL and WebAssembly (Chrome, Edge, Firefox or Safari).

### Install and launch

```bash
git clone <this repository's URL> shadow-lamp
cd shadow-lamp
npm install        # once, and again after pulling changes to package.json
npm run dev
```

Open the address Vite prints, normally **http://localhost:5173**. Leave the terminal open while you use the app;
press `Ctrl+C` there to stop it. Changes to the source reload the page automatically.

### Use it from another computer or a tablet on your network

```bash
npm run dev -- --host
```

Vite then also prints a `Network:` address such as `http://192.168.x.y:5173`: open that one on the other device.
If it does not load, allow TCP port 5173 in this computer's firewall (on Ubuntu: `sudo ufw allow 5173/tcp`).

### Build a static version

```bash
npm run build      # type-checks, then writes the site to dist/
npm run preview    # serves dist/ at http://localhost:4173 to check it
```

`dist/` is a plain static site (HTML, JS, CSS and one `.wasm` file) that any static host can serve, for example
GitHub Pages, as long as `.wasm` files are served as `application/wasm`. If it is not served from the domain root,
build with `npx vite build --base=/your-sub-path/`.

### If it does not start

| Problem | Fix |
| --- | --- |
| `npm: command not found`, or an error about the Node version | Install Node.js 22.12+ and open a new terminal. |
| `Port 5173 is in use` | Another copy is already running: use it, or stop it with `Ctrl+C` in its terminal. Vite otherwise picks the next free port and prints it. |
| The page stays blank or says the geometry engine could not load | Use a recent browser, and reload with `Ctrl+Shift+R`. |
| Not reachable from another device | Start with `npm run dev -- --host` and open the firewall port (see above). |

## How it works

Picture the shadow SVG as the wall you hang the lamp on, with the lamp at the centre. A ray from the light
through a point of a wall lands on the mount wall; if the SVG is black there, that wall point is material,
otherwise it is a hole. Light grazing the wall tops reaches a square ring of half-size
`a·h/(h−w)` (with `a` the distance to the walls, `h` the light height, `w` the wall height). Everything beyond
that ring is lit, and everything inside it is hidden by the plate. **Shadow size %** scales the SVG relative to that
ring (100% = the SVG edge sits on the ring's outer edge). The *2D stencils* tab shows the ring over your SVG.

| Input | Meaning |
| --- | --- |
| Lamp (light) height | Height of the LED above the mount wall |
| Walls height | Height of the wall tops above the mount wall |
| Background size | Side of the square plate |
| Shadow size | SVG size relative to the area the walls can shade |
| Advanced | Plate/wall thickness, optional wall frame, tower and LED hole, relief depth, slot fit, detail |

### SVG rules

- **Black and white only**: other colours, gradients, embedded images, filters, masks and partial opacity are refused on upload.
- **No floating parts**: every black area must connect to the walls' base once projected, i.e. reach the inner edge
  of the shadow next to the plate. Walls have no frame by default, so only your black areas cast shadow (no outline).
  An optional *Wall frame* also holds shapes at the outer edge and corner diagonals, but casts its own outline. Otherwise the
  floating parts are shown in red in the *2D stencils* tab and a dialog offers what works: thin vertical
  **supports** (their shadow is a thin line pointing at the lamp), a **thin 1 mm border**, or, when the loose parts
  touch the next wall at a corner, the **one-body export** only. Specks under 0.3 mm² are dropped and you get a warning.
- Background SVG: black is raised by *Background relief* mm.
- **Proportions are kept**: a non-square SVG is scaled uniformly, centred and padded with white, whatever its
  `viewBox`, `width`/`height` or `preserveAspectRatio` say.

## Export

- **Parts (.zip of STL)**: plate + tower, and walls `N`, `E`, `S`, `W` laid flat, outside face up, plus assembly notes.
  Walls drop into slots in the plate. A notch in each wall's tab goes on the **left when seen from outside**.
- **One body (.stl)**: everything merged (no slots), to print upright.

## Tests

```bash
npm test                  # unit tests (Vitest)
npm run test:coverage     # unit tests with a coverage report in coverage/
npm run typecheck         # TypeScript only

npx playwright install --with-deps chromium   # once: the browser for end-to-end tests
npm run test:e2e          # Playwright, headless Chromium (starts its own server on port 5179)
```

If a dev server for this project is already running, Vite refuses to start a second one: point the end-to-end tests
at it instead with `BASE_URL=http://localhost:5173 npm run test:e2e`.

## Languages

The app is available in **English, French, Spanish and German**. It starts in your browser's language when it has it,
otherwise English, and the selector at the top of the sidebar switches language at any time (the choice is remembered
in a cookie).

Each language is one file in [`src/i18n/locales/`](src/i18n/locales): `en.json`, `fr.json`, `es.json`, `de.json`.
Adding a language is adding a file: copy `en.json` to `<code>.json`, translate the values and open a pull request.
See [CONTRIBUTING.md](CONTRIBUTING.md#add-or-improve-a-language).

## Layout

```
src/params.ts            parameters, defaults, validation
src/savedSettings.ts     settings and language remembered in cookies
src/i18n/                translation helpers; locales/ has one JSON file per language
src/geometry/            wall layout and light projection
src/raster/              SVG checks, rasterising, sampling
src/mask/                fields, marching squares, contours, floating-part detection
src/model/               stencils, relief, wall meshes, plate, whole lamp (solids: Manifold/WASM)
src/export/              STL + zip
src/view/                3D scene (with light & shadows) and 2D stencil view
src/ui/, src/main.ts     controls and wiring
```

## Licence

Copyright (c) 2026 the Shadow Lamp Generator contributors.

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-or-later):

- You may use, study, change and share this project.
- **Anything built from it must stay open source**: if you share a modified version, or let people use it over a
  network (for example as a website), you must publish its full source code under the same licence.
- Keep the copyright and licence notices.

For use in a closed-source or commercial product without these obligations, contact the authors for a separate
licence.
