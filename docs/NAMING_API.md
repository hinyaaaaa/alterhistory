# 戦争名・軍隊名の契約（v7.9.1 M5）

決定（ユーザー、2026-12-14〜15）: 戦争名は開戦が仮称・終戦で確定名／勝者と敗者で名を変えない／軍隊名は史実の文化圏を使わず、世界共通の一本の階層で、技術の進みに合わせて進化する／名前に（ ）「 」『 』を入れない／自動の改名は記録に残す／利用者の改名は常に優先。

## 軍隊名（`js/core/wcde/army-names.js`。純粋・決定的・乱数なし）

| 関数 | 内容 |
|---|---|
| `echelonOf(service, headcount)` | 人数から階層（1〜）。境界は「以上」で上の階層。陸の境界 30／300／1,500／8,000／30,000／100,000／300,000。海 300／3,000／20,000。空 300／3,000。宇宙 300 |
| `columnOf(service, adopted)` | 採用済みの技術（`st.techAdopted`）から、いちばん進んだ呼び名の列 |
| `formationName(service, echelon, adopted)` | 階層の呼び名（班・隊・団・軍勢・分隊・中隊・大隊・連隊・旅団・師団・軍団・軍・軍集団、海は船団・戦隊・艦隊・任務部隊…） |
| `corpsNameOf(service, num, echelon, adopted)` | 「第〇」＋呼び名（第三軍団）。方面名・称号は付けない |
| `stableEchelon(service, headcount, prev)` | 行き来を防ぐ。上がるときはすぐ、下がるときは境界の 8 割を割ってから |

呼び名の列（陸）: 既定 → `iron_weapons` → `standing_army` → `pike_and_shot` → `conscription` → `mechanized_warfare`。海: 既定 → `shipbuilding` → `ship_of_the_line` → `aircraft_carrier`。空 `military_aviation`。宇宙 `orbital_warfare`。常備軍の前は e4 以上が「軍勢」「大軍勢」。

### 軍団のデータ（`corps.js`。新しい項目は「無ければ作る」。保存形式の版は上げない）

- `auto`（自動の名の印）・`num`（番号。階層名が変わっても変えない）・`ech`（いまの階層）・`renamed`（利用者が改名した印）・`nameHistory = [{ at, from, to, why }]`（最大 20 件）。
- 自動の見直しは `refreshNames(ctx, st)`（3 か月ごと。`syncCorps` から）。`auto` があり `renamed` でない軍団だけが対象。**旧セーブの軍団（`auto` なし）は触らない。**
- 改名したら、軍団の `nameHistory` に足し、年表に 1 行（`corps_renamed`。同じ国の同じ時の改名は 1 行にまとめる。自国・同盟国のことだけ年表に出る）。
- 利用者の改名 `corps.rename` は `renamed = true`、履歴の理由は「利用者の改名」。名に（ ）「 」『 』は付けられない。

## 戦争名（`domains/naming.js`・`warfare.js`・`civ/diplomacy.js`）

1. 開戦（`initWar`）: `provisionalWarName` が仮称を付ける。「〇〇との戦争」「〇〇国境の紛争」、古代・部族の時代は「〇〇との戦い」。`war.nameInfo = { provisional: true, at }`。
2. 終戦（`endWar`）: `ctx.warOps.finalName`（`finalWarName`）が原因から確定名を付ける（継承・宗教・独立・乱・征服・主戦場の地方名…。`warNameFor`）。7 年以上は「七年戦争」の型、同じ組の再戦は「第二次〇〇」。仮称は `war.formerNames` に残る。`war.nameInfo = { provisional: false, at, key, from }`（key は原因の型、または `years`）。
3. 年表の `war_ended` の `why` に「この戦いは、以後〇〇と呼ばれる」。
4. 名は勝者・敗者で変えない。国のページも同じ名を出す。
5. 「之」は、漢字の名前の国どうしの「乱」だけ。古代・部族（技術が揃うまで）は「戦争」とせず「〇〇の戦い」「〇〇討伐」「〇〇遠征」。

## 試験

`tests/naming-army-war.test.mjs`: 階層の境界・技術ごとの呼び名・決定性・名に（ ）「 」を含まない（戦争・同盟の全生成名）・利用者の改名が上書きされない・改名の履歴と年表・旧セーブの名が残る・開戦は仮称／終戦で確定名・勝者が違っても同名・7 年以上は年数の名。
