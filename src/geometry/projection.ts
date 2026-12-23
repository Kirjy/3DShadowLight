import { bottomBand, type LampParams } from '../params';

/**
 * Model frame: the mount wall is the plane z = 0, x points right and y up
 * when you face the wall, z points out of the wall toward you.
 * The light sits on the z axis at z = lightHeight.
 */

export type WallId = 'E' | 'N' | 'W' | 'S';

export interface WallFrame {
  readonly id: WallId;
  /** Outward unit normal in the XY plane. */
  readonly nx: number;
  readonly ny: number;
  /** Tangent: s increases to the right of a viewer standing outside the lamp. */
  readonly tx: number;
  readonly ty: number;
  /** Distance from the lamp axis to the wall mid-plane. */
  readonly offset: number;
  /** Wall length along s, centred on s = 0. */
  readonly length: number;
}

export interface LampLayout {
  readonly walls: readonly WallFrame[];
  /** Distance from the lamp axis to the wall mid-planes. */
  readonly wallOffset: number;
  /** z of the wall's bottom edge (inside the slot). */
  readonly wallBottom: number;
  /** z where the stencil window starts (above the bottom band). */
  readonly windowBottom: number;
  /** z where the stencil window ends (below the top band). */
  readonly windowTop: number;
  /** Half-size of the square ring edge reached by light grazing the wall tops. */
  readonly ringOuterHalf: number;
  /** Half-size of the square ring edge reached by light grazing the window bottom. */
  readonly ringInnerHalf: number;
  /** Side of the shadow SVG once projected on the mount wall. */
  readonly shadowImageSide: number;
  /** Half-size of the square the background SVG covers on the plate. */
  readonly reliefHalf: number;
  /** Wire groove on the plate's back, from the centre to the S edge: half-width and ceiling height. */
  readonly cableGrooveHalfWidth: number;
  readonly cableGrooveTop: number;
}

const PLATE_EDGE_MARGIN = 2;
const RELIEF_MARGIN = 1.5;

const WALL_ANGLES: ReadonlyArray<readonly [WallId, number]> = [
  ['E', 0],
  ['N', Math.PI / 2],
  ['W', Math.PI],
  ['S', (3 * Math.PI) / 2],
];

export function computeLayout(p: LampParams): LampLayout {
  const t = p.wallThickness;
  const wallOffset = p.plateSize / 2 - PLATE_EDGE_MARGIN - t / 2;
  const walls = WALL_ANGLES.map(([id, angle]): WallFrame => {
    const nx = round(Math.cos(angle));
    const ny = round(Math.sin(angle));
    // N and S run the full width; E and W fit between them.
    const fullLength = id === 'N' || id === 'S';
    return {
      id,
      nx,
      ny,
      tx: -ny,
      ty: nx,
      offset: wallOffset,
      length: fullLength ? 2 * wallOffset + t : 2 * wallOffset - t,
    };
  });
  const windowBottom = p.plateThickness + bottomBand(p);
  const windowTop = p.wallHeight - p.frameWidth;
  const ringOuterHalf = projectRadius(wallOffset, p.wallHeight, p.lightHeight);
  return {
    walls,
    wallOffset,
    wallBottom: p.plateThickness - p.slotDepth,
    windowBottom,
    windowTop,
    ringOuterHalf,
    ringInnerHalf: projectRadius(wallOffset, windowBottom, p.lightHeight),
    shadowImageSide: (2 * ringOuterHalf * p.shadowScale) / 100,
    reliefHalf: wallOffset - t / 2 - p.slotClearance / 2 - RELIEF_MARGIN,
    cableGrooveHalfWidth: p.ledHoleDiameter / 2,
    cableGrooveTop: p.plateThickness / 2,
  };
}

/** Distance from the axis where a ray from the light through (r, z) meets z = 0. */
export function projectRadius(r: number, z: number, lightHeight: number): number {
  return (r * lightHeight) / (lightHeight - z);
}

export interface Point2 {
  readonly x: number;
  readonly y: number;
}

/** Where light passing the wall point (s, z) lands on the mount wall. */
export function wallPointToMount(wall: WallFrame, s: number, z: number, lightHeight: number): Point2 {
  const k = lightHeight / (lightHeight - z);
  return {
    x: (wall.offset * wall.nx + s * wall.tx) * k,
    y: (wall.offset * wall.ny + s * wall.ty) * k,
  };
}

/**
 * Maps a mount-wall point (mm) to normalised image coordinates of a square
 * image of the given side centred on the lamp: u right, v down, both in [0, 1].
 */
export function mountToImage(pt: Point2, side: number): Point2 {
  return { x: pt.x / side + 0.5, y: 0.5 - pt.y / side };
}

function round(v: number): number {
  return Math.round(v * 1e9) / 1e9;
}
