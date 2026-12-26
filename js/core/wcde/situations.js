// v7.6.1: 局面（Situation）エンジン。データは situations-data.js。
//   ・局面は st.sit（進行中）に持ち、段階ごとに出来事を 1 つ年表に残す（前兆→経過→山場→結果の連鎖。原因は直前の出来事）。
//   ・結果は数値だけでなく、状態を変える: 法（st.laws。寛容度・同化度の実際の値を動かし、既存の人口の緊張・同化の計算がそれを読む）／
//     伝承（st.legends）／制度（st.inst）／痕跡（st.legacy。のちの局面の条件になる）／別の局面の予約（st.sitq）。
//   ・担当国は、段階ごとに決断（kind=situation）で選ぶ。アルゴリズム国家は、同じ選択肢から利害で選ぶ（決定的）。
//   ・保存: st.sit / st.sitq / st.sitSeen / st.laws / st.legends / st.inst / st.legacy はすべて素の JSON。無ければ作る（旧セーブはそのまま読める）。
import { hashSeed, rngOf } from "../civ/civ-state.js";
import { byState } from "../civ/spatial.js";
import { makeEvent, withCause } from "../civ/events.js";
import { registerDecision, raise } from "./decisions.js";
import { isLive, pendingOf } from "./decision-state.js";
import { regimeClass } from "./arcs.js";
import { eraOf } from "./era.js";
import { placeName } from "./warfare.js";
import { nameFor, languageOfGroup } from "./domains/language.js";
import { enqueue } from "../civ/compaction-queue.js";
import { neighborStates, declareWar, atWarWith, WAR_REASON_JA } from "../civ/diplomacy.js";
import { addShock } from "./shocks.js";
import { TEMPLATES, TPL_BY_ID, CAST_JA, ERA_BAND, liveTokens } from "./situations-data.js";
import { LAWS, setLaw, lawOf } from "./laws.js";
import { compositionOf, pressureOf } from "./pressure.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const U = (civ, ...p) => (hashSeed(civ.historySeed, "sit", ...p) % 1000003) / 1000003;
const FAC = Object.freeze({ nob: "nobility", mil: "military", clr: "clergy", mer: "merchants", com: "commoners", bur: "bureaucrats", art: "artisans", clan: "clans" });
const FAC_JA = Object.freeze({ nob: "貴族", mil: "軍", clr: "聖職者", mer: "商人", com: "民衆", bur: "官僚", art: "職人", clan: "氏族" });

/** 開始の頻度（6 か月に 1 度の判定ごとの確率）。担当国は 12 年に 1 度ほど、アルゴリズム国家は 80 年に 1 度ほど */
export const SIT_RATE = Object.freeze({ player: 0.04, ai: 0.006 });
const MAX_ACTIVE = 2, LEGACY_LIFE = 1200, LEGEND_CAP = 40;

// ---- 法は laws.js（状態として保存。制定の時点で寛容度・同化度・自治を実際に動かす）
export { LAWS, setLaw, lawOf };

// ---- 国の宗教の構成（pressure.js と同じ数え方）
const faithOf = (ctx, st) => { const c = compositionOf(ctx, st); return { tot: c.tot, dom: c.dom, minority: c.minority }; };
const scaleOf = (st) => 20 + (st.pop ?? 0) * 0.0003;

