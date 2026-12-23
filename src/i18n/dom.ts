import { language, t } from './index';

/**
 * Applies the current language to the page: elements with a data-i18n key
 * get the text (never HTML, so a translation cannot inject markup), and
 * data-i18n-attr (a list of attribute:key pairs, comma separated) sets attributes.
 */
export function translatePage(doc: Document): void {
  doc.documentElement.lang = language();
  doc.title = t('app.title');
  for (const el of doc.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  }
  for (const el of doc.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const pair of (el.dataset.i18nAttr ?? '').split(',')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  }
}
