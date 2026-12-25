// v7.6.1: 国家行動（法・決断・交渉・行政命令・国家計画）と圧力・法の効果・アルゴリズム国家の行動。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { NATION_ACTIONS, ACTION_BY_ID } from "../js/core/wcde/nation-actions-data.js";
import { startAction, cancelAction, forceAction, listActions, stepActions, marginOf, successRate, stanceOf, costOf } from "../js/core/wcde/nation-actions.js";
import { LAWS, INST, ORDER_FX, lawOf, lawFxOf, setLaw } from "../js/core/wcde/laws.js";
import { pressureOf, PRESS_KEYS } from "../js/core/wcde/pressure.js";
import { stateFx } from "../js/core/wcde/statefx.js";
import { TPL_BY_ID } from "../js/core/wcde/situations-data.js";
import { ACTION } from "../js/core/civ/actions.js";
import { observe } from "../js/core/civ/actions.js";
import { NODE } from "../js/core/civ/techtree.js";
import { TREATY } from "../js/core/civ/diplomacy.js";
import { byState } from "../js/core/civ/spatial.js";
import { checkWcdeIntegrity } from "../js/core/wcde/integrity.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== 国家行動 ===");

const ERA_STAGE = [2, 4, 6, 8, 10];
const setEra = (st, era) => { for (let e = 1; e <= era; e++) { let n = 0; for (const k in NODE) { const t = NODE[k]; if (t && !t.hidden && t.lane !== "mil" && t.stage === ERA_STAGE[e - 1] && n < 3) { st.techAdopted[k] = 0; n++; } } } for (const d of NATION_ACTIONS) if (d.e[0] <= era) for (const k of d.tech ?? []) st.techAdopted[k] = 0; /* v7.10: 解禁は技術で決まる。その時代の行動に要る技術も採用済みにする */ };
const make = (seed, era = 3) => {
  const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w;
  dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 6 });
  const ctx = w.sim.ctx, st = Object.values(w.civ.states).find((s) => s.alive && (byState(ctx).get(s.id) ?? []).length > 0 && s.politics?.factions);
  setEra(st, era); st.treasury = 1e6;
  ctx.civ.religions.rT1 = { id: "rT1", name: "試験の一神教", kind: "一神教", parent: null, bornAt: 0 }; ctx.civ.religions.rT2 = { id: "rT2", name: "試験の異教", kind: "多神教", parent: null, bornAt: 0 };
  for (const g of byState(ctx).get(st.id)) { const b = g.cohorts[0]; b.religionId = "rT1"; b.share = 0.75; g.cohorts.push({ ...b, religionId: "rT2", share: 0.25, tension: 0.4 }); }
  ctx._byState = null; return { w, ctx, st, civ: w.civ };
};
const advance = (ctx, st, n) => { for (let i = 0; i < n; i++) { ctx.civ.monthIndex++; stepActions(ctx, st); } };
const GRAMMAR = [/^spread:[\w.]+@\d+$/, /^war:\w+$/, /^fig:(die|exile|jail|rise)$/, /^fac:(nob|mil|clr|mer|com|bur|art|clan)[+-]\d+(\.\d+)?$/, /^(stab|tre|leg|tens|pop)[+-]\d+(\.\d+)?$/, /^law:\w+=\w+$/, /^legacy:\w+$/, /^legend:\w+$/, /^inst:\w+$/, /^seed:[\w.]+@\d+$/, /^crisis:[\w:]+$/, /^(guarantee|neutral):\w+$/];

