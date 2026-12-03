// v7.3.0: 出来事の形づくり（深刻度・状況で変わる効果・並び順・前兆）
import assert from "node:assert/strict";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { EVENTS, EVENT_BY_ID, ARCH } from "../js/core/wcde/events-data.js";
import { shapeEvent, scaleFx } from "../js/core/wcde/event-shape.js";
import { hintOf, stepEvents } from "../js/core/wcde/events.js";
import { successionList, LAW_IDS } from "../js/core/wcde/succession.js";
import { regimeOf } from "../js/core/wcde/regimes.js";
import { eraOf } from "../js/core/wcde/era.js";
import { TECH, catastropheForget } from "../js/core/civ/tech.js";
import { iterRecords } from "../js/core/civ/archive.js";
import { declareWar } from "../js/core/civ/diplomacy.js";
import { byState } from "../js/core/civ/spatial.js";
import { checkDemand, priceBids } from "../js/core/wcde/war-peace.js";
import { pendingOf, decisionsOf } from "../js/core/wcde/decision-state.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")); } };
const { w: w0 } = createNewWorld({ worldSeed: "v730-1", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } });
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 400 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const alive = (w) => Object.values(w.civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop);
const own = (w, k = 0) => { const s = alive(w)[k]; assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: s.id }).ok); return s; };
const cxOf = (st) => ({ S: 20 + st.pop * 0.0003, rival: null, friend: null, war: st.warIds.length > 0, poor: st.treasury < (20 + st.pop * 0.0003) * 4, rich: false, stab: st.stability });
const baseFx = (ev) => (i) => { const a = ARCH[ev.arch], n = ev.opts.length; return `${i >= n ? a[3] : a[Math.min(i, 2)]}${ev.x?.[i] ? " " + ev.x[i] : ""}`.trim(); };
const W = { stab: 3, tre: 1, pop: 2, army: 0.6, leg: 2, tens: -1, relR: 0.1, relF: 0.15, relA: 0.1 };
const utility = (fx) => { let v = 0; for (const t of String(fx).split(/\s+/)) { const m = /^([a-zA-Z]+)([+-]\d+(?:\.\d+)?)$/.exec(t); if (m) v += (W[m[1]] ?? 0.5) * +m[2]; else if (t.startsWith("rebel:") || t.startsWith("war")) v -= 3; else if (t.startsWith("ldr:")) v -= 1; } return v; };

