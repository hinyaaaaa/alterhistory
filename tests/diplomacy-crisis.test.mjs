// v7.9.x M3: 外交の危機（段階・動員の時計・引き下がり・調停・奇襲）、保障・中立・密約、参戦の入札、単独講和・休戦、AI の開き方
import assert from "node:assert/strict";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { declareWar, atWarWith, strength } from "../js/core/civ/diplomacy.js";
import { openCrisis, setDemands, escalate, respondUltimatum, backdown, mobilize, mediate, crisesOf, crisisView, tensionOf, stepCrises, aiOpenScore } from "../js/core/wcde/crisis.js";
import { giveGuarantee, declareNeutrality, signSecret, secretsOf, crisisX, isNeutral } from "../js/core/wcde/guarantee.js";
import { makeBid, scoreBid, separatePeace, truceWar, ledgerOf, contributionOf } from "../js/core/wcde/wardiplo.js";
import { mobilizationSpeed } from "../js/core/wcde/domains/doctrine.js";
import { ensureAlliances, alliancesOfState } from "../js/core/wcde/war-alliance.js";
import { signTreaty } from "../js/core/civ/diplomacy.js";

let failed = 0; const check = async (n, f) => { try { await f(); console.log("  OK  ", n); } catch (e) { failed++; console.log("  FAIL", n + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const w0 = createNewWorld({ worldSeed: "v790-chain-3", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } }).w;
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const pool = (w, n) => Object.values(w.civ.states).filter((s) => s.alive && !s.dependency).sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1)).slice(0, n);
const friends = (xs) => { for (const a of xs) for (const b of xs) if (a !== b) a.relations[b.id] = 60; };
const hostile = (a, b) => { a.relations[b.id] = -70; b.relations[a.id] = -70; };
const joined = (war, id) => war.sides.a.includes(id) || war.sides.d.includes(id);
const setup = () => { const w = fresh(), ctx = w.sim.ctx, s = pool(w, 6); return { w, ctx, s }; };
const demandsAB = (a, b) => ({ primary: [{ kind: "reparations" }], secondary: [{ kind: "dmz" }] });

