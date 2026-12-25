// v7.4.0: 州の層。細かいセル（25 万）で地形を作り、約 4,000 の州に集約して歴史を計算する。
import assert from "node:assert/strict";
import { generateWorld, validateWorld, worldHash, LAND_WATER } from "../js/core/world/worldgen.js";
import { buildProvinceWorld, assignProvinces } from "../js/core/world/province.js";
import { generateWorldPluggable } from "../js/core/world/generate.js";
import { normalizeWorldConfig } from "../js/core/wcde/config.js";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", e.message); } };
const spec = (seed) => normalizeWorldConfig({ worldSeed: seed }).config.spec;
const fine = generateWorld({ ...spec("prov-t"), resolution: { targetCells: 60000 } });
const prov = buildProvinceWorld(fine, { provinces: 3000 });
console.log("=== 州の層 ===");
await check("州の世界は、これまでの世界と同じ検証を通る（川は必ず海へ、標高と海陸が一致、初期集団は陸）", () => assert.deepEqual(validateWorld(prov), []));
await check("細かいセルはすべて、いずれかの州に属し、州ごとの一覧（CSR）と面積が合う", () => {
  const { provOf, provStart, provCells } = prov.fine; assert.equal(provCells.length, fine.mesh.cellCount); assert.equal(provStart[provStart.length - 1], fine.mesh.cellCount);
  for (let f = 0; f < provOf.length; f++) assert.ok(provOf[f] >= 0 && provOf[f] < prov.mesh.cellCount);
  let a = 0, b = 0; for (let f = 0; f < fine.mesh.cellCount; f++) a += fine.cell.areaKm2[f]; for (let p = 0; p < prov.mesh.cellCount; p++) b += prov.cell.areaKm2[p]; assert.ok(Math.abs(a - b) / a < 1e-6);
});
await check("決定性: 同じ設定から同じ州の世界になる", () => assert.equal(worldHash(buildProvinceWorld(fine, { provinces: 3000 })), worldHash(prov)));
await check("資源・川の頻度が、粗い世界（直接作った 3,000 セル）の平均に近い（±40%）", () => {
  const nat = generateWorld({ ...spec("prov-n"), resolution: { targetCells: prov.mesh.cellCount } });
  const fr = (x) => { let land = 0, river = 0; const r = Array(11).fill(0); for (let c = 0; c < x.mesh.cellCount; c++) if (x.cell.landWater[c] === LAND_WATER.LAND) { land++; river += x.cell.river[c]; for (let b = 0; b < 11; b++) if (x.cell.resource[c] & (1 << b)) r[b]++; } return { river: river / land, r: r.map((v) => v / land) }; };
  const a = fr(prov), n = fr(nat); assert.ok(Math.abs(a.river - n.river) < 0.4 * n.river + 0.01, `川 ${a.river} / ${n.river}`);
  for (const b of [0, 6, 8, 9]) assert.ok(Math.abs(a.r[b] - n.r[b]) < 0.4 * n.r[b] + 0.02, `資源 ${b}: ${a.r[b]} / ${n.r[b]}`);
});
await check("生成の入口（resolution.fineCells）から州の世界が作られ、保存した設定から同じ世界が再現される", () => {
  const s = { ...spec("prov-g"), resolution: { targetCells: 3000, fineCells: 40000 } }; const w1 = generateWorldPluggable(s); assert.ok(w1.fine && w1.fine.mesh.cellCount > 30000);
  const w2 = generateWorldPluggable(JSON.parse(JSON.stringify(w1.spec))); assert.equal(worldHash(w1), worldHash(w2));
});
await check("州の世界で歴史が進み、40 年の間に整合性の検査を通り続ける", () => {
  const { w } = createNewWorld({ worldSeed: "prov-h", spec: { resolution: { targetCells: 3000, fineCells: 40000 } } });
  assert.ok(dispatch(w, { type: "founding.delegate", authority: A.ADMIN }).ok); const r = dispatch(w, { type: "time.advance", authority: A.ADMIN, months: 480 }); assert.ok(r.ok, r.error); assert.ok(Object.keys(w.civ.groups).length > 100);
});
console.log(failed ? `${failed} 件失敗` : "全て成功"); process.exit(failed ? 1 : 0);
