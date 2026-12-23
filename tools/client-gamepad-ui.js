// Inserted alongside the existing client actions. Only explicitly registered
// controls participate in navigation. Never replay mouse or keyboard events.
const jaguncoStoreRows = new WeakMap();
let jaguncoStoreVersion = 0;
function jaguncoPadOption(node, apply) {
  (jaguncoPadOption.handlers ??= new Map()).set(node, () => {
    node.checked = !node.checked;
    apply({ target: node });
  });
  return apply;
}
function jaguncoCreatePadUi() {
  const gamepadSettingsEntry = "jagunco.pad.v1";
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(gamepadSettingsEntry));
  } catch {}
  const profile = padProfile(saved);
  const labels = {
    attack: "Atacar / usar",
    previous: "Item anterior",
    next: "Próximo item",
    food: "Comida",
    weapon: "Voltar à arma",
    shop: "Loja",
    accept: "Confirmar",
    back: "Voltar",
    leftTab: "Aba anterior",
    rightTab: "Próxima aba",
  };
  const create = (tag, parent, text, cls) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };
  const button = (parent, name, run) => {
    const el = create("button", parent, name, "jg-pad-button");
    el.type = "button";
    el.addEventListener("click", run);
    return { el, run };
  };
  const visible = el => el?.getClientRects().length > 0;
  const block = el => el.style.display === "block";
  let active = false,
    focus,
    device = "",
    stamp = "",
    capture,
    detail,
    previousSurface = "",
    fromMenu = false;
  const positions = new Map();
  const hint = create("div", document.body, "", "jg-pad-hint");
  hint.hidden = true;
  const settings = create("dialog", document.body, "", "jg-pad-panel");
  settings.setAttribute("aria-label", "Controle");
  const heading = create("header", settings);
  create("strong", heading, "Controle");
  const close = button(heading, "Fechar", closePanel);
  const deviceTitle = create("small", settings);
  const note = create("div", settings, "", "jg-pad-note");
  note.setAttribute("role", "status");
  const configHelp = create("small", settings);
  const list = create("section", settings);
  const bindings = [];
  const entries = [];

  function save(message) {
    try {
      localStorage.setItem(gamepadSettingsEntry, JSON.stringify(profile));
      note.textContent = message;
    } catch {
      note.textContent =
        "Armazenamento indisponível. Ajustes válidos nesta sessão.";
    }
    refresh();
  }
  function refresh() {
    stamp = "";
    deviceTitle.textContent =
      device || "Conecte o controle e pressione um botão.";
    for (const { group, key, el } of bindings)
      el.lastElementChild.textContent =
        capture?.key === key ? "…" : padNames[profile[group][key]];
    zone.textContent = profile.zone + "%";
    configHelp.textContent =
      padNames[profile.ui.accept] +
      " Selecionar · " +
      padNames[profile.ui.back] +
      " Voltar · Menu Fechar";
  }
  function cancelCapture() {
    capture = null;
    note.textContent = "Selecione uma ação e pressione o novo botão.";
    refresh();
  }
  function closePanel() {
    restoreUntil = 0;
    cancelCapture();
    settings.close();
  }
  function openPanel() {
    if (settings.open) return;
    cancelCapture();
    positions.set("config", 0);
    settings.showModal();
    list.scrollTop = 0;
  }
  function register(row) {
    entries.push(row);

    return row;
  }
  for (const group of ["play", "ui"]) {
    create("h3", list, group === "play" ? "Partida" : "Menus");
    create(
      "small",
      list,
      group === "play"
        ? "Analógico esquerdo move · Direito mira"
        : "Direcional ou analógico esquerdo navega · Menu fecha"
    );
    for (const key of Object.keys(profile[group])) {
      const { el } = register(
        button(list, labels[key], () => {
          capture = { group, key };
          note.textContent =
            "Aperte o botão desejado. Menu cancela. Conflitos trocam os botões.";
          refresh();
        })
      );
      create("kbd", el);
      bindings.push({ group, key, el });
    }
  }
  const zoneBar = create("div", list, "Zona morta", "jg-pad-zone");
  function adjust(delta) {
    profile.zone = Math.max(12, Math.min(40, profile.zone + delta));
    save("Zona morta ajustada para os dois analógicos.");
  }
  register(button(zoneBar, "−", () => adjust(-2)));
  const zone = create("span", zoneBar);
  register(button(zoneBar, "+", () => adjust(2)));
  let restoreUntil = 0;
  register(
    button(list, "Restaurar padrão", () => {
      if (performance.now() > restoreUntil || !restoreUntil) {
        restoreUntil = performance.now() + 3500;
        note.textContent =
          "Confirme novamente para restaurar todos os comandos.";
        return;
      }
      restoreUntil = 0;
      Object.assign(profile, padProfile());
      save("Mapa padrão restaurado.");
    })
  );
  register(close);
  settings.addEventListener("cancel", e => {
    e.preventDefault();
    capture ? cancelCapture() : closePanel();
  });
  settings.addEventListener("keydown", e => e.stopPropagation());
  settings.addEventListener("keyup", e => e.stopPropagation());
  const shortcuts = create("div", Bl, "", "jg-pad-shortcuts");
  Bl.prepend(shortcuts);
  const storeLink = button(shortcuts, "Loja", () => {
    if (Z && y?.alive) {
      fromMenu = true;
      fu();
    }
  });
  const configLink = button(shortcuts, "Controle", openPanel);
  const popup = create("dialog", document.body, "", "jg-pad-panel jg-pad-item");
  popup.setAttribute("aria-label", "Detalhes do item");
  const itemName = create("strong", popup);
  const itemInfo = create("p", popup);
  const price = create("p", popup);
  const confirmItem = button(popup, "Confirmar", () => {
    const snapshot = detail;
    closeItem();
    if (
      !snapshot ||
      !Z ||
      !y?.alive ||
      !block(nt) ||
      !Aa.contains(snapshot.el) ||
      snapshot.version !== jaguncoStoreVersion
    )
      return;
    const { item, tail, owned } = snapshot;
    if (owned) po(snapshot.equipped ? 0 : item.id, tail);
    else if (!item.dontSell && y.points >= item.price) pu(item.id, tail);
  });
  const cancelItem = button(popup, "Voltar", closeItem);
  const itemHelp = create("small", popup);
  function closeItem() {
    detail = null;
    popup.close();
    stamp = "";
  }
  popup.addEventListener("keydown", e => e.stopPropagation());
  popup.addEventListener("keyup", e => e.stopPropagation());
  popup.addEventListener("cancel", e => {
    e.preventDefault();
    closeItem();
  });
  function inspect(el) {
    const data = jaguncoStoreRows.get(el);
    if (!data) return;
    const { item, tail, owned } = data;
    const equipped = owned && (tail ? y.tailIndex : y.skinIndex) === item.id;
    detail = { el, ...data, equipped, version: jaguncoStoreVersion };
    itemName.textContent = item.name;
    itemInfo.textContent = item.desc || "";
    price.textContent = owned
      ? equipped
        ? "Em uso"
        : "Disponível para equipar"
      : "Saldo de " + y.points + " ouro";
    confirmItem.el.disabled =
      !owned && (item.dontSell || y.points < item.price);
    confirmItem.el.textContent = owned
      ? equipped
        ? "Desequipar"
        : "Equipar"
      : (confirmItem.el.disabled ? "Ouro insuficiente · " : "Comprar por ") +
        item.price +
        " ouro";
    positions.set("details", 0);
    confirmItem.el.title = padNames[profile.ui.accept];
    cancelItem.el.title = padNames[profile.ui.back];
    itemHelp.textContent =
      padNames[profile.ui.accept] +
      " Confirmar · " +
      padNames[profile.ui.back] +
      " Voltar";
    popup.showModal();
  }
  const keyboard = jaguncoNameKeyboard({
    create,
    button,
    profile,
    field: on,
    done: () => {
      positions.set("home-play", 0);
      stamp = "";
    },
  });
  const upgrades = jaguncoCreatePadUpgrades({ create, profile, mark, hint });
  function surface() {
    if (keyboard.open) return "nickname";
    if (settings.open) return capture ? "capture" : "config";
    if (detail && (!block(nt) || !Z || !Aa.contains(detail.el))) closeItem();
    if (detail) return "details";
    if (block(_d) || block(mi) || block(pi) || block(tt)) return "dialog";
    if (u1()) return "popup";
    if (!Z)
      return block(go) && oi.style.display !== "none"
        ? "home-" + Dl
        : "waiting";
    if (!y?.alive) return "waiting";
    if (block(nt)) return "shop";
    if (Ll()) return "menu-" + _l;
    if (Sg()) return "other";
    if (upgrades.choosing()) return "upgrades";
    return "";
  }
  function back(s, all = false) {
    if (s === "nickname") {
      keyboard.cancel();
      return;
    }
    if (s === "home-play") {
      positions.set(s, 0);
      stamp = "";
      return;
    }
    if (s === "capture") {
      cancelCapture();
      return;
    }
    if (settings.open) {
      closePanel();
      if (!all) return;
    }
    if (detail) {
      closeItem();
      if (!all) return;
    }
    if (block(_d)) {
      Gd();
      return;
    }
    if (block(mi)) {
      Cl();
      return;
    }
    if (block(pi)) {
      Mn();
      return;
    }
    if (block(tt)) {
      aa();
      return;
    }
    if (u1()) {
      da();
      if (!all) return;
    }
    if (!Z) {
      so("play");
      return;
    }
    if (block(nt)) {
      uu();
      if (!all && fromMenu) Su("settings");
      fromMenu = false;
    } else if (Ll()) qt();
    else if (Sg()) gu();
  }
  function tabs() {
    return Array.from(ku)
      .filter(visible)
      .map(el => ({ el, run: () => bu(el.dataset.tab) }));
  }
  function options() {
    const rows = [];
    for (const el of Bl.querySelectorAll('input[type="checkbox"]')) {
      const run = jaguncoPadOption.handlers?.get(el);
      if (run && visible(el) && !el.disabled)
        rows.push({ el: el.parentElement, run });
    }
    for (const el of Bl.querySelectorAll(".settingsLink"))
      if (visible(el)) rows.push({ el, run: () => vl(el.dataset.popup) });
    return rows;
  }
  function rows(s) {
    if (s === "nickname") return keyboard.keys;
    if (s === "config" || s === "capture") return entries;
    if (s === "details")
      return confirmItem.el.disabled ? [cancelItem] : [confirmItem, cancelItem];
    if (s === "shop")
      return Array.from(Aa.children)
        .filter(el => jaguncoStoreRows.has(el))
        .map(el => ({ el, run: () => inspect(el) }));
    if (s === "home-play") {
      const nav = [
        { el: ea, run: () => Rl() },
        { el: sl, run: () => Bn() },
      ];
      for (const el of document.querySelectorAll("#menuNav a")) {
        const v = el.dataset.view;
        nav.push({
          el,
          run: () => {
            if (v === "clan") oc();
            else if (v === "friends" && !U.verified())
              Bn("Sign in or sign up to add friends.", () => so("friends"));
            else so(v);
          },
        });
      }
      if (!on.disabled && !on.readOnly)
        nav.push({
          el: on,
          run: () => {
            positions.set("nickname", 0);
            keyboard.show();
          },
        });
      return nav.filter(row => visible(row.el));
    }
    if (s === "home-settings") return [configLink, ...options()];
    if (s === "menu-settings") return [storeLink, configLink, ...options()];
    if (s.startsWith("menu-")) return tabs();
    if (s === "popup") {
      const fields = [];
      for (const node of Cs.querySelectorAll('input[type="checkbox"]')) {
        const run = jaguncoPadOption.handlers?.get(node);
        if (run && visible(node) && !node.disabled)
          fields.push({ el: node.parentElement, run });
      }
      return [
        ...fields,
        { el: document.getElementById("settingsPopupClose"), run: da },
      ];
    }
    return [];
  }
  function select(s, items, index) {
    const n = items.length;
    const pos = n ? (index + n) % n : 0;
    positions.set(s, pos);
    mark(items[pos]?.el);
  }
  function mark(el) {
    if (el === focus) return;
    focus?.classList.remove("jg-pad-focus");
    focus = el;
    if (!focus) return;
    focus.classList.add("jg-pad-focus");
    focus.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "instant",
    });
  }
  function handle(action, index) {
    const s = surface();
    if (
      !s ||
      s === "waiting" ||
      (s === "dialog" && Ds() && action !== "back" && action !== "menu")
    )
      return;
    if (s === "upgrades") {
      upgrades.handle(action);
      return;
    }
    if (action === "menu" || action === "back") {
      back(s, action === "menu");
      return;
    }
    if (action === "bind" && capture) {
      const { group, key } = capture;
      const swap = bindPad(profile, group, key, index);
      capture = null;
      save(
        labels[key] +
          " em " +
          padNames[index] +
          (swap ? ". Trocado com " + labels[swap] + "." : ".")
      );
      return;
    }
    const tab = action === "leftTab" || action === "rightTab";
    const step = ["left", "up", "leftTab"].includes(action) ? -1 : 1;
    if (s === "shop" && tab) {
      if (!nt.firstElementChild.style.display) {
        kg(Dr ? 0 : 1);
        positions.set(s, 0);
        Aa.scrollTop = 0;
      }
      return;
    }
    if (s.startsWith("menu-") && tab) {
      const bar = tabs();
      const next =
        (bar.findIndex(row => row.el.dataset.tab === _l) + step + bar.length) %
        bar.length;
      bar[next]?.run();
      return;
    }
    if (tab || s === "capture") return;
    const items = rows(s);
    const current = Math.min(
      positions.get(s) ?? 0,
      Math.max(0, items.length - 1)
    );
    if (s === "nickname" && action !== "accept") {
      select(s, items, keyboard.move(current, action));
      return;
    }
    if (action === "accept") {
      if (items.length) items[current]?.run();
      else if (s !== "home-play") back(s);
    } else if (items.length) select(s, items, current + step);
    else if (s.startsWith("home-"))
      document
        .querySelector('.menuView[data-view="' + Dl + '"] .viewBody')
        ?.scrollBy(0, step * 90);
  }
  function activate() {
    if (document.activeElement === on) on.blur();
    active = true;
  }
  function idle() {
    upgrades.close();
    upgrades.showGuide(false);
    if (active) {
      active = false;
      mark();
      hint.hidden = true;
      stamp = "";
      nt.querySelector(".jg-pad-tab")?.classList.remove("jg-pad-tab");
    }
  }
  function exit() {
    upgrades.close();
    upgrades.showGuide(false);
    if (keyboard.open) keyboard.cancel();
    if (settings.open) closePanel();
    if (detail) closeItem();
    previousSurface = "";
    fromMenu = false;
    stamp = "";
    positions.clear();
  }
  function render(id) {
    if (device !== id) {
      device = id;
      deviceTitle.textContent = id;
      stamp = "";
    }
    if (!active) return;
    const s = surface();
    const build = !s && Z && y?.buildIndex >= 0;
    const mode = build
      ? y.buildIndex === y.items[0]
        ? "Comer"
        : "Construir"
      : "Atacar";
    upgrades.showGuide(!s);
    upgrades.placeHint(!s);
    const tag = [s, mode, jaguncoStoreVersion, Dr, upgrades.version].join("/");
    if (s === "upgrades") {
      hint.hidden = true;
      upgrades.render();
      stamp = tag;
      return;
    }
    if (stamp === tag) return;
    stamp = tag;
    if (s !== previousSurface) {
      if (s === "shop" && previousSurface !== "details") {
        positions.set(s, 0);
        Aa.scrollTop = 0;
      }
      if (
        s === "menu-settings" &&
        !["config", "popup", "shop"].includes(previousSurface)
      )
        positions.set(s, 0);
      if (!s) {
        fromMenu = false;
        if (Z) positions.set("home-play", 0);
      }
      previousSurface = s;
    }
    const items = rows(s);
    if (s === "shop") {
      Array.from(nt.querySelectorAll(".storeTab")).forEach((el, i) =>
        el.classList.toggle("jg-pad-tab", Dr === i)
      );
    }
    select(
      s,
      items,
      Math.min(positions.get(s) ?? 0, Math.max(0, items.length - 1))
    );
    hint.hidden = !!(
      s === "nickname" ||
      s === "waiting" ||
      settings.open ||
      detail ||
      (!s && !Z)
    );
    hint.replaceChildren();
    const add = (name, action) => {
      const part = create("span", hint);
      create("kbd", part, name);
      part.append(" " + action);
    };
    const ui = profile.ui,
      play = profile.play;
    if (!s) {
      add(padNames[play.attack], mode);
      add(padNames[play.previous] + "/" + padNames[play.next], "Itens");
      add(padNames[play.food], "Comida");
      if (build) add(padNames[play.weapon], "Arma");
      add(padNames[play.shop], "Loja");
      add("Menu", "Opções");
    } else {
      if (items.length) add("✚", "Navegar");
      if (s === "home-play" && !on.disabled && !on.readOnly && visible(on))
        add("↑", "Nome");
      if (
        (s === "shop" && !nt.firstElementChild.style.display) ||
        s.startsWith("menu-")
      )
        add(padNames[ui.leftTab] + "/" + padNames[ui.rightTab], "Abas");
      if (items.length)
        add(padNames[ui.accept], s === "shop" ? "Detalhes" : "Selecionar");
      if (s !== "home-play") add(padNames[ui.back], "Voltar");
      if (Z) add("Menu", "Retomar");
    }
  }
  for (const event of ["keydown", "pointerdown", "touchstart", "wheel"])
    window.addEventListener(event, idle, { capture: true, passive: true });
  let pointerX, pointerY;
  window.addEventListener(
    "pointermove",
    e => {
      if (pointerX !== e.clientX || pointerY !== e.clientY) idle();
      pointerX = e.clientX;
      pointerY = e.clientY;
    },
    { capture: true, passive: true }
  );
  window.addEventListener("gamepaddisconnected", () => {
    device = "";
    if (capture) cancelCapture();
    refresh();
  });
  return { surface, activate, idle, render, profile, handle, exit, upgrades };
}

