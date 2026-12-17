// v6.4.0: 政体と役職（v6.16.0 で 24 種）。
//   ・シミュレーション内部の政体（st.polity = tribal/chiefdom/kingdom/empire/republic/theocracy の 6 値）は変えない。
//     表示と建国で選ぶ「政体」は st.regime（15 種）で、内部の政体（core）に対応づける。
//   ・役職（st.offices）は政体ごとに選べる一覧があり、建国のとき・その後いつでも組み替えられる。
//     役職は安定度に小さく効く（分野が揃うほど。上限あり）。担当者は人名と顔を持つ。
//   ・選べる政体は、成立する集団（または国家の首都の集団）が知っている技術で絞る（WCDE の制限）。
import { libMod, orgEffects } from "./org-effects.js";
import { groupCaps, POLITY_CAP } from "../civ/tech.js";
import { POLITY_LIST, MIGRATE_REGIME, DEFAULT_BY_CORE } from "./polity30.js";
import { LIB_OFFICES, LIB_BY_REGIME, defaultOrg, orgToOffices } from "./org.js"; // v7.5.0: 30 政体・役職候補ライブラリ（1,660 件）と組織図

/** 役職: id → [表示名, 分野] 分野: ruler 元首／admin 行政／mil 軍／econ 経済／faith 信仰／law 司法／cult 文化／dipl 外交／intel 情報（v7.9.1: 旧い役職 ID と欠点の印は廃止。役職は org.js の候補ライブラリだけ） */
export const OFFICE_DOMAIN_JA = Object.freeze({ ruler: "元首", admin: "行政", mil: "軍事", econ: "経済", faith: "信仰", law: "司法", cult: "文化", dipl: "外交", intel: "情報" });

/** 政体: id → { ja, core（内部の政体）, needs（技術）, ruler（元首の役職）, offices（選べる役職）, heredity（世襲か）, blurb } */
/** v7.1.0: 政体は polity30.js の 30 種。役職の一覧は旧い政体の一覧を元にする（offices-data.js） */
const LEGACY_REGIMES = Object.freeze(Object.fromEntries(POLITY_LIST.map((r) => [r.id, { ja: r.ja, core: r.core, needs: r.needs, ruler: null, offices: [], heredity: r.heredity, blurb: r.blurb, center: r.center, group: r.grp, ex: r.ex, ...(r.id === "council_republic" ? { crisisOnly: true } : {}) }])));
export const OFFICES = Object.freeze({ ...LIB_OFFICES }); // v7.9.1: 役職の候補ライブラリだけ
export const REGIMES = Object.freeze(Object.fromEntries(Object.entries(LEGACY_REGIMES).map(([id, r]) => [id, { ...r, ruler: LIB_BY_REGIME[id][0], offices: LIB_BY_REGIME[id] }]))); // v7.9.1: 選べる役職は候補ライブラリだけ（旧い役職 ID は廃止。旧い保存の国家は、読み込み後に ensureOffices が既定の組織図へ作り直す）
export const REGIME_IDS = Object.freeze(Object.keys(REGIMES));
/** 内部の政体から、標準の政体（古い保存・AI が作った国家の表示用） */
export const DEFAULT_REGIME = DEFAULT_BY_CORE;
export const regimeOf = (st) => { // 古い保存の政体は、新しい 30 種へ移す
  let r = st.regime; if (r && !REGIMES[r] && MIGRATE_REGIME[r]) r = MIGRATE_REGIME[r];
  return r && REGIMES[r] && REGIMES[r].core === st.polity ? r : DEFAULT_REGIME[st.polity] ?? "elder_council"; }; // 内部の政体が変わったら、標準の政体に戻る
export const regimeJa = (st) => REGIMES[regimeOf(st)].ja;
export const officeJa = (id) => OFFICES[id]?.[0] ?? id;

/** その政体を選べない理由（選べるなら null）。known: 集団が知っている技術（g.tech.known）／caps: 集団の解禁 */
export function regimeGate(civ, group, id0, { crisis = false } = {}) {
  const id = canonRegime(id0);
  const r = REGIMES[id]; if (!r) return "未知の政体"; if (r.crisisOnly && !crisis) return "革命・内戦・国家崩壊のときだけ成立する"; const caps = groupCaps(civ, group);
  for (const n of r.needs) {
    if (n.startsWith("cap:")) { if (!caps.has(n.slice(4))) return `技術の解禁「${n.slice(4)}」が必要`; }
    else if (n.startsWith("tech:")) { if (group.tech.known[n.slice(5)] == null) return `技術「${n.slice(5)}」を知らない`; }
  }
  void POLITY_CAP; return null;
}
/** v7.6: 建国する国の政体を、その時代・その土地で選べるもののうち、できる限り新しいものから選ぶ（首長制・部族から始まるのは、ほかに選べないときだけ）。
 *  最も新しい段（tier）を 1 とし、1 段下は約 0.33、2 段下は約 0.11 の重み。稀少度（rarity）と、人口・領土の下限を掛ける。決定的（rng を渡す） */
