const MAX_SIDE = 1600;
const QUALITY = 0.8;
export const MAX_INPUT_BYTES = 30 * 1024 * 1024;

/** Resizes to ≤1600px and re-encodes as JPEG (typically 150–400 KB). Uses the browser's own decoder — no library. */
export async function compressImage(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new Error('Only image files are supported');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Image is larger than 30 MB');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This image format could not be read'); });
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // transparent PNGs → white, not black, in JPEG
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', QUALITY));
  if (!blob) throw new Error('Could not compress image');
  // Keep the original if it was already smaller (e.g. small optimised JPEGs).
  return file.size < blob.size && file.type === 'image/jpeg' && scale === 1 ? { blob: file, width, height } : { blob, width, height };
}

// ---- Editing (crop / rotate / resize / colour) ------------------------------------------------
export interface Adjust { brightness: number; contrast: number; saturate: number; sepia: number } // 1,1,1,0 = unchanged
export const NO_ADJUST: Adjust = { brightness: 1, contrast: 1, saturate: 1, sepia: 0 };

/** Same adjustments as a CSS filter: used for the live preview and, where supported, the canvas export. */
export const filterCss = (a: Adjust) => `brightness(${a.brightness}) contrast(${a.contrast}) saturate(${a.saturate}) sepia(${a.sepia})`;

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
type M = number[];
const satM = (s: number): M => [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s];
const sepM = (a: number): M => { const k = 1 - a; return [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k]; };

/** Pixel fallback for browsers without ctx.filter (Safari < 18). Mirrors the CSS filter maths, in the same order. */
export function applyAdjust(d: Uint8ClampedArray, a: Adjust) {
  const s = satM(a.saturate), p = sepM(a.sepia);
  for (let i = 0; i < d.length; i += 4) {
    let r = clamp(d[i] * a.brightness), g = clamp(d[i + 1] * a.brightness), b = clamp(d[i + 2] * a.brightness);
    r = clamp((r - 127.5) * a.contrast + 127.5); g = clamp((g - 127.5) * a.contrast + 127.5); b = clamp((b - 127.5) * a.contrast + 127.5);
    [r, g, b] = [clamp(s[0] * r + s[1] * g + s[2] * b), clamp(s[3] * r + s[4] * g + s[5] * b), clamp(s[6] * r + s[7] * g + s[8] * b)];
    [r, g, b] = [clamp(p[0] * r + p[1] * g + p[2] * b), clamp(p[3] * r + p[4] * g + p[5] * b), clamp(p[6] * r + p[7] * g + p[8] * b)];
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
}

/** Decodes a blob into a canvas (EXIF orientation applied by the browser), capped so phones don't run out of memory. */
export async function loadCanvas(blob: Blob, maxSide = 3200): Promise<HTMLCanvasElement> {
  if (blob.size > MAX_INPUT_BYTES) throw new Error('Image is larger than 30 MB');
  const bmp = await createImageBitmap(blob).catch(() => { throw new Error('This image format could not be read'); });
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

export function rotateCanvas(src: HTMLCanvasElement, dir: 1 | -1): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.height;
  c.height = src.width;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((dir * Math.PI) / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

/** Crop is in fractions (0..1) of the source; output is scaled so its longest side is ≤ maxSide. */
export async function renderEdit(src: HTMLCanvasElement, crop: { x: number; y: number; w: number; h: number }, adj: Adjust, maxSide: number) {
  const sx = Math.round(crop.x * src.width), sy = Math.round(crop.y * src.height);
  const sw = Math.max(1, Math.round(crop.w * src.width)), sh = Math.max(1, Math.round(crop.h * src.height));
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const width = Math.max(1, Math.round(sw * scale)), height = Math.max(1, Math.round(sh * scale));
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  const changed = filterCss(adj) !== filterCss(NO_ADJUST);
  const native = changed && typeof ctx.filter === 'string';
  if (native) ctx.filter = filterCss(adj);
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, width, height);
  if (changed && !native) {
    const data = ctx.getImageData(0, 0, width, height);
    applyAdjust(data.data, adj);
    ctx.putImageData(data, 0, 0);
  }
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
  if (!blob) throw new Error('Could not save the edited image');
  return { blob, width, height };
}
