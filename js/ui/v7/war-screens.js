// v7 全面画面（戦争）: 宣戦（目的・見通し・出す部隊と指揮）／講和（白紙・要求の交渉）／講和会議（戦争スコアで要求を買う）。
//   世界を変えるのは war.declare / war.mobilize / peace.propose / conference.* だけ（docs/WAR_API.md）。開いている画面は S.screen が持つ。
import { H3, Btn, Card, Row, Mut, Chips, Tabs, Slider, h, n0, pct } from "./ui.js";
import { S, act, run, stateName } from "../v6/store.js";
import { colorOf } from "../v6/common.js";
import { stateFlagEl } from "../v6/flagview.js";
import { civ } from "./panels-common.js";
import { notify } from "../v6/notify.js";
import { GOAL_KINDS, DEMAND_KINDS, demandAllowed, vpWeight } from "../../core/wcde/war-core.js";
import { placeName } from "../../core/wcde/warfare.js";
import { ORDER_KINDS } from "../../core/wcde/corps.js";
import { lightOutlook } from "../v6/warconfirm.js";
import { TACTICS, availableTactics, tacticSlots } from "../../core/wcde/war-tactics.js";
import { TECH } from "../../core/civ/tech.js";
import { dispatch, AUTHORITY as A } from "../../core/wcde/contract.js";
import { treatyBetween, atWarWith } from "../../core/civ/diplomacy.js";
import { openDiploWith } from "../v6/nav-a.js";