const TIER = Object.fromEntries(POLITY_LIST.map((r) => [r.id, r.tier])), RARE = Object.fromEntries(POLITY_LIST.map((r) => [r.id, r.rarity])), FAM = Object.fromEntries(POLITY_LIST.map((r) => [r.id, r.fam]));
const NEED_POP = { kingdom: 2000, republic: 300, empire: 60000, theocracy: 0, chiefdom: 0, tribal: 0 };
export function bestRegimeFor(civ, group, rng, { via = null, pop = 0, size = 1 } = {}) {
  const ok = [];
  for (const id of REGIME_IDS) { const r = REGIMES[id]; if (r.crisisOnly || regimeGate(civ, group, id)) continue; if (pop < (NEED_POP[r.core] ?? 0)) continue; if ((id === "bureaucratic_state" || id === "meritocratic_state") && size < 12) continue; if ((id === "corporate_state" || id === "plutocracy") && via !== "city_state" && size > 6) continue; if (id === "direct_democracy" && pop > 200000) continue; ok.push(id); }
  if (!ok.length) return null; const top = Math.max(...ok.map((i) => TIER[i] ?? 0)), pick = [];
  for (const id of ok) { const gap = top - (TIER[id] ?? 0); if (gap > 2) continue; let w = (RARE[id] ?? 1) * Math.exp(-1.1 * gap); if (FAM[id] === "the") w *= via === "religious_polity" ? 4 : 0.4; /* 神権制は、宗教共同体の国のほかは、一番新しい政体でも多すぎないようにする */ if (via === "nomad_confederation" && FAM[id] === "tri") w *= 2; pick.push([id, w]); }
  let x = rng() * pick.reduce((a, [, w]) => a + w, 0); for (const [id, w] of pick) { x -= w; if (x <= 0) return id; } return pick[pick.length - 1][0];
}
/** 選べる政体の一覧（理由つき） */
export const regimeChoices = (civ, group) => REGIME_IDS.map((id) => ({ id, ja: REGIMES[id].ja, blurb: REGIMES[id].blurb, ruler: officeJa(REGIMES[id].ruler), heredity: REGIMES[id].heredity, offices: REGIMES[id].offices, reason: regimeGate(civ, group, id) }));

export const MIN_OFFICES = 3, MAX_OFFICES = 100; // v6.12.0: 全部置ける（置きすぎは維持費と官僚肥大の副作用で抑える。officeEffects）
/** 役職の選択の検証。元首の役職は必須。政体で選べないものは不可。戻り値: エラー文または null */
export function checkOffices(regime0, ids) {
  const regime = canonRegime(regime0);
  const r = REGIMES[regime]; if (!r) return "未知の政体"; if (!Array.isArray(ids)) return "役職の一覧が必要です";
  const set = new Set(ids); if (set.size !== ids.length) return "同じ役職が重複しています";
  for (const i of ids) if (!r.offices.includes(i)) return `「${officeJa(i)}」はこの政体では置けません`;
  if (!set.has(r.ruler)) return `元首の役職「${officeJa(r.ruler)}」は外せません`;
  if (ids.length < MIN_OFFICES) return `役職は ${MIN_OFFICES} 以上`; if (ids.length > MAX_OFFICES) return `役職は ${MAX_OFFICES} まで`;
  return null;
}
/** 既定の役職（元首＋先頭から数個） */
/** 旧い政体 id（部族制 tribal など）も受け付け、30 種の id へ読み替える（v7.1.0） */
export const canonRegime = (id) => (REGIMES[id] ? id : MIGRATE_REGIME[id] ?? id);
export const defaultOffices = (regime) => orgToOffices(defaultOrg(canonRegime(regime))); // v7.5.0: その政体の候補から一から作る既定の組織図

