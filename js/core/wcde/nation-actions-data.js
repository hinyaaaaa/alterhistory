// v7.6.1: 国家行動（National Action）の定義。法・制度／国家決断／外交・交渉／行政命令／国家計画の 5 種類を、同じ入口（nation-actions.js）で扱う。
//   国策（バフの選択）ではなく、国に「規則を敷く・決断を下す・交渉する・期間を区切って力を注ぐ・長い計画を進める」行動。結果は state の変更（法・制度・痕跡・局面の予約）。
//   フィールド: id kind ja desc  e（起こせる時代 0〜5）  months（かかる月数の基準）  cost（国庫。tre の単位）  mcost（毎月の費用: 命令・計画）
//     press（関係する圧力。pressure.js）  need（条件: dom 国に主たる宗教がある／law {カテゴリ: id}／anyLaw [カテゴリ]／inst／noinst／sit 局面が起こせる／minPop）
//     done（成就したときの結果。situations.js と同じトークン）  ai（アルゴリズム国家の欲求の重み）  treaty（外交・交渉の条約の種類）  cd（同じ行動を繰り返せない月数）
//   v7.10: tech（解禁に要る技術 ID。すべて国が採用していること。技術ツリーの項目）。時代 e[0] は「先の予告を見せる目安」になり、起こせるかは技術で決まる（e[1] は旧くなる時代）
//   支持と反対の勢力は、結果の fac トークン（法は laws.js の fx.fac）から決める（正の側が支持、負の側が反対）。
import { LAWS, LAW_CATS } from "./laws.js";
import { ERA_ACTIONS, ERA_TECH } from "./nation-actions-era.js";

export const KIND_JA = Object.freeze({ law: "法・制度", decision: "国家決断", talks: "外交・交渉", order: "行政命令", plan: "国家計画" });
export const NATION_ACTIONS = [];
// v7.10: 行動の解禁に要る技術（技術ツリーの ID）。序盤の行動は早い時代の技術、後の行動ほど後の技術を要る
export const ACTION_TECH = Object.freeze({
  "law.religion.state": ["kin_council"], "law.religion.tolerant": ["barter_networks"], "law.religion.secular": ["law"], "law.religion.none": ["kin_council"],
  "law.labor.protect": ["edu_02"], "law.labor.union": ["econ_17"], "law.wage.minimum": ["econ_19"],
  "law.education.schools": ["record_keeping"], "law.education.university": ["edu_07"], "law.education.compulsory": ["edu_10"],
  "law.suffrage.census": ["gov_15"], "law.suffrage.universal": ["gov_16"], "law.constitution.written": ["constitutionalism"],
  "law.structure.centralized": ["record_keeping"], "law.structure.devolved": ["kin_council"], "law.structure.federal": ["gov_17"],
  "law.nationality.civic": ["census"], "law.nationality.ethnic": ["ideo_08"], "law.nationality.plural": ["diplomacy"],
  "law.language.official": ["record_keeping"], "law.language.plural": ["trade_routes"],
  "law.admin.bureaucracy": ["record_keeping"], "law.admin.districts": ["irrigation"],
  "law.economy.property": ["trade_routes"], "law.economy.regulation": ["markets"], "law.economy.state_enterprise": ["coinage"], "law.culture.protection": ["oral_tradition"],
  "dec.assembly": ["kin_council"], "dec.census": ["record_keeping"], "dec.archive": ["record_keeping"], "dec.culture_house": ["symbol_marks"], "dec.council": ["kin_council"],
  "dec.courts": ["record_keeping"], "dec.granary": ["pottery"], "dec.dikes": ["water_07"], "dec.quarantine": ["quarantine"], "dec.bank": ["banking"], "dec.mint": ["coinage"], "dec.printing": ["printing"], "dec.calendar": ["calendar"],
  "talks.marriage": ["diplomacy"], "talks.union": ["diplomacy"], "talks.alliance": ["diplomacy"], "talks.trade": ["trade_routes"], "talks.border": ["surveying"],
  "order.education": ["record_keeping"], "order.agriculture": ["agriculture"], "order.efficiency": ["record_keeping"], "order.culture": ["oral_tradition"],
  "plan.railway": ["railway"], "plan.bureaucracy": ["record_keeping"], "plan.schools": ["record_keeping"], "plan.irrigation": ["irrigation"], "plan.roads": ["roads"],
  // v7.9.x の外交の危機の入口
  "dec.border_protest": ["diplomacy"], "dec.guarantee_neighbor": ["diplomacy"], "dec.neutrality": ["diplomacy"],
  // 新しい行動
  "dec.canal": ["water_05"], "dec.library": ["edu_05"], "dec.hospital": ["med_04"], "dec.postal": ["postal_system"], "dec.standard_measures": ["weights_measures"], "dec.standing_army": ["standing_army"],
  "dec.conscription": ["conscription"], "dec.naval_yard": ["naval_warfare"], "dec.civil_exam": ["civil_service"], "dec.patent": ["edu_22"], "dec.central_bank": ["central_bank"],
  "dec.public_health": ["med_06"], "dec.sacred_kingship": ["ideo_01"], "dec.legal_code": ["law"], "dec.social_insurance": ["gov_21"], "dec.broadcaster": ["radio"],
  "talks.defensive": ["diplomacy"], "talks.nonaggression": ["barter_networks"], "talks.passage": ["roads"], "talks.garrison": ["standing_army"], "talks.tariff": ["coinage"], "talks.sphere": ["diplomacy"], "talks.purchase": ["coinage"], "talks.succession_pact": ["law"],
  "order.industry": ["industry"], "order.public_works": ["construction"], "order.trade_fair": ["markets"], "order.literacy": ["edu_11"], "order.martial_law": ["standing_army"], "order.health": ["med_06"],
  "plan.aqueduct": ["aqueduct"], "plan.harbor": ["harbor"], "plan.electrification": ["electricity"], "plan.sewerage": ["sanitation"], "plan.telecom": ["telegraph"], "plan.fortress_line": ["fortification"],
});
const add = (a) => NATION_ACTIONS.push(Object.freeze({ months: 12, cost: 2, e: [0, 5], press: [], need: null, cd: 120, ai: null, tech: ACTION_TECH[a.id] ?? [], ...a }));

