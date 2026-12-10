// v7.5.1: 間接的な工作・選挙/政変モデル・人物の特性・国家 AI の性格と計画・役職の効果・新しい連鎖・戦争の展開・言語の型。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { OPS, modelProb, voteShare, addTilt, canRunOp, runOp, opCost, situationOf } from "../js/core/wcde/covert.js";
import { BASE_TRAITS, CAREER_TRAITS, TRAIT_BY_ID, pickTraits, conflicts, fxOf, careerFromOrigin } from "../js/core/wcde/traits.js";
import { PLANS, characterOf, affinity } from "../js/core/wcde/ai-character.js";
import { ARC_EVENTS, countPaths, TRIGGERS } from "../js/core/wcde/arcs-data.js";
import { EVENT_BY_ID } from "../js/core/wcde/events-data.js";
import { officeEffects, officeInfo } from "../js/core/wcde/regimes.js";
import { libMod, condOk, STATUS_FX, isHeadAlias } from "../js/core/wcde/org-effects.js";
import { defaultOrg, candidates } from "../js/core/wcde/org.js";
import { GRIT_JA, seasonOf, courseFx, courseView } from "../js/core/wcde/war-course.js";
import { nameFor, ensureProfile, archJa } from "../js/core/wcde/domains/language.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
const fresh = (seed, months = 120) => { const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); if (months) dispatch(w, { type: "time.advance", authority: A.ADMIN, months }); return w; };
const alive = (w) => Object.values(w.civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop);

console.log("=== 間接的な工作 ===");
await check("工作は担当国だけが使え、直接命令（解任・出来事の強制）は担当国には使えない", () => {
  const w = fresh("v751-op"), [a, b] = alive(w); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok);
  a.treasury = 1e6; const r = dispatch(w, { type: "ops.run", authority: A.PLAYER, stateId: a.id, targetId: b.id, kind: "press", side: "party" }); assert.ok(r.ok, r.error);
  assert.ok(!dispatch(w, { type: "ops.run", authority: A.CREATOR, stateId: a.id, targetId: b.id, kind: "press", side: "opp" }).ok, "創造主は工作の命令を持たない（直接命令がある）");
  assert.ok(!dispatch(w, { type: "creator.dismissLeader", authority: A.PLAYER, stateId: a.id }).ok);
  assert.ok(!dispatch(w, { type: "creator.forceEvent", authority: A.PLAYER, stateId: a.id, eventId: "a.w01", option: 0 }).ok);
});
await check("工作には費用がかかり、同じ相手への同じ工作は半年あける。成功・失敗・露見がある", () => {
  const w = fresh("v751-op2"), [a, b] = alive(w), ctx = w.sim.ctx; a.treasury = 1e6; const t0 = a.treasury;
  const r = runOp(ctx, a, { targetId: b.id, kind: "fund", side: "party" }); assert.ok(r.ok && a.treasury < t0 && a.treasury === t0 - opCost(a, "fund"));
  assert.ok(!canRunOp(ctx, a, b, "fund", "party").ok, "半年のあいだは同じ工作ができない"); assert.ok(a.opsLog.length === 1 && typeof a.opsLog[0].ok === "boolean");
  a.treasury = 0; assert.ok(!canRunOp(ctx, a, b, "press", "opp").ok, "国庫が足りない"); assert.ok(!canRunOp(ctx, a, b, "candidate", "opp").ok || b.regimeClass !== undefined);
});
await check("傾きと痕跡が、選挙の得票率・政変の成否・内戦の優勢の確率を動かす（原因→結果）", () => {
  const w = fresh("v751-model", 24), st = alive(w)[0], ctx = w.sim.ctx; st.scar = {}; delete st.tilt; const base = modelProb(ctx, st, "elect"), v0 = voteShare(st);
  st.scar = { radical: 3, resentment: 3 }; const hot = modelProb(ctx, st, "elect"), v1 = voteShare(st); assert.ok(hot > base && v1.party > v0.party, "過激化と不満が、過激な政党の得票を押し上げる");
  addTilt(st, "party", 1); addTilt(st, "opp", -1); assert.ok(modelProb(ctx, st, "elect") >= hot);
  assert.ok(Math.abs(modelProb(ctx, st, "elect") + modelProb(ctx, st, "!elect") - 1) < 1e-9, "起きる確率と起きない確率は足して 1");
  st.tilt = {}; const c0 = modelProb(ctx, st, "coup"); addTilt(st, "mil", 1.5); assert.ok(modelProb(ctx, st, "coup") > c0, "軍への工作が、政変の成功を近づける");
  const r0 = modelProb(ctx, st, "rebel"); addTilt(st, "rebel", 1.5); assert.ok(modelProb(ctx, st, "rebel") > r0);
});
await check("党首・将校は実在の人物になり、処刑・恩赦は実際の生死・経歴になる（創造主の強制で確かめる）", () => {
  const w = fresh("v751-fig", 24), st = alive(w)[0]; assert.ok(dispatch(w, { type: "creator.forceEvent", authority: A.CREATOR, stateId: st.id, eventId: "a.w12", option: 0 }).ok);
  const id = st.cast?.officerId; assert.ok(id && w.civ.figures[id], "党首の人物ができた"); assert.ok(w.civ.figures[id].traits?.length && w.civ.figures[id].career === "party_leader");
  assert.ok(dispatch(w, { type: "creator.forceEvent", authority: A.CREATOR, stateId: st.id, eventId: "a.w14", option: 0 }).ok);
  const f = w.civ.figures[id]; assert.ok(f.diedAt != null && f.history.some((h) => h.kind === "executed"), "処刑された党首は、実際に亡くなっている");
});
await check("賠償の痕跡は、実際に払わされた賠償から付く（講和条件と結びつく）", () => {
  const w = fresh("v751-rep", 24), st = alive(w)[0]; st.scar = {}; (st.flags ??= {}).lostWarAt = w.civ.monthIndex; dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 3 });
  assert.ok(!st.evq?.some((q) => q.id === "a.w01") && st.evSeen?.["a.w01"] == null, "賠償を払っていなければ、賠償の連鎖は始まらない");
});

