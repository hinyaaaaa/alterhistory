// v7.9.x M3-1/2: 外交の危機。宣戦の前に、緊張 → 抗議 → 最後通牒 → 動員 → 宣戦 の段階を踏む（docs/CRISIS_API.md）。
//   civ.wcde.crises[id] = { id, a, b, stage, demands:{primary[],secondary[]}, deadline, mobil:{国:0..1}, mobTarget:{国:0.5|1}, cost:{国:費用}, blocs:{a[],b[]}, stances, history[], name, warId, … }  … 無ければ作る（素の JSON）
//   緊張（tension）は保存せず、世界の状態から毎回計算する（tensionOf）。保存するのは危機の記録だけ。
//   宣戦は危機の出口。例外は奇襲（動員なしの宣戦）で、信用と安定が下がる（markSurprise）。AI の危機の開き方は決定的（乱数なし。国 id・月のハッシュ）で、弱い国ばかりを狙わない。
import { adjustRel, atWarWith, declareWar, strength, neighborStates } from "../civ/diplomacy.js";
import { makeEvent } from "../civ/events.js";
import { hashSeed } from "../civ/civ-state.js";
import { applyDemand, checkDemand } from "./war-peace.js";
import { DEMAND_KINDS, validateGoals } from "./war-core.js";
import { alliancesOfState } from "./war-alliance.js";
import { crisisX, nextId, stepSecrets, giveGuarantee, declareNeutrality } from "./guarantee.js";
import { mobilizationSpeed } from "./domains/doctrine.js";
import { registerDecision } from "./decisions.js";
import { byState, neighborGroups } from "../civ/spatial.js";
import { registerBidDecision } from "./wardiplo.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const addCredit = (st, d) => { st.credibility = Math.round(clamp((st.credibility ?? 0.7) + d) * 100) / 100; };
export const CRISIS_STAGES = Object.freeze({ tension: "緊張", protest: "抗議", ultimatum: "最後通牒", mobilizing: "動員", war: "戦争", resolved: "決着", backdown: "引き下がり" });
const ORDER = ["tension", "protest", "ultimatum", "mobilizing", "war"];
const ACTIVE = new Set(["tension", "protest", "ultimatum", "mobilizing"]);
export const crisesOf = (civ) => (civ.wcde.crises ??= {});
export const isActiveCrisis = (c) => ACTIVE.has(c.stage);
/** 同じ 2 国の危機が、直近 months か月以内に終わっていれば true（同じ相手に繰り返し危機を開かない。冷却） */
export const recentCrisis = (civ, a, b, months = 60) => Object.values(crisesOf(civ)).some((c) => ((c.a === a && c.b === b) || (c.a === b && c.b === a)) && !isActiveCrisis(c) && c.endedAt != null && civ.monthIndex - c.endedAt < months);
export const crisisBetween = (civ, a, b) => Object.values(crisesOf(civ)).find((c) => isActiveCrisis(c) && ((c.a === a && c.b === b) || (c.a === b && c.b === a))) ?? null;
const alive = (civ, id) => !!civ.states[id]?.alive;
const shortName = (n) => String(n ?? "").replace(/(神聖)?(王国|教国|帝国|共和国|連合|国)$/, "") || String(n);
const log = (civ, c, by, reason) => { c.history.push({ t: civ.monthIndex, stage: c.stage, by, reason }); };

// ---- 緊張（計算。保存しない）
export function tensionOf(ctx, a, b) {
  const civ = ctx.civ, rel = clamp(-(a.relations?.[b.id] ?? 0) / 100), grudge = clamp(a.grudges?.[b.id] ?? 0), ratio = strength(civ, a) / Math.max(1, strength(civ, b)), gap = clamp((ratio - 1) / 2);
  const near = neighborStates(ctx, a).includes(b.id) ? 1 : 0; let bloc = 0; for (const al of alliancesOfState(civ, a.id)) { if (al.kind === "counter" && al.enemy === b.id) bloc = Math.max(bloc, 1); else if (al.members.some((m) => m !== a.id && (civ.states[m]?.relations?.[b.id] ?? 0) < -30)) bloc = Math.max(bloc, 0.5); }
  const scar = clamp(((a.scar?.resentment ?? 0) + (a.scar?.humiliation ?? 0)) / 6);
  const parts = [{ k: "関係の悪さ", v: 0.34 * rel }, { k: "恨み", v: 0.22 * grudge }, { k: "力の差（有利）", v: 0.14 * gap }, { k: "国境を接する", v: 0.1 * near }, { k: "同盟ブロックの対立", v: 0.12 * bloc }, { k: "敗戦・屈辱の痕跡", v: 0.08 * scar }];
  return { value: clamp(parts.reduce((s, p) => s + p.v, 0)), parts: parts.map((p) => ({ k: p.k, v: Math.round(p.v * 1000) / 1000 })), ratio: Math.round(ratio * 100) / 100 };
}
const blocsOf = (civ, a, b) => { const side = (x, other) => [...new Set(alliancesOfState(civ, x).flatMap((al) => al.members))].filter((m) => m !== x && m !== other && alive(civ, m)).sort(); return { a: side(a, b), b: side(b, a) }; };
const bloStrength = (civ, id, bl) => strength(civ, civ.states[id]) + 0.6 * bl.reduce((s, m) => s + strength(civ, civ.states[m]), 0);

