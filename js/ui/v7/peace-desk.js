// v7.9.1 M4: 講和・講和会議の「地図の机」。
//   左の側面（全面画面の side）に条件を置き、右に地図を残す。相手の土地は地図で押して選ぶ（赤く塗り、都市名を出す）。
//   渡し先（自国・同盟国・新しい独立国・傀儡）、住民投票・国際管理・戦争責任条項、確定前の見込み（人口・都市・飛び地・恨み・戦争スコア）を出す。
//   世界を変えるのは peace.propose / conference.* だけ（見込みは peace.preview。何も変えない）。地図は overlays と onPick の口を借りるだけで、画面が閉じれば自然に消える。
import { H3, Btn, Row, Mut, h, n0 } from "./ui.js";
import { S, act, stateName } from "../v6/store.js";
import { colorOf } from "../v6/common.js";
import { civ } from "./panels-common.js";
import { notify } from "../v6/notify.js";
import { DEMAND_KINDS, demandAllowed, vpWeight } from "../../core/wcde/war-core.js";
import { placeName } from "../../core/wcde/warfare.js";
import { dispatch, AUTHORITY as A } from "../../core/wcde/contract.js";

const OTHER = [["annex", "国ごと併合"], ["vassalize", "従属化"], ["regime", "体制を替えさせる"], ["dmz", "国境の非武装地帯"], ["guilt", "戦争責任条項"], ["amnesty", "恩赦（互いに責めない）"]];
const LAND_KINDS = [["cede", "割譲", "土地を渡させる"], ["plebiscite", "住民投票", "区画ごとに住民が選ぶ"], ["mandate", "国際管理", "30 年だけ保護国として預かる"]];
const DEP_KINDS = [["vassal", "封臣"], ["tributary", "朝貢国"], ["protectorate", "保護国"], ["union", "同君連合"]];
const REPARATION = [["軽い賠償", 0.2], ["標準の賠償", 0.4], ["重い賠償", 0.7]];
const foeOf = (w, me) => (w.sides.a.includes(me.id) ? w.sides.d : w.sides.a);
const gname = (g) => { try { return placeName(S.w.sim.ctx, g); } catch { return `区画 ${g.id}`; } };
const PHASE = "peace";

/** 机の状態（S.peace）。land: 選んだ区画／hist: 元に戻す用の履歴 */
const state = () => { const P = (S.peace ??= { kind: "demand", demands: [], withId: null }); P.land ??= new Set(); P.other ??= new Set(); P.rep ??= null; P.landKind ??= "cede"; P.to ??= "self"; P.depKind ??= null; P.hist ??= []; return P; };
export function closeDesk() { S.screen = null; S.peace = null; S.hooks.render?.(); }

function landRows(w, foeId, me) {
  const c = civ(), foe = c.states[foeId], occ = w.ops?.occBy ?? {}, mySide = w.sides.a.includes(me.id) ? "a" : "d";
  return Object.values(c.groups).filter((g) => g.stateId === foeId).map((g) => ({ g, vp: vpWeight(c, g), mine: occ[g.id] === me.id || ((w.occupied ?? []).includes(g.id) && (w.ops?.occ?.[g.id] ?? "a") === mySide), cap: g.id === foe?.capitalGroupId }))
    .sort((a, b) => (b.mine - a.mine) || (b.vp - a.vp) || (a.g.id < b.g.id ? -1 : 1));
}
const foeId = (sc, w, me, mode) => { const P = state(); return P.withId ?? (mode === "conference" ? (w.sides[w.conf?.loserSide] ?? [])[0] : foeOf(w, me)[0]); };
/** 今の入力から、出す要求の並びを作る（画面・見込み・ボタンで同じもの） */
function demandsOf(w, me, fid) {
  const P = state(), c = civ(), foe = c.states[fid], out = [];
  if (P.land.size) { const d = { kind: P.landKind, target: fid, groups: [...P.land] }; if (P.landKind === "cede" && P.to !== "self") { d.to = P.to; if (P.to === "puppet" && P.depKind) d.depKind = P.depKind; } out.push(d); }
  for (const k of P.other) { const d = { kind: k, target: fid }; if (k === "vassalize" && P.depKind) d.depKind = P.depKind; out.push(d); }
  if (P.rep != null && foe) out.push({ kind: "reparations", target: fid, amount: Math.round(Math.max(0, foe.treasury) * P.rep) });
  return out;
}

