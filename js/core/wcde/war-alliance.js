// v7.0.0 W5: 同盟の統一。二国間の同盟条約（alliance / defensive）と盟約（pacts）を、ひとつの「同盟」として扱う。
//   同盟 = { id, name, kind, leaderId, members[], obligation, memberObl{}, enemy, formedAt, active, history[], legacy:{treatyId|pactId} }
//     kind: defense 防衛 ／ offense_defense 攻守 ／ trade 通商 ／ military 軍事（v7.5.0。旧: religion 宗教。古い保存との互換は切った）／ counter 対抗
//     obligation（義務の強さ）: must 必ず ／ optional 任意 ／ defense_only 防衛のみ。加盟国ごとに上書きできる（memberObl）。
//     enemy: 共通の敵（その国との戦争には、義務にかかわらず加盟国が呼ばれる）。
//   既存の条約・盟約は読み込み後の最初の呼び出しで同盟へ移す（legacy に結びつけ、重複しない）。条約・盟約の実体は互換のため残し、同盟の操作（結成・加入・脱退・除名）と同期する。
//   同盟国が攻められたら、参戦の呼びかけ（callAlliances）。担当国には決断（alliance_call: 応じる／断る＝信用の低下／調停）。AI は義務・関係・戦力で決まる（決定的・ctx.rng を使わない）。
//   信用（st.credibility 0〜1）: 約束を果たすと上がり、必ず参戦の義務を断ると下がる。低いと、同盟に誘われにくい。
import { adjustRel, atWarWith, signTreaty, endTreaty, treatyBetween } from "../civ/diplomacy.js";
import { makeEvent } from "../civ/events.js";
import { hashSeed } from "../civ/civ-state.js";
import { dominant } from "../civ/cohorts.js";
import { createPact, joinPact, leavePact, pactAccepts, pactsOf, PACT_PURPOSES, cleanAllianceName } from "./pacts.js";
import { registerDecision, resolveDecision } from "./decisions.js";
import { depFeasible } from "./dependency.js";
import { wlog, sideOf, otherSide, leaderOf, GOAL_KINDS } from "./war-core.js";
import { guaranteesFor, isNeutral, violateNeutrality, secretsOf, exposeSecret } from "./guarantee.js";
import * as NAMING from "./domains/naming.js"; // v7.5.0: allianceNameFor は A 分野が足す。無ければ既存の命名

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const ALLIANCE_KINDS = Object.freeze({ defense: { ja: "防衛同盟", merit: "攻められたとき助けが来る", cost: "守りの戦争にだけ参戦する" }, offense_defense: { ja: "攻守同盟", merit: "戦争で互いに助け合う", cost: "相手の戦争に巻き込まれる" }, trade: { ja: "通商同盟", merit: "交易の配当が入る", cost: "加盟国どうしで戦えない" }, military: { ja: "軍事同盟", merit: "戦争で必ず助け合い、分け前も共有する", cost: "盟主の戦争に呼ばれる" }, counter: { ja: "対抗同盟", merit: "強国に共同で当たれる", cost: "対象との関係が悪化する" } });
export const OBLIGATIONS = Object.freeze({ must: "必ず", optional: "任意", defense_only: "防衛のみ" });
const PACT_OF = { defense: "defense", offense_defense: "defense", trade: "trade", military: "military", counter: "counter" };
const KIND_OF_PACT = { defense: "defense", trade: "trade", military: "military", counter: "counter" };
const nm = (civ, id) => civ.states[id]?.name ?? "？";
const alive = (civ, id) => !!civ.states[id]?.alive;

export const alliancesOf = (civ) => ((civ.wcde ??= {}).alliances ??= { items: {}, seq: 0 });
export const listAlliances = (civ, all = false) => Object.values(alliancesOf(civ).items).filter((a) => all || a.active);
export const alliancesOfState = (civ, id) => listAlliances(civ).filter((a) => a.members.includes(id));
const hist = (civ, a, type, stateId, text) => { a.history.push({ at: civ.monthIndex, type, stateId: stateId ?? null, text }); if (a.history.length > 40) a.history.splice(0, a.history.length - 40); };
const credit = (st) => (st.credibility ?? 0.7);
const addCredit = (st, d) => { st.credibility = Math.round(clamp(credit(st) + d) * 100) / 100; };

