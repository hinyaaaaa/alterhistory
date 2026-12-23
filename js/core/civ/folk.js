/* 14・15章: 名もある人は開いたときに作り、保存しない。体験はその国の実際の戦争から引く */
import { word } from "./titles.js";
const h = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };

export function folkOf(civ, settlement, stateId, i, when) {
  const key = `${settlement.id}:${i}`, age = 16 + (h(key) % 50);
  const job = ["農夫", "漁師", "織り手", "鍛冶", "商人", "書記", "兵", "乳母"][h(`${key}:j`) % 8];
  const wars = Object.values(civ.wars ?? {}).filter((w) => [...w.sides.a, ...w.sides.d].includes(stateId) && w.startedAt > civ.monthIndex - age * 12);
  const w = wars[h(`${key}:w`) % (wars.length || 1)];
  const lived = w ? `${when(w.startedAt)}に始まった戦争を経験した` : "戦を知らずに暮らしてきた";
  return { name: word(key, 3), age, job, lived, note: ["日記", "手紙", "墓碑", "訴状"][h(`${key}:n`) % 4] + `: 「${w ? "あの年から、帰らない者がいる" : "今年の実りはよい"}」` };
}
