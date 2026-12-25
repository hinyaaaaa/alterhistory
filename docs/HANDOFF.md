# 引き継ぎ

現在の版は `js/version.js`（と `package.json`）を見る。版の数字はここに書かない。版を付けるのは統合する側。

## 構成の注意

- `js/ui/v6/`・`dist/v6.js` は、名前が古いだけで、中身は v7 の画面。参照・試験・ビルドへの波及が大きいので、名前は変えない。
- 画面の規則は `docs/UI_RULES.md`（値は `css/v7-tokens.css`、部品は `js/ui/v7/ui.js`）。`npm run lint:ui` が基準値のまま通ること。
- 世界を変えるのは `dispatch` だけ。契約は `docs/COMMANDS.md`（`npm run docs` で再生成）・`docs/WAR_API.md`・`docs/PEACE_API.md`。
- 保存は「無ければ作る」で足す（旧セーブをそのまま読める）。保存形式の版を上げるのは、それで足りないときだけ。

## 道具

`npm test`（全スイート。1 本が数分かかるので `npm test -- <名前の一部>` で分ける）／`npm run test:e2e`／`npm run lint:ui`／`npm run screens`／`npm run handoff:manifest`（差分の基準を取る）／`npm run handoff:diff`（差分 zip）／`tools/baseline-7.9.mjs`（基準線の測定。結果は `docs/PERF-7.9-baseline.md`）。

## いまの状態と、残っていること

- 直近の変更は `docs/archive/CHANGES-v7.9.1-m1.md`、試験の結果は `docs/archive/TEST_STATUS-7.9.1.md`、依頼ごとの状況は `docs/LEDGER_STATUS.md`。
- 未実装: 戦争名・軍隊名の改善（`docs/handoff/NAMING_PROPOSAL_WAR_ARMY.md`。方針の合意が先）、戦争の経過の見せ方、先史の観察の画面。
- 月の処理時間が、軽量化の目標（平均 5 ms 以下）を上回っている（基準線は `docs/PERF-7.9-baseline.md`）。