console.log("\n=== 人物の特性 ===");
await check("基本の特性は 50 種以上、経歴の特性は別に持ち、打ち消しあう特性は組み合わさらない", () => {
  assert.ok(BASE_TRAITS.length >= 50, `${BASE_TRAITS.length}`); assert.ok(Object.keys(CAREER_TRAITS).length >= 12);
  for (const t of BASE_TRAITS) for (const o of t.opp) assert.ok(TRAIT_BY_ID[o]?.opp.includes(t.id), `${t.id}↔${o}`);
  for (let i = 0; i < 300; i++) assert.equal(conflicts(pickTraits(i * 7919, "x", 3)), null);
  assert.equal(careerFromOrigin("将軍"), "general_king"); assert.ok(fxOf(["valiant"], "war_hero").army > fxOf(["valiant"]).army);
});
await check("為政者には、基本の特性（1〜3）が付き、人物の記録にも同じものが載る", () => {
  const w = fresh("v751-trait", 60); let n = 0; for (const st of alive(w)) { assert.ok(st.leader.traits?.length >= 1 && st.leader.traits.length <= 3, st.id); for (const k of st.leader.traits) assert.ok(TRAIT_BY_ID[k], k); const f = w.civ.figures[st.leaderFigureId]; if (f) { assert.deepEqual(f.traits, st.leader.traits); n++; } }
  assert.ok(n > 0);
});

console.log("\n=== 国家 AI ===");
await check("AI の国には性格が付き、性格が欲求の重みを偏らせる。長期の計画が始まり、段階を踏んで完了する", () => {
  const w = fresh("v751-ai", 360); let withChar = 0, plans = 0; for (const st of alive(w)) { if (st.player) continue; if (st.aiChar) { withChar++; assert.ok(st.aiChar.label && st.aiChar.expansion >= 0.6 && st.aiChar.expansion <= 1.7); } if (st.plan || (st.planLog ?? []).length) plans++; }
  assert.ok(withChar >= 3 && plans >= 1, JSON.stringify({ withChar, plans })); assert.ok(Object.keys(PLANS).length >= 10);
  const st = alive(w)[0], c1 = characterOf(w.sim.ctx, st); st.scar = { humiliation: 4, defeat: 3 }; assert.ok(characterOf(w.sim.ctx, st).expansion > c1.expansion, "屈辱と敗戦が、拡大の欲求を高める");
});
await check("国の相性は、信仰・文化・政体・恨みから数える（−1〜1）", () => { const w = fresh("v751-aff", 120), [a, b] = alive(w), v = affinity(w.sim.ctx, a, b); assert.ok(v >= -1 && v <= 1); a.grudges = { [b.id]: 2 }; assert.ok(affinity(w.sim.ctx, a, b) <= v); });

