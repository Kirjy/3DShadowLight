import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, type LampParams, validateParams } from '../src/params';
import { computeLayout, mountToImage, projectRadius, wallPointToMount } from '../src/geometry/projection';
import { tr } from '../src/i18n';

describe('validateParams', () => {
  it('accepts the defaults', () => {
    expect(validateParams(DEFAULT_PARAMS)).toEqual([]);
  });

  it('rejects a light that is not above the walls', () => {
    const p: LampParams = { ...DEFAULT_PARAMS, lightHeight: 62, wallHeight: 60 };
    expect(validateParams(p).map(tr).join(' ')).toMatch(/above the walls/);
  });

  it('rejects out-of-range and non-numeric values', () => {
    expect(validateParams({ ...DEFAULT_PARAMS, plateSize: 10 })).toHaveLength(1);
    expect(validateParams({ ...DEFAULT_PARAMS, wallHeight: Number.NaN })).toHaveLength(1);
  });

  it('rejects walls too short for a stencil window', () => {
    const p: LampParams = { ...DEFAULT_PARAMS, wallHeight: 15, frameWidth: 5 };
    expect(validateParams(p).map(tr).join(' ')).toMatch(/too short/);
  });

  it('rejects an LED hole as wide as the tower', () => {
    expect(validateParams({ ...DEFAULT_PARAMS, ledHoleDiameter: 19 }).map(tr).join(' ')).toMatch(/LED hole/);
  });
});

describe('computeLayout', () => {
  const layout = computeLayout(DEFAULT_PARAMS);

  it('places four walls with outward normals and right-handed tangents', () => {
    expect(layout.walls.map((w) => w.id)).toEqual(['E', 'N', 'W', 'S']);
    for (const w of layout.walls) {
      // tangent = z × normal, so a viewer outside the lamp sees s grow to the right
      expect(w.tx).toBeCloseTo(-w.ny);
      expect(w.ty).toBeCloseTo(w.nx);
    }
    const [e, n] = layout.walls;
    expect(n.length - e.length).toBeCloseTo(2 * DEFAULT_PARAMS.wallThickness);
  });

  it('computes the projection ring from similar triangles', () => {
    const a = layout.wallOffset;
    expect(a).toBeCloseTo(72);
    expect(layout.ringOuterHalf).toBeCloseTo((a * 90) / 30);
    expect(layout.shadowImageSide).toBeCloseTo(2 * layout.ringOuterHalf);
    expect(layout.ringInnerHalf).toBeLessThan(layout.ringOuterHalf);
  });

  it('scales the shadow image with shadowScale', () => {
    const half = computeLayout({ ...DEFAULT_PARAMS, shadowScale: 50 });
    expect(half.shadowImageSide).toBeCloseTo(layout.ringOuterHalf);
  });
});

describe('projection helpers', () => {
  it('maps the wall top centre of E to the outer ring on +x', () => {
    const layout = computeLayout(DEFAULT_PARAMS);
    const east = layout.walls[0];
    const pt = wallPointToMount(east, 0, DEFAULT_PARAMS.wallHeight, DEFAULT_PARAMS.lightHeight);
    expect(pt.x).toBeCloseTo(layout.ringOuterHalf);
    expect(pt.y).toBeCloseTo(0);
  });

  it('maps s>0 on the north wall toward -x (viewer outside looks south)', () => {
    const north = computeLayout(DEFAULT_PARAMS).walls[1];
    const pt = wallPointToMount(north, 10, 0, 90);
    expect(pt.x).toBeCloseTo(-10);
    expect(pt.y).toBeCloseTo(72);
  });

  it('leaves points at the mount wall unchanged', () => {
    expect(projectRadius(50, 0, 90)).toBe(50);
  });

  it('maps mount points to image coordinates with v pointing down', () => {
    expect(mountToImage({ x: 0, y: 0 }, 100)).toEqual({ x: 0.5, y: 0.5 });
    expect(mountToImage({ x: 50, y: 50 }, 100)).toEqual({ x: 1, y: 0 });
  });
});

describe('grid size guard', () => {
  it('rejects a sample step too fine for a large lamp', () => {
    const p: LampParams = { ...DEFAULT_PARAMS, plateSize: 400, resolution: 0.1 };
    expect(validateParams(p).map(tr).join(' ')).toMatch(/sample step of at least/);
  });
});

describe('lamp socket validation', () => {
  it('ignores the socket diameter when the socket is off', () => {
    expect(validateParams({ ...DEFAULT_PARAMS, socketDepth: 0, socketDiameter: 4 })).toEqual([]);
  });

  it('requires the socket to be wider than the wire hole', () => {
    const p: LampParams = { ...DEFAULT_PARAMS, socketDepth: 8, socketDiameter: 6 };
    expect(validateParams(p).map(tr).join(' ')).toMatch(/wider than the LED/);
  });

  it('requires a wall around the socket', () => {
    const p: LampParams = { ...DEFAULT_PARAMS, socketDepth: 8, socketDiameter: 19 };
    expect(validateParams(p).map(tr).join(' ')).toMatch(/narrower than the tower/);
  });

  it('requires the socket to fit in the tower height', () => {
    const p: LampParams = { ...DEFAULT_PARAMS, socketDepth: 40, lightHeight: 50, wallHeight: 40 };
    expect(validateParams(p).map(tr).join(' ')).toMatch(/deeper than the tower/);
  });
});
