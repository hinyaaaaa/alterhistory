import { CAST_JA } from "../core/wcde/situations-lib.js";
import { CAREER_TRAITS } from "../core/wcde/traits.js";
// 国・戦争・人物のノートの本文（百科事典風）。記録にある事実だけを文章に組み立てる（書き出し時のみ実行）。
const PER = 1200; // 100 年
const eraName = (mi) => { const y = Math.floor(mi / PER) * 100; return y < 0 ? `紀元前${-y}年代` : `${y}年代`; };
const end = (s) => String(s).replace(/。+$/, "") + "。";

/** 出来事を 100 年ごとの段落にする。理由が記録されていれば添える */
export function history(evs, { mi2s, evMonth, link }) {
  if (!evs.length) return "## 歴史\n\n記録に残る出来事はない。\n\n";
  let out = "## 歴史\n\n", era = null, year = null;
  for (const e of evs) {
    const mi = evMonth(e), k = eraName(mi);
    const y = Math.floor(mi / 12);
    if (k !== era) { out += `${era ? "\n\n" : ""}### ${k}\n\n`; era = k; year = y; }
    else if (y !== year) { out += "\n\n"; year = y; }
    out += `${mi2s(mi)}、${link(e.eventId, e.title)}。${e.why ? end(e.why) : ""}`;
  }
  return out + "\n\n";
}

export function stateLead(s, { civ, wars, evs, mi2s, L, polity }) {
  const years = Math.floor(((s.alive ? civ.monthIndex : s.dissolvedAt) - s.formedAt) / 12);
  const foes = [...new Set(wars.flatMap((w) => (w.sides.a.includes(s.id) ? w.sides.d : w.sides.a)))];
  let t = `**${s.name}**は、${mi2s(s.formedAt)}に成立した${polity}の国家である。`;
  if (s.predecessor) t += `前身は${L(s.predecessor)}。`;
  t += s.alive ? `成立から${years}年を経て存続し、人口はおよそ${Math.round(s.pop).toLocaleString("ja-JP")}人。指導者は${s.leader.name}。` : `${mi2s(s.dissolvedAt)}に滅亡した。存続は${years}年。`;
  if (wars.length) t += `記録上の戦争は${wars.length}回で、相手は${foes.slice(0, 6).map(L).join("、")}${foes.length > 6 ? "など" : ""}。`;
  if (evs.length) t += `関わった出来事は${evs.length}件が残る。`;
  return t + "\n\n";
}

export function warLead(w, { mi2s, L, outcome }) {
  let t = `${mi2s(w.startedAt)}、${w.sides.a.map(L).join("・")}が${w.sides.d.map(L).join("・")}に対して起こした戦争。開戦の理由は${end(w.reason)}`;
  t += w.endedAt == null ? "戦いは続いている。" : `${mi2s(w.endedAt)}に${outcome}で終結した。期間は${Math.max(1, Math.round((w.endedAt - w.startedAt) / 12))}年。`;
  if (w.casualties >= 1) t += `損耗はおよそ${Math.round(w.casualties).toLocaleString("ja-JP")}。`;
  return t + "\n\n";
}

export function figureLead(f, { mi2s, L, house }) {
  let t = `**${f.name}**は、${mi2s(f.bornAt)}に生まれた人物${f.stateId ? `で、${L(f.stateId)}に仕えた` : ""}。`;
  if (house) t += `${house.name}の出身。`;
  if (f.role) t += `役割は${roleJa(f.role)}。`;
  t += f.diedAt == null ? "存命。" : `${mi2s(f.diedAt)}に${Math.floor((f.diedAt - f.bornAt) / 12)}歳で没した。`;
  return t + "\n\n";
}

export const roleJa = (r) => (!r ? "—" : CAREER_TRAITS[r]?.ja ?? CAST_JA[String(r).replace(/^sit_/, "")] ?? r);
export const HISTORY_JA = { appeared: "登場", left_office: "退位", deposed: "退けられた", renamed_by_creator: "創造主による改名", rose_to_prominence: "表舞台に出た", died: "死去" };