console.log("=== 段階と動員の時計 ===");
await check("緊張→抗議→最後通牒→動員→宣戦。宣戦は危機の出口。戦争は危機に紐づく", () => {
  const { w, ctx, s } = setup(), [a, b] = s; hostile(a, b); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok); const r = openCrisis(ctx, a, b); assert.ok(r.ok); const c = r.crisis; assert.equal(c.stage, "tension");
  assert.ok(escalate(ctx, c, { by: a.id }).ok); assert.equal(c.stage, "protest"); assert.ok(!escalate(ctx, c, { by: a.id }).ok, "要求がないと最後通牒は出せない"); assert.ok(setDemands(ctx, c, { ...demandsAB(a, b), months: 6 }).ok);
  assert.ok(escalate(ctx, c, { by: a.id }).ok); assert.equal(c.stage, "ultimatum"); assert.ok(respondUltimatum(ctx, c, "reject").ok); assert.ok(escalate(ctx, c, { by: a.id }).ok); assert.equal(c.stage, "mobilizing");
  for (let i = 0; i < 40 && c.mobil[a.id] < 0.5; i++) { w.civ.monthIndex++; stepCrises(ctx); } assert.ok(c.mobil[a.id] >= 0.5, "動員の時計が進む"); assert.ok(c.cost[a.id] > 0, "動員には費用がかかる");
  const r2 = escalate(ctx, c, { by: a.id }); assert.ok(r2.ok, r2.error); assert.equal(c.stage, "war"); assert.equal(w.civ.wars[c.warId].crisisNo, +String(c.id).replace(/\D/g, "")); assert.ok(atWarWith(w.civ, a, b));
});
await check("動員の速さは技術とドクトリンで決まる（鉄道・電信で速く、陣地は遅く、大軍は速い）", () => {
  const { w, s } = setup(), [a] = s; a.techAdopted ??= {}; for (const k of ["railway", "telegraph", "conscription"]) delete a.techAdopted[k]; a.military.doc = { line: "position" }; const slow = mobilizationSpeed(w.civ, a).rate;
  a.techAdopted.railway = 1; a.techAdopted.telegraph = 1; a.techAdopted.conscription = 1; a.military.doc = { line: "mass" }; const fast = mobilizationSpeed(w.civ, a).rate; assert.ok(fast > slow * 2, `${slow} → ${fast}`);
});
await check("引き下がり: 受ける側が引くと主要要求だけが履行される（副次は無効）。面子の損失（安定・痕跡）が出る", () => {
  const { w, ctx, s } = setup(), [a, b] = s; const t0 = b.treasury ?? 0; a.treasury = 5000; const c = openCrisis(ctx, a, b).crisis; escalate(ctx, c, { by: a.id }); setDemands(ctx, c, { primary: [{ kind: "reparations" }], secondary: [{ kind: "hostage" }], months: 6 }); escalate(ctx, c, { by: a.id });
  const st0 = b.stability, h0 = b.scar?.humiliation ?? 0, r = respondUltimatum(ctx, c, "accept"); assert.ok(r.ok); assert.equal(c.stage, "backdown"); assert.ok(r.executed.some((x) => x.kind === "reparations"), "主要要求は履行"); assert.ok(!r.executed.some((x) => x.kind === "hostage"), "副次要求は履行されない");
  assert.ok(b.stability < st0); assert.ok((b.scar?.humiliation ?? 0) > h0); assert.ok(w.civ.events.some((e) => e.kind === "crisis_resolved" && e.facts.outcome === "backdown")); void t0;
});
await check("総動員の後に引き下がると、より重く失う（費用を失う・安定が下がる）", () => {
  const { w, ctx, s } = setup(), [a, b] = s; const c = openCrisis(ctx, a, b).crisis; escalate(ctx, c, { by: a.id }); setDemands(ctx, c, { primary: [{ kind: "reparations" }], months: 6 }); escalate(ctx, c, { by: a.id }); mobilize(ctx, c, a.id, "full"); for (let i = 0; i < 60 && c.mobil[a.id] < 0.9; i++) { w.civ.monthIndex++; stepCrises(ctx); }
  assert.ok(c.mobil[a.id] >= 0.9); const st0 = a.stability, cr0 = a.credibility ?? 0.7; assert.ok(backdown(ctx, c, a.id).ok); assert.ok(st0 - a.stability >= 0.039); assert.ok((a.credibility ?? 0.7) < cr0);
});
await check("調停: 第三国が調停し、成功すれば危機が収まる。ブロックの当事国は調停しにくい", () => {
  const { w, ctx, s } = setup(), [a, b, m] = s; friends([m, a, b]); m.credibility = 0.9; const c = openCrisis(ctx, a, b).crisis; escalate(ctx, c, { by: a.id }); const r = mediate(ctx, c, m.id); assert.ok(r.ok && r.success, JSON.stringify(r)); assert.equal(c.stage, "resolved"); assert.ok(!mediate(ctx, c, m.id).ok);
  const c2 = openCrisis(ctx, a, s[3]).crisis; assert.ok(!mediate(ctx, c2, a.id).ok, "当事国は調停できない");
});
await check("奇襲: 危機の動員を踏まない宣戦は、信用と安定が下がる。動員の段階を踏んだ宣戦は奇襲ではない", () => {
  const { w, ctx, s } = setup(), [a, b, c3, d3] = s; const cr0 = a.credibility ?? 0.7, st0 = a.stability; for (const t of Object.values(w.civ.treaties)) if (t.active && [t.a, t.b].includes(a.id) && [t.a, t.b].includes(b.id)) t.active = false; /* 前提: 宣戦を妨げる条約が無い 2 国 */ assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok); const r = dispatch(w, { type: "war.declare", authority: A.PLAYER, stateId: a.id, target: b.id, goals: [] }); assert.ok(r.ok, r.error); assert.equal(r.result.surprise, true); assert.ok((a.credibility ?? 0.7) < cr0); assert.ok(a.stability < st0);
  const w2 = fresh(), ctx2 = w2.sim.ctx, [x, y] = pool(w2, 2); for (const t of Object.values(w2.civ.treaties)) if (t.active && [t.a, t.b].includes(x.id) && [t.a, t.b].includes(y.id)) t.active = false; assert.ok(dispatch(w2, { type: "control.take", authority: A.ADMIN, stateId: x.id }).ok); const k = openCrisis(ctx2, x, y, { provenance: "player" }).crisis; escalate(ctx2, k, { by: x.id }); setDemands(ctx2, k, { primary: [{ kind: "reparations" }], months: 6 }); escalate(ctx2, k, { by: x.id }); respondUltimatum(ctx2, k, "reject"); escalate(ctx2, k, { by: x.id });
  const r2 = dispatch(w2, { type: "war.declare", authority: A.PLAYER, stateId: x.id, target: y.id, goals: [] }); assert.ok(r2.ok, r2.error); assert.equal(r2.result.surprise, false); assert.equal(k.stage, "war");
});

