# v6.1.0 M3: 統合技術ツリー（自動生成）

ノード 568・レーン 22・列 19。正本は `js/core/civ/techtree.js`。

## ◐ 食と保存

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 火の利用（`fire_control`） | 1 | stone_tools | — | pop:cold | cap+0.04 |
| 焼成調理（`food_02`） | 2 | fire_control | — | — | health+0.0036 |
| 煮沸調理（`food_03`） | 3 | food_02 | — | — | health+0.0042 |
| 食料乾燥（`food_preservation`） | 3 | fire_control, foraging_arts | — | — | cap+0.04 |
| 燻製保存（`food_05`） | 3 | food_02 | — | — | health+0.0042 |
| 食品発酵（`food_06`） | 3 | food_02 | — | — | health+0.0042 |
| 塩蔵保存（`food_07`） | 4 | food_06 | — | — | health+0.0048 |
| 土器調理（`food_08`） | 4 | food_06 | — | — | health+0.0048 |
| 穀物の粉砕（`food_09`） | 4 | food_06 | — | — | health+0.0048 |
| 乳製品加工（`food_13`） | 4 | food_06 | — | — | health+0.0048 |
| 製粉（`food_10`） | 5 | food_09 | — | — | health+0.0054 |
| パン製造（`food_11`） | 5 | food_09 | — | — | health+0.0054 |
| 油脂の圧搾（`food_12`） | 5 | food_09 | — | — | health+0.0054 |
| 漬物（`food_14`） | 5 | food_13 | — | — | health+0.0054 |
| 地下貯蔵庫（`food_15`） | 5 | food_13 | — | — | health+0.0054 |
| 氷室（`food_16`） | 6 | food_15 | — | — | health+0.006 |
| 砂糖の精製（`food_17`） | 7 | food_16 | 規模1500 | — | health+0.0066 |
| 密封保存（`food_18`） | 8 | food_17 | 規模5000 | — | health+0.0078 |
| 缶詰（`food_19`） | 9 | food_18 | 規模8000 | — | health+0.0084 |
| 低温殺菌（`food_20`） | 9 | food_18 | 規模8000 | — | health+0.0084 |
| 冷凍保存（`food_21`） | 10 | food_20 | 規模15000 | — | health+0.009 |
| 機械式冷蔵（`food_22`） | 10 | food_20 | 規模15000 | — | health+0.009 |
| 冷凍乾燥（`food_23`） | 11 | food_22 | 規模25000 | — | health+0.0096 |
| 冷蔵輸送（`food_24`） | 11 | food_22 | 規模25000 | — | health+0.0096 |
| 精密発酵食品（`food_25`） | 12 | food_24 | 規模40000 | — | health+0.0102 |

## ❀ 農業

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 採集の管理（`foraging_arts`） | 2 | stone_tools, fire_control | — | — | cap+0.04 |
| 作物の栽培化（`agriculture`） | 3 | foraging_arts | fertile | subsist:agriculture, action:found_city | cap+0.2 |
| 種子の選別（`agri_03`） | 4 | agriculture | — | — | ind+0.0048 |
| 焼畑（`agri_04`） | 4 | agriculture | — | — | ind+0.0048 |
| 耕起農業（`agri_05`） | 4 | agriculture | — | — | ind+0.0048 |
| 灌漑（`irrigation`） | 5 | agriculture, construction | 定住 | — | cap+0.15 |
| 犂耕（`plow`） | 6 | irrigation, pastoralism | 定住 | — | cap+0.2 |
| 休耕制度（`agri_10`） | 6 | irrigation | — | — | ind+0.006 |
| 堆肥（`agri_11`） | 6 | irrigation | — | — | ind+0.006 |
| 家畜糞の肥料（`agri_12`） | 6 | irrigation | — | — | ind+0.006 |
| 果樹園（`agri_14`） | 6 | irrigation | — | — | ind+0.006 |
| 棚田（`terracing`） | 7 | plow, masonry | — | — | cap+0.08 |
| 接ぎ木（`agri_13`） | 7 | agri_12 | 規模1500 | — | ind+0.0066 |
| 輪作（`crop_rotation`） | 8 | plow, terracing | 定住 | — | cap+0.25 |
| 温室栽培（`agri_15`） | 8 | agri_14 | 規模5000 | — | ind+0.0078 |
| 品種改良（`selective_breeding`） | 9 | crop_rotation, mathematics, writing, calendar | — | — | cap+0.1 |
| 播種機（`seed_drill`） | 9 | crop_rotation, precision_tools | — | — | cap+0.1 |
| 生物的防除（`agri_19`） | 10 | seed_drill | 規模15000 | — | ind+0.009 |
| 総合的病害虫管理（`agri_20`） | 11 | agri_19 | 規模25000 | — | ind+0.0096 |
| 点滴灌漑（`agri_21`） | 11 | agri_19 | 規模25000 | — | ind+0.0096 |
| 水耕栽培（`agri_22`） | 11 | agri_19 | 規模25000 | — | ind+0.0096 |
| 精密農業（`agri_24`） | 11 | agri_19 | 規模25000 | — | ind+0.0096 |
| 農業機械化（`agri_mechanization`） | 12 | seed_drill, internal_combustion | — | — | cap+0.25 |
| 垂直農業（`agri_23`） | 12 | agri_22 | 規模40000 | — | ind+0.0102 |
| 衛星農地管理（`agri_25`） | 12 | agri_24 | 規模40000 | — | ind+0.0102 |

## ≈ 水と環境

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 井戸掘削（`water_01`） | 5 | construction | — | — | health+0.0048 |
| 貯水槽（`water_02`） | 5 | construction | — | — | health+0.0048 |
| 雨水貯留（`water_03`） | 5 | construction | — | — | health+0.0048 |
| 水路（`water_04`） | 5 | construction | — | — | health+0.0048 |
| 水道橋（`aqueduct`） | 6 | masonry, irrigation | 規模4000 | — | cap+0.06 health+0.04 |
| 堤防（`water_07`） | 6 | water_04 | — | — | health+0.0054 |
| 排水設備（`water_09`） | 6 | water_04 | — | — | health+0.0054 |
| 水のろ過（`water_11`） | 7 | water_09 | 規模1500 | — | health+0.0066 |
| 運河（`water_05`） | 8 | water_04, surveying | — | — | health+0.006 |
| ダム（`water_08`） | 8 | water_07, masonry, water_04 | 規模5000 | — | health+0.0078 |
| 雨水排水網（`water_14`） | 8 | water_11 | 規模5000 | — | health+0.0078 |
| 上下水道（`sanitation`） | 9 | medicine, aqueduct | 規模5000 | — | cap+0.1 health+0.08 |
| 流域管理（`water_18`） | 9 | water_14 | 規模8000 | — | health+0.0084 |
| 土壌保全（`water_19`） | 9 | water_14 | 規模8000 | — | health+0.0084 |
| 水道の消毒（`water_12`） | 10 | water_11, germ_theory, sanitation | 規模15000 | — | health+0.009 |
| 下水処理（`water_13`） | 10 | water_11, sanitation, germ_theory | 規模15000 | — | health+0.009 |
| 地下水涵養（`water_15`） | 10 | water_14 | 規模15000 | — | health+0.009 |
| 砂漠化防止（`water_20`） | 10 | water_19 | 規模15000 | — | health+0.009 |
| 森林再生（`water_21`） | 10 | water_19 | 規模15000 | — | health+0.009 |
| 保護区の管理（`water_23`） | 10 | water_19 | 規模15000 | — | health+0.009 |
| 海水淡水化（`water_16`） | 11 | water_15 | 規模25000 | — | health+0.0096 |
| 逆浸透膜（`water_17`） | 11 | water_15 | 規模25000 | — | health+0.0096 |
| 湿地再生（`water_22`） | 11 | water_21 | 規模25000 | — | health+0.0096 |
| 生物多様性の観測（`water_24`） | 11 | water_23 | 規模25000 | — | health+0.0096 |
| 生態系の修復（`water_25`） | 12 | water_24 | 規模40000 | — | health+0.0102 |

