// v7 の外枠の中身: 上部バー（指標・時計・モード）・レール・地図の道具（表示・検索）・国のカード・歯車メニュー。
//   世界を変えるのは run / act / creator だけ。ここは表示と、操作の入口。docs/UI_RULES.md §2。
import { personLink } from "./person-view.js";
import { openDiploWith, jumpToCapital } from "../v6/nav-a.js";
import { atWarWith } from "../../core/civ/diplomacy.js";
import { h, Btn, Row, H3, Mut, n0, pct, Delta } from "./ui.js";
import { iconSvg, speedSvg, logoSvg } from "./icons.js";
import { S, run, act, creator, stateName, aliveStates, controlled } from "../v6/store.js";
import { colorOf, polityJa } from "../v6/common.js";
import { stateFlagEl } from "../v6/flagview.js";
import { SPEEDS, timeOf } from "../../core/wcde/clock.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import { eraLabel, eraOf } from "../../core/wcde/calendar.js";
import { totalPower } from "../../core/wcde/power.js";
import { effective } from "../../core/wcde/domains/effective.js";
import { LAYERS, GROUPS, FILL_IDS } from "../v6/map.js";
import { civ, me } from "./panels-common.js";
import { sample, prevOf } from "./series.js";
import { alertsOf } from "./panels-p.js";
import { openNationFull } from "./screens.js";
import { openDialog, closeDialog } from "./frame.js";
import { confirmWar } from "../v6/warconfirm.js";
const $ = (s) => document.querySelector(s);

/** 入口。key は S.hub の値 */
export const ENTRIES = {
  p: [["status", "状況", "status"], ["domestic", "内政", "domestic"], ["war", "軍と戦争", "war"], ["diplo", "外交", "diplo"], ["world", "世界", "world"], ["chron", "年表", "chron"]],
  c: [["world", "世界", "world"], ["nations", "国々", "nations"], ["war", "軍と戦争", "war"], ["diplo", "外交", "diplo"], ["chron", "年表", "chron"], ["intervene", "介入", "intervene"]],
};
export const modeOf = () => (controlled() ? "p" : "c");
export const entryOf = () => {
  const list = ENTRIES[modeOf()];
  return list.some(([k]) => k === S.hub) ? S.hub : list[0][0];
};