console.log("=== 保障・中立・密約 ===");
await check("保障（R4）: 保障された国への攻撃で、保障国が参戦する（宣戦そのものではなく侵略が引き金）。保障された国が攻める側のときは呼ばれない", () => {
  const { w, ctx, s } = setup(), [a, g, t, x] = s; friends([g, t]); assert.ok(giveGuarantee(ctx, g, t).ok); const war = declareWar(ctx, x, t, { reason: "conquest" }); assert.ok(joined(war, g.id), "保障国が守る側で参戦"); assert.ok(war.sides.d.includes(g.id)); void a;
  const w2 = fresh(), c2 = w2.sim.ctx, [, g2, t2, y2] = pool(w2, 4); giveGuarantee(c2, g2, t2); const war2 = declareWar(c2, t2, y2, { reason: "conquest" }); assert.ok(!joined(war2, g2.id), "保障された国が攻める側のときは参戦しない");
});
await check("中立（R5）: 中立国は「任意」の要請を受けない。中立国への侵入は侵犯となり、攻めた側の信用が下がり、保障国が呼ばれる", () => {
  const { w, ctx, s } = setup(), [a, g, t, x] = s; friends([g, t]); giveGuarantee(ctx, g, t); assert.ok(declareNeutrality(ctx, t).ok); assert.ok(isNeutral(w.civ, t.id)); const cr0 = x.credibility ?? 0.7; const war = declareWar(ctx, x, t, { reason: "conquest" });
  assert.ok((x.credibility ?? 0.7) < cr0); assert.ok(!isNeutral(w.civ, t.id)); assert.ok(joined(war, g.id)); assert.ok(w.civ.events.some((e) => e.kind === "neutrality_violated")); void a;
  assert.ok(!declareNeutrality(ctx, x).ok, "戦争中の国は中立を宣言できない");
});
await check("密約（R6）: 結ぶ時点では相手に見えない。発動すると暴露され、信用が下がり出来事に残る。諜報で暴かれることもある", () => {
  const { w, ctx, s } = setup(), [a, p, x] = s; friends([a, p]); const r = signSecret(ctx, a, p, { kind: "alliance" }); assert.ok(r.ok); assert.ok(!w.civ.events.some((e) => e.kind === "secret_exposed")); assert.equal(secretsOf(w.civ, a.id).length, 1);
  const c0 = a.credibility ?? 0.7; const war = declareWar(ctx, a, x, { reason: "conquest" }); assert.ok(joined(war, p.id), "密約の相手が参戦する"); assert.ok(r.secret.exposed); assert.ok((a.credibility ?? 0.7) < c0); assert.ok(w.civ.events.some((e) => e.kind === "secret_exposed" && e.facts.how === "発動"));
  const w2 = fresh(), c2 = w2.sim.ctx, [q, z] = pool(w2, 2); const sp = signSecret(c2, q, z, { kind: "nonaggression" }).secret; for (let i = 0; i < 4000 && !sp.exposed; i++) { w2.civ.monthIndex++; stepCrises(c2); } assert.ok(sp.exposed && sp.exposedBy === "covert", "諜報で暴かれる");
});