## ◆ 素材

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 石器加工（`stone_tools`） | 0 | — | — | — | — |
| 粘土焼成（`pottery`） | 2 | fire_control | clay | storage:pottery | cap+0.04 |
| 銅の精錬（`copper_working`） | 3 | pottery, fire_control | 規模300・cu_sn | — | — |
| 青銅（`bronze`） | 4 | copper_working, pottery | 規模400・cu_sn | unit:ranged | ind+0.1 |
| 煉瓦（`brick`） | 5 | pottery, construction | clay | — | cap+0.03 |
| 鉄の製錬（`iron`） | 5 | bronze | 規模800・iron | — | ind+0.15 cap+0.05 |
| 石灰モルタル（`mat_04`） | 6 | brick | — | — | ind+0.0054 |
| 鍛鉄（`bellows`） | 6 | iron | 規模1200 | — | ind+0.1 |
| 陶器（`mat_12`） | 6 | iron | — | — | ind+0.006 |
| ガラス（`glassmaking`） | 7 | pottery, bellows | — | — | — |
| 鋳鉄（`mat_10`） | 7 | bellows | 規模1500 | — | ind+0.0066 |
| 鋼（`steel`） | 7 | iron, bellows | 規模2000 | — | ind+0.15 |
| 磁器（`mat_13`） | 7 | mat_12 | 規模1500 | — | ind+0.0066 |
| セメント（`concrete`） | 9 | masonry, chemistry | — | — | — |
| アルミニウム精錬（`mat_15`） | 10 | concrete | 規模15000 | — | ind+0.009 |
| 電気めっき（`mat_16`） | 10 | concrete | 規模8000 | — | ind+0.0084 |
| 合成ゴム（`mat_17`） | 11 | mat_16 | 規模15000 | — | ind+0.009 |
| 合成樹脂（`mat_18`） | 11 | mat_16 | 規模15000 | — | ind+0.009 |
| 合成繊維（`mat_19`） | 11 | mat_16 | 規模15000 | — | ind+0.009 |
| ステンレス鋼（`mat_20`） | 11 | mat_16 | 規模15000 | — | ind+0.009 |
| 半導体シリコン（`mat_21`） | 12 | mat_20, chemistry, electricity | 規模25000 | — | ind+0.0096 |
| 複合材料（`mat_22`） | 12 | mat_20, mat_18 | 規模25000 | — | ind+0.0096 |
| 炭素繊維（`mat_23`） | 12 | mat_20, mat_19 | 規模25000 | — | ind+0.0096 |
| グラフェン（`mat_24`） | 13 | mat_23 | 規模40000 | — | ind+0.0102 |
| 自己修復材料（`mat_25`） | 13 | mat_23 | 規模40000 | — | ind+0.0102 |

## ▣ 建築

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 巨石建造（`bld_01`） | 4 | shelter | — | — | ind+0.0042 |
| 木造軸組（`construction`） | 4 | shelter | 規模300 | action:found_city | — |
| 日干し煉瓦建築（`bld_03`） | 5 | construction | — | — | ind+0.0048 |
| 石造建築（`masonry`） | 5 | construction | 規模600・stone | — | — |
| アーチ（`bld_05`） | 6 | masonry | — | — | ind+0.0054 |
| 格子状の街路（`bld_22`） | 6 | masonry | — | — | ind+0.0054 |
| ヴォールト（`bld_06`） | 7 | bld_05 | — | — | ind+0.006 |
| ドーム（`bld_07`） | 7 | bld_05 | — | — | ind+0.006 |
| 木造トラス（`bld_08`） | 7 | bld_05 | — | — | ind+0.006 |
| 石橋（`bld_09`） | 7 | bld_05 | — | — | ind+0.006 |
| 都市計画（`city_planning`） | 7 | roads, administration | 規模6000 | — | cap+0.05 tax+0.05 |
| 吊橋（`bld_10`） | 8 | bld_09 | 規模3000 | — | ind+0.0072 |
| トンネル掘削（`bld_17`） | 8 | bld_09 | 規模3000 | — | ind+0.0072 |
| 杭基礎（`bld_18`） | 8 | bld_09 | 規模1500 | — | ind+0.0066 |
| 鉄筋コンクリート（`bld_11`） | 10 | bld_10, concrete, iron | 規模8000 | — | ind+0.0084 |
| 耐震構造（`bld_19`） | 10 | bld_18 | 規模15000 | — | ind+0.009 |
| 耐風構造（`bld_20`） | 10 | bld_18 | 規模15000 | — | ind+0.009 |
| 地下インフラ網（`bld_23`） | 10 | bld_22 | 規模15000 | — | ind+0.009 |
| 鉄骨構造（`structural_steel`） | 11 | steel, concrete, industry | — | — | cap+0.08 |
| 高層建築（`bld_13`） | 12 | structural_steel | 規模15000 | — | ind+0.009 |
| 昇降機（`bld_14`） | 12 | structural_steel, steam_engine | 規模15000 | — | ind+0.009 |
| プレハブ建築（`bld_15`） | 12 | structural_steel | 規模15000 | — | ind+0.009 |
| スマートビル（`bld_24`） | 12 | bld_23 | 規模40000 | — | ind+0.0102 |
| 3D 造形建築（`bld_25`） | 12 | bld_23 | 規模40000 | — | ind+0.0102 |
| モジュール建築（`bld_16`） | 13 | bld_15 | 規模25000 | — | ind+0.0096 |

## ⚙ 機械

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| てこ（`mech_01`） | 3 | hafted_tools | — | — | ind+0.0042 |
| 滑車（`mech_02`） | 4 | mech_01 | — | — | ind+0.0048 |
| 車輪と車軸（`wheel`） | 5 | pottery, construction | 規模600 | — | — |
| 歯車（`mech_04`） | 6 | wheel | — | — | ind+0.0054 |
| 水車（`waterwheel`） | 6 | construction, wheel | water | — | ind+0.1 |
| ねじ（`mech_05`） | 7 | mech_04 | — | — | ind+0.006 |
| カム（`mech_06`） | 7 | mech_04 | — | — | ind+0.006 |
| 風車（`windmill`） | 7 | waterwheel | — | — | ind+0.06 |
| 金属鋳造（`mech_19`） | 7 | waterwheel | — | — | ind+0.006 |
| クランク（`mech_07`） | 8 | mech_06 | 規模1500 | — | ind+0.0066 |
| 旋盤（`mech_11`） | 8 | windmill | 規模3000 | — | ind+0.0072 |
| 精密工作（`precision_tools`） | 8 | steel, mathematics | 規模6000 | — | ind+0.12 |
| 機械式時計（`mech_08`） | 9 | mech_07 | 規模3000 | — | ind+0.0072 |
| フライス盤（`mech_12`） | 9 | mech_11 | 規模8000 | — | ind+0.0084 |
| 互換部品（`mech_14`） | 9 | precision_tools | 規模8000 | — | ind+0.0084 |
| 工場制手工業（`industry`） | 10 | steel, steam_engine, banking | 規模20000 | — | ind+0.5 |
| 粉末冶金（`mech_20`） | 10 | mech_19 | 規模15000 | — | ind+0.009 |
| 溶接（`mech_21`） | 10 | mech_19 | 規模15000 | — | ind+0.009 |
| 射出成形（`mech_22`） | 10 | mech_19 | 規模15000 | — | ind+0.009 |
| 流れ作業（`mech_16`） | 11 | industry | 規模15000 | — | ind+0.009 |
| 大量生産（`mech_17`） | 11 | industry | 規模15000 | — | ind+0.009 |
| 3D 造形（`mech_23`） | 11 | mech_22 | 規模25000 | — | ind+0.0096 |
| 微細加工（`mech_24`） | 11 | mech_22 | 規模25000 | — | ind+0.0096 |
| CNC 加工（`mech_18`） | 12 | mech_17 | 規模25000 | — | ind+0.0096 |
| デジタルツイン製造（`mech_25`） | 12 | mech_24 | 規模40000 | — | ind+0.0102 |

