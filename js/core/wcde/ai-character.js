// v7.5.1: 国家 AI の詳細化。
//   ① 国の性格（characterOf）: 政体のくくり・勢力の支持・為政者の特性（traits.js）・痕跡（敗戦・屈辱・不満）から、AI の欲求の重み（安全・繁栄・拡大・安定・文化・技術・名声）の倍率を決める。
//        ai.js の totalOf が st.aiChar を読む。性格の名前（覇権志向・商業国家・復讐に燃える国…）も付く。
//   ② 長期の計画（PLANS）: HoI4 の「フォーカス」のように、数年がかりの国家目標を、段階を踏んで進める。10 種。段階ごとに国の数値が動き、計画の間は性格の重みが偏る。
//        始まりと完了は歴史に残る（段階は静かに進む）。選ぶのは、性格・状況・為政者から。
//   ③ 同盟・外交の判断（affinity）: 信仰・文化・政体のくくり・恨み・露見した工作から、2 国の「相性」を数える。条約の締結・征服の対象選びが読む。
//   ④ 工作の選び方（chooseOp）: AI も担当国と同じ工作（covert.js）を使う。相手の体制と自国の性格から、何をするかを決める。
import { hashSeed } from "../civ/civ-state.js";
import { makeEvent } from "../civ/events.js";
import { dominant } from "../civ/cohorts.js";
import { leaderFx } from "./traits.js";
import { regimeClass } from "./arcs.js";
import { OPS, canRunOp, runOp } from "./covert.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), r2 = (x) => Math.round(x * 100) / 100;
const U = (civ, ...p) => (hashSeed(civ.historySeed, "aic", ...p) % 1000003) / 1000003;
const FACTORS = ["security", "prosperity", "expansion", "stability", "culture", "tech", "prestige"];

