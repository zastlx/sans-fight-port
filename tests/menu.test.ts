import { expect, test } from "bun:test";
import { global } from "../src/engine/gml";
import { SKIP } from "../src/engine/input";
import { Game } from "../src/game";
import { RIGHT, seed, step, unset, Z } from "./harness";

/** Plays to the first menu, uses an item or an action, and returns how the menu looks when it comes back. */
function roundTrip(presses: number[], skip: boolean): number[] {
  seed(3);
  const game = new Game("normal");
  const go = (keys: number[] = [], n = 1) => { for (let i = 0; i < n; i++) { global.hp = 60; step(game, keys); } };
  const inMenu = () => global.mnfight === 0 && global.myfight === 0 && game.sans.normalfight === 1;
  let f = 0;
  while (!inMenu() && f++ < 4000) go(f % 4 ? [] : [Z]);
  go([], 20);
  for (const k of presses) { go([k]); go([], 3); }
  expect(inMenu()).toBe(false);
  for (f = 0; !inMenu() && f < 3000; f++) go(game.attacking ? [] : [f % 4 ? 0 : skip ? SKIP : Z]);
  expect(f).toBeLessThan(3000);
  const seen: number[] = [];
  for (let i = 0; i < 12; i++) { go(i % 2 ? [] : [Z]); seen.push(global.bmenuno); } // pressing Z just as it opens
  go([], 3);
  const cursor = global.bmenucoord[0];
  go([Z]);
  expect(global.bmenuno).toBe(cursor + 1); // and it answers as usual a moment later
  return seen;
}
const ITEM = [RIGHT, RIGHT, Z, Z], ACT = [RIGHT, Z, Z, Z];
test("the menu comes back at the top level after an item or an action", () => {
  for (const presses of [ITEM, ACT]) for (const skip of [false, true]) expect(roundTrip(presses, skip)).toEqual(new Array(12).fill(0));
  expect([...unset]).toEqual([]);
}, 60000);
