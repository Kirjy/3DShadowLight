/**
 * Translations. Each language is one JSON file in ./locales, named by its
 * language code (en.json, fr.json, …): adding a file adds the language.
 *
 * Text is looked up by dotted key ("actions.generate"). `{name}` placeholders
 * are filled from the values given; numbers are formatted for the language.
 * Keys with a `count` value use plural forms: key_one, key_other (and
 * key_few, key_many… where the language needs them), chosen by Intl.PluralRules.
 * A key missing in a language falls back to English, then to the key itself.
 */

/** Placeholder values: text, numbers (formatted for the language) or other messages (translated too). */
export type Vars = Readonly<Record<string, string | number | Msg>>;

/** A translatable message: rendered in the current language when shown, so it can be re-rendered. */
export interface Msg {
  readonly key: string;
  readonly vars?: Vars;
}

/** Text to show: a message to translate, or raw text (such as a browser error) shown as is. */
export type Text = Msg | string;

interface Tree {
  readonly [key: string]: string | Tree;
}

export const FALLBACK_LANGUAGE = 'en';

const files = import.meta.glob<Tree>('./locales/*.json', { eager: true, import: 'default' });
const LOCALES: ReadonlyMap<string, Tree> = new Map(
  Object.entries(files).map(([path, tree]) => [path.replace(/^.*\/([\w-]+)\.json$/, '$1'), tree]),
);

let current = FALLBACK_LANGUAGE;
const listeners = new Set<() => void>();

export function msg(key: string, vars?: Vars): Msg {
  return vars ? { key, vars } : { key };
}

export function language(): string {
  return current;
}

/** Available languages, English first, then by code; each named in its own language. */
export function languages(): { readonly code: string; readonly name: string }[] {
  return [...LOCALES.keys()]
    .sort((a, b) => (a === FALLBACK_LANGUAGE ? -1 : b === FALLBACK_LANGUAGE ? 1 : a.localeCompare(b)))
    .map((code) => ({ code, name: lookup(LOCALES.get(code), 'meta.name') ?? code }));
}

export function hasLanguage(code: string): boolean {
  return LOCALES.has(code);
}

/** Switches language and notifies listeners. Unknown codes are ignored. */
export function setLanguage(code: string): void {
  if (!LOCALES.has(code) || code === current) return;
  current = code;
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` after each language change; returns a function that stops it. */
export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The saved choice if still available, else the first browser language we have, else English. */
export function pickLanguage(saved: string | null, preferred: readonly string[]): string {
  if (saved && LOCALES.has(saved)) return saved;
  for (const tag of preferred) {
    const lower = tag.toLowerCase();
    if (LOCALES.has(lower)) return lower;
    const primary = lower.split('-')[0];
    if (LOCALES.has(primary)) return primary;
  }
  return FALLBACK_LANGUAGE;
}

export function t(key: string, vars?: Vars): string {
  return render(current, key, vars);
}

/** A number written the way the current language writes it (decimal comma in French, Spanish, German). */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(current, { maximumFractionDigits: 2 }).format(value);
}

export function tr(text: Text): string {
  return typeof text === 'string' ? text : t(text.key, text.vars);
}

/** An error whose message is translated when shown. */
export class TranslatableError extends Error {
  constructor(readonly text: Msg) {
    super(render(FALLBACK_LANGUAGE, text.key, text.vars)); // English in logs; the UI translates `text`
    this.name = 'TranslatableError';
  }
}

function render(code: string, key: string, vars: Vars | undefined): string {
  const template = find(code, key, vars) ?? find(FALLBACK_LANGUAGE, key, vars) ?? key;
  return fill(code, template, vars);
}

function find(code: string, key: string, vars: Vars | undefined): string | undefined {
  const tree = LOCALES.get(code);
  const count = vars?.count;
  if (typeof count === 'number') {
    const form = new Intl.PluralRules(code).select(count);
    return lookup(tree, `${key}_${form}`) ?? lookup(tree, `${key}_other`) ?? lookup(tree, key);
  }
  return lookup(tree, key);
}

function lookup(tree: Tree | undefined, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = Object.prototype.hasOwnProperty.call(node, part) ? node[part] : undefined;
  }
  return typeof node === 'string' ? node : undefined;
}

function fill(code: string, template: string, vars: Vars | undefined): string {
  if (!vars) return template;
  const numbers = new Intl.NumberFormat(code, { maximumFractionDigits: 2 });
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) return whole;
    const value = vars[name];
    if (typeof value === 'number') return numbers.format(value);
    return typeof value === 'string' ? value : render(code, value.key, value.vars);
  });
}
