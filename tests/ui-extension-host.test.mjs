// v7.9: 拡張 UI の窓口（js/ui/v7/host79.js）。拡張が全面画面を登録でき、地図の口を借りても元に戻せる。
import assert from "node:assert/strict";
let JSDOM = null; try { ({ JSDOM } = await import("jsdom")); } catch { /* 無ければ飛ばす */ }
if (!JSDOM) { console.log("=== 拡張 UI の窓口 ===\n  SKIP jsdom が入っていないため飛ばす\n\n全て成功"); process.exit(0); }
const dom = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/" }); globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.localStorage = dom.window.localStorage;
const { S } = await import("../js/ui/v6/store.js");
const { hostApi } = await import("../js/ui/v7/host79.js");
const { screenSpec } = await import("../js/ui/v7/screens.js");
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== 拡張 UI の窓口 ===");
let panels = 0, renders = 0; S.hooks.panel = () => { panels++; }; S.hooks.render = () => { renders++; };
await check("api は固定され、版・画面登録・地図・命令の口がそろっている", () => {
  assert.ok(Object.isFrozen(hostApi)); assert.equal(hostApi.apiVersion, 1);
  for (const k of ["registerScreen", "openScreen", "closeScreen", "rerender", "act", "run", "openDialog", "closeDialog", "notify"]) assert.equal(typeof hostApi[k], "function", k);
  for (const k of ["highlight", "pins", "onPick", "redraw"]) assert.equal(typeof hostApi.map[k], "function", "map." + k);
});
await check("登録した全面画面が screenSpec から引ける。開く・閉じるで S.screen と S.detail が戻る", () => {
  hostApi.registerScreen("x-test", (sc) => ({ key: "x-test", title: "試験", build: () => document.createElement("div"), onClose: () => {}, payload: sc.p }));
  hostApi.openScreen("x-test", { p: 7 }); assert.equal(S.screen.key, "x-test"); assert.equal(screenSpec().payload, 7); assert.ok(panels >= 1);
  S.detail = true; hostApi.closeScreen(); assert.equal(S.screen, null); assert.equal(S.detail, false); assert.ok(renders >= 1);
});
await check("地図の口: onPick は返された関数で元に戻る。pins・highlight は描き直しを呼ぶ", () => {
  let draws = 0; const orig = () => "orig"; S.map = { draw: () => { draws++; }, onPick: orig, pins: null, hl: null };
  const off = hostApi.map.onPick(() => "ext"); assert.notEqual(S.map.onPick, orig); off(); assert.equal(S.map.onPick, orig);
  hostApi.map.pins([{ cell: 1 }]); assert.equal(S.map.pins.length, 1); hostApi.map.pins([]); assert.equal(S.map.pins, null);
  hostApi.map.highlight({ type: "war", id: "w1" }); assert.equal(S.map.hl.id, "w1"); hostApi.map.highlight(null); assert.equal(S.map.hl, null); assert.ok(draws >= 4);
});
if (fails) { console.log(`\n${fails} 件失敗`); process.exit(1); } console.log("\n全て成功");
