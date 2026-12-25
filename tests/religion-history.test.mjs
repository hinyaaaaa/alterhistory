// v7.12: 宗教の深掘り（教義・神々・教団・聖地・効果）と、文字・疫病・探検と植民・建築と食文化。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { DOMAINS, validateRegistry } from "../js/core/wcde/domains/registry.js";
import { PHASE_KEYS } from "../js/core/civ/tick.js";
import { FIELD_SPECS, PRECEPTS, THEOLOGY, hasDeityName, setDoctrineField, doctrineRows } from "../js/core/wcde/domains/religion-doctrine.js";
import { relFxOf, RELFX_CAP } from "../js/core/wcde/religion-fx.js";
import { stateFx } from "../js/core/wcde/statefx.js";
import { stepContact, contactOf, PLAGUE_CAP } from "../js/core/wcde/contact.js";
import { lettersOf, LIT_CAP } from "../js/core/wcde/letters.js";
import { materialOf, WONDER_MAX } from "../js/core/wcde/material.js";
import { obsidianFiles, validateVault } from "../js/io/obsidian.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")); } };
console.log("=== v7.12 宗教の深掘りと歴史の仕組み ===");
const build = (seed, months) => { const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months }).ok); return w; };
const w = build(31, 4800), civ = w.civ, ctx = w.sim.ctx, rels = Object.values(civ.religions);

