// v7.11: 国家行動の中身（国教の宗教・連邦の区切りと権限・憲法の条項など）。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { NATION_ACTIONS, ACTION_BY_ID } from "../js/core/wcde/nation-actions-data.js";
import { startAction, forceAction, stepActions, listActions } from "../js/core/wcde/nation-actions.js";
import { FORMS, defaultPayload, sanitizePayload, describePayload, cellsOf, partition, POWERS } from "../js/core/wcde/action-forms.js";
import { NODE } from "../js/core/civ/techtree.js";
import { byState } from "../js/core/civ/spatial.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== v7.11 国家行動の中身 ===");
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
const GRAMMAR = [/^spread:[\w.]+@\d+$/, /^war:\w+$/, /^fig:(die|exile|jail|rise)$/, /^fac:(nob|mil|clr|mer|com|bur|art|clan)[+-]\d+(\.\d+)?$/, /^(stab|tre|leg|tens|pop)[+-]\d+(\.\d+)?$/, /^law:\w+=\w+$/, /^legacy:\w+$/, /^legend:\w+$/, /^inst:\w+$/, /^seed:[\w.]+@\d+$/];

const done = (ctx, st, id, payload, extra = {}) => { const r = startAction(ctx, st, id, { payload, ...extra }); assert.ok(r.ok, `${id}: ${r.error}`); const a = st.act.find((x) => x.key === id); if (ACTION_BY_ID[id].kind === "law" || ACTION_BY_ID[id].kind === "decision") assert.ok(forceAction(ctx, st, a.id).ok); advance(ctx, st, 80); assert.ok(!st.act.some((x) => x.key === id), `${id} が終わらない`); return r; };

