// Collision tests as GameMaker: Studio 1.4 performs them: whole-pixel boxes with inclusive edges, then masks.
// Reference: the "compatibility mode" paths of YoYo Games' published GameMaker HTML5 runtime.
import { maskBit } from "./assets";
import type { Instance } from "./instance";
import { round } from "./maths";

export function instancesOverlap(a: Instance, b: Instance): boolean {
  if (a === b || a.destroyed || b.destroyed) return false;
  const p = a.bbox(), q = b.bbox();
  if (q.left >= p.right + 1 || q.right + 1 <= p.left || q.top >= p.bottom + 1 || q.bottom + 1 <= p.top) return false;
  const s = a.collisionSprite(), t = b.collisionSprite();
  if (!s || !t) return false;
  if (!s.precise && !t.precise && a.image_angle === 0 && b.image_angle === 0) return true;

  const hit = (i: Instance, sprite: NonNullable<typeof s>) => {
    const x0 = round(i.x), y0 = round(i.y), r = (-i.image_angle * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r);
    return (px: number, py: number) => {
      const dx = px - x0, dy = py - y0;
      const u = (c * dx + n * dy) / i.image_xscale + sprite.originX;
      const v = (c * dy - n * dx) / i.image_yscale + sprite.originY;
      return u >= 0 && u < sprite.width && v >= 0 && v < sprite.height && maskBit(sprite, Math.floor(u), Math.floor(v));
    };
  };
  const inA = hit(a, s), inB = hit(b, t);
  for (let x = Math.max(p.left, q.left); x <= Math.min(p.right, q.right); x++)
    for (let y = Math.max(p.top, q.top); y <= Math.min(p.bottom, q.bottom); y++)
      if (inA(x, y) && inB(x, y)) return true;
  return false;
}

/** collision_rectangle with prec = false: the box test only. */
export function rectangleHits(i: Instance, x1: number, y1: number, x2: number, y2: number): boolean {
  if (i.destroyed || !i.collisionSprite()) return false;
  const b = i.bbox();
  return Math.min(x1, x2) < b.right + 1 && Math.max(x1, x2) >= b.left && Math.min(y1, y2) < b.bottom + 1 && Math.max(y1, y2) >= b.top;
}

/** collision_line with prec = false: clips the line to the box's columns, then compares rows. */
export function lineHits(i: Instance, x1: number, y1: number, x2: number, y2: number): boolean {
  if (i.destroyed || !i.collisionSprite()) return false;
  const b = i.bbox();
  if (Math.min(x1, x2) >= b.right + 1 || Math.max(x1, x2) < b.left || Math.min(y1, y2) >= b.bottom + 1 || Math.max(y1, y2) < b.top) return false;
  if (x2 < x1) [x1, y1, x2, y2] = [x2, y2, x1, y1];
  if (x1 < b.left) { y1 += ((b.left - x1) * (y2 - y1)) / (x2 - x1); x1 = b.left; }
  if (x2 > b.right + 1) { y2 += ((b.right + 1 - x2) * (y2 - y1)) / (x2 - x1); x2 = b.right + 1; }
  if (y1 < b.top && y2 < b.top) return false;
  return !(y1 >= b.bottom + 1 && y2 >= b.bottom + 1);
}
