// The fight runs at 30 ticks a second and does some of its thinking while drawing, so it cannot simply be drawn more
// often. Instead each tick's drawing is recorded, and the screen can show any moment between the last two recordings.
// Nothing here feeds back into the game.

/** One drawing operation: numbers that may be blended, and how to paint them. */
export interface Op { key: string; at: number[]; paint: (at: number[]) => void; limit: number; angle: number }

/** Anything that moves further than this in a tick has been put somewhere else, not moved. */
const JUMP = 200;

let ops: Op[] = [], before = new Map<string, Op>();
let owner: object | null = null, ownerLimit = JUMP, moving = false;
const names = new WeakMap<object, number>(), used = new Map<string, number>();
let nextName = 1;

export function beginRecording(): void {
  before = new Map(ops.filter((o) => o.key).map((o) => [o.key, o]));
  ops = [];
  used.clear();
  owner = null;
  moving = false;
}
/** Says whose drawing follows. Drawing that belongs to nobody is never blended; a limit of 0 also prevents it. */
export function setDrawer(who: object | null, limit = JUMP): void { owner = who; ownerLimit = limit; }
/** Forgets the last tick, so that nothing slides from one attempt into the next. */
export function forgetMotion(): void { ops = []; before.clear(); }

/** Blends the numbers in `at` with the same operation in the tick before; `angle` is the place of an angle among them. */
export function record(kind: string, at: number[], paint: (at: number[]) => void, angle = -1): void {
  let key = "";
  if (owner && ownerLimit > 0) {
    let name = names.get(owner);
    if (!name) names.set(owner, name = nextName++);
    const base = `${name}|${kind}`, n = used.get(base) ?? 0;
    used.set(base, n + 1);
    key = `${base}|${n}`;
    moving = true;
  }
  ops.push({ key, at, paint, limit: ownerLimit, angle });
}

export function blend(a: Op, b: Op, t: number): number[] {
  if (a.at.length !== b.at.length || a.at.some((v, i) => i !== b.angle && Math.abs(b.at[i] - v) > b.limit)) return b.at;
  return b.at.map((v, i) => {
    let d = v - a.at[i];
    if (i === b.angle) d = ((d % 360) + 540) % 360 - 180; // the short way round
    return v - d * (1 - t);
  });
}
/** Paints the moment t of the way from the tick before last (0) to the last one (1). */
export function paintRecording(t: number): void {
  for (const o of ops) {
    const a = t < 1 && o.key ? before.get(o.key) : undefined;
    o.paint(a ? blend(a, o, t) : o.at);
  }
}
export const anythingMoves = (): boolean => moving;
