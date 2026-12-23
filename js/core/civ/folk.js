/* 14・15章: 名もある人は開いたときに作り、保存しない。体験はその国の実際の戦争から引く */
import { word } from "./titles.js";
import { trace } from "./phrase.js";
const h = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };

export function folkOf(civ, settlement, stateId, i, when) {
  const key = `${settlement.id}:${i}`, age = 16 + (h(key) % 50);
  const job = ["農夫", "漁師", "織り手", "鍛冶", "商人", "書記", "兵", "乳母"][h(`${key}:j`) % 8];
  const wars = Object.values(civ.wars ?? {}).filter((w) => [...w.sides.a, ...w.sides.d].includes(stateId) && w.startedAt > civ.monthIndex - age * 12);
  const w = wars[h(`${key}:w`) % (wars.length || 1)];
  const hard = (civ.events ?? []).findLast?.((e) => (e.kind === "famine" || e.kind === "disaster_struck") && (e.participants ?? []).some((p) => p.entityId === stateId) && (civ.date.year - e.date.year) < age);
  const lived = [w ? `${when(w.startedAt)}に始まった戦争を経験した` : "戦を知らずに暮らしてきた", hard ? `「${hard.title}」の年を覚えている` : ""].filter(Boolean).join("。");
  return { name: word(key, 3), age, job, lived, note: trace(h(`${key}:n`), "folk") };
}

/* 記録に残す: 選んだ市井の人を世界の記録へ移す。同じ人は一度だけ */
export function keepFolk(civ, p, stateId) {
  const list = (civ.folk ??= []), key = `${stateId}:${p.name}:${p.job}`;
  if (!list.some((q) => q.key === key)) list.push({ key, stateId, name: p.name, job: p.job, lived: p.lived, note: p.note, at: civ.monthIndex });
}

/* 有名な人や戦いとのつながり */
export function folkTie(civ, p, stateId) {
  if (p.job === "乳母") { const heir = Object.values(civ.figures ?? {}).find((f) => f.stateId === stateId && f.role === "heir" && civ.monthIndex - f.bornAt < p.age * 12 - 240); return heir ? `${heir.name}の乳母をつとめた` : ""; }
  if (p.job === "兵" || p.job === "兵士") { const w = Object.values(civ.wars ?? {}).reverse().find((q) => [...q.sides.a, ...q.sides.d].includes(stateId) && civ.monthIndex - q.startedAt < (p.age - 16) * 12); return w ? `${w.name ?? "戦争"}に従軍した` : ""; }
  const past = Object.values(civ.figures ?? {}).find((f) => f.stateId === stateId && f.diedAt != null && f.parts?.mark && p.name.includes(f.parts.mark));
  return past ? `先祖に${past.name}がいると言われる` : "";
}