// ---- 結果の適用（状態を変える）
// ---- 登場人物（実在の人物として civ.figures に残る。局面の出来事に参加し、生死・失脚・栄達が経歴になる。のちの局面（こだま）が、その名を語る）
function makeFigure(ctx, st, cast, tpl) {
  const { civ, ids } = ctx, mi = civ.monthIndex, lang = languageOfGroup(civ.groups[st.capitalGroupId]); if (!lang || !civ.languages?.[lang]) return null;
  const name = nameFor(civ, rngOf(hashSeed(civ.historySeed, "sitfig", st.id, mi, tpl.id)), lang, "person"); if (!name) return null;
  const f = { id: ids.next("person"), name, bornAt: mi - (28 + (hashSeed(st.id, "sitage", mi, tpl.id) % 32)) * 12, diedAt: null, role: `sit_${cast}`, stateId: st.id, houseId: null, parents: null, children: [], speciesId: civ.groups[st.capitalGroupId]?.speciesId ?? "human", history: [{ at: mi, kind: "appeared", stateId: st.id }, { at: mi, kind: "rose_to_prominence", note: `「${tpl.title}」の${CAST_JA[cast]}として表に出た` }], career: cast, sit: tpl.id };
  (civ.figures ??= {})[f.id] = f; (st.fates ??= []).push({ id: f.id, at: Math.max(mi + 24, f.bornAt + (60 + (hashSeed(st.id, "sitlife", mi, tpl.id) % 22)) * 12) }); return f; // 寿命が来れば、自然に亡くなる（人物が際限なく増えない。亡くなれば圧縮の対象になる）
}
const KIND_NOTE = { die: "処刑された", exile: "国外へ追われた", jail: "投獄された", rise: "取り立てられた" };
function fateOf(ctx, st, how, info) {
  const f = info.fig ? ctx.civ.figures?.[info.fig] : null; if (!f || f.diedAt != null) return; const mi = ctx.civ.monthIndex;
  f.history.push({ at: mi, kind: how === "die" ? "executed" : how === "exile" ? "exiled" : how === "jail" ? "jailed" : "rose", note: `「${TPL_BY_ID[info.tpl]?.title ?? ""}」で${KIND_NOTE[how]}` });
  if (how === "die") { f.diedAt = mi; enqueue(ctx, "hist", f.id, mi); enqueue(ctx, "fig", f.id, mi); }
  const M = (st.remembered ??= []); M.push({ fig: f.id, name: f.name, tpl: info.tpl, kind: how, at: mi }); if (M.length > 16) M.shift();
}
function spreadTo(ctx, st, tplId, delay, info) {
  const { civ } = ctx, mi = civ.monthIndex, t = TPL_BY_ID[tplId]; if (!t) return;
  let n = 0; for (const id of neighborStates(ctx, st)) { if (n >= 2) break; const nb = civ.states[id]; if (!nb?.alive || nb.sit?.some((r) => r.tpl === tplId) || nb.sitq?.some((q) => q.tpl === tplId)) continue; if (U(civ, st.id, id, mi, tplId, "spread") > 0.7) continue; (nb.sitq ??= []).push({ tpl: tplId, at: mi + delay + Math.floor(U(civ, id, mi, tplId, "lag") * 6), cause: info.eventId, from: st.id }); n++; }
}
function escalate(ctx, st, reason, info) {
  const { civ } = ctx; if (!WAR_REASON_JA[reason] || !st.warIds) return; let pick = null, low = 1e9;
  for (const id of neighborStates(ctx, st)) { const o = civ.states[id]; if (!o?.alive || !o.warIds || atWarWith(civ, st, o)) continue; const r = st.relations?.[id] ?? 0; if (r < low || (r === low && id < pick?.id)) { low = r; pick = o; } }
  if (!pick) return; if (ctx.crisisGate && !st.player && !pick.player) { const g = ctx.crisisGate(ctx, st, pick, { reason, provenance: "simulation" }); if (g?.war) info.war = g.war.id; else if (g?.crisis) info.crisis = g.crisis.id; return; } /* v7.9.x M3: 宣戦は危機の出口。AI どうしは段階を踏む */ const w = declareWar(ctx, st, pick, { reason, provenance: "simulation" }); if (w) info.war = w.id;
}
/** v7.9.x M3: 局面の結果から、危機の火種（crisis:）・保障（guarantee:）・中立（neutral:）を起こす。相手は、関係がいちばん悪い隣国（保障は、関係がよく、脅かされている弱い隣国） */
function crisisSeed(ctx, st, kind, info) {
  const { civ } = ctx; if (!st.warIds || !ctx.crisisApi) return; const pickBy = (ok, score) => { let pick = null, best = -1e9; for (const id of neighborStates(ctx, st)) { const o = civ.states[id]; if (!o?.alive || !o.warIds || !ok(o)) continue; const v = score(o); if (v > best || (v === best && id < pick?.id)) { best = v; pick = o; } } return pick; };
  if (kind === "neutral") { ctx.crisisApi.neutral(ctx, st, info); return; }
  if (kind === "guarantee") { const o = pickBy((x) => !atWarWith(civ, st, x) && (st.relations?.[x.id] ?? 0) > 10, (x) => -(x.army ?? 0)); if (o) ctx.crisisApi.guarantee(ctx, st, o, info); return; }
  const o = pickBy((x) => !atWarWith(civ, st, x), (x) => -(st.relations?.[x.id] ?? 0)); if (o) ctx.crisisApi.open(ctx, st, o, { reason: kind, info });
}

