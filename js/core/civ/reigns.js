import { grammarOf, displayName, markFor } from "./name-grammar.js";
/* 治世の台帳 st.reigns（新しい世界のみ）。to が null の行が現職 */
/* 1語だけの君主名は、言語の文法に沿って部品を足す */
function fullName(civ, st) {
  const L = st.leader, [, given, ord] = L.name.match(/^(.*?)(\s?[0-9０-９]+世)?$/);
  if (L.keepName || L.parts || /[ 　・＝]|の|氏|第/.test(given)) return;
  const sid = civ.groups?.[st.capitalGroupId]?.settlementId;
  st.nameRoot ??= civ.settlements?.[sid]?.name ?? null;
  const g = grammarOf(civ, civ.groups?.[st.capitalGroupId]?.languageId ?? st.id);
  const fig = civ.figures?.[st.leaderFigureId], parent = civ.figures?.[fig?.parents?.[0]];
  const parts = { given, ordinal: ord ?? "", mark: markFor(g, {
    place: st.nameRoot === given ? null : st.nameRoot, father: parent?.parts?.given ?? parent?.name?.split(/[ 　・＝]/)[0],
    house: civ.houses?.[fig?.houseId]?.name, generation: (st.reigns?.length ?? 0) + 1 }) };
  if (!parts.mark) return;
  const next = displayName(parts, g);
  L.parts = parts;
  if (fig?.name === L.name) { fig.name = next; fig.parts = parts; }
  L.name = next;
}

export function noteReign(civ, st, how = "継承") {
  const L = st?.leader; if (!st?.names2 || !L?.name) return;
  if (how === "蜂起") L.keepName = true;
  fullName(civ, st);
  const mi = civ.monthIndex, list = (st.reigns ??= []), cur = list.at(-1);
  const fig = st.leaderFigureId ? civ.figures?.[st.leaderFigureId] : null;
  const f = fig?.name === L.name ? fig : null;
  const row = { name: L.name, bornAt: L.bornAt ?? null, title: L.title ?? null };
  if (f) Object.assign(row, { figureId: f.id, house: civ.houses?.[f.houseId]?.name ?? null, parents: f.parents ?? [] });
  if (cur && cur.to == null) {
    // 同じ人物（生まれが同じ）の改名・称号変更、建国直後の命名は、行を増やさない
    if (cur.bornAt === row.bornAt || (how === "建国" && cur.from === mi)) { Object.assign(cur, row); addWars(cur, st); return; }
    cur.to = mi;
    cur.end = how === "政変" || how === "蜂起" ? "廃位" : civ.figures?.[cur.figureId]?.diedAt != null ? "死去" : "交代";
  }
  const next = { seq: (cur?.seq ?? 0) + 1, ...row, from: mi, to: null, how, wars: [] };
  addWars(next, st); list.push(next);
}
/* 滅んだ国の治世を閉じる（6.2 endHow: 滅亡） */
export function closeReign(civ, st) {
  const cur = st.reigns?.at(-1);
  if (cur && cur.to == null) { cur.to = civ.monthIndex; cur.end = "滅亡"; }
}
function addWars(r, st) { for (const id of st.warIds ?? []) if (!(r.wars ??= []).includes(id)) r.wars.push(id); }

/* 添え名は台帳の事実だけから付ける（付かない治世もある） */
export function epithetOf(r, now) {
  const months = (r.to ?? now) - r.from, wars = r.wars?.length ?? 0, age = r.bornAt == null ? null : r.from - r.bornAt;
  if (wars >= 3) return "戦の";
  if (months >= 420) return "長治の";
  if (months >= 240 && wars === 0) return "泰平の";
  if (age != null && age < 180) return "幼主";
  if (r.to != null && months <= 12) return "短命の";
  return "";
}

export function kinOf(r, prev) {
  if (!prev) return "初代";
  if (prev.figureId && r.parents?.includes(prev.figureId)) return "先代の子";
  if (r.house && prev.house) return r.house === prev.house ? "同じ家" : "別の家";
  return "—";
}
