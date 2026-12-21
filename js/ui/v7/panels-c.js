// v7 左パネル（創造主のモード）: コマンド・統計・国家一覧・年表・戦争履歴・外交俯瞰。「内政」は置かない。国は担当国を先頭にせず、すべて同じ扱いで並べる。
import { H2, H3, Btn, Card, Row, Tabs, Mut, Table, h, n0, pct } from "./ui.js";
import { S, run, creator, stateName, aliveStates } from "../v6/store.js";
import { colorOf, polityJa } from "../v6/common.js";
import { civ, legacy } from "./panels-common.js";
import { relationList, pChron, pWarsHist } from "./panels-p.js";
import { totalPower } from "../../core/wcde/power.js";
import { effective } from "../../core/wcde/domains/effective.js";
import { regimeJa } from "../../core/wcde/regimes.js";
import { pWar } from "../v6/war.js";
import { pDiplo } from "../v6/diplo.js";
import { pStatsV7 } from "./stats-view.js";
import { pEntity, catastropheBox } from "../v6/views-b.js";
import { creatorBox, uprisingBox } from "../v6/views-a.js";
import { allianceBlocs, blocName } from "../v6/alliance.js";
import { openWizard } from "../v6/wizard.js";
import { openInfoEdit } from "./screens.js";
import { notify } from "../v6/notify.js";
import { clearHl } from "../v6/views-a.js";

/** 世界の概況 */
export function pWorldC() {
  const c = civ(), box = h("div", {}, H2("02", "統計")), al = aliveStates(), pop = al.reduce((a, s) => a + s.pop, 0) || 1;
  const wars = Object.values(c.wars).filter((x) => x.status === "active");
  void wars; // v7.9: 世界の人口・国数・戦争数は上部バーにあるので、ここでは繰り返さない（以前は上部バー・ここ・統計の 3 か所に同じ数字が出ていた）
  const top = [...al].sort((x, y) => y.pop - x.pop).slice(0, 8), rest = pop - top.reduce((a, s) => a + s.pop, 0);
  box.append(H3("人口の比"), h("div", { style: "display:flex;height:12px;gap:1px;margin-bottom:8px" }, ...top.map((s) => h("i", { style: `flex:${s.pop};background:${colorOf(s.id)}`, title: `${s.name} ${pct(s.pop / pop)}` })), rest > 0 ? h("i", { style: `flex:${rest};background:#445` }) : null));
  for (const s of top.slice(0, 5)) box.append(Row({ color: colorOf(s.id), title: s.name, small: pct(s.pop / pop), onclick: () => S.hooks.select(s.id) }));
  const tab = S.worldTab ?? "stats";
  box.append(H3("統計・文化・言語・宗教"), Tabs([["stats", "統計"], ["culture", "文化"], ["language", "言語"], ["religion", "宗教"]], tab, (k) => { S.worldTab = k; S.hooks.panel(); }), (tab === "stats" ? pStatsV7() : legacy(pEntity(tab))));
  return box;
}

