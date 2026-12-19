// v5 M1: 人口集団・生業・集落・移住（月次）。純粋ロジック（DOM・時刻・Math.random 非依存。乱数は ctx.rng）。
// 方針: 月次で全セル（25万）を走査しない。集団（数十〜数千）とその領域（自セル＋隣接）だけを評価する。
// プレイヤーの集団は自動で移住・定住・生業転換をしない。条件が整うと「提案」（civ.proposals）を出し、命令で実行する。
import { newGroup, sortedGroupIds, hid } from "./civ-state.js";
import { makeEvent } from "./events.js";
import { settleChildState } from "./borders.js";
import { densityMult } from "./techfx.js";
import { TECH, TECHS as TECHS_ORDER, refreshCand } from "./tech.js";
import { LAND_WATER, BIOMES } from "./world-consts.js";
import { recentEventsFor, asCauses } from "./graph.js";
import { speciesOf } from "./species.js";
import { updateRoads } from "./roads.js";
import { makeSettlement, refreshSettlements, wantsNewSite, siteIdsOf, urbanPop } from "./settlements.js";

export const SUBSISTENCE = Object.freeze({ forage: "採集狩猟", pastoral: "牧畜", agriculture: "農耕", fishing: "漁撈" });
export const POP = Object.freeze({
  growthPerMonth: 0.0012, minBudPop: 160, budShare: 0.35, budCooldown: 24, budPressure: 0.85,
  settleMinPop: 250, settleMinMonths: 24, villageMin: 100, townMin: 1500, cityMin: 10000, settledShare: 0.7,
  moveRange: { forage: 9, pastoral: 14, agriculture: 7, fishing: 9 }, waterCost: 6, famineRatio: 1.3, famineGap: 60, overshootDeath: 0.002,
  noTargetBackoff: 60, territoryKm2: 14000, agriTerritoryKm2: 6000, // 集団が使う領域の広さ（km²）。セルの大きさ（世界の解像度）に依存させない
});

const cacheOf = new WeakMap();
const terrain = (world) => { // セルごとの移動コストの下地（遅延計算・世界ごとに保持）
  let t = cacheOf.get(world); if (t) return t;
  const N = world.mesh.cellCount; t = { move: new Float32Array(N).fill(-1) }; cacheOf.set(world, t); return t;
};
/** 1セル進むコスト。陸: 1＋起伏・気候の重み。水: 航海が無ければ通れない（null）。 */
export function stepCost(world, c, seafaring) {
  const w = world.cell.landWater[c];
  if (w !== LAND_WATER.LAND) return seafaring >= 1 ? POP.waterCost : null;
  const t = terrain(world); if (t.move[c] >= 0) return t.move[c];
  const cell = world.cell, b = cell.biome[c]; let k = 1;
  if (cell.mountain[c] > 0.5 || b === BIOMES.ALPINE) k += 2.5; else if (cell.mountain[c] > 0.25) k += 1;
  if (b === BIOMES.HOT_DESERT || b === BIOMES.ICE) k += 2; else if (b === BIOMES.COLD_DESERT || b === BIOMES.TUNDRA || b === BIOMES.RAINFOREST) k += 0.8;
  if (cell.river[c]) k += 0.3;
  t.move[c] = k; return k;
}

