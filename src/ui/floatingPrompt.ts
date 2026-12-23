import { t } from '../i18n';
import type { LampParams } from '../params';
import { type Choice, choiceDialog } from './confirm';

export type FloatingFix = 'supports' | 'frame' | 'oneBody';

/** Strut width offered for loose parts: about three lines of a 0.4 mm nozzle. */
export const OFFERED_SUPPORT_WIDTH = 1;
/** Frame width offered: thin, so its outline stays faint. */
export const OFFERED_FRAME_WIDTH = 1;

export interface FloatingSituation {
  readonly parts: number;
  /** Supports were already on and did not hold every part: offering them again would change nothing. */
  readonly supportsOn: boolean;
  /** A thin frame alone would hold every loose part. */
  readonly frameHoldsAll: boolean;
  /** Every loose part touches the next wall at a corner, so the one-body STL holds together. */
  readonly oneBodyPrintable: boolean;
}

/** The ways forward that actually work in this situation, best first. */
export function floatingChoices(s: FloatingSituation): Choice<FloatingFix>[] {
  const count = s.parts;
  const choices: Choice<FloatingFix>[] = [];
  if (!s.supportsOn) {
    choices.push({
      id: 'supports',
      label: t('floating.supportsLabel', { width: OFFERED_SUPPORT_WIDTH }),
      detail: t('floating.supportsDetail'),
    });
  }
  if (s.frameHoldsAll) {
    choices.push({
      id: 'frame',
      label: t('floating.frameLabel', { width: OFFERED_FRAME_WIDTH }),
      detail: t('floating.frameDetail', { count }),
    });
  }
  if (s.oneBodyPrintable) {
    choices.push({ id: 'oneBody', label: t('floating.oneBodyLabel'), detail: t('floating.oneBodyDetail', { count }) });
  }
  return choices;
}

/** Settings for a fix that changes them, or null for the one-body route, which keeps them. */
export function paramsForFix(p: LampParams, fix: FloatingFix): LampParams | null {
  if (fix === 'supports') return { ...p, supportWidth: Math.max(p.supportWidth, OFFERED_SUPPORT_WIDTH) };
  if (fix === 'frame') return { ...p, frameWidth: Math.max(p.frameWidth, OFFERED_FRAME_WIDTH) };
  return null;
}

/** Asks how to handle loose parts. Resolves the chosen fix, or null to fix the SVG instead. */
export function offerFloatingFix(dialog: HTMLDialogElement, s: FloatingSituation): Promise<FloatingFix | null> {
  return choiceDialog(dialog, {
    title: t('floating.title', { count: s.parts }),
    message: t('floating.message', { count: s.parts }),
    choices: floatingChoices(s),
    cancelLabel: t('floating.cancel'),
  });
}
