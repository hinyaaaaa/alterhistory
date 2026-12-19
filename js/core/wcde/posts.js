// v7.5.0 B1: 任命基盤。国政の各役職（元首を除く）と軍（総司令官・軍団指揮官・副官）を、同じ「席（ポスト）」として扱う。
//   ・席ごとに、就いている人物を置く。担当国の保有者と軍人は人物台帳（civ.figures）に入る。ほかの国の保有者は、席の中の要約（entry.p）。
//     （全国を台帳に入れると、毎月の取り消し点の複製と 10,000 年のメモリが重くなるため）
//   ・効果: 能力と特性で、役職の効果が ±20%（entry.mult。officeEffects が掛ける）。任命・解任は、後ろ盾の勢力の支持に響く。
//   ・年齢で引退・病没する。後任は自動で上がる（軍は副官から。国政は担当国なら候補から、AI なら新しい人）。
//   ・AI は、役職の構成も決める（官僚の肥大で減らし、戦争・不安・財政の悩みに合う分野を足す）。決定的（hashSeed）。理由は出来事に残す。
//   ・A 分野の人物 wiki は、postsOf・holderOf・careerOf を読むだけ（書かない）。
import { appointerSkill, headAppointBonus } from "./org-effects.js";
import { hashSeed, rngOf } from "../civ/civ-state.js";
import { makeEvent } from "../civ/events.js";
import { OFFICES, officeInfo, officeJa, REGIMES, regimeOf, checkOffices, officeEffects } from "./regimes.js";
import { pname } from "./domains/naming.js";
import { assignOffices, ensureOffices, hasLegacyOffice } from "./founding.js";
import { fillOrg } from "./org.js";
import { eraOf } from "./era.js"; // v7.12: 解禁された統治の要素を、毎年、自動の国の役職へ入れる
import { corpsOf, appoint as corpsAppoint, appointChief, dismiss as corpsDismiss, dismissChief, installCommander } from "./corps.js";

export const SKILL_DOMS = Object.freeze(["admin", "mil", "econ", "faith", "law", "cult", "dipl", "intel"]);
/** 席の分野 → 後ろ盾になる勢力（任命・解任で支持が動く） */
export const BACKER_OF = Object.freeze({ admin: "bureaucrats", mil: "military", econ: "merchants", faith: "clergy", law: "commoners", cult: "artisans", dipl: "merchants", intel: "commoners" });
/** 国政の席の人物の特性。mult: 席の効果への加減（能力の効きとは別に、足し引きする） */
export const POST_TRAITS = Object.freeze({
  honest: { ja: "清廉", mult: 0.04 }, corrupt: { ja: "汚職", mult: -0.06 }, diligent: { ja: "勤勉", mult: 0.03 }, idle: { ja: "怠惰", mult: -0.04 },
  veteran: { ja: "老練", mult: 0.03 }, rash: { ja: "軽率", mult: -0.03 }, sharp: { ja: "切れ者", mult: 0.05 }, timid: { ja: "小心", mult: -0.02 },
});
const TRAIT_KEYS = Object.keys(POST_TRAITS);
export const MULT_LIMIT = 0.2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 10000) / 10000;

/** 席の効果の倍率（1 ± 0.2）。能力 0.5 が標準。dom は席の分野 */
export function postMult(dom, p) {
  if (!p) return 1;
  const sk = typeof p.sk === "number" ? p.sk : 0.5; let m = (sk - 0.5) * 0.5;
  for (const t of p.tr ?? []) m += POST_TRAITS[t]?.mult ?? 0;
  void dom; return r4(1 + clamp(m, -MULT_LIMIT, MULT_LIMIT));
}
/** 引退の年齢（人ごとに決まる）。56〜67 歳が基本で、時代が下ると少し延びる（文化・時代でゆらぐ） */
export const retireAge = (civ, id) => 56 + (hashSeed(civ.historySeed, "retire", String(id)) % 12) + Math.min(8, Math.floor(civ.monthIndex / 12 / 700));
const ageOf = (civ, bornAt) => (civ.monthIndex - bornAt) / 12;
const yearlyTurn = (civ, st) => (hashSeed(civ.historySeed, "posts", st.id) + civ.monthIndex) % 12 === 0;

