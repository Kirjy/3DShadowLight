import { expect, test } from '@playwright/test';

const FLOATING_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="white"/><rect x="30" y="30" width="40" height="40"/>
  <circle cx="50" cy="12" r="4"/></svg>`;
const COLOURED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#ff0000"/></svg>`;

function svgFile(name: string, text: string) {
  return { name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) };
}

test('generates the default lamp and exports parts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#empty-state')).toBeVisible();
  await page.click('#generate');
  await expect(page.locator('#messages li.info')).toContainText('Model generated', { timeout: 60_000 });
  await expect(page.locator('#empty-state')).toBeHidden();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/out/model.png' });

  await page.locator('.toggle').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e2e/out/shadows.png' });

  await page.click('.tab[data-view="2d"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/out/stencils.png' });

  const download = page.waitForEvent('download');
  await page.click('#export-parts');
  expect((await download).suggestedFilename()).toBe('shadow-lamp-parts.zip');
  expect(errors).toEqual([]);
});

test('rejects SVGs with colours other than black and white', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#upload-shadow input[type=file]', svgFile('red.svg', COLOURED_SVG));
  await expect(page.locator('#upload-shadow .upload-errors')).toContainText('#ff0000');
});

test('blocks generation when shadow parts would float', async ({ page }) => {
  await page.goto('/');
  await page.setInputFiles('#upload-shadow input[type=file]', svgFile('dot.svg', FLOATING_SVG));
  await page.click('#generate');
  await page.click('#confirm-dialog [data-action=cancel]', { timeout: 60_000 });
  await expect(page.locator('#messages li.error').first()).toContainText('floating');
  await expect(page.locator('#export-parts')).toBeDisabled();
  await expect(page.locator('#view-2d')).toHaveClass(/active/);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/out/floating.png' });
});

test('generates a tower with a lamp socket', async ({ page }) => {
  await page.goto('/');
  await page.locator('details summary').click();
  for (const [id, value] of [['socketDiameter', '12'], ['socketDepth', '10']]) {
    const input = page.locator(`#param-${id}`);
    await input.fill(value);
    await input.dispatchEvent('change');
  }
  await page.click('#generate');
  await expect(page.locator('#messages li.info')).toContainText('Model generated', { timeout: 60_000 });
});

test('flags invalid dimensions and disables Generate', async ({ page }) => {
  await page.goto('/');
  const lamp = page.locator('#param-lightHeight');
  await lamp.fill('50');
  await lamp.dispatchEvent('change');
  await expect(page.locator('#messages li.error')).toContainText('above the walls');
  await expect(page.locator('#generate')).toBeDisabled();
});