console.log("=== 形づくり ===");
await check("決定的で、効果文字列に undefined / NaN が出ない。並び順は全選択肢を 1 回ずつ含む", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx;
  for (const ev of EVENTS) { const cx = { ...cxOf(st) }, a = shapeEvent(ctx, st, ev, cx, baseFx(ev)), b = shapeEvent(ctx, st, ev, cx, baseFx(ev)); assert.deepEqual(a, b, ev.id); for (const f of a.fx) assert.ok(!/undefined|NaN|null/.test(String(f)), `${ev.id}: ${f}`); assert.deepEqual([...a.order].sort(), Array.from({ length: ev.opts.length }, (_, i) => i), ev.id); assert.ok(a.sev >= 0.3 && a.sev <= 1.6); }
});
await check("scaleFx: 良い項目と悪い項目を別々に倍率がけし、特殊項目はそのまま", () => {
  assert.equal(scaleFx("stab+4 tre-3 tens+2 ldr:die", 2, 0.5), "stab+8 tre-1.5 tens+1 ldr:die");
});
await check("最善手が分散する: 何もしないが最善になる場面が 8〜45%、強行・懐柔・賭けの各最善も 8% 以上", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx, cnt = { idle: 0, 0: 0, 1: 0, 2: 0 }; let tot = 0;
  for (let m = 0; m < 24; m++) { ctx.civ.monthIndex += 1; for (const ev of EVENTS) { if (ev.opts.length < 3) continue; const cx = cxOf(st), sh = shapeEvent(ctx, st, ev, cx, baseFx(ev)); let best = -1, bv = -1e9; for (let i = 0; i <= ev.opts.length; i++) { const f = sh.gamble?.i === i ? baseFx(ev)(i) : sh.fx[i]; const v = utility(f); if (v > bv) { bv = v; best = i; } } cnt[best === ev.opts.length ? "idle" : Math.min(best, 2)]++; tot++; } }
  const r = (k) => cnt[k] / tot; console.log("    最善の割合:", Object.fromEntries(Object.entries(cnt).map(([k, v]) => [k, Math.round(v / tot * 100) + "%"])));
  assert.ok(r("idle") >= 0.08 && r("idle") <= 0.45, `idle ${r("idle")}`); for (const k of [0, 1, 2]) assert.ok(r(k) >= 0.08, `option ${k}: ${r(k)}`);
});
await check("安定度・国庫が変わると、同じ出来事の最善手が変わる", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx, ev = EVENT_BY_ID.peasant_revolt ?? EVENTS.find((e) => e.arch === "rebel_peasant");
  const bests = new Set(); for (const stab of [0.2, 0.5, 0.8]) for (const tre of [0, 1]) { st.stability = stab; st.treasury = tre ? (20 + st.pop * 0.0003) * 30 : 0; for (let m = 0; m < 6; m++) { ctx.civ.monthIndex += 1; const sh = shapeEvent(ctx, st, ev, cxOf(st), baseFx(ev)); let b = 0, bv = -1e9; for (let i = 0; i <= ev.opts.length; i++) { const v = utility(sh.gamble?.i === i ? baseFx(ev)(i) : sh.fx[i]); if (v > bv) { bv = v; b = i; } } bests.add(b); } }
  assert.ok(bests.size >= 2, `最善手の種類 ${bests.size}`);
});
await check("選択肢の表示順が出来事ごとに入れ替わる（先頭がいつも同じではない）", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx, firsts = new Set();
  for (let m = 0; m < 30; m++) { ctx.civ.monthIndex += 1; for (const ev of EVENTS.slice(0, 40)) firsts.add(shapeEvent(ctx, st, ev, cxOf(st), baseFx(ev)).order[0]); }
  assert.ok(firsts.size >= 3);
});
await check("本文の一文（深刻度）と背景がつく。深刻度は小・中・大にばらける", () => {
  // 背景は国の状況（戦争・不満・財政など）から付くので、状況の落ち着いた国には付かないことがある。世界の状態に依らないよう、存続する全ての国のうち最も背景が付く国で確かめる
  const w = fresh(), ctx = w.sim.ctx, urg = new Set(), states = Object.values(w.civ.states).filter((x) => x.alive); let best = 0;
  for (const st of states) { let withBd = 0, n = 0; for (let m = 0; m < 12; m++) { ctx.civ.monthIndex += 1; for (const ev of EVENTS.slice(0, 60)) { const sh = shapeEvent(ctx, st, ev, cxOf(st), baseFx(ev)); urg.add(sh.urgency); n++; if (sh.backdrop) withBd++; } } best = Math.max(best, withBd / n); }
  assert.ok(urg.size >= 6, `一文の種類 ${urg.size}`); assert.ok(best > 0.1, `背景が付く割合の最大 ${best}`);
});

console.log("=== 前兆 ===");
await check("担当国の重い出来事は、前兆（記録）を出してから数か月後に起こる", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx, civ = ctx.civ; decisionsOf(civ).live = true;
  const before = civ.events.length; let pre = null; for (let g = 0; g < 4000 && !pre; g++) { civ.monthIndex += 1; st.evLast = -99; stepEvents(ctx); pre = Object.entries(st.evPre ?? {})[0]; if (pendingOf(civ).length) { decisionsOf(civ).queue = []; } }
  assert.ok(pre, "前兆が出なかった"); const [id, rec] = pre; assert.ok(rec.at > civ.monthIndex && rec.at - civ.monthIndex <= 9); assert.ok(rec.text && !/undefined|\{place\}/.test(rec.text));
  assert.ok(civ.events.slice(before).some((e) => e.kind === "event_precursor"));
  assert.ok(st.evq.some((q) => q.id === id), "予約されている");
});

