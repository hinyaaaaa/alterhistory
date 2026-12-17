// ビルド（v5.3.1）。従来の esbuild コマンド 3 本と同じ出力に、ビルド識別子と dist/build-info.json を足したもの。
//   - ビルド識別子 = js/ 以下のソース（js/generated を除く）の内容から決めるハッシュ。アプリ内（版表示・alterhistory.build）に埋め込む。
//   - dist/build-info.json = 版・ビルド識別子・各配信ファイルの SHA-256。公開された dist/app.js が、このソースから作られたものかを、
//     ファイル名やサイズではなく内容の一致で確かめるための記録（tests/build-integrity.test.mjs が、ソースから作り直した結果と照合する）。
//   使い方: node scripts/build.mjs [--check]   （--check は dist を書き換えず、作り直した結果が dist と一致するかだけを確かめる）
import { build, transform } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const rel = (...p) => path.join(root, ...p);

function listJs(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) { if (name !== "generated") listJs(full, out); }
    else if (name.endsWith(".js")) out.push(full);
  }
  return out;
}

/** js/ のソースだけから決まるビルド識別子（先頭 12 桁） */
export function sourceHash() {
  const h = createHash("sha256");
  for (const f of listJs(rel("js"))) { h.update(path.relative(root, f).split(path.sep).join("/")); h.update("\0"); h.update(readFileSync(f)); h.update("\0"); }
  return h.digest("hex");
}

const common = { bundle: true, format: "iife", target: "es2020", logLevel: "silent", minify: true, legalComments: "none" }; // v7.3.0: 配布物は最小化（軽量化）。名前は消さない設定なので、window.__v6 などの入口はそのまま

/** 3 本をビルドして { ファイル名: 内容 } を返す（write=true のときだけ書き出す） */
export async function buildAll({ write = true } = {}) {
  const outs = {};
  const run = async (entry, outfile, extra = {}) => {
    const r = await build({ ...common, entryPoints: [rel(entry)], outfile: rel(outfile), write: false, ...extra });
    const file = r.outputFiles[0];
    outs[outfile] = Buffer.from(file.contents);
    if (write) { mkdirSync(path.dirname(rel(outfile)), { recursive: true }); writeFileSync(rel(outfile), file.contents); }
  };
  const src = sourceHash(), buildId = src.slice(0, 12);
  await run("js/ui/v6/main.js", "dist/v6.js", { define: { __BUILD_ID__: JSON.stringify(buildId) } }); // 画面（index.html が読む）。世界の生成から、地図・ハブ・ニュースと時間まで
  // v7.9.1 軽量化: 11 本の CSS を 1 本・最小化にまとめる（読み込みの往復を 11→1）。順序は変えない。url() は ../assets/ を指すので dist/ に置いても同じ
  { const order = ["tokens", "base", "widgets", "views", "layout", "nation", "fonts", "v7-tokens", "v7-components", "v7-shell", "v7-legacy"], css = order.map((n) => readFileSync(rel(`css/${n}.css`), "utf8")).join("\n"), r = await transform(css, { loader: "css", minify: true, legalComments: "none" }); outs["dist/app.css"] = Buffer.from(r.code); if (write) { mkdirSync(rel("dist"), { recursive: true }); writeFileSync(rel("dist/app.css"), r.code); } }
  await run("js/tools/worldgen-preview.js", "dist/worldgen-preview.js");
  await run("js/workers/history-worker.js", "dist/history-worker.js"); // v6.20.0: 履歴の圧縮・展開を画面の外で行う Worker
  const pkg = JSON.parse(readFileSync(rel("package.json"), "utf8"));
  const info = { version: pkg.version, buildId, sourceSha256: src, files: { "app.css": sha256(outs["dist/app.css"]), "worldgen-preview.js": sha256(outs["dist/worldgen-preview.js"]), "v6.js": sha256(outs["dist/v6.js"]), "history-worker.js": sha256(outs["dist/history-worker.js"]) } };
  outs["dist/build-info.json"] = Buffer.from(JSON.stringify(info, null, 2) + "\n");
  if (write) writeFileSync(rel("dist/build-info.json"), outs["dist/build-info.json"]);
  return { outs, info };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const { outs, info } = await buildAll({ write: !check });
  if (check) {
    let bad = 0;
    for (const [f, buf] of Object.entries(outs)) { const cur = readFileSync(rel(f)); const ok = sha256(cur) === sha256(buf); if (!ok) bad++; console.log(`${ok ? "OK  " : "差異"} ${f}`); }
    process.exit(bad ? 1 : 0);
  }
  console.log(`build ${info.version} (${info.buildId}) v6.js sha256=${info.files["v6.js"].slice(0, 16)}…`);
}