await check("定義: すべての行動に中身（form）があり、form の行動 ID は実在する。既定の中身は検証を通り、文章になる", () => {
  const { ctx, st } = make(41, 5); assert.equal(Object.keys(FORMS).length, NATION_ACTIONS.length);
  for (const k in FORMS) assert.ok(ACTION_BY_ID[k], `孤立した form ${k}`);
  for (const d of NATION_ACTIONS) for (const random of [false, true]) {
    const p = defaultPayload(ctx, st, d, { random }), r = sanitizePayload(ctx, st, d, p); assert.ok(r.ok, `${d.id} random=${random}: ${r.error}`);
    const lines = describePayload(ctx, st, d, r.payload); assert.ok(lines.length >= 1 && lines.every((l) => !/undefined|NaN|\[object/.test(l)), `${d.id}: ${lines}`);
  }
});
await check("連邦制: 区切りと権限を決めて着手すると、成就のとき st.divisions に残る。全州がちょうど 1 つの区画に入る", () => {
  const { ctx, st } = make(42, 5); delete st.laws; const cells = cellsOf(ctx, st); assert.ok(cells.length >= 2, `州 ${cells.length}`);
  const p = defaultPayload(ctx, st, ACTION_BY_ID["law.structure.federal"]); const dv = p.divisions; dv.n = 2; const q = partition(ctx, st, 2); dv.names = ["東の邦", "西の邦"]; dv.assign = q.assign; dv.label = "邦"; dv.powers.education = "center"; dv.powers.police = "shared";
  done(ctx, st, "law.structure.federal", p);
  assert.equal(st.divisions?.kind, "federal"); assert.equal(st.divisions.units.length, 2); assert.deepEqual(st.divisions.units.map((u) => u.name), ["東の邦", "西の邦"]);
  const all = st.divisions.units.flatMap((u) => u.cells); assert.equal(all.length, cells.length); assert.equal(new Set(all).size, cells.length);
  assert.equal(st.divisions.powers.education, "center"); assert.equal(st.divisions.powers.police, "shared"); assert.equal(st.laws.structure.id, "federal");
  assert.ok(st.actDetail["law.structure.federal"].lines.some((l) => /東の邦/.test(l)) && st.actDetail["law.structure.federal"].lines.some((l) => /中央の権限/.test(l)));
});
await check("連邦制: 不正な区割り（空の区画・名前の重なり・不明な権限）は着手を断る。直せるものは直る。費用は減らない", () => {
  const { ctx, st } = make(43, 5); delete st.laws; const cells = cellsOf(ctx, st), d = ACTION_BY_ID["law.structure.federal"], p = defaultPayload(ctx, st, d), t0 = st.treasury;
  const bad = JSON.parse(JSON.stringify(p)); bad.divisions.n = 2; bad.divisions.names = ["同じ", "同じ"]; assert.match(startAction(ctx, st, d.id, { payload: bad }).error, /重なって/);
  const bad2 = JSON.parse(JSON.stringify(p)); bad2.divisions.n = 2; bad2.divisions.names = ["甲", "乙"]; bad2.divisions.assign = Object.fromEntries(cells.map((c) => [c.cell, 0])); if (cells.length >= 2) assert.match(startAction(ctx, st, d.id, { payload: bad2 }).error, /入っていない/);
  const odd = JSON.parse(JSON.stringify(p)); odd.divisions.powers.foreign = "xx"; odd.divisions.label = "なぞ"; const r = sanitizePayload(ctx, st, d, odd); assert.ok(r.ok); assert.equal(r.payload.divisions.powers.foreign, p.divisions.powers.foreign);
  assert.equal(st.treasury, t0, "断られたら費用は減らない");
});
await check("国教: 新しい宗教を興すと、成就で世界の宗教に加わり、首都に信徒が生まれ、国教になる。同じ名前は断る", () => {
  const { ctx, st, civ } = make(44, 5); delete st.laws; const d = ACTION_BY_ID["law.religion.state"], n0 = Object.keys(civ.religions).length;
  const p = defaultPayload(ctx, st, d); p.religion = { mode: "new", id: null, name: "ミナトの教え", kind: "太陽信仰", deity: "ミナト", core: "nature" };
  assert.match(startAction(ctx, st, d.id, { payload: { ...p, religion: { ...p.religion, name: "試験の一神教" } } }).error, /すでにあります/);
  assert.equal(Object.keys(civ.religions).length, n0, "着手の時点では宗教は増えない"); done(ctx, st, d.id, p);
  const r = Object.values(civ.religions).find((x) => x.name === "ミナトの教え"); assert.ok(r && r.custom && r.founderStateId === st.id && r.deity === "ミナト");
  assert.equal(st.stateReligion.id, r.id); const cap = civ.groups[st.capitalGroupId]; assert.ok(cap.cohorts.some((c) => c.religionId === r.id && c.share > 0), "首都に信徒");
  assert.ok(Math.abs(cap.cohorts.reduce((a, c) => a + c.share, 0) - 1) < 1e-6, "割合の合計は 1");
});
await check("国教: 国民の宗教から選べる。国教の廃止で、旧国教の記録が残る", () => {
  const { ctx, st } = make(45, 5); delete st.laws; const d = ACTION_BY_ID["law.religion.state"], p = defaultPayload(ctx, st, d); p.religion = { mode: "existing", id: "rT2" };
  done(ctx, st, d.id, p); assert.equal(st.stateReligion.id, "rT2"); assert.ok(st.actDetail[d.id].lines.some((l) => /試験の異教/.test(l)));
  st.acted = {}; done(ctx, st, "law.religion.none", undefined); assert.equal(st.stateReligion, null); assert.equal(st.formerStateReligion.id, "rT2");
});
await check("憲法・議会・公用語: 条項や構成を決めると st に残る。条項が 0 件なら断る", () => {
  const { ctx, st } = make(46, 5); delete st.laws; const d = ACTION_BY_ID["law.constitution.written"], p = defaultPayload(ctx, st, d);
  assert.match(startAction(ctx, st, d.id, { payload: { ...p, articles: [] } }).error, /1 つ以上/);
  p.name = "試験国憲法"; p.articles = ["基本的人権", "司法の独立"]; done(ctx, st, d.id, p); assert.equal(st.constitution.name, "試験国憲法"); assert.deepEqual(st.constitution.articles, ["基本的人権", "司法の独立"]);
  const a = ACTION_BY_ID["dec.assembly"], q = defaultPayload(ctx, st, a); q.seats = 120; q.power = "立法"; delete st.inst; done(ctx, st, a.id, q); assert.equal(st.assemblyForm.seats, 120);
  const l = ACTION_BY_ID["law.language.official"], lp = defaultPayload(ctx, st, l); st.acted = {}; delete st.laws; done(ctx, st, l.id, lp); assert.deepEqual(st.officialLanguages, [lp.language]);
});
await check("中身を渡さずに着手すると「おまかせ」で埋まる。アルゴリズム国家の中身は決定的。外交は中身が act に残る。行政命令は成就で記録される", () => {
  const { ctx, st, civ } = make(47, 5); const d = ACTION_BY_ID["order.agriculture"]; const r = startAction(ctx, st, d.id, {}); assert.ok(r.ok); const a = st.act.find((x) => x.key === d.id); assert.ok(a.payload && a.payload.scope && a.payload.focus);
  const s1 = defaultPayload(ctx, st, ACTION_BY_ID["law.religion.state"], { random: true }), s2 = defaultPayload(ctx, st, ACTION_BY_ID["law.religion.state"], { random: true }); assert.deepEqual(s1, s2);
  advance(ctx, st, 40); assert.ok(st.actDetail?.[d.id]?.lines.length >= 2, "命令の中身が国の定めに残る");
  const other = Object.values(civ.states).find((s) => s.alive && s.id !== st.id); const tk = ACTION_BY_ID["talks.trade"], tp = defaultPayload(ctx, st, tk); tp.tariff = "低率"; st.acted = {};
  const rr = startAction(ctx, st, tk.id, { target: other.id, payload: tp }); if (rr.ok) assert.equal(st.act.find((x) => x.key === tk.id).payload.tariff, "低率"); else assert.ok(rr.error);
});
await check("一覧: 解禁済みの行動は、中身つきでも従来どおり着手できる（payload 省略）", () => {
  const { ctx, st } = make(48, 5); let n = 0;
  for (const x of listActions(ctx, st)) { if (x.reason || x.def.kind === "talks") continue; st.act = []; st.treasury = 1e6; const r = startAction(ctx, st, x.def.id, {}); assert.ok(r.ok, `${x.def.id}: ${r.error}`); n++; if (n > 25) break; }
  assert.ok(n >= 10, `着手できた行動 ${n}`);
});
console.log(fails ? `\n${fails} 件失敗` : "\n全て成功"); process.exit(fails ? 1 : 0);
