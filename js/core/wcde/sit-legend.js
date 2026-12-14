// v7.6.1: 伝承と虚構の局面。眠れる王・失われた都・竜の噂・預言者・呪われた館。真偽よりも「信じられたこと」が世界に残る。
import { T, O, S, Z, N } from "./situations-lib.js";

T({
  id: "leg.sleeping_king", flavor: true, title: "眠れる王の伝説", truth: "legend", e: [0, 3], needs: { press: { unrest: 0.3 }, legacy: ["revolt_crushed", "cold_pivot", "purge_widened", "pretender_war"], alt: true }, cast: ["poet", "commoner", "soldier", "cleric"], cd: 1200, pk: "unrest",
  stages: [
    S("苦しい年が続くなか、{who}が「山の洞に眠る古の王が、国の危機に目を覚ます」という話を語り始めた。人々は夜ごと集まって耳を傾けている。", [
      O("語りを許し、保護する", ["fac:com+2", "legend:sleeping_king", "tens-1"], 1, "open"),
      O("迷信として取り締まる", ["fac:com-2", "tens+2", "legacy:legend_banned"], 3, "close"),
      O("語りに乗って「王の再来」を探す", ["leg+1", "legacy:king_seeker"], 2, "mid"),
    ], N(["legend:rumor"], 1)),
    S("噂は広がり、山の洞を探しに行く者が現れた。", [
      O("探索隊を公に出す", ["tre-2", "fac:art+1", "legacy:cave_expedition"], 2, "open"),
      O("洞への立ち入りを禁じる", ["tens+1", "legacy:cave_closed"], 3, "close"),
      O("巡礼の地として整える", ["inst:pilgrim_road", "tre-1"], 3, "mid"),
    ], N(["tens+1"], 3)),
    S("「王の目覚めの徴を見た」と、あちこちで人々が言い立てている。", [
      O("徴を王権の正統の証として使う", ["leg+2", "fac:com+1", "legacy:omens_exploited"], 3, "mid"),
      O("徴を否定して人々を醒ます", ["leg-1", "fac:com-1", "legacy:omens_denied"], 3, "close"),
      O("徴を詩に歌わせ、人々を慰める", ["legend:omen_songs", "stab+1"], 3, "open"),
    ], N(["tens+1"], 3)),
    Z("眠れる王の話は、国が苦しいときに、人々が頼る物語になった。", [
      O("王の祭りを定める", ["inst:festival", "legend:sleeping_king_festival"], null, "open"),
      O("年代記に記して、国の誇りとする", ["legend:sleeping_king_chronicle", "fac:art+1"], null, "mid"),
      O("語りを民に任せる", ["legacy:oral_hope", "fac:com+1"], null, "open"),
    ], N([], null)),
  ],
});

