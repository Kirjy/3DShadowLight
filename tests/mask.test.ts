import { describe, expect, it } from 'vitest';
import { createField, EMPTY, type Field, SOLID } from '../src/mask/grid';
import { signedArea, traceContours } from '../src/mask/marchingSquares';
import { findFloating, labelComponents } from '../src/mask/components';
import { contoursToPolygons, pointInPolygon, simplifyClosed } from '../src/mask/contours';

/** Builds a 1 mm field from rows of '#' (solid) and '.' (empty); the first row is the top. */
function fieldFrom(rows: string[]): Field {
  const f = createField(0, 0, rows[0].length, rows.length, 1);
  rows.forEach((row, r) => {
    const j = rows.length - 1 - r;
    [...row].forEach((ch, i) => {
      f.values[j * f.nx + i] = ch === '#' ? SOLID : EMPTY;
    });
  });
  return f;
}

describe('traceContours', () => {
  it('traces a solid block as one counter-clockwise loop on its exact boundary', () => {
    const f = fieldFrom(['....', '.##.', '.##.', '....']);
    const loops = traceContours(f);
    expect(loops).toHaveLength(1);
    expect(signedArea(loops[0])).toBeCloseTo(2 * 2 - 4 * 0.125, 5); // chamfered corners
    const xs = loops[0].map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(1);
    expect(Math.max(...xs)).toBeCloseTo(3);
  });

  it('traces a ring as an outer loop plus a clockwise hole', () => {
    const f = fieldFrom(['#####', '#...#', '#...#', '#...#', '#####']);
    const loops = traceContours(f);
    expect(loops).toHaveLength(2);
    const areas = loops.map(signedArea).sort((a, b) => a - b);
    expect(areas[0]).toBeLessThan(0);
    expect(areas[1]).toBeGreaterThan(0);
  });

  it('keeps diagonal solid cells apart at saddles', () => {
    const f = fieldFrom(['#.', '.#']);
    expect(traceContours(f)).toHaveLength(2);
  });

  it('closes contours that touch the grid border', () => {
    const f = fieldFrom(['##', '##']);
    const loops = traceContours(f);
    expect(loops).toHaveLength(1);
    expect(signedArea(loops[0])).toBeGreaterThan(3);
  });
});

describe('labelComponents and findFloating', () => {
  it('counts 4-connected parts only', () => {
    expect(labelComponents(fieldFrom(['#.', '.#'])).count).toBe(2);
    expect(labelComponents(fieldFrom(['##', '.#'])).count).toBe(1);
  });

  it('reports parts not touching anchors and erases specks', () => {
    const f = fieldFrom(['#####', '.....', '.##..', '.##..', '.....', '....#']);
    const anchor = new Uint8Array(f.nx * f.ny);
    for (let i = 0; i < f.nx; i++) anchor[(f.ny - 1) * f.nx + i] = 1; // top row
    const report = findFloating(f, anchor, 2);
    expect(report.floatingParts).toBe(1);
    expect(report.floatingArea).toBe(4);
    expect(report.specksRemoved).toBe(1);
    expect(report.field.values[0 * f.nx + 4]).toBe(EMPTY);
    expect(f.values[0 * f.nx + 4]).toBe(SOLID); // input untouched
    expect(report.floatingMask.reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('reports nothing when every part is anchored', () => {
    const f = fieldFrom(['###', '#.#', '#.#']);
    const anchor = new Uint8Array(f.nx * f.ny).fill(1);
    expect(findFloating(f, anchor, 0).floatingParts).toBe(0);
  });
});

describe('contoursToPolygons', () => {
  it('nests holes in the smallest containing outer, including islands', () => {
    const f = fieldFrom([
      '#########',
      '#.......#',
      '#.#####.#',
      '#.#...#.#',
      '#.#####.#',
      '#.......#',
      '#########',
    ]);
    const polys = contoursToPolygons(traceContours(f), 0.01, 0.1);
    expect(polys).toHaveLength(2);
    expect(polys.every((p) => p.holes.length === 1)).toBe(true);
  });

  it('drops contours below the minimum area', () => {
    const f = fieldFrom(['#....', '.....', '..###', '..###', '..###']);
    expect(contoursToPolygons(traceContours(f), 0.01, 1)).toHaveLength(1);
  });
});

describe('simplifyClosed', () => {
  it('removes collinear points', () => {
    const square: [number, number][] = [];
    for (let k = 0; k < 10; k++) square.push([k, 0]);
    for (let k = 0; k < 10; k++) square.push([10, k]);
    for (let k = 10; k > 0; k--) square.push([k, 10]);
    for (let k = 10; k > 0; k--) square.push([0, k]);
    const s = simplifyClosed(square, 0.01);
    expect(s).toHaveLength(4);
    expect(signedArea(s)).toBeCloseTo(100);
  });
});

describe('pointInPolygon', () => {
  it('detects inside and outside points', () => {
    const sq: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2]];
    expect(pointInPolygon(1, 1, sq)).toBe(true);
    expect(pointInPolygon(3, 1, sq)).toBe(false);
  });
});
