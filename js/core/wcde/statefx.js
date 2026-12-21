// v6.12.0: 役職と法・制度の効果を合わせた、国家の小さなバフ・デバフ（v7.9: 従来の国策は廃止し、国家行動の法・制度に統合した）。シミュレーションの各所（税収・軍事・安定度・勢力の支持・条約・偵察）は、ここだけを見る。
//   アルゴリズム国家（役職も国策も持たない）は、すべて 0 になる（従来の挙動を変えない）。
import { officeEffects } from "./regimes.js";
import { lawFxOf } from "./laws.js";
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), r4 = (x) => Math.round(x * 10000) / 10000, ZERO = Object.freeze({ stab: 0, tax: 0, mil: 0, def: 0, dipl: 0, scout: 0, tech: 0, fac: Object.freeze({}), office: null, policy: null });
/** v7.6.1: 国策は廃止した（国家行動に置き換え）。画面・旧来の呼び出しが読む形だけを残す */
const NOPOL = Object.freeze({ stab: 0, tax: 0, mil: 0, def: 0, dipl: 0, scout: 0, tech: 0, cult: 0, fac: Object.freeze({}), count: 0 });
export function stateFx(st, mi = null) {
  const l = st.laws || st.inst || st.act?.length ? lawFxOf(st) : null; // v7.6.1: 敷かれた法・制度・行政命令の規則（laws.js）。法のある国は、役職・国策が無くても効く
  // v7.12: 宗教（relFx）・文字と学問（litFx）・交易と疫病（cntFx）・建築と芸術と食（matFx）の年次の補正。どれも既存の上限の内側で足す
  const hs = st.relFx || st.litFx || st.cntFx || st.matFx ? [st.relFx, st.litFx, st.cntFx, st.matFx].filter(Boolean) : null, H = hs ? { stab: 0, tax: 0, mil: 0, tech: 0 } : null; if (hs) for (const x of hs) { H.stab += x.stab ?? 0; H.tax += x.tax ?? 0; H.mil += x.mil ?? 0; H.tech += x.tech ?? 0; }
  if (!st.offices?.length && typeof st.leader?.skill !== "number" && !l && !hs) return ZERO;
  const a = officeEffects(st, mi), b = NOPOL, fac = {}; for (const src of [a.fac, b.fac, l?.fac ?? {}, ...(hs ?? []).map((x) => x.fac ?? {})]) for (const [k, v] of Object.entries(src)) fac[k] = r4(clamp((fac[k] ?? 0) + v, -0.15, 0.15));
  const tech = clamp(a.tech + b.tech + (l?.tech ?? 0) + (H?.tech ?? 0), -0.12, 0.12);
  return { stab: r4(clamp(a.stab + b.stab + 0.5 * (a.cult + b.cult) + (l?.stab ?? 0) + (H?.stab ?? 0), -0.08, 0.08)), tax: r4(clamp(a.tax + b.tax + (l?.tax ?? 0) + (H?.tax ?? 0) + 0.5 * tech, -0.15, 0.15)), mil: r4(clamp(a.mil + b.mil + (l?.mil ?? 0) + (H?.mil ?? 0), -0.1, 0.12)), def: b.def, dipl: r4(clamp(a.dipl + b.dipl + (l?.dipl ?? 0), -0.3, 0.35)), scout: r4(clamp(a.scout + b.scout, -0.25, 0.3)), tech: r4(tech), fac, office: a, policy: b, law: l };
}
/** 安定度の目標への加減（旧来の OFFICE_STABILITY の置き換え） */
export const stateStability = (st) => stateFx(st).stab;
