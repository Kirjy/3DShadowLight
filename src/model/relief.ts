import type { LampLayout } from '../geometry/projection';
import type { LampParams } from '../params';
import { createField, type Field, sampleX, sampleY, solidity } from '../mask/grid';
import { type LumImage, sampleLum } from '../raster/luminance';

/**
 * Samples the background SVG over the plate area inside the walls:
 * black becomes raised relief. Viewed from the front, x is right and y up.
 */
export function buildReliefField(layout: LampLayout, p: LampParams, image: LumImage): Field {
  const q = layout.reliefHalf;
  const field = createField(-q, -q, 2 * q, 2 * q, p.resolution);
  for (let j = 0; j < field.ny; j++) {
    const v = 0.5 - sampleY(field, j) / (2 * q);
    for (let i = 0; i < field.nx; i++) {
      const u = sampleX(field, i) / (2 * q) + 0.5;
      field.values[j * field.nx + i] = solidity(sampleLum(image, u, v));
    }
  }
  return field;
}