// ---- 開く
export function openCrisis(ctx, a, b, { why = "", provenance = "simulation" } = {}) {
  const civ = ctx.civ, mi = civ.monthIndex; if (!a?.alive || !b?.alive || a.id === b.id) return { ok: false, error: "危機を開けない組み合わせ" }; if (atWarWith(civ, a, b)) return { ok: false, error: "すでに戦争中" }; if (crisisBetween(civ, a.id, b.id)) return { ok: false, error: "すでに危機が開いている" };
  if (a.dependency?.overlord === b.id || b.dependency?.overlord === a.id) return { ok: false, error: "従属関係にある国どうしでは開けない" };
  const c = { id: nextId(civ, "crisis_"), a: a.id, b: b.id, stage: "tension", openedAt: mi, demands: { primary: [], secondary: [] }, deadline: null, mobil: { [a.id]: 0, [b.id]: 0 }, mobTarget: {}, cost: { [a.id]: 0, [b.id]: 0 }, blocs: blocsOf(civ, a.id, b.id), stances: {}, history: [], name: null, warId: null, why, provenance, answered: null };
  crisesOf(civ)[c.id] = c; log(civ, c, a.id, why || "緊張が高まった"); const ev = makeEvent(civ, ctx.ids, { kind: "crisis_opened", title: `${a.name}と${b.name}の間に緊張が高まった`, participants: [{ entityId: a.id, role: "demander" }, { entityId: b.id, role: "target" }], location: null, facts: { crisisNo: +String(c.id).replace(/\D/g, ""), tension: tensionOf(ctx, a, b).value }, provenance, why: why || "関係・国力・同盟の形から緊張が高まった" }); c.openedEvent = ev?.eventId ?? null; return { ok: true, crisis: c };
}
const pseudoWar = (c) => ({ id: c.id, aggressor: c.a, defender: c.b, sides: { a: [c.a], d: [c.b] }, goals: [], occupied: [], log: [], declaredEvent: c.openedEvent ?? null, ops: null, status: "active" });
const GOAL_OF = { annex: "annex", cede: "territory", vassalize: "subjugate", liberate: "liberate", regime: "throne", reparations: "reparations" };
/** 要求の設定（主要・副次）と期限。要求は講和の要求と同じ形（kind / by / target / groups）。検査は講和と同じ checkDemand */
export function setDemands(ctx, c, { primary = [], secondary = [], months = null } = {}) {
  const civ = ctx.civ; if (!isActiveCrisis(c) || c.stage === "mobilizing") return { ok: false, error: "いまは要求を変えられない" }; const pw = pseudoWar(c), norm = [];
  for (const [list, role] of [[primary, "primary"], [secondary, "secondary"]]) { const out = []; for (const x of list) { const d = { kind: x.kind, by: c.a, target: c.b, ...(x.groups ? { groups: [...x.groups] } : {}) }; const err = checkDemand(ctx, pw, d, { strict: false }); if (err) return { ok: false, error: `${DEMAND_KINDS[x.kind]?.ja ?? x.kind}: ${err}` }; out.push(d); } norm.push(out); }
  if (norm[0].length > 3 || norm[1].length > 3) return { ok: false, error: "要求は主要・副次それぞれ 3 つまで" };
  c.demands = { primary: norm[0], secondary: norm[1] }; if (months != null) c.deadline = civ.monthIndex + clamp(months, 1, 24); return { ok: true, crisis: c };
}
const demandJa = (civ, d) => `${DEMAND_KINDS[d.kind]?.ja ?? d.kind}${d.groups?.length ? `（${d.groups.length}区画）` : ""}`;

