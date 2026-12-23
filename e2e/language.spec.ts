import { expect, test } from '@playwright/test';

test.describe('in a French browser', () => {
  test.use({ locale: 'fr-FR' });

  test('starts in French, switches live, and remembers the choice', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.locator('#language')).toHaveValue('fr');
    await expect(page.locator('#generate')).toHaveText('Générer');
    await expect(page.locator('label[for="param-wallHeight"]')).toContainText('Hauteur des parois');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');

    // A validation message switches language with the rest of the page.
    await page.locator('#param-lightHeight').fill('50');
    await page.locator('#param-lightHeight').dispatchEvent('change');
    await expect(page.locator('#messages')).toContainText('au-dessus des parois');

    await page.locator('#language').selectOption('de');
    await expect(page.locator('#generate')).toHaveText('Erzeugen');
    await expect(page.locator('#messages')).toContainText('über den Wänden');
    await expect(page).toHaveTitle('Schattenlampen-Generator');
    expect((await context.cookies()).find((c) => c.name === 'shadowLampLanguage')?.value).toBe('de');

    await page.reload();
    await expect(page.locator('#language')).toHaveValue('de');
    await expect(page.locator('#generate')).toHaveText('Erzeugen');
  });
});

test('lists every language by its own name', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#language option')).toHaveText(['English', 'Deutsch', 'Español', 'Français']);
});
