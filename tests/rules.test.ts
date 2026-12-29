import { expect, test } from "bun:test";
import { ATTACKS } from "../src/attacks";
import { global, ref, world } from "../src/engine/gml";
import { Instance } from "../src/engine/instance";
import { round } from "../src/engine/maths";
import { rectangleHits } from "../src/engine/collision";
import { Game } from "../src/game";
import * as ids from "../src/generated/ids";
import { settings } from "../src/settings";
import { DOWN, LEFT, RIGHT, seed, step, UP, X, Z } from "./harness";

const find = (name: string) => ATTACKS.find((a) => a.name === name)!;
const heart = () => ref(ids.obj_heart);
function untilAttack(game: Game): void { for (let f = 0; f < 60 && !game.attacking; f++) step(game); expect(game.attacking).toBe(true); }

test("jump: held and tapped, frame by frame", () => {
  const arc = (hold: number) => {
    seed(1);
    const game = new Game("single", find("Bone Gaps"));
    untilAttack(game);
    step(game, [], 5);
    for (const i of world.all(ids.obj_sans_bonebul)) i.destroyed = true;
    const floor = heart().y, ys: number[] = [];
    for (let f = 0; f < 60; f++) { step(game, f < hold ? [UP] : []); ys.push(+(floor - heart().y).toFixed(3)); }
    return ys;
  };
  const full = arc(60), tap = arc(1);
  // The same recurrence worked out by hand from obj_heart's Step event.
  const expected: number[] = [];
  let v = 0, y = 0, jumping = false;
  for (let f = 0; f < 25; f++) {
    if (!jumping) { v = -6; jumping = true; }
    if (v > 0.5 + 1e-5 && v < 8 - 1e-5) v += 0.6;
    if (v > -1 + 1e-5 && v <= 0.5 + 1e-5) v += 0.2;
    if (v > -4 + 1e-5 && v <= -1 + 1e-5) v += 0.5;
    if (v <= -4 + 1e-5) v += 0.2;
    y -= v; expected.push(+y.toFixed(3));
  }
  for (let f = 0; f < 25; f++) expect(full[f]).toBeCloseTo(expected[f], 2);
  console.log("full jump peak", Math.max(...full), "tap peak", Math.max(...tap));
  expect(Math.max(...tap)).toBeLessThan(Math.max(...full) / 2);
});

test("soul speed is 5, or 2.5 with X held", () => {
  seed(1);
  const game = new Game("single", find("Random Blasters"));
  untilAttack(game);
  step(game, [], 3);
  const move = (keys: number[], n: number) => { const x = heart().x; step(game, keys, n); return (heart().x - x) / n; };
  expect(move([RIGHT], 4)).toBeCloseTo(5);
  expect(move([LEFT], 4)).toBeCloseTo(-5);
  expect(move([RIGHT, X], 4)).toBeCloseTo(2.5);
});

test("standing in a bone costs 1 HP on 3 of every 4 frames with the Cloudy Glasses, plus karma", () => {
  seed(1);
  const game = new Game("normal");
  while (!world.first(ids.obj_heart)) step(game);
  const g = new Game("single", find("Bone Gaps"));
  untilAttack(g);
  const b: any = world.create(heart().x, global.idealborder[3] - 40, ids.obj_sans_bonebul);
  b.type = 0; b.yinit = b.y;
  const hp = global.hp;
  step(g, [], 5);
  console.log("5 frames in a bone: hp", hp, "->", global.hp, "karma", global.km);
  expect(hp - global.hp).toBeGreaterThanOrEqual(3);
  expect(hp - global.hp).toBeLessThanOrEqual(5);
  expect(global.km).toBeGreaterThan(6);
});

test("blue bones only hurt a moving soul", () => {
  for (const moving of [false, true]) {
    seed(1);
    const g = new Game("single", find("Random Blasters"));
    untilAttack(g);
    for (const i of world.all(ids.obj_gasterbl_gen)) i.destroyed = true;
    step(g, [], 3);
    const hp = global.hp;
    for (let f = 0; f < 6; f++) {
      const b: any = world.create(heart().x, heart().y - 20, ids.obj_sans_bonebul);
      b.type = 1; b.yinit = b.y;
      step(g, moving ? [f % 2 ? LEFT : RIGHT] : []);
    }
    expect(global.hp < hp).toBe(moving);
  }
});