T({
  id: "leg.lost_city", flavor: true, title: "失われた都を探す", truth: "legend", e: [1, 3], cast: ["scholar", "merchant", "noble", "sailor"], cd: 1200, pk: "knowledge",
  stages: [
    S("古い書物に、かつて栄え、一夜にして消えたという都のことが記されている。{who}が、その跡を探す旅の許しを求めている。", [
      O("探検隊に資金を出す", ["tre-3", "fac:art+2", "legacy:expedition_funded"], 1, "open"),
      O("学者に文献の調査だけを命じる", ["tre-1", "fac:art+1", "legacy:lost_city_research"], 2, "mid"),
      O("空想として退ける", ["fac:art-1", "legacy:lost_city_dismissed"], 3, "close"),
    ], N([], 3)),
    S("探検隊は、砂に埋もれた石の列と、見たことのない文字の刻まれた板を見つけた。", [
      O("発掘を続けさせる", ["tre-3", "legacy:excavation"], 3, "open"),
      O("発見を伏せる", ["fac:art-1", "legacy:find_hidden"], 3, "close"),
      O("板を都に運び、解読を命じる", ["fac:art+2", "legacy:tablet_study"], 3, "mid"),
    ], N(["tre-1"], 3)),
    S("文献の調査から、都の名を記した別の書物が見つかり、行き先をめぐって学者たちが争い始めた。", [
      O("結果を公にして議論を促す", ["fac:art+1", "legacy:lost_city_debate"], 3, "open"),
      O("国の見解を一つに定める", ["fac:bur+1", "fac:art-1", "legacy:lost_city_official"], 3, "close"),
      O("見つけた者に褒美を出す", ["tre-2", "legacy:lost_city_prize"], 3, "mid"),
    ], N([], 3)),
    Z("失われた都は、見つかったかどうかにかかわらず、人々の語りの中で生き続けた。", [
      O("遺物を納める場を設ける", ["inst:culture_house", "fac:art+2"], null, "open"),
      O("都の物語を書にまとめさせる", ["legend:lost_city_book", "fac:art+1"], null, "mid"),
      O("探検の記録を文庫に納める", ["inst:archive", "fac:bur+1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "leg.dragon", flavor: true, title: "竜の噂", truth: "fiction", e: [0, 2], w: 0.6, cast: ["hunter", "noble", "cleric", "merchant"], cd: 1500,
  stages: [
    S("山間の村々で、家畜が次々と消えている。{who}は「竜の仕業だ」と言い、見たという者の話は日ごとに大きくなっていく。", [
      O("竜退治の志願者を募る", ["tre-2", "fac:mil+1", "legacy:dragon_hunt"], 1, "close"),
      O("熊か狼の仕業ではないかと調べさせる", ["fac:bur+1", "legacy:dragon_investigated"], 2, "open"),
      O("村に家畜の補償を出す", ["tre-2", "fac:com+1", "legacy:dragon_compensation"], 3, "mid"),
    ], N(["tens+1"], 1)),
    S("志願者たちは山に入った。戻った者の話は、どれも食い違っている。", [
      O("戻らぬ者を捜索する", ["tre-2", "legacy:dragon_search"], 3, "mid"),
      O("竜の巣を焼き払う遠征を仕立てる", ["tre-3", "fac:mil+2", "legacy:dragon_expedition"], 3, "close"),
      O("山への立ち入りを禁じる", ["tens+1", "legacy:mountain_closed"], 3, "close"),
    ], N(["stab-1"], 3)),
    S("調べで、山に大きな熊の群れが棲みついていたことがわかった。だが、村人は納得しない。", [
      O("熊を狩り、竜は退治されたと宣言する", ["fac:com+1", "legend:dragon_slain", "legacy:dragon_slain_announced"], 3, "mid"),
      O("真相を丁寧に説いて回る", ["fac:bur+1", "legacy:dragon_truth_told"], 3, "open"),
      O("竜の話を黙認する", ["legend:dragon_rumor", "legacy:dragon_left"], 3, "mid"),
    ], N(["tens+1"], 3)),
    Z("竜の話は、真実がどうであれ、土地の名や祭りに姿を変えて残った。", [
      O("竜の名を土地の名に冠する", ["legend:dragon_place", "fac:com+1"], null, "open"),
      O("竜退治の祭りを定める", ["inst:festival", "legend:dragon_festival"], null, "open"),
      O("竜の絵を紋章に取り入れる", ["legend:dragon_crest", "leg+1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "leg.prophet", flavor: true, title: "預言者の出現", truth: "legend", e: [0, 4], needs: { legacy: ["comet_omen", "heresy_purge", "cold_prayers", "plague_prayers", "ev_omen"], press: { unrest: 0.15 } }, cast: ["prophet", "commoner", "cleric", "noble"], cd: 900, pk: "unrest", w: 1.2,
  stages: [
    S("{who}が、「やがて天の裁きが下る」と説き、悔い改めを呼びかけている。人々は、その言葉に耳を傾け始めた。", [
      O("教えを聞く場を設ける", ["fac:com+1", "fac:clr-1", "legacy:prophet_heard"], 1, "open"),
      O("教会の審問に回す", ["fac:clr+2", "tens+1", "legacy:prophet_examined"], 2, "close"),
      O("追放する", ["tens+2", "fig:exile", "spread:leg.prophet@60", "legacy:prophet_exiled"], 3, "close"),
    ], N(["tens+1"], 1)),
    S("預言者のもとに集う者は日ごとに増え、荒野に共同体ができ始めた。", [
      O("共同体に土地と保護を与える", ["tre-2", "fac:com+1", "legacy:prophet_commune"], 3, "open"),
      O("共同体の指導者を宮廷に迎える", ["fac:nob-1", "legacy:prophet_court"], 3, "mid"),
      O("共同体を解散させる", ["tens+3", "fac:com-2", "legacy:commune_dissolved"], 2, "close"),
    ], N(["tens+1"], 3)),
    S("審問の場で、預言者は聴衆を前に堂々と語った。多くの者が心を動かされたという。", [
      O("無罪とする", ["fac:clr-2", "fac:com+2", "fig:rise", "legacy:prophet_cleared"], 3, "open"),
      O("有罪として投獄する", ["tens+2", "fig:jail", "legacy:prophet_jailed"], 3, "close"),
      O("教えの一部を取り入れる", ["fac:clr-1", "legacy:prophet_partly_adopted"], 3, "mid"),
    ], N(["tens+1"], 3)),
    Z("預言者の言葉は、本人が去ったあとも、人々の間に生き続けた。", [
      O("教えを新しい宗派として認める", ["law:religion=tolerant", "fac:clr-1", "legend:prophet_sect"], null, "open"),
      O("言葉を書き留めて保存する", ["legend:prophet_words", "fac:art+1"], null, "mid"),
      O("預言を禁書とする", ["legacy:prophet_banned_books", "fac:clr+1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "leg.haunted", flavor: true, title: "呪われた館", truth: "fiction", e: [0, 4], w: 0.7, cast: ["cleric", "noble", "commoner", "scholar"], cd: 1200,
  stages: [
    S("{place}の古い館で、夜ごとに明かりが灯り、人の声がするという。住んでいた一族は、不運のうちに絶えたと伝えられる。{who}は、お祓いが要ると言う。", [
      O("司祭を呼んでお祓いをさせる", ["fac:clr+2", "tre-1", "legacy:exorcism"], 1, "close"),
      O("学者に調べさせる", ["fac:art+1", "legacy:haunting_investigated"], 2, "open"),
      O("館を取り壊す", ["tre-2", "fac:nob-1", "legacy:manor_demolished"], 3, "mid"),
    ], N(["tens+1"], 1)),
    S("お祓いの夜、館から悲鳴が上がったと、見張りの者が証言した。", [
      O("儀式を重ねる", ["fac:clr+1", "tre-1", "legacy:rites_repeated"], 3, "close"),
      O("館を封じて立ち入りを禁じる", ["tens+1", "legacy:manor_sealed"], 3, "mid"),
      O("証言した者をもう一度調べる", ["fac:bur+1", "legacy:witness_probed"], 2, "open"),
    ], N(["tens+1"], 3)),
    S("調べで、古い地下室から、一族の遺した文書と財宝が見つかった。", [
      O("財宝を国庫に収める", ["tre+4", "fac:nob-1", "legacy:treasure_taken"], 3, "mid"),
      O("遺族を探して返す", ["fac:nob+1", "legacy:treasure_returned"], 3, "open"),
      O("文書を学者に読ませる", ["fac:art+2", "legend:manor_documents"], 3, "open"),
    ], N([], 3)),
    Z("館の話は、怪異の物語として、その地に根づいた。", [
      O("館を記録の場として使う", ["inst:archive", "fac:art+1"], null, "open"),
      O("怪談として語り継がせる", ["legend:haunted_manor", "fac:com+1"], null, "mid"),
      O("跡地に神殿を建てる", ["fac:clr+2", "tre-2", "legacy:manor_shrine"], null, "close"),
    ], N([], null)),
  ],
});
