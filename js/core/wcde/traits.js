// v7.5.1: 人物の特性。基本の特性 50 種（気質・欲・社交・信仰・軍事・政治・身体）と、経歴で得る特性（1 人 1 つ）。
//   ・基本の特性は、生まれつき・育ちの性格。為政者は 1〜3 つ（打ち消しあう組み合わせは付かない）。
//   ・経歴の特性は、実際に起きたこと（戦争の勝利・政変・亡命・疫病・出身の職）から 1 つだけ付く。あとからは増えない。
//   ・効果は小さく、年に 1 度（国ごとに月をずらして）国の数値に反映する（stepTraits）。国家 AI の性格（ai-character.js）も、為政者の特性を読む。
//   効果の語: stab 安定度（年あたり）／tax 税収（国庫への年あたり、国の規模に対する割合）／dipl 諸国との関係の流れ／army 軍の増減（%）／aggr 戦争への傾き（−1〜+1）／fac 勢力の支持の流れ
import { hashSeed } from "../civ/civ-state.js";
import { makeEvent } from "../civ/events.js";

const T = (id, ja, grp, fx = {}, opp = [], desc = "") => ({ id, ja, grp, fx, opp, desc });
export const TRAIT_GROUPS = Object.freeze({ mind: "知性", temper: "気性", desire: "欲", social: "社交", faith: "信仰", war: "軍事", rule: "政治", body: "身体" });
export const BASE_TRAITS = Object.freeze([
  // 知性
  T("wise", "賢明", "mind", { stab: 0.012 }, ["foolish"], "判断を誤りにくい"), T("foolish", "浅慮", "mind", { stab: -0.012 }, ["wise"], "目先の利に流される"),
  T("scholarly", "学者肌", "mind", { tax: 0.004, fac: { bureaucrats: 0.004 } }, [], "書物と制度に通じる"), T("cunning", "狡猾", "mind", { dipl: 0.5, stab: -0.004 }, ["honest"], "駆け引きに長ける"),
  T("visionary", "先見の明", "mind", { tax: 0.006, stab: 0.006 }, [], "遠い先を見て手を打つ"), T("dogmatic", "教条的", "mind", { stab: -0.004, fac: { clergy: 0.006 } }, ["pragmatic"], "決まりごとを曲げない"),
  T("pragmatic", "現実主義", "mind", { tax: 0.004, dipl: 0.2 }, ["dogmatic"], "理想より成り行きを見る"), T("paranoid", "疑い深い", "mind", { stab: 0.004, dipl: -0.5, fac: { nobility: -0.006 } }, ["trusting"], "身辺を疑い、粛清に走る"),
  // 気性
  T("valiant", "勇猛", "temper", { army: 0.6, aggr: 0.25 }, ["cowardly", "pacifist"], "先頭に立って戦う"), T("cowardly", "臆病", "temper", { army: -0.4, aggr: -0.3, stab: -0.004 }, ["valiant"], "危うきを避ける"),
  T("wrathful", "短気", "temper", { dipl: -0.6, aggr: 0.25 }, ["calm", "patient"], "怒りで決める"), T("calm", "冷静", "temper", { stab: 0.01, aggr: -0.1 }, ["wrathful"], "動じない"),
  T("patient", "忍耐強い", "temper", { stab: 0.006, tax: 0.003 }, ["wrathful"], "時を待てる"), T("cruel", "残忍", "temper", { stab: 0.004, fac: { commoners: -0.01 }, aggr: 0.15 }, ["merciful"], "恐れで治める"),
  T("merciful", "慈悲深い", "temper", { fac: { commoners: 0.008, clergy: 0.004 }, aggr: -0.1 }, ["cruel", "vengeful"], "許すことを選ぶ"), T("just", "公正", "temper", { stab: 0.008, fac: { commoners: 0.004 } }, ["corrupt"], "裁きが公平"),
  T("vengeful", "執念深い", "temper", { aggr: 0.3, dipl: -0.3 }, ["merciful"], "恨みを忘れない"), T("honest", "実直", "temper", { dipl: 0.3, stab: 0.004 }, ["cunning", "deceitful"], "嘘をつかない"),
  // 欲
  T("ambitious", "野心家", "desire", { aggr: 0.3, army: 0.3, stab: -0.004 }, ["humble"], "より大きな座を求める"), T("greedy", "強欲", "desire", { tax: 0.01, fac: { merchants: -0.006, commoners: -0.004 } }, ["generous"], "財を集める"),
  T("frugal", "倹約", "desire", { tax: 0.008 }, ["lavish"], "無駄を嫌う"), T("lavish", "浪費家", "desire", { tax: -0.01, fac: { nobility: 0.006, artisans: 0.004 } }, ["frugal"], "宴と造営に金を使う"),
  T("humble", "謙虚", "desire", { dipl: 0.3, aggr: -0.15 }, ["ambitious", "proud"], "分をわきまえる"), T("proud", "傲慢", "desire", { dipl: -0.5, aggr: 0.15 }, ["humble"], "他国を見下す"),
  T("generous", "気前がよい", "desire", { tax: -0.005, fac: { nobility: 0.005, commoners: 0.005 } }, ["greedy"], "惜しみなく与える"), T("corrupt", "汚職を許す", "desire", { tax: -0.006, stab: -0.008 }, ["just"], "身内の不正に甘い"),
  // 社交
  T("diplomat", "外交家", "social", { dipl: 0.9 }, ["shy"], "使節の扱いに長ける"), T("charming", "魅力的", "social", { stab: 0.006, dipl: 0.3 }, [], "人を惹きつける"),
  T("popular", "人望", "social", { stab: 0.01, fac: { commoners: 0.006 } }, [], "民に慕われる"), T("shy", "内気", "social", { dipl: -0.4, stab: -0.002 }, ["diplomat", "gregarious"], "人前を避ける"),
  T("gregarious", "社交的", "social", { dipl: 0.4 }, ["shy"], "宴席を好む"), T("deceitful", "欺瞞", "social", { dipl: -0.3, aggr: 0.1 }, ["honest"], "約束を軽んじる"),
  T("trusting", "信じやすい", "social", { dipl: 0.2, stab: -0.004 }, ["paranoid"], "人を疑わない"), T("loyal", "義理堅い", "social", { dipl: 0.4, fac: { military: 0.004 } }, ["treacherous"], "盟約を守る"),
  T("treacherous", "裏切り者", "social", { dipl: -0.8, aggr: 0.15 }, ["loyal"], "盟友を売る"),
  // 信仰
  T("devout", "敬虔", "faith", { fac: { clergy: 0.01 }, stab: 0.004 }, ["skeptical"], "神々を重んじる"), T("zealous", "狂信", "faith", { fac: { clergy: 0.012, merchants: -0.006 }, aggr: 0.2, dipl: -0.4 }, ["tolerant", "skeptical"], "異教を許さない"),
  T("skeptical", "懐疑", "faith", { fac: { clergy: -0.008 }, tax: 0.003 }, ["devout", "zealous"], "教えを疑う"), T("tolerant", "寛容", "faith", { stab: 0.006, dipl: 0.3 }, ["zealous"], "異なる信仰を認める"),
  // 軍事
  T("strategist", "戦略家", "war", { army: 0.5, aggr: 0.1 }, [], "大局で軍を動かす"), T("martial", "武断", "war", { army: 0.8, fac: { military: 0.008, commoners: -0.003 }, aggr: 0.2 }, ["pacifist"], "何事も力で決める"),
  T("pacifist", "平和主義", "war", { army: -0.5, aggr: -0.4, tax: 0.004 }, ["martial", "valiant"], "戦を避ける"), T("drillmaster", "練兵", "war", { army: 0.5, fac: { military: 0.006 } }, [], "兵の鍛錬に熱心"),
  // 政治
  T("reformer", "改革派", "rule", { tax: 0.006, stab: -0.004, fac: { bureaucrats: 0.006, nobility: -0.006 } }, ["traditionalist"], "古い仕組みを改める"), T("traditionalist", "保守", "rule", { stab: 0.006, fac: { nobility: 0.006 } }, ["reformer"], "慣習を守る"),
  T("absolutist", "専制志向", "rule", { stab: 0.004, fac: { nobility: -0.008, military: 0.004 } }, [], "権力を一手に握る"), T("administrator", "能吏", "rule", { tax: 0.01, fac: { bureaucrats: 0.006 } }, [], "実務に強い"),
  T("mercantile", "商才", "rule", { tax: 0.012, fac: { merchants: 0.008 } }, [], "交易で富を築く"), T("builder", "造営好き", "rule", { tax: -0.004, stab: 0.004, fac: { artisans: 0.008 } }, [], "城や道を築く"),
  T("patron", "文芸の庇護者", "rule", { tax: -0.003, fac: { artisans: 0.006, clergy: 0.003 } }, [], "学者や芸人を養う"),
  // 身体
  T("sickly", "病弱", "body", { stab: -0.004 }, ["robust"], "病に倒れやすい"), T("robust", "頑健", "body", { stab: 0.004 }, ["sickly"], "病に強い"),
]);
/** 経歴の特性（1 人 1 つ）。起きたこと・出身から付く */
export const CAREER_TRAITS = Object.freeze({
  war_hero: { ja: "戦争の英雄", fx: { army: 0.8, stab: 0.008, aggr: 0.1 }, why: "長い戦争に勝ち、凱旋した" },
  usurper: { ja: "簒奪者", fx: { stab: -0.006, army: 0.4, fac: { military: 0.008 } }, why: "政変で権力を奪った" },
  exile_return: { ja: "亡命帰還", fx: { dipl: 0.4, stab: 0.004 }, why: "国外で過ごしたのち帰国した" },
  plague_survivor: { ja: "疫病の生き残り", fx: { stab: 0.006, fac: { commoners: 0.004 } }, why: "大疫病を生き延びた" },
  reform_banner: { ja: "改革の旗手", fx: { tax: 0.008, fac: { bureaucrats: 0.006 } }, why: "改革の時代に立った" },
  general_king: { ja: "将軍上がり", fx: { army: 0.7, fac: { military: 0.008 } }, why: "軍人から身を起こした" },
  priest_king: { ja: "聖職の出", fx: { fac: { clergy: 0.01 }, aggr: -0.05 }, why: "聖職者・神官の出身" },
  merchant_prince: { ja: "商人の出", fx: { tax: 0.01, fac: { merchants: 0.008 } }, why: "商人の出身" },
  scribe_rise: { ja: "書記官上がり", fx: { tax: 0.006, fac: { bureaucrats: 0.008 } }, why: "書記・官吏から身を起こした" },
  orator: { ja: "弁論の人", fx: { stab: 0.006, dipl: 0.3 }, why: "弁舌で人を動かしてきた" },
  elder_chosen: { ja: "長老の推挙", fx: { stab: 0.008, fac: { nobility: 0.004 } }, why: "長老たちに推された" },
  heir_apparent: { ja: "長い世継ぎ", fx: { stab: 0.006, tax: 0.003 }, why: "世継ぎとして長く備えた" },
  younger_son: { ja: "継ぐはずのなかった者", fx: { aggr: 0.1, stab: -0.003 }, why: "兄の死などで思いがけず座に就いた" },
  revolutionary: { ja: "革命家", fx: { fac: { commoners: 0.01, nobility: -0.01 }, aggr: 0.1 }, why: "革命の中から現れた" },
  party_leader: { ja: "党人", fx: { fac: { commoners: 0.006 }, stab: -0.002 }, why: "政党を率いてきた" },
  prisoner: { ja: "虜囚の過去", fx: { dipl: 0.2, aggr: 0.1 }, why: "捕虜・囚われの身を経験した" },
});
export const TRAIT_BY_ID = Object.freeze(Object.fromEntries(BASE_TRAITS.map((t) => [t.id, t])));
export const TRAIT_JA = Object.freeze({ ...Object.fromEntries(BASE_TRAITS.map((t) => [t.id, t.ja])), ...Object.fromEntries(Object.entries(CAREER_TRAITS).map(([k, v]) => [k, v.ja])) });
/** founding.js の LEADER_TRAITS（id → 日本語）と同じ形 */
export const LEADER_TRAIT_JA = Object.freeze(Object.fromEntries(BASE_TRAITS.map((t) => [t.id, t.ja])));
export const traitJa = (k) => TRAIT_JA[k] ?? k;
export const traitDesc = (k) => TRAIT_BY_ID[k]?.desc ?? CAREER_TRAITS[k]?.why ?? "";

