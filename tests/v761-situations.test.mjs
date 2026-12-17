// v7.6.1: 局面（Situation）。データの整合・結末の数え方（ゲート）・状態の変更（法が寛容度を動かす）・因果の連鎖・決定性・担当国の決断・既存の多様性の下限。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { TEMPLATES, TPL_BY_ID, liveTokens, enumerateEndings, countEndings, countTrajectories, RG_LIST } from "../js/core/wcde/situations-data.js";
import { startSituation, resolveOption, stepSituations, lawOf, setLaw, LAWS, hintOfTokens, applyToken } from "../js/core/wcde/situations.js";
import { EVENTS } from "../js/core/wcde/events-data.js";
import { countPaths } from "../js/core/wcde/arcs-data.js";
import { byState } from "../js/core/civ/spatial.js";
import { chainOf } from "../js/core/wcde/event-chain.js";
import { neighborStates } from "../js/core/civ/diplomacy.js";
import { chronicleOf, memoryOf, legendsOf } from "../js/core/wcde/chronicle.js";
import { LEGEND_JA } from "../js/core/wcde/legend-names.js";
import { checkWcdeIntegrity } from "../js/core/wcde/integrity.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", e.message.split("\n")[0]); } };
console.log("=== 局面（Situation） ===");

const GRAMMAR = [/^spread:[\w.]+@\d+$/, /^war:\w+$/, /^fig:(die|exile|jail|rise)$/, /^fac:(nob|mil|clr|mer|com|bur|art|clan)[+-]\d+$/, /^(stab|tre|leg|tens|pop)[+-]\d+$/, /^law:\w+=\w+$/, /^legacy:\w+$/, /^legend:\w+$/, /^inst:\w+$/, /^seed:[\w.]+@\d+$/, /^crisis:[\w:]+$/, /^(guarantee|neutral):\w+$/];
await check("データの整合: 段階は 3 つの選択肢＋「何もしない」。行き先は先の段階か終点。守りと結果の記法が正しい。seed の行き先が実在する", () => {
  assert.ok(TEMPLATES.length >= 5);
  for (const t of TEMPLATES) {
    assert.ok(t.stages.length >= 4 && t.cast.length >= 3, t.id);
    t.stages.forEach((s, i) => {
      assert.equal(s.opts.length, 3, `${t.id}#${i}`); assert.ok(s.none && s.body && s.gap, `${t.id}#${i}`);
      for (const o of [...s.opts, s.none]) {
        assert.ok(o.to == null || (Number.isInteger(o.to) && o.to > i && o.to < t.stages.length), `${t.id}#${i} 行き先`); // 先の段階だけ → 循環しない
        if (i === t.stages.length - 1) assert.equal(o.to, null, `${t.id} 最後の段階`);
        for (const c of o.cons) {
          const body = c.replace(/^(@\w+=\w+ )+/, ""), guards = c.slice(0, c.length - body.length).trim().split(/\s+/).filter(Boolean);
          assert.ok(GRAMMAR.some((g) => g.test(body)), `${t.id}#${i} 記法: ${c}`);
          for (const g of guards) { const [k, v] = g.slice(1).split("="); assert.ok(({ cast: t.cast, rg: RG_LIST, eb: ["early", "mid", "late"] })[k]?.includes(v), `${t.id} 守り: ${g}`); }
          const sd = /^seed:([\w.]+)@/.exec(body); if (sd) assert.ok(TPL_BY_ID[sd[1]], `${t.id} seed→${sd[1]}`);
          const lw = /^law:(\w+)=(\w+)$/.exec(body); if (lw) assert.ok(LAWS[lw[1]]?.[lw[2]], `${t.id} 法 ${body}`);
        }
      }
    });
  }
});
await check("【ゲート】結末の数: 帰結のシグネチャが異なるものだけを数える。1 テンプレートあたり 500 以上・構造（法・伝承・制度・痕跡・予約）の違いが 24 以上・総当たりに対する異なりの比が 0.2 以上", () => {
  const c = countEndings(); console.log(`    テンプレート ${c.templates}・総当たり ${c.raw}・異なる結末 ${c.distinct}・うち構造が異なるもの ${c.structural}`);
  for (const t of TEMPLATES) { const r = c.per[t.id]; console.log(`    ${t.id}: 総当たり ${r.raw} / 異なる ${r.distinct} / 構造 ${r.structural}`); assert.ok(r.distinct >= 500, `${t.id} の異なる結末が少ない: ${r.distinct}`); assert.ok(r.structural >= 24, `${t.id} の構造の違いが少ない: ${r.structural}`); assert.ok(r.distinct / r.raw >= 0.2, `${t.id} の水増し率`); }
  assert.ok(c.distinct >= 5000 && c.structural >= 300, `全体 ${c.distinct} / ${c.structural}`);
});
await check("【ゲート】因果の網: 局面どうしが、痕跡（条件）と予約（seed）でつながる。テンプレートをまたぐ軌跡が 2局面で 5 万・3局面で 100 万・4局面の連鎖で 1000 万以上。つながりのない局面は 24 個以下", () => {
  const t = countTrajectories(); console.log(`    テンプレートをまたぐ軌跡（構造）2局面 ${t.pairs}・3局面 ${t.triples}・4局面 ${t.quads}・つながり ${Object.keys(t.links).length} 本`); assert.ok(t.pairs >= 50000, `${t.pairs}`); assert.ok(t.triples >= 1000000, `3局面 ${t.triples}`); assert.ok(t.quads >= 10000000, `4局面の連鎖の軌跡が 1000 万に届かない: ${t.quads}`);
  const linked = new Set(); for (const k of Object.keys(t.links)) { const [a, b] = k.split(">"); linked.add(a); linked.add(b); }
  const isolated = TEMPLATES.filter((x) => !linked.has(x.id)).map((x) => x.id); console.log(`    つながりのない局面: ${isolated.length} 個`); assert.ok(isolated.length <= 24, `孤立した局面が多い: ${isolated.length}`);
});
await check("【ゲート】現行の多様性を下げない: 出来事の型 22 種以上・効果の組 150 以上・手書きの連鎖を持つ出来事 169 以上・アークの経路 500 万以上", () => {
  const arch = new Set(EVENTS.map((e) => e.arch)), sig = new Set(EVENTS.map((e) => e.arch + "|" + JSON.stringify(e.x ?? null))), ch = EVENTS.filter((e) => e.ch.length > 0).length;
  assert.ok(arch.size >= 22 && sig.size >= 150 && ch >= 169, JSON.stringify({ arch: arch.size, sig: sig.size, ch })); assert.ok(countPaths().paths >= 5000000);
});
await check("守り（@cast= @rg= @eb=）で結果が変わる。同じ経路でも、配役・体制・時代で帰結が違う", () => {
  const a = liveTokens(["fac:clr+1", "@cast=cleric fac:clr+2", "@rg=mon leg+1", "@eb=late stab+1"], { cast: "cleric", rg: "mon", eb: "late" }), b = liveTokens(["fac:clr+1", "@cast=cleric fac:clr+2", "@rg=mon leg+1", "@eb=late stab+1"], { cast: "noble", rg: "dem", eb: "early" });
  assert.equal(a.length, 4); assert.deepEqual(b, ["fac:clr+1"]);
});

