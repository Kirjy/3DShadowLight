# Shadow Lamp Generator: Specifications

Version 0.1, 2026-12-20

## 1. Purpose

A web application that generates a 3D-printable **wall-mounted shadow lamp** from two black-and-white SVG
files, and previews the model and the shadows it casts before export.

The lamp consists of:

| Part | Description |
| --- | --- |
| Background (base plate) | Square plate fixed against the room wall ("mount wall"). Its front face may carry raised relief. |
| Tower | Hollow round column at the centre of the plate; an LED sits at its tip. The hollow is the wire channel. |
| Walls (×4) | Thin walls standing on the four edges of the plate. Their holes are computed so that the LED projects the shadow SVG onto the mount wall around the lamp. |

## 2. Glossary

| Term | Meaning |
| --- | --- |
| Mount wall | The room wall the lamp hangs on. Model plane `z = 0`. |
| Shadow SVG | Image of the desired light/shadow pattern on the mount wall, lamp at its centre. Black = shadow, white = light. |
| Background SVG | Image of the relief on the plate's front face. Black = raised. |
| Stencil | The pattern of material and holes cut in one wall. |
| Window | The part of a wall where the stencil is cut: everything above the base (inside the frame when there is one). |
| Base | Solid band at the bottom of each wall, standing in the slot. It always holds the stencil. |
| Frame | Optional solid bands at the top and ends of each wall (`frameWidth` > 0). Off by default, because they cast a square outline and corner lines that are not in the SVG. |
| Floating part | A piece of material in a wall that does not connect to the base (or the frame). |
| Projection ring | Square ring on the mount wall that light passing the windows can reach. |

## 3. Coordinate system

- Millimetres throughout.
- `x` right, `y` up as seen facing the mount wall; `z` out of the mount wall toward the viewer.
- The mount wall is `z = 0`; the plate's back face lies on it; the light is at `(0, 0, h)`.
- Walls are named by compass side as seen facing the lamp: **N** top (+y), **S** bottom (−y), **E** right (+x),
  **W** left (−x).
- SVG images are mapped with their centre on the lamp axis, SVG x → model x, SVG y (downward) → model −y.

## 4. Inputs

### 4.1 Parameters

All heights are measured from the mount wall.

| Key | Label | Default | Range | Unit | Group |
| --- | --- | ---: | --- | --- | --- |
| `lightHeight` (h) | Lamp (light) height | 90 | 20 – 400 | mm | Basic |
| `wallHeight` (w) | Walls height | 60 | 15 – 380 | mm | Basic |
| `plateSize` (S) | Background size | 150 | 60 – 400 | mm | Basic |
| `shadowScale` | Shadow size | 100 | 10 – 200 | % | Basic |
| `plateThickness` (Tp) | Plate thickness | 5 | 3 – 15 | mm | Advanced |
| `wallThickness` (t) | Wall thickness | 2 | 0.8 – 6 | mm | Advanced |
| `frameWidth` (f) | Wall frame (0 = none) | 0 | 0 – 15 | mm | Advanced |
| `supportWidth` | Supports for loose parts (0 = none) | 0 | 0 – 5 | mm | Advanced |
| `towerDiameter` | Tower diameter | 20 | 8 – 60 | mm | Advanced |
| `ledHoleDiameter` | LED / wire hole | 6 | 2 – 20 | mm | Advanced |
| `ledProtrusion` | LED above tower tip | 5 | 1 – 20 | mm | Advanced |
| `socketDepth` | Lamp socket depth (0 = none) | 0 | 0 – 100 | mm | Advanced |
| `socketDiameter` | Lamp socket diameter | 10 | 2 – 58 | mm | Advanced |
| `reliefDepth` | Background relief | 2 | 0.4 – 10 | mm | Advanced |
| `slotDepth` | Slot depth | 2.5 | 1 – 10 | mm | Advanced |
| `slotClearance` (c) | Slot clearance | 0.3 | 0 – 1 | mm | Advanced |
| `resolution` | Detail (sample step) | 0.25 | 0.1 – 1 | mm | Advanced |

