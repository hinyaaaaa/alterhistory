// v6.2.0: 史実らしい命名。国号（語根＋政体の称号）・君主名（〇〇1世）・王朝（第n王朝）・戦争名・戦場名（地形つき）。
//   乱数は呼び出し側から決定的に作る（ctx.rng を消費しない）。名前の「語根」は言語の音から作り（language.js）、ここでは形を整える。
import { hashSeed, rngOf } from "../../civ/civ-state.js";

const KN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
/** 1〜99 の漢数字 */
export const kanjiNum = (n) => (n < 10 ? KN[n] : n < 20 ? "十" + KN[n % 10] : n < 100 ? KN[Math.floor(n / 10)] + "十" + KN[n % 10] : String(n));

// ---- 国号 ----
// v6.7.0: 史実の国号のように。〇〇王国・〇〇帝国・〇〇共和国・〇〇連邦・〇〇公国・〇〇朝・〇〇汗国・〇〇教国など。「市国」「部族」は使わない。
//   同じ語根・同じ政体からは、いつも同じ称号になる（語根から決まる。改称しても揺れない）。
const FORMS = ["連邦共和国", "神聖王国", "連合王国", "部族連合", "共和国", "教団国", "神聖国", "首長国", "連邦", "連合", "同盟", "連盟", "帝国", "王国", "公国", "侯国", "汗国", "教国", "部族", "市国", "朝", "国"]; // 長いものから（古い保存の称号も剥がせるように残す）
const byBase = (base, arr) => arr[hashSeed(String(base), "form") % arr.length];
/** 時代の区切り（v6.11.0）。年 0 は紀元前 3100 年ごろ（エジプト第一王朝の頃）。初期の国は王国・首長国・同盟で、共和国・連邦・汗国は、それが史実で現れる時代から */
export const NAME_ERA = Object.freeze({ republicFrom: 2300, federationFrom: 4300, khanateFrom: 2900, leagueFrom: 1500 });
/** 政体（と成立の経路）に合う称号。base は国号の語根（称号を選ぶ手がかり）。year は世界の年（省略すると現代の称号。古い時代は下の置き換えが入る） */
export function stateForm(polity, via = null, base = "", year = null, { sfx = "", dep = null, small = false } = {}) {
  const f = rawForm(polity, via, base, sfx, dep, small);
  if (year == null) return f;
  if (year < NAME_ERA.leagueFrom && /連邦|連合|同盟|連盟|共和国|教団国|汗国/.test(f)) return polity === "republic" || polity === "federation" || via === "defense_league" ? "同盟" : byBase(base, ["王国", "首長国"]); // 紀元前 1600 年より前: 都市の同盟か、王国・首長国
  if (year < NAME_ERA.republicFrom && f === "共和国") return "同盟";
  if (year < NAME_ERA.federationFrom && (f === "連邦" || f === "連邦共和国" || f === "連合王国")) return f === "連合王国" ? "王国" : "同盟";
  if (year < NAME_ERA.khanateFrom && f === "汗国") return "部族連合";
  return f;
}
/** 称号（v6.15.0）。公国・侯国は、宗主に従属する国か、独立した小さな君主国のときだけ。称号のない国もある（"" を返す。言語固有の語尾 sfx があるときだけ） */
function rawForm(polity, via, base, sfx = "", dep = null, small = false) {
  if (dep === "vassal" && (polity === "kingdom" || polity === "chiefdom" || polity === "empire")) return byBase(base, ["公国", "公国", "王国"]);
  const none = sfx ? hashSeed(String(base), "notitle") % 100 < 38 : false;
  switch (polity) {
    case "kingdom": return none ? "" : small && hashSeed(String(base), "duchy") % 3 === 0 ? "公国" : byBase(base, ["王国", "王国", "王国", "朝", "国"]);
    case "empire": return none ? "" : byBase(base, ["帝国", "帝国", "帝国", "朝"]);
    case "republic": return none ? "" : byBase(base, ["共和国", "共和国", "国"]);
    case "federation": return "連邦";
    case "theocracy": return via === "religious_polity" ? "教国" : byBase(base, ["神聖王国", "教国", "国"]);
    case "chiefdom": return none ? "" : byBase(base, ["首長国", "国", "王国"]);
    default: return via === "nomad_confederation" ? "汗国" : via === "defense_league" ? "連盟" : none ? "" : byBase(base, ["部族連合", "国", "連合"]);
  }
}
/** 国号から称号を除いた語根（建国時に st.nameBase に残す。古いデータは称号を剥がして求める） */
export function baseOfState(st) {
  if (st.nameBase) return st.nameBase;
  const n = String(st.name ?? ""); for (const f of FORMS) if (n.length > f.length && n.endsWith(f)) return n.slice(0, -f.length);
  return n;
}
const OWN_TITLES = { empire: ["帝国", "朝"], kingdom: ["王国", "朝", "国", "公国", "神聖王国", "連合王国"], republic: ["共和国", "国", "連邦共和国"], federation: ["連邦", "連邦共和国"], theocracy: ["神聖王国", "教国", "国", "神聖国"], chiefdom: ["首長国", "国", "王国"], tribal: ["部族連合", "国", "連合", "同盟", "連盟"] };
export const composeStateName = (base0, polity, via, year = null, sfx = "", opt = {}) => {
  const base = bareBase(base0), given = String(base0 ?? "").slice(base.length); if (given && (OWN_TITLES[polity] ?? []).includes(given)) return base0; // v7.5 A: 利用者が付けた称号が、いまの政体に合うなら、そのまま残す（大日本帝国 → 帝国のまま）
  const f = stateForm(polity, via, base, year, { sfx, ...opt }); return f === "" ? base + sfx : base + f;
}; // v7.5 A: 語根がすでに称号で終わっていても（「大日本帝国」）、称号を二重にしない
/** 政体が変わったときの国号の改称。変わらなければ null */
export function retitle(st, polity, year = null) {
  if (st.nameFamily && st.nameFamily !== "monarchy" && st.nameFamily !== "republic") return null; // v7.12: 災厄後のカタログの国名のうち、政体の称号でないもの（連合・同盟・戦線・評議会・企業系・号なしなど）は、政体が変わっても改称しない
  if (!st.nameBase && !FORMS.some((f) => String(st.name).endsWith(f))) return null; // 創造主が付けた名前など、称号のない名前は改めない
  const base = bareBase(baseOfState(st)); if (!st.nameBase && [...base].length < 2) return null; // v7.5 A: 「中国」のように語根が 1 文字になる名前は、自動で改称しない
  const next = composeStateName(base, polity, st.via, year, st.nameSfx ?? "", { dep: st.dependency?.kind ?? null, small: (st.pop ?? 0) > 0 && st.pop < 20000 });
  return next !== st.name ? (year == null ? { base, name: next } : { base, name: next, year }) : null;
}

