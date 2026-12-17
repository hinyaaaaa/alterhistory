// v7.0.0 W2/W3: 講和の条項・AI の受諾判定（理由つき）・講和会議（戦争スコアで要求を買う）・要求の実行。
//   ・交渉による講和（negotiated）: いつでも提案できる。受諾は「戦争支持・達成できそうな戦争目的・戦況」などの理由つきで決まる（evaluateDemandPeace）。
//   ・講和会議（conference）: 片側が崩れる（降伏）と始まる。勝者は貢献度に応じた戦争スコアで要求を買う。競合する要求は費用が上がる。
//       戦争スコア = 敵国の価値 100 × 1.35 × 貢献度（占領した勝利点の割合が 7 割、参加の下限が 3 割）。降伏していない敵国は価値が 6 割。
//       要求は、戦争目的の枠の中だけ買える（小さな要求 dmz・resource・fleet・hostage・amnesty は枠の外）。目的に沿う要求は 2 割安い。同じ対象への 2 つ目以降の入札は 1.2 倍ずつ高い。
//   ・プレイヤーが勝者の会議は、決断（conference）で「提案どおり／自分で選ぶ／締結」。プレイヤーが敗者のときは、条件の確認（peace_terms）の決断を出す。AI どうしは同じ規則で自動処理し、歴史に記録する。
//   要求の形: { kind, by: 勝者の国 id, target: 相手の国 id, groups?: [集団 id], amount?: 賠償額, seq } ／ kind は war-core.js の DEMAND_KINDS。
import { makeEvent } from "../civ/events.js";
import { byState, neighborGroups } from "../civ/spatial.js";
import { decisionsOf } from "./decision-state.js";
import { languageOfGroup } from "./domains/language.js";
import { hashSeed } from "../civ/civ-state.js";
import { formState } from "../civ/states.js";
import { enthrone } from "../civ/states.js";
import { adjustRel, endWar, signTreaty, endTreaty, warMaxMonths } from "../civ/diplomacy.js";
import { depFeasible } from "./dependency.js";
import { evaluatePeace, recordProposal } from "./negotiation.js";
import { placeName } from "./warfare.js";
import { totalPower } from "./power.js";
import { GOAL_KINDS, DEMAND_KINDS, sideOf, otherSide, leaderOf, wlog, ensureWarV7, goalsOf, demandAllowed, vpWeight, surrenderRec, measure, isCapitulated, warSupport, MIN_WAR_MONTHS } from "./war-core.js";

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
const alive = (civ, id) => !!civ.states[id]?.alive;
const nm = (civ, id) => civ.states[id]?.name ?? "？";
const pct = (s) => Math.round(100 / (1 + Math.exp(-3 * s)));

// ---- 費用（戦争スコア）
/** 国の勝利点の合計（会議用。記録があればそれ、なければ数える） */
function targetTotal(ctx, w, st) { const rec = surrenderRec(w, st.id); if (!(rec.tot > 0)) measure(ctx, w, st); return surrenderRec(w, st.id).tot ?? 1; }
const groupsVp = (civ, gids) => gids.reduce((a, gid) => a + vpWeight(civ, civ.groups[gid]), 0);
/** 要求 1 つの基準の費用（競合・目的の割引の前）。何も変えない */
export function demandBaseCost(ctx, w, d) {
  const civ = ctx.civ, K = DEMAND_KINDS[d.kind]; if (!K) return Infinity; const t = civ.states[d.target];
  if (LAND_KINDS.has(d.kind)) { const frac = t ? groupsVp(civ, d.groups ?? []) / targetTotal(ctx, w, t) : 0; return d.kind === "cede" ? Math.max(8, 110 * frac) : d.kind === "plebiscite" ? Math.max(6, 60 * frac) : d.kind === "mandate" ? 40 + 40 * frac : 40 + 60 * frac; }
  return K.cost;
}
/** v7.9.1 M4: 渡し先による費用の倍率。自国・同盟国へは 1。新しい独立国は 1.1、傀儡（宗主は要求した国）は 1.25（傀儡は自陣営を広げられるぶん高い） */
export const recipientMult = (d) => (d.to === "puppet" ? 1.25 : d.to === "new" ? 1.1 : 1);
const overlaps = (a, b) => a.target === b.target && (a.kind === b.kind && ["annex", "vassalize", "regime", "fleet", "dmz"].includes(a.kind) || ((a.kind === "annex" || b.kind === "annex") && ["annex", "cede", "liberate"].includes(a.kind) && ["annex", "cede", "liberate"].includes(b.kind)) || ((a.groups ?? []).some((g) => (b.groups ?? []).includes(g))));
/** 入札の並びから、要求ごとの実際の費用を数える（先に入れた要求と重なるほど高い）。{ costs: [], total: {id: 国ごとの合計} } */
export function priceBids(ctx, w, bids) {
  const costs = [], per = {};
  bids.forEach((d, i) => { let c = demandBaseCost(ctx, w, d); const earlier = bids.slice(0, i).filter((e) => !e.dropped && overlaps(d, e)).length; c *= Math.pow(1.2, earlier); c *= recipientMult(d); if (goalsOf(w, d.by).some((g) => GOAL_KINDS[g.kind].unlocks.includes(d.kind) && g.target === d.target)) c *= 0.8; else if (ctx.civ.states[d.by]?.player) c *= 1.5; /* v7.3.0: 戦争目的の外の要求は出せるが、戦争スコアを 5 割増しで使う */ c = r1(c); costs.push(c); per[d.by] = (per[d.by] ?? 0) + c; });
  return { costs, per };
}

