// 第1段の計測: 1 か月ごとの所要時間（実時間）と、フェーズ別の内訳を記録し、100 年ごとに「平均・最大・p99・山の月」を JSONL に書く。
// 使い方: node --expose-gc --max-old-space-size=4000 tools/perf-month.mjs <到達年> <シード> <セル数> <出力.jsonl> [resume] [制限秒]
// 300 秒で止められる環境のため、制限秒（既定 240）を超えたら <出力>.ckpt に世界を保存して終了する。resume で続きから。
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { perf } from "../js/core/perf/perf-monitor.js";
import { appendFileSync, writeFileSync, existsSync, readFileSync, renameSync } from "node:fs";
const [target = 300, seed = "perf-1", cells = 3000, out = "/tmp/perf-month.jsonl", mode = "", limit = 240] = process.argv.slice(2);
const CK = out + ".ckpt", resuming = mode === "resume" && existsSync(CK);
if (!resuming) writeFileSync(out, "");
const log = (o) => appendFileSync(out, JSON.stringify(o) + "\n"), mb = (x) => Math.round(x / 1048576);
const T0 = Date.now();
let w, blockMs = [], blockPhase = [], blockOver = [], uiMs = [];
if (resuming) { const s = JSON.parse(readFileSync(CK, "utf8")); w = deserializeWorld(s.world); }
else { const t = performance.now(); ({ w } = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: +cells } } })); dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); log({ t: "create", sec: +((performance.now() - t) / 1000).toFixed(1), cells: +cells, year: w.civ.date.year }); }
const civ = w.civ;
perf.enabled = true; if (process.env.PERF_LABELS) globalThis.__perfLabels = {};
const pct = (a, p) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
const flush = () => {
  if (!blockMs.length) return;
  const ms = blockMs.map((x) => x.ms), sum = ms.reduce((a, b) => a + b, 0);
  // 山: 平均の 3 倍を超えた月。月番号（年内の月）と、その月に最も長かったフェーズを記録
  const mean = sum / ms.length, peaks = blockMs.filter((x) => x.ms > mean * 3).sort((a, b) => b.ms - a.ms).slice(0, 12).map((x) => ({ y: x.y, mo: x.mo, ms: +x.ms.toFixed(1), top: x.top }));
  const byMo = {}; for (const x of blockMs) { (byMo[x.mo] ??= []).push(x.ms); }
  const moMean = Object.fromEntries(Object.entries(byMo).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)]));
  const ph = {}; for (const m of blockPhase) for (const k in m) if (k !== "m" && k !== "total") ph[k] = (ph[k] ?? 0) + m[k];
  const phMean = Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, +(v / blockPhase.length).toFixed(2)]).sort((a, b) => b[1] - a[1]).slice(0, 8));
  const al = Object.values(civ.states).filter((s) => s.alive).length;
  global.gc?.(); const m = process.memoryUsage();
  const avg = (a) => a.length ? +(a.reduce((x, y2) => x + y2, 0) / a.length).toFixed(1) : null; const over = { perAdvanceMs: avg(blockOver), perAdvance108Ms: avg(blockOver) }; log({ t: "block", ui1MonthCall: { mean: avg(uiMs), max: uiMs.length ? +Math.max(...uiMs).toFixed(1) : null }, over: avg(blockOver), y0: blockMs[0].y, y1: blockMs.at(-1).y, n: ms.length, mean: +mean.toFixed(2), p50: +pct(ms, 0.5).toFixed(2), p99: +pct(ms, 0.99).toFixed(2), max: +Math.max(...ms).toFixed(1), peaks, moMean, phMean, states: al, groups: Object.keys(civ.groups).length, rss: mb(m.rss), heap: mb(m.heapUsed) });
  if (globalThis.__perfSlow?.length) { log({ t: "slow", rows: globalThis.__perfSlow.slice(0, 12) }); globalThis.__perfSlow = []; }
  if (globalThis.__perfLabels) { const L = globalThis.__perfLabels, nb = blockMs.length || 1; const rows = Object.entries(L).map(([k, r]) => ({ k, avg: +(r.slice(1).reduce((a, b) => a + b, 0) / nb).toFixed(2), maxMo: +Math.max(...r.slice(1).map((v) => v / (nb / 12))).toFixed(1) })).sort((a, b) => b.avg - a.avg).slice(0, 10); log({ t: "labels", y0: blockMs[0]?.y, rows }); for (const k in L) delete L[k]; }
  blockMs = []; blockPhase = []; blockOver = []; uiMs = [];
};
let n = 0;
// 1 ブロック = 120 か月。先頭 12 か月は画面と同じ clock.run（1 か月ずつ）で進めて「呼び出しごとの固定費」を測り、残り 108 か月は time.advance（まとめ進行）で月の計算そのものを測る。
const monthsOf = (before) => perf.report().months.slice(-before);
while (civ.date.year < +target) {
  if ((Date.now() - T0) / 1000 > +limit) { flush(); writeFileSync(CK + ".tmp", JSON.stringify({ world: serializeWorld(w) })); renameSync(CK + ".tmp", CK); log({ t: "ckpt", year: civ.date.year }); process.exit(0); }
  const y = Math.floor(civ.date.year); let bad = null;
  for (let i = 0; i < 12 && !bad; i++) { const t = performance.now(); const r = dispatch(w, { type: "clock.run", authority: A.ADMIN, months: 1 }); const ms = performance.now() - t; if (!r.ok && r.code !== "news_hold" && r.code !== "decision_hold") bad = r; uiMs.push(ms); if (!r.ok) dispatch(w, { type: "news.ack", authority: A.ADMIN }); }
  if (bad) { flush(); log({ t: "stop", year: civ.date.year, err: JSON.stringify(bad).slice(0, 300) }); break; }
  perf.reset(); perf.enabled = true;
  const t = performance.now(); const r = dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 108, commandId: `p${n++}` }); const wall = performance.now() - t;
  if (!r.ok) { flush(); log({ t: "stop", year: civ.date.year, err: JSON.stringify(r).slice(0, 300) }); break; }
  const ms = monthsOf(108); const sum = ms.reduce((a, m) => a + m.total, 0);
  blockOver.push(wall - sum);
  for (const m of ms) { let top = null, tv = 0; for (const k in m) if (k !== "m" && k !== "total" && m[k] > tv) { tv = m[k]; top = k; } const mi = m.m; blockMs.push({ y, mo: ((mi % 12) + 12) % 12 + 1, ms: m.total, top: top ? `${top}:${tv.toFixed(1)}` : null }); blockPhase.push(m); }
  if (blockMs.length >= 1080) flush();
}
flush(); log({ t: "done", year: civ.date.year, sec: +((Date.now() - T0) / 1000).toFixed(0) });
