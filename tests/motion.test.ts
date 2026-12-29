import { expect, test } from "bun:test";
import { anythingMoves, beginRecording, forgetMotion, paintRecording, record, setDrawer } from "../src/engine/motion";

const bone = {}, soul = {};
let shown: number[][] = [];
const draw = (who: object | null, at: number[], limit?: number, angle = -1) => { setDrawer(who, limit); record("x", at, (n) => shown.push(n), angle); };
const at = (t: number) => { shown = []; paintRecording(t); return shown; };

test("shows positions between two ticks, and the exact ones at the end", () => {
  beginRecording(); draw(bone, [0, 10]); draw(bone, [5, 5]);
  beginRecording(); draw(bone, [6, 10]); draw(bone, [5, 9]);
  expect(at(0.5)).toEqual([[3, 10], [5, 7]]);
  expect(at(1)).toEqual([[6, 10], [5, 9]]);
  expect(anythingMoves()).toBe(true);
});
test("does not slide jumps, new things, things nobody owns, or across a restart", () => {
  beginRecording(); draw(bone, [0]); draw(null, [0]); draw(soul, [0], 45);
  beginRecording(); draw(bone, [500]); draw(null, [4]); draw(soul, [60], 45); draw({}, [8]);
  expect(at(0.5)).toEqual([[500], [4], [60], [8]]);
  beginRecording(); draw(bone, [0]);
  forgetMotion();
  beginRecording(); draw(bone, [10]);
  expect(at(0.5)).toEqual([[10]]);
});
test("turns the short way round", () => {
  beginRecording(); draw(bone, [350], undefined, 0);
  beginRecording(); draw(bone, [10], undefined, 0);
  expect(at(0.5)).toEqual([[0]]);
});