// ---- 要求の確認
/** v7.9.1 M4: 従属の種類（dependency.js の DEP_KINDS）→ 条約の種類 */
/** 土地を指定する要求の種類 */
const LAND_KINDS = new Set(["cede", "liberate", "plebiscite", "mandate"]);
export const DEP_TREATY = Object.freeze({ vassal: "feudal", tributary: "tribute", protectorate: "protectorate", union: "union" });
/** 渡し先（d.to）の検査。cede: 自国（既定）／同盟国の id／new（新しい独立国）／puppet（傀儡）。liberate: new（既定）／puppet。理由があれば文字列 */
export function checkRecipient(ctx, w, d) {
  if (d.kind !== "cede" && d.kind !== "liberate") return d.to != null ? "渡し先を指定できるのは割譲と解放だけ" : null;
  const to = d.to ?? (d.kind === "liberate" ? "new" : "self"), civ = ctx.civ; if (to === "self") return d.kind === "liberate" ? "解放した土地は新しい国になる" : null;
  if (to === "new") return null;
  if (to === "puppet") { const o = civ.states[d.by]; if (o?.dependency) return "従属している国は、傀儡を持てない"; if (d.depKind != null && !DEP_TREATY[d.depKind]) return "従属の種類が不明"; return null; }
  if (d.kind === "liberate") return "解放できる渡し先は、新しい国か傀儡だけ";
  const r = civ.states[to]; if (!r?.alive) return "渡し先の国が存在しない"; if (sideOf(w, to) !== sideOf(w, d.by)) return "渡し先は、要求した国と同じ陣営の国でなければならない"; return null;
}
/** 要求を確かめる（枠・対象・集団の持ち主）。理由があれば文字列 */
export function checkDemand(ctx, w, d, { strict = true } = {}) {
  const civ = ctx.civ; if (!DEMAND_KINDS[d?.kind]) return "未知の要求"; if (!alive(civ, d.by) || !alive(civ, d.target)) return "対象の国が存在しない";
  const bs = sideOf(w, d.by), ts = sideOf(w, d.target); if (!bs || !ts || bs === ts) return "この戦争の敵国が対象でなければならない";
  if (strict && !demandAllowed(w, d.by, d.kind, d.target)) return `戦争目的に「${DEMAND_KINDS[d.kind].ja}」が含まれていない（講和で取れる範囲の外）`;
  if (LAND_KINDS.has(d.kind)) { if (!d.groups?.length) return "土地を選ぶ必要がある"; const t = civ.states[d.target]; for (const gid of d.groups) { const g = civ.groups[gid]; if (!g || g.stateId !== d.target) return "その土地は相手の国のものではない"; if (gid === t.capitalGroupId) return "首都は割譲できない（国ごとの併合で取る）"; } if ((byState(ctx).get(d.target) ?? []).length <= d.groups.length) return "国の土地をすべて割譲することはできない（併合を使う）"; }
  { const rb = checkRecipient(ctx, w, d); if (rb) return rb; }
  if (d.kind === "vassalize") { const o = civ.states[d.by], s = civ.states[d.target]; if (o.dependency || s.dependency) return "すでに従属関係がある国は従属化できない"; if (d.depKind != null && !DEP_TREATY[d.depKind]) return "従属の種類が不明"; }
  if (d.kind === "annex" && civ.states[d.target].player && !isCapitulated(w, d.target)) return "降伏していない担当国は併合できない";
  return null;
}
/** 既定の要求の組み立て（AI の入札・担当国への提案）。by の国が、戦争目的に従って、予算の範囲で要求を選ぶ。決定的 */
export function autoDemands(ctx, w, by, budget, loserSide) {
  const civ = ctx.civ, out = [], goals = goalsOf(w, by).filter((g) => sideOf(w, g.target) === loserSide || g.kind === "liberate");
  let left = budget; const taken = new Set(); const occBy = w.ops?.occBy ?? {};
  const mk = (d) => { const probe = { ...d, by }, price = demandBaseCost(ctx, w, probe) * 0.8; if (price <= left && !checkDemand(ctx, w, probe, { strict: false })) { out.push(probe); left -= price; return true; } return false; };
  const groupsOfTarget = (tid, prefer) => (byState(ctx).get(tid) ?? []).filter((g) => g.id !== civ.states[tid].capitalGroupId && !taken.has(g.id)).sort((a, b) => (prefer(b) - prefer(a)) || (a.id < b.id ? -1 : 1));
  for (const g of goals) {
    const t = civ.states[g.target]; if (!t?.alive) continue;
    if (g.kind === "annex") { if (mk({ kind: "annex", target: t.id })) { for (const x of byState(ctx).get(t.id) ?? []) taken.add(x.id); continue; } }
    if (g.kind === "annex" || g.kind === "territory") { const pool = groupsOfTarget(t.id, (x) => (occBy[x.id] === by ? 100 : 0) + vpWeight(civ, x)), pick = []; for (const x of pool) { const probe = { kind: "cede", target: t.id, groups: [...pick, x.id], by }; if (demandBaseCost(ctx, w, probe) * 0.8 <= left && pick.length < Math.max(1, pool.length - 1)) pick.push(x.id); } if (pick.length) { mk({ kind: "cede", target: t.id, groups: pick }); for (const id of pick) taken.add(id); } }
    else if (g.kind === "subjugate") mk({ kind: "vassalize", target: t.id });
    else if (g.kind === "throne" || g.kind === "religion") mk({ kind: "regime", target: t.id });
    else if (g.kind === "reparations") mk({ kind: "reparations", target: t.id, amount: Math.max(0, Math.round(t.treasury * 0.4)) });
    else if (g.kind === "liberate") { const from = loserSide && w.sides[loserSide].map((i) => civ.states[i]).find((s) => s?.alive); if (!from) continue; const pool = groupsOfTarget(from.id, (x) => (occBy[x.id] === by ? 100 : 0)).filter((x) => occBy[x.id] === by).slice(0, 3); if (pool.length && (byState(ctx).get(from.id) ?? []).length > pool.length) mk({ kind: "liberate", target: from.id, groups: pool.map((x) => x.id) }); }
  }
  if (!out.length && !goals.length) { const lead = w.sides[loserSide].map((i) => civ.states[i]).find((s) => s?.alive); if (lead) mk({ kind: "reparations", target: lead.id, amount: Math.max(0, Math.round(lead.treasury * 0.3)) }); }
  return out;
}

// ---- 受諾の判定（理由つき）
const BURDEN = { annex: 3, vassalize: 2.2, cede: 1, liberate: 1.4, regime: 1.2, reparations: 1.2, dmz: 0.4, resource: 0.5, fleet: 0.5, hostage: 0.3, amnesty: 0, plebiscite: 0.5, mandate: 1, guilt: 0.8 };
/** 要求つきの講和を、other が受け入れるか。何も変えない。{ accept, score, pct, factors, reasons, hard } */
export function evaluateDemandPeace(ctx, w, proposer, other, demands = []) {
  const civ = ctx.civ; ensureWarV7(w); const base = evaluatePeace(civ, w, proposer, other, { kind: "white" });
  const f = base.factors.map((x) => ({ ...x })); let s = base.score; const add = (ja, v) => { f.push({ ja, v: r2(v) }); s += v; };
  const rec = measure(ctx, w, other), cap = rec.capitulated, mine = demands.filter((d) => d.target === other.id || (sideOf(w, d.target) === sideOf(w, other.id))), gift = demands.filter((d) => d.target === proposer.id);
  const hard = (ja) => ({ accept: false, score: -9, pct: 1, factors: [...f, { ja, v: -9 }], reasons: [ja], hard: true });
  for (const d of mine) {
    if ((d.kind === "annex" || d.kind === "vassalize") && !cap && rec.vpPct < 30) return hard(`まだ戦える（占領された勝利点 ${rec.vpPct}%）のに、国を失う条件は呑めない`);
    let b = (BURDEN[d.kind] ?? 1) * (demandAllowed(w, d.by, d.kind, d.target) ? 1 : 1.6); /* v7.3.0: 戦争目的の外の要求は、拒まれやすい */ if (LAND_KINDS.has(d.kind)) { const t = civ.states[d.target]; b *= 1 + 3 * groupsVp(civ, d.groups ?? []) / targetTotal(ctx, w, t); } if (d.kind === "reparations") { const t = civ.states[d.target]; b *= clamp((d.amount ?? 0) / (Math.max(0, t.treasury) + 1), 0, 2); }
    add(`要求「${DEMAND_KINDS[d.kind].ja}」の重さ`, -b);
  }
  for (const d of gift) add(`こちらが譲る「${DEMAND_KINDS[d.kind].ja}」`, 0.3);
  if (cap) { const inFrame = mine.every((d) => demandAllowed(w, d.by, d.kind, d.target)); add(inFrame ? "降伏した国は、相手の戦争目的の範囲なら受け入れる" : "降伏していても、戦争目的の外の要求は拒みたい", inFrame ? 2.5 : -1.5); }
  const reasons = [...f].filter((x) => x.v !== 0).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 4).map((x) => `${x.ja}（${x.v > 0 ? "受け入れに傾く" : "拒みたい"}）`);
  return { accept: s >= 0, score: r2(s), pct: pct(s), factors: f, reasons, hard: false };
}
/** 外部向け: 講和の提案の予測。受諾の見込み（%）と理由 */
export function predictPeace(ctx, warId, proposerId, terms = {}) {
  const civ = ctx.civ, w = civ.wars[warId], proposer = civ.states[proposerId]; if (!w || !proposer?.alive) return { ok: false, error: "戦争か国が見つからない" };
  const mySide = sideOf(w, proposerId); if (!mySide) return { ok: false, error: "参戦国ではない" }; const foeId = terms.withId && sideOf(w, terms.withId) === otherSide(mySide) ? terms.withId : leaderOf(w, otherSide(mySide)), other = civ.states[foeId];
  const demands = (terms.demands ?? []).map((d) => ({ ...d, by: proposerId, target: d.target ?? foeId })); const bad = demands.map((d) => checkDemand(ctx, w, d, { strict: false })).find(Boolean); const ev = evaluateDemandPeace(ctx, w, proposer, other, demands);
  return { ok: true, acceptPct: ev.pct, accept: ev.accept, reasons: ev.reasons, factors: ev.factors, invalid: bad ?? null, withId: foeId };
}
/** 外部向け: 宣戦の予測（何も変えない）。同盟・盟約・従属国の参戦見込み（%）、民意と正統性の変化、想定される期間 */
export function predictWar(ctx, atkId, defId, goals = []) {
  const civ = ctx.civ, atk = civ.states[atkId], def = civ.states[defId]; if (!atk?.alive || !def?.alive) return { ok: false, error: "国が見つからない" };
  const joins = []; const seen = new Set([atkId, defId]);
  const add = (st, side, p, why) => { if (!st?.alive || seen.has(st.id) && !joins.some((j) => j.stateId === st.id)) return; const j = joins.find((x) => x.stateId === st.id); if (j) { j.pct = Math.max(j.pct, p); return; } seen.add(st.id); joins.push({ stateId: st.id, name: st.name, side, pct: p, why }); };
  for (const [side, host, foe] of [["a", atk, def], ["d", def, atk]]) {
    for (const t of civ.activeTreatyIds.map((i) => civ.treaties[i])) { if (!t.active || (t.a !== host.id && t.b !== host.id)) continue; const ally = civ.states[t.a === host.id ? t.b : t.a]; if (!ally?.alive || ally.id === foe.id) continue; if (t.type === "alliance") add(ally, side, 60, "攻守同盟"); else if (t.type === "defensive" && side === "d") add(ally, side, 60, "防衛同盟"); }
    for (const st of Object.values(civ.states)) if (st.alive && st.dependency?.overlord === host.id) add(st, side, st.dependency.kind === "vassal" || st.dependency.kind === "union" ? 95 : side === "d" && st.dependency.kind === "protectorate" ? 90 : 5, "従属国");
    if (host.dependency && side === "d") add(civ.states[host.dependency.overlord], side, host.dependency.kind === "tributary" ? 50 : 100, "宗主");
  }
  const A = totalPower(civ, atk) + 1, D = totalPower(civ, def) + 1, ratio = Math.log(A / D), cost = (goals ?? []).reduce((a, g) => a + (g.kind === "annex" ? 3 : g.kind === "subjugate" ? 2 : g.kind === "territory" ? 1 : 0.5), 0);
  const months = Math.max(6, Math.round(warMaxMonths(civ.date.year, 2 + joins.length) * clamp(0.35 / (0.4 + Math.abs(ratio)), 0.08, 0.5)));
  return { ok: true, joins, supportChange: -Math.round(4 + 3 * cost), legitimacyChange: -r2(0.01 + 0.01 * cost), expectedMonths: months, favored: ratio >= 0 ? "a" : "d", power: { a: Math.round(A), d: Math.round(D) } };
}

