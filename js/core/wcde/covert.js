// v7.5.1: 間接的な工作（担当国が使う）・原因から結果への確率モデル・連鎖の登場人物の実体化。
//   ・担当国は、政体の直接変更や指導者の解任ができない（commands.js）。代わりに「工作」で、選挙・内戦・政変の「傾き」を動かす。
//       資金援助／報道／武器の供与／候補者の擁立／軍の一部との接触。結果は成功・失敗・露見がある。
//   ・傾き（st.tilt）は、連鎖の分かれ目（選挙で勝つのはどちらか／政変は成功するか／内戦はどちらが優勢か）の確率を動かす。月ごとにゆっくり薄れる。
//   ・分かれ目の確率は、痕跡（不満・過激化…）・安定度・軍の支持・傾きから計算する（modelProb）。
//   ・党首・将校は名前だけでなく人物（civ.figures）として生まれる。処刑・恩赦は実際の人物の生死・経歴になる。
import { hashSeed } from "../civ/civ-state.js";
import { makeEvent } from "../civ/events.js";
import { adjustRel } from "../civ/diplomacy.js";
import { lifeScale } from "../civ/species.js";
import { createFigure } from "./domains/people.js";
import { regimeClass } from "./arcs.js";
import { eraOf } from "./era.js";
import { pickTraits } from "./traits.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), r2 = (x) => Math.round(x * 100) / 100;
const U = (civ, ...p) => (hashSeed(civ.historySeed, "cov", ...p) % 1000003) / 1000003;
const scaleOf = (st) => 20 + (st.pop ?? 0) * 0.0003;

export const OPS = Object.freeze({
  fund: { ja: "資金援助", desc: "政党に資金を流し、選挙で戦えるようにする", cost: 0.5, sides: { party: "過激な政党", opp: "穏健な野党" } },
  press: { ja: "報道工作", desc: "新聞・放送を通じて世論を傾ける", cost: 0.3, sides: { party: "過激な政党の主張", opp: "穏健な野党の主張", gov: "政府の主張" } },
  arms: { ja: "武器の供与", desc: "内戦・蜂起の一方に武器を送る", cost: 0.8, sides: { gov: "政府側", rebel: "反乱側" } },
  candidate: { ja: "候補者の擁立", desc: "選挙のある国で、穏健な候補を立てて後押しする", cost: 0.6, sides: { opp: "穏健な野党" }, regime: "dem" },
  officers: { ja: "軍の一部との接触", desc: "将校団に近づき、政変への態度を傾ける", cost: 0.7, sides: { mil: "政変に傾ける", gov: "政府に引き留める" } },
});
export const TILT_JA = Object.freeze({ party: "過激な政党", opp: "穏健な野党", gov: "政府", rebel: "反乱側", mil: "軍の政変への傾き" });
export const SCAR_JA = Object.freeze({ defeat: "敗戦", humiliation: "屈辱", reparation: "賠償の重荷", resentment: "民の不満", radical: "過激化", inflation: "物価の乱れ", coupfear: "政変への恐れ" });

// ---- 傾き
export function addTilt(st, key, d) { const t = (st.tilt ??= {}); t[key] = r2(clamp((t[key] ?? 0) + d, -2, 2)); if (Math.abs(t[key]) < 0.02) delete t[key]; if (!Object.keys(t).length) delete st.tilt; }
export function decayTilt(st) { const t = st.tilt; if (!t) return; for (const k of Object.keys(t)) { t[k] *= 0.985; if (Math.abs(t[k]) < 0.05) delete t[k]; } if (!Object.keys(t).length) delete st.tilt; }