// Edit a draft only. The native join handler still validates the final name.
function jaguncoNameKeyboard({ create, button, profile, field, done }) {
  const panel = create("dialog", document.body, "", "jg-pad-panel jg-pad-name");
  panel.setAttribute("aria-label", "Nome do jogador");
  const header = create("header", panel);
  create("strong", header, "Nome do jogador");
  button(header, "Cancelar", cancel);
  const preview = create("output", panel);
  const grid = create("div", panel, "", "jg-pad-grid");
  const commands = create("div", panel, "", "jg-pad-commands");
  const help = create("small", panel);
  const letters = Array.from("qwertyuiopasdfghjklçzxcvbnm-_.1234567890");
  let draft = "",
    upper = false;
  function update() {
    preview.textContent =
      (draft || "Digite seu nome") +
      "  ·  " +
      draft.length +
      "/" +
      field.maxLength;
  }
  function append(text) {
    if (draft.length + text.length <= field.maxLength) draft += text;
    update();
  }
  function cancel() {
    panel.close();
  }
  const keys = letters.map(char =>
    button(grid, char, () => append(upper ? char.toUpperCase() : char))
  );
  keys.push(
    button(commands, "Aa", () => {
      upper = !upper;
      letters.forEach((char, i) => {
        keys[i].el.textContent = upper ? char.toUpperCase() : char;
      });
    }),
    button(commands, "Espaço", () => append(" ")),
    button(commands, "Apagar", () => {
      draft = Array.from(draft).slice(0, -1).join("");
      update();
    }),
    button(commands, "Pronto", () => {
      if (!field.disabled && !field.readOnly)
        field.value = draft.trim().slice(0, field.maxLength);
      panel.close();
      done();
    })
  );
  function move(i, action) {
    const row = Math.floor(i / 10),
      col = i % 10;
    if (action === "left" || action === "right") {
      const width = row === 4 ? 4 : 10;
      return row * 10 + ((col + width + (action === "left" ? -1 : 1)) % width);
    }
    const next = (row + (action === "up" ? 4 : 1)) % 5;
    if (next === 4) return 40 + Math.round(col / 3);
    return next * 10 + (row === 4 ? col * 3 : col);
  }
  function show() {
    if (field.disabled || field.readOnly || panel.open) return;
    draft = field.value;
    help.textContent =
      "✚ Navegar · " +
      padNames[profile.ui.accept] +
      " Selecionar · " +
      padNames[profile.ui.back] +
      " Cancelar";
    update();
    panel.showModal();
  }
  panel.addEventListener("keydown", e => e.stopPropagation());
  panel.addEventListener("keyup", e => e.stopPropagation());
  return {
    get open() {
      return panel.open;
    },
    keys,
    show,
    move,
    cancel,
  };
}

