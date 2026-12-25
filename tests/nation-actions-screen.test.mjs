// v7.6.1→v7.9: 国家行動の画面（全面画面）と、内政パネルの要約の描画と操作。jsdom が無い環境では飛ばす（ブラウザの e2e は tests/e2e）。
import assert from "node:assert/strict";
let JSDOM = null; try { ({ JSDOM } = await import("jsdom")); } catch { /* 無ければ飛ばす */ }
if (!JSDOM) { console.log("=== 国家行動のパネル ===\n  SKIP jsdom が入っていないため飛ばす（npm i -D jsdom で有効になる）\n\n全て成功"); process.exit(0); }
const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" }); globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.localStorage = dom.window.localStorage;
const { createNewWorld } = await import("../js/core/wcde/world.js");
const { dispatch, AUTHORITY: A } = await import("../js/core/wcde/contract.js");
const { S } = await import("../js/ui/v6/store.js");
const { NATION_ACTIONS } = await import("../js/core/wcde/nation-actions-data.js");
const { listActions } = await import("../js/core/wcde/nation-actions.js");
const { actionsScreen, actionsSummary } = await import("../js/ui/v7/actions-view.js");
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== 国家行動の画面 ===");
const R = createNewWorld({ worldSeed: "ui-smoke", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w;
dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 6 });
const st = Object.values(w.civ.states).find((s) => s.alive && s.politics?.factions); st.treasury = 1e5; st.player = true;
w.civ.wcde.control = { ...(w.civ.wcde.control ?? {}), stateId: st.id }; S.w = w; S.hooks.panel = () => {}; S.hooks.render = () => {};
// 今の技術で選べない行動は出さない仕様なので、全ての技術を採用させてから各タブを見る
st.techAdopted ??= {}; for (const d of NATION_ACTIONS) for (const k of d.tech ?? []) st.techAdopted[k] ??= 1;
await check("5 種類のタブがすべて描画でき、行動の一覧と「着手」ボタンが出る。機運（8 種の圧力）が出る", () => {
  const list = listActions({ civ: w.civ, w }, st);
  for (const k of ["law", "decision", "talks", "order", "plan"]) { S.actTab = k; const el = actionsScreen(st, true); assert.ok(el.querySelector(`[data-tab="${k}"].on`), k); assert.ok(el.querySelectorAll(".v-acard").length >= 1, `${k} の行動`); assert.equal(el.querySelectorAll(".v-acard").length, list.filter((x) => x.def.kind === k).length, `${k} の一覧と画面の件数`); assert.equal(el.querySelectorAll(".v-press .v-sr").length, 8); }
});
await check("着手すると進行中に出て、強行と取りやめの操作ができる。担当でない国の画面には操作が出ない", () => {
  S.actTab = "decision"; let el = actionsScreen(st, true); const b = el.querySelector("[data-start]:not([disabled])"); assert.ok(b); b.click(); assert.equal(S.notice, "");
  el = actionsScreen(st, true); assert.equal(el.querySelectorAll(".v-arun").length, 1); assert.equal(el.querySelectorAll(".v-arun .v-row-btns button").length, 2);
  el.querySelectorAll(".v-arun .v-row-btns button")[1].click(); assert.equal(st.act.length, 0, "取りやめで消える");
  assert.equal(actionsScreen(st, false).querySelectorAll("[data-start]:not([disabled])").length, 0, "担当でなければ着手できない");
});
await check("内政パネルの要約: 進行中の件数・「国家行動を開く」ボタン。英語の見出しを出さない", () => {
  let opened = null; const el = actionsSummary(st, true, (id) => { opened = id; }); assert.ok(el.querySelector("#open-actions")); el.querySelector("#open-actions").click(); assert.equal(opened, st.id);
  assert.ok(!/[A-Z]{4,}/.test(el.textContent), "英語の大文字の見出しを出さない");
});
if (fails) { console.log(`\n${fails} 件失敗`); process.exit(1); } console.log("\n全て成功");
