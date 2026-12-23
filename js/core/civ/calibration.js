// v6.8.0: 世界の較正（史実の規模に合わせる）。純粋ロジック（乱数・時刻・DOM 非依存）。
//   世界の年 0 を「国家形成の起点」（史実の紀元前 3000 年ごろ・約 1,400 万人）とし、年 5000 を現代（約 61 億人・現代技術がほぼ解放済み）に対応させる。
//   ・人口: 技術による収容力（techfx.densityMult）が本体。それが目標の曲線から大きく外れたときだけ、世界全体の係数 civ.popTrim を年に 1 度ゆっくり補正する（0.3〜3 倍）。
//   ・技術: 発見された技術の数が目標から外れると、発生率に掛ける係数 civ.techPace を年に 1 度補正する（0.15〜10 倍。tech.js の accel が掛ける）。
//   ・どちらも deadband（許容幅）の内側では何もしない。創造主の災厄などで大きく落ちたときの回復を、補正が不自然に早めすぎないようにする。
import { LAND_WATER } from "./world-consts.js";

const EARTH_LAND_KM2 = 149.8e6;
/** 史実の世界人口（McEvedy & Jones ほか）。[世界の年, 人口]。年 0=紀元前 3000 年、年 3000=紀元 0 年、年 5000=2000 年 */
export const POP_CURVE = Object.freeze([[0, 14e6], [1000, 27e6], [2000, 50e6], [2500, 100e6], [3000, 230e6], [3500, 235e6], [4000, 270e6], [4300, 400e6], [4500, 460e6], [4700, 600e6], [4800, 990e6], [4900, 1650e6], [4950, 2500e6], [5000, 6100e6]]);
/** 発見された技術の目標数（未来を除く）。v7.1.0: 木が 500 項目＋軍事（未来を除き 487）になったので、旧版の曲線（166 のうち）を、木の大きさの比で引き伸ばす。年 5000 で 9 割以上。 */
import { TREE } from "./techtree.js";
const TECH_BASE = [[0, 23], [1000, 33], [2000, 48], [3000, 62], [4000, 74], [4300, 83], [4600, 98], [4800, 118], [4900, 134], [4950, 146], [5000, 154]];
const NON_FUTURE = TREE.filter((t) => t.stage < 12).length, K = NON_FUTURE / 166;
export const TECH_CURVE = Object.freeze(TECH_BASE.map(([y, v]) => [y, Math.round(v * K)]));

const interp = (pts, y, logY) => {
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) { const [x1, v1] = pts[i], [x0, v0] = pts[i - 1]; if (y <= x1) { const t = (y - x0) / (x1 - x0); return logY ? Math.exp(Math.log(v0) + t * (Math.log(v1) - Math.log(v0))) : v0 + t * (v1 - v0); } }
  const [xl, vl] = pts[pts.length - 1]; return logY ? vl * (1 + 0.3 * Math.min(1, (y - xl) / 5000)) : vl; // 年 5000 以降はゆっくり（+30% まで）
};
export const targetPop = (year) => interp(POP_CURVE, year, true);
export const targetTechCount = (year) => interp(TECH_CURVE, year, false);

const landCache = new WeakMap();
/** 世界の陸の面積（km²）。世界ごとに 1 度だけ計算する（派生データ） */
export function landKm2(world) { let v = landCache.get(world); if (v == null) { v = 0; const c = world.cell, n = world.mesh.cellCount; for (let i = 0; i < n; i++) if (c.landWater[i] === LAND_WATER.LAND) v += c.areaKm2[i]; landCache.set(world, v); } return v; }

