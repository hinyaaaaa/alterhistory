# 外交の危機・約束・戦争中の外交（M3）の窓口

実装: `js/core/wcde/crisis.js`（危機）・`guarantee.js`（保障・中立・密約）・`wardiplo.js`（入札・単独講和・休戦・貢献度）・`war-alliance.js`（参戦の連鎖・板挟み）・`crisis-commands.js`（命令）。画面: `js/ui/v79/m2m3.js`（`screen: "crisis"`）。試験: `tests/war-call-chain.test.mjs`・`tests/diplomacy-crisis.test.mjs`。

## 流れ
```
緊張（tension。保存せず毎回計算）→ 抗議 → 最後通牒（主要要求・副次要求・期限）→ 動員（動員の時計）→ 宣戦 → 戦争
                                   └→ 受諾（主要要求のみ履行）／引き下がり／調停
```
- 宣戦は危機の出口。**奇襲**（動員なしの `war.declare`）は信用 −0.10・安定 −0.02。AI 同士の宣戦（征服の計画・開戦事由のある出来事）は、危機の段階を踏む（`ctx.crisisGate`。`civ.wcde.crisisx.gate = false` で従来の即時宣戦に戻る）。
- 担当国が絡む宣戦は、従来どおり（宣戦に答える決断）。

## 保存（無ければ作る。素の JSON。保存形式の版は上げない）
| 場所 | 内容 |
|---|---|
| `civ.wcde.crises[id]` | `{ id, a, b, stage, demands:{primary[],secondary[]}, deadline, mobil:{国:0..1}, mobTarget, cost, blocs:{a[],b[]}, history[], name, warId, reason, driven, answered, … }` |
| `civ.wcde.crisisx` | `{ seq, gate, aiOpen, guarantees[], neutral{}, secrets[], ledger[], truces[] }` |
| `war.chain` | `{ called:{国:true}, depth:{国:深さ}, path:{国:呼んだ国}, breaches[] }`（連鎖・違約の記録） |
| `civ.techFirst[技術]` | `{ stateId, year, at }`（M2。最初の発見） |
| `st.military.doc` | `{ line, since, why[] }`（M2。`why` は系統を選んだ理由） |

## 規則と実装の対応
| 規則 | 実装 |
|---|---|
| R1 「必ず」は 100% | AI は必ず参戦。担当国には「断る」がなく「条約を破棄して離脱」（`leave`。信用 −0.20 など・違約の出来事）。申し出は断れる |
| R2 連鎖 | `callFrom`（深さ上限 `CHAIN_MAX_DEPTH` = 4・同じ国は 1 戦争 1 回・連鎖は「必ず」だけ）。経路は `war.chain.path`・出来事の `facts.via`/`causes` |
| R3 板挟み | `resolveDilemma`（盟主 → 古さ → 必ず → 守る側 → id）。違約は `treaty_breach` に理由つき |
| R4 保障 | `giveGuarantee`。保障された国への攻撃で保障国が参戦（`callExtra`） |
| R5 中立 | `declareNeutrality`。「任意」の要請を受けない。侵入は `neutrality_violated`（信用 −0.10） |
| R6 密約 | `signSecret`。発動で暴露（`secret_exposed`）。月ごとに諜報で暴かれうる（約 1/300） |
| R7 入札 | `makeBid`／`scoreBid`（乱数なし・内訳つき）／台帳 `ledgerOf`・`unfulfilled`（講和 04 が履行を検査する） |
| R8 動員の時計 | `mobilizationSpeed`（技術＋ドクトリン。`domains/doctrine.js`）。費用は月ごとに国庫から |
| R9 引き下がり | `backdown`。受ける側が引くと主要要求のみ履行（`applyDemand`）。面子の損失 |
| R10 戦争中の外交 | `separatePeace`・`truceWar`（期限後に同じ目的で再開）・`contributionOf` |
| R11 命名 | 3 か国以上が連鎖した危機に「〇〇危機」 |
| R12 AI の開き方 | `aiOpenScore`（決定的。力の差の有利さは 1.5 倍付近が最大で、大きすぎる差は薄い） |

## 命令（`crisis-commands.js`）
`crisis.open`／`crisis.demand.set`／`crisis.escalate`／`crisis.respond`／`crisis.backdown`／`crisis.mobilize`／`crisis.mediate`／`crisis.view`／`crisis.list`／`crisis.tension`／`guarantee.give`／`guarantee.revoke`／`neutrality.declare`／`pact.secret.sign`／`secret.list`／`alliance.breach`／`war.separatePeace`／`war.truce`／`war.contribution`／`call.bid`／`call.ledger`。`alliance.respondCall` は `choice: "leave"` を受ける（`decline` は互換のため、「必ず」では `leave` に読み替える）。

## 出来事の種類（`relevance.js`・`archive.js` に追記）
`treaty_breach`・`crisis_opened`・`crisis_stage`・`crisis_resolved`・`guarantee_given`・`neutrality_declared`・`neutrality_violated`・`secret_exposed`・`surprise_attack`・`truce_signed`・`truce_ended`・`separate_peace`・`bid_accepted`。

## 局面・国家行動・痕跡への接続（v7.9.x）
- 局面の結果のトークン: `crisis:理由`（関係がいちばん悪い隣国に危機を開く）・`guarantee:give`（関係がよく、弱い隣国を保障）・`neutral:declare`。`war:理由` は AI どうしなら危機の入口（`ctx.crisisGate`）を通る。入口は `ctx.crisisApi`（`crisis.js` の `crisisApi`）。
- 局面（`sit-world.js`）: `dip.border_grievance`・`dip.guarantee_request`・`dip.neutral_oath`・`dip.humiliation_memory`（痕跡 `crisis_backdown`・`defeat`・`treaty_breach`・`surprise_attack` が種）。
- 国家行動（`nation-actions-data.js`）: `dec.border_protest`・`dec.guarantee_neighbor`・`dec.neutrality`。
- 痕跡（`legacy`）: `crisis_backdown`・`treaty_breach`・`surprise_attack`・`defeat`・`victory`。
- 板挟みの決断: 担当国には `ally_call` が `join`／`foe` の 2 択で出る（規則の勧めと代償を併記）。AI は規則で自動解決。

## 既知の限界（次の作業）
- 画面: 板挟みの確認画面・同盟ブロックの図は未実装（命令・決断は動く）。
- 入札の領土の約束は台帳に残るだけ。履行の検査は講和（04・M4）の側で `unfulfilled(civ, warId)` を読む。
- 世界大戦的な連鎖の頻度（07）は、測定ツール `tools/crisis-dist.mjs` で取れる。基準線の取り直しは統合側。
