// v7.5.0: 因果の連鎖（アーク）のデータ。純粋なデータ（読み込みなし）。
//   ・1 つの出来事（ノード）は、選択肢（3 つ＋「何もしない」）ごとに「次の出来事」を数か月後に予約する。選んだ結果が、次の出来事の種類を変える。
//   ・ノードは「痕跡」（st.scar: 敗戦・賠償・屈辱・不満・過激化・インフレ…）と「旗」（st.flags）を読み、効果で書き換える。→ 戦争の結果が、数年後の政変や内戦の原因になる。
//   ・「通りうる経路の数」は countPaths() で数える（根から終点までの、選択肢と次の出来事の組み合わせ）。
//   形式: N(id, タイトル, 本文, 条件, [[選択肢, 効果, [[次, 遅れ(月), 確率], ...]], ×3], [「何もしない」の効果, [[次, 遅れ, 確率]]])
//   条件: w 重み／e 時代の範囲／sc 痕跡の下限／fl 必要な旗／nfl 禁止の旗（10 年）／rg "dem"（選挙のある体制）・"auth"／lows 不安定／root（自然に始まる）
//   効果の記法は events.js の applyFx（stab tre army leg tens relR relF relA、勢力 nob mil clr mer com bur art clan、ldr: rebel: regime: war:R:）に加えて、
//     scar:名+数（痕跡を増減）／flag:名・unflag:名（旗）／crush:party（党の壊滅）／cwend（内戦の終結）。
//   本文・タイトルの {party} 過激な政党／{opp} 穏健な野党／{officer} 将校・党首／{coup} 政変名／{cw} 内戦名／{palace} 宮殿／{place} 場所／{L} 指導者／{s} 国
const NODES = [];
const N = (id, title, body, cond, opts, none) => NODES.push({ id, title, body, cond, opts, none });

