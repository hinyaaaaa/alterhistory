// v7.5.0 B2: 宗教同盟 → 軍事同盟／同盟名の整形・変更・結成前の案／他国への参戦要求（戦争目標の分け前）
import assert from "node:assert/strict";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { declareWar } from "../js/core/civ/diplomacy.js";
import { pendingOf, decisionsOf } from "../js/core/wcde/decision-state.js";
import { ALLIANCE_KINDS, alliancesOf, createAlliance, allianceAccepts, cleanAllianceName, renameAlliance, aiAcceptsCall, callToArms, CALL_GOALS } from "../js/core/wcde/war-alliance.js";
import { PACT_PURPOSES } from "../js/core/wcde/pacts.js";
import { demandAllowed } from "../js/core/wcde/war-core.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const { w: w0 } = createNewWorld({ worldSeed: "v750-b2", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } });
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const five = (w) => Object.values(w.civ.states).filter((s) => s.alive && !s.dependency).sort((a, b) => b.pop - a.pop).slice(0, 6);
const rel = (xs, v) => { for (const a of xs) for (const b of xs) if (a !== b) a.relations[b.id] = v; };
const live = (w) => { decisionsOf(w.civ).live = true; };

console.log("=== 軍事同盟 ===");
await check("宗教同盟は無くなり、軍事同盟になる（同盟・盟約の両方）。既定の義務は「必ず」", () => {
  assert.ok(!ALLIANCE_KINDS.religion && ALLIANCE_KINDS.military); assert.ok(!PACT_PURPOSES.religion && PACT_PURPOSES.military);
  const w = fresh(), ctx = w.sim.ctx, [a, b, c] = five(w); rel([a, b, c], 60);
  const r3 = createAlliance(ctx, { kind: "military", leaderId: a.id, memberIds: [b.id, c.id] }); assert.ok(r3.ok, JSON.stringify(r3)); assert.equal(r3.alliance.obligation, "must"); assert.ok(r3.alliance.name.length >= 2);
  const w2 = fresh(), [a2, b2] = five(w2); rel([a2, b2], 60); const r2 = createAlliance(w2.sim.ctx, { kind: "military", leaderId: a2.id, memberIds: [b2.id] }); assert.ok(r2.ok, "軍事同盟は 2 か国でも結べる");
});
await check("軍事同盟の加盟は、関係が 20 以上で、盟主の信用が足りるときだけ", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c, d] = five(w); rel([a, b, c, d], 60); for (const s of [a, b, c, d]) s.warIds = []; /* 前提: どの国も交戦していない */ const al = createAlliance(ctx, { kind: "military", leaderId: a.id, memberIds: [b.id, c.id] }).alliance;
  d.relations[a.id] = 10; assert.equal(allianceAccepts(ctx, d, al).ok, false); d.relations[a.id] = 50; assert.equal(allianceAccepts(ctx, d, al).ok, true);
});
await check("盟主の戦争には、攻めるときも守るときも、軍事同盟の加盟国が参戦する", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c, d] = five(w); rel([a, b, c, d], 60); createAlliance(ctx, { kind: "military", leaderId: a.id, memberIds: [b.id, c.id] });
  const war = declareWar(ctx, a, d, { reason: "conquest" }); assert.ok(war.sides.a.includes(b.id) && war.sides.a.includes(c.id), "攻める戦争にも参戦する");
});