## ϟ エネルギー

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 薪の燃料（`energy_01`） | 2 | fire_control | — | — | ind+0.0036 |
| 木炭（`energy_02`） | 3 | energy_01 | — | — | ind+0.0048 |
| 石炭（`coal_mining`） | 7 | bronze, construction, bellows | 規模6000・coal | — | ind+0.1 |
| 蒸気機関（`steam_engine`） | 9 | coal_mining, precision_tools, iron | 規模15000 | — | ind+0.25 |
| 水力タービン（`energy_06`） | 10 | steam_engine | 規模8000 | — | ind+0.0084 |
| 水力発電（`energy_05`） | 11 | steam_engine, energy_06 | 規模15000 | — | ind+0.009 |
| 内燃機関（`internal_combustion`） | 11 | industry, chemistry, steel | — | — | ind+0.15 |
| 発電機（`electricity`） | 11 | industry, mech_08, steel | 規模40000 | — | ind+0.3 |
| 火力発電（`energy_11`） | 11 | energy_06 | 規模15000 | — | ind+0.009 |
| 太陽熱（`energy_13`） | 11 | energy_06 | 規模15000 | — | ind+0.009 |
| 風力発電（`energy_07`） | 12 | energy_06, electricity | 規模25000 | — | ind+0.0096 |
| 交流送電（`electric_grid`） | 12 | electricity, industry | — | — | ind+0.2 |
| 原子力発電（`nuclear`） | 12 | electricity, calculus | 規模100000 | action:nuclear_program | ind+0.1 |
| 太陽光発電（`energy_14`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| 地熱発電（`energy_15`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| バイオ燃料（`energy_16`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| 燃料電池（`energy_17`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| リチウムイオン電池（`energy_18`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| 蓄電システム（`energy_19`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| 揚水発電（`energy_20`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| スマートグリッド（`energy_21`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| 需要調整（`energy_22`） | 12 | energy_13 | 規模25000 | — | ind+0.0096 |
| 水素エネルギー（`energy_23`） | 13 | energy_22 | 規模40000 | — | ind+0.0102 |
| 長時間蓄電（`energy_24`） | 13 | energy_22 | 規模40000 | — | ind+0.0102 |
| 核融合発電（`fusion_power`） | 14 | nuclear, machine_learning | — | — | ind+0.2 |

## ➤ 交通

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| そり（`trans_01`） | 2 | cordage | — | — | trade+0.0036 |
| 駄獣輸送（`trans_25`） | 3 | trans_01 | — | — | trade+0.0048 |
| 帆船（`shipbuilding`） | 5 | seafaring, construction | coast | unit:navy | trade+0.05 |
| 荷車（`cart`） | 6 | wheel, pastoralism | — | — | trade+0.05 |
| 道路網（`roads`） | 6 | construction, wheel | 規模1000 | trade:land_long | trade+0.08 |
| 舗装道路（`trans_06`） | 7 | roads | 規模1500 | — | trade+0.0066 |
| 街道と橋（`trans_07`） | 7 | roads | 規模1500 | — | trade+0.0066 |
| 運河輸送（`trans_08`） | 7 | roads | 規模1500 | — | trade+0.0066 |
| 海図航法（`navigation`） | 7 | calendar, mathematics, shipbuilding | — | move:ocean | — |
| 磁針航法（`trans_10`） | 7 | roads | 規模1500 | — | trade+0.0066 |
| 駅伝（`trans_11`） | 7 | roads | — | — | trade+0.006 |
| 航路の開拓（`ocean_sailing`） | 8 | navigation, harbor | — | — | trade+0.12 |
| 馬車（`trans_12`） | 8 | trans_11 | 規模1500 | — | trade+0.0066 |
| 自転車（`trans_15`） | 9 | trans_12 | 規模8000 | — | trade+0.0084 |
| 蒸気機関車（`railway`） | 10 | steam_engine, steel | — | trade:rail | trade+0.2 cap+0.05 |
| 蒸気船（`steamship`） | 10 | steam_engine, shipbuilding | — | — | trade+0.15 |
| 気動車（`trans_19`） | 10 | trans_15 | 規模15000 | — | trade+0.009 |
| 地下鉄（`trans_20`） | 10 | trans_15 | 規模15000 | — | trade+0.009 |
| 高速鉄道（`trans_21`） | 11 | trans_20 | 規模25000 | — | trade+0.0096 |
| ジェット旅客機（`trans_22`） | 11 | trans_20, mat_15 | 規模25000 | — | trade+0.0096 |
| 衛星測位（`trans_23`） | 11 | trans_20 | 規模25000 | — | trade+0.0096 |
| 自動車（`motor_vehicle`） | 12 | internal_combustion, roads | — | — | trade+0.1 |
| 自動運転（`trans_24`） | 12 | trans_23 | 規模40000 | — | trade+0.0102 |
| 航空機（`aviation`） | 13 | internal_combustion, precision_tools, motor_vehicle | — | unit:air | — |
| コンテナ輸送（`trans_18`） | 13 | motor_vehicle | 規模25000 | — | trade+0.0096 |

## ✎ 通信

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 身振りと記号（`symbol_marks`） | 3 | oral_tradition, counting | — | — | — |
| 粘土板の記録（`record_keeping`） | 4 | pottery, symbol_marks | 規模800・定住 | admin:records | learn+0.05 |
| 文字（`writing`） | 5 | record_keeping | 規模1000・定住 | action:covert_op | learn+0.12 |
| パピルスと羊皮紙（`comm_04`） | 5 | record_keeping | — | — | learn+0.006 |
| 紙（`papermaking`） | 6 | writing | 規模3000 | — | learn+0.1 |
| 写本（`comm_06`） | 6 | comm_04 | 規模1500 | — | learn+0.0066 |
| 手旗通信（`comm_12`） | 6 | comm_04 | 規模1500 | — | learn+0.0066 |
| 木版印刷（`comm_07`） | 7 | comm_06, papermaking | 規模3000 | — | learn+0.0072 |
| 郵便（`postal_system`） | 7 | roads, writing, administration | — | admin:courier | — |
| 活字印刷（`printing`） | 8 | papermaking, mat_10 | 規模5000 | — | learn+0.2 |
| 印刷機（`comm_09`） | 8 | comm_07 | 規模5000 | — | learn+0.0078 |
| 新聞（`newspapers`） | 9 | printing, writing | — | — | learn+0.06 |
| 電話（`comm_14`） | 10 | comm_12 | 規模15000 | — | learn+0.009 |
| 電信（`telegraph`） | 12 | electricity | — | — | — |
| ラジオ（`radio`） | 13 | telegraph, electric_grid | — | — | learn+0.1 trade+0.04 |
| テレビ（`comm_16`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| 通信衛星（`satellites`） | 14 | ballistic_missile, computing | — | space:satellite | trade+0.05 |
| 光ファイバー（`comm_18`） | 14 | radio, glassmaking, comm_14 | 規模25000 | — | learn+0.0096 |
| パケット通信（`comm_19`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| インターネット（`comm_20`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| 電子メール（`comm_21`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| 携帯通信（`comm_22`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| ビデオ会議（`comm_23`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| 交流サイト（`comm_24`） | 14 | radio | 規模25000 | — | learn+0.0096 |
| 分散型通信網（`comm_25`） | 15 | comm_24 | 規模40000 | — | learn+0.0102 |

