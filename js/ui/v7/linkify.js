/* 記事どうしのリンク: 本文中の名前を押すと、その記事の折りたたみを開いて移動する */
export function linkArticles(root) {
  const map = new Map();
  for (const d of root.querySelectorAll("details details")) {
    const t = d.querySelector("summary")?.textContent ?? "";
    const key = t.replace(/^\d+代 (戦の|長治の|泰平の|幼主|短命の)?/, "").replace(/（.*$/, "").trim();
    if (key.length >= 2 && !map.has(key)) map.set(key, d);
  }
  if (!map.size) return root;
  const re = new RegExp([...map.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  for (const el of root.querySelectorAll("details details p, details details div")) {
    for (const node of [...el.childNodes].filter((n) => n.nodeType === 3)) {
      const text = node.textContent, parts = []; let last = 0;
      for (const m of text.matchAll(re)) {
        const d = map.get(m[0]); if (d.contains(el)) continue;
        const a = document.createElement("a"); a.href = "#"; a.textContent = m[0];
        a.addEventListener("click", (ev) => { ev.preventDefault(); for (let p = d; p && p !== root; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true; d.scrollIntoView({ block: "center" }); });
        parts.push(text.slice(last, m.index), a); last = m.index + m[0].length;
      }
      if (parts.length) node.replaceWith(...parts, text.slice(last));
    }
  }
  return root;
}
