// 実ゲームと同じ経路（createNewWorld → 委任 → time.advance）で長期を走らせる。再開できる。
//   1 回の呼び出しは「時間の予算」まで進めて保存して終わる（長いランを 300 秒以内の区切りで刻むため）。
//   使い方: node --max-old-space-size=2300 tests/long/run-wcde.mjs <作業フォルダ> [目標年数=5000] [予算秒=230] [セル数=6000] [シード文字列]
//   作業フォルダに state.json（保存）と rows.jsonl（100 年ごとの統計）が残る。目標に着いたら "DONE" と出す。
import { createNewWorld, serializeWorld, deserializeWorld } from "../../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../../js/core/wcde/contract.js";
import { checkWcdeIntegrity } from "../../js/core/wcde/integrity.js";
import { checkCivIntegrity } from "../../js/core/civ/civ-sim.js";
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from "node:fs";
const dir = process.argv[2] ?? "/tmp/run", target = Number(process.argv[3] ?? 5000), budget = Number(process.argv[4] ?? 230) * 1000, cells = Number(process.argv[5] ?? 6000), seed = process.argv[6] ?? "run-5000";
mkdirSync(dir, { recursive: true }); const stateF = dir + "/state.json", rowsF = dir + "/rows.jsonl";
const T0 = Date.now(), mb = () => Math.round(process.memoryUsage().heapUsed / 1048576), yearOf = (c) => Math.floor(c.monthIndex / 12);
let W;
if (existsSync(stateF)) W = deserializeWorld(readFileSync(stateF, "utf8"));
else {
  const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: cells } }, magic: { enabled: true } });
  if (R.ok === false) { console.log("世界生成に失敗", JSON.stringify(R.errors)); process.exit(1); }
  W = R.w; const r0 = dispatch(W, { type: "founding.delegate", authority: A.ADMIN }); if (!r0.ok) { console.log("委任に失敗", JSON.stringify(r0)); process.exit(1); }
}
const civ = W.civ; let seen = existsSync(dir + "/seen.txt") ? Number(readFileSync(dir + "/seen.txt", "utf8")) : 0;
while (yearOf(civ) < target) {
  if (Date.now() - T0 > budget) break;
  const y0 = yearOf(civ), step = Math.min(100 - (y0 % 100), target - y0), t = Date.now();
  const r = dispatch(W, { type: "time.advance", authority: A.ADMIN, months: step * 12 });
  if (!r.ok) { console.log("進行に失敗", y0, JSON.stringify(r).slice(0, 300)); process.exit(2); }
  const y = yearOf(civ); if (y % 100 !== 0 && y !== target) continue;
  const alive = Object.values(civ.states).filter((s) => s.alive);
  const row = { year: y, sec: +((Date.now() - t) / 1000).toFixed(1), alive: alive.length, total: Object.keys(civ.states).length, wars: Object.keys(civ.wars).length, activeWars: (civ.activeWarIds ?? []).length, events: civ.events.length, persons: Object.keys(civ.persons).length, settlements: Object.keys(civ.settlements).length, statePop: Math.round(alive.reduce((a, s) => a + (s.pop ?? 0), 0)), heapMB: mb() };
  const k = {}; for (; seen < civ.events.length; seen++) { const e = civ.events[seen]; k[e.kind] = (k[e.kind] ?? 0) + 1; } row.kinds = k;
  if (y % 500 === 0 || y === target) { const e1 = checkWcdeIntegrity(W.world, civ), e2 = checkCivIntegrity(W.world, civ, { sinceEvent: 0, structure: true }); row.errors = e1.length + e2.length; row.errorSample = [...e1, ...e2].slice(0, 3).map(String); }
  appendFileSync(rowsF, JSON.stringify(row) + "\n"); console.log(JSON.stringify({ ...row, kinds: undefined }));
}
writeFileSync(stateF, serializeWorld(W)); writeFileSync(dir + "/seen.txt", String(seen));
console.log(yearOf(civ) >= target ? "DONE" : "PAUSE", "年", yearOf(civ), "経過", Math.round((Date.now() - T0) / 1000), "s");