### 4.2 Parameter validation

Generation is disabled, and every failing rule is listed, when:

| ID | Rule |
| --- | --- |
| P1 | Any value is outside its range or not a number. |
| P2 | `h < w + 5`: the light must be at least 5 mm above the wall tops. |
| P3 | `slotDepth ≥ Tp − 1`: at least 1 mm of plate must remain under a slot. |
| P4 | `w − Tp − bottomBand − f < 5`: the window must be at least 5 mm tall. |
| P5 | `ledHoleDiameter ≥ towerDiameter − 2`. |
| P6 | `towerDiameter > S / 2`. |
| P7 | `h − ledProtrusion ≤ Tp + 5`: the tower would be too short. |
| P8 | `max(S², S·w) / resolution² > 4 000 000`: sample grid too large; the message gives the smallest usable step. |
| P9 | Only when `socketDepth > 0`: `socketDiameter ≤ ledHoleDiameter`, `socketDiameter > towerDiameter − 2`, or `socketDepth > h − ledProtrusion − Tp − 2`. |
| P10 | `0 < supportWidth < 0.6`: struts that thin do not print. |

`bottomBand = max(f, reliefDepth + 1)`, so the relief never blocks light heading for the window.

### 4.3 SVG files

| ID | Requirement |
| --- | --- |
| S1 | Shadow SVG is required; a default (forest) is provided. Background SVG is optional; a default (mandala) is provided and **None** removes the relief. |
| S2 | Upload by file picker or drag and drop; maximum 5 MB. |
| S3 | **Two colours only.** Allowed colour values: `black`, `white`, `#000`, `#000000`, `#fff`, `#ffffff` (with optional opaque alpha), `rgb(0,0,0)`, `rgb(255,255,255)` (also in %), `none`, `transparent`, `currentColor`, `inherit`. Checked in presentation attributes, inline `style`, and `<style>` sheets, for `fill`, `stroke`, `color`, `stop-color`, `flood-color`, `lighting-color`. |
| S4 | Refused elements (with or without a namespace prefix): `image`, `foreignObject`, `linearGradient`, `radialGradient`, `filter`, `mask`, `pattern`. |
| S5 | `opacity`, `fill-opacity`, `stroke-opacity` must be fully opaque (≥ 0.999) or fully transparent (≤ 0.001). |
| S6 | A refused file is not used; the previous SVG stays active and the reasons are listed under the upload box. |
| S7 | Transparent areas count as white. |
| S8 | SVGs are rendered only through `<img>` from blob URLs, never inserted into the page, so scripts in them never run. |

### 4.4 SVG proportions

| ID | Requirement |
| --- | --- |
| R1 | The drawing is **never stretched**: one SVG unit across equals one unit down. |
| R2 | The drawing area is the `viewBox`; without one, the absolute `width` × `height` (px, in, cm, mm, Q, pt, pc); without both, the bounding box of the drawn content. |
| R3 | The root's `preserveAspectRatio` is overridden to `xMidYMid meet`, so files declaring `none` are not distorted. |
| R4 | The drawing area is scaled uniformly to fit a square, centred, and padded with white (light / no relief). |
| R5 | Upload thumbnails use the same scaling as the model. |

## 5. Geometry

### 5.1 Layout

```
a  = S/2 − 2 − t/2                       wall mid-plane distance from the axis
wallBottom   = Tp − slotDepth            bottom of the wall tabs (inside the slots)
windowBottom = Tp + bottomBand
windowTop    = w − f
R_out = a · h / (h − w)                  outer half-size of the projection ring
R_in  = a · h / (h − windowBottom)       inner half-size of the projection ring
D     = 2 · R_out · shadowScale / 100    side of the shadow SVG on the mount wall
q     = a − t/2 − c/2 − 1.5              half-size of the relief area
```

- Walls N and S are `2a + t` long and run the full width; E and W are `2a − t` long and fit between them.