## ∑ 数理と観測

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 数（`counting`） | 2 | stone_tools | — | — | learn+0.05 |
| 位取り記数（`sci_02`） | 4 | counting | — | — | learn+0.0054 |
| ゼロ（`sci_03`） | 5 | sci_02 | — | — | learn+0.006 |
| そろばん（`sci_04`） | 5 | sci_02 | — | — | learn+0.006 |
| 暦（`calendar`） | 5 | record_keeping, counting | 定住 | — | — |
| 幾何学（`mathematics`） | 6 | writing, counting | — | — | learn+0.05 |
| 代数学（`sci_06`） | 7 | mathematics | — | — | learn+0.006 |
| 度量衡（`weights_measures`） | 7 | counting, administration | — | — | trade+0.04 |
| 機械時計の計時（`sci_15`） | 7 | calendar | 規模3000 | — | learn+0.0072 |
| 三角法（`sci_07`） | 8 | sci_06, mathematics | 規模1500 | — | learn+0.0066 |
| 微積分（`calculus`） | 8 | mathematics, writing, calendar | — | — | — |
| 振り子時計（`sci_16`） | 8 | sci_15 | 規模5000 | — | learn+0.0078 |
| 望遠鏡（`optics`） | 8 | glassmaking, mathematics | — | — | — |
| 確率論（`sci_09`） | 9 | sci_07, sci_06 | 規模5000 | — | learn+0.0078 |
| 顕微鏡（`sci_18`） | 9 | optics, glassmaking | 規模5000 | — | learn+0.0078 |
| 温度計（`sci_19`） | 9 | optics, glassmaking | 規模5000 | — | learn+0.0078 |
| 気圧計（`sci_20`） | 9 | optics, glassmaking | 規模5000 | — | learn+0.0078 |
| 科学的方法（`scientific_method`） | 9 | mathematics, writing, calendar, printing, sci_06 | — | — | learn+0.15 |
| 統計学（`statistics`） | 10 | mathematics, bureaucracy, scientific_method, sci_09, gov_05 | — | — | tax+0.04 |
| 標準単位（`sci_13`） | 10 | weights_measures, scientific_method | 規模8000 | — | learn+0.0084 |
| 分光分析（`sci_21`） | 10 | sci_20, optics, chemistry | 規模15000 | — | learn+0.009 |
| 対照実験（`sci_23`） | 10 | scientific_method | 規模8000 | — | learn+0.0084 |
| 査読（`sci_24`） | 10 | scientific_method, printing | 規模8000 | — | learn+0.0084 |
| 数理論理（`sci_11`） | 11 | statistics, sci_06 | 規模15000 | — | learn+0.009 |
| 計算機シミュレーション（`sci_25`） | 11 | sci_24, calculus | 規模25000 | — | learn+0.0096 |

## ✚ 医療

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 薬草（`herbalism`） | 3 | foraging_arts | — | — | health+0.03 |
| 医療の記録（`medicine`） | 6 | herbalism, writing | — | — | health+0.05 |
| 人体の観察（`anatomy`） | 7 | medicine, mathematics, writing, calendar | — | — | — |
| 病院（`med_04`） | 7 | medicine | — | — | health+0.006 |
| 隔離と検疫（`quarantine`） | 7 | medicine, harbor | — | — | health+0.04 |
| 公衆衛生（`med_06`） | 8 | quarantine | 規模3000 | — | health+0.0072 |
| 種痘（`med_07`） | 9 | med_06 | 規模5000 | — | health+0.0078 |
| 細菌学（`germ_theory`） | 9 | optics, chemistry, anatomy | — | — | health+0.12 |
| ワクチン（`vaccination`） | 10 | germ_theory | — | — | health+0.1 cap+0.05 |
| 麻酔（`med_09`） | 10 | med_07, chemistry | 規模8000 | — | health+0.0084 |
| 消毒（`med_10`） | 10 | med_07 | 規模8000 | — | health+0.0084 |
| 微生物検査（`med_12`） | 10 | germ_theory | 規模15000 | — | health+0.009 |
| 血液型判定（`med_14`） | 10 | germ_theory | 規模15000 | — | health+0.009 |
| 輸血（`med_15`） | 10 | germ_theory | 規模15000 | — | health+0.009 |
| X 線撮影（`med_16`） | 10 | germ_theory | 規模15000 | — | health+0.009 |
| 抗生物質（`antibiotics`） | 11 | germ_theory, chemistry, industry | — | — | health+0.12 cap+0.05 |
| CT 検査（`med_18`） | 11 | med_16 | 規模25000 | — | health+0.0096 |
| MRI 検査（`med_19`） | 11 | med_16 | 規模25000 | — | health+0.0096 |
| 臓器移植（`med_20`） | 11 | med_16, med_15, med_10 | 規模25000 | — | health+0.0096 |
| 人工透析（`med_21`） | 11 | med_16, med_15 | 規模25000 | — | health+0.0096 |
| 生殖補助（`med_22`） | 11 | med_16 | 規模25000 | — | health+0.0096 |
| 遠隔医療（`med_23`） | 11 | med_16 | 規模25000 | — | health+0.0096 |
| 超音波検査（`med_17`） | 12 | med_16, electricity | 規模25000 | — | health+0.0096 |
| 個別化医療（`med_24`） | 12 | med_23 | 規模40000 | — | health+0.0102 |
| 再生医療（`med_25`） | 12 | med_23 | 規模40000 | — | health+0.0102 |

## ❦ 生命

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 微生物の利用（`bio_01`） | 2 | fire_control | — | — | health+0.0042 |
| 作物の選抜（`bio_02`） | 4 | bio_01 | — | — | health+0.0054 |
| 家畜の選抜（`bio_03`） | 4 | bio_01 | — | — | health+0.0054 |
| 遺伝の法則（`bio_04`） | 10 | bio_03, scientific_method, bio_02 | 規模8000 | — | health+0.0084 |
| 染色体説（`bio_05`） | 11 | bio_04, sci_18 | 規模15000 | — | health+0.009 |
| DNA 構造の解明（`bio_06`） | 12 | bio_05, chemistry | 規模25000 | — | health+0.0096 |
| 組換え DNA（`bio_07`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| 塩基配列解析（`bio_08`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| PCR 法（`bio_09`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| ゲノム解析（`bio_10`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| 遺伝子工学（`bio_11`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| 改変微生物（`bio_14`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| 組織培養（`bio_16`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| クローン増殖（`bio_17`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| 生物試料の凍結（`bio_18`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| 幹細胞培養（`bio_19`） | 12 | bio_05 | 規模25000 | — | health+0.0096 |
| ゲノム編集（`bio_12`） | 13 | bio_11 | 規模40000 | — | health+0.0102 |
| 合成生物学（`bio_13`） | 13 | bio_11 | 規模40000 | — | health+0.0102 |
| 精密発酵（`bio_15`） | 13 | bio_14 | 規模40000 | — | health+0.0102 |
| オルガノイド（`bio_20`） | 13 | bio_19 | 規模40000 | — | health+0.0102 |
| 培養肉（`bio_21`） | 13 | bio_19 | 規模40000 | — | health+0.0102 |
| mRNA 技術（`bio_22`） | 13 | bio_19, bio_11 | 規模40000 | — | health+0.0102 |
| 遺伝子治療（`bio_23`） | 13 | bio_19 | 規模40000 | — | health+0.0102 |
| 細胞治療（`bio_24`） | 13 | bio_19 | 規模40000 | — | health+0.0102 |
| 人工細胞（`bio_25`） | 13 | bio_19 | 規模40000 | — | health+0.0102 |