/* ---------- 席の一覧と取り出し口（A 分野の人物 wiki が読む） ---------- */
export const postIdOf = Object.freeze({ office: (id) => `off:${id}`, chief: (svc) => `chief:${svc}`, corps: (cid) => `cmd:${cid}`, deputy: (cid, slot) => `dep:${cid}:${slot}` });
const holderView = (civ, e, dom) => { const p = e.p ?? null; return { figureId: e.figureId ?? null, name: e.holder?.name ?? null, look: e.holder?.look ?? 0, skill: p?.sk ?? null, traits: p?.tr ?? [], age: p ? Math.floor(ageOf(civ, p.born)) : null, since: e.since ?? null, mult: e.mult ?? postMult(dom, p) }; };
/** 国の席（空席を含む）。kind: office（国政）／chief（総司令官）／corps（軍団指揮官・艦隊司令）／deputy（副官） */
export function postsOf(civ, stateId) {
  const st = civ.states[stateId]; if (!st) return [];
  const out = [];
  for (const e of st.offices ?? []) { const i = officeInfo(e.id); if (!i || i.dom === "ruler") continue; out.push({ post: postIdOf.office(e.id), kind: "office", label: officeJa(e.id), domain: i.dom, holder: holderView(civ, e, i.dom) }); }
  const S = st.corps; if (S) {
    for (const svc of Object.keys(S.chiefs ?? {})) { const p = S.chiefs[svc]; out.push({ post: postIdOf.chief(svc), kind: "chief", label: `${{ land: "陸軍", sea: "海軍", air: "空軍", space: "宇宙軍" }[svc] ?? svc}総司令官`, domain: "mil", service: svc, holder: milView(civ, p) }); }
    for (const cp of corpsOf(st)) {
      out.push({ post: postIdOf.corps(cp.id), kind: "corps", label: cp.service === "sea" ? `${cp.name}司令` : `${cp.name}指揮官`, domain: "mil", service: cp.service, holder: milView(civ, cp.commander) });
      for (const [slot, p] of Object.entries(cp.officers ?? {})) out.push({ post: postIdOf.deputy(cp.id, slot), kind: "deputy", label: `${cp.name}副官`, domain: "mil", service: cp.service, holder: milView(civ, p) });
    }
  }
  return out;
}
const milView = (civ, p) => (p ? { figureId: p.figureId ?? null, name: p.name, look: 0, skill: p.skill ?? null, traits: p.traits ?? [], age: Math.floor((p.age ?? 40) + (civ.monthIndex - (p.since ?? civ.monthIndex)) / 12), since: p.since ?? null, mult: 1 } : { figureId: null, name: null, look: 0, skill: null, traits: [], age: null, since: null, mult: 1 });
/** 席に就いている人物の ID（台帳に入っていない国の保有者や空席は null。名前・能力は postsOf の holder で読める） */
export const holderOf = (civ, stateId, post) => postsOf(civ, stateId).find((x) => x.post === post)?.holder.figureId ?? null;
/** 人物の経歴: 就いた席の履歴（開いている席は to: null）。台帳に無ければ null */
export function careerOf(civ, figureId) {
  const f = civ.figures?.[figureId]; if (!f) return null;
  return { figureId: f.id, name: f.name, bornAt: f.bornAt, diedAt: f.diedAt ?? null, skill: f.skill ?? {}, traits: f.traits ?? [], posts: (f.posts ?? []).map((x) => ({ ...x })) };
}

