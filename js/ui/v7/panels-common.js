// v7 左パネルの共通処理: 旧画面（v6）の部品を v7 の入れ物へ載せるための取り出し、関係の判定、年表の分類。
import { h } from "../v6/common.js";
import { S, controlled } from "../v6/store.js";
import { TREATY, atWarWith } from "../../core/civ/diplomacy.js";
import { newsContext } from "../../core/wcde/clock.js";
import { iterRecords } from "../../core/civ/archive.js";
import { eventScope } from "../../core/wcde/events.js";
import { circleOf, scopeFor, chronCat, CHRON_KINDS } from "../../core/wcde/relevance.js";

/** 旧画面の部品を載せる。先頭の英字見出し（.code）と h2 は v7 の見出しに置き換えるので外す */
export function legacy(el) {
  for (const x of [...el.children]) if (x.classList?.contains("code") || x.tagName === "H2") x.remove();
  el.classList.add("v-legacy");
  return el;
}
export const civ = () => S.w.civ;
export const me = () => (controlled() ? civ().states[controlled()] : null);

/** 2 国の関係: a 同盟／f 友好／n 不可侵／v 従属／h 敵対／- なし。条約と戦争から導く（点数は持たない） */
export function relOf(c, A, B) {
  if (atWarWith(c, A, B)) return { k: "h", ja: "戦争中" };
  let best = null;
  const rank = { a: 5, v: 4, f: 3, n: 2 };
  for (const i of c.activeTreatyIds ?? []) {
    const t = c.treaties[i];
    if (!t?.active || !((t.a === A.id && t.b === B.id) || (t.a === B.id && t.b === A.id))) continue;
    const T = TREATY[t.type];
    let k = "f";
    if (t.type === "alliance" || t.type === "defensive") k = "a";
    else if (T.cat === "dep") k = "v";
    else if (t.type === "nonaggression") k = "n";
    else if (T.cat === "eco" || T.cat === "dyn") k = "f";
    else if (T.cat === "mil") k = "n";
    else if (T.cat === "land") k = "f";
    if (!best || rank[k] > rank[best.k]) best = { k, ja: T.ja };
  }
  if (best) return best;
  if ((A.relations?.[B.id] ?? 0) <= -40) return { k: "h", ja: "険悪" };
  return { k: "-", ja: "" };
}
export const REL_NAME = { a: "同盟", f: "友好", n: "不可侵", h: "敵対", v: "従属", "-": "関係なし" };
export const REL_COL = { a: "#b8a06a", f: "var(--ok)", n: "#8a9ca5", h: "var(--dn)", v: "#c49ad6", "-": "#556" };
export const REL_TAG = { a: "v-t-a", f: "v-t-f", n: "v-t-n", h: "v-t-h", v: "v-t-v" };

/** v7.6: 年表。政体の変化・戦争・外交・国の興亡・内政・世界の出来事を、自国／同盟国／世界の範囲で絞って出す。細かい記録（都市の成長など）は出さない */
export { CHRON_CATS as CAT } from "../../core/wcde/relevance.js";
export const catOf = (ev) => chronCat(ev) ?? "w";
export function chronicle(limit, { cats, scopes, years = 250, all = false } = {}) {
  const c = civ(), meId = controlled(), circle = circleOf(c, meId), cx = newsContext(c), t1 = c.monthIndex, t0 = Math.max(0, t1 - years * 12), rows = [];
  for (const ev of iterRecords(c, { from: t0, to: t1, kinds: CHRON_KINDS })) {
    const cat = chronCat(ev, eventScope); if (!cat || (cats && !cats[cat])) continue;
    let sc = null; try { sc = scopeFor(c, ev, circle, cx); } catch { sc = null; }
    if (!sc) { if (!all) continue; sc = "other"; }
    if (sc !== "other" && scopes && !scopes[sc]) continue;
    rows.push({ ev, cat, scope: sc });
  }
  return rows.slice(-limit).reverse();
}
export { h };
