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
// 不可侵条約の相手 → 宣戦画面を開いたときに、理由が先に出て「開戦する」が押せない
const info = await page.evaluate(() => { const S = window.__v6.S, c = S.w.civ, me = c.wcde.control.stateId, ids = c.activeTreatyIds ?? [];
  const t = ids.map((i) => c.treaties[i]).find((x) => x && x.type === "nonaggression" && [x.a, x.b, ...(x.members ?? [])].includes(me)); return { n: ids.length, t: t ? [t.a, t.b] : null, kinds: [...new Set(ids.map((i) => c.treaties[i]?.type))] }; });
log.push("treaties " + JSON.stringify(info));
await step("block", async () => { await page.evaluate(() => { const S = window.__v6.S, c = S.w.civ, me = c.wcde.control.stateId, ids = c.activeTreatyIds ?? [];
    const t = ids.map((i) => c.treaties[i]).find((x) => x && x.type === "nonaggression" && [x.a, x.b, ...(x.members ?? [])].includes(me)); const o = t ? [t.a, t.b].find((i) => i !== me) : null; if (!o) throw new Error("不可侵条約の相手がいない"); S.hooks.select(o); });
  await page.waitForSelector("#cc.on"); await page.click("#card-war"); await page.getByText("開戦する").waitFor({ timeout: 6000 }); await page.waitForTimeout(300); await shot("44_declare_blocked");
  const dis = await page.locator("#declare-go").isDisabled(), why = await page.locator("#declare-why").innerText().catch(() => ""); log.push("blocked disabled=" + dis + " why=" + why); });
await step("peace", async () => { await page.keyboard.press("Escape"); await reset();
  await page.evaluate(() => { const S = window.__v6.S, c = S.w.civ, me = c.wcde.control.stateId; if (!(c.states[me].warIds ?? []).some((i) => c.wars[i]?.status === "active")) { const foe = Object.values(c.states).find((x) => x.alive && x.id !== me && !Object.values(c.wars).some((w) => w.status === "active" && [...w.sides.a, ...w.sides.d].includes(x.id)) && !c.activeTreatyIds.some((i) => { const t = c.treaties[i]; return t.type === "nonaggression" && [t.a, t.b].includes(x.id) && [t.a, t.b].includes(me); })); window.__v6.act({ type: "war.declare", stateId: me, target: foe.id, goals: [] }); }
    const w = Object.values(c.wars).find((x) => x.status === "active" && [...x.sides.a, ...x.sides.d].includes(me)); S.peace = { kind: "white", demands: [], withId: null }; S.screen = { key: "peace", id: me, warId: w.id }; S.hooks.panel(); });
  await page.waitForTimeout(500); await shot("45_peace_offer"); await page.keyboard.press("Escape"); await reset();
  const ok = await page.evaluate(() => { const S = window.__v6.S; let c = S.w.civ; const me = c.wcde.control.stateId, w = Object.values(c.wars).find((x) => x.status === "active" && [...x.sides.a, ...x.sides.d].includes(me));
    for (let i = 0; i < 18; i++) { window.__v6.run({ type: "time.advance", months: 1 }); c = S.w.civ; const r = window.__v6.act({ type: "conference.convene", stateId: me, warId: w.id }); if (r.ok) { S.peace = { kind: "white", demands: [], withId: null }; S.screen = { key: "peace", id: me, warId: w.id }; S.hooks.panel(); return "convened after " + (i + 1); } if (c.wars[w.id].status !== "active") return "war ended"; }
    return "not convened"; });
  log.push("peace " + ok); await page.waitForTimeout(600); await shot("46_conference"); });
writeFileSync(path.join(out, "index.txt"), log.join("\n")); console.log(log.join("\n")); await browser.close();
