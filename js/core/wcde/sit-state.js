// v7.6.1: 政治・統治の局面。史実の型（国勢調査への恐れ・重税の一揆・偽王・官職の売買・特権状の要求・粛清）。
import { T, O, S, Z, N } from "./situations-lib.js";

T({
  id: "pol.census_fear", flavor: true, title: "国勢調査への恐れ", truth: "history", e: [1, 5], needs: { inst: ["census"] }, cast: ["farmer", "cleric", "noble", "merchant"], cd: 600, pk: "scale",
  stages: [
    S("調査の役人が村々を回り始めると、「新しい税の前触れだ」という噂が広まった。{who}が、役人を村に入れるなと説いて回っている。", [
      O("調査の目的を布告で説明する", ["fac:bur+1", "fac:com+1", "legacy:census_explained", "tens-1"], 1, "open"),
      O("護衛をつけて調査を続ける", ["stab-1", "tens+2", "legacy:census_guarded"], 2, "close"),
      O("いったん調査を中断する", ["tre-1", "legacy:census_paused"], 3, "mid"),
    ], N(["tens+1"], 3)),
    S("布告は読み上げられたが、字の読めない者の間では、中身が歪んで伝わっていく。", [
      O("読み聞かせの役人を増やす", ["tre-1", "fac:bur+1", "legacy:town_criers"], 3, "open"),
      O("税を軽くする約束を添える", ["tre-2", "tens-2", "legacy:tax_promise"], 3, "open"),
      O("噂を流す者を捕らえる", ["tens+2", "fac:com-2", "legacy:rumor_arrest"], 2, "close"),
    ], N(["tens+1"], 3)),
    S("村で役人が襲われ、台帳が焼かれた。調査は止まり、村々は固く口を閉ざしている。", [
      O("軍を出して鎮める", ["tre-2", "fac:mil+1", "tens+2", "legacy:census_riot_crushed", "seed:pol.tax_revolt@36"], 3, "close"),
      O("首謀者だけを罰し、調査は日を改める", ["tens+1", "legacy:census_second_try"], 3, "mid"),
      O("調査を取りやめ、別の方法を探す", ["fac:bur-2", "legacy:census_abandoned"], 3, "open"),
    ], N(["stab-1", "tens+1"], 3)),
    Z("不完全なまま残った台帳は、この国で最初の人口の記録になった。", [
      O("不完全でもそのまま使う", ["legacy:rough_ledger", "fac:bur+1"], null, "mid"),
      O("数年かけてやり直す", ["tre-2", "legacy:ledger_redo", "fac:bur+1"], null, "close"),
      O("調査の顛末を年代記に収める", ["legend:first_count", "fac:art+1"], null, "open"),
    ], N([], null)),
  ],
});

T({
  id: "pol.tax_revolt", flavor: true, title: "重税への一揆", truth: "history", e: [1, 5], needs: { press: { fiscal: 0.25 }, legacy: ["tax_hike_instead", "debased_coin", "tax_delay", "bubble_taxed", "census_riot_crushed", "ev_fiscal", "ev_rebel_peasant"], alt: true }, cast: ["farmer", "commoner", "soldier", "noble"], cd: 480, pk: "fiscal", w: 1.2,
  stages: [
    S("取り立てが厳しくなった春、{place}の村々で、{who}を中心に年貢の減免を求める訴えが集まった。", [
      O("代表を迎えて話を聞く", ["fac:com+2", "tre-1", "legacy:petition_heard", "@rg=dem leg+1"], 1, "open"),
      O("訴えを退け、取り立てを急がせる", ["tre+2", "tens+3", "legacy:petition_refused"], 2, "close"),
      O("役人の不正だけを正す", ["fac:bur-1", "fac:com+1", "legacy:officials_blamed"], 1, "mid"),
    ], N(["tens+2"], 2)),
    S("交渉は長引き、村々の間を使者が行き交っている。", [
      O("税の一部を免じる", ["tre-3", "tens-2", "legacy:tax_remitted", "fac:com+2"], 3, "open"),
      O("期限を延ばして時を稼ぐ", ["tre-1", "stab-1", "legacy:tax_delay"], 3, "mid"),
      O("首謀者を捕らえる", ["tens+2", "fac:com-2", "fig:jail", "legacy:ringleaders_seized"], 2, "close"),
    ], N(["tens+2", "stab-1"], 2)),
    S("{place}で蜂起が起きた。鍬と鎌を手にした群れが、役所を取り囲んでいる。", [
      O("軍を出して蜂起を鎮める", ["fac:mil+2", "tre-2", "tens+3", "fig:die", "legacy:revolt_crushed", "seed:pol.charter@240", "@cast=soldier fac:mil-2"], 3, "close"),
      O("交渉の使者を送る", ["fac:com+1", "tens-1", "legacy:revolt_parley"], 3, "open"),
      O("貴族の私兵に鎮圧を任せる", ["fac:nob+2", "fac:com-3", "legacy:revolt_by_lords"], 3, "close"),
    ], N(["stab-2", "tens+2"], 3)),
    Z("一揆の顛末は、農民たちの間で長く語られることになった。", [
      O("鎮めた者を表彰する", ["fac:mil+1", "fac:com-1", "legacy:revolt_memory_state"], null, "close"),
      O("訴えの一部を法に取り入れる", ["law:economy=regulation", "fac:com+2", "legend:good_petition"], null, "open"),
      O("役人の取り立ての手順を改める", ["inst:courts", "fac:bur-1", "legacy:collection_reform"], null, "mid"),
    ], N(["legend:rumor"], null)),
  ],
});

