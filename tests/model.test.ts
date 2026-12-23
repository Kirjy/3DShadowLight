import { describe, expect, it } from 'vitest';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEFAULT_PARAMS, type LampParams } from '../src/params';
import { computeLayout } from '../src/geometry/projection';
import type { LumImage } from '../src/raster/luminance';
import { buildFusedBody, buildModel, computeStencils } from '../src/model/lamp';
import { towerGeometry } from '../src/model/plate';
import { buildPlate } from '../src/model/plate';
import { initKernel } from '../src/model/kernel';
import { geometryToStl } from '../src/export/stl';

await initKernel();

import { sampleX, sampleY } from '../src/mask/grid';
import { tr } from '../src/i18n';

const FAST: LampParams = { ...DEFAULT_PARAMS, resolution: 0.6 };

/** Square image painted by a predicate over normalised coords (u right, v down). */
function image(size: number, black: (u: number, v: number) => boolean): LumImage {
  const data = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) data[y * size + x] = black((x + 0.5) / size, (y + 0.5) / size) ? 0 : 1;
  }
  return { width: size, height: size, data };
}

/** Black centre square reaching past the inner ring, plus spikes pointing out. */
const anchoredShadow = image(400, (u, v) => {
  const x = Math.abs(u - 0.5);
  const y = Math.abs(v - 0.5);
  return Math.max(x, y) < 0.22 || (x < 0.03 && y < 0.4) || (y < 0.03 && x < 0.4);
});

/** Same, with two dots sitting in the lit area of every wall. */
const floatingShadow = image(400, (u, v) => {
  const x = Math.abs(u - 0.5);
  const y = Math.abs(v - 0.5);
  const dot = Math.hypot(Math.max(x, y) - 0.3, Math.min(x, y) - 0.15) < 0.02;
  return Math.max(x, y) < 0.22 || dot;
});

