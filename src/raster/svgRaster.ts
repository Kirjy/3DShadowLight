import { type Box, declaredBox, fitInSquare, withBox } from './svgBox';
import { type LumImage, rgbaToLum } from './luminance';
import { msg, TranslatableError } from '../i18n';

const RASTER_SIZE = 2048;
/** User-unit area searched for content when an SVG declares no size at all. */
const MEASURE_EXTENT = 4096;
const MEASURE_PIXELS = 1024;

/**
 * Renders SVG text to a square greyscale image, keeping the drawing's
 * proportions: it is scaled uniformly to fit, centred, and padded with white.
 * The SVG is drawn through an <img>, so any scripts inside it never run.
 */
export async function rasterizeSvg(text: string, size = RASTER_SIZE): Promise<LumImage> {
  const box = declaredBox(text) ?? (await measureContent(text));
  const { width, height } = fitInSquare(box, size);
  const img = await loadImage(withBox(text, box, width, height));
  const ctx = canvas2d(size, size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, (size - width) / 2, (size - height) / 2, width, height);
  return rgbaToLum(ctx.getImageData(0, 0, size, size).data, size, size);
}

/** Finds where the shapes are when the SVG declares neither viewBox nor size. */
async function measureContent(text: string): Promise<Box> {
  const area: Box = { x: 0, y: 0, w: MEASURE_EXTENT, h: MEASURE_EXTENT };
  const img = await loadImage(withBox(text, area, MEASURE_PIXELS, MEASURE_PIXELS));
  const ctx = canvas2d(MEASURE_PIXELS, MEASURE_PIXELS);
  ctx.drawImage(img, 0, 0, MEASURE_PIXELS, MEASURE_PIXELS);
  const { data } = ctx.getImageData(0, 0, MEASURE_PIXELS, MEASURE_PIXELS);
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = 0; y < MEASURE_PIXELS; y++) {
    for (let x = 0; x < MEASURE_PIXELS; x++) {
      if (data[(y * MEASURE_PIXELS + x) * 4 + 3] === 0) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) return area;
  const unit = MEASURE_EXTENT / MEASURE_PIXELS;
  return { x: minX * unit, y: minY * unit, w: (maxX - minX + 1) * unit, h: (maxY - minY + 1) * unit };
}

function canvas2d(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new TranslatableError(msg('svg.noCanvas'));
  return ctx;
}

async function loadImage(svgText: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new TranslatableError(msg('svg.renderFailed')));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