test("hitbox edges are whole pixels and inclusive", () => {
  const h = new Instance(100, 100, ids.obj_heart);
  expect(h.bbox()).toEqual({ left: 100, right: 115, top: 100, bottom: 115 });
  h.x = 100.5; expect(h.bbox().left).toBe(100);
  h.x = 101.5; expect(h.bbox().left).toBe(102);
  h.x = 100;
  expect(rectangleHits(h, 116, 100, 120, 110)).toBe(false);
  expect(rectangleHits(h, 115.9, 100, 120, 110)).toBe(true);
  expect(rectangleHits(h, 90, 100, 99.9, 110)).toBe(false);
  expect(rectangleHits(h, 90, 100, 100, 110)).toBe(true);
  expect([0.5, 1.5, 2.5, -0.5, -1.5].map(round)).toEqual([0, 2, 2, 0, -2]);
});

test("Single Attack: death restarts the same attack at full health", () => {
  for (const attack of ATTACKS) {
    seed(3);
    const game = new Game("single", attack);
    untilAttack(game);
    global.hp = 0;
    step(game);
    expect(game.attempt).toBe(2);
    expect(global.hp).toBe(92);
    expect(game.sans.hit_try).toBe(attack.hits);
    untilAttack(game);
    expect(game.attack!.name).toBe(attack.name);
  }
});

test("Practice: the fifth hit restarts the current attack, the fourth does not", () => {
  seed(1);
  const game = new Game("practice");
  for (let f = 0; f < 3000 && !game.attacking; f++) step(game, f % 4 ? [] : [Z]);
  expect(game.attack!.kind).toBe("intro");
  const hit = () => { game.body.damageturn = 0; world.run(game.body, "Other_12"); };
  const calm = (frames: number) => { for (let f = 0; f < frames; f++) { for (const b of world.all(ids.obj_sansbullet_parent)) b.destroyed = true; step(game); } };
  calm(1);
  for (let n = 1; n <= settings.practiceHits; n++) { hit(); calm(12); expect(game.hits).toBe(n); }
  const before = game.attempt;
  expect(before).toBe(1);
  hit(); step(game);
  expect(game.attempt).toBe(2);
  expect(game.result).toBe("FAIL");
  expect(game.hits).toBe(0);
  for (let f = 0; f < 60 && !game.attacking; f++) step(game);
  expect(game.attack!.kind).toBe("intro");
});

test("Normal: death restarts the whole fight", () => {
  seed(1);
  const game = new Game("normal");
  for (let f = 0; f < 3000 && !game.attacking; f++) step(game, f % 4 ? [] : [Z]);
  global.hp = 0;
  step(game);
  expect(game.attempt).toBe(2);
  expect(game.sans.con).toBeLessThan(3);
  expect(global.hp).toBe(92);
  expect(global.item[0]).toBe(11);
  void DOWN;
});

test("each mode has its own hit limit", () => {
  const defaults = { ...settings };
  /** Hits it takes to restart, or null if ten do not. */
  const hitsToRestart = (mode: "normal" | "practice" | "single", limit: number, limited: boolean) => {
    Object.assign(settings, { [`${mode}Hits`]: limit, [`${mode}Limited`]: limited });
    seed(1);
    const game = new Game(mode, mode === "single" ? find("Bone Gaps") : undefined);
    for (let f = 0; f < 3000 && !game.attacking; f++) step(game, f % 4 ? [] : [Z]);
    game.hits = 0;
    for (let n = 1; n <= 10; n++) {
      global.hp = 92; global.km = 0; global.turntimer = 999;
      game.body.damageturn = 0;
      world.run(game.body, "Other_12");
      step(game);
      if (game.attempt > 1) return n;
      for (let f = 0; f < 12; f++) { for (const b of [...world.all(ids.obj_sans_bonebul), ...world.all(ids.obj_bonestab), ...world.all(ids.obj_gasterblaster)]) b.destroyed = true; step(game); }
    }
    return null;
  };
  for (const mode of ["normal", "practice", "single"] as const) {
    expect([mode, hitsToRestart(mode, 0, true)]).toEqual([mode, 1]);
    expect([mode, hitsToRestart(mode, 2, true)]).toEqual([mode, 3]);
    expect([mode, hitsToRestart(mode, 2, false)]).toEqual([mode, null]);
  }
  Object.assign(settings, defaults);
});

test("Single Attack counts an attempt each time the attack is finished", () => {
  seed(1);
  const game = new Game("single", find("Blue Bones"));
  for (let f = 0; f < 800 && game.attempt < 3; f++) { global.hp = 92; global.km = 0; step(game); }
  expect(game.attempt).toBe(3);
});

