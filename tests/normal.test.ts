import { expect, test } from "bun:test";
import { seed, unset } from "./harness";
import { ORDER, play } from "./player";

test("Normal: the fight can be won, with every attack in order", () => {
  seed(5);
  expect(play("normal")).toEqual(ORDER);
  expect([...unset]).toEqual([]);
}, 60000);
