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



const fails = [];
const ck = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails.push(name); console.log("  FAIL", name, String(e.message ?? e).slice(0, 200)); } };
await toScene(); await toWorld(); await take();
const st = () => page.evaluate(() => ({ detail: window.__v6.S.detail, screen: window.__v6.S.screen?.key ?? null, fs: document.querySelector("#fs")?.classList.contains("on") }));
await ck("国の詳細 → 技術 → Esc で閉じると、国の詳細のフラグも戻る", async () => {
  await page.click("#card-detail"); await page.waitForSelector("#fs.on");
  await page.getByText("技術ツリー").first().click(); await page.waitForTimeout(300);
  if ((await st()).screen !== "tech") throw new Error("技術が開いていない: " + JSON.stringify(await st()));
  await page.keyboard.press("Escape"); await page.waitForTimeout(300); const s = await st();
  if (s.fs || s.detail || s.screen) throw new Error("閉じていない/フラグが残る " + JSON.stringify(s));
});
await ck("技術を開いて、検索欄に入力中でも Esc で閉じられる", async () => {
  await page.click("#card-detail").catch(() => {}); await page.evaluate(() => { const S = window.__v6.S; S.screen = { key: "tech", id: S.w.civ.wcde.control.stateId }; S.hooks.panel(); });
  await page.waitForSelector("#fs.on"); const inp = page.locator("#fs input").first(); if (await inp.count()) await inp.focus();
  await page.keyboard.press("Escape"); await page.waitForTimeout(300); if ((await st()).fs) throw new Error("閉じていない");
});
await ck("閉じるボタン（タップ）でも閉じられ、技術→国の詳細の往復でもフラグが残らない", async () => {
  await page.evaluate(() => { const S = window.__v6.S; S.screen = { key: "nation", id: S.w.civ.wcde.control.stateId }; S.detail = true; S.hooks.panel(); });
  await page.waitForSelector("#fs.on"); await page.getByText("技術ツリー").first().click(); await page.waitForTimeout(300);
  await page.locator("#fs").getByText("閉じる").first().click(); await page.waitForTimeout(300); const s = await st(); if (s.fs || s.detail) throw new Error(JSON.stringify(s));
});
await browser.close(); console.log(fails.length ? `${fails.length} 件失敗` : "全て成功"); process.exit(fails.length ? 1 : 0);