function signedVolume(g: BufferGeometry): number {
  const pos = g.getAttribute('position');
  const idx = g.index;
  const count = idx ? idx.count : pos.count;
  const at = (k: number): number => (idx ? idx.getX(k) : k);
  let v = 0;
  for (let k = 0; k < count; k += 3) {
    const [a, b, c] = [at(k), at(k + 1), at(k + 2)];
    const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
    const bx = pos.getX(b), by = pos.getY(b), bz = pos.getZ(b);
    const cx = pos.getX(c), cy = pos.getY(c), cz = pos.getZ(c);
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

/** Fraction of edges not shared by exactly two triangles (0 for a closed mesh). */
function openEdgeRatio(g: BufferGeometry): number {
  const only = new BufferGeometry();
  only.setAttribute('position', g.getAttribute('position'));
  if (g.index) only.setIndex(g.index);
  // 1e-4 mm: wall corners in the fused body leave distinct vertices under 1 µm apart.
  const m = mergeVertices(only.index ? only.toNonIndexed() : only, 1e-4);
  const idx = m.index;
  if (!idx) return 1;
  const edges = new Map<string, number>();
  for (let k = 0; k < idx.count; k += 3) {
    const t = [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)];
    for (let e = 0; e < 3; e++) {
      const a = t[e];
      const b = t[(e + 1) % 3];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const n of edges.values()) if (n !== 2) open++;
  return open / edges.size;
}

describe('computeStencils', () => {
  it('accepts a shadow whose dark parts all reach the frame', () => {
    const result = computeStencils(FAST, anchoredShadow);
    expect(result.ok).toBe(true);
    expect(result.stencils).toHaveLength(4);
  });

  it('rejects a shadow with floating parts and names every wall', () => {
    const result = computeStencils(FAST, floatingShadow);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.map(tr).filter((e) => /^Wall [ENWS]: 2 floating parts/.test(e))).toHaveLength(4);
    expect(result.stencils.every((s) => s.floatingMask.some((m) => m === 1))).toBe(true);
  });

  it('rejects invalid parameters before sampling', () => {
    const result = computeStencils({ ...FAST, lightHeight: 50 }, anchoredShadow);
    expect(result.ok).toBe(false);
    expect(result.stencils).toHaveLength(0);
  });

  it('cuts light where the image is white: a white image leaves only the frame', () => {
    const white = image(8, () => false);
    const result = computeStencils({ ...FAST, frameWidth: 3 }, white);
    expect(result.ok).toBe(true);
    const field = result.stencils[0].field;
    const solid = field.values.filter((v) => v > 0).length / field.values.length;
    expect(solid).toBeLessThan(0.5);
  });
});

describe('wall borders (regression: the frame cast a shadow the SVG does not have)', () => {
  const white = image(8, () => false);
  /** Wider than the 3 mm frame used below, plus one sample. */
  const FRAME_ZONE = 4;
  /** Solid samples of a wall above its base, split into end columns and the rest. */
  function solidAboveBase(p: LampParams, shadow: LumImage): { ends: number; top: number; inside: number } {
    const result = computeStencils(p, shadow);
    const layout = computeLayout(p);
    const { field } = result.stencils[0];
    const half = result.stencils[0].wall.length / 2;
    const counts = { ends: 0, top: 0, inside: 0 };
    for (let j = 0; j < field.ny; j++) {
      const z = sampleY(field, j);
      if (z <= layout.windowBottom) continue;
      for (let i = 0; i < field.nx; i++) {
        if (field.values[j * field.nx + i] <= 0) continue;
        const s = sampleX(field, i);
        if (Math.abs(s) > half - FRAME_ZONE) counts.ends++;
        else if (z > p.wallHeight - FRAME_ZONE) counts.top++;
        else counts.inside++;
      }
    }
    return counts;
  }

  it('has no frame by default: a white image leaves nothing above the base', () => {
    expect(DEFAULT_PARAMS.frameWidth).toBe(0);
    expect(solidAboveBase(FAST, white)).toEqual({ ends: 0, top: 0, inside: 0 });
  });

  it('keeps a solid top band and end bands when a frame width is set', () => {
    const counts = solidAboveBase({ ...FAST, frameWidth: 3 }, white);
    expect(counts.ends).toBeGreaterThan(0);
    expect(counts.top).toBeGreaterThan(0);
    expect(counts.inside).toBe(0);
  });

  it('lets the image reach the top of the wall when there is no frame', () => {
    const black = image(8, () => true);
    const counts = solidAboveBase(FAST, black);
    expect(counts.top).toBeGreaterThan(0);
    expect(counts.ends).toBeGreaterThan(0);
  });

  it('without a frame, a shape touching only the outer edge floats; a frame holds it', () => {
    const outline = image(400, (u, v) => Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) > 0.45);
    const bare = computeStencils(FAST, outline);
    expect(bare.ok).toBe(false);
    if (!bare.ok) expect(bare.errors.map(tr).join(' ')).toMatch(/inner edge/);
    expect(computeStencils({ ...FAST, frameWidth: 3 }, outline).ok).toBe(true);
  });
});

describe('buildModel', () => {
  const stencils = computeStencils(FAST, anchoredShadow);
  if (!stencils.ok) throw new Error('fixture should be valid');
  const background = image(200, (u, v) => Math.hypot(u - 0.5, v - 0.5) > 0.35 && Math.hypot(u - 0.5, v - 0.5) < 0.45);
  const model = buildModel(FAST, stencils.stencils, background);

  it('builds closed, outward-facing walls with the requested thickness', () => {
    expect(model.walls).toHaveLength(4);
    for (const wall of model.walls) {
      wall.flat.computeBoundingBox();
      const box = wall.flat.boundingBox;
      expect(box?.min.z).toBeCloseTo(0);
      expect(box?.max.z).toBeCloseTo(FAST.wallThickness);
      expect(signedVolume(wall.flat)).toBeGreaterThan(0);
      expect(openEdgeRatio(wall.flat)).toBe(0);
    }
  });

  it('places walls on the plate edges, standing in the slots', () => {
    const layout = computeLayout(FAST);
    for (const wall of model.walls) {
      const placed = wall.flat.clone().applyMatrix4(wall.placement);
      placed.computeBoundingBox();
      const box = placed.boundingBox;
      if (!box) throw new Error('no bounding box');
      expect(box.min.z).toBeCloseTo(layout.wallBottom, 1);
      // Without a frame the top follows the drawing: never above the wall height.
      expect(box.max.z).toBeLessThanOrEqual(FAST.wallHeight + 1e-6);
      expect(box.max.z).toBeGreaterThan(layout.windowBottom);
      const reach = Math.max(-box.min.x, box.max.x, -box.min.y, box.max.y);
      expect(reach).toBeCloseTo(layout.wallOffset + FAST.wallThickness / 2, 1);
    }
  });

  it('builds a plate with tower and relief that faces outward', () => {
    model.plate.computeBoundingBox();
    const box = model.plate.boundingBox;
    expect(box?.max.z).toBeCloseTo(FAST.lightHeight - FAST.ledProtrusion, 1);
    expect(box?.max.x).toBeCloseTo(FAST.plateSize / 2, 1);
    expect(signedVolume(model.plate)).toBeGreaterThan(0);
    expect(model.relief).not.toBeNull();
  });

  it('builds a fused single body', () => {
    const fused = buildFusedBody(model);
    expect(signedVolume(fused)).toBeGreaterThan(signedVolume(model.plate));
  });
});

