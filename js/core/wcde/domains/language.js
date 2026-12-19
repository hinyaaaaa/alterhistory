// v6 M3: 言語・命名。言語ごとに音素（子音・母音）・音節・語末の傾向を持ち、人名・地名・国名はその言語の音から作る。
//   系統: 子言語は親の音素を受け継ぎ、音変化（子音の置換・母音の合流・語末の変化）が起こる。変化は lang.phon.changes に残る（事実）。
//   同じ言語・同じ乱数列からは同じ名前（決定的）。名前の音節は、その言語の音節表に必ず収まる（検査できる）。
import { hashSeed, rngOf } from "../../civ/civ-state.js";
import { VIA } from "../../civ/states.js";
import { composeStateName } from "./naming.js";
import { eraOf } from "../era.js";

// 子音ごとの仮名（ア行〜）。母音は a i u e o の順。null はその母音がない。v7.12: 拗音・外来音（ファ・ティ・ヴ・ツァなど）の列を足した
const KANA = Object.freeze({
  "": ["ア", "イ", "ウ", "エ", "オ"], k: ["カ", "キ", "ク", "ケ", "コ"], g: ["ガ", "ギ", "グ", "ゲ", "ゴ"], s: ["サ", "シ", "ス", "セ", "ソ"], z: ["ザ", "ジ", "ズ", "ゼ", "ゾ"], t: ["タ", "チ", "ツ", "テ", "ト"], d: ["ダ", null, null, "デ", "ド"],
  n: ["ナ", "ニ", "ヌ", "ネ", "ノ"], h: ["ハ", "ヒ", "フ", "ヘ", "ホ"], b: ["バ", "ビ", "ブ", "ベ", "ボ"], p: ["パ", "ピ", "プ", "ペ", "ポ"], m: ["マ", "ミ", "ム", "メ", "モ"], r: ["ラ", "リ", "ル", "レ", "ロ"], y: ["ヤ", null, "ユ", null, "ヨ"], w: ["ワ", null, null, null, null],
  // 拗音
  ky: ["キャ", null, "キュ", "キェ", "キョ"], gy: ["ギャ", null, "ギュ", "ギェ", "ギョ"], sh: ["シャ", null, "シュ", "シェ", "ショ"], j: ["ジャ", null, "ジュ", "ジェ", "ジョ"], ch: ["チャ", null, "チュ", "チェ", "チョ"],
  ny: ["ニャ", null, "ニュ", "ニェ", "ニョ"], hy: ["ヒャ", null, "ヒュ", "ヒェ", "ヒョ"], by: ["ビャ", null, "ビュ", null, "ビョ"], my: ["ミャ", null, "ミュ", null, "ミョ"], ry: ["リャ", null, "リュ", "リェ", "リョ"],
  // 外来音（ツァ・ファ・ヴ・ティ・ディ・ウィ…）
  ts: ["ツァ", "ツィ", null, "ツェ", "ツォ"], f: ["ファ", "フィ", null, "フェ", "フォ"], v: ["ヴァ", "ヴィ", "ヴ", "ヴェ", "ヴォ"], T: [null, "ティ", "トゥ", null, null], D: [null, "ディ", "ドゥ", null, null], W: [null, "ウィ", null, "ウェ", "ウォ"],
});
const VOWELS = ["a", "i", "u", "e", "o"], CONS = ["k", "g", "s", "z", "t", "d", "n", "h", "b", "p", "m", "r", "w", "y"];
/** v7.12: 拗音・外来音の子音（言語ごとに 0〜2 個が加わる） */
const EXT_POOL = ["ky", "sh", "ch", "j", "ts", "f", "v", "T", "D", "W", "ny", "hy", "my", "ry", "gy", "by"];
const ok = (c, v) => !!KANA[c]?.[VOWELS.indexOf(v)];
const kanaOf = (c, v) => KANA[c][VOWELS.indexOf(v)];
/** 言語の拗音・外来音の子音。新しい言語は音素表に持つ（x）。古い保存の言語は、音素から決定的に決める（保存は書き換えない） */
export const extraOf = (phon) => {
  if (Array.isArray(phon.x)) return phon.x; const key = String(phon.arch) + phon.c.join("") + phon.v.join(""), h = hashSeed(key, "ext") % 10, n = h < 3 ? 0 : h < 7 ? 1 : 2, out = [];
  for (let i = 0; i < n; i++) { const c = EXT_POOL[hashSeed(key, "ext" + i) % EXT_POOL.length]; if (!out.includes(c) && !phon.c.includes(c)) out.push(c); }
  return out;
};
/** v7.12: 二重母音（カイ・オウなど）を使う率。5 割の言語は使わない */
export const diphthongRate = (phon) => { if (typeof phon.dp === "number") return phon.dp; const h = hashSeed(String(phon.arch) + phon.c.join("") + phon.v.join(""), "dipht") % 100; return h < 50 ? 0 : 0.08 + (h % 7) * 0.02; };
const GLIDE = { a: ["イ", "ウ"], e: ["イ"], o: ["ウ", "イ"], u: ["イ"] };
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const shuffle = (rng, a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

/** 言語の音素の枠。音節表は子音×母音（使える仮名のみ）に、母音のみの音節を加えたもの */
export function syllablesOf(phon) {
  const out = []; for (const v of phon.v) out.push({ c: "", v, kana: kanaOf("", v) });
  for (const c of [...phon.c, ...extraOf(phon)]) for (const v of phon.v) if (ok(c, v)) out.push({ c, v, kana: kanaOf(c, v) });
  return out;
}
// v7.12: 子音は、基本の子音（k s t n m r h）を必ず入れる決まりをやめた。言語ごとに、型の好む子音から選ぶので、ナ行・ラ行がどの言語にもある、ということがなくなる
// v7.5.1: 言語の「型」。言語ごとに、音の種類を絞り（子音 4〜6・母音 3〜4）、型に合う響きにする。型ごとに、好む子音・母音・語末・語頭が違うので、国や人の名前の響きが言語ごとに揃う。
//   pool: 好む子音（ここから 4〜5 を選ぶ）／extra: 稀に足す子音／v: 母音の候補（先頭から 3〜4 つ）／harmony: 母音調和（1 語の母音を同じ仲間にそろえやすい）／coda 撥音／gem 促音／vi 語頭が母音の率
const ARCH = Object.freeze({
  liquid: { ja: "流れる音", pool: ["r", "n", "m", "y", "w", "k", "s", "t"], extra: ["h", "g"], v: ["a", "o", "u", "e", "i"], harmony: [["a", "o"], ["u", "o"]], coda: 0.5, gem: 0.04, vi: 0.12 },
  stop: { ja: "破裂音", pool: ["k", "t", "p", "g", "d", "b", "s"], extra: ["r", "n", "h"], v: ["a", "e", "o", "u", "i"], harmony: [["a", "e"], ["a", "o"]], coda: 0.2, gem: 0.4, vi: 0.03 },
  soft: { ja: "柔らかい音", pool: ["n", "m", "y", "w", "h", "b", "r"], extra: ["s", "k"], v: ["u", "o", "a", "i", "e"], harmony: [["u", "o"], ["u", "a"]], coda: 0.15, gem: 0, vi: 0.2 },
  sibilant: { ja: "擦る音", pool: ["s", "z", "t", "k", "h", "n", "m"], extra: ["r", "d"], v: ["i", "e", "a", "u", "o"], harmony: [["i", "e"], ["i", "a"]], coda: 0.3, gem: 0.2, vi: 0.06 },
  open: { ja: "開いた音", pool: ["k", "h", "r", "n", "m", "y", "w", "s", "t"], extra: ["g", "b"], v: ["a", "i", "u", "e", "o"], harmony: [["a", "i", "e"], ["a", "u", "o"]], coda: 0.1, gem: 0.02, vi: 0.35 },
  heavy: { ja: "重い音", pool: ["g", "d", "b", "k", "r", "t", "z", "m"], extra: ["n", "p"], v: ["o", "u", "a", "e"], harmony: [["o", "u"]], coda: 0.6, gem: 0.3, vi: 0.04 },
  bright: { ja: "明るい音", pool: ["h", "s", "m", "r", "n", "t", "y", "k"], extra: ["w", "b"], v: ["i", "e", "a", "o", "u"], harmony: [["i", "e"], ["e", "a"]], coda: 0.05, gem: 0, vi: 0.1 },
});
const ARCH_IDS = Object.keys(ARCH);
const rootPhon = (id) => {
  const r = rngOf(hashSeed(id, "phon")), arch = ARCH_IDS[hashSeed(id, "arch") % ARCH_IDS.length], A = ARCH[arch];
  const c = [...shuffle(r, A.pool).slice(0, 5 + Math.floor(r() * 3)), ...shuffle(r, A.extra).slice(0, (r() < 0.5 ? 1 : 0) + (r() < 0.2 ? 1 : 0))].filter((x, i, a) => a.indexOf(x) === i);
  while (c.length < 5) c.push(pick(r, CONS.filter((x) => !c.includes(x))));
  const v = A.v.slice(0, 3 + (r() < 0.55 ? 1 : 0) + (r() < 0.2 ? 1 : 0)), xr = r(), x = shuffle(r, EXT_POOL).slice(0, xr < 0.2 ? 0 : xr < 0.6 ? 1 : 2), dp = r() < 0.5 ? 0 : Math.round((0.08 + 0.14 * r()) * 100) / 100;
  return { arch, c, v, x, dp, coda: r() < A.coda, geminate: r() < A.gem, endV: shuffle(r, v).slice(0, 1 + Math.floor(r() * 2)), vowelInitial: Math.round(A.vi * (0.6 + 0.8 * r()) * 100) / 100, harmony: A.harmony.map((h) => h.filter((x) => v.includes(x))).filter((h) => h.length >= 2), changes: [] };
};
export const archJa = (phon) => ARCH[phon?.arch]?.ja ?? "";
/** 子言語: 親を受け継ぎ、音変化を1〜2回 */
const childPhon = (id, parent) => {
  const r = rngOf(hashSeed(id, "change")), p = { ...parent, c: [...parent.c], v: [...parent.v], endV: [...parent.endV], changes: [...parent.changes] }, n = 1 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(r() * 4);
    if (k === 0 && p.c.length > 5) { const from = pick(r, p.c), pool = CONS.filter((x) => !p.c.includes(x)); if (pool.length) { const to = pick(r, pool); p.c[p.c.indexOf(from)] = to; p.changes.push({ kind: "shift", from, to }); } }
    else if (k === 1 && p.v.length > 3) { const from = pick(r, p.v), to = pick(r, p.v.filter((x) => x !== from)); p.v = p.v.filter((x) => x !== from); p.endV = p.endV.map((x) => (x === from ? to : x)); p.changes.push({ kind: "merge", from, to }); }
    else if (k === 2) { p.coda = !p.coda; p.changes.push({ kind: "coda", to: p.coda }); }
    else { const pool = VOWELS.filter((x) => !p.v.includes(x)); if (pool.length) { const to = pick(r, pool); p.v.push(to); p.changes.push({ kind: "vowel_gain", to }); } }
  }
  p.endV = [...new Set(p.endV.filter((x) => p.v.includes(x)))]; if (!p.endV.length) p.endV = [p.v[0]]; p.harmony = (p.harmony ?? []).map((h) => h.filter((x) => p.v.includes(x))).filter((h) => h.length >= 2);
  return p;
};
/** 言語の音素表（なければ作る。親があれば親から）。決定的で、呼ばれた順序に依らない */
export function ensureProfile(civ, langId) {
  const L = civ.languages[langId]; if (!L) return null; if (L.phon) return L.phon;
  const chain = []; let cur = L; while (cur && !cur.phon) { chain.push(cur); cur = cur.parent ? civ.languages[cur.parent] : null; }
  let base = cur?.phon ?? null;
  for (const l of chain.reverse()) { l.phon = base ? childPhon(l.id, base) : rootPhon(l.id); base = l.phon; l.name = word(rngOf(hashSeed(l.id, "name")), l.phon, 3 + (hashSeed(l.id) % 2), 0) + "語"; }
  return L.phon;
}
/** v7.6: 長音を使う率（言語の型と音素から決まる。決定的。4 割の言語は使わない） */
const LONG_BY_ARCH = { liquid: 0.3, stop: 0.12, soft: 0.38, sibilant: 0.22, open: 0.34, heavy: 0.4, bright: 0.18 };
const longRate = (phon) => { const h = hashSeed(String(phon.arch) + phon.c.join("") + phon.v.join(""), "longv") % 100; return h < 40 ? 0 : (LONG_BY_ARCH[phon.arch] ?? 0.2) * (0.6 + (h % 7) / 10); };
/** 音節列から語を作る。同じ音節の連続は避ける。語末に母音の傾向・撥音・促音 */
function word(rng, phon, n, endBias = 0.6) {
  const syl0 = syllablesOf(phon), parts = [], dp = diphthongRate(phon); let prev = null;
  const cls = phon.harmony?.length ? phon.harmony[Math.floor(rng() * phon.harmony.length)] : null, inCls = (x) => !cls || cls.includes(x.v); // 母音調和: 1 語の母音を、同じ仲間にそろえやすい（8 割）
  for (let i = 0; i < n; i++) {
    const pool = (rng() < 0.8 ? syl0.filter(inCls) : syl0), syl = pool.length ? pool : syl0, w3 = syl.flatMap((x) => (phon.c.slice(0, 4).includes(x.c) ? [x, x] : [x])); // 型の中心の子音は 2 倍の重み（v7.12: 3 倍から下げ、音の偏りを減らした）
    let s, tries = 0; do { s = (i === 0 && rng() >= phon.vowelInitial) ? pick(rng, w3.filter((x) => x.c)) : (rng() < (i === 0 ? phon.vowelInitial : 0.02) && !(prev && !prev.c) ? pick(rng, w3.filter((x) => !x.c)) : pick(rng, w3)); } while (prev && (s.kana === prev.kana || (s.c && s.c === prev.c)) && ++tries < 10); // 同じ仮名・同じ子音が続かない（音の並びの規則）
    if (s.c && GLIDE[s.v] && dp > 0 && rng() < dp) s = { ...s, kana: s.kana + pick(rng, GLIDE[s.v]) }; // v7.12: 二重母音（カイ・オウなど）
    parts.push(s); prev = s;
  }
  if (rng() < endBias) { const last = parts[parts.length - 1], v = pick(rng, phon.endV), c = last.c; if (ok(c, v)) parts[parts.length - 1] = { c, v, kana: kanaOf(c, v) }; }
  const lr = longRate(phon); if (lr > 0 && n >= 2) { const cand = parts.map((p, i) => (p.c && (i < parts.length - 1 || rng() < 0.5) ? i : -1)).filter((i) => i >= 0); if (cand.length && rng() < lr) { const at = cand[Math.floor(rng() * cand.length)]; parts[at] = { ...parts[at], kana: parts[at].kana + "ー" }; } } // v7.6: 長音（ー）。言語ごとに使う率が違う（使わない言語もある）
  let w = parts.map((p) => p.kana).join(""); if (phon.coda && rng() < 0.25) w += "ン"; if (phon.geminate && n >= 3 && rng() < 0.2) w = w.slice(0, 1) + "ッ" + w.slice(1);
  return w;
}
/** 読みの自然さ（v6.15.0）。促音・撥音の並び、同じ仮名の繰り返し、同じ 2 文字の反復などの「音の羅列」を除く */
export function naturalKana(w, min = 3, max = 6) {
  if (/[・＝]/.test(w)) { const parts = w.split(/[・＝]/); return parts.length <= 3 && parts.every((x) => x.length >= 1 && naturalKana(x, 2, max)) && w.replace(/[・＝ー]/g, "").length <= max * 2; } // v7.6: 区切りのある名は、部分ごとに確かめる
  if (/ーー|ー[ンッ]/.test(w) || (w.match(/ー/g) ?? []).length > 1) return false;
  const len = w.replace(/[ーァィゥェォャュョ]/g, "").length; if (len < min || len > max) return false; // 長音と小さい仮名（拗音・外来音）は字数に数えない
  if (/^[ッンー]|ッ$|ッッ|ンン|ンッ|ッン|(.)\1\1/.test(w) || /(..)\1/.test(w) || /([^ッンー])\1/.test(w)) return false; // v7.5: 同じ仮名が続く名（ガガ…）は読みにくいので避ける
  if ((w.match(/ン/g) ?? []).length > 1 || (w.match(/ッ/g) ?? []).length > 1) return false;
  const cnt = {}; for (const ch of w) { cnt[ch] = (cnt[ch] ?? 0) + 1; if (cnt[ch] > 2) return false; } // 同じ仮名は 2 回まで
  return true;
}
/** 名前を作る。person（2〜4 音節）/ place・state（3〜4 音節、まれに 5）。読みが不自然なものは作り直す */
export function nameFor(civ, rng, langId, kind = "person", { max = kind === "person" ? 6 : 6 } = {}) {
  const phon = ensureProfile(civ, langId); if (!phon) return null; let last = "";
  for (let k = 0; k < 40; k++) {
    const r = rng(), n = kind === "person" ? (r < 0.3 ? 2 : r < 0.85 ? 3 : 4) : (r < 0.12 ? 2 : r < 0.72 ? 3 : r < 0.96 ? 4 : 5), w = word(rng, phon, n); last = w;
    if (naturalKana(w, 3, max)) return w;
  }
  return last;
}
/** 集団の主な言語（共有の最大の層） */
export const languageOfGroup = (g) => g?.cohorts?.length ? g.cohorts.reduce((b, c) => (c.share > b.share ? c : b)).languageId : null;