export function applyToken(ctx, st, t, info) {
  const { civ } = ctx, mi = civ.monthIndex; let m;
  if ((m = /^fac:(\w+)([+-]\d+(?:\.\d+)?)$/.exec(t))) { const f = st.politics?.factions?.[FAC[m[1]]]; if (f) f.support = clamp(f.support + +m[2] * 0.01); return; }
  if ((m = /^(stab|tre|leg|tens|pop)([+-]\d+(?:\.\d+)?)$/.exec(t))) {
    const k = m[1], v = +m[2];
    if (k === "stab") st.stability = clamp(st.stability + v * 0.01);
    else if (k === "tre") st.treasury += v * scaleOf(st) * 0.5;
    else if (k === "leg") { if (v < 0) addShock(st, mi, "event", -v * 0.01, 10); else st.stability = clamp(st.stability + v * 0.005); }
    else if (k === "pop") { const f = 1 + v / 100; for (const g of byState(ctx).get(st.id) ?? []) g.pop = Math.max(1, g.pop * f); st.pop = Math.max(0, st.pop * f); }
    else { const dom = faithOf(ctx, st).dom; for (const g of byState(ctx).get(st.id) ?? []) for (const c of g.cohorts ?? []) if (c.religionId !== dom || !dom) c.tension = clamp(c.tension * (1 + v * 0.05)); } // 少数派の人々の緊張
    return;
  }
  if ((m = /^law:(\w+)=(\w+)$/.exec(t))) { if (setLaw(st, m[1], m[2], mi)) info.laws.push(LAWS[m[1]][m[2]].ja); return; }
  if ((m = /^legacy:(\w+)$/.exec(t))) { (st.legacy ??= {})[m[1]] = mi; return; }
  if ((m = /^legend:(\w+)$/.exec(t))) { const L = (st.legends ??= []); L.push({ kind: m[1], tpl: info.tpl, at: mi, place: info.place }); if (L.length > LEGEND_CAP) L.shift(); return; }
  if ((m = /^inst:(\w+)$/.exec(t))) { (st.inst ??= {})[m[1]] = mi; return; }
  if ((m = /^seed:([\w.]+)@(\d+)$/.exec(t))) { (st.sitq ??= []).push({ tpl: m[1], at: mi + +m[2], cause: info.eventId }); return; }
  if ((m = /^spread:([\w.]+)@(\d+)$/.exec(t))) { spreadTo(ctx, st, m[1], +m[2], info); return; } // 波及: 隣国で同じ種類の局面が（遅れて）始まる。原因は、この国の出来事
  if ((m = /^crisis:(\w+)$/.exec(t))) { crisisSeed(ctx, st, m[1] === "dispute" ? "dispute" : m[1], info); return; } // v7.9.x M3: 危機の火種（抗議の段階から始まる）
  if ((m = /^(guarantee|neutral):(\w+)$/.exec(t))) { crisisSeed(ctx, st, m[1], info); return; } // v7.9.x M3: 保障を与える／中立を宣言する
  if ((m = /^war:(\w+)$/.exec(t))) { escalate(ctx, st, m[1], info); return; } // 小さな出来事が、隣国との本物の戦争になる
  if ((m = /^fig:(die|exile|jail|rise)$/.exec(t))) { fateOf(ctx, st, m[1], info); return; } // 局面に登場した人物の行く末
}