### 5.2 Wall stencils

For every sample `(s, z)` of a wall (`s` along the wall, increasing to the right of a viewer standing outside the
lamp; `z` height), on a grid of step `resolution`:

1. **Notch**: `s < −L/2 + 3` and `z < wallBottom + 0.6·slotDepth` → empty (orientation mark, hidden in the slot).
   **Wire passage** (wall S only): `|s| < ledHoleDiameter/2 + 0.5` and `z < Tp/2 + 0.5` → empty, so the tab never
   blocks the cable groove when the slot reaches it.
2. **Base and frame**: `z < windowBottom`, `z > windowTop` or `|s| > L/2 − f` → solid, anchor. With `f = 0`
   (default) only the base remains: `windowTop = w` and the wall's top and ends follow the SVG.
3. **Window**: the ray from the light through the wall point meets the mount wall at
   `P = (a·n + s·τ) · h / (h − z)`, with `n` the wall's outward normal and `τ = ẑ × n`.
   The shadow SVG is sampled (bilinear) at `P`; luminance < 0.5 → solid, otherwise a hole.
   Points beyond the SVG count as white.

Consequences: the inner edge of the ring is shaded by the base. With a frame, the outer edge is also shaded by the
top band and the corner diagonals by the end bands; without one (default), only the SVG's black areas cast shadow
there. Everything beyond `R_out` is lit. Everything within the plate is hidden by it.

### 5.3 Floating parts

| ID | Requirement |
| --- | --- |
| F1 | Solid samples are grouped by 4-connectivity (diagonal contact does not connect). |
| F2 | A group that contains no base (or frame) sample is floating. Without a frame, every black shape must therefore reach the inner edge of the shadow, next to the plate. |
| F3 | Floating groups smaller than 0.3 mm² are removed; the user is warned with their count. |
| F4 | Any larger floating group **blocks generation**: the error names each wall, part count and area, the 2D view opens and shows the parts in red, and export stays disabled. |
| F5 | Right after, a dialog offers the ways to hold the parts that actually work, and **I will fix my SVG** (keeps F4). |
| F6 | **Add supports** (always offered): sets `supportWidth` to 1 mm and generates again. For each floating group, a vertical strut `supportWidth` wide runs from the group's lowest cell, in the column where the drop is shortest, down to the first solid below (the base or another group, which gets its own strut). Vertical struts project to thin lines pointing at the lamp: on the mount wall, heights are stretched by `a·h/(h−z)²` and widths only by `h/(h−z)`. Struts are shown in orange. |
| F7 | **Add a thin border** (offered when `frameWidth < 1` and a 1 mm frame alone holds every group): sets `frameWidth` to 1 mm and generates again. |
| F8 | **Export as one body** (offered when every floating group touches material of the neighbouring wall at a corner, i.e. the short wall's end column and the long wall's last wall-thickness of columns, on the same row, joined transitively to anchored material): builds the model as it is; **Parts** export is disabled, **One body** is enabled. |

### 5.4 Meshes

- Outlines: marching squares (iso-level 0, saddles resolved to keep diagonal solids apart, consistent with F1),
  simplified with Ramer–Douglas–Peucker at 0.15 × step, loops below 0.5 × step² dropped, holes nested in the
  smallest enclosing outline.
- Walls: outlines extruded by `t`. Exported flat: outside face up (+z), `s` along +x, height along +y.
- Plate: box `S × S × Tp`, minus four slots (`t + c` wide, `slotDepth` deep, centred on the wall mid-planes),
  plus relief (outlines of the background SVG over `[−q, q]²`, raised `reliefDepth`, sunk 0.2 mm into the plate),
  plus tower, minus the LED channel (through the plate), minus a cable groove on the back
  (`ledHoleDiameter` wide, `Tp / 2` deep, from the centre to the bottom edge).
- Tower: hollow (`ledHoleDiameter`) column of `towerDiameter`, top at `h − ledProtrusion`. Its tip narrows to the
  bore radius + 1.2 mm along a slope of `0.9 · a / (h − windowBottom)`, so it never shades the windows.