// ---- 確率モデル
/** 選挙の得票率の見込み（過激な政党／穏健な野党）。痕跡・傾き・安定度から */
export function voteShare(st) {
  const sc = st.scar ?? {}, t = st.tilt ?? {}, mood = (sc.radical ?? 0) + 0.5 * (sc.resentment ?? 0) + 0.3 * (sc.humiliation ?? 0);
  const party = clamp(0.12 + 0.12 * mood + 0.08 * ((t.party ?? 0) - (t.opp ?? 0)) - 0.1 * ((st.stability ?? 0.5) - 0.5), 0.03, 0.7);
  const opp = clamp(0.38 - 0.03 * mood + 0.08 * ((t.opp ?? 0) - (t.party ?? 0)) + 0.05 * ((st.stability ?? 0.5) - 0.5), 0.1, 0.6);
  return { party: r2(party), opp: r2(opp) };
}
/** 分かれ目の確率。key: elect（過激な政党が選挙で勝つ）／coup（政変の側が優勢）／rebel（反乱側が優勢）。\"!\" を付けると、起きない確率 */
export function modelProb(ctx, st, key) {
  const neg = key[0] === "!", k = neg ? key.slice(1) : key, t = st.tilt ?? {}, sc = st.scar ?? {}, F = st.politics?.factions; let p = 0.5;
  if (k === "elect") { const v = voteShare(st); p = 0.5 + 2.4 * (v.party - v.opp); }
  else if (k === "coup") p = 0.45 + 0.4 * ((F?.military?.support ?? 0.5) - 0.5) + 0.2 * (t.mil ?? 0) + 0.06 * (sc.radical ?? 0) - 0.25 * ((st.stability ?? 0.5) - 0.5) - 0.05 * (sc.coupfear ?? 0);
  else if (k === "rebel") p = 0.45 + 0.2 * ((t.rebel ?? 0) - (t.gov ?? 0)) - 0.35 * ((st.stability ?? 0.5) - 0.5) + 0.05 * (sc.resentment ?? 0);
  p = clamp(p, 0.05, 0.95); return neg ? 1 - p : p;
}

// ---- 登場人物の実体化
/** 連鎖の登場人物（党首・将校）を、実在の人物（civ.figures）にする。名前は castOf が決めたもの */
export function ensureCastFigure(ctx, st, c) {
  const { civ } = ctx; if (!c.officer) return null; let f = c.officerId ? civ.figures?.[c.officerId] : null;
  if (f && f.name === c.officer) return f; // 同じ名前のあいだは同じ人物（処刑・死亡のあとも、世代が進むまで作り直さない）
  const born = civ.monthIndex - Math.round((32 + (hashSeed(st.id, "castage", c.gen ?? 0, c.officer) % 22)) * 12 * lifeScale(civ, st));
  f = createFigure(ctx, st, { name: c.officer, bornAt: born, houseId: null, role: "party_officer" }); f.party = c.party; f.cast = true; f.traits = pickTraits(hashSeed(civ.historySeed, "castfig", st.id, c.officer), "b", 2); f.career = "party_leader"; f.history.push({ at: civ.monthIndex, kind: "rose_to_prominence", note: `${c.party}の党首（将校）として表に出た` });
  c.officerId = f.id; return f;
}
/** 党首の処刑・恩赦・追放。実在の人物の生死・経歴になる */
export function fateOfOfficer(ctx, st, how) {
  const { civ } = ctx, c = st.cast, f = c?.officerId ? civ.figures?.[c.officerId] : null; if (!f || f.diedAt != null) return false; const mi = civ.monthIndex;
  const J = { execute: ["executed", "処刑された"], pardon: ["pardoned", "恩赦を受けた"], exile: ["exiled", "国外へ追われた"] }[how]; if (!J) return false;
  f.history.push({ at: mi, kind: J[0], stateId: st.id });
  if (how === "execute") f.diedAt = mi; else f.retired = mi;
  makeEvent(civ, ctx.ids, { kind: "figure_" + J[0], title: `${st.name}で、${c.party ?? "政党"}の党首${f.name}が${J[1]}`, participants: [{ entityId: st.id, role: "state" }, { entityId: f.id, role: "figure" }], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, facts: { stateId: st.id, figureId: f.id }, provenance: "simulation" });
  return true;
}

