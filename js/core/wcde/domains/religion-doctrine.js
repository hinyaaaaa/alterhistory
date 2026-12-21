// v7.12 M1: 宗教の教義・神々・教団・聖地の持ち方と、その生成。
//   r.doctrine = { v, theology, afterlife, authority, missionary, exclusivity, war, learning, secular, funeral, precepts[], myth{creation,origin,end}, fixed{} }
//   r.pantheon = [{ id, name, domain, temper, rank }]   r.org = { clergy, ranks, head, scripture }   r.sites = { holy[], pilgrimRoutes[], festivals[] }
//   ・文章の自由入力は持たない（選択式と数値だけ）。名前は信者の言語から作る。乱数は宗教 ID から決まる（同じ世界なら同じ結果）。
//   ・fixed = 創造主が固定した項目（自動の変化・分裂の変異で上書きしない）。
import { hashSeed } from "../../civ/civ-state.js";
import { dominant } from "../../civ/cohorts.js";
import { nameFor, languageOfGroup } from "./language.js";

export const DOCTRINE_V = 1;
export const THEOLOGY = Object.freeze({ spirit: "精霊の信仰", ancestor: "祖霊の信仰", polytheism: "多神", dualism: "二元", monotheism: "一神", pantheism: "汎神", nontheist: "神なき教え" });
export const AFTERLIFE = Object.freeze({ reincarnation: "輪廻", judgment: "審判", ancestral_realm: "祖霊の世界", merge: "万物への還元", none: "死後なし" });
export const AUTHORITY = Object.freeze({ scripture: "聖典", prophet: "預言者", clergy: "聖職者", inner: "個人の悟り" });
export const WAR = Object.freeze({ pacifist: "非戦", defensive: "防衛のみ", neutral: "容認", holy_war: "聖戦" });
export const LEARNING = Object.freeze({ encourage: "奨励", neutral: "中立", restrict: "制限" });
export const SECULAR = Object.freeze({ theocracy: "神権", cooperate: "政教協調", separate: "政教分離" });
export const FUNERAL = Object.freeze({ earth: "土葬", fire: "火葬", sky: "鳥葬", water: "水葬", preserve: "保存" });
export const CLERGY = Object.freeze({ shaman: "シャーマン", hereditary: "世襲", selected: "選抜", monastic: "僧院", lay: "在家" });
export const HEAD = Object.freeze({ none: "頂点なし", council: "合議", single: "単独の首長" });
export const PRECEPTS = Object.freeze({ food_meat: "肉食の禁忌", food_drink: "酒の禁忌", food_beast: "特定の獣の禁忌", fasting: "断食", pilgrimage: "巡礼の義務", no_usury: "利子の禁止", aniconic: "偶像の禁止", asceticism: "禁欲", monogamy: "一夫一妻", polygyny: "多妻の容認", sabbath: "安息日", alms: "喜捨の義務" });
export const GOD_DOMAIN = Object.freeze({ sun: "太陽", moon: "月", earth: "大地", sea: "海", storm: "嵐", fertility: "豊穣", death: "死", war: "戦", wisdom: "知", fire: "火", journey: "旅", hearth: "家", river: "河", mountain: "山", craft: "匠", healing: "癒し", trade: "商い", sky: "天", forest: "森" });
export const GOD_TEMPER = Object.freeze({ kind: "慈", stern: "峻", capricious: "気まぐれ", rigid: "厳格" });
export const MYTH_CREATION = Object.freeze({ separation: "天地の分離", egg: "原初の卵", flood: "大洪水", godwar: "神々の戦い", clay: "神が人を作る", emergence: "地底からの出現", dream: "夢見る者", void: "虚無からの生成" });
export const MYTH_ORIGIN = Object.freeze({ hero: "英雄の遍歴", migration: "民の旅", gift: "天の贈り物", ancestor: "始祖の系譜" });
export const MYTH_END = Object.freeze({ cyclic: "循環する時", final_battle: "終末の戦い", judgment: "審判の日", none: "終わりなき世", dissolve: "世界の消散" });
export const FESTIVAL = Object.freeze({ harvest: "収穫祭", solstice: "至の祭", founding: "創始の祭", dead: "死者の祭" });
/** 画面の表示と編集の台帳: [項目の道筋, 表示名, 値の表（無ければ数値）] */
export const FIELD_SPECS = Object.freeze([
  ["theology", "神観", THEOLOGY], ["afterlife", "来世観", AFTERLIFE], ["authority", "権威の源", AUTHORITY], ["war", "戦への態度", WAR], ["learning", "学問への態度", LEARNING], ["secular", "世俗権力との関係", SECULAR], ["funeral", "葬法", FUNERAL],
  ["missionary", "布教性", null], ["exclusivity", "排他性", null], ["org.clergy", "聖職者の制度", CLERGY], ["org.ranks", "階層の段数", null], ["org.head", "教団の頂点", HEAD],
]);
const ENUM_OF = Object.fromEntries(FIELD_SPECS.filter((f) => f[2]).map((f) => [f[0], f[2]]));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), r2 = (x) => Math.round(x * 100) / 100;
export const seeded = (...parts) => { let s = hashSeed(parts.map(String).join("|"), "doc") >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const pickW = (rng, entries) => { let t = 0; for (const [, w] of entries) t += Math.max(0, w); if (t <= 0) return entries[0][0]; let x = rng() * t; for (const [v, w] of entries) { x -= Math.max(0, w); if (x < 0) return v; } return entries[entries.length - 1][0]; };

const THEO_BY_KIND = Object.freeze({
  "精霊信仰": [["spirit", 90], ["pantheism", 10]], "祖霊信仰": [["ancestor", 85], ["spirit", 15]], "太陽信仰": [["polytheism", 50], ["monotheism", 20], ["dualism", 10], ["pantheism", 20]],
  "大地母神": [["polytheism", 55], ["pantheism", 30], ["dualism", 15]], "多神教": [["polytheism", 85], ["dualism", 10], ["pantheism", 5]], "一神教": [["monotheism", 85], ["dualism", 15]],
});
const BASE_MISSION = Object.freeze({ spirit: 0.1, ancestor: 0.05, polytheism: 0.25, dualism: 0.5, monotheism: 0.6, pantheism: 0.2, nontheist: 0.45 });
const BASE_EXCL = Object.freeze({ spirit: 0.1, ancestor: 0.12, polytheism: 0.2, dualism: 0.7, monotheism: 0.65, pantheism: 0.15, nontheist: 0.3 });
/** 教義の種類（theology）から表示用の「信仰形態」ラベル（旧 kind）を導く */
export const KIND_OF_THEOLOGY = Object.freeze({ spirit: "精霊信仰", ancestor: "祖霊信仰", polytheism: "多神教", dualism: "多神教", monotheism: "一神教", pantheism: "大地母神", nontheist: "祖霊信仰" });
export const hasDeityName = (th) => th === "polytheism" || th === "dualism" || th === "monotheism" || th === "pantheism";

function envAt(world, cell) {
  const c = world?.cell; if (!c || cell == null) return { coast: false, river: false, volcanic: false, mountain: false, fertile: false, harsh: false };
  return { coast: (c.coastDist?.[cell] ?? 9) <= 2, river: !!c.river?.[cell], volcanic: !!c.volcanic?.[cell], mountain: !!c.mountain?.[cell], fertile: (c.fertility?.[cell] ?? 0) > 0.5, harsh: (c.fertility?.[cell] ?? 0.5) < 0.2 };
}
function domainWeights(env) {
  const w = Object.keys(GOD_DOMAIN).map((k) => [k, 1]), set = (k, m) => { const e = w.find((x) => x[0] === k); if (e) e[1] *= m; };
  if (env.coast) { set("sea", 4); set("storm", 2); set("journey", 2); } if (env.river) { set("river", 4); set("fertility", 2); } if (env.volcanic) { set("fire", 4); set("earth", 2); } if (env.mountain) { set("mountain", 4); set("sky", 2); }
  if (env.fertile) { set("fertility", 3); set("earth", 2); } if (env.harsh) { set("death", 2); set("war", 1.5); set("sun", 2); } set("sun", 1.6); set("death", 1.2);
  return w;
}
function genPrecepts(rng, th) {
  const base = { food_meat: 0.1, food_drink: 0.12, food_beast: 0.14, fasting: 0.3, pilgrimage: 0.2, no_usury: 0.1, aniconic: 0.1, asceticism: 0.1, monogamy: 0.12, polygyny: 0.08, sabbath: 0.2, alms: 0.18 };
  const adj = { monotheism: { fasting: 2, pilgrimage: 1.8, no_usury: 2.5, aniconic: 3, sabbath: 3, alms: 2, food_beast: 1.5 }, dualism: { fasting: 1.5, asceticism: 2, monogamy: 1.5, sabbath: 1.5 }, nontheist: { asceticism: 4, food_meat: 4, monogamy: 1.5, alms: 2, pilgrimage: 1.5 }, polytheism: { sabbath: 0.4, pilgrimage: 1.2, polygyny: 1.5 }, spirit: { food_beast: 2, fasting: 0.8, no_usury: 0, aniconic: 0, sabbath: 0.1, alms: 0.5 }, ancestor: { food_beast: 1.5, alms: 0.8, polygyny: 1.5, aniconic: 0.1, no_usury: 0.2 }, pantheism: { food_meat: 2, asceticism: 1.5, aniconic: 0.5 } }[th] ?? {};
  const out = []; const maxN = th === "spirit" || th === "ancestor" ? 3 : 5, want = 1 + Math.floor(rng() * maxN);
  for (const k of Object.keys(base)) { if (rng() < Math.min(0.9, base[k] * (adj[k] ?? 1) * (want / 2.2))) out.push(k); }
  let o = out.filter((k, i, a) => a.indexOf(k) === i); if (o.includes("monogamy") && o.includes("polygyny")) o = o.filter((k) => k !== (rng() < 0.5 ? "monogamy" : "polygyny"));
  if (!o.length && th !== "spirit") o = [Object.keys(base).filter((k) => (adj[k] ?? 1) > 0)[Math.floor(rng() * 6)]]; // 一つは戒律を持つ（精霊の信仰を除く）
  return o.slice(0, 7);
}
/** 構造の生成（名前以外）。kind（信仰形態）と環境と時代から決める */
function genStructure(rng, r, env, bornYear) {
  const forcedTheo = r.custom && r.deity && !hasDeityName(THEO_BY_KIND[r.kind]?.[0]?.[0]) ? "polytheism" : null;
  const ot = r.origin?.type, originTheo = ot === "revert" ? pickW(rng, [["spirit", 5], ["ancestor", 5]]) : ot === "relic" ? pickW(rng, [["polytheism", 5], ["pantheism", 3], ["nontheist", 2]]) : null;
  const th = forcedTheo ?? originTheo ?? pickW(rng, THEO_BY_KIND[r.kind] ?? THEO_BY_KIND["多神教"]);
  const aw = { spirit: [["ancestral_realm", 40], ["merge", 30], ["none", 15], ["reincarnation", 15]], ancestor: [["ancestral_realm", 70], ["merge", 15], ["none", 15]], polytheism: [["judgment", 22], ["ancestral_realm", 25], ["reincarnation", 25], ["none", 12], ["merge", 16]], dualism: [["judgment", 75], ["reincarnation", 10], ["merge", 15]], monotheism: [["judgment", 62], ["merge", 10], ["reincarnation", 10], ["ancestral_realm", 18]], pantheism: [["merge", 45], ["reincarnation", 40], ["none", 15]], nontheist: [["reincarnation", 50], ["merge", 30], ["none", 20]] }[th];
  const early = bornYear < 1500;
  const auw = { spirit: [["clergy", 50], ["inner", 25], ["prophet", 25]], ancestor: [["clergy", 60], ["inner", 25], ["prophet", 15]], polytheism: [["clergy", 50], ["scripture", early ? 4 : 25], ["prophet", 15], ["inner", 10]], dualism: [["prophet", 45], ["scripture", early ? 5 : 40], ["clergy", 15]], monotheism: [["scripture", early ? 8 : 42], ["prophet", 40], ["clergy", 18]], pantheism: [["inner", 45], ["clergy", 30], ["scripture", early ? 3 : 20]], nontheist: [["inner", 50], ["scripture", early ? 5 : 35], ["clergy", 15]] }[th];
  const missionary = r2(clamp(BASE_MISSION[th] + (rng() - 0.5) * 0.3, 0.02, 0.98)), exclusivity = r2(clamp(BASE_EXCL[th] + (rng() - 0.5) * 0.3, 0.02, 0.98));
  const authority = pickW(rng, auw);
  const war = pickW(rng, [["holy_war", 0.04 + 0.6 * missionary * exclusivity], ["pacifist", 0.08 + 0.45 * (1 - exclusivity) * (1 - missionary)], ["defensive", 0.25], ["neutral", 0.4]]);
  const learning = pickW(rng, [["restrict", 0.05 + 0.5 * exclusivity * (authority === "clergy" ? 1 : 0.5)], ["encourage", 0.08 + 0.5 * (authority === "inner" || authority === "scripture" ? 0.8 : 0.3) * (1 - exclusivity * 0.5)], ["neutral", 0.5]]);
  const secular = pickW(rng, [["theocracy", 0.04 + 0.5 * exclusivity * (authority === "clergy" || authority === "prophet" ? 1 : 0.3)], ["cooperate", 0.55], ["separate", 0.05 + (th === "nontheist" ? 0.4 : 0) + 0.2 * (1 - exclusivity)]]);
  const funeral = pickW(rng, [["earth", 4 + (th === "monotheism" ? 4 : 0)], ["fire", 3 + (th === "pantheism" || th === "nontheist" ? 4 : 0)], ["sky", env.mountain || env.harsh ? 2.5 : 0.4], ["water", env.coast || env.river ? 2.5 : 0.4], ["preserve", th === "ancestor" ? 2.5 : 0.6]]);
  const clergyKind = pickW(rng, [["shaman", th === "spirit" ? 6 : th === "ancestor" ? 2 : 0.3], ["hereditary", th === "polytheism" || th === "ancestor" ? 3 : 1], ["selected", authority === "scripture" ? 3 : 1.2], ["monastic", th === "nontheist" ? 5 : th === "monotheism" ? 1.6 : 0.5], ["lay", authority === "inner" ? 3 : authority === "clergy" ? 0.1 : 0.4]]);
  const ranks = th === "spirit" || th === "ancestor" ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 3), head = pickW(rng, [["none", ranks <= 2 ? 4 : 1.2], ["council", 2], ["single", ranks >= 3 ? 3 + exclusivity * 3 : 0.8]]);
  const creation = pickW(rng, Object.keys(MYTH_CREATION).map((k) => [k, k === "clay" || k === "void" ? (th === "monotheism" ? 4 : 0.8) : k === "separation" || k === "egg" ? 2 : 1])), origin = pickW(rng, Object.keys(MYTH_ORIGIN).map((k) => [k, 1])), end = pickW(rng, [["cyclic", th === "pantheism" || th === "nontheist" ? 5 : 1.5], ["final_battle", th === "dualism" ? 5 : 1], ["judgment", th === "monotheism" ? 4 : 0.6], ["none", 2], ["dissolve", th === "nontheist" ? 3 : 0.5]]);
  const festivals = []; const nfest = 1 + Math.floor(rng() * 3), used = new Set(); while (festivals.length < nfest) { const kind = pickW(rng, Object.keys(FESTIVAL).map((k) => [k, k === "dead" && (th === "ancestor" || th === "spirit") ? 3 : 1])), month = 1 + Math.floor(rng() * 12), key = kind + month; if (used.has(key)) continue; used.add(key); festivals.push({ kind, month }); }
  const out = { th, doctrine: { v: DOCTRINE_V, theology: th, afterlife: pickW(rng, aw), authority, missionary, exclusivity, war, learning, secular, funeral, precepts: genPrecepts(rng, th), myth: { creation, origin, end }, fixed: {} }, org: { clergy: clergyKind, ranks, head, scripture: null }, festivals };
  if (ot) applyOrigin(out.doctrine, out.org, ot, rng);
  return out;
}
/** 災厄から生まれた宗教（r.origin.type）の教義の傾向。ウォレスの再活性化運動の型（docs/CATASTROPHE_RESEARCH.md）。エンゲル教は aftermath.js が直接作る */
export const ORIGIN_TYPE = Object.freeze({ penitential: "悔い改め", millenarian: "千年王国", revert: "回帰", relic: "遺物の信仰", acceptance: "受容と殉教", custodian: "知の守り手", engel: "天使の崇拝" });
function applyOrigin(d, org, ot, rng) {
  const add = (...ks) => { for (const k of ks) if (!d.precepts.includes(k)) d.precepts.push(k); };
  if (ot === "penitential") { add("fasting", "asceticism"); d.exclusivity = Math.max(d.exclusivity, 0.6); d.war = "pacifist"; d.authority = "prophet"; d.myth.end = "judgment"; d.afterlife = "judgment"; }
  else if (ot === "millenarian") { d.missionary = Math.max(d.missionary, 0.7); d.authority = "prophet"; d.afterlife = "judgment"; d.myth.end = rng() < 0.5 ? "final_battle" : "judgment"; d.exclusivity = Math.max(d.exclusivity, 0.55); }
  else if (ot === "revert") { d.exclusivity = Math.max(d.exclusivity, 0.55); d.learning = "restrict"; d.authority = "clergy"; d.myth.end = "cyclic"; org.clergy = rng() < 0.6 ? "shaman" : "hereditary"; }
  else if (ot === "relic") { add("pilgrimage"); d.authority = "clergy"; d.learning = "restrict"; d.secular = "theocracy"; d.precepts = d.precepts.filter((k) => k !== "aniconic"); d.myth.origin = "gift"; org.clergy = "selected"; }
  else if (ot === "acceptance") { add("alms", "fasting"); d.war = "pacifist"; d.afterlife = rng() < 0.5 ? "judgment" : "merge"; d.authority = "clergy"; d.secular = "cooperate"; }
  else if (ot === "custodian") { d.learning = "encourage"; d.authority = "scripture"; org.clergy = "monastic"; org.head = "council"; org.ranks = Math.max(org.ranks, 3); d.missionary = Math.min(d.missionary, 0.4); }
}
function godCount(rng, th, bornYear) { return th === "polytheism" ? 5 + Math.floor(rng() * 6) + (bornYear > 3000 ? 1 : 0) : th === "dualism" ? 2 : th === "monotheism" ? 1 + Math.floor(rng() * 3) : th === "pantheism" ? 1 : 0; }
function genPantheon(civ, rng, r, th, env, lang, bornYear) {
  const n = godCount(rng, th, bornYear), out = [], taken = new Set(), dw = domainWeights(env), usedDom = new Set();
  for (let i = 0; i < n; i++) {
    let name = i === 0 && r.deity && hasDeityName(th) ? r.deity : (lang && civ.languages[lang] ? nameFor(civ, rng, lang, "person") : null), k = 0; while (name && taken.has(name) && k++ < 8) name = nameFor(civ, rng, lang, "person"); if (!name || taken.has(name)) break; taken.add(name);
    const rank = th === "polytheism" ? (i < 2 ? "high" : "minor") : th === "monotheism" ? (i === 0 ? "high" : "servant") : th === "dualism" ? "high" : "high";
    const dom = th === "monotheism" && i === 0 ? "sky" : th === "dualism" ? (i === 0 ? "sun" : "death") : pickW(rng, dw.filter(([k2]) => !usedDom.has(k2)).length ? dw.filter(([k2]) => !usedDom.has(k2)) : dw); usedDom.add(dom);
    out.push({ id: `${r.id}:g${i}`, name, domain: dom, temper: pickW(rng, th === "dualism" ? [[i === 0 ? "kind" : "stern", 5], ["rigid", 1]] : [["kind", 3], ["stern", 2.4], ["capricious", th === "polytheism" ? 2 : 0.4], ["rigid", th === "monotheism" ? 2.5 : 0.8]]), rank });
  }
  return out;
}
/** 信者の最も多い集団から、言語と聖地の環境を決める */
export function believersOf(civ) {
  const by = new Map(); for (const g of Object.values(civ.groups)) { const c = dominant(g); if (c.religionId) { const a = by.get(c.religionId) ?? []; a.push(g); by.set(c.religionId, a); } } return by;
}
/** 教義が無い宗教に、教義・神々・教団・聖地を与える（冪等。月次の宗教の処理の中で呼ぶ）。名前・最高神の整合もここで取る */
export function ensureDoctrines(ctx, by = null) {
  const { civ, world } = ctx; let need = null; for (const r of Object.values(civ.religions)) if (!r.doctrine) (need ??= []).push(r); if (!need) return 0;
  by ??= believersOf(civ);
  for (const r of need.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const gs = (by.get(r.id) ?? []).slice().sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1)), top = gs[0], lang = top ? languageOfGroup(top) : null, rng = seeded(r.id, "gen", civ.historySeed ?? "");
    const parent = r.parent ? civ.religions[r.parent] : null;
    if (!lang && !r.custom && !parent?.doctrine && civ.monthIndex - (r.bornAt ?? 0) < 24) continue; // 信者の言語が決まるまで少し待つ
    if (r.holyCell == null && top) r.holyCell = top.cell;
    if (parent?.doctrine) { inheritDoctrine(civ, parent, r, rng, null); continue; } // 分派は親から継ぐ（稀に、親が後から定義される場合は上の生成）
    const env = envAt(world, r.holyCell ?? top?.cell ?? null), bornYear = Math.floor((r.bornAt ?? 0) / 12), g = genStructure(rng, r, env, bornYear);
    r.doctrine = g.doctrine; r.org = g.org; r.sites = { holy: r.holyCell != null ? [r.holyCell] : [], pilgrimRoutes: [], festivals: g.festivals };
    r.pantheon = genPantheon(civ, rng, r, g.th, env, lang, bornYear);
    if (r.origin && r.origin.type !== "engel") r.kind = KIND_OF_THEOLOGY[g.th] ?? r.kind;
    if (!r.defined && !hasDeityName(g.th) && !(r.custom && r.deity)) r.deity = null; else if (!r.deity && r.pantheon[0]) r.deity = r.pantheon[0].name;
  }
  return need.length;
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const SCHISM_CAUSES = Object.freeze({ succession: "首長の座をめぐる争い", interpretation: "教義の解釈の違い", translation: "聖典の訳し方の違い", politics: "世俗の権力との関係" });
/** 分派: 親の教義・神々・教団を継ぎ、1〜2 項目だけ変える。返り値は変わった項目 */
export function inheritDoctrine(civ, parent, child, rng, cause) {
  child.doctrine = clone(parent.doctrine); child.doctrine.fixed = {}; child.pantheon = (parent.pantheon ?? []).map((g, i) => ({ ...g, id: `${child.id}:g${i}` })); child.org = clone(parent.org ?? { clergy: "selected", ranks: 2, head: "none", scripture: null }); child.org.scripture = null;
  child.sites = { holy: child.holyCell != null ? [child.holyCell] : [], pilgrimRoutes: [], festivals: clone(parent.sites?.festivals ?? []) };
  const c = cause ?? pickW(rng, [["succession", parent.org?.head === "single" ? 2.5 : 1], ["interpretation", 3], ["translation", parent.doctrine.authority === "scripture" ? 2.5 : 0.4], ["politics", 1.2]]), d = child.doctrine, changed = [];
  const num = (k) => { d[k] = r2(clamp(d[k] + (rng() < 0.5 ? -1 : 1) * (0.12 + rng() * 0.2), 0.02, 0.98)); changed.push(k); };
  const en = (path, tbl) => { const keys = Object.keys(tbl).filter((x) => x !== d[path]); d[path] = keys[Math.floor(rng() * keys.length)]; changed.push(path); };
  const op = c === "succession" ? ["org.head", "org.clergy", "authority"] : c === "interpretation" ? ["exclusivity", "learning", "afterlife", "precept", "missionary"] : c === "translation" ? ["authority", "afterlife", "precept", "learning"] : ["secular", "war", "exclusivity", "org.head"];
  const n = 1 + (rng() < 0.4 ? 1 : 0); for (let i = 0; i < n; i++) {
    const p = op[Math.floor(rng() * op.length)];
    if (p === "exclusivity" || p === "missionary") num(p); else if (p === "learning") en("learning", LEARNING); else if (p === "afterlife") en("afterlife", AFTERLIFE); else if (p === "authority") en("authority", AUTHORITY); else if (p === "secular") en("secular", SECULAR); else if (p === "war") en("war", WAR);
    else if (p === "org.head") { const keys = Object.keys(HEAD).filter((x) => x !== child.org.head); child.org.head = keys[Math.floor(rng() * keys.length)]; changed.push(p); } else if (p === "org.clergy") { const keys = Object.keys(CLERGY).filter((x) => x !== child.org.clergy); child.org.clergy = keys[Math.floor(rng() * keys.length)]; changed.push(p); }
    else if (p === "precept") { const keys = Object.keys(PRECEPTS), k = keys[Math.floor(rng() * keys.length)], has = d.precepts.includes(k); d.precepts = has ? d.precepts.filter((x) => x !== k) : [...d.precepts, k]; changed.push("precepts." + k); }
  }
  child.schism = { cause: c, changed: [...new Set(changed)], from: parent.id }; return child.schism;
}
/** 混淆: 二つの宗教から新しい宗教の教義を作る（各項目をどちらかから受け継ぎ、数値は平均） */
export function blendDoctrine(civ, a, b, child, rng) {
  const A = a.doctrine, B = b.doctrine, d = { v: DOCTRINE_V, fixed: {}, myth: { ...A.myth } };
  for (const k of ["theology", "afterlife", "authority", "war", "learning", "secular", "funeral"]) d[k] = rng() < 0.5 ? A[k] : B[k];
  d.missionary = r2((A.missionary + B.missionary) / 2); d.exclusivity = r2(Math.min(A.exclusivity, B.exclusivity) * 0.8); d.myth.creation = rng() < 0.5 ? A.myth.creation : B.myth.creation;
  d.precepts = [...new Set([...A.precepts, ...B.precepts])].filter(() => rng() < 0.6); if (d.precepts.includes("monogamy") && d.precepts.includes("polygyny")) d.precepts = d.precepts.filter((x) => x !== "polygyny");
  child.doctrine = d; const gods = [...(a.pantheon ?? []).slice(0, 4), ...(b.pantheon ?? []).slice(0, 4)].filter(() => rng() < 0.7); child.pantheon = gods.map((g, i) => ({ ...g, id: `${child.id}:g${i}` }));
  child.org = clone(rng() < 0.5 ? (a.org ?? { clergy: "selected", ranks: 2, head: "none" }) : (b.org ?? { clergy: "selected", ranks: 2, head: "none" })); child.org.scripture = null;
  child.sites = { holy: child.holyCell != null ? [child.holyCell] : [], pilgrimRoutes: [], festivals: clone(a.sites?.festivals ?? []) };
  child.parents = [a.id, b.id]; child.mixed = true;
}
/** 創造主の編集（項目の道筋で指定）。value が null か "auto" なら固定を外す */
export function setDoctrineField(civ, r, path, value) {
  if (!r.doctrine) return { ok: false, error: "教義がまだ生成されていません（時間を進めてください）" };
  const d = r.doctrine, fix = (v) => { if (value === null || value === "auto") delete d.fixed[path]; else d.fixed[path] = true; return v; };
  const m = /^precepts\.(\w+)$/.exec(path); if (m) { if (!PRECEPTS[m[1]]) return { ok: false, error: "その戒律はありません" }; const on = value === true || value === "on"; d.precepts = on ? [...new Set([...d.precepts, m[1]])] : d.precepts.filter((x) => x !== m[1]); d.fixed[path] = true; return { ok: true }; }
  if (path === "missionary" || path === "exclusivity") { if (value === null || value === "auto") { delete d.fixed[path]; return { ok: true }; } const v = Number(value); if (!Number.isFinite(v) || v < 0 || v > 1) return { ok: false, error: "0〜1 の数値" }; d[path] = r2(v); d.fixed[path] = true; return { ok: true }; }
  if (path === "org.ranks") { if (value === null || value === "auto") { delete d.fixed[path]; return { ok: true }; } const v = Math.round(Number(value)); if (!(v >= 1 && v <= 5)) return { ok: false, error: "1〜5 の整数" }; r.org.ranks = v; d.fixed[path] = true; return { ok: true }; }
  const tbl = ENUM_OF[path]; if (!tbl) return { ok: false, error: "その項目は編集できません" };
  if (value === null || value === "auto") { delete d.fixed[path]; return { ok: true }; } if (!tbl[value]) return { ok: false, error: "その値はありません" };
  if (path.startsWith("org.")) r.org[path.slice(4)] = fix(value); else d[path] = fix(value);
  if (path === "theology") { r.kind = KIND_OF_THEOLOGY[value] ?? r.kind; if (!hasDeityName(value) && !r.custom) r.deity = null; }
  return { ok: true };
}
/** 画面用: 教義の要約（行の配列）。教義が未生成なら null */
export function doctrineRows(r) {
  const d = r?.doctrine; if (!d) return null; const rows = [];
  for (const [path, ja, tbl] of FIELD_SPECS) { const v = path.startsWith("org.") ? r.org?.[path.slice(4)] : d[path]; rows.push({ path, ja, value: tbl ? (tbl[v] ?? v) : (path === "org.ranks" ? `${v} 段` : `${Math.round((v ?? 0) * 100)}%`), raw: v, fixed: !!d.fixed?.[path] }); }
  return rows;
}
export const schismCauseJa = (c) => SCHISM_CAUSES[c] ?? c;
