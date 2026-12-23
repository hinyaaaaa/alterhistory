/* 事典: 台帳の全項目を検索し、記事を読む。記事の中の名前を押すと、その記事へ移る */
import { buildLedger } from "../../core/civ/ledger.js";
import { buildArticle } from "../../core/civ/article.js";

export function encyclopediaEl(civ, startId, yr, h, world = null) {
  const body = h("div", {}), hits = h("div", {}), history = [];
  let ledger = null;
  const link = (id) => { const a = h("a", { href: "#" }, ledger.get(id)?.name ?? "?"); a.addEventListener("click", (ev) => { ev.preventDefault(); open(id); }); return a; };
  const open = (id, back = false) => {
    if (!back) history.push(id);
    const prev = h("button", {}, "前の記事へ"); prev.addEventListener("click", () => { history.pop(); open(history.at(-1), true); });
    body.replaceChildren(h("h4", {}, ledger.get(id)?.name ?? ""), history.length > 1 ? prev : "",
      ...buildArticle(civ, ledger, id, yr, world).map((s) => h("div", {}, h("div", { class: "v-mut" }, s.title), ...s.lines.map((l) => h("p", {}, ...l.map((part) => (part.ref ? link(part.ref) : part)))))));
  };
  const jump = (label, fn) => { const b = h("button", {}, label); b.addEventListener("click", fn); return b; };
  const marks = new Set(), list = (items) => hits.replaceChildren(...(items.length ? items.map((x) => h("div", {}, `${x.kind}: `, link(x.id))) : [h("p", {}, "該当なし")]));
  const thread = () => { // 関連の糸: 直前に読んだ二つの記事をつなぐ道筋
    const [a, b] = [history.at(-2), history.at(-1)]; if (!a || !b) return list([]);
    const from = new Map([[a, null]]), q = [a];
    while (q.length && !from.has(b)) { const i = q.shift(); for (const j of ledger.get(i).links) if (!from.has(j)) { from.set(j, i); q.push(j); } }
    const path = []; for (let i = from.has(b) ? b : null; i; i = from.get(i)) path.unshift(ledger.get(i)); list(path);
  };
  const tools = h("div", {},
    jump("気まぐれに開く", () => { const top = [...ledger.values()].sort((a, b) => b.events.length - a.events.length).slice(0, 100); open(top[Math.floor(Math.random() * top.length)].id); }),
    jump("未解決の一覧", () => list([...ledger.values()].filter((x) => x.raw?.lost != null || x.raw?.disputed))),
    jump("関連の糸", thread),
    jump("栞をはさむ", () => history.length && marks.add(history.at(-1))),
    jump("栞と足跡", () => list([...new Set([...marks, ...history.slice(-10)])].map((i) => ledger.get(i)))));
  const search = h("input", { type: "search", placeholder: "国・人・家・町・戦争などを検索", "aria-label": "事典を検索", style: "width:100%" });
  search.addEventListener("input", () => { const q = search.value.trim(); hits.replaceChildren(...(q ? [...ledger.values()].filter((x) => x.name.includes(q)).slice(0, 20).map((x) => h("div", {}, `${x.kind}: `, link(x.id))) : [])); });
  const root = h("details", {}, h("summary", {}, "事典"), search, tools, hits, body);
  root.addEventListener("toggle", () => { if (root.open && !ledger) { ledger = buildLedger(civ); open(startId); } });
  return root;
}
