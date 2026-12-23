import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS, PARAM_SPECS } from '../src/params';
import {
  COOKIE_NAME,
  LANGUAGE_COOKIE,
  languageCookie,
  loadSavedLanguage,
  parseLanguageCookie,
  saveLanguage,
  loadSavedParams,
  paramsCookie,
  parseParamsCookie,
  saveParams,
} from '../src/savedSettings';

const custom = { ...DEFAULT_PARAMS, plateSize: 180, wallHeight: 70, lightHeight: 110, shadowScale: 90 };

function cookieValue(header: string): string {
  return header.split(';')[0];
}

describe('settings cookie', () => {
  it('round-trips the parameters', () => {
    expect(parseParamsCookie(cookieValue(paramsCookie(custom, false)))).toEqual(custom);
  });

  it('writes a long-lived, site-wide, same-site cookie', () => {
    const header = paramsCookie(custom, false);
    expect(header.startsWith(`${COOKIE_NAME}=`)).toBe(true);
    expect(header).toContain('Path=/');
    expect(header).toContain('SameSite=Lax');
    expect(header).toMatch(/Max-Age=\d{7,}/);
    expect(header).not.toContain('Secure');
    expect(paramsCookie(custom, true)).toContain('Secure');
  });

  it('stays well under the 4 KB cookie limit', () => {
    expect(paramsCookie(custom, true).length).toBeLessThan(1500);
  });

  it('finds its cookie among others', () => {
    const jar = `a=1; ${cookieValue(paramsCookie(custom, false))}; b=2`;
    expect(parseParamsCookie(jar)).toEqual(custom);
  });

  it('returns null when there is no cookie or it is garbage', () => {
    expect(parseParamsCookie('')).toBeNull();
    expect(parseParamsCookie('other=1')).toBeNull();
    expect(parseParamsCookie(`${COOKIE_NAME}=not-json`)).toBeNull();
    expect(parseParamsCookie(`${COOKIE_NAME}=%E0%A4%A`)).toBeNull();
    expect(parseParamsCookie(`${COOKIE_NAME}=${encodeURIComponent('[1,2]')}`)).toBeNull();
    expect(parseParamsCookie(`${COOKIE_NAME}=${encodeURIComponent('null')}`)).toBeNull();
  });

  it('fills missing values with defaults and ignores unknown keys', () => {
    const stored = encodeURIComponent(JSON.stringify({ v: 1, p: { plateSize: 180, evil: '<script>' } }));
    const params = parseParamsCookie(`${COOKIE_NAME}=${stored}`);
    expect(params).toEqual({ ...DEFAULT_PARAMS, plateSize: 180 });
    expect(params).not.toHaveProperty('evil');
  });

  it('rejects values that are not finite numbers or are out of the slider range', () => {
    const spec = PARAM_SPECS.find((s) => s.key === 'plateSize')!;
    for (const bad of ['180', null, 1e400, spec.max + 1, spec.min - 1]) {
      const stored = encodeURIComponent(JSON.stringify({ v: 1, p: { ...custom, plateSize: bad } }));
      expect(parseParamsCookie(`${COOKIE_NAME}=${stored}`)).toBeNull();
    }
  });

  it('rejects a combination that fails validation (light below the walls)', () => {
    const stored = encodeURIComponent(JSON.stringify({ v: 1, p: { ...custom, wallHeight: 100, lightHeight: 90 } }));
    expect(parseParamsCookie(`${COOKIE_NAME}=${stored}`)).toBeNull();
  });

  it('drops the frame width saved by version 1, when the frame was always on', () => {
    const stored = encodeURIComponent(JSON.stringify({ v: 1, p: { ...custom, frameWidth: 3 } }));
    expect(parseParamsCookie(`${COOKIE_NAME}=${stored}`)).toEqual({ ...custom, frameWidth: DEFAULT_PARAMS.frameWidth });
  });

  it('keeps a frame width chosen after the frame became optional', () => {
    const header = paramsCookie({ ...custom, frameWidth: 4 }, false);
    expect(parseParamsCookie(cookieValue(header))?.frameWidth).toBe(4);
  });

  it('rejects another format version', () => {
    const stored = encodeURIComponent(JSON.stringify({ v: 99, p: custom }));
    expect(parseParamsCookie(`${COOKIE_NAME}=${stored}`)).toBeNull();
  });
});

describe('saving in the document', () => {
  beforeEach(() => {
    document.cookie = `${COOKIE_NAME}=; Max-Age=0; Path=/`;
  });

  it('saves and loads through document.cookie', () => {
    expect(loadSavedParams(document)).toBeNull();
    saveParams(document, custom);
    expect(loadSavedParams(document)).toEqual(custom);
  });

  it('does not save invalid parameters', () => {
    saveParams(document, custom);
    saveParams(document, { ...custom, wallHeight: 200, lightHeight: 90 });
    expect(loadSavedParams(document)).toEqual(custom);
  });
});

describe('language cookie', () => {
  beforeEach(() => {
    document.cookie = `${LANGUAGE_COOKIE}=; Max-Age=0; Path=/`;
  });

  it('round-trips an available language', () => {
    saveLanguage(document, 'fr');
    expect(loadSavedLanguage(document)).toBe('fr');
  });

  it('builds a lax, site-wide, year-long cookie, secure on https', () => {
    expect(languageCookie('de', true)).toBe(`${LANGUAGE_COOKIE}=de; Max-Age=31536000; Path=/; SameSite=Lax; Secure`);
    expect(languageCookie('de', false)).not.toMatch(/Secure/);
  });

  it('ignores missing, unknown and malformed values', () => {
    expect(parseLanguageCookie('')).toBeNull();
    expect(parseLanguageCookie(`${LANGUAGE_COOKIE}=xx`)).toBeNull();
    expect(parseLanguageCookie(`${LANGUAGE_COOKIE}=<script>`)).toBeNull();
    expect(parseLanguageCookie(`other=1; ${LANGUAGE_COOKIE}=ES`)).toBe('es');
  });

  it('does not save a language that does not exist', () => {
    saveLanguage(document, 'xx');
    expect(loadSavedLanguage(document)).toBeNull();
  });
});
