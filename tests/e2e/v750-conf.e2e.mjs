// v7.5.0 B3: 戦争ページの「講和会議を招集する」。押すと会議が開き、全画面の題が「〇〇講和会議」になる。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page } = await launch({ width: 1280, height: 853 }); const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "conf-1"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate"); await page.waitForTimeout(500);
const id = await page.evaluate(async () => { const v = window.__v6, S = v.S; v.run({ type: "time.advance", months: 600 }); v.run({ type: "clock.setSpeed", speed: 0 }); const [a, d] = Object.values(S.w.civ.states).filter((s) => s.alive && !s.dependency).sort((x, y) => y.pop - x.pop); v.run({ type: "control.take", stateId: a.id }); a.player = true; (await import("./js/core/wcde/decision-state.js")).decisionsOf(S.w.civ).live = true; // 実際のプレイと同じ: 担当国の勝者には、会議の決断が出る
  const { declareWar } = await import("./js/core/civ/diplomacy.js"); const war = declareWar(S.w.sim.ctx, a, d, { reason: "conquest" }); war.startedAt -= 16; war.score = 45; S.hub = "war"; S.war = war.id; S.hooks.render(); return war.id; });
await page.waitForSelector("#war-convene", { timeout: 10000 }); await page.evaluate(() => document.querySelector("#war-convene").click());
await page.waitForFunction(() => /講和会議/.test(document.querySelector("#fs")?.textContent ?? ""), null, { timeout: 60000, polling: 500 }); // ソフトウェア描画の環境では、決断の窓の描画に 20 秒ほどかかることがある
const st = await page.evaluate((id) => { const w = window.__v6.S.w.civ.wars[id]; return { phase: w.phase, name: w.conf?.name ?? w.peace?.conference ?? null, title: document.querySelector("#fs")?.textContent.slice(0, 40) }; }, id);
assert.ok(st.phase === "conference" && /講和会議$/.test(st.name ?? ""), JSON.stringify(st));
assert.deepEqual(errs, [], "コンソールの未処理例外が無い"); console.log("v750-conf e2e OK", JSON.stringify(st)); await browser.close();