/** 生業ごとに集団が使う面積（km²）。解像度（セルの大きさ）に依存しない */
export const budgetKm2 = (subsistence) => (subsistence === "agriculture" ? POP.agriTerritoryKm2 : POP.territoryKm2);
// v6.1.0 M9: 粗い世界では1セルが領域の予算より広い。1セルに1集団しか置けないため、集団は「そのセルの人々全体」を表す（セル面積の COVER 割まで使う）。解像度で世界人口が変わらないようにする
export const COVER = 0.2;
export const cellBudgetKm2 = (world, c, subsistence) => Math.max(budgetKm2(subsistence), world.cell.areaKm2[c] * COVER);
/** セル1つの人口密度（人/km²）。生業と知識で変わる。 */
export function cellDensity(world, c, subsistence, knowledge) {
  const cell = world.cell; if (cell.landWater[c] !== LAND_WATER.LAND) return 0;
  const fert = cell.fertility[c], b = cell.biome[c], forage = 0.04 * (0.3 + fert);
  switch (subsistence) {
    case "agriculture": return Math.max(forage, (cell.capacity[c] ?? 0) / cell.areaKm2[c] * 0.6 * Math.min(1, 0.4 + 0.6 * (knowledge?.agriculture ?? 1)));
    case "fishing": return (cell.coastDist[c] <= 1 || cell.river[c]) ? 0.1 * (0.4 + 0.6 * fert) : forage * 0.5;
    case "pastoral": return (b === BIOMES.GRASSLAND || b === BIOMES.SAVANNA || b === BIOMES.COLD_DESERT || b === BIOMES.TUNDRA) ? 0.1 * (0.5 + fert) : forage * 0.6;
    default: return forage;
  }
}
/** セル1つを単独で領域にしたときの収容力（人）。移住先の採点に使う */
export const cellCapacity = (world, c, subsistence, knowledge) => cellDensity(world, c, subsistence, knowledge) * Math.min(world.cell.areaKm2[c], cellBudgetKm2(world, c, subsistence));
/** 集団の領域: 自セルから、隣接する陸セルを足して面積が territoryKm2 に届くまで（粗い世界では自セルだけ、細かい世界では数セル） */
export function territoryOf(world, c) {
  const m = world.mesh, out = [c]; let area = world.cell.areaKm2[c];
  for (let k = m.neighborOffsets[c]; k < m.neighborOffsets[c + 1] && area < POP.territoryKm2; k++) { const n = m.neighborIds[k]; if (world.cell.landWater[n] === LAND_WATER.LAND) { out.push(n); area += world.cell.areaKm2[n]; } }
  return out;
}
const ensureCells = (world, g) => g.cells ?? (g.cells = territoryOf(world, g.cell));
function occupancy(world, civ) { const occ = new Map(); for (const id in civ.groups) for (const c of ensureCells(world, civ.groups[id])) occ.set(c, (occ.get(c) ?? 0) + 1); return occ; }
export function groupCapacity(world, g, occ) { // 領域のセルを、面積予算が尽きるまで密度×面積で積算（ほかの集団と重なるセルは按分）
  let k = 0, left = cellBudgetKm2(world, g.cell, g.subsistence) * (g.span ?? 1); const tm = densityMult(g);
  for (const c of ensureCells(world, g)) { if (left <= 0) break; const a = Math.min(world.cell.areaKm2[c], left); k += cellDensity(world, c, g.subsistence, g.knowledge) * a / (occ.get(c) ?? 1); left -= a; }
  return k * tm; // v6.8.0: 技術による倍率を収容力に掛ける（旧版は計算するだけで掛けていなかった）
}

/** 起点から予算内で届く陸（航海があれば水も）の最短コスト。二分ヒープの Dijkstra（予算で範囲が限られる） */
export function reachable(world, from, budget, seafaring = 0) {
  const m = world.mesh, dist = new Map([[from, 0]]), hd = [0], hc = [from]; // 最小ヒープ（距離・セル）
  const push = (d, c) => { let i = hd.length; hd.push(d); hc.push(c); while (i > 0) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hd[i] = hd[p]; hc[i] = hc[p]; i = p; } hd[i] = d; hc[i] = c; };
  const pop = () => { const d0 = hd[0], c0 = hc[0], ld = hd.pop(), lc = hc.pop(), n = hd.length; if (n) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && hd[k + 1] < hd[k]) k++; if (hd[k] >= ld) break; hd[i] = hd[k]; hc[i] = hc[k]; i = k; } hd[i] = ld; hc[i] = lc; } return [d0, c0]; };
  while (hd.length) {
    const [d, c] = pop(); if (d > dist.get(c)) continue;
    for (let k = m.neighborOffsets[c]; k < m.neighborOffsets[c + 1]; k++) {
      const n = m.neighborIds[k], s = stepCost(world, n, seafaring); if (s == null) continue;
      const nd = d + s; if (nd <= budget && nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); push(nd, n); }
    }
  }
  return dist;
}
/** 分派・移住先の候補（空いている陸セルを、収容力と距離で採点。上位 limit 件） */
export function bestTargets(world, civ, g, occ, limit = 3) {
  const dist = reachable(world, g.cell, POP.moveRange[g.subsistence] ?? 9, g.knowledge.seafaring), out = [];
  for (const [c, d] of dist) {
    if (c === g.cell || world.cell.landWater[c] !== LAND_WATER.LAND || occ.has(c)) continue;
    const cap = cellCapacity(world, c, g.subsistence, g.knowledge); if (cap <= 0) continue;
    out.push({ cell: c, cost: d, score: cap / (1 + d * 0.35) });
  }
  out.sort((a, b) => b.score - a.score || a.cell - b.cell); return out.slice(0, limit);
}
const stageOf = (p) => (p >= POP.cityMin ? "city" : p >= POP.townMin ? "town" : "village");
const STAGE_JA = { village: "村", town: "町", city: "都市" };

