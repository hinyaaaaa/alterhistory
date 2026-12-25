// v7.9.x M3-3: 参戦の連鎖（R2）・「必ず」は 100%（R1）・板挟みの決定的な解決（R3）
import assert from "node:assert/strict";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { declareWar, signTreaty } from "../js/core/civ/diplomacy.js";
import { pendingOf, decisionsOf } from "../js/core/wcde/decision-state.js";
import { ensureAlliances, alliancesOfState, listAlliances, chainOf, CHAIN_MAX_DEPTH, resolveDilemma } from "../js/core/wcde/war-alliance.js";
import { createPact } from "../js/core/wcde/pacts.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const R = createNewWorld({ worldSeed: "v790-chain-3", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } }); const w0 = R.w;
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const pool = (w, n) => Object.values(w.civ.states).filter((s) => s.alive && !s.dependency).sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1)).slice(0, n);
const friends = (xs) => { for (const a of xs) for (const b of xs) if (a !== b) a.relations[b.id] = 60; };
const mustPair = (ctx, w, x, y) => { signTreaty(ctx, "alliance", x, y); ensureAlliances(ctx); const al = alliancesOfState(w.civ, x.id).find((b) => b.members.includes(y.id) && b.members.length === 2); al.obligation = "must"; al.leaderId = x.id; return al; };
const joined = (war, id) => war.sides.a.includes(id) || war.sides.d.includes(id);
const m_count = (war, ...ids) => ids.filter((i) => war.sides.a.includes(i) || war.sides.d.includes(i)).length;
const countPoolReady = pool(fresh(), 9).length;

console.log("=== 連鎖（R2）===");
await check(`世界に十分な国がある（${countPoolReady} か国）`, () => assert.ok(countPoolReady >= 8, "試験の前提: 8 か国以上"));
await check("A の宣戦 → B 参戦 → B の「必ず」同盟国 C も参戦する。連鎖の深さと経路が戦争に残り、因果が出来事に残る", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c, , x] = pool(w, 5); friends([a, b, c, x]); mustPair(ctx, w, a, b); mustPair(ctx, w, b, c);
  const war = declareWar(ctx, a, x, { reason: "conquest" }); assert.ok(joined(war, b.id), "B は参戦する"); assert.ok(joined(war, c.id), "B の同盟国 C が連鎖で参戦する");
  const ch = chainOf(war); assert.equal(ch.depth[b.id], 1); assert.equal(ch.depth[c.id], 2); assert.equal(ch.path[c.id], b.id);
  const ev = w.civ.events.find((e) => e.kind === "ally_joined" && e.participants.some((p) => p.entityId === c.id)); assert.ok(ev && ev.facts.chainDepth === 2 && ev.facts.via === b.id);
});
await check(`深さの上限（${CHAIN_MAX_DEPTH}）: 一列の「必ず」同盟は、上限の手前までで止まる`, () => {
  const w = fresh(), ctx = w.sim.ctx, s = pool(w, 8), x = s[7], line = s.slice(0, 7); friends(s); for (let i = 0; i < 6; i++) mustPair(ctx, w, line[i], line[i + 1]);
  const war = declareWar(ctx, line[0], x, { reason: "conquest" }); const n = line.slice(1).filter((m) => joined(war, m.id)).length; assert.equal(n, CHAIN_MAX_DEPTH, "宣戦国の同盟＝深さ 1 から上限まで"); assert.ok(!joined(war, line[CHAIN_MAX_DEPTH + 1].id), "上限の先は呼ばれない");
});
await check("同じ国は 1 戦争に 1 回しか呼ばれない（輪になった同盟でも無限に呼ばない）。参戦済みの国は二重に入らない", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c, , x] = pool(w, 5); friends([a, b, c, x]); mustPair(ctx, w, a, b); mustPair(ctx, w, b, c); mustPair(ctx, w, c, a);
  const war = declareWar(ctx, a, x, { reason: "conquest" }); for (const m of [b, c]) assert.equal(war.sides.a.filter((i) => i === m.id).length, 1); assert.equal(m_count(war, b.id, c.id), 2);
});

