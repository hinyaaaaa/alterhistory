// 世界の動きの比較: 6 つの種で N 年進め、戦争数・生存国数・のべ国数・文化数の平均を出す。結果が変わる改修の前後で比べる。
// 使い方: node --max-old-space-size=3500 tools/cmp-seeds.mjs [年数=150] [種の一覧=a1,a2,a3,a4,a5,a6]   （約 2 分）
// 基準（v7.4.0 + M1、150 年）: 戦争 11.8／生存 16.8／のべ 25.0／文化 191.5（種ごとの戦争数 12,11,12,11,9,16）。種ごとのばらつきは大きい（戦争数は 2〜17）ので、平均と、種ごとの並びの両方を見る。
import { createNewWorld } from "../js/core/wcde/world.js"; import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
const Y = +(process.argv[2] ?? 150), seeds = (process.argv[3] ?? "a1,a2,a3,a4,a5,a6").split(","), rows = [];
for (const s of seeds) { const { w } = createNewWorld({ worldSeed: s, spec: { resolution: { targetCells: 3000 } } }); dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 12 * Y, commandId: "c" });
  const c = w.civ, al = Object.values(c.states).filter((x) => x.alive); rows.push({ wars: Object.keys(c.wars).length, alive: al.length, ever: Object.keys(c.states).length, cult: Object.keys(c.cultures).length }); }
const avg = (k) => (rows.reduce((a, r) => a + r[k], 0) / rows.length).toFixed(1);
console.log(`${Y} 年・${seeds.length} 種の平均: 戦争 ${avg("wars")}／生存 ${avg("alive")}／のべ ${avg("ever")}／文化 ${avg("cult")} | 種ごとの戦争数 ${rows.map((r) => r.wars).join(",")}`);
