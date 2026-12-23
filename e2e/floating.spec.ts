import { expect, type Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Centre square and a dot in the middle of the N wall's area: only supports can hold it. */
const DOT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="white"/><rect x="28" y="28" width="44" height="44"/>
  <circle cx="50" cy="17" r="3"/></svg>`;

/** Centre square and a band along the outer edge: a thin frame holds it. */
const EDGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="white"/><rect x="28" y="28" width="44" height="44"/>
  <rect x="2.5" y="2.5" width="95" height="95" fill="none" stroke="black" stroke-width="5"/></svg>`;

/**
 * Centre square, a blob on the NE corner diagonal and a trunk holding it on the
 * E side only: loose in wall N, but held by wall E once the walls are joined.
 */
const CORNER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="white"/><rect x="28" y="28" width="44" height="44"/>
  <circle cx="83" cy="17" r="5"/><polygon points="65,36.2 86,15.2 86,19 65,40"/></svg>`;

async function generateWith(page: Page, svg: string): Promise<void> {
  await page.goto('/');
  await page.setInputFiles('#upload-shadow input[type=file]', { name: 'shadow.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
  await page.click('#generate');
  await expect(page.locator('#confirm-dialog')).toBeVisible({ timeout: 60_000 });
}

const choices = (page: Page) => page.locator('#confirm-dialog [data-choice]');

test('offers supports for a loose dot, and supports make it printable', async ({ page }) => {
  await generateWith(page, DOT_SVG);
  await expect(page.locator('#confirm-dialog h3')).toContainText('loose part');
  await expect(choices(page)).toHaveCount(1);
  await page.click('#confirm-dialog [data-choice=supports]');

  await expect(page.locator('#messages li.info').first()).toContainText('Model generated', { timeout: 60_000 });
  await expect(page.locator('#messages')).toContainText('support');
  await expect(page.locator('#param-supportWidth')).toHaveValue('1');
  await expect(page.locator('#export-parts')).toBeEnabled();
});

test('offers a thin border when a frame holds the loose parts', async ({ page }) => {
  await generateWith(page, EDGE_SVG);
  await expect(page.locator('#confirm-dialog [data-choice=frame]')).toBeVisible();
  await page.click('#confirm-dialog [data-choice=frame]');

  await expect(page.locator('#messages li.info').first()).toContainText('Model generated', { timeout: 60_000 });
  await expect(page.locator('#param-frameWidth')).toHaveValue('1');
});

test('lets the user download the one body when the corners hold the loose parts', async ({ page }) => {
  await generateWith(page, CORNER_SVG);
  await expect(page.locator('#confirm-dialog [data-choice=oneBody]')).toBeVisible();
  await page.click('#confirm-dialog [data-choice=oneBody]');

  await expect(page.locator('#messages li.warn')).toContainText('one-body', { timeout: 60_000 });
  await expect(page.locator('#export-parts')).toBeDisabled();
  await expect(page.locator('#export-fused')).toBeEnabled();
  const download = page.waitForEvent('download', { timeout: 60_000 });
  await page.click('#export-fused');
  const stl = readFileSync(await (await download).path());
  expect(stl.readUInt32LE(80)).toBeGreaterThan(1000);
});

test('keeps generation blocked when the user prefers to fix the SVG', async ({ page }) => {
  await generateWith(page, DOT_SVG);
  await page.click('#confirm-dialog [data-action=cancel]');
  await expect(page.locator('#confirm-dialog')).not.toBeVisible();
  await expect(page.locator('#messages li.error').first()).toContainText('floating');
  await expect(page.locator('#export-parts')).toBeDisabled();
  await expect(page.locator('#export-fused')).toBeDisabled();
});
