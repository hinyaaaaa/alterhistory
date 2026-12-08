// v7.5 A: 命名の品質を数で確かめる。6 つの種で、戦争名・同盟名・国名・人名を出力し、同名の割合と禁止語を数える。
//   使い方: node --max-old-space-size=3500 tools/a-quality.mjs [出力先.md] [月数]
import { writeFileSync } from "node:fs";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { warNameFor, allianceNameFor, composeStateName, stateForm } from "../js/core/wcde/domains/naming.js";
import { nameGen } from "../js/core/wcde/domains/language.js";
import { WAR_REASON_JA } from "../js/core/civ/diplomacy.js";
import { hashSeed, rngOf } from "../js/core/civ/civ-state.js";

const SEEDS = ["qa-1", "qa-2", "qa-3", "qa-4", "qa-5", "qa-6"], MONTHS = Number(process.argv[3] ?? 700), out = process.argv[2] ?? "docs/handoff/NAMING_QUALITY.md";
const BANNED = /征討戦争|市国|部族$|帝国帝国|王国王国|共和国共和国|undefined|null|NaN/;
const REASONS = Object.keys(WAR_REASON_JA).filter((r) => r !== "conquest");
const wars = [], alliances = [], states = [], persons = [], eras = ["古代（年 300）", "中世（年 3900）", "近世（年 4700）", "近代（年 5200）"], YEARS = [300, 3900, 4700, 5200];
for (const seed of SEEDS) {
  const R = createNewWorld({ worldSeed: seed, spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w, civ = w.civ; dispatch(w, { type: "founding.delegate", authority: A.ADMIN }); dispatch(w, { type: "time.advance", authority: A.ADMIN, months: MONTHS });
  const ids = Object.keys(civ.states).sort(), real = Object.values(civ.wars).map((x) => x.name).filter(Boolean);
  for (const n of real) wars.push({ seed, n, kind: "実際の戦争" });
  const ctx = { civ };
  // 原因別の戦争名（世界の国どうしで、仮の戦争記録から作る。実際の世界には書き込まない）
  for (let i = 0; i < Math.min(40, ids.length * 3); i++) { const a = ids[i % ids.length], d = ids[(i * 7 + 3) % ids.length]; if (a === d) continue; const reason = REASONS[i % REASONS.length], fake = { id: `qa_${seed}_${i}`, aggressor: a, defender: d, reason, startedAt: civ.monthIndex }; const gq = Object.values(civ.groups).filter((g) => g.cohorts?.length), pn = gq.length ? nameGen.place(civ, gq[(i * 5) % gq.length], rngOf(hashSeed(seed, "qa-place", i))) : null, place = i % 4 === 0 ? null : () => pn, era = i % 6; wars.push({ seed, n: warNameFor({ civ: { ...civ, wars: {} }, rng: null }, fake, place, { era }), kind: `${WAR_REASON_JA[reason]}／時代${era}` }); }
  for (let k = 0; k < 5; k++) { const kind = ["defense", "offense_defense", "trade", "counter", "military"][k], yi = (k + hashSeed(seed)) % YEARS.length, lead = ids[k % ids.length], mem = [lead, ids[(k + 1) % ids.length], ids[(k + 2) % ids.length]]; alliances.push({ seed, n: allianceNameFor({ civ: { ...civ, wcde: { alliances: { items: {} }, pacts: { items: {} } } } }, { kind, leaderId: lead, memberIds: mem.slice(0, 2 + (k % 2)), year: YEARS[yi], enemyId: ids[(k + 3) % ids.length] }), kind, era: eras[yi] }); }
  for (const id of ids.slice(0, 12)) { const s = civ.states[id]; states.push({ seed, n: s.name, era: `年 ${civ.date.year}` }); }
  const r = rngOf(hashSeed(seed, "qa-person")); const gs = Object.values(civ.groups).filter((g) => g.cohorts?.length).slice(0, 8);
  for (const g of gs) for (const era of [0, 2, 4]) { const nm = nameGen.personFull(civ, g, r, era); if (nm) persons.push({ seed, n: nm, era }); }
}
const rate = (a) => { const s = new Set(a.map((x) => x.n)); return a.length ? 1 - s.size / a.length : 0; };
const bad = (a) => a.filter((x) => BANNED.test(x.n));
const pick = (a, n) => { const step = Math.max(1, Math.floor(a.length / n)); return a.filter((_, i) => i % step === 0).slice(0, n); };
const W = pick(wars, 50), Al = pick(alliances, 30), S = pick(states, 40), P = pick(persons, 40);
const md = [`# 命名の品質（v7.5 A）`, ``, `種 ${SEEDS.join("・")}／各 ${MONTHS} か月。生成: \`node --max-old-space-size=3500 tools/a-quality.mjs\``, ``,
  `| 種類 | 総数 | 同名の割合 | 禁止語・不自然な語 |`, `|---|---|---|---|`,
  `| 戦争名 | ${wars.length} | ${(rate(wars) * 100).toFixed(1)}% | ${bad(wars).length} |`, `| 同盟名 | ${alliances.length} | ${(rate(alliances) * 100).toFixed(1)}% | ${bad(alliances).length} |`, `| 国名 | ${states.length} | ${(rate(states) * 100).toFixed(1)}% | ${bad(states).length} |`, `| 人名 | ${persons.length} | ${(rate(persons) * 100).toFixed(1)}% | ${bad(persons).length} |`, ``,
  `## 戦争名 50（原因別・文化別）`, ...W.map((x) => `- ${x.n}（${x.kind}／${x.seed}）`), ``, `## 同盟名 30`, ...Al.map((x) => `- ${x.n}（${x.kind}／${x.era}／${x.seed}）`), ``, `## 国名 40`, ...S.map((x) => `- ${x.n}（${x.era}／${x.seed}）`), ``, `## 人名 40`, ...P.map((x) => `- ${x.n}（時代 ${x.era}／${x.seed}）`), ``];
writeFileSync(out, md.join("\n"), "utf8");
console.log(JSON.stringify({ wars: wars.length, warDup: rate(wars), alliances: alliances.length, alDup: rate(alliances), states: states.length, stDup: rate(states), persons: persons.length, pDup: rate(persons), banned: bad(wars).length + bad(alliances).length + bad(states).length + bad(persons).length }));
