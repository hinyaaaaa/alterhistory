// v7.6: 「自分に関係のある出来事」の判定。年表と右下の通知が共有する。
//   範囲: own（自国）／ally（同盟国）／world（世界全体に大きく関わる）。担当国がない（創造主）ときは world だけ。
//   種類: 年表に出す記録の種類と分類（政体・戦争・外交・興亡・内政・世界）。細かい記録（都市の成長・集団の合流など）は出さない。
import { alliancesOfState } from "./war-alliance.js";
import { classifyEvent, newsContext } from "./clock.js";

/** 年表の分類。r 政体／m 戦争／d 外交／s 国の興亡／i 内政・社会／w 世界 */
export const CHRON_CATS = Object.freeze({ r: ["政体", "#c49ad6"], m: ["戦争", "#e0806f"], d: ["外交", "#7fc29a"], s: ["興亡", "#e0b86a"], i: ["内政", "#7cc4e8"], w: ["自然・文化", "#9db4c0"] });
const KIND_CAT = Object.freeze({
  regime_change: "r", regime_arc_result: "r", dynasty_changed: "r", office_reform: "r", leader_succession: "r", succession_by_heir: "r", leader_assassinated: "r", leader_deposed: "r", uprising: "r", uprising_crushed: "r", regime_omen: "r", instability: "r",
  war_declared: "m", war_ended: "m", corps_renamed: "m", battle_fought: "m", siege: "m", territory_occupied: "m", capitulated: "m", conference_opened: "m", peace_signed: "m", conquest: "m", reparations: "m", cession: "m", vassalized: "m", world_war: "m",
  treaty_signed: "d", treaty_ended: "d", alliance_formed: "d", alliance_dissolved: "d", ally_joined: "d", trade_route_opened: "d", trade_cut: "d", diplomacy_failed: "d", call_answered: "d", treaty_breach: "d", doctrine_sub: "d", crisis_opened: "d", crisis_stage: "d", crisis_resolved: "d", guarantee_given: "d", neutrality_declared: "d", neutrality_violated: "d", secret_exposed: "d", surprise_attack: "d", truce_ended: "d", truce_signed: "d", separate_peace: "d", bid_accepted: "d",
  state_formed: "s", state_dissolved: "s", state_merged: "s", state_constituted: "s",
  famine: "i", disaster_struck: "i", tech_discovered: "i", doctrine_adopted: "i", event_occurred: "i", situation_stage: "i",
  religion_founded: "w", religion_schism: "w", religion_spread: "w", ideology_emerged: "w", climate_shift: "w", culture_diverged: "w", language_diverged: "w", catastrophe: "w", world_destroyed: "w", world_reborn: "w", ruin_discovered: "w",
});
export const CHRON_KINDS = Object.freeze(Object.keys(KIND_CAT));
/** 通知にしてよい種類（年表より絞る。細かい戦闘・条約の終了・小さな内政は通知にしない） */
const TOAST_KINDS = new Set(["regime_change", "regime_arc_result", "dynasty_changed", "leader_assassinated", "uprising", "war_declared", "war_ended", "conquest", "capitulated", "peace_signed", "alliance_formed", "ally_joined", "state_formed", "state_dissolved", "state_merged", "famine", "disaster_struck", "event_occurred", "religion_founded", "religion_schism", "catastrophe", "world_destroyed", "world_reborn", "climate_shift"]);
const MINOR_ONLY_OWN = new Set(["corps_renamed", "battle_fought", "siege", "territory_occupied", "treaty_ended", "trade_route_opened", "trade_cut", "diplomacy_failed", "call_answered", "tech_discovered", "doctrine_adopted", "office_reform", "regime_omen", "instability", "reparations", "cession", "uprising_crushed", "leader_succession", "succession_by_heir", "conference_opened", "alliance_dissolved", "treaty_signed", "vassalized"]); // 自国・同盟国のことなら年表に出すが、世界の出来事としては出さない

/** 年表の分類。出さない種類は null。event_occurred は、国家運営に関わる出来事だけ */
export function chronCat(ev, scopeOfEvent = null) {
  const k = ev.kind, c = KIND_CAT[k]; if (!c) return null;
  if (k === "event_occurred" && (ev.facts?.scope === "ambient" || (scopeOfEvent && scopeOfEvent(ev) === "ambient"))) return null;
  return c;
}
/** 自国・同盟国の集合（担当国がなければ空） */
export function circleOf(civ, meId) {
  const own = new Set(), ally = new Set(); if (!meId || !civ.states[meId]) return { own, ally, meId: null };
  own.add(meId); try { for (const a of alliancesOfState(civ, meId)) for (const m of a.members) if (m !== meId) ally.add(m); } catch { /* 同盟の台帳がまだ無い */ }
  for (const t of civ.activeTreatyIds ?? []) { const x = civ.treaties[t]; if (!x?.active || (x.type !== "alliance" && x.type !== "defensive")) continue; if (x.a === meId) ally.add(x.b); else if (x.b === meId) ally.add(x.a); }
  return { own, ally, meId };
}
const idsOf = (ev) => [...new Set([...(ev.participants ?? []).map((p) => p.entityId), ev.facts?.stateId].filter(Boolean))];
/** 世界全体に大きく関わるか: 世界大戦・世界規模の災厄・大国どうしの戦争や滅亡・宗教の興り（規模の点数 70 以上か、世界大戦） */
export function isWorldScale(civ, ev, cx = newsContext(civ)) {
  const k = ev.kind; if (k === "world_destroyed" || k === "world_reborn" || k === "world_war" || k === "catastrophe") return true; if (MINOR_ONLY_OWN.has(k) || !KIND_CAT[k]) return false;
  if (k === "religion_founded" || k === "religion_schism" || k === "climate_shift") return true;
  const c = classifyEvent(civ, ev, cx); return c.reason === "world_war" || c.score >= 70;
}
/** 範囲: "own" | "ally" | "world" | null。担当国がなければ world か null */
export function scopeFor(civ, ev, circle, cx = newsContext(civ)) {
  const ids = idsOf(ev);
  if (circle.meId) { if (ids.some((i) => circle.own.has(i))) return "own"; if (ids.some((i) => circle.ally.has(i))) return "ally"; }
  return isWorldScale(civ, ev, cx) ? "world" : null;
}
/** 右下の通知にしてよいか（自国・同盟国・世界全体。ほかは出さない） */
export function toastWorthy(civ, ev, circle, cx = newsContext(civ)) {
  if (!TOAST_KINDS.has(ev.kind)) return null;
  if (ev.kind === "event_occurred" && !(circle.meId && idsOf(ev).some((i) => circle.own.has(i)))) return null; // 出来事は自国のものだけ
  if ((ev.kind === "famine" || ev.kind === "disaster_struck") && !(circle.meId && idsOf(ev).some((i) => circle.own.has(i)))) return null;
  const s = scopeFor(civ, ev, circle, cx); return ev.kind.startsWith("religion_") && s === "world" ? null : s;
}
