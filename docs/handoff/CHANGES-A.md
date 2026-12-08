# CHANGES-A（A 分野・途中提出）v7.5

基準: github main（v7.4.0 + M1）。**A 分野の一部のみ**を実装した途中提出。画面側の大半は未実装（下の「未実装」）。

## やったこと（A-1 の番号ごと。何を・どこで・どう確かめたか）
- **1 命名**（`domains/naming.js`・`identity.js`・`control.js`）: 戦争名 `warNameFor`（原因16種×文化4型×時代。「征討戦争」は出ない）。`allianceNameFor(ctx,{kind,leaderId,memberIds,year,enemyId?})`（defense/offense_defense/trade/counter/military。religion は防衛同盟扱い）。国名の入力 `cleanStateName`（30 文字・制御文字除去）、二重称号の防止 `bareBase`・`composeStateName`。確認: `tests/v750-a-core.test.mjs`、品質出力 `NAMING_QUALITY.md`（`tools/a-quality.mjs`）。同盟名のユーザー変更・結成時の確認は B 分野。
- **3 出来事の連鎖と分類**（`civ/events.js`・`wcde/event-chain.js`・`events.js`・`events-data.js`）: `chain:{id,stage,prev,causes}` を直接の原因から自動付与（明示指定も可）。`chainOf`・`causesOf`・`effectsOf`・`chainSummary`。`eventScope`。ambient は決断にしない。**表示**: 国家ページに「国家運営の出来事」「その他の出来事」の 2 つの一覧（押すと連鎖が前兆→経過→山場→結果で開く）。ambient の新着は右下の通知（最大 3 枚の枠・時間は止めない。`main.js ambientToasts`）。人物ページの出来事も連鎖が開く。確認: `v750-a-ui.e2e`。
- **4 タブ・動線**: 展開する部品は 5 箇所（下の表）で、すべて `<details>` の見出し行全体が押せる標準の部品。「つまみだけ」で開閉していたのは左パネルの `#ph` のみで、**廃止**。開閉はレールの再押下・縁（`#pe`）の押す／引く・`[` `]` キー。
- **6 地図**: 都市の吹き出しはダブルクリックのみ（国は従来どおりクリックで国のカード）。**外交の直接ジャンプ**: (a) 国のカードの「外交」はその国を選んだ外交画面へ直接（`nav-a.js openDiploWith`）、(b) 外交の一覧で国を選ぶと地図がその国の首都へ移る。
- **7 地方名**: 地図の新しい層「地方名」（拡大 2.4 倍以上、重ならない間隔で出る）、都市の吹き出し・未所属の地の吹き出し、国家ページの首都の地方。名前は `provinceNameOf`。
- **8 人物 wiki**（`ui/v7/person-view.js`）: 為政者の名前（国のカード・国家ページ）をダブルクリック → 全画面。関係図（親・子・前任・後継・きょうだい。ノードを押すと移動）・家系・上下関係・関わった出来事（連鎖つき）・関わった戦争。戻る/進む・Esc。**役職・経歴の欄は B の任命基盤が届くまで出さない**。配偶者は世界のデータに無いので「記録なし」。他の画面（年表・外交・軍・出来事）の名前からの遷移は未接続。
- **9 国家ページ**（`ui/v7/nation-data.js`）: 首都・首都の地方・面積・人口密度・最大都市・主要都市・公用語（最多の言語）・主な宗教・建国・国庫・軍事力・区画数・隣国・同盟・歴代の元首。比較表 `NATION_PAGE_GAP.md`。
- **10 首都**: 地図に二重の輪＋星（担当国は金色・大）を常時描画。国のカードの「首都へ」、国家ページの「首都へ移動」で飛べる。
- **11 部隊**: 担当国の軍団の行き先（点線の矢印。進軍=金・包囲=橙・撤退=灰）、包囲の二重の輪、占領地の四角（占領した側の色）、重なった部隊は 3 つまで＋「＋n」、凡例（地図の層パネル）。軍の一覧から部隊へ飛ぶのは既存。戦争の計算は読むだけ。
- **15 先史の観察**（`main.js founding`・`css/v7-shell.css`）: 要約の札 5 つ（等幅の数字）・年表（左が古い・種別の色・凡例・絞り込み）・人口と氷期のグラフ（軸と凡例）・生態系の棒。文字は 12〜13px 以上。
- **17 漢字の国名**: `cleanStateName`・`bareBase` と、画面側の省略表示（CSS）。e2e で 8 つの名前（大和・大日本帝国・東方連合王国・ゆめみ国・Новая Русь・ABC・30 文字・混在）が国のカード・左パネル・上部から溢れないことを確認。