await check("台帳: 新しい領域（religion_fx・letters・contact・material）が、重なりなく登録されている", () => { assert.deepEqual(validateRegistry(PHASE_KEYS), []); for (const id of ["religion_fx", "letters", "contact", "material"]) assert.ok(DOMAINS.some((d) => d.id === id), id); });
await check("教義: すべての宗教が教義・教団・聖地を持ち、値は表にあるものだけ（自由な文章は無い）", () => {
  assert.ok(rels.length >= 2, `宗教 ${rels.length}`); for (const r of rels) { const d = r.doctrine; assert.ok(d, r.name); assert.ok(THEOLOGY[d.theology]); for (const [path, , tbl] of FIELD_SPECS) { const v = path.startsWith("org.") ? r.org[path.slice(4)] : d[path]; if (tbl) assert.ok(tbl[v], `${r.name} ${path}=${v}`); else assert.ok(v >= 0, path); } for (const k of d.precepts) assert.ok(PRECEPTS[k], k); assert.ok(!(d.precepts.includes("monogamy") && d.precepts.includes("polygyny"))); assert.ok(d.missionary >= 0 && d.missionary <= 1 && d.exclusivity >= 0 && d.exclusivity <= 1); assert.ok(Array.isArray(r.sites.holy)); }
});
await check("名前と神観の整合: 精霊・祖霊の信仰は最高神を持たず、多神・二元・一神・汎神だけが神を持つ（新しい世界）", () => { for (const r of rels) { if (r.parent || r.mixed) continue; const th = r.doctrine.theology; if (hasDeityName(th)) assert.ok(r.deity && r.pantheon.length >= 1, `${r.name} 神が無い`); else if (!r.custom) assert.equal(r.deity, null, `${r.name} は神を持たない信仰`); if (th === "spirit") assert.ok(!r.name.endsWith("教"), r.name); } });
await check("分派は親の教義を継ぎ、変わるのは 1〜3 項目だけ。原因が記録される", () => { const kids = rels.filter((r) => r.schism); for (const r of kids) { assert.ok(r.schism.changed.length >= 1 && r.schism.changed.length <= 3, r.name); assert.equal(r.doctrine.theology, civ.religions[r.parent].doctrine.theology); assert.ok(["succession", "interpretation", "translation", "politics"].includes(r.schism.cause)); assert.deepEqual(r.doctrine.fixed, {}); } assert.ok(kids.length >= 1, "分派がまだ無い"); });
await check("創造主の編集: 固定でき、範囲外・未知の値は拒否され、「auto」で固定を外せる。台帳に残る", () => {
  const r = rels.find((x) => x.doctrine.theology !== "dualism") ?? rels[0], before = civ.wcde.edits.length;
  assert.ok(dispatch(w, { type: "creator.religion.set", authority: A.CREATOR, id: r.id, path: "war", value: "holy_war" }).ok); assert.equal(r.doctrine.war, "holy_war"); assert.ok(r.doctrine.fixed.war);
  assert.ok(!dispatch(w, { type: "creator.religion.set", authority: A.CREATOR, id: r.id, path: "war", value: "zzz" }).ok); assert.ok(!dispatch(w, { type: "creator.religion.set", authority: A.CREATOR, id: r.id, path: "missionary", value: 1.5 }).ok); assert.ok(!dispatch(w, { type: "creator.religion.set", authority: A.CREATOR, id: r.id, path: "nope", value: 1 }).ok);
  assert.ok(dispatch(w, { type: "creator.religion.set", authority: A.CREATOR, id: r.id, path: "precepts.fasting", value: true }).ok); assert.ok(r.doctrine.precepts.includes("fasting")); assert.ok(dispatch(w, { type: "creator.religion.set", authority: A.CREATOR, id: r.id, path: "war", value: "auto" }).ok); assert.ok(!r.doctrine.fixed.war);
  assert.ok(civ.wcde.edits.length >= before + 3); assert.ok(!dispatch(w, { type: "creator.religion.set", authority: A.PLAYER, id: r.id, path: "war", value: "neutral" }).ok, "プレイヤーは編集できない");
  assert.ok(doctrineRows(r).length === FIELD_SPECS.length);
});
await check("効果の上限: 極端な教義でも、宗教の効果は RELFX_CAP の内側。国の補正（stateFx）は既存の上限の内側", () => {
  const ext = { doctrine: { learning: "encourage", war: "holy_war", secular: "theocracy", exclusivity: 1, precepts: ["alms", "no_usury", "polygyny", "pilgrimage", "asceticism"] } }, fake = { religions: { a: ext, b: { doctrine: { ...ext.doctrine, learning: "restrict", war: "pacifist", precepts: ["asceticism", "fasting"] } } } }, st = { stateReligion: { id: "a", clergy: "国が任命する", others: "禁じる" } };
  for (const shares of [new Map([["a", 1]]), new Map([["a", 0.3], ["b", 0.7]]), new Map([["b", 1]])]) { const f = relFxOf(fake, st, shares, 9); assert.ok(f.stab >= RELFX_CAP.stab[0] && f.stab <= RELFX_CAP.stab[1]); assert.ok(f.tax >= RELFX_CAP.tax[0] && f.tax <= RELFX_CAP.tax[1]); assert.ok(Math.abs(f.mil) <= 0.06 && Math.abs(f.tech) <= 0.08 && Math.abs(f.pop) <= 0.03 && Math.abs(f.fac.clergy) <= 0.06 && Math.abs(f.fac.merchants) <= 0.06); }
  const huge = { relFx: { stab: 0.03, tax: 0.04, mil: 0.06, tech: 0.08, fac: { clergy: 0.06 } }, litFx: { tech: 0.06 }, cntFx: { tax: 0.03, stab: 0.02 }, matFx: { stab: 0.02, tax: 0.01 } }, fx = stateFx(huge); assert.ok(fx.stab <= 0.08 && fx.tech <= 0.12 && fx.tax <= 0.15 && fx.mil <= 0.12); assert.ok(fx.stab > 0 && fx.tech > 0, "補正が効いている");
});
await check("国ごとの宗教の効果が、実際の世界で計算され、保存できる（JSON）", () => { const with_ = Object.values(civ.states).filter((s) => s.alive && s.relFx); assert.ok(with_.length >= 1, "relFx のある国が無い"); for (const s of with_) JSON.stringify(s.relFx); JSON.stringify([civ.religions, civ.wcde.letters, civ.wcde.contact, civ.wcde.material]); });
await check("文字・聖典: 文字は言語に紐づき、聖典は実在の宗教・言語を指し、口伝の信仰は聖典を持たない", () => {
  const L = lettersOf(civ); assert.ok(Object.keys(L.scripts).length >= 1, "文字がまだ無い"); for (const [lang, sid] of Object.entries(L.scriptOf)) { assert.ok(civ.languages[lang]); assert.equal(L.scripts[sid].langId, lang); }
  for (const b of Object.values(L.books)) { const r = civ.religions[b.religionId]; assert.ok(r && civ.languages[b.langId] && L.scriptOf[b.langId]); assert.equal(r.org.scripture, b.id); assert.ok(L.lit[b.langId]); assert.ok(["scripture", "prophet", "clergy", "inner"].includes(r.doctrine.authority)); if (r.doctrine.theology === "spirit" || r.doctrine.theology === "ancestor") assert.ok(["scripture", "prophet"].includes(r.doctrine.authority)); }
  for (const s of Object.values(civ.states)) if (s.litFx) assert.ok(s.litFx.tech <= LIT_CAP + 1e-9);
});
await check("疫病: 集団は 1 年に 25% を超えて減らず、人口は負にならず、感染は終わって免疫が残る", () => {
  const C = contactOf(civ), towns = Object.values(civ.settlements).sort((a, b) => b.pop - a.pop), o = towns[0], id = ctx.ids.next("plague"), mi = civ.monthIndex;
  C.plagues[id] = { id, name: "試験の疫病", bornAt: mi, origin: o.id, lethal: 0.12, spread: 0.45, infected: { [o.id]: 2 }, immune: {}, dead: 0, hitStates: {}, ended: false, eventId: null };
  const pops0 = new Map(Object.entries(civ.groups).map(([k, g]) => [k, g.pop])); let ended = false;
  for (let y = 0; y < 30 && !ended; y++) { const prev = new Map(Object.entries(civ.groups).map(([k, g]) => [k, g.pop])); civ.monthIndex += 12; stepContact(ctx); for (const [k, g] of Object.entries(civ.groups)) { const p0 = prev.get(k); if (p0 == null) continue; assert.ok(g.pop >= 0 && Number.isFinite(g.pop)); assert.ok(g.pop >= p0 * (1 - PLAGUE_CAP.lossPerYear) - 1e-6 - p0 * 0.05, `${k}: ${p0} → ${g.pop}`); } ended = C.plagues[id].ended; }
  const p = C.plagues[id]; assert.ok(ended, "30 年のうちに収まる"); assert.ok(p.dead > 0, "死者が出た"); assert.ok(Object.keys(p.immune).length >= 1, "免疫が残る"); assert.ok(pops0.size > 0);
});
await check("探検と植民: 植民団は独立した集団として生まれ、集落をもつ。出発した国の人口は減る", () => {
  const C = contactOf(civ), N = (g) => (g.tech.known.navigation = civ.monthIndex), big = Object.values(civ.states).filter((s) => s.alive && s.pop >= 20000);
  for (const g of Object.values(civ.groups)) if (g.stateId && civ.states[g.stateId]?.pop >= 20000) N(g);
  let n = 0; for (let y = 0; y < 600 && !Object.keys(C.voyages).length; y++) { civ.monthIndex += 12; stepContact(ctx); n++; }
  const vs = Object.values(C.voyages); if (!vs.length) { console.log("     （この世界では 600 回の試行で航海が起きなかった: 大きな国", big.length, "）"); return; }
  for (const v of vs) { assert.ok(civ.states[v.stateId]); assert.ok(["colony", "discovery"].includes(v.kind)); if (v.kind === "colony") { const g = civ.groups[v.groupId]; assert.ok(g && g.stateId === null && g.colony.from === v.stateId); assert.ok(g.settlementId && civ.settlements[g.settlementId]); } }
});
await check("建築・世界遺産・食文化: 建造物は実在の国・町を指し、遺産は上限の内側。食文化は戒律の禁忌を反映する", () => {
  const M = materialOf(civ); assert.ok(Object.keys(M.monuments).length >= 1, "建造物がまだ無い"); for (const m of Object.values(M.monuments)) { assert.ok(civ.states[m.stateId]); if (m.state === "standing") assert.ok(civ.settlements[m.settlementId]); }
  assert.ok(Object.values(M.monuments).filter((m) => m.wonder).length <= WONDER_MAX); for (const st of Object.values(civ.states)) if (st.matFx) assert.ok(st.matFx.stab <= 0.02 + 1e-9 && st.matFx.tax <= 0.01 + 1e-9);
  for (const x of Object.values(M.cuisines)) { assert.ok(x.staple && x.drink); assert.ok(Array.isArray(x.taboos)); }
});
await check("Obsidian: 新しい項目を出してもリンク切れが 0。宗教ページに教義の節と比較の列が出る", async () => {
  const files = []; for await (const f of obsidianFiles(w.world, civ, "試験世界", { lean: true })) files.push(f);
  const rel = files.filter((f) => /宗教\/.*系統/.test(f.path)); assert.ok(rel.length >= 1); assert.ok(rel.some((f) => String(f.data).includes("教義・神々・教団・聖地") && String(f.data).includes("神観")), "教義の節");
  const v = validateVault(files, "試験世界"); assert.deepEqual(v, [], JSON.stringify(v).slice(0, 300));
});
await check("決定論: 同じ世界・同じ月数なら、宗教の教義が一致する", () => { const a = build(5, 1800), b = build(5, 1800), pick = (x) => JSON.stringify(Object.values(x.civ.religions).map((r) => [r.id, r.name, r.doctrine, r.pantheon, r.org])); assert.equal(pick(a), pick(b)); assert.ok(Object.values(a.civ.religions).length >= 1); });
console.log(fails ? `\n${fails} 件失敗` : "\n全て成功"); process.exit(fails ? 1 : 0);
