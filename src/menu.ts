import { ATTACKS, type Attack } from "./attacks";
import { text } from "./engine/assets";
import { snd_play } from "./engine/audio";
import { beginFrame, draw_rectangle, draw_set_alpha, draw_set_color, draw_set_font, draw_sprite, draw_text_transformed, string_width, view } from "./engine/graphics";
import { control_check_pressed, DOWN, ESCAPE, keyPressed, LEFT, RIGHT, UP } from "./engine/input";
import * as ids from "./generated/ids";
import { loadout } from "./loadout";
import { drawIconPreview, drawPrompts } from "./prompts";
import { hitLimitOf, ICON_CHOICES, MAX_HIT_LIMIT, type Mode, setSetting, settings } from "./settings";

const WHITE = 0xffffff, YELLOW = 0x00ffff;
/** What restarts a mode, as the end of a sentence. */
function restartsOn(mode: Mode): string {
  const n = hitLimitOf(mode);
  return n === null ? "dying" : n ? `dying or taking more than ${n} hit${n === 1 ? "" : "s"}` : "any hit";
}
const MODES: { label: string; mode: Mode | "settings"; about: () => string }[] = [
  { label: "Normal", mode: "normal", about: () => hitLimitOf("normal") !== null && settings.normalRetriesTurn
    ? `The whole fight. Hit ${settings.normalHits + 1} repeats the turn, dying starts over.` : `The whole fight. Starts over on ${restartsOn("normal")}.` },
  { label: "Practice", mode: "practice", about: () => `The whole fight. Repeats the attack on ${restartsOn("practice")}.` },
  { label: "Single Attack", mode: "single", about: () => "One attack, over and over." },
  { label: "Settings", mode: "settings", about: () => "Weapon and items, music, frame rate, and buttons." },
];
/** What an item heals with the chosen weapon. */
const heal = (hp: number) => hp + (settings.notebook ? 0 : 4);
type Row = { label: string; value: () => string; about: () => string; change: (step: number) => void };
type Flag = { [K in keyof typeof settings]: (typeof settings)[K] extends boolean ? K : never }[keyof typeof settings];
const flag = (key: Flag, label: string, off: string, on: string, about: (on: boolean) => string): Row => ({
  label, value: () => (settings[key] ? on : off), about: () => about(settings[key]), change: () => setSetting(key, !settings[key]),
});
const ICON_NAMES = { auto: "Automatic", xbox: "Xbox", ps4: "PlayStation 4", ps5: "PlayStation 5", switch: "Switch" };
const SETTINGS: Row[] = [
  flag("notebook", "Weapon", "Burnt Pan", "Torn Notebook",
    (on) => on ? "More free frames and slower KR, on top of the glasses." : "Healing items heal 4 more HP."),
  flag("seaTea", "Item swap 1", "Legendary Hero", "Sea Tea",
    (on) => on ? `Heals ${heal(10)} HP and makes your soul faster.` : `Heals ${heal(40)} HP.`),
  flag("snowman", "Item swap 2", "Legendary Hero", "Snowman Piece", (on) => `Heals ${heal(on ? 45 : 40)} HP.`),
  flag("earlyMusic", "Megalovania", "After the opening attack", "From the start",
    (on) => on ? "Starts the moment the opening attack does." : "As in the original."),
  flag("smooth", "Frame rate", "30 FPS", "60 FPS",
    (on) => on ? "Smoother movement. The fight itself still runs at 30." : "As in the original."),
  { label: "Button icons", value: () => ICON_NAMES[settings.icons], about: () => "",
    change: (step) => setSetting("icons", ICON_CHOICES[(ICON_CHOICES.indexOf(settings.icons) + step + ICON_CHOICES.length) % ICON_CHOICES.length]) },
  flag("switchBConfirms", "Switch buttons", "A confirms", "B confirms",
    (on) => `On Switch controllers, ${on ? "B confirms and A skips text" : "A confirms and B skips text"}.`),
];
/** What is asked after choosing a mode. The last row goes on. */
function setupRows(mode: Mode): Row[] {
  const hits = `${mode}Hits` as const, limited = settings[`${mode}Limited`], rows = [
    flag(`${mode}Limited`, "Hit limit", "Off", "On", (on) => on ? "Restarts when you are hit too often." : "Restarts only when you die."),
  ];
  if (limited) rows.push({ label: "Hits allowed", value: () => String(settings[hits]),
    about: () => (settings[hits] ? `Hit ${settings[hits] + 1} restarts.` : "Any hit restarts.")
      + (mode !== "normal" ? " Counted per attack." : settings.normalRetriesTurn ? " Counted per turn." : " Counted over the whole fight."),
    change: (step) => setSetting(hits, (settings[hits] + step + MAX_HIT_LIMIT + 1) % (MAX_HIT_LIMIT + 1)) });
  if (limited && mode === "normal") rows.push(flag("normalRetriesTurn", "At the limit", "Restart the fight", "Restart the turn",
    (on) => on ? "HP, KR and items go back to how the turn began. Dying still starts over." : "Back to the very beginning, as when you die."));
  if (mode === "practice") rows.push(flag("practiceHeals", "HP and KR", "Put back as they were", "Full heal",
    (on) => on ? "Full HP and no KR after every attack and restart." : "A restart gives back what you had when the attack began."));
  rows.push({ label: mode === "single" ? "Choose an attack" : "Start", value: () => "", about: () => "", change: () => {} });
  return rows;
}
const ROWS = Math.ceil(ATTACKS.length / 2);

