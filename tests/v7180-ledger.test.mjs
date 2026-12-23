import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { buildLedger } from "../js/core/civ/ledger.js";
import { buildArticle } from "../js/core/civ/article.js";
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
