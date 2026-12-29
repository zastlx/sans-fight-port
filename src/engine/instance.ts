import { objects, sprites } from "./assets";
import { clampFloat, round, settle } from "./maths";

export type Handler = (self: any, other: any) => void;
/** Event handlers, keyed by GameMaker event type and number, e.g. Step_0 or Collision_744. */
export type Events = Record<string, Handler>;

/** A GameMaker instance. GML code adds its own variables freely, hence the index signature. */
export class Instance {
  [variable: string]: any;
  destroyed = false;
  createCounter = 0;
  object_index: number;
  x: number; y: number;
  xprevious: number; yprevious: number;
  xstart: number; ystart: number;
  sprite_index: number; mask_index: number;
  image_index = 0; image_speed = 1;
  image_xscale = 1; image_yscale = 1; image_angle = 0; image_alpha = 1; image_blend = 0xffffff;
  depth: number; visible: boolean; solid: boolean;
  friction = 0; gravity = 0; gravity_direction = 270;
  alarm: number[] = new Array(12).fill(-1);
  private hs = 0; private vs = 0; private sp = 0; private dir = 0;

  constructor(x: number, y: number, object: number) {
    const o = objects.get(object);
    if (!o) throw new Error(`Unknown object ${object}`);
    this.object_index = object;
    this.x = this.xprevious = this.xstart = x;
    this.y = this.yprevious = this.ystart = y;
    this.sprite_index = o.sprite; this.mask_index = o.mask;
    this.depth = o.depth; this.visible = o.visible; this.solid = o.solid;
  }

  // hspeed/vspeed and speed/direction are two views of one motion: writing either pair recomputes the other.
  get hspeed() { return this.hs; }
  set hspeed(v: number) { if (v !== this.hs) { this.hs = v; this.fromComponents(); } }
  get vspeed() { return this.vs; }
  set vspeed(v: number) { if (v !== this.vs) { this.vs = v; this.fromComponents(); } }
  get speed() { return this.sp; }
  set speed(v: number) { if (v !== this.sp) { this.sp = v; this.fromPolar(); } }
  get direction() { return this.dir; }
  set direction(v: number) { this.dir = ((v % 360) + 360) % 360; this.fromPolar(); }

  private fromComponents(): void {
    if (this.hs === 0) {
      if (this.vs > 0) this.dir = 270; else if (this.vs < 0) this.dir = 90;
    } else {
      const d = clampFloat((180 * Math.atan2(this.vs, this.hs)) / Math.PI);
      this.dir = d <= 0 ? -d : 360 - d;
    }
    this.dir = settle(this.dir) % 360;
    this.sp = settle(Math.sqrt(this.hs * this.hs + this.vs * this.vs));
  }
  private fromPolar(): void {
    const r = (this.dir * Math.PI) / 180;
    this.hs = settle(this.sp * clampFloat(Math.cos(r)));
    this.vs = settle(-this.sp * clampFloat(Math.sin(r)));
  }

  /** Friction, gravity, then movement. */
  move(): void {
    if (this.friction !== 0 && this.sp !== 0) {
      const next = this.sp > 0 ? this.sp - this.friction : this.sp + this.friction;
      this.speed = (this.sp > 0 && next < 0) || (this.sp < 0 && next > 0) ? 0 : next;
    }
    if (this.gravity !== 0) {
      const r = (this.gravity_direction * Math.PI) / 180;
      this.hs += this.gravity * clampFloat(Math.cos(r));
      this.vs -= this.gravity * clampFloat(Math.sin(r));
      this.fromComponents();
    }
    this.x += this.hs;
    this.y += this.vs;
  }

  get sprite_width(): number { return (sprites.get(this.sprite_index)?.width ?? 0) * this.image_xscale; }
  get sprite_height(): number { return (sprites.get(this.sprite_index)?.height ?? 0) * this.image_yscale; }
  get image_number(): number { return sprites.get(this.sprite_index)?.frames.length ?? 0; }

  collisionSprite() { return sprites.get(this.mask_index >= 0 ? this.mask_index : this.sprite_index); }

  /** Whole-pixel hitbox, right and bottom inclusive (the GameMaker 1.4 rule). */
  bbox(): Box {
    const s = this.collisionSprite();
    if (!s) return { left: this.x, right: this.x, top: this.y, bottom: this.y };
    const b = s.bbox, w = b.right + 1 - b.left, h = b.bottom + 1 - b.top;
    let left: number, right: number, top: number, bottom: number;
    if (this.image_angle === 0) {
      left = round(this.x + this.image_xscale * (b.left - s.originX));
      right = round(left + this.image_xscale * w);
      top = round(this.y + this.image_yscale * (b.top - s.originY));
      bottom = round(top + this.image_yscale * h);
      if (left > right) [left, right] = [right, left];
      if (top > bottom) [top, bottom] = [bottom, top];
      return { left, right: right - 1, top, bottom: bottom - 1 };
    }
    const r = (this.image_angle * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r);
    const x0 = this.image_xscale * (b.left - s.originX), x1 = x0 + this.image_xscale * w;
    const y0 = this.image_yscale * (b.top - s.originY), y1 = y0 + this.image_yscale * h;
    const xs = [x0 * c + y0 * n, x1 * c + y0 * n, x0 * c + y1 * n, x1 * c + y1 * n];
    const ys = [y0 * c - x0 * n, y0 * c - x1 * n, y1 * c - x0 * n, y1 * c - x1 * n];
    return {
      left: round(this.x + Math.min(...xs)), right: round(this.x + Math.max(...xs)) - 1,
      top: round(this.y + Math.min(...ys)), bottom: round(this.y + Math.max(...ys)) - 1,
    };
  }
}
export interface Box { left: number; right: number; top: number; bottom: number }
