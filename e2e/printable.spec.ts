import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';

/** Edges not shared by exactly two triangles in a binary STL (0 = closed, printable mesh). */
function openEdges(stl: Uint8Array): { triangles: number; open: number } {
  const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const triangles = view.getUint32(80, true);
  const ids = new Map<string, number>();
  const id = (o: number): number => {
    // Exact float32 values, as slicers match STL vertices.
    const key = [0, 4, 8].map((d) => view.getFloat32(o + d, true)).join(',');
    let n = ids.get(key);
    if (n === undefined) ids.set(key, (n = ids.size));
    return n;
  };
  const edges = new Map<string, number>();
  for (let t = 0; t < triangles; t++) {
    const base = 84 + t * 50 + 12;
    const v = [id(base), id(base + 12), id(base + 24)];
    for (let e = 0; e < 3; e++) {
      const a = v[e];
      const b = v[(e + 1) % 3];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  let open = 0;
  for (const n of edges.values()) if (n !== 2) open++;
  return { triangles, open };
}

test('every exported STL is a closed mesh', async ({ page }) => {
  await page.goto('/');
  await page.click('#generate');
  await expect(page.locator('#messages li.info')).toContainText('Model generated', { timeout: 60_000 });

  const zipDownload = page.waitForEvent('download');
  await page.click('#export-parts');
  const files = unzipSync(readFileSync(await (await zipDownload).path()));
  const stls = Object.entries(files).filter(([name]) => name.endsWith('.stl'));
  expect(stls.map(([name]) => name).sort()).toEqual([
    'base_plate_with_tower.stl', 'wall_E.stl', 'wall_N.stl', 'wall_S.stl', 'wall_W.stl',
  ]);
  for (const [name, data] of stls) {
    const result = openEdges(data);
    expect(result.triangles, name).toBeGreaterThan(100);
    expect(result.open, name).toBe(0);
  }

  const fusedDownload = page.waitForEvent('download', { timeout: 60_000 });
  await page.click('#export-fused');
  const fused = openEdges(readFileSync(await (await fusedDownload).path()));
  expect(fused.open).toBe(0);
});