/** 地図の口を借りる（1 回だけ）。机の画面が開いている間だけ、塗りとクリックが働く */
function hookMap() {
  const m = S.map; if (!m || m._deskHooked) return; m._deskHooked = true; const prev = m.onPick;
  m.overlays = () => (S.screen?.key === PHASE ? overlaysNow() : null);
  m.onPick = (p) => { if (S.screen?.key !== PHASE) return prev?.(p); const r = pickOnMap(p); if (!r) prev?.(p); };
}
/** 相手の土地全体が、側面（左）の外の地図に収まるよう、地図を寄せる */
function focusForeLand(cells) {
  const M = S.map; if (!M || !cells.length) return; const g = M.geo, W = M.cv.width, H = M.cv.height, sx = W / (M.cv.clientWidth || W); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of cells) { const [x, y] = M.proj(g.cen[c * 2], g.cen[c * 2 + 1], W, H); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const fs = document.querySelector("#fs"), cvL = M.cv.getBoundingClientRect().left, panel = fs?.classList.contains("side") ? Math.max(0, fs.getBoundingClientRect().right - cvL) * sx : 470 * sx, availW = Math.max(200, W - panel);
  const k = Math.min(5, Math.max(1.2, 0.8 * Math.min(availW / (x1 - x0 + 40), H / (y1 - y0 + 40))));
  M.view.k = k; M.view.x = panel + availW / 2 - ((x0 + x1) / 2) * k; M.view.y = H / 2 - ((y0 + y1) / 2) * k; M.clamp?.(); M.draw();
}
function ctxNow() { const sc = S.screen, w = sc && civ().wars?.[sc.warId], me = sc && civ().states?.[sc.id]; return w && me ? { sc, w, me, mode: w.phase === "conference" ? "conference" : "propose" } : null; }
function overlaysNow() {
  const x = ctxNow(); if (!x) return null; const P = state(), fid = foeId(x.sc, x.w, x.me, x.mode), rows = landRows(x.w, fid, x.me), sel = [], mine = [], rest = [], labels = [];
  for (const r of rows) { if (P.land.has(r.g.id)) { sel.push(r.g.cell); if (r.g.settlementId) labels.push({ cell: r.g.cell, text: gname(r.g) }); } else if (r.mine) { mine.push(r.g.cell); if (r.g.settlementId && r.g.pop > 800) labels.push({ cell: r.g.cell, text: gname(r.g) }); } else rest.push(r.g.cell); }
  const to = P.landKind === "cede" ? P.to : null, edge = to && to !== "self" && to !== "new" && to !== "puppet" ? colorOf(to) : "rgb(76,195,255)";
  return [
    { cells: rest, fill: "rgba(200,200,210,.5)", alpha: 0.18 },
    { cells: mine, fill: "rgb(74,163,255)", alpha: 0.3, stroke: "rgb(74,163,255)", width: 1.6 },
    { cells: sel, fill: "rgb(255,59,48)", alpha: 0.5, stroke: "rgb(255,59,48)", width: 2.8, labels },
    { cells: to === "new" || to === "puppet" ? sel : [], stroke: edge, dash: true, width: 3.4 },
    { cells: to && to !== "self" && to !== "new" && to !== "puppet" ? sel : [], stroke: edge, width: 3.4 },
  ].filter((o) => o.cells.length && (o.fill || o.stroke));
}
function pickOnMap(p) {
  const x = ctxNow(); if (!x) return false; const P = state(), fid = foeId(x.sc, x.w, x.me, x.mode), g = p?.group;
  if (!g || g.stateId !== fid) return false; const foe = civ().states[fid]; if (g.id === foe?.capitalGroupId) { notify("info", "首都は割譲できません（国ごと併合でのみ取れます）"); return true; }
  toggleLand(P, g.id); S.hooks.panel(); return true;
}
function toggleLand(P, id) { P.hist.push([...P.land]); if (P.hist.length > 30) P.hist.shift(); P.land.has(id) ? P.land.delete(id) : P.land.add(id); }

