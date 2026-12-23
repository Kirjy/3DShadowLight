import { type Field, sampleX, sampleY, valueAt } from './grid';

export type Contour = ReadonlyArray<readonly [number, number]>;

/**
 * Traces the iso-0 lines of a field into closed loops, with solid material
 * always on the left. Outer boundaries therefore come out counter-clockwise
 * (positive area) and holes clockwise (negative area).
 * Saddle cells keep diagonal solid corners apart, matching 4-connectivity.
 */
export function traceContours(field: Field): Contour[] {
  const W = field.nx + 2;
  const next = new Map<number, number>();
  const points = new Map<number, readonly [number, number]>();

  for (let j = -1; j < field.ny; j++) {
    for (let i = -1; i < field.nx; i++) {
      addCellSegments(field, i, j, W, next, points);
    }
  }
  return linkLoops(next, points);
}

function addCellSegments(
  f: Field,
  i: number,
  j: number,
  W: number,
  next: Map<number, number>,
  points: Map<number, readonly [number, number]>,
): void {
  // Corners counter-clockwise from bottom-left; edge k joins corner k and k+1.
  const ci = [i, i + 1, i + 1, i];
  const cj = [j, j, j + 1, j + 1];
  const v = [0, 1, 2, 3].map((k) => valueAt(f, ci[k], cj[k]));
  const inside = v.map((x) => x > 0);
  if (inside.every((b) => b) || inside.every((b) => !b)) return;

  const exits: number[] = [];
  const enters: number[] = [];
  for (let k = 0; k < 4; k++) {
    const k1 = (k + 1) % 4;
    if (inside[k] === inside[k1]) continue;
    (inside[k] ? exits : enters).push(k);
  }
  for (const k of exits) {
    // Pair each exit with the entry into the same corner (isolate inside corners).
    const enter = enters.length === 1 ? enters[0] : (k + 3) % 4;
    const from = edgePoint(f, ci, cj, v, k, W);
    const to = edgePoint(f, ci, cj, v, enter, W);
    next.set(from.key, to.key);
    points.set(from.key, from.pt);
    points.set(to.key, to.pt);
  }
}

function edgePoint(
  f: Field,
  ci: number[],
  cj: number[],
  v: number[],
  k: number,
  W: number,
): { key: number; pt: readonly [number, number] } {
  const k1 = (k + 1) % 4;
  const t = v[k] / (v[k] - v[k1]);
  const xa = sampleX(f, ci[k]);
  const ya = sampleY(f, cj[k]);
  const xb = sampleX(f, ci[k1]);
  const yb = sampleY(f, cj[k1]);
  // Key the edge by its lower-left sample and direction so neighbours agree.
  const horizontal = cj[k] === cj[k1];
  const li = Math.min(ci[k], ci[k1]);
  const lj = Math.min(cj[k], cj[k1]);
  const key = ((lj + 1) * W + (li + 1)) * 2 + (horizontal ? 0 : 1);
  return { key, pt: [xa + (xb - xa) * t, ya + (yb - ya) * t] };
}

function linkLoops(next: Map<number, number>, points: Map<number, readonly [number, number]>): Contour[] {
  const loops: Contour[] = [];
  const visited = new Set<number>();
  for (const start of next.keys()) {
    if (visited.has(start)) continue;
    const loop: (readonly [number, number])[] = [];
    let key: number | undefined = start;
    while (key !== undefined && !visited.has(key)) {
      visited.add(key);
      const pt = points.get(key);
      if (pt) loop.push(pt);
      key = next.get(key);
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

export function signedArea(c: Contour): number {
  let a = 0;
  for (let k = 0; k < c.length; k++) {
    const [x1, y1] = c[k];
    const [x2, y2] = c[(k + 1) % c.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
