// v7.3.0: docs/CHANGELOG.md から、アプリ内の「版の情報」用の軽いデータ（js/changelog-data.js）を作る。
//   各版: 版番号・名前・要約（最初の段落の先頭）・要点（箇条書きの見出し部分を 8 件まで）。
//   使い方: node scripts/gen-changelog.mjs [--check]（--check は書き換えず、js/changelog-data.js が最新かだけを確かめる）
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clip = (s, n) => { const t = s.replace(/（`[^`）]*`）[:：]?\s*/g, "").replace(/`/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
export function parseChangelog(md) {
  const out = []; let cur = null, sum = null;
  for (const line of md.split("\n")) {
    const h = /^## v(\d+\.\d+\.\d+)\s*(.*)$/.exec(line);
    if (h) { cur = { v: h[1], name: clip(h[2], 40), sum: "", items: [] }; out.push(cur); sum = true; continue; }
    if (!cur) continue;
    if (/^### /.test(line)) continue;
    const b = /^\s*[-*]\s+(.*)$/.exec(line);
    if (b) { sum = false; if (cur.items.length < 8) { const head = /^\*\*([^*]+)\*\*[:：]?\s*(.*)$/.exec(b[1]); cur.items.push(clip(head ? `${head[1]}${head[2] ? "：" + head[2] : ""}` : b[1], 70)); } continue; }
    if (sum && line.trim() && !cur.sum) cur.sum = clip(line, 150);
  }
  return out;
}
export const render = (list) => `// 自動生成（scripts/gen-changelog.mjs）。docs/CHANGELOG.md から作る。手で直さない。\nexport const CHANGELOG = ${JSON.stringify(list)};\n`;
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = render(parseChangelog(readFileSync(path.join(root, "docs/CHANGELOG.md"), "utf8"))), file = path.join(root, "js/changelog-data.js");
  if (process.argv.includes("--check")) { const cur = readFileSync(file, "utf8"); console.log(cur === out ? "OK   js/changelog-data.js" : "差異 js/changelog-data.js"); process.exit(cur === out ? 0 : 1); }
  writeFileSync(file, out); console.log(`changelog: ${out.length} bytes`);
}
