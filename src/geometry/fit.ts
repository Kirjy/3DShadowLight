import { type Msg, msg } from '../i18n';
import { type LampParams, PARAM_SPECS, validateParams } from '../params';
import type { LumImage } from '../raster/luminance';
import { computeLayout, projectRadius } from './projection';

/** Smallest gap kept between the wall tops and the light when raising the walls. */
export const MIN_FIT_GAP = 15;
const LUM_THRESHOLD = 0.5;

/**
 * How far the black content reaches from the image centre, measured as a
 * square (max of |dx|, |dy|), as a fraction of the image side: 0 to 0.5.
 */
export function contentExtent(img: LumImage): number {
  let extent = 0;
  for (let y = 0; y < img.height; y++) {
    const dy = Math.abs((y + 0.5) / img.height - 0.5);
    for (let x = 0; x < img.width; x++) {
      if (img.data[y * img.width + x] >= LUM_THRESHOLD) continue;
      const d = Math.max(Math.abs((x + 0.5) / img.width - 0.5), dy);
      if (d > extent) extent = d;
    }
  }
  return extent;
}

export interface FitAssessment {
  readonly fits: boolean;
  /** How far the drawing reaches from the lamp axis on the mount wall (mm). */
  readonly drawingReach: number;
  /** How far the wall windows can shade, below the top frame band if any (mm). */
  readonly shadeReach: number;
}

export function assessFit(p: LampParams, extent: number): FitAssessment {
  const layout = computeLayout(p);
  const drawingReach = extent * layout.shadowImageSide;
  const shadeReach = projectRadius(layout.wallOffset, layout.windowTop, p.lightHeight);
  return { fits: drawingReach <= shadeReach + 1e-6, drawingReach, shadeReach };
}

export interface ParamChange {
  readonly key: keyof LampParams;
  readonly unit: string;
  readonly from: number;
  readonly to: number;
}

export type FitPlan =
  | { readonly ok: true; readonly params: LampParams; readonly changes: readonly ParamChange[] }
  | { readonly ok: false; readonly reason: Msg };

/**
 * Settings that make the whole drawing fall inside the wall windows while
 * keeping its size on the mount wall: raise the walls (keeping the light at
 * least MIN_FIT_GAP above them); if that is not enough, raise the light too.
 * The shadow size % is then recomputed for the new reach. Null if it fits.
 */
export function planFit(p: LampParams, extent: number): FitPlan | null {
  if (assessFit(p, extent).fits) return null;
  const layout = computeLayout(p);
  const a = layout.wallOffset;
  const f = p.frameWidth;
  const sizeOnWall = layout.shadowImageSide;
  const need = extent * sizeOnWall;
  const gap = Math.min(p.lightHeight - p.wallHeight, MIN_FIT_GAP);

  // shadeReach = a·h / (h − w + f)  ⇒  w ≥ h + f − a·h / need
  let light = p.lightHeight;
  let wall = Math.ceil(light + f - (a * light) / need);
  if (wall > light - gap) {
    light = Math.ceil((need * (gap + f)) / a);
    wall = light - gap;
  }
  const outer = projectRadius(a, wall, light);
  const scale = Math.floor((sizeOnWall / (2 * outer)) * 100);
  const next: LampParams = { ...p, lightHeight: light, wallHeight: wall, shadowScale: scale };

  const errors = validateParams(next);
  if (errors.length > 0 || !assessFit(next, extent).fits) {
    return { ok: false, reason: msg('fit.impossible') };
  }
  return { ok: true, params: next, changes: diff(p, next) };
}

function diff(before: LampParams, after: LampParams): ParamChange[] {
  return PARAM_SPECS.filter((s) => before[s.key] !== after[s.key]).map((s) => ({
    key: s.key,
    unit: s.unit,
    from: before[s.key],
    to: after[s.key],
  }));
}