// ---- 君主名（v6.15.0）----
//   本名（生まれたときの名）と即位名を分ける。文化（言語）ごとに名乗りの型が決まる:
//     own    : 本名のまま即位する（欧州の多数派）。同じ名の君主が続いたときだけ世数が付く
//     throne : 即位名に改名する（最高司祭・英国王のジョージ 6 世の型）。フィリップがアルベルト 1 世、ジョンがアルベルト 2 世として立つ
//     titled : 本名に称号・通称を添える（〇〇・ヴァーラ。インドなどの型）。世数は付けない
//   王朝が替わったとき、世数を数え直すか続けるかも文化で決まる。
const REGNAL = new Set(["chiefdom", "kingdom", "empire", "theocracy"]);
const stripOrd = (n) => String(n).replace(/[0-9０-９]+世$/, "");
export const baseOfLeader = (n) => { const t = stripOrd(n).split("　")[0]; return t.includes("・") ? t.split("・")[0].split(" ").pop() : t.split(" ").pop(); }; // v7.6: 「名・姓」型（名が先頭）と「姓 名」型（名が最後）の両方。「名＝名」は 1 つの名として扱う // v7.3.0: 君主の呼び名は、名字を除いた名前（「ノテイ ガガトナ」→「ガガトナ」→「ガガトナ2世」）
export const regnalTypeOf = (st) => { const k = hashSeed(String(st.nameLang ?? st.id), "regnal") % 100; return k < 55 ? "own" : k < 82 ? "throne" : "titled"; };
export const restartsOnDynasty = (st) => hashSeed(String(st.nameLang ?? st.id), "dynrestart") % 100 < 35;
/** 君主の名乗り。fresh は本名。gen は新しい名を作る関数（即位名・通称の素材。無ければ本名から）。返り値: { name（呼び名）, birth（本名）, type } */
export function regnalOf(st, fresh, rnd, gen = null) {
  const birth = st.names2 ? stripOrd(fresh) : baseOfLeader(fresh); if (!REGNAL.has(st.polity)) return { name: birth, birth, type: "none" };
  const type = regnalTypeOf(st), reg = (st.regnal ??= {});
  if (type === "titled") { const pool = (st.epithets ??= []); if (!pool.length && gen) for (let i = 0; i < 3; i++) { const e = gen(); if (e && !pool.includes(e)) pool.push(e); } const e = pool.length ? pool[Math.floor(rnd() * pool.length)] : ""; return { name: e && e !== birth ? `${birth}・${e}` : birth, birth, type }; }
  if (type === "throne") {
    const pool = (st.throneNames ??= []); if (pool.length < 4 && gen) for (let i = 0; i < 4 && pool.length < 4; i++) { const e = gen(); if (e && !pool.includes(e)) pool.push(e); } if (!pool.length) pool.push(birth);
    const used = Object.keys(reg), pick = used.length && rnd() < 0.6 ? used[Math.floor(rnd() * used.length)] : pool[Math.floor(rnd() * pool.length)];
    reg[pick] = (reg[pick] ?? 0) + 1; return { name: `${pick}${reg[pick]}世`, birth, type };
  }
  reg[birth] = (reg[birth] ?? 0) + 1; return { name: reg[birth] > 1 ? `${birth}${reg[birth]}世` : birth, birth, type };
}
/** 即位名・通称の素材を作る関数（その国の首都の言語から。決定的） */
export const epithetGen = (ctx, st, cap) => { const f = ctx.nameGen?.epithet ?? ctx.nameGen?.person; if (!f || !cap) return null; const r = rngOf(hashSeed(ctx.civ.historySeed, "regnalpool", st.id, ctx.civ.monthIndex)); return () => f(ctx.civ, cap, r); }; // v7.12: 通称は、姓のない 1 語（nameGen.epithet）。person は姓と名になった
/** 互換: 呼び名だけを返す */
export const leaderName = (st, fresh, rnd, gen = null) => regnalOf(st, fresh, rnd, gen).name;
export const leaderRng = (civ, st, ...p) => rngOf(hashSeed(civ.historySeed, "leader", st.id, civ.monthIndex, ...p));

