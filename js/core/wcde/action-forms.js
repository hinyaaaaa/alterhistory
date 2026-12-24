// v7.11: 国家行動の「中身」。国教を定めるなら宗教を作る／選ぶ、連邦制なら連邦の区切りと権限を決める、というように、
//   行動ごとに「実際に決める項目」(form) を持たせる。決めた中身は着手のとき act.payload に入り、成就のときに国の状態（st.stateReligion・st.divisions など）と
//   国の定め（st.actDetail）へ書き込まれる。決める中身のない行動は form を持たず、従来どおり押すだけで着手する。
//   ・中身を渡さずに着手すると「おまかせ」（defaultPayload）で埋める。アルゴリズム国家も同じ入口を通り、選択肢は決定的な乱数で選ぶ。
//   ・設定した中身が内政の数値へ効くのは将来（v7.11 は、決めて保存し、画面に出すところまで）。
import { byState } from "../civ/spatial.js";
import { hashSeed, rngOf } from "../civ/civ-state.js";
import { addCohort, dominant } from "../civ/cohorts.js";
import { RELIGION_KINDS, makeNameJa } from "../civ/culture.js";
import { provinceNameOf } from "./domains/regions.js";
import { INST } from "./laws.js";
import { ERA_ACTIONS } from "./nation-actions-era.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clean = (v, max = 24) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);

// ---- 世界・国から選択肢を集める（画面と検証が共有する）
export function groupsOf(ctx, st) { return byState(ctx).get(st.id) ?? []; }
function tally(ctx, st, field) {
  const m = new Map(); let tot = 0;
  for (const g of groupsOf(ctx, st)) for (const c of g.cohorts ?? []) { const id = c[field]; if (!id) continue; const n = g.pop * c.share; tot += n; m.set(id, (m.get(id) ?? 0) + n); }
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id, n]) => ({ id, n, share: tot ? n / tot : 0 }));
}
const named = (reg, rows) => rows.filter((r) => reg[r.id]).map((r) => ({ ...r, name: reg[r.id].name, kind: reg[r.id].kind }));
export const religionsIn = (ctx, st) => named(ctx.civ.religions, tally(ctx, st, "religionId"));
export const languagesIn = (ctx, st) => named(ctx.civ.languages, tally(ctx, st, "languageId"));
export const culturesIn = (ctx, st) => named(ctx.civ.cultures, tally(ctx, st, "cultureId"));
/** 国の州（粗い世界のセル）。人口の多い順 */
export function cellsOf(ctx, st) {
  const m = new Map(); for (const g of groupsOf(ctx, st)) m.set(g.cell, (m.get(g.cell) ?? 0) + (g.pop ?? 0));
  const rows = [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([cell, pop]) => ({ cell, pop, name: provinceNameOf(ctx, cell) ?? `州${cell}` })), seen = new Map();
  for (const r of rows) seen.set(r.name, (seen.get(r.name) ?? 0) + 1);
  for (const r of rows) if (seen.get(r.name) > 1) r.name = `${r.name}（${r.cell}）`; // 地方名は同じものが重なりうる。画面で見分けられるように、重なるものだけ番号を添える
  return rows;
}

// ---- 権限の項目（連邦制・地方自治）
export const POWERS = Object.freeze([["foreign", "外交"], ["military", "軍事"], ["tax", "課税"], ["justice", "司法"], ["education", "教育"], ["religion", "宗教"], ["language", "言語"], ["currency", "通貨"], ["transport", "交通・道路"], ["police", "治安"]]);
export const POWER_SIDE = Object.freeze({ center: "中央", shared: "共有", unit: "構成単位" });
const FED_POWERS = Object.freeze({ foreign: "center", military: "center", currency: "center", tax: "shared", justice: "shared", transport: "shared", education: "unit", religion: "unit", language: "unit", police: "unit" });
const DEV_POWERS = Object.freeze({ foreign: "center", military: "center", currency: "center", tax: "center", justice: "center", transport: "shared", education: "unit", religion: "center", language: "unit", police: "unit" });
export const UNIT_LABELS = Object.freeze({ federal: [["州", "州"], ["邦", "邦"], ["領邦", "領邦"], ["共和国", "共和国"]], devolved: [["自治地域", "自治地域"], ["自治州", "自治州"], ["藩", "藩"]], districts: [["道", "道"], ["県", "県"], ["郡", "郡"], ["管区", "管区"]] });
const NEW_RELIGION_CORE = Object.freeze([["creation", "創世と秩序"], ["ancestors", "祖霊と共同体"], ["nature", "自然と循環"], ["salvation", "救済と来世"], ["precepts", "戒律と共同体"]]);

/** 国の州を、中心から離れた順に種をとって k 個の区画に分ける（決定的）。戻り値: { names, assign: { セル: 区画の番号 }, caps } */
export function partition(ctx, st, k) {
  const cells = cellsOf(ctx, st), ce = ctx.world?.cell; k = clamp(k, 1, Math.max(1, Math.min(12, cells.length)));
  const ll = (c) => { const la = (ce.lat[c] * Math.PI) / 180, lo = (ce.lon[c] * Math.PI) / 180; return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]; };
  const dist = (a, b) => { const p = ll(a), q = ll(b); return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; };
  if (!cells.length) return { names: [ctx.civ.states[st.id]?.name ?? "全域"], assign: {}, caps: [] };
  const seeds = [cells[0].cell]; // 人口の最も多い州から。次は、いまの種から最も遠い州
  if (!ce) { const assign = {}; cells.forEach((c, i) => (assign[c.cell] = i % k)); return { names: Array.from({ length: k }, (_, i) => cells[i]?.name ?? `第${i + 1}`), assign, caps: cells.slice(0, k).map((c) => c.cell) }; }
  while (seeds.length < k) { let best = null, bd = -1; for (const c of cells) { if (seeds.includes(c.cell)) continue; const d = Math.min(...seeds.map((s) => dist(s, c.cell))); if (d > bd) { bd = d; best = c.cell; } } if (best == null) break; seeds.push(best); }
  const assign = {}; for (const c of cells) { let bi = 0, bd = Infinity; seeds.forEach((s, i) => { const d = dist(s, c.cell); if (d < bd) { bd = d; bi = i; } }); assign[c.cell] = bi; }
  return { names: seeds.map((s) => cells.find((c) => c.cell === s)?.name ?? `州${s}`), assign, caps: seeds };
}

