// v7.5.1: 建国の画面（創造主）を実ブラウザで最後まで通す。政体の中身の表示・軍事ドクトリンの選択（部族の総出・柵と砦…）・建国の成功を確かめる。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path"; import assert from "node:assert/strict";
const { browser, page, problems } = await launch({ width: 1280, height: 853 });
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "wiz-751"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate"); await page.waitForTimeout(1200);
await page.evaluate(() => { window.__v6.run({ type: "time.advance", months: 240 }); window.__v6.run({ type: "clock.setSpeed", speed: 0 }); window.__v6.render(); });
const n0 = await page.evaluate(() => Object.values(window.__v6.S.w.civ.states).filter((s) => s.alive).length);
await page.evaluate(() => { window.__v6.S.hub = "intervene"; window.__v6.S.hooks.panel?.(); });
await page.evaluate(() => { const els = [...document.querySelectorAll("button, div, span")].filter((x) => x.children.length === 0 && x.textContent.trim() === "世界"); els[els.length - 1]?.click(); });
await page.waitForTimeout(400);
await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "国をつくる")?.click());
await page.screenshot({ path: "/tmp/e2e-shots/751-wiz-0.png", timeout: 30000 }).catch(() => {});
await page.waitForSelector("#wz-next", { timeout: 8000 });
const seen = []; const text = () => page.evaluate(() => { const nx = document.querySelector("#wz-next"); let el = nx; while (el && el.parentElement && el.innerText.length < 200) el = el.parentElement; return (el ?? document.body).innerText; }); // 次へのボタンから、画面全体の入れ物まで遡る
for (let step = 0; step < 12; step++) {
  const t = await text(); seen.push(t.slice(0, 40).replace(/\n/g, " "));
  if (await page.$("#wz-go")) { await page.screenshot({ path: "/tmp/e2e-shots/751-wiz-confirm.png", timeout: 30000 }).catch(() => {}); break; }
  if (await page.$("#wz-dice-cap")) await page.click("#wz-dice-cap").catch(() => {});
  if (await page.$("[data-regime]")) { await page.click("[data-regime] >> nth=1").catch(() => {}); await page.waitForTimeout(300); const pol = await text(); await page.screenshot({ path: "/tmp/e2e-shots/751-wiz-regime.png", timeout: 30000 }).catch(() => {}); assert.ok(/役職|元首|組織|政体/.test(pol), "政体の中身の紹介が出る: " + pol.slice(0, 300)); }
  if (await page.$("#wz-dice-cands")) { await page.click("#wz-dice-cands").catch(() => {}); await page.waitForTimeout(200); await page.click("[data-cand] >> nth=0").catch(() => {}); }
  if (await page.$("[data-doc]")) { const n = await page.locator("[data-doc]").count(); assert.ok(n >= 3, `軍事ドクトリンの選択肢 ${n}`); const dt = await text(); assert.ok(/総出|柵|優勢|人海|火力|陣地|機動|特殊/.test(dt), "軍事ドクトリンの名前が出る"); await page.screenshot({ path: "/tmp/e2e-shots/751-wiz-doctrine.png", timeout: 30000 }).catch(() => {}); await page.click("[data-doc] >> nth=0"); }
  await page.waitForTimeout(250); const next = await page.$("#wz-next"); if (!next) break; await next.click(); await page.waitForTimeout(350);
}
assert.ok(await page.$("#wz-go"), "確認の画面まで進めた: " + seen.join(" → "));
await page.click("#wz-go"); await page.waitForTimeout(1500);
const r = await page.evaluate(() => { const S = window.__v6.S, al = Object.values(S.w.civ.states).filter((s) => s.alive); return { n: al.length, doc: al.some((s) => s.military?.doc?.line), errs: (document.getElementById("wz-err")?.innerText ?? "") }; });
assert.ok(r.n === n0 + 1, `建国に成功する（${n0}→${r.n}）${r.errs}`);
assert.deepEqual(problems, [], "コンソールの未処理例外が無い: " + problems.join(" / "));
console.log("v751-wizard e2e OK", JSON.stringify({ steps: seen.length, n0, n1: r.n })); await browser.close();