/** 土地の向き不向き（v6.8.0）。農耕に向く: 肥沃で、砂漠・ツンドラ・氷・高山でない。牧畜に向く: 草原・サバンナ・寒冷砂漠・ツンドラ */
export const agriSuited = (world, c) => { const b = world.cell.biome[c]; return world.cell.fertility[c] > 0.3 && b !== BIOMES.HOT_DESERT && b !== BIOMES.COLD_DESERT && b !== BIOMES.TUNDRA && b !== BIOMES.ICE && b !== BIOMES.ALPINE && b !== BIOMES.TAIGA; };
export const pastoralSuited = (world, c) => { const b = world.cell.biome[c]; return b === BIOMES.GRASSLAND || b === BIOMES.SAVANNA || b === BIOMES.COLD_DESERT || b === BIOMES.TUNDRA || (b === BIOMES.HOT_DESERT && world.cell.fertility[c] > 0.05); };
/** 月ごとの転換の確率（NPC。プレイヤーは確率でなく、条件が整えば提案）。海辺の漁撈・遊牧は農耕へ移りにくい */
export const SHIFT_P = Object.freeze({ forageToAgri: 0.02, forageToPastoral: 0.03, fishingToAgri: 0.003, pastoralToAgri: 0.002 });
/** 転換先（なければ null）。乱数は rng()（プレイヤーは null のとき条件だけで判定する） */
export function subsistenceShift(world, g, rng, dt = 1) {
  const k = g.knowledge, cur = g.subsistence, roll = (p) => (g.player ? true : rng() < (dt === 1 ? p : 1 - Math.pow(1 - p, dt))); // dt か月分をまとめて判定
  if (cur !== "agriculture" && k.agriculture >= 1 && agriSuited(world, g.cell)) { const p = cur === "forage" ? SHIFT_P.forageToAgri : cur === "fishing" ? SHIFT_P.fishingToAgri : SHIFT_P.pastoralToAgri; if (roll(p)) return "agriculture"; }
  if (cur === "forage" && k.herding >= 1 && pastoralSuited(world, g.cell) && roll(SHIFT_P.forageToPastoral)) return "pastoral";
  return null;
}