// ===== 第一の連鎖: 敗戦と賠償 → 不満 → 過激な政党 → クーデター → 内戦 → 鎮圧 ===================================================
N("a.w01", "戦勝国が、賠償金の支払いを求めてくる", "敗戦のあと、戦勝国は多額の賠償金と領土の割譲を求めている。国庫は空に近く、国中が打ちのめされている。", { w: 3, e: [3, 5], sc: { defeat: 1.5 }, nfl: ["w1"], root: true }, [
  ["全額を期限どおりに支払う", "tre-8 stab-2 scar:reparation+2 scar:resentment+1 flag:w1", [["a.w03", 10, 0.85]]],
  ["支払いの分割と減免を諸国に願い出る", "relA+2 tre-3 scar:reparation+1 flag:w1", [["a.w02", 5, 0.9]]],
  ["支払いを拒み、国の誇りを訴える", "stab+2 leg+2 relR-10 scar:humiliation+2 scar:radical+1 flag:w1", [["a.w16", 5, 0.5], ["a.w07", 9, 0.6]]],
], ["scar:resentment+1 flag:w1", [["a.w03", 14, 0.6]]]);
N("a.w02", "賠償の減免をめぐる交渉が始まる", "戦勝国のあいだにも、取り立ての厳しさをめぐって意見の違いがある。", { w: 1, only: true }, [
  ["条件をのんで、減免と借款を得る", "tre+3 stab+1 relF-3 scar:reparation-1 scar:humiliation+1", [["a.w15", 12, 0.6], ["a.w03", 14, 0.3]]],
  ["担保として、税関と鉄道を差し出す", "tre+8 stab-2 leg-3 scar:humiliation+1", [["a.w03", 10, 0.7]]],
  ["交渉を打ち切る", "relR-5 stab+1 scar:radical+1 scar:humiliation+1", [["a.w07", 8, 0.7]]],
], ["scar:resentment+1", [["a.w03", 12, 0.6]]]);
N("a.w03", "賠償の重荷が、国を圧迫する", "支払いのために歳出が削られ、物価は上がり続けている。", { w: 1, only: true }, [
  ["増税で賄う", "tre+9 tens+4 stab-3 scar:resentment+1", [["a.w05", 5, 0.6], ["a.w07", 12, 0.4]]],
  ["紙幣を増刷する", "tre+12 stab-2 scar:inflation+2", [["a.w04", 8, 0.9]]],
  ["軍と官の支出を削る", "army-8 mil-6 bur-3 tre+5", [["a.w06", 6, 0.8]]],
], ["stab-3 tens+3 scar:resentment+1", [["a.w05", 8, 0.7]]]);
N("a.w04", "物価が暴騰し、貯えが紙くずになる", "パンの値段は日ごとに変わり、中間の層が没落している。", { w: 1, only: true }, [
  ["通貨を改革し、緊縮に踏み切る", "tre-4 stab-1 scar:inflation-2 mer+3 com-3", [["a.w15", 10, 0.5], ["a.w05", 7, 0.5]]],
  ["外国の借款に頼る", "tre+9 relF+3 leg-2 scar:humiliation+1 scar:inflation-1", [["a.w15", 6, 0.6]]],
  ["価格を統制し、買い占めを罰する", "stab+1 mer-6 com+2 scar:inflation-1", [["a.w08", 8, 0.4]]],
], ["stab-4 tens+5 scar:resentment+2", [["a.w05", 5, 0.8]]]);
N("a.w05", "{place}でパンを求める暴動が起きる", "飢えた人々が、穀倉と役所に押し寄せた。", { w: 1, only: true }, [
  ["軍を出して鎮圧する", "stab-1 com-6 tens+3 mil+3 scar:radical+1", [["a.w11", 8, 0.35], ["a.w08", 6, 0.4]]],
  ["食糧を配り、譲歩する", "tre-7 stab+3 tens-3 scar:resentment-1", [["a.w15", 10, 0.4]]],
  ["内閣を代えて、責任をとらせる", "leg-2 stab+2 bur-3 flag:cabinet_fell", [["a.w07", 9, 0.5]]],
], ["stab-3 tens+4 scar:resentment+1", [["a.w07", 6, 0.6], ["a.w11", 12, 0.25]]]);
N("a.w06", "復員した兵が職を失い、街にあふれる", "削られた軍から放り出された兵士たちが、敗戦の責任者を探している。", { w: 1, only: true }, [
  ["土地と職を与える", "tre-6 stab+2 mil+3 scar:resentment-1", [["a.w15", 12, 0.4]]],
  ["退役兵の団体を公認する", "stab+1 mil+2 scar:radical+1", [["a.w07", 6, 0.6]]],
  ["集会を禁じる", "stab-1 mil-4 tens+2 scar:radical+1", [["a.w11", 9, 0.4]]],
], ["stab-2 mil-3 scar:radical+1", [["a.w07", 7, 0.6]]]);
N("a.w07", "{party}の集会に、人々が詰めかける", "「敗戦は、内側の裏切りのせいだ」と訴える{party}の演説に、失意の人々が耳を傾けている。", { w: 1.5, e: [3, 5], sc: { radical: 1.2, resentment: 1 }, nfl: ["w7"], root: true }, [
  ["集会を禁じ、指導者を逮捕する", "stab-2 tens+3 scar:radical+1 flag:w7 flag:party_banned", [["a.w09", 10, 0.5], ["a.w11", 14, 0.3]]],
  ["穏健な愛国派を取り込み、主導権を握る", "leg+2 stab+1 mil+2 scar:radical-1 flag:w7", [["a.w15", 12, 0.4]]],
  ["選挙で堂々と戦わせる", "stab+1 scar:radical+1 flag:w7", [["a.w08", 6, 0.8]]],
], ["scar:radical+1 flag:w7", [["a.w08", 8, 0.8]]]);
N("a.w08", "{party}が、議会の第一党に迫る", "選挙で{party}は{vote}％の票を得て、{opp}（{voteOpp}％）に迫った。議会は混乱している。党首は{officer}。", { w: 1, only: true }, [
  ["{party}との連立に応じる", "leg-3 stab+2 mil+3 scar:radical+1 flag:coalition", [["a.w10", 8, 0.6], ["a.w12", 14, 0.3]]],
  ["他の党をまとめて、{party}を締め出す", "stab-2 leg+1 scar:radical-1", [["a.w11", 10, 0.4], ["a.w09", 8, 0.3]]],
  ["議会を解散し、非常時を宣言する", "stab-3 leg-4 mil+4 scar:radical+1", [["a.w11", 6, 0.5], ["a.w17", 9, 0.4]]],
], ["stab-2 scar:radical+1", [["a.w09", 9, 0.6]]]);
N("a.w09", "{party}は禁止され、地下へ潜る", "非合法となった{party}は、元軍人を集めて武装を始めた。", { w: 1, only: true }, [
  ["弾圧を続け、幹部を一斉に検挙する", "stab-1 mil+3 tens+2 scar:radical-1", [["a.w14", 10, 0.4], ["a.w11", 10, 0.3]]],
  ["穏健派と和解し、党を再び合法化する", "leg+1 stab+1 scar:radical+1", [["a.w08", 12, 0.6]]],
  ["軍の一部に、党の取り締まりを任せる", "mil+5 stab-2", [["a.w11", 8, 0.5]]],
], ["scar:radical+1", [["a.w11", 12, 0.4]]]);
N("a.w10", "{party}が入閣し、内務の権限を握る", "連立内閣の要職に{officer}が就いた。警察と地方官が、少しずつ入れ替わっている。", { w: 1, only: true }, [
  ["手綱を握り、閣内で抑える", "stab+1 leg-1", [["a.w12", 10, 0.4], ["a.w15", 14, 0.3]]],
  ["非常大権を与え、事態の収拾を任せる", "stab+2 leg-4 mil+3 scar:radical+1", [["a.w17", 8, 0.7]]],
  ["連立を解消する", "stab-3 leg+1 scar:radical-1", [["a.w11", 8, 0.5]]],
], ["scar:radical+1", [["a.w17", 10, 0.5]]]);
N("a.w11", "{officer}が、クーデターを企てている", "{party}に近い将校たちが、首都の兵営で、密かに会合を重ねている。", { w: 1, only: true }, [
  ["計画を察知し、先に将校を逮捕する", "stab-1 mil-5 tens+1 scar:coupfear+1", [["a.w14", 8, 0.5], ["a.w15", 12, 0.3]]],
  ["譲歩して、軍の要求をのむ", "mil+6 tre-4 leg-2", [["a.w17", 9, 0.5]]],
  ["近衛と首都の守りを固める", "stab+1 tre-3", [["a.w12", 7, 0.55]]],
], ["stab-2", [["a.w12", 5, 0.8]]]);
N("a.w12", "{coup}：首都で兵が動く", "夜明け前、{officer}に率いられた部隊が、官庁と放送局を占拠した。", { w: 1, only: true }, [
  ["抵抗せず、権限を譲る", "leg-4 stab-2 mil+4 rebel:coup", [["a.w13", 12, 0.5], ["a.w18", 8, 0.5]]],
  ["忠実な部隊で反撃する", "stab-3 mil+2", [["a.w13", 3, "coup"], ["a.w14", 5, "!coup"]]],
  ["国外へ逃れ、亡命政府を名乗る", "leg-6 stab-4 rebel:coup relR-3", [["a.w13", 6, 0.6]]],
], ["stab-4 leg-4 rebel:coup", [["a.w13", 8, 0.6]]]);
N("a.w13", "{cw}が始まる", "クーデターに従う部隊と従わない部隊が各地で衝突し、国は二つに裂けた。", { w: 1, only: true }, [
  ["全軍を動員し、反乱を一気に潰す", "army-10 tre-8 stab-3 rebel:secession", [["a.w14", 12, 0.7]]],
  ["外国に助けを求める", "relF+4 tre+6 leg-4 rebel:secession", [["a.w14", 14, 0.6], ["a.w18", 12, 0.3]]],
  ["停戦を呼びかけ、交渉に応じる", "stab-1 leg-2 rebel:secession", [["a.w18", 10, 0.6]]],
], ["stab-5 pop-2 rebel:secession", [["a.w14", 14, 0.5]]]);
N("a.w14", "{cw}が鎮圧され、{party}は壊滅する", "党首{officer}は捕らえられ、軍法会議にかけられた。", { w: 1, only: true }, [
  ["見せしめの処刑を行い、党を根絶する", "stab+1 leg-2 tens+3 scar:radical-4 scar:defeat-1 unflag:w7 execute:officer crush:party cwend", [["a.w15", 14, 0.5]]],
  ["恩赦を出し、和解を呼びかける", "leg+3 stab+2 scar:radical-3 scar:resentment-2 unflag:w7 pardon:officer crush:party cwend", [["a.w15", 10, 0.6]]],
  ["戒厳令を続ける", "stab-1 mil+4 tens+1 scar:radical-2 scar:coupfear+1 exile:officer crush:party cwend", [["a.w17", 12, 0.4]]],
], ["scar:radical-2 unflag:w7 crush:party cwend", [["a.w15", 16, 0.4]]]);
N("a.w15", "国が、立ち直りはじめる", "物価は落ち着き、人々は働き口を取り戻しつつある。", { w: 1, only: true }, [
  ["復興のために、公共の事業を興す", "tre-5 stab+3 tens-3 scar:resentment-2", []],
  ["軍を縮小し、財政を立て直す", "tre+6 mil-3 stab+1 scar:reparation-1", []],
  ["新しい憲法をつくり、政治をやり直す", "leg+4 stab+2 scar:resentment-2 flag:new_constitution", []],
], ["stab+1", []]);
N("a.w16", "戦勝国が、賠償の滞りを理由に占領をほのめかす", "国境に、戦勝国の部隊が集まりはじめた。", { w: 1, only: true }, [
  ["要求に屈し、支払いを再開する", "tre-6 leg-3 scar:humiliation+1", [["a.w03", 8, 0.7]]],
  ["同盟国に、仲裁を頼む", "relF+2 tre-2", [["a.w02", 6, 0.6]]],
  ["断固として拒む", "stab+2 leg+2 relR-8 scar:humiliation+1 war:R:revenge", [["a.w07", 6, 0.5]]],
], ["leg-2", [["a.w03", 9, 0.6]]]);
N("a.w17", "非常大権が発動される", "議会は事実上停止し、軍と警察が治安を握っている。", { w: 1, only: true }, [
  ["期限を切り、必ず元に戻すと約束する", "stab+2 leg-2 mil+2", [["a.w15", 14, 0.4], ["a.w18", 12, 0.3]]],
  ["そのまま、権力を手放さない", "leg-5 mil+4 tens+3 regime:mil", [["a.w18", 10, 0.6]]],
  ["議会の再開を認め、非常大権を取り消す", "leg+3 stab-1 scar:radical-1", [["a.w08", 10, 0.4], ["a.w15", 12, 0.3]]],
], ["leg-3 mil+2", [["a.w18", 12, 0.5]]]);
N("a.w18", "新しい体制が固まる", "混乱のあと、国は新しい支配者のもとで落ち着きを取り戻していく。", { w: 1, only: true }, [
  ["旧体制の官僚を残して、安定を優先する", "stab+3 bur+3 leg+1", []],
  ["敵対者を粛清して、権力を固める", "stab+1 mil+3 tens+3 scar:coupfear+1", []],
  ["国民投票で、新体制の承認を得る", "leg+4 stab+2 flag:referendum", []],
], ["stab+1", []]);

