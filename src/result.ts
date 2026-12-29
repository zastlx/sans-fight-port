// SUCCESS or FAIL in the top left corner after an attack, as in Jcw87's Bad Time Simulator.
import { damageFont } from "./engine/assets";
import { draw_image, view } from "./engine/graphics";

export type Result = "SUCCESS" | "FAIL";
const COLOUR: Record<Result, string> = { SUCCESS: "#0f0", FAIL: "#f00" };
/** The font sheet has 16 cells a row, starting at the space character. */
const CELL_W = 33, CELL_H = 32;
const widthOf = (ch: string) => (ch === "I" ? 25 : CELL_W);

const words = new Map<Result, HTMLCanvasElement>();
function render(word: Result): HTMLCanvasElement {
  const plain = document.createElement("canvas"), g = plain.getContext("2d")!;
  plain.width = [...word].reduce((n, ch) => n + widthOf(ch), 0);
  plain.height = CELL_H;
  let x = 0;
  for (const ch of word) {
    const i = ch.charCodeAt(0) - 32, w = widthOf(ch);
    g.drawImage(damageFont!, (i % 16) * CELL_W, Math.floor(i / 16) * CELL_H, w, CELL_H, x, 0, w, CELL_H);
    x += w;
  }
  // Multiplying by the colour keeps the letters' black outline; the plain word then cuts out the shape again.
  const c = document.createElement("canvas"), t = c.getContext("2d")!;
  c.width = plain.width; c.height = plain.height;
  t.drawImage(plain, 0, 0);
  t.globalCompositeOperation = "multiply";
  t.fillStyle = COLOUR[word];
  t.fillRect(0, 0, c.width, c.height);
  t.globalCompositeOperation = "destination-in";
  t.drawImage(plain, 0, 0);
  return c;
}

export function drawResult(word: Result | null): void {
  if (!word) return;
  if (!words.has(word)) words.set(word, render(word));
  const c = words.get(word)!;
  draw_image(c, 0, 0, c.width, c.height, 16 + Math.round(view.xview[0]), 16 + Math.round(view.yview[0]), 1);
}