console.log("=== 同盟の名前 ===");
await check("名前の整形: 制御文字・不可視文字を除き、24 文字で切る。漢字・かな・ローマ字・キリル文字は受け付ける。空は不可", () => {
  assert.equal(cleanAllianceName(" 東方\u0000連合\u200b "), "東方連合"); assert.equal(cleanAllianceName("A  B"), "A B"); assert.equal(cleanAllianceName("Новый союз"), "Новый союз");
  assert.equal([...cleanAllianceName("あ".repeat(40))].length, 24); assert.equal(cleanAllianceName("\u0000\u200b "), null); assert.equal(cleanAllianceName(null), null);
});
await check("alliance.rename: 盟主だけが変えられる。盟約の名前にも反映され、履歴に残る。結成前の名前の案が出る", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c] = five(w); rel([a, b, c], 60); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok);
  const sug = dispatch(w, { type: "alliance.suggestName", authority: A.PLAYER, stateId: a.id, kind: "military", members: [b.id, c.id] }); assert.ok(sug.ok && (sug.result?.name ?? sug.name)?.length >= 2, JSON.stringify(sug));
  const cr = dispatch(w, { type: "alliance.create", authority: A.PLAYER, stateId: a.id, kind: "military", members: [b.id, c.id], name: "  大和の盟  " }); assert.ok(cr.ok, JSON.stringify(cr)); const id = (cr.result ?? cr).allianceId, al = alliancesOf(w.civ).items[id];
  const r = dispatch(w, { type: "alliance.rename", authority: A.PLAYER, stateId: a.id, allianceId: id, name: "北辰同盟" }); assert.ok(r.ok, JSON.stringify(r)); assert.equal(al.name, "北辰同盟"); assert.ok(al.history.some((h) => h.type === "renamed"));
  if (al.legacy.pactId) assert.equal(ctx.civ.wcde.pacts.items[al.legacy.pactId].name, "北辰同盟");
  assert.ok(!dispatch(w, { type: "alliance.rename", authority: A.PLAYER, stateId: a.id, allianceId: id, name: "\u0000" }).ok);
  assert.ok(!renameAlliance(ctx, al, "").ok);
});