/** 国々: 全国を同じ扱いで並べる表（見出しを押して並べ替え）。担当国を先頭に置かない */
export function pNationsC() {
  const c = civ(), box = h("div", {}, H2("03", "国家一覧")), al = aliveStates();
  const rows = al.map((s) => ({ id: s.id, s, name: s.name, pop: s.pop, treasury: s.treasury, stab: s.stability * 100, power: (() => { try { return totalPower(c, s); } catch { return 0; } })(), leg: s.politics ? effective(c, s, "legitimacy") * 100 : 0, __enter: () => { if (S.map) { S.map.hl = { type: "states", id: s.id }; S.map.draw(); } }, __leave: () => { if (S.map) { S.map.hl = null; S.map.draw(); } } }));
  const sort = (S.natSort ??= { k: "pop", d: -1 });
  const cols = [
    { k: "name", ja: "国", get: (r) => r.name, render: (r) => h("span", {}, h("i", { class: "v-dt", style: `--c:${colorOf(r.id)}` }), r.name) },
    { k: "pop", ja: "人口", get: (r) => r.pop, fmt: (v) => n0(v / 10000) + "万" },
    { k: "treasury", ja: "国庫", get: (r) => r.treasury, fmt: n0 },
    { k: "stab", ja: "安定", get: (r) => r.stab, fmt: (v) => Math.round(v) },
    { k: "power", ja: "軍事力", get: (r) => r.power, fmt: n0 },
    { k: "leg", ja: "正統", get: (r) => r.leg, fmt: (v) => Math.round(v) },
  ];
  box.append(Table(cols, rows, { sort: sort.k, dir: sort.d, onsort: (k) => { S.natSort = { k, d: sort.k === k ? -sort.d : -1 }; S.hooks.panel(); }, onrow: (r) => S.hooks.select(r.id), selected: S.sel }));
  const dead = Object.values(c.states).filter((s) => !s.alive);
  box.append(Mut(`存続 ${al.length}・滅亡 ${dead.length}`), Mut("国をつくる・国の編集は「コマンド」にあります。"));
  if (dead.length) {
    box.append(H3("滅亡した国", `${dead.length}`));
    for (const s of dead.sort((x, y) => (y.dissolvedAt ?? 0) - (x.dissolvedAt ?? 0)).slice(0, 30)) box.append(Row({ color: "#556", title: s.name, small: "滅亡", onclick: () => S.hooks.select(s.id) }));
  }
  return box;
}
export function pOverviewC() {
  // 外交俯瞰: 特定の国の視点を持たず、全体を同じ扱いで見る（陣営・交戦・条約・従属）
  const c = civ(), box = h("div", {}, H2("06", "外交俯瞰")), al = aliveStates();
  const wars = Object.values(c.wars).filter((x) => x.status === "active");
  box.append(H3("交戦中", wars.length ? `${wars.length} 件` : "いまはありません"));
  for (const w of wars.slice(0, 20)) {
    const side = (ids) => ids.filter((i) => c.states[i]).map((i) => c.states[i].name).join("・");
    box.append(Row({ title: w.name ?? `${side(w.sides.a)} 対 ${side(w.sides.d)}`, sub: `${side(w.sides.a)} 対 ${side(w.sides.d)}`, onclick: () => { S.war = w.id; S.hub = "wars"; S.hooks.render(); } }));
  }
  const blocs = allianceBlocs(c);
  box.append(H3("陣営", blocs.length ? `${blocs.length} 陣営` : "同盟のまとまりはありません"));
  for (const b of blocs.slice(0, 12)) {
    const warring = b.members.some((id) => c.states[id].warIds?.some((w) => c.wars[w]?.status === "active"));
    box.append(h("div", { class: "v-card", style: "margin-bottom:8px" }, h("div", { style: "display:flex;align-items:center;gap:8px;margin-bottom:6px" }, h("b", { style: "font:700 14px var(--mi)" }, blocName(c, b)), warring ? h("span", { class: "v-tag v-t-h" }, "交戦中") : null, h("small", { class: "v-mut", style: "margin-left:auto" }, `${b.members.length}か国`)), ...b.members.slice(0, 8).map((id) => Row({ color: colorOf(id), title: c.states[id].name, onclick: () => S.hooks.select(id) }))));
  }
  const tr = Object.values(c.treaties ?? {}).filter((t) => t.status === "active" || t.active);
  box.append(H3("条約", tr.length ? `${tr.length} 件` : "結ばれている条約はありません"));
  const dep = al.filter((s) => s.overlord || s.dependency || s.suzerain);
  if (dep.length) { box.append(H3("従属・朝貢", `${dep.length} 国`)); for (const s of dep.slice(0, 20)) box.append(Row({ color: colorOf(s.id), title: s.name, onclick: () => S.hooks.select(s.id) })); }
  return box;
}
export { pChron as pChronC };
export const pWarsC = () => pWarsHist("05");
/** 介入（創造主の操作盤）。v7.3.0: 縦に長い 1 枚をやめ、「国／世界／災厄」の 3 区画。国の区画は、対象を選ぶと、そこで使う操作だけが並ぶ */
export function pIntervene() {
  const c = civ(), box = h("div", {}, H2("01", "コマンド")), al = aliveStates().sort((x, y) => y.pop - x.pop), tab = S.crTab ?? "state";
  box.append(Tabs([["state", "国"], ["world", "世界"], ["disaster", "災厄"]], tab, (k) => { S.crTab = k; S.hooks.panel(); }));
  if (tab === "state") {
    const pick = h("select", { id: "cr-state", class: "v-in", onchange: (e) => { S.crSel = e.target.value; S.hooks.panel(); } }, ...al.slice(0, 160).map((s) => h("option", { value: s.id, selected: s.id === (S.crSel ?? S.sel) }, s.name)));
    const st = c.states[S.crSel ?? pick.value];
    box.append(H3("新しい国", "好きな場所に興す"), Btn("国をつくる", () => openWizard({ mode: "creator", onDone: (r) => { S.sel = r.stateId; notify("ok", "新しい国が生まれました"); S.hooks.render(); } }), "", { wide: true, id: "cr-found2" }));
    box.append(H3("対象の国"), h("div", { class: "v-fd" }, pick));
    if (st?.alive) {
      box.append(Row({ color: colorOf(st.id), title: st.name, sub: `${regimeJa(st)}・人口 ${n0(st.pop)}・安定 ${Math.round(st.stability * 100)}`, small: st.player ? "担当中" : "" }), h("div", { class: "v-acts", style: "margin-top:6px;margin-bottom:10px" }, Btn("その国を開く", () => S.hooks.select(st.id), "g", { size: "s" }), Btn("国名・政体・元首・国旗", () => openInfoEdit(st.id), "g", { size: "s" }), Btn("担当する", () => { run({ type: "control.take", stateId: st.id }); S.sel = st.id; S.hooks.render(); }, "g", { size: "s", id: "take-pick" })));
      const sub = S.crSub ?? "adjust";
      box.append(Tabs([["adjust", "数値の補正"], ["revolt", "反乱・革命"]], sub, (k) => { S.crSub = k; S.hooks.panel(); }), legacy(h("div", { class: "crtarget" }, sub === "adjust" ? creatorBox(st) : uprisingBox(st))));
    } else box.append(Mut("対象の国がありません。"));
  } else if (tab === "world") {
    box.append(Mut("世界への介入は「災厄」にまとめています。国の作成と編集は「国」にあります。"), H3("災厄・時代・暦"), legacy(catastropheBox()));
  } else box.append(H3("災厄・時代・暦"), legacy(catastropheBox()));
  return box;
}
