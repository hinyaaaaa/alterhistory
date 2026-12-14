// v7.6.1: 外交と戦争の局面。史実の型（豚の戦争・王家の婚姻・傭兵団の反乱・使節への侮辱・人質の交換）。
import { T, O, S, Z, N } from "./situations-lib.js";

T({
  id: "war.pig_war", flavor: true, title: "豚一頭の国境紛争", truth: "oddity", e: [1, 5], needs: { war: false }, w: 0.6, cast: ["farmer", "soldier", "official", "governor"], cd: 1200,
  stages: [
    S("国境の畑で、隣国の農夫が飼う豚が{who}の畑を荒らし、撃ち殺された。持ち主は賠償を拒み、双方の役人が口を出し始めた。", [
      O("賠償を払って収める", ["tre-1", "fac:com-1", "legacy:pig_paid"], 3, "open"),
      O("隣国に抗議の使者を送る", ["fac:bur+1", "legacy:pig_protest"], 1, "mid"),
      O("国境に兵を送って威嚇する", ["fac:mil+2", "tre-2", "legacy:pig_troops"], 2, "close"),
    ], N(["tens+1"], 1)),
    S("抗議の応酬は続き、双方の国境の兵が増えている。", [
      O("仲裁を第三国に頼む", ["fac:bur+1", "legacy:pig_arbitration"], 3, "open"),
      O("国境に共同の見張りを置く", ["tre-1", "legacy:pig_joint_watch"], 3, "mid"),
      O("強硬な声明を出す", ["fac:mil+1", "leg+1", "legacy:pig_hardline"], 2, "close"),
    ], N(["tens+1"], 2)),
    S("兵どうしが睨み合い、どちらが先に撃つかという様相になった。", [
      O("撃つなと厳命する", ["stab+1", "fac:mil-2", "legacy:pig_hold_fire"], 3, "open"),
      O("増援を送る", ["tre-3", "fac:mil+2", "war:revenge", "legacy:pig_reinforced"], 3, "close"),
      O("互いに同時に引く取り決めを持ちかける", ["fac:bur+1", "legacy:pig_withdraw_pact"], 3, "open"),
    ], N(["stab-1", "tens+1"], 3)),
    Z("豚一頭をめぐる騒動は、のちに「ばかげた戦争」として語られた。", [
      O("国境の取り決めを文書に明記する", ["legacy:border_clarified", "fac:bur+2"], null, "mid"),
      O("騒動を笑い話にして伝える", ["legend:pig_war", "fac:com+1"], null, "open"),
      O("責任者を罰する", ["fac:mil-1", "legacy:pig_blame"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "dip.royal_wedding", flavor: true, title: "王家の婚姻", truth: "history", e: [1, 4], rg: ["auth", "mon"], cast: ["heir", "noble", "envoy", "cleric"], cd: 600,
  stages: [
    S("隣国から、{who}を通じて王家どうしの縁組の話が持ち込まれた。持参金と領地の取り決めが焦点になっている。", [
      O("縁組を受け、大きな持参金を求める", ["tre+3", "legacy:royal_match_dowry"], 1, "open"),
      O("縁組を受け、土地は動かさずに結ぶ", ["legacy:royal_match"], 1, "mid"),
      O("縁組を断る", ["legacy:royal_match_refused", "fac:nob+1"], 3, "close"),
    ], N(["fac:nob-1"], 3)),
    S("婚礼の準備は、国をあげての行事になった。招待客の序列で、有力者の間に小さな争いが起きている。", [
      O("盛大に婚礼を挙げる", ["tre-4", "leg+2", "inst:festival"], 2, "open"),
      O("質素に済ませる", ["tre-1", "fac:nob-1", "legacy:wedding_plain"], 2, "close"),
      O("序列を学者に調べさせて定める", ["fac:art+1", "fac:bur+1", "legacy:precedence_book"], 2, "mid"),
    ], N(["fac:nob-1"], 2)),
    S("婚礼ののち、二つの王家の間で、将来の継承をめぐる取り決めの噂が立った。", [
      O("継承の条約を結ぶ", ["leg+1", "legacy:succession_pact_hint", "fac:nob-1", "seed:pol.pretender@300"], 3, "open"),
      O("条約は結ばず、縁だけを保つ", ["legacy:royal_ties_only"], 3, "mid"),
      O("家臣に、継承の主張をしない誓いを立てさせる", ["fac:nob-2", "stab+1", "legacy:oath_of_nobles"], 3, "close"),
    ], N(["tens+1"], 3)),
    Z("二つの王家のこの縁組は、のちの代まで二国の関係を左右した。", [
      O("のちの連合の下地として記す", ["legacy:union_groundwork", "fac:nob+1"], null, "open"),
      O("婚礼の記念の碑を建てる", ["legend:royal_wedding_stone", "stab+1"], null, "mid"),
      O("縁組の条文を文書庫に納める", ["inst:archive", "fac:bur+1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "war.mercenaries", flavor: true, title: "傭兵団の反乱", truth: "history", e: [1, 4], needs: { press: { fiscal: 0.25 }, legacy: ["pig_reinforced", "envoy_ultimatum", "pig_hardline", "charter_war"], alt: true }, cast: ["general", "soldier", "banker", "noble"], cd: 720, pk: "fiscal",
  stages: [
    S("戦いが終わり、雇っていた傭兵団の給金が滞った。{who}の呼びかけで、傭兵たちが{place}の近くに陣取った。", [
      O("給金を払って解雇する", ["tre-4", "legacy:mercs_paid_off"], 1, "open"),
      O("土地を与えて定住させる", ["fac:nob-1", "pop+1", "legacy:mercs_settled"], 1, "mid"),
      O("軍を出して追い払う", ["fac:mil+1", "tre-2", "tens+2", "fig:exile", "legacy:mercs_expelled"], 2, "close"),
    ], N(["stab-1"], 2)),
    S("傭兵たちは、地方の町から金を取り立て始めた。", [
      O("町の自衛を認める", ["fac:nob+1", "fac:com+1", "legacy:town_militia"], 3, "mid"),
      O("傭兵団を国軍に編入する", ["tre-3", "fac:mil+2", "legacy:mercs_enrolled"], 3, "open"),
      O("傭兵団長と密約を結ぶ", ["fac:mil-1", "fig:rise", "legacy:merc_deal", "seed:pol.purge@36"], 3, "close"),
    ], N(["tens+2"], 3)),
    S("追われた傭兵たちは、隣国に雇われ、国境で牙をむいた。", [
      O("国境の守りを固める", ["tre-3", "fac:mil+1", "legacy:border_fortified"], 3, "close"),
      O("隣国に抗議する", ["fac:bur+1", "legacy:merc_protest"], 3, "mid"),
      O("傭兵団長を買収して寝返らせる", ["tre-2", "legacy:merc_bought"], 3, "open"),
    ], N(["stab-2"], 3)),
    Z("傭兵団をめぐる苦い経験は、国の軍のあり方を考え直させた。", [
      O("常備の軍を国が持つと決める", ["legacy:standing_army_idea", "fac:mil+2", "tre-2"], null, "close"),
      O("市民の民兵を育てる", ["legacy:citizen_militia", "fac:com+2"], null, "open"),
      O("軍の給金の台帳を整える", ["law:admin=bureaucracy", "fac:bur+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "dip.envoy_insult", flavor: true, title: "使節への侮辱", truth: "history", e: [1, 5], needs: { war: false }, cast: ["envoy", "noble", "official", "general"], cd: 600,
  stages: [
    S("{who}率いる使節が、隣国で侮辱を受けて帰ってきた。贈り物は返され、書状は目の前で破られたという。", [
      O("賠償を求める使者を送る", ["fac:bur+1", "legacy:envoy_demand"], 1, "mid"),
      O("報復として、相手の使節を追い返す", ["leg+1", "legacy:envoy_retaliation"], 2, "close"),
      O("事を荒立てず、別の使節を送る", ["fac:bur+1", "legacy:envoy_second"], 3, "open"),
    ], N(["fac:bur-1"], 3)),
    S("要求は拒まれ、双方で書状の応酬が続く。", [
      O("第三国の仲介を求める", ["fac:bur+2", "legacy:envoy_mediated"], 3, "open"),
      O("態度を軟化させ、贈り物を増やす", ["tre-2", "leg-1", "legacy:envoy_gifts"], 3, "open"),
      O("最後通牒を送る", ["fac:mil+1", "tens+1", "war:revenge", "legacy:envoy_ultimatum"], 2, "close"),
    ], N(["tens+1"], 2)),
    S("両国の民の間で、相手を罵る歌と噂が広がった。", [
      O("噂を取り締まる", ["tens+1", "fac:com-1", "legacy:envoy_rumor_banned"], 3, "close"),
      O("外交の儀礼を定め直す", ["fac:bur+2", "legacy:protocol_reform"], 3, "open"),
      O("民の怒りを戦意に変える", ["fac:mil+2", "tens+2", "legacy:envoy_war_fervor"], 3, "close"),
    ], N(["tens+2"], 3)),
    Z("使節への侮辱は、外交の作法を見直すきっかけになった。", [
      O("儀礼の書を編ませる", ["legend:protocol_book", "fac:bur+1"], null, "open"),
      O("常駐の使節を置く", ["legacy:resident_envoys", "fac:bur+1", "tre-1"], null, "mid"),
      O("侮辱の記憶を年代記に記す", ["legacy:insult_memory", "fac:art+1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "war.hostage", flavor: true, title: "人質の交換", truth: "history", e: [1, 3], rg: ["auth", "mon"], cast: ["heir", "noble", "envoy", "general"], cd: 900,
  stages: [
    S("隣国との和議の条件に、人質の交換が持ち出された。{who}の一族の子が、候補にあがっている。", [
      O("王家の幼い子を出す", ["leg+1", "legacy:hostage_child_sent", "fac:nob-1"], 1, "close"),
      O("貴族の子弟を人質に出す", ["fac:nob-2", "legacy:hostage_noble_sent"], 1, "mid"),
      O("人質ではなく金で済ませる", ["tre-3", "legacy:hostage_ransom"], 3, "open"),
    ], N(["stab-1"], 3)),
    S("人質の子は、相手の宮廷で育てられている。{place}では、その身を案じる声が絶えない。", [
      O("手紙と贈り物を欠かさず送る", ["tre-1", "legacy:hostage_letters"], 2, "open"),
      O("人質のことは忘れたふりをする", ["fac:nob-1", "legacy:hostage_forgotten"], 3, "close"),
      O("取り戻す交渉を始める", ["fac:bur+1", "legacy:hostage_negotiate"], 2, "mid"),
    ], N(["fac:nob-1"], 3)),
    S("隣国との間が再び険しくなり、人質の身の上が危うくなった。", [
      O("戦を避けて譲歩する", ["leg-1", "stab+1", "legacy:hostage_concession"], 3, "open"),
      O("戦を覚悟して人質を見捨てる", ["fac:mil+2", "fac:nob-2", "war:revenge", "legacy:hostage_abandoned"], 3, "close"),
      O("密かに救出を図る", ["tre-2", "legacy:hostage_rescue"], 3, "mid"),
    ], N(["stab-2"], 3)),
    Z("人質として育った者は、やがて二つの国の間に立つ人になった。", [
      O("帰国した者を重く用いる", ["fac:nob+1", "legacy:returned_hostage_trusted"], null, "open"),
      O("人質の経験を書き残させる", ["legend:hostage_tale", "fac:art+1"], null, "mid"),
      O("人質の制度を改める", ["legacy:hostage_system_ended", "fac:bur+1"], null, "close"),
    ], N([], null)),
  ],
});
