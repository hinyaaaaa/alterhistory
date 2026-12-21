// v7.12 M7: 災厄後の世界。docs/CATASTROPHE_RESEARCH.md の方針（利用者の決定 2026-12-19）。
//   ・災厄の「壊れ方」（重さ）を創造主が選ぶ（制度・記憶・都市・土地。0〜1。指定しなければ損失から自動）。
//   ・100% 未満でも、技術は選別されて失われ（tech.js の catastropheSelect）、文字・聖典・学校・建造物が失われ、文化が欠け、宗教が生まれる。
//   ・知識の担い手（学校・図書館・大学・聖典をもつ宗教・僧院の教団）がいる集団は、失う技術が「書物に残る」（lost = "recorded"。再発見が約 6 倍速い）。
//   ・災厄後は 5 つの段階: 衝撃（0〜5 年）→ 散逸（〜50 年・言語と風習が速く分かれる）→ 拾い集め（〜300 年・遺跡が手がかりになる）→ 再編（〜600 年）→ 新しい安定。
//   ・災厄から生まれる宗教は 1〜3（損失で決まる）。**エンゲル教は必ず入る**（神への不服従のもとで天使だけを絶対に崇める一神教。分派しない）。
//   ・これは世界の中の抽象的な出来事で、現実の災害・攻撃・破壊の手段や方法は扱わない。乱数は (historySeed, 災厄 ID, 対象) のハッシュから導く。
import { makeEvent } from "../civ/events.js";
import { hashSeed } from "../civ/civ-state.js";
import { dominant } from "../civ/cohorts.js";
import { createReligion } from "../civ/culture.js";
import { distKm } from "../civ/states.js";
import { catastropheSelect } from "../civ/tech.js";
import { nameFor, languageOfGroup } from "./domains/language.js";
import { FIELD_SPECS, DOCTRINE_V, ORIGIN_TYPE, seeded } from "./domains/religion-doctrine.js";
import { lettersOf } from "./letters.js";
import { materialOf } from "./material.js";

export const SEVERITY_KEYS = Object.freeze(["institutions", "memory", "cities", "land"]);
export const SEVERITY_JA = Object.freeze({ institutions: "制度", memory: "記憶", cities: "都市", land: "土地" });
export const PHASES = Object.freeze([{ key: "shock", ja: "衝撃", to: 5 }, { key: "scatter", ja: "散逸", to: 50 }, { key: "scavenge", ja: "拾い集め", to: 300 }, { key: "rebuild", ja: "再編", to: 600 }]);
export const ENGEL_NAME = "エンゲル教";
export const RUIN_USABLE_YEARS = 300;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), r2 = (x) => Math.round(x * 100) / 100;
const U = (civ, ...p) => hashSeed(civ.historySeed, "aftermath", ...p) / 4294967296;
export const aftermathOf = (civ) => ((civ.wcde ??= {}).aftermath ??= { list: [], driftFrom: 0, driftUntil: 0 });
export const autoSeverity = (m) => ({ institutions: r2(0.8 * m), memory: r2(0.6 * m), cities: r2(0.7 * m), land: r2(0.4 * m) });
export const religionCountFor = (m) => Math.max(1, Math.min(3, 1 + Math.floor(m * 3)));
const phaseIndex = (years) => (years < 5 ? 0 : years < 50 ? 1 : years < 300 ? 2 : years < 600 ? 3 : 4);

