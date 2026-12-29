// Translates the fight's original GML into the TypeScript modules in src/fight/.
// Run with: bun run port
// The output is checked in, so this is only needed again if the GML or this tool changes.
import { readdirSync, readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const codeDir = join(root, "code");
const outDir = join(root, "src/fight");
const ids = JSON.parse(readFileSync(join(root, "data/ids.json"), "utf8"));

const OBJECTS = `obj_sansb obj_sansb_body obj_sans_bonebul obj_sansbullet_parent obj_sans_shaker obj_sans_z_battle
obj_sansshadowgen obj_gasterblaster obj_gasterbl_gen obj_bonestab obj_boneloop_v obj_boneplat obj_bonewall obj_3platgen
obj_vplatgen obj_menubone obj_menubone_bottom obj_menubone_maker obj_s_fakefightbt obj_strike_temp obj_emptyborder_s
obj_heart obj_battlecontroller obj_lborder obj_rborder obj_uborder obj_dborder obj_borderparent obj_fightbt obj_talkbt
obj_itembt obj_sparebt obj_btparent obj_battlebg obj_battlefader obj_hpname obj_target obj_targetchoice obj_slice obj_dmgwriter obj_base_writer
OBJ_WRITER OBJ_INSTAWRITER OBJ_NOMSCWRITER obj_blconwideslave obj_foodsound obj_soundcombo obj_unfader
obj_shoetargettest obj_xtarget obj_ztarget obj_fadebar obj_frypan_impact obj_frypan_star obj_notebook_attackanim obj_shaker`.split(/\s+/);

const SCRIPTS = `scr_bwall scr_hplat scr_sbo scr_attack scr_attackcalc scr_blcon scr_blcon_x scr_textskip scr_marker
scr_mercystandard scr_battlemenu_cursor_y scr_itemrewrite scr_itemnameb scr_itemname scr_itemnamelist scr_itemshift
scr_runaway scr_recoitem scr_recover scr_levelup scr_binfowrite scr_draw_name_curs scr_setfont scr_writetext
scr_replace_buttons_pc scr_itemuseb SCR_TEXT SCR_BORDERSETUP SCR_NEWLINE SCR_TEXTTYPE SCR_TEXTSETUP
draw_self_border draw_self_border_true ossafe_fill_rectangle`.split(/\s+/);

// These scripts serve the whole game; only the branches this fight can reach are kept.
const KEEP_CASES: Record<string, number[]> = {
  SCR_TEXT: [0, 3, 7, 9, 10, 11, 14, 1068],
  scr_itemuseb: [11, 16, 36, 41, 43, 61],
};
// Debug hotkeys that shipped in the game (they only work with global.debug set).
const SKIP_FILES = /obj_battlecontroller_(KeyPress_(117|46|49|50|80)|Keyboard_5[67])/;

// Provided by src/fight/host.ts (called with self, like any script).
const HOST_SCRIPTS = new Set(["scr_gettext", "scr_getsprite", "scr_getbuttonsprite", "scr_battlegroup", "scr_monstersetup",
  "scr_monsterdefeat", "scr_gameoverb", "scr_enable_screen_border", "caster_load"]);
// Engine functions that act on the calling instance.
const SELF_FUNCS = new Set(["instance_destroy", "event_user", "collision_rectangle", "collision_line", "action_set_alarm",
  "action_kill_object", "action_move_to"]);
const RENAME: Record<string, string> = { string: "gml_string", real: "gml_real" };
const CONSTS = new Set(["pi", "c_white", "c_black", "c_red", "c_green", "c_lime", "c_yellow", "c_fuchsia", "c_maroon", "c_dkgray",
  "c_ltgray", "c_teal", "c_aqua", "c_gray", "c_blue", "c_navy", "c_orange", "c_purple", "vk_up", "vk_down", "vk_left", "vk_right", "vk_space",
  "os_type", "os_ps4", "os_psvita", "room_width", "room_height", "application_surface", "background_color", "noone"]);
const VIEW = new Set(["view_xview", "view_yview", "view_wview", "view_hview", "view_current"]);

type Tok = { t: "num" | "str" | "id" | "op" | "eof"; v: string };
type Node = any;

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === '"') { // GameMaker 1.4 strings have no escapes: a backslash is a backslash.
      const e = src.indexOf('"', i + 1);
      out.push({ t: "str", v: src.slice(i + 1, e) }); i = e + 1; continue;
    }
    if (c === "#") { // #RRGGBB, stored as BGR like every GameMaker colour
      const h = src.slice(i + 1, i + 7);
      out.push({ t: "num", v: "0x" + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2) }); i += 7; continue;
    }
    let m = /^(\d+\.?\d*|\.\d+)/.exec(src.slice(i, i + 40));
    if (m) { out.push({ t: "num", v: m[0] }); i += m[0].length; continue; }
    m = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 80));
    if (m) { out.push({ t: "id", v: m[0] }); i += m[0].length; continue; }
    m = /^(\+\+|--|&&|\|\||==|!=|<=|>=|\+=|-=|\*=|\/=|[-+*\/%<>=!(){}\[\];,.:?])/.exec(src.slice(i, i + 2));
    if (!m) throw new Error("lex: " + JSON.stringify(src.slice(i, i + 20)));
    out.push({ t: "op", v: m[0] }); i += m[0].length;
  }
  out.push({ t: "eof", v: "" });
  return out;
}

