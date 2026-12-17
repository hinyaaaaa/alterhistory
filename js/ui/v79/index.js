// v7.9: 拡張 UI の入口。api は js/ui/v7/host79.js の hostApi。
//   v7.9.x: M2・M3 の画面（技術の一覧表・外交の危機）を m2m3.js から登録する。M1・M4・M5 の拡張は、ここに register を足して並べる（統合実装者）
import { register as m2m3 } from "./m2m3.js";
export function register(api) { m2m3(api); }
