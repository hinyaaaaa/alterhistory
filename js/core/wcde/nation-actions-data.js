// v7.6.1: 国家行動（National Action）の定義。法・制度／国家決断／外交・交渉／行政命令／国家計画の 5 種類を、同じ入口（nation-actions.js）で扱う。
//   国策（バフの選択）ではなく、国に「規則を敷く・決断を下す・交渉する・期間を区切って力を注ぐ・長い計画を進める」行動。結果は state の変更（法・制度・痕跡・局面の予約）。
//   フィールド: id kind ja desc  e（起こせる時代 0〜5）  months（かかる月数の基準）  cost（国庫。tre の単位）  mcost（毎月の費用: 命令・計画）
//     press（関係する圧力。pressure.js）  need（条件: dom 国に主たる宗教がある／law {カテゴリ: id}／anyLaw [カテゴリ]／inst／noinst／sit 局面が起こせる／minPop）
//     done（成就したときの結果。situations.js と同じトークン）  ai（アルゴリズム国家の欲求の重み）  treaty（外交・交渉の条約の種類）  cd（同じ行動を繰り返せない月数）
//   支持と反対の勢力は、結果の fac トークン（法は laws.js の fx.fac）から決める（正の側が支持、負の側が反対）。
import { LAWS, LAW_CATS } from "./laws.js";

export const KIND_JA = Object.freeze({ law: "法・制度", decision: "国家決断", talks: "外交・交渉", order: "行政命令", plan: "国家計画" });
export const NATION_ACTIONS = [];
const add = (a) => NATION_ACTIONS.push(Object.freeze({ months: 12, cost: 2, e: [0, 5], press: [], need: null, cd: 120, ai: null, ...a }));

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

export const ACTION_BY_ID = Object.freeze(Object.fromEntries(NATION_ACTIONS.map((a) => [a.id, a])));
export const catJa = (c) => LAW_CATS[c] ?? c;
