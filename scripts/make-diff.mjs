// 差分 zip を作る: MANIFEST.sha256（基準）と今の作業ツリーを比べ、変更・追加したファイルだけを diff-out/files/ に集めて zip にする。削除したファイルは DELETED.txt。
// 使い方: node scripts/make-diff.mjs --notes <変更点を書いた .md> [--out alterhistory-diff.zip]
// dist/（ビルドの生成物）と package-lock.json は含めない（統合する側が作り直す）。
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { execFileSync } from "node:child_process";
import { walk, sha } from "./make-manifest.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), arg = (k, d = null) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const notes = arg("--notes"), outZip = path.resolve(root, arg("--out", "alterhistory-diff.zip"));
if (!notes || !existsSync(notes)) { console.error("--notes に、変更点を書いた .md を渡してください（何を・なぜ・どのテストで確かめたか）"); process.exit(1); }
const EXCLUDE = (f) => f.startsWith("dist/") || f === "package-lock.json" || f.startsWith("diff-out/") || f.endsWith(".zip");
const base = new Map(readFileSync(path.join(root, "MANIFEST.sha256"), "utf8").split("\n").filter(Boolean).map((l) => { const i = l.indexOf("  "); return [l.slice(i + 2), l.slice(0, i)]; }));
const now = walk().filter((f) => !EXCLUDE(f)), nowSet = new Set(now), added = [], changed = [], deleted = [];
for (const f of now) { if (!base.has(f)) added.push(f); else if (base.get(f) !== sha(f)) changed.push(f); }
for (const f of base.keys()) if (!EXCLUDE(f) && !nowSet.has(f)) deleted.push(f);
const out = path.join(root, "diff-out"); rmSync(out, { recursive: true, force: true }); mkdirSync(path.join(out, "files"), { recursive: true });
for (const f of [...added, ...changed]) { const d = path.join(out, "files", f); mkdirSync(path.dirname(d), { recursive: true }); copyFileSync(path.join(root, f), d); }
writeFileSync(path.join(out, "DELETED.txt"), deleted.join("\n") + (deleted.length ? "\n" : "")); writeFileSync(path.join(out, "CHANGED.txt"), [...added.map((f) => `A ${f}`), ...changed.map((f) => `M ${f}`), ...deleted.map((f) => `D ${f}`)].join("\n") + "\n"); copyFileSync(notes, path.join(out, "CHANGES.md"));
const bm = existsSync(path.join(root, "handoff-base.txt")) ? readFileSync(path.join(root, "handoff-base.txt"), "utf8").trim() : ""; writeFileSync(path.join(out, "BASE.txt"), bm + "\n");
console.log(`追加 ${added.length}／変更 ${changed.length}／削除 ${deleted.length}`);
try { rmSync(outZip, { force: true }); execFileSync("zip", ["-qr", outZip, "."], { cwd: out }); console.log("作成:", outZip); } catch { console.log("zip コマンドが無いので、diff-out/ の中身をそのまま zip にしてください:", out); }
