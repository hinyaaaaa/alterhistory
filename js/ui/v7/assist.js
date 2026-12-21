// v7.12: 担当国の補助。同じ種類の決断が続くとき、前回までと同じ選択をシステムが繰り返す（選挙の方策など、何度も同じ答えを求められるもの）。
//   ・同じ種類の決断（局面は「同じ出来事の同じ段階」）で、同じ選択を続けて N 回したときだけ働く。選択肢が前回と同じ文でなければ働かない。
//   ・戦争の宣告・講和・反乱・継承・会戦・指揮官の補充は、取り返しがつかないので対象にしない。
//   ・設定はこの端末に保存する（localStorage）。働いたときは、何を選んだか通知で知らせる。
import { h } from "../v6/common.js";
import { S, act } from "../v6/store.js";
import { notify } from "../v6/notify.js";
import { repeatKeyOf, REPEATABLE } from "../../core/wcde/decisions.js";

const KEY = "ah.assist";
export const KIND_JA = { situation: "局面（選挙の方策・政局の対応など）", omen: "不穏の前兆", treaty_offer: "条約の申し出", ally_call: "同盟国の参戦要請", peace_offer: "講和の申し出" };
const DEFAULT = { on: true, after: 2, kinds: { situation: true, omen: true, treaty_offer: false, ally_call: false, peace_offer: false } };
export function assistConf() {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (v) return { ...DEFAULT, ...v, kinds: { ...DEFAULT.kinds, ...(v.kinds ?? {}) } }; } catch { /* 既定 */ }
  return structuredClone(DEFAULT);
}
const save = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* 保存できなくても動く */ } };

/** 先頭の決断に、補助が答えられるなら答える。答えたら true */
export function tryAssist(civ, d) {
  const c = assistConf(); if (!c.on || !c.kinds[d.kind] || !REPEATABLE.has(d.kind) || S.assistBusy) return false;
  const mem = civ.wcde?.decisions?.memory?.[repeatKeyOf(d)]; if (!mem || mem.n < c.after) return false;
  const o = d.options.find((x) => x.id === mem.id && x.ja === mem.ja && !x.disabled); if (!o) return false;
  S.assistBusy = true;
  try { const r = act({ type: "decision.resolve", decisionId: d.id, option: o.id, auto: true }); if (!r.ok) return false; notify("ok", `補助: 「${o.ja}」を選びました（前回までと同じ）`); }
  finally { S.assistBusy = false; }
  return true;
}

/** 設定画面の欄 */
export function assistBox() {
  const c = assistConf(), box = h("div", { class: "v-card", style: "margin-top:16px" });
  const redraw = () => { const n = assistBox(); box.replaceWith(n); };
  const chk = (label, on, fn) => h("label", { style: "display:flex;gap:8px;align-items:center;padding:6px 0" }, h("input", { type: "checkbox", ...(on ? { checked: "" } : {}), onchange: (e) => { fn(e.target.checked); save(c); redraw(); } }), label);
  box.append(
    h("h3", { style: "margin:0 0 6px" }, "担当国の補助"),
    h("p", { class: "v-mut", style: "margin:0 0 8px" }, "同じ種類の決断で、同じ選択を続けたとき、システムがその選択を繰り返します。取り返しのつかない決断（宣戦・反乱・継承・会戦など）は対象外です。"),
    chk("決断の補助を使う", c.on, (v) => (c.on = v)),
  );
  if (c.on) {
    box.append(h("div", { style: "display:flex;gap:8px;align-items:center;padding:6px 0" }, "同じ選択を", h("select", { class: "v-in", onchange: (e) => { c.after = +e.target.value; save(c); } }, ...[1, 2, 3, 5].map((n) => h("option", { value: n, ...(n === c.after ? { selected: "" } : {}) }, `${n} 回`))), "続けたら、次から繰り返す"));
    for (const k of Object.keys(KIND_JA)) box.append(chk(KIND_JA[k], !!c.kinds[k], (v) => (c.kinds[k] = v)));
  }
  return box;
}
