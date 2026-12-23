import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BoxGeometry } from 'three';
import { unzipSync } from 'fflate';
import { checkSvg, declarations, isAllowedColor } from '../src/raster/svgValidate';
import { rgbaToLum, sampleLum } from '../src/raster/luminance';
import { assemblyNotes, geometryToStl, partFiles, zipFiles } from '../src/export/stl';
import type { LampModel } from '../src/model/lamp';
import { DEFAULT_PARAMS } from '../src/params';
import { computeLayout } from '../src/geometry/projection';
import { tr } from '../src/i18n';

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`;

describe('checkSvg', () => {
  it('accepts the bundled default SVGs', () => {
    for (const name of ['shadow', 'background']) {
      expect(checkSvg(readFileSync(`src/defaults/${name}.svg`, 'utf8'))).toEqual({ ok: true, errors: [] });
    }
  });

  it('accepts black and white written in any common notation', () => {
    const body = '<rect fill="#000"/><rect fill="WHITE"/><rect style="fill: rgb(0, 0, 0); stroke:#FFFFFF"/><rect fill="none"/>';
    expect(checkSvg(svg(body)).ok).toBe(true);
  });

  it('rejects other colours in attributes, inline styles and style sheets', () => {
    const result = checkSvg(svg('<style>.a{fill:#123456}</style><rect fill="red"/><rect style="stroke: grey"/>'));
    expect(result.ok).toBe(false);
    expect(result.errors.map(tr).join(' ')).toMatch(/#123456/);
    expect(result.errors.map(tr).join(' ')).toMatch(/red/);
    expect(result.errors.map(tr).join(' ')).toMatch(/grey/);
  });

  it('rejects gradients, embedded images and partial opacity', () => {
    const result = checkSvg(svg('<linearGradient id="g"/><image href="x.png"/><rect opacity="0.5"/>'));
    expect(result.errors).toHaveLength(3);
  });

  it('accepts fully opaque and fully transparent opacity values', () => {
    expect(checkSvg(svg('<rect opacity="1"/><rect fill-opacity="0"/><rect opacity="100%"/>')).ok).toBe(true);
  });

  it('rejects documents that are not SVG', () => {
    expect(checkSvg('<html><body/></html>').ok).toBe(false);
    expect(checkSvg('not xml at all <').ok).toBe(false);
  });

  it('rejects files larger than 5 MB', () => {
    expect(checkSvg('x'.repeat(5 * 1024 * 1024 + 1)).errors.map(tr)[0]).toMatch(/5 MB/);
  });
});

describe('colour helpers', () => {
  it('normalises case and spaces', () => {
    expect(isAllowedColor(' RGB( 255 , 255 , 255 ) ')).toBe(true);
    expect(isAllowedColor('#111')).toBe(false);
  });

  it('extracts css declarations', () => {
    expect(declarations('fill: #000; stroke:white')).toEqual([['fill', '#000'], ['stroke', 'white']]);
  });
});

describe('luminance', () => {
  it('composites transparency over white', () => {
    const rgba = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0]);
    const img = rgbaToLum(rgba, 2, 1);
    expect(img.data[0]).toBeCloseTo(0);
    expect(img.data[1]).toBeCloseTo(1);
  });

  it('interpolates between pixels and treats outside as white', () => {
    const img = { width: 2, height: 1, data: new Float32Array([0, 1]) };
    expect(sampleLum(img, 0.5, 0.5)).toBeCloseTo(0.5);
    expect(sampleLum(img, 0.1, 0.5)).toBeCloseTo(0);
    expect(sampleLum(img, 1.2, 0.5)).toBe(1);
  });
});

describe('STL export', () => {
  const box = new BoxGeometry(1, 1, 1);

  it('writes binary STL with an 80-byte header and 50 bytes per triangle', () => {
    const stl = geometryToStl(box);
    const triangles = new DataView(stl.buffer, stl.byteOffset).getUint32(80, true);
    expect(triangles).toBe(12);
    expect(stl.byteLength).toBe(84 + 50 * triangles);
  });

  it('zips every part with assembly notes', () => {
    const model: LampModel = {
      params: DEFAULT_PARAMS,
      layout: computeLayout(DEFAULT_PARAMS),
      plate: box,
      relief: null,
      walls: (['E', 'N', 'W', 'S'] as const).map((id) => ({ id, polygons: [], flat: box, placement: undefined as never })),
    };
    const zip = unzipSync(zipFiles(partFiles(model), assemblyNotes(model)));
    expect(Object.keys(zip).sort()).toEqual([
      'README.txt', 'base_plate_with_tower.stl', 'wall_E.stl', 'wall_N.stl', 'wall_S.stl', 'wall_W.stl',
    ]);
    expect(new TextDecoder().decode(zip['README.txt'])).toMatch(/notch must be on the LEFT/);
    expect(new TextDecoder().decode(zip['README.txt'])).not.toMatch(/socket/);
    expect(assemblyNotes({ ...model, params: { ...DEFAULT_PARAMS, socketDepth: 8 } })).toMatch(/Ø10 mm, 8 mm deep/);
  });
});

describe('namespaced elements', () => {
  it('rejects forbidden elements written with an SVG namespace prefix', () => {
    const text = '<s:svg xmlns:s="http://www.w3.org/2000/svg"><s:image href="x.png"/></s:svg>';
    expect(checkSvg(text).errors.map(tr).join(' ')).toMatch(/image/);
  });
});