// ===== 第二の連鎖: 不満 → 革命 → 内戦 → 将校のクーデター → 政体の変更 ============================================================
N("a.v01", "民の不満が、煮えたぎる", "凶作と重税のうえ、役人の腐敗が人々の怒りに火をつけている。", { w: 2.5, e: [2, 5], sc: { resentment: 2 }, lows: true, nfl: ["v1"], root: true }, [
  ["改革を約束し、税を軽くする", "tre-7 stab+3 tens-4 scar:resentment-2 flag:v1", [["a.v09", 12, 0.4]]],
  ["密偵を放ち、扇動者を捕らえる", "stab-2 tens+3 scar:radical+1 flag:v1", [["a.v02", 6, 0.6]]],
  ["貴族と富商に、負担を求める", "nob-6 mer-5 tre+6 stab+1 scar:resentment-1 flag:v1", [["a.v03", 9, 0.4]]],
], ["stab-3 tens+3 scar:resentment+1 flag:v1", [["a.v02", 5, 0.7]]]);
N("a.v02", "{place}で、職人と労働者の罷業が広がる", "工房も港も止まり、賃金と労働時間を求める声が日ごとに強くなる。", { w: 1, only: true }, [
  ["賃上げと労働時間の短縮に応じる", "tre-5 stab+2 art+3 mer-3 scar:resentment-1", [["a.v09", 10, 0.4]]],
  ["軍で工場を守り、指導者を逮捕する", "stab-2 mil+2 art-5 tens+3", [["a.v04", 7, 0.6]]],
  ["仲裁の委員会を置く", "stab+1 bur+2", [["a.v04", 9, 0.35], ["a.v09", 11, 0.3]]],
], ["stab-3 tens+3", [["a.v04", 6, 0.7]]]);
N("a.v03", "特権を削られた貴族が、不満を募らせる", "王宮の改革に、貴族たちは、冷たい目を向けている。", { w: 1, only: true }, [
  ["貴族に新しい称号と年金を与える", "tre-6 nob+5 stab+1 com-2", [["a.v09", 12, 0.3]]],
  ["貴族の私兵を解散させる", "nob-6 army+3 stab-2", [["a.v06", 8, 0.5]]],
  ["譲らず、改革を押し通す", "nob-4 leg+1 stab-2 tens-1", [["a.v06", 6, 0.5], ["a.v04", 9, 0.3]]],
], ["nob-2 stab-1", [["a.v06", 9, 0.4]]]);
N("a.v04", "{place}に、革命委員会が名乗りをあげる", "怒れる人々を束ねる委員会が、宣言を出し、兵営にも使者を送った。", { w: 1, only: true }, [
  ["委員会の代表と会い、要求を聞く", "leg-1 stab+1", [["a.v09", 9, 0.5], ["a.v05", 7, 0.4]]],
  ["委員会を非合法とし、軍で一掃する", "stab-3 mil+3 tens+4 scar:radical+1", [["a.v05", 6, 0.6]]],
  ["宮廷を郊外に移し、混乱をやりすごす", "leg-3 stab-2", [["a.v05", 5, 0.7]]],
], ["stab-4 leg-2", [["a.v05", 4, 0.8]]]);
N("a.v05", "革命が起きる", "{place}の民衆が蜂起し、兵の一部が革命の側に加わった。", { w: 1, only: true }, [
  ["譲位または退陣を受け入れる", "leg-6 stab-3 rebel:revolution", [["a.v08", 10, 0.6], ["a.v09", 12, 0.2]]],
  ["鎮圧を命じる", "stab-5 pop-3 tens+4 rebel:revolution", [["a.v07", 6, 0.7]]],
  ["国外へ逃れ、反攻を準備する", "leg-8 relF+2 rebel:revolution", [["a.v07", 9, 0.5], ["a.v10", 14, 0.3]]],
], ["stab-6 rebel:revolution", [["a.v07", 5, 0.7]]]);
N("a.v06", "貴族の反乱が、諸侯を巻き込む", "各地の城が、王宮への忠誠を捨てて旗をあげた。", { w: 1, only: true }, [
  ["交渉して、特権の一部を認める", "nob+4 leg-2 stab+1", [["a.v09", 10, 0.5]]],
  ["兵を出して、鎮圧する", "nob-8 army-4 stab-3 rebel:secession", [["a.v07", 8, 0.5]]],
  ["諸侯の一部を寝返らせる", "nob-3 tre-4 stab+1", [["a.v04", 9, 0.3], ["a.v09", 10, 0.3]]],
], ["stab-3 rebel:secession", [["a.v07", 6, 0.6]]]);
N("a.v07", "{cw}：革命派と旧体制派が、各地で戦う", "どちらも決め手を欠き、戦線は村から村へと揺れ動いている。", { w: 1, only: true }, [
  ["国中から兵を集め、決戦を挑む", "army-8 tre-8 stab-4", [["a.v08", 10, "rebel"], ["a.v10", 8, "!rebel"]]],
  ["外国の干渉を呼ぶ", "relF+4 leg-4 tre+4", [["a.v08", 14, 0.5]]],
  ["地方ごとに休戦し、時間を稼ぐ", "stab-2 leg-2 army-3", [["a.v10", 12, 0.6]]],
], ["stab-5 pop-3 army-5 cwend", [["a.v10", 12, 0.6]]]);
N("a.v08", "革命の英雄{officer}が、軍を握って台頭する", "戦いのなかで、兵の信望は、評議会ではなく{officer}に集まっている。", { w: 1, only: true }, [
  ["{officer}を軍の最高司令官に任じる", "mil+6 leg+1 stab+1", [["a.v10", 12, 0.6]]],
  ["{officer}の兵権を、評議会に取り上げさせる", "mil-5 leg+1 stab-2", [["a.v10", 8, 0.5]]],
  ["{officer}を地方総督として遠ざける", "mil-2 stab+1", [["a.v09", 12, 0.3]]],
], ["mil+4 stab-1", [["a.v10", 10, 0.6]]]);
N("a.v09", "改革によって、革命を未然に防ぐ", "人々の不満は、少しずつ和らいでいく。", { w: 1, only: true }, [
  ["議会と憲法をつくり、権力を分け合う", "leg+4 stab+3 nob-3 scar:resentment-3 flag:new_constitution", []],
  ["旧来の仕組みを手直しするだけにとどめる", "stab+1 tens-2 scar:resentment-1", []],
  ["指導者が退き、若い世代に譲る", "ldr:abd leg+3 stab+2 scar:resentment-2", []],
], ["stab+1", []]);
N("a.v10", "{palace}事件", "{officer}は兵を率いて{palace}を包囲し、評議会の議員を拘束した。", { w: 1, only: true }, [
  ["拘束された議員を見捨て、軍と手を結ぶ", "mil+6 leg-5 stab-2 regime:mil", [["a.v11", 8, 0.7]]],
  ["市民に呼びかけ、武装した市民で対抗する", "com+4 stab-4 mil-3 pop-2", [["a.v11", 6, 0.5], ["a.v07", 8, 0.3]]],
  ["{officer}と交渉し、閣僚の席を分け与える", "mil+4 leg-3 stab+1", [["a.v11", 10, 0.5]]],
], ["mil+3 leg-4 stab-3 regime:mil", [["a.v11", 8, 0.7]]]);
N("a.v11", "軍の政権が、国を治めはじめる", "{palace}事件のあと、軍の評議会が、政治の実権を握った。", { w: 1, only: true }, [
  ["約束された選挙を行う", "leg+3 stab+1 mil-3 flag:election_promise", []],
  ["非常事態を続け、反対派を取り締まる", "stab+1 mil+3 tens+3 scar:coupfear+1", []],
  ["官僚と技術者に、政治を任せる", "bur+4 tre+4 stab+2", []],
], ["stab+1", []]);

