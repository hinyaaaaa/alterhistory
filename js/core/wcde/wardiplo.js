// v7.9.x M3 R7・R10: 戦争中の外交。参戦の入札（台帳つき）・単独講和・貢献度・休戦。docs/CRISIS_API.md
//   台帳: civ.wcde.crisisx.ledger[{id,warId,by,to,offer,promised,fulfilled,at}]  … 入札で約束した条件。講和（04）が履行を検査する（ledgerOf / unfulfilled）。
//   入札の採点（scoreBid）は乱数を使わず、内訳（parts）を返す。関係・戦況・国益（提示）・信用・疲れ・中立で決まる。
import { adjustRel, atWarWith, endWar, strength } from "../civ/diplomacy.js";
import { makeEvent } from "../civ/events.js";
import { registerDecision } from "./decisions.js";
import { sideOf } from "./war-core.js";
import { alliancesOfState, leaveAlliance, joinWarExternal, chainOf } from "./war-alliance.js";
import { crisisX, nextId, giveGuarantee, isNeutral } from "./guarantee.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const addCredit = (st, d) => { st.credibility = Math.round(clamp((st.credibility ?? 0.7) + d) * 100) / 100; };
const principals = (w) => [w.aggressor, w.defender];

// ---- 貢献度（R10）。占領・戦力・参戦の時期から。講和の取り分（04）が読む
export function contributionOf(ctx, w, id) {
  const civ = ctx.civ, side = sideOf(w, id), S = civ.states[id]; if (!side || !S) return { score: 0, parts: {} };
  const mates = w.sides[side].map((i) => civ.states[i]).filter(Boolean), tot = mates.reduce((s, x) => s + strength(civ, x), 0) || 1, ch = chainOf(w);
  const occ = Object.values(w.ops?.occBy ?? {}), occShare = occ.length ? occ.filter((x) => (x?.by ?? x) === id).length / occ.length : 0;
  const early = ch.depth[id] === 0 ? 1 : id === w.aggressor || id === w.defender ? 1 : clamp(1 - ((civ.monthIndex - (S.warJoinedAt?.[w.id] ?? w.startedAt ?? civ.monthIndex)) / 60)), force = strength(civ, S) / tot;
  const parts = { 占領: Math.round(occShare * 1000) / 1000, 戦力: Math.round(force * 1000) / 1000, 参戦の時期: Math.round(early * 1000) / 1000 };
  return { score: Math.round((0.45 * occShare + 0.35 * force + 0.2 * early) * 1000) / 1000, parts };
}
// ---- 単独講和（R10）
export function separatePeace(ctx, w, id) {
  const civ = ctx.civ, M = civ.states[id], side = sideOf(w, id); if (w.status !== "active") return { ok: false, error: "戦争は終わっている" }; if (!side || !M?.alive) return { ok: false, error: "参戦していない" }; if (principals(w).includes(id)) return { ok: false, error: "当事国は、ふつうの講和で終える（単独講和は参戦国のもの）" };
  w.sides[side] = w.sides[side].filter((x) => x !== id); M.warIds = M.warIds.filter((x) => x !== w.id); const mates = w.sides[side].map((x) => civ.states[x]).filter(Boolean); addCredit(M, -0.15); for (const x of mates) adjustRel(M, x, -20); adjustRel(M, civ.states[side === "a" ? w.defender : w.aggressor], 8);
  for (const al of alliancesOfState(civ, id)) if (al.members.some((m) => mates.some((x) => x.id === m))) leaveAlliance(ctx, al, M, { why: "同盟国を置いて単独で講和したため脱退した", penalty: false });
  return { ok: true, event: makeEvent(civ, ctx.ids, { kind: "separate_peace", title: `${M.name}が同盟国を置いて、単独で講和した`, participants: [{ entityId: id, role: "state" }, { entityId: w.id, role: "war" }], location: null, facts: { warId: w.id, side }, provenance: M.player ? "player" : "simulation", why: "同盟への裏切りとして、信用が下がった" }) };
}
// ---- 休戦（R10）。戦争を一時止め、期限後に同じ目的で再開する
export function truceWar(ctx, w, months = 12) {
  const civ = ctx.civ; if (w.status !== "active") return { ok: false, error: "戦争は終わっている" }; const m = clamp(Math.round(months), 6, 60), A = civ.states[w.aggressor], B = civ.states[w.defender]; if (!A?.alive || !B?.alive) return { ok: false, error: "国が消えた" };
  const rec = { id: nextId(civ, "truce_"), a: A.id, b: B.id, warId: w.id, goals: (w.goals ?? []).map((g) => ({ ...g })), signedAt: civ.monthIndex, resumeAt: civ.monthIndex + m, done: false }; crisisX(civ).truces.push(rec);
  makeEvent(civ, ctx.ids, { kind: "truce_signed", title: `${A.name}と${B.name}が${m}か月の休戦に入った`, participants: [{ entityId: A.id, role: "party" }, { entityId: B.id, role: "party" }, { entityId: w.id, role: "war" }], location: null, facts: { warId: w.id, months: m }, provenance: "simulation", why: "戦争を一時止める。期限が過ぎれば再開する" });
  endWar(ctx, w, "stalemate", { kind: "truce", months: m }); return { ok: true, truce: rec };
}
// ---- 参戦の入札（R7）
export const OFFERS = Object.freeze({ territory: { ja: "領土の約束", v: 0.25 }, loan: { ja: "借款", v: 0.15 }, guarantee: { ja: "保障", v: 0.2 } });
export const ledgerOf = (civ, warId = null) => crisisX(civ).ledger.filter((l) => !warId || l.warId === warId);
export const unfulfilled = (civ, warId) => ledgerOf(civ, warId).filter((l) => l.promised && !l.fulfilled);
/** 入札に応じうる国: 戦争に入っていない、生きている、従属していない。中立国・同盟の義務が「任意」の国が主な相手 */
export function bidCandidates(ctx, w) { const civ = ctx.civ; return Object.values(civ.states).filter((s) => s.alive && !s.warIds.includes(w.id) && !w.sides.a.includes(s.id) && !w.sides.d.includes(s.id) && !s.dependency).map((s) => s.id).sort(); }
export function scoreBid(ctx, w, targetId, byId, offer) {
  const civ = ctx.civ, T = civ.states[targetId], by = civ.states[byId], side = sideOf(w, byId), O = OFFERS[offer?.kind]; if (!T?.alive || !by || !side) return { score: -1, accept: false, parts: {}, error: "入札できない" };
  const mine = w.sides[side].reduce((s, i) => s + strength(civ, civ.states[i]), 0), theirs = w.sides[side === "a" ? "d" : "a"].reduce((s, i) => s + strength(civ, civ.states[i]), 0), foe = civ.states[side === "a" ? w.defender : w.aggressor];
  const parts = { 関係: (T.relations?.[byId] ?? 0) / 200, 戦況: clamp(mine / Math.max(1, mine + theirs)) - 0.5, 国益: O ? O.v : 0, 信用: 0.3 * ((by.credibility ?? 0.7) - 0.5), 相手側との関係: -0.12 * clamp(((T.relations?.[foe?.id] ?? 0) + 20) / 60, 0, 1), 疲れ: -0.25 * (T.politics?.fatigue ?? 0), 中立: isNeutral(civ, targetId) ? -0.12 : 0 };
  const score = Object.values(parts).reduce((a, b) => a + b, 0); return { score: Math.round(score * 1000) / 1000, accept: score >= 0.22, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v * 1000) / 1000])) };
}
function settleOffer(ctx, w, by, T, offer) {
  const civ = ctx.civ; let note = ""; if (offer.kind === "loan") { const amt = Math.max(0, Math.min(Number(offer.amount) || 0, (by.treasury ?? 0) * 0.5)); by.treasury -= amt; T.treasury = (T.treasury ?? 0) + amt; offer.amount = amt; note = "借款を渡した"; }
  else if (offer.kind === "guarantee") { giveGuarantee(ctx, by, T); note = "保障を与えた"; } else note = "約束を台帳に記した";
  const entry = { id: nextId(civ, "led_"), warId: w.id, by: by.id, to: T.id, offer: { ...offer }, promised: offer.kind === "territory", fulfilled: offer.kind !== "territory", at: civ.monthIndex }; crisisX(civ).ledger.push(entry); return entry;
}
export function makeBid(ctx, w, byId, targetId, offer) {
  const civ = ctx.civ, by = civ.states[byId], T = civ.states[targetId]; if (w.status !== "active") return { ok: false, error: "戦争は終わっている" }; if (!by?.alive || !T?.alive) return { ok: false, error: "国が存在しない" }; if (!sideOf(w, byId)) return { ok: false, error: "この戦争の当事者ではない" }; if (sideOf(w, targetId)) return { ok: false, error: "すでに参戦している" };
  if (!OFFERS[offer?.kind]) return { ok: false, error: "offer.kind は territory / loan / guarantee" }; if (offer.kind === "territory" && !(offer.groups?.length || offer.note)) offer = { ...offer, note: "戦後の領土" };
  if (T.player && ctx.decisions?.raise) { const d = ctx.decisions.raise(ctx, { kind: "bid_offer", key: `bid|${w.id}|${targetId}|${byId}`, stateId: targetId, title: `${by.name}が参戦を求め、${OFFERS[offer.kind].ja}を提示した`, body: `${civ.states[w.aggressor].name}と${civ.states[w.defender].name}の戦争。応じれば${by.name}側で参戦します。`, options: [{ id: "accept", ja: `${by.name}側で参戦する`, hint: "約束は台帳に残り、講和で履行が検査される" }, { id: "decline", ja: "断る", hint: "関係に響かない" }], payload: { warId: w.id, by: byId, target: targetId, offer } }); if (d) return { ok: true, pending: true }; }
  const sc = scoreBid(ctx, w, targetId, byId, offer); if (!sc.accept) { adjustRel(T, by, -1); return { ok: true, accepted: false, score: sc }; }
  return { ok: true, accepted: true, score: sc, ...acceptBid(ctx, w, by, T, offer) };
}
function acceptBid(ctx, w, by, T, offer) { const civ = ctx.civ, entry = settleOffer(ctx, w, by, T, offer), ev = joinWarExternal(ctx, w, T.id, by.id, "bid", `${by.name}の入札`); if (ev) makeEvent(civ, ctx.ids, { kind: "bid_accepted", title: `${T.name}が${by.name}の${OFFERS[offer.kind].ja}を受け、参戦した`, participants: [{ entityId: T.id, role: "joiner" }, { entityId: by.id, role: "bidder" }, { entityId: w.id, role: "war" }], location: null, causes: [{ targetId: ev.eventId, relation: "reaction_to", basis: "direct" }], facts: { warId: w.id, offer: offer.kind, ledgerNo: +String(entry.id).replace(/\D/g, "") }, provenance: "simulation", why: "入札の条件を受けた" }); return { ledger: entry, joined: !!ev }; }
export function registerBidDecision() { registerDecision("bid_offer", (ctx, d, opt) => { const p = d.payload, w = ctx.civ.wars[p.warId], by = ctx.civ.states[p.by], T = ctx.civ.states[p.target]; if (!w || w.status !== "active" || !by?.alive || !T?.alive || sideOf(w, T.id)) return { ok: true, note: "戦争はすでに終わっていた" }; if (opt !== "accept") return { ok: true, note: "入札を断った" }; acceptBid(ctx, w, by, T, p.offer); return { ok: true, note: `${by.name}側で参戦した` }; }); }