function previewBlock(w, me, fid, demands, cf) {
  const box = h("div", { class: "v-pv" }, H3("見込み", "確定する前に、土地・人口・恨みがどう動くかを見ます"));
  if (!demands.length) { box.append(Mut("地図の区画を押すか、条件を選ぶと、ここに見込みが出ます。")); return box; }
  const r = dispatch(S.w, { type: "peace.preview", authority: A.ADMIN, stateId: me.id, warId: w.id, demands, have: cf ? (cf.scores?.[me.id] ?? 0) - (cf.spent?.[me.id] ?? 0) : null }), R = r.ok ? (r.result ?? r) : null;
  if (!R) { box.append(Mut(r.error ?? "見込みを出せません")); return box; }
  for (const it of R.items) {
    const parts = [it.groups.length ? `${it.groups.length} 区画・人口 ${n0(it.pop)}` : null, it.cities.length ? `都市 ${it.cities.slice(0, 4).map((x) => x.name).join("・")}${it.cities.length > 4 ? "ほか" : ""}` : null, it.toName ? `渡し先: ${it.toName}` : null].filter(Boolean).join("　");
    box.append(Row({ color: it.problem ? "var(--dn)" : "var(--br)", title: it.ja, sub: it.problem ? `出せません: ${it.problem}` : parts, small: it.problem ? "" : `${Math.round(it.cost)}点` }));
    if (it.votes) box.append(Mut(`住民投票の見込み: ${it.votes.filter((x) => x.toBy).length} / ${it.votes.length} 区画が編入を選ぶ。` + (it.votes.some((x) => x.reasons.length) ? ` 決め手: ${[...new Set(it.votes.flatMap((x) => x.reasons))].slice(0, 3).join("・")}` : "")));
  }
  for (const [id, g] of Object.entries(R.gains)) box.append(Row({ color: "var(--ac)", title: `${stateName(id)}が得る`, sub: `${g.groups} 区画・人口 ${n0(g.pop)}${g.cities ? `・都市 ${g.cities}` : ""}` }));
  for (const [id, g] of Object.entries(R.losses)) box.append(Row({ color: "var(--dn)", title: `${stateName(id)}が失う`, sub: `${g.groups} 区画・人口 ${n0(g.pop)}${g.cities ? `・都市 ${g.cities}` : ""}` }));
  for (const g of R.grievance) box.append(Row({ title: `${stateName(g.stateId)}の恨み ${g.before} から ${g.after}`, sub: g.reasons.join("・") }));
  if (R.score) box.append(h("p", { class: R.score.left < 0 ? "v-bad" : "v-mut" }, `戦争スコア: 使う ${n0(R.score.spent)}・残り ${n0(R.score.left)}`));
  for (const x of R.warnings) box.append(h("p", { class: "v-bad" }, x));
  return box;
}

