// v6: WCDE の領域を tick に登録する拡張。createCivSim(world, civ, { extensions: [wcdeExtension] }) で渡す。
//   フェーズ順（指示書 §6）: …culture（言語・宗教）→ tech → economy → politics → military → ai_plan → apply → conflict（国家・戦争・人物）→ integrity
import { makeEvent } from "../../civ/events.js";
import { stepEcosystem, ecoMult, checkEco } from "./ecosystem.js";
import { stepLanguage, nameGen, nameLangOf } from "./language.js";
import { stepReligion } from "./religion.js";
import { stepReligionFx } from "../religion-fx.js";
import { stepLetters } from "../letters.js";
import { stepAftermath } from "../aftermath.js";
import { stepContact } from "../contact.js";
import { stepMaterial } from "../material.js";
import { stepEconomy } from "./economy.js";
import { stepPolitics } from "./politics.js";
import { stepMilitary } from "./military.js";
import { stepFallout } from "../special-ops.js";
import { stepPeople, stepCities } from "./people.js";
import { stepPosts } from "../posts.js";
import { registerWcdeActions } from "./actions.js";
import { integrityStep } from "../integrity.js";
import { syncControl } from "../control.js";
import { stepInterventions } from "../intervention.js";
import { predictWar } from "../warlab.js";
import { negotiateTreaty, negotiatePeace, treatyFeasible, evaluateTreaty, peaceWorthProposing } from "../negotiation.js";
import { effective } from "./effective.js";
import { DECISION_HOOKS, autoCivilWar } from "../decisions.js";
import { syncCorps, defectCorps } from "../corps.js";
import { stateFx } from "../statefx.js";
import { officeUpkeep } from "../regimes.js";
import { stepRegimeEvolution } from "../regime-evolution.js";
import { stepTransitions } from "../transition.js";
import { stepDependencies } from "../dependency.js";
import { stepPacts, registerPactDecisions } from "../pacts.js";
import { stepCrises, registerCrisisDecisions, declareOrCrisis, crisisApi } from "../crisis.js";
import { stepTreatyAI } from "../treaty-ai.js";
import { stepEvents } from "../events.js";
import { affinity, aiRunOp } from "../ai-character.js";
import { opCost } from "../covert.js";
import { stepRecovery, stepRuins } from "../rebirth.js";
import { initWar, stepWar, finalize, monthly, canReach, seaTargets, settle, finalWarName } from "../warfare.js";

