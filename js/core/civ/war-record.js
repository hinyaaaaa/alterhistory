/* 戦史（13章）。戦争の記録から、原因の三分・会戦・戦後・呼び名・逸話を組み立てる */
import { WAR_REASON_JA } from "./diplomacy.js";
import { mix } from "./phrase.js";
import { h } from "./chron.js";

const n = (v) => Math.round(v ?? 0).toLocaleString("ja-JP");
const nm = (civ, id) => civ.states[id]?.name ?? "不明の国";

export function causesOf(civ, w, when) {
  const a = w.aggressor, d = w.defender;
  const past = Object.values(civ.wars).filter((x) => x.id !== w.id && x.endedAt != null && x.endedAt <= w.startedAt && [...x.sides.a, ...x.sides.d].includes(a) && [...x.sides.a, ...x.sides.d].includes(d));
  const startY = Math.floor(w.startedAt / 12);
  const prior = [...civ.events].reverse().find((e) => e.kind !== "war_declared" && e.date.year <= startY && startY - e.date.year <= 3 && [a, d].every((i) => e.participants?.some((p) => p.entityId === i)));
  return [
    ["遠因", past.length ? `${past.map((x) => `${when(x.startedAt)}の${x.name ?? "戦争"}`).join("、")}の遺恨` : "以前の戦争の記録はない"],
    ["誘因", prior ? `${prior.date.year}年の「${prior.title}」` : "直前の出来事の記録はない"],
    ["口実", w.pretext ?? WAR_REASON_JA[w.reason] ?? "記録なし"],
  ];
}

/* 勝った側と負けた側で呼び名が違う */
export function warNames(civ, w, when) {
  const base = w.name ?? `${nm(civ, w.aggressor)}と${nm(civ, w.defender)}の戦争`;
  if (!["aggressor_victory", "defender_victory"].includes(w.outcome)) return { base, winner: base, loser: base };
  const win = w.outcome === "aggressor_victory" ? w.aggressor : w.defender, lose = win === w.aggressor ? w.defender : w.aggressor;
  return { base, winner: `${base}（${nm(civ, win)}では「${nm(civ, lose)}討ち」）`, loser: `${when(w.endedAt)}の敗戦（${nm(civ, lose)}での呼び名）` };
}

export function battlesOf(w) { return [...(w.ops?.battles ?? [])].sort((a, b) => a.at - b.at); }

export function battleCard(civ, w, b, when) {
  const season = ["冬", "冬", "春", "春", "春", "夏", "夏", "夏", "秋", "秋", "秋", "冬"][((b.at % 12) + 12) % 12];
  const win = b.winner === b.a ? "A" : "D", sw = win === "A" ? b.sizeA : b.sizeD, sl = win === "A" ? b.sizeD : b.sizeA;
  const why = b.kind === "siege" ? "包囲を続け、守りを崩した" : sw > sl * 1.3 ? "兵の数でまさった" : sl > sw * 1.3 ? "少ない兵で地の利と指揮を生かした" : "互角の兵力で、士気と補給が分かれ目になった";
  const lines = [
    `${when(b.at)}・${season}。地形: ${b.ground ?? "記録なし"}`,
    `${nm(civ, b.a)}（兵${b.sizeA == null ? "不明" : n(b.sizeA)}${b.leadA ? `、指揮 ${b.leadA}` : ""}）対 ${nm(civ, b.d)}（兵${b.sizeD == null ? "不明" : n(b.sizeD)}${b.leadD ? `、指揮 ${b.leadD}` : ""}）`,
    `勝者: ${nm(civ, b.winner)}。決め手: ${b.sizeA == null ? "記録なし" : why}`,
    `死者: ${nm(civ, b.a)} ${n(b.deadA)}人、${nm(civ, b.d)} ${n(b.deadD)}人`,
  ];
  const lead = win === "A" ? b.leadD : b.leadA;
  if (b.notable && lead) lines.push(mix(h(w.id, b.id), "rear", [["年若い兵が", "古参の隊が", "一人の旗手が", "炊事方の男が", "負傷した隊長が", "土地の猟師が", "将の従者が", "名もない弓手が"], ["橋を最後まで守った", "旗を抱えて川を渡った", "夜通し火を焚いて味方を逃がした", "一騎で道をふさいだ", "負傷者を背負って戻った", "降伏の使いを買って出た", "敵将の前で剣を折った", "水を敵味方に分けた"]]).join("") + `と語られる（言い伝え・${lead}の軍）`);
  return lines;
}