// ---- 段階を進める
function stage(ctx, c, to, by, reason) {
  const civ = ctx.civ, A = civ.states[c.a], B = civ.states[c.b]; c.stage = to; log(civ, c, by, reason);
  const ev = makeEvent(civ, ctx.ids, { kind: "crisis_stage", title: `${A.name}と${B.name}の危機が「${CRISIS_STAGES[to]}」に進んだ`, participants: [{ entityId: A.id, role: "demander" }, { entityId: B.id, role: "target" }], location: null, causes: c.openedEvent ? [{ targetId: c.openedEvent, relation: "part_of", basis: "direct" }] : [], facts: { crisisNo: +String(c.id).replace(/\D/g, ""), stage: to, deadline: c.deadline }, provenance: c.provenance, why: reason }); c.lastEvent = ev?.eventId ?? null; return ev;
}
export function escalate(ctx, c, { by = null } = {}) {
  const civ = ctx.civ, mi = civ.monthIndex, A = civ.states[c.a], B = civ.states[c.b]; if (!isActiveCrisis(c)) return { ok: false, error: "この危機はもう進められない" }; if (!A?.alive || !B?.alive) return { ok: false, error: "国が消えた" };
  if (by && by !== c.a) return { ok: false, error: "要求する側だけが進められる" };
  if (c.stage === "tension") { adjustRel(A, B, -6); stage(ctx, c, "protest", c.a, `${A.name}が${B.name}に抗議した`); return { ok: true, crisis: c }; }
  if (c.stage === "protest") { if (!c.demands.primary.length) return { ok: false, error: "最後通牒には、主要要求が 1 つ以上必要" }; c.deadline ??= mi + 6; c.answered = null; adjustRel(A, B, -8); c.blocs = blocsOf(civ, c.a, c.b); stage(ctx, c, "ultimatum", c.a, `${A.name}が${B.name}に最後通牒を突きつけた（${c.demands.primary.map((d) => demandJa(civ, d)).join("・")}）`); raiseUltimatum(ctx, c); return { ok: true, crisis: c }; }
  if (c.stage === "ultimatum") { if (c.answered === "accept") return { ok: false, error: "相手は受け入れた" }; return mobilize(ctx, c, c.a, "partial"); }
  if (c.stage === "mobilizing") return declareFromCrisis(ctx, c);
  return { ok: false, error: "進められない" };
}
function raiseUltimatum(ctx, c) {
  const civ = ctx.civ, A = civ.states[c.a], B = civ.states[c.b]; if (!B.player || !ctx.decisions?.raise) return;
  ctx.decisions.raise(ctx, { kind: "crisis_ultimatum", key: `cu|${c.id}`, stateId: B.id, title: `${A.name}が最後通牒を突きつけてきた`, body: `主要要求: ${c.demands.primary.map((d) => demandJa(civ, d)).join("・")}。${c.demands.secondary.length ? `副次要求（戦争になれば有効）: ${c.demands.secondary.map((d) => demandJa(civ, d)).join("・")}。` : ""}期限は${Math.max(0, (c.deadline ?? 0) - civ.monthIndex)}か月後。受け入れれば主要要求だけが履行されます。`, options: [{ id: "accept", ja: "主要要求を受け入れる", hint: "戦争は避けられる。面子を失う（安定がわずかに下がる）" }, { id: "reject", ja: "拒否する", hint: "相手は動員し、戦争になりうる" }], payload: { crisisNo: +String(c.id).replace(/\D/g, "") } });
}
export function registerCrisisDecisions() { registerBidDecision(); registerDecision("crisis_ultimatum", (ctx, d, opt) => { const c = crisesOf(ctx.civ)[d.payload.crisisId]; if (!c || c.stage !== "ultimatum") return { ok: true, note: "危機はすでに終わっていた" }; const r = respondUltimatum(ctx, c, opt === "accept" ? "accept" : "reject"); return { ok: r.ok, note: opt === "accept" ? "主要要求を受け入れた" : "最後通牒を拒否した" }; }); }
export function respondUltimatum(ctx, c, choice) {
  if (c.stage !== "ultimatum") return { ok: false, error: "最後通牒の段階ではない" }; c.answered = choice; if (choice === "accept") return backdown(ctx, c, c.b, "最後通牒の主要要求を受け入れた");
  const civ = ctx.civ, B = civ.states[c.b]; log(civ, c, c.b, `${B.name}が最後通牒を拒否した`); return { ok: true, crisis: c };
}

// ---- 動員の時計（R8）
export function mobilize(ctx, c, who, level = "partial") {
  const civ = ctx.civ; if (!isActiveCrisis(c) || c.stage === "tension") return { ok: false, error: "いまは動員できない（抗議より前）" }; if (who !== c.a && who !== c.b) return { ok: false, error: "当事国ではない" }; const target = level === "full" ? 1 : 0.5;
  if ((c.mobTarget[who] ?? 0) >= target) return { ok: false, error: "すでにその水準まで動員している" }; c.mobTarget[who] = target; const S = civ.states[who];
  if (who === c.a && c.stage !== "mobilizing") { if (c.stage !== "ultimatum") return { ok: false, error: "動員は最後通牒の後" }; stage(ctx, c, "mobilizing", who, `${S.name}が${level === "full" ? "総動員" : "部分動員"}を始めた`); } else log(civ, c, who, `${S.name}が${level === "full" ? "総動員" : "部分動員"}を命じた`);
  return { ok: true, crisis: c, speed: mobilizationSpeed(civ, S) };
}
const stepMobil = (ctx, c) => { const civ = ctx.civ; for (const id of [c.a, c.b]) { const S = civ.states[id], t = c.mobTarget[id] ?? 0; if (!S?.alive || t <= (c.mobil[id] ?? 0)) continue; const rate = mobilizationSpeed(civ, S).rate; c.mobil[id] = Math.min(t, Math.round(((c.mobil[id] ?? 0) + rate) * 1000) / 1000); const fee = Math.max(0, S.treasury ?? 0) * 0.004 * c.mobil[id]; S.treasury = (S.treasury ?? 0) - fee; c.cost[id] = Math.round(((c.cost[id] ?? 0) + fee) * 100) / 100; } };