// ---- 項目の書き方（小さな部品）
const T = (k, label, def, o = {}) => ({ k, label, t: "text", def, max: 24, ...o });
const SEL = (k, label, opts, def = opts[0][0], o = {}) => ({ k, label, t: "select", opts, def, ...o });
const MUL = (k, label, opts, def = opts.map((x) => x[0]), o = {}) => ({ k, label, t: "multi", opts, def, ...o });
const RNG = (k, label, min, max, def, unit = "", o = {}) => ({ k, label, t: "range", min, max, step: 1, def, unit, ...o });
const nm = (id, fallback) => INST[id]?.ja ?? fallback;
const SEAT = SEL("seat", "置く場所", [["capital", "首都"], ["regions", "各地方"], ["cities", "主要都市"]]);
const S = (id, ...f) => ({ fields: f, intro: null, id });
const opt = (s) => s.split("/").map((x) => [x, x]);

// ---- 行動ごとの中身。キーは行動 ID。無い行動は、決める中身がなく、押すだけで着手する
// 憲法の条文。選択肢ごとに効果が違う（千分率: 安定 s・税収 t・技術 k・軍事 m）
export const CONSTITUTION = {
  type: ["憲法の型", { 欽定憲法: { s: 8, m: 6 }, 民定憲法: { s: 6, k: 6 }, 協約憲法: { s: 10 }, 連邦憲章: { t: 8, s: 4 }, 神権法典: { s: 12, k: -8 }, 人民憲法: { t: 6, m: 8, s: -2 } }],
  head: ["元首の権限", { 親政: { m: 8, s: -4 }, 大臣の補佐が必要: { s: 4 }, 象徴にとどめる: { s: 6, m: -4 } }],
  house: ["議会", { 置かない: { m: 4, s: -6 }, 一院制: { t: 4 }, 二院制: { s: 6, t: -2 }, 身分制の議会: { s: 3 } }],
  vote: ["選ぶ人", { 世襲と任命: { m: 3 }, 納税者: { t: 6 }, 成人男子: { s: 4 }, すべての成人: { s: 8, k: 4 } }],
  local: ["地方", { 中央が任命: { t: 8, s: -3 }, 地方が選ぶ: { s: 5, t: -3 }, 自治を保障: { s: 8, t: -6, m: -3 } }],
  faith: ["信仰", { 国教を定める: { s: 6, k: -5 }, 政教分離: { k: 8 }, 信教の自由: { t: 5, s: 2 } }],
  rights: ["民の権利", { 定めない: { m: 3, s: -3 }, 財産の保護: { t: 8 }, 言論と集会: { k: 8, s: -2 }, 生存の保障: { s: 9, t: -8 } }],
  army: ["軍の統帥", { 元首が統帥: { m: 8 }, 内閣が統帥: { s: 3 }, 議会の承認が必要: { s: 6, m: -5 } }],
  amend: ["改正の難しさ", { たやすい: { k: 4, s: -4 }, 特別な多数: { s: 4 }, 改正を禁じる: { s: 9, k: -8 } }],
};
function constitutionFx(p) {
  const out = { stab: 0, tax: 0, tech: 0, mil: 0 }, K = { s: "stab", t: "tax", k: "tech", m: "mil" };
  for (const [k, [, o]] of Object.entries(CONSTITUTION)) for (const [a, v] of Object.entries(o[p[k]] ?? {})) out[K[a]] += v / 1000;
  return out;
}
export const FORMS = {
  // ===== 法・制度
  "law.religion.state": { intro: "どの宗教を国の宗教にするかを決めます。国民の宗教から選ぶか、新しい宗教を興します。", fields: [
    { k: "religion", label: "国教", t: "religion" }, SEL("clergy", "聖職者の扱い", opt("国が俸給を払う/自治を保つ/国が任命する")), SEL("others", "ほかの宗教の扱い", opt("黙認する/活動を制限する/禁じる"))] },
  "law.religion.tolerant": { intro: "国として認める宗教を選びます。", fields: [{ k: "religions", label: "公認する宗教", t: "religions", min: 1 }, SEL("conv", "改宗", opt("自由/届け出が要る"))] },
  "law.religion.secular": { intro: "国と宗教の距離を決めます。", fields: [SEL("dist", "分離の形", opt("厳格に分ける/緩やかに分ける")), SEL("prop", "教団の財産", opt("そのまま保つ/一部を国有にする/国有にする"))] },
  "law.religion.none": { intro: "国教をやめるにあたっての扱いを決めます。", fields: [SEL("prop", "旧国教の財産", opt("そのまま保つ/国有にする/新しい仕組みへ移す")), SEL("pay", "聖職者の俸給", opt("すぐ止める/移行の間だけ続ける"))] },
  "law.labor.protect": { intro: "労働者を守る条項を選びます。", fields: [MUL("items", "条項", opt("労働時間の上限/児童労働の禁止/安全の基準/災害の補償"), opt("労働時間の上限/児童労働の禁止/安全の基準").map((x) => x[0]))] },
  "law.labor.union": { intro: "労働組合をどう認めるかを決めます。", fields: [SEL("scope", "承認の範囲", opt("すべての職種/工業のみ/登録した組合のみ")), SEL("strike", "争議", opt("認める/認めない"))] },
  "law.wage.minimum": { intro: "最低賃金の水準を決めます。", fields: [SEL("level", "水準", opt("低め/標準/高め"), "標準"), SEL("adj", "見直し", opt("毎年/数年ごと/定めない"), "数年ごと")] },
  "law.education.schools": { intro: "国立学校で教える内容を決めます。", fields: [MUL("subjects", "教科", opt("読み書き算術/宗教/技術/軍事教練/古典"), opt("読み書き算術/宗教").map((x) => x[0])), SEL("where", "設置", opt("主要都市のみ/各地方の中心/全国"))] },
  "law.education.university": { intro: "大学の名と学部を決めます。", fields: [T("name", "大学の名", (c, s) => `${provinceNameOf(c, c.civ.groups[s.capitalGroupId]?.cell) ?? s.name}大学`, { max: 20 }), MUL("depts", "学部", opt("神学/法学/医学/技術/哲学"), opt("神学/法学").map((x) => x[0]))] },
  "law.education.compulsory": { intro: "義務教育の年数と教える言葉を決めます。", fields: [RNG("years", "年数", 2, 10, 6, "年"), SEL("lang", "授業の言語", opt("公用の言語/各地の言語"))] },
  "law.suffrage.census": { intro: "選挙に参加できる条件を決めます。", fields: [SEL("by", "条件", opt("財産/納税額/身分")), RNG("age", "年齢", 18, 35, 25, "歳")] },
  "law.suffrage.universal": { intro: "普通選挙の範囲を決めます。", fields: [RNG("age", "年齢", 18, 25, 20, "歳"), SEL("women", "女性の参政", opt("認める/認めない"))] },
  "law.constitution.written": { intro: "憲法の名と、盛り込む条項を決めます。", fields: [T("name", "憲法の名", (c, s) => `${s.name}憲法`, { max: 24 }), ...Object.entries(CONSTITUTION).map(([k, [ja, o]]) => SEL(k, ja, Object.keys(o).map((x) => [x, x]))), MUL("articles", "条項", opt("君主の権限の制限/基本的人権/議会の権限/司法の独立/地方の権利/改正の手続き"), opt("君主の権限の制限/基本的人権/議会の権限/改正の手続き").map((x) => x[0]))] },
  "law.structure.centralized": { intro: "中央集権化の仕組みを決めます。", fields: [SEL("gov", "地方の長", opt("中央が任命する/軍人を任命する/世襲を残す")), SEL("council", "地方の議会", opt("廃止する/諮問のみ残す"))] },
  "law.structure.devolved": { intro: "自治を認める地域の区切りと、委ねる権限を決めます。", fields: [{ k: "divisions", label: "自治地域", t: "divisions", kind: "devolved", powers: true }] },
  "law.structure.federal": { intro: "連邦を構成する地域の区切りと、中央と構成単位の権限を決めます。", fields: [{ k: "divisions", label: "連邦の構成", t: "divisions", kind: "federal", powers: true }] },
  "law.nationality.civic": { intro: "国籍を得る条件を決めます。", fields: [MUL("req", "要件", opt("国内での出生/居住の年数/言語/忠誠の誓い"), opt("国内での出生/忠誠の誓い").map((x) => x[0])), RNG("years", "居住の年数", 1, 20, 5, "年")] },
  "law.nationality.ethnic": { intro: "血統による国籍の範囲を決めます。", fields: [SEL("line", "血統", opt("父系のみ/両親のどちらか")), SEL("natur", "帰化", opt("認めない/例外のみ認める"))] },
  "law.nationality.plural": { intro: "権利を認める少数の民族と、その保障を決めます。", fields: [{ k: "cultures", label: "権利を認める民族", t: "cultures", min: 0, minority: true }, SEL("rep", "代表", opt("議席を留保する/諮問の場を設ける/設けない"))] },
  "law.language.official": { intro: "国の公用語を決めます。", fields: [{ k: "language", label: "公用語", t: "language" }, SEL("docs", "公文書", opt("公用語のみ/ほかの言語を併記する"))] },
  "law.language.plural": { intro: "公認する言語を選びます。", fields: [{ k: "languages", label: "公認する言語", t: "languages", min: 2 }, SEL("admin", "役所の対応", opt("地域ごとに対応/全国で併用する"))] },
  "law.admin.bureaucracy": { intro: "官僚の登用と官庁を決めます。", fields: [SEL("pick", "登用", opt("縁故/試験/世襲")), MUL("offices", "官庁", opt("財務/軍務/外務/司法/宗務/土木/学務"), opt("財務/軍務/外務/司法").map((x) => x[0]))] },
  "law.admin.districts": { intro: "行政区画の数と区切りを決めます。", fields: [{ k: "divisions", label: "行政区画", t: "divisions", kind: "districts", powers: false }] },
  "law.economy.property": { intro: "財産権の範囲を決めます。", fields: [SEL("scope", "範囲", opt("土地と動産/土地を除く/すべて")), SEL("foreign", "外国人の所有", opt("認める/認めない"))] },
  "law.economy.regulation": { intro: "規制する対象を選びます。", fields: [MUL("items", "対象", opt("物価/度量衡/ギルド/関税/独占"), opt("物価/度量衡/独占").map((x) => x[0]))] },
  "law.economy.state_enterprise": { intro: "国が営む分野を選びます。", fields: [MUL("items", "分野", opt("塩/鉱山/造幣/運輸/武器"), opt("塩/造幣").map((x) => x[0]))] },
  "law.culture.protection": { intro: "保護する文化と、その方法を決めます。", fields: [{ k: "cultures", label: "保護する文化", t: "cultures", min: 1 }, MUL("how", "方法", opt("言語の保存/祭礼/遺跡/芸術家への俸給"), opt("言語の保存/祭礼").map((x) => x[0]))] },
  // ===== 国家決断
  "dec.assembly": { intro: "議会の名と構成を決めます。", fields: [T("name", "議会の名", "国民議会"), SEL("form", "構成", opt("身分ごとの代表/地域の代表/選挙で選ぶ")), RNG("seats", "議席数", 20, 300, 80, "席"), SEL("power", "権限", opt("助言のみ/課税の同意/立法"))] },
  "dec.census": { intro: "何を調べるかを決めます。", fields: [MUL("items", "調べる項目", opt("人口/土地/財産/宗教/言語"), opt("人口/土地/財産").map((x) => x[0])), SEL("scope", "対象", opt("全人口/世帯主のみ"))] },
  "dec.archive": { intro: "公文書館の名と、収める記録を決めます。", fields: [T("name", "名称", nm("archive", "国家公文書館")), SEAT, MUL("items", "収める記録", opt("行政/条約/系譜/法"), opt("行政/条約/法").map((x) => x[0]))] },
  "dec.culture_house": { intro: "文化機関の名と部門を決めます。", fields: [T("name", "名称", nm("culture_house", "国立文化機関")), MUL("depts", "部門", opt("芸術/学問/音楽/建築/言語"), opt("芸術/学問").map((x) => x[0]))] },
  "dec.council": { intro: "宗教会議の議題と、中心となる宗教を決めます。", fields: [SEL("topic", "議題", opt("教義の統一/異端の裁定/聖職者の規律")), { k: "religion", label: "中心となる宗教", t: "religion", existingOnly: true }] },
  "dec.amnesty": { intro: "赦す対象を決めます。", fields: [SEL("who", "対象", opt("政治犯/軽い罪の者/すべて"))] },
  "dec.courts": { intro: "裁きの形を決めます。", fields: [T("name", "名称", nm("courts", "法廷")), SEL("form", "裁きの形", opt("君主の裁き/専門の判事/陪審"))] },
  "dec.granary": { intro: "穀倉の規模を決めます。", fields: [RNG("years", "備蓄", 1, 5, 2, "年分"), SEL("where", "置く場所", opt("要所に集める/各地方に分ける"))] },
  "dec.dikes": { intro: "堤防の範囲を決めます。", fields: [SEL("scope", "範囲", opt("最も大きな川/主要な川すべて/氾濫の多い所のみ"))] },
  "dec.quarantine": { intro: "検疫の期間と場所を決めます。", fields: [RNG("days", "隔離の期間", 10, 60, 40, "日"), SEL("where", "場所", opt("港のみ/港と関所"))] },
  "dec.bank": { intro: "特許を与える相手を決めます。", fields: [T("name", "銀行の名", nm("bank_charter", "国の銀行")), SEL("who", "特許を受ける者", opt("商人の組合/有力な貴族/外国の商会"))] },
  "dec.mint": { intro: "貨幣の素材と単位を決めます。", fields: [SEL("metal", "素材", opt("銀/金/金と銀/銅")), T("unit", "貨幣の単位", (c, s) => `${makeNameJa(rngOf(hashSeed(c.civ.historySeed, "unit", s.id))).slice(0, 3)}`, { max: 10 })] },
  "dec.printing": { intro: "印刷所で刷るものを決めます。", fields: [T("name", "名称", nm("printing_house", "印刷所")), MUL("items", "刷るもの", opt("聖典/法令/暦/教科書/書物"), opt("法令/暦/教科書").map((x) => x[0]))] },
  "dec.calendar": { intro: "暦の名と決まりを決めます。", fields: [T("name", "暦の名", (c, s) => `${s.name}暦`), SEL("kind", "基準", opt("太陽暦/太陰暦/太陰太陽暦")), SEL("start", "年の始まり", opt("春分/冬至/建国の日/国教の祭日"))] },
  "dec.canal": { intro: "運河で結ぶ範囲を決めます。", fields: [T("name", "運河網の名", "国の運河"), SEL("link", "結ぶ場所", opt("首都と港/主要都市と穀倉/国を横断する"))] },
  "dec.library": { intro: "図書館の名と蔵書を決めます。", fields: [T("name", "名称", nm("library", "国立図書館")), MUL("items", "蔵書", opt("聖典/法/歴史/技術/文学"), opt("聖典/法/歴史").map((x) => x[0]))] },
  "dec.hospital": { intro: "施療院の運営を決めます。", fields: [T("name", "名称", nm("hospitals", "公立の施療院")), SEL("run", "運営", opt("国が営む/教団が営む/国と教団で営む")), SEAT] },
  "dec.postal": { intro: "駅伝・郵便の方式を決めます。", fields: [SEL("by", "運び方", opt("馬/飛脚/馬と宿場")), SEL("use", "利用", opt("公用のみ/民間にも開く"))] },
  "dec.standard_measures": { intro: "度量衡の基準を決めます。", fields: [SEL("base", "基準", opt("首都の尺度/最も広まった尺度/新しく定める")), T("unit", "長さの単位", "尺", { max: 8 })] },
  "dec.standing_army": { intro: "常備軍の規模と兵の出所を決めます。", fields: [SEL("size", "規模", opt("小さい/標準/大きい"), "標準"), SEL("from", "兵の出所", opt("志願兵/傭兵/貴族の私兵を組み込む"))] },
  "dec.conscription": { intro: "兵役の条件を決めます。", fields: [RNG("years", "兵役の年数", 1, 6, 3, "年"), RNG("age", "徴兵の年齢", 17, 30, 20, "歳"), SEL("ex", "免除", opt("なし/貴族/聖職者/富裕層"))] },
  "dec.naval_yard": { intro: "海軍工廠の名と造る艦を決めます。", fields: [T("name", "名称", nm("naval_yard", "海軍工廠")), SEL("ship", "主に造る艦", opt("沿岸の護衛艦/外洋の大型艦/輸送船"))] },
  "dec.civil_exam": { intro: "試験の科目と受験資格を決めます。", fields: [MUL("subjects", "科目", opt("古典/法/算術/行政の実務/軍事"), opt("古典/法/算術").map((x) => x[0])), SEL("who", "受験資格", opt("身分を問わない/有産者のみ/貴族のみ"))] },
  "dec.patent": { intro: "特許の保護期間を決めます。", fields: [T("name", "名称", nm("patent_office", "特許局")), RNG("years", "保護期間", 5, 30, 14, "年")] },
  "dec.central_bank": { intro: "中央銀行の名と通貨発行の仕組みを決めます。", fields: [T("name", "名称", nm("central_bank", "中央銀行")), SEL("issue", "通貨の発行", opt("国が独占する/商人と共同で担う"))] },
  "dec.public_health": { intro: "公衆衛生局の所管を決めます。", fields: [T("name", "名称", nm("public_health", "公衆衛生局")), MUL("items", "所管", opt("上下水/検疫/予防接種/墓地"), opt("上下水/検疫").map((x) => x[0]))] },
  "dec.sacred_kingship": { intro: "支配の正統を与える宗教と、君主の称号を決めます。", fields: [{ k: "religion", label: "正統を与える宗教", t: "religion", existingOnly: true }, SEL("title", "君主の称号", opt("神の代理人/神の子孫/神に選ばれた者"))] },
  "dec.legal_code": { intro: "法典の名と、収める法を決めます。", fields: [T("name", "法典の名", (c, s) => `${s.name}法典`), MUL("items", "収める法", opt("民法/刑法/商法/土地法/宗教法"), opt("民法/刑法/商法").map((x) => x[0]))] },
  "dec.social_insurance": { intro: "保障の内容と費用の持ち方を決めます。", fields: [MUL("items", "保障", opt("病気/老齢/失業/労災"), opt("病気/老齢").map((x) => x[0])), SEL("pay", "費用", opt("国庫/雇用主/国と雇用主で折半"))] },
  "dec.broadcaster": { intro: "国営放送の名と言語を決めます。", fields: [T("name", "局の名", nm("broadcaster", "国営放送")), SEL("lang", "放送の言語", opt("公用の言語/複数の言語"))] },
  "dec.border_protest": { intro: "抗議の理由と、求めるものを決めます。", fields: [SEL("why", "理由", opt("国境の侵犯/自国民の扱い/通商の妨げ/これまでの遺恨")), SEL("demand", "求めるもの", opt("謝罪/賠償/軍の撤収/取り決めの見直し"))] },
  "dec.guarantee_neighbor": { intro: "保障の示し方と、守る対象を決めます。", fields: [SEL("form", "示し方", opt("宣言を公にする/使者を送って伝える")), SEL("scope", "守る対象", opt("独立と領土/独立のみ"))] },
  "dec.neutrality": { intro: "中立の形と、交戦国との通商を決めます。", fields: [SEL("form", "中立の形", opt("武装して守る/非武装で通す")), SEL("trade", "交戦国との通商", opt("続ける/制限する/止める"))] },
  // ===== 外交・交渉（相手の国は、カードで選ぶ）
  "talks.marriage": { intro: "婚姻の条件を決めます。", fields: [SEL("dowry", "持参金", opt("なし/金銀/領地の一部")), SEL("heir", "子の継承権", opt("認める/認めない"))] },
  "talks.union": { intro: "連合の形を決めます。", fields: [SEL("form", "形", opt("同君連合/連邦的な連合/統合")), T("name", "連合の名", "連合王国")] },
  "talks.alliance": { intro: "同盟の名と、参戦の義務を決めます。", fields: [T("name", "同盟の名", "攻守同盟"), SEL("duty", "参戦", opt("全面的に助ける/守りに限る"))] },
  "talks.trade": { intro: "条約の中身を決めます。", fields: [SEL("tariff", "関税", opt("たがいに免除/低率/最恵国の扱い")), MUL("goods", "主な品目", opt("穀物/塩/金属/織物/香辛料"), opt("穀物/塩").map((x) => x[0]))] },
  "talks.border": { intro: "国境の引き方を決めます。", fields: [SEL("base", "基準", opt("現状のまま/川や山を境にする/中間線で分ける"))] },
  "talks.defensive": { intro: "防衛同盟の条件を決めます。", fields: [SEL("help", "援軍の規模", opt("小規模/大規模")), RNG("years", "期間", 5, 50, 20, "年")] },
  "talks.nonaggression": { intro: "不可侵の期間を決めます。", fields: [RNG("years", "期間", 5, 50, 20, "年")] },
  "talks.passage": { intro: "軍の通過の条件を決めます。", fields: [SEL("when", "通過", opt("戦時のみ/平時にも")), RNG("years", "期間", 3, 30, 10, "年")] },
  "talks.garrison": { intro: "駐留の条件を決めます。", fields: [SEL("size", "規模", opt("小/中/大"), "中"), SEL("cost", "費用", opt("駐留する側/受け入れる側/折半"))] },
  "talks.tariff": { intro: "関税の水準を決めます。", fields: [SEL("rate", "税率", opt("低/中/高"), "中")] },
  "talks.sphere": { intro: "勢力圏の内容を決めます。", fields: [SEL("kind", "内容", opt("貿易/軍事/貿易と軍事"))] },
  "talks.purchase": { intro: "買い取りたい土地と、提示する額を決めます。", fields: [SEL("what", "対象", opt("国境ぞいの州/辺境の州/港のある州")), SEL("offer", "提示額", opt("相場/相場より高く/破格"))] },
  "talks.succession_pact": { intro: "継承の取り決めを決めます。", fields: [SEL("kind", "取り決め", opt("たがいに継承を認める/こちらの継承権を認めさせる"))] },
};
// ===== 行政命令（期間のあいだ効く）と国家計画（長い事業）: 対象と重点を決める
const ORDER = { "order.education": "読み書き/技術/神学/軍事", "order.agriculture": "穀物/牧畜/果樹/新しい農具", "order.efficiency": "徴税/文書/裁判/人員の整理", "order.culture": "芸術/祭礼/学問/言語", "order.disaster": "飢饉/洪水/疫病/地震",
  "order.industry": "武器/織物/金属/造船", "order.public_works": "道/橋/港/城壁", "order.trade_fair": "市の開催/関税の軽減/商人への融資", "order.literacy": "子ども/成人/兵士/役人", "order.martial_law": "都市/国境/反乱の地方", "order.health": "水/ごみ/病院/墓地" };
