import { expect, test } from '@playwright/test';

/** A black circle in SVGs whose sizing is declared in different ways. */
const CASES: Record<string, string> = {
  viewBoxOnly: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><circle cx="100" cy="50" r="40"/></svg>',
  sizedWide: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 200 100"><circle cx="100" cy="50" r="40"/></svg>',
  sizedTall: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="300"><circle cx="50" cy="150" r="40"/></svg>',
  percentSize: '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 300 100"><circle cx="150" cy="50" r="40"/></svg>',
  mmUnits: '<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="100mm" viewBox="0 0 200 100"><circle cx="100" cy="50" r="40"/></svg>',
  stretchedByAuthor: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100" viewBox="0 0 100 100" preserveAspectRatio="none"><circle cx="50" cy="50" r="40"/></svg>',
  noSize: '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="50" r="40"/></svg>',
};

test('rasterised circles stay round whatever the SVG sizing', async ({ page }) => {
  await page.goto('/');
  const ratios = await page.evaluate(async (cases) => {
    const { rasterizeSvg } = await import('/src/raster/svgRaster.ts');
    const out: Record<string, number> = {};
    for (const [name, text] of Object.entries(cases)) {
      const img = await rasterizeSvg(text, 512);
      let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          if (img.data[y * img.width + x] < 0.5) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          }
        }
      }
      out[name] = maxX < 0 ? -1 : (maxX - minX + 1) / (maxY - minY + 1);
    }
    return out;
  }, CASES);
  for (const [name, ratio] of Object.entries(ratios)) {
    expect.soft(ratio, name).toBeGreaterThan(0.95);
    expect.soft(ratio, name).toBeLessThan(1.05);
  }
});
