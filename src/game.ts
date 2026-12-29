// The three ways to play. The fight itself is the ported code in src/fight; this only decides where it starts
// and when it starts again.
import { ATTACKS, attackName, type Attack, PHASE1_REPEATS, PHASE2_REPEATS } from "./attacks";
import { room } from "./engine/assets";
import { caster_loop, caster_resume, caster_set_volume, caster_stop, global, instance_create, instance_destroy, setAll, setWorld, snd_isplaying, stopAllSounds,
  view, withEach, world } from "./engine/gml";
import { draw_set_alpha } from "./engine/graphics";
import { chosen, clearForcedChoices, forceChoice } from "./engine/maths";
import { control_clear, keyPressed, SKIP, CLR_P } from "./engine/input";
import { forgetMotion } from "./engine/motion";
import { eventsOf, registerObjects, World } from "./engine/world";
import { caster_load, resetGlobals, timeEvents } from "./fight/host";
import { objectEvents } from "./fight/objects";
import * as ids from "./generated/ids";
import type { Result } from "./result";
import { hitLimitOf, type Mode, settings } from "./settings";

export type { Mode };

/** Overlapping bones hurt on every frame. Damage counts as a new hit after this many frames without any. */
const HIT_GAP = 10;
/**
 * The cursor stays on the last button used, so a confirm pressed just as a round ends would open that menu again
 * at once. Confirm is ignored for this many frames after the menu comes back. (The original has no such pause.)
 */
const MENU_PAUSE = 12;
/** How long SUCCESS or FAIL stays up: one second. */
const RESULT_FRAMES = 30;
/** The soul is never thrown faster than this. Further, or in the menus, it has jumped. */
const SOUL_LIMIT = 45;
const INTRO = ATTACKS[0], FINAL = ATTACKS[ATTACKS.length - 1];
const B_CHOICES = [0, 1, 2, 3], C_CHOICES = [3, 1, 2];

/** What the player has when an attack begins. */
interface Belongings { items: number[]; at: number; sp: number; hp: number; km: number; cursor: number[]; sweat: number }
interface Checkpoint { attack: Attack; had?: Belongings; b?: number; c?: number }

export class Game {
  attack: Attack | null = null;
  /** True from the moment the attack begins until it is over. */
  attacking = false;
  /** Hits taken in this attack, or in the whole fight if that is what too many of them restart. */
  hits = 0;
  attempt = 1;
  finished = false;
  private frame = 0;
  private menuPause = 0;
  private lastResult: Result | null = null;
  private resultUntil = 0;
  private lastDamage = -HIT_GAP - 1;
  /** Where a restart goes back to; null is the beginning of the fight. */
  private checkpoint: Checkpoint | null = null;
  /** HP and KR to give back when the attack being retried begins. */
  private owed: { hp: number; km: number } | null = null;
  private musicOn = false;
  private before = { turns: 0, part: 0, nx: 0 };

  constructor(readonly mode: Mode, single?: Attack) {
    registerObjects([...objectEvents, [ids.obj_time, timeEvents]]);
    const hurt = eventsOf(ids.obj_sansb_body).Other_12;
    eventsOf(ids.obj_sansb_body).Other_12 = (self, other) => {
      if (self.damageturn === 0) this.damaged();
      hurt(self, other);
    };
    const menuStep = eventsOf(ids.obj_battlecontroller).Step_0;
    eventsOf(ids.obj_battlecontroller).Step_0 = (self, other) => {
      const was = global.mnfight;
      if (this.menuPause > 0) { this.menuPause--; control_clear(0); }
      menuStep(self, other);
      if (was === 3 && global.mnfight === 0) this.menuPause = MENU_PAUSE;
    };
    // The end of the opening attack starts the music. If it is on already, let it play on.
    const bodyDraw = eventsOf(ids.obj_sansb_body).Draw_0;
    eventsOf(ids.obj_sansb_body).Draw_0 = (self, other) => {
      if (self.fac !== 22 || !this.musicOn) { bodyDraw(self, other); return; }
      const song = global.batmusic;
      global.batmusic = -1;
      bodyDraw(self, other);
      caster_stop(-1);
      global.batmusic = song;
    };
    if (single) this.checkpoint = { attack: single };
    this.begin();
  }

  get sans(): any { return world.first(ids.obj_sansb); }
  get body(): any { return world.first(ids.obj_sansb_body); }

  /** How many hits are allowed before a restart, or null if only dying restarts. */
  get hitLimit(): number | null { return hitLimitOf(this.mode); }
  /** Whether hits are counted for each attack, rather than over the whole fight. */
  private get perAttack(): boolean { return this.mode !== "normal" || settings.normalRetriesTurn; }

  /** How the last attack went, for a moment after it ends. Normal is just the fight, so it has none. */
  get result(): Result | null { return this.frame < this.resultUntil ? this.lastResult : null; }
  private show(result: Result): void {
    if (this.mode === "normal") return;
    this.lastResult = result;
    this.resultUntil = this.frame + RESULT_FRAMES;
  }

