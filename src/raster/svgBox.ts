import { msg, TranslatableError } from '../i18n';

/**
 * Works out the drawing area of an SVG and rewrites the root element so the
 * browser renders it at an exact pixel size with uniform scaling: one unit
 * across equals one unit down, whatever the file declared.
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** CSS pixels per unit for absolute SVG length units. */
const UNIT_PX: Readonly<Record<string, number>> = {
  '': 1, px: 1, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, pt: 96 / 72, pc: 16,
};

/** Absolute length in px, or null for relative / missing / invalid lengths ("100%", "auto", "2em"). */
export function parseLength(value: string | null): number | null {
  if (value === null) return null;
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value);
  if (!m) return null;
  const factor = UNIT_PX[m[2].toLowerCase()];
  const n = parseFloat(m[1]) * (factor ?? NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseViewBox(value: string | null): Box | null {
  if (value === null) return null;
  const parts = value.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [x, y, w, h] = parts;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/**
 * The area the drawing occupies, in user units: the viewBox when there is
 * one, otherwise the declared width and height. Null when neither is known,
 * in which case the caller has to measure the content.
 */
export function declaredBox(svgText: string): Box | null {
  const root = parseDoc(svgText).documentElement;
  const viewBox = parseViewBox(root.getAttribute('viewBox'));
  if (viewBox) return viewBox;
  const w = parseLength(root.getAttribute('width'));
  const h = parseLength(root.getAttribute('height'));
  if (w === null || h === null) return null;
  // Without a viewBox, user units are px from the origin.
  return { x: 0, y: 0, w, h };
}

/**
 * Returns the SVG with its root set to show exactly `box`, at width x height
 * pixels, scaled uniformly (preserveAspectRatio is forced to "xMidYMid meet").
 */
export function withBox(svgText: string, box: Box, width: number, height: number): string {
  const doc = parseDoc(svgText);
  const root = doc.documentElement;
  root.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  root.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return new XMLSerializer().serializeToString(doc);
}

/** Pixel size that fits `box` inside a square of `side`, keeping its proportions. */
export function fitInSquare(box: Box, side: number): { width: number; height: number } {
  const scale = side / Math.max(box.w, box.h);
  return { width: box.w * scale, height: box.h * scale };
}

function parseDoc(svgText: string): Document {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.documentElement.localName.toLowerCase() !== 'svg') throw new TranslatableError(msg('svg.invalid'));
  return doc;
}