/* ---------- 人物の生成（決定的） ---------- */
const personOf = (civ, key, dom, mi, { minSk = 0.15, spread = 0.75 } = {}) => {
  const r = rngOf(hashSeed(civ.historySeed, "postperson", ...key, mi)), n = r() < 0.5 ? 1 : r() < 0.4 ? 0 : 2, tr = [];
  while (tr.length < n) { const k = TRAIT_KEYS[Math.floor(r() * TRAIT_KEYS.length)]; if (!tr.includes(k)) tr.push(k); }
  return { sk: r2(minSk + spread * r()), tr, born: mi - (30 + Math.floor(r() * 24)) * 12, backer: BACKER_OF[dom] ?? "bureaucrats" };
};
const nameOf = (ctx, st, rng) => pname(ctx.nameGen, ctx.civ, ctx.civ.groups[st.capitalGroupId], rng) ?? "名もなき人";
const tracked = (st) => !!st.player;
const F_ = (st) => st.politics?.factions;
const nudge = (st, key, d) => { const f = F_(st)?.[key]; if (f) f.support = clamp((f.support ?? 0.5) + d, 0, 1); };

const figureFrom = (ctx, st, name, p, dom, look = 0) => {
  const { civ } = ctx, id = ctx.ids.next("person");
  const f = { id, name, bornAt: p.born, diedAt: null, role: "official", stateId: st.id, houseId: null, parents: null, children: [], speciesId: civ.groups[st.capitalGroupId]?.speciesId ?? "human", look, history: [{ at: civ.monthIndex, kind: "appeared", state: st.id }], skill: { [dom]: p.sk }, traits: [...p.tr], backer: p.backer, posts: [] };
  (civ.figures ??= {})[id] = f; return f;
};
const openPost = (civ, f, post, st, why) => { f.posts.push({ post, stateId: st.id, from: civ.monthIndex, to: null, why }); };
const closePost = (civ, f, why) => { const o = f.posts[f.posts.length - 1]; if (o && o.to == null) { o.to = civ.monthIndex; if (why) o.why = why; } };
const postEvent = (ctx, st, kind, title, f) => makeEvent(ctx.civ, ctx.ids, { kind, title, participants: [{ entityId: st.id, role: "state" }, ...(f ? [{ entityId: f.id, role: "official" }] : [])], location: ctx.civ.groups[st.capitalGroupId] ? { cell: ctx.civ.groups[st.capitalGroupId].cell } : null, provenance: "simulation" });