// ---- 法・制度: LAWS（laws.js）の 1 つ 1 つが、ひとつの行動になる
const LAW_META = [
  ["religion", "state", { e: [1, 5], press: ["faith"], need: { dom: true }, months: 14, cost: 4, ai: { stability: 0.5, culture: 0.5 } }],
  ["religion", "tolerant", { e: [1, 5], press: ["faith"], need: { dom: true }, months: 10, cost: 3, ai: { stability: 0.6, prosperity: 0.2 } }],
  ["religion", "secular", { e: [3, 5], press: ["faith"], months: 18, cost: 5, ai: { tech: 0.3, stability: 0.3 } }],
  ["religion", "none", { e: [1, 5], press: ["faith"], need: { law: { religion: "state" } }, months: 10, cost: 2, ai: { stability: 0.5 } }],
  ["labor", "protect", { e: [3, 5], press: ["labor"], months: 14, cost: 4, ai: { stability: 0.5, prosperity: 0.2 } }],
  ["labor", "union", { e: [4, 5], press: ["labor"], need: { law: { labor: "protect" } }, months: 14, cost: 4, ai: { stability: 0.5 } }],
  ["wage", "minimum", { e: [4, 5], press: ["labor"], need: { law: { labor: "protect" } }, months: 12, cost: 3, ai: { stability: 0.4, prosperity: 0.1 } }],
  ["education", "schools", { e: [2, 5], press: ["knowledge"], months: 18, cost: 5, ai: { tech: 0.6, culture: 0.2 } }],
  ["education", "university", { e: [2, 5], press: ["knowledge"], need: { law: { education: "schools" } }, months: 24, cost: 7, ai: { tech: 0.6, prestige: 0.3 } }],
  ["education", "compulsory", { e: [3, 5], press: ["knowledge"], need: { anyLaw: ["education"] }, months: 24, cost: 8, ai: { tech: 0.6, stability: 0.2 } }],
  ["suffrage", "census", { e: [3, 5], press: ["unrest"], months: 18, cost: 3, ai: { stability: 0.4 } }],
  ["suffrage", "universal", { e: [4, 5], press: ["unrest"], need: { law: { suffrage: "census" } }, months: 24, cost: 4, ai: { stability: 0.4 } }],
  ["constitution", "written", { e: [3, 5], press: ["unrest"], months: 24, cost: 4, ai: { stability: 0.5, prestige: 0.2 } }],
  ["structure", "centralized", { e: [1, 5], press: ["scale"], months: 18, cost: 5, ai: { prosperity: 0.4, security: 0.2 } }],
  ["structure", "devolved", { e: [1, 5], press: ["unity", "unrest"], months: 14, cost: 3, ai: { stability: 0.5 } }],
  ["structure", "federal", { e: [3, 5], press: ["unity", "scale"], months: 24, cost: 6, ai: { stability: 0.5, prestige: 0.2 } }],
  ["nationality", "civic", { e: [3, 5], press: ["unity"], months: 14, cost: 3, ai: { stability: 0.4, culture: 0.2 } }],
  ["nationality", "ethnic", { e: [3, 5], press: ["unity"], months: 14, cost: 3, ai: { culture: 0.5, security: 0.1 } }],
  ["nationality", "plural", { e: [3, 5], press: ["unity", "faith"], months: 14, cost: 3, ai: { stability: 0.5 } }],
  ["language", "official", { e: [2, 5], press: ["unity"], months: 12, cost: 3, ai: { culture: 0.5, stability: 0.2 } }],
  ["language", "plural", { e: [2, 5], press: ["unity"], months: 12, cost: 3, ai: { stability: 0.5 } }],
  ["admin", "bureaucracy", { e: [1, 5], press: ["scale", "fiscal"], months: 24, cost: 6, ai: { prosperity: 0.5, stability: 0.1 } }],
  ["admin", "districts", { e: [2, 5], press: ["scale"], months: 14, cost: 3, ai: { prosperity: 0.3, stability: 0.2 } }],
  ["economy", "property", { e: [2, 5], press: ["fiscal"], months: 14, cost: 3, ai: { prosperity: 0.5 } }],
  ["economy", "regulation", { e: [3, 5], press: ["labor", "unrest"], months: 14, cost: 3, ai: { stability: 0.4 } }],
  ["economy", "state_enterprise", { e: [3, 5], press: ["fiscal"], months: 18, cost: 5, ai: { prosperity: 0.5 } }],
  ["culture", "protection", { e: [2, 5], press: ["unity"], months: 12, cost: 3, ai: { culture: 0.5 } }],
];
for (const [cat, id, o] of LAW_META) { const L = LAWS[cat][id]; add({ id: `law.${cat}.${id}`, kind: "law", cat, law: id, ja: L.ja, desc: L.desc, done: [`law:${cat}=${id}`], ...o }); }

