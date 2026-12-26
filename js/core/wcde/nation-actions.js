// v7.6.1: 国家行動エンジン。定義は nation-actions-data.js、結果の適用（法・制度・伝承・痕跡・局面の予約）は situations.js の applyToken を共有する。
//   ・st.act = 進行中の行動 [{ id, key, kind, start, due, margin, forced, target, root, prev, paid }]、st.acted = { 行動 id: 最後に成就・停滞した月 }。保存は素の JSON。
//   ・法・決断は、国内の勢力の支持から「通りやすさ」(margin) を出し、着手から成就までの月数と、成就の確率を決める。反対が強ければ停滞することがある（強行すれば通るが、正統性と安定を失い、反対勢力が離れる）。
//   ・外交・交渉は、打診から返答まで時間がかかり、相手の評価（negotiation.js）で受諾・拒否が決まる。行政命令は期間のあいだ規則が効き（laws.js の ORDER_FX）、計画は毎月の費用を払い続けて、完成すると制度が残る。
//   ・プレイヤーもアルゴリズム国家も同じ入口（startAction）を通る。アルゴリズム国家は civ/actions.js の行動 national_action（圧力に応じた欲求）から選ぶ。
import { hashSeed } from "../civ/civ-state.js";
import { makeEvent, withCause } from "../civ/events.js";
import { registerAction } from "../civ/actions.js";
import { treatyBetween } from "../civ/diplomacy.js";
import { eraOf } from "./era.js";
import { LAWS, lawOf } from "./laws.js";
import { pressureOf, compositionOf } from "./pressure.js";
import { NATION_ACTIONS, ACTION_BY_ID, KIND_JA } from "./nation-actions-data.js";
import { applyToken, readyFor } from "./situations.js";
import { migrateFocus } from "./policy-migration.js";
import { negotiateTreaty, treatyFeasible } from "./negotiation.js";
import { NODE } from "../civ/techtree.js";
import { RETIRED_ACTIONS } from "./nation-actions-era.js";
import { FORMS, defaultPayload, sanitizePayload, applyDetail } from "./action-forms.js"; // v7.11: 行動の中身

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const U = (civ, ...p) => (hashSeed(civ.historySeed, "nact", ...p) % 1000003) / 1000003;
export const MAX_ACT = 4;
const FAC = Object.freeze({ nob: "nobility", mil: "military", clr: "clergy", mer: "merchants", com: "commoners", bur: "bureaucrats", art: "artisans", clan: "clans" });
const FAC_JA = Object.freeze({ nobility: "貴族", military: "軍", clergy: "聖職者", merchants: "商人", commoners: "民衆", bureaucrats: "官僚", artisans: "職人", clans: "氏族" });
const scaleOf = (st) => 20 + (st.pop ?? 0) * 0.0003;
export const costOf = (st, d) => Math.round(d.cost * scaleOf(st) * 0.5 * 10) / 10;
export const mcostOf = (st, d) => Math.round((d.mcost ?? 0) * scaleOf(st) * 0.5 * 10) / 10;

