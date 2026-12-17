// v7.9.x M3: 危機と戦争の数を測る。使い方: node tools/crisis-dist.mjs [シード] [年数] [セル数] [gate=on|off]
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { crisisX } from "../js/core/wcde/guarantee.js";
import { crisesOf } from "../js/core/wcde/crisis.js";
const seed = process.argv[2] ?? "ext-1", years = +(process.argv[3] ?? 300), cells = +(process.argv[4] ?? 3000), gate = (process.argv[5] ?? "on") === "on";
const w = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: cells } }, magic: { enabled: false } }).w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN });
crisisX(w.civ).gate = gate; crisisX(w.civ).aiOpen = gate; const t0 = Date.now(); let left = years * 12, err = null;
while (left > 0) { const m = Math.min(600, left); const r = dispatch(w, { type: "time.advance", authority: A.ADMIN, months: m }); if (!r.ok) { err = r.error; break; } left -= m; }
const cs = Object.values(crisesOf(w.civ)), by = {}; for (const c of cs) by[c.stage] = (by[c.stage] ?? 0) + 1;
const wars = Object.values(w.civ.wars), big = wars.filter((x) => new Set([...x.sides.a, ...x.sides.d]).size >= 3).length, chain = Math.max(0, ...wars.map((x) => new Set([...x.sides.a, ...x.sides.d]).size));
console.log(JSON.stringify({ seed, years, gate, 戦争: wars.length, 三国以上: big, 最大参戦国: chain, 危機: cs.length, 事由あり: cs.filter((c) => c.driven).length, 緊張から: cs.filter((c) => !c.driven).length, 危機から戦争: cs.filter((c) => c.warId).length, 段階: by, 名前: cs.filter((c) => c.name).map((c) => c.name), 失敗: err, 秒: Math.round((Date.now() - t0) / 1000) }));
