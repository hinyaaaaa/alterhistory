// v7.5 A 分野: 出来事の連鎖の取り出し口。連鎖 = chain: { id, stage, prev, causes }（スキーマは A_INSTRUCTIONS §B-3-2 で固定。戦争・講和・同盟の連鎖は B 分野が同じ形で作る）。
//   画面（年表・人物・国家ページ）は、ここから「前兆→経過→山場→結果」と、原因・結果を辿る。世界は変えない（読むだけ）。
//   古い出来事は確率的に失われる（archive.js）。失われた部分は null と lost: true で返し、壊れない（画面は「記録が失われた」と書く）。
import { findRecord, iterRecords, inLiveRange } from "../civ/archive.js";
import { CHAIN_STAGES } from "../civ/events.js";

const SPAN = 360; // 連鎖の探索の幅（か月）。連鎖は数か月〜数年で終わる。30 年先までを見る
export const STAGE_JA = Object.freeze({ omen: "前兆", progress: "経過", climax: "山場", outcome: "結果" });
const tOf = (r) => r.t ?? (r.date ? r.date.year * 12 + (r.date.month ?? 0) : 0);
const live = (civ, id) => civ.events.find((e) => e.eventId === id) ?? null;
const rec = (civ, id) => { try { return findRecord(civ, id) ?? null; } catch { return null; } };

/** 原因の出来事（直接）。各要素: { id, relation, basis, record（失われたら null）, lost（資料が失われた）} */
export function causesOf(civ, eventId) {
  const r = rec(civ, eventId); if (!r) return [];
  return (r.causes ?? []).map((c) => { const x = rec(civ, c.targetId); return { id: c.targetId, relation: c.relation, basis: c.basis, record: x, lost: !x && !inLiveRange(civ, c.targetId) }; });
}
/** 結果の出来事（この出来事を原因に持つもの。時間順）。直近 30 年の資料から探す */
export function effectsOf(civ, eventId) {
  const r = rec(civ, eventId); if (!r) return [];
  const t0 = tOf(r), out = [];
  for (const x of iterRecords(civ, { from: t0, to: t0 + SPAN })) if (x.eventId !== eventId && (x.causes ?? []).some((c) => c.targetId === eventId)) out.push(x);
  return out.sort((a, b) => tOf(a) - tOf(b) || (a.eventId < b.eventId ? -1 : 1));
}
/** 連鎖の起点（最初の出来事）の ID。chain.id があればそれ、なければ直接の原因をさかのぼる */
function rootOf(civ, eventId) {
  let id = eventId, guard = 0;
  for (;;) {
    const r = rec(civ, id); if (!r) return id; if (r.chain?.id) return r.chain.id;
    const c = (r.causes ?? []).find((x) => x.relation === "caused_by" && x.basis === "direct"); if (!c || guard++ > 30) return id; id = c.targetId;
  }
}
/** 連鎖（前後を含む）。戻り値: { id（起点の ID）, members（時間順の記録）, stages: { omen, progress, climax, outcome }（段階ごとの記録）, missing（失われた原因・直前の出来事の ID）, links: [{ from, to }]（原因 → 結果） } 。出来事が無ければ null。
 *  chain を持たない古い出来事は、直接の原因の関係から辿る */
export function chainOf(civ, eventId) {
  const me = rec(civ, eventId); if (!me) return null;
  const rootId = rootOf(civ, eventId), root = rec(civ, rootId) ?? me, t0 = Math.min(tOf(root), tOf(me)), byId = new Map([[me.eventId, me]]); if (root) byId.set(root.eventId, root);
  const pool = []; for (const x of iterRecords(civ, { from: t0, to: t0 + SPAN })) pool.push(x);
  for (const e of civ.events) if (tOf(e) >= t0 && !pool.some((x) => x.eventId === e.eventId)) { const r = rec(civ, e.eventId); if (r) pool.push(r); } // 作業バッファの記録
  for (const x of pool) if (x.chain?.id === rootId) byId.set(x.eventId, x);
  // chain を持たない記録（古い版・戦争など）は、メンバーを原因にもつものを順に加える
  let grew = true, rounds = 0; while (grew && rounds++ < 12) { grew = false; for (const x of pool) { if (byId.has(x.eventId)) continue; if ((x.causes ?? []).some((c) => c.relation === "caused_by" && c.basis === "direct" && byId.has(c.targetId)) && (x.chain || me.chain === undefined)) { byId.set(x.eventId, x); grew = true; } } }
  const members = [...byId.values()].sort((a, b) => tOf(a) - tOf(b) || (a.eventId < b.eventId ? -1 : 1)), stages = Object.fromEntries(CHAIN_STAGES.map((s) => [s, []])), missing = [], links = [];
  for (const m of members) {
    const st = m.chain?.stage ?? (m.eventId === rootId ? "omen" : "progress"); stages[st]?.push(m);
    for (const id of new Set([m.chain?.prev, ...(m.chain?.causes ?? []), ...(m.causes ?? []).filter((c) => c.basis === "direct").map((c) => c.targetId)].filter(Boolean))) { if (byId.has(id)) links.push({ from: id, to: m.eventId }); else if (!rec(civ, id) && !inLiveRange(civ, id)) missing.push(id); }
  }
  return { id: rootId, members, stages, missing: [...new Set(missing)], links, lost: missing.length > 0 };
}
/** 連鎖の見出し（画面の「前兆 → 経過 → 山場 → 結果」の帯）。段階ごとの件数と、最初・最後の年 */
export const chainSummary = (c) => (c ? { id: c.id, count: c.members.length, stages: CHAIN_STAGES.filter((s) => c.stages[s].length).map((s) => ({ stage: s, ja: STAGE_JA[s], n: c.stages[s].length })), from: c.members[0]?.date?.year ?? null, to: c.members.at(-1)?.date?.year ?? null, lost: c.lost } : null);
