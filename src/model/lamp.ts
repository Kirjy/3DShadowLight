import type { Manifold, Mat4 } from 'manifold-3d';
import type { BufferGeometry, Matrix4 } from 'three';
import { computeLayout, type LampLayout, type WallId } from '../geometry/projection';
import type { Polygon } from '../mask/contours';
import { type Msg, msg } from '../i18n';
import { type LampParams, validateParams } from '../params';
import type { LumImage } from '../raster/luminance';
import { buildReliefField } from './relief';
import { buildWallStencil, type WallStencil } from './wallStencil';
import { extrudePolygons, fieldToPolygons, flatWallGeometry, flatWallPolygons, wallPlacement } from './meshes';
import { buildPlate, plateManifold } from './plate';
import { type Kernel, kernel, toGeometry, withScope } from './kernel';
import { cornerHeldFloating } from './corners';

export interface WallPart {
  readonly id: WallId;
  /** Outline of the flat wall (lowest corner at the origin). */
  readonly polygons: readonly Polygon[];
  /** Printed flat, outside face up. */
  readonly flat: BufferGeometry;
  /** Moves `flat` to its place in the assembled lamp. */
  readonly placement: Matrix4;
}

export interface LampModel {
  readonly params: LampParams;
  readonly layout: LampLayout;
  readonly plate: BufferGeometry;
  readonly walls: readonly WallPart[];
  /** Background relief outlines on the plate, or null without a background SVG. */
  readonly relief: readonly Polygon[] | null;
}

export type StencilResult =
  | {
      readonly ok: true;
      readonly stencils: readonly WallStencil[];
      readonly specksRemoved: number;
      /** Struts added to hold loose parts (supportWidth > 0). */
      readonly supportsAdded: number;
    }
  | {
      readonly ok: false;
      readonly stencils: readonly WallStencil[];
      readonly errors: readonly Msg[];
      /** Every loose part is held by a neighbouring wall at a corner: the one-body export is printable. */
      readonly oneBodyPrintable: boolean;
    };

/** Step 1: compute the four stencils and check for floating parts. */
export function computeStencils(p: LampParams, shadow: LumImage): StencilResult {
  const paramErrors = validateParams(p);
  if (paramErrors.length > 0) return { ok: false, stencils: [], errors: paramErrors, oneBodyPrintable: false };

  const layout = computeLayout(p);
  const stencils = layout.walls.map((w) => buildWallStencil(w, layout, p, shadow));
  const specksRemoved = stencils.reduce((n, s) => n + s.specksRemoved, 0);
  const floating = stencils.filter((s) => s.floatingParts > 0);
  if (floating.length === 0) {
    return { ok: true, stencils, specksRemoved, supportsAdded: stencils.reduce((n, s) => n + s.supportsAdded, 0) };
  }

  const errors = [
    ...floating.map((s) =>
      msg('messages.floatingWall', { wall: s.wall.id, count: s.floatingParts, area: Math.round(s.floatingArea * 10) / 10 }),
    ),
    msg(p.frameWidth > 0 ? 'messages.floatingHintFrame' : 'messages.floatingHintNoFrame'),
  ];
  const corners = cornerHeldFloating(stencils, p);
  return { ok: false, stencils, errors, oneBodyPrintable: corners.floating > 0 && corners.heldAtCorners === corners.floating };
}

/** Step 2: build printable meshes from valid stencils. */
export function buildModel(p: LampParams, stencils: readonly WallStencil[], background: LumImage | null): LampModel {
  const layout = computeLayout(p);
  const relief = background ? fieldToPolygons(buildReliefField(layout, p, background)) : null;
  const plate = buildPlate(p, layout, { slots: true, relief });
  const walls = stencils.map((s): WallPart => {
    const polygons = flatWallPolygons(s.field);
    return {
      id: s.wall.id,
      polygons,
      flat: flatWallGeometry(polygons, p.wallThickness),
      placement: wallPlacement(s.wall, s.field, p.wallThickness),
    };
  });
  return { params: p, layout, plate, walls, relief };
}

/** One printable body: plate without slots, walls sunk into it and merged. */
export function buildFusedBody(model: LampModel): BufferGeometry {
  const { params: p, layout } = model;
  const k = kernel();
  return withScope((keep) => {
    const plate = plateManifold(k, keep, p, layout, { slots: false, relief: model.relief });
    const walls = model.walls.map((wall) => {
      const flat = extrudePolygons(k, keep, wall.polygons, p.wallThickness);
      const length = layout.walls.find((w) => w.id === wall.id)?.length ?? 0;
      const joined = SHORT_WALLS.has(wall.id) ? extendEnds(k, keep, flat, length, p) : flat;
      return keep(joined.transform(wall.placement.elements as unknown as Mat4));
    });
    return toGeometry(keep(k.Manifold.union([plate, ...walls])));
  });
}

/** E and W end against the inner faces of N and S. */
const SHORT_WALLS: ReadonlySet<WallId> = new Set(['E', 'W']);

/** Thickness of the end slice that is stretched: far thinner than a sample, so it holds only the end edge. */
const END_SLICE = 0.05;

/**
 * Stretches a short wall's end edges half a wall thickness into the long walls,
 * so the walls overlap (and truly fuse) at the corners instead of only touching.
 * Only the profile at the very end is extended: material that stops short of
 * the end is not copied out.
 */
function extendEnds(k: Kernel, keep: <O extends { delete(): void }>(o: O) => O, flat: Manifold, length: number, p: LampParams): Manifold {
  const d = p.wallThickness / 2;
  const stretch = (d + END_SLICE) / END_SLICE;
  const slice = (x: number): Manifold => {
    const slab = keep(keep(k.Manifold.cube([END_SLICE, p.wallHeight * 2, p.wallThickness * 3])).translate([x, -p.wallHeight / 2, -p.wallThickness]));
    return keep(keep(flat.intersect(slab)).translate([-x, 0, 0]));
  };
  // [L − e, L] → [L − e, L + d] and [0, e] → [−d, e].
  const end = keep(keep(slice(length - END_SLICE).scale([stretch, 1, 1])).translate([length - END_SLICE, 0, 0]));
  const start = keep(keep(keep(slice(0).translate([-END_SLICE, 0, 0])).scale([stretch, 1, 1])).translate([END_SLICE, 0, 0]));
  return keep(k.Manifold.union([flat, end, start]));
}