### 展開する部品の洗い出し（バー全体が押せる）
`ui/v6/main.js:118`（先史の観察）／`ui/v6/nation.js:919`／`ui/v6/perf-panel.js:30`／`ui/v6/trees.js:511`／`ui/v7/screens.js:71`（バージョン履歴）。いずれも `<details><summary>` で、見出し行全体・Enter/Space・向きの表示が標準で働く。左パネルの `#ph`（つまみ）は廃止。

### 動線の前後（クリック数。前 → 後）
| 動線 | 前 | 後 |
|---|---|---|
| 国を選ぶ（地図） | 1 | 1（吹き出しなし） |
| その国の外交を開く | 3（カード→外交→一覧から再選択） | 2（カード→外交。その国を選択済み） |
| 外交一覧で国を選び地図で位置を見る | 3 | 1（選ぶと首都へ移る） |
| 首都へ移る | G キー（担当国のみ）／地図ドラッグ | 1（カード・国家ページの「首都へ」） |
| 都市の情報を見る | 1（常に吹き出し） | 2（ダブルクリック。不要なときは出ない） |
| 為政者の経歴・家系を見る | 不可 | 2（名前をダブルクリック） |
| 家系の人物へ移る | 不可 | 1（関係図・リンク） |
| 国の隣国・同盟・歴代元首を見る | 不可 | 2（詳細→情報の下部） |
| パネルを畳む | 1（つまみ） | 1（縁／レールの再押下／[ ]） |
| 畳んだパネルを開き別の入口へ | 2（つまみ→入口） | 1（入口を押す） |
| 出来事の連鎖を辿る | 不可 | 2（国家ページ→出来事を押す） |
| 国家運営外の出来事を見る | 不可（混在） | 右下に自動表示／国家ページに専用一覧 |

## 未実装（この提出に含まれない）
- 人物 wiki の「役職・経歴」欄（B の任命基盤待ち）／年表・外交・軍・出来事の一覧の名前からのダブルクリック遷移（国のカードと国家ページのみ）。
- 軍隊: 他国の部隊の行き先は元データが無いため描かない（担当国の軍団のみ）。
- 命名の Web 調査（`NAMING_RESEARCH.md` は既知の型の整理）／保存の版上げ（追加フィールドのみで互換は保たれる）。

## 判断
- 連鎖の自動付与は戦争系の出来事を含めない（B 分野が明示指定）。
- ambient の catalog 19 種は、担当国でも決断を出さず自動で処理（結果は同じ仕組みで世界に反映）。
- 仮名だけの国名には中国語圏の型でも「之」でなく「の」を使う。

## 未解決の質問
- ambient 出来事を、決断なしで自動処理してよいか（選択肢の効果を捨てている点）。
- 戦争名に「〜年戦争」を使うか（終結後の改名が必要）。

## 他担当への依頼
- B: `warNameFor(ctx,w,placeOf)` は従来どおり。同盟結成時に `allianceNameFor` を呼ぶ。戦争・講和・同盟の出来事は `makeEvent(..., {chain:{id,stage,prev,causes}})` で渡す。
- 統合: `clock.js` で `eventScope(ev)==="ambient"` を重大ニュースから除く。

## 互換を破る変更
なし（追加フィールド `chain`・`facts.scope` のみ。古い保存はそのまま開ける）。

