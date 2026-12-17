// v7.9.x M2-1: 技術の見せ方のための読み取り（世界を変えない）。docs/TECH_VIEW_API.md
//   techView(civ, { stateId, field? }) → { stages, lanes, matrix, nodes, edges, totals }
//     matrix[分野][時代段] = { total, adopted, available } … 一覧表（ツリーへのナビ）。500 技術のすべてがどこかのマスに入る
//     nodes … 節点。state: adopted 採用済 ／ available 採用可（前提がそろった）／ locked 前提不足。first: 最初の発見 { stateId, name, year }
//     edges … 前提の辺 { from, to, cross }。cross は分野をまたぐ辺（同じ分野の前提しか描かなかった旧画面の欠点を直す）
//   techPath(civ, stateId, techId) → { needed[], critical[] } … その技術に至るまでの、未採用の前提。critical は最も長い連鎖（最短で届くまでの段数）
import { TREE, NODE, LANES, STAGES } from "../civ/techtree.js";

const VISIBLE = TREE.filter((t) => !LANES.find((l) => l.id === t.lane)?.hidden);
/** 表示用の時代段（v7.9.x M2-1。シミュレーションの stage は変えない）。未来分野は 25 件がすべて stage 12 に積まれ、一覧表の 1 マスに偏る（stage は技術の費用・調整の数に使われるので動かせない）。
 *  表示では、前提の最大の stage の次（前提が 10 段までの技術は 11 段）に置く。ほかの分野は stage のまま */
const maxPreStage = (t) => Math.max(-1, ...t.prereq.map((p) => NODE[p]?.stage ?? -1));
export const viewStageOf = (t) => (t.lane === "future" ? Math.min(t.stage, Math.max(maxPreStage(t) + 1, t.stage - 1)) : t.stage);
export const visibleTechs = () => VISIBLE;
const adoptedOf = (st) => st?.techAdopted ?? {};
const firstOf = (civ, id) => { const f = civ.techFirst?.[id]; if (!f) return null; return { stateId: f.stateId ?? null, name: f.stateId ? civ.states[f.stateId]?.name ?? null : null, year: f.year }; };
export function stateOfTech(st, t) { const A = adoptedOf(st); if (A[t.id] != null) return "adopted"; return t.prereq.every((p) => A[p] != null || !NODE[p]) ? "available" : "locked"; }

export function techView(civ, { stateId = null, field = null } = {}) {
  const st = stateId ? civ.states[stateId] : null, lanes = LANES.filter((l) => !l.hidden), matrix = {}, nodes = [], edges = [];
  for (const l of lanes) matrix[l.id] = STAGES.map(() => ({ total: 0, adopted: 0, available: 0 }));
  let adopted = 0;
  for (const t of VISIBLE) {
    const vs = viewStageOf(t), s = stateOfTech(st, t), cell = matrix[t.lane]?.[vs]; if (cell) { cell.total++; if (s === "adopted") cell.adopted++; else if (s === "available") cell.available++; } if (s === "adopted") adopted++;
    if (field && t.lane !== field) continue;
    nodes.push({ id: t.id, ja: t.ja, lane: t.lane, stage: vs, simStage: t.stage, col: t.col ?? null, state: s, first: firstOf(civ, t.id) });
  }
  const want = (t) => !field || t.lane === field || t.prereq.some((p) => NODE[p]?.lane === field);
  for (const t of VISIBLE) { if (!want(t)) continue; for (const p of t.prereq) { const f = NODE[p]; if (!f || !VISIBLE.includes(f) && f.lane !== t.lane && LANES.find((l) => l.id === f.lane)?.hidden) continue; edges.push({ from: p, to: t.id, cross: f.lane !== t.lane }); } }
  return { stages: [...STAGES], lanes: lanes.map((l) => ({ id: l.id, ja: l.ja, glyph: l.glyph })), matrix, nodes, edges, totals: { all: VISIBLE.length, adopted, cross: edges.filter((e) => e.cross).length } };
}

/** その技術に至る、未採用の前提。needed は全部（浅い順）、critical は最も長い連鎖（段数の目安） */
export function techPath(civ, stateId, techId) {
  const A = adoptedOf(civ.states[stateId]), t0 = NODE[techId]; if (!t0) return { needed: [], critical: [] };
  const depth = new Map(); const walk = (id) => { if (depth.has(id)) return depth.get(id); const t = NODE[id]; if (!t || A[id] != null) { depth.set(id, 0); return 0; } depth.set(id, -1); let d = 1; let best = null; for (const p of t.prereq) { const pd = walk(p); if (pd + 1 > d) { d = pd + 1; best = p; } } depth.set(id, d); chain.set(id, best); return d; };
  const chain = new Map(); walk(techId);
  const needed = [...depth.entries()].filter(([id, d]) => d > 0 && id !== techId).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
  const critical = []; let cur = techId; while (cur && (depth.get(cur) ?? 0) > 0) { critical.push(cur); cur = chain.get(cur) ?? null; } critical.reverse();
  return { needed, critical };
}
