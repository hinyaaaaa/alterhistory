// 基準線の測定（docs/PERF-7.9-baseline.md の元データ）。
// 使い方: node --expose-gc tools/baseline-7.9.mjs <シード> <セル数> <目標年> <出力.json> [制限秒=240]
//   同じ引数で何度でも起動できる。制限秒で止まり、<出力>.ckpt から続きを走る（1 回の実行が長くなりすぎないように）。
// 記録するもの（年ごと、100 年刻み）:
//   生存国数／戦争（宣戦の数・同時参戦国数の最大・4 か国以上が参戦した戦争の数）／
//   「必ず」義務の参戦率（宣戦の時点で、参戦国が「必ず」で結ばれている同盟の加盟国のうち、実際に同じ戦争に加わった割合。
//   厳密な測定は M3 の危機・連鎖が入ってから取り直す）／
//   ドクトリンの系統の分布（国数・未選択・取得段の平均と最大）／月の処理時間（平均・最大。ms）／メモリ（MB）
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { lineOf, tierOf } from "../js/core/wcde/domains/doctrine.js";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";

const [seed = "ext-1", cells = "3000", target = "500", out = "/tmp/baseline.json", limit = "240"] = process.argv.slice(2);
const CK = out + ".ckpt", T0 = Date.now(), mb = (x) => Math.round(x / 1048576);
let w, meta;
if (existsSync(CK)) { const s = JSON.parse(readFileSync(CK, "utf8")); w = deserializeWorld(s.world); meta = s.meta; }
else {
  ({ w } = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: +cells } } }));
  dispatch(w, { type: "founding.delegate", authority: A.ADMIN });
  meta = { seed, cells: +cells, rows: [], seenWars: [], wars: 0, maxParts: 0, big: 0, mustCalled: 0, mustJoined: 0, ms: [], elapsed: 0 };
}
const civ = w.civ, seen = new Set(meta.seenWars);
const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(p * b.length))] : 0; };

// 新しく現れた戦争を数える（毎月見る）
function pollWars() {
  for (const id in civ.wars ?? {}) {
    if (seen.has(id)) continue; seen.add(id); const war = civ.wars[id], sa = war.sides?.a ?? [], sd = war.sides?.d ?? [], all = new Set([...sa, ...sd]);
    meta.wars++; meta.maxParts = Math.max(meta.maxParts, all.size); if (all.size >= 4) meta.big++;
    for (const al of Object.values(civ.wcde?.alliances?.items ?? {})) {
      if (!al.active) continue; const inWar = al.members.filter((m) => all.has(m)); if (!inWar.length) continue;
      for (const m of al.members) { if (all.has(m)) continue; const obl = al.memberObl?.[m] ?? al.obligation; if (obl === "must") meta.mustCalled++; }
      for (const m of inWar) { const obl = al.memberObl?.[m] ?? al.obligation; if (obl === "must") { meta.mustCalled++; meta.mustJoined++; } }
    }
  }
}
function snapshot() {
  global.gc?.(); const alive = Object.values(civ.states).filter((s) => s.alive), dist = {}, tiers = []; let none = 0;
  for (const s of alive) { const l = lineOf(s); if (!l) { none++; continue; } dist[l] = (dist[l] ?? 0) + 1; tiers.push(tierOf(s)); }
  const m = process.memoryUsage(), ms = meta.ms;
  meta.rows.push({ year: Math.floor(civ.date.year), alive: alive.length, wars: meta.wars, maxParts: meta.maxParts, bigWars: meta.big, mustCalled: meta.mustCalled, mustJoined: meta.mustJoined,
    doctrine: { dist, none, tierAvg: tiers.length ? +(tiers.reduce((a, b) => a + b, 0) / tiers.length).toFixed(2) : 0, tierMax: Math.max(0, ...tiers) },
    monthMs: { mean: +(ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length)).toFixed(2), p95: +pct(ms, 0.95).toFixed(2), max: +Math.max(0, ...ms).toFixed(2) },
    heapMB: mb(m.heapUsed), rssMB: mb(m.rss), elapsedSec: Math.round(meta.elapsed + (Date.now() - T0) / 1000) });
  meta.ms = [];
}
const save = () => { meta.seenWars = [...seen]; meta.elapsed += (Date.now() - T0) / 1000; writeFileSync(CK + ".tmp", JSON.stringify({ world: serializeWorld(w), meta })); renameSync(CK + ".tmp", CK); meta.elapsed -= (Date.now() - T0) / 1000; };
let stoppedEarly = false;
while (Math.floor(civ.date.year) < +target) {
  const y = Math.floor(civ.date.year);
  for (let i = 0; i < 12; i++) { const t = performance.now(); dispatch(w, { type: "time.advance", months: 1, authority: A.ADMIN }); meta.ms.push(performance.now() - t); pollWars(); }
  if (Math.floor(civ.date.year) % 100 === 0 && Math.floor(civ.date.year) !== y) snapshot();
  if ((Date.now() - T0) / 1000 > +limit) { stoppedEarly = true; break; }
}
if (!stoppedEarly && !meta.rows.some((r) => r.year === Math.floor(civ.date.year))) snapshot();
save(); writeFileSync(out, JSON.stringify({ seed: meta.seed, cells: meta.cells, reachedYear: Math.floor(civ.date.year), done: !stoppedEarly, rows: meta.rows }, null, 1));
console.log(stoppedEarly ? "続きがあります" : "完了", "年", Math.floor(civ.date.year), "行", meta.rows.length);
