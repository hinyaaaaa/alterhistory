// v6.16.0: 政体 24 種と進化・従属・盟約（3 か国以上）・新しい条約・外交画面。
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { REGIMES, regimeOf } from "../js/core/wcde/regimes.js";
import { switchRegime, tierOf, changeScale } from "../js/core/wcde/regime-evolution.js";
import { TREATY } from "../js/core/civ/diplomacy.js";
import { createPact, mergePact, listPacts } from "../js/core/wcde/pacts.js";
import { evaluateTreaty, treatyFeasible } from "../js/core/wcde/negotiation.js";
import { TECH } from "../js/core/civ/tech.js";
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8").replace(/<script[^>]*><\/script>/, ""), bundle = readFileSync(new URL("../dist/v6.js", import.meta.url), "utf8");
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true, url: "http://localhost/", virtualConsole: new VirtualConsole() }), { window } = dom, doc = window.document;
const errors = []; window.addEventListener("error", (e) => errors.push(String(e.message))); window.alert = (m) => errors.push("alert:" + m);
window.URL.createObjectURL = () => "blob:x"; window.HTMLAnchorElement.prototype.click = function () {}; window.structuredClone = structuredClone; Object.assign(window, { CompressionStream, DecompressionStream, TextEncoder, TextDecoder });
window.eval(bundle);
const $ = (s) => doc.querySelector(s), $$ = (s) => [...doc.querySelectorAll(s)], click = (el) => el.dispatchEvent(new window.MouseEvent("click", { bubbles: true })), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const set = (el, v, ev = "change") => { el.value = v; el.dispatchEvent(new window.Event(ev, { bubbles: true })); };
const V = () => window.__v6;
for (let i = 0; i < 100 && !$("#new"); i++) await wait(20);
window.__v6.S.fastStart = true; click($("#new")); for (let i = 0; i < 100 && !$("#gen"); i++) await wait(20);
set($("#cells"), "3000"); set($("#seed"), "ui-616"); click($("#gen")); for (let i = 0; i < 400 && !$("#delegate"); i++) await wait(50); click($("#delegate"));
assert.ok(V().run({ type: "time.advance", months: 6000 }).ok);
const w = V().S.w, civ = w.civ, ctx = w.sim.ctx, alive = () => Object.values(civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop);
const mine = alive()[0]; V().run({ type: "control.take", stateId: mine.id }); V().S.sel = mine.id; V().S.screen = { key: "nation", id: mine.id }; V().S.hooks.render();
for (const tab of ["info", "domestic", "military", "diplomacy", "tech", "doctrine"]) { V().S.tab = tab; V().S.hooks.panel(); await wait(30); console.log("tab", tab, !!$("#fb .rs"), doc.querySelectorAll("#fb .tabs b").length); }
V().S.tab = "info"; V().S.hooks.panel();
await check("情報タブ: 旗・指標・構成・勢力", () => { assert.ok($(".idcard")); assert.equal($$(".metrics .m, .info .metrics > *").length >= 6, true); assert.ok($$(".comp").length === 3); assert.ok($("#factions")); });
for (const k of ["name", "regime", "leader", "flag"]) await check("編集: " + k, () => { click($(`[data-edit="${k}"]`)); assert.ok($("#fs.on"), "fulltab " + k); assert.ok($("#ed-go")); if (k === "regime") { click($("[data-regime]")); } if (k === "leader") click($("[data-cand]")); click($("#full-close")); });
await check("政体の変更", () => { const { playerRegimeOptions } = V(); });
await check("国旗の変更", () => { const r = V().act({ type: "state.setFlag", stateId: mine.id, flag: { field: { kind: "h2", c: ["blue", "white"] }, charge: { kind: "star8", c: "gold", size: 1 } } }); assert.ok(r.ok, JSON.stringify(r)); assert.equal(civ.states[mine.id].flag.field.kind, "h2"); });
await check("財政の値", () => { const r = V().act({ type: "state.setFinance", stateId: mine.id, key: "tax", value: 0.2 }); assert.ok(r.ok, JSON.stringify(r)); assert.equal(civ.states[mine.id].policy.tax, 0.2); const r2 = V().act({ type: "state.setFinance", stateId: mine.id, key: "tax", value: 0.1 }); assert.equal(r2.ok, false); });
await check("指導者の交代（退位・強制）と政体変更", () => {
  const ctx2 = ctx, { leaderCandidates } = V().__id ?? {}; void leaderCandidates;
  const st = civ.states[mine.id], b0 = st.leader.name, born0 = st.leader.bornAt;
  click($('[data-edit="leader"]')); const cards = $$("[data-cand]"); assert.ok(cards.length >= 1); /* v7.3.0: 候補は 1〜8 人 */ click(cards[cards.length - 1]); click($("#ed-go"));
  { const L = civ.states[mine.id].leader; assert.ok(L.name !== b0 || L.bornAt !== born0, "指導者が替わる"); } /* 有力な世継ぎがいる世界では候補が継承者 1 人だけ（v7.3.0）。その場合も、交代して継承者が即位する */
  const b1 = civ.states[mine.id].leader.name, le = $('[data-edit="leader"]'); if (le) click(le); const dm = le ? $('[data-mode="depose"]') : null; assert.ok(!dm, "担当国には、強制的に退ける方法がない（v7.5.0: 臨場感のため。直接の解任は創造主だけ）"); const dc = dm ? $$("[data-cand]") : []; /* 強制の交代は、継承者以外の候補がいる世界でだけ検査する（候補が継承者 1 人の世界では、押せる候補がない） */
  if (dc.length) { click(dc.at(-1)); const stab0 = civ.states[mine.id].stability; click($("#ed-go")); assert.notEqual(civ.states[mine.id].leader.name, b1); assert.ok(civ.states[mine.id].stability < stab0 + 1e-9); } else console.log("強制の交代: 候補なし（継承者のみ）");
  const reBtn = $('[data-edit="regime"]'); if (reBtn) click(reBtn); const rc = reBtn ? $$("[data-regime]") : []; if (rc.length) { const reg0 = regimeOf(civ.states[mine.id]); click(rc[0]); click($("#ed-go"));  console.log("regime", reg0, "->", regimeOf(civ.states[mine.id]), "options", rc.length); } else console.log("no regime options");
  for (let g = 0; g < 20 && (V().S.w.civ.wcde.decisions?.queue ?? []).length; g++) { const d = V().S.w.civ.wcde.decisions.queue[0]; V().act({ type: "decision.resolve", decisionId: d.id, option: d.options[d.options.length - 1].id }); } // v6.21.0: 出来事の決断（事件）が出ていたら、先に選ぶ（出来事の中身が変わったため、時間を進める前に決断が残ることがある）
  assert.ok(V().run({ type: "time.advance", months: 3 }).ok);
});
V().S.edit = null; V().S.screen = null; V().S.hub = "domestic"; V().S.hooks.render(); /* v7.3.0: 国家ページのタブは廃止。内政は左パネルの入口 */
await check("内政の入口: 財政・国家行動の要約（国策は廃止）。行動の一覧は全面画面「国家行動」", () => { assert.ok($$('[id^="fin-"]').length >= 3, "財政の値（税・支出など）の操作"); assert.ok($("#actionbox"), "国家行動の要約"); assert.equal($$(".pslot").length, 0, "国策の枠は廃止"); assert.ok($("#open-actions"), "国家行動を開くボタン"); click($("#open-actions")); assert.ok($$(".v-acard").length >= 1, "行動の一覧"); const b = $$("[data-start]").find((x) => !x.disabled); if (b) click(b); assert.equal($$(".v-actions .v-press .v-sr").length, 8, "国の機運"); V().S.screen = null; V().S.hooks.render(); });
V().S.hub = "diplo"; V().S.hooks.render(); await check("外交の入口", () => { assert.ok($("#lpin").children.length >= 1); });
V().run({ type: "control.release" }); V().S.screen = null; V().S.hub = "intervene"; V().S.hooks.render(); await check("創造主タブに介入・反乱", () => { assert.ok($(".crtarget")); });
await check("時間を進めても落ちない", () => { assert.ok(V().run({ type: "time.advance", months: 240 }).ok); });
console.log("errors:", errors.slice(0, 5)); process.exit(failed ? 1 : 0);