  /** Restarts whatever this mode restarts: the attack, or the whole fight. */
  restart(): void {
    if (this.mode === "normal") this.checkpoint = null;
    this.retry();
  }
  /** Goes back to the checkpoint. */
  private retry(): void {
    this.attempt++;
    this.begin();
  }

  /** Runs one frame (a thirtieth of a second). */
  tick(): void {
    this.frame++;
    if (keyPressed(SKIP)) this.dialogue()?.();
    if (keyPressed(CLR_P)) {
    	global.hp = global.hp - global.km;
	global.km = 0;
    }
    world.step();
    this.track();
    if (world.nextRoom !== null) { this.finished = true; return; }
    const tooMany = this.hitLimit !== null && this.hits > this.hitLimit;
    if (!world.playerDied && !tooMany) return;
    this.show("FAIL");
    if (this.mode === "normal" && !world.playerDied && settings.normalRetriesTurn) this.retry(); else this.restart();
  }

  /** While Sans is talking, or the game is waiting for text to be read: what moves on to whatever comes next. */
  dialogue(): (() => void) | null {
    const { sans, body } = this;
    if (!sans || !body) return null;
    const hush = () => {
      withEach(ids.OBJ_WRITER, null, (w) => instance_destroy(w));
      global.faceemotion = 0;
      global.flag[20] = 0;
    };
    // The intro: on to the opening attack. From con 6 the screen goes black, and with intro set it is over in a moment.
    if (sans.con >= 1 && sans.con < 12) {
      if (sans.con >= 6 && sans.intro >= 1) return null;
      return () => {
        hush();
        withEach(ids.obj_battlefader, null, (f) => { f.image_alpha = 0; });
        sans.intro = 1;
        global.mnfight = global.myfight = 99;
        global.sp = Math.max(global.sp, 5);
        if (sans.con < 6) { sans.con = 6; sans.alarm[4] = -1; }
        else if (sans.con < 8) sans.alarm[4] = Math.min(sans.alarm[4], 2);
        else { sans.con = 11; sans.alarm[4] = -1; }
      };
    }
    // The ending: Sans stops talking and starts to nod off.
    if (body.lac >= 63 && body.lac <= 75) return () => { hush(); global.faceemotion = 9; body.alarm[5] = -1; body.lac = -1; };
    // After the last swing: he walks away.
    if (body.death_c >= 26 && body.death_c <= 30) return () => { hush(); body.alarm[6] = -1; body.deadtest = 0; body.death_c = 30; };
    if (!world.first(ids.OBJ_WRITER)) return null;
    if (body.death_c === 33 || body.fac === 20) return hush;
    if (body.death_c > 0) return null;
    // Before an attack. alarm[5] still gives the box its usual time to resize.
    if (sans.talked === 1) return () => {
      if (sans.drama === 1) { // offering mercy: his sad music starts partway through the speech
        sans.d_music = caster_load(sans, "music/chokedup.ogg");
        caster_loop(sans.d_music, 0.8, 0.9);
        sans.drama = 2;
      }
      hush();
    };
    // What an item did, or an action. After an action it is the text itself that hands the turn to Sans.
    if (global.myfight === 4) return hush;
    if (global.myfight === 2 && global.heard === 1) return () => { hush(); global.myfight = 0; global.mnfight = 1; };
    return null;
  }

  private begin(): void {
    this.hits = 0;
    this.menuPause = 0;
    this.lastDamage = this.frame - HIT_GAP - 1;
    this.attacking = false;
    this.attack = null;
    this.owed = null;
    this.musicOn = false;
    clearForcedChoices();
    this.enterRoom();
    if (this.checkpoint) this.enterAttack(this.checkpoint);
  }

  /** room_battle as the game opens it: every instance is placed first, then their Create events run. */
  private enterRoom(): void {
    const keepMusic = this.checkpoint && this.checkpoint.attack !== INTRO;
    stopAllSounds(keepMusic ? ids.mus_zz_megalovania : -1);
    setWorld(new World());
    forgetMotion();
    world.motionLimit = (i) => i.object_index !== ids.obj_heart ? undefined : global.mnfight === 0 ? 0 : SOUL_LIMIT;
    resetGlobals();
    view.xview[0] = view.yview[0] = 0;
    draw_set_alpha(1);
    instance_create(0, 0, ids.obj_time);
    const placed = room.map((r) => world.place(r.x, r.y, r.obj));
    for (const i of placed) if (!i.destroyed) world.run(i, "Create_0");
    world.roomStart();
    this.before = { turns: 0, part: 0, nx: 0 };
  }