// ---- 国家決断（一度限り。制度や出来事を世に残す）
add({ id: "dec.assembly", kind: "decision", ja: "国民議会を設立する", desc: "身分や地域の代表を集める議会を設ける。商人と有力者は発言の場を得て、王権や君主の裁量は狭まる。", e: [2, 5], press: ["unrest"], need: { noinst: ["assembly"] }, months: 12, cost: 5, done: ["inst:assembly", "fac:mer+2", "fac:nob+1", "fac:mil-1", "leg+2"], ai: { stability: 0.5, prestige: 0.2 } });
add({ id: "dec.census", kind: "decision", ja: "国勢調査を実施する", desc: "人口と土地を数え上げる。徴税の見通しは立つが、「新しい税の前触れ」という噂が民衆の間に広がることがある。", e: [1, 5], press: ["scale", "fiscal"], need: { noinst: ["census"] }, months: 8, cost: 2, done: ["inst:census", "fac:bur+2", "fac:com-1", "tens+1", "seed:pol.census_fear@3"], ai: { prosperity: 0.5 } });
add({ id: "dec.archive", kind: "decision", ja: "国家公文書館を設立する", desc: "国の記録を一か所に集めて保つ。記録の風化に歯止めがかかり、官僚は喜ぶ。", e: [1, 5], press: ["knowledge"], need: { noinst: ["archive"] }, months: 10, cost: 3, done: ["inst:archive", "fac:bur+2", "fac:art+1"], ai: { tech: 0.3, prestige: 0.3 } });
add({ id: "dec.culture_house", kind: "decision", ja: "国立文化機関を設立する", desc: "芸術と学問の拠点を国が営む。職人と学者に居場所ができる。", e: [1, 5], press: ["knowledge", "unity"], need: { noinst: ["culture_house"] }, months: 10, cost: 3, done: ["inst:culture_house", "fac:art+2", "fac:clr+1", "stab+1"], ai: { culture: 0.5, prestige: 0.4 } });
add({ id: "dec.council", kind: "decision", ja: "宗教会議を招集する", desc: "教義をめぐる対立に決着をつけるため、聖職者を集める。会議は荒れることがあり、結末は国の事情で変わる。", e: [1, 4], press: ["faith"], need: { dom: true, sit: "rel.council" }, months: 4, cost: 2, done: ["fac:clr+2", "seed:rel.council@1"], cd: 360, ai: { stability: 0.4, culture: 0.3 } });
add({ id: "dec.amnesty", kind: "decision", ja: "恩赦を宣言する", desc: "罪人と反逆者の一部を赦す。民の不満は和らぐが、軍の面目と国の威信は傷つく。", e: [0, 5], press: ["unrest"], months: 3, cost: 1, done: ["stab+2", "tens-2", "leg-1", "fac:mil-1"], cd: 240, ai: { stability: 0.5 } });
add({ id: "dec.courts", kind: "decision", ja: "法廷を整備する", desc: "裁きの場と手続きを整える。官僚が力を得る。", e: [1, 5], press: ["unrest", "scale"], need: { noinst: ["courts"] }, months: 10, cost: 3, done: ["inst:courts", "fac:bur+1", "stab+1"], ai: { stability: 0.4 } });
add({ id: "dec.granary", kind: "decision", ja: "国の穀倉を設ける", desc: "凶作に備えて穀物を蓄える。飢えへの備えになる。", e: [0, 5], press: ["hunger"], need: { noinst: ["granary"] }, months: 8, cost: 3, done: ["inst:granary", "fac:com+1", "fac:mer-1"], ai: { stability: 0.4, prosperity: 0.2 } });
add({ id: "dec.dikes", kind: "decision", ja: "堤防を築く", desc: "川の氾濫に備える。", e: [0, 5], press: ["hunger"], need: { noinst: ["dikes"] }, months: 12, cost: 4, done: ["inst:dikes", "fac:com+1"], ai: { stability: 0.3, prosperity: 0.2 } });
add({ id: "dec.quarantine", kind: "decision", ja: "検疫の仕組みを整える", desc: "疫病の流入を港と関で止める。商人は渋る。", e: [2, 5], press: ["hunger"], need: { noinst: ["quarantine"] }, months: 6, cost: 2, done: ["inst:quarantine", "fac:mer-1", "stab+1"], ai: { stability: 0.4 } });
add({ id: "dec.bank", kind: "decision", ja: "銀行に特許を与える", desc: "預かり・貸し付けを営む商家に国が特許を与える。国庫の融通がきくが、商人の力が増す。", e: [3, 5], press: ["fiscal"], need: { noinst: ["bank_charter"] }, months: 8, cost: 2, done: ["inst:bank_charter", "fac:mer+2", "fac:nob-1"], ai: { prosperity: 0.5 } });
add({ id: "dec.mint", kind: "decision", ja: "貨幣制度を改革する", desc: "貨幣の質と重さを定め直す。当座は混乱する。", e: [2, 5], press: ["fiscal"], need: { noinst: ["mint_reform"] }, months: 8, cost: 3, done: ["inst:mint_reform", "fac:mer+1", "tens+1"], ai: { prosperity: 0.4 } });
add({ id: "dec.printing", kind: "decision", ja: "印刷所を設ける", desc: "書物を刷る工房を国が支える。写字生と聖職者は不安になる。", e: [3, 5], press: ["knowledge"], need: { noinst: ["printing_house"] }, months: 8, cost: 3, done: ["inst:printing_house", "fac:art+2", "fac:clr-1"], ai: { tech: 0.5 } });
add({ id: "dec.calendar", kind: "decision", ja: "暦を改める", desc: "暦の官庁を設けて暦を整える。祭りと税の日取りが動く。", e: [1, 5], press: ["knowledge"], need: { noinst: ["calendar_office"] }, months: 6, cost: 2, done: ["inst:calendar_office", "fac:clr-1", "fac:bur+1"], ai: { tech: 0.3, culture: 0.2 } });

