// 基準の目録を作る: 全ファイルの SHA-256 を MANIFEST.sha256 に書く（node_modules・.git・dist・生成物を除く）。差分 zip の基準になる。
import { createHash } from "node:crypto"; import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SKIP_DIRS = new Set(["node_modules", ".git", "diff-out"]), SKIP_FILES = new Set(["MANIFEST.sha256"]);
export function walk(dir = root, out = []) { for (const n of readdirSync(dir).sort()) { if (SKIP_DIRS.has(n)) continue; const p = path.join(dir, n), s = statSync(p); if (s.isDirectory()) walk(p, out); else if (!SKIP_FILES.has(n)) out.push(path.relative(root, p).split(path.sep).join("/")); } return out; }
export const sha = (rel) => createHash("sha256").update(readFileSync(path.join(root, rel))).digest("hex");
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const files = walk(); writeFileSync(path.join(root, "MANIFEST.sha256"), files.map((f) => `${sha(f)}  ${f}`).join("\n") + "\n"); console.log(`MANIFEST.sha256: ${files.length} ファイル`); }