  /** Puts the fight in the state it is in when Sans is about to use this attack. */
  private enterAttack(c: Checkpoint): void {
    const { sans, body } = this, a = c.attack;
    withEach(ids.OBJ_WRITER, null, (w) => instance_destroy(w));
    withEach(ids.obj_battlefader, null, (f) => { f.image_alpha = 0; });
    stopAllSounds(ids.mus_zz_megalovania);
    sans.alarm[4] = -1;
    global.sp = 5;
    if (c.had) {
      const { items, at, sp, hp, km, cursor } = c.had;
      Object.assign(global, { item: [...items], at, sp, bmenucoord: [...cursor] });
      if (this.mode === "normal" || !settings.practiceHeals) { this.owed = { hp, km }; Object.assign(global, this.owed); }
    }
    if (a.kind === "intro") {
      sans.intro = 1; // the short version, as after dying once
      sans.con = 6;
      return;
    }
    // What the end of the opening attack does (obj_sansb_body, fac 20-22).
    sans.con = 12;
    sans.normalfight = 1;
    body.fac = -1;
    body.bounce = 1;
    body.i = 8;
    global.faceemotion = 0;
    global.flag[20] = 0;
    global.flag[271] = 1;
    setAll(ids.obj_borderparent, "visible", true);
    setAll(ids.obj_heart, "visible", true);

    sans.hit_try = sans.hit_reached = a.hits;
    sans.part = a.part;
    sans.nx = a.nx;
    sans.turns = 0;
    if (a.nx) sans.mercymod = -10000;
    if (a.hits >= 20 && a.hits < 23) body.sweat = a.hits === 22 ? 2 : 1;
    if (c.had) body.sweat = c.had.sweat;
    if (c.b !== undefined) forceChoice(B_CHOICES, c.b);
    if (c.c !== undefined) forceChoice(C_CHOICES, c.c);
    this.before = { turns: 0, part: a.part, nx: a.nx };

    // Sans's turn: the box resizes for 15 frames, then the attack starts.
    // bmenuno is still 1 from choosing FIGHT; at 0 the FIGHT button would hold on to the soul.
    global.bmenuno = 1;
    global.myfight = 0;
    global.mnfight = 1;
    caster_resume(ids.mus_zz_megalovania);
    if (snd_isplaying(ids.mus_zz_megalovania)) caster_set_volume(ids.mus_zz_megalovania, 0.9);
    else caster_loop(ids.mus_zz_megalovania, 0.9, 1);
  }

  private damaged(): void {
    if ((this.attacking || !this.perAttack) && this.frame - this.lastDamage > HIT_GAP) this.hits++;
    this.lastDamage = this.frame;
  }

  /** Notices attacks starting and ending. */
  private track(): void {
    const { sans, body, before } = this;
    if (!sans || !body) return;
    if (!this.attacking) {
      if (body.fac >= 1 && body.fac < 19) {
        if (settings.earlyMusic) { caster_loop(ids.mus_zz_megalovania, 0.9, 1); this.musicOn = true; }
        this.started({ attack: INTRO });
      }
      else if (sans.turns > before.turns && !sans.mercy_death) this.started(this.identify(sans));
    } else if (this.isOver(sans, body)) {
      this.attacking = false;
      this.show("SUCCESS");
      if (this.perAttack) this.hits = 0;
      this.heal();
      if (this.mode === "single") this.restart();
    }
    const now = this.sans;
    if (now) this.before = { turns: now.turns, part: now.part, nx: now.nx };
  }

  private identify(sans: any): Checkpoint | null {
    const hits = sans.hit_try, { part, nx } = this.before;
    if (hits === 23) return { attack: FINAL };
    if (hits === 13) return null; // Sans offers mercy instead of attacking
    if (hits === 14 && !nx) return { attack: { ...ATTACKS.find((a) => a.name === "Blackout")!, part } };
    if (hits >= 14) {
      const pick = part >= 8 ? chosen.get(C_CHOICES.join()) : undefined;
      return { c: pick, attack: { name: attackName(2, pick === undefined ? part : PHASE2_REPEATS[pick]), kind: "turn", hits, part, nx: 1 } };
    }
    const pick = part >= 13 ? chosen.get(B_CHOICES.join()) : undefined;
    return { b: pick, attack: { name: attackName(1, pick === undefined ? part : PHASE1_REPEATS[pick]), kind: "turn", hits, part, nx: 0 } };
  }

  private started(c: Checkpoint | null): void {
    if (!c) return;
    this.attacking = true;
    this.attack = c.attack;
    if (this.perAttack) this.hits = 0;
    if (this.mode === "single") return;
    // KR has kept draining while the box resized.
    if (this.owed) { Object.assign(global, this.owed); this.owed = null; }
    this.heal();
    this.checkpoint = { ...c, had: { items: [...global.item], at: global.at, sp: Math.max(global.sp, 5), hp: global.hp, km: global.km,
      cursor: [...global.bmenucoord], sweat: this.body.sweat } };
  }

  private heal(): void {
    if (this.mode !== "practice" || !settings.practiceHeals) return;
    global.hp = Math.max(global.hp, global.maxhp);
    global.km = 0;
  }

  private isOver(sans: any, body: any): boolean {
    if (this.attack!.kind === "intro") return body.fac >= 19 || body.fac < 0;
    if (this.attack!.kind === "final") return body.lac >= 62;
    return global.mnfight !== 2 || sans.attacked === 0;
  }
}