const U = (seed, ...p) => (hashSeed(seed, "trait", ...p) % 1000003) / 1000003;
/** 打ち消しあわない基本の特性を n 個選ぶ（決定的）。have: すでに持つもの */
export function pickTraits(seed, key, n, have = []) {
  const out = [...have]; let guard = 0;
  while (out.length < n && guard++ < 60) { const t = BASE_TRAITS[Math.floor(U(seed, key, guard) * BASE_TRAITS.length)]; if (out.includes(t.id)) continue; if (out.some((o) => TRAIT_BY_ID[o]?.opp.includes(t.id) || t.opp.includes(o))) continue; out.push(t.id); }
  return out;
}
export function conflicts(keys) { for (const a of keys) for (const b of keys) if (a !== b && TRAIT_BY_ID[a]?.opp.includes(b)) return [a, b]; return null; }
/** 出身（建国・継承の origin の文字列）から付く経歴の特性 */
export function careerFromOrigin(origin) {
  const o = String(origin ?? ""); if (/将軍|軍/.test(o)) return "general_king"; if (/聖職|神官/.test(o)) return "priest_king"; if (/商人/.test(o)) return "merchant_prince"; if (/書記/.test(o)) return "scribe_rise"; if (/弁論/.test(o)) return "orator"; if (/長老|推挙/.test(o)) return "elder_chosen"; if (/嫡出|継承者/.test(o)) return "heir_apparent"; if (/弟|庶子|甥/.test(o)) return "younger_son"; return null;
}
/** 出身が分からない為政者の経歴: 勢力の支持から、ありそうなものを選ぶ */
function careerFromFactions(st, seed) {
  const F = st.politics?.factions ?? {}, w = [["general_king", F.military?.support ?? 0.4], ["scribe_rise", F.bureaucrats?.support ?? 0.4], ["merchant_prince", F.merchants?.support ?? 0.3], ["priest_king", F.clergy?.support ?? 0.3], ["elder_chosen", F.nobility?.support ?? 0.3], ["orator", F.commoners?.support ?? 0.3]];
  const tot = w.reduce((a, x) => a + x[1], 0); let x = ((hashSeed(seed, "cr2") % 1000) / 1000) * tot; for (const [k, v] of w) { x -= v; if (x <= 0) return k; } return w[0][0];
}
/** 特性の効果を合算する（基本＋経歴）。結果: { stab, tax, dipl, army, aggr, fac: {勢力: 値} } */
export function fxOf(traits = [], career = null) {
  const out = { stab: 0, tax: 0, dipl: 0, army: 0, aggr: 0, fac: {} };
  for (const k of [...traits, career]) { const f = TRAIT_BY_ID[k]?.fx ?? CAREER_TRAITS[k]?.fx; if (!f) continue; for (const x of ["stab", "tax", "dipl", "army", "aggr"]) out[x] += f[x] ?? 0; for (const [fk, v] of Object.entries(f.fac ?? {})) out.fac[fk] = (out.fac[fk] ?? 0) + v; }
  out.aggr = Math.max(-1, Math.min(1, out.aggr)); return out;
}
export const leaderFx = (st) => fxOf(st?.leader?.traits ?? [], st?.leader?.career ?? null);

