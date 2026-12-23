import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, type LampParams, validateParams } from '../src/params';
import { computeLayout } from '../src/geometry/projection';
import { assessFit, contentExtent, planFit } from '../src/geometry/fit';
import type { LumImage } from '../src/raster/luminance';

/** Square image, black where the predicate holds (u right, v down, in [0, 1]). */
function image(size: number, black: (u: number, v: number) => boolean): LumImage {
  const data = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data[y * size + x] = black((x + 0.5) / size, (y + 0.5) / size) ? 0 : 1;
  }
  return { width: size, height: size, data };
}

/** Black square centred on the lamp, reaching `half` (0..0.5) of the image side from the centre. */
const centred = (half: number): LumImage =>
  image(200, (u, v) => Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) < half);

describe('contentExtent', () => {
  it('measures the farthest black pixel from the centre (square distance)', () => {
    expect(contentExtent(centred(0.3))).toBeCloseTo(0.3, 2);
    expect(contentExtent(image(200, (u, v) => u > 0.9 && v > 0.45 && v < 0.55))).toBeCloseTo(0.5, 2);
  });

  it('is 0 for a blank image', () => {
    expect(contentExtent(image(10, () => false))).toBe(0);
  });
});

describe('assessFit', () => {
  it('fits a drawing that stays inside the wall windows', () => {
    const fit = assessFit(DEFAULT_PARAMS, 0.3);
    expect(fit.fits).toBe(true);
    expect(fit.drawingReach).toBeLessThan(fit.shadeReach);
  });

  it('does not fit when the drawing reaches the frame band or beyond', () => {
    expect(assessFit({ ...DEFAULT_PARAMS, frameWidth: 3 }, 0.5).fits).toBe(false);
    expect(assessFit({ ...DEFAULT_PARAMS, shadowScale: 150 }, 0.35).fits).toBe(false);
  });
});

describe('planFit', () => {
  const extent = 0.35;
  const p: LampParams = { ...DEFAULT_PARAMS, shadowScale: 150 };
  const sizeOnWall = (q: LampParams): number => computeLayout(q).shadowImageSide;

  it('returns null when the drawing already fits', () => {
    expect(planFit(DEFAULT_PARAMS, 0.3)).toBeNull();
  });

  it('raises the walls first, keeping the shadow size on the wall and the lamp height', () => {
    const plan = planFit(p, extent);
    if (!plan || !plan.ok) throw new Error('expected a plan');
    const next = plan.params;
    expect(next.lightHeight).toBe(p.lightHeight);
    expect(next.wallHeight).toBeGreaterThan(p.wallHeight);
    expect(next.lightHeight - next.wallHeight).toBeGreaterThanOrEqual(15);
    expect(assessFit(next, extent).fits).toBe(true);
    expect(sizeOnWall(next)).toBeLessThanOrEqual(sizeOnWall(p) + 1e-9);
    expect(sizeOnWall(next)).toBeGreaterThan(sizeOnWall(p) * 0.97);
    expect(validateParams(next)).toEqual([]);
  });

  it('also raises the lamp when the walls alone cannot reach', () => {
    // With a frame the walls shade less far, so raising them alone is not enough here.
    const plan = planFit({ ...DEFAULT_PARAMS, frameWidth: 3, shadowScale: 200 }, 0.48);
    if (!plan || !plan.ok) throw new Error('expected a plan');
    expect(plan.params.lightHeight).toBeGreaterThan(DEFAULT_PARAMS.lightHeight);
    expect(plan.params.lightHeight - plan.params.wallHeight).toBe(15);
    expect(assessFit(plan.params, 0.48).fits).toBe(true);
    expect(validateParams(plan.params)).toEqual([]);
  });

  it('lists every changed setting with its old and new value', () => {
    const plan = planFit(p, extent);
    if (!plan || !plan.ok) throw new Error('expected a plan');
    const keys = plan.changes.map((c) => c.key);
    expect(keys).toContain('wallHeight');
    expect(keys).toContain('shadowScale');
    expect(keys).not.toContain('lightHeight');
    for (const c of plan.changes) expect(c.to).not.toBe(c.from);
  });

  it('reports when no setting within range can make it fit', () => {
    const maxed: LampParams = { ...DEFAULT_PARAMS, plateSize: 60, lightHeight: 400, wallHeight: 380, shadowScale: 200 };
    expect(planFit(maxed, 0.5)?.ok).toBe(false);
  });
});
