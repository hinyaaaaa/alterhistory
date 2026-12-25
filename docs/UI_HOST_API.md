# 拡張 UI の窓口（`register(api)`）

`js/ui/v79/` に置く拡張（技術の一覧表・ドクトリンの木・危機の画面・講和の机など）を、既存の UI に取り込むための契約。既存の画面・CSS・地図は書き換えず、この api だけを通す（方針書 08 §2 のとおり）。

## 取り込み方
- `js/ui/v79/index.js` が `register(api)` を公開する。起動時に `js/ui/v6/main.js` が `mountExtensions()`（`js/ui/v7/host79.js`）を 1 回呼ぶ。
- いまの `js/ui/v79/index.js` は空の実装。拡張側の `index.js` で置き換える。
- 既存側に必要な変更は、すでに入っている（main.js に import 1 行と呼び出し 1 行、screens.js に登録の口）。

## api（`hostApi`。凍結されている）
| 名前 | 内容 |
|---|---|
| `apiVersion` | 1。互換が切れるときだけ上がる |
| `state()` / `world()` | UI の状態 `S` / 世界 `S.w` |
| `ui` | 部品（`js/ui/v7/ui.js`: `H3`・`Btn`・`Row`・`Tabs`・`Chips`・`Gauge`・`Tag`・`Mut` ほか）。見た目はこれと `css/v7-tokens.css` の変数に揃える |
| `registerScreen(key, fn)` | 全面画面を登録する。`fn(sc)` は定義 `{ key, title, build(), footer?, onClose?, wide? }` を返す。`sc` は `S.screen`（`openScreen` に渡した値を含む） |
| `openScreen(key, payload)` / `closeScreen()` | 開く・閉じる。閉じると `S.detail` も戻す |
| `map.highlight(h)` | 赤線の強調。`{ type: "state"｜"culture"｜"language"｜"religion"｜"war", id }`、`null` で消す |
| `map.pins(list)` | 印。`[{ cell, big?, color? }]`、`[]` で消す |
| `map.onPick(fn)` | 地図のクリックの受け口。`fn({ cell, stateId, group, settlement, dbl, x, y })`。**戻り値の関数を、画面を閉じるとき必ず呼ぶ**（元に戻る） |
| `map.redraw()` | 地図の描き直し |
| `openDialog` / `closeDialog` / `notify` | 1 回の確認・通知 |
| `rerender()` | 左パネルと全面画面の描き直し |
| `act(cmd)` / `run(cmd)` | 世界を変える命令（担当国の権限／創造主の権限）。`js/core/wcde/commands.js` の `type` |

## 拡張が守ること
- **全面画面を開いている間は時間が進まない**（`docs/UI_RULES.md` §4）。閉じる手段は、右上の「閉じる」・Esc・（子画面なら）戻る。Esc は main.js が処理する。
- 地図を使う画面は、**閉じるときに `map.onPick` の戻り値と `map.pins([])`・`map.highlight(null)` を必ず呼ぶ**。
- 色・書体・寸法は変数から。`npm run lint:ui` が基準値のまま通ること（英語の見出し・絵記号・光る影・尺度外の余白を入れない）。
- 「null」「undefined」「？」を画面に出さない。押せない操作は、押す前に理由を横に出す。
- 同じ値を 2 か所に出さない（上部バーにある人口・国庫・安定度など）。同じ機能への入口を 2 つ作らない。

## 試験
`tests/ui-extension-host.test.mjs`（窓口）、`tests/e2e/v79-close-tech.e2e.mjs`（閉じ方）、`tests/e2e/v79-close.e2e.mjs`（保存の読み込み失敗）。