export function peaceDesk(sc, w, me, mode) {
  const c = civ(), P = state(), fid = foeId(sc, w, me, mode), foe = c.states[fid], foes = foeOf(w, me); hookMap(); if (P.focused !== fid) { P.focused = fid; focusForeLand(Object.values(c.groups).filter((g) => g.stateId === fid).map((g) => g.cell)); } S.map?.draw?.();
  const demands = demandsOf(w, me, fid), outOfGoal = (k) => !demandAllowed(w, me.id, k, fid), root = h("div", { class: "v-peace v-peace-desk" }), rows = landRows(w, fid, me);
  const toggle = (set, k) => { set.has(k) ? set.delete(k) : set.add(k); S.hooks.panel(); }, chip = (label, on, onclick, attrs = {}) => h("span", { class: "v-chip" + (on ? " on" : ""), onclick, ...attrs }, label);
  root.append(H3(foe ? `${foe.name}との講和` : "講和", "地図で相手の土地を押して選びます。赤が要求する土地、青が占領している土地です"));
  const tools = h("div", { class: "v-row-btns" }, Btn("占領した土地を選ぶ", () => { P.hist.push([...P.land]); P.land = new Set(rows.filter((r) => r.mine && !r.cap).map((r) => r.g.id)); S.hooks.panel(); }, "g", { size: "s" }),
    Btn("元に戻す", () => { const prev = P.hist.pop(); if (prev) P.land = new Set(prev); S.hooks.panel(); }, "g", { size: "s", ...(P.hist.length ? {} : { disabled: true }) }), Btn("選びなおす", () => { P.hist.push([...P.land]); P.land = new Set(); S.hooks.panel(); }, "g", { size: "s" }));
  root.append(tools);
  root.append(h("div", { class: "v-land v-scroll" }, ...rows.slice(0, 60).map((r) => Row({ title: gname(r.g), sub: `${r.cap ? "首都（国ごと併合でのみ）・" : ""}人口 ${n0(r.g.pop)}`, tag: r.mine ? "占領中" : null, on: P.land.has(r.g.id), onclick: r.cap ? null : () => { toggleLand(P, r.g.id); S.hooks.panel(); } }))));
  root.append(H3("土地の扱い"), h("div", {}, ...LAND_KINDS.map(([k, ja, tip]) => chip(ja + (outOfGoal(k) && k !== "cede" ? "＊" : ""), P.landKind === k, () => { P.landKind = k; S.hooks.panel(); }, { "data-landkind": k, title: tip }))));
  if (P.landKind === "cede") {
    const mySide = w.sides.a.includes(me.id) ? w.sides.a : w.sides.d, allies = mySide.filter((id) => id !== me.id && c.states[id]?.alive);
    root.append(H3("渡し先", "割譲した土地を、誰のものにするか"), h("div", {}, chip("自国", P.to === "self", () => { P.to = "self"; S.hooks.panel(); }, { "data-to": "self" }), ...allies.map((id) => chip(stateName(id), P.to === id, () => { P.to = id; S.hooks.panel(); }, { "data-to": id })),
      chip("新しい独立国", P.to === "new", () => { P.to = "new"; S.hooks.panel(); }, { "data-to": "new", title: "首都と名前をもつ新しい国を建てる" }), chip("傀儡国", P.to === "puppet", () => { P.to = "puppet"; S.hooks.panel(); }, { "data-to": "puppet", title: "新しい国を建て、自国の従属国にする（費用が高い）" })));
  }
  if ((P.landKind === "cede" && P.to === "puppet") || P.other.has("vassalize")) root.append(h("div", {}, h("span", { class: "v-mut" }, "従属の種類　"), chip("時代の既定", P.depKind == null, () => { P.depKind = null; S.hooks.panel(); }), ...DEP_KINDS.map(([k, ja]) => chip(ja, P.depKind === k, () => { P.depKind = k; S.hooks.panel(); }, { "data-dep": k }))));
  const other = h("div", {}, H3("そのほかの条件", "戦争目的の外の条件は出せるが、高くつく"),
    h("div", {}, ...OTHER.map(([k, ja]) => chip(ja + (outOfGoal(k) && !DEMAND_KINDS[k]?.free ? "＊" : ""), P.other.has(k), () => toggle(P.other, k), { "data-demand": k, title: outOfGoal(k) && !DEMAND_KINDS[k]?.free ? "戦争目的の外（高くつき、拒まれやすい）" : "" }))),
    h("div", {}, ...REPARATION.map(([ja, f]) => chip(`${ja}（${n0(Math.max(0, foe?.treasury ?? 0) * f)}）`, P.rep === f, () => { P.rep = P.rep === f ? null : f; S.hooks.panel(); }, { "data-rep": f }))),
    Mut("＊ 戦争目的にない条件。講和では拒まれやすく、会議では戦争スコアを 5 割増しで使います。"));
  const tail = h("div", {});
  let cf = null;
  if (mode === "conference") {
    const v = dispatch(S.w, { type: "war.view", authority: A.ADMIN, warId: w.id }); cf = v ? (v.result ?? v)?.conference : null;
    if (cf) { const bids = (cf.bids ?? []).filter((b) => b.by === me.id), sc0 = cf.scores?.[me.id] ?? 0, spent = cf.spent?.[me.id] ?? 0;
      tail.append(H3("要求の一覧", `持ち点 ${Math.round(sc0)}・使用 ${Math.round(spent)}`));
      if (!bids.length) tail.append(Mut("まだ要求がありません。地図と上で選び、「この条件を要求に入れる」を押します。"));
      for (const b of bids) tail.append(Row({ color: "var(--br)", title: (DEMAND_KINDS[b.kind]?.ja ?? b.kind) + (b.to ? `（${b.to === "new" ? "新国家" : b.to === "puppet" ? "傀儡" : stateName(b.to)}）` : ""), sub: b.groups?.length ? `${b.groups.length} 区画` : b.amount ? `賠償 ${n0(b.amount)}` : "", small: `${Math.round(b.cost)}点`, onclick: () => { act({ type: "conference.retract", stateId: me.id, warId: w.id, seq: b.seq }); S.hooks.panel(); } }));
      if (!(w.sides[cf.winnerSide] ?? []).includes(me.id)) tail.append(Mut("あなたは敗者の側です。要求は出せず、締結だけができます。")); }
  } else {
    const terms = demands.length ? { demands } : { kind: "white" }, pr = dispatch(S.w, { type: "peace.predict", authority: A.ADMIN, stateId: me.id, warId: w.id, withId: fid, terms }), R = pr.ok ? (pr.result ?? pr) : null;
    tail.append(H3("相手が受け入れる見込み", demands.length ? "" : "条件なしの講和（白紙）"));
    if (!R) tail.append(Mut(pr.error ?? "見込みを出せません")); else {
      tail.append(h("div", { class: "v-g3" }, h("div", {}, h("b", {}, Math.round(R.acceptPct) + "%"), h("span", {}, "受諾の見込み")), h("div", {}, h("b", {}, R.accept ? "受け入れる" : "拒む"), h("span", {}, "今の見立て"))));
      if (R.invalid) tail.append(h("p", { class: "v-bad" }, "この条件は出せません: " + R.invalid));
      for (const x of (R.reasons ?? []).slice(0, 4)) tail.append(Row({ color: "var(--ac)", title: typeof x === "string" ? x : (x.text ?? x.ja ?? "") }));
    }
    if (foes.length > 1) tail.append(h("div", { class: "v-fd" }, h("span", {}, "相手"), h("select", { onchange: (e) => { P.withId = e.target.value; P.land = new Set(); P.hist = []; S.hooks.panel(); } }, ...foes.map((id) => h("option", { value: id, selected: id === fid }, stateName(id))))));
  }
  root.append(previewBlock(w, me, fid, demands, cf), other, tail);
  return root;
}

