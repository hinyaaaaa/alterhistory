// v7.5 A の画面: 国のカード（外交へ直接・首都へ）／都市の吹き出しはダブルクリックのみ／人物 wiki（ダブルクリック・リンク・戻る・Esc）／国家ページの基礎データと 2 つの出来事一覧／
//   漢字・かな・ローマ字・混在・30 文字の国名が画面から溢れない／パネルの縁（つまみなし）。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page } = await launch({ width: 1280, height: 853 }); const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 300)));
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; }); await page.click("#splash").catch(() => {}); await page.click("#new"); await page.waitForSelector("#gen");
await page.fill("#seed", "e2e-a-ui"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("details.pre summary"); await page.waitForTimeout(200); { const t = await page.textContent("details.pre"); assert.ok(t.includes("年表") && t.includes("人口と氷期の推移"), "先史の観察の節"); assert.ok(!/undefined|NaN|\[object/.test(t), "先史の観察に不正な文字"); assert.equal(await page.locator("details.pre .pre-t").count(), 5); const bx = await page.evaluate(() => { const d = document.querySelector("details.pre"), r = d.getBoundingClientRect(); return [...d.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > r.right + 2 && getComputedStyle(e).overflow === "visible").length; }); assert.equal(bx, 0, "先史の観察が溢れる"); await page.click('details.pre input[type=checkbox] >> nth=0'); await page.waitForTimeout(100); }
await page.click("#delegate"); await page.waitForSelector("#map");
await page.evaluate(() => { window.__v6.run({ type: "time.advance", months: 600 }); window.__v6.run({ type: "clock.setSpeed", speed: 0 }); window.__v6.render(); });
const bad = async (sel, what) => { const t = await page.textContent(sel); assert.ok(!/undefined|\[object|NaN|\bnull\b/.test(t), `${what}に不正な文字: ${t.match(/.{0,20}(undefined|\[object|NaN|null).{0,20}/)?.[0]}`); };
/* 国のカード: 外交（直接）・首都へ */
await page.click('[data-hub="nations"]'); await page.waitForTimeout(150); await page.click(".v-tbl tr.r >> nth=0"); await page.waitForSelector("#cc.on");
const sid = await page.evaluate(() => window.__v6.S.cardId); assert.ok(await page.locator("#card-cap").count() === 1, "首都へ");
await page.click("#card-diplo"); await page.waitForTimeout(300); const dip = await page.evaluate(() => ({ hub: window.__v6.S.hub, b: window.__v6.S.dip?.b })); assert.equal(dip.hub, "diplo"); assert.equal(dip.b, sid, "外交はその国を選んだ状態で開く");
/* 単一クリックでコールアウトは出ない（国のカードは出る）。ダブルクリックで都市の吹き出し */
const pos = await page.evaluate(() => { const S = window.__v6.S, M = S.map, c = S.w.civ, set = Object.values(c.settlements).filter((s) => s.name && S.w.civ.groups[s.groupId]?.stateId).sort((a, b) => b.pop - a.pop)[0]; if (!set) return null; M.view.k = 4; const cen = M.geo.cen, [x, y] = M.proj(cen[set.cell * 2], cen[set.cell * 2 + 1], M.cv.width, M.cv.height); M.view.x = M.cv.width / 2 - x * 4; M.view.y = M.cv.height / 2 - y * 4; M.clamp(); M.draw(); const r = M.cv.getBoundingClientRect(); return { x: r.left + M.cv.width / 2 + (x * 4 + M.view.x - M.cv.width / 2) , y: r.top + M.cv.height / 2 + (y * 4 + M.view.y - M.cv.height / 2) }; });
if (pos) { await page.mouse.click(pos.x, pos.y); await page.waitForTimeout(250); assert.ok(!(await page.evaluate(() => document.getElementById("callout").classList.contains("on"))), "一度のクリックでは吹き出しを出さない"); await page.mouse.dblclick(pos.x, pos.y); await page.waitForTimeout(250); }
/* 担当して、為政者の名前をダブルクリック → 人物ページ（全画面） */
await page.evaluate(() => { const S = window.__v6.S, st = Object.values(S.w.civ.states).filter((s) => s.alive && s.leaderFigureId).sort((a, b) => b.pop - a.pop)[0]; S.hooks.select(st.id); }); await page.waitForSelector("#cc.on");
await page.evaluate(() => { const el = [...document.querySelectorAll("#cc span")].find((e) => e.title?.includes("人物ページ")); el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); }); await page.waitForSelector("#fs.on"); await page.waitForTimeout(200);
const wiki = await page.textContent("#fb"); assert.ok(wiki.includes("関係図") && wiki.includes("家系") && wiki.includes("上下関係") && wiki.includes("関わった出来事"), "人物ページの節"); assert.ok(wiki.includes("役職・経歴"), "役職の欄（B 分野の基盤が統合された v7.5.0 以降は出る）"); await bad("#fb", "人物ページ");
assert.ok((await page.locator("#fb svg.v-pg").count()) === 1, "関係図");
const nodes = await page.locator("#fb svg.v-pg g.v-pn").count(); assert.ok(nodes >= 1);
if (nodes > 1) { await page.evaluate(() => { const g = [...document.querySelectorAll("#fb svg.v-pg g.v-pn")][1]; g.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await page.waitForTimeout(200); const n = await page.evaluate(() => window.__v6.S.personNav); assert.ok(n.stack.length >= 2, "リンクで人物から人物へ"); }
await page.keyboard.press("Escape"); await page.waitForTimeout(250); assert.ok(!(await page.isVisible("#fs")), "Esc で閉じる");
/* 国家ページ: 基礎データ・2 つの出来事一覧 */
await page.evaluate(() => { const S = window.__v6.S; S.screen = { key: "info", id: S.cardId }; S.hooks.panel(); }); await page.waitForSelector("#fs.on"); await page.waitForTimeout(250);
const info = await page.textContent("#fb"); for (const k of ["国の基礎データ", "首都", "面積", "人口密度", "最大都市", "隣国", "歴代の元首", "国家運営の出来事", "その他の出来事"]) assert.ok(info.includes(k), "国家ページに " + k); await bad("#fb", "国家ページ");
await page.keyboard.press("Escape"); await page.waitForTimeout(200);
/* 長い名前・混在の名前が溢れない（国のカード・国家ページ・上部） */
const NAMES = ["大和", "大日本帝国", "東方連合王国", "ゆめみ国", "Новая Русь", "ABC", "あ".repeat(30), "ＡＢＣ東方Новая連合ゆめみ" + "漢".repeat(18)];
for (const nm of NAMES) { await page.evaluate((n) => { const S = window.__v6.S, id = S.cardId; const st = S.w.civ.states[id]; st.name = n; window.__v6.render(); S.hooks.select(id); }, nm); await page.waitForTimeout(120);
  const ov = await page.evaluate(() => { const bad = []; for (const sel of ["#cc", "#lp", "#top"]) { const el = document.querySelector(sel); if (!el) continue; const r = el.getBoundingClientRect(); for (const c of el.querySelectorAll("h3,h4,b,.v-row,.t")) { const q = c.getBoundingClientRect(); if (q.width > 0 && (q.right > r.right + 2 || q.left < r.left - 2) && getComputedStyle(c).overflow !== "hidden") bad.push(sel + " " + c.tagName + " " + c.textContent.slice(0, 12)); } } return bad; }); assert.deepEqual(ov, [], `名前 ${nm} が溢れる`); }
/* パネルの縁: つまみは無く、押すと畳む／開く */
assert.equal(await page.locator("#ph").count(), 0, "つまみは廃止"); await page.click("#pe"); await page.waitForTimeout(400); assert.ok(await page.evaluate(() => document.body.classList.contains("min"))); await page.click("#pe"); await page.waitForTimeout(400);
assert.deepEqual(errs, [], "未処理の例外: " + errs.join(" | ")); await browser.close(); console.log("v750-a-ui e2e OK");