/** 行動が、どの勢力に歓迎され、どの勢力に嫌われるか。{ 勢力: -1〜1 }（法は laws.js の fx.fac、それ以外は結果の fac トークン） */
const _stance = new Map();
export function stanceOf(d) {
  if (_stance.has(d.id)) return _stance.get(d.id); const raw = {};
  if (d.kind === "law") { for (const [k, v] of Object.entries(LAWS[d.cat][d.law].fx?.fac ?? {})) raw[k] = v; }
  for (const t of d.done ?? []) { const m = /^fac:(\w+)([+-]\d+(?:\.\d+)?)$/.exec(t); if (m && FAC[m[1]]) raw[FAC[m[1]]] = (raw[FAC[m[1]]] ?? 0) + +m[2] * 0.01; }
  const mx = Math.max(1e-9, ...Object.values(raw).map(Math.abs)), out = {}; for (const k in raw) out[k] = Math.round((raw[k] / mx) * 100) / 100;
  _stance.set(d.id, out); return out;
}
/** 通りやすさ（-1〜1）。支持する勢力の力が大きく反対が小さいほど高い。正統性が高いほど少し上がる */
export function marginOf(st, d) {
  const F = st.politics?.factions; if (!F) return 0; let back = 0, res = 0, den = 0;
  for (const [k, w] of Object.entries(stanceOf(d))) { const f = F[k]; if (!f) continue; const inf = f.influence ?? 0.15, s = f.support ?? 0.5; den += Math.abs(w) * inf; if (w > 0) back += w * inf * (0.3 + 0.7 * s); else res += -w * inf * (1.2 - 0.7 * s); } // 支持する勢力は、政府への支持が高いほど力を貸し、反対する勢力は、政府に不満であるほど強く抗う
  return Math.round(clamp((den ? (back - res) / den : 0) + ((st.politics?.legitimacy ?? 0.5) - 0.5) * 0.4, -1, 1) * 100) / 100;
}
export const successRate = (margin, forced = false) => (forced ? 1 : Math.round(clamp(0.62 + 0.55 * margin, 0.1, 0.97) * 100) / 100);
export const monthsFor = (d, margin) => (d.kind === "law" || d.kind === "decision" ? Math.max(2, Math.round(d.months * (1.5 - 0.8 * ((margin + 1) / 2)))) : d.months);

// ---- v7.10: 技術による解禁。国が採用した技術（st.techAdopted）が、行動の要る技術（d.tech）を満たすか
export const missingTech = (st, d) => (d.tech ?? []).filter((k) => st.techAdopted?.[k] == null);
export const techNameOf = (k) => NODE[k]?.ja ?? k;
/** 足りない技術がいま採用できる一歩手前か（その技術の前提がすべて採用済み） */
const prereqsMet = (st, k) => (NODE[k]?.prereq ?? []).every((p) => st.techAdopted?.[p] != null);
export const isNear = (st, d) => { const m = missingTech(st, d); return m.length === 1 && prereqsMet(st, m[0]); };
/** いま技術の面で起こせる行動の ID（旧くなった行動は含めない） */
export const techUnlocked = (st) => { const era = eraOf(st); return NATION_ACTIONS.filter((d) => era <= d.e[1] && !missingTech(st, d).length).map((d) => d.id); };
/** 行動が今できるか。理由があれば文字列、無ければ null */
export function blockReason(ctx, st, d, comp = null) {
  const mi = ctx.civ.monthIndex, era = eraOf(st), n = d.need;
  { const miss = missingTech(st, d); if (miss.length) return `技術「${miss.map(techNameOf).join("」「")}」の採用で解禁`; }
  if (!d.tech?.length && era < d.e[0]) return "まだ時代が早い"; if (era > d.e[1]) return "もう時代にそぐわない";
  if (d.kind === "law" && lawOf(st, d.cat) === d.law) return "すでに敷かれている";
  if (st.act?.some((a) => a.key === d.id)) return "進行中";
  if (d.kind === "plan" && d.done?.some((t) => t.startsWith("inst:") && st.inst?.[t.slice(5)] != null)) return "すでに設けている"; // v7.22.0 完成した整備計画は、もう一度は建てられない
  const last = st.acted?.[d.id]; if (last != null && mi - last < d.cd) return `あと ${d.cd - (mi - last)} か月は繰り返せない`;
  if ((st.act?.length ?? 0) >= MAX_ACT) return `同時に進められる行動は ${MAX_ACT} 件まで`;
  if (n) {
    if (n.dom && !(comp ?? compositionOf(ctx, st)).dom) return "国に主たる宗教がない";
    if (n.minPop && (st.pop ?? 0) < n.minPop) return "人口が足りない";
    if (n.law) for (const c in n.law) if (lawOf(st, c) !== n.law[c]) return `前提:「${LAWS[c][n.law[c]].ja}」`;
    if (n.anyLaw && !n.anyLaw.some((c) => lawOf(st, c))) return "前提となる法がない";
    if (n.inst) for (const k of n.inst) if (st.inst?.[k] == null) return "前提となる制度がない";
    if (n.noinst) for (const k of n.noinst) if (st.inst?.[k] != null) return "すでに設けている";
    if (n.sit && !readyFor(ctx, st, n.sit)) return "いまは起こせない（進行中か、間もない）";
  }
  if (d.kind !== "order" && d.kind !== "plan" && st.treasury < costOf(st, d)) return "国庫が足りない";
  if ((d.kind === "order" || d.kind === "plan") && st.treasury < mcostOf(st, d) * 3) return "国庫が足りない（毎月の費用を払えない）";
  return null;
}
/** 画面・AI 用の一覧。時代に合わないものは出さない */
export function listActions(ctx, st) {
  const era = eraOf(st), comp = compositionOf(ctx, st), pr = pressureOf(ctx, st), out = [];
  for (const d of NATION_ACTIONS) {
    if (era > d.e[1] || RETIRED_ACTIONS.has(d.id) || (!d.tech?.length && era < d.e[0])) continue; const miss = missingTech(st, d); if (miss.length && d.e[0] - era > 1 && !isNear(st, d)) continue; // 先の行動は、時代が近いか、あと一歩の技術で解禁できるものだけ予告に出す
    if (miss.length || (d.id.startsWith("era.") && era < d.e[0])) continue; // v7.19.5: 今の技術で選べないものは出さない
    const reason = blockReason(ctx, st, d, comp); if (reason === "すでに敷かれている" || reason === "すでに設けている") continue;
    const m = marginOf(st, d), rel = d.press.length ? Math.max(...d.press.map((k) => pr[k] ?? 0)) : 0;
    out.push({ def: d, reason, margin: m, p: successRate(m), months: monthsFor(d, m), cost: costOf(st, d), mcost: mcostOf(st, d), relevance: Math.round(rel * 100) / 100, stance: stanceOf(d), missing: miss, near: miss.length ? isNear(st, d) : false });
  }
  return out;
}