- **Lamp socket (optional)**: when `socketDepth > 0`, the top `socketDepth` mm of the tower are bored to
  `socketDiameter`. The step down to the wire hole is a ledge the lamp's base rests on, so the lamp cannot slide
  down the channel. With `socketDepth = 0` the wire hole runs straight to the top.
- All meshes are closed and outward-facing (manifold): every edge is shared by exactly two triangles, so slicers
  see solid material in every layer. Solid geometry uses Manifold (`manifold-3d`).

### 5.5 Making the drawing fit

The *extent* `e` is how far the shadow SVG's black content reaches from its centre, measured as a square
(`max(|dx|, |dy|)`), as a fraction of the image side (0 – 0.5). The walls can shade up to
`R_top = a · h / (h − w + f)` (the light grazing the top of the windows); beyond that is the top frame band, or, without a frame, light passing over the wall tops.

| ID | Requirement |
| --- | --- |
| G1 | The drawing **fits** when `e · D ≤ R_top`. |
| G2 | While it does not fit, a warning states how far the drawing reaches and how far the walls shade, with a **Make it fit…** action. |
| G3 | **0.5 s after the last change** to *Shadow size* (and only once the slider is released), if the drawing does not fit, a dialog asks whether to update other settings. It lists every setting that would change with its old and new value. |
| G4 | **Update settings**: keep the drawing's size on the wall `D`; raise the walls to `w = ⌈h + f − a·h / (e·D)⌉`, keeping the light at least `g = min(h − w, 15)` mm above them; if that is not enough, set `h = ⌈e·D·(g + f) / a⌉` and `w = h − g`; then set *Shadow size* to `⌊D / (2·R_out) · 100⌋` % for the new heights. |
| G5 | **Keep my settings**: nothing changes; the warning (G2) stays. |
| G6 | If no setting within range satisfies G4 (or the result fails validation), no dialog is shown; the warning says so and suggests a smaller shadow size (and a narrower wall frame when there is one). |
| G7 | Changing settings programmatically (G4, Reset) never opens the dialog. |

## 6. Outputs

| ID | Output |
| --- | --- |
| O1 | **Parts (.zip)**: `base_plate_with_tower.stl`, `wall_N.stl`, `wall_E.stl`, `wall_S.stl`, `wall_W.stl` (binary STL, mm) and `README.txt` with assembly notes. |
| O2 | **One body (.stl)**: `shadow-lamp-one-body.stl`, plate without slots merged with the four walls. The E and W walls' end profiles are extended half a wall thickness into N and S, so the walls overlap and fuse at the corners. |
| O3 | Assembly rule: each wall's notch is on the **left when seen from outside** the lamp; otherwise the shadow is mirrored. |

## 7. User interface

| ID | Requirement |
| --- | --- |
| U1 | Sidebar: uploads (with Default / None), basic parameters, collapsible Advanced parameters, Reset to defaults, Generate, messages, export buttons. |
| U2 | Each parameter has a slider and a number box kept in sync; an emptied or invalid number box reverts to the value in use. |
| U3 | **3D model** tab: orbitable view of the assembled lamp on the mount wall, shown after Generate. |
| U4 | **Light & shadows** toggle: dark room, point light at the LED position casting shadows from the walls onto the plate and mount wall. |
| U5 | **2D stencils** tab: the shadow SVG on the mount wall with the plate and projection ring drawn over it (updates live), and the four unfolded walls as seen from outside, floating parts in red. |
| U6 | A banner says the model is out of date when settings change after generation, including changes made while generating. |
| U7 | Buttons are disabled while busy; a spinner covers long operations; exports are disabled until a model exists. |
| U8 | Valid parameters are saved in the cookie `shadowLampSettings` (JSON `{v: 2, p: parameters}`; a version 1 cookie is read without its `frameWidth`, from when the frame was always on, `Path=/`, `SameSite=Lax`, one year, `Secure` over HTTPS) on every change, and restored when the page loads. The cookie is untrusted: unknown keys are dropped, missing keys take their default, and any value outside its slider range or a combination failing P1–P10 discards the whole cookie. SVGs are not saved (too large for a cookie). |
| U9 | The interface is available in English, French, Spanish and German, one JSON file per language in `src/i18n/locales/`. The language is the one saved in the cookie `shadowLampLanguage`, else the first browser language available, else English. A selector switches it live: page text, parameter labels, messages, warnings, dialogs, 2D view titles and new exports' assembly notes. A key missing in a language falls back to English. Numbers are formatted for the language. |

