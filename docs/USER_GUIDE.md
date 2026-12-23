# Shadow Lamp Generator: User Guide

## 1. Start the app

You need Node.js 22.12 or later. In the project folder:

```bash
npm install                 # once
npm run dev                 # this computer: http://localhost:5173
npm run dev -- --host       # also reachable from other computers on the network
```

From another computer, open the "Network" address Vite prints (for example `http://192.168.x.y:5173`).
If it does not load, allow port 5173 in the firewall.

The app opens in your browser's language (English, French, Spanish or German, otherwise English). Change it with
the selector at the top of the sidebar; your choice is remembered.

## 2. Draw your shadow SVG

Picture the SVG as **the wall around the lamp, seen from the front, with the lamp at the centre**.

- **Black = shadow, white = light.** No other colours, no gradients, no embedded images, no partial transparency.
- **Keep the centre black.** The plate hides the middle of the picture, and the bottom of the walls shades a band
  just outside it. Black shapes that grow outward from a black centre are always attached.
- **Every black shape must reach the inner edge of the shadow area** (next to the plate), where the walls stand.
  The walls have no frame, so nothing else holds a shape, and only your black areas cast shadow.
  A star or moon on its own would be a loose piece of plastic. Connect it with a thin black line toward the centre.
- **Optional wall frame.** Setting *Wall frame* (Advanced) above 0 adds solid bands at the top and ends of each wall.
  They also hold shapes touching the outer edge or the corner diagonals, and stiffen the walls, but they cast a
  square outline and corner lines that are not in your SVG. Consider one for tall walls with large holes.
- **If some shapes are loose anyway**, Generate shows them in red and asks how to hold them. Only the options that
  work are offered:
  - **Add supports**: a thin vertical strut (1 mm, *Supports for loose parts* in Advanced) holds each loose shape
    from below. Its shadow is a thin line pointing at the lamp, like a ray of light. Struts are orange in the 2D view.
  - **Add a thin border**: a 1 mm wall frame, when it holds every loose shape (shapes touching the outer edge).
  - **Export as one body**: when the loose shapes touch the next wall at a corner, the walls hold them once merged.
    The model is built, but only the *One body* download is available.
  - **I will fix my SVG**: nothing changes.
- **Proportions are kept.** A non-square SVG is scaled to fit and centred, and the leftover margins count as white.
  Nothing is stretched.
- **Detail near the outer edge gets compressed.** Light reaching far out passes near the wall tops, so large areas
  far from the lamp come from small areas at the top of the walls. Avoid very fine detail there.

Open the **2D stencils** tab while you work. It shows your SVG on the wall, the plate (blue) and the area the walls
can shade (orange dashes), and it updates as you change settings.

## 3. Background relief SVG

Black areas are raised on the plate's front face by *Background relief* (2 mm by default). The SVG covers the
square inside the walls. **None** gives a flat plate. The rules on colours and proportions are the same as for the
shadow SVG. Floating shapes are fine here because everything sits on the plate.

## 4. Settings

| Setting | Effect |
| --- | --- |
| Lamp (light) height | Higher light: the shadow spreads less far, with less distortion. |
| Walls height | Taller walls: the shadow reaches further out (ring size `a·h/(h−w)`). |
| Background size | Plate size and lamp footprint. |
| Shadow size | Scales your SVG against the area the walls can shade. 100 % fills it, less leaves a lit border, more crops the SVG's edges. |
| Advanced | Thickness of plate and walls, optional wall frame (0 = none), tower, LED hole, relief depth, slot fit, detail. |
| Lamp socket depth / diameter | Optional. With a depth above 0, the tower tip gets a wider socket for your lamp's base, which rests on the ledge at that depth instead of sliding down. Measure the base and add about 0.3 mm to its diameter for clearance. |

**When the drawing no longer fits.** If you enlarge *Shadow size* until the drawing reaches past what the walls
can shade, the app asks (half a second after you stop changing it) whether to update other settings. **Update settings** keeps the drawing's size on the wall
and makes the walls taller so they reach it (and raises the lamp too if needed); the % then goes down, because it is
measured against the new, larger reach. **Keep my settings** leaves everything as it is and the edges of the drawing
are cut off; a warning with a **Make it fit…** link stays in the sidebar until you fix it.

**Saved settings.** Your settings are remembered in a cookie in this browser and restored the next time you open
the app (only valid settings are saved). **Reset to defaults** also resets what is remembered. The uploaded SVGs are
not saved: upload them again after a reload. Each browser and computer keeps its own settings.

Heights are measured from the wall the lamp hangs on. If a value can't work (for example the light lower than the
walls), the reason appears under **Generate** and the button is disabled.

## 5. Generate and check

Click **Generate**.

- **Success:** the *3D model* tab shows the lamp. Drag to orbit, scroll to zoom, right-drag to pan.
- **Light & shadows:** turn the room dark and light the LED. The shadow on the wall comes from the real wall
  geometry, so this is what you will get.
- **Floating parts:** generation stops, the *2D stencils* tab opens and the loose pieces are red. Fix the SVG or
  change *Shadow size*, then generate again.
- **Out of date:** if you change a setting after generating, a banner reminds you to generate again.

## 6. Export, print, assemble

- **Parts (.zip of STL):** the plate with its tower, plus the 4 walls laid flat. Print the walls flat, outside face
  up, exactly as exported.
- **One body (.stl):** everything merged, without slots, printed upright. It needs no assembly, but its thin
  walls with holes are harder to print.

Assembling the parts:

1. Walls **N** (top) and **S** (bottom) run the full width; **E** (right) and **W** (left) fit between them.
2. Each wall has a small notch at one end of its tab. **Seen from outside the lamp, the notch must be on the left.**
   Otherwise that wall's shadow is mirrored.
3. Push the tabs into the slots in the plate; glue if needed.
4. Feed the LED wires down the tower and out through the groove on the back of the plate. The bottom wall (S) has
   an opening in its tab where it crosses the groove, so the wire can pass under it.
5. Use a wide-angle LED whose emitting point sits about *LED above tower tip* (5 mm) above the tower. With a lamp
   socket, push the lamp's base into it until it rests on the ledge.
6. Hang the plate flat against the wall.

## 7. Troubleshooting

| Problem | Fix |
| --- | --- |
| "Only black and white are allowed" | Recolour everything to pure black (#000) or white (#fff). Remove gradients, images and transparency. |
| "N floating parts" | Pick an option in the dialog (supports, thin border, or one body), or connect the red shapes to the inner edge of the shadow area. |
| A square outline and corner lines around the shadow | That is the wall frame: set *Wall frame* to 0. |
| "Detail is too fine for this size" | Increase *Detail (sample step)* to the value shown. |
| Shadow looks mirrored on one side | That wall is in back to front: put its notch on the left, seen from outside. |
| Page unreachable from another computer | Start with `npx vite --host` and allow port 5173 in the firewall. |