const eventOf = (ctx, st, act, d, stage, title, extra = {}) => {
  const { civ, ids } = ctx, g = civ.groups[st.capitalGroupId];
  return makeEvent(civ, ids, { kind: "national_action", why: stage === "start" ? extra.why ?? null : null, title, causes: act.prev ? [{ targetId: act.prev, relation: "caused_by", basis: "direct" }] : [],
    participants: [{ entityId: st.id, role: "state" }, ...(act.target ? [{ entityId: act.target, role: "target" }] : [])], location: g ? { cell: g.cell } : null,
    chain: { id: act.root, stage: stage === "start" ? "omen" : "outcome", prev: act.prev, causes: act.prev ? [act.prev] : [] }, facts: { key: d.id, actionKind: d.kind, stage, margin: act.margin, forced: !!act.forced, ...extra.facts }, provenance: extra.provenance ?? "simulation" });
};

/** 行動に着手する（プレイヤーもアルゴリズム国家も同じ入口） */
export function startAction(ctx, st, id, { target = null, via = "player", payload = null } = {}) {
  const d = ACTION_BY_ID[id]; if (!d) return { ok: false, error: "その行動はありません" }; if (!st?.alive) return { ok: false, error: "その国家は存在しません" };
  const r = blockReason(ctx, st, d); if (r) return { ok: false, error: r };
  let to = null;
  if (d.kind === "talks") {
    to = ctx.civ.states[target]; if (!to?.alive || to.id === st.id) return { ok: false, error: "相手の国を選んでください" };
    const f = treatyFeasible(ctx.civ, st, to, d.treaty); if (f) return { ok: false, error: f }; if (treatyBetween(ctx.civ, st, to, d.treaty)) return { ok: false, error: "すでに結んでいる" };
    if (st.act?.some((a) => a.kind === "talks" && a.target === to.id)) return { ok: false, error: "その国とは交渉中" };
  }
  // v7.11: 行動の中身（国教の宗教・連邦の区切りなど）。渡されなければ「おまかせ」で埋める（アルゴリズム国家は決定的な乱数で選ぶ）。渡された中身が不正なら着手しない
  let pl = null;
  if (FORMS[d.id]) {
    if (payload != null) { const r2 = sanitizePayload(ctx, st, d, payload); if (!r2.ok) return { ok: false, error: r2.error }; pl = r2.payload; }
    else { const r2 = sanitizePayload(ctx, st, d, defaultPayload(ctx, st, d, { random: via === "ai" })); pl = r2.ok ? r2.payload : null; }
  }
  const mi = ctx.civ.monthIndex, margin = d.kind === "law" || d.kind === "decision" ? marginOf(st, d) : 0, months = d.kind === "talks" ? 3 + Math.floor(U(ctx.civ, st.id, mi, id, "talk") * 7) : monthsFor(d, margin);
  const pay = costOf(st, d); st.treasury -= pay;
  const act = { id: `a${mi}.${d.id}`, key: d.id, kind: d.kind, start: mi, due: mi + months, margin, forced: false, target: to?.id ?? null, root: null, prev: null, paid: pay, via, payload: pl };
  const tail = d.kind === "talks" ? `（${to.name}へ）` : d.kind === "order" || d.kind === "plan" ? `（${months}か月）` : "";
  const ev = eventOf(ctx, st, act, d, "start", `${st.name}が「${d.ja}」${d.kind === "talks" ? "を打診した" : d.kind === "order" ? "を発した" : d.kind === "plan" ? "に着手した" : "に動き出した"}${tail}`, { why: d.press.length ? `「${d.press.map((k) => PRESS_SHORT[k]).join("・")}」の高まりに応えた` : null, facts: { target: to?.id ?? null }, provenance: via === "player" ? "player" : "simulation" });
  act.root = ev.eventId; act.prev = ev.eventId; (st.act ??= []).push(act);
  if (via === "ai" && d.kind === "law") (st.catLock ??= {})[d.cat] = mi + 360;
  return { ok: true, act, eventId: ev.eventId, months, margin };
}
const PRESS_SHORT = { faith: "信仰の対立", unrest: "民の不満", fiscal: "財政の逼迫", hunger: "飢え", labor: "労働の摩擦", unity: "一体化への求め", scale: "統治の見直しの求め", knowledge: "知の遅れ" };

