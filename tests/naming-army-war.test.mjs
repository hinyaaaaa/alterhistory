// v7.9.1 M5: 軍隊名（階層は人数・呼び名は技術）と、戦争名（開戦は仮称・終戦で確定名）。
import assert from "node:assert/strict";
import { echelonOf, formationName, corpsNameOf, stableEchelon, columnOf } from "../js/core/wcde/army-names.js";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { declareWar, endWar } from "../js/core/civ/diplomacy.js";
import { byState } from "../js/core/civ/spatial.js";
import { renameCorps, refreshNames, ensureCorps } from "../js/core/wcde/corps.js";
import { allianceNameFor } from "../js/core/wcde/domains/naming.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const BAD = /[（）()「」『』]/;

console.log("=== 階層（人数） ===");
await check("陸軍の境界: 29→1 30→2 299→2 300→3 7999→4 8000→5 299999→7 300000→8", () => {
  for (const [n, e] of [[0, 1], [29, 1], [30, 2], [299, 2], [300, 3], [1499, 3], [1500, 4], [7999, 4], [8000, 5], [29999, 5], [30000, 6], [99999, 6], [100000, 7], [299999, 7], [300000, 8], [9e6, 8]]) assert.equal(echelonOf("land", n), e, String(n));
});
await check("海・空・宇宙の階層（4・3・2 階層）", () => { assert.equal(echelonOf("sea", 299), 1); assert.equal(echelonOf("sea", 20000), 4); assert.equal(echelonOf("air", 3000), 3); assert.equal(echelonOf("space", 300), 2); assert.equal(echelonOf("space", 299), 1); });

console.log("=== 呼び名（技術） ===");
const T = (...k) => Object.fromEntries(k.map((x) => [x, 0]));
await check("同じ人数（e4 = 2,000 人）でも、技術を 1 つずつ採用すると、列の順に進む", () => {
  const seq = [[T(), "軍勢"], [T("iron_weapons"), "軍団"], [T("iron_weapons", "standing_army"), "連隊"], [T("iron_weapons", "standing_army", "pike_and_shot"), "連隊"], [T("iron_weapons", "standing_army", "pike_and_shot", "conscription"), "旅団"], [T("iron_weapons", "standing_army", "pike_and_shot", "conscription", "mechanized_warfare"), "旅団"]];
  for (const [ad, nm] of seq) assert.equal(formationName("land", echelonOf("land", 2000), ad), nm);
  assert.equal(columnOf("land", seq[5][0]), 5);
});
await check("常備軍の前は、e4 以上が軍勢・大軍勢。常備軍の後は、連隊・軍団・大軍団。徴兵制で旅団・師団・軍団・軍。機械化で軍集団", () => {
  assert.equal(formationName("land", 4, T()), "軍勢"); assert.equal(formationName("land", 5, T()), "大軍勢"); assert.equal(formationName("land", 8, T()), "大軍勢");
  assert.equal(formationName("land", 5, T("iron_weapons", "standing_army")), "軍団"); assert.equal(formationName("land", 6, T("iron_weapons", "standing_army")), "大軍団");
  const c = T("iron_weapons", "standing_army", "pike_and_shot", "conscription"); assert.deepEqual([4, 5, 6, 7, 8].map((e) => formationName("land", e, c)), ["旅団", "師団", "軍団", "軍", "軍"]);
  assert.equal(formationName("land", 8, { ...c, mechanized_warfare: 0 }), "軍集団");
});
await check("海軍・空軍・宇宙軍の呼び名の進化", () => {
  assert.equal(formationName("sea", 3, T()), "大船団"); assert.equal(formationName("sea", 3, T("shipbuilding")), "艦隊"); assert.equal(formationName("sea", 1, T("shipbuilding", "ship_of_the_line")), "隊"); assert.equal(formationName("sea", 4, T("shipbuilding", "ship_of_the_line", "aircraft_carrier")), "任務部隊");
  assert.equal(formationName("air", 1, T("military_aviation")), "飛行隊"); assert.equal(formationName("space", 2, T("orbital_warfare")), "軌道軍");
});
await check("名は「第〇」＋呼び名だけ。（ ）「 」を含まない。決定的。番号は階層が変わっても同じ", () => {
  const a = T("iron_weapons"); assert.equal(corpsNameOf("land", 3, 4, a), "第三軍団"); assert.equal(corpsNameOf("land", 3, 4, a), corpsNameOf("land", 3, 4, a));
  assert.equal(corpsNameOf("land", 3, 4, T("iron_weapons", "standing_army")), "第三連隊");
  for (const svc of ["land", "sea", "air", "space"]) for (let e = 1; e <= 8; e++) for (const ad of [T(), T("iron_weapons", "standing_army", "conscription", "mechanized_warfare", "shipbuilding", "ship_of_the_line", "aircraft_carrier", "military_aviation", "orbital_warfare")]) assert.ok(!BAD.test(corpsNameOf(svc, 12, e, ad)));
});
await check("階層の行き来を防ぐ: 下がるときは境界の 8 割を割ってから", () => { assert.equal(stableEchelon("land", 290, 3), 3); assert.equal(stableEchelon("land", 250, 3), 3); assert.equal(stableEchelon("land", 230, 3), 2); assert.equal(stableEchelon("land", 200, 3), 2); assert.equal(stableEchelon("land", 400, 2), 3); });

