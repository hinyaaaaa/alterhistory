// v7 全面画面: 集中して作る作業（国の詳細・技術ツリー・軍事ドクトリン・国の情報の編集）。後ろに地図を透かす。
//   開いている画面は S.screen = { key, id } に持つ。左パネルを描き直すたびに、main.js が screenSpec() から S.full を作り直す
//   （戦争・講和・軍団の編成・反乱は、既存の部品が S.full を直接作る。どちらも同じ入れ物 #fs に出る）。docs/UI_RULES.md §4。
import { h } from "../v6/common.js";
import { S, controlled } from "../v6/store.js";
import { stateDetail, tDoctrine } from "../v6/views-a.js";
import { techScreen } from "./tech-view.js";
import { tInfoV } from "../v6/nation.js";
import { actionsScreen } from "./actions-view.js";
import { actionFormSpec } from "./action-form-view.js"; // v7.11: 国家行動の中身を決める画面
import { civ, legacy } from "./panels-common.js";
import { declareSpec, peaceSpec, mobilizeSpec } from "./war-screens.js";
import { personSpec } from "./person-view.js";
import { callSpec } from "./call-screens.js";
import { pSettings } from "../v6/views-b.js";
import { Btn, H3, Row, Mut, Tabs } from "./ui.js";
import { APP_VERSION_LABEL } from "../../version.js";
import { CHANGELOG } from "../../changelog-data.js";

const stateOf = (id) => civ().states[id];
const close = () => { S.screen = null; };
/** v7.9: 拡張の全面画面（js/ui/v79 など）。key ごとに「sc（S.screen）→ 画面の定義 {key, title, build, footer?, onClose?, wide?}」を返す関数を登録する */
const EXT = new Map();
export const registerScreen = (key, fn) => { EXT.set(key, fn); };
export const openScreen = (key, payload = {}) => { S.screen = { key, ...payload }; S.hooks.panel(); };
export const closeScreen = () => { S.screen = null; S.detail = false; S.hooks.render(); };
/** 開いている全面画面の定義。なければ null */
export function screenSpec(sc = S.screen) {
  if (sc && EXT.has(sc.key)) return EXT.get(sc.key)(sc);
  if (sc?.key === "declare") return declareSpec(sc);
  if (sc?.key === "peace") return peaceSpec(sc);
  if (sc?.key === "mobilize") return mobilizeSpec(sc);
  if (sc?.key === "actionform") return actionFormSpec(sc); // v7.11
  if (sc?.key === "person") return personSpec(sc); // v7.5 A: 人物の wiki
  if (sc?.key === "callarms") return callSpec(sc); // v7.5.0: 参戦を求める（call-screens.js）
  if (sc && ["settings", "shortcut", "about"].includes(sc.key)) return specOf(sc, null);
  const st = sc && stateOf(sc.id);
  if (!st) return null;
  return specOf(sc, st);
}
function specOf(sc, st) {
  const mine = st && controlled() === st.id;
  switch (sc.key) {
    case "settings": return { key: "settings", title: "設定", build: () => legacy(h("div", {}, pSettings())), onClose: close };
    case "shortcut": return { key: "shortcut", title: "ショートカット一覧", build: () => shortcuts(), onClose: close };
    case "about": return { key: "about", title: "バージョン情報", build: () => about(), onClose: close };
    case "nation": return { key: "nation", title: st.name, build: () => legacy(h("div", { class: "v-nation" }, stateDetail(stateOf(sc.id)))), onClose: () => { close(); S.detail = false; } };
    case "info": return { key: "info", title: `${st.name} の情報`, build: () => legacy(h("div", {}, tInfoV(stateOf(sc.id), mine))), onClose: close };
    case "tech": return { key: "tech", title: "技術", build: () => techScreen(stateOf(sc.id), mine, () => S.hooks.panel()), onClose: () => { close(); S.detail = false; } };
    case "techdoc": return { key: "techdoc", title: "技術・軍事ドクトリン", onClose: close, build: () => {
      const t = S.techdocTab ?? "tech";
      const body = t === "tech" ? techScreen(stateOf(sc.id), mine, () => S.hooks.panel()) : legacy(h("div", {}, tDoctrine(stateOf(sc.id), mine)));
      return h("div", {}, Tabs([["tech", "技術ツリー"], ["doctrine", "軍事ドクトリン"]], t, (k) => { S.techdocTab = k; S.hooks.panel(); }), body);
    } };
    case "actions": return { key: "actions", title: "国家行動", build: () => actionsScreen(stateOf(sc.id), mine), onClose: close };
    case "doctrine": return { key: "doctrine", title: "軍事ドクトリン", build: () => legacy(h("div", {}, tDoctrine(stateOf(sc.id), mine))), onClose: () => { close(); S.detail = false; } };
  }
  return null;
}
const open = (key) => (id) => {
  if (!stateOf(id)) return;
  S.sel = id;
  S.screen = { key, id };
  if (key === "nation") S.detail = true;
  S.hooks.panel();
};
export const openNationFull = open("nation"), openInfoEdit = open("info"), openTech = open("tech"), openDoctrine = open("doctrine"), openActions = open("actions");

