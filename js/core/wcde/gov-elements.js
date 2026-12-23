// v7.12: 統治の要素（仕事内容で定義した 92 個）と、要素から役職を組み立てる仕組み。
//   ・要素は「どんな仕事をするか」で決める。上院と下院のように、仕事が同じで名称だけ違うものは別の要素にしない。
//     院の数・軍種・階層などの違いは、要素ではなく国ごとの設定と、役職の名前で表す。
//   ・役職は、要素を入れる器（org.js の組織図の節）。要素の束から、その政体の候補（office-library.js）の中から名前を自動で付ける。
//     文化限定・宗教条件付きの称号は、自動では使わない（化身座主のように、文化を背負った名が出ないように）。
//   ・時代（eraOf 0〜5）で解禁される。解禁されていない要素は置けず、効果もない。
//   ・このファイルは何も読み込まない（org.js が候補の一覧を渡して使う）。

/** 区分（画面の見出し） */
export const GROUPS = Object.freeze(["決める", "行政", "裁く", "軍事", "秩序", "情報", "外交", "財政", "経済基盤", "社会", "監督", "領域", "宗教と文化", "科学"]);

/** 役職の種類（要素の置き場の既定）。parent: 役職を減らすときに、ここへ束ねる親／st: その種類が持つ組織図の状態 */
export const KEYS = Object.freeze([
  { k: "head", ja: "元首", parent: null, st: ["head"] },
  { k: "gov", ja: "政府", parent: "head", st: ["gov"] },
  { k: "council", ja: "議会", parent: "gov", st: ["leg"] },
  { k: "hr", ja: "人事と記録", parent: "gov", st: [] },
  { k: "justice", ja: "司法", parent: "head", st: ["jud"] },
  { k: "war", ja: "軍の統率", parent: "head", st: ["mil"] },
  { k: "recruit", ja: "兵の徴集と訓練", parent: "war", st: [] },
  { k: "armory", ja: "軍需と兵器", parent: "war", st: [] },
  { k: "police", ja: "治安", parent: "gov", st: [] },
  { k: "intel", ja: "情報", parent: "head", st: [] },
  { k: "foreign", ja: "外交", parent: "head", st: [] },
  { k: "treasury", ja: "国庫と税", parent: "gov", st: [] },
  { k: "finance", ja: "通貨と金融", parent: "treasury", st: [] },
  { k: "economy", ja: "産業と市場", parent: "gov", st: [] },
  { k: "agri", ja: "農と資源", parent: "economy", st: [] },
  { k: "works", ja: "交通と建設", parent: "gov", st: [] },
  { k: "welfare", ja: "民生", parent: "gov", st: [] },
  { k: "learning", ja: "学問と技術", parent: "gov", st: [] },
  { k: "audit", ja: "監督", parent: "head", st: [] },
  { k: "region", ja: "地方", parent: "gov", st: [] },
  { k: "faith", ja: "宗教", parent: "head", st: ["rel"] },
  { k: "culture", ja: "文化", parent: "gov", st: [] },
  { k: "court", ja: "宮廷", parent: "head", st: [] },
]);
export const KEY_BY = Object.freeze(Object.fromEntries(KEYS.map((x) => [x.k, x])));
/** 役職の数が多すぎるとき、前から順に親へ束ねる（状態を持つ種類は後ろに置いて、なるべく残す） */
const MERGE_ORDER = Object.freeze(["court", "culture", "learning", "audit", "armory", "recruit", "finance", "agri", "works", "economy", "welfare", "region", "police", "intel", "foreign", "treasury", "hr", "council", "justice", "war", "faith", "gov"]);

