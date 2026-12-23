import assert from "node:assert/strict";
import test from "node:test";
import { createGamepadInput, bindPad, padProfile } from "./client-gamepad.mjs";

function setup(extra = {}) {
  const events = [];
  const input = createGamepadInput({
    onMove: () => events.push(["move", input.move]),
    onAttack: () => events.push(["attack", input.attacking]),
    onAction: value => events.push(["action", value]),
  });
  const pad = {
    connected: true,
    mapping: "standard",
    id: "Test",
    index: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    ...extra,
  };
  const tick = (canPlay = true, canMenu = true) =>
    input.update([pad], { canPlay, canMenu });
  const set = (index, value) => {
    pad.buttons[index] = { value, pressed: value > 0.55 };
  };
  tick();
  tick();
  return { pad, input, events, tick, set };
}

test("analog drift stays neutral; independent move and aim survive a held trigger", () => {
  const { pad, input, events, tick, set } = setup();
  pad.axes = [0.1, 0.1, 0, 0.12];
  tick();
  assert.equal(input.move, null);
  assert.equal(input.aim, null);
  assert.deepEqual(events, []);
  pad.axes = [1, 0, 0, -1];
  set(7, 0.62);
  tick();
  assert.equal(input.move, 0);
  assert.equal(input.aim, -Math.PI / 2);
  assert.equal(input.attacking, true);
  set(7, 0.49);
  tick();
  tick();
  assert.deepEqual(events, [
    ["move", 0],
    ["attack", true],
  ]);
  set(7, 0.39);
  pad.axes = [0, 0, 0, 0];
  tick();
  assert.equal(
    input.aim,
    -Math.PI / 2,
    "keep aim when letting go of the right stick"
  );
  assert.deepEqual(events.slice(-2), [
    ["move", null],
    ["attack", false],
  ]);
});

test("pointer ownership lasts until the next real right-stick change", () => {
  const { pad, input, tick } = setup();
  pad.axes = [0, 0, 1, 0];
  tick();
  input.yieldAim();
  tick();
  assert.equal(input.aim, null);
  pad.axes = [0, 0, 0, 1];
  tick();
  assert.equal(input.aim, Math.PI / 2);
});

test("disconnect releases motion and attack; reconnection requires a neutral sample", () => {
  const { pad, input, events, tick, set } = setup();
  pad.axes = [1, 0, 0, 0];
  set(7, 1);
  tick();
  input.disconnect(1);
  assert.equal(
    input.attacking,
    true,
    "a different controller cannot release the active one"
  );
  input.disconnect(0);
  assert.deepEqual(events.slice(-2), [
    ["move", null],
    ["attack", false],
  ]);
  tick();
  tick();
  assert.equal(input.attacking, false);
  assert.equal(input.move, null);
  pad.axes = [0, 0, 0, 0];
  set(7, 0);
  tick();
  tick();
  set(7, 1);
  tick();
  assert.equal(input.attacking, true);
});

test("bumpers and menu fire once per press; menu suspends gameplay", () => {
  const { pad, events, input, tick, set } = setup();
  set(5, 1);
  tick();
  tick();
  set(5, 0);
  tick();
  assert.deepEqual(events, [["action", "next"]]);
  pad.axes = [1, 0, 0, 1];
  set(7, 1);
  tick();
  set(9, 1);
  tick();
  assert.deepEqual(events.slice(-3), [
    ["move", null],
    ["attack", false],
    ["action", "menu"],
  ]);
  tick(false, true);
  set(9, 0);
  set(4, 1);
  tick(false, true);
  assert.equal(input.move, null);
  assert.equal(events.filter(e => e[0] === "action").length, 2);
  set(9, 1);
  tick(false, true);
  assert.deepEqual(events.at(-1), ["action", "menu"]);
  tick();
  assert.equal(
    input.attacking,
    false,
    "a trigger held while leaving the menu must not attack"
  );
});

test("focus reset requires release; devices without standard mapping are ignored", () => {
  const { pad, input, tick, set } = setup();
  set(7, 1);
  pad.axes = [1, 0, 0, 1];
  tick();
  tick(false, false);
  assert.equal(input.aim, null);
  assert.equal(input.move, null);
  assert.equal(input.attacking, false);
  tick();
  assert.equal(input.attacking, false);
  const raw = setup({ mapping: "" });
  raw.set(7, 1);
  raw.tick();
  assert.deepEqual(raw.events, []);
});

test("remapping swaps conflicts only in the selected context, invalid profiles fall back safely", () => {
  const profile = padProfile();
  assert.equal(bindPad(profile, "play", "attack", 1), "weapon");
  assert.equal(profile.play.attack, 1);
  assert.equal(profile.play.weapon, 7);
  assert.equal(profile.ui.back, 1);
  bindPad(profile, "ui", "accept", 9);
  assert.equal(profile.ui.accept, 0);
  assert.deepEqual(padProfile(JSON.parse(JSON.stringify(profile))), profile);
  profile.zone = 0;
  profile.ui.accept = profile.ui.back;
  assert.deepEqual(padProfile(profile), {
    ...padProfile(),
    play: profile.play,
  });
});

