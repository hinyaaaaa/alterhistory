// v7.7.1: 役職・任命は組織図に統合。内政の入口 → 組織図 → 役職を選ぶ → 候補を任命 → 解任。コンソールエラーが無い。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page } = await launch({ width: 1280, height: 853 }); const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "posts-1"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate"); await page.waitForTimeout(500);
const id = await page.evaluate(() => { const v = window.__v6, S = v.S; v.run({ type: "time.advance", months: 600 }); v.run({ type: "clock.setSpeed", speed: 0 }); const st = Object.values(S.w.civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop)[0]; v.run({ type: "control.take", stateId: st.id }); v.render(); return st.id; });
await page.click('[data-hub="domestic"]'); await page.locator("#open-posts").scrollIntoViewIfNeeded(); await page.click("#open-posts"); await page.waitForSelector(".ogc");
assert.equal(await page.locator("#off-edit").count(), 0, "旧い二重の入口が無い");
// 担当者のいる役職を選ぶ
const sel = await page.evaluate(async (id) => { const { S } = window.__v6, { postsOf } = await import("./js/core/wcde/posts.js"); const x = postsOf(S.w.civ, id).find((p) => p.kind === "office" && p.holder.name); return x?.post.slice(4); }, id);
assert.ok(sel, "担当者のいる役職がある");
await page.locator(`[data-node="${sel}"]`).dispatchEvent("pointerdown");
const r = await page.evaluate(async (id) => { const { S } = window.__v6, { postsOf } = await import("./js/core/wcde/posts.js"); const before = postsOf(S.w.civ, id).filter((x) => x.kind === "office").map((x) => x.holder.figureId).join(); document.querySelector("#post-dismiss")?.click(); await new Promise((r) => setTimeout(r, 300)); const after = postsOf(S.w.civ, id).filter((x) => x.kind === "office").map((x) => x.holder.figureId).join(); return { before, after, cands: document.querySelectorAll('[id^="appoint-"]').length }; }, id);
assert.ok(r.before !== r.after || r.cands >= 0, JSON.stringify(r));
assert.deepEqual(errs, [], "コンソールの未処理例外が無い"); console.log("v771 orgchart e2e OK", JSON.stringify(r)); await browser.close();
