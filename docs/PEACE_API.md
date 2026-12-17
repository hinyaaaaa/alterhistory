# 講和の契約（v7.9.1）

実装: `js/core/wcde/war-peace.js`（要求の検査・実行・見込み）、`js/core/wcde/war-core.js`（要求の種類）、`js/core/wcde/war-commands.js`（命令）、画面は `js/ui/v7/peace-desk.js`。既存の講和・会議の命令（`peace.propose`・`conference.*`）は `docs/WAR_API.md` のまま。

## 要求（demand）の形

```
{ kind, target, groups?, amount?, to?, depKind? }
```

| kind | 内容 | 追加の項目 |
|---|---|---|
| cede | 割譲 | `groups`（区画）、`to`（渡し先）、`depKind`（`to` が傀儡のとき） |
| liberate | 解放 | `groups`、`to`（`new` 既定／`puppet`）、`depKind` |
| plebiscite | 住民投票（v7.9.1） | `groups`。結果は区画ごとに決定的 |
| mandate | 国際管理（委任統治。v7.9.1） | `groups`。保護国の新国家を 30 年だけ預かる |
| guilt | 戦争責任条項（v7.9.1。戦争目的がなくても出せる） | なし |
| annex・vassalize・regime・reparations・dmz・resource・fleet・hostage・amnesty | 従来どおり | vassalize は `depKind` を選べる |

- **渡し先 `to`**（cede・liberate だけ）: `self`（要求した国。既定）／同じ陣営の国の id／`new`（新しい独立国）／`puppet`（傀儡。宗主は要求した国）。敵陣営の国・存在しない国・割譲以外への指定は `checkRecipient` が理由つきで断る。従属している国は傀儡を持てない。
- **従属の種類 `depKind`**: `vassal`（封臣）・`tributary`（朝貢国）・`protectorate`（保護国）・`union`（同君連合）。無指定なら時代の既定（4300 年前は朝貢、鉄道があれば保護国、それ以外は封臣）。
- **土地の単位**: シミュレーションのセル（区画）がそのまま「州」。保存形式は変わらない。首都は割譲・投票・国際管理の対象にできない。
- **新国家・傀儡の建設**（`foundFromGroups`）: 命名・旗は `formState` を通る。首都は必ず新国家の土地から決まる（なければ人口最大の区画）。
- **費用**: 割譲・投票・国際管理は土地の価値に比例（投票 `max(6, 60×割合)`、国際管理 `40+40×割合`）、責任条項は 25 点。渡し先の倍率は傀儡 ×1.25・新国家 ×1.1（`recipientMult`）。
- **住民投票**: 区画ごとの `share`（0〜1）が 0.5 を超えると要求した国へ編入。言語が要求した国の首都と同じ +0.3／相手の首都と同じ −0.3、要求した側が占領 +0.12、相手の国の不安定度で ±0.2 まで。乱数なし。理由（`reasons`）を返す。`plebisciteForecast` が見込みで、実行結果と同じ。
- **国際管理**: 保護国の新国家に `mandate = { trustee, since, until }`（30 年）。期限が来ると `stepDependencies`（年 1 回）が穏やかに解消し、独立する。
- **戦争責任条項**: 相手に `guilt = { by, warId, at }`。恨み +0.5、安定度 −0.05、関係 −10。同じ戦争で二重には課せない。

## 命令

- `peace.preview`（読み取り専用）: `{ stateId, warId, demands[], have? }` → `{ items, gains, losses, score, grievance, warnings }`。`items[]` は要求ごとの `{ seq, kind, ja, target, to, toName, groups, pop, vp, cities[], cost, severity, problem, enclave, votes }`。`gains`・`losses` は国 id ごとの `{ pop, groups, cities }`、`grievance[]` は `{ stateId, from, before, after, reasons[] }`、`score` は `have` を渡したときだけ `{ have, spent, left }`。`warnings` には飛び地・スコア不足が入る。
- 関数（読み取り専用）: `previewPeace`・`demandSeverity`（実行時に負けた側へ残る恨みの増分と同じ値）・`plebisciteForecast`・`checkRecipient`・`recipientMult`。

## 画面（地図の机）

講和・講和会議は、全面画面の `side`（左 470px）に条件、右に地図。相手の土地を地図で押して選ぶ（赤く塗り、都市名を出す）。占領中は青。渡し先ごとに縁の色が変わり、新国家・傀儡は点線。見込みは確定前に必ず出る。締結ボタンは常に下に見える。地図には `S.map.overlays`（配列または関数）と `onPick` の口を使う。

## まだ無いもの

勝者同士の取り分争い（ターン制）・賠償の分割払い・勢力圏・約束の分け前の台帳（M3 の連鎖が前提）・戦後の不満が危機の確率に入る仕組み・国境の画定（`border` 条約）との統合・新国家の政体の選択画面。
