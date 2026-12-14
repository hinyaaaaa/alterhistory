// v7.7.1: 組織図の任命（席の候補・表示用の小さな関数）。以前の全画面「役職と任命」はやめ、組織図に統合した。
import { POST_TRAITS } from "../../core/wcde/posts.js";
import { TRAITS as MIL_TRAITS } from "../../core/wcde/corps.js";
import { civ } from "./panels-common.js";
export const traitJa = (k) => POST_TRAITS[k]?.ja ?? MIL_TRAITS[k]?.ja ?? k;
export const sgn = (m) => `${m >= 1 ? "+" : "−"}${Math.abs(Math.round((m - 1) * 100))}%`;
/** 席の候補: 国政は待機中の人物（分野の能力が高い順）。軍は、同じ軍の候補（軍団の候補の列） */
export function seatCandidates(st, sel) {
  const c = civ(), mi = c.monthIndex;
  if (sel.kind === "office") return (st.talent ?? []).map((id) => c.figures[id]).filter((f) => f && f.diedAt == null && f.skill?.[sel.domain] != null).map((f) => ({ id: f.id, name: f.name, skill: f.skill[sel.domain], traits: f.traits ?? [], age: Math.floor((mi - f.bornAt) / 12) })).sort((a, b) => b.skill - a.skill).slice(0, 12);
  return (st.corps?.pool ?? []).filter((q) => (q.service ?? "land") === (sel.service ?? "land")).map((q) => ({ id: q.id, name: q.name, skill: q.skill ?? 0.5, traits: q.traits ?? [], age: Math.floor((q.age ?? 40) + (mi - (q.since ?? mi)) / 12) })).sort((a, b) => b.skill - a.skill).slice(0, 12);
}