// ---- 要求の実行
const treatyNames = (civ) => ((civ.wcde ??= {}).warx ??= { seq: 0 }).names ??= {};
/** 条約の名前: 講和の地（勝者の首都の地名）から。同じ名前があれば年を添える */
export function peaceName(ctx, w, winnerId) {
  const civ = ctx.civ, cap = civ.groups[civ.states[winnerId]?.capitalGroupId], place = cap ? placeName(ctx, cap) : "名もなき地", used = treatyNames(civ); let n = `${place}条約`; if (used[n]) n = `${place}条約（${civ.date.year}年）`; used[n] = 1; return n;
}
const sev = (civ, id, to, v) => { const s = civ.states[id]; if (!s) return; const G = (s.grudges ??= {}); G[to] = r2(clamp((G[to] ?? 0) + v, 0, 2)); };
function moveGroups(ctx, gids, to, fromId) { const civ = ctx.civ, mi = civ.monthIndex, track = (civ.wcde.warx.hold ??= {}); for (const gid of gids) { const g = civ.groups[gid]; if (!g) continue; g.stateId = to.id; track[gid] = { from: fromId, to: to.id, at: mi, compliance: 0.3 }; } if (civ.states[fromId]) civ.states[fromId].interpDirty = true; to.interpDirty = true; }
/** v7.9.1 M4: 相手の土地から新しい国を建てる（解放・新国家・傀儡の共通部分）。首都は、必ずその国の土地の中から決める（首都のない国は作らない）。
 *  to: "new" 独立国／"puppet" 傀儡（要求した国が宗主。従属の種類は d.depKind、なければ時代の既定）。名前・旗・政体は formState（命名の仕組み）が決める */
function foundFromGroups(ctx, w, d, by, t, gs, to, part, causes) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (!gs.length) return { ok: false, note: "解放する土地がなかった" };
  const ns = formState(ctx, { via: "secession", groupIds: gs, predecessor: t.id, cause: w.declaredEvent ?? null }); if (!ns) return { ok: false, note: "新しい国を建てられなかった" };
  if (!ns.capitalGroupId || civ.groups[ns.capitalGroupId]?.stateId !== ns.id) { const cap = gs.map((g) => civ.groups[g]).filter((g) => g?.stateId === ns.id).sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1))[0]; if (cap) ns.capitalGroupId = cap.id; } // 保険: 首都は必ず新しい国の土地にある
  ns.liberatedBy = by.id; ns.liberatedAt = mi; adjustRel(ns, by, 30); sev(civ, t.id, by.id, 0.3); t.interpDirty = true; (civ.wcde.warx.hold ??= {}); for (const gid of gs) civ.wcde.warx.hold[gid] = { from: t.id, to: ns.id, at: mi, compliance: 1 };
  let dep = null; if (to === "puppet") { const bad = depFeasible(civ, by, ns); if (!bad) { const kind = d.depKind ? DEP_TREATY[d.depKind] : civ.date.year < 4300 ? "tribute" : civ.date.year >= 4600 && by.techAdopted?.railway != null ? "protectorate" : "feudal"; signTreaty(ctx, kind, by, ns, { provenance: "simulation" }); dep = ns.dependency?.kind ?? kind; } }
  makeEvent(civ, ids, { kind: "liberated", title: dep ? `${ns.name}が${by.name}の傀儡国として建てられた（${t.name}から）` : `${ns.name}が解放され、独立国となった（${t.name}から）`, participants: [...part, { entityId: ns.id, role: "liberated_state" }], location: { cell: civ.groups[ns.capitalGroupId]?.cell ?? null }, causes, facts: { warId: w.id, stateId: ns.id, from: t.id, by: by.id, puppet: !!dep, capitalGroupId: ns.capitalGroupId }, provenance: "simulation", why: dep ? "講和会議で、占領されていた土地に傀儡国を建てる要求が通った" : "講和会議で、占領されていた土地の解放が認められた" });
  return { ok: true, note: dep ? `${ns.name}を傀儡国として建てた` : `${ns.name}を解放した`, stateId: ns.id };
}
/** v7.9.1 M4: 住民投票の見込み（決定的。結果もこの値で決まる）。区画ごとに「要求した国を選ぶ度合い」share（0〜1）。0.5 を超えると編入。
 *  上げる要素: 言語が要求した国の首都と同じ／その区画を要求した側が占領している／相手の国が不安定。下げる要素: 言語が相手の首都と同じ。
 *  返す形: [{ groupId, share, toBy, reasons[] }] */