// ---- 引き下がり（R9）・調停・宣戦
export function backdown(ctx, c, by, reason = "") {
  const civ = ctx.civ, A = civ.states[c.a], B = civ.states[c.b], S = civ.states[by]; if (!isActiveCrisis(c)) return { ok: false, error: "もう引き下がれない" }; if (by !== c.a && by !== c.b) return { ok: false, error: "当事国ではない" };
  const executed = [], full = (c.mobil[by] ?? 0) >= 0.9; let note = "";
  if (by === c.b) { const pw = pseudoWar(c), n0 = civ.events.length; for (const d of c.demands.primary) { const err = checkDemand(ctx, pw, d, { strict: false }); if (err) { executed.push({ kind: d.kind, ok: false, note: err }); continue; } const r = applyDemand(ctx, pw, d); executed.push({ kind: d.kind, ok: !!r?.ok, note: r?.note ?? "" }); } for (const e of civ.events.slice(n0)) e.participants = e.participants.filter((p) => p.entityId !== c.id); /* 講和の実行が、危機の id を「戦争」として出来事に載せる。戦争ではないので外す */ note = "主要要求のみが履行された（副次要求は戦争になったときだけ有効）"; }
  else note = "要求を取り下げた";
  S.stability = clamp((S.stability ?? 0.5) - (full ? 0.04 : 0.02)); const sc = (S.scar ??= {}); sc.humiliation = Math.min(6, (sc.humiliation ?? 0) + (by === c.b ? 0.6 : 0.3)); if (by === c.a) addCredit(A, -0.05); // 面子の損失
  (S.legacy ??= {}).crisis_backdown = civ.monthIndex; /* 痕跡: 引き下がりの記憶（局面「屈辱の記憶」の種） */ c.stage = "backdown"; c.endedAt = civ.monthIndex; log(civ, c, by, reason || note);
  makeEvent(civ, ctx.ids, { kind: "crisis_resolved", title: `${S.name}が引き下がり、${A.name}と${B.name}の危機は戦争に至らず終わった`, participants: [{ entityId: A.id, role: "demander" }, { entityId: B.id, role: "target" }], location: null, causes: c.lastEvent ? [{ targetId: c.lastEvent, relation: "part_of", basis: "direct" }] : [], facts: { crisisNo: +String(c.id).replace(/\D/g, ""), outcome: "backdown", by, executed, mobilCostLost: full ? c.cost[by] : 0 }, provenance: c.provenance, why: note });
  if (by === c.b) adjustRel(B, A, -4); return { ok: true, crisis: c, executed, note };
}
export function mediate(ctx, c, by) {
  const civ = ctx.civ, M = civ.states[by], A = civ.states[c.a], B = civ.states[c.b]; if (!isActiveCrisis(c)) return { ok: false, error: "調停できる段階ではない" }; if (!M?.alive || by === c.a || by === c.b) return { ok: false, error: "第三国だけが調停できる" };
  const inBloc = c.blocs.a.includes(by) || c.blocs.b.includes(by), score = (M.credibility ?? 0.7) * 0.5 + ((M.relations?.[c.a] ?? 0) + (M.relations?.[c.b] ?? 0)) / 400 + (c.stage === "ultimatum" || c.stage === "mobilizing" ? 0.12 : 0) - (inBloc ? 0.25 : 0) - clamp(tensionOf(ctx, A, B).value - 0.5) * 0.4, ok = score >= 0.45;
  if (!ok) { addCredit(M, -0.02); adjustRel(M, A, -3); adjustRel(M, B, -3); log(civ, c, by, `${M.name}の調停は実らなかった`); return { ok: true, success: false, score: Math.round(score * 100) / 100 }; }
  c.stage = "resolved"; c.endedAt = civ.monthIndex; c.mediatedBy = by; log(civ, c, by, `${M.name}の調停で収まった`); adjustRel(A, B, 6); adjustRel(M, A, 5); adjustRel(M, B, 5); addCredit(M, 0.03);
  makeEvent(civ, ctx.ids, { kind: "crisis_resolved", title: `${M.name}の調停で、${A.name}と${B.name}の危機が収まった`, participants: [{ entityId: A.id, role: "demander" }, { entityId: B.id, role: "target" }, { entityId: M.id, role: "mediator" }], location: null, facts: { crisisNo: +String(c.id).replace(/\D/g, ""), outcome: "mediated", by }, provenance: c.provenance, why: "第三国の調停" }); return { ok: true, success: true, score: Math.round(score * 100) / 100 };
}
export function declareFromCrisis(ctx, c) {
  const civ = ctx.civ, A = civ.states[c.a], B = civ.states[c.b]; if (c.stage !== "mobilizing") return { ok: false, error: "動員の段階ではない" }; if (!A?.alive || !B?.alive || atWarWith(civ, A, B)) return { ok: false, error: "宣戦できない" };
  const raw = [...c.demands.primary, ...c.demands.secondary].map((d) => ({ kind: GOAL_OF[d.kind], target: d.target })).filter((g) => g.kind), v = raw.length ? validateGoals(civ, A, B, raw) : null;
  const war = declareWar(ctx, A, B, { reason: c.reason ?? "conquest", goals: v?.ok ? v.goals : null, provenance: c.provenance }); if (!war) return { ok: false, error: "宣戦できなかった" };
  war.crisisNo = +String(c.id).replace(/\D/g, ""); c.warId = war.id; c.stage = "war"; log(civ, c, c.a, "宣戦した"); nameChain(ctx, c, war); if (A.campaign?.target === B.id) { A.campaign.stage = "war"; A.campaign.warId = war.id; } return { ok: true, crisis: c, warId: war.id };
}
/** R11: 3 か国以上が連鎖した危機に、自動で名を付ける。連鎖の経路は戦争の chain に残る */
function nameChain(ctx, c, war) { const n = new Set([...war.sides.a, ...war.sides.d]).size; c.chainSize = n; if (n < 3 || c.name) return; const civ = ctx.civ; let nm = `${shortName(civ.states[c.b].name)}危機`; const used = new Set(Object.values(crisesOf(civ)).map((x) => x.name).filter(Boolean)); if (used.has(nm)) nm = `第二次${nm}`; c.name = nm; war.crisisName = nm; makeEvent(civ, ctx.ids, { kind: "crisis_stage", title: `${n}か国を巻き込んだ「${nm}」となった`, participants: [{ entityId: c.a, role: "demander" }, { entityId: c.b, role: "target" }, { entityId: war.id, role: "war" }], location: null, facts: { crisisNo: +String(c.id).replace(/\D/g, ""), stage: "war", chainSize: n, name: nm }, provenance: "simulation", why: "連鎖が 3 か国以上に及んだため、名がついた" }); }
/** 奇襲（動員なしの宣戦）。危機の出口を通らずに宣戦した国は、信用と安定が下がる。dispatch の war.declare から呼ぶ。危機の動員の段階にあれば奇襲ではない */
export function markSurprise(ctx, war) {
  const civ = ctx.civ, A = civ.states[war.aggressor], B = civ.states[war.defender], c = crisisBetween(civ, A.id, B.id) ?? Object.values(crisesOf(civ)).find((x) => x.warId === war.id);
  if (c && c.a === A.id && c.stage === "mobilizing") { war.crisisNo = +String(c.id).replace(/\D/g, ""); c.warId = war.id; c.stage = "war"; log(civ, c, A.id, "宣戦した"); nameChain(ctx, c, war); return { surprise: false }; }
  if (c && isActiveCrisis(c)) { c.warId = war.id; c.stage = "war"; log(civ, c, A.id, "動員を待たず宣戦した（奇襲）"); }
  addCredit(A, -0.1); A.stability = clamp((A.stability ?? 0.5) - 0.02); (A.legacy ??= {}).surprise_attack = civ.monthIndex; war.surprise = true; makeEvent(civ, ctx.ids, { kind: "surprise_attack", title: `${A.name}が${B.name}を奇襲した`, participants: [{ entityId: A.id, role: "aggressor" }, { entityId: B.id, role: "victim" }, { entityId: war.id, role: "war" }], location: null, facts: { warId: war.id }, provenance: "player", why: "危機の段階を踏まず、動員なしで宣戦した" }); return { surprise: true };
}

