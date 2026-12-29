// Collects sprites, masks, sounds, fonts, object settings and text into one AssetBundle.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import type { AssetBundle } from "../src/engine/assets";

export const root = join(import.meta.dir, "..");
const json = (f: string): Record<string, any> => JSON.parse(readFileSync(join(root, "data", f), "utf8"));
const base64 = (f: string) => readFileSync(join(root, f)).toString("base64");
const png = (f: string) => "data:image/png;base64," + base64(f);

/** Reads the alpha channel of an 8-bit RGBA PNG, the only kind the exporter wrote. */
function alphaOf(file: string): { w: number; h: number; alpha: Uint8Array } {
  const b = readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  if (b[24] !== 8 || b[25] !== 6 || b[28] !== 0) throw new Error(`${file}: expected 8-bit RGBA`);
  const parts: Buffer[] = [];
  for (let p = 8; p < b.length; ) {
    const n = b.readUInt32BE(p);
    if (b.toString("latin1", p + 4, p + 8) === "IDAT") parts.push(b.subarray(p + 8, p + 8 + n));
    p += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(parts)), stride = w * 4, px = new Uint8Array(stride * h), alpha = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i, a = i >= 4 ? px[at - 4] : 0, u = y ? px[at - stride] : 0, c = i >= 4 && y ? px[at - stride - 4] : 0;
      let add = 0;
      if (filter === 1) add = a;
      else if (filter === 2) add = u;
      else if (filter === 3) add = (a + u) >> 1;
      else if (filter === 4) { const p = a + u - c, da = Math.abs(p - a), du = Math.abs(p - u), dc = Math.abs(p - c); add = da <= du && da <= dc ? a : du <= dc ? u : c; }
      px[at] = raw[y * (stride + 1) + 1 + i] + add;
    }
    for (let x = 0; x < w; x++) alpha[y * w + x] = px[y * stride + x * 4 + 3];
  }
  return { w, h, alpha };
}

export function makeBundle(withFiles = true): AssetBundle {
  const spriteInfo = json("sprites.json"), objectInfo = json("objects.json"), soundInfo = json("sounds.json"), fontInfo = json("fonts.json");
  const ported = readdirSync(join(root, "src/fight")).map((f) => readFileSync(join(root, "src/fight", f), "utf8")).join("\n");

  const sprites = Object.entries(spriteInfo).map(([name, s]) => {
    const m = alphaOf(join(root, `masks/${name}_0.png`));
    if (m.w !== s.width || m.h !== s.height) throw new Error(`${name}: mask size differs from sprite size`);
    const bits = new Uint8Array(Math.ceil((m.w * m.h) / 8));
    m.alpha.forEach((a, i) => { if (a > 127) bits[i >> 3] |= 128 >> (i & 7); });
    return {
      name, index: s.index, width: s.width, height: s.height, originX: s.originX, originY: s.originY, bbox: s.bbox,
      precise: s.maskType === "Precise", mask: Buffer.from(bits).toString("base64"),
      frames: Array.from({ length: s.frames }, (_, i) => (withFiles ? png(`sprites/${name}_${i}.png`) : "")),
    };
  });
  const index = (table: Record<string, any>, name: string | null) => (name ? table[name]?.index ?? -1 : -1);
  const objects = Object.entries(objectInfo).map(([name, o]) => ({
    name, index: o.index, sprite: index(spriteInfo, o.sprite), mask: index(spriteInfo, o.mask), parent: index(objectInfo, o.parent),
    depth: o.depth, visible: o.visible, solid: o.solid,
  }));
  const sounds = Object.entries(soundInfo)
    .filter(([name]) => new RegExp(`\\b${name}\\b`).test(ported))
    .map(([name, s]) => ({ name, index: s.index, volume: s.volume, data: withFiles ? base64(s.file) : "" }));
  const fonts = Object.entries(fontInfo).map(([name, f]) => ({
    name, index: f.index, glyphs: f.glyphs, image: withFiles ? png([`fonts/${name}.png`, `fonts/${name}_0.png`].find((p) => existsSync(join(root, p)))!) : "",
  }));

  const text: Record<string, string> = {};
  const source = readFileSync(join(root, "code/gml_Script_textdata_en.gml"), "utf8");
  // Lines that contain double quotes are written with single quotes.
  for (const [, key, double, single] of source.matchAll(/ds_map_add\(global\.text_data_en, "([^"]*)", (?:"([^"]*)"|'([^']*)')\)/g))
    if (key.startsWith("item_") || ported.includes(`"${key}"`)) text[key] = double ?? single;
  for (const [, key] of ported.matchAll(/scr_gettext\(self, "([^"]+)"[,)]/g))
    if (!(key in text)) throw new Error(`Text "${key}" is missing`);

  const room = json("rooms.json").room_battle.instances.map((i: any) => ({ obj: objectInfo[i.obj].index, x: i.x, y: i.y }));
  return { sprites, sounds, fonts, objects, room, text, icons: withFiles ? png("icons/icons.png") : "", damageFont: withFiles ? png("icons/DamageFont.png") : "" };
}

/** Names for the numeric ids, for the ported code to import. */
export function writeIds(): void {
  const all = json("ids.json"), lines = new Map<string, number>();
  const known = new Set<string>(JSON.parse(readFileSync(join(root, "data/used-ids.json"), "utf8")));
  const files: Record<string, string> = { sprite: "sprites.json", sound: "sounds.json", font: "fonts.json", object: "objects.json", room: "rooms.json" };
  for (const kind in files) {
    const exported = json(files[kind]);
    for (const name in all[kind]) if (known.has(name) || name in exported) lines.set(name, all[kind][name]);
  }
  const text = [...lines].sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, i]) => `export const ${n} = ${i};`).join("\n");
  writeFileSync(join(root, "src/generated/ids.ts"), `// Generated by tools/build.ts from data/: Undertale's asset numbers.\n${text}\n`);
}