function write(x: number, y: number, text: string, scale: number, colour: number): void {
  draw_set_color(colour);
  draw_text_transformed(x, y, text, scale, scale, 0);
}
const centred = (y: number, text: string, scale: number, colour: number) => write(Math.round(320 - (string_width(text) * scale) / 2), y, text, scale, colour);

export class Menu {
  private choice = 0;
  private attack = 0;
  private listing = false;
  private row = 0;
  private inSettings = false;
  /** The mode being set up, and the row the soul is on. */
  private setup: Mode | null = null;
  private setupRow = 0;

  /** Returns the mode to play once the player has picked one. */
  tick(): { mode: Mode; attack?: Attack } | null {
    const picked = this.listing ? this.updateList() : this.setup ? this.updateSetup(this.setup) : this.inSettings ? this.updateSettings() : this.updateModes();
    this.draw();
    return picked;
  }

  private updateModes(): null {
    const step = +keyPressed(DOWN) - +keyPressed(UP);
    if (step) { this.choice = (this.choice + step + MODES.length) % MODES.length; snd_play(ids.snd_squeak); }
    if (!control_check_pressed(0)) return null;
    snd_play(ids.snd_select);
    const { mode } = MODES[this.choice];
    if (mode === "settings") this.inSettings = true;
    else { this.setup = mode; this.setupRow = setupRows(mode).length - 1; }
    return null;
  }

  private updateSetup(mode: Mode): { mode: Mode } | null {
    const rows = setupRows(mode), step = +keyPressed(DOWN) - +keyPressed(UP), confirm = control_check_pressed(0);
    if (step) { this.setupRow = (this.setupRow + step + rows.length) % rows.length; snd_play(ids.snd_squeak); }
    if (control_check_pressed(1) || keyPressed(ESCAPE)) { this.setup = null; snd_play(ids.snd_squeak); return null; }
    if (this.setupRow < rows.length - 1) {
      if (confirm || keyPressed(LEFT) || keyPressed(RIGHT)) { rows[this.setupRow].change(keyPressed(LEFT) ? -1 : 1); snd_play(ids.snd_select); }
      return null;
    }
    if (!confirm) return null;
    snd_play(ids.snd_select);
    if (mode === "single") { this.listing = true; return null; }
    this.setup = null;
    return { mode };
  }

  private updateSettings(): null {
    const step = +keyPressed(DOWN) - +keyPressed(UP);
    if (step) { this.row = (this.row + step + SETTINGS.length) % SETTINGS.length; snd_play(ids.snd_squeak); }
    if (control_check_pressed(1) || keyPressed(ESCAPE)) { this.inSettings = false; snd_play(ids.snd_squeak); }
    else if (control_check_pressed(0) || keyPressed(LEFT) || keyPressed(RIGHT)) { SETTINGS[this.row].change(keyPressed(LEFT) ? -1 : 1); snd_play(ids.snd_select); }
    return null;
  }

