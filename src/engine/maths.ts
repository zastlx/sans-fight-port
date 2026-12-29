// GameMaker: Studio 1.4 number rules.

/** Real numbers closer than this compare as equal in GML. */
export const EPSILON = 1e-5;

/** round() and the hitbox code use banker's rounding: halves go to the even neighbour. */
export function round(v: number): number {
  const f = Math.floor(v), d = v - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

export const clampFloat = (v: number): number => Math.trunc(v * 1000000) / 1000000;

/** Snaps values that are within 0.0001 of a whole number, as the motion code does. */
export function settle(v: number): number {
  const r = round(v);
  return Math.abs(v - r) < 0.0001 ? r : v;
}

// Every random choice in the fight comes through here, so tests can make runs repeatable.
let source: () => number = Math.random;
export const setRandomSource = (f: () => number): void => { source = f; };
export const rand = (): number => source();

/** Repeats an earlier choose() result: used so a restart brings back the same randomly picked attack. */
const forced = new Map<string, any>();
export const chosen = new Map<string, any>();
export function forceChoice(options: any[], value: any): void { forced.set(options.join(), value); }
export function clearForcedChoices(): void { forced.clear(); }
export function choose(...options: any[]): any {
  const key = options.join();
  let v = options[Math.floor(rand() * options.length)];
  if (forced.has(key)) { v = forced.get(key); forced.delete(key); }
  chosen.set(key, v);
  return v;
}
