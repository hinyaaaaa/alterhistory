// V5-M2: 文化・言語・宗教の発生・分化・接触（世界のレジストリ `civ.cultures/languages/religions`）。
// 系統（parent）を持ち、分化は親からの派生として残る。接触は最初の1回だけ記録する（文化の組ごと）。
import { makeEvent } from "./events.js";
const CH = new Map(); const cid = (id) => { let h = CH.get(id); if (h === undefined) { h = 2166136261 >>> 0; const t = String(id); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } h ^= 0xff; h = Math.imul(h, 16777619) >>> 0; if (CH.size > 200000) CH.clear(); CH.set(id, h); } return h; }; // hashSeed(id) と同じ（civ-state との循環 import を避けて、ここに持つ）
const CULT_SLICE = 6; // v7.4.0 軽量化: 文化・言語・宗教の判定は、集団ごとに月をずらして 6 か月に 1 回。確率は期間の長さを掛ける
import { dominant, addCohort } from "./cohorts.js";
import { neighborGroups } from "./spatial.js";
import { sectName } from "../wcde/domains/naming.js";
import { groupStage } from "./settlements.js"; // v7.0.0

const SYL = ["カ", "ロ", "ミ", "タ", "ス", "ネ", "ヴォ", "リ", "アン", "ハ", "ド", "レ", "ユ", "サ", "キ", "ノ", "ベ", "グ", "マ", "ジ", "ラ", "オ", "ト", "シェ"];
export const makeNameJa = (rng) => { const n = 3 + (rng() < 0.5 ? 1 : 0); /* v6.7.0: 長めの名前（3〜4 音節） */ let s = ""; for (let i = 0; i < n; i++) s += SYL[Math.floor(rng() * SYL.length)]; return s; };
export const RELIGION_KINDS = Object.freeze(["精霊信仰", "祖霊信仰", "太陽信仰", "大地母神", "多神教", "一神教"]);

export function createCulture(civ, ids, rng, { parent = null, cell = null } = {}) {
  const id = ids.next("culture"); civ.cultures[id] = { id, name: makeNameJa(rng) + "人", parent, bornAt: civ.monthIndex, cell }; return id;
}
export function createLanguage(civ, ids, rng, { parent = null, cultureId = null } = {}) {
  const id = ids.next("lang"); civ.languages[id] = { id, name: makeNameJa(rng) + "語", parent, bornAt: civ.monthIndex, cultureId }; return id;
}
export function createReligion(civ, ids, rng, { parent = null, kind = null } = {}) {
  const id = ids.next("religion"); civ.religions[id] = { id, name: parent && civ.religions[parent] ? sectName(civ.religions[parent].name, makeNameJa(rng)) : makeNameJa(rng) + "教", kind: kind ?? RELIGION_KINDS[Math.floor(rng() * RELIGION_KINDS.length)], parent, bornAt: civ.monthIndex }; return id;
}
const STAGE_OK = new Set(["town", "city"]);
// v6.20.1: 月ごと・集団ごとの確率。文化 0.00007（v6.20.0 は 0.0002）／言語は文化とともに 0.5／言語だけは孤立したときに 0.00002（v6.20.0 は 0.0003 で、文化の分化の 1.5 倍だった）
/** v7.4.0 較正: 文化・言語・宗教の「いま生きている数」が増え続けないよう、数が上限に近づくほど分化の確率を下げる（ロジスティック）。
 *  数は 12 か月に 1 回だけ数え直す。上限は、世界の規模（約 1,000 集団）での目安: 文化 650・言語 550・宗教 320（宗教は宗派を含む） */
export const SPLIT_CAP = Object.freeze({ culture: 40, language: 34, religion: 110 }); // v7.5.0: 文化は「大きな単位」（約 40）に。宗教は大系統 6 つ＋宗派（合わせて約 110）
/** v7.5.0: 宗教の大系統は RELIGION_KINDS の 6 つだけ。時代の順に、条件を満たした町・都市で一つずつ興り、近隣へ広がる（最初期から散らばっていることはない）。
 *  FROM は「年 n 年から興りうる」。多神教・一神教は都市から。 */
