import type { WallId } from '../geometry/projection';
import { labelComponents } from '../mask/components';
import type { LampParams } from '../params';
import type { WallStencil } from './wallStencil';

/** Walls around the lamp: each one's +s end meets the next one's −s end. */
const RING: readonly WallId[] = ['E', 'N', 'W', 'S'];
/** N and S run the full width; E and W end against their inner faces. */
const LONG: ReadonlySet<WallId> = new Set(['N', 'S']);

export interface CornerReport {
  /** Floating parts over all walls. */
  readonly floating: number;
  /** Of those, how many are held once the walls are joined at the corners (one-body export). */
  readonly heldAtCorners: number;
}

/**
 * Joins the walls' solid parts where they touch at the corners: the end
 * column of a short wall against the corner block (the last wall-thickness)
 * of the long wall, row by row. A part that floats in its own wall may then be
 * held by the neighbouring wall, which is enough for the one-body export.
 */
export function cornerHeldFloating(stencils: readonly WallStencil[], p: LampParams): CornerReport {
  const found = RING.map((id) => stencils.find((s) => s.wall.id === id));
  const walls = found.filter((s): s is WallStencil => s !== undefined);
  if (walls.length !== RING.length) {
    return { floating: stencils.reduce((n, s) => n + s.floatingParts, 0), heldAtCorners: 0 };
  }

  const labels = walls.map((s) => labelComponents(s.field));
  const offsets: number[] = [];
  let total = 0;
  for (const l of labels) {
    offsets.push(total);
    total += l.count + 1;
  }
  const parent = Array.from({ length: total }, (_, i) => i);
  const find = (a: number): number => {
    let r = a;
    while (parent[r] !== r) r = parent[r];
    parent[a] = r;
    return r;
  };
  const id = (wall: number, idx: number): number => offsets[wall] + labels[wall].labels[idx];

  walls.forEach((_, a) => {
    const b = (a + 1) % walls.length;
    for (const [idxA, idxB] of cornerContacts(walls[a], walls[b], labels[a].labels, labels[b].labels, p.wallThickness)) {
      parent[find(id(a, idxA))] = find(id(b, idxB));
    }
  });

  // Floating parts are those with cells in their wall's floating mask; the others hold.
  const floatingIds = new Set<number>();
  const anchoredRoots = new Set<number>();
  walls.forEach((s, w) => {
    s.floatingMask.forEach((m, idx) => {
      if (labels[w].labels[idx] === 0) return;
      if (m) floatingIds.add(id(w, idx));
      else anchoredRoots.add(find(id(w, idx)));
    });
  });
  let held = 0;
  for (const f of floatingIds) if (anchoredRoots.has(find(f))) held++;
  return { floating: floatingIds.size, heldAtCorners: held };
}

/** Pairs of solid cells where wall a's +s end touches wall b's −s end. */
function cornerContacts(
  a: WallStencil,
  b: WallStencil,
  labelsA: Uint32Array,
  labelsB: Uint32Array,
  thickness: number,
): [number, number][] {
  const fa = a.field;
  const fb = b.field;
  if (fa.ny !== fb.ny) return [];
  // The long wall contributes its corner block; the short wall its end column.
  const blockColumns = (dx: number): number => Math.max(1, Math.ceil(thickness / dx));
  const aLong = LONG.has(a.wall.id);
  const colsA = aLong ? range(fa.nx - blockColumns(fa.dx), fa.nx) : [fa.nx - 1];
  const colsB = aLong ? [0] : range(0, blockColumns(fb.dx));
  const pairs: [number, number][] = [];
  for (let j = 0; j < fa.ny; j++) {
    for (const ia of colsA) {
      const idxA = j * fa.nx + ia;
      if (labelsA[idxA] === 0) continue;
      for (const ib of colsB) {
        const idxB = j * fb.nx + ib;
        if (labelsB[idxB] !== 0) pairs.push([idxA, idxB]);
      }
    }
  }
  return pairs;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
}