/** 下に固定するボタン（署名・申し込み）。画面が長くなっても、いつでも押せる */
export function deskFooter(sc, w, me, mode) {
  const P = state(), fid = foeId(sc, w, me, mode), demands = demandsOf(w, me, fid), bar = h("div", { class: "v-pact" });
  if (mode === "conference") {
    const v = dispatch(S.w, { type: "war.view", authority: A.ADMIN, warId: w.id }), cf = v ? (v.result ?? v)?.conference : null, win = cf && (w.sides[cf.winnerSide] ?? []).includes(me.id);
    bar.append(Btn("この条件を要求に入れる", () => { let bad = null; for (const d of demands) { const r = act({ type: "conference.bid", stateId: me.id, warId: w.id, demand: d }); const res = r.result ?? r; if (!r.ok) { bad = "__acted"; break; } if (res.ok === false) { bad = res.error ?? "要求できませんでした"; break; } } if (bad && bad !== "__acted") notify("error", bad); if (!bad) { P.land = new Set(); P.other = new Set(); P.rep = null; P.hist = []; } S.hooks.panel(); }, "", { id: "conf-bid", ...(win && demands.length ? {} : { disabled: true }) }),
      Btn("締結する", () => { const r = act({ type: "conference.finish", stateId: me.id, warId: w.id }); if (r.ok) closeDesk(); }, "", { id: "conf-finish" }));
  } else {
    const terms = demands.length ? { demands } : { kind: "white" };
    bar.append(Btn("やめる", () => closeDesk(), "g"), Btn(demands.length ? "この条件で申し込む" : "白紙講和を申し込む", () => { const r = act({ type: "peace.propose", stateId: me.id, warId: w.id, withId: fid, terms }), res = r.result ?? r; if (!r.ok) return; /* 失敗の理由は act が通知する */ if (res.ok === false) { notify("error", res.error ?? "申し込めませんでした"); return; } if (res.accepted === false) { notify("info", `拒まれた（見込み ${Math.round(res.pct ?? 0)}%）。条件を軽くして、もう一度`); S.hooks.panel(); return; } closeDesk(); }, "", { id: "peace-go" }));
  }
  return [bar]; // openFull の footer は要素の配列
}