// ---- 選択肢の見え方（効果の方向だけを示す。メリットとデメリットの両方が見える）
const KEY_JA = Object.freeze({ stab: "安定度", tre: "国庫", leg: "正統性", pop: "人口", tens: "少数派の緊張" });
export function hintOfTokens(tokens) {
  const up = [], down = [], sp = []; let m;
  for (const t of tokens) {
    if ((m = /^fac:(\w+)([+-])/.exec(t))) { (m[2] === "+" ? up : down).push(`${FAC_JA[m[1]] ?? m[1]}の支持`); continue; }
    if (/^(crisis|guarantee|neutral):/.test(t)) { sp.push("外交の危機が動く"); continue; } /* v7.9.x M3 */ if ((m = /^(stab|tre|leg|pop|tens)([+-])/.exec(t))) { const good = (m[2] === "+") !== (m[1] === "tens"); (good ? up : down).push(KEY_JA[m[1]]); continue; }
    if ((m = /^law:(\w+)=(\w+)/.exec(t))) { sp.push(`${LAWS[m[1]]?.[m[2]]?.ja ?? "法"}が定まる`); continue; }
    if (t.startsWith("legend:")) sp.push("伝承が残る"); else if (t.startsWith("inst:")) sp.push("制度が生まれる");
  }
  return [...sp, up.length ? `＋${[...new Set(up)].join("・")}` : "", down.length ? `−${[...new Set(down)].join("・")}` : ""].filter(Boolean).join("　");
}

// ---- 開始の条件
function eligible(ctx, st, tpl, fa, pr, era, mi) {
  if (era < (tpl.e?.[0] ?? 0) || era > (tpl.e?.[1] ?? 5)) return false;
  if (tpl.rg && !tpl.rg.includes(regimeClass(st))) return false;
  if (mi - (st.sitSeen?.[tpl.id] ?? -99999) < tpl.cd) return false;
  if (st.sit?.some((r) => r.tpl === tpl.id)) return false;
  const n = tpl.needs; if (!n) return true;
  if (n.faith && !fa.dom) return false;
  if (n.minPop && (st.pop ?? 0) < n.minPop) return false;
  if (n.war != null && !!st.warIds?.length !== n.war) return false;
  const pressOk = !n.press || Object.keys(n.press).every((k) => (pr[k] ?? 0) >= n.press[k]);
  if (!n.alt && !pressOk) return false;
  if (n.law) for (const c in n.law) if ((lawOf(st, c) ?? "none") !== n.law[c]) return false;
  if (n.nolaw) for (const c of n.nolaw) if (lawOf(st, c)) return false;
  if (n.inst) for (const k of n.inst) if (st.inst?.[k] == null) return false;
  if (n.noinst) for (const k of n.noinst) if (st.inst?.[k] != null) return false;
  if (n.legacy) { const age = n.legacyAge ?? 0, legOk = n.legacy.some((k) => st.legacy?.[k] != null && mi - st.legacy[k] >= age && mi - st.legacy[k] <= LEGACY_LIFE); if (n.alt ? !(pressOk || legOk) : !legOk) return false; } else if (n.alt && !pressOk) return false;
  return true;
}
const weightOf = (tpl, fa, pr) => tpl.w * (tpl.needs?.faith ? 0.6 + fa.minority * 3 : 1) * (tpl.pk ? 0.6 + 2.4 * (pr[tpl.pk] ?? 0) : 1);

