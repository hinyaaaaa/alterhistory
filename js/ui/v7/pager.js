// v7.19.1: 国家ページを 1 画面 1 主題に分ける（WAI-ARIA のタブ）。開いている頁は描き直しても、国を移っても保つ
import { h } from "../v6/common.js";
let current = "概要";
export function pager(pages) {
  const merged = new Map();
  for (const [t, nodes] of pages) merged.set(t, [...(merged.get(t) ?? []), ...nodes.filter(Boolean)]);
  const list = [...merged].filter(([, nodes]) => nodes.length);
  const tabs = [], panels = [];
  const foot = h("div", { class: "v-pgfoot" });
  const show = (i, user) => {
    current = list[i][0];
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; panels[k].hidden = k !== i; });
    const step = (k, label) => (list[k] ? h("button", { type: "button", onclick: () => show(k, true) }, `${label}：${list[k][0]}`) : h("span", {}));
    foot.replaceChildren(step(i - 1, "前の頁"), step(i + 1, "次の頁"));
    if (user) { root.scrollIntoView({ block: "start" }); tabs[i].focus({ preventScroll: true }); }
  };
  list.forEach(([title, nodes], i) => {
    tabs.push(h("button", { type: "button", role: "tab", id: `pg-t${i}`, "aria-controls": `pg-p${i}`, onclick: () => show(i, true),
      onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); show((i + d + list.length) % list.length, true); } } }, title));
    panels.push(h("div", { role: "tabpanel", id: `pg-p${i}`, "aria-labelledby": `pg-t${i}` }, ...nodes.filter(Boolean)));
  });
  const root = h("div", { class: "v-pages" }, h("div", { class: "v-toc", role: "tablist" }, ...tabs), ...panels, foot);
  show(Math.max(0, list.findIndex(([t]) => t === current)), false);
  return root;
}
