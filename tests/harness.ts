import { installAssets } from "../src/engine/assets";
import { global } from "../src/engine/gml";
import { setKeys } from "../src/engine/input";
import { Instance } from "../src/engine/instance";
import { setRandomSource } from "../src/engine/maths";
import type { Game } from "../src/game";
import { makeBundle } from "../tools/bundle";

installAssets(makeBundle(false));

/** Reading a variable that was never set is a crash in GameMaker, so the tests collect every case. */
export const unset = new Set<string>();
const trap = (owner: string) => new Proxy(Object.create(null), {
  get(_t, key) {
    if (typeof key === "string" && !["then", "toJSON", "toString", "valueOf", "constructor", "asymmetricMatch", "nodeType"].includes(key)) {
      const from = new Error().stack?.split("\n").find((l) => l.includes("src/fight/"))?.trim().replace(/.*src\/fight\//, "") ?? "";
      if (from) unset.add(`${owner}.${key} at ${from}`);
    }
    return undefined;
  },
});
Object.setPrototypeOf(Instance.prototype, trap("instance"));
Object.setPrototypeOf(global, trap("global"));

export function seed(n: number): void {
  let s = n >>> 0;
  setRandomSource(() => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
}
export function step(game: Game, keys: number[] = [], frames = 1): void {
  for (let i = 0; i < frames; i++) { setKeys(keys); game.tick(); }
}
export const Z = 90, X = 88, UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39;