/** 要素: [番号, 呼び名, 区分, 置き場の種類, 効きの分野, 効きの印, 解禁の時代, 君主のいる政体だけ] */
const RAW = [
  [1, "最終決定", 0, "head", "admin", "s", 0], [2, "政策立案", 0, "gov", "admin", "s", 1], [3, "法律の制定", 0, "council", "law", "s", 1], [4, "会議の議長", 0, "council", "admin", "s", 1], [5, "重要事項への同意", 0, "council", "law", "s", 1],
  [6, "基本法の維持", 0, "justice", "law", "s", 2], [7, "代表の選出", 0, "council", "admin", "s", 1], [8, "後継者の指名", 0, "head", "admin", "s", 0], [9, "請願の受付", 0, "council", "law", "s", 1],
  [10, "政務の統括", 1, "gov", "admin", "s", 0], [11, "命令の作成と伝達", 1, "gov", "admin", "s", 1], [12, "記録の保管", 1, "hr", "admin", "h", 1], [13, "役人の採用", 1, "hr", "admin", "s", 1], [14, "役人の人事", 1, "hr", "admin", "s", 1], [15, "人口と土地の調査", 1, "hr", "admin", "t", 1], [16, "住民の登録", 1, "hr", "admin", "t", 1],
  [17, "裁判", 2, "justice", "law", "s", 0], [18, "捜査と訴追", 2, "justice", "law", "s", 1], [19, "刑の執行", 2, "justice", "law", "s", 1], [20, "法の解釈", 2, "justice", "law", "s", 2], [21, "恩赦", 2, "justice", "law", "s", 1], [22, "法律家の育成", 2, "justice", "law", "h", 2],
  [23, "軍の最高指揮", 3, "war", "mil", "m", 0], [24, "作戦の立案", 3, "war", "mil", "m", 1], [25, "兵の徴集", 3, "recruit", "mil", "m", 0], [26, "部隊の編成と訓練", 3, "recruit", "mil", "m", 1], [27, "軍需の調達", 3, "armory", "mil", "m", 1], [28, "軍の規律", 3, "war", "mil", "m", 1], [29, "国土の防衛", 3, "war", "mil", "m", 0], [30, "軍人の養成", 3, "recruit", "mil", "m", 2], [31, "予備兵の管理", 3, "recruit", "mil", "m", 2], [32, "兵器の開発", 3, "armory", "mil", "h", 3],
  [33, "治安の維持", 4, "police", "law", "s", 0], [34, "国境の管理", 4, "police", "law", "t", 1], [35, "災害への対応", 4, "welfare", "admin", "s", 1], [36, "国内の監視", 4, "police", "intel", "k", 2],
  [37, "外国情報の収集", 5, "intel", "intel", "k", 1], [38, "スパイ対策", 5, "intel", "intel", "k", 1], [39, "通信の秘匿", 5, "intel", "intel", "k", 2], [40, "世論対策", 5, "intel", "intel", "c", 2],
  [41, "外交の統括", 6, "foreign", "dipl", "d", 1], [42, "条約の交渉", 6, "foreign", "dipl", "d", 1], [43, "使節の派遣", 6, "foreign", "dipl", "d", 1], [44, "通訳と翻訳", 6, "foreign", "dipl", "d", 1], [45, "国際会議への参加", 6, "foreign", "dipl", "d", 3],
  [46, "徴税", 7, "treasury", "econ", "t", 0], [47, "関税", 7, "treasury", "econ", "t", 1], [48, "予算の編成", 7, "treasury", "econ", "t", 2], [49, "通貨の発行", 7, "finance", "econ", "t", 1], [50, "国有財産の管理", 7, "treasury", "econ", "t", 1], [51, "借入の管理", 7, "finance", "econ", "t", 2], [52, "度量衡の統一", 7, "finance", "econ", "t", 1], [53, "国営事業の運営", 7, "economy", "econ", "t", 1],
  [54, "農業の管理", 8, "agri", "econ", "t", 0], [55, "市場の規制", 8, "economy", "econ", "t", 1], [56, "職能団体の調整", 8, "economy", "econ", "s", 1], [57, "資源の管理", 8, "agri", "econ", "t", 1], [58, "交通路の整備", 8, "works", "econ", "t", 1], [59, "港湾の管理", 8, "works", "econ", "t", 1], [60, "通信網の整備", 8, "works", "econ", "h", 3], [61, "治水", 8, "agri", "econ", "t", 1], [62, "エネルギーの供給", 8, "works", "econ", "h", 4], [63, "都市と住宅の整備", 8, "works", "admin", "s", 1], [64, "環境の保全", 8, "agri", "admin", "s", 4], [65, "貿易の管理", 8, "economy", "econ", "t", 2], [66, "金融の規制", 8, "finance", "econ", "t", 4],
  [67, "食糧の備蓄", 9, "welfare", "admin", "s", 0], [68, "貧困の救済", 9, "welfare", "admin", "s", 1], [69, "医療と衛生", 9, "welfare", "admin", "s", 2], [70, "基礎教育", 9, "learning", "cult", "h", 3], [71, "高等教育", 9, "learning", "cult", "h", 2], [72, "年金と保険", 9, "welfare", "admin", "s", 4],
  [73, "役人の監察", 10, "audit", "law", "s", 1], [74, "会計の検査", 10, "audit", "law", "s", 2], [75, "苦情の受付", 10, "audit", "law", "s", 3], [76, "情報の公開", 10, "audit", "law", "s", 4],
  [77, "地方の統治", 11, "region", "admin", "s", 0], [78, "属領の統制", 11, "region", "admin", "s", 1], [79, "自治の承認", 11, "region", "admin", "s", 1], [80, "辺境の開発", 11, "region", "admin", "t", 2],
  [81, "祭祀の運営", 12, "faith", "faith", "c", 0], [82, "教義の管理", 12, "faith", "faith", "c", 1], [83, "聖職者の管理", 12, "faith", "faith", "c", 1], [84, "暦の制定", 12, "culture", "cult", "c", 1], [85, "歴史の編纂", 12, "culture", "cult", "c", 1], [86, "芸術の保護", 12, "culture", "cult", "c", 1], [87, "言語の標準化", 12, "culture", "cult", "c", 2], [88, "出版と報道の管理", 12, "culture", "cult", "c", 2], [89, "王室の運営", 12, "court", "admin", "s", 1, 1],
  [90, "学者の登用", 13, "learning", "cult", "h", 1], [91, "技術の奨励", 13, "learning", "cult", "h", 2], [92, "先端研究", 13, "learning", "cult", "h", 5],
];
const pad = (n) => String(n).padStart(2, "0");
export const ELEMENTS = Object.freeze(RAW.map(([n, ja, g, k, dom, t, era, royal]) => Object.freeze({ id: `E${pad(n)}`, no: n, ja, grp: GROUPS[g], k, dom, t, era, royal: !!royal })));
export const ELEMENT_BY_ID = Object.freeze(Object.fromEntries(ELEMENTS.map((e) => [e.id, e])));
export const ERA_JA = Object.freeze(["原初", "古代", "中世", "近世", "近代", "現代"]);