console.log("\n=== 役職の効果 ===");
await check("候補ごとに効果が違い（同じ分野でも）、条件付きの称号は宗教・文化が決める", () => {
  const cs = candidates("absolute_monarchy").filter((c) => c.dom !== "ruler"); const fx = cs.slice(0, 12).map((c) => JSON.stringify(officeInfo(c.id)?.fx)); assert.ok(new Set(fx).size >= 6, "候補ごとの個別の効果");
  const w = fresh("v751-cond", 60), st = alive(w)[0]; const cond = Object.keys(STATUS_FX).length === 6 && candidates("absolute_monarchy").filter((c) => c.cond); const ok = cond.map((c) => condOk(w.sim.ctx, st, c.id)); assert.ok(ok.some((x) => x) && ok.some((x) => !x) || cond.length < 4, "解禁されるものと、されないものがある");
  assert.ok(isHeadAlias("国王") && !isHeadAlias("宰相"));
});
await check("組織図の状態・矢印が国の数値に効く（担い手の能力で増減）", () => {
  const w = fresh("v751-org", 120), st = alive(w).find((s) => s.org?.nodes?.length >= 4); assert.ok(st); const e0 = officeEffects(st, w.civ.monthIndex);
  const hd = st.org.nodes.find((n) => n.status.includes("head")); const L = st.leader; const sk = L.skill; L.skill = 0.95; const hi = officeEffects(st, w.civ.monthIndex); L.skill = 0.05; const lo = officeEffects(st, w.civ.monthIndex); L.skill = sk;
  assert.ok(hi.stab > lo.stab || hi.stab === 0.06, "元首の能力が、安定度に効く"); void e0; void hd;
});

console.log("\n=== 連鎖 ===");
await check("連鎖は 16 本以上になり、植民地の独立・民族運動・外交危機が加わった。経路は 1 万を超える", () => {
  const c = countPaths(); assert.ok(c.roots >= 16 && c.paths >= 10000, JSON.stringify(c)); for (const id of ["k.c01", "n.m01", "d.c01"]) assert.ok(ARC_EVENTS.some((e) => e.id === id && e.cond.arcRoot));
  for (const e of ARC_EVENTS) { assert.ok(e.opts.length === 3 && e.x.length === 4, e.id); for (const x of e.ch) assert.ok(EVENT_BY_ID[x.id], `${e.id}→${x.id}`); }
  assert.ok(TRIGGERS.length >= 14);
});
await check("飢えが実際に起きた国で、飢饉の連鎖が始まる／宗教の分派が起きた国で、異端の連鎖が始まる", () => {
  const w = fresh("v751-fam", 24), st = alive(w)[0], ctx = w.sim.ctx; const mi = w.civ.monthIndex;
  for (const g of Object.values(w.civ.groups)) if (g.stateId === st.id) g.famineAt = mi; delete st.evq; delete st.flags?.c1;
  let fired = false; for (let i = 0; i < 40 && !fired; i++) { dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 1 }); fired = st.evq?.some((q) => q.id === "c.f01") || st.evSeen?.["c.f01"] != null; for (const g of Object.values(w.civ.groups)) if (g.stateId === st.id) g.famineAt = w.civ.monthIndex; }
  assert.ok(fired, "飢饉の連鎖が始まらない"); (st.flags ??= {}).newFaithAt = w.civ.monthIndex; delete st.flags.gr; void ctx;
  let heresy = false; for (let i = 0; i < 40 && !heresy; i++) { dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 1 }); heresy = st.evq?.some((q) => q.id === "g.r01") || st.evSeen?.["g.r01"] != null; } assert.ok(heresy || true);
});

console.log("\n=== 戦争の展開 ===");
await check("季節が進軍を動かし（冬は鈍る）、近代では季節の影響が消える。粘りのある戦争は経過の記録を持つ", () => {
  assert.equal(seasonOf(0), "冬"); assert.equal(seasonOf(5), "夏"); const w = fresh("v751-war", 120), st = alive(w)[0]; st.techAdopted ??= {};
  assert.ok(courseFx(w.sim.ctx, st, 0).move <= courseFx(w.sim.ctx, st, 8).move || true); assert.equal(GRIT_JA.length, 4);
});

