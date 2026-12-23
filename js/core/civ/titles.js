/* 称号と位（4章）。言語ごとの語根から決定的に合成する。保存はしない */
const SYL = "ア イ ウ エ オ カ キ ク ケ コ サ シ ス セ ソ タ テ ト ナ ニ ヌ ネ ノ ハ ヒ フ ホ マ ミ ム メ モ ヤ ユ ヨ ラ リ ル レ ロ ガ ゴ ダ ド バ ボ ザ".split(" ");
const MEANINGS = ["火", "門", "舵", "見張る人", "柱", "盾", "大樹", "鷲", "泉", "道を開く人", "秤", "灯", "岩", "帆"];
const RITES = ["水を浴びる", "高い石に座る", "剣を受ける", "民の前で名を呼ばれる", "先祖の墓に誓う", "火を分け与える"];
const REGALIA = ["杖", "冠", "首飾り", "印章", "太鼓", "帯", "鏡"];
const hash = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };
export const word = (seed, len = 2) => Array.from({ length: len }, (_, i) => SYL[hash(`${seed}:${i}`) % SYL.length]).join("");
const cultureKey = (civ, st) => civ.groups?.[st.capitalGroupId]?.languageId ?? st.id;

export function rankOf(civ, st) {
  const subjects = Object.values(civ.states).filter((s) => s.alive && s.dependency?.overlord === st.id).length;
  const towns = Object.values(civ.groups ?? {}).filter((g) => g.stateId === st.id && g.settlementId).length;
  return subjects >= 2 ? 3 : subjects === 1 || towns >= 3 ? 2 : 1;
}
export const RANK_NAME = [null, "長", "王", "諸王の上に立つ者"];

export function titlesOf(civ, st, rank = rankOf(civ, st)) {
  const key = cultureKey(civ, st), meaning = MEANINGS[hash(key) % MEANINGS.length], root = word(`${key}:root`);
  const ruler = rank === 1 ? root : rank === 2 ? `${root}${word(`${key}:king`, 1)}` : `${word(`${key}:over`)}・${root}${word(`${key}:king`, 1)}`;
  const of = (role) => `${root}・${word(`${key}:${role}`)}`;
  return { rank, rankName: RANK_NAME[rank], ruler, meaning, heir: of("heir"), consort: of("consort"), regent: of("regent"), former: of("former"), pretender: of("pretender"),
    rite: RITES[hash(`${key}:rite`) % RITES.length], regalia: REGALIA[hash(`${key}:reg`) % REGALIA.length], eraName: hash(`${key}:era`) % 3 === 0 };
}

/* 添え名の音。意味は治世の事実から（reigns.js の epithetOf） */
export const epithetSound = (civ, st, meaning) => word(`${cultureKey(civ, st)}:ep:${meaning}`, 3);
