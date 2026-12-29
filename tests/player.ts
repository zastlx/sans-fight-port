import { expect } from "bun:test";
import { global, world } from "../src/engine/gml";
import { Game, type Mode } from "../src/game";
import * as ids from "../src/generated/ids";
import { SKIP } from "../src/engine/input";
import { DOWN, LEFT, step, Z } from "./harness";

/** A player who cannot die, attacks every turn, and swings when Sans falls asleep. */
export function play(mode: Mode, each?: (game: Game, name: string) => void, skip = false): string[] {
  const game = new Game(mode), order: string[] = [];
  let was = false, f = 0;
  for (; f < 30000 && !game.finished; f++) {
    global.hp = Math.max(global.hp, 60);
    game.hits = 0;
    let keys = f % 4 === 0 ? [Z] : [];
    // Once Sans is fast asleep (he slams you back if you try sooner), push the box to the left wall, then down onto FIGHT, and swing.
    const box: any = world.first(ids.obj_emptyborder_s), fight: any = world.first(ids.obj_s_fakefightbt);
    if (box && fight && game.body.sleep_t >= 1200 && game.body.death_c === 0) keys = [box.x > box.maxx ? LEFT : DOWN, ...(f % 4 === 0 ? [Z] : [])];
    if (skip && f % 5 === 0) keys = [...keys, SKIP];
    step(game, keys);
    if (game.attacking && !was) { order.push(game.attack!.name); each?.(game, game.attack!.name); }
    was = game.attacking;
  }
  console.log(`${mode}: ${f} frames, finished ${game.finished}, lac ${game.body?.lac}, death ${game.body?.death_c}`);
  if (!game.finished) console.log(order.join(", "));
  expect(game.finished).toBe(true);
  return order;
}
export const ORDER = ["Opening Attack", "Bone Gaps", "Blue Bones", "Bone Waves", "Platforms", "Platforms 2", "Stacked Platforms", "Bone Loops",
  "Stacked Platforms 2", "Bone Loops 2", "Bone Gaps (fast)", "Low Ceiling", "Bone Waves (fast)", "Blackout", "Random Blasters", "Blackout 2",
  "Slams", "Slams 2", "Random Blasters 2", "Bone Walls", "Blackout 3", "Slams 3", "Final Attack"];

