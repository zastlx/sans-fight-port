import { expect, test } from "bun:test";
import { ATTACKS } from "../src/attacks";
import { global } from "../src/engine/gml";
import { Game } from "../src/game";
import { seed, step, unset } from "./harness";

for (const attack of ATTACKS) {
  test(`${attack.name} runs to its end, then starts again`, () => {
    for (const s of [1, 2]) {
      seed(s);
      const game = new Game("single", attack);
      let began = -1, ended = -1;
      for (let f = 0; f < 4000 && ended < 0; f++) {
        global.hp = global.maxhp; global.km = 0;
        step(game);
        if (began < 0 && game.attacking) began = f;
        else if (began >= 0 && !game.attacking) ended = f;
      }
      expect(began).toBeGreaterThanOrEqual(0);
      expect(ended).toBeGreaterThan(began + 60);
      if (s === 1) console.log(`${attack.name}: lead-in ${began} frames, attack ${ended - began}`);
      expect(game.attempt).toBe(2);
      expect(game.result).toBe("SUCCESS");
      expect(game.sans.hit_try).toBe(attack.hits);
      for (let f = 0; f < 60 && !game.attacking; f++) step(game);
      expect(game.attacking).toBe(true);
    }
    expect([...unset]).toEqual([]);
  }, 60000);
}