// Keep the original upgrade cards and trusted pointer/touch handlers. The
// focused view moves those cards into a panel while the controller owns it.
function jaguncoCreatePadUpgrades({ create, profile, mark, hint }) {
  const panel = create("section", kn.parentElement, "", "jg-pad-upgrade");
  panel.setAttribute("aria-label", "Evoluções");
  const heading = create("strong", panel, "", "jg-pad-upgrade-count");
  const info = create("div", panel, "", "jg-pad-upgrade-info");
  info.setAttribute("aria-live", "polite");
  const name = create("strong", info);
  const description = create("p", info, "", "jg-pad-upgrade-desc");
  const help = create("div", panel, "", "jg-pad-upgrade-help");
  create("span", help, "Direcional / analógico");
  const confirm = create("span", help);
  const confirmButton = create("kbd", confirm);
  confirm.append(" Escolher");
  const cancel = create("span", help);
  const cancelButton = create("kbd", cancel);
  cancel.append(" Voltar");
  const guide = create("span", panel, "", "jg-pad-upgrade-guide");
  const entries = new WeakMap();
  let engaged = false,
    version = 0,
    activeCard,
    displayedCard,
    pendingUntil = 0,
    guideShown = false,
    pendingLayout = false;

  function available() {
    return !!(
      Z &&
      y?.alive &&
      kn.style.display === "block" &&
      kn.firstElementChild
    );
  }
  function cards() {
    return Array.from(kn.children).filter(card => entries.has(card));
  }
  function register(card, item, nativeSelect) {
    const select = () => {
      if (
        !available() ||
        !kn.contains(card) ||
        performance.now() < pendingUntil
      )
        return;
      pendingUntil = performance.now() + 1200;
      nativeSelect();
    };
    entries.set(card, { item, select });
    card.setAttribute("aria-label", item.name);
    return select;
  }
  // Move only while the controller menu is open. CSS and placement of the
  // native mouse/touch HUD therefore stay in effect when it is closed.
  const originalParent = kn.parentNode;
  const afterCards = kn.nextSibling;
  function placeCards() {
    if (engaged || pendingLayout) {
      if (kn.parentNode !== panel) info.before(kn);
    } else if (kn.parentNode === panel) {
      originalParent.insertBefore(kn, afterCards);
    }
    panel.classList.toggle("is-open", engaged);
    panel.classList.toggle("is-pending", pendingLayout && !engaged);
  }
  function close() {
    if (!engaged) return;
    engaged = false;
    placeCards();
    displayedCard = null;
    mark();
    et();
    Du();
  }
  function open() {
    if (!available() || engaged) return;
    engaged = true;
    et();
    pendingLayout = true;
    placeCards();
    activeCard = kn.contains(activeCard) ? activeCard : cards()[0];
    render();
  }
  function refresh() {
    version++;
    pendingUntil = 0;
    activeCard = displayedCard = null;
    if (!available()) {
      close();
      showGuide(false);
    } else {
      updatePrompt();
    }
  }
  function updatePrompt() {
    const message = (guideShown ? "↑ " : "") + "Evoluções · " + y.upgradePoints;
    if (guide.textContent !== message) guide.textContent = message;
  }
  function showGuide(playing) {
    const hasChoices = available();
    const visible = playing && hasChoices && !engaged;
    // Keep the cards in place when the player reaches for the mouse.
    const keepLayout = hasChoices && (pendingLayout || visible);
    if (guideShown === visible && pendingLayout === keepLayout) return;
    guideShown = visible;
    if (hasChoices) updatePrompt();
    if (pendingLayout !== keepLayout) {
      pendingLayout = keepLayout;
      placeCards();
      Du();
    }
  }
  function placeHint(playing) {
    const target =
      playing && pendingLayout && available() ? panel : document.body;
    if (hint.parentElement === target) return;
    if (target === panel) panel.prepend(hint);
    else target.append(hint);
  }
  function render() {
    if (!engaged) return;
    if (!available()) {
      close();
      return;
    }
    activeCard = kn.contains(activeCard) ? activeCard : cards()[0];
    if (activeCard && displayedCard !== activeCard) {
      displayedCard = activeCard;
      const { item } = entries.get(activeCard);
      const title = item.name;
      heading.textContent = "Evoluções · " + y.upgradePoints;
      name.textContent = title.charAt(0).toUpperCase() + title.slice(1);
      description.textContent = item.desc || "";
      mark(activeCard);
      confirmButton.textContent = padNames[profile.ui.accept];
      cancelButton.textContent = padNames[profile.ui.back];
    }
  }
  function handle(action) {
    if (action === "back" || action === "menu") {
      close();
      return;
    }
    if (action === "accept") {
      entries.get(activeCard)?.select();
      return;
    }
    if (!["up", "down", "left", "right"].includes(action) || !activeCard)
      return;
    // Follow the rendered grid, including after a resize or line wrap. Keep
    // focus on an edge if there is no tile in the requested direction.
    const horizontal = action === "left" || action === "right";
    const sign = action === "left" || action === "up" ? -1 : 1;
    const origin = activeCard.getBoundingClientRect();
    let next,
      best = Infinity;
    for (const card of cards()) {
      const target = card.getBoundingClientRect();
      const dx = target.x + target.width / 2 - origin.x - origin.width / 2;
      const dy = target.y + target.height / 2 - origin.y - origin.height / 2;
      const along = (horizontal ? dx : dy) * sign;
      const across = Math.abs(horizontal ? dy : dx);
      if (along < 3 || (horizontal && across > origin.height / 2)) continue;
      const score = horizontal ? along : along * 2 + across;
      if (score < best) {
        next = card;
        best = score;
      }
    }
    if (next) {
      activeCard = next;
      render();
    }
  }
  return {
    available,
    register,
    refresh,
    open,
    close,
    showGuide,
    placeHint,
    render,
    handle,
    choosing: () => engaged && available(),
    get version() {
      return version;
    },
  };
}