/** 宣戦できない理由（なければ null）。core の war.declare と同じ条件。押してから「できません」と出さず、画面に先に出す */
export function declareBlock(A_, B) {
  const c = civ();
  if (atWarWith(c, A_, B)) return "すでに交戦中です";
  if (treatyBetween(c, A_, B, "nonaggression")) return "不可侵条約があります。外交で破棄してから宣戦できます";
  if (treatyBetween(c, A_, B, "alliance") || treatyBetween(c, A_, B, "defensive")) return "同盟国には宣戦できません";
  return null;
}
const D = () => (S.decl ??= { goals: [], corps: null, cmd: {}, pred: null, key: "" });
const SVC = { land: "陸軍", sea: "海軍", air: "空軍", space: "宇宙軍" };
const flagBox = (st) => h("div", { class: "v-flagbox", style: "width:52px;height:35px;border:1px solid var(--lh);overflow:hidden" }, stateFlagEl(st, 52));
const predict = (ctx) => {
  const d = D(), key = ctx.target + "|" + d.goals.join(",");
  if (d.key === key) return d.pred;
  d.key = key;
  const r = dispatch(S.w, { type: "war.predict", authority: A.ADMIN, stateId: ctx.id, target: ctx.target, goals: d.goals.map((kind) => ({ kind })) });
  return (d.pred = r.ok ? (r.result ?? r) : { error: r.error });
};
export function openDeclare(attackerId, targetId) {
  S.decl = { goals: [], corps: null, cmd: {}, pred: null, key: "" };
  S.screen = { key: "declare", id: attackerId, target: targetId };
  S.hooks.panel();
}
/** 宣戦の画面 */
export function declareSpec(sc) {
  const c = civ(), A_ = c.states[sc.id], B = c.states[sc.target];
  if (!A_?.alive || !B?.alive) return null;
  return { key: "declare", title: "宣戦", build: () => declareBody(sc, A_, B), footer: () => { const why = declareBlock(A_, B); return [why ? h("span", { class: "v-why", id: "declare-why" }, why) : null, why && /不可侵/.test(why) ? Btn("外交を開く", () => { S.screen = null; S.decl = null; openDiploWith(civ(), B.id); }, "g") : null, Btn("やめる", () => { S.screen = null; S.decl = null; S.hooks.panel(); }, "g"), Btn("開戦する", () => doDeclare(sc), "d", { id: "declare-go", disabled: !!why })].filter(Boolean); }, onClose: () => { S.screen = null; S.decl = null; } };
}
function declareBody(sc, A_, B) {
  // v7.3.0: 宣戦で決めるのは「相手・戦争目的・戦術」。部隊ごとの指揮はなし。動員は、方針（攻勢・均衡・守勢）と規模（控えめ・標準・総力）で決まる。
  const d = D(), c = civ(), corps = (A_.corps?.list ?? []).filter((x) => x.service !== "air" && x.size > 0.5);
  d.posture ??= "balanced"; d.commit ??= 0.75; d.tactics ??= []; const pr = predict(sc), kinds = Object.entries(GOAL_KINDS), slots = tacticSlots(A_), avail = new Set(availableTactics(A_));
  const re = () => S.hooks.panel(), chip = (on, ja, fn, attrs = {}) => h("span", { class: "v-chip" + (on ? " on" : ""), onclick: fn, ...attrs }, ja);
  const left = h("div", { class: "v-dl" }, H3("1　戦争目的", "最大 4 つ。講和で取れる範囲を決める"), h("div", {}, ...kinds.map(([k, g]) => chip(d.goals.includes(k), g.ja, () => { d.goals = d.goals.includes(k) ? d.goals.filter((x) => x !== k) : d.goals.length < 4 ? [...d.goals, k] : d.goals; re(); }, { title: g.note, "data-goal": k }))), Mut(d.goals.length ? d.goals.map((k) => GOAL_KINDS[k].note).join(" ／ ") : "目的を選ばなくても開戦できます。講和で取れるものが狭くなります。"));
  left.append(H3("見立て"));
  if (pr?.error) left.append(Mut(pr.error)); else if (pr) {
    left.append(h("div", { class: "v-g3" }, h("div", {}, h("b", {}, pr.favored === "a" ? "こちらが有利" : pr.favored === "d" ? "相手が有利" : "互角"), h("span", {}, "戦力")), h("div", {}, h("b", {}, pr.expectedMonths != null ? Math.round(pr.expectedMonths) + " か月" : "—"), h("span", {}, "想定の期間")), h("div", {}, h("b", {}, pr.power ? `${n0(pr.power.a)} 対 ${n0(pr.power.d)}` : "—"), h("span", {}, "軍事力"))));
    if (pr.joins?.length) left.append(Mut("参戦しそうな国: " + pr.joins.slice(0, 4).map((j) => `${j.name ?? stateName(j.stateId)}（${j.side === "a" ? "味方" : "敵"} ${Math.round(j.pct)}%）`).join("、")));
  }
  left.append(H3("国の事情"), ...lightOutlook(A_.id, B.id).map(([k, v, tone]) => Row({ color: tone === "good" ? "var(--ok)" : tone === "bad" ? "var(--dn)" : "var(--ac)", title: k, small: v })));
  const right = h("div", { class: "v-dr" }, H3("2　方針と規模", `動員する軍団は ${corps.length} 個（兵力 ${n0(corps.reduce((a, x) => a + x.size, 0))} 人）`));
  right.append(h("div", { class: "v-fd" }, h("span", {}, "方針"), ...[["offensive", "攻勢"], ["balanced", "均衡"], ["defensive", "守勢"]].map(([k, ja]) => chip(d.posture === k, ja, () => { d.posture = k; re(); }, { "data-posture": k }))), h("div", { class: "v-fd" }, h("span", {}, "規模"), ...[[0.5, "控えめ"], [0.75, "標準"], [1, "総力"]].map(([k, ja]) => chip(d.commit === k, ja, () => { d.commit = k; re(); }, { "data-commit": k }))), Mut("総力は戦力が最大になる代わりに、民と国庫の負担が重い。控えめは守りに余裕を残す。"));
  right.append(H3("3　戦術", `同時に ${slots} つまで。技術で解禁された戦略から選ぶ（ドクトリンとは別）`));
  right.append(h("div", {}, ...Object.entries(TACTICS).map(([id, t]) => { const ok = avail.has(id), on = d.tactics.includes(id); return h("span", { class: "v-chip" + (on ? " on" : "") + (ok ? "" : " off"), "data-tactic": id, title: ok ? t.note : `${t.note}（技術が必要: ${TECH[t.need]?.name ?? t.need}）`, onclick: () => { if (!ok) return; d.tactics = on ? d.tactics.filter((x) => x !== id) : d.tactics.length < slots ? [...d.tactics, id] : [...d.tactics.slice(1), id]; re(); } }, t.ja + (ok ? "" : "（未解禁）")); })), Mut(d.tactics.length ? d.tactics.map((id) => `${TACTICS[id].ja}: ${TACTICS[id].note}`).join(" ／ ") : "戦術を選ばなくても戦えます。戦争中も変えられます（切り替えに 3 か月かかる）。"));
  return h("div", {}, h("div", { style: "display:flex;align-items:center;gap:22px;margin-bottom:8px" }, h("div", { style: "display:flex;gap:12px;align-items:center" }, flagBox(A_), h("b", { style: "font:700 20px var(--mi)" }, A_.name)), h("span", { class: "v-mut" }, "→"), h("div", { style: "display:flex;gap:12px;align-items:center" }, flagBox(B), h("b", { style: "font:700 20px var(--mi)" }, B.name))), h("div", { class: "v-two", style: "grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px" }, left, right));
}
function doDeclare(sc) {
  const d = D(), r = act({ type: "war.declare", stateId: sc.id, target: sc.target, goals: d.goals.map((kind) => ({ kind })) });
  if (!r.ok) { notify("error", r.error ?? "宣戦できませんでした"); return; }
  const warId = (r.result ?? r).warId, A_ = civ().states[sc.id], ids = (A_.corps?.list ?? []).filter((x) => x.service !== "air" && x.size > 0.5).map((x) => x.id);
  if (warId) {
    if (ids.length) act({ type: "war.mobilize", stateId: sc.id, warId, corpsIds: ids, orders: [], posture: d.posture ?? "balanced", commit: d.commit ?? 0.75 });
    else act({ type: "war.direct", stateId: sc.id, warId, posture: d.posture ?? "balanced", commit: d.commit ?? 0.75 });
    if (d.tactics?.length) { const t = act({ type: "war.setTactics", stateId: sc.id, warId, tactics: d.tactics }); if (!t.ok) notify("error", t.error ?? "戦術を設定できませんでした"); }
  }
  S.screen = null; S.decl = null; S.war = warId ?? null; S.hub = "war";
  S.hooks.render();
}