/* ---------- 国政の席 ---------- */
/** 席の保有者の要約（entry.p）がなければ作り、効果の倍率を保つ。担当国は人物台帳にも入れる */
export function ensureSeat(ctx, st, e) {
  const { civ } = ctx, i = officeInfo(e.id); if (!i || i.dom === "ruler") return;
  if (!e.p) e.p = personOf(civ, [st.id, e.id, e.since ?? 0], i.dom, e.since ?? civ.monthIndex);
  if (tracked(st) && !e.figureId) { const f = figureFrom(ctx, st, e.holder?.name ?? nameOf(ctx, st, rngOf(hashSeed(civ.historySeed, "pn", st.id, e.id))), e.p, i.dom, e.holder?.look ?? 0); openPost(civ, f, postIdOf.office(e.id), st, "初代の任命"); e.figureId = f.id; }
  e.mult = postMult(i.dom, e.p);
}
function vacate(ctx, st, e, why) {
  const { civ } = ctx, i = officeInfo(e.id), f = e.figureId ? civ.figures[e.figureId] : null;
  if (f) { closePost(civ, f, why); if (why === "病没" || why === "老衰") { f.diedAt = civ.monthIndex; f.history.push({ at: civ.monthIndex, kind: "died", why }); } else if (why === "引退") f.history.push({ at: civ.monthIndex, kind: "retired" }); }
  e.figureId = null; e.p = null; e.holder = null; void i;
}
/** 後任を置く。担当国は、候補（st.talent）の最良者。AI は新しい人 */
function fill(ctx, st, e, why) {
  const { civ } = ctx, i = officeInfo(e.id), mi = civ.monthIndex;
  let f = null;
  if (tracked(st)) { const best = (st.talent ?? []).map((id) => civ.figures[id]).filter((x) => x && x.diedAt == null).sort((a, b) => (b.skill?.[i.dom] ?? 0.3) - (a.skill?.[i.dom] ?? 0.3))[0]; if (best) { f = best; st.talent = st.talent.filter((x) => x !== best.id); } }
  if (f) { e.p = { sk: f.skill?.[i.dom] ?? 0.4, tr: f.traits ?? [], born: f.bornAt, backer: f.backer ?? BACKER_OF[i.dom] }; e.holder = { name: f.name, look: f.look ?? 0 }; e.figureId = f.id; openPost(civ, f, postIdOf.office(e.id), st, why); }
  else { const as = appointerSkill(st, e.id); e.p = personOf(civ, [st.id, e.id], i.dom, mi, as == null ? {} : { minSk: clamp(0.15 + 0.3 * (as - 0.5), 0.05, 0.3) }); /* 任命する役職の担い手が有能なほど、よい人物が選ばれる */ e.holder = { name: nameOf(ctx, st, rngOf(hashSeed(civ.historySeed, "pname", st.id, e.id, mi))), look: Math.floor(rngOf(hashSeed(civ.historySeed, "plook", st.id, e.id, mi))() * 12) }; e.figureId = null; if (tracked(st)) { f = figureFrom(ctx, st, e.holder.name, e.p, i.dom, e.holder.look); openPost(civ, f, postIdOf.office(e.id), st, why); e.figureId = f.id; } }
  e.since = mi; e.mult = postMult(i.dom, e.p); st.interpDirty = true; if (headAppointBonus(st, e.id)) nudge(st, e.p.backer, headAppointBonus(st, e.id)); return f;
}
/** 担当国の候補（人物台帳に入る）を、分野ごとに 2 人まで保つ。古い候補は台帳から外す */
function refillTalent(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex; st.talent = (st.talent ?? []).filter((id) => { const f = civ.figures[id]; if (!f || f.diedAt != null) return false; if (ageOf(civ, f.bornAt) > retireAge(civ, id) - 4) { delete civ.figures[id]; return false; } return true; });
  const doms = new Set((st.offices ?? []).map((e) => officeInfo(e.id)?.dom).filter((d) => d && d !== "ruler")), have = {};
  for (const id of st.talent) for (const d of Object.keys(civ.figures[id].skill ?? {})) have[d] = (have[d] ?? 0) + 1;
  for (const d of doms) while ((have[d] ?? 0) < 2 && st.talent.length < 24) { const p = personOf(civ, [st.id, "talent", d, have[d] ?? 0], d, mi), f = figureFrom(ctx, st, nameOf(ctx, st, rngOf(hashSeed(civ.historySeed, "tname", st.id, d, mi, have[d] ?? 0))), p, d); st.talent.push(f.id); have[d] = (have[d] ?? 0) + 1; }
}
/** 毎年（国ごとに月をずらす）: 席の要約をそろえ、引退・病没の後任を置く。担当国は候補を補う */
export function stepPosts(ctx) {
  const { civ } = ctx;
  for (const st of Object.values(civ.states)) {
    if (!st.alive || !yearlyTurn(civ, st)) continue;
    if (!st.offices?.length || hasLegacyOffice(st)) ensureOffices(ctx, st); // AI の国にも官制を置く（これまでは、画面が読んだときに初めて置かれた）。官制の構成を AI が決めるための前提
    if (!st.offices?.length) continue;
    if (st.org?.nodes?.length && !st.org.manual) { try { if (fillOrg(st.org, st.orgRegime ?? regimeOf(st), eraOf(st)) > 0) st.interpDirty = true; } catch { /* 既定 */ } } // v7.12: 手で組んだ組織図（manual）には足さない
    for (const e of st.offices) {
      const i = officeInfo(e.id); if (!i || i.dom === "ruler") continue;
      ensureSeat(ctx, st, e); const age = ageOf(civ, e.p.born); if (age < 56) continue;
      const rr = rngOf(hashSeed(civ.historySeed, "postdeath", st.id, e.id, civ.monthIndex))(), pDie = clamp(0.015 + (age - 55) * 0.012, 0, 0.35);
      const why = age >= retireAge(civ, e.figureId ?? `${st.id}:${e.id}`) ? "引退" : rr < pDie ? (age > 72 ? "老衰" : "病没") : null; if (!why) continue;
      const old = e.holder?.name, f0 = e.figureId ? civ.figures[e.figureId] : null; vacate(ctx, st, e, why);
      const nf = fill(ctx, st, e, why === "引退" ? "引退した後任" : "欠員の補充");
      if (tracked(st)) postEvent(ctx, st, "post_changed", `${st.name}で、${officeJa(e.id)}の${old ?? "前任者"}が${why}し、${e.holder?.name ?? "後任"}が就いた`, nf ?? f0);
    }
    if (tracked(st)) { refillTalent(ctx, st); stepMilitaryPosts(ctx, st); } else restructure(ctx, st);
  }
}

