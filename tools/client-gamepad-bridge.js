// Jagunço controller bridge. Functions invoked here are the existing client
// entry points for movement, aiming, attacking, selecting items and menus.
let jaguncoPadUsedAttack = false;
let jaguncoAttackSent = false;
let jaguncoPadMovementUpdate = false;
let jaguncoPadMovePending = false;
// 8 updates/s, with four burst credits and one reserved for releasing.
let jaguncoMoveCredits = 4;
let jaguncoMoveRefillAt = 0;
function jaguncoAllowPadMove(stopping) {
  const now = performance.now();
  jaguncoMoveCredits = Math.min(
    4,
    jaguncoMoveCredits + (now - jaguncoMoveRefillAt) * 0.008
  );
  jaguncoMoveRefillAt = now;
  if (!stopping && jaguncoMoveCredits < 2) {
    jaguncoPadMovePending = true;
    return false;
  }
  jaguncoMoveCredits = Math.max(0, jaguncoMoveCredits - 1);
  return true;
}
function jaguncoFlushPadMove() {
  jaguncoPadMovePending = false;
  jaguncoPadMovementUpdate = true;
  try {
    if (y?.alive) la();
  } finally {
    jaguncoPadMovementUpdate = false;
  }
}
const jaguncoPadUi = jaguncoCreatePadUi();
const jaguncoPad = createGamepadInput({
  profile: jaguncoPadUi.profile,
  onUi: jaguncoPadUi.handle,
  onActive: jaguncoPadUi.activate,
  onMove: jaguncoFlushPadMove,
  onAttack: () => tn(),
  onAction: jaguncoPadAction,
});

function jaguncoResetPadSession() {
  jaguncoPad.reset(false);
  jaguncoPadUi.exit();
  jaguncoPadMovePending = false;
  jaguncoPadUsedAttack = jaguncoAttackSent = false;
}

function jaguncoSamplePad() {
  if (
    !navigator.getGamepads ||
    document.hidden ||
    !document.hasFocus() ||
    at.capturing() ||
    (Ds() &&
      document.activeElement !== on &&
      _d.style.display !== "block" &&
      mi.style.display !== "block" &&
      pi.style.display !== "block" &&
      tt.style.display !== "block")
  ) {
    jaguncoPad.reset();
    jaguncoPadUi.idle();
    return;
  }
  let devices;
  try {
    devices = navigator.getGamepads();
  } catch {
    jaguncoPad.reset();
    jaguncoPadUi.idle();
    return;
  }
  if (!devices.length && !jaguncoPad.device) return;
  const surface = jaguncoPadUi.surface();
  const play = !!(Z && y?.alive && !surface && Fr() && !Sg());
  const retryMove = jaguncoPadMovePending;
  jaguncoPadMovePending = false;
  jaguncoPad.update(devices, {
    canPlay: play,
    canMenu: play,
    canUpgrade: play && jaguncoPadUi.upgrades.available(),
    surface,
  });
  if (retryMove && !jaguncoPadMovePending) jaguncoFlushPadMove();
  if (!jaguncoPad.device) jaguncoPadUi.idle();
  else jaguncoPadUi.render(jaguncoPad.device);
}

function jaguncoPadAction(action) {
  if (action === "upgrades") {
    jaguncoPadUi.upgrades.open();
    return;
  }
  if (action === "shop") {
    fu();
    return;
  }

  if (action === "menu") {
    Su("settings");
  } else if (action === "weapon" && y.weapons.includes(y.weaponIndex)) {
    Rn(y.weaponIndex, true);
  } else if (action === "food" && y.items[0] != null) {
    if (y.buildIndex !== y.items[0]) Rn(y.items[0], false);
  } else if (action === "previous" || action === "next") {
    const slots = [
      ...y.weapons
        .filter(index => index != null)
        .map(index => ({ index, weapon: true })),
      ...y.items
        .filter(index => index != null)
        .map(index => ({ index, weapon: false })),
    ];
    if (slots.length < 2) return;
    const current = slots.findIndex(s =>
      y.buildIndex >= 0
        ? !s.weapon && s.index === y.buildIndex
        : s.weapon && s.index === y.weaponIndex
    );
    const step = action === "next" ? 1 : -1;
    const next =
      slots[current < 0 ? 0 : (current + step + slots.length) % slots.length];
    Rn(next.index, next.weapon);
  }
}

window.addEventListener("blur", () => {
  jaguncoPad.reset();
  jaguncoPadUi.idle();
});
window.addEventListener("gamepaddisconnected", event => {
  jaguncoPad.disconnect(event.gamepad.index);
  if (!jaguncoPad.device) jaguncoPadUi.idle();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    jaguncoPad.reset();
    jaguncoPadUi.idle();
  }
});