/** formState・継承などが使う命名（言語に整合した国名・人名）。言語が無い集団は従来どおり */
export const nameLangOf = (g) => languageOfGroup(g);
/** 言語の国名の語尾（-ニア・-ラン のような）。6割の言語は固有の語尾を持ち、持たない言語は親言語の語尾を受け継ぐ（同じ系統でも枝ごとに分かれ、近縁の国は似た語尾になる） */
function landSuffix(civ, langId) {
  const L = civ.languages[langId]; if (!L) return "";
  const h = hashSeed(L.id, "landsfx");
  if (h % 100 < 60) { const phon = ensureProfile(civ, L.id); return phon ? word(rngOf(h), phon, 1 + ((h >>> 8) % 2), 0.7) : ""; }
  return L.parent && civ.languages[L.parent] ? landSuffix(civ, L.parent) : "";
}
/** 言語の語根（v6.15.0）。概念ごとの語は言語から決まる（保存しない。系統の祖先の種で作るので、近縁の言語は語の並びが似る）。国名・地名の素材 */
export const ROOT_KEYS = Object.freeze(["river", "mountain", "hill", "sea", "lake", "forest", "plain", "island", "valley", "stone", "sun", "moon", "star", "fire", "wind", "wolf", "horse", "salt", "iron", "gold", "white", "black", "red", "great", "new", "old", "people", "king"]);
const ancestorOf = (civ, langId) => { let cur = civ.languages[langId], guard = 0; while (cur?.parent && civ.languages[cur.parent] && guard++ < 30) cur = civ.languages[cur.parent]; return cur?.id ?? langId; };
export function rootWord(civ, langId, key) {
  const phon = ensureProfile(civ, langId); if (!phon) return null;
  const rng = rngOf(hashSeed(ancestorOf(civ, langId), "root", key)); let w = "";
  for (let k = 0; k < 20; k++) { w = word(rng, phon, 2); if (naturalKana(w, 2, 4)) break; }
  return w;
}
const QUAL = new Set(["white", "black", "red", "great", "new", "old"]);
/** 国号の語根の作り方 3 通り: 固有の語（地名・人名から）／自然・地形の語＋固有の語／質を表す語＋地形の語（白い川、など）。同じ言語の国は同じ響きになる */
function stateBase(civ, rng, langId, cap) {
  const r = rng(), settle = cap?.settlementId ? civ.settlements?.[cap.settlementId]?.name : null;
  // v7.6: 由来から決める。民族名（フランク→フランス）／首都の名（ローマ）／地形の語の複合／形容つきの複合。語を無作為に作るのは、どれにも当たらないときだけ
  const ethnic = (() => { const g = cap && (civ.groups?.[cap.id] ?? cap), cu = g ? civ.cultures?.[g.cultureId ?? g.cultures?.[0]?.cultureId]?.name : null; const b = cu ? cu.replace(/(人|族)$/, "") : null; return b && naturalKana(b, 2, 6) ? b : null; })();
  if (ethnic && r < 0.4) return ethnic; // 民族名から
  if (settle && naturalKana(settle, 2, 6) && r < 0.65) return settle; // 首都の都市の名から（ローマ帝国のように）
  if (r < 0.7) return nameFor(civ, rng, langId, "state");
  const geo = ROOT_KEYS.filter((k) => !QUAL.has(k));
  if (r < 0.84) { const a = rootWord(civ, langId, geo[Math.floor(rng() * geo.length)]), b = nameFor(civ, rng, langId, "place", { max: 4 }); const w = rng() < 0.5 ? a + b : b + a; return naturalKana(w, 3, 7) ? w : nameFor(civ, rng, langId, "state"); }
  const q = rootWord(civ, langId, [...QUAL][Math.floor(rng() * QUAL.size)]), g = rootWord(civ, langId, geo[Math.floor(rng() * geo.length)]), w = q + g;
  return naturalKana(w, 3, 7) ? w : nameFor(civ, rng, langId, "state");
}
/** v7.6: 区切り（・ ＝）の使い方。系統（祖先の言語）ごとに決まり、近縁の言語は似る。dot: 「ノヴァ・タルナ」型の率／eq: 「ミレ＝タルナ」型の率／ord: 人名を「名・姓」の順で書く率 */
export function sepStyle(civ, langId) { const h = hashSeed(String(ancestorOf(civ, langId)), "sepstyle") % 100; return h < 25 ? { dot: 0.04, eq: 0.02, ord: 0 } : h < 55 ? { dot: 0.18, eq: 0.03, ord: 0.6 } : h < 80 ? { dot: 0.05, eq: 0.13, ord: 0 } : { dot: 0.1, eq: 0.08, ord: 0.3 }; }
const QUALS = ["new", "old", "great", "white", "black", "red"];
/** 地名・国名の語に、形容を前に置く複合を足す（新・古・大・白・黒・赤）。二国の合一の名は unionName */
export const unionName = (a, b) => `${String(a).replace(/[（(].*$/, "")}＝${String(b).replace(/[（(].*$/, "")}`;
function compound(civ, rng, langId, base, kind) {
  const st = sepStyle(civ, langId), r = rng(); if (kind === "person" || /[・＝]/.test(base)) return base;
  if (r < st.dot) { const q = rootWord(civ, langId, QUALS[Math.floor(rng() * QUALS.length)]); if (q && naturalKana(q, 2, 4) && q !== base) return `${q}・${base}`; }
  // v7.6: 「＝」は、実際に二国が一つになったときの国名だけに使う（unionName）。地名・国名にランダムには付けない
  return base;
}
export const nameGen = {
  /** 国号と語根。語根は言語の語から、称号は政体から（王国・帝国・朝・共和国…。称号のない国もある。称号がないときは言語固有の語尾が付く） */
  stateParts: (civ, cap, via, rng, polity = "tribal") => { const l = languageOfGroup(cap); if (!l) return null; const base = compound(civ, rng, l, stateBase(civ, rng, l, cap), "state"), sfx = landSuffix(civ, l); return { base, sfx, name: composeStateName(base, polity, via, civ.date.year, sfx), year: civ.date.year }; },
  state: (civ, cap, via, rng) => { const l = languageOfGroup(cap); return l ? nameFor(civ, rng, l, "state") + VIA[via].suffix : null; },
  /** v7.12: 人名は必ず「名・姓」（名が先頭）。時代は、その集団が知っている技術から決まる。姓のない 1 語の名は nameFor（通称は epithet） */
  person: (civ, g, rng) => { let era = 1; try { era = eraOf({ techAdopted: g?.tech?.known ?? {} }); } catch { /* 既定 */ } return nameGen.personFull(civ, g, rng, era); },
  /** v7.6: 二つの名をつないだ名（ジャン＝ジャックの型）。given は「名＝名」になることがある */
  _given: (civ, rng, l) => { const a = nameFor(civ, rng, l, "person", { max: 4 }); if (sepStyle(civ, l).eq > rng() * 1.6) { const b = nameFor(civ, rng, l, "person", { max: 4 }); if (b !== a && naturalKana(a, 2, 4) && naturalKana(b, 2, 4)) return `${a}＝${b}`; } return a; },
  /** v7.12: 名・姓（区切りは「・」。「＝」は二つの名をつなぐときだけ）。どの時代でも姓と名を持つ（部族の時代の姓は、氏族の名）。時代 2 以降は、まれに中の名がつく。呼び名は先頭の「名」 */
  personFull: (civ, g, rng, era = 1) => { const l = languageOfGroup(g); if (!l) return null; const given = era >= 1 ? nameGen._given(civ, rng, l) : nameFor(civ, rng, l, "person"); let sur = nameFor(civ, rng, l, "person"), n = 0; while ((sur === given || given.includes(sur)) && n++ < 6) sur = nameFor(civ, rng, l, "person");
    const mid = era >= 2 && rng() < 0.2 ? nameFor(civ, rng, l, "person") : null; return mid && mid !== given && mid !== sur ? `${given}・${mid}・${sur}` : `${given}・${sur}`; },
  /** v7.0.0: 集落（都市・町・村）の名。集団の言語の音から */
  place: (civ, g, rng) => { const l = languageOfGroup(g); return l ? compound(civ, rng, l, nameFor(civ, rng, l, "place", { max: 5 }), "place") : null; },
  /** 家名（〇〇家）。人名と同じ言語の音から */
  family: (civ, g, rng) => { const l = languageOfGroup(g); return l ? nameFor(civ, rng, l, "place", { max: 5 }) : null; },
  /** 称号に添える語（「〇〇・ヴァーラ」のような通称） */
  epithet: (civ, g, rng) => { const l = languageOfGroup(g); return l ? nameFor(civ, rng, l, "person", { max: 5 }) : null; },
};