/* ---------- 講和 ---------- */
export function openPeace(warId) {
  S.peace = { kind: "white", demands: [], withId: null };
  S.screen = { key: "peace", id: civ().wcde.control.stateId, warId };
  S.hooks.panel();
}
export function peaceSpec(sc) {
  const w = civ().wars[sc.warId], me = civ().states[sc.id];
  if (!w || !me) return null;
  return { key: "peace", title: w.phase === "conference" ? (w.conf?.name ?? "講和会議") : "講和", build: () => (w.phase === "conference" ? conferenceBody(sc, w, me) : peaceBody(sc, w, me)), onClose: () => { S.screen = null; S.peace = null; S.hooks.render?.(); } };
}
const foeOf = (w, me) => (w.sides.a.includes(me.id) ? w.sides.d : w.sides.a);
// v7.3.0: 講和と講和会議は、同じ作りの 1 つの机。左に「領土の分割」（相手の土地を 1 つずつ選ぶ）、右に「そのほかの条件」。
//   戦争目的の外の要求も出せる（高くつき、拒まれやすい）。押せない・通らないときは、理由を画面に出す。
const OTHER = [["annex", "国ごと併合"], ["vassalize", "従属化"], ["regime", "体制を替えさせる"], ["dmz", "国境の非武装地帯"], ["amnesty", "恩赦（互いに責めない）"]];
const REPARATION = [["軽い賠償", 0.2], ["標準の賠償", 0.4], ["重い賠償", 0.7]];
const gname = (g) => { try { return placeName(S.w.sim.ctx, g); } catch { return `区画 ${g.id}`; } };
function landRows(w, foeId, me) {
  const c = civ(), foe = c.states[foeId], occ = w.ops?.occBy ?? {};
  return Object.values(c.groups).filter((g) => g.stateId === foeId).map((g) => ({ g, vp: vpWeight(c, g), mine: occ[g.id] === me.id || (w.occupied ?? []).includes(g.id) && (w.ops?.occ?.[g.id] ?? "a") === (w.sides.a.includes(me.id) ? "a" : "d"), cap: g.id === foe?.capitalGroupId })).sort((a, b) => (b.mine - a.mine) || (b.vp - a.vp) || (a.g.id < b.g.id ? -1 : 1)).slice(0, 80);
}
function peaceDesk(sc, w, me, mode) {
  const c = civ(), P = (S.peace ??= { kind: "demand", demands: [], withId: null }); P.land ??= new Set(); P.other ??= new Set(); P.rep ??= null;
  const foes = foeOf(w, me), foeId = P.withId ?? (mode === "conference" ? (w.sides[w.conf?.loserSide] ?? [])[0] : foes[0]), foe = c.states[foeId];
  const v = mode === "conference" ? dispatch(S.w, { type: "war.view", authority: A.ADMIN, warId: w.id }) : null, cf = v ? (v.result ?? v)?.conference : null;
  const root = h("div", { class: "v-peace" });
  const demands = [];
  if (P.land.size) demands.push({ kind: "cede", target: foeId, groups: [...P.land] });
  for (const k of P.other) demands.push({ kind: k, target: foeId });
  if (P.rep != null && foe) demands.push({ kind: "reparations", target: foeId, amount: Math.round(Math.max(0, foe.treasury) * P.rep) });
  const outOfGoal = (k) => !demandAllowed(w, me.id, k, foeId), toggle = (set, k) => { set.has(k) ? set.delete(k) : set.add(k); S.hooks.panel(); };
  // 左: 領土の分割
  const rows = landRows(w, foeId, me), left = h("div", { class: "v-pl" }, H3("領土の分割", "相手の土地を選ぶ。占領した土地は取りやすい"));
  left.append(h("div", { class: "v-row-btns" }, Btn("占領した土地を選ぶ", () => { P.land = new Set(rows.filter((r) => r.mine && !r.cap).map((r) => r.g.id)); S.hooks.panel(); }, "g", { size: "s" }), Btn("選びなおす", () => { P.land = new Set(); S.hooks.panel(); }, "g", { size: "s" })));
  left.append(h("div", { class: "v-land v-scroll" }, ...rows.map((r) => Row({ title: gname(r.g), sub: `${r.cap ? "首都（国ごと併合でのみ）・" : ""}人口 ${n0(r.g.pop)}`, tag: r.mine ? "占領中" : null, on: P.land.has(r.g.id), onclick: r.cap ? null : () => toggle(P.land, r.g.id) }))));
  // 右: そのほかの条件と、見込み
  const right = h("div", { class: "v-pr" }, H3("そのほかの条件", "戦争目的の外の条件は出せるが、高くつく"));
  right.append(h("div", {}, ...OTHER.map(([k, ja]) => h("span", { class: "v-chip" + (P.other.has(k) ? " on" : ""), "data-demand": k, title: outOfGoal(k) ? "戦争目的の外（高くつき、拒まれやすい）" : "", onclick: () => toggle(P.other, k) }, ja + (outOfGoal(k) ? "＊" : "")))));
  right.append(h("div", {}, ...REPARATION.map(([ja, f]) => h("span", { class: "v-chip" + (P.rep === f ? " on" : ""), "data-rep": f, onclick: () => { P.rep = P.rep === f ? null : f; S.hooks.panel(); } }, `${ja}（${n0(Math.max(0, foe?.treasury ?? 0) * f)}）`))));
  right.append(Mut("＊ 戦争目的にない条件。講和では拒まれやすく、会議では戦争スコアを 5 割増しで使います。"));
  const act1 = h("div", { class: "v-pact" });
  if (mode === "conference" && cf) {
    const bids = (cf.bids ?? []).filter((b) => b.by === me.id), sc = cf.scores?.[me.id] ?? 0, spent = cf.spent?.[me.id] ?? 0;
    right.append(H3("要求の一覧", `持ち点 ${Math.round(sc)}・使用 ${Math.round(spent)}`));
    if (!bids.length) right.append(Mut("まだ要求がありません。左と上で選び、「この条件を要求に入れる」を押します。"));
    for (const b of bids) right.append(Row({ color: "var(--br)", title: DEMAND_KINDS[b.kind]?.ja ?? b.kind, sub: b.groups?.length ? `${b.groups.length} 区画` : b.amount ? `賠償 ${n0(b.amount)}` : "", small: `${Math.round(b.cost)}点`, onclick: () => { act({ type: "conference.retract", stateId: me.id, warId: w.id, seq: b.seq }); S.hooks.panel(); } }));
    const win = (w.sides[cf.winnerSide] ?? []).includes(me.id);
    act1.append(Btn("この条件を要求に入れる", () => { let bad = null; for (const d of demands) { const r = act({ type: "conference.bid", stateId: me.id, warId: w.id, demand: d }); const res = r.result ?? r; if (!r.ok) { bad = "__acted"; break; } if (res.ok === false) { bad = res.error ?? "要求できませんでした"; break; } } if (bad && bad !== "__acted") notify("error", bad); if (!bad) { P.land = new Set(); P.other = new Set(); P.rep = null; } S.hooks.panel(); }, "", { id: "conf-bid", ...(win && demands.length ? {} : { disabled: true }) }), Btn("締結する", () => { const r = act({ type: "conference.finish", stateId: me.id, warId: w.id }); if (r.ok) { S.screen = null; S.peace = null; S.hooks.render(); } }, "", { id: "conf-finish" }));
    if (!win) right.append(Mut("あなたは敗者の側です。要求は出せず、締結だけができます。"));
  } else {
    const terms = demands.length ? { demands } : { kind: "white" }, pr = dispatch(S.w, { type: "peace.predict", authority: A.ADMIN, stateId: me.id, warId: w.id, withId: foeId, terms }), R = pr.ok ? (pr.result ?? pr) : null;
    right.append(H3("相手が受け入れる見込み", demands.length ? "" : "条件なしの講和（白紙）"));
    if (!R) right.append(Mut(pr.error ?? "見込みを出せません")); else {
      right.append(h("div", { class: "v-g3" }, h("div", {}, h("b", {}, Math.round(R.acceptPct) + "%"), h("span", {}, "受諾の見込み")), h("div", {}, h("b", {}, R.accept ? "受け入れる" : "拒む"), h("span", {}, "今の見立て"))));
      if (R.invalid) right.append(h("p", { class: "v-bad" }, "この条件は出せません: " + R.invalid));
      for (const x of (R.reasons ?? []).slice(0, 4)) right.append(Row({ color: "var(--ac)", title: typeof x === "string" ? x : (x.text ?? x.ja ?? "") }));
    }
    if (foes.length > 1) right.append(h("div", { class: "v-fd" }, h("span", {}, "相手"), h("select", { onchange: (e) => { P.withId = e.target.value; P.land = new Set(); S.hooks.panel(); } }, ...foes.map((id) => h("option", { value: id, selected: id === foeId }, stateName(id))))));
    act1.append(Btn("やめる", () => { S.screen = null; S.peace = null; S.hooks.panel(); }, "g"), Btn(demands.length ? "この条件で申し込む" : "白紙講和を申し込む", () => { const r = act({ type: "peace.propose", stateId: me.id, warId: w.id, withId: foeId, terms }), res = r.result ?? r; if (!r.ok) return; /* 失敗の理由は act が通知する */ if (res.ok === false) { notify("error", res.error ?? "申し込めませんでした"); return; } if (res.accepted === false) { notify("info", `拒まれた（見込み ${Math.round(res.pct ?? 0)}%）。条件を軽くして、もう一度`); S.hooks.panel(); return; } S.screen = null; S.peace = null; S.hooks.render(); }, "", { id: "peace-go" }));
  }
  root.append(h("div", { class: "v-pgrid" }, left, right), h("div", { class: "v-pbar" }, act1));
  return root;
}
const peaceBody = (sc, w, me) => peaceDesk(sc, w, me, "propose"), conferenceBody = (sc, w, me) => peaceDesk(sc, w, me, "conference");

