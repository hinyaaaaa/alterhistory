// v7.5.1: 国家ページの「情勢」。痕跡（敗戦・不満・過激化…）・進行中の連鎖・選挙の見込み・工作（担当国）・創造主の直接命令のボタン。
//   担当国は直接命令（政体の変更・指導者の解任・出来事の強制）を持たず、工作で傾きを動かす。創造主（担当国なし）だけが直接命令のボタンを持つ。
import { h } from "../v6/common.js";
import { S, act, creator, controlled } from "../v6/store.js";
import { H3, Mut, Btn, Row, Tag, Gauge, Chips } from "./ui.js";
import { openPerson } from "./person-view.js";
import { OPS, opCost, canRunOp, situationOf, SCAR_JA } from "../../core/wcde/covert.js";
import { ARC_EVENTS } from "../../core/wcde/arcs-data.js";
import { EVENT_BY_ID } from "../../core/wcde/events-data.js";
import { PLANS, characterOf } from "../../core/wcde/ai-character.js";
import { leaderFx, traitJa, traitDesc, CAREER_TRAITS } from "../../core/wcde/traits.js";

const F = { target: null, kind: "fund", side: "party", ev: null, opt: 0, scar: "radical", val: 3 };
const ctxOf = () => S.w.sim.ctx, rerender = () => S.hooks.render?.();
const plain = (t) => String(t ?? "").replace(/\{[a-z]+\}/gi, "…");
const SCAR_KEYS = Object.keys(SCAR_JA);

