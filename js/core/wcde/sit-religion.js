// v7.6.1: 宗教の局面（史実の型・伝承の型・こだまの型）と、珍事件（死者の裁判）。
import { T, O } from "./situations-lib.js";

// ---- 1. 異端の説教者（史実の型: 宗教論争・異端審問・寛容と国教）
T({
  id: "rel.heretic", title: "異端の説教者", truth: "history", e: [1, 4], needs: { faith: true }, cast: ["cleric", "scholar", "noble", "commoner"],
  stages: [
    { body: "{place}で、{who}が公認の教えと異なる解釈を説き始めた。聴衆は日ごとに増えている。", gap: [3, 8],
      opts: [
        O("公開の論争の場を設ける", ["fac:clr-1", "fac:art+1", "legacy:debate", "@cast=scholar fac:art+2", "@cast=cleric fac:clr+2", "@rg=dem leg+1"], 1),
        O("異端として告発する", ["fac:clr+3", "tens+2", "stab-1", "@cast=noble fac:nob-2", "@cast=commoner fac:com-3", "@rg=mon leg+1"], 2),
        O("保護して説教を許す", ["fac:clr-3", "fac:com+2", "fig:rise", "legacy:protected_heresy", "@cast=noble fac:nob+2", "@cast=cleric fac:clr+1"], 3),
      ], none: O("何もしない", ["tens+1", "@cast=commoner fac:com+1"], 3) },
    { body: "論争は数日に及び、書き留められた応酬は写本となって各地に出回った。", gap: [3, 9],
      opts: [
        O("主張の一部を認め、教義を修正する", ["fac:clr-2", "fac:art+2", "law:religion=tolerant", "legacy:reform_faith", "@eb=late fac:com+2"], 4),
        O("論点をすり替えて打ち切る", ["fac:clr+1", "fac:art-1", "stab-1", "@cast=scholar fac:art-2"], 2),
        O("書物の流通を取り締まる", ["fac:art-3", "fac:clr+2", "tre-1", "@eb=late fac:com-2", "@rg=dem leg-1"], 4),
      ], none: O("何もしない", ["fac:art+1", "tens+1"], 3) },
    { body: "告発を受け、{who}の一党は捕らえられた。取り調べは街の人々の注目を集めている。", gap: [2, 6],
      opts: [
        O("公開で処刑する", ["fac:clr+2", "tens+3", "stab+1", "fig:die", "legacy:heresy_purge", "seed:rel.echo@600", "@cast=commoner fac:com-3", "@cast=noble fac:nob-1"], 4),
        O("改悛を条件に放免する", ["fac:clr+1", "tre-1", "legacy:forgiven_heretic", "@cast=scholar fac:art+1", "@rg=mon leg+1"], 4),
        O("国外へ追放する", ["tens+1", "fig:exile", "spread:rel.heretic@48", "legacy:exile_heresy", "@rg=mon leg+1", "@cast=cleric fac:clr+1"], 3),
      ], none: O("何もしない", ["stab-1", "tens+1"], 3) },
    { body: "教えは{who}の手を離れ、各地で独自の信者の群れが生まれつつある。", gap: [4, 10],
      opts: [
        O("二つの教えの併存を宣言する", ["law:religion=tolerant", "fac:clr-2", "tens-2", "stab+1", "@rg=dem leg+1"], 4),
        O("異端を禁じ、国教を定める", ["law:religion=state", "fac:clr+3", "tens+3", "fac:com-1", "legacy:orthodoxy_decreed", "@rg=auth stab+1"], 4),
        O("信者を地方へ移して分散させる", ["tre-2", "tens+1", "pop-1", "legacy:scattered_sect", "@eb=late fac:com-1"], 4),
      ], none: O("何もしない", ["tens+2", "stab-1"], 4) },
    { body: "{who}をめぐる騒ぎは、やがて一つの形に落ち着いた。", gap: [0, 0],
      opts: [
        O("記念の碑を建て、記憶を公式に刻む", ["fac:clr+1", "legend:martyr", "legacy:martyr_memory", "@cast=commoner fac:com+2"], null),
        O("記録を封印し、語ることを禁じる", ["fac:art-1", "stab+1", "legacy:silenced", "@rg=auth stab+1"], null),
        O("教会の改革として制度化する", ["inst:synod", "fac:clr-1", "fac:bur+2", "legacy:reform_faith", "@cast=cleric fac:clr+1"], null),
      ], none: O("何もしない", ["legend:rumor"], null) },
  ],
});

