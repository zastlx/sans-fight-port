// Asset metadata and files. The build writes them to dist/assets.js, which sets SANS_ASSETS before the game
// script runs. They are embedded because a page opened from file:// is not allowed to fetch() its neighbours.
export interface SpriteData {
  name: string; index: number; width: number; height: number; originX: number; originY: number;
  bbox: { left: number; right: number; top: number; bottom: number };
  precise: boolean;
  /** Collision mask: one bit per pixel, row by row, base64. */
  mask: string;
  frames: string[];
}
export interface SoundData { name: string; index: number; volume: number; data: string }
export interface Glyph { ch: number; x: number; y: number; w: number; h: number; shift: number; offset: number }
export interface FontData { name: string; index: number; image: string; glyphs: Glyph[] }
export interface ObjectData { name: string; index: number; sprite: number; mask: number; parent: number; depth: number; visible: boolean; solid: boolean }
export interface AssetBundle {
  sprites: SpriteData[]; sounds: SoundData[]; fonts: FontData[]; objects: ObjectData[];
  room: { obj: number; x: number; y: number }[];
  text: Record<string, string>;
  /** Controller button icons. */
  icons: string;
  /** Letters for SUCCESS and FAIL. */
  damageFont: string;
}

export interface Sprite extends SpriteData { bits: Uint8Array; images: HTMLImageElement[] }
export interface Font extends FontData { map: Map<number, Glyph>; height: number; img?: HTMLImageElement }

export const sprites = new Map<number, Sprite>();
export const fonts = new Map<number, Font>();
export const sounds = new Map<number, SoundData>();
export const objects = new Map<number, ObjectData>();
export let room: AssetBundle["room"] = [];
export let text: Record<string, string> = {};
export let iconSheet: HTMLCanvasElement | null = null;
export let damageFont: HTMLImageElement | null = null;
let iconSource = "", damageFontSource = "";

function bytes(b64: string): Uint8Array {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function installAssets(b: AssetBundle): void {
  for (const s of b.sprites) sprites.set(s.index, { ...s, bits: bytes(s.mask), images: [] });
  for (const f of b.fonts) fonts.set(f.index, { ...f, map: new Map(f.glyphs.map((g) => [g.ch, g])), height: Math.max(...f.glyphs.map((g) => g.h)) });
  for (const s of b.sounds) sounds.set(s.index, s);
  for (const o of b.objects) objects.set(o.index, o);
  room = b.room;
  text = b.text;
  iconSource = b.icons;
  damageFontSource = b.damageFont;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("An embedded image failed to load"));
    img.src = src;
  });
}

/** The icon sheet has two flat blues where it should be transparent. */
const BACKDROPS = [0x38b3b8, 0x79e6ea];
function withoutBackdrop(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (BACKDROPS.includes((p[i] << 16) | (p[i + 1] << 8) | p[i + 2])) p[i + 3] = 0;
  g.putImageData(d, 0, 0);
  return c;
}

export async function loadImages(): Promise<void> {
  await Promise.all([
    ...[...sprites.values()].map(async (s) => { s.images = await Promise.all(s.frames.map(loadImage)); }),
    ...[...fonts.values()].map(async (f) => { f.img = await loadImage(f.image); }),
    loadImage(iconSource).then((img) => { iconSheet = withoutBackdrop(img); }),
    loadImage(damageFontSource).then((img) => { damageFont = img; }),
  ]);
}

export function maskBit(s: Sprite, x: number, y: number): boolean {
  const i = y * s.width + x;
  return (s.bits[i >> 3] & (128 >> (i & 7))) !== 0;
}
