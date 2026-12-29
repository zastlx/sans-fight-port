import { expect, test } from "bun:test";
import { activeDevice, control_check, controlUpdate, ESCAPE, keyDown, lastPad, padKind, sampleInput, SKIP } from "../src/engine/input";
import { settings } from "../src/settings";

test("gamepad: A confirm, B skip, Y restart, d-pad and stick", () => {
  let on: number[] = [], axes = [0, 0];
  const pads = () => [{ connected: true, id: "045e-02ea-Microsoft Xbox One S pad", mapping: "standard", axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }];
  Object.defineProperty(navigator, "getGamepads", { value: pads, configurable: true });
  const read = () => { sampleInput(); controlUpdate(); return [0, 1, 2].map(control_check).join("") + [37, 38, 39, 40].map((k) => +keyDown(k)).join(""); };
  on = [0]; expect(read()).toBe("1000000");
  on = [1]; expect(read()).toBe("0100000");
  on = [3]; expect(read()).toBe("0010000");
  on = [2]; expect(read()).toBe("0000000"); expect(keyDown(SKIP)).toBe(true);
  expect([activeDevice(), lastPad()]).toEqual(["pad", "xbox"]);
  on = [14, 12]; expect(read()).toBe("0001100");
  on = [15]; expect(read()).toBe("0000010");
  on = []; axes = [0, 1]; expect(read()).toBe("0000001");
  axes = [-0.7, -0.7]; expect(read()).toBe("0001100");
  axes = [0.1, 0]; expect(read()).toBe("0000000");
  on = [9]; read(); expect(keyDown(ESCAPE)).toBe(true);
});

test("controllers are recognised from the names Firefox and Chrome give them", () => {
  const kinds = {
    "045e-028e-Microsoft X-Box 360 pad": "xbox", "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)": "xbox",
    "054c-09cc-Sony Interactive Entertainment Wireless Controller": "ps4", "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 05c4)": "ps4",
    "054c-0ce6-Sony Interactive Entertainment DualSense Wireless Controller": "ps5", "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)": "ps5",
    "057e-2009-Nintendo Switch Pro Controller": "switch", "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)": "switch",
    "0079-0006-Generic USB Joystick": "xbox",
  };
  for (const [id, kind] of Object.entries(kinds)) expect([id, padKind(id)]).toEqual([id, kind as any]);
});

test("an Xbox controller without a standard layout: menu button and d-pad", () => {
  let on: number[] = [], axes = [0, 0, -1, 0, 0, -1, 0, 0];
  const pads = () => [{ connected: true, id: "045e-028e-Microsoft X-Box 360 pad", mapping: "", axes, buttons: Array.from({ length: 11 }, (_, i) => ({ pressed: on.includes(i) })) }];
  Object.defineProperty(navigator, "getGamepads", { value: pads, configurable: true });
  on = [7]; sampleInput(); expect(keyDown(ESCAPE)).toBe(true);
  on = []; axes = [0, 0, -1, 0, 0, -1, 1, -1]; sampleInput();
  expect([37, 38, 39, 40].map(keyDown)).toEqual([false, true, true, false]);
  Object.defineProperty(navigator, "getGamepads", { value: () => [], configurable: true });
});

test("Switch: A confirms, unless set otherwise, and changing it never presses anything", () => {
  let on: number[] = [];
  const pads = () => [{ connected: true, index: 3, id: "057e-2009-Nintendo Switch Pro Controller", mapping: "standard", axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }];
  Object.defineProperty(navigator, "getGamepads", { value: pads, configurable: true });
  const read = (...b: number[]) => { on = b; sampleInput(); controlUpdate(); return [0, 1, 2].map(control_check).join("") + +keyDown(SKIP); };
  const B = 0, A = 1, Y = 2, X = 3;
  expect([read(A), read(B), read(X), read(Y)]).toEqual(["1000", "0100", "0010", "0001"]);
  read(A);
  settings.switchBConfirms = true;
  expect([read(A), read(A), read(), read(A), read(B)]).toEqual(["0000", "0000", "0000", "0100", "1000"]);
  settings.switchBConfirms = false;
  read();
  settings.icons = "xbox"; // the buttons follow the icons shown
  read();
  expect(read(B)).toBe("1000");
  settings.icons = "auto";
  Object.defineProperty(navigator, "getGamepads", { value: () => [], configurable: true });
});

test("an Xbox controller on the xpadneo driver: X skips and Y restarts, though Firefox swaps them", () => {
  let id = "", on: number[] = [];
  const pads = () => [{ connected: true, index: 0, id, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })) }];
  Object.defineProperty(navigator, "getGamepads", { value: pads, configurable: true });
  const read = (b: number) => { on = [b]; sampleInput(); controlUpdate(); return [+keyDown(SKIP), control_check(2)]; };
  id = "045e-028e-Xbox Wireless Controller";
  expect([read(3), read(2)]).toEqual([[1, 0], [0, 1]]);
  // The same controller on hid-microsoft, and a wired one, are already right.
  for (id of ["045e-0b13-Xbox Wireless Controller", "045e-028e-Microsoft X-Box 360 pad"]) expect([read(2), read(3)]).toEqual([[1, 0], [0, 1]]);
  Object.defineProperty(navigator, "getGamepads", { value: () => [], configurable: true });
});
