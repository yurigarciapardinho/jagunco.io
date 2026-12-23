// Exercise the built game on loopback with an isolated, standard Gamepad API fixture.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
await new Promise(resolve => probe.close(resolve));
const base = "http://127.0.0.1:" + port;
const dir = mkdtempSync(join(tmpdir(), "jg-pad-"));
const server = spawn(process.execPath, ["dist/boot.js"], {
  env: {
    PATH: process.env.PATH,
    HOST: "127.0.0.1",
    PORT: String(port),
    DATA_DIR: dir,
    APP_SECRET: randomUUID(),
  },
  stdio: ["ignore", "ignore", "inherit"],
});
let browser, page;
const errors = [];
try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Server stopped");
    try {
      if ((await fetch(base)).ok) break;
    } catch {}
    await delay(150);
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", e => {
    errors.push(e.message);
    console.log(e.stack?.slice(0, 420));
  });
  page.on("requestfailed", r =>
    console.log(
      "request",
      new URL(r.url()).host + new URL(r.url()).pathname.slice(0, 60),
      r.failure()?.errorText
    )
  );
  page.on("response", r => {
    if (r.url().startsWith(base) && r.status() >= 400)
      errors.push(r.status() + " " + new URL(r.url()).pathname);
  });
  await page.addInitScript(() => {
    const pad = {
      id: "Test controller",
      connected: true,
      index: 0,
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      value: () => (pad.connected ? [pad] : []),
    });
    window.fixturePad = pad;
  });
  const frames = async (button, down, n = 3) =>
    page.evaluate(
      async ([b, d, count]) => {
        if (b != null) window.fixturePad.buttons[b] = { pressed: d, value: +d };
        for (let i = 0; i < count; i++)
          await new Promise(requestAnimationFrame);
      },
      [button, down, n]
    );
  const press = async b => {
    await frames(b, true);
    await frames(b, false);
  };
  const focused = () =>
    page
      .locator(".jg-pad-focus")
      .first()
      .evaluate(e => e.innerText.slice(0, 100));
  const hint = () => page.locator(".jg-pad-hint").innerText();
  await page.goto(base);
  await page.locator("#enterGame").waitFor();
  await page.fill("#nameInput", "");
  await frames();
  await press(12);
  assert.ok(await page.locator("#nameInput.jg-pad-focus").isVisible());
  await press(0);
  await press(0);
  await press(15);
  await press(0);
  await press(15);
  await press(0);
  await press(12);
  await press(15);
  await press(15);
  assert.equal(await focused(), "Pronto");
  await press(0);
  assert.equal(await page.inputValue("#nameInput"), "qwe");
  assert.match(await focused(), /Guest/);
  await press(12);
  await press(0);
  await press(0);
  await press(1);
  assert.equal(await page.inputValue("#nameInput"), "qwe");
  console.log("PASS gamepad name, save, cancel and return to Play");
  await press(12);
  assert.match(await focused(), /Settings/);
  await press(0);
  assert.match(await focused(), /Controle/);
  await press(0);
  assert.match(await focused(), /Atacar/);
  await press(1);
  await press(13);
  const native = page.locator("#nativeResolution");
  const original = await native.isChecked();
  await press(0);
  assert.equal(await native.isChecked(), !original);
  await press(0);
  await press(1);
  await press(13);
  await press(13);
  assert.match(await focused(), /Guest/);
  console.log("PASS home, controller settings and resolution toggle");
  await press(0);
  await page.waitForSelector("body.inGame", { timeout: 18000 });
  await frames(null, false, 8);
  await page
    .locator(".jg-pad-hint:visible")
    .filter({ hasText: "Atacar" })
    .waitFor();
  assert.match(await hint(), /RT Atacar/);
  await press(2);
  await page.locator(".jg-pad-hint").filter({ hasText: "Comer" }).waitFor();
  await press(1);
  await page.locator(".jg-pad-hint").filter({ hasText: "Atacar" }).waitFor();
  console.log("PASS guest, contextual hints, food and return to weapon");
  await press(3);
  assert.match(await focused(), /Equip/);
  await press(5);
  assert.match(await focused(), /Buy/);
  await press(0);
  assert.match(
    await page.locator("dialog[open]").innerText(),
    /Ouro insuficiente/
  );
  assert.equal(
    await page.locator("dialog[open] button").first().isDisabled(),
    true
  );
  await press(1);
  await press(4);
  await press(9);
  assert.match(await hint(), /Atacar/);
  console.log("PASS Y shop, category change, blocked purchase and resume");
  await press(9);
  assert.equal(await focused(), "Loja");
  await press(0);
  assert.match(await focused(), /Equip/);
  await press(0);
  assert.match(await page.locator("dialog[open]").innerText(), /Equipar/);
  await press(0);
  await page
    .locator(".jg-pad-focus .joinAlBtn")
    .filter({ hasText: "Unequip" })
    .waitFor();
  console.log("PASS equip acknowledged", await focused());
  await press(0);
  await press(0);
  await page
    .locator(".jg-pad-focus .joinAlBtn")
    .filter({ hasText: /^Equip$/ })
    .waitFor();
  console.log("PASS unequip acknowledged");
  await press(5);
  assert.match(await focused(), /Buy/);
  await press(1);
  assert.equal(await focused(), "Loja");
  await press(13);
  await press(0);
  assert.match(await focused(), /RT/);
  await press(0);
  await press(6);
  assert.match(await focused(), /LT/);
  await press(1);
  await press(9);
  assert.match(await hint(), /LT Atacar/);
  await page.mouse.move(172, 155);
  await frames();
  assert.ok(await page.locator(".jg-pad-hint").isHidden());
  await press(5);
  assert.ok(await page.locator(".jg-pad-hint").isVisible());
  await page.evaluate(() => (window.fixturePad.connected = false));
  await frames();
  assert.ok(await page.locator(".jg-pad-hint").isHidden());
  await page.evaluate(() => (window.fixturePad.connected = true));
  await frames();
  await press(9);
  assert.equal(await focused(), "Loja");
  console.log("PASS RT to LT, mouse handoff, reconnect");
  await press(9);
  const consoleCommand = async command => {
    const response = await fetch(base + "/admin/console", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: {
        "content-type": "application/json",
        "x-admin-token": readFileSync(join(dir, "admin.token"), "utf8").trim(),
      },
      body: JSON.stringify({ command }),
    });
    assert.equal(response.status, 200);
    const { lines } = await response.json();
    assert.ok(!lines.some(line => line.startsWith("error:")), lines.join(" "));
    return lines;
  };
  await consoleCommand("god qwe on");
  await consoleCommand("age qwe 5");
  const pending = page.locator("#upgradeCounter");
  const panel = page.locator(".jg-pad-upgrade.is-open");
  const cards = page.locator("#upgradeHolder .actionBarItem");
  const selected = () =>
    page.locator("#upgradeHolder .jg-pad-focus").getAttribute("aria-label");
  await cards.first().waitFor();
  assert.match(await pending.textContent(), /\(4\)/);
  const viewportCases = [
    [1366, 768],
    [1024, 600],
    [844, 390],
    [390, 844],
    [320, 540],
  ];
  mkdirSync("verification-shots", { recursive: true });
  for (const [width, height] of viewportCases) {
    await page.setViewportSize({ width, height });
    await press(5);
    const hints = page.locator(
      ".jg-pad-upgrade.is-pending > .jg-pad-hint:visible"
    );
    await hints.waitFor();
    assert.match(await hints.innerText(), /LT|RT/);
    assert.match(await hints.innerText(), /Loja/);
    assert.match(await hints.innerText(), /Itens/);
    await page.locator(".jg-pad-upgrade-guide:visible").waitFor();
    const overlap = async (left, right) => {
      const [a, b] = await Promise.all([
        left.boundingBox(),
        right.boundingBox(),
      ]);
      assert.ok(a && b, "Both elements should be visible");
      return (
        Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 &&
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1
      );
    };
    const previewSize = width > 900 && height > 520 ? 60 : 46;
    for (const card of await cards.all()) {
      const bounds = await card.boundingBox();
      assert.equal(bounds.width, previewSize, "Pending upgrade card width");
      assert.equal(bounds.height, previewSize, "Pending upgrade card height");
      assert.ok(
        !(await overlap(hints, card)),
        "Play hints overlap an upgrade card"
      );
      assert.ok(
        !(await overlap(page.locator(".jg-pad-upgrade-guide"), card)),
        "Guide overlaps a card at " + width
      );
    }
    await page.screenshot({
      path: "verification-shots/upgrade-pending-" + width + ".png",
    });
    await press(12);
    await panel.waitFor();
    assert.ok(await page.locator("#itemInfoHolder").isHidden());
    const inside = await panel.boundingBox();
    assert.ok(
      inside.x >= 0 &&
        inside.y >= 0 &&
        inside.x + inside.width <= width + 1 &&
        inside.y + inside.height <= height + 1
    );
    assert.ok(await page.locator(".jg-pad-hint").isHidden());
    const first = await cards.first().boundingBox();
    assert.ok(
      first.height >= (width > 900 ? 72 : 56),
      "Upgrade card is too small"
    );
    const textSize = await panel
      .locator(".jg-pad-upgrade-desc")
      .evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    assert.ok(textSize >= 16, "Description is too small");
    const help = panel.locator(".jg-pad-upgrade-help");
    for (const card of await cards.all())
      assert.ok(
        !(await overlap(help, card)),
        "Panel guide overlaps a card at " + width
      );
    // Cancel preserves the previous card. Move to the first column before
    // checking that Left stops at the edge.
    for (let i = 0; i < (await cards.count()); i++) await press(14);
    const initial = await selected();
    assert.ok(await panel.locator(".jg-pad-upgrade-desc").innerText());
    await press(14);
    assert.equal(await selected(), initial);
    await press(15);
    assert.notEqual(await selected(), initial);
    if (width === 320) {
      await press(14);
      const top = await selected();
      await press(13);
      assert.notEqual(await selected(), top);
      await press(12);
      assert.equal(await selected(), top);
    }
    await page.screenshot({
      path: "verification-shots/upgrade-after-" + width + ".png",
    });
    await press(1);
    await panel.waitFor({ state: "hidden" });
    await hints.waitFor();
    assert.match(await pending.textContent(), /\(4\)/);
    console.log(
      "PASS upgrade layout, navigation, details and cancel",
      width,
      height
    );
  }
  const playerX = async () => {
    const line = (await consoleCommand("players")).find(value =>
      value.includes(" qwe ")
    );
    const match = /alive at ([\d.]+),/.exec(line ?? "");
    assert.ok(match, "The synthetic player is alive on the test server");
    return Number(match[1]);
  };
  const resumeWithSticks = async button => {
    await consoleCommand("tp qwe 5000 3000");
    const before = await playerX();
    await page.evaluate(closeButton => {
      const pad = window.fixturePad;
      pad.axes = [1, 0, 0, -1];
      // LT is the remapped attack in this browser session.
      pad.buttons[6] = { value: 1, pressed: true };
      pad.buttons[closeButton] = { value: 1, pressed: true };
    }, button);
    try {
      await panel.waitFor({ state: "hidden" });
      await frames(button, false);
      let after = before;
      for (let i = 0; i < 20; i++) {
        after = await playerX();
        if (after > before + 10) break;
        await frames(null, false, 4);
      }
      assert.ok(
        after > before + 10,
        "Server position must change while both sticks stay held: " +
          before +
          " → " +
          after
      );
    } finally {
      await page.evaluate(() => {
        const pad = window.fixturePad;
        pad.axes = [0, 0, 0, 0];
        pad.buttons[6] = { value: 0, pressed: false };
      });
      await frames(button, false);
    }
  };
  await page.setViewportSize({ width: 1366, height: 768 });
  await press(12);
  await panel.waitFor();
  await resumeWithSticks(1);
  assert.match(await pending.textContent(), /\(4\)/);
  console.log("PASS server movement resumes with both sticks held on B");
  await press(12);
  await frames(0, true, 18);
  await panel
    .locator(".jg-pad-upgrade-count")
    .filter({ hasText: "Evoluções · 3" })
    .waitFor();
  await frames(0, false);
  assert.match(await panel.innerText(), /Evoluções · 3/);
  await press(0);
  await panel
    .locator(".jg-pad-upgrade-count")
    .filter({ hasText: "Evoluções · 2" })
    .waitFor();
  await press(0);
  await panel
    .locator(".jg-pad-upgrade-count")
    .filter({ hasText: "Evoluções · 1" })
    .waitFor();
  for (
    let tries = await cards.count();
    !/faster windmill/i.test(await selected()) && tries > 0;
    tries--
  )
    await press(15);
  assert.match(await selected(), /faster windmill/i);
  assert.match(
    await panel.locator(".jg-pad-upgrade-desc").innerText(),
    /more gold/i
  );
  const windmillId = await page
    .locator("#upgradeHolder .jg-pad-focus")
    .getAttribute("id");
  await resumeWithSticks(0);
  console.log(
    "PASS server movement resumes with both sticks held after final confirmation"
  );
  await page
    .locator("#" + windmillId.replace("upgradeItem", "actionBarItem"))
    .waitFor();
  console.log(
    "PASS acknowledged evolution, held A spends one pick, windmill appears in inventory"
  );

  await consoleCommand("age qwe 6");
  await cards.first().waitFor();
  await cards.first().hover();
  await page.locator("#itemInfoHolder.visible").waitFor();
  assert.doesNotMatch(
    await page.locator(".jg-pad-upgrade-guide").textContent(),
    /↑/
  );
  await cards.first().click();
  await cards.first().waitFor({ state: "hidden" });
  console.log("PASS native mouse hover and selection");

  const roster = async () =>
    (await consoleCommand("players"))
      .filter(line => /\balive at\b/.test(line))
      .map(line => /^#\d+/.exec(line)?.[0])
      .filter(Boolean);
  const existingPlayers = new Set(await roster());
  const touch = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  touch.on("pageerror", error => errors.push(error.message));
  try {
    await touch.goto(base);
    await touch.locator("#nameInput").fill("TouchUpgradeQA");
    await touch.locator("#enterGame").tap();
    await touch.locator("body.hud").waitFor();
    const joined = (await roster()).filter(
      player => !existingPlayers.has(player)
    );
    assert.equal(joined.length, 1, "one new guest joined the isolated server");
    await consoleCommand("god " + joined[0] + " on");
    await consoleCommand("age " + joined[0] + " 2");
    const target = touch.locator("#upgradeHolder .actionBarItem").first();
    await target.waitFor();
    const id = await target.getAttribute("id");
    await target.tap();
    await touch.locator("#upgradeCounter").waitFor({ state: "hidden" });
    await touch
      .locator("#" + id.replace("upgradeItem", "actionBarItem"))
      .waitFor();
    console.log("PASS touch evolution and acknowledged inventory");
  } finally {
    await touch.close();
  }
  await page.reload();
  await page.locator("#enterGame").waitFor();
  await frames();
  await press(12);
  await press(12);
  await press(0);
  await press(0);
  assert.match(await focused(), /LT/);
  await press(12);
  await press(12);
  assert.match(await focused(), /Restaurar/);
  await press(0);
  await press(0);
  await press(13);
  await press(13);
  assert.match(await focused(), /RT/);
  console.log("PASS reload and restore defaults");
  assert.deepEqual(errors, []);
} catch (e) {
  if (page)
    console.log(
      await page.evaluate(() => ({
        body: document.body.className,
        focus: document.activeElement.id,
        hint: document.querySelector(".jg-pad-hint")?.outerHTML,
        top: document.body.innerText.slice(0, 340),
      }))
    );
  throw e;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  rmSync(dir, { recursive: true, force: true });
}
