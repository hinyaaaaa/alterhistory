# 技術の一覧表・ドクトリン（M2）の窓口

実装: `js/core/wcde/techview.js`（読み取り）・`tech-commands.js`（命令）・`domains/doctrine.js`（系統の選択・動員の速さ）・`js/ui/v79/m2m3.js`（`screen: "techmatrix"`）。試験: `tests/ui-tech-view.test.mjs`・`tests/war-doctrine-choice.test.mjs`。

- `tech.view { stateId, field? }` → `{ stages, lanes, matrix[分野][段]{total,adopted,available}, nodes[], edges[{from,to,cross}], totals }`。500 技術がすべてどこかのマスに入る。`cross` は分野をまたぐ辺（旧画面は同じ分野の前提しか描かなかった）。
- `tech.path { stateId, techId }` → `{ needed[], critical[] }`。未採用の前提と、最も長い連鎖。
- `doctrine.why { stateId }` → `{ line, since, why[] }`。
- 最初の発見は `civ.techFirst`（`civ/tech.js` で記録）。先史の発見は記録がない（「先史」と出す）。
- 系統の選択 `chooseLine(ctx, st, prev)`: 国の事情（地形・政体・派閥・戦争経験）＋ 国ごとの癖（国 id のハッシュ）＋ 同盟国の流派 ＋（負け越している国は）敵の流派への倣い ＋ 今の系統への粘り。決定的。系統は取得の競争にまかせず先に決まる。
- 山の判定を直した（`mountain` の値は全セルの約 7 割が 0 より大きく、0 超を山にしていたため 9 割の国が山国になり、陣地戦略に偏っていた。0.5 超を山とする）。
- 測定: `node tools/doctrine-dist.mjs [シード] [年数] [セル数]`。

## ドクトリンの拡張（v7.9.x）
- 副流派 `doc.sub`: `doctrine.setSub { stateId, line|null }`（主流派が 4 段以上・費用 80）。副流派の段は `subCap`（主流派 − 2 段・最大 9 段）まで取れ、効果は半分・結束 −0.02。
- 排他の段（5・9・13 段）: `state.adoptDoctrine { stateId, doctrineId, stance: "a"|"b" }`。攻勢（a）は攻めの効果 ×1.3・守りの効果 ×0.8、守勢（b）はその逆。選択は `military.doctrine.choice[節点]`。
- 経験値 `doc.xp`（上限 200）: 訓練 +0.1／月・戦争 +1.0／月・同盟国の戦争の観察 +0.2／月（上限 0.6）・戦後の総括（勝者 +8・敗者 +12）。取得の費用は 4 段から `(段 − 3) × 4`。`doctrine.xp { stateId }` が一覧を返す。
- 切り替え `doctrine.switch`: 入れ替え（副流派へ）は上限を超えた段だけ失う。無関係の系統は旧主流派が副流派として半分残る。混乱は 3 か月 + 失った段数（最大 18）。
- 敗戦の記録 `flags.lostTo = { at, by[], war }`（15 年以内の勝者の流派に倣う）と `legacy.defeat`／`victory`。
- 戦闘の出来事の `why` に、ドクトリンの 1 行。
- `techView` の節点: `stage` は表示用（未来分野は再配分）、`simStage` がシミュレーションの値。