/** 効きの印 → 効果（regimes.js の BUFF の 4 分の 1。要素は数が多いので、1 つずつは小さい） */
const FX_UNIT = { s: { stab: 0.00125 }, t: { tax: 0.00225 }, m: { mil: 0.002 }, c: { cult: 0.0025 }, h: { tech: 0.002 }, k: { scout: 0.015 }, d: { dipl: 0.01 } };
const FAC_UNIT = { mil: ["military", 0.003], econ: ["merchants", 0.0025], faith: ["clergy", 0.003], admin: ["bureaucrats", 0.0025], law: ["commoners", 0.001], cult: ["artisans", 0.002], dipl: ["merchants", 0.001], intel: ["commoners", -0.001] };
export const elementFx = (e) => ({ fx: { ...(FX_UNIT[e.t] ?? {}) }, fac: FAC_UNIT[e.dom] ? { [FAC_UNIT[e.dom][0]]: FAC_UNIT[e.dom][1] } : {} });
/** 要素 1 つあたりの維持の重さ（役職の段に足す） */
export const ELEMENT_UPKEEP = 0.06;

/** 解禁されている要素。hered: 君主の家のある政体か */
export const activeElements = (era, hered = true) => ELEMENTS.filter((e) => e.era <= era && (!e.royal || hered));
export const isUnlocked = (e, era, hered = true) => e.era <= era && (!e.royal || hered);

