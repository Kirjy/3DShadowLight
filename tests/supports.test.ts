import { describe, expect, it } from 'vitest';
import { findFloating } from '../src/mask/components';
import { createField, EMPTY, type Field, SOLID } from '../src/mask/grid';
import { addSupports } from '../src/mask/supports';

/** 20 × 20 field, step 1, painted by a predicate on (i, j); row 0 is the bottom. */
function field(solid: (i: number, j: number) => boolean): Field {
  const f = createField(0, 0, 20, 20, 1);
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) f.values[j * f.nx + i] = solid(i, j) ? SOLID : EMPTY;
  return f;
}

const bottomRow = (f: Field): Uint8Array => {
  const a = new Uint8Array(f.nx * f.ny);
  for (let i = 0; i < f.nx; i++) a[i] = 1;
  return a;
};

const base = (j: number): boolean => j < 2;
const solidAt = (f: Field, i: number, j: number): boolean => f.values[j * f.nx + i] > 0;

describe('addSupports', () => {
  it('holds a floating block with a vertical strut down to the base', () => {
    const f = field((i, j) => base(j) || (i >= 8 && i < 12 && j >= 12 && j < 15));
    const anchor = bottomRow(f);
    const before = findFloating(f, anchor, 0);
    expect(before.floatingParts).toBe(1);

    const result = addSupports(before.field, before.floatingMask, 1);
    expect(result.supportsAdded).toBe(1);
    expect(findFloating(result.field, anchor, 0).floatingParts).toBe(0);
    // Straight down: the strut cells share one column and fill the gap rows 2..11.
    const cols = new Set<number>();
    result.supportMask.forEach((m, idx) => {
      if (m) cols.add(idx % f.nx);
    });
    expect(cols.size).toBe(1);
    const col = [...cols][0];
    for (let j = 2; j < 12; j++) expect(solidAt(result.field, col, j)).toBe(true);
  });

  it('uses the column where the gap is shortest', () => {
    // An L: the right leg hangs lower (to row 6), so the strut goes there.
    const f = field((i, j) => base(j) || (i >= 4 && i < 12 && j >= 12 && j < 14) || (i >= 10 && i < 12 && j >= 6 && j < 14));
    const report = findFloating(f, bottomRow(f), 0);
    const result = addSupports(report.field, report.floatingMask, 1);
    const strutCols = new Set<number>();
    result.supportMask.forEach((m, idx) => {
      if (m) strutCols.add(idx % f.nx);
    });
    expect([...strutCols].every((c) => c >= 10 && c < 12)).toBe(true);
  });

  it('stops at the first solid below, which may be another floating part with its own strut', () => {
    const f = field((i, j) => base(j) || (i >= 6 && i < 14 && j >= 8 && j < 10) || (i >= 9 && i < 11 && j >= 15 && j < 17));
    const anchor = bottomRow(f);
    const report = findFloating(f, anchor, 0);
    expect(report.floatingParts).toBe(2);
    const result = addSupports(report.field, report.floatingMask, 1);
    expect(result.supportsAdded).toBe(2);
    expect(findFloating(result.field, anchor, 0).floatingParts).toBe(0);
  });

  it('makes the strut as wide as asked, never narrower than one sample', () => {
    const f = field((i, j) => base(j) || (i >= 6 && i < 14 && j >= 12 && j < 15));
    const report = findFloating(f, bottomRow(f), 0);
    const width = (w: number): number => {
      const cols = new Set<number>();
      addSupports(report.field, report.floatingMask, w).supportMask.forEach((m, idx) => {
        if (m) cols.add(idx % f.nx);
      });
      return cols.size;
    };
    expect(width(3)).toBe(3);
    expect(width(0.2)).toBe(1);
  });

  it('only adds material: existing solid cells are untouched and not marked', () => {
    const f = field((i, j) => base(j) || (i >= 8 && i < 12 && j >= 12 && j < 15));
    const report = findFloating(f, bottomRow(f), 0);
    const result = addSupports(report.field, report.floatingMask, 2);
    for (let idx = 0; idx < f.nx * f.ny; idx++) {
      if (report.field.values[idx] > 0) {
        expect(result.field.values[idx]).toBe(report.field.values[idx]);
        expect(result.supportMask[idx]).toBe(0);
      }
    }
    expect(report.field.values).toEqual(f.values); // input not mutated
  });

  it('does nothing when no part floats', () => {
    const f = field((_i, j) => base(j));
    const report = findFloating(f, bottomRow(f), 0);
    const result = addSupports(report.field, report.floatingMask, 1);
    expect(result.supportsAdded).toBe(0);
    expect(result.field.values).toEqual(report.field.values);
  });
});