export function wcdeExtension(ticker, ctx) {
  registerWcdeActions(); registerPactDecisions(); registerCrisisDecisions(); ctx.crisisGate = declareOrCrisis; ctx.crisisApi = crisisApi; ctx.nameGen = nameGen; ctx.nameLangOf = nameLangOf;
  ctx.warForecast = (a, b) => (ctx.civ.options.wcde ? predictWar(ctx.civ, a.id, b.id, ctx) : null); // 戦争研究所の予測を AI も使う
  ctx.decisions = ctx.civ.options.wcde ? DECISION_HOOKS : null; ctx.autoCivilWar = ctx.civ.options.wcde ? (ns, st) => autoCivilWar(ctx, ns, st) : null; ctx.corpsDefect = ctx.civ.options.wcde ? (ns, st, ids) => { const r = defectCorps(ctx, st, ns, ids); for (const d of r) makeEvent(ctx.civ, ctx.ids, { kind: "state_action", title: `${st.name}の${d.name}が反乱側（${ns.name}）に寝返った`, participants: [{ entityId: st.id, role: "state" }, { entityId: ns.id, role: "target" }], location: null, provenance: "simulation" }); return r; } : null; // v6.12.0: 決断（担当国の条約・宣戦・継承・反乱・会戦）と、反乱の自動の内戦
  ctx.negotiate = { treaty: (c, a, b, t, x) => (c.civ.options.wcde ? negotiateTreaty(c, a, b, t, x) : null), peace: (c, a, w, x) => (c.civ.options.wcde ? negotiatePeace(c, a, w, x) : null), peaceWorth: (c, a, w) => (c.civ.options.wcde ? peaceWorthProposing(c.civ, a, w) : true), worthProposing: (c, a, b, t) => (c.civ.options.wcde ? !treatyFeasible(c.civ, a, b, t) && evaluateTreaty(c.civ, a, b, t).accept : true) }; // v6.20.1: アルゴリズム国家は、結べず相手も受けない提案を出さない
  ctx.character = ctx.civ.options.wcde ? { affinity: (a, b) => affinity(ctx, a, b) } : null; ctx.covert = ctx.civ.options.wcde ? { cost: (st) => opCost(st, "press"), run: (st, t) => aiRunOp(ctx, st, t) } : null; // v7.5.1: 国の相性・AI の工作
  ctx.warOps = ctx.civ.options.wcde ? { init: initWar, step: stepWar, finalize, finalName: finalWarName, monthly, canReach, seaTargets, settle } : null; // v6.1.0 M6: 作戦・会戦の戦争モデル（WCDE の世界だけ）
  ctx.taxFactor = (st) => (ctx.civ.options.wcde ? effective(ctx.civ, st, "taxRevenue") * (1 + stateFx(st).tax) : 1); // 財政への介入（税収の倍率）
  if (ctx.civ.options.wcde) { const sm0 = ctx.stateMult; ctx.stateMult = (g) => { const st = g.stateId ? ctx.civ.states[g.stateId] : null; return (sm0 ? sm0(g) : 1) * (st && ctx.civ.wcde?.adjust?.[st.id]?.popCapacity ? effective(ctx.civ, st, "popCapacity") : 1) * (1 + (st?.relFx?.pop ?? 0)); }; } // v7.12: 宗教の戒律（禁欲・多妻の容認など）の人口の係数（±3% まで） // 人口への介入（収容力の倍率）
  ctx.ecoMult = (g) => (ctx.civ.options.wcde ? ecoMult(ctx.world, ctx.civ, g) : 1); // 収容力への生態系の倍率
  ticker.register("ecosystem", stepEcosystem, "stepEcosystem", { every: 12, offset: 5 });
  ticker.register("interventions", stepInterventions, "stepInterventions"); // 仕様 §5.2 手順2: 介入補正の減衰（当月の有効値を確定）
  ticker.register("culture", stepLanguage, "stepLanguage");
  ticker.register("culture", stepReligion, "stepReligion");
  ticker.register("culture", stepReligionFx, "stepReligionFx", { every: 12, offset: 4 }); // v7.12: 宗教の効果と聖地・巡礼路（年 1 回）
  ticker.register("culture", stepAftermath, "stepAftermath", { every: 12, offset: 6 }); // v7.12: 災厄後の段階・生まれる宗教（均分の教えを含む）・遺跡の朽ち
  ticker.register("tech", stepLetters, "stepLetters", { every: 12, offset: 3 }); // v7.12: 文字・聖典・学問の機関（年 1 回）
  ticker.register("disaster", stepContact, "stepContact", { every: 12, offset: 8 }); // v7.12: 交易路・疫病・探検と植民（年 1 回）
  ticker.register("people", stepMaterial, "stepMaterial", { every: 12, offset: 10 }); // v7.12: 建築・芸術・世界遺産・食文化（年 1 回）
  ticker.register("economy", stepEconomy, "stepEconomy", { every: 3 });
  ticker.register("politics", stepPolitics, "stepPolitics", { every: 3 });
  ticker.register("politics", stepRegimeEvolution, "stepRegimeEvolution");
  ticker.register("politics", stepTransitions, "stepTransitions", { every: 3 }); // v7.2.0: 政体の局面（前兆→危機→決着）・選挙
  ticker.register("conflict", stepDependencies, "stepDependencies");
  ticker.register("conflict", stepPacts, "stepPacts");
  ticker.register("conflict", stepTreatyAI, "stepTreatyAI");
  ticker.register("conflict", stepCrises, "stepCrises"); // v7.9.x M3: 外交の危機（動員の時計・AI の開き方・密約・休戦）
  ticker.register("military", (c) => { stepMilitary(c); stepFallout(c); }, "stepMilitary", { every: 3 });
  ticker.register("military", (c) => { for (const st of Object.values(c.civ.states)) if (st.alive && st.player) syncCorps(c, st); }, "stepCorps"); // v6.12.0: 担当国の軍団の兵力を毎月そろえる
  ticker.register("economy", (c) => { if (c.civ.monthIndex % 3 !== 0) return; for (const st of Object.values(c.civ.states)) if (st.alive && st.offices?.length) st.treasury -= officeUpkeep(st) * 3; }, "stepOfficeUpkeep"); // v6.12.0: 役職の維持費（3 か月ごと）
  ticker.register("people", stepPeople, "stepPeople");
  ticker.register("people", stepPosts, "stepPosts"); // v7.5.0: 席（役職・軍）の引退・補充・AI の官制の再編。国ごとに月をずらして年 1 回（posts.js の yearlyTurn）
  ticker.register("people", stepEvents, "stepEvents"); // v6.19.0: 出来事（担当国は決断、アルゴリズム国家は自動）
  ticker.register("people", stepRecovery, "stepRecovery"); ticker.register("people", stepRuins, "stepRuins", { every: 12, offset: 7 }); // v6.19.0: 災厄からの回復・旧世界の遺跡
  ticker.register("people", stepCities, "stepCities");
  ticker.register("integrity", (c) => syncControl(c.civ), "syncControl"); // 担当国家が滅びたら、担当を外す
  ticker.register("integrity", (c) => { const errs = [...integrityStep(c.world, c.civ), ...(c.civ.monthIndex % 120 === 0 ? checkEco(c.world, c.civ) : [])]; if (errs.length) throw new Error("WCDE 整合性違反: " + errs.slice(0, 3).join(" / ")); }, "checkWcdeIntegrity");
}
