# v7.7.0 の変更（UIの一新（通知・動線・地図の名前と都市・人物の記事・検査））

## 変えたファイル（主なもの）
- `js/core/wcde/war-peace.js`: `conveneBlock()` を追加（会議を招集できない理由）。`convene()` はそれを使う。判定条件は変えていない。
- `js/core/wcde/biography.js`（新規）: 人物の記事を作る純関数 `biographyOf(f, io)`。
- `js/ui/v6/notify.js`・`store.js`: 通知を 3 種に分け、命令名を出さない。ラベルを約 60 命令に追加。
- `js/ui/v6/war.js`: 講和会議のボタンの無効化と理由。
- `js/ui/v6/decision.js`: 決断の本文・選択肢の書式。
- `js/ui/v6/map.js`: 国名の配置（`drawLabels`）、都市の丸（大きさと出る拡大率）。
- `js/ui/v6/views-a.js`: 介入の数値表記・入力欄の名前。
- `js/ui/v7/person-view.js`・`panels-p.js`・`chrome.js`・`frame.js`: 人物の記事、外交の並び順、左パネル。
- `css/v7-components.css`・`v7-shell.css`・`views.css`: 縦書き折り返し、記事の体裁、決断の効果、古い `.wgrid` の限定。
- `scripts/lint-ui.mjs`・`lint-ui.baseline.json`・`tests/e2e/screens.mjs`（新規）。

## 統合時に確認してほしいこと（テストは別チャットで実施）
- `conveneBlock` への書き換えで `convene()` の挙動が変わっていないこと（war-peace 系のテスト）。
- `npm run lint:ui` が通ること。基準値は現状の違反数。直したら `-- --update` で下げる。
- `npm run screens -- --part=1..4` で全画面が撮れること。
- 人物の記事は、画面の確認のみ（単体テスト未作成）。`biographyOf` は世界を変えない。

## 未実装・今回やっていないこと
- トークンと部品の全面統一（色の直書き約 750 か所は基準値として残している）。
- 全面画面の 2 列化、建国の確認段階の全項目表示、戦争画面の数値つきバー、国の詳細と国の情報の統合。
- 都市の配置の生成（別担当）、地形の見た目（六角の継ぎ目・山の描き方）。
- 人物の A/B/C 段階分け（今は全員に同じ記事を作る）と、一覧・検索。