/* ---------- 動員と戦略（進行中の戦争で、出す部隊と指揮を決め直す） ---------- */
export function openMobilize(warId) {
  S.mob = null;
  S.screen = { key: "mobilize", id: civ().wcde.control.stateId, warId };
  S.hooks.panel();
}
export function mobilizeSpec(sc) {
  const w = civ().wars[sc.warId], me = civ().states[sc.id];
  if (!w || !me || w.status !== "active") return null;
  return { key: "mobilize", title: "動員と戦略", build: () => mobilizeBody(sc, w, me), footer: () => [Btn("閉じる", () => { S.screen = null; S.mob = null; S.hooks.panel(); }, "g"), Btn("この内容で決める", () => applyMobilize(sc, w, me), "", { id: "mob-go" })], onClose: () => { S.screen = null; S.mob = null; } };
}
function mobilizeBody(sc, w, me) {
  const corps = (me.corps?.list ?? []).filter((x) => x.service !== "air" && x.size > 0.5);
  const M = (S.mob ??= { on: new Set(corps.filter((x) => x.warId === w.id).map((x) => x.id)), cmd: Object.fromEntries(corps.filter((x) => x.warId === w.id && x.order?.kind && x.order.kind !== "auto").map((x) => [x.id, x.order.kind])), posture: w.posture?.[me.id]?.posture ?? "balanced" });
  const foe = (w.sides.a.includes(me.id) ? w.sides.d : w.sides.a)[0];
  const root = h("div", {}, H3("方針"), h("div", {}, ...[["offensive", "攻勢"], ["balanced", "均衡"], ["defensive", "守勢"]].map(([k, ja]) => h("span", { class: "v-chip" + (M.posture === k ? " on" : ""), "data-posture": k, onclick: () => { M.posture = k; S.hooks.panel(); } }, ja))), H3("出す部隊", "指揮する部隊を選ばなければ、すべて AI が自動で戦う"));
  for (const cp of corps) {
    const on = M.on.has(cp.id), cmd = M.cmd[cp.id] ?? "auto";
    root.append(h("div", { class: "v-card", style: "margin-bottom:6px;display:flex;gap:10px;align-items:center" }, h("input", { type: "checkbox", checked: on, onchange: (e) => { e.target.checked ? M.on.add(cp.id) : M.on.delete(cp.id); S.hooks.panel(); } }), h("div", { style: "flex:1;min-width:0" }, h("b", {}, cp.name), h("div", { class: "v-mut" }, `${SVC[cp.service] ?? cp.service}・${n0(cp.size)}人・現在 ${ORDER_KINDS[cp.order?.kind] ?? "—"}`)), on ? h("select", { class: "v-in", style: "width:190px", onchange: (e) => { M.cmd[cp.id] = e.target.value; } }, ...[["auto", "お任せ（AI が戦う）"], ["march", "自分で指揮: 敵の首都へ進軍"], ["siege", "自分で指揮: 敵の首都を包囲"], ["defend", "自分で指揮: 守備"], ["hold", "自分で指揮: 待機"]].filter(([k]) => cp.service === "land" || ["auto", "hold", "defend"].includes(k)).map(([k, ja]) => h("option", { value: k, selected: k === cmd }, ja))) : null));
  }
  void foe;
  return root;
}
function applyMobilize(sc, w, me) {
  const M = S.mob, ids = [...M.on], foe = (w.sides.a.includes(me.id) ? w.sides.d : w.sides.a)[0];
  const orders = Object.entries(M.cmd).filter(([id, k]) => ids.includes(id) && k !== "auto").map(([corpsId, kind]) => ({ corpsId, kind, targetGroupId: ["march", "siege"].includes(kind) ? civ().states[foe]?.capitalGroupId : null }));
  const r = act({ type: "war.mobilize", stateId: me.id, warId: w.id, corpsIds: ids, posture: M.posture, orders });
  if (r.ok) { notify("ok", "動員と戦略を決めました"); S.screen = null; S.mob = null; S.hooks.render(); }
}