/** 新しい集団を作る（分派・移住）。IDは ids から発行 */
/** 小さな集団が持ち出せる技術: 人口が必要規模の半分以上で、前提もすべて持ち出せるもの（創始者効果。前提の欠けた上位技術は持たない） */
function inheritTech(known, pop) { const out = {}; for (const t of TECHS_ORDER) if (known[t.key] != null && t.minPop * 0.5 <= pop && t.prereq.every((p) => out[p] != null)) out[t.key] = known[t.key]; return out; }
export function spawnGroup(civ, ids, parent, cell, pop) {
  const id = ids.next("pop"); const g = newGroup(id, { cell, pop, subsistence: parent.subsistence, species: parent.speciesId, bornAt: civ.monthIndex, knowledge: parent.knowledge, parent: parent.id });
  g.stateId = parent.stateId; g.cohorts = parent.cohorts.map((c) => ({ ...c, tension: 0 })); g.tech = { known: inheritTech(parent.tech.known, pop), prog: {}, lost: {} }; refreshCand(g); // 小さな集団は、人口が足りない技術を持ち出せない（創始者効果）
  for (const [k, v] of Object.entries({ agriculture: "agriculture", pastoralism: "herding", seafaring: "seafaring" })) g.knowledge[v] = g.tech.known[k] != null ? 1 : 0;
  civ.groups[id] = g; return g;
}
/** "6.13.0" 以上か（civ は world/ を import できないので、ここに小さく持つ） */
export const verGE = (a, b) => { const pa = String(a).split(".").map((x) => parseInt(x, 10) || 0), pb = String(b).split(".").map((x) => parseInt(x, 10) || 0); for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0); return true; };
export function foundSettlement(world, civ, ids, g, cause = null) {
  const P = world.cityPlugin ?? null, cells = ensureCells(world, g); let best = g.cell, bs = -1; // 都市プラグインは世界が持つ（generate.js が付ける。civ は world/ を直接 import しない）
  const std = (c) => world.cell.fertility[c] + (world.cell.river[c] ? 0.4 : 0) + (world.cell.coastDist[c] <= 1 ? 0.2 : 0);
  const withPlugin = (c, base) => { if (typeof P?.siteScore === "function") { try { const v = P.siteScore(world, c, { civ, group: g, base }); if (Number.isFinite(v)) return v; } catch { /* 標準へ */ } } return base; };
  if (world.siteTools?.pickSite && verGE(world.spec?.generatorVersion ?? "0", "6.13.0")) { // v6.13.0: 適地スコア（既存の集落に近い所は減点）。都市プラグインの得点があれば、それを基準にする
    const occ = new Set(Object.values(civ.settlements).map((x) => x.cell));
    const p = world.siteTools.pickSite(world, cells, occ, typeof P?.siteScore === "function" ? (w, c, base) => withPlugin(c, base) : undefined); if (p >= 0) best = p;
  } else for (const c of cells) { const s = withPlugin(c, std(c)); if (s > bs) { bs = s; best = c; } }
  if (typeof P?.settlementCell === "function") { try { const c = P.settlementCell(world, civ, g, cells, best); if (Number.isInteger(c) && cells.includes(c)) best = c; } catch { /* 標準へ */ } } // 都市プラグイン（集落のセル）
  const s = makeSettlement(civ, ids, { groupId: g.id, cell: best, pop: urbanPop(g), foundedAt: civ.monthIndex }), id = s.id; // v7.0.0: 序列・重み・名前の履歴つき
  g.settlementId = id; g.settlementIds = [id]; g.lastSiteAt = civ.monthIndex;
  makeEvent(civ, ids, { kind: "settlement_founded", title: "集落の成立", participants: [{ entityId: g.id, role: "founder" }, { entityId: id, role: "settlement" }], location: { cell: best }, why: "集団が定住の条件を満たした", causes: cause ? [{ targetId: cause, relation: "caused_by", basis: "direct" }] : [] });
  return s;
}

/** v7.0.0: 集団の周りに、衛星の集落を 1 つ新設する（既存の集落から離れた適地。順位規模則に沿って、中心より小さな重みで始まる） */
export function foundSatellite(ctx, g, occ) {
  const { world, civ, ids } = ctx, off = world.mesh.neighborOffsets, nb = world.mesh.neighborIds; g.lastSiteAt = civ.monthIndex;
  const seen = new Set([g.cell]), q = [g.cell], depth = new Map([[g.cell, 0]]); for (let h = 0; h < q.length; h++) { const x = q[h]; if (depth.get(x) >= 2) continue; for (let k = off[x]; k < off[x + 1]; k++) { const j = nb[k]; if (!seen.has(j)) { seen.add(j); depth.set(j, depth.get(x) + 1); q.push(j); } } }
  if (ctx._takenMonth !== civ.monthIndex) { ctx._taken = new Set(Object.values(civ.settlements).map((x) => x.cell)); ctx._takenMonth = civ.monthIndex; } const taken = ctx._taken, P = world.cityPlugin ?? null; // 月に 1 回だけ作る（集団ごとに全集落を走査しない）
  const base = world.siteTools?.pickSite; if (!base) return null;
  const score = typeof P?.siteScore === "function" ? (w, c, b) => { try { const v = P.siteScore(w, c, { civ, group: g, base: b }); return Number.isFinite(v) ? v : b; } catch { return b; } } : undefined;
  const c = base(world, q, taken, score); if (c < 0) return null;
  const mine = siteIdsOf(civ, g).map((id) => civ.settlements[id]), minW = mine.reduce((a, x) => Math.min(a, x.weight ?? 1), 1);
  const s = makeSettlement(civ, ids, { groupId: g.id, cell: c, pop: 0, foundedAt: civ.monthIndex, weight: Math.max(0.03, minW * 0.6), score: world.siteTools.siteScore ? world.siteTools.siteScore(world, c) : 0 });
  g.settlementIds = [...siteIdsOf(civ, g), s.id]; taken.add(c); if (occ) occ.set(c, occ.get(c) ?? 1);
  makeEvent(civ, ids, { kind: "settlement_founded", title: "新しい集落の成立", participants: [{ entityId: g.id, role: "founder" }, { entityId: s.id, role: "settlement" }], location: { cell: c }, why: "集団が増え、周りに新しい集落を開いた", facts: { settlementId: s.id, groupId: g.id } });
  return s;
}