function mk(ctx, o) {
  const civ = ctx.civ, S = alliancesOf(civ), id = `al_${++S.seq}`, L = civ.states[o.leaderId], K = ALLIANCE_KINDS[o.kind];
  const a = { id, name: o.name ?? autoAllianceName(ctx, o) ?? `${L.nameBase ?? L.name}${o.members.length > 2 ? "同盟" : "との同盟"}`, kind: o.kind, leaderId: o.leaderId, members: [...new Set(o.members)], obligation: o.obligation ?? (o.kind === "military" ? "must" : o.kind === "offense_defense" ? "optional" : o.kind === "trade" ? "optional" : "defense_only"), memberObl: {}, enemy: o.enemy ?? null, formedAt: civ.monthIndex, active: true, history: [], legacy: o.legacy ?? {} };
  S.items[id] = a; hist(civ, a, "formed", o.leaderId, `${a.members.map((m) => nm(civ, m)).join("・")}が${K.ja}を結んだ`);
  if (!o.silent) makeEvent(civ, ctx.ids, { kind: "alliance_formed", title: `${a.members.map((m) => nm(civ, m)).slice(0, 4).join("・")}${a.members.length > 4 ? "ほか" : ""}が${a.name}（${K.ja}）を結んだ`, participants: a.members.map((m) => ({ entityId: m, role: m === a.leaderId ? "leader" : "member" })), location: null, facts: { allianceId: id, kind: a.kind, members: a.members.length, obligation: a.obligation }, provenance: o.provenance ?? "simulation", why: o.why ?? "条約・盟約の約束に基づく" });
  return a;
}
/** 既存の条約・盟約を同盟へ移す（重複しない）。結びつきが切れた同盟は解散する */
export function ensureAlliances(ctx) {
  const civ = ctx.civ, S = alliancesOf(civ), linkedT = new Set(), linkedP = new Set(); for (const a of Object.values(S.items)) { if (a.legacy?.treatyId) linkedT.add(a.legacy.treatyId); if (a.legacy?.pactId) linkedP.add(a.legacy.pactId); }
  for (const tid of civ.activeTreatyIds) { const t = civ.treaties[tid]; if (!t?.active || (t.type !== "alliance" && t.type !== "defensive") || linkedT.has(tid)) continue; mk(ctx, { kind: t.type === "alliance" ? "offense_defense" : "defense", leaderId: t.a, members: [t.a, t.b], legacy: { treatyId: tid }, silent: true, obligation: t.type === "alliance" ? "optional" : "defense_only" }); }
  for (const p of Object.values(pactsOf(civ).items)) { if (!p.active || linkedP.has(p.id)) continue; mk(ctx, { kind: KIND_OF_PACT[p.purpose] ?? "defense", leaderId: p.leaderId, members: p.members, enemy: p.target ?? null, name: p.name, legacy: { pactId: p.id }, silent: true, obligation: p.purpose === "counter" ? "must" : p.purpose === "defense" ? "defense_only" : "optional" }); }
  for (const a of Object.values(S.items)) { if (!a.active) continue; const t = a.legacy?.treatyId ? civ.treaties[a.legacy.treatyId] : null, p = a.legacy?.pactId ? pactsOf(civ).items[a.legacy.pactId] : null;
    if (a.legacy?.treatyId && !t?.active) dissolve(ctx, a, "条約の期限が来て解散した"); else if (a.legacy?.pactId && !p?.active) dissolve(ctx, a, "盟約が解けて解散した"); else if (p) { for (const m of [...a.members]) if (!p.members.includes(m)) a.members = a.members.filter((x) => x !== m); for (const m of p.members) if (!a.members.includes(m)) a.members.push(m); a.leaderId = p.leaderId; if (a.members.length < 2) dissolve(ctx, a, "加盟国が足りなくなり解散した"); } }
  return S;
}
function dissolve(ctx, a, why) { const civ = ctx.civ; if (!a.active) return; a.active = false; a.endedAt = civ.monthIndex; hist(civ, a, "dissolved", null, why); makeEvent(civ, ctx.ids, { kind: "alliance_dissolved", title: `${a.name}が${why}`, participants: a.members.filter((m) => alive(civ, m)).map((m) => ({ entityId: m, role: "member" })), location: null, facts: { allianceId: a.id }, provenance: "simulation" }); }