export function plebisciteForecast(ctx, w, d) {
  const civ = ctx.civ, by = civ.states[d.by], t = civ.states[d.target], lang = (gid) => languageOfGroup(civ.groups[gid]), lb = lang(by?.capitalGroupId), lt = lang(t?.capitalGroupId), bs = sideOf(w, d.by);
  return (d.groups ?? []).map((groupId) => {
    const g = civ.groups[groupId], why = []; let share = 0.5, l = lang(groupId);
    if (l != null && l === lb && l !== lt) { share += 0.3; why.push("言語が要求した国と同じ"); } else if (l != null && l === lt && l !== lb) { share -= 0.3; why.push("言語が相手の国と同じ"); }
    if (w.ops?.occ?.[groupId] === bs) { share += 0.12; why.push("要求した側が占領している"); }
    const un = clamp(0.5 - (t?.stability ?? 0.5), -0.5, 0.5) * 0.4; if (Math.abs(un) >= 0.02) { share += un; why.push(un > 0 ? "相手の国が不安定" : "相手の国が安定している"); }
    share = r2(clamp(share, 0, 1)); return { groupId, share, toBy: !!g && share > 0.5, reasons: why };
  });
}
/** v7.9.1 M4: 要求 1 つが、負けた側に残す恨みの増分（applyDemand が sev() に渡す値と同じ。試験で一致を確かめる）。何も変えない */
export function demandSeverity(ctx, w, d) {
  const civ = ctx.civ, t = civ.states[d.target]; if (!t) return 0;
  switch (d.kind) {
    case "annex": return 0.8; case "vassalize": return 0.4; case "liberate": return 0.3; case "regime": return 0.3; case "fleet": return 0.1;
    case "cede": if (d.to === "new" || d.to === "puppet") return 0.3; return 0.2 + 0.6 * groupsVp(civ, d.groups ?? []) / targetTotal(ctx, w, t);
    case "plebiscite": return 0.1; case "mandate": return 0.3; case "guilt": return 0.5;
    case "reparations": return 0.2; // 実際の支払い額で 0.05〜0.2。見込みでは上限を使う
    default: return 0;
  }
}
/** v7.9.1 M4: 要求の並びの見込み（地図の机のプレビュー）。決定的で、何も変えない。
 *  返す形: { items[{ seq, kind, ja, target, to, toName, groups, pop, vp, cities[{ groupId, name }], cost, severity, problem, enclave }],
 *            gains{ 国 id: { pop, groups, cities } }, losses{ 国 id: { pop, groups, cities } }, score{ have, spent, left }, grievance[{ stateId, from, before, after, reasons[] }], warnings[] }
 *  score は byId の持ち点があるとき（会議）だけ。first は左の入札から順に、先の要求と重なるほど高くなる費用（priceBids と同じ）で数える。 */
