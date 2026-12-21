// v7.5 A (E-5): 出来事の連鎖を「前兆 → 経過 → 山場 → 結果」として辿る表示と、出来事の一覧（国家運営／その他に分ける）。読むだけ。世界は変えない。
import { h } from "../v6/common.js";
import { S } from "../v6/store.js";
import { chainOf, chainSummary, STAGE_JA } from "../../core/wcde/event-chain.js";
import { eventScope } from "../../core/wcde/events.js";
import { iterRecords } from "../../core/civ/archive.js";
import { formatWorldDate } from "../../core/wcde/world.js";

const yr = (r) => (r?.date ? `${r.date.year}年` : "—");
/** 連鎖の 1 行。局面の段階は、年と見出しの下に、その場面の本文（何が起きたか）を添える */
const memberRow = (m, eventId) => h("div", { class: m.eventId === eventId ? "v-cur" : "", title: m.title }, `${yr(m)}　${m.title}`, m.facts?.text ? h("div", { class: "v-mut v-story", style: "font-size:12px;margin:2px 0 6px 1.2em;line-height:1.7" }, m.facts.text) : null);
const STAGE_COL = { omen: "var(--ac)", progress: "#b8a06a", climax: "var(--dn)", outcome: "#8fbf9a" };
/** 連鎖の帯。出来事が連鎖に載っていれば、段階ごとに並べる。失われた記録は「記録が失われた」。無ければ null */
/** v7.5.0: 人物ページを開く関数（person-view.js が登録する。循環した読み込みを避ける） */
let opener = null; export const setPersonOpener = (f) => { opener = f; };
export function chainBand(civ, eventId, { onPerson = opener } = {}) {
  let c = null; try { c = chainOf(civ, eventId); } catch { c = null; }
  if (!c || c.members.length < 2) return null; const sm = chainSummary(c);
  return h("div", { class: "v-chain" }, h("div", { class: "v-mut", style: "font-size:11px" }, `連鎖 ${sm.count} 件・${sm.from ?? "—"}〜${sm.to ?? "—"}年`),
    ...["omen", "progress", "climax", "outcome"].map((s) => c.stages[s].length ? h("div", { class: "v-cs", style: `border-left:3px solid ${STAGE_COL[s]};padding:2px 8px;margin:3px 0` }, h("b", { style: `color:${STAGE_COL[s]}` }, STAGE_JA[s]), ...c.stages[s].map((m) => memberRow(m, eventId))) : null),
    c.lost ? h("div", { class: "v-mut", style: "font-size:11px" }, "一部の記録が失われた") : null);
}
/** 国の出来事（新しい順）。scope: "affairs"（国家運営）か "ambient"（その他）。直近 years 年。各行の下に連鎖の帯が付く（押すと開く） */
export function stateEvents(civ, stateId, scope, { years = 30, limit = 40 } = {}) {
  const t1 = civ.monthIndex, t0 = Math.max(0, t1 - years * 12), out = [];
  for (const r of iterRecords(civ, { from: t0, to: t1 })) if ((r.participants ?? []).some((p) => p.entityId === stateId) && eventScope(r) === scope) out.push(r);
  return out.slice(-limit).reverse();
}
export function eventList(civ, rows, empty = "出来事はありません") {
  if (!rows.length) return h("p", { class: "v-mut" }, empty);
  return h("div", { class: "v-evl" }, ...rows.map((r) => { const box = h("div", { class: "v-evb" }); let open = false;
    return h("div", { class: "v-evr" }, h("div", { class: "v-evh", role: "button", tabindex: "0", title: "押すと連鎖が開く", onclick: () => { open = !open; box.replaceChildren(); if (open) { const b = chainBand(civ, r.eventId); box.append(b ?? h("p", { class: "v-mut", style: "font-size:11px" }, "連鎖は記録されていません")); } } }, h("span", { class: "v-mut" }, yr(r)), "　", r.title), box); }));
}
export const dateOf = (mi) => formatWorldDate(S.w, mi);