// ---- 工作
export function opCost(actor, kind) { return Math.round((OPS[kind]?.cost ?? 0.5) * scaleOf(actor) * 3); }
export function canRunOp(ctx, actor, target, kind, side) {
  const { civ } = ctx, O = OPS[kind]; if (!O) return { ok: false, error: "その工作はありません" }; if (!actor?.alive) return { ok: false, error: "その国家は存在しません" }; if (!target?.alive) return { ok: false, error: "相手の国家が存在しません" };
  if (!O.sides[side]) return { ok: false, error: "その側には工作できません" }; if (O.regime && regimeClass(target) !== O.regime) return { ok: false, error: "選挙のある体制の国にだけ使える工作です" };
  if (kind === "arms" && target.id !== actor.id && (actor.relations?.[target.id] ?? 0) < -60) return { ok: false, error: "関係が悪すぎて、武器を送る経路がありません" };
  const cost = opCost(actor, kind); if ((actor.treasury ?? 0) < cost) return { ok: false, error: `国庫が足りません（必要 ${cost}）` };
  const last = (actor.opsLog ?? []).find((x) => x.target === target.id && x.kind === kind && civ.monthIndex - x.at < 6); if (last) return { ok: false, error: "同じ相手への同じ工作は、半年あけてください" };
  return { ok: true, cost };
}
export function runOp(ctx, actor, { targetId, kind, side }) {
  const { civ } = ctx, target = civ.states[targetId ?? actor?.id], chk = canRunOp(ctx, actor, target, kind, side); if (!chk.ok) return chk;
  const mi = civ.monthIndex, domestic = target.id === actor.id; actor.treasury -= chk.cost;
  const roll = U(civ, actor.id, target.id, kind, side, mi), pOk = clamp(0.62 + 0.1 * ((actor.stability ?? 0.5) - 0.5) + clamp((eraOf(actor) - eraOf(target)) * 0.04, -0.12, 0.12) - (domestic ? 0.12 : 0.2 * ((target.stability ?? 0.5) - 0.5)), 0.2, 0.9), success = roll < pOk;
  const exposed = !success || U(civ, actor.id, target.id, kind, "x", mi) < (domestic ? 0.08 : 0.14);
  if (success) applyEffect(ctx, target, kind, side);
  if (exposed && !domestic) { adjustRel(actor, target, -18); (target.flags ??= {}).exposedOp = mi; const sc = (target.scar ??= {}); sc.resentment = Math.min(6, (sc.resentment ?? 0) + 0.1); }
  const log = (actor.opsLog ??= []); log.unshift({ at: mi, target: target.id, kind, side, ok: success, exposed }); if (log.length > 24) log.length = 24;
  makeEvent(civ, ctx.ids, { kind: exposed ? "covert_exposed" : "covert_op", title: exposed ? `${actor.name}による${target.name}への${OPS[kind].ja}が露見した` : `${actor.name}が${target.name}で${OPS[kind].ja}を行った`, participants: [{ entityId: actor.id, role: "state" }, ...(domestic ? [] : [{ entityId: target.id, role: "target" }])], facts: { stateId: actor.id, targetId: target.id, kind, side, success, secret: !exposed }, provenance: actor.player ? "player" : "simulation" });
  return { ok: true, success, exposed, cost: chk.cost, note: success ? (exposed ? "工作は進んだが、露見した" : "工作は進んだ") : "工作は失敗し、露見した" };
}
function applyEffect(ctx, target, kind, side) {
  const sc = (target.scar ??= {}), F = target.politics?.factions, bump = (k, d) => { sc[k] = clamp((sc[k] ?? 0) + d, 0, 6); if (sc[k] <= 0) delete sc[k]; };
  if (kind === "fund") { addTilt(target, side, 0.45); if (side === "party") bump("radical", 0.12); }
  else if (kind === "press") { if (side === "gov") { addTilt(target, "party", -0.2); bump("resentment", -0.1); } else { addTilt(target, side, 0.3); if (side === "party") bump("resentment", 0.1); } }
  else if (kind === "arms") { addTilt(target, side, 0.5); if (side === "rebel") bump("radical", 0.1); }
  else if (kind === "candidate") { addTilt(target, "opp", 0.5); addTilt(target, "party", -0.15); }
  else if (kind === "officers") { addTilt(target, "mil", side === "mil" ? 0.5 : -0.5); if (side === "mil") { bump("coupfear", 0.15); const f = F?.military; if (f) f.support = clamp(f.support + 0.02); } }
}
/** 担当国の「いま起きていること」: 痕跡（強い順）・進行中の連鎖・傾き・予約された出来事。画面の表示用（何も変えない） */
export function situationOf(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex, scars = Object.entries(st.scar ?? {}).map(([k, v]) => ({ key: k, ja: SCAR_JA[k] ?? k, v: r2(v) })).sort((a, b) => b.v - a.v);
  const pending = (st.evq ?? []).map((q) => ({ id: q.id, in: Math.max(0, q.at - mi) })).sort((a, b) => a.in - b.in);
  return { scars, pending, tilt: Object.entries(st.tilt ?? {}).map(([k, v]) => ({ key: k, ja: TILT_JA[k] ?? k, v: r2(v) })), vote: voteShare(st), cast: st.cast ? { party: st.cast.party, opp: st.cast.opp, officer: st.cast.officer, officerId: st.cast.officerId ?? null } : null, ops: (st.opsLog ?? []).slice(0, 8) };
}