function finish(ctx, st, act, d, outcome, title, tokens = [], extra = {}) {
  const mi = ctx.civ.monthIndex, info = { eventId: null, tpl: d.id, place: st.name, laws: [] };
  const ev = eventOf(ctx, st, act, d, outcome, title, { facts: extra.facts }); info.eventId = ev.eventId;
  withCause(ev.eventId, () => { for (const t of tokens) applyToken(ctx, st, t, info); }); ctx._byState = null; if (info.laws.length) ev.facts.laws = info.laws;
  st.act = st.act.filter((a) => a !== act); (st.acted ??= {})[d.id] = mi; return ev;
}
function complete(ctx, st, act) {
  const { civ } = ctx, d = ACTION_BY_ID[act.key], mi = civ.monthIndex;
  if (d.kind === "order") { const lines = applyDetail(ctx, st, d, act.payload); return finish(ctx, st, act, d, "done", `${st.name}の「${d.ja}」が期間を終えた`, [], lines.length ? { facts: { detail: lines } } : {}); }
  if (d.kind === "talks") {
    const to = civ.states[act.target]; if (!to?.alive) return finish(ctx, st, act, d, "failed", `${st.name}の「${d.ja}」は、相手がもういないため流れた`);
    const r = negotiateTreaty(ctx, st, to, d.treaty, { provenance: act.via === "player" ? "player" : "simulation" });
    return r.ok ? finish(ctx, st, act, d, "done", `${to.name}は${st.name}の「${d.ja}」を受け入れた`, ["stab+1"], { facts: { accepted: true, detail: applyDetail(ctx, st, d, act.payload) } }) : finish(ctx, st, act, d, "failed", `${to.name}は${st.name}の「${d.ja}」を受け入れなかった（${r.error}）`, ["stab-0.5"], { facts: { accepted: false } });
  }
  const ok = act.forced || d.kind === "plan" || U(civ, st.id, act.id, "roll") < successRate(act.margin); // 計画は、費用を払い続けて完成するもの（反対で止まるのは法と決断だけ）
  if (!ok) { st.treasury += act.paid * 0.5; return finish(ctx, st, act, d, "stalled", `${st.name}の「${d.ja}」は、反対にあって停滞した`, ["tens+1", "stab-1", `legacy:stalled_${d.id.replace(/\./g, "_")}`]); }
  const lines = applyDetail(ctx, st, d, act.payload); // v7.11: 決めた中身を国の状態へ
  return finish(ctx, st, act, d, "done", `${st.name}が「${d.ja}」を成し遂げた${act.forced ? "（強行）" : ""}${lines.length ? `（${lines[0]}）` : ""}`, d.done ?? [], lines.length ? { facts: { detail: lines } } : {});
}

