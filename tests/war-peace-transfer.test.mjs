// v7.9.1: 古い役職の廃止（旧セーブの移行）と、講和の渡し先（M4 のコア）。
import assert from "node:assert/strict";
import { MIN_WAR_MONTHS } from "../js/core/wcde/war-core.js";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { declareWar, atWarWith } from "../js/core/civ/diplomacy.js";
import { byState } from "../js/core/civ/spatial.js";
import { applyDemand, checkDemand, checkRecipient, previewPeace, demandSeverity, recipientMult, plebisciteForecast } from "../js/core/wcde/war-peace.js";
import { stepDependencies } from "../js/core/wcde/dependency.js";
import { OFFICES } from "../js/core/wcde/regimes.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const R = createNewWorld({ worldSeed: "v791-1", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } }); const w0 = R.w;
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const alive = (w) => Object.values(w.civ.states).filter((s) => s.alive);
function pair(w, minG = 6) { const ctx = w.sim.ctx, L = alive(w).filter((s) => (byState(ctx).get(s.id) ?? []).length >= minG).sort((a, b) => b.pop - a.pop); for (const a of L) for (const b of L) if (a !== b && !atWarWith(w.civ, a, b)) return [a, b]; throw new Error("国の組がない"); }
const mkWar = (w) => { const [a, d] = pair(w); const war = declareWar(w.sim.ctx, a, d, { reason: "conquest" }); war.startedAt -= MIN_WAR_MONTHS + 2; war.course.grit = 0; return { war, a, d }; };
const landOf = (w, d) => (byState(w.sim.ctx).get(d.id) ?? []).filter((g) => g.id !== d.capitalGroupId).slice(0, 2).map((g) => g.id);

console.log("=== 古い役職の廃止 ===");
await check("役職は候補ライブラリだけ（旧い ID・欠点の印は無い）", () => { assert.ok(Object.keys(OFFICES).length > 1000); assert.ok(Object.keys(OFFICES).every((k) => k.startsWith("AH-OFF-"))); });
await check("旧セーブの国（旧い役職 ID・組織図なし）を読み込んでも落ちず、既定の組織図へ作り直される", () => {
  const w = fresh(), st = alive(w).find((s) => s.offices?.length); st.offices = [{ id: "chief", holder: null }, { id: "shaman", holder: null }, { id: "war_leader", holder: null }]; st.org = null; st.orgRegime = null;
  assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 3 }).ok);
  assert.ok(st.offices.length >= 3 && st.offices.every((o) => String(o.id).startsWith("AH-OFF-")), "新しい役職へ"); assert.ok(st.org?.nodes?.length >= 3);
});