// ---- 2. 宗教会議の招集（史実の型: 教義の一本化と分裂）
T({
  id: "rel.council", title: "宗教会議の招集", truth: "history", e: [1, 4], needs: { faith: true }, cast: ["cleric", "official", "noble", "scholar"], cd: 480,
  stages: [
    { body: "教義をめぐる対立が深まり、{who}が各地の聖職者を集める会議を{place}で開くことを提案した。", gap: [4, 10],
      opts: [
        O("会議を召集し、議長を務める", ["fac:clr+2", "tre-2", "leg+1", "legacy:council", "@rg=mon leg+1", "@cast=official fac:bur+1", "@eb=early tre-1", "@eb=late fac:art+1", "@cast=scholar fac:art+1"], 1),
        O("会議を認めるが関与は避ける", ["fac:clr+1", "fac:bur+1", "stab-1", "@cast=cleric fac:clr+1", "@rg=dem fac:bur+1", "@rg=mon fac:nob+1", "@eb=late tens+1"], 1),
        O("会議を禁じる", ["fac:clr-3", "tens+2", "stab-1", "@cast=noble fac:nob+1", "@rg=dem leg-1", "@eb=early fac:com-1", "@cast=scholar fac:art-2"], 3),
      ], none: O("何もしない", ["tens+1", "@cast=cleric fac:clr-1"], 3) },
    { body: "会議は紛糾した。教義の一語をめぐって、昼夜を分かたず論じ合う日が続いた。", gap: [2, 6],
      opts: [
        O("教義を一本化し、異論を破門する", ["law:religion=state", "tens+3", "fac:clr+3", "legacy:dogma_fixed", "@eb=late fac:com-2", "@eb=early fac:clr+1", "@rg=dem leg-1", "@rg=mon leg+1", "@cast=scholar fac:art-2"], 3),
        O("折衷の信条を作らせる", ["fac:clr-1", "stab+2", "legacy:compromise_creed", "@cast=scholar fac:art+2", "@rg=dem leg+1", "@rg=mon fac:nob-1", "@eb=late fac:com+1", "@cast=cleric fac:clr-1"], 3),
        O("決着をつけず物別れに終わらせる", ["stab-2", "fac:clr-2", "legacy:schism_seed", "@cast=noble fac:nob+1", "@rg=auth stab-1", "@eb=early tens+1", "@cast=official fac:bur-1"], 2),
      ], none: O("何もしない", ["stab-1", "fac:clr-1"], 2) },
    { body: "合意のないまま会議が散ったあと、分かれた各派はそれぞれの指導者を立てた。", gap: [4, 12],
      opts: [
        O("二つの教会の併立を認める", ["law:religion=tolerant", "fac:clr-2", "legend:two_churches", "@rg=mon fac:nob-1", "@rg=dem leg+1", "@eb=late fac:com+1", "@cast=cleric fac:clr+1"], 3),
        O("有力な一派と結んで他を抑える", ["fac:clr+2", "tens+3", "legacy:faction_church", "@cast=noble fac:nob+2", "@cast=official fac:bur+1", "@rg=auth stab+1", "@eb=early fac:clr+1", "@eb=late fac:com-1"], 3),
        O("調停を投げ出す", ["stab-2", "tens+2", "@eb=late fac:com-1", "@rg=mon leg-1", "@cast=scholar fac:art-1", "@cast=noble fac:nob+1"], 3),
      ], none: O("何もしない", ["tens+2"], 3) },
    { body: "会議の決定は、のちの世まで国の宗教のかたちを左右することになった。", gap: [0, 0],
      opts: [
        O("決議を石に刻み、広場に立てる", ["legend:creed_stone", "fac:clr+1", "@cast=cleric fac:clr+1", "@rg=mon leg+1", "@eb=early tre-1", "@eb=late fac:art+1", "@rg=dem fac:com+1"], null),
        O("決議録を写して各地に配る", ["fac:bur+1", "fac:art+1", "legacy:creed_copies", "@cast=scholar fac:art+1", "@eb=early fac:bur-1", "@rg=auth fac:bur+1", "@cast=cleric fac:clr+1"], null),
        O("決議の執行を官僚に委ねる", ["inst:religious_office", "fac:bur+3", "fac:clr-1", "@cast=official fac:bur+1", "@rg=dem fac:com+1", "@rg=mon fac:nob-1", "@eb=late tre-1"], null),
      ], none: O("何もしない", [], null) },
  ],
});

