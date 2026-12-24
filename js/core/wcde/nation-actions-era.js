// v7.19.5: 時代ごとの国家行動。[id, 名前, 旧くなる時代を含む範囲, 費用, 関係する圧力, 効果, 支持する勢力, 反対する勢力]
//   時代（0〜5）は技術の進み具合から決まる（era.js）。範囲の外では一覧に出ない。
const R = (rows) => rows.trim().split("\n").map((l) => l.split("|"));
export const ERA_ACTIONS = R(`
gift_feast|分かち合いの宴を定める|0-1|1|unity|stab:6|commoners|nobility
fire_keepers|火と住まいの番を置く|0-1|1|unrest|stab:4|commoners|clans
exogamy|氏族の間の婚姻の掟を定める|0-1|1|unity|stab:5,mil:3|clans|commoners
toolmakers|道具作りの家を養う|0-2|2|knowledge,labor|tax:5,tech:5|artisans|nobility
star_watch|星と季節を読む者を置く|0-2|1|knowledge,hunger|tech:6,tax:3|clergy|military
herd_rule|家畜の持ち分を定める|0-1|1|hunger,fiscal|tax:7,stab:-2|nobility|commoners
blood_price|血の償いの掟を定める|0-1|1|unrest|stab:8|clans|military
elders|長老会議を定める|0-1|1|unrest|stab:6|clans|military
hunting_grounds|狩場と水場の掟を定める|0-1|1|hunger|stab:4,tax:4|commoners|nobility
ancestor_rite|祖霊の祭祀を国の行事にする|0-2|2|faith,unity|stab:7|clergy|merchants
oath_bond|族長たちの盟約を結ぶ|0-1|2|unity|mil:10|clans|commoners
oral_law|語り部に掟を継がせる|0-1|1|knowledge|stab:3,tech:5|artisans|military
seed_store|共同の種倉を置く|0-2|2|hunger|stab:6|commoners|nobility
city_walls|都市の城壁を築く|1-3|5|unrest|mil:15,stab:3|military|merchants
temple_economy|神殿に貢納を集める|1-2|3|fiscal,faith|tax:15|clergy|commoners
corvee|賦役を制度にする|1-3|2|fiscal|tax:12,stab:-4|nobility|commoners
written_code|成文の法を石に刻む|1-2|3|unrest|stab:9|commoners|nobility
royal_roads|王の道と宿駅を整える|1-2|4|scale|tax:8,mil:6|merchants|clans
colonies|植民市を送り出す|1-2|4|hunger|tax:10|merchants|clergy
citizen_levy|市民軍を編成する|1-2|3|unity|mil:14|military|nobility
academy|学びの園を開く|1-2|3|knowledge|tech:15|artisans|clergy
feudal_grant|功臣に封土を与える|2-3|3|scale|mil:12,tax:-6|nobility|bureaucrats
monastery|修道の院を保護する|2-3|3|faith,knowledge|tech:8,stab:4|clergy|military
guild_charter|同職組合に特許を与える|2-3|2|labor|tax:9|artisans|nobility
free_city|都市に自治の特許状を出す|2-3|2|fiscal|tax:12|merchants|nobility
chivalry|騎士の叙任と誓いを定める|2-2|3|unrest|mil:10,stab:4|military|commoners
land_register|土地台帳を作る|2-4|3|fiscal|tax:14|bureaucrats|nobility
peace_of_god|私闘を禁じる平和令|2-2|2|unrest|stab:9|clergy|military
chartered_company|勅許会社を設立する|3-4|5|fiscal|tax:18|merchants|artisans
mercantilism|重商の政策を敷く|3-3|3|fiscal|tax:14,stab:-2|merchants|commoners
royal_academy|王立の学会を置く|3-4|3|knowledge|tech:18|artisans|clergy
intendants|地方に監察官を送る|3-3|3|scale|tax:10,stab:4|bureaucrats|nobility
enclosure|土地の囲い込みを認める|3-4|2|hunger|tax:12,stab:-6|nobility|commoners
religious_peace|信仰の和議を布告する|3-4|2|faith|stab:12|merchants|clergy
line_army|常備の戦列軍を整える|3-4|5|unity|mil:20,tax:-6|military|commoners
emancipation|隷属身分を解放する|3-4|4|labor|tax:8,stab:6|commoners|nobility
factory_act|工場の労働時間を制限する|4-5|3|labor|stab:10,tax:-4|commoners|merchants
free_trade|関税を引き下げる|4-5|2|fiscal|tax:12,stab:-3|merchants|artisans
gold_standard|金本位を採る|4-4|4|fiscal|tax:10|merchants|commoners
mass_party|政党の結成を認める|4-5|2|unrest|stab:8|commoners|bureaucrats
nationalism|国民意識の教育を進める|4-5|3|unity|stab:6,mil:8|military|clergy
heavy_industry|重工業を育成する|4-4|6|hunger,fiscal|tax:20,mil:8|merchants|clans
pension|老齢年金を設ける|4-5|5|labor|stab:14,tax:-10|commoners|merchants
space_program|宇宙開発を始める|5-5|8|knowledge|tech:25,tax:-8|artisans|commoners
nuclear_power|原子力の利用を進める|5-5|7|knowledge,fiscal|tax:16,stab:-4|bureaucrats|commoners
universal_health|国民皆保険を実施する|5-5|6|labor,unrest|stab:16,tax:-10|commoners|merchants
env_law|環境を守る法を敷く|5-5|3|hunger|stab:8,tax:-4|commoners|merchants
digital_gov|行政を電子化する|5-5|5|scale|tax:14,tech:6|bureaucrats|clans
deregulation|規制を緩和する|5-5|2|fiscal|tax:16,stab:-6|merchants|commoners
peacekeeping|国際の平和活動に加わる|5-5|4|unity|mil:6,stab:6|military|nobility
basic_income|最低所得の保障を試みる|5-5|7|labor,hunger|stab:18,tax:-14|commoners|nobility
`);
export const RETIRED_ACTIONS = new Set(["plan.bureaucracy", "plan.schools", "order.literacy", "order.health"]);
// 解禁に要る技術（上の行と同じ順）
export const ERA_TECH = "kin_council oral_tradition kin_council pottery oral_tradition barter_networks kin_council kin_council oral_tradition oral_tradition kin_council oral_tradition pottery construction record_keeping record_keeping law roads trade_routes standing_army edu_05 record_keeping record_keeping markets coinage standing_army surveying law banking markets edu_07 record_keeping agriculture diplomacy standing_army law industry trade_routes banking constitutionalism edu_10 industry gov_21 radio radio med_06 sanitation telegraph markets diplomacy gov_21".split(" ");
