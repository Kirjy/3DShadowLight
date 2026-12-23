import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FALLBACK_LANGUAGE, language, languages, msg, onLanguageChange, pickLanguage, setLanguage, t, tr } from '../src/i18n';
import { PARAM_SPECS } from '../src/params';

const LOCALE_DIR = 'src/i18n/locales';
type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (key: string): string => key.replace(PLURAL, '');
const placeholders = (text: string): Set<string> => new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

const locales = new Map(
  readdirSync(LOCALE_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f.replace(/\.json$/, ''), flatten(JSON.parse(readFileSync(join(LOCALE_DIR, f), 'utf8')) as Tree)]),
);
const english = locales.get('en') ?? new Map<string, string>();

afterEach(() => setLanguage(FALLBACK_LANGUAGE));

describe('translation', () => {
  it('translates keys with placeholders, and falls back to the key when unknown', () => {
    expect(t('actions.generate')).toBe('Generate');
    expect(t('validation.lightAboveWalls', { min: 5 })).toBe('Lamp height must be at least 5 mm above the walls.');
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('picks the plural form for the count, in each language', () => {
    expect(t('messages.supportsAdded', { count: 1 })).toMatch(/^1 thin support holds/);
    expect(t('messages.supportsAdded', { count: 3 })).toMatch(/^3 thin supports hold/);
    setLanguage('fr');
    expect(t('messages.supportsAdded', { count: 1 })).toMatch(/^1 /);
    expect(t('messages.supportsAdded', { count: 1 })).not.toBe(t('messages.supportsAdded', { count: 3 }).replace('3', '1'));
  });

  it('formats numbers for the language', () => {
    expect(t('validation.supportWidth', { min: 0.6 })).toContain('0.6');
    setLanguage('fr');
    expect(t('validation.supportWidth', { min: 0.6 })).toContain('0,6');
    setLanguage('de');
    expect(t('validation.supportWidth', { min: 0.6 })).toContain('0,6');
  });

  it('renders message descriptors and plain strings', () => {
    expect(tr(msg('actions.generate'))).toBe('Generate');
    expect(tr('raw browser text')).toBe('raw browser text');
    setLanguage('de');
    expect(tr(msg('actions.generate'))).not.toBe('Generate');
  });

  it('switches language and tells listeners, ignoring unknown codes', () => {
    let calls = 0;
    const stop = onLanguageChange(() => calls++);
    setLanguage('es');
    expect(language()).toBe('es');
    setLanguage('xx');
    expect(language()).toBe('es');
    setLanguage('es');
    stop();
    setLanguage('fr');
    expect(calls).toBe(1);
  });

  it('lists every locale file with its own name', () => {
    const list = languages();
    expect(list.map((l) => l.code).sort()).toEqual([...locales.keys()].sort());
    expect(list.find((l) => l.code === 'fr')?.name).toBe('Français');
    expect(list[0].code).toBe('en');
  });
});

describe('pickLanguage', () => {
  it('prefers a saved choice, then the browser languages, then English', () => {
    expect(pickLanguage('de', ['fr-FR'])).toBe('de');
    expect(pickLanguage('xx', ['fr-FR', 'en'])).toBe('fr');
    expect(pickLanguage(null, ['pt-BR', 'es-MX'])).toBe('es');
    expect(pickLanguage(null, ['DE-at'])).toBe('de');
    expect(pickLanguage(null, ['pt', 'ja'])).toBe('en');
    expect(pickLanguage(null, [])).toBe('en');
  });
});

describe('locale files (so contributions stay complete)', () => {
  it('ships English, French, Spanish and German', () => {
    expect([...locales.keys()].sort()).toEqual(['de', 'en', 'es', 'fr']);
  });

  const englishBases = new Set([...english.keys()].map(base));
  for (const [code, entries] of locales) {
    describe(code, () => {
      it('names itself', () => {
        expect(entries.get('meta.name')?.length).toBeGreaterThan(1);
      });

      it('has every English key and no unknown one', () => {
        const bases = new Set([...entries.keys()].map(base));
        expect([...englishBases].filter((k) => !bases.has(k))).toEqual([]);
        expect([...bases].filter((k) => !englishBases.has(k))).toEqual([]);
      });

      it('gives every plural key its "other" form', () => {
        const pluralBases = new Set([...english.keys()].filter((k) => PLURAL.test(k)).map(base));
        for (const b of pluralBases) expect(entries.has(`${b}_other`), `${code}: ${b}_other`).toBe(true);
      });

      it('uses only the placeholders English uses, and all of them outside plural forms', () => {
        for (const [key, text] of entries) {
          const allowed = new Set([...english].filter(([k]) => base(k) === base(key)).flatMap(([, v]) => [...placeholders(v)]));
          for (const name of placeholders(text)) expect(allowed.has(name), `${code}: ${key} uses {${name}}`).toBe(true);
          if (!PLURAL.test(key)) expect(placeholders(text), `${code}: ${key}`).toEqual(placeholders(english.get(key) ?? ''));
        }
      });

      it('contains no HTML markup', () => {
        for (const [key, text] of entries) expect(/<[a-zA-Z!/]/.test(text), `${code}: ${key}`).toBe(false);
      });
    });
  }

  it('defines every key the code and the page use', () => {
    const sources = [
      ...readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join('src', f), 'utf8')),
      readFileSync('index.html', 'utf8'),
    ].join('\n');
    const sections = new Set([...english.keys()].map((k) => k.split('.')[0]));
    const used = new Set([
      ...[...sources.matchAll(/\b(?:t|msg)\(\s*'([\w.]+)'/g)].map((m) => m[1]),
      // Keys picked by a condition, such as msg(frame ? 'fit.a' : 'fit.b'): any quoted 'section.key' literal.
      ...[...sources.matchAll(/'([a-z]+\.[a-zA-Z]+)'/g)].map((m) => m[1]).filter((k) => sections.has(k.split('.')[0])),
      ...[...sources.matchAll(/data-i18n="([\w.]+)"/g)].map((m) => m[1]),
      ...[...sources.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((pair) => pair.split(':')[1])),
      ...PARAM_SPECS.map((s) => `params.${s.key}`),
    ]);
    expect(used.size).toBeGreaterThan(50);
    expect([...used].filter((k) => !englishBases.has(k))).toEqual([]);
  });
});

describe('translatePage', () => {
  it('sets text, attributes, title and lang from the keys, as plain text', async () => {
    const { translatePage } = await import('../src/i18n/dom');
    document.body.innerHTML =
      '<button data-i18n="actions.generate">x</button><img data-i18n-attr="alt:uploads.shadowAlt, title:app.language" />';
    setLanguage('de');
    translatePage(document);
    expect(document.querySelector('button')?.textContent).toBe('Erzeugen');
    expect(document.querySelector('img')?.getAttribute('alt')).toBe('Vorschau des Schatten-SVG');
    expect(document.querySelector('img')?.getAttribute('title')).toBe('Sprache');
    expect(document.documentElement.lang).toBe('de');
    expect(document.title).toBe('Schattenlampen-Generator');
    setLanguage('en');
  });
});

describe('TranslatableError', () => {
  it('keeps the message to translate and an English text for logs', async () => {
    const { TranslatableError } = await import('../src/i18n');
    const err = new TranslatableError(msg('svg.tooLarge', { size: 5 }));
    expect(err.message).toBe('SVG is larger than 5 MB.');
    setLanguage('fr');
    expect(tr(err.text)).toBe('Le SVG dépasse 5 Mo.');
    setLanguage('en');
  });

  it('translates messages nested in placeholders', () => {
    setLanguage('es');
    expect(t('validation.range', { label: msg('params.wallHeight'), min: 1, max: 2, unit: 'mm' })).toMatch(/^Altura de las paredes debe/);
    setLanguage('en');
  });
});