// ---- 3. 聖遺物の奇跡（伝承の型: 真偽より「信じられた」ことが残る）
T({
  id: "rel.relic", flavor: true, title: "聖遺物の奇跡", truth: "legend", e: [1, 4], needs: { faith: true }, cast: ["commoner", "cleric", "merchant", "noble"],
  stages: [
    { body: "{place}の近くで、{who}が古い聖人のものと称する遺物を掘り出したという。病が癒えたという噂まで広まっている。", gap: [2, 6],
      opts: [
        O("聖職者に真偽を調べさせる", ["fac:clr+1", "tre-1", "legacy:relic_inquiry", "@cast=cleric fac:clr+1"], 1, "mid"),
        O("ただちに聖なるものと認める", ["fac:clr+2", "fac:com+2", "legacy:relic_cult", "@cast=merchant fac:mer+2"], 2, "open"),
        O("偽物として没収する", ["fac:com-2", "tens+2", "fac:clr+1", "@cast=commoner fac:com-1", "@cast=noble fac:nob-1"], 3, "close"),
      ], none: O("何もしない", ["fac:com+1"], 2) },
    { body: "調査に当たった者たちの意見は割れ、結論は国の判断に委ねられた。", gap: [2, 6],
      opts: [
        O("真正と認める", ["fac:clr+2", "legacy:relic_cult", "@rg=mon leg+1"], 2, "open"),
        O("偽造と断じる", ["fac:clr-1", "fac:art+1", "tens+1", "@eb=late fac:art+1"], 3, "close"),
        O("結論を保留する", ["stab-1", "@cast=merchant fac:mer+1"], 4, "mid"),
      ], none: O("何もしない", ["tens+1"], 4) },
    { body: "遺物を求めて巡礼者が列をなし、{place}は賑わいはじめた。", gap: [6, 18],
      opts: [
        O("巡礼路を整備し、宿を設ける", ["tre-2", "fac:mer+3", "fac:com+1", "inst:pilgrim_road", "pop+1"], 4, "open"),
        O("社殿を建てて遺物を納める", ["tre-4", "fac:clr+3", "legend:relic_shrine", "leg+1", "@rg=mon leg+1"], 4, "close"),
        O("巡礼者から通行の税を取る", ["tre+3", "fac:com-2", "fac:mer+1", "tens+1"], 4, "close"),
      ], none: O("何もしない", ["fac:mer+1"], 4) },
    { body: "遺物は何者かが作った偽物だったという話が広まった。", gap: [3, 8],
      opts: [
        O("作った者を罰する", ["fac:clr+1", "tens+1", "legacy:forgery_trial", "@cast=merchant fac:mer-2"], 4, "close"),
        O("沈黙を守り、噂が消えるのを待つ", ["fac:clr-1", "stab-1"], 4, "mid"),
        O("それでも信仰は本物だと説かせる", ["fac:clr+2", "legend:faith_beyond_proof", "@cast=cleric fac:clr+1"], 4, "close"),
      ], none: O("何もしない", ["fac:clr-1"], 4) },
    { body: "遺物をめぐる話は、{place}の伝承になっていった。", gap: [0, 0],
      opts: [
        O("年に一度の祭りにする", ["fac:com+2", "fac:mer+1", "legend:relic_festival", "inst:festival"], null, "open"),
        O("聖人伝として書き残させる", ["fac:clr+1", "fac:art+1", "legend:saints_life", "@cast=cleric fac:clr+1"], null, "close"),
        O("語り継ぐのは民に任せる", ["fac:com+1", "legend:oral_tale", "@rg=auth fac:com+1"], null, "open"),
      ], none: O("何もしない", ["legend:rumor"], null) },
  ],
});