for (const [id, s] of Object.entries(ORDER)) FORMS[id] = { intro: "命令の対象と重点を決めます。", fields: [SEL("scope", "対象", opt("全国/都市/農村/辺境")), SEL("focus", "重点", opt(s))] };
const PLAN = { "plan.railway": ["首都と港/炭鉱と工業地帯/国境の要地", "鉄道網"], "plan.bureaucracy": ["中央の官庁/地方の役所/文書の制度", "官僚制度"], "plan.schools": ["主要都市/各地方の中心/農村", "教育機関"], "plan.irrigation": ["最も大きな川/穀倉地帯/乾いた地方", "灌漑・治水網"],
  "plan.roads": ["首都から放射状/港と市場を結ぶ/国境へ向かう", "街道網"], "plan.aqueduct": ["首都/大都市/港町", "上水道網"], "plan.harbor": ["最大の港/複数の港/新しい港", "港湾"], "plan.electrification": ["都市/工業地帯/全国", "電化"],
  "plan.sewerage": ["首都/大都市/全都市", "下水道"], "plan.telecom": ["首都と主要都市/国境へ/全国", "通信網"], "plan.fortress_line": ["最も脅かされる国境/全国境/要地の都市", "国境要塞線"] };
for (const [id, [s, nmj]] of Object.entries(PLAN)) FORMS[id] = { intro: "事業を進める順序と名前を決めます。", fields: [T("name", "事業の名", nmj), SEL("first", "着手の順", opt(s))] };