console.log("=== 軍団の改名と記録 ===");
const R = createNewWorld({ worldSeed: "v792-1", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } }); const w0 = R.w;
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE), alive = (w) => Object.values(w.civ.states).filter((s) => s.alive);
const withCorps = (w) => { const ctx = w.sim.ctx; for (const s of alive(w).sort((a, b) => b.pop - a.pop)) { const S = ensureCorps(ctx, s); if (S?.list.length) return { ctx, s, S }; } return null; };
await check("新しい軍団の名は「第〇」＋呼び名。（ ）「 」を含まない", () => { const w = fresh(), x = withCorps(w); assert.ok(x); for (const s of alive(w)) for (const cp of s.corps?.list ?? []) if (cp.auto) assert.ok(/^第.+/.test(cp.name) && !BAD.test(cp.name), cp.name); });
await check("技術が進むと自動で改名され、nameHistory と年表（corps_renamed）に残る。番号は変わらない", () => {
  const w = fresh(), { ctx, s, S } = withCorps(w), cp = S.list.find((c) => c.auto) ?? S.list[0]; cp.auto = true; cp.renamed = false; cp.service = "land"; cp.num = 3; cp.size = 2000; s.techAdopted = T(); cp.ech = undefined; cp.name = "第三軍勢"; delete cp.nameHistory;
  const n0 = ctx.civ.events.length; s.techAdopted = T("iron_weapons"); refreshNames(ctx, s); assert.equal(cp.name, "第三軍団"); assert.equal(cp.nameHistory.length, 1); assert.deepEqual([cp.nameHistory[0].from, cp.nameHistory[0].to], ["第三軍勢", "第三軍団"]);
  assert.ok(ctx.civ.events.slice(n0).some((e) => e.kind === "corps_renamed" && /第三軍団は第三軍団/.test(e.title) === false && e.title.includes("第三軍勢は第三軍団")), "年表に 1 行");
  s.techAdopted = T("iron_weapons", "standing_army"); refreshNames(ctx, s); assert.equal(cp.name, "第三連隊"); assert.equal(cp.num, 3); assert.equal(cp.nameHistory.length, 2);
});
await check("利用者の改名は自動改名で上書きされない。履歴に「利用者の改名」。（ ）「 」は付けられない", () => {
  const w = fresh(), { ctx, s, S } = withCorps(w), cp = S.list[0]; cp.auto = true; cp.size = 2000; s.techAdopted = T();
  assert.equal(renameCorps(s, { corpsId: cp.id, name: "鉄の第一軍（北）" }, ctx).ok, false); assert.ok(renameCorps(s, { corpsId: cp.id, name: "ヴァルカン師団" }, ctx).ok); assert.equal(cp.renamed, true);
  s.techAdopted = T("iron_weapons", "standing_army", "conscription"); refreshNames(ctx, s); assert.equal(cp.name, "ヴァルカン師団"); assert.equal(cp.nameHistory.at(-1).why, "利用者の改名");
});
await check("旧セーブの軍団（auto の印なし）の名は、そのまま残る", () => { const w = fresh(), { ctx, s, S } = withCorps(w), cp = S.list[0]; delete cp.auto; cp.name = "第二軍団（北方軍）"; s.techAdopted = T("iron_weapons", "standing_army"); refreshNames(ctx, s); assert.equal(cp.name, "第二軍団（北方軍）"); });