describe('towerGeometry', () => {
  it('is an outward-facing hollow solid whose tip stays out of the light cone', () => {
    const g = towerGeometry(FAST, computeLayout(FAST));
    expect(signedVolume(g)).toBeGreaterThan(0);
    g.computeBoundingBox();
    expect(g.boundingBox?.max.z).toBeCloseTo(FAST.lightHeight - FAST.ledProtrusion);
  });
});

describe('lamp socket in the tower', () => {
  const layout = computeLayout(FAST);
  const zTop = FAST.lightHeight - FAST.ledProtrusion;

  /** Smallest radius of the tower surface at a given height (the bore there). */
  function boreRadius(g: BufferGeometry, z: number): number {
    const pos = g.getAttribute('position');
    let r = Infinity;
    for (let k = 0; k < pos.count; k++) {
      if (Math.abs(pos.getZ(k) - z) < 1e-6) r = Math.min(r, Math.hypot(pos.getX(k), pos.getY(k)));
    }
    return r;
  }

  it('has no socket by default: the wire hole runs to the top', () => {
    expect(FAST.socketDepth).toBe(0);
    expect(boreRadius(towerGeometry(FAST, layout), zTop)).toBeCloseTo(FAST.ledHoleDiameter / 2, 3);
  });

  it('opens a wider socket at the top with a ledge at the requested depth', () => {
    const p: LampParams = { ...FAST, socketDiameter: 12, socketDepth: 10 };
    const g = towerGeometry(p, computeLayout(p));
    expect(boreRadius(g, zTop)).toBeCloseTo(6, 3);
    expect(boreRadius(g, zTop - 10)).toBeCloseTo(p.ledHoleDiameter / 2, 3); // the ledge
    expect(signedVolume(g)).toBeGreaterThan(0);
    expect(signedVolume(g)).toBeLessThan(signedVolume(towerGeometry(FAST, layout)) + 1);
  });

  it('keeps at least the tip wall around the socket', () => {
    const p: LampParams = { ...FAST, socketDiameter: 14, socketDepth: 8 };
    const g = towerGeometry(p, computeLayout(p));
    g.computeBoundingBox();
    expect(g.boundingBox?.max.x).toBeGreaterThanOrEqual(7 + 1.2 - 1e-3);
  });

  it('builds a full model with a socket', () => {
    const stencils = computeStencils(FAST, anchoredShadow);
    if (!stencils.ok) throw new Error('fixture should be valid');
    const p: LampParams = { ...FAST, socketDiameter: 10, socketDepth: 8 };
    expect(signedVolume(buildModel(p, stencils.stencils, null).plate)).toBeGreaterThan(0);
  });
});