// ---- 4. 死者の裁判（奇譚の型: 先代の遺体を裁く。実際にあった珍事を種にした、小さな原因が制度に残る話）
T({
  id: "odd.dead_trial", flavor: true, title: "死者の裁判", truth: "oddity", e: [1, 4], rg: ["auth", "mon"], cast: ["noble", "cleric", "general", "official"], cd: 720,
  stages: [
    { body: "{who}が、亡くなった先代の遺体を掘り起こし、死後の裁判にかけるべきだと言い出した。", gap: [2, 6],
      opts: [
        O("裁判を許す", ["fac:clr+1", "leg-1", "legacy:corpse_trial_allowed", "@cast=cleric fac:clr+2", "@cast=noble fac:nob+1"], 1, "close"),
        O("非常識だと退ける", ["stab+1", "@cast=noble fac:nob-2", "@cast=general fac:mil-2", "@cast=cleric fac:clr-2", "@cast=official fac:bur-1"], 3, "open"),
        O("密かに後押しする", ["leg-2", "legacy:covert_support", "@cast=general fac:mil+3", "@cast=noble fac:nob+3", "@cast=cleric fac:clr+3", "@cast=official fac:bur+3"], 1, "close"),
      ], none: O("何もしない", ["tens+1"], 3) },
    { body: "遺体には法衣が着せられて席に座らされ、弁護人まで立てられた。街は異様な見物に沸いた。", gap: [1, 3],
      opts: [
        O("有罪とし、遺体を川に流す", ["leg-1", "tens+2", "legacy:corpse_condemned", "@cast=cleric fac:clr+2", "@cast=general fac:mil+1"], 2, "close"),
        O("無罪の評決を出す", ["stab+1", "fac:bur+1", "legacy:corpse_acquitted", "@cast=noble fac:nob-1"], 4, "open"),
        O("判決を先延ばしにする", ["stab-1", "@cast=official fac:bur+1"], 4, "mid"),
      ], none: O("何もしない", ["tens+1"], 4) },
    { body: "遺体を流した川のほとりで、人々が奇妙な噂を囁き合うようになった。", gap: [3, 9],
      opts: [
        O("噂を利用して先代を貶める", ["leg-1", "fac:com+1", "legend:river_omen", "@rg=mon leg-1"], 4, "close"),
        O("噂を取り締まる", ["fac:com-2", "tens+2", "@rg=auth stab+1"], 4, "close"),
        O("供養の儀式を営む", ["tre-1", "fac:clr+2", "stab+1", "inst:memorial_rite"], 4, "open"),
      ], none: O("何もしない", ["tens+1"], 4) },
    { body: "退けられた{who}は、人々の前で恨み言を述べて去った。", gap: [3, 8],
      opts: [
        O("懐柔して官職を与える", ["tre-2", "fac:bur+1", "stab+1", "@cast=general fac:mil+1"], 4, "open"),
        O("遠ざけておく", ["tens+1", "@cast=general fac:mil-1"], 4, "close"),
        O("見張りをつける", ["tre-1", "legacy:watched_rival", "@cast=noble fac:nob-1"], 4, "close"),
      ], none: O("何もしない", [], 4) },
    { body: "この騒動は、{place}の人々の語り草になった。", gap: [0, 0],
      opts: [
        O("年代記に嘲りとともに書かせる", ["legend:cadaver_trial", "fac:art+1", "legacy:cadaver_trial", "@cast=official fac:bur+1"], null, "open"),
        O("記録から抹消する", ["stab+1", "fac:art-1", "legacy:silenced"], null, "close"),
        O("死者の扱いを定める法を作る", ["law:funeral=rites", "fac:clr+1", "inst:burial_law", "@cast=cleric fac:clr+1"], null, "mid"),
      ], none: O("何もしない", ["legend:rumor"], null) },
  ],
});

