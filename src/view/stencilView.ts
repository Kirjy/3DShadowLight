import { t } from '../i18n';
import type { LampLayout } from '../geometry/projection';
import type { WallStencil } from '../model/wallStencil';
import type { LumImage } from '../raster/luminance';
import type { LampParams } from '../params';

const SOLID_RGB = [201, 191, 174] as const;
const FLOAT_RGB = [255, 59, 59] as const;
const SUPPORT_RGB = [245, 166, 35] as const;
const WALL_ORDER = ['N', 'W', 'E', 'S'] as const;
const PAD = 16;

/** The four walls unfolded, as seen from outside. Floating parts in red, supports in orange. */
export function drawStencils(canvas: HTMLCanvasElement, stencils: readonly WallStencil[]): void {
  const ctx = prepare(canvas);
  if (!ctx || stencils.length === 0) return;
  const w = canvas.width;
  const h = canvas.height;
  const cellW = (w - PAD * 3) / 2;
  const cellH = (h - PAD * 3) / 2;
  const maxLen = Math.max(...stencils.map((s) => s.wall.length));
  const height = stencils[0].field.ny * stencils[0].field.dy;
  const scale = Math.min(cellW / maxLen, (cellH - 22) / height);

  WALL_ORDER.forEach((id, k) => {
    const s = stencils.find((st) => st.wall.id === id);
    if (!s) return;
    const x = PAD + (k % 2) * (cellW + PAD);
    const y = PAD + Math.floor(k / 2) * (cellH + PAD);
    const bitmap = fieldBitmap(s);
    const dw = s.wall.length * scale;
    const dh = height * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, x + (cellW - dw) / 2, y + 22, dw, dh);
    ctx.fillStyle = s.floatingParts > 0 ? '#ff8a8a' : '#c8ccd4';
    ctx.font = `${13 * devicePixelRatio}px system-ui, sans-serif`;
    const title = s.floatingParts > 0 ? t('view.wallTitleFloating', { id, count: s.floatingParts }) : t('view.wallTitle', { id });
    ctx.fillText(title, x + (cellW - dw) / 2, y + 14);
  });
}

function fieldBitmap(s: WallStencil): HTMLCanvasElement {
  const { nx, ny, values } = s.field;
  const c = document.createElement('canvas');
  c.width = nx;
  c.height = ny;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(nx, ny);
  for (let j = 0; j < ny; j++) {
    const row = ny - 1 - j; // field y grows upward, canvas rows downward
    for (let i = 0; i < nx; i++) {
      const idx = j * nx + i;
      const o = (row * nx + i) * 4;
      const rgb = s.floatingMask[idx] ? FLOAT_RGB : s.supportMask[idx] ? SUPPORT_RGB : values[idx] > 0 ? SOLID_RGB : null;
      if (!rgb) continue;
      img.data.set([rgb[0], rgb[1], rgb[2], 255], o);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * The shadow SVG as it lands on the mount wall, with the plate, and the
 * inner / outer edges of the area the walls can actually shade.
 */
export function drawTarget(canvas: HTMLCanvasElement, image: LumImage, layout: LampLayout, p: LampParams): void {
  const ctx = prepare(canvas);
  if (!ctx) return;
  const side = Math.min(canvas.width, canvas.height) - PAD * 2;
  const extent = Math.max(layout.shadowImageSide, 2 * layout.ringOuterHalf) * 1.08;
  const mm = side / extent;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  ctx.fillStyle = '#f3f0ea';
  ctx.fillRect(cx - side / 2, cy - side / 2, side, side);
  const d = layout.shadowImageSide * mm;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lumBitmap(image), cx - d / 2, cy - d / 2, d, d);

  // Everything outside the outer ring is lit; inside the inner ring is hidden by the plate.
  const square = (half: number, color: string, dash: number[], width = 2): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * devicePixelRatio;
    ctx.setLineDash(dash);
    ctx.strokeRect(cx - half * mm, cy - half * mm, 2 * half * mm, 2 * half * mm);
  };
  square(layout.ringOuterHalf, '#f2a33a', [8, 6]);
  square(layout.ringInnerHalf, '#f2a33a', [8, 6]);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(60, 120, 220, 0.35)';
  const plate = (p.plateSize / 2) * mm;
  ctx.fillRect(cx - plate, cy - plate, 2 * plate, 2 * plate);
  square(p.plateSize / 2, '#3c78dc', [], 2);
}

function lumBitmap(image: LumImage): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const out = ctx.createImageData(image.width, image.height);
  for (let k = 0; k < image.data.length; k++) {
    const v = Math.round(image.data[k] * 255);
    out.data.set([v, v, v, 255], k * 4);
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

function prepare(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const w = Math.round(canvas.clientWidth * devicePixelRatio);
  const h = Math.round(canvas.clientHeight * devicePixelRatio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx?.clearRect(0, 0, w, h);
  return ctx;
}
