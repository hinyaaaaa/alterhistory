// v7.6.1: 圧力（機運）。国の状態から導く 0〜1 の値。保存しない（いつでも世界の状態から計算し直せる）。
//   出来事（局面）が起こりやすくなる土壌であり、国家行動（法・決断など）が「いま必要とされているか」を示す。
//   ・faith 信仰の対立: 少数派の人口 × その緊張
//   ・unrest 不満: 少数派を問わない緊張の人口加重と、安定度の低さ
//   ・fiscal 財政の逼迫: 国庫が人口の規模に対して乏しい
//   ・hunger 飢え: 直近 2 年に飢えた集団の割合
//   ・labor 労働の摩擦: 工業の時代に、民衆・職人の支持が低い
//   ・unity 国の一体性: 主たる文化以外の人口の割合
//   ・scale 統治の規模: 人口に対する行政の負担
//   ・knowledge 知の遅れ: 時代に比べて採用した技術が少ない
import { byState } from "../civ/spatial.js";
import { eraOf } from "./era.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const PRESS_KEYS = Object.freeze(["faith", "unrest", "fiscal", "hunger", "labor", "unity", "scale", "knowledge"]);
export const PRESS_JA = Object.freeze({ faith: "信仰の対立", unrest: "民の不満", fiscal: "財政の逼迫", hunger: "飢え", labor: "労働の摩擦", unity: "一体化への求め", scale: "統治の見直しの求め", knowledge: "知の遅れ" });
const r2 = (x) => Math.round(x * 100) / 100;

/** 国の人口構成: 宗教・文化ごとの人数。dom は最大の宗教（無ければ null） */
export function compositionOf(ctx, st) {
  const rel = new Map(), cul = new Map(); let tot = 0, tw = 0;
  for (const g of byState(ctx).get(st.id) ?? []) for (const c of g.cohorts ?? []) {
    const n = g.pop * c.share; tot += n; rel.set(c.religionId ?? "-", (rel.get(c.religionId ?? "-") ?? 0) + n); cul.set(c.cultureId ?? "-", (cul.get(c.cultureId ?? "-") ?? 0) + n);
    tw += n * c.tension;
  }
  const top = (m, skip) => { let k = null, v = 0; for (const [a, b] of m) if (a !== skip && b > v) { k = a; v = b; } return { k, v }; };
  const r = top(rel, "-"), c = top(cul, "-");
  return { tot, dom: r.k, domShare: tot ? r.v / tot : 0, minority: tot && r.k ? 1 - r.v / tot : 0, domCulture: c.k, cultureMinority: tot && c.k ? 1 - c.v / tot : 0, tension: tot ? tw / tot : 0 };
}

/** 少数派（主たる宗教以外）の緊張の人口加重平均 */
function minorityTension(ctx, st, dom) {
  let n = 0, s = 0;
  for (const g of byState(ctx).get(st.id) ?? []) for (const c of g.cohorts ?? []) if (dom && c.religionId !== dom) { const w = g.pop * c.share; n += w; s += w * c.tension; }
  return n ? s / n : 0;
}

export function pressureOf(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex, comp = compositionOf(ctx, st), era = eraOf(st), F = st.politics?.factions ?? {};
  const mt = minorityTension(ctx, st, comp.dom), pop = Math.max(1, st.pop ?? 0);
  let fam = 0, gc = 0; for (const g of byState(ctx).get(st.id) ?? []) { gc++; if (g.famineAt != null && g.famineAt >= mi - 24) fam++; }
  const lowLabor = 1 - ((F.commoners?.support ?? 0.55) * 0.5 + (F.artisans?.support ?? F.commoners?.support ?? 0.55) * 0.5);
  const techN = Object.keys(st.techAdopted ?? {}).length, want = [2, 6, 12, 20, 30, 40][Math.min(5, era)] ?? 20;
  return {
    faith: r2(clamp(comp.minority * 2.2 * (0.35 + mt))), unrest: r2(clamp(comp.tension * 0.9 + (1 - (st.stability ?? 0.5)) * 0.5)),
    fiscal: r2(clamp(1 - (st.treasury ?? 0) / (pop * 0.02 + 50))), hunger: r2(gc ? clamp((fam / gc) * 3) : 0),
    labor: r2(era >= 3 ? clamp(lowLabor * 1.6 * (0.4 + 0.2 * (era - 3))) : 0), unity: r2(clamp(comp.cultureMinority * 2)),
    scale: r2(clamp(Math.log10(pop / 20000) / 2)), knowledge: r2(clamp((want - techN) / want)),
  };
}
