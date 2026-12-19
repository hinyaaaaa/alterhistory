// 画面台帳の自動撮影（docs/UI_AUDIT.md の撮影手順を再現する）。UI を変えたら撮り直して、前後を見比べる。
//   使い方: npm run build && node tests/e2e/screens.mjs [--part=1|2|3|4] [--out=/tmp/screens] [--w=1280 --h=853（スマホは --w=390 --h=844）]
//   part 1: 始まり（タイトル・世界設定・モード選択・建国 8 段階）／2: 創造主（入口・表示層・設定・国・技術）
//   part 3: 担当国（入口・外交・戦争・講和・軍団・役職・人物）／4: 通知（結果・できない・決断）
//   画面ごとに 1 枚。撮影が遅い画面があるため、1 枚あたり最大 70 秒待つ。失敗した画面は FAIL と出して続ける。
import { launch, root } from "./lib.mjs";
import { pathToFileURL } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split("=")[1];
const part = Number(arg("part", 0)), out = arg("out", "/tmp/screens");
mkdirSync(out, { recursive: true });
const { browser, page, problems } = await launch({ width: Number(arg("w", 1280)), height: Number(arg("h", 853)) });
const log = [];
const shot = async (n, note = "") => { try { await page.waitForTimeout(350); await page.screenshot({ path: path.join(out, `${n}.png`), timeout: 70000 }); log.push(`ok   ${n} ${note}`); } catch (e) { log.push(`FAIL ${n} ${String(e).slice(0, 50)}`); } };
const step = async (n, fn) => { try { await fn(); } catch (e) { log.push(`ERR  ${n} ${String(e).split("\n")[0].slice(0, 90)}`); } };
await page.emulateMedia({ reducedMotion: "reduce" });
await page.goto(pathToFileURL(path.join(root, "index.html")).href);
await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important}" });
await page.waitForSelector("#new");
const want = (p) => part === 0 || part === p;
const toScene = async () => { await page.evaluate(() => { window.__v6.S.fastStart = true; }); await page.click("#splash").catch(() => {}); await page.click("#new"); await page.waitForSelector("#gen"); await page.fill("#seed", "review-1"); await page.selectOption("#cells", "6000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); };
const toWorld = async () => { await page.click("#delegate"); await page.waitForSelector("#map"); await page.evaluate(() => { window.__v6.run({ type: "time.advance", months: 12 * 300 }); window.__v6.run({ type: "clock.setSpeed", speed: 0 }); window.__v6.render(); }); };
const take = async () => { await page.click('[data-hub="nations"]'); await page.click(".v-tbl tr.r >> nth=0"); await page.waitForSelector("#cc.on"); await page.click("#take"); await page.waitForTimeout(500); };
const other = () => page.evaluate(() => { const S = window.__v6.S, me = S.w.civ.states[S.sel], o = Object.values(S.w.civ.states).find((x) => x.alive && x.id !== S.sel && !(me.relations?.[x.id] >= 20) && !(me.warIds ?? []).length); S.hooks.select(o.id); });
const reset = async () => { await page.evaluate(() => { const S = window.__v6.S; S.war = null; S.screen = null; S.full = null; S.detail = false; window.__v6.render(); }); await page.waitForTimeout(250); };
const scrollAll = (f) => page.evaluate((f) => { document.querySelectorAll("#fs *, #fb, #lpin, #lpin *").forEach((e) => { if (e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== "visible") e.scrollTop = (e.scrollHeight - e.clientHeight) * f; }); }, f);

if (want(1)) {
  await shot("01_title"); await page.click("#splash").catch(() => {}); await page.click("#new"); await page.waitForSelector("#gen"); await shot("02_gen_settings");
  await page.fill("#seed", "review-1"); await page.selectOption("#cells", "6000"); await page.click("#gen"); await page.waitForSelector("#delegate", { timeout: 120000 }); await shot("03_scene_choice");
  await step("found", async () => { await page.click("#found"); await page.waitForTimeout(700); await shot("04_found_1_capital"); await page.mouse.click(832, 551); await page.waitForTimeout(400);
    const next = () => page.locator("button", { hasText: /^次へ$/ }).first(); const go = async () => { await next().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600); };
    await shot("04_found_1b_capital_selected"); await go(); await shot("04_found_2_name"); await go(); await shot("04_found_3_flag"); await go(); await shot("04_found_4_regime");
    await page.locator("button.wcard").first().click(); await go(); await shot("04_found_5_posts"); await go(); await shot("04_found_6_ruler"); await go(); await page.locator("button.wcard").first().click().catch(() => {}); await shot("04_found_7_military"); await go(); await shot("04_found_8_confirm"); });
}
if (want(2)) {
  await toScene(); await toWorld();
  for (const hub of ["nations", "war", "diplo", "chron", "intervene", "world"]) await step("c-" + hub, async () => { await page.click(`[data-hub="${hub}"]`); await shot("10_creator_" + hub); });
  await step("layers", async () => { await page.click("#bl"); await shot("11_layers"); await page.click("#bl"); });
  await step("search", async () => { await page.click("#bs"); await page.fill("#search-q", "ナ"); await shot("12_search"); await page.click("#bs"); });
  await step("gear", async () => { await page.click("#gear"); await shot("13_gearmenu"); for (const [i, n] of [[0, "settings"], [1, "shortcut"], [2, "about"]]) { if (!(await page.isVisible("#gearmenu"))) await page.click("#gear"); await page.locator("#gearmenu button").nth(i).click(); await shot("14_" + n); await page.click("#full-close").catch(() => {}); await page.waitForTimeout(200); } });
  await step("nation", async () => { await page.click('[data-hub="nations"]'); await page.click(".v-tbl tr.r >> nth=0"); await page.waitForSelector("#cc.on"); await shot("15_nation_card"); await page.click("#card-detail"); await page.waitForSelector("#fs.on"); await shot("16_nation_detail"); });
  await step("tech", async () => { await page.click("#go-tech"); await page.waitForSelector(".tv-card"); await shot("17_tech_fields"); await page.click(".tv-card >> nth=2"); await page.waitForSelector(".tv-chip"); await shot("18_tech_field"); await page.locator(".tv-chip").nth(2).click(); await page.waitForSelector(".tv-detail"); await shot("18_tech_detail"); await reset(); });
  await step("intervene", async () => { await page.click('[data-hub="intervene"]'); for (const t of ["世界", "災厄"]) { await page.locator("#lpin button, #lpin [role=tab]", { hasText: new RegExp("^" + t) }).first().click(); await shot("19_intervene_" + t); } });
}
if (want(3)) {
  await toScene(); await toWorld(); await take();
  for (const hub of ["world", "status", "domestic", "war", "diplo", "chron"]) await step("p-" + hub, async () => { await page.click(`[data-hub="${hub}"]`); await page.waitForTimeout(200); await shot("20_player_" + hub); });
  await step("doctrine", async () => { await page.click('[data-hub="domestic"]'); await page.click("#open-doctrine"); await page.waitForSelector("#fs.on"); await shot("21_doctrine"); await reset(); });
  await step("posts", async () => { await page.click('[data-hub="domestic"]'); await page.locator("#open-posts").scrollIntoViewIfNeeded(); await page.click("#open-posts"); await page.waitForSelector(".ogc"); await page.locator(".ogc-n").nth(1).dispatchEvent("pointerdown"); await shot("22_posts"); await page.evaluate(() => document.querySelector(".ogc")?.remove()); await reset(); });
  await step("person", async () => { await page.evaluate(() => { const S = window.__v6.S; S.hooks.select(S.sel); }); await page.click("#card-detail"); await page.waitForSelector("#fs.on"); await page.locator("#fs a.lk").nth(1).click(); await page.waitForTimeout(600); await shot("23_person_a"); await scrollAll(1); await shot("23_person_b"); await reset(); });
  await step("diplo-target", async () => { await other(); await page.locator("#cc button", { hasText: "外交" }).first().click(); await page.waitForTimeout(400); await page.locator("#dp-reconcile").scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); await shot("24_diplo_actions"); });
  await step("declare", async () => { await other(); await page.click("#card-war"); await page.waitForSelector("#declare-go"); await shot("25_declare"); if (await page.locator("#declare-go").isEnabled()) { await page.click("#declare-go"); await page.waitForTimeout(700); await shot("26_war_view"); } else await shot("25_declare_blocked"); /* 不可侵条約の相手には、開戦できない（その画面も撮る） */
    await page.locator("button", { hasText: "参戦を求める" }).first().click(); await shot("27_callarms"); await reset(); });
  await step("peace", async () => { await page.evaluate(() => { const S = window.__v6.S; const w = Object.values(S.w.civ.wars).find((x) => x.status === "active"); S.hooks.openPeace?.(w.id); }); await page.waitForTimeout(500); await shot("28_peace"); await reset(); });
  await step("corps", async () => { await page.click('[data-hub="diplo"]'); await page.click('[data-hub="war"]'); await page.locator("#lpin button", { hasText: "軍団・兵科" }).click(); await shot("29_corps_list"); });
}
if (want(4)) {
  await toScene(); await toWorld(); await take(); await other();
  await step("outcome", async () => { await page.locator("#cc button", { hasText: "外交" }).first().click(); await page.locator("#tp-alliance").scrollIntoViewIfNeeded(); await page.click("#tp-alliance"); await page.waitForTimeout(400); await shot("30_notice_outcome"); });
  await step("blocked", async () => { await other(); await page.click("#card-war"); await page.waitForSelector("#declare-go"); await page.click("#declare-go"); await page.waitForTimeout(600); await shot("31_convene_disabled"); });
  await step("decision", async () => { // 重大ニュース（決断）は、時計を実際に回すと出る（time.advance は決断を飛ばす）。札が出ると時間は止まる
    await reset(); await page.evaluate(() => window.__v6.run({ type: "clock.setSpeed", speed: 4 }));
    await page.waitForFunction(() => !!document.getElementById("newsmodal")?.offsetParent || !!window.__v6.S.w.civ.wcde?.time?.hold, null, { timeout: 120000, polling: 500 });
    await page.waitForTimeout(500); await shot("32_decision"); });
}
writeFileSync(path.join(out, "index.txt"), log.join("\n") + "\n");
console.log(log.join("\n")); if (problems.length) console.log("ページ内の例外:", problems.slice(0, 5));
await browser.close();