export function previewPeace(ctx, w, byId, demands, { have = null } = {}) {
  const civ = ctx.civ, ds = demands.map((d, i) => ({ ...d, by: byId, seq: d.seq ?? i + 1 })), { costs, per } = priceBids(ctx, w, ds);
  const items = [], gains = {}, losses = {}, warnings = [], grudge = {}, reasons = {};
  const bump = (m, id, g) => { const x = (m[id] ??= { pop: 0, groups: 0, cities: 0 }); x.pop += g.pop ?? 0; x.groups += 1; x.cities += g.settlementId ? 1 : 0; };
  ds.forEach((d, i) => {
    const gs = d.kind === "annex" ? (byState(ctx).get(d.target) ?? []) : (d.groups ?? []).map((id) => civ.groups[id]).filter(Boolean);
    const toKey = d.kind === "cede" || d.kind === "liberate" ? (d.to ?? (d.kind === "liberate" ? "new" : "self")) : null, heirId = toKey === "self" ? byId : toKey && civ.states[toKey] ? toKey : null;
    const toName = d.kind === "mandate" ? "国際管理国（委任統治）" : d.kind === "plebiscite" ? "投票の結果で決まる" : toKey === "new" ? "新しい独立国" : toKey === "puppet" ? "傀儡国" : heirId ? civ.states[heirId]?.name : d.kind === "annex" ? civ.states[byId]?.name : null;
    const problem = checkDemand(ctx, w, d, { strict: false }), sev0 = problem ? 0 : demandSeverity(ctx, w, d), votes = d.kind === "plebiscite" && !problem ? plebisciteForecast(ctx, w, d) : null;
    let enclave = false; if (heirId && gs.length) { const mine = new Set((byState(ctx).get(heirId) ?? []).map((g) => g.id)); if (mine.size && !gs.some((g) => [...neighborGroups(ctx, g)].some((o) => mine.has(o)))) { enclave = true; warnings.push(`${toName}への割譲は、${toName}の領土と接していない飛び地になる（不満が増える）`); } }
    const cities = gs.filter((g) => g.settlementId).map((g) => ({ groupId: g.id, name: placeName(ctx, g) }));
    items.push({ seq: d.seq, kind: d.kind, ja: DEMAND_KINDS[d.kind]?.ja ?? d.kind, target: d.target, to: toKey, toName, groups: gs.map((g) => g.id), pop: Math.round(gs.reduce((a, g) => a + (g.pop ?? 0), 0)), vp: Math.round(groupsVp(civ, gs.map((g) => g.id)) * 10) / 10, cities, cost: costs[i], severity: Math.round(sev0 * 100) / 100, problem, enclave, votes });
    if (!problem) {
      const moved = votes ? gs.filter((g) => votes.find((x) => x.groupId === g.id)?.toBy) : gs, heir2 = votes ? byId : heirId; for (const g of moved) { bump(losses, d.target, g); if (heir2) bump(gains, heir2, g); }
      grudge[d.target] = (grudge[d.target] ?? 0) + sev0 + (enclave ? 0.05 : 0); (reasons[d.target] ??= []).push(`${DEMAND_KINDS[d.kind]?.ja ?? d.kind}（+${Math.round((sev0 + (enclave ? 0.05 : 0)) * 100) / 100}）${enclave ? "・飛び地" : ""}`);
    }
  });
  const grievance = Object.keys(grudge).map((id) => { const before = civ.states[id]?.grudges?.[byId] ?? 0; return { stateId: id, from: byId, before: r2(before), after: r2(clamp(before + grudge[id], 0, 2)), reasons: reasons[id] }; });
  const spent = per[byId] ?? 0, score = have == null ? null : { have: r1(have), spent: r1(spent), left: r1(have - spent) };
  if (score && score.left < 0) warnings.push("戦争スコアが足りない（後ろの要求から落ちる）");
  return { items, gains, losses, score, grievance, warnings };
}
/** 要求を 1 つ実行する。{ ok, note, event? }。実行できなければ ok:false（何も変えない）。 */
export function applyDemand(ctx, w, d) {
  const { civ, ids } = ctx, mi = civ.monthIndex, by = civ.states[d.by], t = civ.states[d.target]; (civ.wcde.warx ??= { seq: 0 }); if (!by?.alive || !t?.alive) return { ok: false, note: "国が消えていた" };
  const part = [{ entityId: by.id, role: "winner" }, { entityId: t.id, role: "loser" }, { entityId: w.id, role: "war" }], causes = w.declaredEvent ? [{ targetId: w.declaredEvent, relation: "part_of", basis: "direct" }] : [];
  switch (d.kind) {
    case "annex": { const gs = (byState(ctx).get(t.id) ?? []).map((g) => g.id); if (!gs.length) return { ok: false, note: "土地がなかった" }; moveGroups(ctx, gs, by, t.id); t.alive = false; t.corps = null; t.dissolvedAt = mi; t.mergedInto = by.id; sev(civ, t.id, by.id, 0.8); by.stability = clamp(by.stability - 0.03);
      makeEvent(civ, ids, { kind: "annexed", title: `${t.name}が${by.name}に併合された`, participants: part, location: civ.groups[t.capitalGroupId] ? { cell: civ.groups[t.capitalGroupId].cell } : null, causes, facts: { warId: w.id, stateId: by.id, annexed: t.id, cells: gs.slice(0, 24).map((g) => civ.groups[g]?.cell).filter(Number.isFinite) }, provenance: "simulation", why: "講和会議で、戦争目的（併合）に基づく要求が通った" }); return { ok: true, note: `${t.name}を併合した` }; }
    case "cede": { const to = d.to ?? "self"; if (to === "new" || to === "puppet") return foundFromGroups(ctx, w, d, by, t, d.groups, to, part, causes); const heir = to === "self" ? by : civ.states[to]; moveGroups(ctx, d.groups, heir, t.id); sev(civ, t.id, by.id, 0.2 + 0.6 * groupsVp(civ, d.groups) / targetTotal(ctx, w, t));
      makeEvent(civ, ids, { kind: "conquest", title: `${t.name}が${heir.name}に土地を割譲した（${d.groups.length}区画${heir === by ? "" : `。${by.name}の要求`}）`, participants: part, location: { cell: civ.groups[d.groups[0]]?.cell ?? null }, causes, facts: { warId: w.id, stateId: heir.id, demandedBy: by.id, cells: d.groups.map((g) => civ.groups[g]?.cell).filter(Number.isFinite).slice(0, 24) }, provenance: "simulation", why: "講和の要求（領土）が通った" }); return { ok: true, note: `${t.name}から${d.groups.length}区画を${heir === by ? "" : `${heir.name}へ`}割譲させた` }; }
    case "vassalize": { for (const tt of civ.activeTreatyIds.map((i) => civ.treaties[i])) if (tt.active && ((tt.a === by.id && tt.b === t.id) || (tt.a === t.id && tt.b === by.id))) endTreaty(ctx, tt, "講和により解消された");
      if (depFeasible(civ, by, t)) return { ok: false, note: "従属化できなかった（すでに結びつきがある）" }; const yr = civ.date.year, kind = d.depKind ? DEP_TREATY[d.depKind] : yr < 4300 ? "tribute" : yr >= 4600 && by.techAdopted?.railway != null ? "protectorate" : "feudal";
      const tr = signTreaty(ctx, kind, by, t, { provenance: "simulation" }); t.dependency.autonomy = 0.3; t.dependency.byWar = w.id; sev(civ, t.id, by.id, 0.4);
      makeEvent(civ, ids, { kind: "vassalized", title: `${t.name}が${by.name}の${{ feudal: "封臣", tribute: "朝貢国", protectorate: "保護国", union: "同君連合の一員" }[kind]}となった（講和）`, participants: part, location: null, causes, facts: { warId: w.id, stateId: by.id, vassal: t.id, treaty: tr.id, kind }, provenance: "simulation", why: "講和会議で従属化の要求が通った" }); return { ok: true, note: `${t.name}を従属国にした` }; }
    case "liberate": return foundFromGroups(ctx, w, d, by, t, d.groups.filter((gid) => civ.groups[gid]?.stateId === t.id), d.to ?? "new", part, causes);
    case "regime": { enthrone(ctx, t, { how: "講和による君主の交代", hit: 0.1 }); t.dynastyChangedAt = mi; sev(civ, t.id, by.id, 0.3); adjustRel(t, by, -10); return { ok: true, note: `${t.name}の君主を替えさせた` }; }
    case "reparations": { const want = Math.max(0, d.amount ?? t.treasury * 0.4), pay = Math.min(want, Math.max(0, t.treasury)); t.treasury -= pay; by.treasury += pay; sev(civ, t.id, by.id, 0.15 * clamp(pay / (want + 1), 0, 1) + 0.05); d.paid = Math.round(pay); { /* v7.5.0: 実際に払わされた賠償が「痕跡」になる（国の規模に対する重さ）。連鎖 a.w01〜の原因 */ const heavy = clamp(pay / (20 + (t.pop ?? 0) * 0.0003) / 12, 0, 1.5), sc = (t.scar ??= {}); sc.reparation = Math.min(6, (sc.reparation ?? 0) + 0.8 + 2.2 * heavy); sc.resentment = Math.min(6, (sc.resentment ?? 0) + 0.3 + 0.8 * heavy); (t.flags ??= {}).reparationPaid = civ.monthIndex; t.flags.reparationTo = by.id; } return { ok: true, note: `賠償 ${Math.round(pay)}` }; }
    case "plebiscite": { const fc = plebisciteForecast(ctx, w, d), win = fc.filter((x) => x.toBy).map((x) => x.groupId); if (win.length) moveGroups(ctx, win, by, t.id); sev(civ, t.id, by.id, 0.1); t.interpDirty = true;
      makeEvent(civ, ids, { kind: "plebiscite", title: `${t.name}の${d.groups.length}区画で住民投票が行われた（${by.name}への編入を選んだ区画: ${win.length}）`, participants: part, location: { cell: civ.groups[d.groups[0]]?.cell ?? null }, causes, facts: { warId: w.id, stateId: by.id, from: t.id, votes: fc.map((x) => ({ g: x.groupId, share: x.share })), cells: win.map((g) => civ.groups[g]?.cell).filter(Number.isFinite).slice(0, 24) }, provenance: "simulation", why: "講和の要求（住民投票）。結果は言語・占領・不安定度から決まる" });
      return { ok: true, note: `住民投票: ${win.length}/${d.groups.length} 区画が${by.name}を選んだ` }; }
    case "mandate": { const r = foundFromGroups(ctx, w, { ...d, depKind: "protectorate" }, by, t, d.groups.filter((gid) => civ.groups[gid]?.stateId === t.id), "puppet", part, causes); if (r.ok && r.stateId) { civ.states[r.stateId].mandate = { trustee: by.id, since: mi, until: mi + 360 }; r.note = `${civ.states[r.stateId].name}を国際管理（委任統治）に置いた（30 年）`; } return r; }
    case "guilt": { if (t.guilt?.warId === w.id) return { ok: false, note: "すでに戦争責任を負っている" }; t.guilt = { by: by.id, warId: w.id, at: mi }; t.stability = clamp((t.stability ?? 0.5) - 0.05, 0, 1); sev(civ, t.id, by.id, 0.5); adjustRel(t, by, -10);
      makeEvent(civ, ids, { kind: "war_guilt", title: `${t.name}が戦争の責任を認めさせられた（${by.name}の要求）`, participants: part, location: { cell: civ.groups[t.capitalGroupId]?.cell ?? null }, causes, facts: { warId: w.id, stateId: t.id, by: by.id }, provenance: "simulation", why: "講和の要求（戦争責任条項）が通った。恨みが残る" }); return { ok: true, note: `${t.name}に戦争責任を認めさせた` }; }
    case "dmz": { t.army = Math.max(0, (t.army ?? 0) * 0.9); (t.restrict ??= {}).dmz = { by: by.id, until: mi + 240 }; return { ok: true, note: "非武装地帯を置いた" }; }
    case "resource": { (t.resourceRights ??= {})[by.id] = { until: mi + 240, share: 0.03 }; return { ok: true, note: "資源権を得た" }; }
    case "fleet": { const take = (t.army ?? 0) * 0.08; t.army = Math.max(0, t.army - take); by.army = (by.army ?? 0) + take * 0.5; sev(civ, t.id, by.id, 0.1); return { ok: true, note: "艦隊を接収した" }; }
    case "hostage": { (t.hostages ??= {})[by.id] = { until: mi + 240 }; adjustRel(t, by, 5); return { ok: true, note: "人質を取った" }; }
    case "amnesty": { for (const x of [t, by]) { for (const y of [t, by]) if (x !== y && x.grudges?.[y.id]) x.grudges[y.id] = r2(x.grudges[y.id] * 0.4); } adjustRel(t, by, 8); return { ok: true, note: "恩赦を与えた" }; }
  }
  return { ok: false, note: "未対応の要求" };
}
/** 要求の並びを実行する（併合 → 割譲 → 解放 → 従属化 → その他の順。同じ集団が二重に動かないよう、実行時に再検査する）。実行できたものを返す */
export function applyDemands(ctx, w, demands) {
  const order = ["annex", "cede", "liberate", "vassalize", "regime", "reparations", "dmz", "resource", "fleet", "hostage", "amnesty"], done = [];
  for (const d of [...demands].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || (a.seq ?? 0) - (b.seq ?? 0))) { const bad = checkDemand(ctx, w, d, { strict: false }); if (bad && !(d.kind === "annex" && !alive(ctx.civ, d.target))) { wlog(ctx, w, "demand_failed", `要求「${DEMAND_KINDS[d.kind].ja}」は実行できなかった（${bad}）`); continue; } const r = applyDemand(ctx, w, d); if (r.ok) done.push({ ...d, note: r.note }); else wlog(ctx, w, "demand_failed", `要求「${DEMAND_KINDS[d.kind].ja}」は実行できなかった（${r.note}）`); }
  return done;
}
/** 講和の締結（歴史に残す）。conference: 会議か交渉か。戦争を終える */
function sign(ctx, w, winnerSide, done, why, kind) {
  const { civ, ids } = ctx, win = winnerSide, wl = leaderOf(w, win), name = peaceName(ctx, w, wl), all = [...w.sides.a, ...w.sides.d];
  w.peace = { name, at: civ.monthIndex, kind, winnerSide: win, demands: done.map((d) => ({ kind: d.kind, by: d.by, target: d.target, groups: d.groups?.length ?? 0, amount: d.paid ?? d.amount ?? null, note: d.note })) };
  const ev = makeEvent(civ, ids, { kind: "peace_signed", title: `${name}が結ばれた（${nm(civ, w.aggressor)}と${nm(civ, w.defender)}の戦争）`, participants: [{ entityId: w.id, role: "war" }, ...all.map((i) => ({ entityId: i, role: w.sides[win].includes(i) ? "winner" : "loser" }))], location: civ.groups[civ.states[wl]?.capitalGroupId] ? { cell: civ.groups[civ.states[wl].capitalGroupId].cell } : null, causes: w.declaredEvent ? [{ targetId: w.declaredEvent, relation: "part_of", basis: "direct" }] : [], facts: { warId: w.id, name, kind, demands: w.peace.demands.length }, provenance: "simulation", why });
  w.peaceEvent = ev.eventId; wlog(ctx, w, "peace", `${name}（${kind === "conference" ? "講和会議" : "交渉"}）: 要求 ${done.length} 件が実行された`);
}