console.log("=== 参戦要求（分け前） ===");
await check("AI の受諾は、関係・相手の脅威・分け前で決まる（決定的）。関係が良いほど、分け前が大きいほど受けやすい", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c, d] = five(w); rel([a, b, c, d], 0); const war = declareWar(ctx, a, d, { reason: "conquest" });
  const s = (r, g) => { c.relations[a.id] = r; return aiAcceptsCall(ctx, war, a, c, d, g).score; };
  assert.ok(s(80, "territory") > s(-80, "territory")); assert.ok(s(0, "subjugate") > s(0, "reparations")); assert.equal(s(10, "territory"), s(10, "territory"));
  c.relations[d.id] = 90; assert.equal(aiAcceptsCall(ctx, war, a, c, d, "territory").ok, false, "相手と親しい国は受けない");
});
await check("war.callToArms: 受けると参戦し、見返りの戦争目標が付いて、講和で要求できる。断ると関係と信頼が下がる。同じ国へは 1 度だけ", () => {
  let joined = null, declined = null;
  for (let k = 0; k < 6 && !(joined && declined); k++) {
    const w = fresh(), ctx = w.sim.ctx, xs = five(w), [a, , , d] = xs, others = xs.filter((x) => x !== a && x !== d); rel(xs, 30); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok);
    const war = declareWar(ctx, a, d, { reason: "conquest" }), c = others.find((x) => !war.sides.a.includes(x.id) && !war.sides.d.includes(x.id)); if (!c) continue;
    c.relations[a.id] = k % 2 ? 95 : -95; c.relations[d.id] = k % 2 ? -20 : 40; const before = c.relations[a.id], cr0 = c.credibility ?? 0.7;
    const r = dispatch(w, { type: "war.callToArms", authority: A.PLAYER, stateId: a.id, warId: war.id, target: c.id, goal: "territory" }); assert.ok(r.ok, JSON.stringify(r)); const st = (r.result ?? r).state;
    if (st === "joined") { joined ??= 1; assert.ok(war.sides.a.includes(c.id)); assert.ok(war.goals.some((g) => g.by === c.id && g.kind === "territory" && g.target === d.id && g.via === "call")); assert.ok(demandAllowed(war, c.id, "cede", d.id), "見返りの分け前を講和で要求できる"); }
    if (st === "declined") { declined ??= 1; assert.ok(!war.sides.a.includes(c.id)); assert.ok(c.relations[a.id] < before); assert.ok((c.credibility ?? 0.7) <= cr0); }
    assert.ok(!dispatch(w, { type: "war.callToArms", authority: A.PLAYER, stateId: a.id, warId: war.id, target: c.id }).ok, "同じ国へ 2 度は要求できない");
  }
  assert.ok(joined && declined, `受諾 ${!!joined} / 拒否 ${!!declined}`);
});
await check("要求できない場合: 戦争に出ていない国・敵の盟主・すでに参戦した国・見返りの種類が不正", () => {
  const w = fresh(), ctx = w.sim.ctx, xs = five(w), [a, b, , d, e] = xs; rel(xs, 30); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok);
  const war = declareWar(ctx, a, d, { reason: "conquest" }), call = (o) => dispatch(w, { type: "war.callToArms", authority: A.PLAYER, stateId: a.id, warId: war.id, ...o });
  assert.ok(!call({ target: d.id }).ok); assert.ok(!call({ target: a.id }).ok); assert.ok(!call({ target: e.id, goal: "annex" }).ok); assert.ok(!dispatch(w, { type: "war.callToArms", authority: A.PLAYER, stateId: a.id, warId: "none", target: b.id }).ok);
  assert.deepEqual(Object.keys(CALL_GOALS).sort(), ["reparations", "subjugate", "territory"]);
});
await check("担当国が要求を受けると決断（war_call）が出る。応じると参戦し、断ると関係が下がる", () => {
  for (const choice of ["join", "refuse"]) {
    const w = fresh(), ctx = w.sim.ctx, xs = five(w), [a, b, , d] = xs; rel(xs, 30); live(w); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: b.id }).ok);
    const war = declareWar(ctx, a, d, { reason: "conquest" }); if (war.sides.a.includes(b.id) || war.sides.d.includes(b.id)) continue;
    const r = callToArms(ctx, { warId: war.id, callerId: a.id, targetId: b.id, goal: "territory" }); assert.equal(r.state, "pending");
    const dec = pendingOf(w.civ).find((x) => x.kind === "war_call"); assert.ok(dec, "決断が出る"); assert.deepEqual(dec.options.map((o) => o.id), ["join", "refuse"]); const rel0 = b.relations[a.id];
    const res = dispatch(w, { type: "decision.resolve", authority: A.PLAYER, decisionId: dec.id, option: choice }); assert.ok(res.ok, JSON.stringify(res));
    if (choice === "join") assert.ok(war.sides.a.includes(b.id)); else { assert.ok(!war.sides.a.includes(b.id)); assert.ok(b.relations[a.id] < rel0); }
  }
});
await check("開戦時、AI の国が友好的な国へ要求することがある（約 3 割・決定的）。世界を 80 年動かしても壊れない", () => {
  const run = () => { const w = fresh(), ctx = w.sim.ctx, xs = five(w), out = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { if (i === j) continue; const a = xs[i], d = xs[j]; if (!a.alive || !d.alive || a.dependency || d.dependency) continue; for (const x of xs) if (x !== a && x !== d) { a.relations[x.id] = 60; x.relations[d.id] = 0; } let war = null; try { war = declareWar(ctx, a, d, { reason: "conquest" }); } catch { /* すでに交戦中など */ } if (!war) continue; assert.equal(war.calls, undefined, "宣戦の直後は、目的などの入れ物を変えない"); out.push(war); } dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 2 }); return out.map((x) => (x.calls ? Object.keys(x.calls).join(",") : "-")).join("|"); }; // 戦争 ID ごとに抽選が変わるので、1 つの世界で続けて開戦し、翌月以降に数える
  const r1 = run(), r2 = run(); assert.equal(r1, r2, "決定的"); const n = r1.split("|").filter((x) => x !== "-").length; assert.ok(n >= 2 && n <= r1.split("|").length * 0.6, `要求のあった開戦 ${n}/${r1.split("|").length}`);
  const w = fresh(); assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 12 * 80 }).ok);
});

console.log(failed ? `\n${failed} 件失敗` : "\n全て成功");
process.exit(failed ? 1 : 0);