## ⚗ 化学

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 鉱物顔料（`chem_02`） | 3 | fire_control | — | — | ind+0.0048 |
| 天然染料（`chem_03`） | 3 | fire_control | — | — | ind+0.0048 |
| なめし（`chem_04`） | 3 | fire_control | — | — | ind+0.0048 |
| 石鹸（`chem_01`） | 4 | fire_control | — | — | ind+0.0054 |
| 蒸留（`chem_05`） | 6 | chem_04 | 規模1500 | — | ind+0.0066 |
| 酸とアルカリ（`chem_06`） | 6 | chem_04 | 規模1500 | — | ind+0.0066 |
| 化学の体系（`chemistry`） | 8 | glassmaking, mathematics, writing, calendar | 規模8000 | — | ind+0.1 health+0.03 |
| 元素周期表（`chem_08`） | 9 | chemistry | 規模8000 | — | ind+0.0084 |
| 硫酸（`chem_11`） | 9 | chemistry | 規模8000 | — | ind+0.0084 |
| 工業電解（`chem_09`） | 10 | chem_08, chemistry | 規模15000 | — | ind+0.009 |
| アンモニア合成（`chem_10`） | 10 | chem_08 | 規模15000 | — | ind+0.009 |
| 合成染料（`chem_12`） | 10 | chem_11 | 規模15000 | — | ind+0.009 |
| 石油精製（`petroleum`） | 10 | chemistry, bronze, construction | coal | — | ind+0.1 |
| 石油化学（`chem_14`） | 10 | chem_11 | 規模15000 | — | ind+0.009 |
| 化学肥料（`fertilizer`） | 10 | selective_breeding, chemistry | — | — | cap+0.3 |
| 高分子化学（`chem_16`） | 10 | chem_11 | 規模15000 | — | ind+0.009 |
| 触媒（`chem_17`） | 10 | chem_11 | 規模15000 | — | ind+0.009 |
| クロマトグラフィー（`chem_18`） | 10 | chem_11 | 規模15000 | — | ind+0.009 |
| 膜分離（`chem_19`） | 11 | chem_18 | 規模25000 | — | ind+0.0096 |
| 工業バイオプロセス（`chem_20`） | 11 | chem_18 | 規模25000 | — | ind+0.0096 |
| グリーンケミストリー（`chem_21`） | 11 | chem_18 | 規模25000 | — | ind+0.0096 |
| 溶媒の再生（`chem_22`） | 11 | chem_18 | 規模25000 | — | ind+0.0096 |
| 低炭素プロセス（`chem_23`） | 12 | chem_22 | 規模40000 | — | ind+0.0102 |
| 難分解物質の分解（`chem_24`） | 12 | chem_22 | 規模40000 | — | ind+0.0102 |
| CO2 回収・利用（`chem_25`） | 12 | chem_22 | 規模40000 | — | ind+0.0102 |

## ▤ 計算機

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 機械式計算機（`digi_01`） | 8 | mathematics, mech_04, sci_06 | 規模5000 | — | learn+0.0078 |
| パンチカード（`digi_02`） | 10 | digi_01 | 規模15000 | — | learn+0.009 |
| アナログ計算機（`digi_03`） | 10 | digi_01 | 規模15000 | — | learn+0.009 |
| プログラム内蔵方式（`digi_05`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| トランジスタ（`digi_06`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 集積回路（`digi_07`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| マイクロプロセッサ（`digi_08`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 半導体メモリ（`digi_09`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 基本ソフト（`digi_10`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| プログラミング言語（`digi_11`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 関係データベース（`digi_12`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 計算機ネットワーク（`digi_13`） | 11 | digi_03, comm_14 | 規模25000 | — | learn+0.0096 |
| 公開鍵暗号（`digi_14`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 情報セキュリティ（`digi_15`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| クラウド（`digi_16`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 分散計算（`digi_17`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 仮想化（`digi_18`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| 公開ソフトウェア（`digi_19`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| スマートフォン（`digi_20`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| ビッグデータ解析（`digi_23`） | 11 | digi_03 | 規模25000 | — | learn+0.0096 |
| デジタル計算機（`computing`） | 12 | electricity, calculus, precision_tools | — | — | learn+0.15 ind+0.1 |
| エッジ計算（`digi_21`） | 12 | digi_20 | 規模40000 | — | learn+0.0102 |
| ブロックチェーン（`digi_22`） | 12 | digi_20 | 規模40000 | — | learn+0.0102 |
| データ統合基盤（`digi_24`） | 12 | digi_23 | 規模40000 | — | learn+0.0102 |
| 秘匿計算（`digi_25`） | 12 | digi_23 | 規模40000 | — | learn+0.0102 |

## ◎ 知能

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| フィードバック制御（`ai_01`） | 12 | electricity, mech_08 | 規模15000 | — | learn+0.009 |
| サーボ機構（`ai_02`） | 12 | electricity | 規模15000 | — | learn+0.009 |
| 自動制御（`ai_03`） | 12 | electricity | 規模15000 | — | learn+0.009 |
| 産業用ロボット（`ai_04`） | 13 | ai_03, ai_01 | 規模25000 | — | learn+0.0096 |
| 機械視覚（`ai_05`） | 13 | ai_03 | 規模25000 | — | learn+0.0096 |
| エキスパートシステム（`ai_06`） | 13 | ai_03 | 規模25000 | — | learn+0.0096 |
| ニューラルネット（`ai_07`） | 13 | ai_03, statistics | 規模25000 | — | learn+0.0096 |
| 機械学習（`machine_learning`） | 13 | computing, statistics | — | — | learn+0.06 |
| 深層学習（`ai_09`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 強化学習（`ai_10`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 言語処理（`ai_11`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 音声認識（`ai_12`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 画像認識（`ai_13`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 推薦システム（`ai_14`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 協働ロボット（`ai_15`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 自律移動ロボット（`ai_16`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 医療支援ロボット（`ai_17`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 農業ロボット（`ai_18`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 物流ロボット（`ai_19`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 生成 AI（`ai_20`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 複合感覚 AI（`ai_21`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| AI エージェント（`ai_22`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| ニューロモーフィック計算（`ai_23`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 汎用ロボット制御（`ai_24`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |
| 自律型科学研究（`ai_25`） | 14 | ai_07 | 規模40000 | — | learn+0.0102 |