## 8. Non-functional requirements

| ID | Requirement |
| --- | --- |
| N1 | Runs fully in the browser; uploads and models never leave the user's machine. |
| N2 | Default model generates in about 2 s and the fused body in about 2.5 s on a desktop. |
| N3 | Rasters are 2048 × 2048; only the rasters of SVGs currently in use are cached. |
| N4 | Targets current browsers with WebGL; tested automatically in Chromium only. |
| N5 | Source files under 800 lines; unit test line coverage above 80 %. |

## 9. Acceptance criteria

| ID | Test |
| --- | --- |
| A1 | With defaults, Generate succeeds with no error, shows the 3D model, and both exports download. |
| A2 | An SVG using a colour other than black or white is refused with the colour named. |
| A3 | A shadow SVG with a black dot that touches nothing is refused; the dot is shown in red; export is disabled. |
| A4 | A lamp height less than 5 mm above the walls shows an error and disables Generate. |
| A5 | A circle in a non-square SVG stays round (width/height between 0.95 and 1.05) for every sizing in R2, and with `preserveAspectRatio="none"`. |
| A6 | In the light preview, the shadow on the mount wall matches the shadow SVG (not mirrored, not rotated). |
| A7 | Every exported STL (plate, four walls, one body) has zero open edges and positive volume, and the plate has material in every layer from 0 to its thickness. |
| A8 | With a socket, the tower's bore at the top equals `socketDiameter`, and the ledge at `socketDepth` below the top narrows to the wire hole. |
| A9 | Committing a shadow size at which the default drawing is cropped opens the dialog; accepting raises the walls, lowers the % and removes the warning, and Generate succeeds; declining keeps the value and shows the warning. A size that still fits opens no dialog. |
| A10 | With `slotDepth` reaching the cable groove, the S wall's tab is open over the groove; the other walls are not cut. |
| A13 | A dot in the middle of a wall opens the dialog with only **Add supports**; choosing it generates with 1 mm supports and enables both exports. A band along the outer edge also offers **Add a thin border**, which generates with a 1 mm frame. A blob on a corner diagonal held only on one side offers **Export as one body**: the model is built, Parts is disabled and the one-body STL downloads as a single solid. Cancelling keeps generation blocked. |
| A12 | With the default settings and a white SVG, no wall has material above its base (no outline, no corner lines); with a 3 mm frame, the top and end bands are solid. A shape touching only the outer edge floats without a frame and is held with one. |
| A11 | Changed settings are back after a reload, with no dialog opening; after Reset and a reload the defaults are back; a cookie with an out-of-range value is ignored. |
| A14 | In a French browser the app starts in French; choosing German translates the page and the error on screen at once, and German is still chosen after a reload. Every locale file has the same keys and placeholders as English. |

Automated by `npm test` (unit) and `npm run test:e2e` (Playwright), except A6, which is checked visually.

## 10. Known limitations

- Parts joined by a very thin neck (down to one sample, 0.25 mm by default) pass the floating check but may be too
  weak to print.
- With a frame (`frameWidth` > 0), its bands cast a square border and corner diagonals around the shadow; without
  one, walls are held only by their base, so they are less stiff and every shape must grow from the inner edge.
- The light preview ignores shadows cast by the tower and relief.
- The LED must be wide-angle and stand above the tower tip; the model assumes a point light at `h`.