class Parser {
  p = 0;
  constructor(public k: Tok[]) {}
  is(v: string) { const t = this.k[this.p]; return t.t !== "str" && t.v === v; }
  eat(v: string) { if (this.is(v)) { this.p++; return true; } return false; }
  need(v: string) { if (!this.eat(v)) throw new Error(`expected ${v}, got ${this.k.slice(this.p, this.p + 6).map((t) => t.v).join(" ")}`); }
  program(): Node[] { const b = []; while (this.k[this.p].t !== "eof") b.push(this.stmt()); return b.filter(Boolean); }
  block(): Node[] {
    if (this.eat("{")) { const b = []; while (!this.eat("}")) b.push(this.stmt()); return b.filter(Boolean); }
    const s = this.stmt(); return s ? [s] : [];
  }
  stmt(): Node {
    if (this.eat(";")) return null;
    if (this.is("{")) return { k: "block", b: this.block() };
    if (this.eat("if")) {
      const c = this.expr(), a = this.block(); this.eat(";");
      return { k: "if", c, a, e: this.eat("else") ? this.block() : null };
    }
    if (this.eat("while")) return { k: "while", c: this.expr(), b: this.block() };
    if (this.eat("repeat")) return { k: "repeat", c: this.expr(), b: this.block() };
    if (this.eat("with")) return { k: "with", c: this.expr(), b: this.block() };
    if (this.eat("for")) {
      this.need("("); const i = this.simple(); this.need(";"); const c = this.expr(); this.need(";");
      const s = this.simple(); this.need(")"); return { k: "for", i, c, s, b: this.block() };
    }
    if (this.eat("switch")) {
      const c = this.expr(); this.need("{"); const cases: Node[] = [];
      while (!this.eat("}")) {
        const v = this.eat("default") ? null : (this.need("case"), this.expr()); this.need(":");
        const b = []; while (!this.is("case") && !this.is("default") && !this.is("}")) b.push(this.stmt());
        cases.push({ v, b: b.filter(Boolean) });
      }
      return { k: "switch", c, cases };
    }
    for (const w of ["exit", "break", "continue"]) if (this.eat(w)) { this.eat(";"); return { k: w }; }
    if (this.eat("return")) { const v = this.expr(); this.eat(";"); return { k: "return", v }; }
    const s = this.simple(); this.eat(";"); return s;
  }
  simple(): Node {
    if (this.eat("var")) {
      const d: Node[] = [];
      do { const n = this.k[this.p++].v; d.push({ n, v: this.eat("=") ? this.expr() : null }); } while (this.eat(","));
      return { k: "var", d };
    }
    const l = this.unary();
    for (const o of ["=", "+=", "-=", "*=", "/="]) if (this.eat(o)) return { k: "assign", o, l, r: this.expr() };
    for (const o of ["++", "--"]) if (this.eat(o)) return { k: "assign", o: o[0] + "=", l, r: { k: "num", v: "1" } };
    return { k: "expr", e: l };
  }
  static prec: Record<string, number> = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 3, ">": 3, "<=": 3, ">=": 3, "+": 4, "-": 4, "*": 5, "/": 5, "%": 5 };
  expr(min = 1): Node {
    let l = this.unary();
    for (;;) {
      const t = this.k[this.p], q = t.t === "op" ? Parser.prec[t.v] : 0;
      if (!q || q < min) return l;
      this.p++; l = { k: "bin", o: t.v, l, r: this.expr(q + 1) };
    }
  }
  unary(): Node {
    for (const o of ["!", "-", "+"]) if (this.eat(o)) return { k: "un", o, e: this.unary() };
    const t = this.k[this.p++];
    let e: Node;
    if (t.t === "num") e = { k: "num", v: t.v };
    else if (t.t === "str") e = { k: "str", v: t.v };
    else if (t.v === "(") { e = { k: "par", e: this.expr() }; this.need(")"); }
    else if (t.t === "id") {
      if (this.eat("(")) {
        const a: Node[] = []; while (!this.eat(")")) { a.push(this.expr()); this.eat(","); }
        e = { k: "call", f: t.v, a };
      } else e = { k: "id", v: t.v };
    } else throw new Error("unexpected " + t.v);
    for (;;) {
      if (this.eat(".")) e = { k: "dot", o: e, v: this.k[this.p++].v };
      else if (this.eat("[")) { e = { k: "idx", o: e, i: this.expr() }; this.need("]"); }
      else return e;
    }
  }
}

