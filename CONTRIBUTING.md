# Contributing

Thanks for helping. Translations are the easiest way to start: no code needed.

## Add or improve a language

Every language is one JSON file in [`src/i18n/locales/`](src/i18n/locales), named by its
[language code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes): `en.json`, `fr.json`, `es.json`,
`de.json`… The app finds the files by itself: a new file is a new entry in the language selector.

1. Copy `en.json` (the reference) to `<code>.json`, for example `it.json` or `pt-br.json` (lower case).
2. Set `meta.name` to the language's own name, as its speakers write it: `"Italiano"`, `"Português (Brasil)"`.
3. Translate the **values** only. Keep the keys, and keep every `{placeholder}` exactly as it is: the app fills them
   in (`{count}`, `{min}`, `{name}`…). You can move a placeholder within the sentence.
4. Plural forms: keys ending in `_one` and `_other` are the singular and plural of the same text, picked from
   `{count}`. If your language has more forms, add them with the
   [CLDR plural category](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html) as the
   suffix (`_zero`, `_two`, `_few`, `_many`); `_other` is always required.
5. Plain text only: no HTML. Line breaks (`\n`) appear only in the assembly notes (`notes.*`), which go in a text file.
6. Check it:

   ```bash
   npm install
   npm test          # tests/i18n.test.ts checks keys, placeholders and plural forms of every locale
   npm run dev       # pick your language in the selector and look around
   ```

7. Open a pull request.

A key missing from a locale falls back to English, so a partial translation still works, but the tests ask for
every key so that nothing is left half-translated.

### Adding text to the app

Put new text in `en.json` first, then in every other locale (in English if you cannot translate it, so that the
tests pass and a speaker can fix it later). In code, use `t('section.key', { vars })` for text shown right away, or
return `msg('section.key', { vars })` from code below the interface so that the text follows language changes. In
`index.html`, mark elements with `data-i18n="section.key"` or `data-i18n-attr="alt:section.key"`.

## Code changes

- Node.js 22.12 or later; `npm install`, then `npm run dev`.
- Before a pull request: `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e` (see the README).
- Keep files under 800 lines and add tests for new behaviour: unit tests in `tests/`, browser tests in `e2e/`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat: …`, `fix: …`,
  `docs: …`, `test: …`.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the pieces fit together, and
  [docs/SPECIFICATIONS.md](docs/SPECIFICATIONS.md) lists the requirements the tests check.

## Licence of contributions

By opening a pull request you agree that your contribution, translations included, is published under the project's
licence, [AGPL-3.0-or-later](LICENSE).
