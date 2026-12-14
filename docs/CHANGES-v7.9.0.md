# v7.9.0 の変更

土台は v7.6.0。`alterhistory-v7_8_0-diff`（UI の一斉修正）と `alterhistory-actions-diff-2`（国家行動・局面・圧力。正式版）を統合し、その上で全画面を点検した。

## 統合の方針
- 国家行動のコア（`js/core/wcde/`）は別担当の版をそのまま採用した。
- 国家行動の画面だけは作り直した（`js/ui/v7/actions-view.js`）。別担当の `actions-ui.js` は内政の左パネルに全部を並べる作りで、UI 規則（英語の見出し・色の直書き・操作の 3 段階）に合わなかった。
- 国策の廃止は、別担当の版（旧セーブの移行つき）に合わせた。
- 重なった `nation.js`・`nation.css`・`panels-p.js`・`events.js`・`statefx.js` は 3 者で統合した。

## 方針書（実装方針書 00〜08）を受けての UI 担当分
- 06 §5 の 5 件: ①国の詳細から開いた画面を閉じても `S.detail` が残る → 直した ②保存の読み込み失敗の `alert()` → アプリ内のダイアログ ③書体を Google Fonts に頼る → `assets/fonts/` に同梱（OFL、約 8.6 MB。実 Chrome でオフラインでも読まれることを確認） ④技術画面の閉じ方 → Esc（入力欄にいても）・閉じるボタンの e2e を追加（再現はしなかった） ⑤古い CSS の整理 → 未着手（FIXLIST の消化後）。
- 拡張 UI の窓口（`register(api)`）を作った。契約は `docs/UI_HOST_API.md`。宣戦・講和・技術・ドクトリンの新画面は、方針書の分担どおり実装者が `js/ui/v79/` に作り、この窓口で取り込む。

## 検証
- 追加: `tests/v79-host.test.mjs`・`tests/e2e/v79-close.e2e.mjs`・`tests/e2e/v79-close-tech.e2e.mjs`（いずれも通った）。
- 通った: build-integrity・v617・v621・v650・v660・v700-war・v700-mobilize・v720・v730・v750-a/b・v750-b-conference・v751・v761・v762（コアと画面）。
- 既存の失敗（v7.6.0 でも同じ）: v612-core 1 件、v600-m2-prehistory・v600-m2-scale（実行時間のしきい値）。
- 未実行: 全 50 本の通し実行（この環境では 1 本が数分かかり、1 回で終わらない）、e2e（`npm run test:e2e`）。
- 画面の点検表は `docs/UI_SCREEN_AUDIT.md`。
