// v7.9.1 M4: 講和会議の「地図の机」。会議を開き、地図が見えたまま、相手の区画を地図で押して選ぶ（赤く塗る）→ 渡し先 → 見込み → 要求に入れる。
import { launch, root, shot, reporter } from "./lib.mjs";
import { pathToFileURL } from "node:url"; import path from "node:path";
const { browser, page, problems } = await launch({ width: 1280, height: 853 }); const { check, done } = reporter();
page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
await page.goto(pathToFileURL(path.join(root, "index.html")).href); await page.waitForSelector("#new"); await page.evaluate(() => { window.__v6.S.fastStart = true; });
await page.click("#new"); await page.fill("#seed", "conf-1"); await page.selectOption("#cells", "3000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await page.click("#delegate"); await page.waitForTimeout(500);
const ids = await page.evaluate(async () => { const v = window.__v6, S = v.S; v.run({ type: "time.advance", months: 600 }); v.run({ type: "clock.setSpeed", speed: 0 }); const [a, d] = Object.values(S.w.civ.states).filter((s) => s.alive && !s.dependency).sort((x, y) => y.pop - x.pop); v.run({ type: "control.take", stateId: a.id });
  const { declareWar } = await import("./js/core/civ/diplomacy.js"); const war = declareWar(S.w.sim.ctx, a, d, { reason: "conquest" }); war.startedAt -= 16; war.score = 45; S.hub = "war"; S.war = war.id; S.hooks.render(); return { war: war.id, me: a.id, foe: d.id }; });
await page.waitForSelector("#war-convene", { timeout: 10000 }); await page.evaluate(() => document.querySelector("#war-convene").click());
await page.waitForSelector(".v-peace-desk", { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(300); await page.evaluate(() => document.querySelector('#decmodal:not([hidden]) [data-opt="manual"]')?.click()); // 決断の窓が出ていれば「要求を自分で選ぶ」 await page.waitForTimeout(400);
const has = await page.evaluate(() => !!document.querySelector(".v-peace-desk")); check("会議が開き、地図の机が出る", has);
const side = await page.evaluate(() => { const fs = document.querySelector("#fs"); const r = fs?.getBoundingClientRect(); return r ? { w: Math.round(r.width), cls: fs.className } : null; }); check("全面画面は左の側面だけ（地図が右に見える）", side && side.w < 700, JSON.stringify(side));
await shot(page, "v791-desk-1-open");
// 地図で相手の区画を押す → 選ばれる
const pick = await page.evaluate((ids) => { const v = window.__v6, S = v.S, c = S.w.civ, foe = c.states[ids.foe]; const g = Object.values(c.groups).find((x) => x.stateId === ids.foe && x.id !== foe.capitalGroupId); S.map.onPick({ cell: g.cell, group: g, stateId: g.stateId, settlement: null, dbl: false }); return { id: g?.id, n: S.peace?.land?.size ?? 0, ov: (typeof S.map.overlays === "function" ? S.map.overlays() : S.map.overlays)?.length ?? 0 }; }, ids);
await page.waitForTimeout(300); check("地図の区画を押すと選ばれ、地図に塗りが重なる", pick.n === 1 && pick.ov >= 1, JSON.stringify(pick));
const pv = await page.evaluate(() => document.querySelector(".v-pv")?.textContent ?? ""); check("見込みに、区画・人口・渡し先・恨みが出る", /1 区画/.test(pv) && /恨み/.test(pv), pv.slice(0, 160));
await shot(page, "v791-desk-2-picked");
await page.click('[data-to="new"]'); await page.waitForTimeout(250); const pv2 = await page.evaluate(() => document.querySelector(".v-pv")?.textContent ?? ""); check("渡し先を「新しい独立国」にすると、見込みの渡し先が変わる", /新しい独立国/.test(pv2), pv2.slice(0, 160));
await page.click('[data-landkind="plebiscite"]'); await page.waitForTimeout(250); const pv3 = await page.evaluate(() => document.querySelector(".v-pv")?.textContent ?? ""); check("住民投票にすると、投票の見込みが出る", /住民投票の見込み/.test(pv3), pv3.slice(0, 200));
await page.click('[data-landkind="cede"]'); await page.click('[data-to="puppet"]'); await page.waitForTimeout(200);
await page.click("#conf-bid"); await page.waitForTimeout(400); const bids = await page.evaluate((ids) => (window.__v6.S.w.civ.wars[ids.war].conf?.bids ?? []).filter((b) => b.by === ids.me).map((b) => ({ k: b.kind, to: b.to })), ids); check("「要求に入れる」で、渡し先つきの要求が会議に入る", bids.some((b) => b.k === "cede" && b.to === "puppet"), JSON.stringify(bids));
await shot(page, "v791-desk-3-bid");
const lastShot = await page.evaluate(() => !!document.querySelector("#conf-finish")); check("締結ボタンは常に見える", lastShot);
await page.evaluate(() => document.querySelector("#conf-finish").click()); await page.waitForTimeout(600);
const after = await page.evaluate((ids) => ({ phase: window.__v6.S.w.civ.wars[ids.war]?.phase, screen: window.__v6.S.screen?.key ?? null, ov: typeof window.__v6.S.map.overlays === "function" ? window.__v6.S.map.overlays() : null }), ids);
check("締結すると戦争が終わり、画面が閉じ、地図の塗りが消える", after.phase === "ended" && after.screen === null && after.ov === null, JSON.stringify(after));
const fails = done(problems); await browser.close(); process.exit(fails ? 1 : 0);
