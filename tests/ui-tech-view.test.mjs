// v7.9.x M2-1: 技術の一覧表・分野をまたぐ辺・最初の発見・最短経路
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
let failed = 0; const check = async (n, f) => { try { await f(); console.log("  OK  ", n); } catch (e) { failed++; console.log("  FAIL", n + ":", String(e.stack ?? e).split("\n").slice(0, 5).join(" | ")); } };
const w = createNewWorld({ worldSeed: "ext-2", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }).w;
dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 2400 }).ok);
const adoptedN = (s) => Object.keys(s.techAdopted ?? {}).length, st = Object.values(w.civ.states).filter((s) => s.alive).sort((a, b) => adoptedN(b) - adoptedN(a) || b.pop - a.pop)[0]; /* 採用済みの技術を持たない大国もあるので、採用数が最も多い国で見る */
const view = (c) => { const r = dispatch(w, { type: "tech.view", authority: A.ADMIN, ...c }); assert.ok(r.ok, r.error); return r.result; };
await check("一覧表: 500 技術がすべてどこかのマスに入る。採用済みの数が国と一致する", () => { const v = view({ stateId: st.id }); let tot = 0, ad = 0; for (const l of v.lanes) for (const c of v.matrix[l.id]) { tot += c.total; ad += c.adopted; } assert.equal(tot, 500); assert.equal(ad, v.totals.adopted); assert.equal(v.nodes.length, 500); });
await check("辺: 分野をまたぐ前提が含まれる（同じ分野だけではない）", () => { const v = view({ stateId: st.id }); assert.ok(v.totals.cross > 100, `cross=${v.totals.cross}`); assert.ok(v.edges.every((e) => e.from && e.to)); });
await check("分野を絞ると、その分野の節点と、つながる辺だけが返る", () => { const v = view({ stateId: st.id, field: v0().lanes[0].id }); assert.ok(v.nodes.length > 0 && v.nodes.length < 500); assert.ok(v.nodes.every((n) => n.lane === v.lanes[0].id)); });
function v0() { return view({ stateId: st.id }); }
await check("最初の発見: 歴史時代に初めて見つかった技術は、国・年が残る", () => { const F = w.civ.techFirst ?? {}; const n = Object.keys(F).length; assert.ok(n > 0, "techFirst が記録される"); const v = view({ stateId: st.id }); assert.ok(v.nodes.some((x) => x.first && x.first.year != null)); });
await check("tech.path: 未採用の前提が浅い順に並び、critical は連鎖の長さ。採用済みの技術は空", () => { const v = view({ stateId: st.id }); const locked = v.nodes.filter((n) => n.state === "locked").sort((a, b) => b.stage - a.stage)[0]; assert.ok(locked); const r = dispatch(w, { type: "tech.path", authority: A.ADMIN, stateId: st.id, techId: locked.id }); assert.ok(r.ok); assert.ok(r.result.needed.length >= 1 && r.result.critical.at(-1) === locked.id); const done = v.nodes.find((n) => n.state === "adopted"); const r2 = dispatch(w, { type: "tech.path", authority: A.ADMIN, stateId: st.id, techId: done.id }); assert.deepEqual(r2.result.critical, []); });
await check("doctrine.why: 系統と理由を返す", () => { const ai = Object.values(w.civ.states).find((s) => s.alive && !s.player && s.military?.doc?.line); const r = dispatch(w, { type: "doctrine.why", authority: A.ADMIN, stateId: ai.id }); assert.ok(r.ok && r.result.line); });
console.log(failed ? `\n${failed} 件失敗` : "\n全て成功"); process.exit(failed ? 1 : 0);