// ---- 王朝・家名 ----
/** 王政は「〇〇家」、部族は「〇〇氏」、共和制は「第n代」、独裁・軍政・一党制は「〇〇政権」。family は家名（言語から作る）。n は国ごとの通し番号（1 から） */
const DICTATOR = /junta|military|totalit|party|fascis|authoritarian/;
export function dynastyName(polity, n, founder = "", family = "", regime = "") {
  const fam = family || stripOrd(baseOfLeader(founder));
  if (polity === "tribal") return `${fam}氏`;
  if (DICTATOR.test(String(regime))) return `${fam}政権`;
  if (polity === "republic") return `第${kanjiNum(n)}代`;
  return REGNAL.has(polity) ? `${fam}家` : `${fam}政権`;
}

// ---- 戦場名 ----
/** 地形から土地の呼び名を添える。同じ土地でも、川・峠・平原・湾など別の呼び方で区別する */
export function siteDescriptors(f) {
  const out = []; if (f.river) out.push("河畔", "渡河"); if (f.mountain) out.push("峠", "山麓"); if (f.coast) out.push("湾", "海岸");
  if (f.forest) out.push("森"); if (f.wet) out.push("沼沢"); if (f.dry) out.push("荒野"); if (f.plain) out.push("平原", "野");
  return out.length ? out : ["野"];
}