## 触った他分野のファイル（申告）
- `js/core/civ/archive.js`（M1 の持ち場）: `toRecord` に `chain` の複写、`survives` の乱数キーを `chain.id ?? eventId` に。月の進行・取り消し点の仕組みは触っていない。連鎖の資料が一緒に残るために必要。統合側で不都合なら、この 2 行を戻して構わない（連鎖は欠けて表示される）。
- `js/core/wcde/control.js`: 創造主改名の入力整形（`cleanStateName`）のみ。

## 触った共有ファイルの箇所
`js/ui/v6/main.js`（callout の先頭付近、`!p.dbl` の分岐）、`js/ui/v6/map.js`（dblclick 登録・`click(e,dbl)`・首都描画ブロック）、`css/v7-shell.css`（末尾に追記）。

## テスト
- 全 42 本を 1 本ずつ流した。失敗は `v700-war` の 5 件だけ（基準どおり・B 分野）。新規: `tests/v750-a-core.test.mjs`（11 件）、`tests/e2e/v750-a-ui.e2e.mjs`（外交の直接遷移・都市の吹き出し・人物 wiki・国家ページ・8 通りの名前の溢れ・パネルの縁・先史の観察）。
- e2e: `v7.e2e`・`v750-play.e2e`・`v750-a-ui.e2e` すべて成功（最終コードで実行）。
- 途中で `v620-transaction` が 2 件落ちた（連鎖の付与が、作業バッファの既存の出来事を書き換えて、取り消し点で戻らなかった）。書き換えをやめて解消。
- 変えたテスト: `tests/v620-naming.test.mjs` 1 箇所（戦争名が全て「〜戦争」という前提を、自然な型の一覧＋「征討戦争」禁止に。しきい値は緩めていない）、`tests/e2e/v7.e2e.mjs`（つまみ `#ph` の廃止に合わせ、縁 `#pe`・レールの再押下の確認に）。

## 実走比較の数字
`tools/cmp-seeds.mjs`（最終コード）: 戦争 11.8／生存 16.8／のべ 25.0／文化 191.5 ＝ 基準と完全に同じ。

## 性能の前後の数字
`perf-month`（3,000 セル・perf-1、同じ環境で前後を 1 回ずつ。実行ごとのばらつきは ±15% ほど）: 前 年0〜90 12.2／年100〜190 12.2／年200〜 13.1 ms、後 11.7／11.7／14.4 ms。年200〜 は +10%（ばらつきの範囲）。世界の進行そのもの（900 か月）は前 11.6〜12.2 s・後 11.8〜12.1 s で同じ。

## 出来事の分類表（ambient 以外は全て affairs）
カタログ 270 種のうち ambient 19 種:
- great_embassy（大使節団の来訪）
- legend_forms（奇跡が伝説になる）
- national_identity（国民意識の芽生え）
- omen_comet（彗星の出現）
- omen_eclipse（日食）
- lost_city_found（忘れられた都市の発見）
- sleeping_king_legend（眠れる王の伝説）
- first_envoy（遠い部族の使者）
- ancestor_feast（祖霊の大祭）
- star_priestess（星を読む巫女）
- pilgrim_caravan（巡礼団の到来）
- world_fair（万国博覧会）
- hunt_good（豊かな狩りの季節）
- shaman_vision（呪術師の夢告げ）
- wandering_smith（旅の鍛冶師）
- stranger_traders（見知らぬ商人の一行）
- wandering_scholar（遍歴の学者）
- harvest_festival（収穫祭の盛り上がり）
- famous_poet（名高い詩人）

civ.events の種類で ambient: culture_diverged, language_diverged, ruin_discovered, climate_shift, ideology_emerged, culture_contact, religion_spread, settlement_renamed, diplomat_arrived