T({
  id: "pol.pretender", flavor: true, title: "偽王の出現", truth: "history", e: [1, 4], rg: ["auth", "mon"], needs: { press: { unrest: 0.3 }, legacy: ["hostage_child_sent", "succession_pact_hint", "royal_match_dowry", "purge_done"], alt: true }, cast: ["noble", "general", "cleric", "commoner"], cd: 900, pk: "unrest",
  stages: [
    S("遠い地方で、{who}が「亡くなったはずの先の王家の者が生きていた」と触れ回り始めた。名乗り出た若者は、確かに面差しが似ているという。", [
      O("若者を宮廷へ召し出して確かめる", ["fac:nob+1", "leg-1", "legacy:pretender_summoned"], 1, "open"),
      O("偽者として即座に討伐の兵を出す", ["fac:mil+2", "tre-2", "legacy:pretender_hunted"], 2, "close"),
      O("噂を放置して成り行きを見る", ["tens+1", "legacy:pretender_ignored"], 3, "mid"),
    ], N(["tens+1"], 3)),
    S("若者は宮廷で問答を受けた。昔のことをよく知っているが、決め手になる証はない。", [
      O("親族として遇し、地方に所領を与える", ["tre-2", "fac:nob+1", "legacy:pretender_pensioned"], 3, "open"),
      O("偽者と断じて牢に入れる", ["leg-1", "tens+1", "legacy:pretender_jailed"], 3, "close"),
      O("身元の調査を命じる", ["tre-1", "fac:bur+2", "legacy:pretender_inquiry"], 3, "mid"),
    ], N(["stab-1"], 3)),
    S("討伐の兵が着く前に、若者のもとへ不満を抱く者たちが集まった。{place}の周りでは、旗が立ち並んでいる。", [
      O("兵を増やして一気に攻める", ["tre-3", "fac:mil+2", "tens+2", "legacy:pretender_war"], 3, "close"),
      O("支持者に恩赦を約し、切り崩す", ["tre-1", "stab+1", "legacy:pretender_amnesty"], 3, "open"),
      O("王家の秘宝を示して正統を証す", ["leg+2", "fac:clr+1", "legacy:pretender_regalia"], 3, "mid"),
    ], N(["stab-2", "tens+2"], 3)),
    Z("若者の素性は、今も人々の間で語り合われている。", [
      O("史書には偽者と記させる", ["legacy:pretender_false", "fac:art-1", "fac:bur+1"], null, "close"),
      O("結論を書かず、諸説を並べさせる", ["legend:lost_heir", "fac:art+1"], null, "open"),
      O("正統の証を公に示す行事を開く", ["inst:festival", "fac:nob+1", "leg+1"], null, "mid"),
    ], N(["legend:rumor"], null)),
  ],
});

