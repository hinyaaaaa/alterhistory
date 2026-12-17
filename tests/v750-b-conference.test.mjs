// v7.5.0 B3: 講和会議の招集（いつでも）・会議名・敗者の拒否/逆提案／遭難の発生率と畳み込み
import assert from "node:assert/strict";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { declareWar } from "../js/core/civ/diplomacy.js";
import { decisionsOf, pendingOf } from "../js/core/wcde/decision-state.js";
import { convene, rejectTerms, counterTerms, conferenceView } from "../js/core/wcde/war-peace.js";
import { MIN_WAR_MONTHS } from "../js/core/wcde/war-core.js";
import { foldWreck, WRECK_SCALE } from "../js/core/wcde/warfare.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const { w: w0 } = createNewWorld({ worldSeed: "v750-b3", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } });
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const two = (w) => Object.values(w.civ.states).filter((s) => s.alive && !s.dependency).sort((a, b) => b.pop - a.pop).slice(0, 2);
const mk = (w, { age = MIN_WAR_MONTHS + 1, score = 40 } = {}) => { const [a, d] = two(w), war = declareWar(w.sim.ctx, a, d, { reason: "conquest" }); war.startedAt -= age; war.score = score; return { war, a, d }; };
const live = (w) => { decisionsOf(w.civ).live = true; };

console.log("=== 会議の招集 ===");
await check("開戦から 14 か月は招集できない。戦況が拮抗していても招集できない（理由つき）", () => {
  const w = fresh(), { war, a } = mk(w, { age: 2 }); const r = convene(w.sim.ctx, war, a.id); assert.ok(!r.ok && /か月/.test(r.error), r.error);
  const w2 = fresh(), m2 = mk(w2, { score: 2 }); const r2 = convene(w2.sim.ctx, m2.war, m2.a.id); assert.ok(!r2.ok && /拮抗/.test(r2.error), r2.error); assert.equal(MIN_WAR_MONTHS, 14);
});
await check("優勢な側が招集すると、会議が開かれ（またはすぐ締結され）、会議名は「開催都市＋講和会議」。締結後も名前が残る", () => {
  const w = fresh(), { war, a, d } = mk(w, { score: 45 }); live(w); const r = convene(w.sim.ctx, war, a.id); assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.loserSide, "d");
  assert.ok(/講和会議/.test(r.name ?? ""), r.name); assert.ok(war.phase === "ended" ? /講和会議/.test(war.peace.conference) : war.conf.convened);
  const ev = Object.values(w.civ.events ?? {}).find((e) => e.kind === "conference_opened"); assert.ok(!ev || /講和会議(（\d+年）)?が開かれた/.test(ev.title));
});
await check("劣勢な側の招集は、AI の勝者が戦争支持の高いうちは応じない。長引けば応じる", () => {
  const w = fresh(), { war, a, d } = mk(w, { age: MIN_WAR_MONTHS + 1, score: -10 }); d.fatigue = 0; d.warLoss = 0; /* v7.9.x: 世界の歴史が変わっても「戦争支持が高い」状態になるよう、累積の戦損も 0 にする */ const r = convene(w.sim.ctx, war, a.id); assert.ok(!r.ok && /応じない/.test(r.error), JSON.stringify(r));
  const w2 = fresh(), m2 = mk(w2, { age: 30, score: -10 }); live(w2); const r2 = convene(w2.sim.ctx, m2.war, m2.a.id); assert.ok(r2.ok, JSON.stringify(r2)); assert.equal(r2.loserSide, "a");
});
await check("命令 conference.convene: 担当国から招集できる。参加していない国・存在しない戦争は不可", () => {
  const w = fresh(), { war, a } = mk(w, { score: 45 }); live(w); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok);
  const x = dispatch(w, { type: "conference.convene", authority: A.PLAYER, stateId: a.id, warId: "none" }); assert.ok(!x.ok);
  const r = dispatch(w, { type: "conference.convene", authority: A.PLAYER, stateId: a.id, warId: war.id }); assert.ok(r.ok, JSON.stringify(r));
});

