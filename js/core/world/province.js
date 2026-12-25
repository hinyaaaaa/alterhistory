// v7.4.0: 州の層。地形・川・資源は細かいセル（最大 100 万。基調は 25 万）で作り、歴史の計算（人口・技術・国家）は
//   それを 3,000〜6,000 の「州」に集約した粗い世界で行う。粗い世界は、これまでの世界（mesh と cell の配列）と同じ形なので、
//   歴史の側のコードは変わらない。細かいセルは world.fine に付属物として残る（保存・ハッシュには入らない）。
//   fine.provOf[細かいセル] = 州の番号。fine.provStart / fine.provCells（CSR）= 州ごとの細かいセルの一覧。
import { buildSphereMesh, frequencyForCells, xyzToLatLon } from "./sphere-mesh.js";
import { LAND_WATER, worldHash } from "./worldgen.js";

const BIOME_N = 14;
/** 粗い世界（3,000〜4,000 セル）で、陸の州のうち資源・川を持つ割合（3 つの世界の平均） */
export const RES_TARGET = [0.10, 0.04, 0.01, 0.01, 0.043, 0.033, 0.337, 0.07, 0.457, 0.097, 0.0]; // 鉄・銅・錫・金・石炭・塩・木材・魚・石・粘土・宝石
export const RIVER_TARGET = 0.07;

/** 細かいセルごとに、いちばん近い州の中心を求める（3 次元の格子で探す）。戻り値: provOf（Int32Array） */
export function assignProvinces(fineMesh, coarseMesh) {
  const F = fineMesh.cellCount, P = coarseMesh.cellCount, fc = fineMesh.centerXYZ, cc = coarseMesh.centerXYZ;
  const G = Math.max(8, Math.round(Math.sqrt(P) * 0.9)), size = 2 / G, grid = new Map(); // 格子の一辺の長さ = size
  const key = (ix, iy, iz) => (ix * G + iy) * G + iz, idx = (v) => Math.min(G - 1, Math.max(0, Math.floor((v + 1) / size)));
  for (let p = 0; p < P; p++) { const k = key(idx(cc[p * 3]), idx(cc[p * 3 + 1]), idx(cc[p * 3 + 2])); const l = grid.get(k); if (l) l.push(p); else grid.set(k, [p]); }
  const provOf = new Int32Array(F);
  for (let f = 0; f < F; f++) {
    const x = fc[f * 3], y = fc[f * 3 + 1], z = fc[f * 3 + 2], ix = idx(x), iy = idx(y), iz = idx(z); let best = -1, bd = 9;
    for (let r = 0; r <= G; r++) {
      for (let a = Math.max(0, ix - r); a <= Math.min(G - 1, ix + r); a++) for (let b = Math.max(0, iy - r); b <= Math.min(G - 1, iy + r); b++) for (let c = Math.max(0, iz - r); c <= Math.min(G - 1, iz + r); c++) {
        if (r > 0 && Math.max(Math.abs(a - ix), Math.abs(b - iy), Math.abs(c - iz)) !== r) continue; // 外側の殻だけ
        const l = grid.get(key(a, b, c)); if (!l) continue;
        for (const p of l) { const dx = x - cc[p * 3], dy = y - cc[p * 3 + 1], dz = z - cc[p * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = p; } }
      }
      if (best >= 0 && Math.sqrt(bd) <= r * size) break; // これより外の格子は、見つけたものより必ず遠い
    }
    provOf[f] = best;
  }
  return provOf;
}