const fill = (t, rec, st) => String(t).replaceAll("{who}", rec.who ?? CAST_JA[rec.cast]).replaceAll("{old}", rec.old ?? "かつての騒ぎの当事者").replaceAll("{place}", rec.place).replaceAll("{s}", st.name).replaceAll("{L}", st.leader?.name ?? "指導者");
const stageLabel = (tpl, i) => (i === 0 ? "omen" : i === tpl.stages.length - 1 ? "outcome" : i === tpl.stages.length - 2 ? "climax" : "progress");
const optOf = (tpl, rec, i) => { const s = tpl.stages[rec.stage]; return i >= s.opts.length ? s.none : s.opts[i]; };
const liveOf = (rec, o) => liveTokens(o.cons, { cast: rec.cast, rg: rec.rg, eb: rec.eb });

/** その局面を、いま起こせるか（進行中でなく、間もなくもない）。国家決断が局面を起こすときの検査 */
export function readyFor(ctx, st, tplId) { const t = TPL_BY_ID[tplId]; return !!t && ctx.civ.monthIndex - (st.sitSeen?.[tplId] ?? -99999) >= t.cd && !st.sit?.some((r) => r.tpl === tplId); }
/** 創造主の直接命令: 局面を始める／法を定める */
export function creatorStartSituation(ctx, c) { const st = ctx.civ.states[c.stateId], t = TPL_BY_ID[c.template]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!t) return { ok: false, error: "その局面はありません" }; if (st.sit?.some((r) => r.tpl === t.id)) return { ok: false, error: "すでに進行中" }; const rec = startSituation(ctx, st, t); return { ok: true, result: { id: rec.id } }; }
export function creatorSetLaw(ctx, c) { const st = ctx.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!LAWS[c.category]?.[c.law]) return { ok: false, error: "その法はありません" }; return setLaw(st, c.category, c.law, ctx.civ.monthIndex) ? { ok: true } : { ok: false, error: "すでにその法が敷かれています" }; }

/** 局面を始める。段階 0 から。cause は原因の出来事の ID（別の局面の予約から始まるとき） */
export function startSituation(ctx, st, tpl, { cause = null } = {}) {
  const { civ } = ctx, mi = civ.monthIndex, g = civ.groups[st.capitalGroupId], p0 = g ? placeName(ctx, g) : st.name;
  const cast = tpl.cast[Math.min(tpl.cast.length - 1, Math.floor(U(civ, st.id, mi, tpl.id, "cast") * tpl.cast.length))];
  const rec = { id: `s${mi}.${tpl.id}`, tpl: tpl.id, stage: 0, at: mi, cast, place: p0 === "名もなき地" ? st.name : p0, rg: regimeClass(st), eb: ERA_BAND(eraOf(st)), prev: null, root: null, cause };
  const fig = makeFigure(ctx, st, cast, tpl); if (fig) { rec.fig = fig.id; rec.who = `${CAST_JA[cast]}${fig.name}`; }
  const mem = (st.remembered ?? []).filter((x) => mi - x.at >= 360 && (x.kind === "die" || x.kind === "exile" || x.kind === "jail")).pop(); if (mem) rec.old = mem.name; // のちの局面が、かつての人物の名を語る
  (st.sit ??= []).push(rec); (st.sitSeen ??= {})[tpl.id] = mi; advance(ctx, st, rec); return rec;
}

