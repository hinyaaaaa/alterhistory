// v7.12: 統計。国力を 1 つの数にまとめず、軍事力・経済力・安定度・領土・人口の 5 つの指標から 1 つを選んで順位で見る。
//   担当国のときは、上位 10 国に自国を必ず足し（圏外でも本当の順位で）、自国の推移（直近の月ごとの増減）を先頭に出す。
//   文化・言語・宗教の構成は、別の入口（統計のタブ）にある。
import { h, n0, colorOf } from "../v6/common.js";
import { S, aliveStates, controlled } from "../v6/store.js";
import { strength } from "../../core/civ/diplomacy.js";
import { effective } from "../../core/wcde/domains/effective.js";
import { sample, prevOf } from "./series.js";
import { Chips } from "./ui.js";

const METRICS = [
  ["power", "軍事力", "兵力 × 軍事能力 × 防御", (c, s) => strength(c, s), n0],
  ["econ", "経済力", "産業力", (c, s) => effective(c, s, "industry") ?? 0, n0],
  ["stab", "安定度", "国内の落ち着き（0〜100）", (c, s) => Math.round((s.stability ?? 0) * 100), (v) => `${v}`],
  ["area", "領土", "面積（km²）", null, (v) => `${n0(Math.round(v))} km²`],
  ["pop", "人口", "国民の数", (c, s) => s.pop, (v) => (v >= 10000 ? `${n0(Math.round(v / 10000))}万` : n0(v))],
];
const arrow = (d) => (d > 0 ? "▲" : d < 0 ? "▼" : "－");

export function pStatsV7() {
  const c = S.w.civ, A = aliveStates(), mine = controlled(), cur = (S.statKey ??= "power"), M = METRICS.find((m) => m[0] === cur) ?? METRICS[0], box = h("div", { class: "v-stats" });
  // 自国の推移
  const me = mine ? c.states[mine] : null;
  if (me) {
    const a = sample(c, me), now = a.at(-1), pv = prevOf(a);
    const cell = (label, v, fmt, key) => { const d = pv ? now[key] - pv[key] : 0; return h("div", { class: "v-trend" }, h("small", {}, label), h("b", {}, fmt(v)), h("em", { class: d > 0 ? "up" : d < 0 ? "dn" : "" }, pv ? `${arrow(d)} ${fmt(Math.abs(d))}` : "—")); };
    box.append(h("h3", { class: "v-h3" }, "自国の推移", h("small", {}, "前の月との差")), h("div", { class: "v-trends" }, cell("人口", now.pop, (v) => `${n0(Math.round(v / 10000))}万`, "pop"), cell("国庫", now.treasury, n0, "treasury"), cell("安定度", now.stability * 100, (v) => `${Math.round(v)}`, "stability"), cell("軍事力", now.power, n0, "power")));
  }
  // 指標の選択
  box.append(h("h3", { class: "v-h3" }, "国の比べ方"), Chips(METRICS.map(([k, ja]) => [k, ja]), M[0], (k) => { S.statKey = k; S.hooks.panel(); }), h("small", { class: "v-mut" }, M[2]));
  // 順位
  const area = new Map();
  if (M[0] === "area") for (const g of Object.values(c.groups)) if (g.stateId) { let k = 0; for (const ce of g.cells?.length ? g.cells : [g.cell]) k += S.w.world.cell.areaKm2[ce] ?? 0; area.set(g.stateId, (area.get(g.stateId) ?? 0) + k); }
  const val = (s) => (M[0] === "area" ? area.get(s.id) ?? 0 : M[3](c, s));
  const rows = A.map((s) => ({ s, v: val(s) })).sort((p, q) => q.v - p.v), mx = Math.max(1e-9, rows[0]?.v ?? 0), top = rows.slice(0, 10), list = h("div", { class: "hbars" });
  const row = (x, rank) => h("div", { class: "hb pick" + (x.s.id === mine ? " mine" : ""), onclick: () => S.hooks.select(x.s.id), onmouseenter: () => { if (S.map) { S.map.hl = { type: "states", id: x.s.id }; S.map.draw(); } }, onmouseleave: () => { if (S.map) { S.map.hl = null; S.map.draw(); } } }, h("small", { class: "rk" }, rank), h("span", { class: "nm" }, x.s.name), h("span", { class: "tr" }, h("i", { style: `width:${Math.max(2, (x.v / mx) * 100)}%;background:${colorOf(x.s.id)}` })), h("small", { class: "vl" }, M[4](x.v)));
  top.forEach((x, i) => list.append(row(x, i + 1)));
  const at = rows.findIndex((x) => x.s.id === mine);
  if (at >= 10) { list.append(h("div", { class: "v-gap" }, "…")); list.append(row(rows[at], at + 1)); }
  box.append(list);
  if (me && at >= 0) box.append(h("small", { class: "v-mut" }, `自国は ${A.length} か国中 ${at + 1} 位`));
  return box;
}
