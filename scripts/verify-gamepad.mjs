// Exercise the built game on loopback with an isolated, standard Gamepad API fixture.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { once } from "node:events";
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
    APP_SECRET: "local-test-gamepad-only",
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
