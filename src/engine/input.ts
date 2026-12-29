// Keyboard and gamepad, sampled once per game tick and presented as the keys Undertale listens to.
import { settings } from "../settings";

export const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39;
const CONFIRM = 90, CANCEL = 88, MENU = 67;
export const ESCAPE = 27;
/** Not one of Undertale's keys: skips whatever Sans is saying. */
export const SKIP = 86;
export const CLR_P = 70;
const KEYMAP: Record<string, number> = {
  ArrowUp: UP, ArrowDown: DOWN, ArrowLeft: LEFT, ArrowRight: RIGHT,
  KeyW: UP, KeyS: DOWN, KeyA: LEFT, KeyD: RIGHT,
  KeyZ: CONFIRM, Enter: CONFIRM, NumpadEnter: CONFIRM,
  KeyX: CANCEL, ShiftLeft: CANCEL, ShiftRight: CANCEL,
  KeyC: MENU, ControlLeft: MENU, ControlRight: MENU,
  KeyV: SKIP,
  KeyF: CLR_P,
  Escape: ESCAPE,
};
/** The controller's stick must be pushed this far (Undertale's default sensitivity). */
const STICK = 0.15;

const physical = new Set<string>();       // keys held right now
const tapped = new Set<number>();         // pressed since the last tick, even if already released
let down = new Set<number>(), before = new Set<number>();
let padConnected = false;

export type PadKind = "xbox" | "ps4" | "ps5" | "switch";
let device: "keyboard" | "pad" = "keyboard";
let pad: PadKind = "xbox";
/** What the player used last, so the right buttons are shown. */
export const activeDevice = () => device;
export const lastPad = (): PadKind => pad;

/** Browsers put the maker (Sony 054c, Nintendo 057e) and usually the model in a controller's id. */
export function padKind(id: string): PadKind {
  if (/dualsense|ps5|playstation ?5|054c.*(0ce6|0df2)/i.test(id)) return "ps5";
  if (/054c|sony|playstation|dualshock|ps[34]/i.test(id)) return "ps4";
  if (/057e|nintendo|switch|joy-?con/i.test(id)) return "switch";
  return "xbox";
}

const pressedOn = (p: Gamepad, i: number) => p.buttons[i]?.pressed ?? false;
/**
 * Firefox on Linux puts X and Y the right way round only for the xpad and hid-microsoft drivers. With xpadneo (Xbox
 * over Bluetooth) they arrive swapped. That driver gives a wired controller's number, but keeps the wireless name.
 */
const swapsXY = (id: string) => /^045e-(028e|0b00)-xbox/i.test(id);

/**
 * Button numbers for a controller the browser has no standard layout for. The one such layout known here is
 * Linux's Xbox driver: 11 buttons, with the d-pad as two extra axes.
 */
function buttonsOf(p: Gamepad): (i: number) => boolean {
  const on = swapsXY(p.id) ? (i: number) => pressedOn(p, i === 2 ? 3 : i === 3 ? 2 : i) : (i: number) => pressedOn(p, i);
  if (p.mapping === "standard" || p.buttons.length !== 11 || p.axes.length < 8) return on;
  const x = p.axes[6], y = p.axes[7];
  return (i) => i === 8 ? on(6) : i === 9 ? on(7) : i === 12 ? y < -0.5 : i === 13 ? y > 0.5 : i === 14 ? x < -0.5 : i === 15 ? x > 0.5 : on(i);
}

export function attachInput(target: Window, onGesture: () => void): void {
  target.addEventListener("keydown", (e) => {
    const k = KEYMAP[e.code];
    if (k === undefined || e.metaKey || e.altKey) return;
    e.preventDefault();
    onGesture();
    device = "keyboard";
    if (!e.repeat) { physical.add(e.code); tapped.add(k); }
  });
  target.addEventListener("keyup", (e) => { physical.delete(e.code); });
  target.addEventListener("blur", () => physical.clear());
}

/** Switch controllers have A on the right and B at the bottom, the other way round from Xbox. */
export const aConfirms = (kind: PadKind): boolean => kind === "switch" && !settings.switchBConfirms;
/** Per controller: whether confirm is on the right, and whether to wait for it to be let go after that changed. */
const swaps = new Map<number, { right: boolean; wait: boolean }>();
function confirmOnRight(p: Gamepad, held: boolean): { right: boolean; wait: boolean } {
  const right = aConfirms(settings.icons === "auto" ? padKind(p.id) : settings.icons), was = swaps.get(p.index);
  const now = { right, wait: held && was !== undefined && (was.wait || was.right !== right) };
  swaps.set(p.index, now);
  return now;
}

function readPads(into: Set<number>): void {
  padConnected = false;
  for (const p of navigator.getGamepads?.() ?? []) {
    if (!p?.connected) continue;
    padConnected = true;
    const on = buttonsOf(p), x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
    if (p.buttons.some((b) => b.pressed) || Math.hypot(x, y) > 0.5 || on(12) || on(13) || on(14) || on(15)) { device = "pad"; pad = padKind(p.id); }
    const { right, wait } = confirmOnRight(p, on(0) || on(1));
    if (!wait) {
      if (on(right ? 1 : 0)) into.add(CONFIRM);  // A
      if (on(right ? 0 : 1)) into.add(CANCEL);   // B
    }
    if (on(2)) into.add(SKIP);     // X
    if (on(8)) into.add(CLR_P);    // View
    if (on(3)) into.add(MENU);     // Y
    if (on(9)) into.add(ESCAPE); // Menu
    if (on(12) || on(13) || on(14) || on(15)) {
      if (on(12)) into.add(UP);
      if (on(13)) into.add(DOWN);
      if (on(14)) into.add(LEFT);
      if (on(15)) into.add(RIGHT);
      continue;
    }
    // Eight-way stick with the same overlapping sectors as obj_time.
    if (Math.hypot(x, y) < STICK) continue;
    const a = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    if (a < 67.5 || a > 292.5) into.add(RIGHT);
    if (a > 22.5 && a < 157.5) into.add(DOWN);
    if (a > 112.5 && a < 247.5) into.add(LEFT);
    if (a > 202.5 && a < 337.5) into.add(UP);
  }
}

export function sampleInput(): void {
  const next = new Set<number>(tapped);
  for (const code of physical) next.add(KEYMAP[code]);
  readPads(next);
  setKeys(next);
  tapped.clear();
}
/** Advances one tick with exactly these keys held. */
export function setKeys(keys: Iterable<number>): void { before = down; down = new Set(keys); }

export const keyDown = (k: number): boolean => down.has(k);
export const keyPressed = (k: number): boolean => down.has(k) && !before.has(k);
export const gamepadConnected = (): boolean => padConnected;

const state = [0, 0, 0], pressed = [0, 0, 0];
/** Port of control_update: buttons 0, 1, 2 are confirm, cancel, menu. */
export function controlUpdate(): void {
  [CONFIRM, CANCEL, MENU].forEach((k, i) => {
    const now = down.has(k) ? 1 : 0;
    pressed[i] = now && !state[i] ? 1 : 0;
    state[i] = now;
  });
}
export const control_check = (c: number): number => state[c];
export const control_check_pressed = (c: number): number => pressed[c];
export const control_clear = (c: number): void => { pressed[c] = 0; };
export const keyboard_check_direct = (k: number): number => (down.has(k) ? 1 : 0);
export const keyboard_check_pressed = (k: number): number => (keyPressed(k) ? 1 : 0);