  private updateList(): { mode: Mode; attack: Attack } | null {
    const old = this.attack, n = ATTACKS.length;
    this.attack = (this.attack + +keyPressed(DOWN) - +keyPressed(UP) + n) % n;
    if (keyPressed(LEFT) || keyPressed(RIGHT)) this.attack = this.attack < ROWS ? Math.min(this.attack + ROWS, n - 1) : this.attack - ROWS;
    if (this.attack !== old) snd_play(ids.snd_squeak);
    if (control_check_pressed(1) || keyPressed(ESCAPE)) { this.listing = false; snd_play(ids.snd_squeak); return null; }
    if (!control_check_pressed(0)) return null;
    snd_play(ids.snd_select);
    return { mode: "single", attack: ATTACKS[this.attack] };
  }

  private draw(): void {
    view.xview[0] = view.yview[0] = 0;
    beginFrame();
    draw_set_alpha(1);
    draw_set_font(ids.fnt_maintext);
    if (this.listing) {
      centred(24, "Single Attack", 2, WHITE);
      ATTACKS.forEach((a, i) => {
        const x = i < ROWS ? 70 : 350, y = 80 + (i % ROWS) * 29, on = i === this.attack;
        if (on) draw_sprite(ids.spr_heart, 0, x - 28, y + 1);
        write(x, y, a.name, 1, on ? YELLOW : WHITE);
      });
      drawPrompts(436, [["confirm", "Start"], ["cancel", "Back"]]);
      return;
    }
    if (this.setup) { this.drawSetup(this.setup); return; }
    if (this.inSettings) { this.drawSettings(); return; }
    centred(50, "Select your bad time", 2, WHITE);
    draw_set_color(WHITE);
    for (let i = 0; i < 5; i++) draw_rectangle(150 + i, 120 + i, 490 - i, 346 - i, true);
    MODES.forEach((m, i) => {
      const y = 148 + i * 46, on = i === this.choice;
      if (on) draw_sprite(ids.spr_heart, 0, 186, y + 8);
      write(222, y, m.label, 2, on ? YELLOW : WHITE);
    });
    centred(366, MODES[this.choice].about(), 1, WHITE);
    drawPrompts(394, [["move", "Move"], ["confirm", "Confirm"], ["cancel", "Skip text"]]);
    drawPrompts(428, [["skip", "Skip dialogue"], ["restart", "Restart"], ["menu", "This menu"]]);
  }

  private drawSetup(mode: Mode): void {
    const rows = setupRows(mode), last = rows.length - 1;
    centred(50, MODES.find((m) => m.mode === mode)!.label, 2, WHITE);
    draw_set_color(WHITE);
    for (let i = 0; i < 5; i++) draw_rectangle(80 + i, 120 + i, 560 - i, 346 - i, true);
    rows.forEach((r, i) => {
      const y = i === last ? 304 : 146 + i * 34, on = i === this.setupRow, x = i === last ? Math.round(320 - string_width(r.label) / 2) : 140;
      if (on) draw_sprite(ids.spr_heart, 0, x - 28, y + 1);
      write(x, y, r.label, 1, on ? YELLOW : WHITE);
      if (i < last) write(290, y, `< ${r.value()} >`, 1, on ? YELLOW : WHITE);
    });
    centred(366, rows[this.setupRow].about(), 1, WHITE);
    drawPrompts(410, [["move", "Move"], ["confirm", this.setupRow === last ? (mode === "single" ? "Choose" : "Start") : "Change"], ["cancel", "Back"]]);
  }

  private drawSettings(): void {
    centred(12, "Settings", 2, WHITE);
    SETTINGS.forEach((s, i) => {
      const y = 60 + i * 19, on = i === this.row;
      if (on) draw_sprite(ids.spr_heart, 0, 72, y + 1);
      write(100, y, s.label, 1, on ? YELLOW : WHITE);
      write(260, y, `< ${s.value()} >`, 1, on ? YELLOW : WHITE);
    });
    if (SETTINGS[this.row].label === "Button icons") drawIconPreview(216);
    else centred(221, SETTINGS[this.row].about(), 1, WHITE);
    draw_set_color(WHITE);
    for (let i = 0; i < 5; i++) draw_rectangle(80 + i, 246 + i, 560 - i, 424 - i, true);
    const { weapon, armor, item } = loadout(), name = (id: number) => text[`item_name_${id}`];
    write(110, 262, `Weapon: ${name(weapon)}`, 1, WHITE);
    write(110, 284, `Armor: ${name(armor)}`, 1, WHITE);
    item.forEach((id, i) => write(i < 4 ? 110 : 340, 318 + (i % 4) * 22, name(id), 1, WHITE));
    drawPrompts(436, [["confirm", "Change"], ["cancel", "Back"]]);
  }
}