// ---- 役職の名前（政体の候補から自動で付ける）。cs: org.js の candidates(regime)
const ROYAL = /(皇后|王妃|皇太子|王太子|皇太后|太后|摂政|女官|侍従|乳母|名誉|公爵夫人|王女|皇女|后妃|側室|王子|皇子|太上皇|上皇|先王|先帝)/;
const HEADLIKE = /(国王|女王|皇帝|女帝|大統領|国家元首|国家主席|首長|族長|総統|大公|可汗|ハーン|スルタン|シャー|ファラオ|祭王|将軍|共和国首席)$/;
const STRICT = {
  gov: /^(首相|宰相|大宰相|総理|内閣総理大臣|首席大臣|首席宰相|執政官|行政長官|政府首班|政府評議会議長|閣僚会議議長|首席執政|総督)/,
  council: /(議長|民会の議長|議会代表)$/, justice: /(最高裁判所長官|大法官|裁判所長官|最高法院長|最高検察総長|検事総長|司法長官)/,
  war: /(元帥|最高司令官|総司令官|参謀総長|統合参謀|国防大臣|軍事長官)/, faith: /(最高司祭|大祭司|総主教|大司教|信徒の長|最高神官|大神官|宗教最高|最高宗教)/,
};
const HINT = {
  gov: [STRICT.gov, "admin"], council: [STRICT.council, "admin"], hr: [/人事|内務|官房|書記|文書|官吏|総務|行政|記録/, "admin"], justice: [STRICT.justice, "law"], war: [STRICT.war, "mil"],
  recruit: [/徴兵|兵部|軍務|訓練|士官|軍政/, "mil"], armory: [/兵器|軍需|武器|補給|兵站|工廠|造兵/, "mil"], police: [/警|治安|巡|憲|衛/, "law"], intel: [/諜報|情報|密偵|探|偵察|保安/, "intel"],
  foreign: [/外務|外交|使節|通商|大使|交渉/, "dipl"], treasury: [/財務|大蔵|財政|国庫|税|会計|宝庫|収税/, "econ"], finance: [/貨幣|造幣|銀行|通貨|金融|度量|商務/, "econ"],
  economy: [/商務|経済|通商|市場|産業|労働|工商|商業/, "econ"], agri: [/農|土地|林|水利|治水|鉱|資源|地租|漁/, "econ"], works: [/工部|建設|交通|道路|港|運輸|公共|土木|営繕|郵便/, "econ"],
  welfare: [/民政|厚生|福祉|衛生|救済|救貧|医|倉|保健|社会/, "admin"], learning: [/教育|学|文教|研究|大学|科学|図書/, "cult"], audit: [/監察|監査|検査|弾劾|御史|査察/, "law"],
  region: [/総督|地方|州|県|知事|属領|郡|領/, "admin"], faith: [STRICT.faith, "faith"], culture: [/文化|芸術|歴史|史官|暦|天文|出版|文芸/, "cult"], court: [/宮内|内府|宮廷|王室|家政|侍従長|宮務|典礼/, "admin"],
};
const hash01 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100003) / 100003; };
/** 文化限定・宗教条件付きの称号（自動では使わない）。候補の o は由来の番号（6 文化宗教条件付き／7 文化限定） */
export const isCultureBound = (c) => !!c.cond || c.o === 6 || c.o === 7;

/** 種類 k の役職に付ける候補を選ぶ。used: すでに使った候補の ID の集合。seed があれば、同じくらい合う候補の中から国ごとに選び分ける */
export function pickCandidate(cs, k, used, seed = "") {
  const [re, dom] = HINT[k] ?? [null, null];
  const ok = (c) => c.idx > 0 && !isCultureBound(c) && !used.has(c.id) && c.dom !== "ruler" && !HEADLIKE.test(c.ja) && (k === "court" || !ROYAL.test(c.ja));
  const tiers = [(c) => re && re.test(c.ja) && c.dom === dom, (c) => re && re.test(c.ja), (c) => c.dom === dom, () => true];
  for (const t of tiers) { const m = cs.filter((c) => ok(c) && t(c)); if (m.length) return m[seed ? Math.floor(hash01(`${seed}|${k}`) * m.length) % m.length : 0]; }
  return null;
}

const KEEP = { 基礎型: 8, 中間型: 12, 高度型: 16 };
/** 役職の数の目安（政体の段階と時代から） */
export const targetOffices = (tier, era) => (KEEP[tier] ?? 8) + Math.min(4, era);
/** 種類 alive（残る種類の集合）の中で、k を受け持つ種類 */
export const resolveKey = (k, alive) => { let x = k, g = 0; while (x && !alive.has(x) && g++ < 30) x = KEY_BY[x]?.parent; return x ?? "head"; };

