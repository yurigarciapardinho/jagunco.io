// Standard Gamepad API. The directional pad and Menu remain available for recovery.
export const padNames = [
  "A",
  "B",
  "X",
  "Y",
  "LB",
  "RB",
  "LT",
  "RT",
  "View",
  "Menu",
  "L3",
  "R3",
];
export const padDefaults = {
  play: { attack: 7, previous: 4, next: 5, food: 2, weapon: 1, shop: 3 },
  ui: { accept: 0, back: 1, leftTab: 4, rightTab: 5 },
  zone: 24,
};
export function padProfile(raw) {
  const result = {
    zone:
      Number.isInteger(raw?.zone) && raw.zone >= 12 && raw.zone <= 40
        ? raw.zone
        : 24,
  };
  for (const group of ["play", "ui"]) {
    const keys = Object.keys(padDefaults[group]);
    const ids = keys.map(k => raw?.[group]?.[k]);
    const valid =
      ids.every(
        n => Number.isInteger(n) && n >= 0 && n < padNames.length && n !== 9
      ) && new Set(ids).size === keys.length;
    result[group] = Object.fromEntries(
      keys.map((k, i) => [k, valid ? ids[i] : padDefaults[group][k]])
    );
  }
  return result;
}
export function bindPad(profile, group, key, index) {
  const map = profile[group];
  if (
    !Object.hasOwn(map, key) ||
    !Number.isInteger(index) ||
    !padNames[index] ||
    index === 9
  )
    return;
  const conflict = Object.keys(map).find(k => map[k] === index && k !== key);
  if (conflict) map[conflict] = map[key];
  map[key] = index;
  return conflict;
}
const mapped = Array.from({ length: 16 }, (_, i) => i);
const TRIGGER_PRESS = 0.55,
  TRIGGER_RELEASE = 0.4;
