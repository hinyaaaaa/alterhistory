// v7.20.0 監査: 長く進めた世界で、治世の台帳・名前・保存の往復・記事のリンクを確かめる
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { packSave, unpackSave } from "../js/core/wcde/savefile.js";
import { buildLedger } from "../js/core/civ/ledger.js";
import { buildArticle } from "../js/core/civ/article.js";

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name, String(e.message).slice(0, 600)); } };
const { w } = createNewWorld({ worldSeed: "audit-1", spec: { resolution: { targetCells: 6000 } }, magic: { enabled: false } }, { historySeed: 7 });
dispatch(w, { type: "founding.delegate", authority: A.ADMIN });
const MONTHS = Number(process.env.AUDIT_MONTHS ?? 6000), t0 = Date.now();
for (let m = 0; m < MONTHS; m += 600) assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const civ = w.civ, all = Object.values(civ.states), alive = all.filter((s) => s.alive);
console.log(`  ${MONTHS / 12}年 ${((Date.now() - t0) / 1000).toFixed(0)}秒 国=${all.length}（存続${alive.length}） 治世=${all.reduce((n, s) => n + (s.reigns?.length ?? 0), 0)}`);

check("治世に欠けと重なりがない", () => { for (const s of all) (s.reigns ?? []).forEach((r, i, a) => { assert.equal(r.seq, i + 1, s.name); if (i) assert.equal(a[i - 1].to, r.from, `${s.name} ${r.seq}`); }); });
check("仮の名の治世（人物がいない 1 か月以内の行）が残らない", () => { const ghost = all.flatMap((s) => (s.reigns ?? []).filter((r) => r.to != null && r.to - r.from <= 1 && !r.figureId).map((r) => `${s.name} ${JSON.stringify(s.reigns.slice(r.seq-2,r.seq+1))} alive=${s.alive}`)); assert.deepEqual(ghost.slice(0, 5), [], `${ghost.length}件`); });
check("治世の 9 割以上が人物に結びつく", () => { const rows = all.flatMap((s) => s.reigns ?? []), linked = rows.filter((r) => r.figureId).length; console.log(`  人物あり ${linked}/${rows.length}`); assert.ok(linked >= rows.length * 0.9); });
check("存続国の現職は国の元首と一致し、滅んだ国の治世は閉じている", () => {
  for (const s of alive) { const r = s.reigns?.at(-1); assert.ok(r, s.name); assert.equal(r.to, null, s.name); assert.equal(r.name, s.leader.name, s.name); }
  for (const s of all.filter((s) => !s.alive)) if (s.reigns?.length) assert.notEqual(s.reigns.at(-1).to, null, s.name);
});
check("名前が壊れていない（氏の重なり、部品の残り）", () => {
  const names = all.flatMap((s) => (s.reigns ?? []).map((r) => r.name)), houses = Object.values(civ.houses ?? {}).map((h) => h.name);
  const bad = names.filter((n) => /undefined|null|氏氏|(第\d+代.*){2}/.test(n)), badHouse = houses.filter((n) => /氏家|の子家|代家|undefined/.test(n));
  const single = names.filter((n) => !/[ 　・＝]|の|氏|第/.test(n.replace(/\s?\d+世$/, ""))).length;
  console.log(`  君主名 ${names.length}件中 1語=${single} / 例: ${names.slice(-5).join(" | ")}`);
  assert.deepEqual(bad.slice(0, 5), []); assert.deepEqual(badHouse.slice(0, 5), []);
});
let again;
check("保存と読み込みで治世・事物・名前の文法・位が変わらない", () => {
  const r = unpackSave(packSave(w).text); assert.ok(r.ok, JSON.stringify(r.errors)); again = r.w;
  const pick = (c) => JSON.stringify([Object.values(c.states).map((s) => [s.reigns, s.rank]), c.lore, c.nameGrammar]);
  assert.equal(pick(again.civ), pick(civ));
});
check("読み込んだ世界は同じ未来になる", () => {
  const b = unpackSave(packSave(w).text).w;
  for (const x of [again, b]) assert.ok(dispatch(x, { type: "time.advance", authority: A.ADMIN, months: 120 }).ok);
  assert.equal(JSON.stringify(again.civ.states), JSON.stringify(b.civ.states));
});
check("台帳の全種類の記事が開き、参照が切れていない", () => {
  let t = Date.now(); const ledger = buildLedger(civ), seen = {};
  console.log(`  台帳 ${ledger.size}件 ${Date.now() - t}ms`); t = Date.now();
  let n = 0;
  for (const x of ledger.values()) { if ((seen[x.kind] = (seen[x.kind] ?? 0) + 1) > 40) continue;
    for (const s of buildArticle(civ, ledger, x.id, String, w.world)) for (const l of s.lines) for (const p of l) { if (p.ref) assert.ok(ledger.has(p.ref), x.name); else assert.ok(!/undefined|NaN|\[object/.test(p), `${x.kind} ${x.name} ${s.title}: ${p}`); }
    n++; }
  console.log(`  記事 ${n}件 平均${((Date.now() - t) / n).toFixed(1)}ms ${JSON.stringify(seen)}`);
});
if (failed) process.exit(1);
console.log("OK");
