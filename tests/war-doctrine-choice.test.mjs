// v7.9.x M2-4: ドクトリン系統の選択（決定的・理由つき・偏らない）
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { chooseLine, doctrineInfo, LINES } from "../js/core/wcde/domains/doctrine.js";
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 5).join(" | ")); } };
const R = createNewWorld({ worldSeed: "ext-2", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w;
dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); for (let i = 0; i < 3; i++) assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 1000 }).ok);
const ctx = w.sim.ctx, alive = Object.values(w.civ.states).filter((s) => s.alive);
await check("chooseLine は決定的で、理由（why）を返す。すべての系統の得点がある", () => { for (const s of alive.slice(0, 10)) { const a = chooseLine(ctx, s), b = chooseLine(ctx, s); assert.deepEqual(a, b); assert.ok(a.why.length >= 1); assert.equal(Object.keys(a.scores).length, LINES.length); } });
await check("AI 国は系統を決めている（未選択が過半にならない）。決めた国には理由が残る", () => { const none = alive.filter((s) => !s.military?.doc?.line).length; assert.ok(none * 2 < alive.length, `未選択 ${none}/${alive.length}`); const withLine = alive.filter((s) => s.military?.doc?.line && !s.player); assert.ok(withLine.some((s) => Array.isArray(s.military.doc.why) && s.military.doc.why.length)); });
await check("分布: 最大の系統が全体の 40% 以下（07 §3 の案）。3 系統以上が現れる", () => { const c = {}; for (const s of alive) { const l = s.military?.doc?.line; if (l) c[l] = (c[l] ?? 0) + 1; } const tot = Object.values(c).reduce((a, b) => a + b, 0), mx = Math.max(...Object.values(c)); assert.ok(mx / tot <= 0.4, `最大 ${mx}/${tot} ${JSON.stringify(c)}`); assert.ok(Object.keys(c).length >= 3); });
await check("山の判定: 山国は一部（以前は 9 割が山国になっていた）", () => { const m = alive.map((s) => doctrineInfo(ctx, s).mountain); assert.ok(m.filter((x) => x > 0.8).length < alive.length * 0.6, JSON.stringify(m.map((x) => +x.toFixed(2)))); });
console.log(failed ? `\n${failed} 件失敗` : "\n全て成功"); process.exit(failed ? 1 : 0);