/** 経歴の特性を与える（まだ持っていなければ）。為政者と、その人物の記録の両方に付く */
export function grantCareer(ctx, st, key, why = null) {
  const L = st?.leader; if (!L || L.career || !CAREER_TRAITS[key]) return false; L.career = key;
  const f = st.leaderFigureId ? ctx.civ.figures?.[st.leaderFigureId] : null; if (f) { f.career = key; f.history.push({ at: ctx.civ.monthIndex, kind: "career_trait", note: why ?? CAREER_TRAITS[key].why }); }
  return true;
}
/** 月次: 為政者に特性がなければ付ける（決定的）。年に 1 度（国ごとに月をずらして）、特性の効果を国の数値に反映する */
export function stepTraits(ctx) {
  const { civ } = ctx, mi = civ.monthIndex;
  for (const id in civ.states) {
    const st = civ.states[id]; if (!st.alive || !st.leader) continue; const L = st.leader;
    if (!L.traits) { const seed = hashSeed(civ.historySeed, "ltr", st.id, L.name ?? "", L.bornAt ?? 0); L.traits = pickTraits(seed, "b", 1 + (hashSeed(seed, "n") % 3)); if (!L.career && L.origin) { const c = careerFromOrigin(L.origin); if (c) L.career = c; } if (!L.career && !L.origin && (hashSeed(seed, "cr") % 100) < 40) L.career = careerFromFactions(st, seed); }
    const fl = st.flags; if (fl && !L.career) { // 起きたことから付く経歴（1 人 1 つ）
      if (fl.coupAt != null && fl.coupSeen !== fl.coupAt) { fl.coupSeen = fl.coupAt; grantCareer(ctx, st, "usurper"); }
      else if (fl.revolAt != null && fl.revolSeen !== fl.revolAt) { fl.revolSeen = fl.revolAt; grantCareer(ctx, st, "revolutionary"); }
      else if (fl.wonWarAt != null && fl.wonWarSeen !== fl.wonWarAt) { fl.wonWarSeen = fl.wonWarAt; if (fl.wonWarLong) grantCareer(ctx, st, "war_hero"); }
      else if (fl.plagueAt != null && fl.plagueSeen2 !== fl.plagueAt) { fl.plagueSeen2 = fl.plagueAt; if ((L.bornAt ?? mi) < fl.plagueAt) grantCareer(ctx, st, "plague_survivor"); }
      else if (fl.new_constitution != null && fl.constSeen !== fl.new_constitution) { fl.constSeen = fl.new_constitution; grantCareer(ctx, st, "reform_banner"); }
    }
    const f = st.leaderFigureId ? civ.figures?.[st.leaderFigureId] : null; if (f && (f.traits !== L.traits || f.career !== (L.career ?? null))) { f.traits = L.traits; f.career = L.career ?? null; } // 人物の記録に同じものを持たせる
    if ((hashSeed(id, "trY") % 12) !== mi % 12) continue;
    const fx = fxOf(L.traits, L.career), S = 20 + (st.pop ?? 0) * 0.0003;
    st.stability = Math.max(0, Math.min(1, st.stability + fx.stab)); st.treasury += S * fx.tax * 12; if (fx.army) st.army = Math.max(0, st.army * (1 + fx.army / 100));
    if (fx.dipl) for (const oid of Object.keys(st.relations ?? {})) { const o = civ.states[oid]; if (o?.alive) st.relations[oid] = Math.max(-100, Math.min(100, st.relations[oid] + fx.dipl)); }
    const F = st.politics?.factions; if (F) for (const [k, v] of Object.entries(fx.fac)) if (F[k]) F[k].support = Math.max(0, Math.min(1, F[k].support + v));
  }
}
void makeEvent;
