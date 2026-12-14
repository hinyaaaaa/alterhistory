// v7.9 追加撮影（国家行動・外交の一覧・戦争中の画面）。画面台帳の自動撮影（docs/UI_AUDIT.md の撮影手順を再現する）。UI を変えたら撮り直して、前後を見比べる。
//   使い方: npm run build && node tests/e2e/screens.mjs [--part=0] [--out=/tmp/screens]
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
const { browser, page, problems } = await launch({ width: 1280, height: 853 });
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


await toScene(); await toWorld(); await take();
if (process.env.ONLY_WAR) { /* 戦争中の画面だけ撮る */ }
await step("domestic", async () => { await page.click('[data-hub="domestic"]'); await page.waitForTimeout(200); await shot("30_domestic_top"); await scrollAll(1); await shot("31_domestic_bottom"); });
await step("actions", async () => { await page.click("#open-actions"); await page.waitForSelector("#fs.on"); await shot("32_actions_law");
  for (const k of ["decision", "talks", "order", "plan"]) { await page.click(`[data-tab="${k}"]`); await shot("33_actions_" + k); } await page.click("#full-close"); await reset(); });
await step("status", async () => { await page.click('[data-hub="status"]'); await shot("34_status"); });
await step("diplo", async () => { await page.click('[data-hub="diplo"]'); await page.waitForTimeout(200); await shot("35_diplo_list"); await page.locator(".v-chip", { hasText: /^戦争中/ }).click().catch(() => {}); await shot("36_diplo_filter"); });
await step("war", async () => {
  const r = await page.evaluate(() => { const S = window.__v6.S, c = S.w.civ, me = c.states[S.w.civ.wcde.control.stateId];
    if ((me.warIds ?? []).length) return "already at war"; const foe = Object.values(c.states).find((x) => x.alive && x.id !== me.id && !(me.warIds ?? []).length && !c.activeTreatyIds.some((i) => { const t = c.treaties[i]; return t.active && ((t.a === me.id && t.b === x.id) || (t.b === me.id && t.a === x.id)); }));
    const d = window.__v6.act({ type: "war.declare", stateId: me.id, target: foe.id, goals: [] }); window.__v6.run({ type: "time.advance", months: 6 }); window.__v6.render(); return JSON.stringify(d).slice(0, 120); });
  log.push("war " + r);
  await page.click('[data-hub="war"]'); await page.waitForTimeout(300); await shot("37_war_hub");
  const row = page.locator("#lpin", { has: page.locator("text=戦争") }).getByText("の役").first(); await row.click().catch(() => {}); await page.waitForTimeout(400); await shot("38_war_detail_top"); await scrollAll(1); await shot("39_war_detail_bottom");
});
await step("declare", async () => { if (await page.locator("#fs.on").count()) { await page.click("#full-close"); await page.waitForFunction(() => !document.querySelector("#fs.on")); } await reset(); page.on("pageerror", (e) => log.push("PAGEERR " + String(e.stack ?? e).slice(0, 500))); await page.evaluate(() => { const S = window.__v6.S, me = S.w.civ.wcde.control.stateId; const c = S.w.civ, t = Object.values(c.treaties ?? {}).find((x) => x.active !== false && x.kind === "nonaggression" && (x.a === me || x.b === me || (x.members ?? []).includes(me))), oid = t ? [t.a, t.b, ...(t.members ?? [])].find((i) => i && i !== me) : null, foes = new Set(Object.values(c.wars).filter((w) => w.status === "active").flatMap((w) => [...w.sides.a, ...w.sides.d])), o = (oid && c.states[oid]) || Object.values(c.states).find((x) => x.alive && x.id !== me && !foes.has(x.id)); try { S.hooks.select(o.id); } catch (e) { window.__err = String(e.stack).slice(0, 600); throw e; } }).catch(async (e) => { log.push("STACK " + (await page.evaluate(() => window.__err))); throw e; });
  await page.waitForSelector("#cc.on"); await shot("40_card_other"); await page.click("#card-war"); await page.getByText("開戦する").waitFor({ timeout: 6000 }).catch(async () => { await shot("41_declare_fail"); }); await page.waitForTimeout(300); await shot("41_declare"); });
await step("treaty", async () => { await reset(); await page.evaluate(() => { const S = window.__v6.S, me = S.w.civ.wcde.control.stateId; const o = Object.values(S.w.civ.states).find((x) => x.alive && x.id !== me); S.hooks.select(o.id); });
  await page.waitForSelector("#cc.on"); await page.click("#card-diplo"); await page.waitForTimeout(400); await shot("42_treaty_cards"); });
await step("peace", async () => { await reset(); await page.evaluate(() => { window.__v6.run({ type: "time.advance", months: 16 }); const S = window.__v6.S, me = S.w.civ.wcde.control.stateId, w = Object.values(S.w.civ.wars).find((x) => x.status === "active"); if (w) window.__v6.act({ type: "conference.convene", stateId: me, warId: w.id }); window.__v6.render(); }); await page.evaluate(() => { const S = window.__v6.S; const w = Object.values(S.w.civ.wars).find((x) => x.status === "active"); if (w) import("/js/ui/v7/war-screens.js").catch(() => {}); });
  await page.click('[data-hub="war"]'); await page.waitForTimeout(300); await page.getByText("の役").first().click().catch(() => {}); await page.waitForTimeout(300);
  const b = page.getByText("講和会議を開く"); if (await b.count()) { await b.first().click(); await page.waitForTimeout(500); await shot("43_peace"); } else await shot("43_peace_not_open"); });
writeFileSync(path.join(out, "index.txt"), log.join("\n"));
console.log(log.join("\n"));
await browser.close();