console.log("=== 「必ず」は 100%（R1）===");
await check("盟約（3 か国以上・必ず）の加盟国は、AI なら全員が参戦する。攻める側の戦争でも、守る側の戦争でも", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, c, d, x] = pool(w, 5); friends([a, b, c, d, x]); const p = createPact(ctx, { purpose: "military", leaderId: a.id, memberIds: [b.id, c.id, d.id] }); assert.ok(p); ensureAlliances(ctx); const al = alliancesOfState(w.civ, a.id)[0]; al.obligation = "must";
  const war = declareWar(ctx, a, x, { reason: "conquest" }); for (const m of [b, c, d]) assert.ok(joined(war, m.id), `${m.id} が参戦する`);
  const w2 = fresh(), c2 = w2.sim.ctx, [a2, b2, c2s, d2, x2] = pool(w2, 5); friends([a2, b2, c2s, d2, x2]); createPact(c2, { purpose: "military", leaderId: a2.id, memberIds: [b2.id, c2s.id, d2.id] }); ensureAlliances(c2); alliancesOfState(w2.civ, a2.id)[0].obligation = "must";
  const war2 = declareWar(c2, x2, a2, { reason: "conquest" }); for (const m of [b2, c2s, d2]) assert.ok(joined(war2, m.id), `${m.id} が守る側で参戦する`);
});
await check("担当国には「必ず」を断る選択肢がない。離脱を選ぶと、同盟を抜けて信用が大きく下がり、違約が出来事に残る", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, b, , , x] = pool(w, 5); friends([a, b, x]); const al = mustPair(ctx, w, a, b); assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: b.id }).ok); decisionsOf(w.civ).live = true;
  const c0 = b.credibility ?? 0.7, war = declareWar(ctx, a, x, { reason: "conquest" }); const dec = pendingOf(w.civ).find((d) => d.kind === "ally_call"); assert.ok(dec); assert.ok(!dec.options.some((o) => o.id === "refuse" || o.id === "mediate"));
  const r = dispatch(w, { type: "alliance.respondCall", authority: A.PLAYER, warId: war.id, choice: "leave" }); assert.ok(r.ok, r.error); assert.ok(!joined(war, b.id)); assert.ok(!al.members.includes(b.id)); assert.ok((b.credibility ?? 0.7) <= c0 - 0.14);
  assert.ok(w.civ.events.some((e) => e.kind === "treaty_breach" && e.participants.some((p) => p.entityId === b.id)));
});

console.log("=== 板挟み（R3）===");
await check("解決順序: 盟主の同盟 → 古い同盟 → 必ず → 守る側。同点は同盟 id。入れ替えても同じ結論になる（決定的）", () => {
  const civ = {}, m = "s1", mk = (id, o) => ({ id, name: id, leaderId: "other", formedAt: 10, obligation: "optional", memberObl: {}, ...o });
  assert.equal(resolveDilemma(civ, m, mk("h", { leaderId: m }), mk("f"), "a").winner, "host", "盟主の同盟");
  assert.equal(resolveDilemma(civ, m, mk("h"), mk("f", { leaderId: m }), "a").winner, "foe");
  assert.equal(resolveDilemma(civ, m, mk("h", { formedAt: 5 }), mk("f"), "a").winner, "host", "古い同盟");
  assert.equal(resolveDilemma(civ, m, mk("h"), mk("f", { obligation: "must" }), "a").winner, "foe", "必ずが任意より優先");
  assert.equal(resolveDilemma(civ, m, mk("h"), mk("f"), "d").winner, "host", "host が守る側");
  assert.equal(resolveDilemma(civ, m, mk("h"), mk("f"), "a").winner, "foe", "foe が守る側");
  assert.deepEqual(resolveDilemma(civ, m, mk("h", { formedAt: 5 }), mk("f"), "a"), resolveDilemma(civ, m, mk("h", { formedAt: 5 }), mk("f"), "a"));
});
await check("板挟みの国は黙って無視されない。盟主を務める相手側の同盟を取り、host 側の義務を破って違約の出来事に理由を残す。同じ世界で 2 回流すと同じ結果", () => {
  const run = () => { const w = fresh(), ctx = w.sim.ctx, [a, m, , , x] = pool(w, 5); friends([a, m, x]); const a1 = mustPair(ctx, w, a, m); const a2 = mustPair(ctx, w, m, x); a2.leaderId = m.id; a1.leaderId = a.id; a2.formedAt = a1.formedAt;
    const war = declareWar(ctx, a, x, { reason: "conquest" }); return { joinedM: joined(war, m.id), br: w.civ.events.filter((e) => e.kind === "treaty_breach").map((e) => [e.title, e.why]), breaches: chainOf(war).breaches.length }; };
  const r1 = run(), r2 = run(); assert.deepEqual(r1, r2, "決定的"); assert.equal(r1.joinedM, false, "盟主を務める同盟（相手側）を取る"); assert.equal(r1.breaches, 1); assert.equal(r1.br.length, 1); assert.match(r1.br[0][1], /盟主/);
});
await check("板挟みでも host 側の義務が勝つなら参戦し、相手側の同盟を違約として抜ける", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, m, , , x] = pool(w, 5); friends([a, m, x]); const a1 = mustPair(ctx, w, a, m), a2 = mustPair(ctx, w, x, m); a1.leaderId = m.id; a2.leaderId = x.id; a1.formedAt = 1; a2.formedAt = 50;
  const war = declareWar(ctx, a, x, { reason: "conquest" }); assert.ok(joined(war, m.id), "古く、盟主を務める host 側を取る"); assert.ok(!a2.active || !a2.members.includes(m.id)); assert.equal(chainOf(war).breaches.length, 1);
});
void listAlliances;
console.log(failed ? `\n${failed} 件失敗` : "\n全て成功"); process.exit(failed ? 1 : 0);