/** 月次（国ごとに 1 回）。毎月の費用・成就・停滞 */
/** 毎月の本番処理からだけ呼ぶ（stepActions は進行中の行動を進めるだけ） */
export function stepAiInitiative(ctx, st) {
  // v7.19.6: アルゴリズム国家は、手が空いていれば年に一度、国ごとの好みで行動を起こすことを考える
  if (!st.player && st.alive && !st.act?.length && ctx.civ.monthIndex % 12 === hashSeed(st.id) % 12 && U(ctx.civ, "yearly", st.id, ctx.civ.monthIndex) < 0.6) {
    const taste = (d) => U(ctx.civ, "taste", st.id, d.id);
    const pick = listActions(ctx, st).filter((x) => x.def.ai && !x.reason && x.def.kind !== "talks" && x.margin >= -0.25 && st.treasury >= costOf(st, x.def) * 2 && !(x.def.kind === "law" && (st.catLock?.[x.def.cat] ?? 0) > ctx.civ.monthIndex))
      .sort((a, b) => taste(b.def) + 0.5 * b.relevance - taste(a.def) - 0.5 * a.relevance)[0];
    if (pick) startAction(ctx, st, pick.def.id, { via: "ai" });
  }
}
export function stepActions(ctx, st) {
  if (st.focus) { const r = migrateFocus(st, ctx.civ.monthIndex); if (r) makeEvent(ctx.civ, ctx.ids, { kind: "national_action", title: `${st.name}の国策は廃され、${r.moved}件が国の法・制度に移された${r.dropped ? `（${r.dropped}件は取り下げ）` : ""}`, participants: [{ entityId: st.id, role: "state" }], causes: [], facts: { key: "policy_migration", stage: "done", moved: r.moved, dropped: r.dropped } }); } // v7.6.1: 国策の廃止。旧来のセーブの国策を、法・制度へ移す
  // v7.10: 技術の採用で新しく起こせるようになった行動を、操作する国（プレイヤー）へ知らせる。初回と旧セーブは黙って現状を記録する
  { const n = Object.keys(st.techAdopted ?? {}).length;
    if (st.actTechN !== n) { const now = techUnlocked(st), seen = st.actSeen;
      if (seen) { const fresh = now.filter((id) => !seen[id]); if (fresh.length && st.player) { const names = fresh.slice(0, 3).map((id) => `「${ACTION_BY_ID[id].ja}」`).join("・"); makeEvent(ctx.civ, ctx.ids, { kind: "national_action", title: `${st.name}で技術が進み、国家行動${names}${fresh.length > 3 ? `ほか${fresh.length - 3}件` : ""}が起こせるようになった`, participants: [{ entityId: st.id, role: "state" }], causes: [], facts: { key: "unlock", stage: "unlock", ids: fresh } }); } }
      st.actSeen = Object.fromEntries(now.map((id) => [id, 1])); st.actTechN = n; } }
  if (!st.act?.length) return; const mi = ctx.civ.monthIndex;
  for (const act of [...st.act]) {
    const d = ACTION_BY_ID[act.key]; if (!d) { st.act = st.act.filter((a) => a !== act); continue; }
    if (d.kind === "order" || d.kind === "plan") { const m = mcostOf(st, d); if (st.treasury >= m) { st.treasury -= m; act.paid += m; } else { act.due++; act.starved = (act.starved ?? 0) + 1; if (act.starved > 24) { finish(ctx, st, act, d, "cancelled", `${st.name}の「${d.ja}」は、費用が続かず打ち切られた`, ["fac:bur-1"]); continue; } } }
    if (mi >= act.due) complete(ctx, st, act);
  }
}
/** 中止する（成就前なら、着手の費用の一部が戻る） */
export function cancelAction(ctx, st, actId) {
  const act = st.act?.find((a) => a.id === actId); if (!act) return { ok: false, error: "その行動は進行中ではありません" }; const d = ACTION_BY_ID[act.key];
  if (act.kind !== "order" && act.kind !== "plan") st.treasury += act.paid * 0.3;
  finish(ctx, st, act, d, "cancelled", `${st.name}は「${d.ja}」を取りやめた`); return { ok: true };
}
/** 強行する（法・決断だけ）。反対を押し切って、確実に、早く成就させる。代償: 正統性・安定・反対勢力の支持 */
export function forceAction(ctx, st, actId) {
  const act = st.act?.find((a) => a.id === actId); if (!act) return { ok: false, error: "その行動は進行中ではありません" }; const d = ACTION_BY_ID[act.key];
  if (act.kind !== "law" && act.kind !== "decision") return { ok: false, error: "強行できるのは、法と決断だけです" }; if (act.forced) return { ok: false, error: "すでに強行している" };
  const mi = ctx.civ.monthIndex; act.forced = true; act.due = Math.min(act.due, mi + Math.max(1, Math.ceil((act.due - mi) / 3)));
  const toks = ["leg-2", "stab-1.5", "tens+1"]; for (const [k, w] of Object.entries(stanceOf(d))) if (w < 0) { const s = Object.keys(FAC).find((x) => FAC[x] === k); if (s) toks.push(`fac:${s}-${Math.round(3 * -w * 10) / 10}`); }
  const info = { eventId: null, tpl: d.id, place: st.name, laws: [] }, ev = eventOf(ctx, st, act, d, "forced", `${st.name}は「${d.ja}」を、反対を押し切って進めた`, { facts: { margin: act.margin } }); info.eventId = ev.eventId; act.prev = ev.eventId;
  withCause(ev.eventId, () => { for (const t of toks) applyToken(ctx, st, t, info); }); return { ok: true };
}