// ---- 宗教・文化の名 ----
/** 宗教の名から元の名（〇〇教・〇〇信仰・〇〇の道・〇〇の教え）を取り出す（分派の名は「元の名＋〇〇派」。分派がさらに分かれても、派を重ねず元の名に付ける） */
export function religionRoot(name) { const n = String(name ?? ""), m = n.match(/^.+?(?:の教え|の道|信仰|教(?!え))/); return m ? m[0] : n; }
export const sectName = (parentName, sect) => `${religionRoot(parentName)}${sect}派`;

import { eraOf as eraOfState } from "../era.js";
/** v7.3.0: 人名の生成（名字＋名前）。時代は、その集団が知っている技術から決まる。nameGen が personFull を持たなければ名前だけ */
export const pname = (ng, civ, g, rng) => { if (!ng) return null; if (!ng.personFull) return ng.person?.(civ, g, rng) ?? null; let era = 1; try { era = eraOfState({ techAdopted: g?.tech?.known ?? {} }); } catch { /* 既定 */ } return ng.personFull(civ, g, rng, era); };

// =====================================================================================================================
// v7.5 A 分野: 命名の自然化（国名の入力・戦争名・同盟名）。史実の型は docs/handoff/NAMING_RESEARCH.md。
//   ・乱数は ctx.rng を消費しない（hashSeed から決定的に作る）。名前は文化（言語の系統）で型を使い分ける。
//   ・漢字・かな・ローマ字・混在の国名がユーザーから来ても壊れない（cleanStateName／bareBase／shortNameOf）。
// =====================================================================================================================

