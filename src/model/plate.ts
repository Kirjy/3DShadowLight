import type { Manifold } from 'manifold-3d';
import type { BufferGeometry } from 'three';
import type { LampLayout } from '../geometry/projection';
import type { Polygon } from '../mask/contours';
import type { LampParams } from '../params';
import { crossSection, type Kernel, kernel, toGeometry, withScope } from './kernel';

const TOWER_SEGMENTS = 64;
const TOWER_TOP_WALL = 1.2;
/** Parts that are joined overlap by this much, so the union is clean. */
const OVERLAP = 0.2;
const TAPER_SAFETY = 0.9;

export interface PlateOptions {
  /** Cut slots for the walls (separate parts) or leave the face flat (fused body). */
  readonly slots: boolean;
  /** Background relief outlines (black areas), in plate coordinates, or null. */
  readonly relief: readonly Polygon[] | null;
}

type Keep = <O extends { delete(): void }>(o: O) => O;

/** Base plate with tower, LED/wire channel, back cable groove, slots and relief. */
export function buildPlate(p: LampParams, layout: LampLayout, opts: PlateOptions): BufferGeometry {
  return withScope((keep) => toGeometry(plateManifold(kernel(), keep, p, layout, opts)));
}

/** The plate as a manifold; every intermediate object is handed to `keep` for freeing. */
export function plateManifold(k: Kernel, keep: Keep, p: LampParams, layout: LampLayout, opts: PlateOptions): Manifold {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): Manifold =>
    keep(keep(k.Manifold.cube([w, h, d], true)).translate([x, y, z]));

  let solids: Manifold[] = [box(p.plateSize, p.plateSize, p.plateThickness, 0, 0, p.plateThickness / 2)];
  solids.push(towerManifold(k, keep, p, layout));
  if (opts.relief && opts.relief.length > 0) {
    const section = keep(crossSection(k, opts.relief));
    const raised = keep(section.extrude(p.reliefDepth + OVERLAP));
    solids.push(keep(raised.translate([0, 0, p.plateThickness - OVERLAP])));
  }
  const body = keep(k.Manifold.union(solids));
  solids = [];

  const cuts: Manifold[] = [channel(k, keep, p), cableGroove(p, layout, box)];
  if (opts.slots) cuts.push(...slotBoxes(p, layout, box));
  return keep(k.Manifold.difference([body, ...cuts]));
}

function slotBoxes(p: LampParams, layout: LampLayout, box: (...a: [number, number, number, number, number, number]) => Manifold): Manifold[] {
  const outer = layout.wallOffset + p.wallThickness / 2 + p.slotClearance / 2;
  const inner = layout.wallOffset - p.wallThickness / 2 - p.slotClearance / 2;
  const width = outer - inner;
  const mid = (outer + inner) / 2;
  const depth = p.slotDepth + 1;
  const z = p.plateThickness - p.slotDepth + depth / 2;
  return [
    box(width, 2 * outer, depth, mid, 0, z),
    box(width, 2 * outer, depth, -mid, 0, z),
    box(2 * outer, width, depth, 0, mid, z),
    box(2 * outer, width, depth, 0, -mid, z),
  ];
}

/** Profile of the tower in (radius, height), counter-clockwise, ready to revolve. */
export function towerProfile(p: LampParams, layout: LampLayout): [number, number][] {
  const rHole = p.ledHoleDiameter / 2;
  const rBody = p.towerDiameter / 2;
  const hasSocket = p.socketDepth > 0;
  // Bore at the very top: the lamp socket when there is one, else the wire hole.
  const rBore = hasSocket ? p.socketDiameter / 2 : rHole;
  const rTip = Math.min(rBody, rBore + TOWER_TOP_WALL);
  const zTop = p.lightHeight - p.ledProtrusion;
  const zBase = p.plateThickness - OVERLAP;
  // Radius allowed per mm below the light before the tower casts a shadow on the window.
  const slope = (TAPER_SAFETY * layout.wallOffset) / (p.lightHeight - layout.windowBottom);
  const taperLength = Math.max(0, (rBody - rTip) / slope);
  const zShoulder = Math.max(zBase + 1, zTop - taperLength);
  // Inner wall from the top down: socket, ledge, then the wire hole.
  const zLedge = zTop - p.socketDepth;
  const bore: [number, number][] = hasSocket
    ? [[rBore, zTop], [rBore, zLedge], [rHole, zLedge]]
    : [[rHole, zTop]];
  return [...bore, [rHole, zBase], [rBody, zBase], [rBody, zShoulder], [rTip, zTop]];
}

/**
 * Hollow tower whose tip tapers so it never blocks light heading for the
 * lowest part of the stencil windows.
 */
function towerManifold(k: Kernel, keep: Keep, p: LampParams, layout: LampLayout): Manifold {
  const section = keep(new k.CrossSection([towerProfile(p, layout)]));
  return keep(section.revolve(TOWER_SEGMENTS));
}

export function towerGeometry(p: LampParams, layout: LampLayout): BufferGeometry {
  return withScope((keep) => toGeometry(towerManifold(kernel(), keep, p, layout)));
}

/** LED / wire channel, through the plate and up the tower. */
function channel(k: Kernel, keep: Keep, p: LampParams): Manifold {
  const r = p.ledHoleDiameter / 2;
  return keep(keep(k.Manifold.cylinder(p.lightHeight + 2, r, r, TOWER_SEGMENTS)).translate([0, 0, -1]));
}

/** Groove on the back so the LED wire can leave through the bottom edge. */
function cableGroove(p: LampParams, layout: LampLayout, box: (...a: [number, number, number, number, number, number]) => Manifold): Manifold {
  const depth = layout.cableGrooveTop;
  const length = p.plateSize / 2 + 1;
  return box(2 * layout.cableGrooveHalfWidth, length, depth + 1, 0, -length / 2, depth / 2 - 0.5);
}