/** 細かい世界 fine を、州の世界に集約する。provinces: 州の数の目標（3,000〜6,000）。戻り値は世界（world.fine を付属物として持つ） */
export function buildProvinceWorld(fine, { provinces = 4000 } = {}) {
  const t0 = Date.now(), fm = fine.mesh, fcell = fine.cell, F = fm.cellCount;
  const mesh = buildSphereMesh(frequencyForCells(provinces)), P = mesh.cellCount, off = mesh.neighborOffsets, nb = mesh.neighborIds;
  const provOf = assignProvinces(fm, mesh);
  // 州ごとの細かいセルの一覧（CSR）
  const provStart = new Int32Array(P + 1); for (let f = 0; f < F; f++) provStart[provOf[f] + 1]++; for (let p = 0; p < P; p++) provStart[p + 1] += provStart[p];
  const fill = provStart.slice(0, P), provCells = new Int32Array(F); for (let f = 0; f < F; f++) provCells[fill[provOf[f]]++] = f;
  const A = new Float64Array(P), landA = new Float64Array(P), lakeA = new Float64Array(P), oceanA = new Float64Array(P);
  const elevL = new Float64Array(P), elevO = new Float64Array(P), fertL = new Float64Array(P), capS = new Float64Array(P), tempS = new Float64Array(P), precS = new Float64Array(P), moistS = new Float64Array(P);
  const volcS = new Float64Array(P), mtnS = new Float64Array(P), contS = new Float64Array(P), flowS = new Float64Array(P), riverN = new Int32Array(P), coastN = new Int32Array(P), landN = new Int32Array(P);
  const biomeA = new Float32Array(P * BIOME_N), resN = new Int32Array(P * 11), soilA = new Float32Array(P * 10);
  const fa = fcell.areaKm2, lw = fcell.landWater;
  for (let f = 0; f < F; f++) {
    const p = provOf[f], a = fa[f]; A[p] += a; tempS[p] += fcell.temp[f] * a; precS[p] += fcell.precip[f] * a; moistS[p] += fcell.moisture[f] * a; volcS[p] += fcell.volcanic[f] * a; mtnS[p] += fcell.mountain[f] * a; contS[p] += fcell.continent[f] * a;
    if (lw[f] === LAND_WATER.LAND) { landA[p] += a; landN[p]++; elevL[p] += fcell.elevation[f] * a; fertL[p] += fcell.fertility[f] * a; capS[p] += fcell.capacity[f]; biomeA[p * BIOME_N + fcell.biome[f]] += a; soilA[p * 10 + fcell.soil[f]] += a;
      if (fcell.river[f]) { riverN[p]++; flowS[p] += fcell.riverFlow[f]; } if (fcell.coastDist[f] <= 1) coastN[p]++;
      const r = fcell.resource[f]; for (let b = 0; b < 11; b++) if (r & (1 << b)) resN[p * 11 + b]++;
    } else if (lw[f] === LAND_WATER.LAKE) { lakeA[p] += a; biomeA[p * BIOME_N + fcell.biome[f]] += 0; } else { oceanA[p] += a; elevO[p] += fcell.elevation[f] * a; }
  }
  const mk = (T, n = P) => new T(n);
  const cell = { elevation: mk(Float32Array), landWater: mk(Uint8Array), plate: mk(Uint8Array), temp: mk(Float32Array), precip: mk(Float32Array), biome: mk(Uint8Array), soil: mk(Uint8Array), fertility: mk(Float32Array), resource: mk(Uint16Array),
    riverTo: new Int32Array(P).fill(-1), riverFlow: mk(Float32Array), river: mk(Uint8Array), basin: new Int32Array(P).fill(-1), coastDist: mk(Uint16Array), capacity: mk(Float32Array), areaKm2: mk(Float32Array), lat: mk(Float32Array), lon: mk(Float32Array),
    volcanic: mk(Float32Array), filled: mk(Float32Array), continent: mk(Float32Array), mountain: mk(Float32Array), moisture: mk(Float32Array) };
  for (let p = 0; p < P; p++) {
    const a = A[p] || 1, ll = xyzToLatLon(mesh.centerXYZ[p * 3], mesh.centerXYZ[p * 3 + 1], mesh.centerXYZ[p * 3 + 2]);
    cell.lat[p] = ll.lat; cell.lon[p] = ll.lon; cell.areaKm2[p] = A[p] || 1; cell.temp[p] = tempS[p] / a; cell.precip[p] = precS[p] / a; cell.moisture[p] = moistS[p] / a; cell.volcanic[p] = volcS[p] / a; cell.mountain[p] = mtnS[p] / a; cell.continent[p] = contS[p] / a;
    const isLand = landA[p] >= 0.5 * a, isLake = !isLand && lakeA[p] > oceanA[p] && lakeA[p] >= 0.3 * a;
    cell.landWater[p] = isLand ? LAND_WATER.LAND : isLake ? LAND_WATER.LAKE : LAND_WATER.OCEAN;
    if (isLand || isLake) {
      const la = landA[p] || 1; cell.elevation[p] = Math.max(1, landA[p] ? elevL[p] / la : 1); cell.fertility[p] = isLand ? fertL[p] / la : 0; cell.capacity[p] = isLand ? capS[p] : 0;
      let bb = 0, bv = -1; for (let b = 0; b < BIOME_N; b++) { const v = biomeA[p * BIOME_N + b]; if (v > bv) { bv = v; bb = b; } } cell.biome[p] = isLand ? bb : 13;
      let ss = 0, sv = -1; for (let b = 0; b < 10; b++) { const v = soilA[p * 10 + b]; if (v > sv) { sv = v; ss = b; } } cell.soil[p] = ss;
      if (isLand) cell.riverFlow[p] = flowS[p];
      if (isLand && coastN[p] >= Math.max(1, 0.1 * landN[p])) cell.coastDist[p] = 1;
    } else { cell.elevation[p] = Math.min(-1, oceanA[p] ? elevO[p] / oceanA[p] : -1000); cell.biome[p] = 0; }
  }
  // 資源と川: 細かいセルでは「州のどこかにある」ことが多すぎて、粗い世界の頻度（資源ごとの割合・川の割合）より大幅に多くなる。
  //   そこで、持つ割合・流量の順位が上の州から、粗い世界の頻度（3 つの世界の平均。tests/world-provinces.test.mjs で確認）の数だけに絞る
  const landP = []; for (let p = 0; p < P; p++) if (cell.landWater[p] === LAND_WATER.LAND) landP.push(p);
  for (let b = 0; b < 11; b++) { const k = Math.round(RES_TARGET[b] * landP.length); if (!k) continue; const L = landP.filter((p) => resN[p * 11 + b] > 0).sort((x, y) => resN[y * 11 + b] / landN[y] - resN[x * 11 + b] / landN[x] || x - y); for (let i = 0; i < Math.min(k, L.length); i++) cell.resource[L[i]] |= 1 << b; }
  { const k = Math.round(RIVER_TARGET * landP.length); const L = landP.filter((p) => riverN[p] > 0).sort((x, y) => flowS[y] - flowS[x] || x - y); for (let i = 0; i < Math.min(k, L.length); i++) cell.river[L[i]] = 1; }
  // 海岸からの距離（州の単位）。細かい海岸で 1 になった州は 1 のまま
  const dist = new Int32Array(P).fill(-1), q = []; for (let p = 0; p < P; p++) if (cell.landWater[p] !== LAND_WATER.LAND) { dist[p] = 0; q.push(p); }
  for (let h = 0; h < q.length; h++) { const c = q[h]; for (let k = off[c]; k < off[c + 1]; k++) { const n = nb[k]; if (dist[n] < 0) { dist[n] = dist[c] + 1; q.push(n); } } }
  for (let p = 0; p < P; p++) if (cell.landWater[p] === LAND_WATER.LAND) cell.coastDist[p] = Math.min(cell.coastDist[p] === 1 ? 1 : 65535, Math.max(1, dist[p] < 0 ? 16 : dist[p]));
  // 川の流路: 海から標高の低い順に広げる（優先度つきの洪水）。各州の riverTo は、そこへ流れ込む先（海へ必ず着く）
  const heap = [], pk = new Float64Array(P).fill(Infinity), seen = new Uint8Array(P);
  const push = (c, k) => { heap.push(c); pk[c] = k; let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (pk[heap[j]] <= pk[heap[i]]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && pk[heap[l]] < pk[heap[m]]) m = l; if (r < heap.length && pk[heap[r]] < pk[heap[m]]) m = r; if (m === i) break; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } } return top; };
  for (let p = 0; p < P; p++) if (cell.landWater[p] === LAND_WATER.OCEAN) { seen[p] = 1; cell.filled[p] = cell.elevation[p]; push(p, cell.elevation[p]); }
  while (heap.length) { const c = pop(); for (let k = off[c]; k < off[c + 1]; k++) { const n = nb[k]; if (seen[n]) continue; seen[n] = 1; cell.riverTo[n] = c; cell.filled[n] = Math.max(cell.elevation[n], cell.filled[c]); push(n, cell.filled[n]); } }
  for (let p = 0; p < P; p++) { let b = p; while (cell.riverTo[b] >= 0 && cell.landWater[b] !== LAND_WATER.OCEAN) b = cell.riverTo[b]; cell.basin[p] = b; }
  // 初期集団: 細かいセルの位置を、州に直す（州に 1 つ。陸の州のみ）
  const used = new Set(), populations = []; for (const pop of fine.entities.populations) { const p = provOf[pop.cell]; if (cell.landWater[p] !== LAND_WATER.LAND || used.has(p)) continue; used.add(p); populations.push({ ...pop, cell: p, lat: cell.lat[p] * 180 / Math.PI, lon: cell.lon[p] * 180 / Math.PI }); }
  const spec = { ...fine.spec, resolution: { targetCells: P, fineCells: F } };
  const world = { spec, mesh, cell, entities: { populations }, stats: fine.stats, timings: { ...(fine.timings ?? {}), provinceMs: Date.now() - t0 }, hash: "" };
  world.hash = worldHash(world);
  Object.defineProperty(world, "fine", { value: { mesh: fm, cell: fcell, provOf, provStart, provCells, spec: fine.spec }, enumerable: false, writable: true, configurable: true });
  return world;
}
