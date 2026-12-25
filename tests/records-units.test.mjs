// 単体の小さな検査: 分派の名・治世の台帳・台帳の記事・事物と遺物
import assert from "node:assert/strict";
import { sectName, religionRoot } from "../js/core/wcde/domains/naming.js";
import { noteReign } from "../js/core/civ/reigns.js";
import { regnalOf } from "../js/core/wcde/domains/naming.js";
import { createNewWorld } from "../js/core/wcde/world.js";
import { buildLedger } from "../js/core/civ/ledger.js";
import { buildArticle } from "../js/core/civ/article.js";
import { stepLore } from "../js/core/civ/lore.js";

{
for (const root of ["アカ教", "アカ信仰", "アカの道", "アカの教え"]) {
  assert.equal(religionRoot(root), root);
  assert.equal(sectName(root, "イロ"), `${root}イロ派`);
  assert.equal(sectName(sectName(root, "イロ"), "ウミ"), `${root}ウミ派`, "派は重ねない");
}
console.log("OK   分派の名は、元の名に派を 1 つだけ付ける");
}

{
const civ = { monthIndex: 0 }, st = { names2: true, polity: "x", leader: { name: "ア ベ", bornAt: -300 } };
noteReign(civ, st, "建国"); st.leader.name = "ウ ベ"; noteReign(civ, st, "建国");
assert.equal(st.reigns.length, 1);
civ.monthIndex = 120; st.leader = { name: "カ ベ", bornAt: -100 }; noteReign(civ, st); noteReign(civ, st);
assert.deepEqual(st.reigns.map((r) => [r.seq, r.from, r.to]), [[1, 0, 120], [2, 120, null]]);
assert.equal(regnalOf(st, "ノテイ ガガトナ", () => 0).name, "ノテイ ガガトナ");
const old = { polity: "x", leader: { name: "a" } }; noteReign(civ, old); assert.equal(old.reigns, undefined);
console.log("OK");
const { epithetOf, kinOf } = await import("../js/core/civ/reigns.js");
assert.equal(st.reigns[0].end, "交代");
assert.equal(epithetOf({ from: 0, to: 480 }, 0), "長治の");
assert.equal(kinOf({ parents: ["p"] }, { figureId: "p" }), "先代の子");
console.log("OK2");
const { closeReign } = await import("../js/core/civ/reigns.js");
const { relationOf } = await import("../js/core/civ/kinship.js");
closeReign(civ, st); assert.equal(st.reigns.at(-1).end, "滅亡");
assert.equal(relationOf({ a: { parents: ["p"] }, b: { parents: ["p"] } }, "a", "b"), "きょうだい");
console.log("OK3");
const { grammarOf, displayName } = await import("../js/core/civ/name-grammar.js");
const c2 = { languages: { a: {}, b: { parent: "a" } } }, ga = grammarOf(c2, "a"), gb = grammarOf(c2, "b");
assert.equal(Object.keys(ga).filter((k) => ga[k] !== gb[k]).length, 1);
assert.equal(displayName({ given: "ア", mark: "ベ" }, { order: "mark-first", join: "＝" }), "ベ＝ア");
console.log("OK grammar");
}

{
const { w } = createNewWorld({ worldSeed: "a", spec: { resolution: { targetCells: 2000 } } });
const ledger = buildLedger(w.civ);
assert.ok(ledger.size > 0);
let lines = 0;
for (const id of [...ledger.keys()].slice(0, 50)) {
  for (const s of buildArticle(w.civ, ledger, id, (m) => `${m}`)) for (const l of s.lines) { lines++; for (const p of l) if (p.ref) assert.ok(ledger.has(p.ref)); }
}
assert.ok(lines > 0);
console.log("OK", ledger.size, lines);
const { titlesOf } = await import("../js/core/civ/titles.js");
const s = Object.values(w.civ.states)[0];
if (s) { assert.equal(titlesOf(w.civ, s, 1).ruler, titlesOf(w.civ, s, 1).ruler); assert.notEqual(titlesOf(w.civ, s, 1).ruler, titlesOf(w.civ, s, 3).ruler); }
console.log("OK titles");
}

{
const { w } = createNewWorld({ worldSeed: "a", spec: { resolution: { targetCells: 2000 } } });
const civ = w.civ; let n = 0; const ids = { next: (k) => `${k}_t${n++}` };
const st = { id: "s_t", name: "国", names2: true, techAdopted: {}, leader: { name: "ア・ベ" }, reigns: [{ seq: 1, from: 0, name: "ア・ベ" }] };
civ.states[st.id] = st; civ.monthIndex = 120;
stepLore({ civ, ids }, st);
const types = Object.values(civ.lore).map((x) => x.type);
assert.ok(types.includes("building") && types.includes("relic"), types.join());
assert.ok([...buildLedger(civ).values()].some((x) => x.kind === "遺物"));
console.log("OK lore");
}