// 時代の行動は「どこまで徹底するか」を決める。効果の大きさが変わる（laws.js の lawFxOf）
export const ERA_SCALE = Object.freeze({ 緩やかに: 0.5, 標準: 1, 徹底する: 1.5 });
for (const [id] of ERA_ACTIONS) FORMS[`era.${id}`] = { intro: "どこまで徹底するかを決めます。", fields: [SEL("scale", "徹底の度合い", Object.keys(ERA_SCALE).map((x) => [x, x]), "標準")] };
export const formOf = (id) => FORMS[id] ?? null;
export const hasForm = (id) => !!FORMS[id];

// ---- 既定の中身（おまかせ）
const pick = (ctx, st, key, arr, random) => (random ? arr[hashSeed(ctx.civ.historySeed, "aform", st.id, ctx.civ.monthIndex, key) % arr.length] : arr[0]);
export function newReligionDefault(ctx, st) {
  const r = rngOf(hashSeed(ctx.civ.historySeed, "newrel", st.id, ctx.civ.monthIndex)), n = makeNameJa(r);
  return { mode: "new", id: null, name: `${n}教`, kind: RELIGION_KINDS[Math.floor(r() * RELIGION_KINDS.length)], deity: n, core: NEW_RELIGION_CORE[Math.floor(r() * NEW_RELIGION_CORE.length)][0] };
}
function defaultOf(ctx, st, f, random) {
  const D = typeof f.def === "function" ? f.def(ctx, st) : f.def;
  switch (f.t) {
    case "text": return clean(D, f.max);
    case "select": return random ? pick(ctx, st, f.k, f.opts.map((o) => o[0]), true) : D;
    case "multi": return [...D];
    case "range": return random ? clamp(f.min + (hashSeed(ctx.civ.historySeed, "aform", st.id, ctx.civ.monthIndex, f.k) % (f.max - f.min + 1)), f.min, f.max) : D;
    case "religion": { const rs = religionsIn(ctx, st); const cur = st.stateReligion?.id; const dom = rs.find((x) => x.id === cur) ?? rs[0]; return dom ? { mode: "existing", id: dom.id } : f.existingOnly ? { mode: "existing", id: null } : newReligionDefault(ctx, st); }
    case "religions": { const rs = religionsIn(ctx, st).filter((x) => x.share >= 0.03).map((x) => x.id); return rs.length ? rs : religionsIn(ctx, st).slice(0, 1).map((x) => x.id); }
    case "language": return languagesIn(ctx, st)[0]?.id ?? null;
    case "languages": return languagesIn(ctx, st).slice(0, Math.max(2, Math.min(3, languagesIn(ctx, st).length))).map((x) => x.id);
    case "cultures": { const cs = culturesIn(ctx, st); return (f.minority ? cs.slice(1) : cs.slice(0, 1)).map((x) => x.id).slice(0, 3); }
    case "divisions": {
      const cells = cellsOf(ctx, st), k = clamp(Math.round(Math.sqrt(cells.length / 2)), f.kind === "districts" ? 3 : 2, 8), n = Math.min(k, Math.max(1, cells.length)), p = partition(ctx, st, n);
      const label = (UNIT_LABELS[f.kind] ?? [["州"]])[random ? hashSeed(ctx.civ.historySeed, "aform", st.id, "label") % (UNIT_LABELS[f.kind] ?? [["州"]]).length : 0][0];
      return { n: p.names.length, label, names: p.names, assign: p.assign, caps: p.caps, powers: f.powers ? { ...(f.kind === "federal" ? FED_POWERS : DEV_POWERS) } : null };
    }
  }
  return null;
}
/** 行動の既定の中身。random なら選択肢を決定的な乱数で選ぶ（アルゴリズム国家用） */
export function defaultPayload(ctx, st, d, { random = false } = {}) {
  const form = FORMS[d.id]; if (!form) return null; const out = {}; for (const f of form.fields) out[f.k] = defaultOf(ctx, st, f, random); return out;
}