// ---- 外交・交渉（相手国の承諾が要る。打診から返答まで時間がかかる）
const TALKS = [
  ["marriage", "婚姻同盟を打診する", "王家どうしを縁組で結ぶ。関係が深まるが、継承をめぐる争いの火種にもなる。", "marriage"],
  ["union", "連合王国の形成を打診する", "同じ君主を戴く連合王国を提案する。各国の政府は残るが、王家と外交は一つにまとまる。先に婚姻同盟が要る。", "union"],
  ["alliance", "攻守同盟を打診する", "互いの戦争に助け合う約束を持ちかける。", "alliance"],
  ["trade", "通商条約を打診する", "交易の取り決めを持ちかける。", "trade"],
  ["border", "国境の画定を打診する", "互いの国境線を線で結んで確かめ合う。紛争の火種が減る。", "border"],
];
for (const [k, ja, desc, treaty] of TALKS) add({ id: `talks.${k}`, kind: "talks", ja, desc, treaty, e: [1, 5], months: 6, cost: 1, cd: 36, ai: null, press: [] });

// ---- 行政命令（期間限定。国が特定の分野に力を注ぐ。終わると規則は消える。毎月の費用がかかる）
const ORDERS = [
  ["education", "全国教育推進運動", "読み書きと学問の普及に行政の力を注ぐ。", 24, 0.5, ["knowledge"], { tech: 0.4, culture: 0.2 }, [2, 5]],
  ["agriculture", "農業振興運動", "農具・種・水利に国の支えを集める。", 18, 0.4, ["hunger", "fiscal"], { prosperity: 0.5 }, [0, 5]],
  ["efficiency", "行政効率化運動", "役所の仕事の無駄を省く。", 12, 0.4, ["scale", "fiscal"], { prosperity: 0.4 }, [1, 5]],
  ["culture", "文化振興運動", "祭り・芸術・言葉の保存に力を注ぐ。", 24, 0.3, ["unity"], { culture: 0.5 }, [1, 5]],
  ["disaster", "災害対策", "備蓄と復旧に集中する。", 9, 0.6, ["hunger", "unrest"], { stability: 0.5 }, [0, 5]],
];
for (const [k, ja, desc, months, mcost, press, ai, e] of ORDERS) add({ id: `order.${k}`, kind: "order", ja, desc, months, mcost, cost: 0, press, ai, e, cd: 24 });