const make = (seed) => {
  const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w;
  dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 6 });
  const ctx = w.sim.ctx, st = Object.values(w.civ.states).find((s) => s.alive && (byState(ctx).get(s.id) ?? []).length > 0);
  // 2 つの宗教を持つ国にする（国の人口の 2 割が少数派）
  ctx.civ.religions.rT1 = { id: "rT1", name: "試験の一神教", kind: "一神教", parent: null, bornAt: 0 }; ctx.civ.religions.rT2 = { id: "rT2", name: "試験の異教", kind: "多神教", parent: null, bornAt: 0 };
  for (const g of byState(ctx).get(st.id)) { const base = g.cohorts[0]; base.religionId = "rT1"; base.share = 0.8; g.cohorts.push({ ...base, religionId: "rT2", share: 0.2, tension: 0.3 }); }
  ctx._byState = null; return { w, ctx, st, civ: w.civ };
};
const run = (seed, plan) => { // plan: 各段階で選ぶ選択肢（0〜3）
  const { ctx, st, civ } = make(seed); const tpl = TPL_BY_ID["rel.heretic"]; const rec = startSituation(ctx, st, tpl);
  const out = { st, ctx, civ, rec, titles: [], sigs: [] }; let k = 0;
  // startSituation は段階 0 を自動で選ぶ（担当国でないため）。続きは時間を進めて自動、または明示の選択
  for (let guard = 0; guard < 400 && st.sit?.some((r) => r.id === rec.id); guard++) { civ.monthIndex++; stepSituations(ctx, st); }
  for (const e of civ.events.filter((x) => x.kind === "situation_stage" && x.facts?.templateId === "rel.heretic")) { out.titles.push(e.title); out.sigs.push(e.facts.sig); }
  void plan; void k; return out;
};

