import { type LampLayout, mountToImage, type WallFrame, wallPointToMount } from '../geometry/projection';
import type { LampParams } from '../params';
import { createField, EMPTY, type Field, sampleX, sampleY, SOLID, solidity } from '../mask/grid';
import { findFloating } from '../mask/components';
import { addSupports } from '../mask/supports';
import { type LumImage, sampleLum } from '../raster/luminance';

/** Floating parts below this area (mm²) are unprintable dust: they are dropped. */
export const SPECK_AREA = 0.3;
/** Orientation notch cut in the tab, on the left when seen from outside. */
const NOTCH_WIDTH = 3;
const NOTCH_HEIGHT_RATIO = 0.6;
/** Room left around the wire where the S wall's tab crosses the cable groove. */
const WIRE_PASSAGE_CLEARANCE = 0.5;

export interface WallStencil {
  readonly wall: WallFrame;
  /** Solid > 0 in wall coordinates: x = s along the wall, y = z height. */
  readonly field: Field;
  readonly floatingMask: Uint8Array;
  readonly floatingParts: number;
  readonly floatingArea: number;
  readonly specksRemoved: number;
  /** 1 for strut cells added to hold loose parts (supportWidth > 0). */
  readonly supportMask: Uint8Array;
  readonly supportsAdded: number;
}

/**
 * Samples the shadow image through the light onto one wall: dark pixels
 * become material, light pixels become holes. The base (and the optional
 * frame) anchors everything; any solid part not joined to it is floating.
 */
export function buildWallStencil(wall: WallFrame, layout: LampLayout, p: LampParams, image: LumImage): WallStencil {
  const half = wall.length / 2;
  const field = createField(-half, layout.wallBottom, wall.length, p.wallHeight - layout.wallBottom, p.resolution);
  const anchor = new Uint8Array(field.nx * field.ny);
  const notchTop = layout.wallBottom + p.slotDepth * NOTCH_HEIGHT_RATIO;
  // The S wall's tab crosses the cable groove: keep the wire's way open.
  const crossesGroove = wall.id === 'S';
  const passageHalf = layout.cableGrooveHalfWidth + WIRE_PASSAGE_CLEARANCE;
  const passageTop = layout.cableGrooveTop + WIRE_PASSAGE_CLEARANCE;

  for (let j = 0; j < field.ny; j++) {
    const z = sampleY(field, j);
    for (let i = 0; i < field.nx; i++) {
      const s = sampleX(field, i);
      const idx = j * field.nx + i;
      const inPassage = crossesGroove && Math.abs(s) < passageHalf && z < passageTop;
      if ((s < -half + NOTCH_WIDTH && z < notchTop) || inPassage) {
        field.values[idx] = EMPTY;
      } else if (z < layout.windowBottom || z > layout.windowTop || Math.abs(s) > half - p.frameWidth) {
        field.values[idx] = SOLID;
        anchor[idx] = 1;
      } else {
        const uv = mountToImage(wallPointToMount(wall, s, z, p.lightHeight), layout.shadowImageSide);
        field.values[idx] = solidity(sampleLum(image, uv.x, uv.y));
      }
    }
  }

  const report = findFloating(field, anchor, SPECK_AREA);
  const none = { supportMask: new Uint8Array(field.nx * field.ny), supportsAdded: 0 };
  if (p.supportWidth <= 0 || report.floatingParts === 0) return { wall, ...report, ...none };

  const supported = addSupports(report.field, report.floatingMask, p.supportWidth);
  const after = findFloating(supported.field, anchor, SPECK_AREA);
  return {
    wall,
    ...after,
    specksRemoved: report.specksRemoved,
    supportMask: supported.supportMask,
    supportsAdded: supported.supportsAdded,
  };
}
