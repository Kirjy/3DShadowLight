# Shadow Lamp Generator: Architecture

Single-page app built with Vite and TypeScript. Three.js handles rendering and STL export, Manifold
(`manifold-3d`, WebAssembly) the solid geometry, and `fflate` the zip. Everything runs in the browser, with no backend.

## Pipeline

```
SVG text ──checkSvg──▶ accepted SVG
          ──declaredBox / measureContent──▶ drawing area (keeps proportions)
          ──rasterizeSvg──▶ LumImage 2048² (0 = black, 1 = white)

LampParams ──validateParams──▶ errors | ok
           ──computeLayout──▶ LampLayout (wall frames, ring, image side)

LumImage + layout ──buildWallStencil ×4──▶ Field (solid > 0) + floating report
                    computeStencils ──▶ ok | errors (floating parts block here)

Field ──traceContours──▶ loops ──contoursToPolygons──▶ polygons ──ExtrudeGeometry──▶ wall mesh
Background LumImage ──buildReliefField──▶ Field ──▶ relief mesh
buildPlate: (slab + tower + relief) − channel − cable groove − slots   (Manifold)
buildModel ──▶ LampModel { plate, walls (flat + placement), relief }

LampModel ──LampScene──▶ 3D preview (studio or light & shadows)
          ──partFiles / zipFiles──▶ parts .zip
          ──buildFusedBody──▶ one-body .stl
```

## Modules

| Path | Responsibility |
| --- | --- |
| `src/params.ts` | Parameter type, defaults, UI specs, validation |
| `src/savedSettings.ts` | Saves valid parameters and the chosen language in cookies and reads them back, validating the untrusted cookies |
| `src/i18n/index.ts` | Translations: loads every `locales/*.json`, looks up dotted keys with English fallback, fills `{placeholders}` (numbers formatted for the language), picks plural forms with `Intl.PluralRules`, notifies listeners on a language change |
| `src/i18n/dom.ts` | Applies the language to the page: `data-i18n` (text) and `data-i18n-attr` (attributes), `<title>`, `<html lang>` |
| `src/i18n/locales/*.json` | One file per language; the file name is the language code |
| `src/geometry/projection.ts` | Lamp layout, wall frames, light projection, image mapping |
| `src/geometry/fit.ts` | Drawing extent, fit check, plan of new heights keeping the size on the wall |
| `src/raster/svgValidate.ts` | Two-colour and element checks |
| `src/raster/svgBox.ts` | Drawing area detection, uniform-scaling rewrite of the SVG root |
| `src/raster/svgRaster.ts` | Rendering an SVG to a `LumImage` via `<img>` and canvas |
| `src/raster/luminance.ts` | `LumImage`, bilinear sampling, RGBA to luminance |
| `src/mask/grid.ts` | `Field` (cell-centred samples, empty border) |
| `src/mask/marchingSquares.ts` | Contour tracing, solid on the left |
| `src/mask/contours.ts` | Simplification, hole nesting, polygons |
| `src/mask/components.ts` | 4-connected labelling, floating parts, speck removal |
| `src/mask/supports.ts` | Vertical struts that hold floating parts (shortest drop to solid below) |
| `src/model/wallStencil.ts` | Wall field: notch, base, optional frame, projected window |
| `src/model/relief.ts` | Background relief field |
| `src/model/meshes.ts` | Polygons to extruded geometry, wall placement matrix |
| `src/model/kernel.ts` | Loads Manifold (WASM) once, frees its objects, converts manifolds to Three.js geometry |
| `src/model/plate.ts` | Plate, slots, tower (with optional lamp socket), channel, groove |
| `src/model/lamp.ts` | `computeStencils`, `buildModel`, `buildFusedBody` (walls overlap at the corners) |
| `src/model/corners.ts` | Whether floating parts are held by the neighbouring wall at a corner (one-body export) |
| `src/export/stl.ts` | Binary STL, zip, assembly notes, download |
| `src/view/scene.ts` | Three.js scene, orbit controls, light & shadows mode |
| `src/view/stencilView.ts` | 2D target and unfolded walls |
| `src/ui/controls.ts`, `src/ui/uploads.ts` | Parameter inputs (change and commit events), uploads and thumbnails |
| `src/ui/confirm.ts`, `src/ui/fitPrompt.ts` | Modal yes/no and multiple-choice dialogs; the "make it fit" question and crop warning |
| `src/ui/floatingPrompt.ts` | The loose-parts dialog: supports, thin border or one-body export, whichever works |
| `src/main.ts` | State, Generate, exports, tabs, messages |

## Key decisions

- **Raster, then contour.** SVG strokes, fills, transforms and text are left to the browser's renderer. The
  shapes are then turned back into outlines with marching squares. This handles any valid SVG, at the cost of
  sampling precision (the *Detail* setting).
- **One connectivity rule.** Floating-part detection and contour tracing both treat diagonal contact as
  disconnected, so a part reported as attached is attached in the mesh.
- **Proportions owned by the app.** The root `viewBox`, size and `preserveAspectRatio` are rewritten before
  rendering, so browser defaults (300 × 150) and `preserveAspectRatio="none"` cannot distort the drawing.
- **Manifold for all solids.** Plate, tower (revolved profile), relief, walls (extruded outlines) and the one-body
  union are built with Manifold, which guarantees closed, outward-facing meshes. The first version used
  `three-bvh-csg`: volumes were right but its output had thousands of open edges, and PrusaSlicer reported empty
  layers in the plate. Tests now check every exported part for zero open edges.
- **WASM memory.** Manifold objects live in WebAssembly memory and are not garbage collected; `withScope` frees
  every intermediate object after each build.
- **Tower taper.** The tower tip narrows along the steepest ray to the windows, so the tower never shades the
  stencils.
- **Security.** Uploaded SVGs are parsed with `DOMParser` and rendered only through `<img>` blob URLs. They are
  never inserted into the page, so scripts and event handlers in them never run.

## Tests

| Command | Scope |
| --- | --- |
| `npm test` | Unit tests (vitest, happy-dom): geometry, masks, contours, floating parts, models (closed, outward meshes), SVG checks and sizing, STL/zip |
| `npm run test:coverage` | The same, with coverage |
| `npm run test:e2e` | Playwright in headless Chromium: default generation and export (every downloaded STL closed), colour refusal, floating-part block, invalid dimensions, SVG proportions, fit prompt |

For end-to-end tests against an already running dev server: `BASE_URL=http://localhost:5173 npm run test:e2e`.

## Translations

Code below the user interface never builds sentences: it returns `Msg` values (`{key, vars}`) such as
`msg('validation.lightAboveWalls', { min: 5 })`, and errors it throws are `TranslatableError`s carrying one. The
interface renders them with `tr()` when it shows them and keeps the untranslated values, so a language change renders
the messages, warnings, dialogs and 2D view titles again without regenerating anything. Translations are only ever put
in the page as text (`textContent`), never as HTML, so a locale file cannot inject markup. `tests/i18n.test.ts` checks
that every locale has exactly the keys of `en.json` with the same placeholders, and that every key the code and the
page use exists.