// ---- 5. 異端の記憶（こだまの型: 数十年前の痕跡が、世代を超えて蒸し返される）
T({
  id: "rel.echo", flavor: true, title: "異端の記憶", truth: "history", e: [2, 5], needs: { legacy: ["heresy_purge", "martyr_memory", "orthodoxy_decreed", "silenced"], legacyAge: 480 }, cast: ["scholar", "commoner", "cleric"], cd: 720,
  stages: [
    { body: "数十年前の、{old}をめぐる騒動が、{place}で再び語られ始めた。{who}が、当時の犠牲者の名誉回復を訴えている。", gap: [3, 8],
      opts: [
        O("名誉回復を認める", ["fac:clr-2", "fac:com+2", "leg+1", "legacy:rehabilitated", "@cast=cleric fac:clr+1"], 1, "open"),
        O("蒸し返すなと退ける", ["fac:clr+1", "tens+1", "@cast=commoner fac:com-2", "@cast=scholar fac:art-2"], 2, "close"),
        O("調査の委員会を設ける", ["tre-1", "fac:bur+2", "@cast=scholar fac:art+1"], 1, "mid"),
      ], none: O("何もしない", ["tens+1"], 2) },
    { body: "当時の記録が掘り返され、告発した側にも処刑された側にも、それぞれの言い分があったことがわかった。", gap: [4, 10],
      opts: [
        O("双方に非があったとする", ["stab+1", "fac:clr-1", "legend:both_blamed"], 3, "mid"),
        O("当時の判決を無効とする", ["leg+1", "fac:clr-2", "law:religion=tolerant", "@eb=late fac:com+1"], 3, "open"),
        O("結論を出さずに終える", ["stab-1"], 3, "close"),
      ], none: O("何もしない", ["tens+1"], 3) },
    { body: "蒸し返しを退けられた{who}の支持者たちが、街頭で当時の歌をうたい始めた。", gap: [2, 6],
      opts: [
        O("集会を解散させる", ["tens+2", "stab-1", "fac:com-2"], 3, "close"),
        O("歌を禁じる", ["fac:art-2", "tens+2", "legacy:songs_banned", "@rg=auth stab+1"], 3, "close"),
        O("集会に代表を送って耳を傾ける", ["fac:com+2", "leg+1", "@rg=mon leg-1"], 3, "open"),
      ], none: O("何もしない", ["tens+2"], 3) },
    { body: "この件は、この国の宗教と政治の関係を考えるとき、避けて通れない先例になった。", gap: [0, 0],
      opts: [
        O("先例として制度に書き込む", ["inst:faith_ombud", "fac:bur+2", "@cast=scholar fac:art+1"], null, "open"),
        O("記念日を設ける", ["legend:memorial_day", "fac:com+1", "@cast=commoner fac:com+1"], null, "open"),
        O("忘れ去られるに任せる", ["legacy:forgotten"], null, "close"),
      ], none: O("何もしない", [], null) },
  ],
});

