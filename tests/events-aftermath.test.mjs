// v7.12 M7: 災厄後の世界（壊れ方・技術の選別・文字や建造物の損失・5 つの段階・災厄から生まれる宗教・エンゲル教）。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { aftermathOf, keeperSet, religionCountFor, autoSeverity, ENGEL_NAME } from "../js/core/wcde/aftermath.js";
import { lettersOf } from "../js/core/wcde/letters.js";
import { TECH, TECHS, emergenceTech } from "../js/core/civ/tech.js";
import { iterRecords } from "../js/core/civ/archive.js";
import { obsidianFiles, validateVault } from "../js/io/obsidian.js";
let fails = 0; const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { fails++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")); } };
console.log("=== v7.12 災厄後の世界 ===");
const R = createNewWorld({ worldSeed: 31, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w, civ = w.civ;
dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 4200 }).ok);
const hasEvent = (f) => { for (const e of iterRecords(civ)) if (f(e)) return true; return false; };
const known = () => Object.values(civ.groups).reduce((a, g) => a + Object.keys(g.tech.known).length, 0), cat = (extra) => dispatch(w, { type: "creator.catastrophe", authority: A.CREATOR, name: "試験の災厄", recoveryYears: 80, ...extra });

await check("入力の検査: 壊れ方は 0〜100%・宗教の数は 1〜3 だけ。自動の値と宗教の数の目安", () => {
  assert.ok(!cat({ mortality: 0.3, severity: { institutions: 2, memory: 0, cities: 0, land: 0 } }).ok); assert.ok(!cat({ mortality: 0.3, severity: { institutions: 0.5 } }).ok); assert.ok(!cat({ mortality: 0.3, religionCount: 4 }).ok); assert.ok(!cat({ mortality: 0.3, religionCount: 0 }).ok);
  assert.equal(religionCountFor(0.1), 1); assert.equal(religionCountFor(0.4), 2); assert.equal(religionCountFor(1), 3); const s = autoSeverity(1); assert.ok(s.memory <= 1 && s.institutions <= 1);
});
const tierCount = (lo, hi) => { let n = 0; for (const g of Object.values(civ.groups)) for (const k of Object.keys(g.tech.known)) { const t = TECH[k]; if (t && t.tier >= lo && t.tier <= hi) n++; } return n; };
const L = lettersOf(civ), pre = { low: tierCount(1, 2), high: tierCount(4, 9), known: known(), scripts: Object.keys(L.scriptOf).length, keepers: keeperSet(civ).size, rels: Object.keys(civ.religions).length };
let cid = null, res = null;
await check("100% 未満の災厄: 技術は選別されて一部だけ失われ、担い手のいる集団では「書物に残る」。文字・建造物が失われる", () => {
  res = cat({ mortality: 0.5, severity: { institutions: 1, memory: 1, cities: 1, land: 0.5 }, religionCount: 3 }); assert.ok(res.ok, JSON.stringify(res)); cid = aftermathOf(civ).list.at(-1).id; assert.ok(cid);
  const after = known(); assert.ok(after < pre.known, "技術が失われた"); assert.ok(after > pre.known * 0.35, `残りすぎ/失いすぎ ${after}/${pre.known}`);
  let rec = 0, lostAll = 0; for (const g of Object.values(civ.groups)) for (const v of Object.values(g.tech.lost)) { if (v === "recorded") rec++; if (v === true) lostAll++; } assert.ok(rec + lostAll > 0);
  if (pre.keepers > 0) assert.ok(rec > 0, `担い手 ${pre.keepers} なのに記録つきが無い`);
  const keepLow = tierCount(1, 2) / pre.low, keepHigh = pre.high ? tierCount(4, 9) / pre.high : 0; assert.ok(keepLow >= 0.85, `実用の土台は残る ${keepLow}`); if (pre.high >= 20) assert.ok(keepHigh < keepLow, `複雑な技術ほど失われる ${keepHigh} < ${keepLow}`);
  if (pre.scripts >= 4) assert.ok(Object.keys(L.scriptOf).length < pre.scripts, "文字が失われた");
  const A1 = aftermathOf(civ).list[0]; assert.equal(A1.count, 3); assert.equal(A1.severity.memory, 1); assert.ok(A1.engelDelay >= 36 && A1.engelDelay <= 96);
});
await check("災厄の 10 年後: エンゲル教が必ず生まれ、教義は決められた形（天使を崇め、神への不服従）", () => {
  assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 120 }).ok);
  const eg = Object.values(civ.religions).filter((r) => r.engel); assert.equal(eg.length, 1, "エンゲル教は 1 つだけ"); const r = eg[0], d = r.doctrine;
  assert.equal(r.name, ENGEL_NAME); assert.equal(r.noSchism, true); assert.equal(r.kind, "一神教"); assert.equal(d.theology, "monotheism"); assert.ok(d.exclusivity >= 0.9); assert.equal(d.secular, "separate");
  const angels = r.pantheon.filter((g) => g.rank === "high"), def = r.pantheon.filter((g) => g.rank === "defied"); assert.ok(angels.length >= 3 && def.length === 1, "天使と、不服従の相手"); assert.equal(r.deity, angels[0].name); assert.ok(r.origin.catastropheId === cid && r.origin.type === "engel", JSON.stringify({ origin: r.origin, cid }));
  assert.ok(Object.keys(d.fixed).length >= 10, "固定されている"); assert.ok(hasEvent((e) => e.kind === "religion_founded" && e.facts?.type === "engel"), "エンゲル教の出来事");
  const believers = Object.values(civ.groups).filter((g) => g.cohorts.some((c) => c.religionId === r.id)); assert.ok(believers.length >= 1);
});
await check("災厄の 30 年後: 生まれた宗教は 1〜3（エンゲル教を含む）で、型は重ならず、型の傾向どおりの教義。エンゲル教は分派も混淆もしない", () => {
  assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 240 }).ok);
  const born = Object.values(civ.religions).filter((r) => r.origin?.catastropheId === cid); assert.ok(born.length >= 1 && born.length <= 3, `${born.length}`); assert.ok(born.some((r) => r.engel));
  const types = born.map((r) => r.origin.type); assert.equal(new Set(types).size, types.length, types.join()); assert.equal(born.length, 3, "指定した 3 つ（世界に集団が残っていれば）");
  for (const r of born.filter((x) => !x.engel)) { assert.ok(r.doctrine, r.name); const d = r.doctrine; if (r.origin.type === "penitential") assert.ok(d.war === "pacifist" && d.precepts.includes("fasting")); if (r.origin.type === "millenarian") assert.ok(d.authority === "prophet" && d.missionary >= 0.7); if (r.origin.type === "revert") assert.ok(["spirit", "ancestor"].includes(d.theology) && d.learning === "restrict"); if (r.origin.type === "relic") assert.ok(d.precepts.includes("pilgrimage") && d.secular === "theocracy"); if (r.origin.type === "acceptance") assert.ok(d.war === "pacifist" && d.precepts.includes("alms")); if (r.origin.type === "custodian") assert.ok(d.learning === "encourage" && r.org.clergy === "monastic"); }
  const eg = born.find((r) => r.engel); for (const r of Object.values(civ.religions)) { assert.notEqual(r.parent, eg.id, "エンゲル教の分派がある"); assert.ok(!(r.parents ?? []).includes(eg.id), "エンゲル教との混淆がある"); } assert.ok(!eg.schism && !eg.mixed);
  assert.ok(hasEvent((e) => e.kind === "aftermath_phase" && e.facts?.catastropheId === cid), "段階の節目の出来事");
});
await check("2 度目の災厄（100%）: エンゲル教は世界に 1 つのまま、再び広まる。技術の担い手は記録つき", () => {
  const r2 = cat({ mortality: 1, name: "二度目の災厄" }); assert.ok(r2.ok, JSON.stringify(r2)); const cid2 = aftermathOf(civ).list.at(-1).id; assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 120 }).ok);
  const eg = Object.values(civ.religions).filter((r) => r.engel); assert.equal(eg.length, 1); assert.ok((eg[0].origin.resurgedAt ?? []).length >= 1 || hasEvent((e) => e.kind === "religion_founded" && e.facts?.catastropheId === cid2 && e.facts?.type === "engel"), "再び広まった");
  assert.equal(aftermathOf(civ).list.length, 2); assert.ok(civ.wcde.ruins?.length >= 1, "旧世界の遺跡");
});
await check("書物に残る技術は、再発見が約 6 倍（記録なしの 3.3 倍の約 1.8 倍）速い", () => {
  const g = Object.values(civ.groups).find((x) => x.pop > 100), t = TECHS.find((x) => x.E != null && x.tier >= 2); assert.ok(g && t);
  const a = (g.tech.lost[t.key] = true, emergenceTech(civ, g, t)), b = (g.tech.lost[t.key] = "recorded", emergenceTech(civ, g, t)), c = (delete g.tech.lost[t.key], emergenceTech(civ, g, t));
  assert.ok(Math.abs(b / a - 1.8) < 0.01, `${b / a}`); assert.ok(Math.abs(a / c - 3.3) < 0.01, `${a / c}`); assert.ok(TECH[t.key]);
});
await check("Obsidian: 災厄で生まれた宗教（エンゲル教・不服従の相手・起源）が出て、リンク切れは 0", async () => {
  const files = []; for await (const f of obsidianFiles(w.world, civ, "試験世界", { lean: true })) files.push(f);
  const rel = files.filter((f) => /宗教\//.test(f.path) && String(f.data).includes(ENGEL_NAME)); assert.ok(rel.length >= 1, "エンゲル教のページ"); assert.ok(rel.some((f) => String(f.data).includes("不服従の相手") && String(f.data).includes("分派しない")));
  assert.deepEqual(validateVault(files, "試験世界"), []);
});
console.log(fails ? `\n${fails} 件失敗` : "\n全て成功"); process.exit(fails ? 1 : 0);