/** 要素から組織図を組み立てる。cs: 候補／opts: { tier, hered, era, seed } 。戻り値: { nodes, links, els2: true }。配置（x, y）は org.js の autoLayout */
export function composeGov(cs, { tier = "基礎型", hered = true, era = 2, seed = "" } = {}) {
  const act = activeElements(era, hered), active = new Set(act.map((e) => e.k)); active.add("head");
  const usable = cs.filter((c) => c.idx > 0 && !isCultureBound(c) && c.dom !== "ruler" && !HEADLIKE.test(c.ja) && !ROYAL.test(c.ja)).length;
  const alive = new Set(active), target = Math.max(3, Math.min(targetOffices(tier, era), usable + 1));
  while (alive.size > target) { const k = MERGE_ORDER.find((x) => alive.has(x)); if (!k) break; alive.delete(k); }
  const els = new Map(), st = new Map(); for (const k of alive) { els.set(k, []); st.set(k, []); }
  for (const e of act) els.get(resolveKey(e.k, alive)).push(e.id);
  for (const x of KEYS) for (const s of x.st) if (active.has(x.k)) st.get(resolveKey(x.k, alive)).push(s);
  const used = new Set([cs[0].id]), nodes = [], byKey = new Map();
  for (const x of KEYS) {
    if (!alive.has(x.k)) continue;
    const c = x.k === "head" ? cs[0] : pickCandidate(cs, x.k, used, seed);
    if (!c) { alive.delete(x.k); const to = resolveKey(x.k, alive); els.get(to).push(...els.get(x.k)); st.get(to).push(...st.get(x.k)); continue; }
    used.add(c.id); const n = { id: c.id, k: x.k, name: null, x: 0, y: 0, status: st.get(x.k), els: els.get(x.k) }; nodes.push(n); byKey.set(x.k, n);
  }
  if (!nodes[0].status.includes("gov")) { const g = nodes.find((n) => n.status.includes("gov")); if (!g) nodes[0].status.push("gov"); } // 政府首班がいなければ、元首が兼ねる
  const links = [], seen = new Set(), add = (a, b, k) => { if (!a || !b || a === b) return; const key = `${a.id}>${b.id}>${k}`; if (seen.has(key)) return; seen.add(key); links.push({ a: a.id, b: b.id, k }); };
  const at = (k) => byKey.get(resolveKey(k, new Set(byKey.keys())));
  for (const n of nodes) { if (n.k === "head") continue; const p = at(KEY_BY[n.k].parent); add(p, n, n.status.length || p === nodes[0] ? "appoint" : "command"); }
  // 監督・予算・助言の矢印（時代と役職が揃っているときだけ）
  const aud = byKey.get("audit"); if (aud) for (const k of ["gov", "treasury", "hr", "region"]) { const t = byKey.get(k); if (t) add(aud, t, "oversee"); }
  const tre = byKey.get("treasury"); if (tre) for (const k of ["war", "works", "welfare", "learning", "region", "culture"]) { const t = byKey.get(k); if (t) add(tre, t, "fund"); }
  for (const [a, b] of [["learning", "gov"], ["intel", "war"], ["foreign", "head"], ["culture", "faith"]]) { const x = byKey.get(a), y = byKey.get(b); if (x && y) add(x, y, "advise"); }
  return { nodes, links, els2: true };
}

/** 置かれていない要素（解禁済み）を、その種類を受け持つ役職へ入れる。node の種類 n.k が分からない古い節は、候補の分野と状態から決める。org を直接書き換え、置いた数を返す */
const DOM_KEY = { admin: "hr", mil: "war", econ: "treasury", faith: "faith", law: "justice", cult: "culture", dipl: "foreign", intel: "intel" };
const STATUS_KEY = { head: "head", gov: "gov", leg: "council", jud: "justice", mil: "war", rel: "faith" };
export function keyOfNode(n, domOf) { if (n.k && KEY_BY[n.k]) return n.k; for (const s of n.status ?? []) if (STATUS_KEY[s]) return STATUS_KEY[s]; return DOM_KEY[domOf?.(n.id)] ?? "hr"; }
export function fillElements(org, { era = 2, hered = true, domOf = null } = {}) {
  if (!org?.nodes?.length) return 0; const placed = new Set(org.nodes.flatMap((n) => n.els ?? [])); let added = 0;
  for (const n of org.nodes) { n.els ??= []; n.k ??= keyOfNode(n, domOf); }
  const keys = new Set(org.nodes.map((n) => n.k)), head = org.nodes.find((n) => n.status?.includes("head")) ?? org.nodes[0];
  for (const e of activeElements(era, hered)) { if (placed.has(e.id)) continue; const k = resolveKey(e.k, keys), n = org.nodes.find((x) => x.k === k) ?? head; n.els.push(e.id); added++; }
  org.els2 = true; return added;
}