function axis(value) {
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

function direction(x, y, threshold) {
  return Math.hypot(x, y) < threshold ? null : Math.atan2(y, x);
}

function button(pad, index) {
  const value = pad.buttons[index];
  return index === 7 || index === 6
    ? (value?.value ?? 0)
    : value?.pressed
      ? 1
      : 0;
}

function isStandard(pad) {
  return (
    pad?.connected &&
    pad.mapping === "standard" &&
    pad.axes.length >= 4 &&
    pad.buttons.length > 9
  );
}

export function createGamepadInput({
  onMove,
  onAttack,
  onAction,
  onUi = () => {},
  onActive = () => {},
  profile = padProfile(),
}) {
  let selected,
    lastSurface,
    repeatAt = 0,
    heldDirection,
    navArmed = false;
  let armed = false;
  let playArmed = false;
  let previous = [];
  let move = null;
  let aim = null;
  let rightActive = false;
  let aimReference = null;
  let attacking = false;

  function clearPlay(notify = true) {
    const hadMove = move !== null;
    const hadAttack = attacking;
    playArmed = false;
    move = aim = aimReference = null;
    rightActive = attacking = false;
    if (notify && hadMove) onMove();
    if (notify && hadAttack) onAttack();
  }

  function reset(notify = true) {
    selected = undefined;
    lastSurface = heldDirection = undefined;
    navArmed = false;
    armed = false;
    previous = [];
    clearPlay(notify);
  }

  function update(
    devices,
    {
      canPlay,
      canMenu,
      canUpgrade = false,
      surface = "",
      now = performance.now(),
    }
  ) {
    const STICK_ENTER = profile.zone / 100,
      STICK_EXIT = STICK_ENTER * 0.75;
    if (!canPlay && !canMenu && !surface) {
      reset();
      return;
    }
    const pads = Array.from(devices).filter(isStandard);
    const pad =
      pads.find(p => p.index === selected?.index && p.id === selected.id) ??
      pads.find(
        p =>
          p.axes.slice(0, 4).some(a => Math.abs(a) >= STICK_ENTER) ||
          mapped.some(i => button(p, i) >= TRIGGER_PRESS)
      ) ??
      pads[0];
    if (!pad) {
      reset();
      return;
    }
    if (!selected || pad.index !== selected.index || pad.id !== selected.id) {
      reset();
      selected = { index: pad.index, id: pad.id };
    }
    const [lx, ly, rx, ry] = pad.axes.slice(0, 4).map(axis);
    const down = mapped.map(
      i =>
        button(pad, i) >=
        ((i === 6 || i === 7) && previous[i] ? TRIGGER_RELEASE : TRIGGER_PRESS)
    );
    const neutral =
      Math.hypot(lx, ly) < STICK_EXIT &&
      Math.hypot(rx, ry) < STICK_EXIT &&
      mapped.every(
        i =>
          button(pad, i) <
          (i === 7 || i === 6 ? TRIGGER_RELEASE : TRIGGER_PRESS)
      );
    const rising = i => down[i] && !previous[i];
    const pressed = mapped.find(rising);
    const change = surface !== lastSurface;
    const returningFromUpgrades =
      canPlay && !surface && lastSurface === "upgrades";
    if (change) {
      lastSurface = surface;
      navArmed = false;
      heldDirection = undefined;
    }
    if (pressed !== undefined) onActive();
    // Upgrades temporarily own the inputs of an already active player.
    // Device resets still require neutral because they clear armed and lastSurface.
    if (armed && returningFromUpgrades) playArmed = true;
    if (armed && surface) {
      clearPlay();
      const dir = down[12]
        ? "up"
        : down[13]
          ? "down"
          : down[14]
            ? "left"
            : down[15]
              ? "right"
              : Math.max(Math.abs(lx), Math.abs(ly)) <
                  (heldDirection ? 0.38 : 0.6)
                ? null
                : Math.abs(ly) >= Math.abs(lx)
                  ? ly > 0
                    ? "down"
                    : "up"
                  : lx > 0
                    ? "right"
                    : "left";
      if (!dir) navArmed = true;
      if (!change && rising(9)) onUi("menu");
      else if (surface === "capture") {
        if (!change && pressed !== undefined && pressed < 12)
          onUi("bind", pressed);
      } else if (!change) {
        const action = Object.keys(profile.ui).find(k => rising(profile.ui[k]));
        if (action) onUi(action);
        else if (
          navArmed &&
          dir &&
          (heldDirection !== dir || now >= repeatAt)
        ) {
          onActive();
          onUi(dir);
          repeatAt = now + (heldDirection === dir ? 130 : 360);
        }
      }
      heldDirection = dir;
      previous = down;
      return;
    }

    if (!armed) {
      armed = neutral;
    } else if (canMenu && rising(9)) {
      clearPlay();
      onAction("menu");
    } else if (canPlay && canUpgrade && playArmed && rising(12)) {
      clearPlay();
      onAction("upgrades");
    } else if (canPlay && playArmed && rising(profile.play.shop)) {
      clearPlay();
      onAction("shop");
    } else if (!canPlay) {
      clearPlay();
    } else if (!playArmed) {
      playArmed = neutral;
    } else {
      const oldAim = aim,
        rightWasActive = rightActive;
      const nextMove = direction(
        lx,
        ly,
        move === null ? STICK_ENTER : STICK_EXIT
      );
      const nextAim = direction(rx, ry, rightActive ? STICK_EXIT : STICK_ENTER);
      if (
        nextAim !== null &&
        (aim !== null ||
          !aimReference ||
          Math.hypot(rx - aimReference[0], ry - aimReference[1]) >= 0.12)
      ) {
        aim = nextAim;
        aimReference = [rx, ry];
      }
      rightActive = nextAim !== null;
      if (!rightActive) aimReference = null;
      if (
        (nextMove !== null && nextMove !== move) ||
        (nextAim !== null &&
          aim === nextAim &&
          (!rightWasActive || oldAim !== aim))
      )
        onActive();
      if (nextMove !== move) {
        move = nextMove;
        onMove();
      }
      // A simultaneous selection and trigger press reaches the native
      // action functions in the same order as a quick select and click.
      const action = ["weapon", "food", "previous", "next"].find(k =>
        rising(profile.play[k])
      );
      if (action) onAction(action);
      // A button held through a transition can only continue an attack that
      // was started here. It cannot start a new one without a fresh press.
      const attackButton = profile.play.attack;
      const nextAttack = attacking ? down[attackButton] : rising(attackButton);
      if (attacking !== nextAttack) {
        attacking = nextAttack;
        onAttack();
      }
    }
    previous = down;
  }

  return {
    get device() {
      return selected?.id;
    },
    get move() {
      return move;
    },
    get aim() {
      return aim;
    },
    get attacking() {
      return attacking;
    },
    update,
    reset,
    yieldAim() {
      aim = null;
    },
    disconnect(index) {
      if (index === selected?.index) reset();
    },
  };
}