// ---- ② 長期の計画
const S0 = (st) => 20 + (st.pop ?? 0) * 0.0003;
const fac = (k, v) => ({ fac: { [k]: v } });
export const PLANS = Object.freeze({
  rearm: { ja: "軍備の拡張", bias: { expansion: 1.25, security: 1.15, prosperity: 0.9 }, steps: [["軍の再編", { army: 6 }], ["兵器工房の増設", { army: 6, tre: -4 }], ["総動員の法", { army: 5, stab: -0.01, ...fac("military", 0.03) }]], fit: (c) => c.aggr + c.sc.humiliation * 0.1 + (c.F.military ?? 0.5) * 0.4 },
  trade: { ja: "交易国家への道", bias: { prosperity: 1.3, expansion: 0.85 }, steps: [["港と市場の整備", { tre: 6 }], ["商人の庇護", { tre: 4, ...fac("merchants", 0.04) }], ["通商条約の網", { tre: 5, rel: 3 }]], fit: (c) => (c.F.merchants ?? 0.5) * 0.9 + c.coast * 0.3 + c.tax * 8 },
  golden: { ja: "文化の黄金期", bias: { culture: 1.4, prestige: 1.2, expansion: 0.8 }, steps: [["学問の庇護", { tre: -3, ...fac("artisans", 0.04) }], ["大造営", { tre: -4, stab: 0.02 }], ["諸国に名を知らしめる", { rel: 4, stab: 0.01 }]], fit: (c) => (c.F.artisans ?? 0.5) * 0.6 + (c.F.clergy ?? 0.5) * 0.3 + (c.stab > 0.6 ? 0.3 : 0) },
  centralize: { ja: "中央集権", bias: { stability: 1.3, expansion: 0.9 }, steps: [["官僚の整備", { stab: 0.02, ...fac("bureaucrats", 0.04) }], ["地方の統制", { stab: 0.02, ...fac("nobility", -0.03) }], ["法典の編纂", { stab: 0.02, tre: 3 }]], fit: (c) => (c.F.bureaucrats ?? 0.5) * 0.7 + (c.stab < 0.5 ? 0.4 : 0) + c.mon * 0.2 },
  tech: { ja: "技術立国", bias: { tech: 1.5, prosperity: 1.1 }, steps: [["学び舎の設立", { tre: -3, ...fac("bureaucrats", 0.03) }], ["工房の育成", { tre: 3, ...fac("artisans", 0.04) }], ["技術者の登用", { tre: 5, stab: 0.01 }]], fit: (c) => c.techLag * 1.2 + (c.F.bureaucrats ?? 0.5) * 0.3 },
  alliances: { ja: "同盟網の構築", bias: { security: 1.25, prestige: 1.15, expansion: 0.9 }, steps: [["使節の派遣", { rel: 4 }], ["盟約の締結", { rel: 5, stab: 0.01 }], ["共同の防衛", { rel: 3, army: 3 }]], fit: (c) => c.threat * 0.9 + c.dipl * 0.4 },
  revanche: { ja: "失地回復", bias: { expansion: 1.35, security: 1.1, prestige: 1.2, prosperity: 0.85 }, steps: [["屈辱の記憶を語り継ぐ", { stab: 0.02, ...fac("commoners", 0.03) }], ["軍の再建", { army: 8, tre: -4 }], ["宣戦の機会をうかがう", { campaign: 1 }]], fit: (c) => c.sc.humiliation * 0.5 + c.sc.defeat * 0.25 + c.aggr * 0.4, need: (c) => c.sc.humiliation >= 1 },
  faith: { ja: "宗教の統一", bias: { culture: 1.3, stability: 1.15, expansion: 0.85 }, steps: [["聖職者の庇護", { ...fac("clergy", 0.05) }], ["異端の取り締まり", { stab: 0.02, ...fac("commoners", -0.02) }], ["大聖堂の造営", { tre: -4, stab: 0.02 }]], fit: (c) => (c.F.clergy ?? 0.5) * 0.9 + c.zeal * 0.5 },
  maritime: { ja: "海洋進出", bias: { prosperity: 1.15, expansion: 1.15, prestige: 1.1 }, steps: [["造船所の整備", { tre: -3 }], ["港湾の拡張", { tre: 4, ...fac("merchants", 0.03) }], ["遠洋の航路", { tre: 5, rel: 2 }]], fit: (c) => c.coast * 0.9 + (c.F.merchants ?? 0.5) * 0.3, need: (c) => c.coast > 0 },
  calm: { ja: "内政の安定", bias: { stability: 1.4, prosperity: 1.1, expansion: 0.75 }, steps: [["貧民の救済", { tre: -3, stab: 0.03 }], ["税の軽減", { tre: -2, stab: 0.02, ...fac("commoners", 0.04) }], ["法の整備", { stab: 0.02, tre: 3 }]], fit: (c) => (c.stab < 0.45 ? 0.9 : 0.1) + c.sc.resentment * 0.2 },
});
const PLAN_IDS = Object.keys(PLANS);
const planCtx = (ctx, st) => {
  const { civ } = ctx, sc = st.scar ?? {}, lf = leaderFx(st), F = {}; for (const [k, f] of Object.entries(st.politics?.factions ?? {})) F[k] = f.support ?? 0.5; const cap = civ.groups[st.capitalGroupId];
  return { sc: { humiliation: sc.humiliation ?? 0, defeat: sc.defeat ?? 0, resentment: sc.resentment ?? 0 }, F, aggr: lf.aggr, tax: lf.tax, dipl: lf.dipl, stab: st.stability ?? 0.5, mon: regimeClass(st) === "mon" ? 1 : 0, coast: cap && (ctx.world?.cell?.coastDist?.[cap.cell] ?? 9) <= 2 ? 1 : 0, threat: clamp(Object.values(st.relations ?? {}).filter((v) => v < -30).length / 4), techLag: 0.3, zeal: (st.leader?.traits ?? []).includes("zealous") || (st.leader?.traits ?? []).includes("devout") ? 1 : 0 };
};
function pickPlan(ctx, st) {
  const { civ } = ctx, c = planCtx(ctx, st), recent = new Set((st.planLog ?? []).slice(0, 3)); let best = null, bv = -1e9;
  for (const id of PLAN_IDS) { const P = PLANS[id]; if (P.need && !P.need(c)) continue; if (recent.has(id)) continue; const v = P.fit(c) + 0.5 * U(civ, st.id, civ.monthIndex >> 6, id); if (v > bv) { bv = v; best = id; } }
  return best;
}
function applyStep(ctx, st, fx) {
  const S = S0(st), F = st.politics?.factions;
  if (fx.stab) st.stability = clamp(st.stability + fx.stab); if (fx.tre) st.treasury += fx.tre * S * 0.5; if (fx.army) st.army = Math.max(0, st.army * (1 + fx.army / 100));
  if (fx.rel) for (const id of Object.keys(st.relations ?? {})) { const o = ctx.civ.states[id]; if (o?.alive) st.relations[id] = clamp(st.relations[id] + fx.rel * 0.5, -100, 100); }
  if (fx.fac && F) for (const [k, v] of Object.entries(fx.fac)) if (F[k]) F[k].support = clamp(F[k].support + v);
  if (fx.campaign && !st.campaign) { const sc = st.scar ?? {}; void sc; (st.flags ??= {}).revanchePending = ctx.civ.monthIndex; }
}
/** 長期の計画の進行（年に 1 度・国ごとに月をずらす）。担当国は計画を持たない（自分で決める） */
function stepPlan(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex; let p = st.plan;
  if (!p) { if (mi - (st.planEnd ?? -9999) < 36) return; const id = pickPlan(ctx, st); if (!id) return; p = st.plan = { id, step: 0, at: mi, next: mi + 12 + (hashSeed(st.id, "plan", mi) % 24) };
    makeEvent(civ, ctx.ids, { kind: "state_plan_started", title: `${st.name}は、国家の目標を「${PLANS[id].ja}」と定めた`, participants: [{ entityId: st.id, role: "state" }], facts: { stateId: st.id, planId: id }, provenance: "simulation", why: "国の性格と状況に合った長期の計画" }); return; }
  if (mi < p.next) return; const P = PLANS[p.id], step = P.steps[p.step]; if (step) applyStep(ctx, st, step[1]); p.step++;
  if (p.step >= P.steps.length) { st.plan = null; st.planEnd = mi; (st.planLog ??= []).unshift(p.id); if (st.planLog.length > 6) st.planLog.length = 6; makeEvent(civ, ctx.ids, { kind: "state_plan_done", title: `${st.name}の「${P.ja}」が実を結んだ`, participants: [{ entityId: st.id, role: "state" }], facts: { stateId: st.id, planId: p.id }, provenance: "simulation" }); }
  else p.next = mi + 12 + (hashSeed(st.id, "plan", mi) % 24);
}