test("SUCCESS shows for a second in Practice while the fight carries on; Normal shows nothing", () => {
  for (const mode of ["practice", "normal"] as const) {
    seed(1);
    const game = new Game(mode);
    let was = false, shown = 0, f = 0;
    for (; f < 3000 && !(was && !game.attacking); f++) { was = game.attacking; global.hp = 92; game.hits = 0; step(game, f % 4 ? [] : [Z]); }
    expect(f).toBeLessThan(3000);
    for (; game.result && shown < 100; shown++) { expect(game.result).toBe("SUCCESS"); step(game); }
    expect(shown).toBe(mode === "practice" ? 30 : 0);
    expect(game.attempt).toBe(1);
  }
});

test("the soul visits all four buttons, and only the one it is on lights up", () => {
  seed(1);
  const game = new Game("normal");
  for (let f = 0; f < 3000 && !(game.sans.normalfight === 1 && global.mnfight === 0); f++) { global.hp = 92; step(game, f % 4 ? [] : [Z]); }
  expect(game.sans.normalfight).toBe(1);
  step(game, [], 20);
  const names = ["fightbt", "talkbt", "itembt", "sparebt"] as const;
  const buttons = names.map((n) => world.first((ids as any)[`obj_${n}`]) as any);
  const heart = world.first(ids.obj_heart) as any;
  const check = (at: number) => {
    expect(buttons.map((b) => b.image_index)).toEqual([0, 1, 2, 3].map((i) => +(i === at)));
    expect([heart.x, heart.y]).toEqual([buttons[at].x + 8, buttons[at].y + 14]);
  };
  check(0);
  for (const at of [1, 2, 3, 0]) { step(game, [39]); step(game); check(at); }
  for (const at of [3, 2, 1, 0]) { step(game, [37]); step(game); check(at); }
});

/** Survives to the second attack after the opening one, with an item used, 50 HP and some KR, then gets hit until it restarts. */
function hitInSecondTurn(mode: "normal" | "practice", die = false) {
  seed(1);
  const game = new Game(mode);
  const until = (done: () => boolean) => { let f = 0; for (; f < 4000 && !done(); f++) { global.hp = 50; global.km = 12; game.hits = 0; step(game, game.attacking || f % 4 ? [] : [Z]); } expect(f).toBeLessThan(4000); };
  until(() => game.attack?.name === "Bone Gaps");
  until(() => !game.attacking);
  global.item[0] = 0;
  until(() => game.attacking);
  const start = { hp: global.hp, km: global.km, name: game.attack!.name };
  if (die) { global.hp = 0; step(game); }
  for (let n = 0; n < 5 && game.attempt === 1; n++) {
    global.turntimer = 999;
    game.body.damageturn = 0; global.hp = 40; world.run(game.body, "Other_12"); step(game);
    for (let f = 0; f < 12 && game.attempt === 1; f++) { for (const b of world.all(ids.obj_sansbullet_parent)) b.destroyed = true; step(game); }
  }
  expect(game.attempt).toBe(2);
  expect(game.hits).toBe(0);
  return { game, start };
}
test("Normal: the hit limit can restart just the turn, with everything as it was; dying still starts over", () => {
  const defaults = { ...settings };
  Object.assign(settings, { normalLimited: true, normalHits: 2, normalRetriesTurn: true });
  const { game, start } = hitInSecondTurn("normal");
  untilAttack(game);
  expect({ hp: global.hp, km: global.km, name: game.attack!.name }).toEqual(start);
  expect(start.hp).toBeLessThan(60);
  expect(start.km).toBeGreaterThan(0);
  expect(global.item[0]).toBe(0);
  const dead = hitInSecondTurn("normal", true).game;
  expect(dead.sans.con).toBeLessThan(3);
  expect(global.item[0]).toBe(11);
  settings.normalRetriesTurn = false;
  expect(hitInSecondTurn("normal").game.sans.con).toBeLessThan(3);
  Object.assign(settings, defaults);
}, 60000);

test("Practice: a restart heals fully, or gives back the HP and KR the attack began with", () => {
  const defaults = { ...settings };
  settings.practiceHeals = true;
  const full = hitInSecondTurn("practice");
  untilAttack(full.game);
  expect([full.start.hp, full.start.km, global.hp, global.km]).toEqual([92, 0, 92, 0]);
  settings.practiceHeals = false;
  const { game, start } = hitInSecondTurn("practice");
  untilAttack(game);
  expect({ hp: global.hp, km: global.km, name: game.attack!.name }).toEqual(start);
  expect(start.hp).toBeLessThan(60);
  Object.assign(settings, defaults);
}, 60000);
