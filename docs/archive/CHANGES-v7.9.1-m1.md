# 変更の一覧（v7.9.1 の作業: M1・M4 の一部）

## 基準
v7.9.0（v7.6.0 + alterhistory-v7_9_0-diff）。`package.json`・`js/version.js` は触っていない。この差分には M2（ドクトリン・技術）・M3（外交の危機）は含まれない（別のエージェントが差分で提出する予定）。`MANIFEST.sha256` は v7.9.0 の素の状態から取り直した（元のものは css と dist が不一致の古い値だった）。

## 追加した機能（台帳 ID 付き）
- **R-09・K-01・K-02・K-06 講和の渡し先と新国家**: 割譲・解放に渡し先 `to`（自国・同盟国・新しい独立国・傀儡）と従属の種類 `depKind`。新国家・傀儡は首都を必ず持つ。費用は傀儡 ×1.25・新国家 ×1.1。`js/core/wcde/war-peace.js`。
- **R-09 土台の 3 要求**: 住民投票（`plebiscite`。言語・占領・不安定度から決定的）、国際管理（`mandate`。保護国 30 年、期限で独立）、戦争責任条項（`guilt`）。要求の種類は `war-core.js`、期限の処理は `dependency.js`。
- **R-09・K-11 地図の机**: `js/ui/v7/peace-desk.js`（新規）。講和・講和会議を全面画面の `side` 表示にし、地図で相手の区画を押して選ぶ。赤の塗り・都市名・渡し先ごとの縁・見込み（人口・都市・飛び地・恨み・戦争スコア）・元に戻す。締結ボタンは `footer` に常時表示。
- 見込みの命令 `peace.preview`（読み取り専用）と、関数 `previewPeace`・`demandSeverity`・`plebisciteForecast`。契約は `docs/PEACE_API.md`。
- **B-03・I-02 基準線**: `tools/baseline-7.9.mjs`、`docs/PERF-7.9-baseline.md`。

## 直した不整合・不具合
- 建国で、不正な役職の指定が黙って既定の組織図に差し替えられ、建国が成功していた（`founding.js`）。理由つきで断る。
- 時間を止めたまま講和会議を招集すると、決断が出ず会議が自動で締結されていた（`war-peace.js` の `convene`）。担当国が招集したときは必ず会議を開く。
- **旧い役職 ID と「欠点」の廃止（ユーザー決定）**: `offices-data.js` を削除。`regimes.js` の旧い役職・欠点の表・`oldOffices`/`oldRuler` を削除。`officeInfo` から欠点を除去。旧い役職を持つ旧セーブの国は、時間を進めると既定の組織図へ作り直される（`founding.js` の `ensureOffices`、`posts.js`）。
- 役職の説明文の「仏教」を直した（`office-library.js`）。
- 文書: README の版表記を「`js/version.js` を参照」に、`HANDOFF.md`・`ROADMAP.md` を現状に、`CHANGES-v7.6.1-actions.md` に対応表、`handoff-base.txt` を更新。`CHANGES-v7.5.0-wip.md` を `docs/archive/` へ。`docs/COMMANDS.md` を再生成。

## 変更したファイル
追記のみ: なし。
- コア: `js/core/wcde/war-peace.js`・`war-core.js`（要求の種類を追記）・`war-commands.js`（`peace.preview` を追記）・`dependency.js`（国際管理の期限を 1 行追加）・`founding.js`・`posts.js`・`regimes.js`・`office-library.js`。削除: `offices-data.js`。
- UI: 新規 `js/ui/v7/peace-desk.js`。変更は下の節。
- 試験: 新規 `tests/v791-m1-m4.test.mjs`・`tests/e2e/v791-peace-desk.e2e.mjs`。更新 `tests/v612-core`・`v621-events-offices`・`v640-founding`・`tests/e2e/v750-conf.e2e.mjs`。
- 道具・文書: `tools/baseline-7.9.mjs`、`docs/PERF-7.9-baseline.md`・`PEACE_API.md`・`LEDGER_STATUS.md`・`TEST_STATUS-7.9.1.md`・`CHANGES-v7.9.1-m1.md`、`docs/screenshots-v7.9.1/`。

## 既存の UI ファイルへの変更（最小）
- `js/ui/v7/war-screens.js`: `peaceSpec` を、`peace-desk.js` を呼ぶ形に差し替え（`side: true`・`footer`・`onClose`）。旧い講和の机の実装（`peaceDesk`・`landRows`・`foeOf` など約 60 行）は、使われなくなったので削除。
- `js/ui/v6/map.js`: 描画に `overlays`（配列または関数）を追加（`lines` の中、ピンの直前に約 13 行）。区画の塗り・縁取り・都市名を重ねる。「地図を書き換えない」という方針からは外れるが、既存の口（`hl`・`pins`）では区画の塗りができないための最小の追加。`overlays` を設定しなければ何も変わらない。
- `js/ui/v6/policy.js`: 役職の欠点チップの表示を削除（欠点の廃止に伴う）。
- `css/v7-components.css`: 講和の机の末尾 5 行（縦並び・一覧が潰れないように）。

## 保存
新しい項目は「無ければ作る」: `ns.mandate`（国際管理の期限）、`t.guilt`（戦争責任）。要求に `to`・`depKind`。保存形式の版は上げていない。v7.9.0 のセーブはそのまま読める。旧い役職を持つ国は、読み込み後に作り直される。

## 緩めた試験のしきい値
**`tests/v612-core.test.mjs` の 1 件の中身を変えた**（しきい値ではなく確認の対象）。「組織図の役職に欠点がある」を「欠点の印は無い」に。ユーザーが欠点を復活させない・旧い役職を削除すると決めたため。ほかに、`v621-events-offices` の旧い役職の確認を、分野ごとの効果の確認に置き換えた。実行時間のしきい値は変えていない。

## 範囲外にした・ユーザー判断待ち
- 取り分争い（勝者同士のターン制）・賠償の分割払い・勢力圏・戦後の不満の蓄積・国境の画定との統合: M3 の台帳・連鎖が前提のため後回し。
- M5（B-01 戦争名・軍隊名は方針の合意が先、B-02 戦争の見せ方、5,000〜10,000 年の長期ラン）: 未着手。長期ランはこの環境では数十分〜数時間かかる。
- 全画面の撮り直し（`npm run screens`）と e2e 全体（`npm run test:e2e`）: 未実行。

## 統合時の必要修正
- M2・M3 の差分と重なりうるファイル: `war-core.js`（要求の種類を追記）・`war-peace.js`・`war-commands.js`・`dependency.js`（いずれも追記が中心）。衝突したら、追記部分を残して合わせる。
- `dist/` は含めない。統合側で `npm run build`。
- 月の処理時間が目標（平均 5 ms 以下）を上回っている。変更後の再測定は、統合後に `tools/baseline-7.9.mjs` で行う。
- 実機（GPU あり）で、講和会議の招集直後に画面が止まらないか確認してほしい（`docs/TEST_STATUS-7.9.1.md` の注意）。
