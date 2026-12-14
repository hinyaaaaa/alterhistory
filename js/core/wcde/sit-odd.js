// v7.6.1: 珍事件の局面。史実にあったような奇妙な出来事（踊りの疫病・動物裁判・桶をめぐる戦争・麦酒の洪水・大悪臭）。小さな原因が、制度や語りに残る。
import { T, O, S, Z, N } from "./situations-lib.js";

T({
  id: "odd.dance_plague", flavor: true, title: "踊りの疫病", truth: "oddity", e: [1, 3], w: 0.6, cast: ["commoner", "cleric", "physician", "official"], cd: 1500, pk: "hunger",
  stages: [
    S("{place}の広場で、一人の女が踊り始め、止まらなくなった。数日のうちに数十人が加わり、倒れるまで踊り続けている。", [
      O("医師に診させる", ["fac:art+1", "spread:odd.dance_plague@2", "legacy:dance_physicians"], 1, "open"),
      O("楽師を雇い、踊りを気の済むまで続けさせる", ["tre-2", "spread:odd.dance_plague@2", "legacy:dance_musicians"], 2, "mid"),
      O("聖人に祈りを捧げ、巡礼に出させる", ["fac:clr+2", "legacy:dance_pilgrimage"], 3, "close"),
    ], N(["tens+1"], 2)),
    S("医師は「血が熱くなったのだ」と診断し、涼しい広間に集めるよう勧めた。", [
      O("踊る者を広間に集める", ["tre-1", "legacy:dance_hall"], 3, "mid"),
      O("踊る者を家に帰す", ["tens-1", "legacy:dance_sent_home"], 3, "open"),
      O("踊りを禁じる", ["tens+2", "legacy:dance_banned"], 3, "close"),
    ], N(["pop-1"], 3)),
    S("楽師の演奏に、踊る者はさらに増えた。倒れて命を落とす者も出ている。", [
      O("楽師を追い払い、踊りを止めさせる", ["fac:art-1", "stab+1", "legacy:dance_stopped"], 3, "close"),
      O("疲れ果てるまで、踊りを続けさせる", ["pop-1", "legacy:dance_exhausted"], 3, "mid"),
      O("聖者の社に踊る者を連れて行く", ["fac:clr+2", "legacy:dance_shrine"], 3, "close"),
    ], N(["pop-1", "tens+1"], 3)),
    Z("踊りの疫病は、原因のわからないまま、ある日ぴたりと止んだ。", [
      O("顛末を書き留めて伝える", ["legend:dance_plague", "fac:art+1"], null, "open"),
      O("聖者の祭りを定める", ["inst:festival", "fac:clr+1"], null, "close"),
      O("人の集まりに規則を定める", ["legacy:gathering_rules", "fac:bur+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "odd.animal_trial", flavor: true, title: "ネズミの裁判", truth: "oddity", e: [1, 3], w: 0.6, cast: ["farmer", "cleric", "official", "noble"], cd: 1500,
  stages: [
    S("村の穀物を食い荒らしたネズミの群れを訴える者が現れた。{who}は「害獣も法の下で裁くべきだ」と言う。", [
      O("裁判を認め、弁護人をつける", ["fac:bur+1", "legacy:animal_trial_allowed"], 1, "open"),
      O("笑い話だと退ける", ["legacy:animal_trial_dismissed"], 3, "close"),
      O("教会の破門の儀で済ませる", ["fac:clr+2", "legacy:animal_excommunication"], 2, "mid"),
    ], N([], 3)),
    S("ネズミたちは召喚状を受けたが、出廷しなかった。弁護人は「道が猫に塞がれていて来られない」と主張している。", [
      O("期日を延ばし、猫を遠ざける命を出す", ["tre-1", "legacy:cats_kept_away"], 3, "open"),
      O("欠席のまま判決を下す", ["legacy:animal_verdict"], 2, "close"),
      O("弁護人の主張を認めて無罪とする", ["fac:bur+1", "legacy:animal_acquitted"], 3, "open"),
    ], N(["tens+1"], 2)),
    S("判決は、ネズミたちに三日以内に村を立ち去るよう命じるものになった。", [
      O("立ち去りの期限を守らせる", ["fac:bur+1", "legacy:animal_expulsion"], 3, "close"),
      O("代わりの餌場を与えると約束する", ["tre-1", "fac:com+1", "legacy:animal_feeding_ground"], 3, "open"),
      O("あとは村人に任せる", ["legacy:animal_left_to_people"], 3, "mid"),
    ], N(["tens+1"], 3)),
    Z("ネズミの裁判は、法の手続きの不思議さを、人々に強く印象づけた。", [
      O("裁判記録を文書庫に収める", ["inst:archive", "fac:bur+1"], null, "close"),
      O("笑い話として語り継がせる", ["legend:animal_trial", "fac:com+1"], null, "open"),
      O("手続きの定めを整える", ["inst:courts", "fac:bur+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "odd.bucket_war", flavor: true, title: "桶をめぐる戦争", truth: "oddity", e: [1, 3], needs: { war: false }, w: 0.5, cast: ["soldier", "noble", "governor", "official"], cd: 1500,
  stages: [
    S("二つの町の間で、桶が一つ盗まれた。町の井戸にあった桶を、相手の兵が持ち去ったと言い、{who}は取り返せと命じた。", [
      O("桶の返還を求める使者を送る", ["fac:bur+1", "legacy:bucket_demand"], 1, "mid"),
      O("兵を出して取り返す", ["fac:mil+2", "tre-1", "legacy:bucket_raid"], 2, "close"),
      O("桶の代わりを買って収める", ["tre-1", "legacy:bucket_replaced"], 3, "open"),
    ], N(["tens+1"], 1)),
    S("返還の要求は拒まれ、桶は相手の町の鐘楼に飾られているという噂が立った。", [
      O("仲裁を頼む", ["fac:bur+1", "legacy:bucket_arbitration"], 3, "open"),
      O("要求を強める", ["leg+1", "legacy:bucket_ultimatum"], 2, "close"),
      O("笑い話にして流す", ["legacy:bucket_laughed"], 3, "mid"),
    ], N(["tens+1"], 2)),
    S("兵どうしが小競り合いを始め、双方に死者が出た。町々は、桶のためにも戦うと息巻いている。", [
      O("即時の停戦を命じる", ["stab+1", "fac:mil-1", "legacy:bucket_truce"], 3, "open"),
      O("兵を集めて決戦に臨む", ["tre-3", "fac:mil+2", "tens+2", "war:revenge", "legacy:bucket_battle"], 3, "close"),
      O("教会に調停を頼む", ["fac:clr+2", "legacy:bucket_church"], 3, "mid"),
    ], N(["stab-2", "pop-1"], 3)),
    Z("桶は今も、どちらの町のものかわからないまま語り継がれている。", [
      O("桶を国の宝物庫に預かる", ["legend:bucket_treasure", "fac:bur+1"], null, "close"),
      O("年に一度、桶をめぐる祭りを開く", ["inst:festival", "legend:bucket_festival"], null, "open"),
      O("二度と争わない誓いを立てさせる", ["legacy:bucket_oath", "fac:bur+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "odd.beer_flood", flavor: true, title: "醸造所の洪水", truth: "oddity", e: [2, 5], needs: { minPop: 20000 }, w: 0.5, cast: ["merchant", "commoner", "official", "noble"], cd: 1500,
  stages: [
    S("{place}の醸造所の大樽が裂け、数万杯分の麦酒が街路を津波のように流れた。{who}の家が、真っ先にのみ込まれた。", [
      O("犠牲者の救護を急ぐ", ["tre-2", "fac:com+2", "legacy:beer_relief"], 1, "open"),
      O("醸造所の責任を問う", ["fac:mer-2", "legacy:brewery_blamed"], 2, "close"),
      O("事故として片づける", ["legacy:beer_accident"], 3, "mid"),
    ], N(["pop-1"], 3)),
    S("流れ出た麦酒を、人々はすくって飲み干した。その後、飲んだ者の何人かが倒れた。", [
      O("医師に調べさせる", ["fac:art+1", "legacy:beer_physicians"], 3, "open"),
      O("麦酒の飲用を禁じる布告を出す", ["tens+1", "legacy:beer_ban"], 3, "close"),
      O("見舞金を出す", ["tre-2", "fac:com+1", "legacy:beer_compensation"], 3, "open"),
    ], N(["pop-1"], 3)),
    S("醸造所の主は、「樽は天災のように裂けた」と主張した。審理が始まる。", [
      O("天災と認め、賠償を免じる", ["fac:mer+2", "fac:com-1", "legacy:beer_act_of_god"], 3, "mid"),
      O("過失として賠償を命じる", ["fac:mer-1", "fac:com+1", "legacy:beer_negligence"], 3, "open"),
      O("大樽の規則を定める", ["fac:bur+1", "legacy:vat_rules"], 3, "close"),
    ], N(["tens+1"], 3)),
    Z("麦酒の洪水は、街の人々の語り草になった。", [
      O("大樽の規格を法に定める", ["law:economy=regulation", "fac:bur+1"], null, "close"),
      O("犠牲者の記念の碑を建てる", ["inst:memorial_rite", "legend:beer_flood_stone"], null, "mid"),
      O("笑い話として歌にする", ["legend:beer_flood_song", "fac:com+1"], null, "open"),
    ], N([], null)),
  ],
});

T({
  id: "odd.great_stink", flavor: true, title: "大悪臭の夏", truth: "oddity", e: [3, 5], needs: { minPop: 100000 }, w: 0.7, cast: ["official", "noble", "physician", "merchant"], cd: 1500, pk: "scale",
  stages: [
    S("暑い夏、川に流れ込んだ汚物のにおいが、{place}の役所まで立ち込めた。{who}は、窓に布を吊って逃げ出す始末だ。", [
      O("川の浄化を命じる", ["tre-3", "fac:bur+1", "legacy:river_cleanup"], 1, "open"),
      O("臭いを香で消すよう命じる", ["tre-1", "legacy:incense_cover"], 2, "close"),
      O("役所を別の場所に移す", ["tre-2", "fac:bur-1", "legacy:office_moved"], 3, "mid"),
    ], N(["stab-1"], 2)),
    S("浄化の工事の費用をめぐり、市と国の間で争いが起きた。", [
      O("国が費用の大半を出す", ["tre-4", "fac:com+1", "legacy:cleanup_state_paid"], 3, "open"),
      O("市に負担させる", ["fac:nob-1", "tens+1", "legacy:cleanup_city_paid"], 3, "close"),
      O("地域の人々に労役を課す", ["tens+2", "legacy:cleanup_corvee"], 3, "close"),
    ], N(["stab-1"], 3)),
    S("香は役に立たず、病を訴える者が増えた。「臭いが病を運ぶ」と医師が警告している。", [
      O("医師の説を容れて工事を急ぐ", ["tre-3", "fac:art+1", "legacy:miasma_accepted"], 3, "open"),
      O("医師の説を迷信として退ける", ["fac:art-1", "legacy:miasma_rejected"], 3, "close"),
      O("下水の計画を立てさせる", ["fac:bur+2", "legacy:sewer_plan"], 3, "mid"),
    ], N(["pop-1", "tens+1"], 3)),
    Z("悪臭は、国が都市の衛生に責任を持つかどうかを、初めて真剣に問うた。", [
      O("衛生に関わる行政の区分を整える", ["law:admin=districts", "fac:bur+1"], null, "mid"),
      O("衛生を担う役所を置く", ["inst:quarantine", "fac:bur+1"], null, "open"),
      O("悪臭の夏を戒めとして語る", ["legend:great_stink", "fac:art+1"], null, "close"),
    ], N([], null)),
  ],
});
