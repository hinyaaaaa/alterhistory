// v7.5.0 全面画面（役職・任命）: 国政の各役職（元首を除く）と軍の席に、人物を任命・解任する。官制（役職の構成）の組み替えも同じ画面で行う（依頼 13・14）。
//   世界を変えるのは post.appoint / post.dismiss / state.setOffices だけ。開いている画面は S.screen = { key: "posts", id } が持つ。
import { H3, Btn, Row, Mut, Tabs, h, pct } from "./ui.js";
import { S, act, controlled } from "../v6/store.js";
import { civ, legacy } from "./panels-common.js";
import { officesBox } from "../v6/views-a.js";
import { postsOf, postMult, POST_TRAITS } from "../../core/wcde/posts.js";
import { OFFICE_DOMAIN_JA } from "../../core/wcde/regimes.js";
import { TRAITS as MIL_TRAITS } from "../../core/wcde/corps.js";

const P = () => (S.pst ??= { tab: "appoint", sel: null });
const SVC = { land: "陸軍", sea: "海軍", air: "空軍", space: "宇宙軍" };
const traitJa = (k) => POST_TRAITS[k]?.ja ?? MIL_TRAITS[k]?.ja ?? k;
const sgn = (m) => `${m >= 1 ? "+" : "−"}${Math.abs(Math.round((m - 1) * 100))}%`;
export const openPosts = (stateId) => { S.pst = { tab: "appoint", sel: null }; S.screen = { key: "posts", id: stateId }; S.hooks.panel(); };
export function postsSpec(sc) {
  const st = civ().states[sc.id]; if (!st?.alive) return null;
  return { key: "posts", title: `${st.name} の役職と任命`, build: () => body(sc, st), footer: () => [Btn("閉じる", () => { S.screen = null; S.pst = null; S.hooks.panel(); }, "g", { id: "posts-close" })], onClose: () => { S.screen = null; S.pst = null; } };
}
function body(sc, st) {
  const mine = controlled() === st.id, p = P(), re = () => S.hooks.panel();
  const tabs = Tabs([["appoint", "任命"], ["offices", "官制（役職の構成）"]], p.tab, (k) => { p.tab = k; re(); });
  if (p.tab === "offices") return h("div", {}, tabs, legacy(h("div", {}, officesBox(st, mine))));
  const seats = postsOf(civ(), st.id), sel = seats.find((x) => x.post === p.sel) ?? seats[0] ?? null;
  const left = h("div", { class: "v-pl" }, Mut(mine ? "席を選ぶと、右に候補が出ます。任命・解任は、派閥の支持に響きます（任命 +、解任 −）。元首は対象外です。" : "担当国でないので、見るだけです。"));
  const groups = [["国政", seats.filter((x) => x.kind === "office")], ["軍", seats.filter((x) => x.kind !== "office")]];
  for (const [gja, list] of groups) {
    if (!list.length) continue; left.append(H3(gja, `${list.length} 席`));
    let last = null;
    for (const x of list) {
      if (x.kind === "office" && x.domain !== last) { last = x.domain; left.append(h("div", { class: "v-mut", style: "margin:8px 0 2px;font-size:12px" }, OFFICE_DOMAIN_JA[x.domain] ?? x.domain)); }
      const hd = x.holder, sub = hd.name ? `${hd.name}（${hd.age ?? "?"}歳）` : "空席";
      left.append(Row({ title: x.label, sub, small: hd.skill != null ? `能力 ${Math.round(hd.skill * 100)}・効果 ${x.kind === "office" ? sgn(hd.mult) : "軍団に反映"}` : "", on: sel?.post === x.post, onclick: () => { p.sel = x.post; re(); }, id: `post-${x.post}`, tag: hd.traits.length ? { t: hd.traits.map(traitJa).slice(0, 2).join("・") } : null }));
    }
  }
  const right = h("div", { class: "v-pr" });
  if (!sel) right.append(Mut("席がありません。官制のタブで役職を置いてください。"));
  else {
    const hd = sel.holder; right.append(H3(sel.label, OFFICE_DOMAIN_JA[sel.domain] ?? "軍"));
    right.append(h("div", { class: "v-card" }, h("b", {}, hd.name ?? "空席"), hd.name ? h("div", { class: "v-mut" }, `${hd.age ?? "?"}歳・能力 ${Math.round((hd.skill ?? 0) * 100)}・${hd.traits.map(traitJa).join("・") || "特性なし"}${sel.kind === "office" ? `・効果 ${sgn(hd.mult)}` : ""}`) : null));
    if (mine && hd.name && sel.kind !== "corps") right.append(Btn("解任する", () => act({ type: "post.dismiss", stateId: st.id, post: sel.post }), "d", { id: "post-dismiss" }));
    right.append(H3("候補", sel.kind === "office" ? "待機している人物" : "軍の候補"));
    const cands = candidates(st, sel);
    if (!cands.length) right.append(Mut("候補はまだいません（年に一度、補充されます）。"));
    for (const c of cands) right.append(Row({ title: c.name, sub: `${c.age}歳・能力 ${Math.round(c.skill * 100)}${c.traits.length ? "・" + c.traits.map(traitJa).join("・") : ""}`, small: sel.kind === "office" ? `効果 ${sgn(postMult(sel.domain, { sk: c.skill, tr: c.traits }))}` : "", id: `cand-${c.id}`, lead: mine ? Btn("任命", () => act({ type: "post.appoint", stateId: st.id, post: sel.post, figureId: c.id }), "p", { size: "s", id: `appoint-${c.id}` }) : null }));
  }
  return h("div", {}, tabs, h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px;margin-top:10px" }, left, right));
}
/** 席の候補: 国政は待機中の人物（分野の能力が高い順）。軍は、同じ軍の候補（軍団の候補の列） */
function candidates(st, sel) {
  const c = civ(), mi = c.monthIndex;
  if (sel.kind === "office") return (st.talent ?? []).map((id) => c.figures[id]).filter((f) => f && f.diedAt == null && f.skill?.[sel.domain] != null).map((f) => ({ id: f.id, name: f.name, skill: f.skill[sel.domain], traits: f.traits ?? [], age: Math.floor((mi - f.bornAt) / 12) })).sort((a, b) => b.skill - a.skill).slice(0, 12);
  return (st.corps?.pool ?? []).filter((q) => (q.service ?? "land") === (sel.service ?? "land")).map((q) => ({ id: q.id, name: q.name, skill: q.skill ?? 0.5, traits: q.traits ?? [], age: Math.floor((q.age ?? 40) + (mi - (q.since ?? mi)) / 12) })).sort((a, b) => b.skill - a.skill).slice(0, 12);
}
void pct; void SVC;