## ¤ 経済

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 物々交換（`barter_networks`） | 2 | cordage, oral_tradition | — | treaty:nonaggression | — |
| 共通尺度の交易（`trade_routes`） | 3 | barter_networks | — | treaty:trade, action:impose_sanctions | trade+0.1 |
| 貨幣制度（`markets`） | 5 | trade_routes, record_keeping | 規模1500・定住 | — | trade+0.08 tax+0.05 |
| 金属貨幣（`coinage`） | 8 | bronze, weights_measures | 規模2000 | econ:coinage | tax+0.2 trade+0.1 |
| 信用取引（`econ_05`） | 9 | coinage, markets, writing | 規模1500 | — | trade+0.0066 |
| 銀行（`banking`） | 9 | coinage, mathematics | 規模8000 | econ:credit | tax+0.25 ind+0.05 |
| 複式簿記（`econ_07`） | 10 | econ_05, writing | 規模3000 | — | trade+0.0072 |
| 為替手形（`credit_notes`） | 10 | banking, writing | — | — | trade+0.08 |
| 株式会社（`joint_stock`） | 10 | banking, law | — | — | ind+0.1 |
| 保険（`insurance`） | 11 | banking, statistics | — | — | trade+0.05 |
| 株式市場（`econ_11`） | 11 | joint_stock | 規模8000 | — | trade+0.0084 |
| 中央銀行（`central_bank`） | 11 | banking, bureaucracy, statistics | — | — | tax+0.05 |
| 紙幣（`econ_13`） | 11 | credit_notes, coinage, papermaking | 規模5000 | — | trade+0.0078 |
| 不換紙幣（`econ_14`） | 12 | econ_13 | 規模15000 | — | trade+0.009 |
| 有限責任（`econ_15`） | 12 | econ_13, joint_stock, law | 規模8000 | — | trade+0.0084 |
| 協同組合（`econ_16`） | 12 | econ_13 | 規模8000 | — | trade+0.0084 |
| 労働組合（`econ_17`） | 12 | econ_13 | 規模8000 | — | trade+0.0084 |
| 市場経済（`econ_20`） | 12 | econ_13, markets | 規模8000 | — | trade+0.0084 |
| 官民連携（`econ_18`） | 13 | econ_17 | 規模15000 | — | trade+0.009 |
| 福祉経済（`econ_19`） | 13 | econ_17 | 規模15000 | — | trade+0.009 |
| 計画経済（`econ_21`） | 13 | econ_20, gov_05 | 規模15000 | — | trade+0.009 |
| 混合経済（`econ_22`） | 13 | econ_20 | 規模15000 | — | trade+0.009 |
| 国有企業（`econ_23`） | 13 | econ_20 | 規模15000 | — | trade+0.009 |
| 循環型経済（`econ_24`） | 14 | econ_23, fertilizer | 規模25000 | — | trade+0.0096 |
| デジタル経済（`econ_25`） | 14 | econ_23 | 規模25000 | — | trade+0.0096 |

## ⚖ 統治

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 契約（`diplomacy`） | 6 | writing, kin_council | — | treaty:alliance | — |
| 成文法（`law`） | 7 | administration | — | polity:republic | tax+0.05 |
| 裁判（`gov_02`） | 7 | administration | — | — | tax+0.006 |
| 戸籍（`census`） | 7 | administration, counting | — | — | tax+0.06 |
| 土地台帳（`surveying`） | 7 | mathematics, construction | — | admin:land_survey | — |
| 徴税（`tax_system`） | 7 | administration, record_keeping | — | policy:tax_high | tax+0.1 |
| 国勢調査（`gov_05`） | 8 | census | 規模5000 | — | tax+0.0078 |
| 官僚制（`bureaucracy`） | 8 | law, census, tax_system | 規模8000 | polity:empire | tax+0.3 |
| 能力による登用（`civil_service`） | 9 | bureaucracy, papermaking | — | — | tax+0.08 learn+0.05 |
| 公文書館（`gov_10`） | 9 | bureaucracy, papermaking | 規模3000 | — | tax+0.0072 |
| 立憲政治（`constitutionalism`） | 9 | law, printing | — | — | — |
| 公教育行政（`public_education`） | 9 | printing, bureaucracy | — | — | learn+0.15 |
| 議会（`parliament`） | 10 | constitutionalism | — | policy:parliament | tax+0.04 |
| 三権分立（`gov_13`） | 10 | constitutionalism | 規模8000 | — | tax+0.0084 |
| 司法の独立（`gov_14`） | 10 | constitutionalism | 規模8000 | — | tax+0.0084 |
| 選挙（`gov_15`） | 10 | constitutionalism | 規模8000 | — | tax+0.0084 |
| 連邦制（`gov_17`） | 10 | constitutionalism | 規模8000 | — | tax+0.0084 |
| 地方自治（`gov_18`） | 10 | constitutionalism, bureaucracy | 規模8000 | — | tax+0.0084 |
| 普通選挙（`gov_16`） | 11 | gov_15, edu_10 | 規模15000 | — | tax+0.009 |
| 国家予算（`gov_19`） | 11 | constitutionalism, tax_system, econ_07 | 規模8000 | — | tax+0.0084 |
| 公的統計（`gov_20`） | 12 | gov_19, statistics, gov_05 | 規模15000 | — | tax+0.009 |
| 社会保険（`gov_21`） | 12 | gov_19, insurance | 規模15000 | — | tax+0.009 |
| 年金（`gov_22`） | 12 | gov_19 | 規模15000 | — | tax+0.009 |
| 国際機関（`gov_24`） | 13 | public_education, telegraph, diplomacy | 規模25000 | — | tax+0.0096 |
| 電子政府（`gov_25`） | 13 | public_education, gov_20 | 規模25000 | — | tax+0.0096 |

## ✦ 思想

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 神授王権（`ideo_01`） | 7 | administration | — | — | learn+0.006 |
| 徳治思想（`ideo_02`） | 7 | administration, writing | — | — | learn+0.006 |
| 法治思想（`ideo_03`） | 7 | administration | — | — | learn+0.006 |
| 古典共和主義（`ideo_04`） | 7 | administration | — | — | learn+0.006 |
| 立憲主義（`ideo_05`） | 8 | ideo_04 | 規模5000 | — | learn+0.0078 |
| 自由主義（`ideo_06`） | 9 | ideo_05 | 規模8000 | — | learn+0.0084 |
| 保守主義（`ideo_07`） | 9 | ideo_05 | 規模8000 | — | learn+0.0084 |
| 民族主義（`ideo_08`） | 9 | ideo_05 | 規模8000 | — | learn+0.0084 |
| 階級闘争論（`ideo_10`） | 10 | ideo_08 | 規模15000 | — | learn+0.009 |
| 共産主義（`ideo_11`） | 10 | ideo_08 | 規模15000 | — | learn+0.009 |
| 社会民主主義（`ideo_12`） | 10 | ideo_08 | 規模15000 | — | learn+0.009 |
| 無政府主義（`ideo_13`） | 10 | ideo_08, newspapers | 規模15000 | — | learn+0.009 |
| 宗教民主主義（`ideo_16`） | 10 | ideo_08, ideo_07 | 規模15000 | — | learn+0.009 |
| 市民的民族主義（`ideo_18`） | 10 | ideo_08 | 規模15000 | — | learn+0.009 |
| 世界市民主義（`ideo_24`） | 10 | ideo_08, ideo_06 | 規模15000 | — | learn+0.009 |
| 社会主義（`ideo_09`） | 11 | ideo_08, industry, newspapers | 規模15000 | — | learn+0.009 |
| 女性解放思想（`ideo_20`） | 11 | ideo_08, ideo_06, edu_10 | 規模15000 | — | learn+0.009 |
| 能力主義（`ideo_23`） | 11 | ideo_08, edu_08, edu_10 | 規模15000 | — | learn+0.009 |
| 共同体主義（`ideo_25`） | 11 | ideo_24, ideo_08, ideo_06 | 規模25000 | — | learn+0.0096 |
| 自由至上主義（`ideo_17`） | 12 | ideo_16, ideo_06, econ_11 | 規模25000 | — | learn+0.0096 |
| 環境主義（`ideo_21`） | 12 | ideo_20, statistics, industry | 規模25000 | — | learn+0.0096 |
| 専門家統治論（`ideo_22`） | 12 | ideo_20, statistics, edu_07 | 規模25000 | — | learn+0.0096 |
| 労働組合主義（`ideo_14`） | 13 | ideo_08, econ_17 | 規模15000 | — | learn+0.009 |
| 職能代表主義（`ideo_15`） | 13 | ideo_08, econ_17, gov_19 | 規模15000 | — | learn+0.009 |
| 反植民地主義（`ideo_19`） | 13 | ideo_18, ideo_08, telegraph | 規模25000 | — | learn+0.0096 |