// ---- AI
/** AI どうしの宣戦の入口（征服の計画・開戦事由のある出来事から）。宣戦は危機の出口なので、危機を開き、段階を踏ませる。担当国が絡む場合・すでに危機がある場合・crisisx.gate === false のときは、従来どおり即時に宣戦する。戻り値: { war }（即時）／ { crisis }（危機を開いた）／ null */
export function declareOrCrisis(ctx, atk, def, { reason = "conquest", provenance = "simulation", decisionId = null } = {}) {
  const civ = ctx.civ; if (crisisX(civ).gate === false || atk.player || def.player || crisisBetween(civ, atk.id, def.id)) { const w = declareWar(ctx, atk, def, { reason, provenance, decisionId }); return w ? { war: w } : null; }
  const r = openCrisis(ctx, atk, def, { why: `開戦の事由（${reason}）があった`, provenance }); if (!r.ok) { const w = declareWar(ctx, atk, def, { reason, provenance, decisionId }); return w ? { war: w } : null; }
  r.crisis.reason = reason; r.crisis.driven = true; return { crisis: r.crisis };
}
/** 危機が戦争に至らず終わったとき、AI の征服の計画を畳む（計画は「回答待ち」で止まっているため） */
function releaseCampaign(civ, c) { const A = civ.states[c.a]; if (A?.campaign?.target === c.b && A.campaign.stage === "ultimatum" && !A.campaign.warId) A.campaign = null; }
const powerOf = (civ, id) => strength(civ, civ.states[id]);
/** AI の要求の組み立て（決定的）。国境の土地の割譲（首都は除く・国の 1/4 まで）を第一に、足りなければ賠償。圧倒的な力の差があれば従属化 */
function autoDemands(ctx, A, B) {
  const civ = ctx.civ, ratio = powerOf(civ, A.id) / Math.max(1, powerOf(civ, B.id)); if (ratio >= 2.6 && !A.dependency && !B.dependency) return [{ kind: "vassalize" }];
  const gs = byState(ctx).get(B.id) ?? [], border = gs.filter((g) => g.id !== B.capitalGroupId && [...neighborGroups(ctx, g)].some((o) => civ.groups[o]?.stateId === A.id)).map((g) => g.id).sort(), n = Math.min(border.length, Math.max(1, Math.floor(gs.length / 4)));
  if (n >= 1 && gs.length - n >= 1) return [{ kind: "cede", groups: border.slice(0, n) }]; return [{ kind: "reparations" }];
}
/** 要求の重さ: 割譲＝相手の土地に占める割合、従属化・併合＝存亡（1）、賠償・小さな要求＝軽い */
function severity(ctx, c) { const civ = ctx.civ, n = (byState(ctx).get(c.b) ?? []).length || 1; let m = 0; for (const d of c.demands.primary) m = Math.max(m, d.kind === "annex" || d.kind === "vassalize" ? 1 : d.kind === "cede" ? Math.min(1, (d.groups?.length ?? 1) / n) : d.kind === "regime" ? 0.3 : 0.1); return m; }
const U = (...p) => (hashSeed(...p) % 100000) / 100000;
function aiAnswer(ctx, c) {
  const civ = ctx.civ, B = civ.states[c.b], bl = blocsOf(civ, c.a, c.b), pa = bloStrength(civ, c.a, bl.a), pb = bloStrength(civ, c.b, bl.b), ratio = pa / Math.max(1, pb), sev = severity(ctx, c);
  const need = 1.1 + 3.2 * sev + (sev >= 1 ? 58 : 0) - 0.6 * (B.politics?.fatigue ?? 0) - 2 * Math.max(0, 0.4 - (B.stability ?? 0.5)); // 要求が重いほど、よほど力の差がなければ受け入れない。従属化・併合（存亡）は、ほぼ受け入れない（力の差が約 60 倍を超えるほど絶望的でなければ受け入れない）。疲れ・不安定な国は受け入れやすい
  c.aiNote = { ratio: Math.round(ratio * 100) / 100, severity: Math.round(sev * 100) / 100, need: Math.round(need * 100) / 100 }; respondUltimatum(ctx, c, ratio >= need ? "accept" : "reject");
}
function aiAggressor(ctx, c) {
  const civ = ctx.civ, mi = civ.monthIndex, A = civ.states[c.a], B = civ.states[c.b]; if (A.player) return; const t = tensionOf(ctx, A, B), bl = blocsOf(civ, c.a, c.b), ratio = bloStrength(civ, c.a, bl.a) / Math.max(1, bloStrength(civ, c.b, bl.b)), age = mi - c.openedAt; if (c.driven) t.value = Math.max(t.value, 0.6); /* 開戦事由のある危機は、緊張が引かない */
  if (c.stage === "tension") { if (t.value < 0.28 && age >= 6) { c.stage = "resolved"; c.endedAt = mi; log(civ, c, A.id, "緊張が和らいだ"); return; } if (age >= (c.driven ? 1 : 2) && t.value >= 0.4) escalate(ctx, c, { by: c.a }); return; }
  if (c.stage === "protest") { if (t.value < 0.3 && age >= 8) { c.stage = "resolved"; c.endedAt = mi; log(civ, c, A.id, "抗議は収まった"); return; } if (age >= (c.driven ? 3 : 4)) { if (!c.demands.primary.length) setDemands(ctx, c, { primary: autoDemands(ctx, A, B), months: 6 }); if (c.demands.primary.length) escalate(ctx, c, { by: c.a }); else backdown(ctx, c, c.a, "要求を組み立てられず取り下げた"); } return; }
  if (c.stage === "ultimatum") { if (c.answered === "reject") { if (ratio >= 0.9) mobilize(ctx, c, c.a, ratio >= 1.4 ? "full" : "partial"); else backdown(ctx, c, c.a, "相手の力を見て引いた"); } else if (c.answered == null && mi >= (c.deadline ?? 0)) { c.answered = "reject"; log(civ, c, c.b, "期限までに答えなかった"); } return; }
  if (c.stage === "mobilizing") { if (ratio < 0.7 && (c.mobil[B.id] ?? 0) >= 0.5) { backdown(ctx, c, c.a, "相手の動員を見て引いた"); return; } if ((c.mobil[A.id] ?? 0) >= (c.mobTarget[A.id] ?? 1) && (c.mobil[A.id] ?? 0) >= 0.5) declareFromCrisis(ctx, c); else if (mi - c.openedAt > 60) { c.stage = "resolved"; c.endedAt = mi; log(civ, c, A.id, "動員が長引き、立ち消えた"); } }
}
function aiDefender(ctx, c) { const civ = ctx.civ, B = civ.states[c.b]; if (c.stage === "ultimatum" && c.answered == null && !B.player) aiAnswer(ctx, c); if ((c.stage === "ultimatum" || c.stage === "mobilizing") && !B.player && c.answered !== "accept" && (c.mobTarget[B.id] ?? 0) < 0.5 && (c.mobTarget[c.a] ?? 0) > 0) mobilize(ctx, c, B.id, (c.mobTarget[c.a] ?? 0) >= 1 ? "full" : "partial"); }
/** AI の危機の開き方（R12）。候補は、隣国・同盟ブロックの敵・関係の悪い国。得点は緊張＋（有利さ・ただし上限つき）＋（強い相手への対抗）。弱い国ばかり狙わない */
export function aiOpenScore(ctx, A, B) {
  const civ = ctx.civ, t = tensionOf(ctx, A, B), ratio = t.ratio, gain = Math.max(-0.06, 0.18 * (1 - Math.abs(clamp(ratio, 0.5, 4) - 1.5) / 1.5)), /* 有利さは、1.5 倍あたりで最大。力の差が大きすぎる相手は、うまみが薄い（弱い国ばかり狙わない） */ rival = ratio < 1 && ratio > 0.55 && (A.relations?.[B.id] ?? 0) < -20 ? 0.12 : 0, tired = 0.3 * (A.politics?.fatigue ?? 0), cool = A.lastWarWith?.[B.id] != null && civ.monthIndex - A.lastWarWith[B.id] < 60 ? 0.25 : 0;
  return { score: t.value + gain + rival - tired - cool, tension: t, parts: { gain, rival, tired, cool } };
}
/** v7.9.1 軽量化: 危機の索引。過去の危機すべてを、候補の国ごとに走査していた（歴史が長いほど遅くなる）。1 回の走査で、進行中の組・攻め手・最近終わった組の索引を作る */
function crisisIndex(civ) {
  const act = new Set(), actA = new Set(), rec = new Map(), key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const c of Object.values(crisesOf(civ))) { const k = key(c.a, c.b); if (isActiveCrisis(c)) { act.add(k); actA.add(c.a); } else if (c.endedAt != null && (rec.get(k) ?? -1e9) < c.endedAt) rec.set(k, c.endedAt); }
  return { act, actA, key, recent: (a, b, months, now) => { const e = rec.get(key(a, b)); return e != null && now - e < months; } };
}
/** AI の危機の開き方。国ごとに月をずらして年 1 回だけ評価する（以前は全国を 3 か月ごと。1 回 15 ms の山ができていた）。1 回の評価の確率は 4 倍にして、年あたりの開く数は変えない */
function aiOpen(ctx) {
  const civ = ctx.civ, mi = civ.monthIndex, X = crisisX(civ); if (X.aiOpen === false) return; const IX = crisisIndex(civ);
  for (const A of Object.values(civ.states)) { if (!A.alive || A.player || A.warIds.length >= 2 || (A.army ?? 0) <= 0) continue; if (hashSeed(A.id) % 12 !== mi % 12) continue; if (IX.actA.has(A.id)) continue;
    const cand = new Set(neighborStates(ctx, A)); for (const al of alliancesOfState(civ, A.id)) if (al.enemy) cand.add(al.enemy); for (const id of Object.keys(A.relations ?? {})) if ((A.relations[id] ?? 0) < -45) cand.add(id);
    let best = null; for (const id of [...cand].sort()) { const B = civ.states[id]; if (!B?.alive || B.id === A.id || atWarWith(civ, A, B) || IX.act.has(IX.key(A.id, B.id)) || IX.recent(A.id, B.id, 60, mi) || A.dependency?.overlord === B.id || B.dependency?.overlord === A.id) continue; const s = aiOpenScore(ctx, A, B); if (!best || s.score > best.s.score + 1e-9) best = { B, s }; }
    if (!best || best.s.score < 0.36) continue; const p = clamp((best.s.score - 0.34) * 0.2, 0, 0.4); if (U(A.id, best.B.id, mi, "copen") < p) openCrisis(ctx, A, best.B, { why: `緊張（${best.s.tension.parts.filter((x) => x.v > 0.03).map((x) => x.k).join("・")}）が高まった` }); }
}
/** 月次（conflict フェーズ）。危機の進行・動員の時計・密約の漏れ・休戦の再開・AI の開き方 */
export function stepCrises(ctx) {
  const civ = ctx.civ, mi = civ.monthIndex; stepSecrets(ctx);
  for (const c of Object.values(crisesOf(civ))) {
    if (c.stage === "war") { const w = civ.wars[c.warId]; if (!w || w.status !== "active") { c.stage = "resolved"; c.endedAt = mi; log(civ, c, null, "戦争が終わった"); } continue; }
    if (!isActiveCrisis(c)) continue; if (!alive(civ, c.a) || !alive(civ, c.b)) { c.stage = "resolved"; c.endedAt = mi; log(civ, c, null, "国が滅びた"); continue; } if (atWarWith(civ, civ.states[c.a], civ.states[c.b])) { c.stage = "resolved"; c.endedAt = mi; continue; }
    stepMobil(ctx, c); aiDefender(ctx, c); aiAggressor(ctx, c);
  }
  for (const c of Object.values(crisesOf(civ))) if ((c.stage === "resolved" || c.stage === "backdown") && !c.warId) releaseCampaign(civ, c);
  stepTruces(ctx); aiOpen(ctx);
  if (mi % 120 === 0) { const C = crisesOf(civ); for (const id in C) { const c = C[id]; if (!isActiveCrisis(c) && c.stage !== "war" && c.endedAt != null && mi - c.endedAt > 1200) delete C[id]; } } // v7.9.1 軽量化: 終わって 100 年たった危機は消す（年表の出来事は残る。再燃の判定は 10 年以内しか見ない）
}
function stepTruces(ctx) { const civ = ctx.civ, X = crisisX(civ); for (const t of X.truces) { if (t.done || civ.monthIndex < t.resumeAt) continue; t.done = true; const A = civ.states[t.a], B = civ.states[t.b]; if (A?.alive && B?.alive && !atWarWith(civ, A, B)) { const w = declareWar(ctx, A, B, { reason: "conquest", goals: t.goals, provenance: "simulation" }); if (w) { w.resumedFrom = t.warId; makeEvent(civ, ctx.ids, { kind: "truce_ended", title: `${A.name}と${B.name}の休戦が切れ、戦争が再開した`, participants: [{ entityId: A.id, role: "party" }, { entityId: B.id, role: "party" }, { entityId: w.id, role: "war" }], location: null, facts: { warId: w.id, previous: t.warId }, provenance: "simulation", why: "休戦の期限が過ぎた" }); } } } }