T({
  id: "pol.venal_offices", flavor: true, title: "官職の売買", truth: "history", e: [1, 5], needs: { press: { fiscal: 0.3 }, noinst: ["bureaucracy_plan"] }, cast: ["merchant", "noble", "official", "banker"], cd: 600, pk: "fiscal",
  stages: [
    S("国庫が乏しいなか、{who}が「官職を金で譲ってはどうか」と進言した。買い手は、すでに列をなしている。", [
      O("官職の一部を売り出す", ["tre+4", "fac:mer+2", "fac:bur-2", "legacy:offices_sold"], 1, "open"),
      O("売官を禁じ、倹約で乗り切る", ["tre-1", "fac:bur+1", "stab+1", "legacy:offices_not_sold"], 2, "close"),
      O("官職でなく称号だけを売る", ["tre+2", "fac:nob-1", "legacy:titles_sold"], 1, "mid"),
    ], N(["tre-1"], 2)),
    S("売り出された官職は、すぐに買い手がついた。買った者たちは、元を取ろうと動き出している。", [
      O("売った官職を世襲にも認める", ["tre+2", "fac:bur-2", "legacy:offices_hereditary"], 3, "open"),
      O("売官の収入を国庫の穀倉に回す", ["inst:granary", "fac:com+1", "legacy:office_money_granary"], 3, "mid"),
      O("買った者に、勤めの審査を課す", ["fac:bur+2", "fac:mer-1", "legacy:office_exam"], 3, "close"),
    ], N(["fac:bur-1"], 3)),
    S("倹約の布告に、役所の中から不満の声が上がった。給与の遅れた者が、賄賂に手を出し始めている。", [
      O("給与の遅れを優先して払う", ["tre-3", "fac:bur+2", "legacy:salary_priority"], 3, "open"),
      O("賄賂を厳しく取り締まる", ["fac:bur-1", "stab+1", "legacy:bribe_crackdown"], 3, "close"),
      O("見て見ぬふりをする", ["fac:bur+1", "tens+1", "legacy:bribe_tolerated"], 3, "mid"),
    ], N(["stab-1", "fac:bur-1"], 3)),
    Z("官職をめぐるこの時期の出来事は、のちの役所の気風に影を落とした。", [
      O("売官を禁じる法を定める", ["law:admin=bureaucracy", "fac:bur+2", "fac:mer-1"], null, "close"),
      O("売買の相場を公に定める", ["inst:bank_charter", "fac:mer+1", "legend:price_of_office"], null, "open"),
      O("誰も語らぬよう、記録を伏せる", ["legacy:silenced", "fac:art-1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "pol.charter", flavor: true, title: "特権状の要求", truth: "history", e: [1, 4], rg: ["mon", "auth"], needs: { press: { unrest: 0.25 }, legacy: ["revolt_crushed", "tax_hike_instead", "bailout", "debased_coin", "pretender_war"], alt: true }, cast: ["noble", "cleric", "merchant", "general"], cd: 900, pk: "unrest", w: 1.1,
  stages: [
    S("度重なる出費と敗戦に、{who}を中心に有力者たちが集まった。「王も法に従うべきだ」という要求書が、{place}に届けられた。", [
      O("要求書を受け取り、交渉に応じる", ["fac:nob+2", "leg+1", "legacy:charter_talks", "@rg=mon stab-1"], 1, "open"),
      O("拒んで、反対者の所領を没収する", ["fac:nob-3", "tens+2", "fig:exile", "legacy:charter_refused"], 2, "close"),
      O("一部だけ呑んで、残りは棚上げにする", ["fac:nob+1", "legacy:charter_partial"], 1, "mid"),
    ], N(["tens+1", "fac:nob-1"], 2)),
    S("交渉は、条文の一つ一つをめぐって続いた。税を決める権利と、裁判を受ける権利が焦点になっている。", [
      O("課税には議会の同意を要すると認める", ["law:constitution=written", "tre-1", "fac:nob+2", "fac:mer+2"], 3, "open"),
      O("裁判の手続きだけを保証する", ["inst:courts", "fac:bur+1", "stab+1"], 3, "mid"),
      O("条文を曖昧にして先送りする", ["stab-1", "legacy:charter_vague"], 3, "close"),
    ], N(["stab-1"], 3)),
    S("要求を退けられた有力者たちが兵を集め、{place}の近くに陣を構えた。", [
      O("戦わず、すべての条件を呑む", ["law:constitution=written", "leg-2", "fac:nob+3", "fac:mil-2"], 3, "open"),
      O("軍を出して決着をつける", ["tre-3", "fac:mil+2", "tens+3", "legacy:charter_war"], 3, "close"),
      O("教会に調停を頼む", ["fac:clr+2", "legacy:charter_mediated"], 3, "mid"),
    ], N(["stab-2"], 3)),
    Z("この要求と、その結末は、国の「王と法」の関係を長く方向づけた。", [
      O("条文を碑に刻み、広場に立てる", ["legend:charter_stone", "fac:bur+1", "fac:nob+1"], null, "open"),
      O("写しを各地の役所に配る", ["inst:assembly", "fac:bur+1", "legacy:charter_copies"], null, "mid"),
      O("条文を王の宝物庫に納め、封じる", ["legacy:charter_sealed", "fac:nob-1"], null, "close"),
    ], N([], null)),
  ],
});

T({
  id: "pol.purge", flavor: true, title: "粛清の嵐", truth: "history", e: [1, 5], rg: ["auth", "mon"], needs: { press: { unrest: 0.35 }, legacy: ["pretender_war", "pretender_hunted", "charter_war", "bucket_battle", "ev_coup_threat", "ev_rebel_noble"], alt: true }, cast: ["official", "general", "noble", "cleric"], cd: 900, pk: "unrest",
  stages: [
    S("陰謀の密告が相次いだ。{who}は「宮廷には裏切り者が潜んでいる」と断言し、調べを求めている。", [
      O("密告を調べさせる", ["fac:bur+1", "tens+1", "legacy:purge_inquiry"], 1, "mid"),
      O("疑わしい者を一斉に捕らえる", ["fac:mil+2", "stab-2", "tens+2", "legacy:purge_arrests"], 2, "close"),
      O("密告そのものを禁じる", ["fac:bur-1", "stab+1", "legacy:denunciation_banned"], 3, "open"),
    ], N(["stab-1", "tens+1"], 2)),
    S("調べは進んだが、証拠は乏しく、告発する者の顔ぶれもまた怪しいことがわかってきた。", [
      O("告発した側も調べる", ["fac:bur+1", "leg+1", "fig:jail", "legacy:accusers_probed"], 3, "open"),
      O("構わず、疑わしい者を罰する", ["fac:mil+1", "tens+2", "legacy:punished_by_doubt"], 2, "close"),
      O("証拠のない者は釈放する", ["stab+1", "fac:nob+1", "legacy:released_unproven"], 3, "mid"),
    ], N(["stab-1"], 2)),
    S("処刑は続き、宮廷には沈黙が降りた。出世を望む者たちは、競って密告を重ねている。", [
      O("処刑をやめ、恩赦を出す", ["stab+2", "tens-2", "leg-1", "legacy:purge_pardon"], 3, "open"),
      O("さらに範囲を広げる", ["fac:mil+2", "tens+3", "stab-2", "legacy:purge_widened"], 3, "close"),
      O("密告の見返りを禁じる布告を出す", ["fac:bur+1", "legacy:no_reward_denounce"], 3, "mid"),
    ], N(["stab-2", "tens+2"], 3)),
    Z("嵐が過ぎたあとの宮廷には、人々の語らぬ記憶が残った。", [
      O("犠牲者の名誉を回復する", ["legend:purge_victims", "fac:nob+2", "fac:mil-1"], null, "open"),
      O("嵐のことは、公には語らせない", ["legacy:purge_silenced", "legacy:silenced"], null, "close"),
      O("手続きの定めを設けて、再発を防ぐ", ["inst:courts", "fac:bur+2"], null, "mid"),
    ], N(["legacy:purge_done"], null)),
  ],
});

// ---- こだま: 世代を超えて、かつての人物の名が語られる（{old} は、国の記憶に残る人物。無ければ「かつての騒ぎの当事者」）
T({
  id: "echo.revolt", flavor: true, title: "一揆の記憶", truth: "history", e: [2, 5], needs: { legacy: ["revolt_crushed", "ringleaders_seized", "revolt_by_lords", "census_riot_crushed"], legacyAge: 600 }, cast: ["farmer", "poet", "official", "noble"], cd: 900, pk: "unrest",
  stages: [
    S("数十年前、{old}が率いた一揆の話が、{place}で再び語られている。{who}が、その名を冠した祭りを開きたいと願い出た。", [
      O("祭りを許し、犠牲者を悼む場とする", ["fac:com+2", "leg+1", "legacy:revolt_remembered"], 1, "open"),
      O("許さず、一揆の名を口にすることを戒める", ["tens+2", "fac:nob+1", "legacy:revolt_name_banned"], 2, "close"),
      O("名は伏せ、豊作を祝う祭りとして許す", ["fac:com+1", "inst:festival"], 3, "mid"),
    ], N(["tens+1"], 2)),
    S("許された祭りは、思いのほか大きな集まりになった。広場では、当時の歌がうたわれている。", [
      O("祭りの費用を国が持つ", ["tre-2", "fac:com+2", "legacy:revolt_festival_funded"], 3, "open"),
      O("役人を送って、集まりを見守らせる", ["fac:bur+1", "legacy:revolt_festival_watched"], 3, "mid"),
      O("規模を縮めさせる", ["tens+1", "fac:com-1"], 3, "close"),
    ], N([], 3)),
    S("禁じられた一揆の名は、かえって人々の口の端に上った。夜ごと、壁には落書きが現れる。", [
      O("落書きを消し、見張りを立てる", ["tre-1", "tens+2", "legacy:graffiti_watch"], 3, "close"),
      O("当時の取り立ての非を、公に認める", ["leg-1", "tens-3", "fac:com+2", "legacy:old_wrong_admitted"], 3, "open"),
      O("何事もなかったように振る舞う", ["tens+1"], 3, "mid"),
    ], N(["stab-1", "tens+2"], 3)),
    Z("一揆の記憶は、この国の「民と取り立て」の語りとして、新しい世代に受け継がれた。", [
      O("{old}の名を、碑に刻む", ["legend:revolt_stone", "fac:com+1"], null, "open"),
      O("取り立ての手順を法に定める", ["law:economy=regulation", "fac:bur+1"], null, "close"),
      O("物語として書き残させる", ["legend:revolt_tale", "fac:art+1"], null, "mid"),
    ], N([], null)),
  ],
});

T({
  id: "echo.purge", flavor: true, title: "粛清の清算", truth: "history", e: [2, 5], needs: { legacy: ["purge_widened", "purge_silenced", "purge_arrests", "punished_by_doubt", "silenced"], legacyAge: 480 }, cast: ["noble", "official", "scholar", "general"], cd: 900, pk: "unrest",
  stages: [
    S("かつて{old}の名が消された粛清の記録を、{who}が掘り起こした。遺族は、名誉の回復を求めて列をなしている。", [
      O("名誉を回復し、記録を改めさせる", ["leg+2", "fac:nob+2", "fac:mil-1", "legacy:purge_rehabilitated"], 1, "open"),
      O("古いことだと退ける", ["fac:mil+1", "tens+2", "legacy:purge_refused_again"], 2, "close"),
      O("調査の場を設ける", ["tre-1", "fac:bur+2", "legacy:purge_inquiry_again"], 1, "mid"),
    ], N(["tens+1"], 2)),
    S("調べは進み、当時の判決に、証拠の捏造があったことが明らかになった。", [
      O("当時の担当者を罰する", ["fac:bur-1", "tens-1", "legacy:purge_officials_punished"], 3, "open"),
      O("制度の欠陥として、手続きを改める", ["inst:courts", "fac:bur+2"], 3, "mid"),
      O("結果を公にしない", ["legacy:purge_report_sealed", "fac:art-1"], 3, "close"),
    ], N(["stab-1"], 3)),
    S("退けられた遺族は、国外の知人を通じて、事件を広めようとしている。", [
      O("国外への手紙を差し止める", ["tens+2", "fac:art-1", "legacy:letters_stopped"], 3, "close"),
      O("遺族の代表を招き、話を聞く", ["fac:nob+1", "leg+1", "legacy:families_heard"], 3, "open"),
      O("補償として年金を与える", ["tre-2", "legacy:purge_pensions"], 3, "mid"),
    ], N(["tens+2"], 3)),
    Z("粛清の清算は、この国で権力が人を裁くとはどういうことかを、改めて問い直した。", [
      O("{old}の名誉を公に回復する", ["legend:purge_honor", "fac:nob+1"], null, "open"),
      O("裁判の独立を、法に書き込む", ["law:constitution=written", "fac:bur+1"], null, "mid"),
      O("事件を、教訓として年代記に記す", ["legend:purge_chronicle", "fac:art+1"], null, "close"),
    ], N([], null)),
  ],
});