## ❖ 知と学び

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 口承（`oral_tradition`） | 1 | stone_tools | — | — | learn+0.06 |
| 地域の共同体組織（`edu_24`） | 3 | oral_tradition | — | — | learn+0.0048 |
| 徒弟制（`edu_02`） | 4 | oral_tradition, stone_tools | — | — | learn+0.0054 |
| 書記の養成（`administration`） | 6 | writing, kin_council | 規模1500 | polity:kingdom, admin:officials | tax+0.25 |
| 学校（`edu_03`） | 7 | edu_02, writing, administration | — | — | learn+0.006 |
| 図書館（`edu_05`） | 7 | administration, writing | — | — | learn+0.006 |
| 大学（`edu_07`） | 8 | edu_05, edu_03 | 規模1500 | — | learn+0.0066 |
| 翻訳機関（`edu_21`） | 8 | edu_05, writing | 規模1500 | — | learn+0.0066 |
| アカデミー（`edu_06`） | 9 | edu_05, edu_07 | 規模3000 | — | learn+0.0072 |
| 科挙（`edu_08`） | 9 | edu_07, administration, papermaking | 規模3000 | — | learn+0.0072 |
| 特許（`edu_22`） | 9 | edu_21 | 規模5000 | — | learn+0.0078 |
| 職業教育（`edu_09`） | 10 | edu_08 | 規模8000 | — | learn+0.0084 |
| 義務教育（`edu_10`） | 10 | edu_08, edu_03, printing | 規模8000 | — | learn+0.0084 |
| 識字運動（`edu_11`） | 10 | edu_08 | 規模8000 | — | learn+0.0084 |
| 学会（`edu_13`） | 10 | edu_08, edu_06 | 規模5000 | — | learn+0.0078 |
| 博物館（`edu_14`） | 10 | edu_08, edu_06 | 規模5000 | — | learn+0.0078 |
| 公文書の保存（`edu_15`） | 10 | edu_08, gov_10, papermaking | 規模5000 | — | learn+0.0078 |
| 著作権（`edu_23`） | 10 | edu_22, printing | 規模8000 | — | learn+0.0084 |
| 標準課程（`edu_16`） | 11 | edu_15, edu_10 | 規模15000 | — | learn+0.009 |
| 通信教育（`edu_17`） | 11 | edu_15, postal_system | 規模15000 | — | learn+0.009 |
| 大衆出版（`edu_20`） | 11 | edu_15, comm_09 | 規模8000 | — | learn+0.0084 |
| 国際学術協力（`edu_25`） | 11 | edu_24, edu_13 | 規模15000 | — | learn+0.009 |
| 公的研究機関（`edu_12`） | 12 | edu_11, edu_13, gov_19 | 規模15000 | — | learn+0.009 |
| 公開教材（`edu_18`） | 12 | edu_17 | 規模25000 | — | learn+0.0096 |
| デジタル教育（`edu_19`） | 12 | edu_17, edu_16 | 規模25000 | — | learn+0.0096 |

## ✧ 先端

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 商用核融合（`future_01`） | 12 | electricity | 規模40000 | — | ind+0.0102 |
| 高度分解（`future_09`） | 12 | electricity, chem_17 | 規模40000 | — | ind+0.0102 |
| CO2 直接回収（`future_10`） | 12 | electricity, chem_19 | 規模40000 | — | ind+0.0102 |
| 誤り耐性量子計算（`future_14`） | 12 | electricity, digi_07, sci_11 | 規模40000 | — | ind+0.0102 |
| 脳型計算（`future_17`） | 12 | electricity, digi_07 | 規模40000 | — | ind+0.0102 |
| 脳機械接続（`future_18`） | 12 | electricity | 規模40000 | — | ind+0.0102 |
| 次世代遺伝子治療（`future_19`） | 12 | electricity | 規模40000 | — | ind+0.0102 |
| 人工細胞プログラム（`future_20`） | 12 | electricity | 規模40000 | — | ind+0.0102 |
| 臓器の印刷（`future_21`） | 12 | electricity, mech_23 | 規模40000 | — | ind+0.0102 |
| 宇宙資源採掘（`future_25`） | 12 | electricity | 規模40000 | — | ind+0.0102 |
| 次世代原子炉（`future_02`） | 13 | electricity, nuclear, mat_22 | 規模40000 | — | ind+0.0102 |
| 全固体電池（`future_03`） | 13 | electricity, energy_18 | 規模40000 | — | ind+0.0102 |
| ナトリウムイオン電池（`future_04`） | 13 | electricity, energy_18 | 規模40000 | — | ind+0.0102 |
| 分散型電力網（`future_05`） | 13 | electricity, energy_21, energy_19 | 規模40000 | — | ind+0.0102 |
| 次世代蓄電（`future_06`） | 13 | electricity, energy_19 | 規模40000 | — | ind+0.0102 |
| リチウム直接抽出（`future_07`） | 13 | electricity, energy_18, chem_19 | 規模40000 | — | ind+0.0102 |
| 放射冷却材料（`future_08`） | 13 | electricity, mat_22, energy_13 | 規模40000 | — | ind+0.0102 |
| 人工光合成（`future_11`） | 13 | electricity, chem_17, energy_14 | 規模40000 | — | ind+0.0102 |
| グリーン水素（`future_12`） | 13 | electricity, energy_14 | 規模40000 | — | ind+0.0102 |
| 高温超伝導送電（`future_13`） | 13 | electricity, electric_grid, mat_22 | 規模40000 | — | ind+0.0102 |
| 海洋エネルギー（`future_22`） | 13 | electricity, energy_06, energy_19 | 規模40000 | — | ind+0.0102 |
| 宇宙太陽光発電（`future_23`） | 13 | electricity, energy_14 | 規模40000 | — | ind+0.0102 |
| 量子通信網（`future_15`） | 15 | electricity, comm_18 | 規模40000 | — | ind+0.0102 |
| 光計算（`future_16`） | 15 | electricity, digi_07, comm_18 | 規模40000 | — | ind+0.0102 |
| 軌道上製造（`future_24`） | 15 | electricity, satellites, mech_23 | 規模40000 | — | ind+0.0102 |

