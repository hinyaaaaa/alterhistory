// v7.5.0 B1: 役職・任命の全画面。開く→候補を任命する→官制のタブで組み替えの画面が出る。コンソールエラーが無い。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page } = await launch({ width: 1280, height: 853 }); const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "posts-1"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate");
await page.waitForTimeout(500);
const id = await page.evaluate(() => { const v = window.__v6, S = v.S; v.run({ type: "time.advance", months: 600 }); v.run({ type: "clock.setSpeed", speed: 0 }); const st = Object.values(S.w.civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop)[0]; v.run({ type: "control.take", stateId: st.id }); v.run({ type: "time.advance", months: 24 }); return st.id; });
await page.evaluate((id) => { const S = window.__v6.S; S.pst = { tab: "appoint", sel: null }; S.screen = { key: "posts", id }; S.hooks.panel(); }, id);
await page.waitForSelector('[id^="appoint-"]', { timeout: 10000 });
const before = await page.evaluate((id) => { const { S } = window.__v6, st = S.w.civ.states[id], e = st.offices.find((x) => x.figureId); return { n: document.querySelectorAll('[id^="post-off:"]').length, cands: document.querySelectorAll('[id^="appoint-"]').length, title: document.querySelector("#fs")?.textContent.includes("役職と任命") }; }, id);
assert.ok(before.n >= 3 && before.cands >= 1 && before.title, JSON.stringify(before));
const r = await page.evaluate(async (id) => { const { S } = window.__v6, { postsOf } = await import("./js/core/wcde/posts.js"); const sel = S.pst.sel ?? postsOf(S.w.civ, id)[0].post, h0 = postsOf(S.w.civ, id).find((x) => x.post === sel).holder.figureId; document.querySelector('[id^="appoint-"]').click(); await new Promise((r) => setTimeout(r, 200)); const h1 = postsOf(S.w.civ, id).find((x) => x.post === sel).holder.figureId; return { h0, h1, errs: S.notice }; }, id);
assert.ok(r.h1 && r.h1 !== r.h0, "候補を押すと、その席の保有者が代わる " + JSON.stringify(r));
const stable = await page.evaluate(async () => { const b = document.querySelector('[data-tab="offices"]'); b.__m = 1; await new Promise((r) => setTimeout(r, 600)); return document.querySelector('[data-tab="offices"]')?.__m === 1; }); assert.ok(stable, "タブが描き直され続けない");
 // 入場アニメーションが終わるのを Playwright が待ち続けるため、DOM の click で押す
await page.evaluate(() => document.querySelector('[data-tab="offices"]').click());await page.waitForSelector("#off-edit", { timeout: 5000 });
const ok = await page.evaluate(async () => { const { S } = window.__v6, { checkWcdeIntegrity } = await import("./js/core/wcde/integrity.js"); return checkWcdeIntegrity(S.w, S.w.civ).length; }); assert.equal(ok, 0, "整合性の検査に通る");
assert.deepEqual(errs, [], "コンソールの未処理例外が無い"); console.log("v750-posts e2e OK", JSON.stringify(before)); await browser.close();