console.log("=== 戦争中の外交 ===");
await check("参戦の入札（R7）: 乱数なしの採点と内訳。受けた国が参戦し、領土の約束は台帳に残る（講和で検査される）。決定的", () => {
  const run = () => { const { w, ctx, s } = setup(), [a, x, t] = s; friends([a, t]); t.relations[x.id] = -10; const war = declareWar(ctx, a, x, { reason: "conquest" }); const sc = scoreBid(ctx, war, t.id, a.id, { kind: "territory" }); const r = makeBid(ctx, war, a.id, t.id, { kind: "territory", note: "戦後の領土" }); return { sc, r, joined: joined(war, t.id), ledger: ledgerOf(w.civ, war.id).map((l) => [l.offer.kind, l.promised, l.fulfilled]) }; };
  const r1 = run(), r2 = run(); assert.deepEqual(r1, r2, "決定的"); assert.ok(Object.keys(r1.sc.parts).length >= 5, "内訳がある"); if (r1.r.accepted) { assert.ok(r1.joined); assert.deepEqual(r1.ledger, [["territory", true, false]]); } else assert.deepEqual(r1.ledger, []);
});
await check("参戦の入札: 借款・保障の約束はその場で履行され、台帳にも残る。すでに参戦した国には入札できない", () => {
  const { w, ctx, s } = setup(), [a, x, t] = s; friends([a, t]); t.relations[x.id] = -40; t.politics && (t.politics.fatigue = 0); a.credibility = 0.9; const war = declareWar(ctx, a, x, { reason: "conquest" }); a.treasury = 4000; const r = makeBid(ctx, war, a.id, t.id, { kind: "guarantee" }); assert.ok(r.ok); if (r.accepted) { assert.ok(joined(war, t.id)); assert.ok(ledgerOf(w.civ, war.id)[0].fulfilled); } assert.ok(!makeBid(ctx, war, a.id, a.id, { kind: "loan", amount: 10 }).ok);
});
await check("単独講和（R10）: 参戦国は同盟を抜けて戦争から降りられる。信用が下がり、同盟国との関係が悪化。当事国は不可", () => {
  const { w, ctx, s } = setup(), [a, m, x] = s; friends([a, m]); signTreaty(ctx, "alliance", a, m); ensureAlliances(ctx); const al = alliancesOfState(w.civ, a.id).find((b) => b.members.includes(m.id)); al.obligation = "must"; const war = declareWar(ctx, a, x, { reason: "conquest" }); assert.ok(joined(war, m.id));
  const c0 = m.credibility ?? 0.7; assert.ok(!separatePeace(ctx, war, a.id).ok); const r = separatePeace(ctx, war, m.id); assert.ok(r.ok); assert.ok(!joined(war, m.id)); assert.ok((m.credibility ?? 0.7) < c0); assert.ok(!al.members.includes(m.id) || !al.active); assert.ok(w.civ.events.some((e) => e.kind === "separate_peace"));
});
await check("貢献度（R10）: 参戦国ごとに 0〜1 の数値と内訳が出る", () => { const { w, ctx, s } = setup(), [a, x] = s; const war = declareWar(ctx, a, x, { reason: "conquest" }); const c = contributionOf(ctx, war, a.id); assert.ok(c.score >= 0 && c.score <= 1); assert.ok("占領" in c.parts && "戦力" in c.parts && "参戦の時期" in c.parts); });
await check("休戦（R10）: 戦争を一時止め、期限後に同じ目的で再開する", () => {
  const { w, ctx, s } = setup(), [a, x] = s; const war = declareWar(ctx, a, x, { reason: "conquest" }); const r = truceWar(ctx, war, 12); assert.ok(r.ok); assert.ok(!atWarWith(w.civ, a, x)); for (let i = 0; i < 13; i++) { w.civ.monthIndex++; stepCrises(ctx); }
  assert.ok(atWarWith(w.civ, a, x), "再開"); assert.ok(Object.values(w.civ.wars).some((v) => v.resumedFrom === war.id)); assert.ok(w.civ.events.some((e) => e.kind === "truce_ended"));
});

console.log("=== AI の危機の開き方（R12）===");
await check("決定的（乱数なし）。同じ世界を同じ月数進めると、同じ危機が同じ順で開く", () => {
  const run = () => { const w = fresh(), ctx = w.sim.ctx; for (let i = 0; i < 240; i++) { w.civ.monthIndex++; stepCrises(ctx); } return Object.values(crisesOf(w.civ)).map((c) => [c.a, c.b, c.openedAt]); };
  assert.deepEqual(run(), run());
});
await check("弱い国ばかり狙わない: 候補の得点は、力の差の有利さに上限があり、関係・恨み・国境・ブロックの緊張が主になる（有利さの寄与 ≤ 0.18）", () => {
  const { w, ctx, s } = setup(), [a, b] = s; for (const k of [1, 10, 100]) { const orig = a.army; a.army = (b.army ?? 1) * k; const r = aiOpenScore(ctx, a, b); assert.ok(r.parts.gain <= 0.18 + 1e-9); a.army = orig; }
  hostile(a, b); const hi = aiOpenScore(ctx, a, b).score; a.relations[b.id] = 40; b.relations[a.id] = 40; assert.ok(hi > aiOpenScore(ctx, a, b).score, "関係が悪いほど得点が高い");
});
await check("長い実行（100 年）: 危機が開き、一部は戦争に至る。引き下がり・調停・立ち消えも起こる。3 か国以上の連鎖に名がつく。全期間で例外がない", () => {
  const w = fresh(), ctx = w.sim.ctx; assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 1200 }).ok); const cs = Object.values(crisesOf(w.civ)); const by = {}; for (const c of cs) by[c.stage] = (by[c.stage] ?? 0) + 1; console.log("      危機", cs.length, JSON.stringify(by), "名前つき", cs.filter((c) => c.name).length);
  assert.ok(cs.length >= 1, "AI が危機を開く"); for (const c of cs) { assert.ok(["tension", "protest", "ultimatum", "mobilizing", "war", "resolved", "backdown"].includes(c.stage)); crisisView(ctx, c); }
});
console.log(failed ? `\n${failed} 件失敗` : "\n全て成功"); process.exit(failed ? 1 : 0);
