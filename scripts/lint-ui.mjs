// UI 規則の自動検査（docs/UI_RULES.md の機械で拾える部分）。
//   npm run lint:ui                 … 基準値（scripts/lint-ui.baseline.json）より増えたら失敗
//   npm run lint:ui -- --update     … 基準値を書き直す（減らしたときだけ使う）
//   npm run lint:ui -- --report     … ファイルごとの内訳を出す
// 方針: 既存の違反は基準値として許し、「増やさない」を機械で守る。直すたびに基準値を下げる。新しいファイルの基準値は 0。
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const BASE = path.join(root, "scripts/lint-ui.baseline.json");
const args = process.argv.slice(2);
const walk = (d, ext, out = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!["node_modules", ".git", "dist"].includes(e.name)) walk(p, ext, out); } else if (ext.some((x) => e.name.endsWith(x))) out.push(p); } return out; };
const css = walk(path.join(root, "css"), [".css"]).filter((f) => !/tokens\.css$/.test(f));
const js = walk(path.join(root, "js/ui"), [".js"]);
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""); // コメントは数えない
const RULES = {
  // 色は tokens.css / v7-tokens.css の変数から使う（直書きしない）
  hexColor: { ext: "both", re: /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g, why: "色の直書き（トークンの var(--…) を使う）" },
  // 角は 2 か所だけ切る。丸角にしない（円形の点・人物の顔は 50% のみ許す）
  roundCorner: { ext: "both", re: /border-radius:\s*(?!0\b|50%|0px)[0-9.]+(px|em|rem|%)/g, why: "角丸（角を 2 か所切る形にする）" },
  // 11px 未満の文字
  tinyFont: { ext: "both", re: /font-size:\s*(?:[0-9]|10)(?:\.[0-9]+)?px/g, why: "11px 未満の文字" },
  // 英語の見出し（大文字 5 字以上の語を文字列で出す）
  englishCaps: { ext: "js", re: /["'`][A-Z]{5,}(?: [A-Z]{3,})*["'`]/g, why: "英語の大文字見出し" },
  // 内部の命令名・変数名を画面に出す
  rawCommand: { ext: "js", re: /(?:notify|toast)\([^)]*\$\{[a-z]\.type\}/g, why: "内部の命令名を通知に出している" },
  // 入力欄に名前（ラベル）がない（placeholder だけ）
  unlabeledInput: { ext: "js", re: /h\("input",\s*\{(?![^}]*aria-label)(?![^}]*\bid: "[^"]*"[^}]*\blabel)[^}]*placeholder:/g, why: "ラベルのない入力欄（aria-label か見出しを付ける）" },
  // v7.8.0: 「AIっぽさ」の目印（docs/UI_RULES.md §0）
  glow: { ext: "css", re: /(?:box|text)-shadow:(?![^;}]*inset)[^;}]*?(?<![-\d.])(?<!0\s)0(?:px)?\s+0(?:px)?\s+[1-9]\d*px(?!\s+-?\d)/g, why: "光る影（ぼかしだけの影。奥行きは位置をずらした影で）" },
  trackedLabel: { ext: "css", re: /letter-spacing:\s*0?\.(?:0[4-9]|[1-9])\d*em|text-transform:\s*uppercase/g, why: "字間を広げた・大文字の小さい見出し" },
  pictograph: { ext: "js", re: /[\u{1F300}-\u{1FAFF}\u2705\u274C\u2B50\u2694\u2693\u2708\u2726\u270E]/gu, why: "絵文字・絵記号（アイコンか文字にする）" },
  hiddenEnglish: { ext: "js", re: /\blb\([^()\n]*,\s*"[A-Z]{4,}/g, why: "英語の小見出しを渡している" },
  oddSpacing: { ext: "css", re: /(?:padding|margin|gap)[a-z-]*:[^;{}]*?(?<![\d.])(?:9|11|13|17|22|27)px/g, why: "尺度（4・8・12・16・24）に無い余白" },
};
const count = {};
const scan = (file, kind) => { const rel = path.relative(root, file).replaceAll("\\", "/"); const s = strip(fs.readFileSync(file, "utf8")); for (const [k, r] of Object.entries(RULES)) { if (r.ext !== "both" && r.ext !== kind) continue; const n = (s.match(r.re) ?? []).length; if (n) (count[k] ??= {})[rel] = n; } };
css.forEach((f) => scan(f, "css")); js.forEach((f) => scan(f, "js"));
if (args.includes("--update")) { fs.writeFileSync(BASE, JSON.stringify(count, null, 1) + "\n"); console.log("基準値を更新:", Object.fromEntries(Object.entries(count).map(([k, v]) => [k, Object.values(v).reduce((a, b) => a + b, 0)]))); process.exit(0); }
const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, "utf8")) : {};
let bad = 0;
const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
console.log("UI 規則の検査（基準値との比較）");
for (const [k, r] of Object.entries(RULES)) {
  const now = count[k] ?? {}, was = base[k] ?? {};
  const worse = Object.entries(now).filter(([f, n]) => n > (was[f] ?? 0));
  console.log(`  ${worse.length ? "NG" : "OK"}  ${k.padEnd(15)} 現在 ${String(sum(now)).padStart(4)}／基準 ${String(sum(was)).padStart(4)}  ${r.why}`);
  for (const [f, n] of worse) { bad++; console.log(`        増えた: ${f}（${was[f] ?? 0} → ${n}）`); }
  if (args.includes("--report")) for (const [f, n] of Object.entries(now).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`        ${String(n).padStart(4)}  ${f}`);
}
if (bad) { console.log(`\n失敗: 規則違反が基準値より増えています（${bad} 件）。直すか、理由があるときは docs/UI_RULES.md に書いてから --update`); process.exit(1); }
console.log("\n合格（増えていません）");
