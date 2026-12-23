import { hasLanguage } from './i18n';
import { DEFAULT_PARAMS, type LampParams, PARAM_SPECS, validateParams } from './params';

/**
 * Remembers the lamp settings between visits in a cookie. Only the numeric
 * parameters are stored (the SVGs are far larger than a cookie can hold).
 */
export const COOKIE_NAME = 'shadowLampSettings';
const FORMAT_VERSION = 2;
/** Version 1 always had a wall frame; its frameWidth is dropped so the new default (no frame) applies. */
const LEGACY_VERSION = 1;
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** The Set-Cookie style string for `document.cookie`. */
export function paramsCookie(params: LampParams, secure: boolean): string {
  const value = encodeURIComponent(JSON.stringify({ v: FORMAT_VERSION, p: params }));
  const attributes = [`Max-Age=${ONE_YEAR_SECONDS}`, 'Path=/', 'SameSite=Lax', ...(secure ? ['Secure'] : [])];
  return [`${COOKIE_NAME}=${value}`, ...attributes].join('; ');
}

/**
 * Reads the parameters from a cookie string ("a=1; b=2"). The cookie is
 * untrusted: unknown keys are dropped, missing ones take their default, and
 * anything out of range or invalid as a whole gives null.
 */
export function parseParamsCookie(cookies: string): LampParams | null {
  const raw = cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!raw) return null;
  const stored = decode(raw.slice(COOKIE_NAME.length + 1));
  if (!isRecord(stored) || !isRecord(stored.p)) return null;
  if (stored.v !== FORMAT_VERSION && stored.v !== LEGACY_VERSION) return null;
  const values = stored.v === LEGACY_VERSION ? withoutFrame(stored.p) : stored.p;

  let params: LampParams = { ...DEFAULT_PARAMS };
  for (const spec of PARAM_SPECS) {
    if (!(spec.key in values)) continue;
    const value = values[spec.key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < spec.min || value > spec.max) return null;
    params = { ...params, [spec.key]: value };
  }
  return validateParams(params).length === 0 ? params : null;
}

export function loadSavedParams(doc: Document): LampParams | null {
  return parseParamsCookie(doc.cookie);
}

/** Saves valid parameters only, so a reload never starts from a broken state. */
export function saveParams(doc: Document, params: LampParams): void {
  if (validateParams(params).length > 0) return;
  doc.cookie = paramsCookie(params, doc.location?.protocol === 'https:');
}

function withoutFrame(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([key]) => key !== 'frameWidth'));
}

function decode(value: string): unknown {
  try {
    return JSON.parse(decodeURIComponent(value));
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The chosen language lives in its own cookie: a language code such as "fr". */
export const LANGUAGE_COOKIE = 'shadowLampLanguage';
const LANGUAGE_CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;

export function languageCookie(code: string, secure: boolean): string {
  const attributes = [`Max-Age=${ONE_YEAR_SECONDS}`, 'Path=/', 'SameSite=Lax', ...(secure ? ['Secure'] : [])];
  return [`${LANGUAGE_COOKIE}=${encodeURIComponent(code)}`, ...attributes].join('; ');
}

/** The saved language, or null when absent, malformed or no longer available. */
export function parseLanguageCookie(cookies: string): string | null {
  const raw = cookies
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LANGUAGE_COOKIE}=`));
  if (!raw) return null;
  const code = raw.slice(LANGUAGE_COOKIE.length + 1).toLowerCase();
  return LANGUAGE_CODE.test(code) && hasLanguage(code) ? code : null;
}

export function loadSavedLanguage(doc: Document): string | null {
  return parseLanguageCookie(doc.cookie);
}

export function saveLanguage(doc: Document, code: string): void {
  if (!hasLanguage(code)) return;
  doc.cookie = languageCookie(code, doc.location?.protocol === 'https:');
}
