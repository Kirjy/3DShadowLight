import { describe, expect, it } from 'vitest';
import { declaredBox, fitInSquare, parseLength, parseViewBox, withBox } from '../src/raster/svgBox';

const NS = 'xmlns="http://www.w3.org/2000/svg"';

describe('parseLength', () => {
  it('converts absolute units to px', () => {
    expect(parseLength('100')).toBe(100);
    expect(parseLength('100px')).toBe(100);
    expect(parseLength('1in')).toBe(96);
    expect(parseLength('25.4mm')).toBeCloseTo(96);
    expect(parseLength('72pt')).toBeCloseTo(96);
  });

  it('returns null for relative, missing or invalid lengths', () => {
    expect(parseLength(null)).toBeNull();
    expect(parseLength('100%')).toBeNull();
    expect(parseLength('2em')).toBeNull();
    expect(parseLength('auto')).toBeNull();
    expect(parseLength('-5')).toBeNull();
  });
});

describe('parseViewBox', () => {
  it('accepts spaces and commas', () => {
    expect(parseViewBox('0,0 200, 100')).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });

  it('rejects malformed or empty boxes', () => {
    expect(parseViewBox('0 0 100')).toBeNull();
    expect(parseViewBox('0 0 0 100')).toBeNull();
    expect(parseViewBox(null)).toBeNull();
  });
});

describe('declaredBox', () => {
  it('prefers the viewBox over width and height', () => {
    expect(declaredBox(`<svg ${NS} width="400" height="100" viewBox="5 5 100 100"/>`)).toEqual({ x: 5, y: 5, w: 100, h: 100 });
  });

  it('falls back to absolute width and height', () => {
    expect(declaredBox(`<svg ${NS} width="200mm" height="100mm"/>`)?.w).toBeCloseTo((200 * 96) / 25.4);
  });

  it('is null when the size is unknown', () => {
    expect(declaredBox(`<svg ${NS}/>`)).toBeNull();
    expect(declaredBox(`<svg ${NS} width="100%" height="100%"/>`)).toBeNull();
  });

  it('throws on documents that are not SVG', () => {
    expect(() => declaredBox('<html/>')).toThrow(/not a valid SVG/);
  });
});

describe('withBox', () => {
  it('forces uniform scaling and an exact pixel size', () => {
    const out = withBox(`<svg ${NS} width="400" height="100" viewBox="0 0 100 100" preserveAspectRatio="none"><circle r="1"/></svg>`,
      { x: 0, y: 0, w: 100, h: 100 }, 64, 64);
    const root = new DOMParser().parseFromString(out, 'image/svg+xml').documentElement;
    expect(root.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(root.getAttribute('width')).toBe('64');
    expect(root.getAttribute('height')).toBe('64');
    expect(root.getAttribute('viewBox')).toBe('0 0 100 100');
    expect(out).toContain('circle');
  });
});

describe('fitInSquare', () => {
  it('keeps the proportions of wide and tall drawings', () => {
    expect(fitInSquare({ x: 0, y: 0, w: 200, h: 100 }, 1000)).toEqual({ width: 1000, height: 500 });
    expect(fitInSquare({ x: 0, y: 0, w: 50, h: 150 }, 300)).toEqual({ width: 100, height: 300 });
  });
});
