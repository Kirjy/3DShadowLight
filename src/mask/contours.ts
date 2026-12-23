import { type Contour, signedArea } from './marchingSquares';

export interface Polygon {
  /** Counter-clockwise outer boundary. */
  readonly outer: Contour;
  /** Clockwise holes inside the outer boundary. */
  readonly holes: readonly Contour[];
}

/**
 * Simplifies contours, drops slivers below minArea (mm²) and nests holes
 * inside the smallest outer boundary that contains them.
 */
export function contoursToPolygons(contours: readonly Contour[], tolerance: number, minArea: number): Polygon[] {
  const outers: { contour: Contour; area: number; holes: Contour[] }[] = [];
  const holes: Contour[] = [];
  for (const raw of contours) {
    const c = simplifyClosed(raw, tolerance);
    const area = signedArea(c);
    if (c.length < 3 || Math.abs(area) < minArea) continue;
    if (area > 0) outers.push({ contour: c, area, holes: [] });
    else holes.push(c);
  }
  outers.sort((a, b) => a.area - b.area);
  for (const hole of holes) {
    const [hx, hy] = hole[0];
    const parent = outers.find((o) => pointInPolygon(hx, hy, o.contour));
    if (parent) parent.holes.push(hole);
  }
  return outers.map((o) => ({ outer: o.contour, holes: o.holes }));
}

export function pointInPolygon(x: number, y: number, poly: Contour): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Ramer–Douglas–Peucker on a closed loop, split at two far-apart points. */
export function simplifyClosed(c: Contour, tolerance: number): Contour {
  if (c.length <= 4 || tolerance <= 0) return c;
  let far = 0;
  let best = -1;
  for (let k = 1; k < c.length; k++) {
    const d = (c[k][0] - c[0][0]) ** 2 + (c[k][1] - c[0][1]) ** 2;
    if (d > best) {
      best = d;
      far = k;
    }
  }
  const first = simplifyOpen(c.slice(0, far + 1), tolerance);
  const second = simplifyOpen([...c.slice(far), c[0]], tolerance);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

function simplifyOpen(pts: Contour, tolerance: number): Contour {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop() as [number, number];
    let maxD = -1;
    let idx = -1;
    for (let k = a + 1; k < b; k++) {
      const d = segmentDistance(pts[k], pts[a], pts[b]);
      if (d > maxD) {
        maxD = d;
        idx = k;
      }
    }
    if (idx >= 0 && maxD > tolerance) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, k) => keep[k] === 1);
}

function segmentDistance(p: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