test("navigation repeats only directions, captures one press, and does not carry attack into play", () => {
  const { pad, set } = setup();
  const ops = [];
  const p = createGamepadInput({
    onMove() {},
    onAction: a => ops.push(a),
    onAttack: () => ops.push(p.attacking),
    onUi: (a, i) => ops.push(i ?? a),
  });
  const step = (surface, now = 0) =>
    p.update([pad], { surface, now, canPlay: !surface, canMenu: !surface });
  step("");
  step("");
  set(7, 1);
  step("");
  set(3, 1);
  step("");
  assert.deepEqual(ops, [true, false, "shop"]);
  set(3, 0);
  step("shop");
  pad.axes[1] = 0.9;
  step("shop", 10);
  step("shop", 150);
  step("shop", 370);
  pad.axes[1] = 0;
  set(0, 1);
  step("shop", 400);
  step("details", 450);
  step("details", 900);
  assert.deepEqual(ops.slice(3), ["down", "down", "accept"]);
  set(0, 0);
  step("capture");
  set(6, 0.7);
  step("capture");
  step("capture");
  assert.deepEqual(ops.slice(6), [6]);
  step("");
  step("");
  assert.equal(p.attacking, false);
  set(7, 0);
  set(6, 0);
  step("");
  set(7, 1);
  step("");
  assert.equal(p.attacking, true);
});

test("custom trigger hysteresis, independent menu binding and stick threshold", () => {
  const { pad, set } = setup();
  const profile = padProfile();
  profile.zone = 36;
  bindPad(profile, "play", "attack", 6);
  bindPad(profile, "ui", "accept", 2);
  const ops = [];
  const p = createGamepadInput({
    profile,
    onMove() {},
    onAttack: () => ops.push(p.attacking),
    onAction() {},
    onUi: a => ops.push(a),
  });
  const step = (surface = "") =>
    p.update([pad], { surface, canPlay: !surface, canMenu: !surface });
  step();
  step();
  pad.axes[0] = 0.3;
  set(7, 1);
  step();
  assert.equal(p.move, null);
  set(6, 0.7);
  step();
  set(6, 0.44);
  step();
  set(6, 0.22);
  step();
  step("config");
  set(2, 1);
  step("config");
  assert.deepEqual(ops, [true, false, "accept"]);
});

test("leaving upgrades resumes both sticks immediately but requires a new attack press", () => {
  const { pad, input, set, events } = setup();
  const update = (surface = "", canUpgrade = true) =>
    input.update([pad], {
      canPlay: !surface,
      canMenu: !surface,
      canUpgrade,
      surface,
    });
  set(12, 1);
  update("", false);
  assert.equal(events.length, 0);
  set(12, 0);
  set(7, 1);
  pad.axes[0] = 1;
  update();
  assert.equal(input.attacking, true);
  assert.equal(input.move, 0);
  set(12, 1);
  update();
  assert.deepEqual(events.slice(-3), [
    ["move", null],
    ["attack", false],
    ["action", "upgrades"],
  ]);
  update("upgrades");
  set(12, 0);
  pad.axes = [0, 1, -1, 0];
  update("upgrades");
  assert.equal(input.move, null);
  assert.equal(input.aim, null);
  update();
  assert.equal(input.move, Math.PI / 2);
  assert.equal(input.aim, Math.PI);
  assert.equal(input.attacking, false);
  update();
  assert.equal(input.attacking, false);
  set(7, 0);
  update();
  set(7, 1);
  update();
  assert.equal(input.attacking, true);
});

test("closing upgrades with a remapped action held does not attack or select twice", () => {
  const { pad, set } = setup();
  const actions = [];
  const attacks = [];
  const profile = padProfile();
  bindPad(profile, "play", "attack", 1);
  bindPad(profile, "play", "food", 0);
  const input = createGamepadInput({
    profile,
    onMove() {},
    onAttack: () => attacks.push(input.attacking),
    onAction: action => actions.push(action),
  });
  const update = (surface = "") =>
    input.update([pad], { canPlay: !surface, canMenu: !surface, surface });
  update();
  update();
  update("upgrades");
  set(0, 1);
  set(1, 1);
  update("upgrades");
  pad.axes = [-1, 0, 0, -1];
  update();
  assert.equal(input.move, Math.PI);
  assert.equal(input.aim, -Math.PI / 2);
  assert.deepEqual(actions, []);
  assert.deepEqual(attacks, []);
  set(0, 0);
  set(1, 0);
  update();
  set(0, 1);
  set(1, 1);
  update();
  assert.deepEqual(actions, ["food"]);
  assert.deepEqual(attacks, [true]);
});

test("disconnect during upgrades preserves the neutral requirement on reentry", () => {
  const { pad, set, input, tick } = setup();
  input.update([pad], { surface: "upgrades" });
  input.disconnect(pad.index);
  pad.axes = [1, 0, 0, -1];
  set(7, 1);
  tick();
  tick();
  assert.equal(input.move, null);
  assert.equal(input.aim, null);
  assert.equal(input.attacking, false);
});