// ---- アルゴリズム国家: civ/actions.js の行動として登録（AI もプレイヤーも同じレジストリ）
const AI_MIN_REL = 0.3;
function aiCandidates(ctx, st) {
  if (st.player || (st.act?.length ?? 0) >= 2) return [];
  const mi = ctx.civ.monthIndex, out = [];
  for (const x of listActions(ctx, st)) {
    const d = x.def; if (!d.ai || x.reason || d.kind === "talks" || x.relevance < AI_MIN_REL) continue;
    if (d.kind === "law" && (st.catLock?.[d.cat] ?? 0) > mi) continue; if (x.margin < -0.25) continue; if (st.treasury < (d.cost ? costOf(st, d) * 2 : mcostOf(st, d) * 12)) continue;
    const k = x.relevance * (0.7 + 0.3 * x.margin) * (0.3 + 1.4 * U(ctx.civ, "taste", st.id, d.id)) /* 国ごとの好み */, f = {}; for (const [a, v] of Object.entries(d.ai)) f[a] = Math.round(v * k * 1000) / 1000;
    out.push({ key: "national_action", target: null, opt: d.id, factors: f, eligible: true, reason: null, label: d.ja, _s: Object.values(f).reduce((a, b) => a + b, 0) });
  }
  return out.sort((a, b) => b._s - a._s || (a.opt < b.opt ? -1 : 1)).slice(0, 2).map(({ _s, ...c }) => c);
}
registerAction({ key: "national_action", domain: "institution", label: "国家行動（法・決断・計画）", enabled: true,
  candidates: (ctx, st) => aiCandidates(ctx, st),
  execute: (ctx, st, c) => { const r = startAction(ctx, st, c.opt, { via: "ai" }); return r.ok ? { ok: true, effects: [], silent: true } : { ok: false, error: r.error }; } });

export { hasForm, formOf } from "./action-forms.js";
export { KIND_JA, FAC_JA };