console.log("=== 継承の候補 ===");
await check("候補の人数は継承法で変わる（世襲は少なく、合議・選挙は多い）。1 人も 6 人以上も出る", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx, by = {}; const all = new Set();
  for (const law of LAW_IDS) { for (let m = 0; m < 80; m++) { ctx.civ.monthIndex += 1; st.succLaw = { regime: regimeOf(st), law }; st.heirFigureId = null; const r = successionList(ctx, st); (by[law] ??= []).push(r.list.length); all.add(r.list.length); assert.ok(r.list.length >= 1 && r.list.length <= 10, `${law}: ${r.list.length}`); const ids = r.list.map((c) => c.id); assert.equal(new Set(ids).size, ids.length, `${law}: 候補の id が重複`); for (const c of r.list) assert.ok(!/undefined|null/.test(c.name + c.relation), law); } }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length; console.log("    平均人数:", Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(avg(v) * 10) / 10])));
  assert.ok(avg(by.election) > avg(by.primogeniture) + 1.5, "選挙は世襲より多い"); assert.ok(all.has(1) && [...all].some((n) => n >= 6), [...all].join());
});
await check("時代にない肩書きは出ない（部族に宰相・党の幹部が出ない）", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx; const era = eraOf(st);
  st.techAdopted = {}; assert.equal(eraOf(st), 0);
  for (const law of LAW_IDS) for (let m = 0; m < 40; m++) { ctx.civ.monthIndex += 1; st.succLaw = { regime: regimeOf(st), law }; st.heirFigureId = null; for (const c of successionList(ctx, st).list) assert.ok(!/宰相|党の幹部|大臣|議員|将軍/.test(c.relation), `${law}: ${c.relation}`); }
});

console.log("=== 災厄 100%（世界は消えない）===");
await check("100% でも世界は作り直されない。人口は 1〜2% 残り、国は順に崩れ、技術は多く失われ、歴史と遺跡は残る", () => {
  const w = fresh(); assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 2400 }).ok); const civ = w.civ, before = { pop: Object.values(civ.groups).reduce((a, g) => a + g.pop, 0), events: civ.events.length, states: alive(w).length, seed: civ.historySeed };
  const hi = (g) => Object.keys(g.tech?.known ?? {}).filter((k) => (TECH[k]?.minPop ?? 0) > 2000).length, known0 = Object.values(civ.groups).reduce((a, g) => a + hi(g), 0);
  const r = dispatch(w, { type: "creator.catastrophe", authority: A.CREATOR, name: "試験の大災厄", mortality: 1, recoveryYears: 100 }); assert.ok(r.ok, JSON.stringify(r));
  const pop1 = Object.values(w.civ.groups).reduce((a, g) => a + g.pop, 0), share = pop1 / before.pop;
  assert.equal(w.civ.historySeed, before.seed, "世界は作り直されていない"); assert.ok([...iterRecords(w.civ)].length >= before.events, "歴史（記録）は残る");
  assert.ok(share > 0.005 && share < 0.06, `生き残りの割合 ${share}`); assert.ok(!w.civ.wcde.reborn, "再創造されていない");
  const known1 = Object.values(w.civ.groups).reduce((a, g) => a + hi(g), 0); assert.ok(known1 <= known0);
  assert.ok((w.civ.wcde.ruins?.length ?? 0) > 0, "遺跡が残る"); const q = w.civ.wcde.collapseQ?.length ?? 0, left = alive(w).length; console.log(`    国 ${before.states} → 直後 ${left}（崩壊の予定 ${q}）／人口 ${Math.round(share * 1000) / 10}%／技術 ${known0} → ${known1}`);
  dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 130 }); const after = alive(w).length; console.log(`    10 年後の国: ${after}`);
  assert.ok(after <= before.states, `国が増えすぎ ${after}`); assert.ok(w.civ.wcde.darkAge, "暗い時代の印");
});
await check("100% のあと、数百年で人口が戻りはじめ、新しい国が生まれる（歴史は連続したまま）", () => {
  const w = fresh(); assert.ok(dispatch(w, { type: "creator.catastrophe", authority: A.CREATOR, name: "試験の大災厄", mortality: 1, recoveryYears: 100 }).ok);
  const p0 = Object.values(w.civ.groups).reduce((a, g) => a + g.pop, 0); const ev0 = [...iterRecords(w.civ)].length;
  assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 12 * 400 }).ok);
  const p1 = Object.values(w.civ.groups).reduce((a, g) => a + g.pop, 0), n = alive(w).length; console.log(`    400 年後: 人口 ${Math.round(p0)} → ${Math.round(p1)}／国 ${n}／記録 ${ev0} → ${[...iterRecords(w.civ)].length}`);
  assert.ok(p1 > p0 * 3, "人口が戻りはじめた"); assert.ok(n >= 1, "新しい国ができた"); assert.ok([...iterRecords(w.civ)].length > ev0);
});

