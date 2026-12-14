// v7.6.1: 経済の局面。史実の型（投機の熱狂・貨幣の改鋳・職人の争議・パンの暴動・新作物の導入・銀行の取り付け）。
import { T, O, S, Z, N } from "./situations-lib.js";

T({
  id: "eco.bubble", flavor: true, title: "投機の熱狂", truth: "history", e: [2, 5], cast: ["merchant", "banker", "noble", "commoner"], cd: 900, pk: "fiscal",
  stages: [
    S("{place}の市場で、{who}が扱う品の値が、日ごとに跳ね上がっている。財産を売ってまで買い込む者が出てきた。", [
      O("値上がりを歓迎し、取引に課税する", ["tre+3", "fac:mer+1", "legacy:bubble_taxed"], 1, "open"),
      O("投機を禁じる布告を出す", ["fac:mer-2", "stab+1", "legacy:speculation_banned"], 1, "close"),
      O("国も出資して儲けに加わる", ["tre-3", "legacy:state_speculated"], 1, "mid"),
    ], N(["tens+1"], 1)),
    S("値は頂点に近づき、貸し借りが膨らんでいる。人々は「今度こそ違う」と口々に言う。", [
      O("貸し付けの上限を定める", ["fac:mer-1", "stab+1", "legacy:lending_cap"], 2, "close"),
      O("取引所の規則を整える", ["inst:bank_charter", "fac:mer+2", "legacy:exchange_rules"], 2, "open"),
      O("警告を出すにとどめる", ["legacy:bubble_warned"], 2, "mid"),
    ], N(["tre+1"], 2)),
    S("ある朝、買い手がいなくなった。値は一日で半分以下に崩れ、{who}の周りでは、泣き崩れる者が出ている。", [
      O("損失の一部を国が肩代わりする", ["tre-4", "fac:mer+2", "legacy:bailout", "seed:eco.bank_run@30", "spread:eco.bubble@12"], 3, "open"),
      O("市場を閉じて頭を冷やさせる", ["fac:mer-2", "stab+1", "legacy:market_closed"], 3, "close"),
      O("自己責任として突き放す", ["fac:com-1", "tens+1", "legacy:no_rescue"], 3, "mid"),
    ], N(["stab-2", "tens+2"], 3)),
    Z("熱狂の顛末は、市場の語り草になった。", [
      O("取引の規則を法に定める", ["law:economy=regulation", "fac:mer-1", "fac:bur+1"], null, "close"),
      O("銀行に特許を与え、信用を整える", ["inst:bank_charter", "fac:mer+2"], null, "open"),
      O("顛末を戯画に描かせて売り出す", ["legend:mania_tale", "fac:art+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "eco.debasement", flavor: true, title: "貨幣の改鋳", truth: "history", e: [2, 5], needs: { press: { fiscal: 0.3 }, legacy: ["bailout", "state_speculated", "mercs_enrolled", "bank_backed"], alt: true }, cast: ["banker", "merchant", "official", "noble"], cd: 720, pk: "fiscal", w: 1.2,
  stages: [
    S("戦費と宮廷の出費で国庫が尽きかけ、{who}が「貨幣の銀の量を減らし、枚数を増やせばよい」と進言した。", [
      O("銀の量を減らして鋳造し直す", ["tre+4", "fac:mer-2", "legacy:debased_coin", "seed:eco.bread_riot@18"], 1, "close"),
      O("税を上げて穴を埋める", ["tre+2", "tens+2", "fac:com-2", "legacy:tax_hike_instead"], 2, "close"),
      O("王家の食器を溶かして貨幣にする", ["tre+2", "leg-1", "legacy:plate_melted"], 3, "mid"),
    ], N(["tre-1"], 2)),
    S("新しい貨幣が出回ると、商人たちは古い貨幣を溜め込み、新しい貨幣で支払い始めた。物の値が上がっている。", [
      O("古い貨幣の引き換えを命じる", ["tre-2", "fac:mer-1", "legacy:coin_recall"], 3, "close"),
      O("貨幣の質を公に保証する", ["fac:mer+1", "tre-1", "legacy:coin_guarantee"], 3, "open"),
      O("物価を公定する", ["fac:mer-2", "fac:com+1", "legacy:price_control"], 2, "mid"),
    ], N(["tens+1"], 2)),
    S("物価の高騰に、市場で怒りの声が上がっている。{who}の名が、人々の口の端にのぼる。", [
      O("貨幣制度の改革を宣言する", ["inst:mint_reform", "fac:mer+1", "tre-2"], 3, "open"),
      O("売り惜しみを罰する", ["fac:mer-2", "tens+1", "legacy:hoarding_punished"], 3, "close"),
      O("穀物を配給して不満をなだめる", ["tre-3", "fac:com+2", "legacy:ration"], 3, "open"),
    ], N(["tens+2", "stab-1"], 3)),
    Z("貨幣の信用は、国の信用そのものと結びつけて人々に記憶された。", [
      O("鋳造を国の独占とする", ["law:economy=state_enterprise", "tre+1", "fac:mer-1"], null, "close"),
      O("貨幣の質を定める法を作る", ["law:economy=property", "fac:mer+1"], null, "open"),
      O("悪貨の話を戒めとして書かせる", ["legend:bad_coin", "fac:art+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "eco.guild_strike", flavor: true, title: "職人の争議", truth: "history", e: [2, 5], needs: { minPop: 50000 }, cast: ["guildmaster", "merchant", "official", "commoner"], cd: 600, pk: "labor",
  stages: [
    S("{place}で、{who}のもとの職人たちが、賃金と労働の日数をめぐって仕事を止めた。", [
      O("要求を聞く場を設ける", ["fac:art+2", "legacy:guild_talks"], 1, "open"),
      O("布告で就業を命じる", ["fac:art-2", "tens+2", "legacy:work_ordered"], 2, "close"),
      O("雇い主に条件を示させる", ["fac:mer-1", "legacy:employer_terms"], 1, "mid"),
    ], N(["tens+1"], 2)),
    S("交渉の席で、労働の日数と賃金の下限が焦点になった。", [
      O("労働の条件に規則を定める", ["law:labor=protect", "fac:art+2", "fac:mer-2"], 3, "open"),
      O("賃金の目安を公示する", ["legacy:wage_guideline", "fac:com+1"], 3, "mid"),
      O("職人の会所を公に認める", ["inst:guild_hall", "fac:art+2", "fac:mer-1"], 3, "open"),
    ], N(["fac:art-1"], 3)),
    S("就業の命令に、職人たちは仕事場を放棄した。市の食料や道具の流れが滞り始めている。", [
      O("軍に仕事場を守らせる", ["fac:mil+1", "tens+3", "legacy:workshops_guarded"], 3, "close"),
      O("指導者を逮捕する", ["fac:art-3", "tens+2", "fig:jail", "legacy:strike_leaders_jailed"], 3, "close"),
      O("譲って交渉の席に戻る", ["fac:art+1", "tre-1", "law:labor=protect", "legacy:strike_compromise"], 3, "open"),
    ], N(["stab-1", "tens+2"], 3)),
    Z("争議の記憶は、職人の街に長く残った。", [
      O("職人の会所を制度にする", ["inst:guild_hall", "fac:art+2"], null, "open"),
      O("労働の規則を整える", ["law:labor=protect", "fac:art+1", "fac:mer-1"], null, "mid"),
      O("争議の歌を街の祭りに加える", ["legend:strike_song", "inst:festival"], null, "open"),
    ], N(["legacy:strike_forgotten"], null)),
  ],
});

T({
  id: "eco.bread_riot", flavor: true, title: "パンの暴動", truth: "history", e: [0, 5], needs: { press: { hunger: 0.2 }, legacy: ["cold_ration_ready", "cold_pivot", "refugees_accepted", "levee_cut", "flood_petition_refused", "tax_hike_instead", "debased_coin", "ev_famine", "ev_disaster"], alt: true }, cast: ["commoner", "merchant", "official", "soldier"], cd: 480, pk: "hunger", w: 1.4,
  stages: [
    S("不作で小麦の値が跳ね上がり、{place}のパン屋の前に長い列ができた。{who}が、買い占めの噂を口にしている。", [
      O("穀倉を開いて安く売る", ["tre-3", "tens-2", "legacy:granary_opened"], 1, "open"),
      O("値を公定して売り惜しみを禁じる", ["fac:mer-2", "legacy:grain_price_fixed"], 1, "mid"),
      O("市場の混乱を警備で抑える", ["fac:mil+1", "tens+2", "legacy:market_guarded"], 2, "close"),
    ], N(["tens+2"], 2)),
    S("公定の値で売る商人は減り、闇の取引が増えた。", [
      O("輸入を促して関税を免じる", ["tre-2", "fac:mer+2", "legacy:grain_import"], 3, "open"),
      O("隠し持つ者を捜索する", ["fac:mer-2", "tens+1", "legacy:hoard_search"], 2, "close"),
      O("配給の仕組みを設ける", ["inst:granary", "tre-3", "legacy:ration_system"], 3, "open"),
    ], N(["tens+1"], 2)),
    S("{place}で、飢えた群衆が商家と倉を襲った。", [
      O("兵を出して鎮める", ["fac:mil+1", "tens+3", "legacy:bread_riot_crushed"], 3, "close"),
      O("倉を開いて分け与える", ["tre-4", "tens-3", "legacy:bread_riot_granted"], 3, "open"),
      O("首謀者だけを罰し、残りは赦す", ["tens+1", "legacy:bread_riot_mixed"], 3, "mid"),
    ], N(["stab-2", "tens+2"], 3)),
    Z("暴動のあと、パンの値と国の評判は、人々の語りの種になった。", [
      O("穀物の備蓄を国の仕組みにする", ["inst:granary", "fac:com+1"], null, "open"),
      O("売り惜しみを罰する法を定める", ["law:economy=regulation", "fac:mer-1"], null, "close"),
      O("事件を歌にして語り継がせる", ["legend:bread_song", "fac:art+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "eco.new_crop", flavor: true, title: "新しい作物", truth: "history", e: [1, 4], w: 0.8, cast: ["farmer", "scholar", "noble", "merchant"], cd: 900, pk: "hunger",
  stages: [
    S("遠い国から来た{who}が、見慣れない作物の種を持ち込んだ。「痩せた土地でもよく育つ」という。", [
      O("王領の畑で試しに育てさせる", ["tre-1", "fac:art+1", "legacy:crop_trial"], 1, "open"),
      O("民に種を無償で配る", ["tre-2", "fac:com+2", "spread:eco.new_crop@24", "legacy:crop_seeds_given"], 2, "open"),
      O("異国のものだとして禁じる", ["fac:com-1", "fac:clr+1", "legacy:crop_banned"], 3, "close"),
    ], N(["fac:com-1"], 3)),
    S("試作の畑は実り、味も悪くない。だが、食べ慣れない村人は手をつけようとしない。", [
      O("宮廷の宴で振る舞って見せる", ["fac:nob+1", "legacy:crop_court_dish"], 3, "mid"),
      O("飢饉の年にだけ配ると決める", ["fac:com+1", "legacy:crop_famine_reserve"], 3, "mid"),
      O("税の代わりに納めさせる", ["tre+1", "fac:com-1", "legacy:crop_tax"], 3, "close"),
    ], N([], 3)),
    S("配られた種は村々に広がり、翌年には小さな実りが見えた。", [
      O("栽培の手引きを書かせる", ["fac:art+2", "legacy:crop_manual"], 3, "open"),
      O("作付けを奨励する", ["tre-1", "pop+1", "legacy:crop_encouraged"], 3, "open"),
      O("作付けを義務づける", ["tens+2", "pop+2", "legacy:crop_mandated"], 3, "close"),
    ], N(["pop+1"], 3)),
    Z("新しい作物は、やがてこの国の食卓の風景を変えていった。", [
      O("農事の祭りを定める", ["inst:festival", "fac:com+1"], null, "open"),
      O("畑と水路の整備を進める", ["inst:irrigation", "tre-1"], null, "mid"),
      O("導入の話を語り継がせる", ["legend:new_crop_tale", "fac:com+1"], null, "open"),
    ], N([], null)),
  ],
});

T({
  id: "eco.bank_run", flavor: true, title: "銀行の取り付け", truth: "history", e: [3, 5], needs: { inst: ["bank_charter"] }, cast: ["banker", "merchant", "noble", "official"], cd: 720, pk: "fiscal",
  stages: [
    S("{who}の営む銀行に不穏な噂が流れ、預けた金を取り戻そうとする人々が列を作り始めた。", [
      O("国庫から資金を出して支える", ["tre-4", "fac:mer+2", "legacy:bank_backed"], 1, "open"),
      O("営業をいったん停止させる", ["fac:mer-2", "stab+1", "legacy:bank_closed"], 2, "close"),
      O("噂の出どころを調べさせる", ["fac:bur+1", "legacy:rumor_source"], 1, "mid"),
    ], N(["tens+1"], 2)),
    S("列は日ごとに長くなり、ほかの銀行にも不安が広がっている。", [
      O("預金の払い戻しに上限を設ける", ["fac:mer-1", "stab+1", "legacy:withdraw_cap"], 3, "close"),
      O("銀行どうしの融通を取り持つ", ["fac:mer+1", "tre-1", "legacy:banks_pooled"], 3, "open"),
      O("王の名で預金を保証すると宣言する", ["leg+1", "tre-2", "legacy:crown_guarantee"], 3, "mid"),
    ], N(["stab-1"], 3)),
    S("銀行は店を閉めた。預金者の怒りは、{who}と、それを許した国に向いている。", [
      O("頭取を罰し、資産を差し押さえる", ["fac:mer-2", "tre+2", "tens+1", "legacy:banker_punished"], 3, "close"),
      O("破綻の処理を官僚に任せる", ["fac:bur+2", "tre-1", "legacy:bankruptcy_office"], 3, "mid"),
      O("預金者への分配を国が仲立ちする", ["tre-3", "fac:com+2", "legacy:depositors_paid"], 3, "open"),
    ], N(["stab-2", "tens+2"], 3)),
    Z("破綻の記憶は、国の金融の仕組みを書き換えるきっかけになった。", [
      O("銀行の規則を法で定める", ["law:economy=regulation", "fac:mer-1", "fac:bur+1"], null, "close"),
      O("信用を支える制度を作る", ["inst:bank_charter", "fac:mer+1"], null, "open"),
      O("顛末を商人の戒めとして語らせる", ["legend:bank_fall", "fac:art+1"], null, "mid"),
    ], N([], null)),
  ],
});