export const RELIGION_FROM = Object.freeze({ 精霊信仰: 120, 祖霊信仰: 700, 太陽信仰: 1300, 大地母神: 1900, 多神教: 2700, 一神教: 3900 });
const kindOrder = (civ, rid) => RELIGION_KINDS.indexOf(civ.religions[rid]?.kind);
/** v7.5.0: 文化を「大きな単位」にまとめる（先史の終わりに 1 回）。いまの人口が最も少ない文化を、生きている祖先（なければ同じ系統の最大の文化）へ併合し、target 個になるまで繰り返す。
 *  併合された文化の記録（名前・系統）は残し、集団の所属と言語の文化だけを付け替える。併合先は merged に残す */
function consolidate(civ, field, registry, target) {
  const pop = new Map();
  for (const id in civ.groups) { const g = civ.groups[id]; for (const co of g.cohorts ?? []) pop.set(co[field], (pop.get(co[field]) ?? 0) + g.pop * co.share); }
  const live = new Set([...pop].filter(([, v]) => v > 0).map(([k]) => k)), into = new Map();
  const rootOf = (id) => { let x = id, n = 0; while (registry[x]?.parent && n++ < 500) x = registry[x].parent; return x; };
  const finalOf = (id) => { let x = id, n = 0; while (into.has(x) && n++ < 500) x = into.get(x); return x; };
  const roots = new Map(); for (const id of live) roots.set(id, rootOf(id));
  while (live.size > target) {
    const order = [...live].sort((a, b) => (pop.get(a) - pop.get(b)) || (a < b ? -1 : 1));
    let done = false;
    for (const id of order) {
      let to = null, x = registry[id]?.parent, n = 0; while (x && n++ < 500) { if (live.has(x)) { to = x; break; } x = registry[x]?.parent; }
      if (!to) { const kin = [...live].filter((o) => o !== id && roots.get(o) === roots.get(id)).sort((a, b) => (pop.get(b) - pop.get(a)) || (a < b ? -1 : 1)); to = kin[0] ?? null; }
      if (!to) continue;
      into.set(id, to); live.delete(id); pop.set(to, (pop.get(to) ?? 0) + (pop.get(id) ?? 0)); done = true; break;
    }
    if (!done) break; // 系統がばらばらで、これ以上は併合できない
  }
  if (!into.size) return 0;
  for (const id in civ.groups) for (const co of civ.groups[id].cohorts ?? []) { const f = finalOf(co[field]); if (f !== co[field]) co[field] = f; }
  for (const [a] of into) if (registry[a]) registry[a].mergedInto = finalOf(a);
  return into.size;
}
/** v7.5.0: 文化と言語を「大きな単位」にまとめる（先史の終わりに 1 回）。記録（名前・系統）は残し、集団の所属だけを付け替える。言語は文化より少なくする */
export function consolidateCultures(civ, target = 36) {
  const a = consolidate(civ, "cultureId", civ.cultures, target), b = consolidate(civ, "languageId", civ.languages, Math.max(8, target - 6));
  for (const id in civ.languages) { const L = civ.languages[id]; if (L.cultureId && civ.cultures[L.cultureId]?.mergedInto) L.cultureId = civ.cultures[L.cultureId].mergedInto; }
  return a + b;
}
const liveCache = new WeakMap();
export function splitFactor(civ, kind) {
  let c = liveCache.get(civ);
  if (!c || civ.monthIndex - c.mi >= 12 || civ.monthIndex < c.mi) {
    const cu = new Set(), la = new Set(), re = new Set(); for (const id in civ.groups) for (const co of civ.groups[id].cohorts) { cu.add(co.cultureId); la.add(co.languageId); if (co.religionId) re.add(co.religionId); }
    c = { mi: civ.monthIndex, culture: cu.size, language: la.size, religion: re.size }; liveCache.set(civ, c);
  }
  return Math.max(0, 1 - c[kind] / SPLIT_CAP[kind]);
}
/** v7.12: 文字を持つ言語・聖典の言語は、分かれにくい（文字 ×0.85・聖典語 ×0.7）。値は civ.wcde.letters（letters.js）が持つ */
const litFactor = (civ, lang) => { const L = civ.wcde?.letters, A = civ.wcde?.aftermath, scatter = A && civ.monthIndex >= A.driftFrom && civ.monthIndex < A.driftUntil ? 2 : 1; /* v7.12: 災厄後の「散逸」の時代は、言語が 2 倍速く分かれる */ return (L ? (L.lit?.[lang] ? 0.7 : 1) * (L.scriptOf?.[lang] ? 0.85 : 1) : 1) * scatter; };
const CULTURE_SPLIT = 0.00007, LANG_WITH_CULTURE = 0.5, LANG_DRIFT = 0.00002;
const isolated = (ctx, g, lang) => { for (const o of neighborGroups(ctx, g, 6)) { const og = ctx.civ.groups[o]; if (og && dominant(og).languageId === lang) return false; } return true; };
/** 月次（culture フェーズ）: 言語・文化の分化、宗教の発生と伝播、文化の接触と混合 */
export function stepCulture(ctx) {
  const { world, civ, ids, rng } = ctx, mi = civ.monthIndex;
  const dt = CULT_SLICE;
  const kindsDone = new Set(); for (const rid in civ.religions) { const r = civ.religions[rid]; if (!r.parent) kindsDone.add(r.kind); } let nextKind = RELIGION_KINDS.find((k) => !kindsDone.has(k)); // v7.5.0: 大系統のうち、まだ興っていない最初のもの
  for (const id in civ.groups) {
    if ((cid(id) + mi) % CULT_SLICE !== 0) continue;
    const g = civ.groups[id], d = dominant(g), age = mi - g.bornAt;
    // v6.20.1: 言語は文化より変わりにくい。文化が分かれるときに言葉も分かれることが多く、文化と関係なく言葉だけが分かれるのは、ほかの集団と離れて長く孤立したときだけ
    // 文化の分化
    if (age > 360 && g.pop > 400 && rng() < CULTURE_SPLIT * dt * splitFactor(civ, "culture") * (g.span ?? 1) /* まとめた集団は、元の数ぶんの分化の機会を持つ */) {
      const old = d.cultureId, nc = createCulture(civ, ids, rng, { parent: old, cell: g.cell }); d.cultureId = nc;
      const ce = makeEvent(civ, ids, { kind: "culture_diverged", title: `${civ.cultures[old].name}から新しい文化が分かれた`, participants: [{ entityId: g.id, role: "bearers" }, { entityId: nc, role: "culture" }, { entityId: old, role: "parent_culture" }], location: { cell: g.cell }, why: `集団ができて${Math.floor(age / 12)}年、人口${Math.round(g.pop)}人になり、土地の暮らしに合わせた独自の習わしが定まった` });
      if (rng() < LANG_WITH_CULTURE) { const ol = d.languageId, nl = createLanguage(civ, ids, rng, { parent: ol, cultureId: nc }); d.languageId = nl; makeEvent(civ, ids, { kind: "language_diverged", title: `${civ.languages[ol].name}から新しい言語が分かれた`, participants: [{ entityId: g.id, role: "speakers" }, { entityId: nl, role: "language" }, { entityId: ol, role: "parent_language" }], location: { cell: g.cell }, causes: [{ targetId: ce.eventId, relation: "part_of", basis: "direct" }], why: "文化が分かれるとき、言葉も分かれた" }); }
    }
    // 言語だけの分化（孤立が長いとき）
    else if (age > 360 && rng() < LANG_DRIFT * dt * splitFactor(civ, "language") * litFactor(civ, d.languageId) && isolated(ctx, g, d.languageId)) { const old = d.languageId, nl = createLanguage(civ, ids, rng, { parent: old, cultureId: d.cultureId }); d.languageId = nl; makeEvent(civ, ids, { kind: "language_diverged", title: `${civ.languages[old].name}から新しい言語が分かれた`, participants: [{ entityId: g.id, role: "speakers" }, { entityId: nl, role: "language" }, { entityId: old, role: "parent_language" }], location: { cell: g.cell }, why: `同じ言葉を話す近隣がなく、${Math.floor(age / 12)}年のあいだ孤立して言葉が変わった` }); }
    // 宗教の発生（町以上の集落で）。v7.5.0: 大系統は時代の順に 1 つずつ（まだ興っていない最初の系統が、その年代に達したときだけ）。多神教・一神教は都市から
    const st = g.settlementId ? civ.settlements[g.settlementId] : null;
    if (st && STAGE_OK.has(groupStage(civ, g)) && nextKind && (mi / 12) >= RELIGION_FROM[nextKind] && (RELIGION_KINDS.indexOf(nextKind) < 4 || groupStage(civ, g) === "city") && (!d.religionId || kindOrder(civ, d.religionId) < RELIGION_KINDS.indexOf(nextKind)) && rng() < 0.01 * dt) {
      const prev = d.religionId, r = createReligion(civ, ids, rng, { kind: nextKind }); d.religionId = r; kindsDone.add(nextKind); nextKind = RELIGION_KINDS.find((k) => !kindsDone.has(k));
      makeEvent(civ, ids, { kind: "religion_founded", title: `${civ.religions[r].name}（${civ.religions[r].kind}）が生まれた`, participants: [{ entityId: g.id, role: "origin" }, { entityId: r, role: "religion" }], location: { cell: g.cell }, why: prev ? `${civ.religions[prev].name}の信者のあいだで、新しい形の信仰が起こった` : "町以上の集落ができ、信仰が形を取った" });
    } else if (!nextKind && st && groupStage(civ, g) === "city" && (mi / 12) >= 3000 && rng() < 0.0007 * dt * splitFactor(civ, "religion")) {
      // v7.12: 大系統が出そろったあとも、都市では、既存の教えとは別の新しい教えが興ることがある（改革・預言・哲学）
      const KS = ["太陽信仰", "大地母神", "多神教", "一神教", "多神教", "一神教"], kind = KS[Math.floor(rng() * KS.length)], prev = d.religionId, r = createReligion(civ, ids, rng, { kind }); civ.religions[r].reform = true; d.religionId = r;
      makeEvent(civ, ids, { kind: "religion_founded", title: `${civ.religions[r].name}（${kind}）が生まれた`, participants: [{ entityId: g.id, role: "origin" }, { entityId: r, role: "religion" }], location: { cell: g.cell }, why: prev ? `${civ.religions[prev].name}の信者のなかから、別の教えを説く者が現れた` : "都市で、新しい教えが興った" });
    }
    // 接触・伝播・混合（近隣のうち1つを、ときどき調べる）
    if (rng() < 0.03 * dt) {
      const ns = [...neighborGroups(ctx, g, 6)]; if (!ns.length) continue; const o = civ.groups[ns[Math.floor(rng() * ns.length)]]; if (!o) continue; /* v6.11.0: 近隣の一覧に、すでに無い集団が残ることがある */ const od = dominant(o);
      if (od.cultureId !== d.cultureId) {
        const key = [d.cultureId, od.cultureId].sort().join("|");
        if (!civ.contacts[key]) { civ.contacts[key] = mi; makeEvent(civ, ids, { kind: "culture_contact", title: `${civ.cultures[d.cultureId].name}と${civ.cultures[od.cultureId].name}が出会った`, participants: [{ entityId: d.cultureId, role: "culture_a" }, { entityId: od.cultureId, role: "culture_b" }, { entityId: g.id, role: "place_a" }, { entityId: o.id, role: "place_b" }], location: { cell: g.cell }, why: "二つの文化の集団の領域が、はじめて接した" }); }
        if (mi - (g.lastMixAt ?? -999) >= 240 && rng() < 0.06 && (g.lastMixAt = mi, addCohort(g, od, 0.06))) makeEvent(civ, ids, { kind: "cohort_formed", title: "異なる文化の人々が混ざり合い始めた", participants: [{ entityId: g.id, role: "group" }, { entityId: od.cultureId, role: "culture" }], location: { cell: g.cell }, why: "領域が接した別の文化の人々と、行き来や婚姻が続いた" });
      }
      const spD = d.religionId ? civ.religions[d.religionId]?.doctrine : null, tgD = od.religionId ? civ.religions[od.religionId]?.doctrine : null, mf = spD ? 0.6 + spD.missionary : 1, rf = tgD ? 1 - 0.5 * tgD.exclusivity : 1; // v7.12: 布教性が高いほど広まりやすく、排他性が高い宗教は改宗しにくい（伝播は最大 ×1.6）
      if (d.religionId && od.religionId !== d.religionId && (!od.religionId ? rng() < 0.2 * mf : kindOrder(civ, od.religionId) < kindOrder(civ, d.religionId) && civ.religions[od.religionId]?.kind !== civ.religions[d.religionId]?.kind && rng() < 0.03 * mf * rf)) { const had = od.religionId; od.religionId = d.religionId; makeEvent(civ, ids, { kind: "religion_spread", title: `${civ.religions[d.religionId].name}が広まった`, participants: [{ entityId: d.religionId, role: "religion" }, { entityId: o.id, role: "adopter" }, { entityId: g.id, role: "source" }], location: { cell: o.cell }, why: had ? "近隣から、より新しい形の信仰が伝わり、改宗が進んだ" : "近隣の集団の信仰が、宗教を持たない集団に伝わった" }); }
    }
  }
}
