// 固定文に地球の固有語が混じっていないかを調べる（W6）: node scripts/check-banned.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const BANNED = ["教皇", "カリフ", "イマーム", "ダライ・ラマ", "ドージェ", "天皇", "大憲章", "鉄十字", "カアバ", "モスク", "サッカー", "野球", "蹴鞠"];
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : e.name.endsWith(".js") ? [join(d, e.name)] : []));
let bad = 0;
for (const f of files("js")) readFileSync(f, "utf8").split("\n").forEach((line, i) => { const hit = BANNED.filter((w) => line.includes(w)); if (hit.length) { bad++; console.log(`${f}:${i + 1} ${hit.join(" ")}`); } });
console.log(`禁止語を含む行: ${bad}`);
process.exitCode = bad ? 1 : 0;