// ---- 国名の入力と、派生する語 ----
/** 国名の長さの上限（コードポイント）。changeName（identity.js）と同じ値 */
export const STATE_NAME_MAX = 30;
const CTRL = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g;
/** ユーザーが付ける国名の整形: 制御文字・不可視文字を除き、空白を詰め、前後の空白を除き、上限で切る（コードポイント単位。サロゲートペアを割らない）。空なら "" */
export function cleanStateName(raw, max = STATE_NAME_MAX) {
  if (typeof raw !== "string") return "";
  const s = raw.normalize("NFC").replace(CTRL, "").replace(/[\s\u3000]+/g, " ").trim();
  const cps = [...s]; return cps.length > max ? cps.slice(0, max).join("").trim() : s;
}
const cpLen = (s) => [...String(s ?? "")].length;
/** 末尾の称号（国・王国・帝国・連邦…）を除いた語。残りが 2 文字未満になるときは、そのまま返す（「中国」→「中国」）。二重の称号を作らないための下ごしらえ */
export function bareBase(name) {
  const n = String(name ?? "").trim();
  for (const f of FORMS) if (n.length > f.length && n.endsWith(f) && cpLen(n) - cpLen(f) >= 2) return n.slice(0, n.length - f.length);
  return n;
}
/** 呼び名（戦争名・同盟名・人名の姓などの素材）。称号を除いた語。漢字・かな・ローマ字・混在のどれでも同じ扱い */
export const shortNameOf = (st) => bareBase(baseOfState(st)) || String(st?.name ?? "");
const HAN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/, LATIN = /^[\u0000-\u024f\s·・\-'’.]+$/, CYR = /[\u0400-\u04ff]/;
/** 名前の文字種: han（漢字を含む）／kana／latin／cyrillic／other */
export function scriptOf(name) { const n = String(name ?? ""); return HAN.test(n) ? "han" : CYR.test(n) ? "cyrillic" : LATIN.test(n) ? "latin" : /[\u3040-\u30ff]/.test(n) ? "kana" : "other"; }
/** 形容詞形・所属を表す形（「〇〇の」）。ローマ字・キリル文字の名前は、間に「・」を挟んで読みやすくする */
export const possessiveOf = (st) => `${shortNameOf(st)}の`;
/** 語を並べる（戦争名・同盟名の素材どうし）。ローマ字どうしは「・」で切る（「ABC戦争」でなく「ABC・XYZ戦争」） */
const joinNames = (a, b) => `${a}と${b}`;

// ---- 文化の型（言語の系統から決まる。ユーザーが国名を付けた国は、国の ID から）----
const STYLES = ["ja", "zh", "eu", "steppe"];
function ancestorLang(civ, langId) { let cur = civ.languages?.[langId], guard = 0; while (cur?.parent && civ.languages[cur.parent] && guard++ < 30) cur = civ.languages[cur.parent]; return cur?.id ?? langId ?? null; }
/** 国の文化の型。系統（言語の祖先）が同じ国は、同じ型の名乗りをする。漢字を含む名前の国は、日本語圏・中国語圏の型に寄る */
export function cultureStyleOf(civ, st) {
  const k = hashSeed(String(ancestorLang(civ, st?.nameLang) ?? st?.id ?? "?"), "namestyle") % 100, han = HAN.test(String(st?.name ?? ""));
  if (han) return k < 50 ? "ja" : "zh";
  return k < 30 ? "ja" : k < 50 ? "zh" : k < 85 ? "eu" : "steppe";
}
/** 世界の年 → 西暦（年 0 は紀元前 3100 年ごろ） */
const ceOf = (year) => (year ?? 3100) - 3100;

// ---- 戦争名 ----
// 原因の類型（WAR_REASON_JA の理由 → 命名の型）。civil_war は反乱・内戦。
const WAR_KIND = Object.freeze({ conquest: "conquest", subjugation: "conquest", plunder: "raid", succession: "succession", civil_war: "rebel", independence: "independence", religion: "religion", trade_route: "trade", maritime: "trade", resource: "trade", revenge: "revenge", unification: "unify", ideology: "ideology", alliance: "general", preventive: "general", defense: "general" });
// 型ごと・文化ごとの命名。{a}=攻め手 {d}=受け手 {p}=主戦場・係争地 {ad}=両国。min=最低の時代。{p} を使う型は、地名が無いと除く。
// 史実の例（根拠は NAMING_RESEARCH.md）: 〜の乱（承久の乱・応仁の乱）／〜の役（文禄の役）／〜合戦（関ヶ原の戦い）／〜之戦（長平之戦）／〜之乱（安史之乱）／
//   〜戦争・〜継承戦争（スペイン継承戦争）／〜独立戦争／〜統一戦争／〜干渉戦争／〜遠征（十字軍・北伐）／〜征服（ノルマン征服）
const WAR_TPL = {
  conquest: { ja: [["{p}の役", 1], ["{d}征伐", 1], ["{d}攻め", 2], ["{ad}戦争", 3]], zh: [["{p}之戦", 1], ["{d}之戦", 1], ["伐{d}之役", 1], ["{ad}之戦", 2]], eu: [["{ad}戦争", 1], ["{d}戦争", 1], ["{p}戦争", 2], ["{d}征服", 1]], steppe: [["{d}遠征", 0], ["{p}遠征", 0], ["{d}への侵攻", 1]] },
  raid: { ja: [["{p}の乱取り", 0], ["{p}の役", 1]], zh: [["{p}之役", 0], ["{p}之戦", 1]], eu: [["{d}遠征", 0], ["{p}遠征", 0], ["{p}の略奪", 0]], steppe: [["{d}遠征", 0], ["{p}への襲撃", 0]] },
  succession: { ja: [["{d}家督の乱", 1], ["{d}の乱", 1], ["{p}の乱", 1]], zh: [["{d}之乱", 1], ["{d}継承の争い", 1]], eu: [["{d}継承戦争", 1], ["{d}王位継承戦争", 1]], steppe: [["{d}継承の争い", 0], ["{d}継承戦争", 1]] },
  rebel: { ja: [["{p}の乱", 0], ["{d}の乱", 0], ["{p}の変", 1]], zh: [["{p}之乱", 0], ["{d}之乱", 0]], eu: [["{p}の反乱", 0], ["{d}の反乱", 0], ["{d}内戦", 2]], steppe: [["{p}の反乱", 0], ["{d}の反乱", 0]] },
  independence: { ja: [["{a}独立の役", 1], ["{p}の乱", 1]], zh: [["{a}自立之戦", 1], ["{p}之乱", 1]], eu: [["{a}独立戦争", 1], ["{p}独立戦争", 2]], steppe: [["{a}独立の戦い", 0]] },
  religion: { ja: [["{p}の法難", 2], ["{d}宗乱", 2], ["{p}の役", 1]], zh: [["{p}之乱", 1], ["{d}之戦", 1]], eu: [["{d}宗教戦争", 2], ["{p}宗教戦争", 2], ["{ad}宗教戦争", 2]], steppe: [["{d}聖戦", 1], ["{p}の聖戦", 1]] },
  trade: { ja: [["{p}の役", 1], ["{p}津の戦い", 1]], zh: [["{p}之戦", 1]], eu: [["{p}通商戦争", 2], ["{ad}通商戦争", 2], ["{p}海戦争", 2]], steppe: [["{p}の交易戦", 1]] },
  revenge: { ja: [["{p}奪還の役", 1], ["{d}雪辱の戦", 1]], zh: [["復{p}之戦", 1]], eu: [["{p}奪還戦争", 1], ["{p}回復戦争", 2]], steppe: [["{p}の報復戦", 0]] },
  unify: { ja: [["{d}平定", 1], ["{a}統一の役", 1]], zh: [["{a}一統之戦", 1], ["{d}平定之戦", 1]], eu: [["{a}統一戦争", 1], ["{ad}統一戦争", 2]], steppe: [["{d}糾合", 0], ["{a}統一戦", 0]] },
  ideology: { ja: [["{d}鎮定の役", 2], ["{p}の変", 2]], zh: [["{d}之乱", 2]], eu: [["{d}干渉戦争", 3], ["{ad}戦争", 3]], steppe: [["{d}の戦い", 0]] },
  general: { ja: [["{p}合戦", 1], ["{p}の役", 1], ["{d}の役", 1]], zh: [["{p}之戦", 0], ["{d}之戦", 1]], eu: [["{p}戦争", 2], ["{d}戦争", 1], ["{ad}戦争", 1]], steppe: [["{p}の戦い", 0], ["{d}の戦い", 0]] },
};
const ORD = (n) => `第${kanjiNum(n)}次`;
/** 同じ組の戦争が 100 年以内に続くと「第二次〇〇戦争」。原因（継承・領土・反乱・独立・通商・宗教・統一…）・地名（主戦場・係争地）・文化の型・時代から組み立てる。
 *  戻り値は文字列（戦争ごとに決定的）。placeOf は主戦場・係争地の名を返す関数（無ければ null）。era は検査用（国の技術から決まる時代を上書きする） */
export function warNameFor(ctx, w, placeOf, { era: eraOverride = null } = {}) {
  const { civ } = ctx, A = civ.states[w.aggressor], D = civ.states[w.defender]; if (!A || !D) return null;
  const plain = (x) => x.replace(/^灰の/, "").replace(/の灯$/, "").replace(/避難市$/, ""), a = plain(shortNameOf(A)), d = plain(shortNameOf(D)), r = rngOf(hashSeed(civ.historySeed, "warname", w.id)), p = placeOf?.() ?? null;
  const kind = WAR_KIND[w.reason] ?? "general", era = eraOverride ?? Math.max(eraOfState(A), eraOfState(D)), style = cultureStyleOf(civ, w.civil || kind === "rebel" ? D : r() < 0.7 ? A : D);
  const table = (WAR_TPL[kind] ?? WAR_TPL.general)[style] ?? WAR_TPL.general.eu;
  let pool = table.filter(([t, min]) => era >= min && (p || !t.includes("{p}"))); if (!pool.length) pool = (WAR_TPL.general[style] ?? WAR_TPL.general.eu).filter(([t]) => p || !t.includes("{p}")); if (!pool.length) pool = [["{ad}戦争", 0]];
  let base = pool[Math.floor(r() * pool.length)][0].replaceAll("{ad}", joinNames(a, d)).replaceAll("{a}", a).replaceAll("{d}", d).replaceAll("{p}", p ?? d);
  // v7.6: 「〜之戦」「〜之役」は使わない（日本語では「長平の戦い」）。「〜之乱」だけは、漢字の名前の国どうしの型として残す（安史之乱・七国之乱）。仮名・ローマ字の名前には「之」を使わない
  base = base.replace(/^伐(.+)之役$/, "$1征伐").replace(/^復(.+)之戦$/, "$1奪還の戦い").replace(/(.+)自立之戦$/, "$1独立戦争").replace(/(.+)一統之戦$/, "$1統一戦争").replace(/(.+)平定之戦$/, "$1平定").replace(/之戦$/, "の戦い").replace(/之役$/, "の役").replace(/之争$/, "の争い"); if (!HAN.test(a + d + (p ?? ""))) base = base.replace(/之乱$/, "の乱").replace(/之/g, "の");
  if (era <= 1) base = base.replace(/戦争$/, "の戦い"); // 部族・古代は「戦争」と言わない
  const others = Object.values(civ.wars).filter((x) => x.id !== w.id && x.name);
  const n = others.filter((x) => x.startedAt >= w.startedAt - 1200 && ((x.aggressor === w.aggressor && x.defender === w.defender) || (x.aggressor === w.defender && x.defender === w.aggressor))).length;
  let name = n ? `${ORD(n + 1)}${base}` : base, k = n; while (others.some((x) => x.name === name)) name = `${ORD(++k + 1)}${base}`;
  return name;
}

/** v7.9.1 M5: 開戦の仮称。勝者・敗者で変えない。「〇〇との戦争」「〇〇国境の紛争」、古代・部族の時代は「〇〇との戦い」。同名があれば「第二次」を付ける。終戦で確定名（warNameFor）に改まる */
export function provisionalWarName(ctx, w) {
  const { civ } = ctx, A = civ.states[w.aggressor], D = civ.states[w.defender]; if (!A || !D) return null;
  const plain = (x) => x.replace(/^灰の/, "").replace(/の灯$/, "").replace(/避難市$/, ""), a = plain(shortNameOf(A)), d = plain(shortNameOf(D)), era = Math.max(eraOfState(A), eraOfState(D));
  const base = era <= 1 ? `${a}と${d}の戦い` : (w.reason === "plunder" || w.reason === "defense") ? `${d}国境の紛争` : `${a}と${d}の戦争`;
  const others = Object.values(civ.wars).filter((x) => x.id !== w.id && x.name); let name = base, k = 1; while (others.some((x) => x.name === name)) name = `${ORD(++k)}${base}`;
  return name;
}

// ---- 同盟名 ----
/** 同盟の名前。kind は defense・offense_defense・trade・counter・military（religion には依存しない。来ても防衛同盟として扱う）。
 *  史実の型: 〜同盟（三国同盟）／〜連盟／〜盟約／〜協商（三国協商）／〜条約機構（北大西洋条約機構）／神聖〜・大〜（神聖同盟・対仏大同盟）／合従・連衡（戦国の中国）／〜リーグ（ロンバルディア同盟・シュマルカルデン同盟）。
 *  ctx は { civ }。opts: { kind, leaderId, memberIds, year, enemyId? }。戻り値は文字列（決定的。同じ名前の同盟があれば「第二次〜」） */
export function allianceNameFor(ctx, { kind = "defense", leaderId, memberIds = [], year = null, enemyId = null } = {}) {
  const { civ } = ctx, L = civ.states[leaderId], ids = [...new Set([leaderId, ...memberIds])].filter(Boolean), n = ids.length;
  const y = year ?? civ.date?.year ?? 3100, ce = ceOf(y), E = enemyId ? civ.states[enemyId] : null;
  const lead = L ? shortNameOf(L) : "連合", second = ids.map((i) => civ.states[i]).find((s) => s && s.id !== leaderId), sec = second ? shortNameOf(second) : null;
  const style = L ? cultureStyleOf(civ, L) : "eu", r = rngOf(hashSeed(civ.historySeed, "alname", leaderId ?? "-", ids.join(","), y));
  const K = kind === "religion" ? "defense" : kind; // 宗教同盟は廃止（軍事同盟に替わった）
  const modern = ce >= 1800, early = ce >= 1400 && ce < 1800, ancient = ce < 500;
  const X = n === 2 && sec ? joinNames(lead, sec) : lead, pre = n >= 5 && r() < 0.5 ? "大" : "";
  let pool;
  switch (K) {
    case "trade":
      pool = style === "zh" ? [`${X}商盟`, `${X}通商同盟`] : style === "steppe" ? [`${X}交易連盟`, `${X}交易盟約`] : early || (ce >= 1000 && !modern) ? [`${X}通商同盟`, `${X}リーグ`, `${X}交易同盟`] : modern ? [`${X}通商同盟`, `${X}経済連合`, `${X}通商協定`] : [`${X}通商同盟`, `${X}交易同盟`, `${X}商業連盟`]; break;
    case "counter": {
      const T = E ? shortNameOf(E) : null;
      pool = T ? (style === "zh" ? [`対${T}合従`, `${T}に抗する合従`] : style === "ja" ? [`対${T}同盟`, `${T}包囲網`] : early || modern ? [`対${T}${pre || "大"}同盟`, `対${T}同盟`] : [`対${T}同盟`, `${X}と${T}の対抗同盟`]) : [`${X}対抗同盟`, `${X}${pre}同盟`]; break;
    }
    case "military":
      pool = modern ? [`${X}条約機構`, `${X}共同防衛機構`, `${X}軍事同盟`] : early ? [`${X}軍事同盟`, `${X}盟約`] : style === "steppe" ? [`${X}盟約`, `${X}軍盟`] : [`${X}軍事同盟`, `${X}攻守同盟`, `${X}盟約`]; break;
    case "offense_defense":
      pool = style === "zh" ? [`${X}連衡`, `${X}攻守同盟`] : modern ? [`${X}協商`, `${pre}${X}同盟`, `${X}協約`] : early ? [`神聖${X}同盟`, `${pre}${X}同盟`, `${X}リーグ`] : ancient ? [`${X}同盟`, `${X}盟約`] : [`${X}同盟`, `${X}連盟`, `神聖${X}同盟`]; break;
    default: // defense
      pool = style === "zh" ? [`${X}合従`, `${X}守護同盟`] : style === "steppe" ? [`${X}盟約`, `${X}連盟`] : modern ? [`${X}防衛同盟`, `${X}協約`, `${X}同盟`] : early ? [`${X}同盟`, `${X}リーグ`, `${X}防衛同盟`] : [`${X}同盟`, `${X}盟約`, `${X}連盟`, `${X}守護同盟`];
  }
  // 神聖〜は、本物の宗教を持つ時代の型。古代（ce<500）では使わない
  if (ancient) pool = pool.filter((s) => !s.startsWith("神聖")) || pool; if (!pool.length) pool = [`${X}同盟`];
  const base = pool[Math.floor(r() * pool.length)], taken = new Set([...Object.values(civ.wcde?.alliances?.items ?? {}), ...Object.values(civ.wcde?.pacts?.items ?? {})].map((a) => a.name));
  let name = base, k = 1; while (taken.has(name)) name = `${ORD(++k)}${base}`;
  return name;
}