// ---- 講和会議
const confOf = (w) => w.conf ?? null;
/** 会議の戦争スコア（勝者ごと）。敵国の価値 × 1.35 × 貢献度 */
export function conferenceScores(ctx, w, winnerSide) {
  const civ = ctx.civ, loserSide = otherSide(winnerSide), ops = w.ops ?? {}, wins = w.sides[winnerSide].filter((i) => alive(civ, i) && !isCapitulated(w, i)), occW = {}; let tot = 0;
  for (const gid of w.occupied ?? []) { const g = civ.groups[gid], by = ops.occBy?.[gid]; if (!g || !by || !wins.includes(by) || sideOf(w, g.stateId) !== loserSide) continue; const v = vpWeight(civ, g); occW[by] = (occW[by] ?? 0) + v; tot += v; }
  const pool = w.sides[loserSide].filter((i) => alive(civ, i)).reduce((a, i) => a + (isCapitulated(w, i) ? 100 : 60), 0), score = {};
  for (const id of wins) { const share = wins.length ? 0.3 / wins.length + 0.7 * (tot > 0 ? (occW[id] ?? 0) / tot : 1 / wins.length) : 0; score[id] = r1(pool * 1.35 * share); }
  return score;
}
/** 会議を始める（片側が崩れたとき）。勝者に戦争スコアが配られ、AI は要求を入れる。担当国が絡むなら決断を出して待つ。そうでなければ同じ月に締結する */
export function beginConference(ctx, w, loserSide, opts = {}) {
  const { civ } = ctx; if (w.phase === "conference") return; ensureWarV7(w); const win = otherSide(loserSide);
  const priorCap = {}; for (const id of [...w.sides.a, ...w.sides.d]) priorCap[id] = !!w.surrender?.[id]?.capitulated; /* v7.5.0: 招集された会議で拒んだとき、降伏していなかった国を戻す */
  w.phase = "conference"; w.conf = { loserSide, winnerSide: win, openedAt: civ.monthIndex, scores: conferenceScores(ctx, w, win), bids: [], seq: 0, wait: null, name: conferenceName(ctx, w, win), convened: !!opts.convened, priorCap, counterUsed: false };
  for (const id of [...w.sides.a, ...w.sides.d]) { const st = civ.states[id]; if (st) { const rec = surrenderRec(w, id); if (!rec.capitulated && w.sides[loserSide].includes(id)) { rec.capitulated = true; rec.since = civ.monthIndex; } } }
  wlog(ctx, w, "conference", `${w.conf.name}が始まった（${opts.convened ? `${nm(civ, opts.by)}の要請で招集` : `${nm(civ, leaderOf(w, loserSide))}側が崩れた`}・出席: ${[...w.sides.a, ...w.sides.d].map((i) => nm(civ, i)).join("・")}・勝者: ${w.sides[win].map((i) => nm(civ, i)).join("・")}）`);
  makeEvent(civ, ctx.ids, { kind: "conference_opened", title: `${w.conf.name}が開かれた（${nm(civ, w.aggressor)}と${nm(civ, w.defender)}の戦争）`, participants: [{ entityId: w.id, role: "war" }, ...[...w.sides.a, ...w.sides.d].map((i) => ({ entityId: i, role: w.sides[win].includes(i) ? "winner" : "loser" }))], location: null, causes: w.declaredEvent ? [{ targetId: w.declaredEvent, relation: "part_of", basis: "direct" }] : [], facts: { warId: w.id }, provenance: "simulation", why: opts.convened ? "いずれかの側の要請で招集された" : "片側の主たる交戦国が降伏した" });
  const C = w.conf, players = w.sides[win].filter((i) => civ.states[i]?.player && alive(civ, i)), pl = w.sides[loserSide].filter((i) => civ.states[i]?.player && alive(civ, i));
  for (const id of w.sides[win].filter((i) => alive(civ, i) && !civ.states[i]?.player).sort((a, b) => (C.scores[b] ?? 0) - (C.scores[a] ?? 0) || (a < b ? -1 : 1))) for (const d of autoDemands(ctx, w, id, C.scores[id] ?? 0, loserSide)) C.bids.push({ ...d, seq: ++C.seq, ai: true });
  const raise = ctx.decisions?.raise;
  if (players.length && raise) { const id = players[0], d = raise(ctx, { kind: "conference", key: `cf|${w.id}|${id}`, stateId: id, title: `講和会議: ${nm(civ, leaderOf(w, loserSide))}側が降伏した`, body: `戦争スコア ${C.scores[id] ?? 0}。戦争目的の枠の中で、要求を買える。競合する要求は費用が上がる。`, options: [{ id: "auto", ja: "戦争目的に沿った要求で締結する", hint: "予算の範囲で、目的に沿う要求を自動で選ぶ" }, { id: "manual", ja: "要求を自分で選ぶ（会議を開く）", hint: "conference.bid で要求を入れ、conference.finish で締結する" }, { id: "finish", ja: "いまの要求で締結する", hint: "入札済みの要求だけで終える（なければ白紙に近い講和）" }], payload: { warId: w.id, state: id } }); if (d) { C.wait = d.id; C.player = id; return; } }
  if (pl.length && raise && raiseLoserTerms(ctx, w, pl[0])) return;
  finishConference(ctx, w);
}
/** 会議の名前: 「開催都市＋講和会議」。開催都市は、勝者の盟主の首都。同じ名前があれば年を添える */
export function conferenceName(ctx, w, winnerSide) {
  const civ = ctx.civ, wl = civ.states[leaderOf(w, winnerSide)], cap = civ.groups[wl?.capitalGroupId], place = cap ? placeName(ctx, cap) : "名もなき地"; let n = `${place}講和会議`;
  if (Object.values(civ.wars).some((x) => x !== w && x.conf?.name === n || x.peace?.conference === n)) n = `${place}講和会議（${civ.date?.year ?? Math.floor(civ.monthIndex / 12)}年）`; return n;
}
/** 敗者の担当国へ、条件の決断（のむ／拒む（招集された会議だけ）／逆提案（1 度だけ））を出す。出せたら true */
export function raiseLoserTerms(ctx, w, id, { second = false } = {}) {
  const { civ } = ctx, C = confOf(w), raise = ctx.decisions?.raise; if (!C || !raise) return false; const terms = previewDemands(ctx, w), win = C.winnerSide;
  const options = [{ id: "accept", ja: "条件をのむ", hint: "講和が結ばれ、戦争が終わる" }];
  if (C.convened && !C.priorCap?.[id]) options.push({ id: "reject", ja: "会議を決裂させる", hint: "戦いが続く。兵力と国内の安定が少し削られる" });
  if (!C.counterUsed) options.push({ id: "counter", ja: "逆提案する（要求を減らしてもらう）", hint: "要求の重いほうの半分を外す案。勝者側が疲れているほど通りやすい。1 度だけ" });
  const d = raise(ctx, { kind: "peace_terms", key: `pt|${w.id}|${id}${second ? "|2" : ""}`, stateId: id, title: `${C.name}: 講和の条件が示された（${nm(civ, leaderOf(w, win))}側）`, body: terms.length ? terms.map((x) => `${nm(civ, x.by)}: ${DEMAND_KINDS[x.kind].ja}（${nm(civ, x.target)}）`).join(" ／ ") : "大きな要求はない。", options, payload: { warId: w.id, state: id } });
  if (d) { C.wait = d.id; C.player = id; return true; } return false;
}
/** 敗者が会議を決裂させる（招集された会議だけ）。戦いが続く。降伏していなかった国は降伏から戻り、兵力と安定が少し削られる */
export function rejectTerms(ctx, w, byId) {
  const { civ } = ctx, C = confOf(w); if (!C || w.phase !== "conference") return { ok: false, error: "いま講和会議は開かれていない" };
  if (!C.convened) return { ok: false, error: "降伏のあとの会議は、決裂させられない" }; if (!w.sides[C.loserSide].includes(byId)) return { ok: false, error: "敗者の側の国だけが決裂させられる" };
  for (const id of w.sides[C.loserSide]) { const rec = surrenderRec(w, id), st = civ.states[id]; if (!C.priorCap?.[id]) { rec.capitulated = false; rec.resist = 1; rec.askedAt = civ.monthIndex; rec.pending = null; } if (st) { st.army = Math.max(0, (st.army ?? 0) * 0.92); st.stability = clamp((st.stability ?? 0.5) - 0.03); } }
  w.phase = "active"; w.confRefusedAt = civ.monthIndex; wlog(ctx, w, "conference_failed", `${C.name}は決裂した（${nm(civ, byId)}が条件を拒んだ）`);
  makeEvent(civ, ctx.ids, { kind: "conference_failed", title: `${C.name}が決裂した`, participants: [{ entityId: w.id, role: "war" }, { entityId: byId, role: "state" }], location: null, causes: w.declaredEvent ? [{ targetId: w.declaredEvent, relation: "part_of", basis: "direct" }] : [], facts: { warId: w.id }, provenance: "simulation", why: `${nm(civ, byId)}が条件を拒んだ` }); delete w.conf; return { ok: true };
}
/** 敗者の逆提案: 費用の重い要求の半分を外す案。勝者側の疲れで通りやすさが決まる（決定的）。通れば外して締結、通らなければ条件はそのまま */
export function counterTerms(ctx, w, byId) {
  const { civ } = ctx, C = confOf(w); if (!C || w.phase !== "conference") return { ok: false, error: "いま講和会議は開かれていない" }; if (C.counterUsed) return { ok: false, error: "逆提案は 1 度だけ" };
  C.counterUsed = true; const { costs } = priceBids(ctx, w, C.bids), order = C.bids.map((b, i) => ({ b, c: costs[i] ?? 0 })).sort((x, y) => y.c - x.c || x.b.seq - y.b.seq), cut = new Set(order.slice(0, Math.ceil(order.length / 2)).map((x) => x.b.seq));
  const ws = w.sides[C.winnerSide].filter((i) => alive(civ, i)), sup = ws.length ? ws.reduce((a, i) => a + warSupport(ctx, w, civ.states[i]), 0) / ws.length : 60, p = clamp(0.25 + (60 - sup) / 120 + (C.bids.length > 3 ? 0.1 : 0), 0.1, 0.85), u = (hashSeed(w.id, byId, "counter") % 1000) / 1000;
  if (!C.bids.length) return { ok: true, accepted: true, trimmed: 0, p }; if (u >= p) { wlog(ctx, w, "counter_rejected", `${nm(civ, byId)}の逆提案は退けられた`); return { ok: true, accepted: false, p }; }
  C.bids = C.bids.filter((b) => !cut.has(b.seq)); wlog(ctx, w, "counter_accepted", `${nm(civ, byId)}の逆提案が通り、要求が ${cut.size} 件外された`); return { ok: true, accepted: true, trimmed: cut.size, p };
}
/** 会議を招集できない理由（なければ null）。画面側がボタンを無効にして理由を出すためにも使う（押して失敗させない） */
export function conveneBlock(ctx, w, byId) {
  const { civ } = ctx; ensureWarV7(w);
  if (w.status !== "active" || w.phase !== "active") return "いまは会議を招集できない（戦争が進行中の局面ではない）";
  if (!sideOf(w, byId)) return "この戦争に参加していない";
  const age = civ.monthIndex - w.startedAt;
  if (age < MIN_WAR_MONTHS) return `開戦から ${MIN_WAR_MONTHS} か月は、会議を招集できない（あと ${MIN_WAR_MONTHS - age} か月）`;
  if (Math.abs(w.score ?? 0) < 5) return "戦況が拮抗している。会議の前に、白紙講和か要求つきの講和を申し込んでください";
  return null;
}
/** 会議の招集（いつでも。開戦から MIN_WAR_MONTHS 後）。優勢な側が招集すれば、劣勢な側が敗者になる。劣勢な側の招集は、AI の勝者が応じたときだけ */
export function convene(ctx, w, byId) {
  const { civ } = ctx; const why = conveneBlock(ctx, w, byId); if (why) return { ok: false, error: why };
  const mySide = sideOf(w, byId), age = civ.monthIndex - w.startedAt;
  const lead = mySide === "a" ? w.score : -w.score, loserSide = lead >= 0 ? otherSide(mySide) : mySide;
  if (lead < 0) { const wl = civ.states[leaderOf(w, otherSide(mySide))]; if (wl && !wl.player) { const sup = warSupport(ctx, w, wl); if (!(sup < 60 || age >= 24 || Math.abs(w.score) >= 30)) return { ok: false, error: `${wl.name}は会議に応じない（戦争支持 ${sup}。優勢なうちは続ける構え）` }; } }
  { /* v7.9.1: 担当国が自分で招集したときは、時間が止まっていても会議を開く（止まっていると決断が出ず、会議が自動で締結されてしまっていた） */ const D = civ.states[byId]?.player ? decisionsOf(civ) : null, was = D?.live; if (D) D.live = true; try { beginConference(ctx, w, loserSide, { convened: true, by: byId }); } finally { if (D) D.live = was; } } return { ok: true, loserSide, name: w.peace?.conference ?? w.conf?.name ?? w.peace?.name ?? null, phase: w.phase };
}
const previewDemands = (ctx, w) => { const C = w.conf; const { costs } = priceBids(ctx, w, C.bids); return C.bids.filter((_, i) => costs[i] != null); };
/** 入札（担当国）。{ ok, cost, error } */
export function bid(ctx, w, byId, demand) {
  const C = confOf(w); if (!C || w.phase !== "conference") return { ok: false, error: "いま講和会議は開かれていない" }; if (!C.winnerSide || !w.sides[C.winnerSide].includes(byId)) return { ok: false, error: "勝者の側の国だけが要求できる" };
  const d = { ...demand, by: byId, seq: ++C.seq }; const bad = checkDemand(ctx, w, d, { strict: false }); if (bad) return { ok: false, error: bad };
  const trial = [...C.bids, d], { costs, per } = priceBids(ctx, w, trial); if ((per[byId] ?? 0) > (C.scores[byId] ?? 0) + 1e-9) return { ok: false, error: `戦争スコアが足りない（必要 ${r1(per[byId])} / 持ち点 ${C.scores[byId] ?? 0}）` };
  C.bids.push(d); return { ok: true, cost: costs[costs.length - 1], seq: d.seq, left: r1((C.scores[byId] ?? 0) - (per[byId] ?? 0)) };
}
export function retract(ctx, w, byId, seq) { const C = confOf(w); if (!C) return { ok: false, error: "いま講和会議は開かれていない" }; const i = C.bids.findIndex((b) => b.seq === seq && b.by === byId); if (i < 0) return { ok: false, error: "その要求は見つからない" }; C.bids.splice(i, 1); return { ok: true }; }
/** 会議の現在の状況（画面用）: 持ち点・入札と費用 */
export function conferenceView(ctx, w) { const C = confOf(w); if (!C) return null; const { costs, per } = priceBids(ctx, w, C.bids); return { loserSide: C.loserSide, winnerSide: C.winnerSide, scores: { ...C.scores }, spent: per, bids: C.bids.map((b, i) => ({ ...b, cost: costs[i] })) }; }
/** 会議を締結する。予算を超える入札は後ろのものから落とす。要求を実行して戦争を終える */
export function finishConference(ctx, w) {
  const { civ } = ctx, C = confOf(w); if (!C || w.phase !== "conference") return; const kept = [], spent = {};
  for (const b of [...C.bids].sort((x, y) => x.seq - y.seq)) { const trial = [...kept, b], { per } = priceBids(ctx, w, trial); if ((per[b.by] ?? 0) <= (C.scores[b.by] ?? 0) + 1e-9) kept.push(b); else wlog(ctx, w, "bid_dropped", `${nm(civ, b.by)}の要求「${DEMAND_KINDS[b.kind].ja}」は戦争スコアが足りず落ちた`); void spent; }
  const done = applyDemands(ctx, w, kept); sign(ctx, w, C.winnerSide, done, "講和会議で、戦争スコアに応じた要求が通った", "conference"); if (w.peace) w.peace.conference = C.name ?? null; /* v7.5.0: 会議の名前（開催都市＋講和会議）を残す */
  w.victor = C.winnerSide; w.phase = "ended"; const outcome = C.winnerSide === "a" ? "aggressor_victory" : "defender_victory";
  endWar(ctx, w, outcome, { kind: "conference" }); delete w.conf;
}
/** 会議の月次: 決断を待っていれば待つ。決断が消えていれば、そのまま締結する */
export function stepConference(ctx, w) {
  const C = confOf(w); if (!C) return;
  if (C.wait) { const open = (ctx.civ.wcde?.decisions?.queue ?? []).some((d) => d.id === C.wait); if (open) return; C.wait = null; }
  finishConference(ctx, w);
}

