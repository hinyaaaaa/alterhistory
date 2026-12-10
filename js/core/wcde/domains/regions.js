// v7.5 A 分野: 地方名。州（粗い世界のセル）に、地形・川・山・海から、文化・言語に合う自然な地方名を付ける。
//   名前は世界の種・州の番号・地形から決まる（決定的。同じ世界で変わらない。保存しない）。言語は、州の位置（緯度・経度の区画）から、世界に最初からある言語（先史の祖語）のどれかを選ぶ。
//   例: 「ハルタ高原」「ノスキ河谷」「ミラナ海岸」「テカロ山地」「ソヨ湾」。地図のラベル・都市のコールアウト・国家ページが使う。
import { hashSeed, rngOf } from "../../civ/civ-state.js";
import { nameFor } from "./language.js";
import { LAND_WATER } from "../../world/worldgen.js";

const { LAND, LAKE, OCEAN } = LAND_WATER;
const FOREST = new Set([3, 4, 9, 10]), DESERT = new Set([6, 7]), WET = new Set([12]), GRASS = new Set([5, 8]), COLD = new Set([1, 2]);
/** 地形の型: mountain・valley・coast・forest・desert・wetland・plain・grass・cold・highland・island・sea・bay・lake */
export function geoKindOf(world, p) {
  const c = world.cell, lw = c.landWater[p];
  if (lw === OCEAN) { const m = world.mesh; let land = 0, n = 0; for (let k = m.neighborOffsets[p]; k < m.neighborOffsets[p + 1]; k++) { n++; if (c.landWater[m.neighborIds[k]] === LAND) land++; } return land >= 2 ? "bay" : land === 1 ? "bay" : "sea"; }
  if (lw === LAKE) return "lake";
  const b = c.biome[p];
  if ((c.mountain?.[p] ?? 0) > 0.35 || b === 11) return "mountain";
  if (c.river[p]) return "valley";
  if (c.coastDist[p] <= 1) return "coast";
  if (WET.has(b)) return "wetland"; if (FOREST.has(b)) return "forest"; if (DESERT.has(b)) return "desert"; if (COLD.has(b)) return "cold";
  if (c.elevation[p] > 700) return "highland";
  return GRASS.has(b) ? "grass" : "plain";
}
const SUFFIX = Object.freeze({ mountain: ["山地", "連山", "山脈"], valley: ["河谷", "川流域", "川辺"], coast: ["海岸", "沿岸", "浜"], forest: ["森林", "林野", "樹海"], desert: ["砂漠", "荒野"], wetland: ["湿原", "沼沢"], plain: ["平野", "平原", "野"], grass: ["草原", "平原", "野"], cold: ["凍土", "北辺"], highland: ["高原", "高地"], sea: ["海", "大海"], bay: ["湾", "内海"], lake: ["湖", "湖沼"] });
const DIRS = Object.freeze(["北", "南", "東", "西", "上", "下", "奥", "外", "中", "大"]);
const rootsOf = (civ) => Object.values(civ.languages ?? {}).filter((l) => !l.parent && (l.phon || l.phonDropped === undefined)).map((l) => l.id).sort();
/** 州の言語: 位置の区画（緯度・経度 20 度）→ 世界にある祖語のひとつ。隣り合う州は同じ言語になりやすい */
function regionLang(civ, world, p) {
  const roots = rootsOf(civ).filter((id) => civ.languages[id].phon); if (!roots.length) return null;
  const c = world.cell, la = Math.floor((c.lat[p] + 90) / 20), lo = Math.floor((c.lon[p] + 180) / 20);
  return roots[hashSeed(civ.historySeed, "regionlang", la, lo) % roots.length];
}
/** 州の名前（地方名）。ctx は { civ, world } または civ（その場合 world を第 3 引数で渡す）。provinceId は粗い世界のセルの番号。名前を作れないときは null */
export function provinceNameOf(ctxOrCiv, provinceId, world = null) {
  const civ = ctxOrCiv?.civ ?? ctxOrCiv, w = world ?? ctxOrCiv?.world; if (!civ || !w?.cell || !Number.isInteger(provinceId) || provinceId < 0 || provinceId >= w.cell.landWater.length) return null;
  const lang = regionLang(civ, w, provinceId); if (!lang) return null;
  const r = rngOf(hashSeed(civ.historySeed, "provname", provinceId)), kind = geoKindOf(w, provinceId), word = nameFor(civ, r, lang, "place", { max: 5 }) /* v7.5.1: 言語の音を絞ったぶん、名前の長さに余裕を持たせて重なりを避ける */; if (!word) return null;
  const sfx = SUFFIX[kind], t = sfx[Math.floor(r() * sfx.length)];
  const pre = r() < 0.45 ? DIRS[Math.floor(r() * DIRS.length)] : ""; // 方位・位置の語（北ハナ平野・奥ハナ山地…）。言語の音を絞ったぶん、同じ名前が重ならないようにする
  return `${pre}${word}${t}`;
}
/** 地方名の一覧（州ごと。作業用。重いので UI は必要な州だけ provinceNameOf で引く） */
export function provinceNames(ctx, ids) { const out = {}; for (const p of ids) out[p] = provinceNameOf(ctx, p); return out; }
