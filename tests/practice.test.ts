import { expect, test } from "bun:test";
import { settings } from "../src/settings";
import { seed } from "./harness";
import { ORDER, play } from "./player";

test("Practice: restarting any attack brings back that attack, and the fight carries on", () => {
  settings.notebook = true;
  seed(6);
  let last = "";
  const order = play("practice", (game, name) => { if (name !== last) { last = name; game.restart(); } });
  expect(order.filter((n, i) => n !== order[i - 1])).toEqual(ORDER);
}, 60000);