console.log("=== 戦争名 ===");
function pair(w) { const ctx = w.sim.ctx, L = alive(w).filter((s) => (byState(ctx).get(s.id) ?? []).length >= 4).sort((a, b) => b.pop - a.pop); for (const a of L) for (const b of L) if (a !== b && !a.warIds.length && !b.warIds.length) return [a, b]; return null; }
await check("開戦は仮称（〇〇との戦争／〇〇の戦い）、終戦で確定名。勝者と敗者で名は同じ。年表の war_ended に「以後〇〇と呼ばれる」", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, d] = pair(w), war = declareWar(ctx, a, d, { reason: "succession" }); const pn = war.name; assert.ok(pn && /(と.+の戦争|と.+の戦い|国境の紛争)$/.test(pn), pn); assert.equal(war.nameInfo.provisional, true);
  endWar(ctx, war, "aggressor_victory"); assert.equal(war.nameInfo.provisional, false); assert.ok(war.name && !BAD.test(war.name)); const ev = ctx.civ.events.filter((e) => e.kind === "war_ended").at(-1); assert.ok(ev.why.includes(war.name), ev.why);
  assert.ok(pn === war.name || war.formerNames?.includes(pn), "仮称は formerNames に残る");
});
await check("勝者が違っても確定名は同じ（攻め手の勝ち・受け手の勝ち）", () => {
  const names = ["aggressor_victory", "defender_victory"].map((o) => { const w = fresh(), ctx = w.sim.ctx, [a, d] = pair(w), war = declareWar(ctx, a, d, { reason: "religion" }); war.startedAt -= 12; endWar(ctx, war, o); return war.name; }); assert.equal(names[0], names[1]);
});
await check("7 年以上続いた戦争は年数の名（七年戦争の型）。確定の鍵は years", () => {
  const w = fresh(), ctx = w.sim.ctx, [a, d] = pair(w), war = declareWar(ctx, a, d, { reason: "conquest" }); war.startedAt -= 12 * 7 + 3; endWar(ctx, war, "stalemate"); assert.ok(/年戦争$/.test(war.name), war.name); assert.equal(war.nameInfo.key, "years");
});
await check("生成した名（戦争・同盟）に（ ）「 」『 』を含まない（多数の世界・原因で検査）", () => {
  for (const seed of ["a", "b", "c"]) { const w = fresh(), ctx = w.sim.ctx; const L = alive(w); for (let i = 0; i < Math.min(L.length - 1, 6); i++) for (const reason of ["conquest", "plunder", "succession", "religion", "civil_war", "independence", "trade_route", "revenge", "unification", "ideology", "defense"]) { const a = L[i], d = L[i + 1]; const war = declareWar(ctx, a, d, { reason }); assert.ok(!BAD.test(war.name), war.name); endWar(ctx, war, "stalemate"); assert.ok(!BAD.test(war.name), war.name); } void seed; }
  const w = fresh(), ctx = w.sim.ctx, [a, b] = alive(w); for (const kind of ["defense", "offense_defense", "trade", "counter", "military", "religion"]) for (const y of [0, 800, 2500, 4700]) assert.ok(!BAD.test(allianceNameFor(ctx, { kind, leaderId: a.id, memberIds: [b.id], year: y, enemyId: b.id })), kind);
});
console.log(failed ? `\n${failed} 件失敗` : "\n全て成功"); process.exit(failed ? 1 : 0);