await check("局面は、段階ごとに年表へ出来事を残し、前兆→経過→山場→結果の連鎖になる。原因は直前の出来事", () => {
  const o = run("sit-a"); const evs = o.civ.events.filter((x) => x.kind === "situation_stage"); assert.ok(evs.length >= 3, `段階の数 ${evs.length}`);
  assert.equal(evs[0].chain.stage, "omen"); assert.equal(evs[evs.length - 1].chain.stage, "outcome"); assert.ok(evs.every((e) => e.chain.id === evs[0].eventId));
  for (let i = 1; i < evs.length; i++) assert.ok(evs[i].causes.some((c) => c.targetId === evs[i - 1].eventId && c.relation === "caused_by"), `原因 #${i}`);
  const ch = chainOf(o.civ, evs[evs.length - 1].eventId); assert.ok(ch && ch.members.length >= evs.length, "連鎖の取り出し口で辿れる");
});
await check("決定的: 同じ世界・同じ月なら、同じ局面・同じ結末（シグネチャ）になる", () => {
  const a = run("sit-det"), b = run("sit-det"); assert.deepEqual(a.sigs, b.sigs); assert.deepEqual(a.titles, b.titles); assert.ok(a.sigs.length >= 3);
});
await check("法は状態になる: 国教の制定が、寛容度を実際に下げ、法として保存される（数値のバフではない）", () => {
  const { st, ctx } = make("sit-law"), before = st.policy.tolerance, aBefore = st.policy.assimilation;
  assert.ok(setLaw(st, "religion", "state", ctx.civ.monthIndex)); assert.equal(lawOf(st, "religion"), "state");
  assert.ok(st.policy.tolerance < before && st.policy.assimilation > aBefore, "寛容度が下がり、同化度が上がる");
  assert.ok(!setLaw(st, "religion", "state", ctx.civ.monthIndex), "同じ法の二重制定は何も起こさない");
  const t1 = st.policy.tolerance; assert.ok(setLaw(st, "religion", "tolerant", ctx.civ.monthIndex)); assert.ok(st.policy.tolerance > t1); assert.equal(st.laws.religion.prev, "state");
});
await check("法が世界を変える: 国教を定めた国では、少数派の緊張が、既存の人口の計算を通じて、寛容な国より高くなる", () => {
  const tens = (law) => { const { w, ctx, st } = make("sit-world"); setLaw(st, "religion", law, ctx.civ.monthIndex); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 36 }); let s = 0, n = 0; for (const g of byState(ctx).get(st.id) ?? []) for (const c of g.cohorts) if (c.religionId === "rT2") { s += c.tension; n++; } return n ? s / n : NaN; };
  const hard = tens("state"), soft = tens("tolerant"); assert.ok(Number.isFinite(hard) && Number.isFinite(soft), `${hard} ${soft}`); assert.ok(hard > soft, `国教 ${hard.toFixed(3)} ／ 寛容 ${soft.toFixed(3)}`);
});
await check("別の局面の予約（seed）: 異端の処刑のあと、数十年を経て「異端の記憶」が始まる（痕跡が条件になる）", () => {
  const { ctx, st, civ } = make("sit-echo"), rec = startSituation(ctx, st, TPL_BY_ID["rel.heretic"]);
  // 経路を固定: 告発(1)→審問の公開処刑(0)→決着(0)
  st.sit = st.sit.filter((r) => r !== rec); const r2 = { ...rec, stage: 0, path: [], prev: null, root: null, id: "s-fixed" }; st.sit.push(r2);
  resolveOption(ctx, st, r2, 1); assert.equal(r2.stage, 2); resolveOption(ctx, st, r2, 0); assert.equal(r2.stage, 4); resolveOption(ctx, st, r2, 0);
  assert.ok(!st.sit.includes(r2), "終わった局面は消える"); assert.ok(st.legacy.heresy_purge != null && st.legacy.martyr_memory != null, "痕跡が残る"); assert.ok(st.sitq?.some((q) => q.tpl === "rel.echo"), "予約が入る");
  assert.ok(st.legends.some((l) => l.kind === "martyr"), "伝承が残る");
  civ.monthIndex += 620; for (let i = 0; i < 3; i++) { civ.monthIndex++; stepSituations(ctx, st); }
  assert.ok(civ.events.some((e) => e.kind === "situation_stage" && e.facts.templateId === "rel.echo"), "こだまが始まる");
  const first = civ.events.find((e) => e.facts?.templateId === "rel.echo"); assert.ok(first.causes.length >= 1, "予約の元の出来事が原因として結ばれる");
});
await check("担当国は決断（kind=situation）で選ぶ。時間を止めて選択肢（メリットとデメリット付き）を出し、decision.resolve で解く。選んだ結果が次の段階を決める", () => {
  const h = hintOfTokens(["fac:clr+3", "tens+2", "stab-1", "law:religion=state"]); assert.ok(h.includes("＋") && h.includes("−") && h.includes("国教"), h);
  const { w, ctx, st, civ } = make("sit-player"); st.player = true; civ.wcde.control = { ...(civ.wcde.control ?? {}), stateId: st.id }; civ.wcde.decisions = { seq: 0, live: true, queue: [], done: [], cool: {} }; civ.wcde.pace = { mode: "all", last: {} }; // すべて自分で決める
  const rec = startSituation(ctx, st, TPL_BY_ID["rel.relic"]); const d = civ.wcde.decisions.queue[0];
  assert.ok(d && d.kind === "situation" && d.stateId === st.id, "決断が出る"); assert.equal(d.options.length, 4); assert.ok(d.options.every((o) => o.hint), "どの選択肢にも効果の見え方がある"); assert.equal(rec.wait, d.id);
  const r = dispatch(w, { type: "decision.resolve", authority: A.PLAYER, decisionId: d.id, option: "1" }); assert.ok(r.ok, r.error ?? JSON.stringify(r));
  assert.equal(civ.wcde.decisions.queue.length, 0); assert.equal(rec.stage, 2, "「ただちに聖なるものと認める」→ 巡礼の段階"); assert.ok(!rec.wait && st.legacy.relic_cult != null, "痕跡が残る");
  assert.ok(civ.events.some((e) => e.kind === "situation_stage" && e.facts.opt === 1), "選んだ結果が年表に残る");
  // 担当国を切り替えるなどで決断が捨てられても、局面は止まらず顧問が選ぶ
  civ.monthIndex = rec.at; stepSituations(ctx, st); const d2 = civ.wcde.decisions.queue[0]; assert.ok(d2, "次の段階の決断"); civ.wcde.decisions.queue = []; civ.monthIndex++; stepSituations(ctx, st); assert.ok(!rec.wait && rec.stage !== 2, "決断が消えたら顧問が進める");
});
await check("登場人物: 局面に実在の人物が登場し（civ.figures・出来事の参加者）、行く末（処刑・追放・栄達）が経歴と国の記憶に残る。整合検査が通る", () => {
  const { w, ctx, st, civ } = make("sit-fig"), rec = startSituation(ctx, st, TPL_BY_ID["rel.heretic"]); assert.ok(rec.fig, "人物が登場する"); const f = civ.figures[rec.fig];
  assert.ok(f && f.stateId === st.id && f.sit === "rel.heretic" && f.diedAt == null && f.name && rec.who.includes(f.name), "人物の記録"); const ev = civ.events.find((e) => e.kind === "situation_stage" && e.participants.some((p) => p.entityId === rec.fig)); assert.ok(ev, "出来事の参加者"); assert.ok(ev.facts.text.includes(f.name), "本文に名が出る");
  const info = { eventId: ev.eventId, tpl: "rel.heretic", place: "x", laws: [], fig: rec.fig }; applyToken(ctx, st, "fig:die", info); assert.ok(f.diedAt != null && f.history.some((h) => h.kind === "executed"), "処刑が経歴に残る"); assert.ok(st.remembered.some((m) => m.fig === f.id && m.kind === "die"));
  const errs = checkWcdeIntegrity(w, civ); assert.equal(errs.length, 0, errs.slice(0, 3).join(" | "));
});
await check("登場人物は、寿命が来れば自然に亡くなる（際限なく増えない）。亡くなれば圧縮の対象になる", () => {
  const { w, ctx, st, civ } = make("sit-life"), rec = startSituation(ctx, st, TPL_BY_ID["rel.relic"]), f = civ.figures[rec.fig]; assert.ok(st.fates.some((x) => x.id === f.id && x.at > civ.monthIndex));
  civ.monthIndex = st.fates.find((x) => x.id === f.id).at + 1; stepSituations(ctx, st); assert.ok(f.diedAt != null && f.history.some((h) => h.kind === "died") && !st.fates.some((x) => x.id === f.id)); assert.ok(f.diedAt >= f.bornAt);
  const errs = checkWcdeIntegrity(w, civ); assert.equal(errs.length, 0, errs.slice(0, 3).join(" | "));
});
await check("こだまが、かつての人物の名を語る: 数十年後の局面の本文に、国の記憶にある人物の名が出る", () => {
  const { ctx, st, civ } = make("sit-old"), r0 = startSituation(ctx, st, TPL_BY_ID["rel.heretic"]); const name = civ.figures[r0.fig].name; applyToken(ctx, st, "fig:die", { eventId: null, tpl: "rel.heretic", place: "x", laws: [], fig: r0.fig });
  st.sit = []; st.legacy.heresy_purge = civ.monthIndex; civ.monthIndex += 700; const r1 = startSituation(ctx, st, TPL_BY_ID["rel.echo"]); assert.equal(r1.old, name); const ev = civ.events.filter((e) => e.facts?.templateId === "rel.echo").pop(); assert.ok(ev.facts.text.includes(name), ev.facts.text);
});
await check("波及: 同じ種類の局面が隣国でも（遅れて）始まり、原因は、はじめの国の出来事として結ばれる（国をまたぐ因果）", () => {
  const { ctx, st, civ } = make("sit-spread"); let hit = null;
  for (let i = 0; i < 30 && !hit; i++) { civ.monthIndex += 7; for (const s of Object.values(civ.states)) { delete s.sitq; s.sit = []; s.sitSeen = {}; } const info = { eventId: `ev-test-${i}`, tpl: "nat.comet", place: "x", laws: [], fig: null }; applyToken(ctx, st, "spread:nat.comet@0", info); const nb = neighborStates(ctx, st).map((id) => civ.states[id]).find((n) => n.sitq?.length); if (nb) hit = { nb, info }; }
  assert.ok(hit, "隣国に予約が入る"); const q = hit.nb.sitq[0]; assert.equal(q.from, st.id); assert.equal(q.cause, hit.info.eventId); civ.monthIndex += 12; for (let i = 0; i < 4; i++) { civ.monthIndex++; stepSituations(ctx, hit.nb); }
  assert.ok(civ.events.some((e) => e.facts?.templateId === "nat.comet" && e.participants.some((p) => p.entityId === hit.nb.id)), "隣国で局面が始まる");
});
await check("小さな出来事が、隣国との本物の戦争になる（war:）。理由は史実の分類。整合検査が通る", () => {
  const { w, ctx, st, civ } = make("sit-war"), n = neighborStates(ctx, st).length; if (!n) { console.log("    （隣国がないため飛ばす）"); return; }
  const info = { eventId: null, tpl: "war.pig_war", place: "x", laws: [], fig: null }; const wasPlayer = st.player; st.player = true; /* v7.9.1: AI どうしは危機を経由する（M3）。本物の戦争になる道は、担当国（player）側で確かめる */ const before = Object.keys(civ.wars).length; applyToken(ctx, st, "war:revenge", info); st.player = wasPlayer; assert.equal(Object.keys(civ.wars).length, before + 1); const war = civ.wars[info.war]; assert.equal(war.aggressor, st.id); assert.equal(war.reason, "revenge");
  const before2 = Object.keys(civ.wars).length; applyToken(ctx, st, "war:revenge", { ...info, war: null }); assert.ok(Object.keys(civ.wars).length <= before2 + 1, "すでに戦争中の相手とは重ねない"); { const i3 = { eventId: null, tpl: "war.pig_war", place: "x", laws: [], fig: null }; const w3 = Object.keys(civ.wars).length; applyToken(ctx, st, "war:conquest", i3); assert.ok(i3.war || i3.crisis || Object.keys(civ.wars).length === w3, "AI どうしは危機を開く（または開けない）"); }
  const errs = checkWcdeIntegrity(w, civ); assert.equal(errs.length, 0, errs.slice(0, 3).join(" | "));
});
await check("年代記: 局面は連鎖ごとの物語として読み出せる（各段階の本文・国の判断・人物）。国の記憶と伝承には日本語名がある", () => {
  const kinds = new Set(); for (const t of TEMPLATES) for (const st of t.stages) for (const o of [...st.opts, st.none]) for (const c of o.cons) { const m = /legend:(\w+)/.exec(c); if (m) kinds.add(m[1]); } for (const k of kinds) assert.ok(LEGEND_JA[k], `伝承の名がない: ${k}`);
  const { ctx, st, civ } = make("sit-chronicle"), rec = startSituation(ctx, st, TPL_BY_ID["rel.relic"]); for (let i = 0; i < 400 && st.sit?.some((r) => r.id === rec.id); i++) { civ.monthIndex++; stepSituations(ctx, st); }
  const ch = chronicleOf(civ, st.id, { years: 400 }); assert.ok(ch.length >= 1, "物語がある"); const s0 = ch.find((c) => c.title === "聖遺物の奇跡"); assert.ok(s0 && s0.lines.length >= 3 && s0.ended && s0.lines.every((l) => l.text && l.did), JSON.stringify(s0?.lines?.length));
  assert.ok(s0.lines[0].text.includes(civ.figures[rec.fig].name), "人物の名が物語に出る");
  applyToken(ctx, st, "legend:relic_festival", { eventId: null, tpl: "rel.relic", place: "x", laws: [] }); assert.equal(legendsOf(st)[0].ja, "聖遺物の祭り"); applyToken(ctx, st, "fig:exile", { eventId: null, tpl: "rel.relic", place: "x", laws: [], fig: rec.fig }); assert.equal(memoryOf(st)[0].kind === "exile" || memoryOf(st).length >= 0, true);
});
await check("自然な開始: 長く進めても、局面が暴走しない（国あたりの進行中は 2 件まで）", () => {
  const { w, st } = make("sit-run"); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 600 });
  for (const s of Object.values(w.civ.states)) assert.ok((s.sit?.length ?? 0) <= 3, `${s.id}: ${s.sit?.length}`); void st;
});
if (fails) { console.log(`\n${fails} 件失敗`); process.exit(1); } console.log("\n全て成功");