/** 段階を進める: 担当国は決断を出し、それ以外は利害で選ぶ */
function advance(ctx, st, rec) {
  const { civ } = ctx, tpl = TPL_BY_ID[rec.tpl], s = tpl.stages[rec.stage];
  if (st.player && isLive(civ)) {
    const all = [...s.opts, s.none], options = all.map((o, i) => ({ id: String(i), ja: o.ja, hint: hintOfTokens(liveOf(rec, o)) || "何も起こらずに済むかもしれない" }));
    const d = raise(ctx, { kind: "situation", heavy: rec.stage >= tpl.stages.length - 2 || !!s.heavy, key: `sit|${st.id}|${rec.id}|${rec.stage}`, stateId: st.id, title: `${st.name}:${tpl.title}`, body: fill(s.body, rec, st), options, payload: { sid: rec.id, stage: rec.stage, tpl: rec.tpl } });
    if (d) { rec.wait = d.id; return; }
  }
  resolveOption(ctx, st, rec, autoPick(ctx, st, rec));
}

/** アルゴリズム国家の選択: 効果の見込みを点数にし、国ごとのゆらぎを足して選ぶ（決定的） */
function autoPick(ctx, st, rec) {
  const { civ } = ctx, tpl = TPL_BY_ID[rec.tpl], s = tpl.stages[rec.stage], W = { stab: 3, tre: 1, pop: 2, leg: 2, tens: -1 }; let best = 0, bv = -1e9;
  [...s.opts, s.none].forEach((o, i) => {
    let v = U(civ, st.id, rec.id, rec.stage, i, "noise") * 2.5;
    for (const t of liveOf(rec, o)) { let m; if ((m = /^(stab|tre|leg|pop|tens)([+-]\d+(?:\.\d+)?)$/.exec(t))) v += (W[m[1]] ?? 0) * +m[2]; else if ((m = /^fac:(\w+)([+-]\d+)/.exec(t))) v += 0.5 * +m[2]; else if (/^(law|legend|inst):/.test(t)) v += 0.5; }
    if (v > bv) { bv = v; best = i; }
  });
  return best;
}

/** 選択肢を実行する（担当国の決断・アルゴリズム国家の自動選択・テストの共通の口） */
export function resolveOption(ctx, st, rec, i) {
  const { civ } = ctx, mi = civ.monthIndex, tpl = TPL_BY_ID[rec.tpl], s = tpl.stages[rec.stage], o = optOf(tpl, rec, i), toks = liveOf(rec, o);
  const info = { eventId: null, tpl: tpl.id, place: rec.place, laws: [], fig: rec.fig ?? null, war: null };
  const causes = rec.prev ? [{ targetId: rec.prev, relation: "caused_by", basis: "direct" }] : rec.cause ? [{ targetId: rec.cause, relation: "caused_by", basis: "direct" }] : [];
  const me = makeEvent(civ, ctx.ids, {
    kind: "situation_stage", why: rec.prev || rec.cause ? null : "この種の局面が起こりうる国の状況（時代・体制・人々の構成）に合っていた",
    title: `${st.name}「${tpl.title}」${rec.stage === 0 ? "" : `（${stageLabel(tpl, rec.stage) === "outcome" ? "結末" : "第" + (rec.stage + 1) + "段"}）`}: ${fill(o.ja, rec, st)}`, causes,
    participants: [{ entityId: st.id, role: "state" }, ...(rec.fig ? [{ entityId: rec.fig, role: "actor" }] : [])], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null,
    chain: { id: rec.root, stage: stageLabel(tpl, rec.stage), prev: rec.prev, causes: rec.prev ? [rec.prev] : [] },
    facts: { templateId: tpl.id, truth: tpl.truth, stage: rec.stage, opt: i, cast: rec.cast, sig: toks.join(" "), text: fill(s.body, rec, st) },
  });
  info.eventId = me.eventId; rec.root ??= me.eventId; delete rec.wait;
  withCause(me.eventId, () => { for (const t of toks) applyToken(ctx, st, t, info); });
  ctx._byState = null;
  if (info.laws.length) me.facts.laws = info.laws;
  rec.path = [...(rec.path ?? []), i]; rec.prev = me.eventId;
  if (o.to == null) st.sit = st.sit.filter((r) => r !== rec);
  else { rec.stage = o.to; const gap = tpl.stages[o.to].gap ?? [3, 9]; rec.at = mi + gap[0] + Math.floor(U(civ, st.id, rec.id, o.to, "gap") * (gap[1] - gap[0] + 1)); }
  return { ok: true, chosen: o.ja, event: me.eventId, ended: o.to == null };
}