// ---- ① 国の性格
const LABELS = [["revenge", "復讐に燃える国"], ["hegemon", "覇権を志す国"], ["trader", "商いの国"], ["devout", "信仰の国"], ["bureau", "官僚の国"], ["guard", "守りの国"], ["peace", "穏やかな国"], ["balanced", "均衡の国"]];
export function characterOf(ctx, st) {
  const rc = regimeClass(st), lf = leaderFx(st), sc = st.scar ?? {}, F = {}; for (const [k, f] of Object.entries(st.politics?.factions ?? {})) F[k] = f.support ?? 0.5;
  const m = Object.fromEntries(FACTORS.map((f) => [f, 1]));
  if (rc === "mon") { m.security *= 1.1; m.prestige *= 1.15; } else if (rc === "auth") { m.expansion *= 1.2; m.stability *= 1.15; m.culture *= 0.9; } else { m.prosperity *= 1.15; m.culture *= 1.1; m.expansion *= 0.85; }
  m.expansion *= 1 + 0.6 * lf.aggr + 0.5 * ((F.military ?? 0.5) - 0.5); m.security *= 1 + 0.2 * ((F.military ?? 0.5) - 0.5); m.prosperity *= 1 + 0.7 * ((F.merchants ?? 0.5) - 0.5) + 4 * lf.tax; m.culture *= 1 + 0.6 * ((F.clergy ?? 0.5) - 0.5); m.tech *= 1 + 0.6 * ((F.bureaucrats ?? 0.5) - 0.5) + 0.4 * ((F.artisans ?? 0.5) - 0.5);
  m.prestige *= 1 + 0.5 * ((F.nobility ?? 0.5) - 0.5); m.stability *= 1 + 0.4 * (F.commoners != null ? 0.5 - F.commoners : 0) + 0.12 * (sc.resentment ?? 0);
  m.expansion *= 1 + 0.08 * (sc.humiliation ?? 0) + 0.04 * (sc.defeat ?? 0); m.prestige *= 1 + 0.06 * (sc.humiliation ?? 0); m.prosperity *= 1 + 0.05 * (sc.reparation ?? 0);
  const P = st.plan ? PLANS[st.plan.id] : null; if (P) for (const [k, v] of Object.entries(P.bias)) m[k] *= v;
  for (const f of FACTORS) m[f] = r2(clamp(m[f], 0.6, 1.7));
  const top = (id) => (id === "revenge" ? (sc.humiliation ?? 0) >= 2 && m.expansion > 1.2 : id === "hegemon" ? m.expansion >= 1.3 : id === "trader" ? m.prosperity >= 1.3 : id === "devout" ? m.culture >= 1.25 : id === "bureau" ? m.tech >= 1.2 || m.stability >= 1.3 : id === "guard" ? m.security >= 1.2 : id === "peace" ? m.expansion <= 0.8 : true);
  const label = (LABELS.find(([id]) => top(id)) ?? LABELS[LABELS.length - 1])[1]; return { ...m, aggr: r2(lf.aggr), label };
}
/** 年に 1 度（国ごとに月をずらす）: 性格の更新と、長期の計画の進行。st.aiChar は ai.js の評価の重みになる */
export function stepCharacter(ctx) {
  const { civ } = ctx, mi = civ.monthIndex;
  for (const id in civ.states) {
    const st = civ.states[id]; if (!st.alive || st.player) continue; if ((hashSeed(id, "chY") % 12) !== mi % 12) continue;
    stepPlan(ctx, st); st.aiChar = characterOf(ctx, st);
    if (st.flags?.revanchePending != null && !st.campaign) { delete st.flags.revanchePending; (st.flags ??= {}).revancheReady = mi; } // 失地回復の最終段階: ai.js が征服の計画を選びやすくなる（性格の重み）
  }
}

