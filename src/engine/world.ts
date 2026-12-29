// The room: owns the instances and runs one GameMaker step at a time.
import { objects } from "./assets";
import { instancesOverlap } from "./collision";
import { beginFrame, drawInstance } from "./graphics";
import { setDrawer } from "./motion";
import { type Events, type Handler, Instance } from "./instance";
import { keyDown, keyPressed } from "./input";

const NO_EVENTS: Events = {};
const own = new Map<number, Events>();
const resolved = new Map<number, Events>();
const KEYS = [37, 38, 39, 40];
export const EVERYTHING = -3;

export function registerObjects(list: [number, Events][]): void {
  for (const [index, events] of list) own.set(index, events);
  resolved.clear();
}

/** An object's events, including those inherited from its parents. */
export function eventsOf(object: number): Events {
  let r = resolved.get(object);
  if (!r) {
    const o = objects.get(object);
    r = { ...(o && o.parent >= 0 ? eventsOf(o.parent) : NO_EVENTS), ...(own.get(object) ?? NO_EVENTS) };
    resolved.set(object, r);
  }
  return r;
}

const families = new Map<number, Set<number>>();
export function isKindOf(object: number, ancestor: number): boolean {
  if (object === ancestor) return true;
  let f = families.get(object);
  if (!f) {
    f = new Set();
    for (let o = object; o >= 0; o = objects.get(o)?.parent ?? -1) f.add(o);
    families.set(object, f);
  }
  return f.has(ancestor);
}

export class World {
  instances: Instance[] = [];
  /** Room requested by room_goto; the game acts on it once the step has finished. */
  nextRoom: number | null = null;
  playerDied = false;
  private counter = 0;

  create(x: number, y: number, object: number, other?: Instance): Instance {
    const i = this.place(x, y, object);
    this.run(i, "Create_0", other);
    return i;
  }
  place(x: number, y: number, object: number): Instance {
    const i = new Instance(x, y, object);
    i.createCounter = this.counter;
    this.instances.push(i);
    return i;
  }
  destroy(i: Instance): void {
    if (i.destroyed) return;
    this.run(i, "Destroy_0");
    i.destroyed = true;
  }
  run(i: Instance, event: string, other: any = i): void {
    eventsOf(i.object_index)[event]?.(i, other);
  }

  /** Live instances of an object and its children, oldest first. */
  all(object: number): Instance[] {
    return this.instances.filter((i) => !i.destroyed && (object === EVERYTHING || isKindOf(i.object_index, object)));
  }
  first(object: number): Instance | undefined {
    return this.instances.find((i) => !i.destroyed && isKindOf(i.object_index, object));
  }

  /** Runs an event object by object, lowest object index first. Instances born during it wait their turn. */
  private dispatch(event: string, each?: (i: Instance, h: Handler) => void): void {
    const limit = this.counter++;
    const due = this.instances
      .filter((i) => !i.destroyed && i.createCounter <= limit && eventsOf(i.object_index)[event])
      .sort((a, b) => a.object_index - b.object_index);
    for (const i of due) {
      if (i.destroyed) continue;
      const h = eventsOf(i.object_index)[event];
      if (each) each(i, h); else h(i, i);
    }
  }

  roomStart(): void { this.dispatch("Other_4"); }

  step(): void {
    for (const i of this.instances) { i.xprevious = i.x; i.yprevious = i.y; }
    this.animate();
    this.dispatch("Step_1");
    for (let n = 0; n < 12; n++) {
      this.dispatch(`Alarm_${n}`, (i, h) => {
        if (i.alarm[n] >= 0) i.alarm[n] = Math.trunc(i.alarm[n]) - 1;
        if (i.alarm[n] === 0) h(i, i);
      });
    }
    for (const k of KEYS) if (keyDown(k)) this.dispatch(`Keyboard_${k}`);
    for (const k of KEYS) if (keyPressed(k)) this.dispatch(`KeyPress_${k}`);
    this.dispatch("Step_0");
    for (const i of this.instances) if (!i.destroyed) i.move();
    this.collide();
    this.dispatch("Step_2");
    this.sweep();
    this.draw();
    this.sweep();
  }

  private animate(): void {
    for (const i of [...this.instances]) {
      i.image_index += i.image_speed;
      const n = i.image_number;
      if (n === 0) continue;
      if (i.image_index >= n) { i.image_index -= n; this.run(i, "Other_7"); }
      else if (i.image_index < 0) { i.image_index += n; this.run(i, "Other_7"); }
    }
  }

  private collide(): void {
    const limit = this.counter++;
    const live = this.instances.filter((i) => i.createCounter <= limit).sort((a, b) => a.object_index - b.object_index);
    for (const a of live) {
      const events = eventsOf(a.object_index);
      for (const name in events) {
        if (!name.startsWith("Collision_")) continue;
        const target = +name.slice(10);
        for (const b of live) {
          if (a.destroyed) break;
          if (!b.destroyed && isKindOf(b.object_index, target) && instancesOverlap(a, b)) events[name](a, b);
        }
      }
    }
  }

  /** How far an instance can move in a tick and still be shown moving. */
  motionLimit?: (i: Instance) => number | undefined;

  private draw(): void {
    beginFrame();
    // Highest depth is furthest away. The sort is stable, so equal depths keep creation order.
    for (const i of [...this.instances].sort((a, b) => b.depth - a.depth)) {
      if (i.destroyed || !i.visible) continue;
      const h = eventsOf(i.object_index).Draw_0;
      setDrawer(i, this.motionLimit?.(i));
      if (h) h(i, i); else drawInstance(i);
    }
    setDrawer(null);
  }

  private sweep(): void { this.instances = this.instances.filter((i) => !i.destroyed); }
}