/** 技術の列（col）ごとの、史実の時代に対応する目標の年（世界の年）。この年を過ぎても発見されていない技術は、発生率が上がる（遅れた分だけ。起点の技術が遅れると、その先の系統が丸ごと止まるため） */
export const COL_TARGET_YEAR = Object.freeze({ 0: 0, 1: 0, 2: 0, 3: 200, 4: 900, 5: 1800, 6: 2600, 7: 3200, 8: 3900, 9: 4300, 10: 4700, 11: 4850, 12: 4930, 13: 4970, 14: 4960, 15: 4975, 16: 4990, 17: 5000, 18: 5040, 19: 5080 });
/** 遅れの係数（1〜60）。目標の年から 150 年遅れるごとに加速が増す（二次）。先史（年 < 0）は 1 */
export const lateBoost = (year, col) => { if (year >= 5000) return 1; /* 5000 年以降は暦年へ追いつかせない */ const late = (year - (COL_TARGET_YEAR[col] ?? 5000)) / 150; return late <= 0 ? 1 : Math.min(60, 1 + late * late * 2); };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const POP_DEADBAND = [0.7, 1.4], TECH_DEADBAND = [0.85, 1.15];
/** 先史の終わり（年 0）に、世界の人口を史実の起点（約 1,400 万人 × 陸の面積比）へそろえる（v6.8.0）。
 *  先史の人口はシードと解像度で 100 万〜1,000 万人台にばらついた（解像度が違うと 7 倍の差）。各集団の人口と収容力の係数（popTrim）を同じ倍率で掛けるので、飢饉や急な増減は起きない。倍率は 0.25〜20 */
export function calibrateStart(world, civ) {
  let pop = 0; for (const id in civ.groups) pop += civ.groups[id].pop; if (pop <= 0) return 1;
  const f = clamp((targetPop(0) * (landKm2(world) / EARTH_LAND_KM2)) / pop, 0.25, 20);
  for (const id in civ.groups) civ.groups[id].pop *= f;
  civ.popTrim = Math.round(f * 1000) / 1000; return f;
}
/** 年 1 回（毎年 1 月）。世界の人口と発見数を目標へ寄せる。WCDE の世界だけ */
export function stepCalibration(ctx) {
  const { world, civ } = ctx; if (!civ.options?.wcde) return;
  const year = civ.date.year; if (year < 0) return;
  let pop = 0; for (const id in civ.groups) pop += civ.groups[id].pop;
  const target = targetPop(year) * (landKm2(world) / EARTH_LAND_KM2), r = pop / Math.max(1, target);
  let trim = civ.popTrim ?? 1;
  // v6.10.1: 収容力は目標の 40 年先を見て先に広げる（近代の急な伸びに、増加率が追いつけず年 5000 で目標の約 56% だった）。上限も 20→60 倍へ
  const ahead = targetPop(year + 40) * (landKm2(world) / EARTH_LAND_KM2), ra = pop / Math.max(1, ahead);
  if (r < POP_DEADBAND[0] || r > POP_DEADBAND[1] || ra < 0.8) trim = clamp(trim * Math.pow(1 / Math.max(0.05, Math.min(r, ra * 1.2)), 0.1), 0.02, 60);
  civ.popTrim = Math.round(trim * 1000) / 1000;
  // 目標を大きく下回るあいだは、増加率にも押し上げ（1〜2.5 倍）を掛ける。上回れば戻す
  let push = civ.popPush ?? 1; const goalPush = r < 0.85 ? clamp(Math.pow(0.85 / Math.max(0.05, r), 0.8), 1, 2.5) : 1;
  push = clamp(push + (goalPush - push) * 0.3, 1, 2.5); civ.popPush = Math.round(push * 1000) / 1000;
  const have = Object.keys(civ.techWorld).length, want = targetTechCount(year), q = (want + 3) / (have + 3);
  let pace = civ.techPace ?? 1;
  // v7.11.1: 補正を「積分型」にした。旧版は q³ へ近づけるだけ（比例）で、係数 0.3 のまま目標を 3 割超えて平衡し、年 4000 で 293 件（目標 217）に達していた。
  //   許容幅の外では、係数を毎年その乗数だけ掛け続ける（超過が解消するまで効き続ける）。幅の内では何もしない（旧版は 1 へ戻していた）
  if (q < TECH_DEADBAND[0] || q > TECH_DEADBAND[1]) pace = clamp(pace * clamp(Math.pow(q, 0.3), 0.85, 1.2), 0.05, 10);
  civ.techPace = Math.round(pace * 1000) / 1000;
}