/** 月次（culture フェーズ）: 新しい言語に音素表を与え、文化に言語由来の名前を付ける。言語・文化の数が変わった月だけ作業する（毎月の全走査はしない） */
export function stepLanguage(ctx) {
  const { civ } = ctx; if (!civ.options.wcde) return;
  let nl = 0, nc = 0; for (const _ in civ.languages) nl++; for (const _ in civ.cultures) nc++;
  if (ctx._langSig === nl + ":" + nc) return; ctx._langSig = nl + ":" + nc;
  for (const id in civ.languages) if (!civ.languages[id].phon && !civ.languages[id].phonDropped) ensureProfile(civ, id); // v6.9.0: 整理で音素表を落とした言語は作り直さない（必要なとき ensureProfile が作る）
  const byCulture = new Map(); for (const id in civ.languages) { const l = civ.languages[id]; if (l.cultureId && !byCulture.has(l.cultureId)) byCulture.set(l.cultureId, l); }
  for (const id in civ.cultures) { const c = civ.cultures[id]; if (c.nameFixed) continue; const lang = byCulture.get(id); if (!lang?.phon) continue; { const taken = new Set(Object.values(civ.cultures).map((x) => x.name)); let nm = "", k = 0; do { nm = word(rngOf(hashSeed(id, "cname", k)), lang.phon, 3 + (hashSeed(id, k) % 2)) + "人"; } while (taken.has(nm) && ++k < 12); c.name = nm; c.nameFixed = true; } /* v6.7.0: 文化は「〇〇人」に統一（重ならない名前） */ }
}
/** 全体に一度だけ（先史の終わりなど）。名前のない言語・文化を整える */
export function finalizeLanguages(civ) { const prev = civ.options.wcde; civ.options.wcde = true; stepLanguage({ civ }); civ.options.wcde = prev; }
