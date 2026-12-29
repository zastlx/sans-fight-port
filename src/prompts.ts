// Shows which button does what, for the keyboard or controller being used.
import { iconSheet } from "./engine/assets";
import { draw_image, draw_rectangle, draw_set_color, draw_text, string_width } from "./engine/graphics";
import { aConfirms, activeDevice, lastPad, type PadKind } from "./engine/input";
import { settings } from "./settings";

export type Action = "move" | "confirm" | "cancel" | "skip" | "restart" | "menu";
type ButtonAction = Exclude<Action, "move">;
const ACTIONS: ButtonAction[] = ["confirm", "cancel", "skip", "restart", "menu"];
const KEYS: Record<Action, string[]> = { move: ["Arrows", "WASD"], confirm: ["Z"], cancel: ["X"], skip: ["V"], restart: ["C"], menu: ["Esc"] };

type Box = [x: number, y: number, w: number, h: number];
const at = (y: number, ...xs: number[]) => xs.map((x): Box => [x, y, 12, 12]);
const OPTIONS: Box = [1, 57, 18, 14];
/** Places on icons.png, in the order of ACTIONS. Buttons go by position: bottom, right, left, top. */
const ICONS: Record<PadKind, Box[]> = {
  xbox: [...at(347, 1, 14, 27, 40), ...at(362, 1)],
  ps4: [...at(13, 14, 1, 27, 40), OPTIONS],
  ps5: [...at(144, 14, 1, 27, 40), OPTIONS],
  switch: [...at(212, 14, 1, 40, 27), ...at(227, 1)],
};
const WHITE = 0xffffff, GREY = 0xa0a0a0, ICON = 24;

export const shownPad = (): PadKind => (settings.icons === "auto" ? lastPad() : settings.icons);
function boxOf(pad: PadKind, a: ButtonAction): Box {
  if (aConfirms(pad)) a = a === "confirm" ? "cancel" : a === "cancel" ? "confirm" : a;
  return ICONS[pad][ACTIONS.indexOf(a)];
}

const capWidth = (key: string) => string_width(key) + 12;
function drawKey(x: number, y: number, key: string): void {
  draw_set_color(WHITE);
  draw_rectangle(x, y + 1, x + capWidth(key) - 1, y + 22, true);
  draw_text(x + 6, y + 4, key);
}
function drawDpad(x: number, y: number): void {
  const plus = (inset: number, c: number) => {
    draw_set_color(c);
    draw_rectangle(x + 7 + inset, y + inset, x + 16 - inset, y + 23 - inset, false);
    draw_rectangle(x + inset, y + 7 + inset, x + 23 - inset, y + 16 - inset, false);
  };
  plus(0, WHITE); plus(2, 0);
}
function drawIcon(pad: PadKind, a: ButtonAction, x: number, y: number): void {
  const [sx, sy, w, h] = boxOf(pad, a);
  draw_image(iconSheet, sx, sy, w, h, x, y + 12 - h, 2);
}
const iconWidth = (a: Action): number =>
  activeDevice() === "keyboard" ? KEYS[a].reduce((n, k) => n + capWidth(k) + 4, -4) : a === "move" ? ICON : boxOf(shownPad(), a)[2] * 2;

/** One centred row of buttons and what they do. */
export function drawPrompts(y: number, row: [Action, string][]): void {
  const widths = row.map(([a, label]) => iconWidth(a) + 8 + string_width(label));
  let x = Math.round(320 - (widths.reduce((n, w) => n + w, 0) + 24 * (row.length - 1)) / 2);
  row.forEach(([a, label], i) => {
    if (activeDevice() === "keyboard") { let kx = x; for (const k of KEYS[a]) { drawKey(kx, y, k); kx += capWidth(k) + 4; } }
    else if (a === "move") drawDpad(x, y);
    else drawIcon(shownPad(), a, x, y);
    draw_set_color(GREY);
    draw_text(x + iconWidth(a) + 8, y + 4, label);
    x += widths[i] + 24;
  });
}
/** Every button of the chosen controller, for the settings page. */
export function drawIconPreview(y: number): void {
  const pad = shownPad(), widths = ACTIONS.map((a) => boxOf(pad, a)[2] * 2);
  let x = Math.round(320 - (widths.reduce((n, w) => n + w, 0) + 12 * (ACTIONS.length - 1)) / 2);
  ACTIONS.forEach((a, i) => { drawIcon(pad, a, x, y); x += widths[i] + 12; });
}

const urls = new Map<string, string>();
/** The same prompt for the line under the game. */
export function promptElements(a: ButtonAction, label: string): (Node | string)[] {
  if (activeDevice() === "keyboard") return [`${KEYS[a][0]}: ${label}`];
  const pad = shownPad(), key = pad + a, img = new Image();
  if (!urls.has(key)) {
    const [sx, sy, w, h] = boxOf(pad, a), c = document.createElement("canvas");
    c.width = w; c.height = h;
    c.getContext("2d")!.drawImage(iconSheet!, sx, sy, w, h, 0, 0, w, h);
    urls.set(key, c.toDataURL());
  }
  img.src = urls.get(key)!;
  img.alt = a;
  return [img, ` ${label}`];
}
/** Changes whenever the prompts would look different. */
export const promptStyle = (): string => (activeDevice() === "keyboard" ? "keyboard" : shownPad());
