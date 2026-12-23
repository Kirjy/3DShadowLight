import { assessFit, planFit } from '../geometry/fit';
import { computeLayout } from '../geometry/projection';
import { formatNumber, type Msg, msg, t } from '../i18n';
import type { LampParams } from '../params';
import { confirmDialog } from './confirm';

export type FitOutcome =
  | { readonly kind: 'fits' }
  | { readonly kind: 'updated'; readonly params: LampParams }
  | { readonly kind: 'declined' }
  | { readonly kind: 'impossible'; readonly reason: Msg };

const mm = (v: number): number => Math.round(v);

/** If the drawing is cropped, asks whether to change other settings so it fits. */
export async function offerFit(dialog: HTMLDialogElement, p: LampParams, extent: number): Promise<FitOutcome> {
  const plan = planFit(p, extent);
  if (!plan) return { kind: 'fits' };
  if (!plan.ok) return { kind: 'impossible', reason: plan.reason };

  const fit = assessFit(p, extent);
  const sizeOnWall = computeLayout(p).shadowImageSide;
  const accepted = await confirmDialog(dialog, {
    title: t('fit.title'),
    message: t('fit.message', { scale: p.shadowScale, reach: mm(fit.drawingReach), shade: mm(fit.shadeReach) }),
    rows: plan.changes.map((c) => [t(`params.${c.key}`), `${formatNumber(c.from)} ${c.unit}`, `${formatNumber(c.to)} ${c.unit}`] as const),
    note: t('fit.note', { size: mm(sizeOnWall) }),
    confirmLabel: t('fit.confirm'),
    cancelLabel: t('fit.cancel'),
  });
  return accepted ? { kind: 'updated', params: plan.params } : { kind: 'declined' };
}

/** Warning shown while the drawing is cropped, or null if it fits. */
export function cropWarning(p: LampParams, extent: number): Msg | null {
  const fit = assessFit(p, extent);
  if (fit.fits) return null;
  return msg('fit.cropped', { reach: mm(fit.drawingReach), shade: mm(fit.shadeReach) });
}
