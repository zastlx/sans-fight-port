import { type AssetBundle, installAssets, loadImages } from "./engine/assets";
import { loadAudio, setAudioSuspended, stopAllSounds, unlockAudio } from "./engine/audio";
import { paint, setCanvas } from "./engine/graphics";
import { attachInput, control_check_pressed, controlUpdate, ESCAPE, gamepadConnected, keyPressed, sampleInput } from "./engine/input";
import { anythingMoves } from "./engine/motion";
import { Game } from "./game";
import { Menu } from "./menu";
import { promptElements, promptStyle } from "./prompts";
import { drawResult } from "./result";
import { loadSettings, settings } from "./settings";

declare global { interface Window { SANS_ASSETS?: AssetBundle } }

/** Undertale runs at 30 frames per second, and every rule in the fight counts frames. */
const FRAME = 1000 / 30;

const hud = document.getElementById("hud")!;
const menu = new Menu();
let game: Game | null = null;
let hudText: string | null = null;

function showHud(): void {
  if (!game) {
    if (hudText !== "") hud.textContent = hudText = "";
    return;
  }
  const parts = [{ normal: "Normal", practice: "Practice", single: "Single Attack" }[game.mode]];
  if (game.mode !== "normal" && game.attack) parts.push(game.attack.name);
  if (game.hitLimit !== null) parts.push(`Hits ${game.hits}/${game.hitLimit}`);
  else if (game.mode !== "normal") parts.push(`Hits ${game.hits}`);
  parts.push(`Attempt ${game.attempt}`, "");
  const status = parts.join("   "), skip = game.dialogue() !== null, key = [status, skip, promptStyle()].join();
  if (key === hudText) return;
  hudText = key;
  hud.replaceChildren(status, ...promptElements("menu", "menu"), ...(skip ? ["   ", ...promptElements("skip", "skip dialogue")] : []));
}

function tick(): void {
  sampleInput();
  if (gamepadConnected()) unlockAudio();
  if (!game) {
    controlUpdate();
    const pick = menu.tick();
    if (pick) game = new Game(pick.mode, pick.attack);
  } else if (keyPressed(ESCAPE)) {
    leave();
  } else {
    game.tick();
    drawResult(game.result);
    if (game.finished) leave();
    else if (control_check_pressed(2)) game.restart();
  }
  showHud();
}
function leave(): void {
  stopAllSounds();
  game = null;
}

function run(): void {
  let last = performance.now(), owed = 0, refresh = 1000 / 60, still = false;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const passed = now - last;
    owed = Math.min(owed + passed, FRAME * 3);
    last = now;
    if (passed > 2 && passed < 50) refresh += (passed - refresh) * 0.1;
    // The 1 ms allowance keeps a 60 Hz display on a steady two refreshes per frame.
    let ticked = false;
    while (owed >= FRAME - 1) { owed -= FRAME; tick(); ticked = true; }
    if (ticked) still = false;
    if (still) return;
    // Aim for where things are when the next refresh would come, so the last picture before a tick is that tick's own.
    const t = settings.smooth && anythingMoves() ? Math.min(1, Math.max(0, (owed + refresh) / FRAME)) : 1;
    paint(t > 0.97 ? 1 : t);
    still = t > 0.97;
  };
  requestAnimationFrame(loop);
}

async function boot(): Promise<void> {
  if (!window.SANS_ASSETS) throw new Error("assets.js is missing. Keep it in the same folder as index.html.");
  installAssets(window.SANS_ASSETS);
  window.SANS_ASSETS = undefined;
  loadSettings();
  await loadImages();
  setCanvas(document.getElementById("game") as HTMLCanvasElement);
  attachInput(window, unlockAudio);
  document.addEventListener("visibilitychange", () => setAudioSuspended(document.hidden));
  run();
  await loadAudio();
}
boot().catch((e: Error) => { hud.textContent = `Could not start: ${e.message}`; console.error(e); });