/* ---------- 担当国の任命・解任（命令 post.appoint / post.dismiss） ---------- */
function seatOf(civ, st, post) {
  if (typeof post !== "string") return null; const [k, a, b] = post.split(":");
  if (k === "off") { const e = (st.offices ?? []).find((x) => x.id === a), i = e && officeInfo(a); return e && i && i.dom !== "ruler" ? { kind: "office", e, dom: i.dom } : null; }
  if (k === "chief") return st.corps?.chiefs && a in st.corps.chiefs ? { kind: "chief", service: a } : null;
  if (k === "cmd") { const cp = corpsOf(st).find((c) => c.id === a); return cp ? { kind: "corps", cp } : null; }
  if (k === "dep") { const cp = corpsOf(st).find((c) => c.id === a); return cp && b ? { kind: "deputy", cp, slot: b } : null; }
  return null;
}
export function appointPost(ctx, st, { post, figureId }) {
  const { civ } = ctx, s = seatOf(civ, st, post); if (!s) return { ok: false, error: "その席はありません（元首は任命の対象外です）" };
  if (s.kind !== "office") { // 軍の席は、既存の仕組み（corps.appoint・corps.appointChief）の上に載せる
    const r = s.kind === "chief" ? appointChief(ctx, st, { service: s.service, personId: figureId }) : corpsAppoint(ctx, st, { corpsId: s.cp.id, slot: s.kind === "deputy" ? s.slot : "commander", personId: figureId });
    if (r?.ok === false) return { ok: false, error: r.error ?? r.reason }; stepMilitaryPosts(ctx, st); return { ok: true };
  }
  const f = civ.figures[figureId]; if (!f || f.diedAt != null || f.stateId !== st.id) return { ok: false, error: "その候補はいません" };
  if (!(st.talent ?? []).includes(figureId)) return { ok: false, error: "その人物は、すでに別の席に就いています（先に解任してください）" };
  const i = officeInfo(s.e.id), old = s.e.figureId ? civ.figures[s.e.figureId] : null, oldName = s.e.holder?.name;
  if (old) { closePost(civ, old, "解任（交代）"); nudge(st, old.backer ?? BACKER_OF[i.dom], -0.03); st.talent.push(old.id); }
  st.talent = st.talent.filter((x) => x !== figureId); s.e.p = { sk: f.skill?.[i.dom] ?? 0.4, tr: f.traits ?? [], born: f.bornAt, backer: f.backer ?? BACKER_OF[i.dom] };
  s.e.holder = { name: f.name, look: f.look ?? 0 }; s.e.figureId = f.id; s.e.since = civ.monthIndex; s.e.mult = postMult(i.dom, s.e.p); openPost(civ, f, post, st, "任命"); nudge(st, s.e.p.backer, 0.02); st.interpDirty = true;
  postEvent(ctx, st, "post_changed", `${st.name}が、${officeJa(s.e.id)}に${f.name}を任じた${oldName ? `（${oldName}に代えて）` : ""}`, f); return { ok: true };
}
export function dismissPost(ctx, st, { post }) {
  const { civ } = ctx, s = seatOf(civ, st, post); if (!s) return { ok: false, error: "その席はありません（元首は任命の対象外です）" };
  if (s.kind !== "office") { const r = s.kind === "chief" ? dismissChief(st, { service: s.service }) : s.kind === "deputy" ? corpsDismiss(st, { corpsId: s.cp.id, slot: s.slot }) : { ok: false, error: "指揮官は別の人物を任命してください" }; if (r?.ok === false) return { ok: false, error: r.error ?? r.reason }; stepMilitaryPosts(ctx, st); return { ok: true }; }
  const i = officeInfo(s.e.id), old = s.e.figureId ? civ.figures[s.e.figureId] : null, oldName = s.e.holder?.name; if (!s.e.holder) return { ok: false, error: "その席は空いています" };
  if (old) { closePost(civ, old, "解任"); nudge(st, old.backer ?? BACKER_OF[i.dom], -0.03); }
  const nf = fill(ctx, st, s.e, "解任のあとの補充"); if (old) st.talent = [...(st.talent ?? []), old.id]; // v7.6: 解任した本人を、すぐ後任に選び直さない（候補へ戻すのは補充のあと） postEvent(ctx, st, "post_changed", `${st.name}で、${officeJa(s.e.id)}の${oldName ?? "前任者"}が解任され、${s.e.holder?.name ?? "後任"}が就いた`, nf); return { ok: true };
}
export function registerPostCommands(defineCommand, A) {
  const run = (fn) => (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!st.player) return { ok: false, error: "任命できるのは担当国だけです" }; const r = fn(w.sim.ctx, st, c); if (r?.ok === false) return { ok: false, error: r.error }; w.sim.ctx._byState = null; return { ok: true, result: r }; };
  defineCommand("post.appoint", { authorities: [A.PLAYER], control: true, apply: run(appointPost) });
  defineCommand("post.dismiss", { authorities: [A.PLAYER], control: true, apply: run(dismissPost) });
}