export const openGear = (k) => {
  S.screen = { key: k === "save" ? "settings" : k };
  S.hooks.panel();
};
// v7.3.0: ショートカットは分野別に。main.js の keys() と同じ内容（ここだけ直すと食い違うので、両方を見ること）
export const KEYS = [
  ["時間", [["Space", "一時停止／再開"], ["1〜4", "速さを変える（月・3か月・年・5年）"], ["+ / −", "速さを 1 段ずつ上げる／下げる"]]],
  ["画面", [["Esc", "全面画面・確認・吹き出しを閉じる"], ["[ ]", "左パネルを畳む／開く"], ["Ctrl+K", "検索を開く"], ["L", "地図の表示（層）を開く"], ["G", "自国（なければ選んだ国）の全体が見えるように地図を寄せる"], ["?", "このショートカット一覧を開く"], ["!", "状況（対応が必要なこと）へ飛ぶ"]]],
  ["左パネル", [["Q W E R T Y", "左のメニューを上から順に開く（担当国: 状況・内政・軍と戦争・外交・世界・年表）"]]],
  ["地図", [["G", "担当国の首都へ移る"], ["クリック", "国を押す → 詳細・外交・宣戦／都市を押す → 吹き出し"], ["ホイール", "拡大・縮小（近づくと小さな都市の名前が出る）"]]],
  ["保存", [["Ctrl+S", "保存ファイルを書き出す"], ["Ctrl+Shift+D", "開発者向けの診断を出す／隠す"]]],
];
function shortcuts() {
  return h("div", { class: "v-shortcuts" }, ...KEYS.map(([cat, rows]) => h("div", { class: "v-sc-group" }, H3(cat), ...rows.map(([k, d]) => Row({ title: d, small: k })))));
}
/** バージョン情報: 現在の版と、v1.0.0 からの全履歴（新しい順。要点は押すと開く） */
function about() {
  const cur = CHANGELOG[0];
  return h("div", { class: "v-about" }, H3("AlterHistory"), Mut(APP_VERSION_LABEL), H3(`変更履歴（${CHANGELOG.length} 版）`),
    ...CHANGELOG.slice(0, 3).map((e, i) => h("details", { class: "v-ver", ...(i === 0 ? { open: "" } : {}) }, h("summary", {}, h("b", {}, `v${e.v}`), ` ${e.name}`), e.sum ? h("p", { class: "n" }, e.sum) : null, e.items.length ? h("ul", {}, ...e.items.map((t) => h("li", {}, t))) : null)),
    h("details", {}, h("summary", {}, "以前の版"), ...CHANGELOG.slice(3).map((e) => h("p", {}, `v${e.v} ${e.name}`))),
    Mut("v1.x は、git の履歴（2026-09-22 の開発開始〜）から、あとから推定して付けた版番号です。"));
}