// ---- 役職の効果（v6.12.0 → v6.21.0 で、乱数をやめて役職の意味に結びつけた）。役職ごとに「バフ 1 つ」と、あれば「欠点 1 つ」、維持費の階層がある。全部置くと、維持費と官僚肥大（安定度・民衆の支持）が重くなる。
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v), r4 = (x) => Math.round(x * 10000) / 10000;
/** バフの印 → 効果: stab 安定度／tax 税収／mil 軍事力／cult 文化／tech 技術／dipl 外交（条約の受け入れ）／scout 偵察 */
const BUFF = { s: { stab: 0.005 }, t: { tax: 0.009 }, m: { mil: 0.008 }, c: { cult: 0.01 }, h: { tech: 0.008 }, k: { scout: 0.06 }, d: { dipl: 0.04 } };
export const BUFF_JA = Object.freeze({ s: "安定度", t: "税収", m: "軍事力", c: "文化", h: "技術", k: "偵察", d: "外交" });
const DEFAULT_TAG = { admin: "s", mil: "m", econ: "t", faith: "s", law: "s", cult: "c", dipl: "d", intel: "k" }, TIER0 = { admin: 2, mil: 2, econ: 2, faith: 1, law: 2, cult: 1, dipl: 1, intel: 1 };
/** 分野ごとの、味方になる勢力（支持の目標への加減） */
const FAC = { mil: ["military", 0.012], econ: ["merchants", 0.01], faith: ["clergy", 0.012], admin: ["bureaucrats", 0.01], law: ["commoners", 0.004], cult: ["artisans", 0.008], dipl: ["merchants", 0.004], intel: ["commoners", -0.005] };
const infoCache = new Map();
/** 役職 1 つの効果。fx: バフ／fac: 勢力の支持の目標への加減／tier: 維持費の階層（1〜4）／strong: 重職（効果 1.5 倍・維持費 +1）。v7.9.1: 欠点の印は廃止（候補ごとの揺らぎは libMod） */
export function officeInfo(id) {
  if (infoCache.has(id)) return infoCache.get(id); const o = OFFICES[id]; if (!o) return null; const dom = o[1];
  if (dom === "ruler") { const info0 = { id, ja: o[0], dom, fx: {}, fac: {}, tier: 0, strong: false }; infoCache.set(id, info0); return info0; }
  const letter = DEFAULT_TAG[dom], strong = false, mult = 1, fx = {}, fac = {};
  for (const [k, v] of Object.entries(BUFF[letter] ?? {})) fx[k] = r4(v * mult); if (FAC[dom]) fac[FAC[dom][0]] = r4(FAC[dom][1] * mult);
  const info = { id, ja: o[0], dom, fx, fac, tier: (TIER0[dom] ?? 1) + (strong ? 1 : 0), strong }; libMod(id, info); infoCache.set(id, info); return info;
}
/** 国家の役職すべての効果（置いた役職の合計＋官僚肥大＋元首の力量）。上限あり（軽いバフ・デバフ）。mi: 摂政の期限の判定に使う */
export function officeEffects(st, mi = null) {
  const o = { stab: 0, tax: 0, mil: 0, cult: 0, tech: 0, dipl: 0, scout: 0, fac: {}, units: 0, count: 0, comfort: 0, extra: 0, domains: 0 }, doms = new Set();
  for (const x of st.offices ?? []) { const i = officeInfo(x.id); if (!i) continue; o.count++; o.units += i.tier; if (i.dom !== "ruler") doms.add(i.dom); for (const [k, v] of Object.entries(i.fx)) o[k] += v * (x.mult ?? 1); for (const [k, v] of Object.entries(i.fac)) o.fac[k] = (o.fac[k] ?? 0) + v; } // v7.5.0: x.mult は保有者の能力・特性による倍率（0.8〜1.2。posts.js）
  orgEffects(st, o, officeInfo); /* v7.5.1: 組織図の状態・矢印の効果 */ o.domains = doms.size; if (o.count) { o.comfort = clampN(5 + Math.round(2 * Math.log2((st.pop ?? 0) / 5000 + 1)), 5, 20); o.extra = Math.max(0, o.count - o.comfort); o.stab -= Math.min(0.05, 0.003 * o.extra); o.fac.commoners = (o.fac.commoners ?? 0) - Math.min(0.08, 0.004 * o.extra); }
  const L = st.leader, reg = L?.regent && (mi == null || L.regent.until > mi) ? L.regent : null, skill = reg ? reg.skill : L?.skill, ld = typeof skill === "number" ? skill - 0.5 : 0; o.stab += ld * 0.05; o.tax += ld * 0.06; o.mil += ld * 0.05; o.tech += ld * 0.04; o.dipl += ld * 0.2; // v7.3.0: 指導者の能力は、技術・外交にも効く
  o.stab = r4(clampN(o.stab, -0.06, 0.06)); o.tax = r4(clampN(o.tax, -0.12, 0.12)); o.mil = r4(clampN(o.mil, -0.08, 0.08)); o.cult = r4(clampN(o.cult, -0.1, 0.1)); o.tech = r4(clampN(o.tech, -0.1, 0.1)); o.dipl = r4(clampN(o.dipl, -0.3, 0.3)); o.scout = r4(clampN(o.scout, -0.25, 0.25)); for (const k of Object.keys(o.fac)) o.fac[k] = r4(clampN(o.fac[k], -0.12, 0.12));
  return o;
}
/** 維持費（月あたり）: 階層の合計 × 人口。全部置くと、税収の大半が官僚の維持に消える */
export const officeUpkeep = (st) => (officeEffects(st).units * (st.pop ?? 0) * 0.5e-6);
/** 旧来の呼び出し口: 役職の効果のうち、安定度（文化は半分）。担当者がいない国家は 0 */
export function officeFx(st) { const e = officeEffects(st); return { stability: r4(e.stab + 0.5 * e.cult), domains: e.domains }; }
export const OFFICE_STABILITY = (st) => officeFx(st).stability;

/** 指導者の能力が国に与える効き（継承の候補札に出す）。officeEffects の式と同じ */
export const skillFxText = (skill) => { const ld = (typeof skill === "number" ? skill : 0.5) - 0.5, f = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)}%`; return `安定${f(ld * 0.05)}・税収${f(ld * 0.06)}・軍${f(ld * 0.05)}・技術${f(ld * 0.04)}`; };
