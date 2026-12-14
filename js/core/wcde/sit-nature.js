// v7.6.1: 自然と知の局面。彗星・疫病と隔離・大洪水・噴火の冬・印刷機・暦の改革。
import { T, O, S, Z, N } from "./situations-lib.js";

T({
  id: "nat.comet", flavor: true, title: "彗星の到来", truth: "history", e: [0, 5], w: 0.8, cast: ["scholar", "cleric", "poet", "commoner"], cd: 1200,
  stages: [
    S("夜空に、尾を引く星が現れた。{who}は「世の移り変わりの前触れだ」と言い、人々は不安げに空を見上げている。", [
      O("学者に観測を命じ、記録させる", ["fac:art+1", "spread:nat.comet@0", "legacy:comet_observed"], 1, "open"),
      O("祈禱を命じる", ["fac:clr+2", "tre-1", "spread:nat.comet@0", "legacy:comet_prayers"], 2, "close"),
      O("噂を取り締まる", ["tens+1", "fac:com-1", "spread:nat.comet@0", "legacy:comet_rumor_banned"], 3, "close"),
    ], N(["tens+1"], 3)),
    S("観測の記録は積み上がり、星の動きに規則があるらしいと学者たちが言い始めた。", [
      O("観測所を設ける", ["inst:calendar_office", "fac:art+2"], 3, "open"),
      O("記録を国の文庫に納める", ["inst:archive", "fac:bur+1"], 3, "mid"),
      O("学者の説は公にしない", ["fac:art-1", "fac:clr+1", "legacy:comet_science_hidden"], 3, "close"),
    ], N([], 3)),
    S("祈りのさなか、病や飢えが広がると、人々は星のせいにし始めた。", [
      O("儀式を盛大にして人々を鎮める", ["tre-2", "stab+1", "legacy:comet_ritual"], 3, "close"),
      O("星と病は無関係だと布告する", ["fac:clr-1", "fac:art+1", "legacy:comet_denied"], 3, "open"),
      O("星の絵を描かせて配る", ["legend:comet_picture", "fac:art+1"], 3, "mid"),
    ], N(["stab-1", "tens+1"], 3)),
    Z("彗星は去ったが、それをどう受け取ったかが、国の気風になった。", [
      O("年代記に前兆として記す", ["legend:comet_omen", "fac:clr+1", "seed:leg.prophet@8"], null, "close"),
      O("観測の成果として記す", ["legacy:comet_scientific", "fac:art+1"], null, "open"),
      O("記念の祭りを開く", ["inst:festival", "stab+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "nat.plague", flavor: true, title: "疫病と隔離", truth: "history", e: [1, 5], needs: { minPop: 30000 }, cast: ["physician", "official", "merchant", "cleric"], cd: 600, pk: "hunger",
  stages: [
    S("港から入った病が{place}で広がり始めた。{who}が、発病した家を封じ、港を閉めることを求めている。", [
      O("港と関を閉ざす", ["tre-3", "fac:mer-2", "legacy:ports_closed"], 1, "close"),
      O("発病した家を封じ、看護人をつける", ["tre-2", "fac:com+1", "legacy:homes_sealed"], 1, "mid"),
      O("祈りと施しで対処する", ["fac:clr+2", "tre-1", "legacy:plague_prayers"], 2, "open"),
    ], N(["stab-1", "tens+1"], 2)),
    S("封じた町から、夜に逃げ出す者が出ている。", [
      O("見張りを立てて脱出を防ぐ", ["tre-2", "tens+2", "legacy:plague_watch"], 3, "close"),
      O("郊外に隔離の場を設ける", ["inst:quarantine", "tre-3", "legacy:lazaretto"], 3, "open"),
      O("逃げる者を見逃す", ["tens-1", "stab-2", "legacy:plague_spread", "seed:leg.prophet@24", "spread:nat.plague@4"], 2, "mid"),
    ], N(["stab-2"], 2)),
    S("病は広がり、亡骸の弔いも追いつかない。人々は、誰かのせいだと囁き始めた。", [
      O("弔いの穴を掘らせ、秩序を保つ", ["tre-2", "fac:bur+1", "legacy:plague_pits"], 3, "mid"),
      O("噂に流された迫害を止める", ["tens-2", "fac:clr-1", "legacy:persecution_stopped"], 3, "open"),
      O("疑われた者を処罰する", ["tens+2", "legacy:scapegoats"], 3, "close"),
    ], N(["stab-2", "pop-1"], 3)),
    Z("病が去ったあと、国は多くを失い、いくつかを学んだ。", [
      O("検疫の制度を恒久にする", ["inst:quarantine", "fac:mer-1"], null, "close"),
      O("病人と死者の記録を整える", ["inst:archive", "fac:bur+1", "legacy:health_records"], null, "open"),
      O("犠牲者の鎮魂の儀を営む", ["inst:memorial_rite", "stab+1"], null, "mid"),
    ], N(["pop-1"], null)),
  ],
});

T({
  id: "nat.flood", flavor: true, title: "大洪水と堤防", truth: "history", e: [0, 5], cast: ["governor", "farmer", "official", "noble"], cd: 480, pk: "hunger", w: 1.1,
  stages: [
    S("長雨で川があふれ、{place}の低地が水に沈んだ。{who}が、堤を切って水を逃がすか、守り抜くかの決断を迫っている。", [
      O("堤を守り抜かせる", ["tre-3", "fac:com-1", "legacy:levee_held"], 1, "close"),
      O("下流の田を犠牲にして堤を切る", ["fac:com-3", "fac:nob+1", "legacy:levee_cut"], 2, "close"),
      O("住民を高台に移す", ["tre-2", "fac:com+1", "legacy:evacuated"], 1, "open"),
    ], N(["stab-1", "pop-1"], 2)),
    S("水が引いたあと、泥と流木の中で、人々は家を探している。", [
      O("復旧の資金を貸し出す", ["tre-3", "fac:com+2", "legacy:reconstruction_loans"], 3, "open"),
      O("労役で堤を築き直させる", ["tens+1", "tre-1", "legacy:corvee_levee"], 3, "close"),
      O("被災した土地の税を免じる", ["tre-2", "tens-2", "legacy:flood_tax_waived"], 3, "open"),
    ], N(["pop-1", "tens+1"], 3)),
    S("切られた堤の下流で、田を失った者たちが訴えている。補償か、さもなくば報復を、と。", [
      O("補償を約束する", ["tre-3", "tens-2", "legacy:flood_compensation"], 3, "open"),
      O("訴えを退ける", ["tens+3", "fac:com-2", "legacy:flood_petition_refused"], 3, "close"),
      O("治水を担う役所を設ける", ["inst:dikes", "fac:bur+2"], 3, "mid"),
    ], N(["tens+2"], 3)),
    Z("洪水の年は、その後の治水の語りの起点になった。", [
      O("堤防の網を築く", ["inst:dikes", "tre-2"], null, "mid"),
      O("治水の技を書に残させる", ["legend:flood_lore", "fac:art+1"], null, "open"),
      O("洪水の年を暦に刻む", ["legacy:flood_year", "inst:calendar_office"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "nat.volcano_winter", flavor: true, title: "噴火の冬", truth: "history", e: [0, 5], w: 0.5, cast: ["scholar", "cleric", "farmer", "official"], cd: 1500, pk: "hunger",
  stages: [
    S("遠くで山が噴き、空は灰色に霞んだ。夏だというのに、{place}では霜が降りている。{who}は、天が怒っているのだと言う。", [
      O("倉の穀物を数えさせ、配給を備える", ["tre-2", "fac:bur+1", "spread:nat.volcano_winter@0", "legacy:cold_ration_ready"], 1, "open"),
      O("悔い改めの祈りを命じる", ["fac:clr+2", "legacy:cold_prayers", "seed:eco.bread_riot@14"], 2, "close"),
      O("税を軽くして様子を見る", ["tre-3", "tens-2", "spread:nat.volcano_winter@0", "legacy:cold_tax_relief"], 1, "open"),
    ], N(["stab-1"], 2)),
    S("凶作の年が続いた。人々は村を捨てて、都へ向かい始めた。", [
      O("都の門で流民を受け入れる", ["tre-3", "pop+1", "legacy:refugees_accepted"], 3, "open"),
      O("流民を元の村へ送り返す", ["tens+2", "fac:com-2", "legacy:refugees_returned"], 3, "close"),
      O("荒れ地を与えて開拓させる", ["tre-1", "pop+1", "legacy:refugees_settled"], 3, "mid"),
    ], N(["pop-1", "tens+2"], 3)),
    S("祈りの甲斐なく、冬は続いた。人々の怒りは、祈りを命じた者に向かい始めた。", [
      O("失政を認めて救済に切り替える", ["leg-1", "tre-3", "fac:com+2", "legacy:cold_pivot"], 3, "open"),
      O("異端のせいにして責任を逸らす", ["tens+2", "legacy:cold_scapegoat"], 3, "close"),
      O("祈りをいっそう盛大にする", ["tre-2", "fac:clr+2", "legacy:cold_more_prayers"], 3, "mid"),
    ], N(["stab-2"], 3)),
    Z("冷たい年々は、のちの世まで「あの年」として語り継がれた。", [
      O("凶作の年を暦に記し、語り継がせる", ["legend:year_without_summer", "fac:art+1"], null, "open"),
      O("国の穀倉を設ける", ["inst:granary", "fac:com+1"], null, "mid"),
      O("飢えの教訓を行政の定めにする", ["law:admin=districts", "fac:bur+1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "sci.press", flavor: true, title: "印刷機と写字生", truth: "history", e: [3, 5], cast: ["inventor", "scholar", "cleric", "merchant"], cd: 1200, pk: "knowledge",
  stages: [
    S("{who}が、文字を一枚の版から何百枚も刷る仕掛けを作ったと知らせてきた。写字生たちは青ざめている。", [
      O("工房に特許を与えて支える", ["inst:printing_house", "tre-2", "fac:art+2", "fac:clr-1", "spread:sci.press@36"], 1, "open"),
      O("教会の検閲のもとでだけ許す", ["fac:clr+2", "fac:art-1", "legacy:press_licensed"], 2, "close"),
      O("写字生の職を守るため禁じる", ["fac:art-2", "fac:clr+1", "legacy:press_banned"], 3, "close"),
    ], N(["fac:art-1"], 3)),
    S("刷られた書物は安く出回り、読み書きを覚えようとする者が増えている。", [
      O("学校を増やして読み書きを広げる", ["law:education=schools", "tre-3"], 3, "open"),
      O("暦や農書の印刷を奨励する", ["fac:com+1", "legacy:practical_books"], 3, "open"),
      O("書物の流通を調べる役所を置く", ["fac:bur+1", "legacy:book_office"], 3, "mid"),
    ], N([], 3)),
    S("許可を得た書物だけが刷られるはずが、許可のない小冊子が密かに出回り始めた。", [
      O("小冊子の印刷者を罰する", ["tens+2", "fac:art-2", "legacy:pamphlet_punished"], 3, "close"),
      O("検閲の基準を緩める", ["fac:clr-1", "fac:art+1", "legacy:censorship_loosened"], 3, "open"),
      O("見逃して様子を見る", ["legacy:pamphlet_tolerated"], 3, "mid"),
    ], N(["tens+1"], 3)),
    Z("印刷という新しい力を、この国がどう扱ったかは、のちの知の広がりを決めた。", [
      O("出版の保護を法に定める", ["law:culture=protection", "fac:art+1"], null, "open"),
      O("王立の印刷所を設ける", ["inst:printing_house", "fac:art+2"], null, "mid"),
      O("最初に刷られた書物の話を伝える", ["legend:first_print", "fac:art+1"], null, "open"),
    ], N([], null)),
  ],
});

T({
  id: "sci.calendar", flavor: true, title: "暦の改革", truth: "history", e: [1, 5], cast: ["scholar", "cleric", "official", "noble"], cd: 1200, pk: "knowledge",
  stages: [
    S("暦が季節からずれ、祭りの日と種まきの時期が合わなくなってきた。{who}が、暦を改めるよう求めている。", [
      O("学者を集めて新しい暦を作らせる", ["inst:calendar_office", "tre-2", "fac:art+2"], 1, "open"),
      O("古い暦を守り、祭りの日を動かさない", ["fac:clr+2", "legacy:old_calendar_kept"], 3, "close"),
      O("近隣の国の暦を借りる", ["tre-1", "legacy:calendar_borrowed"], 2, "mid"),
    ], N(["fac:art-1"], 3)),
    S("新しい暦では、ある月の十日分が一度に飛ぶことになった。人々は「日が盗まれた」と口にしている。", [
      O("事情を詳しく布告する", ["fac:bur+1", "tens-1", "legacy:calendar_explained"], 3, "open"),
      O("家賃や税の日割りを調整する", ["tre-2", "tens-2", "legacy:calendar_adjusted"], 3, "open"),
      O("反対の声を抑える", ["tens+2", "legacy:calendar_riot"], 3, "close"),
    ], N(["tens+1"], 3)),
    S("借りた暦は、隣国の祭りに合わせてあり、国の祭りとずれている。", [
      O("祭りの日を新しい暦に合わせ直す", ["fac:clr-1", "legacy:festivals_moved"], 3, "open"),
      O("二つの暦を併用する", ["tre-1", "legacy:two_calendars"], 3, "mid"),
      O("借りた暦を捨てる", ["tre-1", "legacy:calendar_discarded"], 3, "close"),
    ], N(["stab-1"], 3)),
    Z("暦をめぐる騒ぎは、国の時間の感覚を新しくした。", [
      O("暦の官庁を恒久にする", ["inst:calendar_office", "fac:bur+1"], null, "mid"),
      O("暦と祭りの書を編ませる", ["legend:calendar_book", "fac:art+1"], null, "open"),
      O("新しい暦の始まりを記念の祭りとする", ["inst:festival", "stab+1"], null, "close"),
    ], N([], null)),
  ],
});