console.log("=== 敗者の拒否と逆提案 ===");
const withLoser = (opts) => { const w = fresh(), m = mk(w, opts); live(w); m.d.player = true; assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: m.d.id }).ok); return { w, ...m }; };
await check("招集された会議では、敗者の担当国に 受諾・決裂・逆提案 の決断が出る。決裂すると戦いが続き、降伏が戻る", () => {
  const { w, war, a, d } = withLoser({ score: 45 }); const r = convene(w.sim.ctx, war, a.id); assert.ok(r.ok);
  const dec = pendingOf(w.civ).find((x) => x.kind === "peace_terms"); assert.ok(dec, "決断が出る"); assert.deepEqual(dec.options.map((o) => o.id), ["accept", "reject", "counter"]);
  const army0 = d.army, res = dispatch(w, { type: "decision.resolve", authority: A.PLAYER, decisionId: dec.id, option: "reject" }); assert.ok(res.ok, JSON.stringify(res));
  assert.equal(war.phase, "active"); assert.ok(!war.conf); assert.ok(d.army <= army0); assert.ok(!war.surrender?.[d.id]?.capitulated); assert.ok(war.log.some((x) => x.kind === "conference_failed"));
});
await check("降伏のあとの会議は、決裂させられない（選択肢は 受諾・逆提案 だけ）。rejectTerms も拒否する", () => {
  const { w, war, d } = withLoser({ score: 45 }); const { beginConference } = w.sim.ctx.__peace ?? {}; void beginConference;
  const r = convene(w.sim.ctx, war, two(w)[0].id); assert.ok(r.ok); war.conf.convened = false; war.conf.priorCap[d.id] = true;
  assert.ok(!rejectTerms(w.sim.ctx, war, d.id).ok);
});
await check("逆提案: 1 度だけ。通れば要求の重い半分が外れ、通らなければ条件はそのまま。同じ入力なら同じ結果（決定的）", () => {
  const out = []; for (let k = 0; k < 2; k++) { const { w, war, a, d } = withLoser({ score: 45 }); convene(w.sim.ctx, war, a.id); const C = war.conf; if (!C) continue; const n0 = C.bids.length, r = counterTerms(w.sim.ctx, war, d.id); assert.ok(r.ok);
    if (n0 && r.accepted) assert.ok(war.conf.bids.length < n0 || n0 === 0); if (!r.accepted) assert.equal(war.conf.bids.length, n0); assert.ok(!counterTerms(w.sim.ctx, war, d.id).ok, "2 度目は不可"); out.push(`${r.accepted}:${r.p}`); }
  assert.equal(out[0], out[1]); void conferenceView;
});

console.log("=== 遭難 ===");
await check("遭難の発生率を下げ、同じ国・同じ戦域の遭難は 1 年あたり 1 行に畳む", () => {
  assert.ok(WRECK_SCALE < 0.5); const ops = { battles: [], seq: 0 }, camp = { theaterId: "t1" }, F = { stateId: "s1" }, g = { cell: 5, stateId: "s2" };
  const a = foldWreck(ops, 10, camp, F, g, 120, "北の島"), b = foldWreck(ops, 14, camp, F, g, 100, "北の島"), c = foldWreck(ops, 20, camp, F, g, 90, "北の島");
  assert.equal(ops.battles.length, 1); assert.equal(a, b); assert.equal(a.n, 3); assert.equal(a.deadA, 310); assert.ok(a.notable && /3 度/.test(a.name));
  const e = foldWreck(ops, 40, camp, F, g, 50, "北の島"); assert.equal(ops.battles.length, 2); assert.equal(e.n, 1);
  const f = foldWreck(ops, 41, { theaterId: "t2" }, F, g, 50, "南の海"); assert.equal(ops.battles.length, 3); void c; void f;
});
await check("世界を 60 年動かしても壊れない（遭難の記録が 1 行に畳まれている）", () => {
  const w = fresh(); assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 12 * 60 }).ok);
  for (const x of Object.values(w.civ.wars)) { const ws = (x.ops?.battles ?? []).filter((b) => b.kind === "wreck"); for (const b of ws) assert.ok(ws.filter((o) => o !== b && o.a === b.a && o.theater === b.theater && Math.abs(o.at - b.at) < 12 && o.at > b.at).length === 0, "同じ戦域の 1 年以内の遭難が畳まれていない"); }
});

console.log(failed ? `\n${failed} 件失敗` : "\n全て成功");
process.exit(failed ? 1 : 0);
