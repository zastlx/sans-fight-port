// The GameMaker functions, constants and language rules used by the ported fight code.
import { sprites } from "./assets";
import { lineHits, rectangleHits } from "./collision";
import { Instance } from "./instance";
import { EPSILON, rand, round, settle } from "./maths";
import { eventsOf, EVERYTHING, World } from "./world";

export * from "./audio";
export { control_check, control_check_pressed, control_clear, keyboard_check_direct, keyboard_check_pressed } from "./input";
export { draw_line_width, draw_rectangle, draw_set_alpha, draw_set_color, draw_set_font, draw_sprite, draw_sprite_ext, draw_sprite_part,
  draw_sprite_part_ext, draw_text, draw_text_transformed, make_color_hsv, merge_color, string_width, view } from "./graphics";
export { choose, round } from "./maths";

/** GML's global.* variables. */
export const global: any = {};
export let world = new World();
export const setWorld = (w: World): void => { world = w; };

export const c_white = 0xffffff, c_black = 0, c_red = 0x0000ff, c_lime = 0x00ff00, c_green = 0x008000, c_yellow = 0x00ffff,
  c_fuchsia = 0xff00ff, c_maroon = 0x000080, c_dkgray = 0x404040, c_ltgray = 0xc0c0c0, c_teal = 0x808000;
export const vk_up = 38, vk_down = 40, vk_left = 37, vk_right = 39, vk_space = 32;
export const os_type = 0, os_ps4 = 14, os_psvita = 12;
export const room_width = 640, room_height = 480, background_color = 0, application_surface = 0;

// ---- Comparisons: real numbers within 0.00001 are equal ----
const same = (a: any, b: any): boolean => {
  if (typeof a === "boolean") a = +a;
  if (typeof b === "boolean") b = +b;
  return typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= EPSILON : a === b;
};
export const eq = same;
export const ne = (a: any, b: any): boolean => !same(a, b);
export const lt = (a: any, b: any): boolean => a < b && !same(a, b);
export const gt = (a: any, b: any): boolean => a > b && !same(a, b);
export const le = (a: any, b: any): boolean => a < b || same(a, b);
export const ge = (a: any, b: any): boolean => a > b || same(a, b);

// ---- Instances ----
/** A reference in GML may be an instance or an object, where an object means its first instance. */
export function ref(target: any): any {
  if (target instanceof Instance) return target;
  const i = typeof target === "number" ? world.first(target) : undefined;
  if (!i) throw new Error(`No instance of ${target}`);
  return i;
}
/** obj_name.variable = value sets it on every instance of that object. */
export function setAll(object: number, name: string, value: any): void {
  for (const i of world.all(object)) i[name] = value;
}
export function setAt(self: any, name: string, index: number, value: any): void {
  if (!Object.hasOwn(self, name) || !Array.isArray(self[name])) self[name] = [];
  self[name][index] = value;
}
export function withEach(target: any, self: any, body: (self: any, other: any) => void): void {
  if (target instanceof Instance) { if (!target.destroyed) body(target, self); return; }
  if (typeof target !== "number" || (target < 0 && target !== EVERYTHING)) return;
  for (const i of world.all(target)) if (!i.destroyed) body(i, self);
}
export const instance_create = (x: number, y: number, object: number): Instance => world.create(x, y, object);
export const instance_destroy = (self: any): void => world.destroy(self);
export const action_kill_object = instance_destroy;
export const instance_exists = (t: any): boolean => (t instanceof Instance ? !t.destroyed : typeof t === "number" && !!world.first(t));
export const instance_number = (object: number): number => world.all(object).length;
export const event_user = (self: any, n: number): void => world.run(self, `Other_${10 + n}`);
export const event_inherited = (self: any, other: any, parent: number, event: string): void => eventsOf(parent)[event]?.(self, other);
export const action_set_alarm = (self: any, steps: number, n: number): void => { self.alarm[n] = steps; };
export const action_move_to = (self: any, x: number, y: number): void => { self.x = x; self.y = y; };
export const room_goto = (room: number): void => { world.nextRoom = room; };

const candidates = (self: any, target: any, notme: any) =>
  (target instanceof Instance ? [target] : world.all(target)).filter((i) => !(notme && i === self));
function boxOnly(precise: any): void { if (precise) throw new Error("Precise shape collisions are not used by this fight"); }
export function collision_rectangle(self: any, x1: number, y1: number, x2: number, y2: number, target: any, precise: any, notme: any): Instance | undefined {
  boxOnly(precise);
  return candidates(self, target, notme).find((i) => rectangleHits(i, x1, y1, x2, y2));
}
export function collision_line(self: any, x1: number, y1: number, x2: number, y2: number, target: any, precise: any, notme: any): Instance | undefined {
  boxOnly(precise);
  return candidates(self, target, notme).find((i) => lineHits(i, x1, y1, x2, y2));
}

// ---- Maths ----
export const { abs, floor, ceil, sin, cos, min } = Math;
export const power = Math.pow;
export const random = (n: number): number => rand() * n;
export const lengthdir_x = (len: number, dir: number): number => settle(len * Math.cos((dir * Math.PI) / 180));
export const lengthdir_y = (len: number, dir: number): number => settle(-len * Math.sin((dir * Math.PI) / 180));
export const point_direction = (x1: number, y1: number, x2: number, y2: number): number =>
  settle((((Math.atan2(y1 - y2, x2 - x1) * 180) / Math.PI) + 360) % 360);

// ---- Strings (positions count from 1) ----
/** Whole numbers print plainly, others with two decimals. */
export const gml_string = (v: any): string => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(2)) : String(v));
export const gml_real = (s: any): number => Number.parseFloat(s) || 0;
export const string_length = (s: any): number => String(s).length;
export const strlen = string_length;
export const string_char_at = (s: any, i: number): string => String(s).charAt(Math.max(1, i) - 1);
export const string_replace_all = (s: string, a: string, b: string): string => s.split(a).join(b);
export const ord = (s: string): number => (s ? s.charCodeAt(0) : 0);

export const sprite_get_width = (s: number): number => sprites.get(s)?.width ?? 0;
export const sprite_get_height = (s: number): number => sprites.get(s)?.height ?? 0;
export const surface_get_width = (_surface: number): number => 640;

// ---- undertale.ini, kept in memory until the page is closed ----
const ini = new Map<string, number>();
export const ossafe_ini_open = (_file: string): void => {};
export const ossafe_ini_close = (): void => {};
export const ossafe_savedata_save = (): void => {};
export const ini_read_real = (section: string, key: string, fallback: number): number => ini.get(`${section}/${key}`) ?? fallback;
export const ini_write_real = (section: string, key: string, value: number): void => { ini.set(`${section}/${key}`, value); };

