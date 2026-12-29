import { type Font, fonts, type Sprite, sprites } from "./assets";
import type { Instance } from "./instance";
import { round } from "./maths";
import { beginRecording, paintRecording, record } from "./motion";

let ctx: CanvasRenderingContext2D | null = null;
let colour = 0xffffff, alpha = 1, font: Font | undefined;
export const view: any = { xview: [0], yview: [0], wview: [640], hview: [480], current: 0 };

/** Without a canvas every draw call is a no-op, which is how the tests run. */
export function setCanvas(canvas: HTMLCanvasElement): void {
  ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.imageSmoothingEnabled = false;
}
/** Starts a tick's drawing. It is recorded, and appears when paint() is called. */
export function beginFrame(): void {
  if (!ctx) return;
  beginRecording();
  shownX = view.xview[0]; shownY = view.yview[0];
}
let shownX = 0, shownY = 0;
/** Shows the last tick (1), or a moment between it and the one before. */
export function paint(t: number): void {
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 640, 480);
  ctx.setTransform(1, 0, 0, 1, -Math.round(shownX), -Math.round(shownY));
  paintRecording(t);
}

/** GameMaker colours are blue-green-red. */
const css = (c: number) => `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;
const opacity = (a: number) => Math.max(0, Math.min(1, a));

const tinted = new Map<string, HTMLCanvasElement>();
function tint(img: HTMLImageElement, key: string, c: number): CanvasImageSource {
  if ((c & 0xffffff) === 0xffffff) return img;
  key += ":" + c;
  let t = tinted.get(key);
  if (!t) {
    if (tinted.size > 400) tinted.clear();
    t = document.createElement("canvas");
    t.width = img.width; t.height = img.height;
    const g = t.getContext("2d")!;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = css(c);
    g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(img, 0, 0);
    tinted.set(key, t);
  }
  return t;
}

function blit(img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, ox: number, oy: number,
  x: number, y: number, xs: number, ys: number, angle: number, a: number): void {
  if (!ctx || sw <= 0 || sh <= 0 || a <= 0 || xs === 0 || ys === 0) return;
  ctx.globalAlpha = opacity(a);
  if (angle % 360 === 0 && xs > 0 && ys > 0) {
    // Snap edges to pixels, as a GPU does for unrotated quads.
    const l = Math.round(x - ox * xs), t = Math.round(y - oy * ys);
    ctx.drawImage(img, sx, sy, sw, sh, l, t, Math.round(x + (sw - ox) * xs) - l, Math.round(y + (sh - oy) * ys) - t);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-angle * Math.PI) / 180);
  ctx.scale(xs, ys);
  ctx.drawImage(img, sx, sy, sw, sh, -ox, -oy, sw, sh);
  ctx.restore();
}

function frame(s: Sprite, sub: number, c: number): CanvasImageSource | null {
  const n = s.images.length;
  if (!n) return null;
  const f = ((Math.floor(sub) % n) + n) % n;
  return tint(s.images[f], `s${s.index}:${f}`, c);
}

export function draw_sprite_ext(spr: number, sub: number, x: number, y: number, xs: number, ys: number, angle: number, c: number, a: number): void {
  const s = sprites.get(spr);
  if (!ctx || !s) return;
  const img = frame(s, sub, c);
  if (img) record(`s${spr}`, [x, y, xs, ys, a, angle], ([x, y, xs, ys, a, angle]) =>
    blit(img, 0, 0, s.width, s.height, s.originX, s.originY, x, y, xs, ys, angle, a), 5);
}
export const draw_sprite = (spr: number, sub: number, x: number, y: number): void => draw_sprite_ext(spr, sub, x, y, 1, 1, 0, 0xffffff, alpha);
export function draw_sprite_part_ext(spr: number, sub: number, l: number, t: number, w: number, h: number, x: number, y: number, xs: number, ys: number, c: number, a: number): void {
  const s = sprites.get(spr);
  if (!ctx || !s) return;
  const img = frame(s, sub, c);
  if (img) record(`p${spr}`, [l, t, w, h, x, y, xs, ys, a], ([l, t, w, h, x, y, xs, ys, a]) =>
    blit(img, Math.round(l), Math.round(t), Math.round(w), Math.round(h), 0, 0, x, y, xs, ys, 0, a));
}
export const draw_sprite_part = (spr: number, sub: number, l: number, t: number, w: number, h: number, x: number, y: number): void =>
  draw_sprite_part_ext(spr, sub, l, t, w, h, x, y, 1, 1, 0xffffff, alpha);
export function draw_image(img: CanvasImageSource | null, sx: number, sy: number, sw: number, sh: number, x: number, y: number, scale: number): void {
  if (img) record("i", [x, y], ([x, y]) => blit(img, sx, sy, sw, sh, 0, 0, x, y, scale, scale, 0, 1));
}
export function drawInstance(i: Instance): void {
  draw_sprite_ext(i.sprite_index, i.image_index, i.x, i.y, i.image_xscale, i.image_yscale, i.image_angle, i.image_blend, i.image_alpha);
}

export const draw_set_color = (c: number): void => { colour = c; };
export const draw_set_alpha = (a: number): void => { alpha = a; };
export const draw_set_font = (f: number): void => { font = fonts.get(f); };

/** The right and bottom edges are part of the rectangle. */
export function draw_rectangle(x1: number, y1: number, x2: number, y2: number, outline: any): void {
  if (!ctx) return;
  const c = css(colour);
  record("r", [x1, y1, x2, y2, alpha], ([x1, y1, x2, y2, a]) => rectangle(x1, y1, x2, y2, outline, c, a));
}
function rectangle(x1: number, y1: number, x2: number, y2: number, outline: any, c: string, a: number): void {
  if (!ctx) return;
  const l = Math.round(Math.min(x1, x2)), t = Math.round(Math.min(y1, y2));
  const w = Math.round(Math.max(x1, x2)) - l + 1, h = Math.round(Math.max(y1, y2)) - t + 1;
  ctx.globalAlpha = opacity(a);
  ctx.fillStyle = c;
  if (!outline) { ctx.fillRect(l, t, w, h); return; }
  ctx.fillRect(l, t, w, 1); ctx.fillRect(l, t + h - 1, w, 1);
  ctx.fillRect(l, t, 1, h); ctx.fillRect(l + w - 1, t, 1, h);
}
export function draw_line_width(x1: number, y1: number, x2: number, y2: number, w: number): void {
  if (!ctx || !(w > 0)) return;
  const g = ctx, c = css(colour);
  record("l", [x1, y1, x2, y2, w, alpha], ([x1, y1, x2, y2, w, a]) => {
    g.globalAlpha = opacity(a);
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  });
}

export function draw_text_transformed(x: number, y: number, str: any, xs: number, ys: number, angle: number): void {
  const f = font;
  if (!ctx || !f?.img) return;
  const img = tint(f.img, "f" + f.index, colour);
  const r = (-angle * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r);
  let cx = 0, cy = 0;
  for (const ch of String(str)) {
    if (ch === "\n" || ch === "#") { cx = 0; cy += f.height; continue; }
    const g = f.map.get(ch.charCodeAt(0));
    if (!g) continue;
    const gx = (cx + g.offset) * xs, gy = cy * ys;
    const px = x + gx * c - gy * n, py = y + gx * n + gy * c, a = alpha;
    // The numbers are left out: letters shake on purpose, and must not be smoothed.
    record("t", [], () => blit(img, g.x, g.y, g.w, g.h, 0, 0, px, py, xs, ys, angle, a));
    cx += g.shift;
  }
}
export const draw_text = (x: number, y: number, str: any): void => draw_text_transformed(x, y, str, 1, 1, 0);
export function string_width(str: any): number {
  let w = 0;
  for (const ch of String(str)) w += font?.map.get(ch.charCodeAt(0))?.shift ?? 0;
  return w;
}

const channels = (c: number) => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
const colourOf = (r: number, g: number, b: number) => round(r) | (round(g) << 8) | (round(b) << 16);
export function merge_color(a: number, b: number, t: number): number {
  const p = channels(a), q = channels(b);
  return colourOf(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
}
export function make_color_hsv(h: number, s: number, v: number): number {
  const k = (n: number) => { const m = (n + (h * 6) / 255) % 6; return v - ((v * s) / 255) * Math.max(0, Math.min(m, 4 - m, 1)); };
  return colourOf(k(5), k(3), k(1));
}