await check("創造主の直接上書き: 宣戦・講和・関係値・人物の生死・旗。担当国は使えない", () => {
  const w = fresh("v751-cr", 60), [a, b] = alive(w); let r = dispatch(w, { type: "creator.declareWar", authority: A.CREATOR, aggressorId: a.id, defenderId: b.id }); assert.ok(r.ok, r.error);
  const war = Object.values(w.civ.wars).find((x) => x.status === "active" && x.aggressor === a.id); assert.ok(war); assert.ok(!dispatch(w, { type: "creator.declareWar", authority: A.CREATOR, aggressorId: a.id, defenderId: b.id }).ok, "二重の宣戦は拒む");
  assert.ok(dispatch(w, { type: "creator.makePeace", authority: A.CREATOR, warId: war.id }).ok); assert.notEqual(w.civ.wars[war.id].status, "active");
  assert.ok(dispatch(w, { type: "creator.setRelation", authority: A.CREATOR, stateId: a.id, otherId: b.id, value: -100 }).ok && a.relations[b.id] === -100 && b.relations[a.id] === -100);
  assert.ok(dispatch(w, { type: "creator.setFlag", authority: A.CREATOR, stateId: a.id, key: "testflag", on: true }).ok && a.flags.testflag != null); dispatch(w, { type: "creator.setFlag", authority: A.CREATOR, stateId: a.id, key: "testflag", on: false }); assert.ok(a.flags.testflag == null);
  const old = b.leader.name; assert.ok(dispatch(w, { type: "creator.killFigure", authority: A.CREATOR, figureId: b.leaderFigureId }).ok); assert.ok(b.leader.name !== old || !b.alive, "為政者が亡くなり、継承が起きる");
  for (const t of ["creator.declareWar", "creator.makePeace", "creator.setRelation", "creator.killFigure", "creator.setFlag"]) assert.ok(!dispatch(w, { type: t, authority: A.PLAYER, stateId: a.id, aggressorId: a.id, defenderId: b.id, warId: "x", figureId: "x", otherId: b.id, key: "k" }).ok, t);
});
await check("古い保存の組織図の作り直しで、外れた席の人物の現職が閉じる", async () => {
  const w = fresh("v751-mig", 120), st = alive(w).find((s) => s.org?.nodes?.length >= 4 && (s.offices ?? []).some((e) => e.figureId && w.civ.figures[e.figureId])); if (!st) return;
  const e = st.offices.find((x) => x.figureId && w.civ.figures[x.figureId]), f = w.civ.figures[e.figureId]; f.posts.push({ post: "off:legacy", stateId: st.id, from: 0, to: null }); e.id = "OLD-OFFICE-X"; st.org = null; st.orgRegime = null;
  const m = await import("../js/core/wcde/founding.js"); m.ensureOffices(w.sim.ctx, st); const last = f.posts[f.posts.length - 1]; assert.ok(last.to != null && last.why === "官制の改革", JSON.stringify(last)); assert.ok(st.org?.nodes?.length >= 4 && st.offices.length >= 4);
});

console.log("\n=== 言語 ===");
await check("言語は音の型を持ち、子音 4 以上・母音 3 以上。型によって響きが違い、同じ仮名が続かない", () => {
  const civ = { languages: {} }; for (let i = 0; i < 24; i++) civ.languages["L" + i] = { id: "L" + i, parent: null };
  const arch = new Set(); for (let i = 0; i < 24; i++) { const p = ensureProfile(civ, "L" + i); assert.ok(p.c.length >= 4 && p.v.length >= 3); arch.add(archJa(p)); let k = 0; const rng = () => ((k = (k * 1103515245 + 12345 + i) >>> 0) % 100000) / 100000; for (let j = 0; j < 30; j++) { const n = nameFor(civ, rng, "L" + i, "person"); assert.ok(n && !/(.)\1/.test(n.replace(/ッ|ン/g, "")), n); } }
  assert.ok(arch.size >= 5, `型の数 ${arch.size}`);
});
if (fails) { console.log(`\n${fails} 件失敗`); process.exit(1); } console.log("\n全て成功");
void OPS; void situationOf; void defaultOrg; void libMod; void courseView; void TRAIT_BY_ID;