await check("catastropheForget: 人口が減った集団は、規模の要る技術と、前提を失った技術を忘れる。基礎は残り、失われた印がつく", () => {
  const w = fresh(), civ = w.civ, g = Object.values(civ.groups).find((x) => x.pop > 100); g.pop = 60000;
  for (const t of Object.values(TECH).sort((a, b) => a.col - b.col)) if ((t.minPop ?? 0) <= 60000 && t.prereq.every((p) => g.tech.known[p] != null)) g.tech.known[t.key] = 1;
  const n0 = Object.keys(g.tech.known).length; g.pop = 400; const gone = catastropheForget(civ, g); const n1 = Object.keys(g.tech.known).length;
  assert.ok(gone > 20 && n1 < n0, `${n0} → ${n1}`); for (const k of Object.keys(g.tech.known)) { assert.ok((TECH[k].minPop ?? 0) <= 480, k); assert.ok(TECH[k].prereq.every((p) => g.tech.known[p] != null), `${k} の前提`); }
  assert.ok(Object.keys(g.tech.lost).length >= gone);
});

console.log("=== 講和: 戦争目的の外の要求 ===");
await check("戦争目的にない要求も出せる（会議では戦争スコアを 5 割増しで使う）。土地の割譲は相手の土地だけ", () => {
  const w = fresh(), ctx = w.sim.ctx, L = alive(w).filter((s) => (byState(ctx).get(s.id) ?? []).length >= 4).sort((a, b) => b.pop - a.pop), [a, d] = [L[0], L[1]];
  assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok); const war = declareWar(ctx, a, d, { reason: "defense", goals: [] });
  const annex = { kind: "annex", by: a.id, target: d.id }; assert.match(checkDemand(ctx, war, annex) ?? "", /戦争目的/, "厳密な確認では戦争目的の外は不可"); assert.equal(checkDemand(ctx, war, annex, { strict: false }), null, "講和・会議の入札では通る");
  const gs = (byState(ctx).get(d.id) ?? []).filter((g) => g.id !== d.capitalGroupId).slice(0, 2).map((g) => g.id), cede = { kind: "cede", by: a.id, target: d.id, groups: gs };
  const out = priceBids(ctx, war, [cede]).costs[0]; a.player = false; const base = priceBids(ctx, war, [cede]).costs[0]; assert.ok(out >= base * 1.45, `${out} vs ${base}`);
  assert.equal(checkDemand(ctx, war, { ...cede, groups: [a.capitalGroupId] }, { strict: false })?.length > 0, true, "自国の土地は割譲させられない");
});
await check("版の履歴データが docs/CHANGELOG.md と一致し、v1.0.0 から全部ある", async () => {
  const { CHANGELOG } = await import("../js/changelog-data.js"); const vs = CHANGELOG.map((e) => e.v); assert.equal(vs.at(-1), "1.0.0"); assert.ok(vs.includes("2.0.0") && vs.includes("7.3.0")); assert.ok(CHANGELOG.length >= 60);
  const { execFileSync } = await import("node:child_process"); execFileSync("node", ["scripts/gen-changelog.mjs", "--check"], { stdio: "pipe" });
});