// ---- ③ 相性
/** 2 国の相性（−1〜1）。信仰・文化・政体のくくり・恨み・露見した工作・為政者の気質 */
export function affinity(ctx, a, b) {
  const { civ } = ctx, ca = civ.groups[a.capitalGroupId], cb = civ.groups[b.capitalGroupId]; let v = 0;
  if (ca?.cohorts?.length && cb?.cohorts?.length) { const da = dominant(ca), db = dominant(cb); if (da.religionId && da.religionId === db.religionId) v += 0.3; if (da.cultureId && da.cultureId === db.cultureId) v += 0.25; }
  const ra = regimeClass(a), rb = regimeClass(b); v += ra === rb ? 0.15 : ra !== "mon" && rb !== "mon" ? -0.15 : -0.05;
  v -= 0.2 * Math.min(2, a.grudges?.[b.id] ?? 0); if (a.flags?.exposedOp != null && civ.monthIndex - a.flags.exposedOp < 120 && (a.relations?.[b.id] ?? 0) < 0) v -= 0.1;
  v += 0.15 * (leaderFx(a).dipl + leaderFx(b).dipl); return r2(clamp(v, -1, 1));
}

// ---- ④ 工作の選び方
/** AI が、相手に何を仕掛けるか。体制と性格から。仕掛けられないときは null */
export function chooseOp(ctx, st, target) {
  const { civ } = ctx, rc = regimeClass(target), mine = regimeClass(st), aff = affinity(ctx, st, target), sc = target.scar ?? {}, opts = [];
  const hostile = aff < 0 || (st.relations?.[target.id] ?? 0) < -10;
  if (hostile) {
    if ((sc.resentment ?? 0) >= 1.5 && (target.stability ?? 0.5) < 0.5) opts.push(["arms", "rebel", 2]);
    if (rc === "dem") opts.push(["fund", "party", mine === "dem" ? 0.6 : 1.5], ["press", "party", 1]);
    else if (rc === "mon") opts.push(["officers", "mil", 1.4], ["press", "party", 0.7]);
    else opts.push(["officers", "mil", 1.2], ["fund", "party", 0.8]);
  } else if (aff > 0.2) {
    if (rc === "dem") opts.push(["candidate", "opp", 1.4], ["fund", "opp", 1]);
    else if ((target.stability ?? 0.5) < 0.4) opts.push(["arms", "gov", 1.6], ["officers", "gov", 1]);
  }
  const ok = opts.filter(([k, s]) => canRunOp(ctx, st, target, k, s).ok); if (!ok.length) return null;
  const tot = ok.reduce((a, o) => a + o[2], 0); let x = U(civ, st.id, target.id, civ.monthIndex >> 2, "op") * tot; for (const o of ok) { x -= o[2]; if (x <= 0) return { kind: o[0], side: o[1] }; } return { kind: ok[0][0], side: ok[0][1] };
}
export function aiRunOp(ctx, st, target) { const o = chooseOp(ctx, st, target); if (!o) return { ok: false, error: "仕掛けられる工作がない" }; return runOp(ctx, st, { targetId: target.id, ...o }); }
void OPS;