/* ---------- 軍の席: 人物台帳との結びつきと、引退（担当国。AI の引退は corps.js が従来どおり） ---------- */
/** 軍団の人物（指揮官・副官・総司令官）を台帳へ結び、就いた席の履歴をそろえる。担当国の軍だけ */
export function stepMilitaryPosts(ctx, st) {
  const { civ } = ctx, S = st.corps; if (!S || !tracked(st)) return; const mi = civ.monthIndex, now = new Map();
  const add = (p, post) => { if (p && !p.dead) now.set(p, post); };
  for (const [svc, p] of Object.entries(S.chiefs ?? {})) add(p, postIdOf.chief(svc));
  for (const cp of corpsOf(st)) { add(cp.commander, postIdOf.corps(cp.id)); for (const [slot, p] of Object.entries(cp.officers ?? {})) add(p, postIdOf.deputy(cp.id, slot)); }
  const held = new Set();
  for (const [p, post] of now) {
    let f = civ.figures?.[p.figureId ?? p.id];
    if (!f) { f = { id: p.id, name: p.name, bornAt: (p.since ?? mi) - (p.age ?? 40) * 12, diedAt: null, role: "officer", stateId: st.id, houseId: null, parents: null, children: [], speciesId: "human", history: [{ at: p.since ?? mi, kind: "appeared", state: st.id }], skill: { mil: p.skill }, traits: [...(p.traits ?? [])], backer: p.backer ?? "military", service: p.service ?? "land", posts: [] }; (civ.figures ??= {})[f.id] = f; }
    p.figureId = f.id; f.skill = { ...f.skill, mil: p.skill }; f.traits = [...(p.traits ?? [])]; held.add(f.id);
    const last = f.posts[f.posts.length - 1]; if (!last || last.to != null || last.post !== post) { if (last && last.to == null) last.to = mi, last.why = "異動"; f.posts.push({ post, stateId: st.id, from: mi, to: null, why: last ? "異動・昇進" : "着任" }); }
  }
  for (const f of Object.values(civ.figures)) { if (f.role !== "officer" || f.stateId !== st.id || held.has(f.id)) continue; const last = f.posts[f.posts.length - 1]; if (last && last.to == null) { last.to = mi; last.why = "退任・解任"; } } // ※ 担当国の軍人だけの小さな走査（年 1 回）
  retireMilitary(ctx, st);
}
function retireMilitary(ctx, st) {
  const { civ } = ctx, S = st.corps, mi = civ.monthIndex, old = (p) => p && !p.dead && ageOf(civ, (p.since ?? mi) - (p.age ?? 40) * 12) > retireAge(civ, p.id);
  for (const cp of corpsOf(st)) {
    for (const [slot, p] of Object.entries(cp.officers ?? {})) if (old(p)) { delete cp.officers[slot]; markRetired(civ, p, "引退"); }
    if (old(cp.commander)) { const p0 = cp.commander, best = Object.entries(cp.officers ?? {}).sort((a, b) => (b[1].skill ?? 0) - (a[1].skill ?? 0))[0]; markRetired(civ, p0, "引退");
      if (best) { delete cp.officers[best[0]]; installCommander(st, cp, best[1], best[0]); postEvent(ctx, st, "post_changed", `${st.name}の${cp.name}で、${p0.name}が引退し、副官の${best[1].name}が昇進した`, civ.figures[best[1].figureId ?? best[1].id]); } else { cp.commander = null; cp.vacant = true; } }
  }
  for (const [svc, p] of Object.entries(S.chiefs ?? {})) if (old(p)) { markRetired(civ, p, "引退"); S.chiefs[svc] = null; postEvent(ctx, st, "post_changed", `${st.name}の${{ land: "陸軍", sea: "海軍", air: "空軍", space: "宇宙軍" }[svc] ?? svc}総司令官${p.name}が引退した`, civ.figures[p.figureId ?? p.id]); }
}
function markRetired(civ, p, why) { const f = civ.figures?.[p.figureId ?? p.id]; if (f) { closePost(civ, f, why); f.history.push({ at: civ.monthIndex, kind: "retired" }); } p.dead = true; p.cause = why; }