console.log("=== 国策の提案 ===");
await check("国策の枠が増えると、相談役が 3 つ提案する決断が出る。選ぶとその国策が入る", () => {
  const w = fresh(), st = own(w), ctx = w.sim.ctx, civ = ctx.civ; decisionsOf(civ).live = true; st.slotSeen = 0; st.evLast = civ.monthIndex; for (const k of Object.keys(st.focus ?? {})) st.focus[k] = st.focus[k].map(() => null);
  civ.monthIndex += 1; stepEvents(ctx); const d = pendingOf(civ).find((x) => x.kind === "policy_offer"); assert.ok(d, "提案が出ない"); assert.ok(d.options.length >= 2 && d.options.at(-1).id === "skip");
  const pick = d.options[0].id; const r = dispatch(w, { type: "decision.resolve", authority: A.PLAYER, decisionId: d.id, option: pick }); assert.ok(r.ok, JSON.stringify(r));
  assert.ok(Object.values(st.focus).some((a) => a.some((x) => x?.id === pick)), "国策が入っていない");
});

console.log("=== 戦術 ===");
await check("戦術は技術で解禁され、枠の数まで選べ、戦闘の式に効く。切り替え直後は効きが半分", async () => {
  const { TACTICS, availableTactics, tacticSlots, tacticFx } = await import("../js/core/wcde/war-tactics.js"); const { battleOdds } = await import("../js/core/wcde/warfare.js");
  const w = fresh(), ctx = w.sim.ctx, L = alive(w).filter((s) => (byState(ctx).get(s.id) ?? []).length >= 4).sort((a, b) => b.pop - a.pop), [a, d] = [L[0], L[1]]; assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: a.id }).ok);
  a.techAdopted = { horse_riding: 1, fortification: 1 }; const war = declareWar(ctx, a, d, { reason: "defense", goals: [] }); ctx.civ.wars[war.id] ??= war;
  assert.deepEqual(availableTactics(a).sort(), ["depth", "raid", "shock"]); assert.equal(tacticSlots(a), 1);
  let r = dispatch(w, { type: "war.setTactics", authority: A.PLAYER, stateId: a.id, warId: war.id, tactics: ["cyber"] }); assert.ok(!r.ok && /まだ使えません/.test(JSON.stringify(r)), JSON.stringify(r));
  r = dispatch(w, { type: "war.setTactics", authority: A.PLAYER, stateId: a.id, warId: war.id, tactics: ["shock", "depth"] }); assert.ok(!r.ok && /1 つまで/.test(JSON.stringify(r)));
  r = dispatch(w, { type: "war.setTactics", authority: A.PLAYER, stateId: a.id, warId: war.id, tactics: ["shock"] }); assert.ok(r.ok, JSON.stringify(r));
  const mi = ctx.civ.monthIndex; assert.ok(Math.abs(tacticFx(war, a, "atk", mi) - TACTICS.shock.fx.atk * 0.5) < 1e-9, "切り替え直後は半分"); assert.ok(Math.abs(tacticFx(war, a, "atk", mi + 3) - TACTICS.shock.fx.atk) < 1e-9);
});
console.log(failed ? `\n${failed} 件失敗` : "\nすべて通過"); process.exit(failed ? 1 : 0);
