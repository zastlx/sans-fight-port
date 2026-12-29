import { expect, test } from "bun:test";
import { ATTACKS } from "../src/attacks";
import { global, ref, world } from "../src/engine/gml";
import { scr_itemuseb } from "../src/fight/scripts";
import { Game } from "../src/game";
import * as ids from "../src/generated/ids";
import { loadout } from "../src/loadout";
import { settings } from "../src/settings";
import { seed, step, unset, Z } from "./harness";

const set = (notebook = false, seaTea = false, snowman = false) => Object.assign(settings, { notebook, seaTea, snowman });
const PIE = 11, SNOW = 16, NOODLES = 36, TEA = 41, HERO = 43, STEAK = 61;

test("default loadout and the three swaps", () => {
  set();
  expect(loadout()).toEqual({ weapon: 47, armor: 44, wstrength: 10, adef: 5, item: [PIE, NOODLES, STEAK, SNOW, SNOW, HERO, HERO, HERO] });
  set(false, true);
  expect(loadout().item).toEqual([PIE, NOODLES, STEAK, SNOW, SNOW, TEA, HERO, HERO]);
  set(false, false, true);
  expect(loadout().item).toEqual([PIE, NOODLES, STEAK, SNOW, SNOW, SNOW, HERO, HERO]);
  set(true, true, true);
  expect(loadout().weapon).toBe(45);
  expect(loadout().item).toEqual([PIE, NOODLES, STEAK, SNOW, SNOW, SNOW, TEA, HERO]);
});

/** Healing from 1 HP, for each kind of item. */
function heals(): Record<number, number> {
  const out: Record<number, number> = {};
  for (const id of [PIE, NOODLES, STEAK, SNOW, TEA, HERO]) {
    seed(3);
    const game = new Game("normal");
    step(game, [], 5);
    global.inbattle = 1; global.seriousbattle = 1; global.hp = 1;
    const slot = global.item.indexOf(id), before = global.item.filter((i: number) => i === id).length;
    const user = ref(ids.obj_battlecontroller);
    scr_itemuseb(user, user, slot, id);
    out[id] = global.hp - 1;
    expect(global.item.filter((i: number) => i === id).length).toBe(before - 1);
  }
  return out;
}
test("items heal 4 more with the Burnt Pan", () => {
  set(false, true);
  expect(heals()).toEqual({ [PIE]: 91, [NOODLES]: 91, [STEAK]: 64, [SNOW]: 49, [TEA]: 14, [HERO]: 44 });
  set(true, true);
  expect(heals()).toEqual({ [PIE]: 91, [NOODLES]: 90, [STEAK]: 60, [SNOW]: 45, [TEA]: 10, [HERO]: 40 });
});

/** HP lost to contact alone and to karma, over 60 frames inside a bone. */
function damage(armor: number, weapon: number) {
  seed(1);
  const g = new Game("single", ATTACKS.find((a) => a.name === "Bone Gaps")!);
  for (let f = 0; f < 60 && !g.attacking; f++) step(g);
  global.armor = armor; global.weapon = weapon;
  step(g, [], 8);
  for (const b of world.all(ids.obj_sans_bonebul)) b.destroyed = true;
  let contact = 0;
  for (let f = -6; f < 60; f++) { // the first contact always hurts, so start counting a little later
    global.hp = 92; global.km = 0; g.body.km_t = 0; global.turntimer = 999;
    const b: any = world.create(ref(ids.obj_heart).x, global.idealborder[3] - 40, ids.obj_sans_bonebul);
    b.type = 0; b.yinit = b.y;
    step(g);
    if (f >= 0) contact += +(global.hp < 92);
    b.destroyed = true;
  }
  let karma = 0;
  seed(2); global.hp = 92; global.km = 39;
  for (; global.km > 0 && karma < 3000; karma++) { global.turntimer = 999; for (const b of world.all(ids.obj_sans_bonebul)) b.destroyed = true; step(g); }
  expect(g.attempt).toBe(1);
  return { contact, karma, inv: global.inv };
}
test("Cloudy Glasses and the Torn Notebook give free frames and slow KR", () => {
  set();
  const none = damage(4, 47), glasses = damage(44, 47), both = damage(44, 45);
  console.log({ none, glasses, both });
  expect([none.inv, glasses.inv, both.inv]).toEqual([30, 60, 75]);
  expect(none.contact).toBe(60);
  expect(glasses.contact).toBe(45);
  expect(both.contact).toBe(40);
  expect(glasses.karma).toBeGreaterThan(none.karma);
  expect(both.karma).toBeGreaterThan(glasses.karma);
});

test("Practice keeps the Sea Tea's speed when an attack restarts", () => {
  set(false, true); seed(5);
  const game = new Game("practice");
  for (let f = 0, n = 0, was = false; n < 2 && f < 5000; f++) {
    global.hp = 92; game.hits = 0;
    if (n === 1 && !game.attacking && global.sp === 5) global.sp = 6; // drank it between attacks
    step(game, f % 4 ? [] : [Z]);
    if (game.attacking && !was) n++;
    was = game.attacking;
  }
  expect(global.sp).toBe(6);
  game.restart();
  for (let f = 0; f < 40; f++) step(game);
  expect(global.sp).toBe(6);
  expect([...unset]).toEqual([]);
});

test("each weapon has its own bars, and good timing lands its own hit", () => {
  for (const [notebook, bars, hit] of [[false, 4, ids.obj_frypan_impact], [true, 2, ids.obj_notebook_attackanim]] as const) {
    set(notebook); seed(5);
    const game = new Game("normal");
    let most = 0, landed = false, best = 0;
    for (let f = 0; f < 4000 && !landed; f++) {
      global.hp = 92;
      const live = world.all(ids.obj_ztarget) as any[], next = live.find((b) => b.priority <= 0), aim: any = world.first(ids.obj_shoetargettest);
      most = Math.max(most, live.length);
      // Press Z through the menus, but on the bars wait for the centre.
      step(game, aim ? (next && next.x + next.hspeed <= next.fatalx + 5 ? [Z] : []) : f % 4 ? [] : [Z]);
      if (aim) best = Math.max(best, aim.myscore);
      landed = !!world.first(hit);
    }
    console.log({ notebook, most, best });
    expect(most).toBe(bars);
    expect(best).toBeGreaterThan(150);
    expect(landed).toBe(true);
    step(game, [], 90);
    expect(world.first(hit)).toBeFalsy();
  }
  expect([...unset]).toEqual([]);
});
