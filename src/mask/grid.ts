/**
 * A scalar field sampled at cell centres over a rectangle.
 * Values > 0 are solid material, values <= 0 are empty.
 * Sample (i, j) sits at (x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy).
 */
export interface Field {
  readonly nx: number;
  readonly ny: number;
  readonly x0: number;
  readonly y0: number;
  readonly dx: number;
  readonly dy: number;
  readonly values: Float32Array;
}

export const SOLID = 0.5;
export const EMPTY = -0.5;

export function createField(x0: number, y0: number, width: number, height: number, step: number): Field {
  const nx = Math.max(2, Math.round(width / step));
  const ny = Math.max(2, Math.round(height / step));
  return { nx, ny, x0, y0, dx: width / nx, dy: height / ny, values: new Float32Array(nx * ny) };
}

export function sampleX(f: Field, i: number): number {
  return f.x0 + (i + 0.5) * f.dx;
}

export function sampleY(f: Field, j: number): number {
  return f.y0 + (j + 0.5) * f.dy;
}

/** Value with an EMPTY border outside the grid, so every contour closes. */
export function valueAt(f: Field, i: number, j: number): number {
  if (i < 0 || j < 0 || i >= f.nx || j >= f.ny) return EMPTY;
  return f.values[j * f.nx + i];
}

/**
 * Field value for a luminance: dark is solid. Never exactly 0, so marching
 * squares cannot put vertices of two loops on the same sample.
 */
export function solidity(lum: number): number {
  const v = 0.5 - lum;
  return v === 0 ? -1e-4 : v;
}

export function withValues(f: Field, values: Float32Array): Field {
  return { ...f, values };
}