/* ---------- 上部バー ---------- */
const metric = (label, value, unit, d) => h("div", { class: "v-m" }, h("span", {}, label), h("b", {}, value, unit ? h("small", {}, unit) : null, d));
/* ---------- いま対応すること（右下）。国の存亡に関わることだけ。押すとその画面へ飛ぶ ---------- */
export function urgentOf(st) {
  const c = civ(), out = [], mi = c.monthIndex;
  if (!st) return out;
  for (const wid of st.warIds ?? []) { const w = c.wars[wid]; if (!w || w.status !== "active") continue; const foe = [...w.sides.a, ...w.sides.d].filter((x) => x !== st.id)[0]; out.push({ c: "var(--dn)", t: `${stateName(foe)}との戦争`, s: w.phase === "conference" ? "講和会議が開かれている・要求を出せる" : "戦況を見て、戦術・講和を決める", go: () => { if (w.phase === "conference") return import("./war-screens.js").then((m) => m.openPeace(w.id)); S.hub = "war"; S.war = w.id; S.hooks.render(); } }); }
  if (st.arc && st.arc.kind !== "election") out.push({ c: "var(--dn)", t: `${{ revolution: "革命", coup: "軍の掌握", reform: "制度改革" }[st.arc.kind] ?? "政変"}の${st.arc.stage === "crisis" ? "山場" : "前兆"}`, s: "政体が揺らいでいる", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  for (const pre of Object.values(st.evPre ?? {}).sort((a, b) => a.at - b.at).slice(0, 2)) out.push({ c: "var(--wa)", t: pre.text, s: `前触れ・あと ${Math.max(1, pre.at - mi)} か月ほど`, go: () => { S.hub = "status"; S.hooks.render(); } });
  if (st.stability < 0.25) out.push({ c: "var(--dn)", t: "国が崩れかけている", s: `安定度 ${Math.round(st.stability * 100)}`, go: () => { S.hub = "domestic"; S.hooks.render(); } });
  if (st.treasury < 0 && (st.pop ?? 0) > 0) out.push({ c: "var(--wa)", t: "国庫が赤字", s: "放置すると軍と官僚が離れる", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  return out;
}
export function renderUrgent() {
  const box = $("#urgent"); if (!box) return;
  const st = me(), list = st ? urgentOf(st) : [];
  if (!list.length) { box.classList.remove("on"); box.replaceChildren(); document.documentElement.style.setProperty("--urgent-h", "0px"); return; }
  box.replaceChildren(h("div", { class: "v-uh" }, h("b", {}, "いま対応すること"), h("span", {}, list.length > 3 ? `ほか ${list.length - 3} 件` : "")), ...list.slice(0, 3).map((x) => h("button", { class: "v-ur", onclick: x.go, style: `--c:${x.c}` }, h("i", {}), h("span", {}, h("b", {}, x.t), h("small", {}, x.s)))));
  box.classList.add("on"); document.documentElement.style.setProperty("--urgent-h", `${box.offsetHeight + 12}px`);
}
export function renderTop() {
  try { renderUrgent(); } catch { /* 表示の補助。失敗しても本体を止めない */ }
  const w = S.w, c = w.civ, st = me(), T = timeOf(c), top = $("#top");
  if (!top) return;
  let left;
  if (st) {
    const a = sample(c, st), cur = a.at(-1), pv = prevOf(a), dd = (k, s = 1) => (pv ? (cur[k] - pv[k]) * s : null);
    const pctDelta = pv && pv.pop ? ((cur.pop - pv.pop) / pv.pop) * 100 : null;
    left = [
      h("div", { class: "v-me" }, h("div", { class: "v-flagbox" }, stateFlagEl(st, 34)), h("div", {}, h("b", {}, st.name), h("small", {}, `${polityJa(st.polity)} ・ ${st.leader?.name ?? "—"}`))),
      h("div", { class: "v-sep", style: "margin:0 8px" }),
      h("div", { class: "v-mt", id: "metrics" },
        metric("人口", n0(Math.round(st.pop / 10000)), "万", Delta(pctDelta, { digits: 1, unit: "%" })),
        metric("国庫", n0(st.treasury), "", Delta(dd("treasury"), { digits: 0 })),
        metric("安定度", Math.round(st.stability * 100), "", Delta(dd("stability", 100), { digits: 0 })),
        metric("軍事力", n0(cur.power), "", Delta(dd("power"), { digits: 0 })),
        metric("正統性", Math.round(cur.legit * 100), "", Delta(dd("legit", 100), { digits: 0 }))),
    ];
  } else {
    const al = aliveStates(), pop = al.reduce((x, s) => x + s.pop, 0), wars = Object.values(c.wars).filter((x) => x.status === "active").length, avg = al.length ? al.reduce((x, s) => x + s.stability, 0) / al.length : 0;
    left = [
      h("div", { class: "v-me" }, h("div", {}, h("b", {}, c.wcde.config.name || "名もなき世界"), h("small", {}, "担当国なし（見守り）"))),
      h("div", { class: "v-sep", style: "margin:0 8px" }),
      h("div", { class: "v-mt", id: "metrics" }, metric("世界の人口", n0(Math.round(pop / 10000)), "万"), metric("国数", al.length, ""), metric("進行中の戦争", wars, ""), metric("平均安定度", Math.round(avg * 100), "")),
    ];
  }
  const era = eraLabel(c.wcde.config.calendar, c.monthIndex), speed = T.hold ? T.resumeSpeed : T.speed;
  top.replaceChildren(
    h("div", { class: "v-logo" }, logoSvg(), h("div", { class: "v-wm" }, h("b", {}, "ALTER", h("i", {}, "HISTORY")), h("small", {}, "改変歴史"))),
    h("div", { class: "v-sep" }),
    h("div", { id: "tl", style: "display:flex;align-items:center;min-width:0" }, ...left),
    h("div", { class: "v-sp" }),
    h("div", { id: "vclock" },
      h("div", { id: "date", title: c.wcde.config.name ?? "" }, ...dateParts(w), era && !eraOf(c.wcde.config.calendar, c.monthIndex)?.restart ? h("small", { id: "era" }, era) : null),
      h("div", { class: "v-seg", id: "spd" }, ...SPEEDS.map((s) => h("button", { class: speed === s.id ? "on" : "", "data-speed": s.id, title: s.id ? `${s.mps} か月／秒` : "停止", onclick: () => { run({ type: "clock.setSpeed", speed: s.id }); S.hooks.clock?.(); } }, speedSvg(s.id))))),
    h("div", { class: "v-sep" }),
    h("div", { id: "mode", class: st ? "" : "c" }, h("button", { class: st ? "on" : "", "data-m": "p", onclick: () => toPlayer() }, "担当国"), h("button", { class: st ? "" : "on", "data-m": "c", onclick: () => toCreator() }, "創造主")),
    h("button", { class: "v-ib", id: "gear", title: "設定", onclick: () => toggleGear() }, iconSvg("gear", 18)),
  );
}
/** 日付を「102年 7月」の形に（年と月を分けて大きさを変える） */
function dateParts(w) {
  const t = formatWorldDate(w), m = /^(.*?年)\s*(\d+月)?/.exec(t);
  if (!m) return [t];
  return [h("b", {}, m[1].replace("年", "")), "年", m[2] ? " " : "", m[2] ? h("b", { style: "font-size:17px" }, m[2].replace("月", "")) : "", m[2] ? "月" : ""];
}
export function toCreator() {
  if (!controlled()) return;
  run({ type: "control.release" });
  S.hub = "world";
  S.hooks.render();
}
/** 担当国のモードへ。担当国がなければ、担当する国を選ぶ */
export function toPlayer() {
  if (controlled()) return;
  const list = aliveStates().sort((a, b) => b.pop - a.pop);
  let pick = S.crSel && civ().states[S.crSel]?.alive ? S.crSel : list[0]?.id;
  openDialog({
    title: "担当する国を選ぶ",
    build: () => h("div", { class: "v-scroll" }, ...list.slice(0, 80).map((s) => Row({ color: colorOf(s.id), title: s.name, sub: polityJa(s.polity), small: `人口 ${n0(s.pop / 10000)}万`, onclick: () => { closeDialog(); run({ type: "control.take", stateId: s.id }); S.sel = s.id; S.hub = "status"; S.hooks.render(); } }))),
  });
}

/* ---------- レール ---------- */
export function renderRail() {
  const mode = modeOf(), cur = entryOf(), st = me(), n = st ? alertsOf(st).length : 0;
  $("#rail").replaceChildren(
    ...ENTRIES[mode].map(([k, ja, ic]) =>
      h("button", { class: "v-rb" + (cur === k ? " on" : ""), "data-hub": k, title: ja, onclick: () => { /* v7.7: 開いている入口をもう一度押しても畳まない（誤操作の元だった）。その入口の先頭へ戻る。畳むのは「◀」か [ キー */ setPanel(true); S.hub = k; S.detail = false; S.war = null; S.upr = null; S.dip = null; S.screen = null; S.corpsNew = null; S.corpsSel = null; S.edit = null; S.entity = { culture: null, language: null, religion: null }; if (S.map) S.map.hl = null; S.hooks.render(); } }, iconSvg(ic), ja, k === "status" && n ? h("u", {}, n) : null),
    ),
  );
}


/* ---------- 左パネルの畳み／開き（つまみなし。レール・縁・キーで、なめらかに） ----------
   ・レールの、いま開いている入口をもう一度押す → 畳む。畳んでいるときに入口を押す → 開いてその入口へ。
   ・パネルの右の縁（見えない帯。近づくと細い線が灯る）: 押す → 畳む／開く。左へ引く → 畳む、右へ引く → 開く。畳んでいるときは、地図の左端の帯が同じ働き。
   ・[ ] キー。地図の幅は、パネルの動きに追従して描き直す。 */
export function setPanel(open) {
  const b = document.body, was = !b.classList.contains("min"); if (open === was) return; b.classList.toggle("min", !open);
  const t0 = performance.now(); const tick = () => { S.map?.draw(); if (performance.now() - t0 < 360) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
}
export const togglePanel = () => setPanel(document.body.classList.contains("min"));
function wirePanelEdge() {
  const el = $("#pe"); if (!el || el._wired) return; el._wired = true; let x0 = null, moved = false;
  el.addEventListener("pointerdown", (e) => { x0 = e.clientX; moved = false; el.setPointerCapture(e.pointerId); e.preventDefault(); });
  el.addEventListener("pointermove", (e) => { if (x0 == null) return; const dx = e.clientX - x0; if (Math.abs(dx) > 6) moved = true; if (dx < -36) { setPanel(false); x0 = e.clientX; } else if (dx > 36) { setPanel(true); x0 = e.clientX; } });
  el.addEventListener("pointerup", () => { if (x0 != null && !moved) togglePanel(); x0 = null; });
  el.addEventListener("pointercancel", () => { x0 = null; });
}

/* ---------- 表示（18 層）と検索 ---------- */
export function renderLayers() {
  const M = S.map, box = $("#lay");
  if (!M || !box) return;
  box.replaceChildren(
    ...GROUPS.flatMap(([gid, ja]) => [
      h("h3", { class: "v-h3" }, ja),
      ...LAYERS.filter((l) => l[2] === gid).reverse().map(([id, name]) => {
        const fill = FILL_IDS.includes(id), on = M.isOn(id);
        return h("label", {}, h("input", { type: "checkbox", id: "ly-" + id, checked: on, onchange: () => { M.toggle(id); S.hooks.mapOnly(); renderLayers(); } }), name, fill && on ? h("input", { type: "range", class: "opa", min: 20, max: 100, value: Math.round(M.alpha[id] * 100), title: "不透明度", style: "flex:1;margin-left:6px", oninput: (e) => { M.alpha[id] = e.target.value / 100; M.interact(); } }) : null);
      }),
    ]),
    M.isOn("armies") ? h("div", { class: "v-mut", style: "margin-top:10px;font-size:11px;line-height:1.7" }, h("b", {}, "軍の印"), h("div", {}, "▭ 軍旗（国の色・数字は兵力。重なりは「＋n」）"), h("div", {}, "┅▶ 行き先（金＝進軍／橙＝包囲／灰＝撤退）"), h("div", {}, "◎ 包囲中の目標　□ 占領地（占領した側の色）")) : null,
    h("div", { style: "margin-top:12px" }, Btn("表示を初期位置へ", () => { M.view = { x: 0, y: 0, k: 1 }; M.draw(); }, "g", { size: "s", wide: true })),
  );
}
export function renderSearch() {
  const box = $("#srch"), c = civ(), q = (S.q ?? "").trim();
  if (!box) return;
  const inp = h("input", { type: "text", class: "v-in", id: "search-q", placeholder: "国・都市の名前", value: S.q ?? "", oninput: (e) => { S.q = e.target.value; fill(); } });
  const res = h("div", { style: "margin-top:10px" });
  const fill = () => {
    const t = (S.q ?? "").trim();
    res.replaceChildren();
    if (!t) return res.append(Mut("名前の一部を入れてください。"));
    const sts = Object.values(c.states).filter((s) => s.name.includes(t)).slice(0, 8), sets = Object.values(c.settlements).filter((s) => s.name && s.name.includes(t)).slice(0, 8);
    for (const s of sts) res.append(Row({ color: colorOf(s.id), title: s.name, small: s.alive ? "国" : "滅亡", onclick: () => { S.hooks.select(s.id); } }));
    for (const s of sets) res.append(Row({ color: "#9db4c0", title: s.name, small: "都市", onclick: () => S.hooks.focusCell(s.cell) }));
    if (!sts.length && !sets.length) res.append(Mut("見つかりませんでした。"));
  };
  box.replaceChildren(inp, res);
  fill();
}
export function wireTools() {
  const tog = (id, other, fn) => () => { const el = $(id), was = el.classList.contains("on"); $(other).classList.remove("on"); $("#cc").classList.remove("on"); el.classList.toggle("on", !was); if (!was) fn(); };
  $("#bl").onclick = tog("#lay", "#srch", renderLayers);
  $("#bs").onclick = tog("#srch", "#lay", () => { renderSearch(); $("#search-q")?.focus(); });
  wirePanelEdge();
}

/* ---------- 国のカード（地図の国をクリックすると右上に開く） ---------- */
export function showCard(id) {
  const box = $("#cc"), c = civ(), st = c.states[id];
  if (!st) { box.classList.remove("on"); return; }
  $("#lay").classList.remove("on");
  $("#srch").classList.remove("on");
  const mine = controlled() === st.id, cm = me(), creatorMode = !cm;
  const leg = st.politics ? effective(c, st, "legitimacy") : 0;
  let pw = 0;
  try { pw = totalPower(c, st); } catch { /* */ }
  const bar = (k, v, txt) => h("div", {}, h("span", {}, k), h("i", {}, h("b", { style: `width:${Math.max(2, Math.min(100, v * 100))}%` })), h("em", {}, txt));
  const rel = cm && !mine ? relText(cm, st) : null;
  box.replaceChildren(
    h("button", { class: "x", onclick: () => { box.classList.remove("on"); S.cardId = null; }, title: "閉じる", "aria-label": "閉じる" }, iconSvg("close", 14)),
    h("div", { class: "v-fg" }, h("div", { class: "v-flagbox" }, stateFlagEl(st, 52)), h("div", {}, h("h4", {}, st.name), h("small", { class: "v-mut" }, `${polityJa(st.polity)}${st.alive ? "" : "・滅亡"}${rel ? " ・ " + rel : ""}`))),
    h("div", { class: "v-mut", style: "margin-bottom:8px" }, "為政者 ", personLink(h("span", {}, st.leader?.name ?? "—"), st.leaderFigureId)),
    mine ? null : h("div", { class: "v-bars", style: `--c:${colorOf(st.id)}` }, bar("人口", Math.min(1, st.pop / 2e7), n0(Math.round(st.pop / 10000)) + "万"), bar("安定", st.stability, Math.round(st.stability * 100)), bar("軍事", Math.min(1, pw / 2000), n0(pw)), bar("正統", leg, Math.round(leg * 100))),
    h("div", { class: "v-acts" },
      Btn("詳細", () => openNationFull(st.id), "g", { size: "s", id: "card-detail" }),
      !mine ? Btn("外交", () => openDiploWith(c, st.id), "g", { size: "s", id: "card-diplo" }) : null, // v7.8.0: 自国のカードの「国の情報を編集」は、状況ハブの「国名・政体・指導者・国旗」と二重だったので外した
      st.alive ? Btn("首都へ", () => jumpToCapital(c, st), "g", { size: "s", id: "card-cap" }) : null,
      !mine && cm && st.alive ? (atWarWith(c, cm, st)
        ? Btn("戦況", () => { const w = Object.values(c.wars).find((x) => x.status === "active" && [...x.sides.a, ...x.sides.d].includes(st.id) && [...x.sides.a, ...x.sides.d].includes(cm.id)); S.hub = "war"; if (w) S.war = w.id; S.hooks.render(); }, "d", { size: "s", id: "card-war", title: "すでに交戦中。戦況を見る" })
        : Btn("宣戦", () => confirmWar(cm.id, st.id, () => S.hooks.render()), "d", { size: "s", id: "card-war" })) : null, // v7.9: 交戦中の相手に「宣戦」を出さない（押すと「できません」になっていた）
      !mine && st.alive && creatorMode ? Btn("担当する", () => { run({ type: "control.take", stateId: st.id }); S.sel = st.id; S.hub = "status"; S.hooks.render(); }, "", { size: "s", id: "take" }) : null, // v7.3.0: 担当を移す（担当国モード）は廃止。創造主のときだけ「担当する」
    ),
  );
  box.classList.add("on");
  S.cardId = id;
}
const relText = (A, B) => {
  const c = civ();
  for (const w of Object.values(c.wars)) if (w.status === "active" && [...w.sides.a, ...w.sides.d].includes(A.id) && [...w.sides.a, ...w.sides.d].includes(B.id)) return "戦争中";
  return A.relations?.[B.id] != null ? (A.relations[B.id] >= 20 ? "友好的" : A.relations[B.id] <= -40 ? "険悪" : "") : "";
};

/* ---------- 歯車メニュー ---------- */
export function toggleGear() {
  const g = $("#gearmenu");
  if (g.classList.contains("on")) return g.classList.remove("on");
  g.replaceChildren(
    ...[["settings", "設定"], ["shortcut", "ショートカット一覧"], ["about", "バージョン情報"]].map(([k, ja]) => Row({ title: ja, onclick: () => { g.classList.remove("on"); S.hooks.gear?.(k); } })),
  );
  g.classList.add("on");
}