// ---- 検証（画面から来た値を、安全な形に整える。不正があれば error）
const OPTV = (f) => new Set(f.opts.map((o) => o[0]));
export function sanitizePayload(ctx, st, d, raw) {
  const form = FORMS[d.id]; if (!form) return { ok: true, payload: null };
  const R = raw && typeof raw === "object" ? raw : {}, out = {}, dflt = defaultPayload(ctx, st, d), civ = ctx.civ;
  for (const f of form.fields) {
    const v = R[f.k];
    switch (f.t) {
      case "text": { const s = clean(v, f.max); out[f.k] = s || dflt[f.k]; break; }
      case "select": out[f.k] = OPTV(f).has(v) ? v : dflt[f.k]; break;
      case "multi": { const ok = OPTV(f), a = Array.isArray(v) ? [...new Set(v.filter((x) => ok.has(x)))] : dflt[f.k]; if (!a.length) return { ok: false, error: `「${f.label}」を 1 つ以上選んでください` }; out[f.k] = a; break; }
      case "range": { const n = Number(v); out[f.k] = Number.isFinite(n) ? clamp(Math.round(n), f.min, f.max) : dflt[f.k]; break; }
      case "religion": {
        const x = v && typeof v === "object" ? v : dflt[f.k];
        if (x.mode === "new" && !f.existingOnly) { const name = clean(x.name, 16); if (!name) return { ok: false, error: "新しい宗教の名前を入れてください" }; const taken = Object.values(civ.religions).some((r) => r.name === name); if (taken) return { ok: false, error: `「${name}」という宗教はすでにあります。別の名前にしてください` };
          out[f.k] = { mode: "new", id: null, name, kind: RELIGION_KINDS.includes(x.kind) ? x.kind : RELIGION_KINDS[0], deity: clean(x.deity, 14), core: NEW_RELIGION_CORE.some((c) => c[0] === x.core) ? x.core : NEW_RELIGION_CORE[0][0] }; }
        else { if (!x.id || !civ.religions[x.id]) return { ok: false, error: "宗教を選んでください" }; out[f.k] = { mode: "existing", id: x.id }; }
        break;
      }
      case "religions": case "languages": case "cultures": {
        const reg = { religions: civ.religions, languages: civ.languages, cultures: civ.cultures }[f.t], a = Array.isArray(v) ? [...new Set(v.filter((id) => reg[id]))] : dflt[f.k];
        if (a.length < (f.min ?? 0)) return { ok: false, error: `「${f.label}」を ${f.min} つ以上選んでください` }; out[f.k] = a; break;
      }
      case "language": { const id = civ.languages[v] ? v : dflt[f.k]; if (!id) return { ok: false, error: "言語を選んでください" }; out[f.k] = id; break; }
      case "divisions": {
        const cells = cellsOf(ctx, st), ok = new Set(cells.map((c) => c.cell)), base = dflt[f.k], x = v && typeof v === "object" ? v : base;
        const n = clamp(Math.round(Number(x.n) || base.n), 1, Math.max(1, Math.min(12, cells.length))), labels = (UNIT_LABELS[f.kind] ?? [["州"]]).map((l) => l[0]);
        const names = Array.from({ length: n }, (_, i) => clean(x.names?.[i], 20) || base.names[i] || `第${i + 1}`);
        if (new Set(names).size < names.length) return { ok: false, error: "区画の名前が重なっています" };
        const assign = {}; for (const c of cells) { const a = Number(x.assign?.[c.cell]); assign[c.cell] = Number.isInteger(a) && a >= 0 && a < n ? a : Math.min(n - 1, Number(base.assign?.[c.cell]) || 0); }
        const used = new Set(Object.values(assign)); if (cells.length && used.size < n) return { ok: false, error: "州が 1 つも入っていない区画があります。区画の数を減らすか、州を割り当て直してください" };
        let powers = null; if (f.powers) { powers = {}; for (const [pk] of POWERS) powers[pk] = POWER_SIDE[x.powers?.[pk]] ? x.powers[pk] : base.powers[pk]; }
        out[f.k] = { n, label: labels.includes(x.label) ? x.label : labels[0], names, assign, caps: null, powers }; void ok; break;
      }
    }
  }
  return { ok: true, payload: out };
}