// ---- 交渉による講和（要求つき）
/** 要求つきの講和の提案。proposer が principal なら戦争全体を終える。成立すれば要求を実行して終戦。{ ok, accepted, reasons, pct } */
export function proposeWithDemands(ctx, proposer, w, terms = {}) {
  const civ = ctx.civ; ensureWarV7(w); const mySide = sideOf(w, proposer.id); if (!mySide || w.status !== "active" || w.phase !== "active") return { ok: false, error: "講和の提案はできない（戦争が進行中の局面ではない）" };
  const foeId = terms.withId && sideOf(w, terms.withId) === otherSide(mySide) ? terms.withId : leaderOf(w, otherSide(mySide)), other = civ.states[foeId]; if (!other?.alive) return { ok: false, error: "相手が存在しない" };
  const demands = (terms.demands ?? []).map((d, i) => ({ ...d, by: proposer.id, target: d.target ?? foeId, seq: i + 1 })); for (const d of demands) { const bad = checkDemand(ctx, w, d, { strict: false }); if (bad) return { ok: false, error: bad }; }
  const ev = evaluateDemandPeace(ctx, w, proposer, other, demands); const principal = proposer.id === w.aggressor || proposer.id === w.defender;
  if (!principal && demands.length) return { ok: false, error: "同盟側の参戦国の単独講和では、要求は出せない（白紙講和だけ）" };
  if (!ev.accept) { recordProposal(ctx, { kind: "peace", warId: w.id, from: proposer.id, to: foeId, terms: { kind: "demands", n: demands.length }, status: "rejected" }); return { ok: true, accepted: false, pct: ev.pct, reasons: ev.reasons }; }
  return { ok: true, accepted: true, pct: ev.pct, reasons: ev.reasons, demands, mySide, principal };
}
/** 受け入れられた要求つき講和を実行する */
export function concludeWithDemands(ctx, w, mySide, demands, reasonsText = "") {
  const done = applyDemands(ctx, w, demands); sign(ctx, w, mySide, done, `交渉で講和が成った${reasonsText ? `（${reasonsText}）` : ""}`, "negotiated");
  w.victor = demands.length ? mySide : null; w.phase = "ended"; endWar(ctx, w, "negotiated", { kind: "demands" });
}