/* ---------- AI の役職の再編（構成も AI が決める） ---------- */
/** 年 1 回、国ごとに低い確率で。官僚が肥大していれば、効果の薄い役職を 1 つ減らす。そうでなければ、悩みに合う分野の役職を 1 つ足す */
export function restructure(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex, rg = regimeOf(st), R = REGIMES[rg]; if (!R || !st.offices?.length) return false;
  if (hashSeed(civ.historySeed, "restructure", st.id, mi) % 100 >= 6) return false;
  const have = st.offices.map((e) => e.id), eff = officeEffects(st, mi), war = (civ.activeWarIds ?? []).some((id) => [...civ.wars[id].sides.a, ...civ.wars[id].sides.d].includes(st.id));
  let ids = null, why = "";
  if (eff.extra > 0 && have.length > 5) {
    const cand = st.offices.filter((e) => { const i = officeInfo(e.id); return i && i.dom !== "ruler"; }).sort((a, b) => (officeInfo(b.id).tier - officeInfo(a.id).tier) || (a.id < b.id ? -1 : 1))[0];
    if (cand) { ids = have.filter((x) => x !== cand.id); why = `官僚が肥大したため、${officeJa(cand.id)}を廃した`; }
  } else {
    const want = war ? "mil" : st.stability < 0.4 ? "law" : st.treasury < 0 ? "econ" : SKILL_DOMS[hashSeed(civ.historySeed, "wantdom", st.id, mi) % SKILL_DOMS.length];
    const pool = R.offices.filter((x) => !have.includes(x) && OFFICES[x]?.[1] === want); if (!pool.length || have.length >= eff.comfort + 2) return false;
    const pick = pool[hashSeed(civ.historySeed, "pickoff", st.id, mi) % pool.length]; ids = [...have, pick]; why = `${war ? "戦時に備え" : st.stability < 0.4 ? "治安のため" : st.treasury < 0 ? "財政のため" : "官制を整え"}、${officeJa(pick)}を置いた`;
  }
  if (!ids || checkOffices(rg, ids)) return false;
  assignOffices(ctx, st, ids, { keep: st.offices });
  makeEvent(civ, ctx.ids, { kind: "office_reform", title: `${st.name}が官制を改めた（${why}）`, participants: [{ entityId: st.id, role: "state" }], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, provenance: "simulation", why });
  return true;
}