/** 検証: severity は null か { institutions, memory, cities, land }（0〜1）。religionCount は null か 1〜3 */
export function checkAftermathArgs({ severity = null, religionCount = null }) {
  if (severity != null) { if (typeof severity !== "object") return "壊れ方は、制度・記憶・都市・土地の 0〜100% で指定してください"; for (const k of SEVERITY_KEYS) { const v = severity[k]; if (!(typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1)) return `壊れ方「${SEVERITY_JA[k]}」は 0〜100% で指定してください`; } }
  if (religionCount != null && !(Number.isInteger(religionCount) && religionCount >= 1 && religionCount <= 3)) return "災厄から生まれる宗教の数は 1〜3 で指定してください";
  return null;
}
/** 災厄の前の、知識の担い手の集団（学校・図書館・大学のある国、聖典をもつ宗教・僧院の教団・知の守り手の信者）。災厄の処理の前に呼ぶ */
export function keeperSet(civ) {
  const L = lettersOf(civ), stateKeep = new Set(), relKeep = new Set(), out = new Set();
  for (const s of Object.values(L.schools)) if (!s.lostAt) stateKeep.add(s.stateId);
  for (const r of Object.values(civ.religions)) if ((r.org?.scripture && !L.books[r.org.scripture]?.lostAt) || r.org?.clergy === "monastic" || r.origin?.type === "custodian") relKeep.add(r.id);
  for (const g of Object.values(civ.groups)) if ((g.stateId && stateKeep.has(g.stateId)) || relKeep.has(dominant(g).religionId)) out.add(g.id);
  return out;
}
/** 災厄の結果を、技術・文字・聖典・学校・建造物・文化・土地へ反映し、台帳に残す。createCatastrophe の中で、人口の処理のあとに呼ぶ */
export function applyAftermath(w, { id, name, pl, hit, base, total, keepers, ev }) {
  const { civ } = w, mi = civ.monthIndex, A = aftermathOf(civ), sev = pl.severity ?? autoSeverity(total), m = total;
  const frac = new Map(), langLoss = new Map(), stLoss = new Map(); let forgot = 0, recorded = 0;
  for (const [g] of hit) { const b = base.get(g.id) ?? g.pop, f = b > 0 ? clamp(1 - g.pop / b) : 0; frac.set(g.id, f); const lang = languageOfGroup(g); if (lang) { const e = langLoss.get(lang) ?? { b: 0, a: 0 }; e.b += b; e.a += g.pop; langLoss.set(lang, e); } if (g.stateId) { const e = stLoss.get(g.stateId) ?? { b: 0, a: 0 }; e.b += b; e.a += g.pop; stLoss.set(g.stateId, e); } }
  const lf = (lang) => { const e = langLoss.get(lang); return e && e.b > 0 ? clamp(1 - e.a / e.b) : 0; }, sf = (sid) => { const e = stLoss.get(sid); return e && e.b > 0 ? clamp(1 - e.a / e.b) : 0; };
  // ---- 技術の選別（100% 未満）。100% は createCatastrophe の既存の処理（担い手は記録つき）
  if (!pl.annihilation) for (const [g] of hit) { const keep = keepers.has(g.id), before = Object.keys(g.tech.known).length, n = catastropheSelect(civ, g, { m: frac.get(g.id) ?? 0, memory: sev.memory, keep, rnd: (k) => U(civ, id, g.id, "t", k) }); forgot += n; if (keep) recorded += n; void before; }
  else for (const [g] of hit) if (keepers.has(g.id)) recorded += 1;
  // ---- 記憶: 文字・聖典・学校
  const L = lettersOf(civ), lost = { scripts: 0, books: 0, schools: 0, monuments: 0, cultures: [] };
  for (const [lang, sid] of Object.entries(L.scriptOf).sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (U(civ, id, "script", lang) < sev.memory * lf(lang) && lf(lang) > 0) { L.scripts[sid].lostAt = mi; delete L.scriptOf[lang]; lost.scripts++; }
  for (const b of Object.values(L.books).sort((a, c) => (a.id < c.id ? -1 : 1))) if (!b.lostAt && U(civ, id, "book", b.id) < sev.memory * lf(b.langId) && lf(b.langId) > 0) { b.lostAt = mi; const r = civ.religions[b.religionId]; if (r?.org?.scripture === b.id) r.org.scripture = null; lost.books++; }
  L.lit = {}; for (const b of Object.values(L.books)) if (!b.lostAt) L.lit[b.langId] = true;
  for (const s of Object.values(L.schools).sort((a, c) => (a.id < c.id ? -1 : 1))) if (!s.lostAt && U(civ, id, "school", s.id) < sev.institutions * sf(s.stateId) && sf(s.stateId) > 0) { s.lostAt = mi; lost.schools++; }
  // ---- 都市: 記念建造物・遺産が廃墟になる
  const M = materialOf(civ), gOfSettlement = new Map(); for (const [g] of hit) if (g.settlementId) gOfSettlement.set(g.settlementId, g);
  for (const mo of Object.values(M.monuments).sort((a, c) => (a.id < c.id ? -1 : 1))) { if (mo.state !== "standing") continue; const g = gOfSettlement.get(mo.settlementId), f = g ? frac.get(g.id) ?? 0 : 0; if (f > 0 && U(civ, id, "mon", mo.id) < sev.cities * f) { mo.state = "ruin"; mo.fellAt = mi; lost.monuments++; } }
  // ---- 制度と土地
  for (const sid of [...stLoss.keys()].sort()) { const st = civ.states[sid]; if (!st?.alive || pl.annihilation) continue; const f = sf(sid); st.stability = clamp(st.stability - 0.2 * sev.institutions * f); st.treasury -= Math.max(0, st.treasury) * 0.3 * sev.institutions * f; }
  for (const [g] of hit) { const f = frac.get(g.id) ?? 0; if (sev.land > 0 && f > 0) { g.capMult = r2(Math.min(g.capMult ?? 1, clamp(1 - 0.5 * sev.land * f, 0.25, 1))); g.capUntil = Math.max(g.capUntil ?? 0, mi + Math.round(pl.recoveryMonths * (1 + sev.land))); } }
  // ---- 文化の欠け: 人口が 85% 以上失われた文化（災厄の前に 2000 人以上）。言語・風習は散逸の時代に速く分かれる
  const cb = new Map(), ca = new Map(); for (const [g] of hit) { const c = dominant(g).cultureId; if (!c) continue; cb.set(c, (cb.get(c) ?? 0) + (base.get(g.id) ?? 0)); ca.set(c, (ca.get(c) ?? 0) + g.pop); }
  for (const [c, b] of [...cb].sort((a, d) => (a[0] < d[0] ? -1 : 1))) if (b >= 2000 && (ca.get(c) ?? 0) / b <= 0.15 && civ.cultures[c]) { civ.cultures[c].shatteredAt = mi; lost.cultures.push(c); }
  A.driftFrom = Math.max(A.driftFrom ?? 0, mi + 60); A.driftUntil = Math.max(A.driftUntil ?? 0, mi + 600);
  // ---- 台帳（生まれる宗教の予定）。エンゲル教は 3〜8 年後に必ず。残りは 3〜25 年のあいだ
  const loss = [...hit].map(([g]) => [g.id, r2(frac.get(g.id) ?? 0), Math.round(base.get(g.id) ?? 0)]).filter((x) => x[1] > 0.05).sort((a, b) => b[1] * b[2] - a[1] * a[2] || (a[0] < b[0] ? -1 : 1)).slice(0, 80);
  const count = pl.religionCount ?? religionCountFor(m), schedule = []; for (let i = 1; i < count; i++) schedule.push(12 * Math.round(3 + 22 * U(civ, id, "sched", i)));
  const entry = { id, at: mi, name, mortality: r2(m), severity: sev, count, eventId: ev?.eventId ?? null, engelDelay: 12 * Math.round(3 + 5 * U(civ, id, "engel")), engelDone: false, schedule, born: schedule.map(() => null), types: [], loss, phase: 0, done: false, forgot, recorded, lost: { scripts: lost.scripts, books: lost.books, schools: lost.schools, monuments: lost.monuments, cultures: lost.cultures.length } };
  A.list.push(entry);
  if (lost.scripts || lost.books || lost.schools || lost.monuments || lost.cultures.length) makeEvent(civ, w.sim.ctx.ids, { kind: "aftermath_lost", title: `災厄「${name}」のあと、${[lost.scripts && `文字 ${lost.scripts}`, lost.books && `聖典 ${lost.books}`, lost.schools && `学校・図書館・大学 ${lost.schools}`, lost.monuments && `記念建造物 ${lost.monuments}`, lost.cultures.length && `文化 ${lost.cultures.length}`].filter(Boolean).join("・")} が失われた`, participants: lost.cultures.slice(0, 6).map((c) => ({ entityId: c, role: "culture_shattered" })), location: null, causes: ev?.eventId ? [{ targetId: ev.eventId, relation: "caused_by", basis: "direct" }] : [], facts: { catastropheId: id, severity: sev, forgot, recorded }, why: "人も、それを支える仕組みも失われ、記録と技が途切れた" });
  return { forgot, recorded, lost, count };
}

// ======== 災厄から生まれる宗教 ========
function pickGroup(ctx, entry, salt) {
  const { civ } = ctx, cands = entry.loss.map(([gid, f, pop]) => [civ.groups[gid], f * pop]).filter(([g]) => g && g.pop > 0 && languageOfGroup(g) && civ.languages[languageOfGroup(g)]); if (!cands.length) return null;
  const tot = cands.reduce((a, [, w]) => a + w, 0); let x = U(civ, entry.id, "grp", salt, civ.monthIndex) * tot; for (const [g, w] of cands) { x -= w; if (x < 0) return g; } return cands[0][0];
}
/** 集団の主な信仰の一部（frac）を、新しい宗教へ移す。移した先が集団の主な信仰になる（言語から名付けるため） */
function convert(g, rid, frac) {
  const c = dominant(g); if (!c) return; const key = (x) => `${x.cultureId}|${x.religionId}|${x.speciesId}`; const moved = { ...c, religionId: rid, share: c.share * frac }; c.share *= 1 - frac;
  const same = g.cohorts.find((x) => x !== c && key(x) === key(moved)); if (same) same.share += moved.share; else g.cohorts.push(moved);
}
const cap = (civ) => Object.keys(civ.religions).length >= 150;
const baseEvent = (ctx, entry, r, g, title, why, type) => makeEvent(ctx.civ, ctx.ids, { kind: "religion_founded", title, participants: [{ entityId: g.id, role: "origin" }, { entityId: r.id, role: "religion" }], location: { cell: g.cell }, causes: entry.eventId ? [{ targetId: entry.eventId, relation: "caused_by", basis: "direct" }] : [], facts: { catastropheId: entry.id, type }, why });

/** エンゲル教: これまでの神への一神教から、カタストロフィを起こした神への不服従のもとで、天使だけを絶対に崇拝する一神教。分派しない（noSchism）。世界に 1 つだけで、2 度目の災厄では既存のエンゲル教が再び広まる */
export function birthEngel(ctx, entry) {
  const { civ, ids } = ctx, mi = civ.monthIndex, g = pickGroup(ctx, entry, "engel"); if (!g) return false; const lang = languageOfGroup(g), rng = seeded(entry.id, "engel", civ.historySeed ?? "");
  const old = Object.values(civ.religions).find((x) => x.engel);
  if (old) { convert(g, old.id, 0.4); entry.engelDone = true; entry.types.push("engel"); (old.origin.resurgedAt ??= []).push(mi); baseEvent(ctx, entry, old, g, `災厄「${entry.name}」のあと、${old.name}が再び広まった`, "天使だけを崇めよという教えが、再び大きな災厄を前に広がった", "engel"); return true; }
  const rid = createReligion(civ, ids, rng, { kind: "一神教" }), r = civ.religions[rid];
  // 不服従の相手: 災厄の被害を受けた集団の、最も多い一神教の神（無ければ新しく名付ける）
  const cnt = new Map(); for (const [gid] of entry.loss) { const gg = civ.groups[gid]; const rr = gg ? civ.religions[dominant(gg).religionId] : null; if (rr?.doctrine?.theology === "monotheism" && rr.deity && !rr.engel) cnt.set(rr.id, (cnt.get(rr.id) ?? 0) + (gg.pop ?? 0)); }
  const prev = [...cnt].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0], prevR = prev ? civ.religions[prev[0]] : null, defied = prevR?.deity ?? nameFor(civ, rng, lang, "person");
  const domains = ["sky", "war", "wisdom", "healing", "journey"], angels = [], taken = new Set([defied]); for (let i = 0; i < 4; i++) { let nm = nameFor(civ, rng, lang, "person"), k = 0; while (taken.has(nm) && k++ < 8) nm = nameFor(civ, rng, lang, "person"); taken.add(nm); angels.push({ id: `${rid}:g${i}`, name: nm, domain: domains[i], temper: i % 2 ? "stern" : "kind", rank: "high" }); }
  r.name = ENGEL_NAME; r.engel = true; r.noSchism = true; r.defined = true; r.founderId = null; r.holyCell = g.cell; r.deity = angels[0].name; r.origin = { catastropheId: entry.id, type: "engel", at: mi, defiedReligionId: prevR?.id ?? null, defiedGod: defied };
  r.pantheon = [...angels, { id: `${rid}:gdef`, name: defied, domain: "sky", temper: "rigid", rank: "defied" }];
  const d = { v: DOCTRINE_V, theology: "monotheism", afterlife: "merge", authority: "prophet", missionary: 0.55, exclusivity: 0.95, war: "defensive", learning: "neutral", secular: "separate", funeral: "fire", precepts: ["alms", "pilgrimage", "monogamy"], myth: { creation: "godwar", origin: "gift", end: "final_battle" }, fixed: {} };
  for (const [path] of FIELD_SPECS) d.fixed[path] = true; r.doctrine = d; r.org = { clergy: "selected", ranks: 3, head: "council", scripture: null };
  r.sites = { holy: [g.cell], pilgrimRoutes: [], festivals: [{ kind: "founding", month: (mi % 12) + 1 }, { kind: "dead", month: ((mi + 5) % 12) + 1 }] };
  convert(g, rid, 0.6); entry.engelDone = true; entry.types.push("engel"); entry.engelId = rid;
  baseEvent(ctx, entry, r, g, `災厄「${entry.name}」のあと、神への不服従を掲げ天使だけを崇める${ENGEL_NAME}が興った`, `災厄を起こした神${prevR ? `（${prevR.name}の神）` : ""}への不服従を説き、その使いである天使だけを絶対に崇めよと唱える者たちが現れた`, "engel");
  return true;
}
const KIND_BY_TYPE = Object.freeze({ penitential: ["一神教", "多神教"], millenarian: ["一神教"], revert: ["精霊信仰", "祖霊信仰"], relic: ["多神教"], acceptance: ["一神教"], custodian: ["多神教", "一神教"] });
const WHY = Object.freeze({ penitential: "「災厄は罪への罰だ」と説き、断食と悔い改めを求める者たちが現れた", millenarian: "「世の終わりが来た。救いは近い」と説く預言者が現れた", revert: "「昔の暮らしに帰れ」と説き、古い祖先と精霊の祭りを取り戻す者たちが現れた", relic: "旧世界の遺物を聖なるものとして崇める者たちが現れた", acceptance: "「死は恵みである。耐えよ」と説き、互いに分け合う者たちが現れた", custodian: "記録を守り、学びを絶やさないことを誓う教団が現れた" });
function birthOther(ctx, entry, i) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (cap(civ)) return true; const g = pickGroup(ctx, entry, `o${i}`); if (!g) return false;
  const L = lettersOf(civ), M = materialOf(civ), ruins = [...(civ.wcde.ruins ?? []).filter((x) => !x.decayed).map((x) => x.cell), ...Object.values(M.monuments).filter((x) => x.state === "ruin").map((x) => x.cell)];
  const hasKeepers = Object.values(L.books).some((b) => !b.lostAt) || Object.values(L.schools).some((s) => !s.lostAt);
  const w = [["penitential", 3], ["millenarian", 3], ["revert", 2], ["relic", ruins.length ? 2.5 : 0], ["acceptance", 1.5], ["custodian", hasKeepers ? 2.5 : 0.5]].filter(([t]) => !entry.types.includes(t));
  let tot = w.reduce((a, [, x]) => a + x, 0); if (tot <= 0) return true; let x = U(civ, entry.id, "type", i) * tot, type = w[0][0]; for (const [t, ww] of w) { x -= ww; if (x < 0) { type = t; break; } }
  const rng = seeded(entry.id, "other", i, civ.historySeed ?? ""), kinds = KIND_BY_TYPE[type], rid = createReligion(civ, ids, rng, { kind: kinds[Math.floor(rng() * kinds.length)] }), r = civ.religions[rid];
  let holy = g.cell; if (type === "relic") { let bd = 1e9; for (const c of ruins) { const d = distKm(ctx.world, g.cell, c); if (d < bd) { bd = d; holy = c; } } }
  r.origin = { catastropheId: entry.id, type, at: mi }; r.holyCell = holy; convert(g, rid, 0.6); entry.types.push(type); entry.born[i] = rid;
  baseEvent(ctx, entry, r, g, `災厄「${entry.name}」のあと、新しい教え（${ORIGIN_TYPE[type]}）が興った`, WHY[type], type);
  return true;
}
/** 年次: 災厄後の段階の節目・生まれる宗教・遺跡の朽ち */
export function stepAftermath(ctx) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (!civ.options.wcde) return; const A = civ.wcde.aftermath; if (!A?.list.length && !civ.wcde.ruins?.length) return;
  for (const r of civ.wcde.ruins ?? []) if (r.found && !r.decayed && mi - r.found.at >= 12 * RUIN_USABLE_YEARS) r.decayed = true; // 発見から 300 年で、手がかりは朽ちる
  for (const e of A?.list ?? []) {
    if (e.done) continue; const years = (mi - e.at) / 12, pi = phaseIndex(years);
    while (e.phase < pi) { e.phase++; const ph = PHASES[e.phase]?.ja ?? "新しい安定", txt = ["", "生き残りが小さな集団に分かれて暮らし、言語と風習が速く分かれていく", "旧世界の遺跡から、物と技が拾い集められていく", "小さな国々が並び立ち、世界が組み直されていく", "世界は、新しい安定のなかにある"][e.phase];
      makeEvent(civ, ids, { kind: "aftermath_phase", title: `災厄「${e.name}」のあとの「${ph}」の時代が始まった（${txt}）`, participants: [], location: null, causes: e.eventId ? [{ targetId: e.eventId, relation: "caused_by", basis: "direct" }] : [], facts: { catastropheId: e.id, phase: e.phase }, why: `災厄から ${Math.floor(years)} 年が経った` }); }
    if (!e.engelDone && mi - e.at >= e.engelDelay && birthEngel(ctx, e)) { /* 生まれた */ }
    e.schedule.forEach((off, i) => { if (!e.born[i] && mi - e.at >= off && years <= 40 && birthOther(ctx, e, i)) e.born[i] = e.born[i] ?? "done"; });
    if (years > 40 && e.phase >= 4) e.done = true;
  }
}

/** 遺跡の手がかり: 見つけた国の近く（300km 以内）の集団が、失った技術のうち最大 2 つを「書物に残る」状態にする（再発見が約 6 倍速くなる）。発見から 300 年で朽ちる（stepAftermath） */
export function ruinClues(ctx, ruin, st) {
  const { civ, world } = ctx; let n = 0;
  for (const g of Object.values(civ.groups).sort((a, b) => (a.id < b.id ? -1 : 1))) { if (g.stateId !== st.id || g.pop < 100 || distKm(world, g.cell, ruin.cell) > 300) continue; let k2 = 0; for (const k of Object.keys(g.tech.lost).sort()) { if (g.tech.lost[k] === true && k2 < 2) { g.tech.lost[k] = "recorded"; k2++; n++; } } }
  return n;
}