// ---- 国家計画（数か月〜数十年。進むあいだ毎月の費用がかかり、完成すると制度として残る）
const PLANS = [
  ["railway", "鉄道網の整備計画", "国中を結ぶ鉄道を敷く。完成すれば、税・軍・技術に効く。", 120, 0.7, [4, 5], ["fiscal", "scale"], ["inst:railway", "fac:mer+2", "fac:mil+1"], { prosperity: 0.5, security: 0.2 }],
  ["bureaucracy", "官僚制度の整備計画", "役所と試験の仕組みを時間をかけて整える。", 60, 0.5, [1, 5], ["scale", "fiscal"], ["inst:bureaucracy_plan", "fac:bur+3", "fac:nob-1"], { prosperity: 0.4 }],
  ["schools", "教育機関の全国展開計画", "各地に学校を建てる。", 72, 0.5, [2, 5], ["knowledge"], ["inst:schools", "fac:art+1", "fac:bur+1"], { tech: 0.5 }],
  ["irrigation", "灌漑・治水網の整備計画", "水路と堤で田畑を守る。", 48, 0.5, [0, 5], ["hunger"], ["inst:irrigation", "pop+2", "fac:com+1"], { prosperity: 0.4, stability: 0.2 }],
  ["roads", "街道網の整備計画", "都と地方をつなぐ道を築く。", 60, 0.4, [1, 5], ["scale"], ["inst:roads", "fac:mer+1", "fac:mil+1"], { prosperity: 0.3, security: 0.2 }],
];
for (const [k, ja, desc, months, mcost, e, press, done, ai] of PLANS) add({ id: `plan.${k}`, kind: "plan", ja, desc, months, mcost, cost: 0, e, press, done, ai, cd: 12 * 10 });