## ⚔ 軍事

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 狩猟具（`hunting_weapons`） | 3 | hafted_tools | — | — | off+0.02 |
| 弓（`bow`） | 3 | hafted_tools, cordage | — | unit:ranged | off+0.03 |
| 騎乗（`horse_riding`） | 4 | pastoralism | 規模200 | unit:cavalry, pop:steppe | — |
| 青銅武器（`bronze_weapons`） | 5 | bronze | — | unit:ranged | off+0.2 |
| 城壁（`fortification`） | 6 | masonry | 規模500 | action:build_fortification, unit:garrison | def+0.1 |
| 戦闘馬車（`chariot`） | 6 | wheel, horse_riding, bronze_weapons | — | — | off+0.1 |
| 騎兵（`cavalry`） | 6 | horse_riding, bronze_weapons | — | unit:cavalry | off+0.3 |
| 鉄武器（`iron_weapons`） | 6 | iron, bronze_weapons | — | — | off+0.35 |
| 攻城兵器（`siege_engines`） | 7 | iron_weapons, construction | — | — | off+0.05 |
| 兵站（`military_logistics`） | 7 | roads, administration | — | war:far | — |
| 海戦術（`naval_warfare`） | 7 | shipbuilding, iron_weapons | — | war:naval | off+0.05 |
| 弩（`crossbow`） | 7 | bow, iron_weapons | — | unit:ranged | off+0.04 |
| 常備軍（`standing_army`） | 8 | administration, iron_weapons, tax_system | — | — | off+0.08 def+0.04 |
| 板金鎧（`plate_armor`） | 8 | steel, iron_weapons | — | — | def+0.05 off+0.02 |
| 火薬（`gunpowder`） | 9 | steel, mathematics, chemistry | 規模8000 | unit:firearms | off+0.8 |
| 銃（`firearms`） | 10 | gunpowder, precision_tools | — | — | off+0.1 |
| 火砲（`artillery`） | 10 | gunpowder, bellows | — | — | off+0.1 def+0.03 |
| 徴兵制（`conscription`） | 10 | standing_army, public_education | — | army:conscription | off+0.08 |
| 施条銃（`rifled_arms`） | 11 | firearms, precision_tools | — | — | off+0.1 |
| 槍と銃の連携（`pike_and_shot`） | 11 | firearms, standing_army | — | — | off+0.06 def+0.03 |
| 榴弾砲・野砲（`howitzer`） | 11 | artillery, steel, industry | — | — | off+0.06 def+0.02 |
| 戦列艦（`ship_of_the_line`） | 11 | ocean_sailing, artillery, naval_warfare | — | unit:capital_ship | off+0.06 |
| 装甲艦（`ironclad`） | 11 | steamship, steel, artillery | — | — | off+0.08 def+0.03 |
| 後装式小銃（`breech_loading`） | 12 | rifled_arms, steel, industry | — | — | off+0.1 |
| 魚雷（`torpedo`） | 12 | ironclad, internal_combustion | — | — | off+0.05 |
| 弩級戦艦（`dreadnought`） | 12 | ironclad, structural_steel, electricity | — | unit:battleship | off+0.1 def+0.03 |
| ロケット（`rocketry`） | 12 | internal_combustion, chemistry, calculus | — | — | off+0.03 |
| 機械化戦（`mechanized_warfare`） | 13 | motor_vehicle, steel, standing_army | — | unit:armor | off+0.2 |
| 機関銃（`machine_gun`） | 13 | breech_loading, industry | — | — | off+0.05 def+0.1 |
| 精密誘導兵器（`guided_munitions`） | 13 | computing, howitzer | — | — | off+0.1 |
| 潜水艦（`submarine`） | 13 | torpedo, electricity | — | unit:submarine | off+0.04 |
| 弾道ミサイル（`ballistic_missile`） | 13 | rocketry, computing | — | unit:strategic_missile | off+0.06 |
| 塹壕と鉄条網（`trench_warfare`） | 14 | machine_gun, fortification | — | — | def+0.1 |
| 戦車（`tank`） | 14 | mechanized_warfare, machine_gun | — | unit:armor | off+0.12 |
| 特殊部隊（`special_forces`） | 14 | radio, standing_army | — | unit:special | off+0.03 |
| 指揮統制網（`network_warfare`） | 14 | radio, computing | — | — | off+0.05 def+0.05 |
| 航空母艦（`aircraft_carrier`） | 14 | dreadnought, aviation | — | unit:carrier | off+0.08 |
| レーダー・ソナー（`radar_sonar`） | 14 | radio, electric_grid | — | — | def+0.05 |
| 誘導ミサイル（`guided_missiles`） | 14 | rocketry, guided_munitions | — | unit:missile_force | off+0.1 |
| 原子力推進（`nuclear_propulsion`） | 14 | nuclear, submarine | — | — | off+0.04 |
| 軍用航空（`military_aviation`） | 14 | aviation, machine_gun | — | unit:air_corps | off+0.05 |
| 核戦力（`nuclear_arsenal`） | 14 | nuclear, ballistic_missile | — | unit:nuclear_force, action:nuclear_weapon | def+0.08 |
| 対戦車兵器（`anti_tank`） | 15 | tank, howitzer | — | — | def+0.08 |
| 機械化歩兵（`motorized_infantry`） | 15 | tank, radio | — | unit:mechanized | off+0.06 |
| 水陸両用戦（`amphibious_assault`） | 15 | steamship, tank | — | unit:marine | off+0.05 |
| 戦闘機（`fighter_aircraft`） | 15 | military_aviation, radio | — | unit:fighter | def+0.04 |
| 爆撃機（`bomber_aircraft`） | 15 | military_aviation, steel | — | unit:bomber | off+0.06 |
| ジェット機関（`jet_engine`） | 15 | military_aviation, petroleum, precision_tools | — | — | off+0.04 |
| ヘリコプター（`helicopter`） | 15 | military_aviation, internal_combustion | — | unit:helicopter | off+0.03 |
| 防空網（`air_defense`） | 15 | radar_sonar, guided_missiles | — | — | def+0.06 |
| サイバー戦（`cyber_warfare`） | 15 | computing, network_warfare | — | unit:cyber | def+0.03 |
| 指向性エネルギー兵器（`directed_energy`） | 15 | electric_grid, guided_missiles | — | — | def+0.08 |
| ステルス（`stealth`） | 16 | jet_engine, radar_sonar, computing | — | — | off+0.05 |
| 無人機（`drone_warfare`） | 16 | guided_munitions, jet_engine, network_warfare | — | unit:drone | off+0.05 |
| 軌道戦（`orbital_warfare`） | 16 | satellites, directed_energy | — | unit:orbital | off+0.05 def+0.05 |
| 認知戦（`cognitive_warfare`） | 16 | cyber_warfare, machine_learning | — | — | def+0.05 |
| 自律兵器（`autonomous_systems`） | 17 | drone_warfare, machine_learning | — | unit:autonomous | off+0.08 |
| 極超音速兵器（`hypersonic_weapons`） | 17 | ballistic_missile, stealth | — | — | off+0.08 |
| 強化外骨格（`power_armor`） | 18 | autonomous_systems, special_forces | — | — | off+0.05 |

## · 土台

| 技術 | 列 | 前提 | 成立の条件 | 解禁 | 効果 |
|---|---|---|---|---|---|
| 縄・網（`cordage`） | 1 | stone_tools | — | — | cap+0.03 |
| 組み合わせ道具（`hafted_tools`） | 2 | stone_tools, fire_control | — | — | cap+0.04 |
| 皮なめし・衣服（`hide_working`） | 2 | fire_control | — | pop:cold | cap+0.05 |
| 漁撈（`fishing`） | 2 | cordage | water | subsist:fishing | cap+0.05 |
| 航海（`seafaring`） | 2 | cordage | 規模300・coast | move:sea, subsist:fishing | — |
| 長老会議（`kin_council`） | 2 | oral_tradition | — | polity:chiefdom | — |
| 牧畜（`pastoralism`） | 3 | foraging_arts | grass | subsist:pastoral | cap+0.1 |
| 住居（`shelter`） | 3 | hafted_tools, hide_working | — | pop:cold | cap+0.03 |
| 港湾（`harbor`） | 6 | shipbuilding, masonry | 規模3000・coast | trade:sea_long | trade+0.12 |