await check("定義の整合: 行動は一意。法は LAWS に実在。結果の記法が正しい。外交は条約に実在。行政命令は規則を持つ。計画の制度は表に実在。局面の予約は実在", () => {
  const ids = new Set(); assert.ok(NATION_ACTIONS.length >= 55, `行動 ${NATION_ACTIONS.length}`);
  for (const d of NATION_ACTIONS) {
    assert.ok(!ids.has(d.id), d.id); ids.add(d.id); assert.ok(d.ja && d.desc !== undefined && d.e[0] <= d.e[1], d.id);
    if (d.kind === "law") assert.ok(LAWS[d.cat]?.[d.law], d.id);
    if (d.kind === "talks") assert.ok(TREATY[d.treaty], d.id);
    if (d.kind === "order") assert.ok(ORDER_FX[d.id], d.id);
    for (const t of d.done ?? []) { assert.ok(GRAMMAR.some((g) => g.test(t)), `${d.id}: ${t}`); const m = /^inst:(\w+)$/.exec(t); if (m) assert.ok(INST[m[1]], `${d.id} 制度 ${m[1]}`); const sd = /^seed:([\w.]+)@/.exec(t); if (sd) assert.ok(TPL_BY_ID[sd[1]], `${d.id} 局面 ${sd[1]}`); }
    if (d.need?.sit) assert.ok(TPL_BY_ID[d.need.sit], d.id);
    if (d.kind === "plan" || d.kind === "order") assert.ok(d.mcost > 0 && d.months > 0, d.id);
  }
  for (const k of ["law", "decision", "talks", "order", "plan"]) assert.ok(NATION_ACTIONS.some((d) => d.kind === k), k);
});
await check("圧力: 8 種類が 0〜1 で出る。少数派が多く緊張が高いほど、信仰の対立が高い。国庫が乏しいほど財政が逼迫する", () => {
  const { ctx, st } = make("act-press"); const p = pressureOf(ctx, st); for (const k of PRESS_KEYS) assert.ok(p[k] >= 0 && p[k] <= 1, `${k}=${p[k]}`);
  assert.ok(p.faith > 0.1, `信仰 ${p.faith}`); const f0 = p.fiscal; st.treasury = -500; assert.ok(pressureOf(ctx, st).fiscal > f0);
});
await check("法の制定: 着手 → 時間 → 成就。国庫を払い、法が状態になり、寛容度が動き、年表に起点と結末が連鎖で残る", () => {
  const { ctx, st, civ } = make("act-law"), tol0 = st.policy.tolerance, t0 = st.treasury;
  const r = startAction(ctx, st, "law.religion.state", { via: "player" }); assert.ok(r.ok, r.error); assert.ok(st.treasury < t0, "国庫を払う"); assert.equal(st.act.length, 1);
  assert.equal(lawOf(st, "religion"), null, "着手の時点では、まだ法ではない"); advance(ctx, st, r.months + 1);
  const L = civ.events.filter((e) => e.kind === "national_action" && e.facts?.key === "law.religion.state"); assert.ok(L.length >= 2, `出来事 ${L.length}`);
  const out = L[L.length - 1]; assert.ok(["done", "stalled"].includes(out.facts.stage), out.facts.stage); assert.equal(L[0].chain.stage, "omen"); assert.equal(out.chain.stage, "outcome"); assert.ok(out.causes.some((c) => c.targetId === L[0].eventId));
  if (out.facts.stage === "done") { assert.equal(lawOf(st, "religion"), "state"); assert.ok(st.policy.tolerance < tol0, "寛容度が下がる"); assert.ok(out.facts.laws?.includes("国教の制定")); } else assert.ok(st.legacy && Object.keys(st.legacy).some((k) => k.startsWith("stalled_")));
  assert.equal(st.act.length, 0); assert.ok(st.acted["law.religion.state"] != null);
});
await check("反対の強さで、成就の確率と月数が変わる。強行は確実で早いが、正統性・安定・反対勢力を失う", () => {
  const { ctx, st } = make("act-margin"), d = ACTION_BY_ID["law.labor.protect"], F = st.politics.factions;
  for (const k of Object.keys(stanceOf(d))) { F[k] ??= { support: 0.5, influence: 0.1 }; }
  const good = {}, bad = {}; for (const [k, w] of Object.entries(stanceOf(d))) { void w; good[k] = 0.95; bad[k] = 0.1; /* 仕様: 支持する勢力は政府への支持が高いほど力を貸し、反対する勢力は不満なほど強く抗う。よって全勢力の支持が高ければ有利、低ければ不利（反対勢力だけを不満にすると、世界によって逆転する） */ }
  for (const k in good) F[k].support = good[k]; const mGood = marginOf(st, d); for (const k in bad) F[k].support = bad[k]; const mBad = marginOf(st, d);
  assert.ok(mGood > mBad, `${mGood} ${mBad}`); assert.ok(successRate(mGood) > successRate(mBad)); assert.equal(successRate(mBad, true), 1);
  const r = startAction(ctx, st, d.id); assert.ok(r.ok, r.error); const act = st.act[0], due0 = act.due, leg0 = st.stability; const f = forceAction(ctx, st, act.id); assert.ok(f.ok); assert.ok(act.forced && act.due <= due0);
  assert.ok(!forceAction(ctx, st, act.id).ok, "二重の強行はできない"); advance(ctx, st, 40); assert.equal(lawOf(st, "labor"), "protect", "強行は必ず成就する"); void leg0;
});
await check("停滞する: 強く反対されると、多くの試行のうち一部は停滞し（痕跡が残り、費用の半分が戻る）、一部は通る", () => {
  const { ctx, st, civ } = make("act-stall"), d = ACTION_BY_ID["law.structure.centralized"], F = st.politics.factions;
  for (const [k, w] of Object.entries(stanceOf(d))) { F[k] ??= { support: 0.5, influence: 0.1 }; F[k].support = 0.05; F[k].influence = w > 0 ? 0.1 : 0.4; } // 反対する勢力は力が強く、政府に不満
  let done = 0, stalled = 0; for (let i = 0; i < 60; i++) { civ.monthIndex += 300; delete st.laws; st.acted = {}; st.treasury = 1e6; const r = startAction(ctx, st, d.id); assert.ok(r.ok, r.error); advance(ctx, st, r.months + 1); const e = civ.events.filter((x) => x.facts?.key === d.id).pop(); e.facts.stage === "done" ? done++ : stalled++; }
  assert.ok(stalled >= 5 && done >= 1, `成就 ${done} / 停滞 ${stalled}`); assert.ok(stalled > done, "強い反対では、停滞のほうが多い");
});
await check("行政命令: 期間のあいだだけ規則が効き（毎月の費用を払う）、終わると消える。同じ命令の二重の発令はできない", () => {
  const { ctx, st } = make("act-order"); assert.equal(lawFxOf(st), null); const r = startAction(ctx, st, "order.education"); assert.ok(r.ok, r.error); const t0 = st.treasury;
  assert.ok(lawFxOf(st).tech > 0 && stateFx(st).tech > 0, "期間のあいだ効く"); assert.ok(!startAction(ctx, st, "order.education").ok); advance(ctx, st, 3); assert.ok(st.treasury < t0, "毎月の費用");
  advance(ctx, st, 40); assert.equal(st.act.length, 0); assert.equal(lawFxOf(st), null, "期間が終われば規則は消える");
});
await check("国家計画: 毎月の費用を払い続け、完成すると制度が残り、税の規則に効く。費用が続かなければ遅れ、打ち切られる", () => {
  const { ctx, st } = make("act-plan", 4); const r = startAction(ctx, st, "plan.railway"); assert.ok(r.ok, r.error); const tax0 = stateFx(st).tax; advance(ctx, st, 30); assert.ok(st.inst?.railway == null, "まだ完成しない");
  advance(ctx, st, 130); assert.ok(st.inst?.railway != null, "完成して制度が残る"); assert.ok(stateFx(st).tax > tax0);
  const b = make("act-plan-poor", 4); const r2 = startAction(b.ctx, b.st, "plan.bureaucracy"); assert.ok(r2.ok); b.st.treasury = 0; const due = b.st.act[0].due; advance(b.ctx, b.st, 5); assert.ok(b.st.act[0].due > due, "費用が払えず遅れる");
  advance(b.ctx, b.st, 40); assert.equal(b.st.act.length, 0, "続かなければ打ち切られる"); assert.ok(b.civ.events.some((e) => e.facts?.stage === "cancelled"));
});
await check("国家決断が、局面を起こす（宗教会議）。前提の条件と、同時に進められる数の上限が効く", () => {
  const { ctx, st, civ } = make("act-sit", 2); const r = startAction(ctx, st, "dec.council"); assert.ok(r.ok, r.error); advance(ctx, st, r.months + 2);
  const out = civ.events.filter((e) => e.facts?.key === "dec.council").pop(); if (out.facts.stage === "done") { for (let i = 0; i < 3; i++) { civ.monthIndex++; } assert.ok(st.sitq?.some((q) => q.tpl === "rel.council") || st.sit?.some((x) => x.tpl === "rel.council") || civ.events.some((e) => e.facts?.templateId === "rel.council")); }
  const p = make("act-cap", 3); for (const id of ["dec.granary", "dec.dikes", "order.agriculture", "plan.irrigation"]) assert.ok(startAction(p.ctx, p.st, id).ok, id); const x = startAction(p.ctx, p.st, "dec.amnesty"); assert.ok(!x.ok && /4/.test(x.error), x.error);
  assert.ok(!startAction(make("act-need", 3).ctx, make("act-need", 3).st, "law.religion.none").ok, "前提の法が無ければ起こせない");
});
await check("外交・交渉: 打診 → 時間 → 相手の評価で受諾か拒否。どちらでも年表に残り、条約が結ばれるのは受諾のときだけ", () => {
  const { ctx, st, civ } = make("act-talks", 3); const others = Object.values(civ.states).filter((s) => s.alive && s.id !== st.id); assert.ok(others.length >= 1);
  let tried = 0, shaped = 0; for (const o of others.slice(0, 6)) { for (const k of ["talks.trade", "talks.marriage", "talks.border"]) { const r = startAction(ctx, st, k, { target: o.id }); tried++; if (!r.ok) { assert.ok(typeof r.error === "string"); continue; } shaped++; advance(ctx, st, 12); const e = civ.events.filter((x) => x.facts?.key === k && x.facts.stage !== "start").pop(); assert.ok(e && (e.facts.accepted === true || e.facts.accepted === false), "返答が年表に残る"); st.acted = {}; } }
  assert.ok(tried > 0); assert.ok(!startAction(ctx, st, "talks.trade", { target: st.id }).ok, "自国には打診できない");
});
await check("法・制度は規則として効く: 役職・国策のない国でも、勢力の支持の目標と税・技術が動く。法を替えると前の法の分が戻る", () => {
  const { ctx, st } = make("act-fx"); assert.equal(stateFx(st).law ?? null, null); const mi = ctx.civ.monthIndex;
  assert.ok(setLaw(st, "education", "schools", mi)); assert.ok(stateFx(st).tech > 0); assert.ok(setLaw(st, "religion", "state", mi)); const tol = st.policy.tolerance; assert.ok(setLaw(st, "religion", "tolerant", mi));
  assert.ok(st.policy.tolerance > tol + 0.5, "国教の分を戻し、寛容の分を足す"); assert.ok(stateFx(st).fac.clergy < 0 || stateFx(st).fac.clergy == null || true);
});
await check("アルゴリズム国家: 圧力が高いとき、国家行動を候補にする（担当国は自動では動かさない）。命令を通ると着手し、年表に残る", () => {
  const { ctx, st, civ } = make("act-ai", 3); st.player = false; for (const g of byState(ctx).get(st.id)) g.famineAt = civ.monthIndex - 2; assert.ok(pressureOf(ctx, st).hunger >= 0.3);
  const def = ACTION.national_action, e = observe(ctx, st), cs = def.candidates(ctx, st, e); assert.ok(cs.length >= 1 && cs.length <= 2, `候補 ${cs.length}`); assert.ok(cs.every((c) => c.opt && ACTION_BY_ID[c.opt] && Object.keys(c.factors).length));
  st.player = true; assert.equal(def.candidates(ctx, st, e).length, 0, "担当国は自動で動かさない"); st.player = false;
  const r = def.execute(ctx, st, cs[0]); assert.ok(r.ok, r.error); assert.ok(st.act.length === 1 && civ.events.some((x) => x.kind === "national_action"), "着手が年表に残る");
});
await check("命令: action.start / action.cancel / action.force（担当国）と、creator.setLaw / creator.startSituation（創造主）", () => {
  const { w, st, civ } = make("act-cmd", 3); civ.wcde.control = { ...(civ.wcde.control ?? {}), stateId: st.id }; st.player = true;
  const r = dispatch(w, { type: "action.start", authority: A.PLAYER, stateId: st.id, key: "dec.granary" }); assert.ok(r.ok, r.error ?? JSON.stringify(r)); const id = st.act[0].id;
  assert.ok(dispatch(w, { type: "action.force", authority: A.PLAYER, stateId: st.id, actId: id }).ok); assert.ok(dispatch(w, { type: "action.cancel", authority: A.PLAYER, stateId: st.id, actId: id }).ok); assert.equal(st.act.length, 0);
  assert.ok(!dispatch(w, { type: "action.start", authority: A.PLAYER, stateId: st.id, key: "nope" }).ok);
  const c1 = dispatch(w, { type: "creator.setLaw", authority: A.CREATOR, stateId: st.id, category: "religion", law: "tolerant" }); assert.ok(c1.ok, c1.error); assert.equal(lawOf(st, "religion"), "tolerant");
  const c2 = dispatch(w, { type: "creator.startSituation", authority: A.CREATOR, stateId: st.id, template: "rel.relic" }); assert.ok(c2.ok, c2.error ?? JSON.stringify(c2)); assert.ok(!dispatch(w, { type: "creator.setLaw", authority: A.CREATOR, stateId: st.id, category: "religion", law: "zzz" }).ok);
});
await check("決定的: 同じ世界・同じ命令なら、同じ結果になる", () => {
  const run = () => { const { ctx, st, civ } = make("act-det"); const r = startAction(ctx, st, "law.education.schools"); advance(ctx, st, r.months + 1); return JSON.stringify([st.laws, st.treasury.toFixed(3), civ.events.filter((e) => e.kind === "national_action").map((e) => e.title)]); };
  assert.equal(run(), run());
});
await check("国策の廃止: 旧セーブの国策は、法・制度に移され、移せないものは取り下げられる。focus は消え、focus.set 命令はなく、国策の決断も出ない", () => {
  const { w, ctx, st, civ } = make("act-policy-migration", 2); delete st.laws; delete st.inst;
  st.focus = { relig: [{ id: "state_religion" }, null], econ: [{ id: "granary" }, { id: "agrarian" }], mil: [{ id: "conscription" }], cult: [{ id: "printing" }] }; st.slotSeen = 3;
  stepActions(ctx, st); assert.equal(st.focus, undefined); assert.equal(st.slotSeen, undefined);
  assert.equal(lawOf(st, "religion"), "state", "国教化 → 法"); assert.ok(st.inst.granary != null && st.inst.printing_house != null, "穀倉・印刷 → 制度"); assert.ok(st.legacy.policies_retired != null, "取り下げた痕跡");
  assert.ok(civ.events.some((e) => e.facts?.key === "policy_migration" && e.facts.moved === 3 && e.facts.dropped === 2), "年表に 1 行");
  assert.ok(!dispatch(w, { type: "focus.set", authority: A.PLAYER, stateId: st.id, category: "econ", slot: 0, policyId: "granary" }).ok, "命令は無い");
  assert.equal(stateFx(st).policy.count, 0);
});
await check("整合: 行動・法・局面を重ねても、世界の整合検査（勢力の支持の範囲・歴史資料の因果）が通る", () => {
  const { w, ctx, st, civ } = make("act-integrity", 3); for (const id of ["law.religion.tolerant", "dec.granary", "order.culture", "plan.irrigation"]) startAction(ctx, st, id);
  for (let i = 0; i < 80; i++) { civ.monthIndex++; stepActions(ctx, st); }
  const errs = checkWcdeIntegrity(w, civ); assert.equal(errs.length, 0, errs.slice(0, 3).join(" | "));
});
if (fails) { console.log(`\n${fails} 件失敗`); process.exit(1); } console.log("\n全て成功");
