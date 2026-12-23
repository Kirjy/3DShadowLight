import { expect, type Page, test } from '@playwright/test';

async function setParam(page: Page, key: string, value: string): Promise<void> {
  const input = page.locator(`#param-${key}`);
  await input.fill(value);
  await input.dispatchEvent('change');
}

test('settings survive a reload, and Reset restores the defaults for next time', async ({ page, context }) => {
  await page.goto('/');
  const defaultPlate = await page.locator('#param-plateSize').inputValue();
  await setParam(page, 'plateSize', '170');
  await setParam(page, 'wallHeight', '65');

  const cookies = await context.cookies();
  expect(cookies.map((c) => c.name)).toContain('shadowLampSettings');

  await page.reload();
  await expect(page.locator('#param-plateSize')).toHaveValue('170');
  await expect(page.locator('#param-wallHeight')).toHaveValue('65');
  await expect(page.locator('#confirm-dialog')).not.toBeVisible();

  await page.click('#reset-params');
  await page.reload();
  await expect(page.locator('#param-plateSize')).toHaveValue(defaultPlate);
});

test('a tampered cookie is ignored and the defaults are used', async ({ page, context }) => {
  await page.goto('/');
  const defaultPlate = await page.locator('#param-plateSize').inputValue();
  const url = new URL(page.url());
  await context.addCookies([
    {
      name: 'shadowLampSettings',
      value: encodeURIComponent(JSON.stringify({ v: 1, p: { plateSize: 99999 } })),
      domain: url.hostname,
      path: '/',
    },
  ]);
  await page.reload();
  await expect(page.locator('#param-plateSize')).toHaveValue(defaultPlate);
});