// ---- v7.9.x M3: 外交の危機の入口（結果のトークンは situations.js の crisis: / guarantee: / neutral:）。AI が選ぶ強さは小さく、冷却は長い
add({ id: "dec.border_protest", kind: "decision", ja: "関係の悪い隣国に抗議する", desc: "公式に抗議し、外交の危機を開く。抗議 → 最後通牒 → 動員と進み、途中で引き下がることも、調停されることもある。戦争は、この段階を踏んだ先にある。", e: [1, 5], press: ["scale"], months: 3, cost: 1, done: ["crisis:protest", "fac:mil+1"], ai: { security: 0.12, prestige: 0.08 }, cd: 12 * 20 });
add({ id: "dec.guarantee_neighbor", kind: "decision", ja: "弱い隣国の独立を保障する", desc: "関係のよい小国の独立を保障する。その国が侵略されたとき、保障した国が参戦する約束になる。信用は上がるが、巻き込まれる。", e: [2, 5], press: ["scale"], months: 6, cost: 2, done: ["guarantee:give", "leg+1"], ai: { prestige: 0.15, security: 0.08 }, cd: 12 * 30 });
add({ id: "dec.neutrality", kind: "decision", ja: "中立を宣言する", desc: "どの陣営にも加わらないと宣言する。「任意」の参戦要請は受けなくなる。中立国を攻めた側は信用を失い、保障国が参戦する。", e: [2, 5], press: ["scale"], months: 3, cost: 1, done: ["neutral:declare", "stab+1"], ai: { stability: 0.12 }, cd: 12 * 50 });


