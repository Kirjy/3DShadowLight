import { type Msg, msg } from './i18n';
/**
 * Lamp parameters. All lengths in millimetres.
 * Heights (wallHeight, lightHeight) are measured from the mount wall surface,
 * i.e. from the back of the base plate.
 */
export interface LampParams {
  readonly plateSize: number;
  readonly wallHeight: number;
  readonly lightHeight: number;
  /** Shadow image size, % of the reachable projection ring (100 = fills it). */
  readonly shadowScale: number;
  readonly plateThickness: number;
  readonly wallThickness: number;
  /**
   * Optional solid band at the top and the ends of every wall, which holds shapes
   * from there too. It casts its own shadow (a square outline and corner lines), so 0 = none.
   */
  readonly frameWidth: number;
  /** Width of the vertical struts that hold loose parts of a stencil: 0 = none (loose parts block generation). */
  readonly supportWidth: number;
  readonly towerDiameter: number;
  readonly ledHoleDiameter: number;
  /** How far the LED sticks out above the tower tip. */
  readonly ledProtrusion: number;
  /** Optional socket at the tower tip for the lamp's base: 0 depth = no socket. */
  readonly socketDiameter: number;
  readonly socketDepth: number;
  readonly reliefDepth: number;
  readonly slotDepth: number;
  readonly slotClearance: number;
  /** Sampling step for stencils and relief. */
  readonly resolution: number;
}

export const DEFAULT_PARAMS: LampParams = Object.freeze({
  plateSize: 150,
  wallHeight: 60,
  lightHeight: 90,
  shadowScale: 100,
  plateThickness: 5,
  wallThickness: 2,
  frameWidth: 0,
  supportWidth: 0,
  towerDiameter: 20,
  ledHoleDiameter: 6,
  ledProtrusion: 5,
  socketDiameter: 10,
  socketDepth: 0,
  reliefDepth: 2,
  slotDepth: 2.5,
  slotClearance: 0.3,
  resolution: 0.25,
});

export interface ParamSpec {
  readonly key: keyof LampParams;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string;
  readonly advanced: boolean;
}

export const PARAM_SPECS: readonly ParamSpec[] = [
  { key: 'lightHeight', min: 20, max: 400, step: 1, unit: 'mm', advanced: false },
  { key: 'wallHeight', min: 15, max: 380, step: 1, unit: 'mm', advanced: false },
  { key: 'plateSize', min: 60, max: 400, step: 1, unit: 'mm', advanced: false },
  { key: 'shadowScale', min: 10, max: 200, step: 1, unit: '%', advanced: false },
  { key: 'plateThickness', min: 3, max: 15, step: 0.5, unit: 'mm', advanced: true },
  { key: 'wallThickness', min: 0.8, max: 6, step: 0.1, unit: 'mm', advanced: true },
  { key: 'frameWidth', min: 0, max: 15, step: 0.5, unit: 'mm', advanced: true },
  { key: 'supportWidth', min: 0, max: 5, step: 0.1, unit: 'mm', advanced: true },
  { key: 'towerDiameter', min: 8, max: 60, step: 0.5, unit: 'mm', advanced: true },
  { key: 'ledHoleDiameter', min: 2, max: 20, step: 0.5, unit: 'mm', advanced: true },
  { key: 'ledProtrusion', min: 1, max: 20, step: 0.5, unit: 'mm', advanced: true },
  { key: 'socketDepth', min: 0, max: 100, step: 0.5, unit: 'mm', advanced: true },
  { key: 'socketDiameter', min: 2, max: 58, step: 0.1, unit: 'mm', advanced: true },
  { key: 'reliefDepth', min: 0.4, max: 10, step: 0.1, unit: 'mm', advanced: true },
  { key: 'slotDepth', min: 1, max: 10, step: 0.5, unit: 'mm', advanced: true },
  { key: 'slotClearance', min: 0, max: 1, step: 0.05, unit: 'mm', advanced: true },
  { key: 'resolution', min: 0.1, max: 1, step: 0.05, unit: 'mm', advanced: true },
];

const MIN_LIGHT_ABOVE_WALL = 5;
/** Plastic kept around the lamp socket and under its ledge. */
export const SOCKET_WALL = 1;
/** Narrowest strut a 0.4 mm nozzle prints reliably. */
export const MIN_SUPPORT_WIDTH = 0.6;
const MIN_TOWER_BELOW_SOCKET = 2;
const MIN_STENCIL_WINDOW = 5;
/** Largest sample grid per part; beyond this the browser stalls or runs out of memory. */
export const MAX_GRID_CELLS = 4_000_000;

/** Returns the problems as translatable messages; empty when the parameters are usable. */
export function validateParams(p: LampParams): Msg[] {
  const errors: Msg[] = [];
  for (const spec of PARAM_SPECS) {
    const v = p[spec.key];
    if (!Number.isFinite(v) || v < spec.min || v > spec.max) {
      errors.push(msg('validation.range', { label: msg(`params.${spec.key}`), min: spec.min, max: spec.max, unit: spec.unit }));
    }
  }
  if (errors.length > 0) return errors;

  if (p.lightHeight < p.wallHeight + MIN_LIGHT_ABOVE_WALL) {
    errors.push(msg('validation.lightAboveWalls', { min: MIN_LIGHT_ABOVE_WALL }));
  }
  if (p.slotDepth >= p.plateThickness - 1) {
    errors.push(msg('validation.slotDepth', { min: 1 }));
  }
  const window = p.wallHeight - p.plateThickness - bottomBand(p) - p.frameWidth;
  if (window < MIN_STENCIL_WINDOW) {
    errors.push(msg('validation.wallsTooShort'));
  }
  if (p.ledHoleDiameter >= p.towerDiameter - 2) {
    errors.push(msg('validation.ledHole', { gap: 2 }));
  }
  if (p.towerDiameter > p.plateSize / 2) {
    errors.push(msg('validation.towerDiameter'));
  }
  const cells = Math.max(p.plateSize * p.plateSize, p.plateSize * p.wallHeight) / (p.resolution * p.resolution);
  if (cells > MAX_GRID_CELLS) {
    const minStep = Math.ceil(Math.sqrt(cells / MAX_GRID_CELLS) * p.resolution * 100) / 100;
    errors.push(msg('validation.detailTooFine', { step: minStep }));
  }
  errors.push(...socketErrors(p));
  if (p.supportWidth > 0 && p.supportWidth < MIN_SUPPORT_WIDTH) {
    errors.push(msg('validation.supportWidth', { min: MIN_SUPPORT_WIDTH }));
  }
  if (p.lightHeight - p.ledProtrusion <= p.plateThickness + 5) {
    errors.push(msg('validation.lampTooLow'));
  }
  return errors;
}

function socketErrors(p: LampParams): Msg[] {
  if (p.socketDepth <= 0) return [];
  const errors: Msg[] = [];
  if (p.socketDiameter <= p.ledHoleDiameter) {
    errors.push(msg('validation.socketNarrow'));
  }
  if (p.socketDiameter > p.towerDiameter - 2 * SOCKET_WALL) {
    errors.push(msg('validation.socketWide', { gap: 2 * SOCKET_WALL }));
  }
  const towerLength = p.lightHeight - p.ledProtrusion - p.plateThickness;
  if (p.socketDepth > towerLength - MIN_TOWER_BELOW_SOCKET) {
    errors.push(msg('validation.socketDeep'));
  }
  return errors;
}

/** Solid band height above the plate at the bottom of each wall. */
export function bottomBand(p: LampParams): number {
  return Math.max(p.frameWidth, p.reliefDepth + 1);
}