const OPS: Record<string, string> = { "==": "eq", "!=": "ne", "<": "lt", ">": "gt", "<=": "le", ">=": "ge" };

class Emitter {
  used = { engine: new Set<string>(), ids: new Set<string>(), scripts: new Set<string>(), host: new Set<string>() };
  locals = new Set<string>();
  inWith = 0;
  constructor(public scripts: Set<string>, public where: string, public parentOf: { obj: string; ev: string } | null) {}

  isObj(e: Node) { return e.k === "id" && !this.locals.has(e.v) && e.v in ids.object; }
  id(v: string): string {
    if (v === "self" || v === "other" || v === "global" || v === "true" || v === "false") { if (v === "global") this.used.engine.add("global"); return v; }
    if (/^argument\d+$/.test(v)) return "a" + v.slice(8);
    if (this.locals.has(v)) return v;
    if (v in ids.object || v in ids.sprite || v in ids.sound || v in ids.font || v in ids.room) { this.used.ids.add(v); return v; }
    if (v === "room") { this.used.engine.add("global"); return "global.currentroom"; }
    if (CONSTS.has(v)) { this.used.engine.add(v); return v; }
    if (VIEW.has(v)) { this.used.engine.add("view"); return "view." + v.slice(5); }
    if (v === "all") return "-3";
    if (v === "id") return "self";
    return "self." + v;
  }
  ex(e: Node): string {
    switch (e.k) {
      case "num": return e.v;
      case "str": return JSON.stringify(e.v);
      case "par": return `(${this.ex(e.e)})`;
      case "id": return this.id(e.v);
      case "un": return e.o + this.ex(e.e);
      case "bin": {
        const f = OPS[e.o];
        if (f) { this.used.engine.add(f); return `${f}(${this.strip(e.l)}, ${this.strip(e.r)})`; }
        return `${this.ex(e.l)} ${e.o} ${this.ex(e.r)}`;
      }
      case "idx": return `${this.ex(e.o)}[${this.ex(e.i)}]`;
      case "dot":
        if (e.o.k === "id" && ["global", "self", "other"].includes(e.o.v)) return `${this.id(e.o.v)}.${e.v}`;
        this.used.engine.add("ref"); return `ref(${this.ex(e.o)}).${e.v}`;
      case "call": return this.call(e.f, e.a);
    }
    throw new Error("expr " + e.k);
  }
  strip(e: Node) { return this.ex(e.k === "par" ? e.e : e); }
  call(f: string, a: Node[]): string {
    if (f === "script_execute") { f = a[0].v; a = a.slice(1); }
    const args = a.map((x) => this.strip(x));
    if (f === "event_inherited") {
      this.used.engine.add("event_inherited"); this.used.ids.add(this.parentOf!.obj);
      return `event_inherited(self, other, ${this.parentOf!.obj}, "${this.parentOf!.ev}")`;
    }
    if (this.scripts.has(f)) { this.used.scripts.add(f); return `${f}(${["self", "other", ...args].join(", ")})`; }
    if (HOST_SCRIPTS.has(f)) { this.used.host.add(f); return `${f}(${["self", ...args].join(", ")})`; }
    const n = RENAME[f] ?? f;
    this.used.engine.add(n);
    return `${n}(${(SELF_FUNCS.has(f) ? ["self", ...args] : args).join(", ")})`;
  }
  assign(s: Node): string {
    const { l, o } = s, r = this.strip(s.r);
    const val = (cur: string) => (o === "=" ? r : `${cur} ${o[0]} ${s.r.k === "bin" ? `(${r})` : r}`);
    // obj_name.variable = value writes to every instance of that object.
    if (l.k === "dot" && this.isObj(l.o)) {
      this.used.engine.add("setAll");
      return `setAll(${this.id(l.o.v)}, "${l.v}", ${o === "=" ? r : val(this.ex(l))})`;
    }
    // Instance arrays spring into existence on first write.
    if (l.k === "idx" && l.o.k === "id" && o === "=" && !this.locals.has(l.o.v) && l.o.v !== "alarm" && !VIEW.has(l.o.v)) {
      this.used.engine.add("setAt");
      return `setAt(self, "${l.o.v}", ${this.ex(l.i)}, ${r})`;
    }
    return `${this.ex(l)} ${o} ${r}`;
  }
  body(b: Node[], ind: string): string { return b.map((s) => this.st(s, ind)).join(""); }
  st(s: Node, d: string): string {
    const n = d + "  ";
    switch (s.k) {
      case "block": return this.body(s.b, d);
      case "expr": return `${d}${this.ex(s.e)};\n`;
      case "assign": return `${d}${this.assign(s)};\n`;
      case "var": return s.d.filter((x: Node) => x.v).map((x: Node) => `${d}${x.n} = ${this.strip(x.v)};\n`).join("");
      case "if": {
        let t = `${d}if (${this.strip(s.c)}) {\n${this.body(s.a, n)}${d}}`;
        if (s.e) t += s.e.length === 1 && s.e[0].k === "if" ? ` else ${this.st(s.e[0], d).trimStart()}` : ` else {\n${this.body(s.e, n)}${d}}\n`;
        else t += "\n";
        return t;
      }
      case "while": return `${d}while (${this.strip(s.c)}) {\n${this.body(s.b, n)}${d}}\n`;
      case "repeat": return `${d}for (let n = 0; n < ${this.strip(s.c)}; n++) {\n${this.body(s.b, n)}${d}}\n`;
      case "for": return `${d}for (${this.st(s.i, "").trim()} ${this.strip(s.c)}; ${this.st(s.s, "").trim().replace(/;$/, "")}) {\n${this.body(s.b, n)}${d}}\n`;
      case "with": {
        this.inWith++; this.used.engine.add("withEach");
        const t = `${d}withEach(${this.strip(s.c)}, self, (self, other) => {\n${this.body(s.b, n)}${d}});\n`;
        this.inWith--; return t;
      }
      case "switch": {
        const keep = KEEP_CASES[this.where];
        const cs = keep ? s.cases.filter((c: Node) => c.v?.k === "num" && keep.includes(+c.v.v)) : s.cases;
        return `${d}switch (${this.strip(s.c)}) {\n${cs.map((c: Node) => `${n}${c.v ? `case ${this.ex(c.v)}` : "default"}:\n${this.body(c.b, n + "  ")}`).join("")}${d}}\n`;
      }
      case "exit": if (this.inWith) throw new Error(`${this.where}: exit inside with`); return `${d}return;\n`;
      case "return": return `${d}return ${this.strip(s.v)};\n`;
      case "break": case "continue": return `${d}${s.k};\n`;
    }
    throw new Error("stmt " + s.k);
  }
  fn(src: string, ind: string): { text: string; argc: number } {
    const ast = new Parser(lex(src)).program();
    this.locals = new Set();
    const walk = (x: any) => { if (!x || typeof x !== "object") return; if (x.k === "var") x.d.forEach((q: any) => this.locals.add(q.n)); Object.values(x).forEach(walk); };
    walk(ast);
    const hoist = this.locals.size ? `${ind}let ${[...this.locals].map((l) => `${l}: any`).join(", ")};\n` : "";
    const argc = Math.max(-1, ...[...src.matchAll(/\bargument(\d+)\b/g)].map((m) => +m[1])) + 1;
    return { text: hoist + this.body(ast, ind), argc };
  }
  imports(self: string[]): string {
    const own = new Set(self);
    const line = (s: Set<string>, from: string) => { const v = [...s].filter((x) => !own.has(x)).sort(); return v.length ? `import { ${v.join(", ")} } from "${from}";\n` : ""; };
    return line(this.used.engine, "../engine/gml") + line(this.used.ids, "../generated/ids") + line(this.used.scripts, "./scripts") + line(this.used.host, "./host");
  }
}