// ---- v7.10: 技術の解禁で増える国家行動（決断・交渉・命令・計画）
const DEC = (k, ja, desc, e, press, inst, fac, cost, months, ai, extra = {}) => add({ id: `dec.${k}`, kind: "decision", ja, desc, e, press, need: { noinst: [inst], ...(extra.need ?? {}) }, months, cost, done: [`inst:${inst}`, ...fac], ai });
DEC("canal", "運河網を築く", "水路で都市と穀倉を結ぶ。物が安く動くようになるが、普請に民が駆り出される。", [2, 5], ["hunger", "scale"], "canals", ["fac:mer+2", "fac:com+1", "pop+1"], 5, 14, { prosperity: 0.5 });
DEC("library", "国立図書館を設ける", "書物を集めて学ぶ者に開く。聖職者の知の独占はゆるむ。", [2, 5], ["knowledge"], "library", ["fac:art+2", "fac:bur+1", "fac:clr-1"], 4, 12, { tech: 0.5, culture: 0.2 });
DEC("hospital", "公立の施療院を建てる", "貧しい病人を受け入れる施設を国が支える。", [3, 5], ["hunger"], "hospitals", ["fac:com+2", "fac:clr+1", "stab+1"], 4, 10, { stability: 0.5 });
DEC("postal", "駅伝・郵便の制度を整える", "公の通信と荷の網を、街道の宿駅に張る。", [3, 5], ["scale"], "postal", ["fac:mer+1", "fac:bur+2"], 4, 12, { prosperity: 0.4, security: 0.1 });
DEC("standard_measures", "度量衡を統一する", "ますと秤と尺を国で揃える。商人は喜び、地方の有力者は慣習を失う。", [2, 5], ["fiscal"], "standard_measures", ["fac:mer+2", "fac:bur+1", "fac:nob-1"], 3, 8, { prosperity: 0.4 });
DEC("standing_army", "常備軍を創設する", "平時にも養う職業軍を置く。王の手足は強まるが、国庫と貴族の不満が重い。", [2, 5], ["scale", "unrest"], "standing_army", ["fac:mil+3", "fac:nob-1", "fac:com-1", "tens+1"], 8, 14, { security: 0.6 });
DEC("conscription", "徴兵制を敷く", "国民から広く兵を集める。兵は増えるが、働き手と家々の不満が募る。", [3, 5], ["unrest", "labor"], "conscription_system", ["fac:mil+2", "fac:com-2", "tens+1"], 6, 12, { security: 0.5 }, { need: { inst: ["standing_army"] } });
DEC("naval_yard", "海軍工廠を築く", "艦を造り整える造船所を国が持つ。", [2, 5], ["scale"], "naval_yard", ["fac:mil+2", "fac:mer+1"], 6, 14, { security: 0.4, prosperity: 0.2 });
DEC("civil_exam", "官吏登用試験を設ける", "家柄でなく試験で役人を選ぶ。貴族の特権は削られる。", [3, 5], ["scale", "fiscal"], "civil_exam", ["fac:bur+3", "fac:nob-2"], 4, 12, { prosperity: 0.4, stability: 0.2 });
DEC("patent", "特許の制度を設ける", "発明した者に、一定の間の独占を認める。", [3, 5], ["knowledge"], "patent_office", ["fac:art+2", "fac:mer+1"], 3, 8, { tech: 0.5 });
DEC("central_bank", "中央銀行を設立する", "通貨と国の信用を預かる銀行を国が持つ。", [4, 5], ["fiscal"], "central_bank", ["fac:mer+2", "fac:bur+1"], 6, 12, { prosperity: 0.5 });
DEC("public_health", "公衆衛生局を置く", "衛生と防疫を担う役所を設ける。", [3, 5], ["hunger"], "public_health", ["fac:bur+1", "fac:com+1"], 4, 10, { stability: 0.4 });
DEC("sacred_kingship", "王権神授を宣言する", "支配の正統を神に求める。王権は固まるが、民の発言は狭まる。", [1, 4], ["unrest", "faith"], "divine_right", ["fac:clr+2", "fac:nob+1", "fac:com-1", "leg+3"], 3, 8, { stability: 0.5, prestige: 0.3 }, { need: { dom: true } });
DEC("legal_code", "法典を編纂する", "慣習と判例を一つの成文の法にまとめる。", [2, 5], ["unrest"], "legal_code", ["fac:bur+2", "stab+1", "leg+1"], 5, 18, { stability: 0.6 });
DEC("social_insurance", "社会保険を創設する", "病・老い・失業への備えを国が仕組みにする。", [4, 5], ["labor", "unrest"], "social_insurance", ["fac:com+3", "fac:mer-2", "stab+2"], 7, 14, { stability: 0.5 });
DEC("broadcaster", "国営放送を開設する", "声を全土へ届ける放送局を国が持つ。", [4, 5], ["unity"], "broadcaster", ["fac:bur+1", "fac:art+1", "leg+1"], 5, 10, { culture: 0.3, stability: 0.3 });

const TALKS2 = [
  ["defensive", "防衛同盟を打診する", "攻められたときにだけ助け合う約束を持ちかける。", "defensive"],
  ["nonaggression", "不可侵条約を打診する", "互いに攻めないことを約束する。", "nonaggression"],
  ["passage", "軍事通過権を打診する", "相手の領内を軍が通る権利を求める。", "passage"],
  ["garrison", "駐留協定を打診する", "自国の軍を相手の地に置く取り決めを持ちかける。", "garrison"],
  ["tariff", "関税協定を打診する", "互いの関税を取り決める。", "tariff"],
  ["sphere", "勢力圏協定を打診する", "互いの影響を及ぼす地域を分け合う。", "sphere"],
  ["purchase", "領土の買収を打診する", "金で土地を譲ってもらう。", "purchase"],
  ["succession_pact", "王位継承協定を打診する", "互いの王位の継ぎ方を取り決める。", "succession_pact"],
];
for (const [k, ja, desc, treaty] of TALKS2) add({ id: `talks.${k}`, kind: "talks", ja, desc, treaty, e: [1, 5], months: 6, cost: 1, cd: 36, ai: null, press: [] });

