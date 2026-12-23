/**
 * Checks that an SVG only uses black and white, so it maps cleanly to
 * solid / empty in a 3D model.
 */

import { type Msg, msg } from '../i18n';

export interface SvgCheck {
  readonly ok: boolean;
  readonly errors: readonly Msg[];
}

const ALLOWED = new Set([
  'none', 'transparent', 'currentcolor', 'inherit', 'black', 'white',
  '#000', '#000000', '#fff', '#ffffff', '#000f', '#000000ff', '#ffff', '#ffffffff',
  'rgb(0,0,0)', 'rgb(255,255,255)', 'rgb(0%,0%,0%)', 'rgb(100%,100%,100%)',
]);

const COLOR_PROPS = ['fill', 'stroke', 'color', 'stop-color', 'flood-color', 'lighting-color'];
const OPACITY_PROPS = ['opacity', 'fill-opacity', 'stroke-opacity'];
const FORBIDDEN_ELEMENTS = ['image', 'foreignobject', 'lineargradient', 'radialgradient', 'filter', 'mask', 'pattern'];
const MAX_SVG_BYTES = 5 * 1024 * 1024;
const MAX_LISTED = 5;

export function normaliseColor(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '').replace(/!important$/, '');
}

export function isAllowedColor(value: string): boolean {
  return ALLOWED.has(normaliseColor(value));
}

function isFullOpacity(value: string): boolean {
  const v = value.trim();
  const n = v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v);
  return Number.isFinite(n) && (n >= 0.999 || n <= 0.001);
}

/** Pulls "prop: value" pairs out of an inline style or a <style> sheet. */
export function declarations(css: string): [string, string][] {
  const out: [string, string][] = [];
  const re = /([a-z-]+)\s*:\s*([^;{}]+)/gi;
  for (let m = re.exec(css); m !== null; m = re.exec(css)) {
    out.push([m[1].toLowerCase(), m[2].trim()]);
  }
  return out;
}

export function checkSvg(text: string): SvgCheck {
  if (text.length > MAX_SVG_BYTES) return fail([msg('svg.tooLarge', { size: MAX_SVG_BYTES / (1024 * 1024) })]);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.localName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) {
    return fail([msg('svg.invalid')]);
  }

  // Keyed by content, so each problem is listed once.
  const problems = new Map<string, Msg>();
  const add = (m: Msg): void => {
    problems.set(JSON.stringify(m), m);
  };
  const badColors = new Set<string>();
  const inspect = (prop: string, value: string): void => {
    if (COLOR_PROPS.includes(prop) && !isAllowedColor(value)) badColors.add(normaliseColor(value));
    if (OPACITY_PROPS.includes(prop) && !isFullOpacity(value)) {
      add(msg('svg.opacity'));
    }
  };

  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    const name = el.localName.toLowerCase();
    if (FORBIDDEN_ELEMENTS.includes(name)) {
      add(msg('svg.element', { element: el.nodeName }));
    }
    if (name === 'style') declarations(el.textContent ?? '').forEach(([p, v]) => inspect(p, v));
    for (const prop of [...COLOR_PROPS, ...OPACITY_PROPS]) {
      const v = el.getAttribute(prop);
      if (v !== null) inspect(prop, v);
    }
    const style = el.getAttribute('style');
    if (style) declarations(style).forEach(([p, v]) => inspect(p, v));
  }

  if (badColors.size > 0) {
    const listed = [...badColors].slice(0, MAX_LISTED).join(', ');
    add(msg('svg.colors', { colors: `${listed}${badColors.size > MAX_LISTED ? ', …' : ''}` }));
  }
  return problems.size === 0 ? { ok: true, errors: [] } : fail([...problems.values()]);
}

function fail(errors: Msg[]): SvgCheck {
  return { ok: false, errors };
}