## 連鎖の一覧（カタログの「次の出来事」。前兆→本番は重い型で自動）
- 辺境の名将が頭角を現す（gen_rise） → 将軍のクーデター[18か月後・35%]、民衆が英雄と讃える将軍[24か月後・40%]
- 民衆が英雄と讃える将軍（hero_general） → 将軍が皇帝として推戴される[20か月後・40%]、将軍のクーデター[16か月後・30%]
- 将軍が皇帝として推戴される（acclaimed_emperor） → 内戦の勃発[14か月後・30%]
- 王子が父に背く（prince_rebel） → 継承をめぐる争い[10か月後・35%]
- 世継ぎの放蕩（heir_wastrel） → 継承をめぐる争い[20か月後・30%]
- 苛政の総督（cruel_governor） → 農民の大反乱[12か月後・25%]
- 暗殺未遂（assassin_attempt） → 指導者暗殺[30か月後・25%]
- 指導者暗殺（dictator_assassination） → 継承をめぐる争い[4か月後・70%]、革命の勃発[18か月後・25%]
- 慕われた指導者の死（beloved_leader_dies） → 継承をめぐる争い[6か月後・30%]
- 亡命者の帰還（exile_returns） → 継承をめぐる争い[12か月後・30%]
- 老王の退位（old_king_abdicates） → 継承をめぐる争い[6か月後・20%]
- 狩猟での事故（hunt_accident） → 王の急死[3か月後・30%]
- 将軍の内通（traitor_general） → 将軍のクーデター[6か月後・30%]
- 農民の預言者（farmer_prophet） → 農民の大反乱[12か月後・20%]
- 船長の遠洋航海計画（sea_captain_voyage） → 新航路の発見[36か月後・45%]
- 継承をめぐる争い（succ_dispute） → 継承戦争[8か月後・40%]
- 簒奪をうかがう者（succ_coup_after） → 将軍のクーデター[6か月後・35%]
- 王の急死（king_sudden_death） → 継承戦争[6か月後・35%]、継承をめぐる争い[4か月後・40%]
- 継承戦争（succ_war） → 同君連合の成立[14か月後・30%]
- 同君連合の成立（personal_union） → 連合の統合[96か月後・30%]、連合の解消[60か月後・40%]
- 摂政の権力（regency_power） → 将軍のクーデター[12か月後・20%]
- 世継ぎがいない（no_heir） → 継承をめぐる争い[24か月後・40%]
- 庶子の請求（illegitimate_claim） → 継承をめぐる争い[10か月後・30%]
- 結婚の破談（royal_marriage_scandal） → 国境での小競り合い[12か月後・30%]
- 兄弟の殺し合い（fratricide） → 継承をめぐる争い[2か月後・50%]
- 王が廃される（deposed_king） → 継承をめぐる争い[3か月後・40%]
- 王朝の衰え（dynasty_old_decay） → 王朝の交代[36か月後・30%]
- 王の遺言（royal_will） → 継承をめぐる争い[4か月後・30%]
- 偽りの王が現れる（pretender_appears） → 継承をめぐる争い[6か月後・25%]
- 王の発狂（king_mad） → 継承をめぐる争い[8か月後・30%]
- 将軍のクーデター（gen_coup） → 軍事政権の方針[6か月後・60%]、内戦の勃発[4か月後・30%]
- 軍事政権の方針（junta_rule） → 軍政の外征[12か月後・50%]、軍政の腐敗[18か月後・50%]
- 軍政の腐敗（junta_corrupt） → 指導者暗殺の陰謀[12か月後・40%]
- 指導者暗殺の陰謀（leader_plot） → 指導者暗殺[8か月後・50%]
- 革命の勃発（revolution_breaks） → 共和国の誕生[6か月後・50%]
- 共和国の誕生（republic_born） → 革命への干渉[12か月後・40%]
- 革命への干渉（foreign_intervention） → 干渉戦争[6か月後・35%]
- 宮廷のクーデター（palace_coup） → 継承をめぐる争い[4か月後・30%]
- 農民の大反乱（peasant_revolt） → 改革の勅令[12か月後・40%]、王朝の交代[24か月後・20%]
- 重税への不満（tax_burden） → 農民の大反乱[12か月後・30%]
- 貴族の陰謀（noble_conspiracy） → 憲法の起草[24か月後・30%]
- 大粛清（purge_elite） → 指導者暗殺の陰謀[18か月後・30%]
- 学生の抗議（student_protest） → 革命の勃発[8か月後・20%]
- 大規模なストライキ（strike_wave） → 革命の勃発[10か月後・15%]
- 朝貢の要求（tribute_demand） → 国境での小競り合い[6か月後・30%]
- 大使節団の来訪（great_embassy） → 通商条約の申し出[6か月後・40%]
- 禁輸措置（rival_embargo） → 国境での小競り合い[6か月後・30%]
- 条約違反の疑い（treaty_violation） → 国境での小競り合い[8か月後・30%]
- 敗戦の屈辱（defeat_humiliation） → 賠償金の重荷[6か月後・50%]
- 賠償金の重荷（reparation_burden） → 復讐主義の高まり[18か月後・40%]
- 復讐主義の高まり（revanchism） → 報復の戦い[24か月後・35%]
- 寡兵が大軍を破る（miracle_victory） → 奇跡が伝説になる[12か月後・50%]
- 奇跡が伝説になる（legend_forms） → 国民意識の芽生え[36か月後・40%]
- 国境の要塞建設（fortress_built） → 国境での小競り合い[12か月後・30%]
- 帰還兵の処遇（veterans_return） → 農民の大反乱[12か月後・15%]
- 改革を説く説教師（reformation_preacher） → 教会領の没収[24か月後・40%]、宗教戦争[18か月後・30%]
- 教会領の没収（church_lands） → 宗教戦争[12か月後・40%]、寛容令[24か月後・30%]
- 宗教戦争（religious_war） → 寛容令[36か月後・50%]
- 神殿の蓄財（temple_wealth） → 教会領の没収[24か月後・30%]
- 教義の分裂（religious_schism） → 宗教戦争[18か月後・20%]
- 審問官の暴走（inquisitor_zeal） → 改革を説く説教師[12か月後・20%]
- 聖戦の呼びかけ（holy_war_call） → 国境での小競り合い[6か月後・30%]
- 政教分離の機運（secular_reform） → 寛容令[12か月後・20%]
- 神殿の崩壊（temple_collapse） → 彗星の出現[6か月後・20%]
- 君主の改宗（conversion_ruler） → 宗教戦争[12か月後・20%]
- 新航路の発見（new_sea_route） → 交易の富が流れ込む[24か月後・50%]、交易の富が流れ込む[36か月後・35%]
- 交易の富が流れ込む（merchant_wealth） → 商人の台頭[24か月後・50%]
- 商人の台頭（merchant_rise） → 身分制議会の設置[24か月後・40%]
- 身分制議会の設置（assembly_founded） → 憲法の起草[36か月後・30%]
- 労働力の不足（labor_shortage） → 農奴の解放[24か月後・40%]
- 農奴の解放（serf_emancipation） → 身分制の動揺[12か月後・50%]
- 大飢饉（great_famine） → 重税への不満[12か月後・35%]
- 銀鉱の発見（silver_mine） → 物価の高騰[36か月後・35%]
- 物価の高騰（inflation_crisis） → 市場の暴動[6か月後・30%]
- 税制の改革案（tax_reform_proposal） → 重税への不満[12か月後・20%]
- 疫病の流行（plague_wave） → 労働力の不足[24か月後・50%]
- 大洪水（flood_great） → 大飢饉[6か月後・30%]
- 長い干ばつ（drought_long） → 大飢饉[6か月後・40%]
- 火山の噴火（volcano_erupts） → 大飢饉[12か月後・40%]
- 冷夏（cold_summer） → 大飢饉[8か月後・30%]
- 港からの疫病（epidemic_port） → 疫病の流行[6か月後・30%]
- 印刷術の伝来（printing_arrives） → 異端の広がり[12か月後・20%]
- 蒸気機関の実用化（steam_engine） → 機械化への不安[24か月後・30%]
- ラジオ放送の開始（radio_broadcast） → 国家の宣伝[12か月後・30%]
- 機械知能の夜明け（ai_dawn） → 機械化への不安[12か月後・40%]
- 航海術の進歩（sailing_chart） → 新航路の発見[24か月後・30%]

系統別の段階: 政体変更（regime_omen→regime_arc_result/regime_change）、反乱（uprising→regime_change/uprising_crushed）、前兆付きの重い出来事（event_precursor→event_occurred→連鎖の次）、暗殺・継承（leader_assassinated→leader_succession）。
