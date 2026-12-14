// v7.9: 拡張モジュール（js/ui/v79/）を取り込む窓口。docs/UI_HOST_API.md が契約。
//   拡張は register(api) を 1 つ公開する。既存の画面・CSS・地図は書き換えず、api を通して使う。
import { S, run, act } from "../v6/store.js";
import * as ui from "./ui.js";
import { registerScreen, openScreen, closeScreen } from "./screens.js";
import { openDialog, closeDialog } from "./frame.js";
import { notify } from "../v6/notify.js";
import * as ext from "../v79/index.js";

/** 地図の既存の口（hl・pins・onPick・draw）を包むだけ。地図のコードは書き換えない */
const map = {
  /** 赤線で強調（type: "state"|"culture"|"language"|"religion"|"war"）。null で消す */
  highlight: (h) => { S.map.hl = h ?? null; S.map.draw(); },
  /** 印（cell・big・color）の一覧。[] で消す */
  pins: (list) => { S.map.pins = list?.length ? list : null; S.map.draw(); },
  /** クリックの受け口。戻り値の関数で元に戻す（画面を閉じるとき必ず呼ぶ） */
  onPick: (fn) => { const prev = S.map.onPick; S.map.onPick = fn; return () => { S.map.onPick = prev; }; },
  redraw: () => S.map.draw(),
};
export const hostApi = Object.freeze({
  apiVersion: 1,
  state: () => S,
  world: () => S.w,
  ui, map,
  registerScreen, openScreen, closeScreen,
  openDialog, closeDialog,
  notify,
  rerender: () => S.hooks.panel(),
  /** 世界を変える命令（js/core/wcde/commands.js の type）。担当国の権限で */
  act, run,
});
export function mountExtensions() {
  try { ext.register?.(hostApi); } catch (e) { console.warn("[v79] register に失敗:", e); }
}