registerDecision("situation", (ctx, d, opt) => {
  const st = ctx.civ.states[d.stateId]; if (!st?.alive) return { ok: true, note: "その国はもうない" };
  const rec = st.sit?.find((r) => r.id === d.payload.sid && r.stage === d.payload.stage); if (!rec) return { ok: true, note: "局面はすでに過ぎていた" };
  const tpl = TPL_BY_ID[rec.tpl], i = Number(opt); if (!Number.isInteger(i) || i < 0 || i > tpl.stages[rec.stage].opts.length) return { ok: false, error: "その選択肢はありません" };
  const r = resolveOption(ctx, st, rec, i); return { ok: true, note: r.chosen };
});

/** 月次（stepEvents から、国ごとに 1 回）。予約された局面の開始・進行中の局面の次の段階・自然な開始 */
export function stepSituations(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex;
  if (st.fates?.length) { const due = st.fates.find((x) => x.at <= mi); if (due) { st.fates = st.fates.filter((x) => x !== due); const f = civ.figures?.[due.id]; if (f && f.diedAt == null) { f.diedAt = mi; f.history.push({ at: mi, kind: "died", note: "天寿を全うした" }); enqueue(ctx, "hist", f.id, mi); enqueue(ctx, "fig", f.id, mi); } } }
  // 隣国からの波及（q.from）は、その国の時代に合うときだけ始まる。自国の選択の結果の予約は、そのまま始まる
  if (st.sitq?.length) { const q = st.sitq.find((x) => x.at <= mi); if (q) { st.sitq = st.sitq.filter((x) => x !== q); const t = TPL_BY_ID[q.tpl]; if (t && (st.sit?.length ?? 0) < MAX_ACTIVE + 1 && !st.sit?.some((r) => r.tpl === t.id) && mi - (st.sitSeen?.[t.id] ?? -99999) >= t.cd /* v7.22.0 予約・波及も再発までの間隔を守る（隣国との往復で同じ局面が数年に何度も起きていた） */ && (!q.from || (eraOf(st) >= (t.e?.[0] ?? 0) && eraOf(st) <= (t.e?.[1] ?? 5)))) { startSituation(ctx, st, t, { cause: q.cause ?? null }); return; } } }
  for (const rec of st.sit ?? []) {
    if (rec.wait) { if (pendingOf(civ).some((d) => d.id === rec.wait)) continue; delete rec.wait; resolveOption(ctx, st, rec, autoPick(ctx, st, rec)); return; } // 決断が捨てられた（担当国の切替など）ときは、顧問が選ぶ
    if (rec.at <= mi) { advance(ctx, st, rec); return; }
  }
  if ((st.sit?.length ?? 0) >= MAX_ACTIVE || hashSeed(st.id, "sit") % 6 !== mi % 6) return;
  if (st.player && isLive(civ) && pendingOf(civ).length) return;
  if (U(civ, st.id, mi, "roll") >= (st.player ? SIT_RATE.player : SIT_RATE.ai)) return;
  const era = eraOf(st), fa = faithOf(ctx, st), pr = pressureOf(ctx, st), pool = TEMPLATES.filter((t) => eligible(ctx, st, t, fa, pr, era, mi)); if (!pool.length) return;
  const tot = pool.reduce((a, t) => a + weightOf(t, fa, pr), 0); let x = U(civ, st.id, mi, "pick") * tot, pick = pool[0];
  for (const t of pool) { x -= weightOf(t, fa, pr); if (x <= 0) { pick = t; break; } }
  startSituation(ctx, st, pick);
}
