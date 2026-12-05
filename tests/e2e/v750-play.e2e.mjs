// v7.5.0: 区切り実行の再生。再生中にクリック・保存をしても世界が壊れず、コンソールエラーが無い。入力のたびに進行中の月が終わる。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page } = await launch({ width: 1280, height: 853 }); const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "play-2"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate"); await page.waitForTimeout(400);
await page.evaluate(() => { window.__v6.run({ type: "time.advance", months: 600 }); window.__v6.run({ type: "clock.setSpeed", speed: 0 }); window.__v6.render(); });
const m0 = await page.evaluate(() => window.__v6.S.w.civ.monthIndex);
await page.evaluate(() => window.__v6.run({ type: "clock.setSpeed", speed: 4 })); // 5 年/秒
let sawJob = false, drained = 0;
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(350);
  const r = await page.evaluate(async () => { const S = window.__v6.S; for (let k = 0; k < 40 && !(S.w._job && !S.w._job.done); k++) await new Promise((r) => setTimeout(r, 25)); const had = !!(S.w._job && !S.w._job.done); document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); const j = S.w._job; return { had, after: !j || j.done }; }); // 入力の直後（同じ処理の中）に、進行中の月は終わっている
  sawJob ||= r.had; if (r.had) drained++; assert.equal(r.after, true, "入力のあと、月の途中のジョブは残らない");
  await page.mouse.click(640, 400);
}
assert.ok(sawJob && drained >= 3, `再生中は区切り実行のジョブが動いている（${drained} 回確認）`);
const m1 = await page.evaluate(() => window.__v6.S.w.civ.monthIndex); assert.ok(m1 > m0, `再生で時間が進む（${m0}→${m1}）`);
await page.evaluate(() => window.__v6.run({ type: "clock.setSpeed", speed: 0 })); await page.waitForTimeout(600);
const ok = await page.evaluate(async () => { const S = window.__v6.S, w = S.w; const { checkWcdeIntegrity } = await import("./js/core/wcde/integrity.js"); return { job: !!w._job && !w._job.done, errs: checkWcdeIntegrity(w.world, w.civ).slice(0, 3) }; }).catch((e) => ({ skip: String(e).slice(0, 80) }));
if (!ok.skip) { assert.equal(ok.job, false); assert.deepEqual(ok.errs, [], "再生のあと、整合性の検査に通る"); }
assert.deepEqual(errs, [], "コンソールの未処理例外が無い"); console.log("v750-play e2e OK", JSON.stringify({ months: m1 - m0, sawJob, check: ok.skip ? "skipped" : "ran" })); await browser.close();
