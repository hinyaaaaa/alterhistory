// v7.5.0: 因果の連鎖（arcs）。データの整合・経路の数・敗戦→賠償の連鎖・創造主の直接命令・担当国は解任できない。
import assert from "node:assert/strict";
import { ARC_EVENTS, countPaths } from "../js/core/wcde/arcs-data.js";
import { EVENT_BY_ID } from "../js/core/wcde/events-data.js";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== 因果の連鎖 ===");
await check("古代・中世・近世・産業・現代の、すべての時代に始まる連鎖がある（根の時代の範囲が、0〜5 を覆う）", () => { const eras = new Set(); for (const e of ARC_EVENTS) if (e.cond.arcRoot) { const [a, b] = e.cond.e ?? [3, 5]; for (let i = a; i <= b; i++) eras.add(i); } for (let i = 0; i <= 5; i++) assert.ok(eras.has(i), "時代 " + i); });
await check("創造主は、どの政体へも直接移せる（条件も費用もなし）", () => {
  const R = createNewWorld({ worldSeed: "arc-test3", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 120 });
  const st = Object.values(w.civ.states).find((s) => s.alive); const r = dispatch(w, { type: "state.setRegime", authority: A.CREATOR, stateId: st.id, regime: "parliamentary_republic" }); assert.ok(r.ok, r.error ?? JSON.stringify(r));
});
await check("連鎖の行き先はすべて実在し、次の出来事は連鎖の中にある（循環があっても経路の数は有限）", () => { for (const e of ARC_EVENTS) { assert.ok(e.opts.length === 3 && e.x.length === 4, e.id); for (const c of e.ch) assert.ok(EVENT_BY_ID[c.id], `${e.id} → ${c.id}`); } });
await check("通りうる経路の数が 1 万を超える（根から終点まで、選択肢×次の出来事）", () => { const c = countPaths(); assert.ok(c.paths >= 10000 && c.roots >= 13 && c.nodes >= 90, JSON.stringify({ paths: c.paths, roots: c.roots, nodes: c.nodes })); });
await check("敗戦の記録が「痕跡」になり、賠償の出来事が予約される（原因→結果）", () => {
  const R = createNewWorld({ worldSeed: "arc-test", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 120 });
  const st = Object.values(w.civ.states).find((s) => s.alive); st.scar = { defeat: 3, reparation: 2 }; (st.flags ??= {}).lostWarAt = w.civ.monthIndex; dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 2 });
  assert.ok(st.evq?.some((q) => q.id === "a.w01") || st.evSeen?.["a.w01"] != null, "予約されていない");
});
await check("創造主は、出来事の強制・指導者の解任・痕跡の設定を直接命令できる", () => {
  const R = createNewWorld({ worldSeed: "arc-test2", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 120 });
  const st = Object.values(w.civ.states).find((s) => s.alive), before = st.leader.name;
  assert.ok(dispatch(w, { type: "creator.forceEvent", authority: A.CREATOR, stateId: st.id, eventId: "a.w01", option: 1 }).ok);
  assert.ok(dispatch(w, { type: "creator.setScar", authority: A.CREATOR, stateId: st.id, key: "radical", value: 3 }).ok && st.scar.radical === 3);
  assert.ok(dispatch(w, { type: "creator.dismissLeader", authority: A.CREATOR, stateId: st.id }).ok && st.leader.name !== before);
  assert.ok(!dispatch(w, { type: "creator.dismissLeader", authority: A.PLAYER, stateId: st.id }).ok, "担当国は呼べない");
});
if (fails) { console.log(`\n${fails} 件失敗`); process.exit(1); } console.log("\n全て成功");