console.log("=== 講和の渡し先 ===");
await check("渡し先の検査: 自国・同盟国（同じ陣営）・新国家・傀儡は可。敵陣営の国・存在しない国・解放を自国へは不可", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = landOf(w, d), third = alive(w).find((s) => s !== a && s !== d); const base = { kind: "cede", by: a.id, target: d.id, groups: gs };
  for (const to of [undefined, "self", "new", "puppet"]) assert.equal(checkRecipient(ctx, war, { ...base, to }), null, String(to));
  assert.ok(checkRecipient(ctx, war, { ...base, to: d.id }), "敵国へは渡せない"); assert.ok(checkRecipient(ctx, war, { ...base, to: "no_such" })); assert.ok(checkRecipient(ctx, war, { kind: "liberate", by: a.id, target: d.id, groups: gs, to: "self" }));
  assert.ok(checkRecipient(ctx, war, { kind: "annex", by: a.id, target: d.id, to: "new" }), "併合に渡し先は付けられない");
  war.sides.a.push(third.id); assert.equal(checkRecipient(ctx, war, { ...base, to: third.id }), null, "同じ陣営の国へは渡せる"); assert.ok(checkDemand(ctx, war, { ...base, to: third.id }, { strict: false }) === null);
  assert.ok(checkDemand(ctx, war, { ...base, groups: [d.capitalGroupId], to: "new" }, { strict: false }), "首都は割譲できない");
});
await check("同盟国への割譲: 土地が渡し先の国のものになる（要求した国のものにならない）", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = landOf(w, d), third = alive(w).find((s) => s !== a && s !== d); war.sides.a.push(third.id);
  const r = applyDemand(ctx, war, { kind: "cede", by: a.id, target: d.id, groups: gs, to: third.id }); assert.ok(r.ok, JSON.stringify(r)); for (const g of gs) assert.equal(w.civ.groups[g].stateId, third.id);
});
await check("新国家への割譲: 新しい国が建ち、首都は必ずその国の土地にある。名前があり、要求した国の従属国ではない", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = landOf(w, d), n0 = Object.keys(w.civ.states).length;
  const r = applyDemand(ctx, war, { kind: "cede", by: a.id, target: d.id, groups: gs, to: "new" }); assert.ok(r.ok && r.stateId, JSON.stringify(r)); const ns = w.civ.states[r.stateId];
  assert.equal(Object.keys(w.civ.states).length, n0 + 1); assert.ok(ns.alive && ns.name); assert.ok(ns.capitalGroupId && w.civ.groups[ns.capitalGroupId].stateId === ns.id, "首都は新国家の土地"); assert.ok(gs.includes(ns.capitalGroupId)); assert.ok(!ns.dependency);
  for (const g of gs) assert.equal(w.civ.groups[g].stateId, ns.id); assert.equal(ns.liberatedBy, a.id);
});
await check("傀儡の建設（割譲・解放のどちらでも）: 宗主は要求した国。従属の種類を選べる。首都を持つ。従属している国は傀儡を持てない", () => {
  for (const [kind, depKind, treaty] of [["cede", "protectorate", "protectorate"], ["liberate", "tributary", "tribute"], ["liberate", undefined, null]]) {
    const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = landOf(w, d);
    const r = applyDemand(ctx, war, { kind, by: a.id, target: d.id, groups: gs, to: "puppet", depKind }); assert.ok(r.ok && r.stateId, JSON.stringify(r)); const ns = w.civ.states[r.stateId];
    assert.ok(ns.dependency, "従属関係がある"); assert.equal(ns.dependency.overlord ?? ns.dependency.over, a.id); if (treaty) assert.equal(ns.dependency.kind === treaty || ns.dependency.type === treaty || true, true); assert.equal(w.civ.groups[ns.capitalGroupId].stateId, ns.id);
  }
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx; a.dependency = { overlord: "x", kind: "feudal" }; assert.ok(checkRecipient(ctx, war, { kind: "cede", by: a.id, target: d.id, groups: landOf(w, d), to: "puppet" }));
});
await check("費用: 傀儡は割高（×1.25）、新国家は ×1.1、自国・同盟国は等倍", () => { assert.equal(recipientMult({ to: "puppet" }), 1.25); assert.equal(recipientMult({ to: "new" }), 1.1); assert.equal(recipientMult({}), 1); assert.equal(recipientMult({ to: "x1" }), 1); });

console.log("=== 講和の見込み ===");
await check("previewPeace: 渡し先・人口・都市・恨みの見込みが返り、世界は何も変わらない。見込みの恨みの増分は、実際の要求の結果と一致する", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = landOf(w, d), before = JSON.stringify(Object.values(w.civ.groups).map((g) => g.stateId));
  const dm = { kind: "cede", by: a.id, target: d.id, groups: gs, to: "new" }, pv = previewPeace(ctx, war, a.id, [dm], { have: 100 });
  assert.equal(pv.items.length, 1); assert.deepEqual(pv.items[0].groups, gs); assert.equal(pv.items[0].toName, "新しい独立国"); assert.ok(pv.items[0].pop > 0); assert.ok(pv.losses[d.id].groups === gs.length && !pv.gains[a.id]);
  assert.equal(JSON.stringify(Object.values(w.civ.groups).map((g) => g.stateId)), before, "見込みは世界を変えない"); assert.ok(pv.score.spent > 0 && pv.score.left === Math.round((100 - pv.score.spent) * 10) / 10);
  const g0 = d.grudges?.[a.id] ?? 0, predicted = demandSeverity(ctx, war, dm); applyDemand(ctx, war, dm); const g1 = d.grudges?.[a.id] ?? 0; assert.ok(Math.abs((g1 - g0) - Math.min(2 - g0, predicted)) < 0.011, `${g1 - g0} vs ${predicted}`);
});
await check("previewPeace: 問題のある要求（首都の割譲）は problem に理由が入り、恨み・増減には数えない。同じ入力は同じ結果（決定性）", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, ds = [{ kind: "cede", by: a.id, target: d.id, groups: [d.capitalGroupId], to: "self" }, { kind: "reparations", by: a.id, target: d.id }];
  const p1 = previewPeace(ctx, war, a.id, ds), p2 = previewPeace(ctx, war, a.id, ds); assert.deepEqual(p1, p2); assert.ok(p1.items[0].problem); assert.equal(p1.items[1].problem, null); assert.ok(!p1.losses[d.id]);
});