// ---- 中身の文章（国の定め・出来事・画面に出す）
const optJa = (f, v) => f.opts.find((o) => o[0] === v)?.[1] ?? v;
export function describePayload(ctx, st, d, p) {
  const form = FORMS[d.id]; if (!form || !p) return []; const civ = ctx.civ, lines = [], join = (a) => a.join("・");
  for (const f of form.fields) {
    const v = p[f.k]; if (v == null) continue;
    switch (f.t) {
      case "text": lines.push(`${f.label}: ${v}`); break;
      case "select": lines.push(`${f.label}: ${optJa(f, v)}`); break;
      case "multi": lines.push(`${f.label}: ${join(v.map((x) => optJa(f, x)))}`); break;
      case "range": lines.push(`${f.label}: ${v}${f.unit}`); break;
      case "religion": lines.push(`${f.label}: ${v.mode === "new" ? `${v.name}（新しく興す・${v.kind}${v.deity ? `・${v.deity}` : ""}）` : civ.religions[v.id]?.name ?? "—"}`); break;
      case "religions": lines.push(`${f.label}: ${join(v.map((id) => civ.religions[id]?.name ?? id))}`); break;
      case "language": lines.push(`${f.label}: ${civ.languages[v]?.name ?? "—"}`); break;
      case "languages": lines.push(`${f.label}: ${join(v.map((id) => civ.languages[id]?.name ?? id))}`); break;
      case "cultures": lines.push(`${f.label}: ${v.length ? join(v.map((id) => civ.cultures[id]?.name ?? id)) : "なし"}`); break;
      case "divisions": {
        lines.push(`${f.label}: ${v.n}${v.label}（${join(v.names)}）`);
        if (v.powers) for (const s of ["center", "shared", "unit"]) { const ks = POWERS.filter(([k]) => v.powers[k] === s).map(([, ja]) => ja); if (ks.length) lines.push(`${POWER_SIDE[s]}の権限: ${join(ks)}`); }
        break;
      }
    }
  }
  return lines;
}

