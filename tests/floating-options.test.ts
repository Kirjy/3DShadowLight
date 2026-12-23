import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { DEFAULT_PARAMS, type LampParams, validateParams } from '../src/params';
import type { LumImage } from '../src/raster/luminance';
import { buildFusedBody, buildModel, computeStencils } from '../src/model/lamp';
import { cornerHeldFloating } from '../src/model/corners';
import { initKernel } from '../src/model/kernel';
import { SOLID, withValues } from '../src/mask/grid';
import { tr } from '../src/i18n';

await initKernel();

const FAST: LampParams = { ...DEFAULT_PARAMS, resolution: 0.6 };

/** Square image painted by a predicate over centred coords: X right, Y up, both in [-0.5, 0.5]. */
function image(size: number, black: (x: number, y: number) => boolean): LumImage {
  const data = new Float32Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) data[r * size + c] = black((c + 0.5) / size - 0.5, 0.5 - (r + 0.5) / size) ? 0 : 1;
  }
  return { width: size, height: size, data };
}

const centre = (x: number, y: number): boolean => Math.max(Math.abs(x), Math.abs(y)) < 0.22;

/** Centre square plus a dot in the middle of every wall: held by nothing. */
const dots = image(400, (x, y) => centre(x, y) || Math.hypot(Math.max(Math.abs(x), Math.abs(y)) - 0.33, Math.min(Math.abs(x), Math.abs(y))) < 0.03);

/**
 * Centre square plus a blob on the NE corner diagonal. A trunk on the E side
 * holds the blob in wall E; in wall N the blob's half is cut off at the wall end,
 * so it floats there but touches wall E's half once the walls are joined.
 */
const cornerBlob = image(400, (x, y) => {
  const blob = Math.hypot(x - 0.33, y - 0.33) < 0.05;
  const trunk = x - y >= 0.012 && x - y <= 0.05 && x > 0.15 && x < 0.36;
  return centre(x, y) || blob || trunk;
});

/** Number of separate shells in a triangle soup (triangles sharing an exact vertex are joined). */
function shellCount(g: BufferGeometry): number {
  const pos = g.getAttribute('position');
  const ids = new Map<string, number>();
  const parent: number[] = [];
  const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const vertex = (k: number): number => {
    const key = `${pos.getX(k)},${pos.getY(k)},${pos.getZ(k)}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = parent.length;
      parent.push(id);
      ids.set(key, id);
    }
    return id;
  };
  for (let k = 0; k < pos.count; k += 3) {
    const [a, b, c] = [vertex(k), vertex(k + 1), vertex(k + 2)];
    parent[find(b)] = find(a);
    parent[find(c)] = find(a);
  }
  return new Set(parent.map((_, i) => find(i))).size;
}

describe('supports for floating parts', () => {
  it('is off by default and accepts 0 or a printable width', () => {
    expect(DEFAULT_PARAMS.supportWidth).toBe(0);
    expect(validateParams({ ...DEFAULT_PARAMS, supportWidth: 1 })).toEqual([]);
    expect(validateParams({ ...DEFAULT_PARAMS, supportWidth: 0.3 }).map(tr).join(' ')).toMatch(/support/i);
  });

  it('turns a rejected shadow into a valid one and reports the struts', () => {
    expect(computeStencils(FAST, dots).ok).toBe(false);
    const result = computeStencils({ ...FAST, supportWidth: 1 }, dots);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.supportsAdded).toBe(4);
    for (const s of result.stencils) {
      expect(s.supportsAdded).toBe(1);
      expect(s.supportMask.some((m) => m === 1)).toBe(true);
      expect(s.floatingParts).toBe(0);
    }
  });

  it('adds no strut when nothing floats', () => {
    const result = computeStencils({ ...FAST, supportWidth: 1 }, image(64, centre));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.supportsAdded).toBe(0);
  });
});

describe('parts held at the corners (one-body export)', () => {
  it('finds parts that float in one wall but touch the neighbouring wall', () => {
    const result = computeStencils(FAST, cornerBlob);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.stencils.find((s) => s.wall.id === 'N')?.floatingParts).toBeGreaterThan(0);
    expect(result.stencils.find((s) => s.wall.id === 'E')?.floatingParts).toBe(0);
    expect(cornerHeldFloating(result.stencils, FAST)).toEqual({ floating: 1, heldAtCorners: 1 });
    expect(result.oneBodyPrintable).toBe(true);
  });

  it('does not count parts in the middle of a wall as held', () => {
    const result = computeStencils(FAST, dots);
    if (result.ok) throw new Error('expected floating parts');
    expect(cornerHeldFloating(result.stencils, FAST)).toEqual({ floating: 4, heldAtCorners: 0 });
    expect(result.oneBodyPrintable).toBe(false);
  });

  it('fuses the corner-held part into a single solid', () => {
    const result = computeStencils(FAST, cornerBlob);
    const model = buildModel(FAST, result.stencils, null);
    expect(model.walls.find((w) => w.id === 'N')?.polygons.length).toBeGreaterThan(1);
    expect(shellCount(buildFusedBody(model))).toBe(1);
  });

  it('extends only the wall end itself: material near the end that stops short is not copied out', () => {
    const result = computeStencils(FAST, image(64, centre));
    if (!result.ok) throw new Error('fixture should be valid');
    // In wall E's upper half (where wall N is empty): a hook rising from the base in the middle of
    // the wall, running along the top and down beside the end, one column short of it.
    const stencils = result.stencils.map((s) => {
      if (s.wall.id !== 'E') return s;
      const { nx, ny } = s.field;
      const values = new Float32Array(s.field.values);
      const mid = Math.floor(nx / 2);
      const set = (i: number, j: number): void => {
        values[j * nx + i] = SOLID;
      };
      for (let j = 0; j < ny; j++) set(mid, j);
      for (let i = mid; i <= nx - 2; i++) for (let j = ny - 3; j < ny; j++) set(i, j);
      for (let j = Math.floor(ny / 2); j < ny; j++) set(nx - 2, j);
      return { ...s, field: withValues(s.field, values) };
    });
    expect(shellCount(buildFusedBody(buildModel(FAST, stencils, null)))).toBe(1);
  });

  it('fuses walls with a single body at the corners for any valid lamp', () => {
    const result = computeStencils(FAST, image(64, centre));
    if (!result.ok) throw new Error('fixture should be valid');
    expect(shellCount(buildFusedBody(buildModel(FAST, result.stencils, null)))).toBe(1);
  });
});