const files = readdirSync(codeDir);
const scripts = new Set(SCRIPTS);
const parents: Record<string, string> = Object.fromEntries(Object.entries<any>(JSON.parse(readFileSync(join(root, "data/objects.json"), "utf8"))).map(([k, v]) => [k, v.parent]));
mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f !== "host.ts") rmSync(join(outDir, f));
const allIds = new Set<string>(["obj_sansb", ...OBJECTS]);

for (const o of OBJECTS) {
  const evs = files.filter((f) => new RegExp(`^gml_Object_${o}_[A-Z][A-Za-z]*_\\d+\\.gml$`).test(f) && !SKIP_FILES.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const em = new Emitter(scripts, o, null);
  let body = "";
  for (const f of evs) {
    const ev = f.slice(`gml_Object_${o}_`.length, -4);
    em.parentOf = { obj: parents[o], ev };
    body += `\n  ${ev}(self, other) {\n${em.fn(readFileSync(join(codeDir, f), "utf8"), "    ").text}  },\n`;
  }
  writeFileSync(join(outDir, `${o}.ts`), `// Ported from code/gml_Object_${o}_*.gml by tools/port-gml.ts\nimport type { Events } from "../engine/instance";\n${em.imports([])}\nexport const events: Events = {${body}};\n`);
  em.used.ids.forEach((x) => allIds.add(x));
}
const em = new Emitter(scripts, "", null);
let body = "";
for (const s of SCRIPTS) {
  em.where = s;
  const { text, argc } = em.fn(readFileSync(join(codeDir, `gml_Script_${s}.gml`), "utf8"), "  ");
  body += `\nexport function ${s}(self: any, other: any${Array.from({ length: argc }, (_, i) => `, a${i}?: any`).join("")}, ..._extra: any[]): any {\n${text}}\n`;
}
writeFileSync(join(outDir, "scripts.ts"), `// Ported from code/gml_Script_*.gml by tools/port-gml.ts\n${em.imports(SCRIPTS)}${body}`);
em.used.ids.forEach((x) => allIds.add(x));
writeFileSync(join(outDir, "objects.ts"), `// Generated by tools/port-gml.ts\nimport type { Events } from "../engine/instance";\nimport * as ids from "../generated/ids";\n${OBJECTS.map((o) => `import { events as ${o} } from "./${o}";`).join("\n")}\n\nexport const objectEvents: [number, Events][] = [\n${OBJECTS.map((o) => `  [ids.${o}, ${o}],`).join("\n")}\n];\n`);
writeFileSync(join(root, "data/used-ids.json"), JSON.stringify([...allIds].sort(), null, 0));
console.log(`ported ${OBJECTS.length} objects, ${SCRIPTS.length} scripts, ${allIds.size} asset names`);
