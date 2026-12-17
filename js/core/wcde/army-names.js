// v7.9.1 M5: 軍隊名。階層（人数）と呼び名（技術）から、名前を決める純粋な関数。乱数なし・決定的。
//   世界共通の一本の階層。文化・時代の年数には依存しない。名は「第〇」＋階層の呼び名だけ（称号・方面名・（ ）「 」は付けない）。
//   契約: docs/NAMING_API.md
const BOUNDS = Object.freeze({ land: [30, 300, 1500, 8000, 30000, 100000, 300000], sea: [300, 3000, 20000], air: [300, 3000], space: [300] });
/** 呼び名の列。techs の「いま採用している最も進んだ」列を使う（列の技術が 1 つでも採用されていれば、その列） */
const COLS = Object.freeze({
  land: [
    { tech: null, names: ["班", "隊", "団", "軍勢", "大軍勢", "大軍勢", "大軍勢", "大軍勢"] },
    { tech: "iron_weapons", names: ["分隊", "中隊", "大隊", "軍団", "大軍団", "大軍団", "大軍団", "大軍団"] },
    { tech: "standing_army", names: ["分隊", "中隊", "大隊", "連隊", "軍団", "大軍団", "大軍団", "大軍団"] },
    { tech: "pike_and_shot", names: ["分隊", "中隊", "大隊", "連隊", "軍団", "大軍団", "大軍団", "大軍団"] },
    { tech: "conscription", names: ["分隊", "中隊", "大隊", "旅団", "師団", "軍団", "軍", "軍"] },
    { tech: "mechanized_warfare", names: ["分隊", "中隊", "大隊", "旅団", "師団", "軍団", "軍", "軍集団"] },
  ],
  sea: [
    { tech: null, names: ["船団", "船団", "大船団", "大船団"] },
    { tech: "shipbuilding", names: ["戦隊", "戦隊", "艦隊", "艦隊"] },
    { tech: "ship_of_the_line", names: ["隊", "戦隊", "艦隊", "大艦隊"] },
    { tech: "aircraft_carrier", names: ["隊", "戦隊", "艦隊", "任務部隊"] },
  ],
  air: [{ tech: null, names: ["飛行隊", "航空団", "航空軍"] }, { tech: "military_aviation", names: ["飛行隊", "航空団", "航空軍"] }],
  space: [{ tech: null, names: ["軌道隊", "軌道軍"] }, { tech: "orbital_warfare", names: ["軌道隊", "軌道軍"] }],
});
export const bounds = (service) => BOUNDS[service] ?? BOUNDS.land;
/** 階層 1〜（人数から）。境界は「以上」で上の階層（29→1、30→2、299→2、300→3） */
export function echelonOf(service, headcount) { const T = bounds(service), n = Number(headcount) || 0; let e = 0; while (e < T.length && n >= T[e]) e++; return e + 1; }
/** いま採用している最も進んだ列の番号 */
export function columnOf(service, adopted) { const C = COLS[service] ?? COLS.land; let k = 0; for (let i = 1; i < C.length; i++) if (adopted?.[C[i].tech] != null) k = i; return k; }
/** 階層の呼び名（「連隊」など）。階層が表の外なら、最上位の呼び名 */
export function formationName(service, echelon, adopted) { const C = COLS[service] ?? COLS.land, names = C[columnOf(service, adopted)].names; return names[Math.min(Math.max(1, echelon), names.length) - 1]; }
const ORD = ["第一", "第二", "第三", "第四", "第五", "第六", "第七", "第八", "第九", "第十", "第十一", "第十二"];
export const ordinalName = (n) => ORD[n - 1] ?? `第${n}`;
/** 軍団の名前 ＝ 第〇 ＋ 呼び名 */
export const corpsNameOf = (service, num, echelon, adopted) => `${ordinalName(num)}${formationName(service, echelon, adopted)}`;
/** 階層の見直し（行き来を防ぐ）: 上がるときはすぐ、下がるときは境界の 8 割を割ってから */
export function stableEchelon(service, headcount, prev) { const up = echelonOf(service, headcount); if (!prev || prev <= up) return up; return Math.min(prev, echelonOf(service, (Number(headcount) || 0) / 0.8)); }