// ---- 成就のときに、中身を国の状態へ書き込む
function resolveReligion(ctx, st, v) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (v.mode !== "new") return v.id;
  const id = ids.next("religion"), cap = civ.groups[st.capitalGroupId];
  civ.religions[id] = { id, name: v.name, kind: v.kind, parent: null, bornAt: mi, deity: v.deity || null, core: v.core, founderStateId: st.id, custom: true, holyCell: cap?.cell ?? null };
  if (cap?.cohorts?.length) { const d = dominant(cap); addCohort(cap, { cultureId: d.cultureId, languageId: d.languageId, religionId: id, speciesId: d.speciesId }, 0.06); } // 首都で最初の信徒が生まれる
  return id;
}
function applyDivisions(ctx, st, d, v) {
  const mi = ctx.civ.monthIndex, cells = cellsOf(ctx, st), units = v.names.map((name, i) => ({ id: `u${i + 1}`, name, cells: cells.filter((c) => v.assign[c.cell] === i).map((c) => c.cell) }));
  for (const u of units) u.capCell = u.cells[0] ?? null; // 区画で最も人口の多い州を中心とする
  const rec = { label: v.label, units, powers: v.powers, since: mi };
  if (d.id === "law.admin.districts") st.districts = rec; else st.divisions = { kind: d.id === "law.structure.federal" ? "federal" : "devolved", ...rec };
}
/** 中身を国へ書き込み、国の定め（st.actDetail）に残す。戻り値は、出来事に添える中身の文章 */
export function applyDetail(ctx, st, d, payload) {
  if (!payload) return [];
  const mi = ctx.civ.monthIndex, p = { ...payload };
  switch (d.id) {
    case "law.religion.state": { const id = resolveReligion(ctx, st, p.religion); p.religion = { mode: "existing", id }; st.stateReligion = { id, since: mi, clergy: p.clergy, others: p.others }; break; }
    case "law.religion.none": if (st.stateReligion) { st.formerStateReligion = { ...st.stateReligion, until: mi }; st.stateReligion = null; } break;
    case "law.religion.tolerant": st.recognizedReligions = [...p.religions]; break;
    case "law.language.official": st.officialLanguages = [p.language]; break;
    case "law.language.plural": st.officialLanguages = [...p.languages]; break;
    case "law.nationality.plural": case "law.culture.protection": st.protectedCultures = [...new Set([...(st.protectedCultures ?? []), ...p.cultures])]; break;
    case d.id.startsWith("era.") && d.id: (st.instScale ??= {})[d.id.slice(4)] = ERA_SCALE[p.scale] ?? 1; break;
    case "law.constitution.written": st.constitution = { name: p.name, articles: [...p.articles], clauses: Object.fromEntries(Object.keys(CONSTITUTION).map((k) => [k, p[k]])), fx: constitutionFx(p), since: mi }; break;
    case "law.structure.centralized": if (st.divisions) { st.formerDivisions = st.divisions; st.divisions = null; } break;
    case "law.structure.federal": case "law.structure.devolved": case "law.admin.districts": applyDivisions(ctx, st, d, p.divisions); break;
    case "dec.sacred_kingship": st.sacredKingship = { religionId: p.religion.id, title: p.title, since: mi }; break;
    case "dec.assembly": st.assemblyForm = { name: p.name, form: p.form, seats: p.seats, power: p.power, since: mi }; break;
  }
  const lines = describePayload(ctx, st, d, payload.religion && p.religion?.mode === "existing" && d.id === "law.religion.state" ? { ...payload, religion: p.religion } : payload);
  const keep = { ...p }; for (const k in keep) if (keep[k]?.assign) keep[k] = { ...keep[k], assign: undefined, caps: undefined }; // 区画の割り当ては st.divisions に残る
  (st.actDetail ??= {})[d.id] = { at: mi, lines, payload: JSON.parse(JSON.stringify(keep)) };
  return lines;
}
