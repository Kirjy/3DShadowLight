import { labelComponents } from './components';
import { type Field, SOLID, withValues } from './grid';

export interface SupportResult {
  /** Field with the struts added (input untouched). */
  readonly field: Field;
  /** 1 for cells that are strut material. */
  readonly supportMask: Uint8Array;
  readonly supportsAdded: number;
}

/**
 * Holds every floating part with a vertical strut down to the first solid
 * below it. Vertical struts cast the thinnest shadow a wall can make: the light
 * spreads heights on the mount wall more than widths, and the line they cast
 * points at the lamp, like a ray. Each strut uses the column of its part where
 * the drop is shortest. A strut may land on another floating part, which gets
 * its own strut, so every chain ends on the wall's base.
 */
export function addSupports(field: Field, floatingMask: Uint8Array, width: number): SupportResult {
  const { nx, ny } = field;
  const parts = labelComponents(withValues(field, Float32Array.from(floatingMask, (m) => (m ? 1 : -1))));
  const values = new Float32Array(field.values);
  const supportMask = new Uint8Array(nx * ny);
  const strutCells = Math.max(1, Math.round(width / field.dx));
  let supportsAdded = 0;

  for (const strut of shortestDrops(field, parts.labels, parts.count)) {
    const first = Math.min(Math.max(0, strut.column - Math.floor((strutCells - 1) / 2)), Math.max(0, nx - strutCells));
    for (let i = first; i < Math.min(nx, first + strutCells); i++) {
      for (let j = strut.top; j > strut.landing; j--) {
        const idx = j * nx + i;
        if (values[idx] > 0) continue;
        values[idx] = SOLID;
        supportMask[idx] = 1;
      }
    }
    supportsAdded++;
  }
  return { field: withValues(field, values), supportMask, supportsAdded };
}

interface Drop {
  readonly column: number;
  /** Highest strut row (just under the part) and the solid row it lands on. */
  readonly top: number;
  readonly landing: number;
}

/** For each labelled part, the column with the shortest empty drop to solid material below. */
function shortestDrops(field: Field, labels: Uint32Array, count: number): Drop[] {
  const { nx, ny, values } = field;
  const best: (Drop | null)[] = new Array<Drop | null>(count + 1).fill(null);
  const seen = new Set<number>();
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const l = labels[j * nx + i];
      if (l === 0 || seen.has(l * nx + i)) continue;
      seen.add(l * nx + i); // lowest cell of part l in column i
      let landing = j - 1;
      while (landing >= 0 && !(values[landing * nx + i] > 0)) landing--;
      if (landing < 0) continue;
      const current = best[l];
      if (!current || j - landing < current.top + 1 - current.landing) best[l] = { column: i, top: j - 1, landing };
    }
  }
  return best.filter((d): d is Drop => d !== null);
}