function scarsBlock(sit) {
  if (!sit.scars.length) return null;
  return h("div", { class: "v-sc" }, ...sit.scars.map((s) => h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, s.ja), Gauge(Math.min(1, s.v / 6), s.v >= 4 ? "var(--dn)" : s.v >= 2 ? "var(--br)" : "var(--ac)"), h("b", {}, s.v.toFixed(1)))));
}
function pendingBlock(sit) {
  if (!sit.pending.length) return null;
  return h("div", {}, ...sit.pending.map((q) => { const e = EVENT_BY_ID[q.id]; return Row({ title: plain(e?.title ?? q.id), sub: e?.arc ? "続きのある出来事" : "予定された出来事", small: q.in ? `あと約 ${q.in} か月` : "まもなく" }); }));
}
function voteBlock(sit) {
  const v = sit.vote; if (v.party < 0.14 && !sit.scars.some((s) => s.key === "radical" || s.key === "resentment")) return null;
  const c = sit.cast;
  return h("div", { class: "v-card" }, h("b", {}, "選挙の見込み"), h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, c?.party ?? "過激な政党"), h("b", {}, `${Math.round(v.party * 100)}％`)), h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, c?.opp ?? "穏健な野党"), h("b", {}, `${Math.round(v.opp * 100)}％`)),
    c?.officerId ? h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "党首"), h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); openPerson(c.officerId); } }, c.officer)) : null);
}
function traitsBlock(st) {
  const L = st.leader; if (!L) return null; const fx = leaderFx(st), bits = [];
  for (const k of L.traits ?? []) bits.push(h("span", { class: "v-tag", title: traitDesc(k) }, traitJa(k))); if (L.career) bits.push(h("span", { class: "v-tag", title: CAREER_TRAITS[L.career]?.why }, traitJa(L.career)));
  return bits.length ? h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "為政者の特性"), h("div", {}, ...bits)) : null;
}
function aiBlock(st) {
  if (st.player) return null; let ch = st.aiChar; try { ch ??= characterOf(ctxOf(), st); } catch { /* 世界が未準備 */ }
  const plan = st.plan ? PLANS[st.plan.id] : null;
  return h("div", { class: "v-card" }, h("b", {}, "国の性格と目標"), h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "性格"), h("b", {}, ch?.label ?? "—")),
    h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "いまの国家目標"), h("b", {}, plan ? `${plan.ja}（${st.plan.step + 1}／${plan.steps.length} 段階: ${plan.steps[Math.min(st.plan.step, plan.steps.length - 1)][0]}）` : "なし")),
    (st.planLog ?? []).length ? h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "これまでの目標"), h("b", {}, [...new Set(st.planLog)].map((k) => PLANS[k]?.ja ?? k).join("・"))) : null);
}
function opsBlock(st) {
  const c = ctxOf(), civ = c.civ, others = Object.values(civ.states).filter((s) => s.alive && s.id !== st.id).sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0)).slice(0, 40);
  F.target = F.target && civ.states[F.target]?.alive ? F.target : st.id; const target = civ.states[F.target], O = OPS[F.kind];
  if (!O.sides[F.side]) F.side = Object.keys(O.sides)[0];
  const chk = canRunOp(c, st, target, F.kind, F.side), sel = h("select", { onchange: (e) => { F.target = e.target.value; rerender(); } }, h("option", { value: st.id, selected: F.target === st.id }, `${st.name}（自国の内側）`), ...others.map((o) => h("option", { value: o.id, selected: F.target === o.id }, o.name)));
  const log = (st.opsLog ?? []).slice(0, 6).map((x) => Row({ title: `${civ.states[x.target]?.name ?? "？"}へ ${OPS[x.kind]?.ja ?? x.kind}`, sub: OPS[x.kind]?.sides?.[x.side] ?? "", tag: { t: x.ok ? (x.exposed ? "成功（露見）" : "成功") : "失敗", c: x.ok ? "" : "d" } }));
  return h("div", { class: "v-card" }, h("b", {}, "工作"), Mut("政体の変更や指導者の解任は命令できない。代わりに、選挙・内戦・政変の傾きを動かす。成功しても露見することがある。"),
    h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "相手"), sel),
    Chips(Object.entries(OPS).map(([k, v]) => [k, v.ja]), F.kind, (k) => { F.kind = k; rerender(); }), Mut(O.desc),
    Chips(Object.entries(O.sides).map(([k, v]) => [k, v]), F.side, (k) => { F.side = k; rerender(); }),
    h("div", { class: "v-acts" }, Btn(`実行（費用 ${opCost(st, F.kind)}）`, () => { const r = act({ type: "ops.run", stateId: st.id, targetId: F.target, kind: F.kind, side: F.side }); if (r.ok) S.notice = r.result?.note ?? ""; rerender(); }, "", { disabled: !chk.ok, title: chk.ok ? "" : chk.error }), chk.ok ? null : h("small", { class: "v-mut" }, chk.error)),
    log.length ? h("div", {}, h("small", { class: "v-mut" }, "これまでの工作"), ...log) : null);
}
export function creatorBlock(st) {
  const roots = ARC_EVENTS, ev = F.ev ?? roots[0]?.id, e = EVENT_BY_ID[ev]; const sc = h("select", { onchange: (x) => { F.scar = x.target.value; } }, ...SCAR_KEYS.map((k) => h("option", { value: k, selected: F.scar === k }, SCAR_JA[k])));
  return h("div", { class: "v-card" }, h("b", {}, "創造主の直接命令"), Mut("歴史に直接手を入れる。"),
    h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "出来事を起こす"), h("select", { onchange: (x) => { F.ev = x.target.value; F.opt = 0; rerender(); } }, ...roots.map((r) => h("option", { value: r.id, selected: r.id === ev }, plain(r.title))))),
    h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "選択肢"), h("select", { onchange: (x) => { F.opt = Number(x.target.value); } }, ...(e?.opts ?? []).map((o, i) => h("option", { value: i, selected: i === F.opt }, plain(o))))),
    h("div", { class: "v-acts" }, Btn("この出来事を起こす", () => creator({ type: "creator.forceEvent", stateId: st.id, eventId: ev, option: F.opt }), "g")),
    S.dev && h("details", {}, h("summary", {}, "開発者向け"), h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "残る影響を設定"), sc, h("input", { type: "number", min: 0, max: 6, step: 0.5, value: F.val, style: "width:64px", onchange: (x) => { F.val = Number(x.target.value); } }), Btn("設定", () => creator({ type: "creator.setScar", stateId: st.id, key: F.scar, value: F.val }), "g", { size: "s" }))),
    h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "戦争・関係"), (() => { const civ = ctxOf().civ, others = Object.values(civ.states).filter((o) => o.alive && o.id !== st.id).sort((a, b) => b.pop - a.pop).slice(0, 40); F.other = F.other && civ.states[F.other]?.alive ? F.other : others[0]?.id; return h("select", { onchange: (x) => { F.other = x.target.value; } }, ...others.map((o) => h("option", { value: o.id, selected: o.id === F.other }, o.name))); })(),
      Btn("宣戦させる", () => creator({ type: "creator.declareWar", aggressorId: st.id, defenderId: F.other }), "g", { size: "s" }), Btn("関係を最悪に", () => creator({ type: "creator.setRelation", stateId: st.id, otherId: F.other, value: -100 }), "g", { size: "s" }), Btn("関係を最良に", () => creator({ type: "creator.setRelation", stateId: st.id, otherId: F.other, value: 100 }), "g", { size: "s" })),
    h("div", { class: "v-acts" }, ...Object.values(ctxOf().civ.wars ?? {}).filter((x) => x.status === "active" && [...x.sides.a, ...x.sides.d].includes(st.id)).slice(0, 3).map((x) => Btn(`「${x.name ?? x.id}」を白紙講和で終える`, () => creator({ type: "creator.makePeace", warId: x.id }), "g", { size: "s" })), st.leaderFigureId ? Btn("為政者を死亡させる", () => creator({ type: "creator.killFigure", figureId: st.leaderFigureId }), "d", { size: "s" }) : null),
    S.dev && h("details", {}, h("summary", {}, "開発者向け（旗）"), h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "旗"), h("input", { type: "text", placeholder: "旗の名前（英数字）", style: "width:140px", onchange: (x) => { F.flag = x.target.value; } }), Btn("立てる", () => creator({ type: "creator.setFlag", stateId: st.id, key: F.flag, on: true }), "g", { size: "s" }), Btn("下ろす", () => creator({ type: "creator.setFlag", stateId: st.id, key: F.flag, on: false }), "g", { size: "s" }))),
    h("div", { class: "v-acts" }, Btn("為政者を解任する", () => creator({ type: "creator.dismissLeader", stateId: st.id }), "d"), Btn("予定の出来事を取り消す", () => { st.evq = []; rerender(); }, "g")));
}
/** 国家ページに足す「情勢」。st: 表示する国家 */
export function situationPanel(st) {
  const sit = situationOf(ctxOf(), st), mine = controlled() === st.id, free = !controlled();
  return h("div", { class: "v-situ", id: "nv-situ" }, H3("情勢"), scarsBlock(sit), traitsBlock(st), voteBlock(sit),
    sit.pending.length ? H3("続いている出来事") : null, pendingBlock(sit), aiBlock(st), mine ? opsBlock(st) : null);
}
void Tag;
