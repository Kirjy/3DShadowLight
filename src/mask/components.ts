import { EMPTY, type Field, withValues } from './grid';

export interface FloatingReport {
  /** Field with tiny specks erased. */
  readonly field: Field;
  /** 1 for cells of floating parts that are too big to drop silently. */
  readonly floatingMask: Uint8Array;
  readonly floatingParts: number;
  readonly floatingArea: number;
  readonly specksRemoved: number;
}

/**
 * Finds solid parts (4-connected) that do not touch any anchor cell.
 * Parts smaller than speckArea (mm²) are erased; larger ones are reported.
 */
export function findFloating(field: Field, anchor: Uint8Array, speckArea: number): FloatingReport {
  const { nx, ny } = field;
  const { labels, count } = labelComponents(field);
  const anchored = new Uint8Array(count + 1);
  const size = new Uint32Array(count + 1);
  for (let idx = 0; idx < nx * ny; idx++) {
    const l = labels[idx];
    if (l === 0) continue;
    size[l]++;
    if (anchor[idx]) anchored[l] = 1;
  }

  const cellArea = field.dx * field.dy;
  const isSpeck = (l: number): boolean => size[l] * cellArea < speckArea;
  let floatingParts = 0;
  let floatingArea = 0;
  let specksRemoved = 0;
  for (let l = 1; l <= count; l++) {
    if (anchored[l]) continue;
    if (isSpeck(l)) {
      specksRemoved++;
    } else {
      floatingParts++;
      floatingArea += size[l] * cellArea;
    }
  }

  const values = new Float32Array(field.values);
  const floatingMask = new Uint8Array(nx * ny);
  for (let idx = 0; idx < nx * ny; idx++) {
    const l = labels[idx];
    if (l === 0 || anchored[l]) continue;
    if (isSpeck(l)) values[idx] = EMPTY;
    else floatingMask[idx] = 1;
  }
  return { field: withValues(field, values), floatingMask, floatingParts, floatingArea, specksRemoved };
}

export interface Labels {
  readonly labels: Uint32Array;
  readonly count: number;
}

/** Labels 4-connected solid regions with an iterative flood fill. */
export function labelComponents(field: Field): Labels {
  const { nx, ny, values } = field;
  const labels = new Uint32Array(nx * ny);
  const stack = new Int32Array(nx * ny);
  let count = 0;
  for (let seed = 0; seed < nx * ny; seed++) {
    if (labels[seed] !== 0 || !(values[seed] > 0)) continue;
    count++;
    let top = 0;
    stack[top++] = seed;
    labels[seed] = count;
    while (top > 0) {
      const idx = stack[--top];
      const i = idx % nx;
      const neighbours = [i > 0 ? idx - 1 : -1, i < nx - 1 ? idx + 1 : -1, idx - nx, idx + nx];
      for (const n of neighbours) {
        if (n < 0 || n >= nx * ny || labels[n] !== 0 || !(values[n] > 0)) continue;
        labels[n] = count;
        stack[top++] = n;
      }
    }
  }
  return { labels, count };
}
