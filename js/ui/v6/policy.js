// 役職の効果の要約（officeSummary / officeChips / fxChips）。v7.9: 従来の国策（分野ごとの枠）は廃止し、国家行動の法・制度に統合した。
import { h, btn, pct, n0, lb } from "./common.js";
import { S, act } from "./store.js";
import { officeEffects, officeUpkeep, officeInfo, DEBUFF_JA } from "../../core/wcde/regimes.js";
import { stateFx } from "../../core/wcde/statefx.js";

const sg = (x, d = 1) =>
  (x >= 0 ? "+" : "") + (Math.round(x * 100 * 10 ** (d - 1)) / 10 ** (d - 1)).toFixed(d - 1 > 0 ? d - 1 : 0) + "%";
const KEYS = {
  tax: "税収",
  mil: "軍事",
  def: "防衛",
  stab: "安定",
  dipl: "外交",
  scout: "偵察",
  tech: "技術",
  cult: "文化",
};
export const fxChips = (fx = {}, fac = {}) => [
  ...Object.entries(KEYS)
    .filter(([k]) => fx[k])
    .map(([k, ja]) => h("span", { class: "chip" + (fx[k] < 0 ? " bad" : " good") }, `${ja} ${sg(fx[k])}`)),
  ...Object.entries(fac)
    .filter(([, v]) => v)
    .map(([k, v]) =>
      h(
        "span",
        { class: "chip" + (v < 0 ? " bad" : " good"), title: "勢力の支持の目標" },
        `${FJ[k] ?? k}の支持 ${sg(v)}`,
      ),
    ),
];
const FJ = {
  nobility: "貴族",
  clergy: "聖職者",
  merchants: "商人",
  military: "軍",
  commoners: "民衆",
  bureaucrats: "官僚",
  artisans: "職人",
  clans: "氏族",
};

/** 役職の効果の要約: 置いた数・維持費・官僚肥大・合計の効果 */
export function officeSummary(st) {
  const e = officeEffects(st, S.w.civ.monthIndex);
  if (!e.count) return null;
  const up = officeUpkeep(st) * 3,
    tax = st.pop * st.policy.tax * 0.0012 * 3;
  return h(
    "div",
    { class: "offsum" },
    h(
      "small",
      {},
      `役職 ${e.count} 件（快適な数は約 ${e.comfort} 件）・維持費 ${n0(up)} / 3か月（税収の約 ${tax > 0 ? Math.round((up / tax) * 100) : 0}%）${e.extra ? `・官僚肥大 ${e.extra} 件分（安定と民衆の支持が下がる）` : ""}`,
    ),
    h(
      "div",
      { class: "chips" },
      ...fxChips(
        { tax: e.tax, mil: e.mil, stab: e.stab, dipl: e.dipl, scout: e.scout, tech: e.tech, cult: e.cult },
        e.fac,
      ),
    ),
  );
}
export const officeChips = (id) => {
  const i = officeInfo(id);
  if (!i) return [];
  return [
    i.strong ? h("span", { class: "chip", title: "効果が大きい代わりに、維持費も重い" }, "重職") : null,
    ...fxChips(i.fx, i.fac),
    i.debuff ? h("span", { class: "chip bad", title: "欠点" }, `欠点：${DEBUFF_JA[i.debuff]}`) : null,
    h("span", { class: "chip", title: "維持費の重さ" }, "維持" + "●".repeat(Math.min(4, i.tier))),
  ].filter(Boolean);
};

