// v7.12: 出来事の見出しの言い回し。時代（0 部族〜4 現代）と、その出来事の理由に合わせる。
//   以前は「AがBに宣戦した」の 1 通りで、部族の時代にも宣戦布告があり、理由も題に出なかった。
//   決定的（同じ戦争なら同じ文）。乱数は使わず、戦争の ID から言い回しを選ぶ。
import { hashSeed } from "../civ/civ-state.js";

const pick = (arr, key) => arr[hashSeed("phr", key) % arr.length];
export const eraOfYear = (year) => (year < 1200 ? 0 : year < 3000 ? 1 : year < 4200 ? 2 : year < 4700 ? 3 : 4);

/** 開戦の見出し。a=攻撃側の国名、d=守る側の国名 */
export function warDeclaredTitle({ a, d, reason, pretext, year, id }) {
  const era = eraOfYear(year), k = `${id}|${reason}`;
  if (pretext === "revenge" && reason !== "revenge") return pick([`${a}が、先の戦いの報復を掲げて${d}に兵を向けた`, `${a}が失った土地と名誉の回復を求め、${d}との戦端を開いた`], k);
  if (era <= 1) {
    const T = {
      conquest: [`${a}が${d}への侵攻を始めた`, `${a}の軍が${d}の領内に攻め入った`, `${a}が${d}の土地を奪おうと兵を挙げた`],
      plunder: [`${a}が${d}への略奪の遠征に出た`, `${a}の戦士たちが${d}の集落を襲った`],
      succession: [`${a}が${d}の跡目争いに介入し、兵を挙げた`, `${a}が${d}の後継をめぐって戦端を開いた`],
      religion: [`${a}が${d}の神々を退けるべく兵を挙げた`, `${a}と${d}が、奉じる神をめぐって戦いに入った`],
      trade_route: [`${a}と${d}が、交易路をめぐって干戈を交えた`], resource: [`${a}と${d}が、水と土地をめぐって戦いに入った`],
      revenge: [`${a}が${d}への報復の兵を出した`, `${a}が${d}に借りを返すべく攻め込んだ`],
      subjugation: [`${a}が${d}に服従を迫り、攻め入った`], preventive: [`${a}が${d}が力をつける前にと先に攻めた`],
      maritime: [`${a}と${d}の海での争いが、戦いに発展した`],
    };
    return pick(T[reason] ?? T.conquest, k);
  }
  if (era <= 3) {
    const T = {
      conquest: [`${a}が${d}に宣戦を布告した`, `${a}が${d}に対して兵を動かした`],
      succession: [`${a}が${d}の継承問題を理由に宣戦した`, `${a}が${d}の王位をめぐる争いに武力で介入した`],
      religion: [`${a}が信仰の違いを掲げて${d}に宣戦した`, `${a}が${d}の宗教政策を非難して開戦した`],
      trade_route: [`${a}が通商路の権益をめぐって${d}に宣戦した`], maritime: [`${a}が海上の権益をめぐって${d}に宣戦した`],
      revenge: [`${a}が失地の回復を掲げて${d}に宣戦した`], subjugation: [`${a}が${d}に従属を迫り、最後通牒を退けられて開戦した`],
      preventive: [`${a}が${d}の軍備拡張を理由に先制の宣戦をした`], unification: [`${a}が同じ民の統一を掲げて${d}に宣戦した`],
      resource: [`${a}が資源の確保を理由に${d}に宣戦した`], plunder: [`${a}が${d}に宣戦を布告した`],
    };
    return pick(T[reason] ?? T.conquest, k);
  }
  const T = {
    conquest: [`${a}が${d}に対して宣戦を布告した`], ideology: [`${a}が体制の対立を理由に${d}に宣戦した`], resource: [`${a}が資源をめぐる対立から${d}に宣戦した`],
    unification: [`${a}が民族の統一を掲げて${d}に宣戦した`], revenge: [`${a}が失地の回復を掲げて${d}に宣戦した`], maritime: [`${a}が海上の権益をめぐって${d}に宣戦した`],
    trade_route: [`${a}が通商の権益をめぐって${d}に宣戦した`], preventive: [`${a}が自衛を理由に${d}へ先制の攻撃を行った`], religion: [`${a}が宗教上の対立を理由に${d}に宣戦した`], succession: [`${a}が${d}の政権の正統性を否定して宣戦した`],
  };
  return pick(T[reason] ?? T.conquest, k);
}

/** 集団が国に加わった出来事の見出し（以前は「〇〇に加わった」とだけ出て、何が加わったのか分からなかった） */
export function joinedTitle({ place, state, wrapped, year, id }) {
  const era = eraOfYear(year);
  if (wrapped) return pick([`${place}が、周りを取り巻く${state}に加わった`, `${place}は孤立し、${state}の支配に入った`], id);
  return era <= 1 ? pick([`${place}が${state}に従った`, `${place}の人々が${state}の下に入った`], id) : pick([`${place}が${state}に編入された`, `${place}が${state}に服した`], id);
}