// ===== 第三の連鎖: 選挙と民主制の侵食（不満 → 反多元主義の政党が選挙で伸びる → 制度が削られる）=================================================
N("a.e01", "総選挙の季節が来る", "議会の任期が満ち、各党は有権者の支持を競っている。", { w: 2.5, e: [3, 5], rg: "dem", nfl: ["e1"], root: true }, [
  ["公正な選挙を保証する", "leg+3 stab+1 flag:e1", [["a.e02", 3, "elect"], ["a.e07", 8, "!elect"]]],
  ["与党に有利になるよう、区割りと報道を操作する", "leg-3 stab+1 flag:e1", [["a.e03", 4, 0.6]]],
  ["選挙を延期し、非常時を理由にする", "leg-5 stab-1 flag:e1", [["a.e04", 6, 0.5]]],
], ["flag:e1", [["a.e02", 3, 0.4]]]);
N("a.e02", "{party}が、急速に票を伸ばす", "不満の受け皿になった{party}は、既成の政党を批判して、世論調査で{vote}％まで支持を伸ばしている（{opp}は{voteOpp}％）。", { w: 1, only: true }, [
  ["連立を拒み、少数の政権で臨む", "stab-2 leg+1", [["a.e05", 9, 0.5]]],
  ["{party}の主張の一部を取り込む", "leg+1 stab+1 scar:radical+1", [["a.e06", 8, 0.5]]],
  ["{party}の指導者を、検察に訴える", "stab-2 leg-1 scar:radical+1", [["a.e05", 7, 0.5], ["a.e07", 9, 0.3]]],
], ["scar:radical+1", [["a.e06", 8, 0.5]]]);
N("a.e03", "選挙の不正が疑われ、野党が抗議する", "票の数え直しを求める人々が、広場を埋めている。", { w: 1, only: true }, [
  ["調査委員会を設け、再集計を認める", "leg+3 stab-1 flag:probe", [["a.e07", 9, 0.3]]],
  ["抗議を弾圧する", "stab-3 tens+4 mil+2 scar:resentment+2", [["a.e05", 7, 0.6]]],
  ["野党の一部を取り込み、反対を割る", "tre-3 leg-1 stab+1", [["a.e06", 8, 0.5]]],
], ["stab-3 scar:resentment+1", [["a.e05", 8, 0.6]]]);
N("a.e04", "選挙の延期に、野党と市民が抗議する", "「期限のない非常時」への疑いが広がっている。", { w: 1, only: true }, [
  ["期限を示して、選挙を行うと約束する", "leg+1 stab+1", [["a.e07", 10, 0.4]]],
  ["非常大権を求める", "leg-4 mil+3 stab+1", [["a.e06", 7, 0.6]]],
  ["延期を取り消す", "leg+2 stab-1", [["a.e02", 5, 0.4]]],
], ["stab-3 leg-3", [["a.e05", 6, 0.6]]]);
N("a.e05", "野党が、議会をボイコットする", "議場の半分が空になり、政権は「議会は機能している」と言い張っている。", { w: 1, only: true }, [
  ["対話に応じ、制度を改める", "leg+2 stab+1", [["a.e07", 12, 0.35]]],
  ["ボイコットを無視して、法案を通す", "leg-3 stab-1", [["a.e06", 8, 0.6]]],
  ["野党の指導者を拘束する", "leg-5 stab-2 tens+4 mil+1", [["a.e08", 8, 0.6]]],
], ["stab-2", [["a.e06", 8, 0.5]]]);
N("a.e06", "司法と報道への締めつけが強まる", "裁判官の任命や報道の許可が、少しずつ政権の手に集まっている。", { w: 1, only: true }, [
  ["裁判官の任命を、自分たちの手に握る", "leg-3 stab+1 bur+2 flag:courts_packed", [["a.e09", 10, 0.6]]],
  ["報道の自由を守る", "leg+3 stab-1", [["a.e07", 10, 0.4]]],
  ["憲法を改め、任期の制限をなくす", "leg-4 stab+2 flag:term_limits_gone", [["a.e09", 12, 0.6]]],
], ["leg-2", [["a.e09", 12, 0.5]]]);
N("a.e07", "危機を乗り越え、制度が持ちこたえる", "民主制の決まりごとは、傷つきながらも、生き延びた。", { w: 1, only: true }, [
  ["改革を続け、制度を強くする", "leg+4 stab+3 scar:radical-2 scar:resentment-2", []],
  ["与野党で、新しい取り決めを結ぶ", "stab+2 leg+2 scar:radical-1", []],
  ["選挙で、政権が交代する", "ldr:abd leg+3 stab+1", []],
], ["stab+1", []]);
N("a.e08", "与野党の支持者が衝突し、死者が出る", "街角のもみ合いが、乱闘になり、発砲になった。", { w: 1, only: true }, [
  ["非常事態を宣言し、治安を回復する", "stab+2 leg-3 mil+3", [["a.e09", 10, 0.5]]],
  ["双方に自制を求め、国際的な仲介を頼む", "relF+2 leg+1 stab+1", [["a.e07", 10, 0.4]]],
  ["野党の拠点を、軍で包囲する", "mil+3 stab-3 tens+4 rebel:secession", [["a.e09", 8, 0.4], ["a.w13", 6, 0.3]]],
], ["stab-3 tens+3", [["a.e09", 9, 0.5]]]);
N("a.e09", "一党が、国家を支配する", "選挙は続いているが、結果はもはや動かない。", { w: 1, only: true }, [
  ["憲法を書き換えて、体制を固める", "leg-3 stab+3 regime:ref", []],
  ["選挙は続けるが、結果は動かさない", "stab+2 leg-2 regime:ref", []],
  ["民意を問い直す国民投票を行う", "leg+2 stab-1", []],
], ["stab+1", []]);

