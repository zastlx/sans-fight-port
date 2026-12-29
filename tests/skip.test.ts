import { expect, test } from "bun:test";
import { ATTACKS } from "../src/attacks";
import { global, world } from "../src/engine/gml";
import { SKIP } from "../src/engine/input";
import { Game } from "../src/game";
import * as ids from "../src/generated/ids";
import { seed, step, unset, X, Z } from "./harness";
import { ORDER, play } from "./player";

/** Frames until the opening attack, using these keys on frame f. */
function untilOpening(keys: (f: number, game: Game) => number[]): number {
  seed(1);
  const game = new Game("normal");
  let f = 0;
  for (; f < 3000 && !game.attacking; f++) step(game, keys(f, game));
  expect(game.attack?.name).toBe("Opening Attack");
  expect(global.sp).toBe(5);
  return f;
}

test("skip dialogue starts the fight at once, whenever it is pressed in the intro", () => {
  for (const at of [0, 1, 20, 31, 60]) {
    const frames = untilOpening((f) => (f === at ? [SKIP] : []));
    expect(frames - at).toBeLessThan(12);
  }
  // Near the end of the intro, while the screen is black or Sans says his last line.
  for (const con of [7, 9, 11]) {
    let pressed = -1;
    const frames = untilOpening((f, g) => { if (pressed < 0 && g.sans?.con === con) { pressed = f; return [SKIP]; } return f % 4 ? [] : [Z]; });
    expect(pressed).toBeGreaterThan(0);
    expect(frames - pressed).toBeLessThan(12);
  }
}, 60000);

test("X leaves the intro text alone, as in the original", () => {
  seed(1);
  const game = new Game("normal");
  const writer = () => world.first(ids.OBJ_WRITER) as any;
  for (let f = 0; f < 100 && game.sans.con !== 3; f++) step(game);
  step(game, [], 5); step(game, [X]); step(game);
  expect(writer().stringpos).toBeLessThan(writer().originalstring.length);
});

test("skip dialogue moves Sans's turn on without shortening the lead-in", () => {
  const lead = (skip: boolean) => {
    seed(2);
    const game = new Game("single", ATTACKS.find((a) => a.name === "Blue Bones")!);
    let f = 0;
    for (; f < 200 && !game.attacking; f++) step(game, skip && f % 2 ? [SKIP] : []);
    return f;
  };
  expect(lead(true)).toBe(lead(false));
});

test("the whole fight can be won while skipping every line", () => {
  seed(7);
  expect(play("normal", undefined, true)).toEqual(ORDER);
  expect([...unset]).toEqual([]);
}, 60000);
