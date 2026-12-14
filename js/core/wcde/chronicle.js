// v7.6.1: 年代記。国の局面・国家行動の出来事を、連鎖ごとに「物語」として読み出す（読むだけ。世界は変えない）。
//   ・1 つの物語 = 1 つの連鎖（前兆 → 経過 → 山場 → 結果）。各段階の本文（何が起きたか）と、国がとった判断を、年とともに並べる。
//   ・古い記録は確率的に失われる（archive.js）。失われた分は、物語の途中が欠けるだけで壊れない（lost: true）。
//   ・国の記憶（st.remembered: 実在の人物の行く末）と伝承（st.legends）も、ここから読む。
import { iterRecords, findRecord } from "../civ/archive.js";
import { TPL_BY_ID, CAST_JA } from "./situations-data.js";
import { ACTION_BY_ID } from "./nation-actions-data.js";
import { LEGEND_JA } from "./legend-names.js";

const yearOf = (r) => r.date?.year ?? Math.floor((r.t ?? 0) / 12);
const KIND = new Set(["situation_stage", "national_action"]);
/** 国の物語（新しい順）。years: 何年さかのぼるか。limit: 件数 */
export function chronicleOf(civ, stateId, { years = 120, limit = 8 } = {}) {
  const t1 = civ.monthIndex, t0 = Math.max(0, t1 - years * 12), pool = new Map();
  const take = (r) => { if (r && KIND.has(r.kind) && (r.participants ?? []).some((p) => p.entityId === stateId) && !pool.has(r.eventId)) pool.set(r.eventId, r); };
  for (const r of iterRecords(civ, { from: t0, to: t1 })) take(r);
  for (const e of civ.events) { const r = findRecord(civ, e.eventId) ?? e; take(r.date ? r : { ...e, date: e.date ?? null }); }
  const by = new Map(); for (const r of pool.values()) { const id = r.chain?.id ?? r.eventId; if (!by.has(id)) by.set(id, []); by.get(id).push(r); }
  const out = [];
  for (const [id, rs] of by) {
    rs.sort((a, b) => (a.t ?? 0) - (b.t ?? 0) || (a.eventId < b.eventId ? -1 : 1)); const first = rs[0], tpl = TPL_BY_ID[first.facts?.templateId], act = ACTION_BY_ID[first.facts?.key];
    const lines = rs.map((r) => ({ year: yearOf(r), text: r.facts?.text ?? null, did: (r.title.split(": ")[1] ?? r.title), stage: r.chain?.stage ?? "progress", eventId: r.eventId, actor: (r.participants ?? []).find((p) => p.role === "actor")?.entityId ?? null }));
    const last = rs[rs.length - 1], ended = last.chain?.stage === "outcome" || (last.facts?.stage && last.facts.stage !== "start");
    out.push({ id, title: tpl?.title ?? act?.ja ?? first.title, kind: tpl ? "situation" : "action", truth: tpl?.truth ?? null, from: yearOf(first), to: yearOf(last), ended, lost: !!(first.chain?.stage && first.chain.stage !== "omen"), lines, t: last.t ?? 0 });
  }
  return out.sort((a, b) => b.t - a.t).slice(0, limit);
}
/** 国の記憶: 局面で処刑・追放・投獄・栄達した人物（新しい順）。実在の人物なので、人物の記録へ辿れる */
export const memoryOf = (st, limit = 10) => [...(st.remembered ?? [])].reverse().slice(0, limit);
/** 国の伝承（新しい順）。種類の日本語名つき */
export const legendsOf = (st, limit = 12) => [...(st.legends ?? [])].reverse().slice(0, limit).map((l) => ({ ...l, ja: LEGEND_JA[l.kind] ?? l.kind, from: TPL_BY_ID[l.tpl]?.title ?? null }));
export const TRUTH_JA = Object.freeze({ history: "史実の型", legend: "伝承", fiction: "虚構", oddity: "珍事" });
export { CAST_JA };
