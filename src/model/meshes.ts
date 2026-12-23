import type { Manifold } from 'manifold-3d';
import { type BufferGeometry, Matrix4, Vector3 } from 'three';
import type { Field } from '../mask/grid';
import { traceContours } from '../mask/marchingSquares';
import { contoursToPolygons, type Polygon } from '../mask/contours';
import type { WallFrame } from '../geometry/projection';
import { crossSection, type Kernel, kernel, toGeometry, withScope } from './kernel';
import { msg, TranslatableError } from '../i18n';

/** Simplification tolerance and minimum loop area, relative to the sample step. */
const TOLERANCE_RATIO = 0.15;
const MIN_AREA_RATIO = 0.5;

export function fieldToPolygons(field: Field): Polygon[] {
  const step = Math.min(field.dx, field.dy);
  return contoursToPolygons(traceContours(field), step * TOLERANCE_RATIO, step * step * MIN_AREA_RATIO);
}

export function translatePolygons(polys: readonly Polygon[], dx: number, dy: number): Polygon[] {
  const move = (c: Polygon['outer']): Polygon['outer'] => c.map(([x, y]) => [x + dx, y + dy] as const);
  return polys.map((p) => ({ outer: move(p.outer), holes: p.holes.map(move) }));
}

/** Extrudes polygons along +z from z = 0 to z = depth. */
export function extrudePolygons(k: Kernel, keep: <O extends { delete(): void }>(o: O) => O, polys: readonly Polygon[], depth: number): Manifold {
  return keep(keep(crossSection(k, polys)).extrude(depth));
}

/**
 * Outline of a wall printed flat: outside face up, s along x, height along y,
 * with its lowest corner at the origin.
 */
export function flatWallPolygons(field: Field): Polygon[] {
  const polys = fieldToPolygons(field);
  if (polys.length === 0) throw new TranslatableError(msg('errors.emptyWall'));
  return translatePolygons(polys, -field.x0, -field.y0);
}

/** A wall printed flat, `thickness` thick along z. */
export function flatWallGeometry(polys: readonly Polygon[], thickness: number): BufferGeometry {
  return withScope((keep) => toGeometry(extrudePolygons(kernel(), keep, polys, thickness)));
}

/** Moves a flat wall to its place in the assembled lamp. */
export function wallPlacement(wall: WallFrame, field: Field, thickness: number): Matrix4 {
  const tangent = new Vector3(wall.tx, wall.ty, 0);
  const up = new Vector3(0, 0, 1);
  const normal = new Vector3(wall.nx, wall.ny, 0);
  const basis = new Matrix4().makeBasis(tangent, up, normal);
  basis.setPosition(normal.clone().multiplyScalar(wall.offset));
  const local = new Matrix4().makeTranslation(field.x0, field.y0, -thickness / 2);
  return basis.multiply(local);
}