// ---- 加入の判定（AI）
/** 国 st が、同盟 a（盟主）に加わるか。{ ok, why } */
export function allianceAccepts(ctx, st, a, leader = null) {
  const civ = ctx.civ, L = leader ?? civ.states[a.leaderId]; if (!alive(civ, st.id) || !L?.alive) return { ok: false, why: "国が存在しない" }; if (a.members.includes(st.id)) return { ok: false, why: "すでに加盟している" };
  if (st.dependency || L.dependency) return { ok: false, why: "従属している" }; if (atWarWith(civ, st, L)) return { ok: false, why: "交戦中" }; if (credit(L) < 0.25) return { ok: false, why: "盟主の信用が低い" };
  const rel = st.relations[L.id] ?? 0; if (a.kind === "counter") { if (!a.enemy || st.id === a.enemy || (st.relations[a.enemy] ?? 0) > 20) return { ok: false, why: "対象と親しい" }; return { ok: rel >= 0, why: rel >= 0 ? "対象への備え" : "盟主を信用していない" }; }
  if (a.kind === "military" && rel < 20) return { ok: false, why: "関係が足りない（軍事同盟は 20 以上）" };
  if (a.members.some((m) => atWarWith(civ, st, civ.states[m]))) return { ok: false, why: "加盟国と交戦中" };
  return { ok: rel >= (a.kind === "trade" ? 0 : 10), why: "関係が足りない" };
}
/** 同盟の入れ物を、条約か盟約と同期させて作る（2 国 → 条約、3 国以上 → 盟約）。結成の入口 */
export function createAlliance(ctx, { kind, leaderId, memberIds, name = null, obligation = null, enemy = null, provenance = "simulation" }) {
  const civ = ctx.civ; ensureAlliances(ctx); const K = ALLIANCE_KINDS[kind], L = civ.states[leaderId]; if (!K) return { ok: false, error: "同盟の種類が不明" }; if (!L?.alive) return { ok: false, error: "盟主の国が存在しない" };
  const members = [...new Set([leaderId, ...memberIds])].filter((i) => alive(civ, i)); if (members.length < 2) return { ok: false, error: "2 か国以上が必要（応じた国がない）" }; if (kind === "counter" && !alive(civ, enemy)) return { ok: false, error: "対抗する国を選ぶ必要がある" };
  if (members.length === 2 && !["defense", "offense_defense", "military"].includes(kind)) return { ok: false, error: `${K.ja}は 3 か国以上で結ぶ` };
  let legacy = {}; if (members.length === 2) { const [x, y] = [civ.states[members[0]], civ.states[members[1]]], type = kind === "defense" ? "defensive" : "alliance"; if (treatyBetween(civ, x, y, type) || treatyBetween(civ, x, y, type === "alliance" ? "defensive" : "alliance")) return { ok: false, error: "すでに同盟の条約がある" }; const w = depFeasible(civ, x, y); if (w && !/結びつき/.test(w)) return { ok: false, error: w }; const t = signTreaty(ctx, type, x, y, { provenance }); legacy = { treatyId: t.id }; }
  else { const p = createPact(ctx, { purpose: PACT_OF[kind], leaderId, memberIds: members, target: kind === "counter" ? enemy : null, name }); if (!p) return { ok: false, error: "結成できなかった" }; legacy = { pactId: p.id }; }
  const a = mk(ctx, { kind, leaderId, members, name: name ?? (legacy.pactId ? pactsOf(civ).items[legacy.pactId].name : null), obligation, enemy: kind === "counter" ? enemy : enemy, legacy, provenance, why: provenance === "player" ? "担当国が呼びかけ、加盟国が応じた" : undefined }); return { ok: true, alliance: a };
}
export function inviteMember(ctx, a, st, { by = null } = {}) {
  const civ = ctx.civ; if (!a.active) return { ok: false, error: "その同盟はすでにない" }; const r = allianceAccepts(ctx, st, a); if (!r.ok) return { ok: false, error: `${st.name}に断られた（${r.why}）` };
  if (a.legacy.pactId) { const p = pactsOf(civ).items[a.legacy.pactId]; if (!joinPact(ctx, p, st)) return { ok: false, error: "加盟できなかった（上限）" }; }
  else if (a.legacy.treatyId) { // 2 国の条約型 → 盟約型へ（条約を畳み、盟約を結び直す）
    const t = civ.treaties[a.legacy.treatyId]; const mem = [...a.members, st.id]; if (mem.length < 3) return { ok: false, error: "加盟できなかった" }; endTreaty(ctx, t, "盟約に組み替えられた"); const p = createPact(ctx, { purpose: PACT_OF[a.kind], leaderId: a.leaderId, memberIds: mem, target: a.kind === "counter" ? a.enemy : null, name: a.name }); if (!p) return { ok: false, error: "組み替えできなかった" }; a.legacy = { pactId: p.id }; }
  a.members.push(st.id); hist(civ, a, "joined", st.id, `${st.name}が加わった`); adjustRel(st, civ.states[a.leaderId], 6);
  makeEvent(civ, ctx.ids, { kind: "alliance_formed", title: `${st.name}が${a.name}に加わった`, participants: [{ entityId: st.id, role: "joined" }, { entityId: a.leaderId, role: "leader" }], location: null, facts: { allianceId: a.id, joined: st.id }, provenance: by ? "player" : "simulation", why: "盟主の誘いに応じた" }); return { ok: true };
}
export function leaveAlliance(ctx, a, st, { why = "脱退した", penalty = true, expelledBy = null } = {}) {
  const civ = ctx.civ; if (!a.active || !a.members.includes(st.id)) return { ok: false, error: "その同盟の加盟国ではない" };
  a.members = a.members.filter((m) => m !== st.id); delete a.memberObl[st.id]; if (a.legacy.pactId) { const p = pactsOf(civ).items[a.legacy.pactId]; if (p?.active) leavePact(ctx, p, st, why, false); }
  if (penalty) { addCredit(st, expelledBy ? -0.02 : -0.05); st.stability = clamp(st.stability - 0.01); for (const m of a.members) if (alive(civ, m)) adjustRel(st, civ.states[m], expelledBy ? -10 : -6); }
  hist(civ, a, expelledBy ? "expelled" : "left", st.id, `${st.name}が${why}`);
  makeEvent(civ, ctx.ids, { kind: "alliance_left", title: `${st.name}が${a.name}を${why}`, participants: [{ entityId: st.id, role: "state" }, ...(expelledBy ? [{ entityId: expelledBy, role: "expeller" }] : [])], location: null, facts: { allianceId: a.id, by: expelledBy }, provenance: "simulation" });
  if (a.members.length < 2) { if (a.legacy.treatyId && civ.treaties[a.legacy.treatyId]?.active) endTreaty(ctx, civ.treaties[a.legacy.treatyId], why, st.id); dissolve(ctx, a, "加盟国が足りなくなり解散した"); return { ok: true, dissolved: true }; }
  if (a.leaderId === st.id) { const nl = [...a.members].sort((x, y) => civ.states[y].pop - civ.states[x].pop)[0]; a.leaderId = nl; if (a.legacy.pactId) { const p = pactsOf(civ).items[a.legacy.pactId]; if (p) p.leaderId = nl; } hist(civ, a, "lead", nl, `盟主が${nm(civ, nl)}に替わった`); }
  if (a.legacy.treatyId && a.members.length === 2 && civ.treaties[a.legacy.treatyId]?.active) { const t = civ.treaties[a.legacy.treatyId]; if (!a.members.every((m) => m === t.a || m === t.b)) { endTreaty(ctx, t, "加盟国が替わった"); dissolve(ctx, a, "加盟国が替わり解散した"); } }
  return { ok: true };
}
export function transferLead(ctx, a, toId) { const civ = ctx.civ; if (!a.members.includes(toId)) return { ok: false, error: "加盟国ではない" }; a.leaderId = toId; if (a.legacy.pactId) { const p = pactsOf(civ).items[a.legacy.pactId]; if (p) p.leaderId = toId; } hist(civ, a, "lead", toId, `盟主が${nm(civ, toId)}に替わった`); return { ok: true }; }
export function setObligation(ctx, a, obligation, memberId = null) { if (!OBLIGATIONS[obligation]) return { ok: false, error: "義務の強さが不明" }; if (memberId) { if (!a.members.includes(memberId)) return { ok: false, error: "加盟国ではない" }; a.memberObl[memberId] = obligation; } else a.obligation = obligation; return { ok: true }; }

// ---- 参戦の呼びかけ
/** 加盟国 m の、この同盟での義務の強さ */
const oblOf = (a, m) => a.memberObl?.[m] ?? a.obligation;
/** AI の加盟国が参戦するか（決定的）。must は必ず（従属で呼べない場合を除く）。optional は関係・戦力から。defense_only は守りの戦争だけ */
function aiJoins(ctx, a, w, m, host, foe, side) {
  const civ = ctx.civ, M = civ.states[m], ob = foe.id === a.enemy ? "must" : oblOf(a, m), u = (hashSeed(w.id, m, a.id, "call") % 1000) / 1000; if (a.kind === "trade") return false;
  if (a.kind === "counter" && foe.id !== a.enemy) return false;
  if (ob === "must") return true; if (ob === "defense_only") return side === "d" && u < 0.9; if (a.kind === "defense" && side === "a") return false;
  const rel = (M.relations[host.id] ?? 0) - (M.relations[foe.id] ?? 0) * 0.3; return u < clamp(0.3 + rel / 200 + (M.army > foe.army ? 0.1 : -0.1), 0.1, 0.85);
}
/** 連鎖の深さの上限（R2）。宣戦国の同盟＝深さ 1、その参戦国の「必ず」同盟＝深さ 2 … */
export const CHAIN_MAX_DEPTH = 4;
/** 戦争ごとの連鎖の記録。{ called: {国id: true}（呼ばれた国。1 戦争 1 回）, depth: {国id: 深さ}, path: {国id: 呼んだ国id}, breaches: [] }。無ければ作る（古い保存を読める） */
export const chainOf = (w) => { const c = (w.chain ??= {}); c.called ??= {}; c.depth ??= {}; c.path ??= {}; c.breaches ??= []; return c; };
const OBL_RANK = { must: 2, optional: 1, defense_only: 0 };
/** 相手側の同盟 b が、国 m を（相手 foe の味方として）縛るか。trade は縛らない。必ず・または相手が守る側なら縛る。counter は、対象が host のときだけ */
function bindsFoe(a, m, foeSide, host) { if (a.kind === "trade") return false; if (a.kind === "counter") return a.enemy === host.id; const ob = oblOf(a, m); return ob === "must" || foeSide === "d"; }
/** R3 板挟み: 国 m が host 側の同盟 hostAl と、相手側の同盟 foeAl の両方に縛られるとき、どちらの義務を取るか。決定的（乱数なし）。{ winner: "host"|"foe", why }
 *  1. 盟主の同盟、または古い同盟 → 2. 「必ず」を「任意」より → 3. 守る側（防衛）の同盟を攻める側より → 同点は同盟 id の小さいほう */
