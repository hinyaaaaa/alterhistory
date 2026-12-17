// v7.9.x M2: ドクトリンの系統の分布を測る。使い方: node tools/doctrine-dist.mjs [シード] [年数] [セル数]
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
const seed = process.argv[2] ?? "ext-1", years = +(process.argv[3] ?? 300), cells = +(process.argv[4] ?? 3000);
const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: cells } }, magic: { enabled: false } }), w = R.w;
dispatch(w, { type: "founding.delegate", authority: A.ADMIN });
const t0 = Date.now(); let left = years * 12; while (left > 0) { const m = Math.min(600, left); if (!dispatch(w, { type: "time.advance", authority: A.ADMIN, months: m }).ok) break; left -= m; }
const alive = Object.values(w.civ.states).filter((s) => s.alive), cnt = {}, tiers = []; let none = 0;
for (const s of alive) { const l = s.military?.doc?.line; if (!l) none++; else cnt[l] = (cnt[l] ?? 0) + 1; const t = Object.keys(s.military?.doctrine?.taken ?? {}).length; tiers.push(t); }
const sw = w.civ.events.filter((e) => e.kind === "doctrine_switched").length;
console.log(JSON.stringify({ seed, years, alive: alive.length, 未選択: none, 分布: cnt, 切替: sw, 平均段: +(tiers.reduce((a, b) => a + b, 0) / Math.max(1, tiers.length)).toFixed(2), 秒: Math.round((Date.now() - t0) / 1000) }));
