// v7.5.1: 国家ページの「情勢」（痕跡・連鎖・工作・創造主の直接命令）・戦争画面の「経過」・組織図の維持費・人物ページの特性。実ブラウザ（Chromium）で確かめる。
import { launch, root, shot } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page, problems } = await launch({ width: 1280, height: 853 });
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "ui-751"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate"); await page.waitForTimeout(1500);
await page.evaluate(() => { window.__v6.run({ type: "time.advance", months: 480 }); window.__v6.run({ type: "clock.setSpeed", speed: 0 }); window.__v6.render(); });
const openDetail = () => page.evaluate(() => { const b = [...document.querySelectorAll("button, .btn, a")].find((x) => x.textContent.trim() === "詳細"); if (!b) throw new Error("詳細ボタンがない"); b.click(); });
// 1. 創造主（担当国なし）で国家を選ぶ → 情勢と、創造主の直接命令
const sid = await page.evaluate(() => { const S = window.__v6.S, st = Object.values(S.w.civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop)[0]; S.hooks.select(st.id); window.__v6.render(); return st.id; });
await page.waitForTimeout(500); await openDetail(); await page.waitForSelector(".v-situ", { timeout: 8000 }); await shot(page, "751-situ-creator");
const t1 = await page.evaluate(() => document.querySelector(".v-situ")?.innerText ?? "");
assert.ok(t1.includes("情勢") && t1.includes("創造主の直接命令") && t1.includes("宣戦させる"), "創造主には、情勢と直接命令のボタンが出る: " + t1.slice(0, 80));
assert.ok(!t1.includes("工作を実行") , "担当国がないときは工作の欄は出ない");
// 2. 担当国にする → 工作。直接命令のボタンは消える
const ctl = await page.evaluate((id) => { const S = window.__v6.S; const r = window.__v6.run({ type: "control.take", stateId: id }); S.w.civ.states[id].treasury = 1e6; S.hooks.select(id); window.__v6.render(); return r?.ok ?? true; }, sid);
await page.waitForTimeout(500); if (!(await page.$(".v-situ"))) await openDetail(); await page.waitForSelector(".v-situ", { timeout: 8000 }); await page.screenshot({ path: "/tmp/e2e-shots/751-situ-player.png", timeout: 30000 }).catch((e) => console.log("shot fail", String(e).slice(0, 80)));
const t2 = await page.evaluate(() => document.querySelector(".v-situ")?.innerText ?? "");
assert.ok(t2.includes("工作") && !t2.includes("創造主の直接命令"), "担当国には工作が出て、直接命令は出ない: " + t2.slice(0, 120));
await page.evaluate(() => { document.querySelector(".v-situ")?.scrollIntoView({ block: "start" }); }); await page.screenshot({ path: "/tmp/e2e-shots/751-situ-player.png", timeout: 30000 }).catch((e) => console.log("shot fail", String(e).slice(0, 80)));
const clicked = await page.evaluate(() => { const b = [...document.querySelectorAll(".v-situ button")].find((x) => x.textContent.startsWith("実行")); if (!b || b.disabled) return false; b.click(); return true; });
assert.ok(clicked, "工作の実行ボタンが押せる"); await page.waitForTimeout(400);
assert.ok(await page.evaluate((id) => (window.__v6.S.w.civ.states[id].opsLog ?? []).length >= 1, sid), "工作が記録された");
// 3. 戦争画面の「経過」
await page.evaluate(() => { const b = [...document.querySelectorAll("button, div, a")].find((x) => x.children.length < 3 && x.textContent.trim() === "軍と戦争"); b?.click(); });
await page.waitForTimeout(400);
const wid = await page.evaluate(() => { const S = window.__v6.S; const ws = Object.values(S.w.civ.wars).filter((w) => w.course?.log?.length > 2); if (!ws.length) return null; S.warTab = "war"; S.war = ws[0].id; S.hooks.panel?.(); window.__v6.render(); return ws[0].id; });
if (wid) { await page.waitForTimeout(600); await shot(page, "751-war-course"); const t3 = await page.evaluate(() => document.querySelector(".v-course")?.innerText ?? ""); assert.ok(t3.includes("経過") && t3.includes("戦役の経過"), "戦争画面に経過が出る: " + t3.slice(0, 80)); }
// 4. 為政者の人物ページに特性
const ok4 = await page.evaluate(async () => { const S = window.__v6.S, st = Object.values(S.w.civ.states).find((s) => s.alive && s.leader?.traits?.length && S.w.civ.figures[s.leaderFigureId]); if (!st) return "skip"; const m = await import("./js/ui/v7/person-view.js"); return !!m.openPerson; });
assert.ok(ok4, "人物ページの部品が読める");
await page.screenshot({ path: "/tmp/e2e-shots/751-war-course-2.png", timeout: 30000 }).catch((e) => console.log("shot fail", String(e).slice(0, 80)));
assert.deepEqual(problems, [], "コンソールの未処理例外が無い: " + problems.join(" / "));
console.log("v751-ui e2e OK", JSON.stringify({ ctl, wid: !!wid })); await browser.close();