export function resolveDilemma(civ, m, hostAl, foeAl, hostSide) {
  const lead = (x) => x.leaderId === m ? 1 : 0, ageOf = (x) => x.formedAt ?? 0;
  if (lead(hostAl) !== lead(foeAl)) return lead(hostAl) > lead(foeAl) ? { winner: "host", why: `${hostAl.name}では盟主だったため` } : { winner: "foe", why: `${foeAl.name}では盟主だったため` };
  if (ageOf(hostAl) !== ageOf(foeAl)) return ageOf(hostAl) < ageOf(foeAl) ? { winner: "host", why: `${hostAl.name}のほうが古い同盟のため` } : { winner: "foe", why: `${foeAl.name}のほうが古い同盟のため` };
  const rh = OBL_RANK[oblOf(hostAl, m)] ?? 1, rf = OBL_RANK[oblOf(foeAl, m)] ?? 1; if (rh !== rf) return rh > rf ? { winner: "host", why: `${hostAl.name}の義務のほうが強い（${OBLIGATIONS[oblOf(hostAl, m)]}）ため` } : { winner: "foe", why: `${foeAl.name}の義務のほうが強い（${OBLIGATIONS[oblOf(foeAl, m)]}）ため` };
  if (hostSide !== undefined) return hostSide === "d" ? { winner: "host", why: `${hostAl.name}は守る側の同盟のため` } : { winner: "foe", why: `${foeAl.name}は守る側の同盟のため` };
  return hostAl.id <= foeAl.id ? { winner: "host", why: "同点のため古い番号を優先" } : { winner: "foe", why: "同点のため古い番号を優先" };
}
/** 違約。国 m が同盟 broken の義務を取らなかった。信用・関係が下がり、出来事（treaty_breach）と戦争の記録に理由を残す */
function breach(ctx, w, M, broken, other, why, heavy = false) {
  const civ = ctx.civ; addCredit(M, heavy ? -0.15 : -0.1); for (const x of broken.members) if (x !== M.id && alive(civ, x)) adjustRel(M, civ.states[x], heavy ? -25 : -15); M.stability = clamp(M.stability - (heavy ? 0.02 : 0.01));
  chainOf(w).breaches.push({ state: M.id, alliance: broken.id, other: other?.id ?? null, why, at: civ.monthIndex });
  (M.legacy ??= {}).treaty_breach = civ.monthIndex; // 痕跡: 約束を破った記憶
  return makeEvent(civ, ctx.ids, { kind: "treaty_breach", title: `${M.name}が${broken.name}の約束を破った（${why}）`, participants: [{ entityId: M.id, role: "breacher" }, { entityId: w.id, role: "war" }], location: null, facts: { allianceId: broken.id, other: other?.id ?? null, heavy }, provenance: M.player ? "player" : "simulation", why });
}
function joinWar(ctx, a, w, m, host, foe, side, ev, how, depth = 1, via = null) {
  const civ = ctx.civ, M = civ.states[m], ch = chainOf(w); w.sides[side].push(m); M.warIds.push(w.id); adjustRel(M, foe, -25); addCredit(M, 0.02); ch.depth[m] = depth; ch.called[m] = true; if (via) ch.path[m] = via;
  const joined = makeEvent(civ, ctx.ids, { kind: "ally_joined", title: `${M.name}が${a.name}の約束に従い、${host.name}側で参戦した`, participants: [{ entityId: m, role: "ally" }, { entityId: w.id, role: "war" }], location: null, causes: ev ? [{ targetId: ev, relation: "reaction_to", basis: depth > 1 ? "direct" : "strong" }] : [], facts: { allianceId: a.id, obligation: oblOf(a, m), how, chainDepth: depth, via } });
  makeEvent(civ, ctx.ids, { kind: "call_answered", title: `${M.name}が${host.name}の参戦要請に応じた`, participants: [{ entityId: m, role: "answerer" }, { entityId: host.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, facts: { allianceId: a.id, answer: "join" }, provenance: M.player ? "player" : "simulation" });
  return joined;
}
/** host の同盟から、参戦を呼ぶ。深さ depth（宣戦国＝0）。onlyMust: 連鎖（depth>0）では「必ず」の義務だけを呼ぶ（R2）。参戦した国は、再帰的に自分の「必ず」同盟を呼ぶ。戻り値: 参戦した国 id の配列 */
function callFrom(ctx, w, host, foe, side, depth, ev, onlyMust) {
  const civ = ctx.civ, ch = chainOf(w), inWar = (id) => w.sides.a.includes(id) || w.sides.d.includes(id), joined = [], foeSide = side === "a" ? "d" : "a";
  for (const a of alliancesOfState(civ, host.id)) {
    if (a.members.includes(foe.id)) { if (side === "a" && depth === 0) { addCredit(host, -0.1); leaveAlliance(ctx, a, host, { why: "同盟国を攻めたため脱退した" }); } continue; }
    for (const m of [...a.members]) { const M = civ.states[m]; if (m === host.id || !M?.alive || inWar(m) || ch.called[m] || M.dependency?.overlord === foe.id) continue;
      if (a.kind === "trade") continue; const ob = foe.id === a.enemy ? "must" : oblOf(a, m); if (onlyMust && ob !== "must") continue; if (ob !== "must" && isNeutral(civ, m) && (civ.wcde.crisisx.neutral[m].since ?? 0) >= (a.formedAt ?? 0)) continue; /* R5: 中立国は「任意」の要請を受けない。中立を宣言したあとに結んだ同盟は、中立に優先する */ if (a.kind === "counter" && foe.id !== a.enemy) continue; if (ob === "defense_only" && side !== "d") continue;
      // 板挟み（R3）: 相手側の同盟にも縛られているなら、決まった順序で片方の義務を取り、もう片方を違約とする。理由を出来事に残す
      const foeAls = alliancesOfState(civ, m).filter((b) => b.id !== a.id && b.members.includes(foe.id) && bindsFoe(b, m, foeSide, host)).sort((x, y) => (x.id < y.id ? -1 : 1)), foeAl = foeAls[0] ?? null; let dil = null;
      if (foeAl) { dil = resolveDilemma(civ, m, a, foeAl, side === "d" ? "d" : "a"); ch.called[m] = true;
        if (M.player && ctx.decisions?.raise) { // v7.9.x 板挟みの決断: どちらの義務を取るか。規則の勧め（dil）と、それぞれの代償を並べる
          const d = ctx.decisions.raise(ctx, { kind: "ally_call", key: `d|${w.id}|${m}`, stateId: m, title: `板挟み: ${a.name}と${foeAl.name}の義務がぶつかっている`, body: `${host.name}と${foe.name}の戦争。${a.name}（${host.name}側）と${foeAl.name}（${foe.name}側）の両方に加わっています。規則に照らすと、${dil.winner === "host" ? a.name : foeAl.name}の義務が重い（${dil.why}）。取らなかった側の約束は破ることになり、信用と関係が下がり、年表に残ります。`, options: [{ id: "join", ja: `${a.name}の義務を取り、${host.name}側で参戦する`, hint: `${foeAl.name}の約束を破る。${foe.name}との関係が悪化${dil.winner === "host" ? "（規則の勧め）" : ""}` }, { id: "foe", ja: `${foeAl.name}の義務を取り、参戦しない`, hint: `${a.name}の約束を破る。${host.name}との関係が悪化${dil.winner === "foe" ? "（規則の勧め）" : ""}` }], payload: { warId: w.id, side, host: host.id, foe: foe.id, allianceId: a.id, ally: m, obligation: ob, depth: depth + 1, dilemma: foeAl.id, dilemmaWhy: dil.why, dilemmaHost: a.name } }); if (d) continue; }
        if (dil.winner === "foe") { if (ob === "must" || !M.player) breach(ctx, w, M, a, foeAl, dil.why, false); continue; } }
      ch.called[m] = true;
      if (M.player && ctx.decisions?.raise) { // 担当国: 「必ず」は断れない。代わりに「条約を破棄して離脱する」（R1）
        const must = ob === "must"; const d = ctx.decisions.raise(ctx, { kind: "ally_call", key: `a|${w.id}|${m}`, stateId: m, title: `同盟国${host.name}が参戦を求めている`, body: `${a.name}（${ALLIANCE_KINDS[a.kind].ja}）。${host.name}と${foe.name}の戦争。義務の強さ: ${OBLIGATIONS[ob]}。${must ? "「必ず」の義務は断れません。破るなら、条約を破棄して離脱することになります。" : ""}${dil ? `${foeAl.name}にも加わっていますが、${dil.why}、こちらの義務を取ります。` : ""}`, options: must ? [{ id: "join", ja: `${host.name}側で参戦する`, hint: `${foe.name}との関係が悪化。信用が少し上がる` }, { id: "leave", ja: "条約を破棄して離脱する", hint: "信用が大きく下がり、同盟国の恨みを買う。年表に残る" }] : [{ id: "join", ja: `${host.name}側で参戦する`, hint: `${foe.name}との関係が悪化。信用が少し上がる` }, { id: "refuse", ja: "参戦を断る", hint: `${host.name}との関係が悪化。信用が少し下がる` }, { id: "mediate", ja: "調停に回る", hint: "双方に停戦を促す。どちらの側にも立たない" }], payload: { warId: w.id, side, host: host.id, foe: foe.id, allianceId: a.id, ally: m, obligation: ob, depth: depth + 1, dilemma: foeAl?.id ?? null, dilemmaWhy: dil?.why ?? null } }); if (d) continue; }
      if (aiJoins(ctx, a, w, m, host, foe, side)) { const evj = joinWar(ctx, a, w, m, host, foe, side, ev, "ai", depth + 1, host.id); joined.push(m); if (foeAl) { breach(ctx, w, M, foeAl, a, dil.why, false); leaveAlliance(ctx, foeAl, M, { why: "約束を破って相手側についたため脱退した", penalty: false }); }
        if (depth + 1 < CHAIN_MAX_DEPTH) joined.push(...callFrom(ctx, w, M, foe, side, depth + 1, evj?.eventId ?? ev, true)); }
      else if (ob === "must") { addCredit(M, -0.05); }
    }
  }
  return joined;
}
/** v7.9.x R4〜R6: 保障・中立・密約による参戦。同盟とは別の約束（必ず）。AI は確実に参戦、担当国は「参戦する／条約を破棄して離脱する」。参戦した国は、さらに自分の「必ず」同盟を呼ぶ（連鎖） */
function callExtra(ctx, w, atk, def, ev) {
  const civ = ctx.civ, ch = chainOf(w), inWar = (id) => w.sides.a.includes(id) || w.sides.d.includes(id);
  const bring = (id, name, host, foe, side, how, pseudoId) => {
    const M = civ.states[id]; if (!M?.alive || inWar(id) || ch.called[id] || M.dependency?.overlord === foe.id) return false; ch.called[id] = true;
    const al = { id: pseudoId, name, kind: "defense", obligation: "must", memberObl: {}, members: [host.id, id], active: false };
    if (M.player && ctx.decisions?.raise) { const d = ctx.decisions.raise(ctx, { kind: "ally_call", key: `x|${w.id}|${id}|${pseudoId}`, stateId: id, title: `${name}の約束により、参戦が求められている`, body: `${host.name}と${foe.name}の戦争。${name}は「必ず」の約束です。断れません。破るなら、約束を破棄して離脱することになります。`, options: [{ id: "join", ja: `${host.name}側で参戦する`, hint: `${foe.name}との関係が悪化。信用が少し上がる` }, { id: "leave", ja: "約束を破棄して離脱する", hint: "信用が大きく下がり、相手の恨みを買う。年表に残る" }], payload: { warId: w.id, side, host: host.id, foe: foe.id, allianceId: pseudoId, allianceName: name, ally: id, obligation: "must", depth: 1, dilemma: null, dilemmaWhy: null } }); if (d) return true; }
    const evj = joinWar(ctx, al, w, id, host, foe, side, ev, how, 1, host.id); if (CHAIN_MAX_DEPTH > 1) callFrom(ctx, w, M, foe, side, 1, evj?.eventId ?? ev, true); return true;
  };
  violateNeutrality(ctx, atk, def); // R5: 中立国への侵入。攻めた側の信用が下がる
  for (const g of guaranteesFor(civ, def.id)) if (g.by !== atk.id) bring(g.by, `${def.name}の保障`, def, atk, "d", "guarantee", g.id); // R4: 保障された国への侵略
  for (const [host, foe, side] of [[atk, def, "a"], [def, atk, "d"]]) for (const sp of secretsOf(civ, host.id)) { // R6: 密約
    const partner = sp.a === host.id ? sp.b : sp.a; if (sp.kind === "alliance" && (!sp.enemy || sp.enemy === foe.id) && partner !== foe.id) { if (bring(partner, "密約", host, foe, side, "secret", sp.id)) exposeSecret(ctx, sp, { how: "発動" }); } }
  for (const sp of secretsOf(civ, atk.id)) if (sp.kind === "nonaggression" && (sp.a === def.id || sp.b === def.id)) { addCredit(atk, -0.1); exposeSecret(ctx, sp, { how: "発動" }); } // 不可侵の密約を破って攻めた
}
/** 同盟以外の経路（入札・保障・密約）で国 m を、host 側で参戦させる。連鎖も走る。戻り値は参戦の出来事（ally_joined）。wardiplo.js から使う */
export function joinWarExternal(ctx, w, m, hostId, how, name = "約束") {
  const civ = ctx.civ, host = civ.states[hostId], M = civ.states[m], side = sideOf(w, hostId); if (!host || !M?.alive || !side) return null; const foe = civ.states[side === "a" ? w.defender : w.aggressor], ch = chainOf(w);
  if (w.sides.a.includes(m) || w.sides.d.includes(m)) return null; ch.called[m] = true; const al = { id: `ext_${how}`, name, kind: "defense", obligation: "must", memberObl: {}, members: [hostId, m], active: false };
  const evj = joinWar(ctx, al, w, m, host, foe, side, w.declaredEvent, how, 1, hostId); callFrom(ctx, w, M, foe, side, 1, evj?.eventId ?? w.declaredEvent, true); return evj;
}
/** 開戦時: 同盟の参戦要請。declareWar から。ev は開戦の出来事 id。参戦した国の「必ず」同盟へ連鎖する（深さの上限 CHAIN_MAX_DEPTH・同じ国は 1 戦争 1 回） */
export function callAlliances(ctx, w, atk, def) {
  const civ = ctx.civ; ensureAlliances(ctx); const ev = w.declaredEvent, ch = chainOf(w); ch.called[atk.id] = true; ch.called[def.id] = true; ch.depth[atk.id] = 0; ch.depth[def.id] = 0;
  for (const [side, host, foe] of [["a", atk, def], ["d", def, atk]]) callFrom(ctx, w, host, foe, side, 0, ev, false);
  callExtra(ctx, w, atk, def, ev); // v7.9.x R4〜R6: 保障国・密約の相手
  w.aiCallDue = ctx.civ.monthIndex; // v7.5.0: AI の国が友好的な国へ参戦を要求することがある。宣戦の直後は目的などを変えず、翌月以降の月の処理で（warfare.js）
}
/** 同盟国の参戦要請への答え（決断 alliance_call の本体）。join／decline／mediate */
export function answerCall(ctx, d, opt) {
  const civ = ctx.civ, p = d.payload, w = civ.wars[p.warId], a = alliancesOf(civ).items[p.allianceId], M = civ.states[p.ally], host = civ.states[p.host], foe = civ.states[p.foe]; if (!w || w.status !== "active" || !M?.alive || !host?.alive) return { ok: true, note: "戦争はすでに終わっていた" };
  if (w.sides.a.includes(M.id) || w.sides.d.includes(M.id)) return { ok: true, note: "すでに参戦している" };
  if (opt === "join") { const depth = p.depth ?? 1; const evj = joinWar(ctx, a ?? { name: p.allianceName ?? "同盟", id: p.allianceId ?? "?", memberObl: {}, obligation: p.obligation, kind: "defense" }, w, M.id, host, foe, p.side, w.declaredEvent, "player", depth, host.id); wlog(ctx, w, "ally_joined", `${M.name}が${host.name}側で参戦した`);
    const foeAl = p.dilemma ? alliancesOf(civ).items[p.dilemma] : null; if (foeAl?.active) { breach(ctx, w, M, foeAl, a, p.dilemmaWhy ?? "板挟みの末", false); leaveAlliance(ctx, foeAl, M, { why: "約束を破って相手側についたため脱退した", penalty: false }); }
    if (depth < CHAIN_MAX_DEPTH) callFrom(ctx, w, M, foe, p.side, depth, evj?.eventId ?? w.declaredEvent, true); return { ok: true, note: `${host.name}側で参戦した` }; }
  if (opt === "foe") { // 板挟み: 相手側の同盟の義務を取り、host 側の約束を破る
    chainOf(w).called[M.id] = true; if (a) breach(ctx, w, M, a, p.dilemma ? alliancesOf(civ).items[p.dilemma] : null, p.dilemmaWhy ?? "板挟みの末", false);
    makeEvent(civ, ctx.ids, { kind: "call_answered", title: `${M.name}が板挟みの末、${host.name}の要請に応えなかった`, participants: [{ entityId: M.id, role: "answerer" }, { entityId: host.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, facts: { allianceId: p.allianceId, answer: "foe", obligation: p.obligation }, provenance: "player", why: "相手側の同盟の義務を取った" }); return { ok: true, note: "相手側の義務を取り、参戦しなかった（約束を破った代償を負った）" }; }
  if (opt === "leave" || ((opt === "refuse" || opt === "decline") && p.obligation === "must")) { // R1: 「必ず」の義務は断れない。破るなら、条約を破棄して離脱する（重い代償）
    chainOf(w).called[M.id] = true; if (a?.active) { breach(ctx, w, M, a, null, "「必ず」の義務を果たさず離脱した", true); leaveAlliance(ctx, a, M, { why: "条約を破棄して離脱した" }); } else { addCredit(M, -0.15); adjustRel(M, host, -25); }
    makeEvent(civ, ctx.ids, { kind: "call_answered", title: `${M.name}が${host.name}の参戦要請に応えず、同盟を離脱した`, participants: [{ entityId: M.id, role: "answerer" }, { entityId: host.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, facts: { allianceId: p.allianceId, answer: "leave", obligation: p.obligation }, provenance: "player", why: "必ず参戦の義務を破り、条約を破棄して離脱した" }); return { ok: true, note: "条約を破棄して離脱した（信用が大きく下がり、同盟国の恨みを買った）" }; }
  if (opt === "refuse" || opt === "decline") { addCredit(M, -0.05); adjustRel(M, host, -10); makeEvent(civ, ctx.ids, { kind: "call_answered", title: `${M.name}が${host.name}の参戦要請を断った`, participants: [{ entityId: M.id, role: "answerer" }, { entityId: host.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, facts: { allianceId: p.allianceId, answer: "decline", obligation: p.obligation }, provenance: "player", why: "任意の参戦を断った" }); return { ok: true, note: "参戦を断った" }; }
  adjustRel(M, host, -3); adjustRel(M, foe, 3); addCredit(M, -0.02); w.mediated = { by: M.id, at: civ.monthIndex }; for (const id of [w.aggressor, w.defender]) { const s = civ.states[id]; if (s?.politics) s.politics.fatigue = clamp((s.politics.fatigue ?? 0) + 0.05); }
  makeEvent(civ, ctx.ids, { kind: "call_answered", title: `${M.name}が調停に回り、停戦を促した`, participants: [{ entityId: M.id, role: "mediator" }, { entityId: host.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, facts: { allianceId: p.allianceId, answer: "mediate" }, provenance: "player" }); return { ok: true, note: "調停に回った（双方の疲労が増し、停戦が受け入れられやすくなる）" };
}
/** 参戦要請の決断。従来の ally_call（従属国の呼びかけなど）と同じ種類のまま、義務の強さと調停の選択肢を足した（決断の本体を差し替える） */
export function registerAllianceDecisions() { registerDecision("ally_call", (ctx, d, opt) => answerCall(ctx, d, opt)); registerDecision("war_call", (ctx, d, opt) => answerWarCall(ctx, d, opt)); }
export function pendingCall(civ, warId, stateId) { return (civ.wcde?.decisions?.queue ?? []).find((d) => d.kind === "ally_call" && d.payload.warId === warId && d.stateId === stateId) ?? null; }
export { resolveDecision, PACT_PURPOSES, pactAccepts, cleanAllianceName };

/* ---------- v7.5.0 B2: 同盟の名前（自動命名・変更・結成時の確認） ---------- */
/** 自動の同盟名。A 分野の allianceNameFor があればそれを使う（なければ null で、既存の命名に落ちる） */
export function autoAllianceName(ctx, o) {
  const f = NAMING.allianceNameFor; if (typeof f !== "function") return null;
  try { const members = o.members ?? o.memberIds ?? []; const n = f(ctx, { kind: o.kind, leaderId: o.leaderId, memberIds: members, year: ctx.civ.date?.year ?? Math.floor(ctx.civ.monthIndex / 12) }); return typeof n === "string" && n.trim() ? cleanAllianceName(n) : null; } catch { return null; }
}
/** 結成の前に、プレイヤーへ見せる名前の案（変更できる）。自動命名があればそれ、なければ既存の形 */
export function suggestAllianceName(ctx, { kind, leaderId, memberIds = [] }) {
  const L = ctx.civ.states[leaderId]; if (!L) return null; const members = [...new Set([leaderId, ...memberIds])];
  return autoAllianceName(ctx, { kind, leaderId, members }) ?? `${L.nameBase ?? L.name}${members.length > 2 ? "同盟" : "との同盟"}`;
}
/** 同盟の名前を変える（盟主だけ）。条約・盟約の名前も合わせる */
export function renameAlliance(ctx, a, name) {
  const n = cleanAllianceName(name); if (!n) return { ok: false, error: "名前は 1〜24 文字で入れてください" }; if (n === a.name) return { ok: true, changed: false };
  const old = a.name; a.name = n; if (a.legacy?.pactId) { const p = pactsOf(ctx.civ).items[a.legacy.pactId]; if (p) p.name = n; }
  hist(ctx.civ, a, "renamed", a.leaderId, `${old}から${n}へ改称した`); return { ok: true, changed: true, name: n };
}

/* ---------- v7.5.0 B2: 他国への参戦要求（同盟国には義務に応じて、非同盟国には戦争目標の分け前を見返りに） ---------- */
/** 見返りにできる戦争目標（相手の盟主に対する分け前）。value: 受け手にとっての魅力 */
export const CALL_GOALS = Object.freeze({ territory: { value: 0.3 }, reparations: { value: 0.15 }, subjugate: { value: 0.4 } });
/** 参戦の要求を AI が受けるか（決定的）。関係・相手の脅威・分け前・疲れ・要求国の信用で決める */
export function aiAcceptsCall(ctx, w, caller, callee, foe, goalKind) {
  const civ = ctx.civ, rel = callee.relations?.[caller.id] ?? 0, relFoe = callee.relations?.[foe.id] ?? 0;
  if (callee.dependency) return { ok: false, why: "従属している" }; if (atWarWith(civ, callee, caller)) return { ok: false, why: "要求国と交戦中" };
  if (alliancesOfState(civ, callee.id).some((b) => b.members.includes(foe.id))) return { ok: false, why: "相手の同盟国" }; if (relFoe > 60) return { ok: false, why: "相手と親しい" };
  const u = (hashSeed(w.id, callee.id, caller.id, "calltoarms") % 1000) / 1000, threat = (foe.army ?? 0) / Math.max(1, callee.army ?? 1);
  const score = 0.35 + rel / 200 + (CALL_GOALS[goalKind]?.value ?? 0) - clamp(threat * 0.12, 0, 0.35) - (callee.politics?.fatigue ?? 0) * 0.4 - (credit(caller) < 0.4 ? 0.15 : 0);
  return { ok: u < clamp(score, 0.05, 0.9), score };
}
function joinByCall(ctx, w, caller, M, foe, side, goalKind, how) {
  const civ = ctx.civ; w.sides[side].push(M.id); M.warIds.push(w.id); adjustRel(M, foe, -25); adjustRel(M, caller, 8); addCredit(M, 0.02);
  (w.goals ??= []).push({ by: M.id, kind: goalKind, target: foe.id, via: "call" });
  makeEvent(civ, ctx.ids, { kind: "call_answered", title: `${M.name}が${caller.name}の参戦要求に応じ、${GOAL_KINDS[goalKind].ja}の分け前を条件に参戦した`, participants: [{ entityId: M.id, role: "answerer" }, { entityId: caller.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, causes: w.declaredEvent ? [{ targetId: w.declaredEvent, relation: "reaction_to", basis: "strong" }] : [], facts: { answer: "join", goal: goalKind, how }, provenance: M.player ? "player" : "simulation" });
  wlog(ctx, w, "ally_joined", `${M.name}が${caller.name}側で参戦した（見返り: ${GOAL_KINDS[goalKind].ja}）`);
}
function declineCall(ctx, w, caller, M, goalKind) { adjustRel(M, caller, -5); addCredit(M, -0.02); if (M.player || caller.player) makeEvent(ctx.civ, ctx.ids, { kind: "call_answered", title: `${M.name}が${caller.name}の参戦要求を断った`, participants: [{ entityId: M.id, role: "answerer" }, { entityId: caller.id, role: "caller" }, { entityId: w.id, role: "war" }], location: null, facts: { answer: "decline", goal: goalKind }, provenance: M.player ? "player" : "simulation", why: "断ったため、信頼が下がった" }); }
/** 参戦の要求。担当国が受け手なら決断（war_call）を出して待つ。AI なら、その場で受けるか断る。戻り値: { ok, state: "joined"|"declined"|"pending" } */
export function callToArms(ctx, { warId, callerId, targetId, goal = "territory" }) {
  const civ = ctx.civ, w = civ.wars[warId], caller = civ.states[callerId], M = civ.states[targetId];
  if (!w || w.status !== "active") return { ok: false, error: "進行中の戦争ではありません" }; if (!caller?.alive || !M?.alive || callerId === targetId) return { ok: false, error: "国が存在しません" };
  const side = sideOf(w, callerId); if (!side) return { ok: false, error: "要求する国が、この戦争に参加していません" }; if (sideOf(w, targetId)) return { ok: false, error: "その国はすでにこの戦争に参加しています" };
  if (!CALL_GOALS[goal]) return { ok: false, error: "見返りは、領土・賠償・従属化から選びます" };
  const foe = civ.states[leaderOf(w, otherSide(side))]; if (!foe?.alive) return { ok: false, error: "敵の盟主がいません" }; if (targetId === foe.id) return { ok: false, error: "敵の盟主には要求できません" };
  w.calls ??= {}; if (w.calls[targetId]) return { ok: false, error: "その国には、この戦争ですでに要求しました" };
  w.calls[targetId] = { by: callerId, at: civ.monthIndex, goal, result: "pending" };
  if (M.player && ctx.decisions?.raise) {
    ctx.decisions.raise(ctx, { kind: "war_call", key: `c|${w.id}|${M.id}`, stateId: M.id, title: `${caller.name}が参戦を求めている`, body: `${caller.name}と${foe.name}の戦争。見返りは、${foe.name}に対する「${GOAL_KINDS[goal].ja}」の分け前です（講和で、戦争スコアの範囲で取れます）。`, options: [{ id: "join", ja: `${caller.name}側で参戦する`, hint: `${foe.name}との関係が悪化。${caller.name}との関係が良くなる` }, { id: "refuse", ja: "断る", hint: `${caller.name}との関係と信頼が少し下がる` }], payload: { warId: w.id, caller: callerId, ally: M.id, foe: foe.id, side, goal } });
    return { ok: true, state: "pending" };
  }
  const r = aiAcceptsCall(ctx, w, caller, M, foe, goal);
  if (r.ok) { joinByCall(ctx, w, caller, M, foe, side, goal, "ai"); w.calls[targetId].result = "joined"; return { ok: true, state: "joined" }; }
  declineCall(ctx, w, caller, M, goal); w.calls[targetId].result = "declined"; return { ok: true, state: "declined", why: r.why ?? "条件が合わなかった" };
}
/** 担当国への参戦要求への答え（決断 war_call の本体） */
export function answerWarCall(ctx, d, opt) {
  const civ = ctx.civ, p = d.payload, w = civ.wars[p.warId], caller = civ.states[p.caller], M = civ.states[p.ally], foe = civ.states[p.foe];
  if (!w || w.status !== "active" || !M?.alive || !caller?.alive) return { ok: true, note: "戦争はすでに終わっていた" }; if (sideOf(w, M.id)) return { ok: true, note: "すでに参戦している" };
  if (opt === "join") { joinByCall(ctx, w, caller, M, foe, p.side, p.goal, "player"); if (w.calls?.[M.id]) w.calls[M.id].result = "joined"; return { ok: true, note: `${caller.name}側で参戦した` }; }
  declineCall(ctx, w, caller, M, p.goal); if (w.calls?.[M.id]) w.calls[M.id].result = "declined"; return { ok: true, note: "断った（関係と信頼が少し下がった）" };
}
export const pendingWarCall = (civ, warId, stateId) => (civ.wcde?.decisions?.queue ?? []).find((d) => d.kind === "war_call" && d.payload.warId === warId && d.stateId === stateId) ?? null;
/** 開戦時、AI の国が、友好的な国（関係 10 以上。実際の世界では関係の上位約 1 割）へ参戦を 1 か国だけ要求することがある（約 3 割）。担当国は呼ばない（担当国には宣戦の画面から） */
export function aiCallsAtStart(ctx, w, atk, def) {
  const civ = ctx.civ;
  for (const [host, foe] of [[atk, def], [def, atk]]) {
    if (host.player || hashSeed(w.id, host.id, "aicall") % 100 >= 30) continue;
    const cand = Object.values(civ.states).filter((s) => s.alive && !s.player && s.id !== host.id && s.id !== foe.id && !sideOf(w, s.id) && !s.dependency && (host.relations?.[s.id] ?? 0) >= 10 && (s.relations?.[foe.id] ?? 0) <= 10).sort((x, y) => ((host.relations[y.id] ?? 0) - (host.relations[x.id] ?? 0)) || (x.id < y.id ? -1 : 1))[0];
    if (cand) callToArms(ctx, { warId: w.id, callerId: host.id, targetId: cand.id, goal: "territory" });
  }
}