/** 局面・国家行動のトークン（crisis: / guarantee: / neutral:）から呼ぶ入口。ctx.crisisApi として domains/index.js が差す */
export const crisisApi = Object.freeze({
  open(ctx, st, o, { reason = "dispute", info = null } = {}) { if (recentCrisis(ctx.civ, st.id, o.id, 120)) return { ok: false, error: "最近、同じ相手との危機があった" }; const r = openCrisis(ctx, st, o, { why: `局面（${reason}）から火種が出た`, provenance: st.player ? "player" : "simulation" }); if (!r.ok) return r; const c = r.crisis; c.reason = "conquest"; if (!st.player) escalate(ctx, c, { by: st.id }); /* 火種の危機は、緊張が引かなければ進み、引けば収まる（driven にしない） */ if (info) info.crisis = c.id; return r; },
  guarantee(ctx, st, o, info) { const r = giveGuarantee(ctx, st, o, { provenance: st.player ? "player" : "simulation" }); if (r.ok && info) info.guarantee = r.guarantee.id; return r; },
  neutral(ctx, st, info) { const r = declareNeutrality(ctx, st, { provenance: st.player ? "player" : "simulation" }); if (r.ok && info) info.neutral = st.id; return r; },
});
// ---- 画面・命令向けの表示
export function crisisView(ctx, c) {
  const civ = ctx.civ, A = civ.states[c.a], B = civ.states[c.b], t = isActiveCrisis(c) && A && B ? tensionOf(ctx, A, B) : null, name = (id) => civ.states[id]?.name ?? id;
  return { id: c.id, name: c.name, a: { id: c.a, name: A?.name }, b: { id: c.b, name: B?.name }, stage: c.stage, stageJa: CRISIS_STAGES[c.stage], order: ORDER.map((s) => ({ stage: s, ja: CRISIS_STAGES[s], done: ORDER.indexOf(s) < ORDER.indexOf(c.stage), current: s === c.stage })), deadline: c.deadline, monthsLeft: c.deadline == null ? null : Math.max(0, c.deadline - civ.monthIndex), demands: { primary: c.demands.primary.map((d) => demandJa(civ, d)), secondary: c.demands.secondary.map((d) => demandJa(civ, d)) }, mobil: c.mobil, mobTarget: c.mobTarget, cost: c.cost, speed: { a: A ? mobilizationSpeed(civ, A) : null, b: B ? mobilizationSpeed(civ, B) : null }, blocs: { a: c.blocs.a.map((i) => ({ id: i, name: name(i) })), b: c.blocs.b.map((i) => ({ id: i, name: name(i) })) }, tension: t, answered: c.answered, warId: c.warId, history: c.history.map((h) => ({ ...h, byName: h.by ? name(h.by) : null })), endedAt: c.endedAt ?? null };
}