const ORDERS2 = [
  ["industry", "産業動員令", "工房と工場に国の力を集めて生産を押し上げる。", 18, 0.7, ["fiscal", "labor"], { prosperity: 0.5 }, [4, 5]],
  ["public_works", "公共事業の推進", "道・橋・堤の普請に人を雇う。", 18, 0.5, ["scale", "hunger"], { prosperity: 0.4, stability: 0.2 }, [1, 5]],
  ["trade_fair", "通商振興令", "市と港に税の軽減を与えて交易を呼び込む。", 18, 0.4, ["fiscal"], { prosperity: 0.5 }, [2, 5]],
  ["literacy", "識字運動", "読み書きを民の間へ広げる運動を起こす。", 24, 0.4, ["knowledge"], { tech: 0.5, culture: 0.2 }, [3, 5]],
  ["martial_law", "戒厳令", "軍の力で秩序を保つ。当座は静まるが、民の不満は積もる。", 6, 0.6, ["unrest"], { stability: 0.5 }, [2, 5]],
  ["health", "衛生改善運動", "水・ごみ・病人の扱いを改める。", 18, 0.4, ["hunger"], { stability: 0.4 }, [3, 5]],
];
for (const [k, ja, desc, months, mcost, press, ai, e] of ORDERS2) add({ id: `order.${k}`, kind: "order", ja, desc, months, mcost, cost: 0, press, ai, e, cd: 24 });

const PLANS2 = [
  ["aqueduct", "上水道網の整備計画", "遠くの水源から都市へ清い水を引く。", 48, 0.5, [2, 5], ["hunger"], ["inst:waterworks", "pop+2", "stab+1"], { stability: 0.4 }],
  ["harbor", "港湾都市の整備計画", "大型船を迎える岸壁と倉を築く。", 48, 0.5, [2, 5], ["fiscal", "scale"], ["inst:harbors", "fac:mer+2"], { prosperity: 0.5 }],
  ["electrification", "電化計画", "発電所と送電線を国中に広げる。", 96, 0.9, [5, 5], ["fiscal", "scale"], ["inst:power_grid", "fac:mer+1", "fac:art+1"], { prosperity: 0.5, tech: 0.3 }],
  ["sewerage", "下水道の整備計画", "汚水を都市の外へ流す管を通す。", 72, 0.5, [4, 5], ["hunger"], ["inst:sewers", "pop+3", "stab+1"], { stability: 0.4 }],
  ["telecom", "通信網の整備計画", "電線で国中の役所と町を結ぶ。", 60, 0.6, [4, 5], ["scale"], ["inst:telecom_net", "fac:bur+1", "fac:mer+1"], { prosperity: 0.4, tech: 0.2 }],
  ["fortress_line", "国境要塞線の築造", "国境に砦を連ねる。守りは固まるが、国庫は重い。", 60, 0.7, [1, 5], ["unrest"], ["inst:border_forts", "fac:mil+2", "fac:com-1"], { security: 0.6 }],
];
for (const [k, ja, desc, months, mcost, e, press, done, ai] of PLANS2) add({ id: `plan.${k}`, kind: "plan", ja, desc, months, mcost, cost: 0, e, press, done, ai, cd: 12 * 10 });

// ---- 時代ごとの行動（nation-actions-era.js）
const FAC_T = { clans: "clan", military: "mil", clergy: "clr", commoners: "com", artisans: "art", merchants: "mer", nobility: "nob", bureaucrats: "bur" };
const AI_AXIS = { tax: "prosperity", tech: "tech", mil: "security", stab: "stability" };
for (const [i, [id, ja, range, cost, press, fx, pro, con]] of ERA_ACTIONS.entries()) {
  const [a, b] = range.split("-").map(Number), main = fx.split(":")[0];
  add({ tech: [ERA_TECH[i]], id: `era.${id}`, kind: "decision", ja, desc: `${ja}。`, e: [a, b], cost: +cost, months: 8 + +cost * 2, press: press.split(","), need: { noinst: [id] }, ai: { [AI_AXIS[main] ?? "stability"]: 0.6, stability: 0.2 }, done: [`inst:${id}`, `fac:${FAC_T[pro]}+2`, `fac:${FAC_T[con]}-1`] });
}
export const ACTION_BY_ID = Object.freeze(Object.fromEntries(NATION_ACTIONS.map((a) => [a.id, a])));
export const catJa = (c) => LAW_CATS[c] ?? c;

