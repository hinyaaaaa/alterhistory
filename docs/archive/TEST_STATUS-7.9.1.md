# 試験の結果（v7.9.0 の上に v7.9.1 の作業を重ねたもの）

測定日 2026-12-14。環境: 1 コア・Node 22。単体は `node tests/<名前>.test.mjs` を 1 本ずつ実行した。

## まとめ

- 単体 52 本: **すべて通過**（`v791-m1-m4` は今回の追加）。
- 実ブラウザ: `v750-conf.e2e`・`v791-peace-desk.e2e` が通過。**ほかの e2e（`npm run test:e2e` の全体）と、全画面の撮り直し（`npm run screens`）は未実行。**
- `npm run lint:ui`: 基準値のまま合格。`node scripts/build.mjs --check`: 一致。

## v7.9.0 の時点で落ちていたもの（別の記録では 5〜6 件）

| 試験 | 原因 | 直し方 |
|---|---|---|
| v640-founding | 本物の不具合。`founding.found` が不正な役職の指定を黙って既定の組織図に差し替え、建国が成功していた。試験の役職 ID も古かった | コア（`founding.js`）で理由つきで断る。試験は組織図の役職 ID に更新 |
| v670-naming | 役職の説明文に「仏教」の語（仏教のない世界で使わない規則） | 文言を直した |
| v612-core | 組織図の役職に「欠点」が付かない（v7.5.1 の設計変更）。試験が古い | 旧い役職と欠点の廃止（ユーザー決定）に合わせて、「欠点の印は無い」確認に更新 |
| v600-m2-prehistory・v600-m2-scale | 別の記録では実行時間のしきい値で失敗 | この環境では通過。しきい値は変えていない |
| v750-conf.e2e | 試験の準備が古い（開戦から 12 か月では会議を招集できない規則）。さらに、時間が止まった状態で招集すると会議が自動で締結される不具合 | 準備を 16 か月に。コアの招集を直した（`war-peace.js` の `convene`） |

## 単体の一覧

| 試験 | 結果 | 時間 |
|---|---|---|
| build-integrity | 通過 | 0s |
| v400-sphere-mesh | 通過 | 1s |
| v400-worldgen | 通過 | 7s |
| v520-noise-cache | 通過 | 2s |
| v600-m2-prehistory | 通過 | 13s |
| v600-m2-scale | 通過 | 10s |
| v600-m3-domains | 通過 | 13s |
| v600-m4-people | 通過 | 12s |
| v600-m5-control | 通過 | 30s |
| v600-m6-intervention | 通過 | 39s |
| v600-m7-obsidian | 通過 | 7s |
| v600-m7-save | 通過 | 19s |
| v600-m7-warlab-diplomacy | 通過 | 14s |
| v600-m8-news | 通過 | 49s |
| v610-m1-config | 通過 | 4s |
| v610-m9-core | 通過 | 15s |
| v611-continents | 通過 | 5s |
| v612-core | 通過 | 21s |
| v613-core | 通過 | 7s |
| v6130-terrain | 通過 | 5s |
| v616-core | 通過 | 77s |
| v617-nation | 通過 | 81s |
| v618-core | 通過 | 9s |
| v620-history-store | 通過 | 25s |
| v620-naming | 通過 | 10s |
| v620-transaction | 通過 | 17s |
| v6201-records | 通過 | 31s |
| v621-events-offices | 通過 | 42s |
| v632-vault | 通過 | 45s |
| v640-founding | 通過 | 29s |
| v650-core | 通過 | 40s |
| v660-core | 通過 | 2s |
| v670-naming | 通過 | 4s |
| v680-calibration | 通過 | 11s |
| v700-alliance | 通過 | 14s |
| v700-city | 通過 | 44s |
| v700-mobilize | 通過 | 15s |
| v700-war | 通過 | 19s |
| v720-transition | 通過 | 65s |
| v730-events | 通過 | 52s |
| v740-province | 通過 | 12s |
| v750-a-core | 通過 | 14s |
| v750-arcs | 通過 | 13s |
| v750-b-alliance | 通過 | 33s |
| v750-b-conference | 通過 | 29s |
| v750-b-posts | 通過 | 84s |
| v751 | 通過 | 40s |
| v761-situations | 通過 | 32s |
| v762-actions-ui | 通過 | 5s |
| v762-actions | 通過 | 29s |
| v79-host | 通過 | 1s |
| v791-m1-m4 | 通過 | 12s |

## 既知の注意

- ソフトウェア描画（GPU なし）のヘッドレス Chrome では、講和会議を招集した直後（決断の窓が出る場面）に、ページが約 20 秒止まる。v7.9.0 のままでも同じ（19 秒）。CPU プロファイルに長い JavaScript 処理は無く、描画の遅さと見ているが、**実機（GPU あり）での確認は未了**。e2e は待ち時間を 60 秒にしている。
