// v7.10: 人物の記事（persona・Wikipedia調）と、技術で解禁される国家行動。
import assert from "node:assert/strict";
import { createNewWorld, formatWorldDate } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { NATION_ACTIONS, ACTION_BY_ID, ACTION_TECH } from "../js/core/wcde/nation-actions-data.js";
import { listActions, blockReason, missingTech, techUnlocked, stepActions } from "../js/core/wcde/nation-actions.js";
import { INST } from "../js/core/wcde/laws.js";
import { NODE } from "../js/core/civ/techtree.js";
import { biographyOf } from "../js/core/wcde/biography.js";
import { makePersona, ensurePersonas } from "../js/core/wcde/persona.js";
import { iterRecords } from "../js/core/civ/archive.js";
import { traitJa } from "../js/core/wcde/traits.js";
import { byState } from "../js/core/civ/spatial.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== v7.10 人物の記事・技術で解禁される国家行動 ===");
const world = (seed, months) => { const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months }); return w; };

await check("行動の数と解禁: 法を除く行動が 50 以上。すべて技術で解禁され（2 件の例外のみ）、技術 ID は技術ツリーに実在し、制度も実在する", () => {
  const non = NATION_ACTIONS.filter((d) => d.kind !== "law"); assert.ok(non.length >= 50, `法以外 ${non.length}`);
  const free = NATION_ACTIONS.filter((d) => !d.tech.length).map((d) => d.id).sort(); assert.deepEqual(free, ["dec.amnesty", "order.disaster"]);
  for (const d of NATION_ACTIONS) { for (const k of d.tech) assert.ok(NODE[k], `${d.id}: 技術 ${k}`); for (const t of d.done ?? []) { const m = /^inst:(\w+)$/.exec(t); if (m) assert.ok(INST[m[1]], `${d.id}: 制度 ${m[1]}`); } }
  for (const k in ACTION_TECH) assert.ok(ACTION_BY_ID[k], `孤立した解禁条件 ${k}`);
});
const w = world(31, 2400), ctx = w.sim.ctx, civ = w.civ;
await check("技術で解禁: 技術が足りない行動は理由つきで押せず、採用すると押せる。時代の下限では決まらない", () => {
  const st = Object.values(civ.states).find((s) => s.alive && s.politics?.factions); const d = ACTION_BY_ID["dec.library"];
  delete st.techAdopted.edu_05; assert.ok(missingTech(st, d).includes("edu_05")); assert.match(blockReason(ctx, st, d) ?? "", /技術/);
  st.techAdopted.edu_05 = 0; assert.equal(missingTech(st, d).length, 0); assert.ok(!/技術/.test(blockReason(ctx, st, d) ?? ""));
  assert.ok(techUnlocked(st).includes("dec.library"));
  const x = listActions(ctx, st); for (const r of x) assert.ok(Array.isArray(r.missing));
});
await check("解禁の通知: 採用で新しく起こせる行動が増えると、操作する国にだけ出来事（key=unlock）が出る。初回は黙って記録する", () => {
  const st = Object.values(civ.states).find((s) => s.alive && s.politics?.factions); st.player = true; delete st.actSeen; stepActions(ctx, st);
  assert.ok(st.actSeen && st.actTechN != null, "初回は記録だけ");
  const find = () => { const out = []; for (const r of iterRecords(civ, { from: Math.max(0, civ.monthIndex - 2), to: civ.monthIndex + 2 })) if (r.facts?.key === "unlock" && r.facts.ids) out.push(r); return out; };
  const n0 = find().length; st.techAdopted.postal_system = 0; st.techAdopted.weights_measures = 0; stepActions(ctx, st);
  const ev = find(); assert.ok(ev.length > n0, "通知が出る"); assert.ok(ev.some((r) => r.facts.ids.includes("dec.postal")));
  st.player = false; st.techAdopted.printing = 0; const m = find().length; stepActions(ctx, st); assert.equal(find().length, m, "操作しない国には出ない");
});
await check("人物: 為政者と継承者に persona が付き（出生地・育ち・学び）、没した人物には没後の事実が補われる。世界の乱数・採番は変えない", () => {
  const figs = Object.values(civ.figures); const leaders = figs.filter((f) => f.role === "leader"); assert.ok(leaders.length > 3);
  ensurePersonas(ctx, { cap: 1e6 }); const withP = figs.filter((f) => f.persona); assert.ok(withP.length >= leaders.length, `persona ${withP.length}/${figs.length}`);
  for (const f of leaders) { const p = f.persona; assert.ok(p && p.upbringing && p.study.length === 2, f.name); if (f.diedAt != null) assert.ok(p.end && p.end.burial, `没後 ${f.name}`); }
  const f = leaders[0], st = civ.states[f.stateId], a = makePersona(ctx, st, f), b = makePersona(ctx, st, f); assert.deepEqual(a, b, "決定的");
});
await check("記事: 項目表・生い立ち・経歴・晩年・家族・評価・脚注が出る。脚注の番号は本文の ref と対応する", () => {
  const yearOf = (mi) => `${formatWorldDate(w, mi).split("年")[0]}年`, fig = (id) => civ.figures[id], figs = Object.values(civ.figures);
  const f = figs.filter((x) => x.role === "leader" && x.diedAt != null && x.persona).sort((a, b) => (b.history?.length ?? 0) - (a.history?.length ?? 0))[0]; assert.ok(f);
  const st = civ.states[f.stateId], list = figs.filter((x) => x.stateId === f.stateId && x.role === "leader").sort((a, b) => (a.history[0]?.at ?? 0) - (b.history[0]?.at ?? 0)), i = list.findIndex((x) => x.id === f.id);
  const recs = (byS) => { const t0 = f.history?.[0]?.at ?? 0, rows = []; for (const r of iterRecords(civ, { from: Math.max(0, t0), to: Math.min(civ.monthIndex, Math.max(f.diedAt, t0 + 1)) })) if ((r.participants ?? []).some((p) => p.entityId === (byS ? f.stateId : f.id))) rows.push(r); return rows; };
  const io = { year: yearOf, now: civ.monthIndex, state: st, house: null, leaders: list.map((x) => ({ id: x.id, from: x.history[0]?.at ?? 0, to: x.diedAt ?? null })), seq: { prev: list[i - 1] ?? null, next: list[i + 1] ?? null, nth: i + 1, all: list.length }, siblings: [], figs: fig, events: recs(false), stateEvents: recs(true), career: () => null, postLabel: (p) => String(p.post), traitJa, domainJa: (k) => k, warKinds: new Set(), religionName: (id) => civ.religions?.[id]?.name, cultureName: (id) => civ.cultures?.[id]?.name, languageName: (id) => civ.languages?.[id]?.name, stateName: (id) => civ.states?.[id]?.name, actionDef: (k) => ACTION_BY_ID[k], lawJa: () => null, instJa: () => null, ancestors: [] };
  const a = biographyOf(f, io), titles = a.sections.map((s) => s.title);
  for (const t of ["生い立ち", "経歴", "晩年と死"]) assert.ok(titles.includes(t), `項目 ${t}: ${titles}`);
  for (const k of ["氏名", "生誕", "死没", "国", "在位"]) assert.ok(a.facts.some((r) => r.k === k), `項目表 ${k}`);
  const refs = new Set(); for (const s of a.sections) for (const p of s.paras) for (const x of p) if (x && x.ref != null) refs.add(x.ref);
  for (const n of a.notes) assert.ok(refs.has(n.n), `脚注 ${n.n} が本文にない`); for (const r of refs) assert.ok(a.notes.some((n) => n.n === r), `ref ${r} の脚注が無い`);
  const txt = JSON.stringify(a); assert.ok(!/undefined|NaN|null年/.test(txt), "壊れた文字列");
});
console.log(fails ? `\n${fails} 件失敗` : "\n全て成功"); process.exit(fails ? 1 : 0);