const POP_SLICE = 12;
/** 評価の月ではない月の最小限の処理（移動の到着・定住の月数・集落の更新） */
function stepLight(ctx, g, id, occ) {
  const { world, civ, ids } = ctx, mi = civ.monthIndex;
  g.settledMonths = g.order ? 0 : g.settledMonths + 1;
  if (g.order?.type === "move" && mi >= g.order.arriveAt) { g.cell = g.order.to; g.cells = null; g.order = null; g.settledMonths = 0; g.settlementId = null; makeEvent(civ, ids, { kind: "group_moved", title: "集団の移動完了", participants: [{ entityId: g.id, role: "mover" }], location: { cell: g.cell } }); }
}
/**
 * 月次の人口更新（tick の economy_pop フェーズ）。ctx: { world, civ, ids, rng, growthMult?: (cell)=>number }
 * 返り値は無い。変更は civ（集団・集落・イベント・提案）へ直接書く。
 */
export function stepPopulation(ctx) {
  if (ctx.civ.monthIndex % 3 === 2) updateRoads(ctx.world, ctx.civ); // v7.0.0: 新しい集落を街道・航路へつなぐ。v7.5.0: 年 1 回 → 3 か月ごと（1 回の仕事量を 1/4 にして、年に 1 度の山をなくす。街道が早くできるだけで、つなぎ方は同じ）
  const { world, civ, ids, rng } = ctx, occ = occupancy(world, civ), mi = civ.monthIndex;
  // v7.4.0 軽量化（時間の間引き）: 人口・生業・定住・分派は、集団ごとに月をずらして POP_SLICE か月に 1 回だけ評価し、その間の成長をまとめて進める（dt）。
  //   移動の到着・集落の更新は毎月のまま。月 1 回の評価に比べ、成長はオイラー近似（月あたりの率が 0.1% 台なので誤差は小さい）。
  for (const id of sortedGroupIds(civ)) {
    const g = civ.groups[id]; if (!g) continue;
    if ((hid(id) + mi) % POP_SLICE !== 0) { stepLight(ctx, g, id, occ); continue; }
    const dt = POP_SLICE;
    const K = Math.max(1, groupCapacity(world, g, occ) * (g.capUntil > mi ? g.capMult : 1) * (ctx.ecoMult ? ctx.ecoMult(g) : 1) * (civ.popTrim ?? 1)), pressure = g.pop / K, gm = (ctx.growthMult ? ctx.growthMult(g.cell) : 1) * (ctx.stateMult ? ctx.stateMult(g) : 1) * speciesOf(g.speciesId, civ).growth * (civ.options.growthScale ?? 1) * (civ.popPush ?? 1);
    // 1) 人口（ロジスティック。収容力を超えると減る）。乱数は ±20%
    const noise = 0.8 + 0.4 * rng(); g.pop = Math.max(0, g.pop + dt * (g.pop * POP.growthPerMonth * (1 - pressure) * noise * gm - (pressure > 1 ? g.pop * POP.overshootDeath * (pressure - 1) : 0))); // 収容力を超えた分は、飢えで早く減る
    if (pressure > POP.famineRatio && mi - g.famineAt >= POP.famineGap) { g.famineAt = mi; if (mi - (g.famineLog ?? -9999) < 72) { /* v7.1.0: 飢えの仕組みは変えない。年表には、同じ集団につき 6 年に 1 件だけ（旧版は 5627 年の世界で 19156 件、うち 7 割が年 4500 以降） */ } else { g.famineLog = mi; makeEvent(civ, ids, { kind: "famine", title: "飢え", participants: [{ entityId: g.id, role: "sufferer" }], location: { cell: g.cell }, why: "人口が、土地の養える数を超えた", causes: asCauses(recentEventsFor(civ, [g.id], ["disaster_struck"], 36, 1), "caused_by", "strong"), effects: [{ targetId: g.id, property: "pop", before: Math.round(g.pop), after: Math.round(g.pop) }] }); } }
    if (g.pop < 5) { delete civ.groups[id]; for (const sid of siteIdsOf(civ, g)) delete civ.settlements[sid]; if (g.settlementId) delete civ.settlements[g.settlementId]; if (Array.isArray(civ.roads)) civ.roads = civ.roads.filter((r) => civ.settlements[r.a] && civ.settlements[r.b]); /* v7.0.0: 集団の全ての集落（と、つながる街道）を消す */ makeEvent(civ, ids, { kind: "group_extinct", title: "集団の消滅", participants: [{ entityId: g.id, role: "subject" }], location: { cell: g.cell }, why: "人口が5人を下回った" }); continue; }
    g.settledMonths = g.order ? 0 : g.settledMonths + 1; // 評価の間の月は stepLight が 1 ずつ足している
    // 2) 命令の進行（移動）
    if (g.order?.type === "move" && mi >= g.order.arriveAt) { g.cell = g.order.to; g.cells = null; g.order = null; g.settledMonths = 0; g.settlementId = null; makeEvent(civ, ids, { kind: "group_moved", title: "集団の移動完了", participants: [{ entityId: g.id, role: "mover" }], location: { cell: g.cell } }); }
    g.pressure = pressure; // 技術（tech.js）の条件で使う
    const c = g.cell, ce = world.cell;
    // 4) 生業の転換（v6.8.0: 土地に合うものだけが、時間をかけて転換する。農耕が広がったあとも、採集狩猟・牧畜・漁撈は土地に応じて長く残る）
    //    旧版は、知識が満ちた集団がすべて農耕へ転換し、牧畜・採集狩猟が 0 になっていた。
    const want = subsistenceShift(world, g, rng, dt);
    if (want) { if (g.player) addProposal(civ, ids, g, "change_subsistence", { subsistence: want }); else { const before = g.subsistence; g.subsistence = want; makeEvent(civ, ids, { kind: "subsistence_changed", title: `生業の転換（${SUBSISTENCE[before]}→${SUBSISTENCE[want]}）`, participants: [{ entityId: g.id, role: "subject" }], location: { cell: g.cell }, effects: [{ targetId: g.id, property: "subsistence", before, after: want }], why: "技術と土地の条件が、別の生業のほうが適する状態になった" }); } }
    // 5) 定住（集落の成立）
    if (!g.settlementId && g.subsistence !== "forage" && g.subsistence !== "pastoral" && g.pop >= POP.settleMinPop && g.settledMonths >= POP.settleMinMonths) { if (g.player) addProposal(civ, ids, g, "found_settlement", {}); else foundSettlement(world, civ, ids, g); }
    if (g.settlementId && civ.settlements[g.settlementId]) { refreshSettlements(ctx, g, true); if (wantsNewSite(civ, g, true)) foundSatellite(ctx, g, occ); } // v7.0.0（年 1 回）: 集落の人口配分・序列・名前・放棄・新設
    // 6) 分派（人口圧が高いとき）。移住は海・山・気候のコストで制限される
    if (pressure > POP.budPressure && g.pop >= POP.minBudPop * 2 && mi - g.lastBudAt >= POP.budCooldown && !g.order) {
      const targets = bestTargets(world, civ, g, occ, 3);
      if (targets.length) {
        if (g.player) addProposal(civ, ids, g, "split", { targets });
        else { const t = targets[0], moved = Math.round(g.pop * POP.budShare); g.pop -= moved; g.lastBudAt = mi; const child = spawnGroup(civ, ids, g, t.cell, moved); occ.set(t.cell, 1); for (const x of ensureCells(world, child)) occ.set(x, (occ.get(x) ?? 0) + 1); settleChildState(ctx, child, child.cells); /* v6.20.1: 親の国の領土に接していなければ、国には属さない */ makeEvent(civ, ids, { kind: "group_split", title: "集団の分派", participants: [{ entityId: g.id, role: "origin" }, { entityId: child.id, role: "offshoot" }], location: { cell: t.cell }, why: "人口の圧力が、分派の基準を超えた", causes: asCauses(recentEventsFor(civ, [g.id], ["famine", "disaster_struck"], 36, 1), "contributed_to", "plausible") }); }
      } else g.lastBudAt = mi - POP.budCooldown + POP.noTargetBackoff; // 行き先が無いなら一定期間あとに再評価（空きが無い世界での無駄な探索を避ける）
    }
  }
}
/** 提案（プレイヤー集団用）。同じ集団・同じ種類の未処理の提案は重ねない */
export function addProposal(civ, ids, g, kind, payload) {
  if (civ.proposals.some((p) => p.groupId === g.id && p.kind === kind && !p.resolved)) return;
  civ.proposals.push({ proposalId: ids.next("proposal"), date: { ...civ.date }, groupId: g.id, kind, payload, resolved: false });
}
