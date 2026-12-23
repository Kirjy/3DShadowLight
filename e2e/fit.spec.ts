import { expect, type Page, test } from '@playwright/test';

async function commitShadowSize(page: Page, value: string): Promise<void> {
  const input = page.locator('#param-shadowScale');
  await input.fill(value);
  await input.dispatchEvent('change');
}

test('offers to update settings when the drawing no longer fits, and applies them', async ({ page }) => {
  await page.goto('/');
  const wallsBefore = Number(await page.locator('#param-wallHeight').inputValue());
  await commitShadowSize(page, '130');

  const dialog = page.locator('#confirm-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('no longer fits');
  await expect(dialog).toContainText('Walls height');
  await page.screenshot({ path: 'e2e/out/fit-dialog.png' });

  await dialog.locator('[data-action=confirm]').click();
  await expect(dialog).toBeHidden();
  expect(Number(await page.locator('#param-wallHeight').inputValue())).toBeGreaterThan(wallsBefore);
  expect(Number(await page.locator('#param-shadowScale').inputValue())).toBeLessThan(130);
  await expect(page.locator('#fit-warning')).toBeHidden();

  await page.click('#generate');
  await expect(page.locator('#messages li.info')).toContainText('Model generated', { timeout: 60_000 });
});

test('keeps the settings and warns when the user declines', async ({ page }) => {
  await page.goto('/');
  await commitShadowSize(page, '130');
  await page.locator('#confirm-dialog [data-action=cancel]').click();
  await expect(page.locator('#param-shadowScale')).toHaveValue('130');
  await expect(page.locator('#fit-warning')).toBeVisible();
  await expect(page.locator('#fit-warning')).toContainText('cropped');

  // The warning offers the same fix later.
  await page.click('#fit-button');
  await expect(page.locator('#confirm-dialog')).toBeVisible();
});

test('waits half a second after the last change before asking', async ({ page }) => {
  await page.goto('/');
  await commitShadowSize(page, '125');
  await page.waitForTimeout(250);
  await commitShadowSize(page, '130'); // restarts the wait
  await page.waitForTimeout(300);
  await expect(page.locator('#confirm-dialog')).toBeHidden(); // 550 ms after the first, 300 ms after the last
  await expect(page.locator('#confirm-dialog')).toBeVisible({ timeout: 2000 });
  await expect(page.locator('#confirm-dialog')).toContainText('At 130 %');
});

test('waits until the slider is released', async ({ page }) => {
  await page.goto('/');
  const slider = page.locator('#param-shadowScale ~ input[type=range], .param:has(#param-shadowScale) input[type=range]').first();
  const box = await slider.boundingBox();
  if (!box) throw new Error('slider not visible');
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 5 });
  await page.waitForTimeout(1000);
  await expect(page.locator('#confirm-dialog')).toBeHidden(); // held for 1 s: no prompt
  await page.mouse.up();
  await expect(page.locator('#confirm-dialog')).toBeVisible({ timeout: 2000 });
});

test('does not ask after Reset to defaults', async ({ page }) => {
  await page.goto('/');
  await commitShadowSize(page, '130');
  await page.locator('#confirm-dialog [data-action=cancel]').click();
  await page.click('#reset-params');
  await page.waitForTimeout(900);
  await expect(page.locator('#confirm-dialog')).toBeHidden();
});

test('does not ask when the drawing still fits', async ({ page }) => {
  await page.goto('/');
  await commitShadowSize(page, '90');
  await page.waitForTimeout(500);
  await expect(page.locator('#confirm-dialog')).toBeHidden();
  await expect(page.locator('#fit-warning')).toBeHidden();
});
