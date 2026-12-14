// v7 の通常通知。下端の右に最大 3 枚積む（js/ui/v7/frame.js の toast）。重大ニュースは別系統（clock.js のキュー → 確認の札）。
//   エラーは確認するまで残る。お知らせは約 6 秒で消える。通知を履歴として保存せず、右側に通知欄・タブも作らない。
//   通知は 3 種: 結果（断られた・成立した等。失敗ではない）／できない（操作が通らない。理由つき）／お知らせ・注意。
//   内部の命令名は出さない。同じ内容は 2 秒以内なら 1 枚にまとめる（命令の失敗と画面側の通知が重ならないように）。
import { toast } from "../v7/frame.js";
export function initNotify() {}
let last = { text: "", t: 0 };
const dup = (text) => {
  const now = Date.now(),
    d = now - last.t < 2000 && last.text && (last.text.includes(text) || text.includes(last.text));
  last = { text, t: now };
  return d;
};
/** kind: "error"（赤・確認まで残る）| "warn"（黄）| "ok"（青のお知らせ）。メッセージは短く具体的に（何の操作がどうなったか） */
export function notify(kind, message) {
  const m = String(message);
  if (dup(m)) return;
  if (kind === "error") toast({ sev: "k", head: "操作できません", title: m.length > 80 ? m.slice(0, 80) + "…" : m, body: m.length > 80 ? m : "" });
  else toast({ sev: kind === "ok" ? "ok" : "n", head: kind === "warn" ? "注意" : "お知らせ", title: m, ms: 5000 });
}
/** できない: 何の操作が（label）、なぜ（reason）。赤・確認まで残る */
export function notifyBlocked(label, reason) {
  const body = String(reason ?? "理由は分かりません");
  if (dup(label + body)) return;
  toast({ sev: "k", head: "操作できません", title: label, body });
}
/** 結果: 断られた・受け入れられなかった等、失敗ではない結末。赤にしない */
export function notifyOutcome(label, detail) {
  const body = String(detail ?? "");
  if (dup(label + body)) return;
  toast({ sev: "n", head: "結果", title: label, body, ms: 7000 });
}