describe('wire passage through the bottom wall', () => {
  /** Whether the stencil is empty at (s, z) on the given wall. */
  function emptyAt(stencil: { field: { nx: number; x0: number; y0: number; dx: number; dy: number; values: Float32Array } }, s: number, z: number): boolean {
    const f = stencil.field;
    const i = Math.floor((s - f.x0) / f.dx);
    const j = Math.floor((z - f.y0) / f.dy);
    return f.values[j * f.nx + i] <= 0;
  }

  it('cuts the S wall tab where the cable groove passes once the slot reaches the groove', () => {
    const p: LampParams = { ...FAST, slotDepth: 3.5 };
    const result = computeStencils(p, anchoredShadow);
    if (!result.ok) throw new Error('fixture should be valid');
    const layout = computeLayout(p);
    const south = result.stencils.find((s) => s.wall.id === 'S');
    const east = result.stencils.find((s) => s.wall.id === 'E');
    if (!south || !east) throw new Error('missing walls');
    const zInGroove = layout.wallBottom + 0.3;
    expect(emptyAt(south, 0, zInGroove)).toBe(true);
    expect(emptyAt(east, 0, zInGroove)).toBe(false);
    // Away from the groove the tab stays solid.
    expect(emptyAt(south, 20, zInGroove)).toBe(false);
  });

  it('leaves the S wall whole when the slot stays above the groove', () => {
    const p: LampParams = { ...FAST, plateThickness: 8, slotDepth: 2 };
    const result = computeStencils(p, anchoredShadow);
    if (!result.ok) throw new Error('fixture should be valid');
    const south = result.stencils.find((s) => s.wall.id === 'S');
    if (!south) throw new Error('missing wall');
    expect(emptyAt(south, 0, computeLayout(p).wallBottom + 0.3)).toBe(false);
  });
});

describe('printable meshes (regression: slicer reported empty layers in the plate)', () => {
  const stencils = computeStencils(FAST, anchoredShadow);
  if (!stencils.ok) throw new Error('fixture should be valid');

  /** Cross-section area of a closed mesh at height z, via the divergence theorem on the cut. */
  function hasMaterialAt(g: BufferGeometry, z: number): boolean {
    const pos = g.getAttribute('position');
    for (let k = 0; k < pos.count; k += 3) {
      const zs = [pos.getZ(k), pos.getZ(k + 1), pos.getZ(k + 2)];
      if (Math.min(...zs) < z && Math.max(...zs) > z) return true;
    }
    return false;
  }

  const variants: [string, LampParams][] = [
    ['defaults', FAST],
    ['slot reaching the cable groove', { ...FAST, slotDepth: 3.5 }],
    ['thick plate', { ...FAST, plateThickness: 8, slotDepth: 3 }],
    ['lamp socket', { ...FAST, socketDiameter: 12, socketDepth: 10 }],
  ];

  for (const [name, p] of variants) {
    it(`plate is closed and solid in every layer: ${name}`, () => {
      const model = buildModel(p, stencils.stencils, null);
      expect(openEdgeRatio(model.plate)).toBe(0);
      expect(signedVolume(model.plate)).toBeGreaterThan(0);
      for (let z = 0.1; z < p.plateThickness; z += 0.2) expect(hasMaterialAt(model.plate, z)).toBe(true);
    });
  }

  it('plate with relief, every wall and the fused body are closed', () => {
    const background = image(200, (u, v) => Math.hypot(u - 0.5, v - 0.5) < 0.3 && Math.hypot(u - 0.5, v - 0.5) > 0.2);
    const model = buildModel(FAST, stencils.stencils, background);
    expect(openEdgeRatio(model.plate)).toBe(0);
    for (const wall of model.walls) expect(openEdgeRatio(wall.flat)).toBe(0);
    expect(openEdgeRatio(buildFusedBody(model))).toBe(0);
  });

  it('keeps the plate closed through the STL export', () => {
    const p = { ...FAST, slotDepth: 3.5 };
    const plate = buildPlate(p, computeLayout(p), { slots: true, relief: null });
    const stl = geometryToStl(plate);
    const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
    const triangles = view.getUint32(80, true);
    const positions = new Float32Array(triangles * 9);
    for (let t = 0; t < triangles; t++) {
      for (let v = 0; v < 9; v++) positions[t * 9 + v] = view.getFloat32(84 + t * 50 + 12 + v * 4, true);
    }
    const reread = new BufferGeometry();
    reread.setAttribute('position', new (plate.getAttribute('position').constructor as typeof Float32BufferAttribute)(positions, 3));
    expect(openEdgeRatio(reread)).toBe(0);
  });
});