import { NODES2, TRIGGERS as TRIGGERS2, buildArcEvents } from "./arcs-data2.js";
import { NODES3, TRIGGERS3 } from "./arcs-data3.js"; // 第二弾: 古代〜現代の連鎖と、自然に始まる条件
export const TRIGGERS = Object.freeze([...TRIGGERS2, ...TRIGGERS3]);
/** カタログ（events-data.js の EVENTS と同じ形）。arch は "arc"（効果は選択肢ごとにすべて明示する） */
export const ARC_EVENTS = buildArcEvents([...NODES, ...NODES2, ...NODES3]);

/** 通りうる経路の数。根（自然に始まるノード）から終点までを、選択肢（「何もしない」を含む）と次の出来事の組み合わせで数える（循環は 1 経路に 1 度まで） */
export function countPaths(events = ARC_EVENTS) {
  const by = new Map(events.map((e) => [e.id, e])), memo = new Map();
  const walk = (id, seen) => {
    if (seen.has(id)) return 0; const e = by.get(id); if (!e) return 1;
    const key = id; if (memo.has(key) && seen.size === 0) return memo.get(key);
    seen.add(id); const n = e.opts.length; let total = 0;
    for (let i = 0; i <= n; i++) { const nexts = e.ch.filter((c) => !c.only || c.only.includes(i)); if (!nexts.length) { total += 1; continue; } let sub = 0; for (const c of nexts) sub += walk(c.id, seen); total += sub + 1; /* 次が続かない（確率）場合も 1 経路 */ }
    seen.delete(id); if (seen.size === 0) memo.set(key, total); return total;
  };
  const roots = events.filter((e) => e.cond.arcRoot).map((e) => e.id); let all = 0; const per = {}; for (const r of roots) { per[r] = walk(r, new Set()); all += per[r]; }
  return { roots: roots.length, nodes: events.length, paths: all, per };
}