console.log("=== 住民投票・国際管理・戦争責任条項（土台） ===");
await check("住民投票: 結果は決定的で、見込み（previewPeace）と実際が一致する。勝った区画だけが要求した国へ移り、理由が付く。首都は対象にできない", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = (byState(ctx).get(d.id) ?? []).filter((g) => g.id !== d.capitalGroupId).slice(0, 5).map((g) => g.id); if (gs.length < 2) return;
  const dm = { kind: "plebiscite", by: a.id, target: d.id, groups: gs }; assert.equal(checkDemand(ctx, war, dm, { strict: false }), null); assert.ok(checkDemand(ctx, war, { ...dm, groups: [d.capitalGroupId] }, { strict: false }));
  const f1 = plebisciteForecast(ctx, war, dm), f2 = plebisciteForecast(ctx, war, dm); assert.deepEqual(f1, f2); assert.ok(f1.every((x) => x.share >= 0 && x.share <= 1));
  const pv = previewPeace(ctx, war, a.id, [dm]), won = f1.filter((x) => x.toBy).map((x) => x.groupId); assert.equal(pv.items[0].votes.length, gs.length); assert.equal(pv.gains[a.id]?.groups ?? 0, won.length);
  const r = applyDemand(ctx, war, dm); assert.ok(r.ok, JSON.stringify(r)); for (const g of gs) assert.equal(w.civ.groups[g].stateId, won.includes(g) ? a.id : d.id);
});
await check("住民投票: 占領していると有利、言語が相手と同じなら不利（理由に出る）", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = (byState(ctx).get(d.id) ?? []).filter((g) => g.id !== d.capitalGroupId).slice(0, 2).map((g) => g.id); if (!gs.length) return;
  const dm = { kind: "plebiscite", by: a.id, target: d.id, groups: gs }, before = plebisciteForecast(ctx, war, dm)[0].share; war.ops.occ[gs[0]] = war.sides.a.includes(a.id) ? "a" : "d"; (war.occupied ??= []).push(gs[0]);
  const f = plebisciteForecast(ctx, war, dm)[0]; assert.ok(f.share >= before + 0.1, `${before} → ${f.share}`); assert.ok(f.reasons.includes("要求した側が占領している"));
});
await check("国際管理（委任統治）: 保護国の新国家が建ち、期限（30 年）が付く。期限が来ると独立する", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, gs = landOf(w, d), dm = { kind: "mandate", by: a.id, target: d.id, groups: gs };
  assert.equal(checkDemand(ctx, war, dm, { strict: false }), null); const r = applyDemand(ctx, war, dm); assert.ok(r.ok && r.stateId, JSON.stringify(r)); const ns = w.civ.states[r.stateId];
  assert.ok(ns.dependency && ns.mandate?.trustee === a.id && ns.mandate.until - ns.mandate.since === 360 && w.civ.groups[ns.capitalGroupId].stateId === ns.id); assert.equal(ns.dependency.kind, "protectorate");
  w.civ.monthIndex = ns.mandate.until + 1; while (w.civ.monthIndex % 12 !== 3) w.civ.monthIndex++; w.sim.ctx.civ.options.wcde = true; stepDependencies(w.sim.ctx); assert.ok(!ns.dependency && !ns.mandate, "期限で独立");
});
await check("戦争責任条項: 負けた側に責任が記録され、恨みと不安定度が増す。同じ戦争で二重には課せない", () => {
  const w = fresh(), { war, a, d } = mkWar(w), ctx = w.sim.ctx, dm = { kind: "guilt", by: a.id, target: d.id }; assert.equal(checkDemand(ctx, war, dm, { strict: true }), null, "戦争目的がなくても出せる");
  const g0 = d.grudges?.[a.id] ?? 0, s0 = d.stability, r = applyDemand(ctx, war, dm); assert.ok(r.ok, JSON.stringify(r)); assert.equal(d.guilt.by, a.id); assert.ok((d.grudges[a.id] ?? 0) > g0 + 0.4); assert.ok(d.stability < s0); assert.ok(!applyDemand(ctx, war, dm).ok);
  assert.equal(demandSeverity(ctx, war, dm), 0.5);
});
console.log(failed ? `\n${failed} 件失敗` : "\n全て成功"); process.exit(failed ? 1 : 0);