// ---- 国どうしだけの戦争（AI）の自動終結: 理由つき
/** AI どうしの戦争の自動終結の判定（3 か月ごと）。両者が白紙講和を受け入れる（疲弊）か、最大期間を超えれば、理由つきで終える。担当国が関わる戦争は、ここでは終えない */
export function stepAutoPeace(ctx, w) {
  const { civ } = ctx, mi = civ.monthIndex; if (mi % 3 !== (hashSeed(w.id) % 3)) return false;
  const all = [...w.sides.a, ...w.sides.d]; if (all.some((i) => civ.states[i]?.player)) return false;
  const A = civ.states[w.aggressor], D = civ.states[w.defender]; if (!A?.alive || !D?.alive) return false;
  const eA = evaluatePeace(civ, w, D, A, { kind: "white" }), eD = evaluatePeace(civ, w, A, D, { kind: "white" }), age = mi - w.startedAt;
  if (eA.accept && eD.accept && age >= 20 + 36 * (w.course?.grit ?? 0)) { /* v7.5.0: 双方が受け入れる白紙講和は、開戦から 20 か月（約 1 年半）たってから。史実の戦争のように、一年で終わりにくい */ const why = [...eA.factors, ...eD.factors].filter((x) => x.v > 0.4).sort((a, b) => b.v - a.v).slice(0, 3).map((x) => x.ja).join("・"); sign(ctx, w, w.score >= 0 ? "a" : "d", [], `双方が疲弊し、白紙講和を受け入れた（${why || "戦況の膠着"}）`, "negotiated"); w.phase = "ended"; endWar(ctx, w, "negotiated", { kind: "white" }); return true; }
  if (age > warMaxMonths(civ.date.year, all.length)) { sign(ctx, w, w.score >= 0 ? "a" : "d", [], "最大期間に達し、どちらも決め手を欠いた（長期化による疲弊）", "negotiated"); w.phase = "ended"; endWar(ctx, w, "stalemate", { kind: "white" }); return true; }
  return false;
}
