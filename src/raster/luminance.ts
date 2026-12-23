/** A greyscale image: 0 = black, 1 = white. Row 0 is the top. */
export interface LumImage {
  readonly width: number;
  readonly height: number;
  readonly data: Float32Array;
}

/**
 * Bilinear luminance at normalised coordinates (u right, v down, in [0, 1]).
 * Anything outside the image counts as white (lit / no material).
 */
export function sampleLum(img: LumImage, u: number, v: number): number {
  if (u < 0 || v < 0 || u > 1 || v > 1) return 1;
  const x = u * img.width - 0.5;
  const y = v * img.height - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const a = pixel(img, x0, y0);
  const b = pixel(img, x0 + 1, y0);
  const c = pixel(img, x0, y0 + 1);
  const d = pixel(img, x0 + 1, y0 + 1);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

function pixel(img: LumImage, x: number, y: number): number {
  const cx = Math.min(img.width - 1, Math.max(0, x));
  const cy = Math.min(img.height - 1, Math.max(0, y));
  return img.data[cy * img.width + cx];
}

/** Converts RGBA pixels (composited over white) to luminance. */
export function rgbaToLum(rgba: Uint8ClampedArray, width: number, height: number): LumImage {
  const data = new Float32Array(width * height);
  for (let k = 0; k < width * height; k++) {
    const alpha = rgba[k * 4 + 3] / 255;
    const lum = (0.2126 * rgba[k * 4] + 0.7152 * rgba[k * 4 + 1] + 0.0722 * rgba[k * 4 + 2]) / 255;
    data[k] = lum * alpha + (1 - alpha);
  }
  return { width, height, data };
}
