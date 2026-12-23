/* 記事エンジン（2.3）。ページを開いたときに、材料のある節だけを組み立てる。
   行は [文字列 | {ref: id}] の並びで、固有名詞は表示側でリンクになる */
import { moreSections } from "./article-more.js";

export function buildArticle(civ, ledger, id, when, world = null) {
  const x = ledger.get(id); if (!x) return [];
  const ref = (i) => ({ ref: i });
  const at = (e) => when(civ.monthIndex - ((civ.date.year - e.date.year) * 12 + civ.date.month - e.date.month));
  const byEvent = new Map(civ.events.map((e) => [e.eventId, e]));
  const out = [], add = (title, lines) => { if (lines.length) out.push({ title, lines }); };
  const born = x.born == null ? "" : `${when(x.born)}に始まる`;
  const gone = x.lost == null ? "" : `、${when(x.lost)}に終わる`;
  add("要約", [[`${x.name}は${x.kind}の記録。${born || gone ? `${born}${gone}。` : ""}関わる出来事は${x.events.length}件。`]]);
  const r = x.raw ?? {};
  add("記録", r.record ? [[r.record]] : []);
  add("言い伝え", r.legend ? [[r.legend]] : []);
  add("諸説", r.disputed ? [["本物かどうか、異論がある。"]] : []);
  add("持ち主の列", (r.owners ?? []).map((o) => [`${when(o.from)} ${civ.states[o.state]?.name ?? ""} ${o.holder ?? ""}（${o.how}）`]));
  add("呼び名", x.names.length > 1 ? [[x.names.join(" → ")]] : []);
  const first = x.events[0], last = x.events.at(-1);
  if (x.kind === "家") houseSections(civ, ledger, x, when, add);
  if (x.kind === "戦争") {
    const side = (ids) => ids.flatMap((i, n) => [n ? "・" : "", ledger.has(i) ? ref(i) : "不明の国"]);
    add("当事国", [["攻めた側: ", ...side(r.sides?.a ?? [])], ["守った側: ", ...side(r.sides?.d ?? [])]]);
    add("戦いの推移", [...(r.log ?? []), ...(r.course?.log ?? [])].sort((a, b) => a.at - b.at).map((e) => [`${when(e.at)} ${e.text}`]));
    add("損害", r.casualties ? [[`死者は約${Math.round(r.casualties).toLocaleString("ja-JP")}人。`]] : []);
  }
  moreSections(civ, ledger, x, when, add, world);
  add("前史と背景", (first?.causes ?? []).map((c) => byEvent.get(c.targetId)).filter(Boolean).map((e) => [`${at(e)} ${e.title}`]).concat(first?.why ? [[first.why]] : []));
  // 規模で書き分ける: 損失のある出来事は、損失を添える
  add("経過", x.events.slice(-60).map((e) => [`${at(e)} ${e.title}${e.losses ? `（失われた命 約${(e.losses.casualties ?? e.losses.deaths ?? 0).toLocaleString("ja-JP")}人）` : ""}`]));
  const linked = (kind) => [...x.links].filter((i) => ledger.get(i).kind === kind);
  add("人物", linked("人物").slice(0, 30).map((i) => [ref(i)]));
  add("結末", x.lost != null && last ? [[`${at(last)} ${last.title}`]] : []);
  const after = x.events.flatMap((e) => (e.effects ?? []).map((f) => byEvent.get(f.targetId))).filter(Boolean).slice(-10);
  add("その後と影響", after.map((e) => [`${at(e)} ${e.title}`]));
  add("同時代", x.born == null ? [] : [...ledger.values()].filter((y) => y.id !== id && y.kind === x.kind && y.born != null && Math.abs(y.born - x.born) <= 240).slice(0, 8).map((y) => [ref(y.id)]));
  add("関連", [...x.links].filter((i) => ledger.get(i).kind !== "人物").slice(0, 30).map((i) => [`${ledger.get(i).kind}: `, ref(i)]));
  return linkNames(out, ledger, id);
}

/* 家の記事: 一族、治めた国、婚姻先、断絶（5章）。記録にある人と婚姻だけ */
function houseSections(civ, ledger, x, when, add) {
  const figs = Object.values(civ.figures ?? {}), members = figs.filter((f) => f.houseId === x.id).sort((a, b) => a.bornAt - b.bornAt);
  const founder = civ.figures?.[x.raw.founderId], life = (f) => `（${when(f.bornAt)}〜${f.diedAt == null ? "" : when(f.diedAt)}）`;
  add("始祖", founder ? [[{ ref: founder.id }, life(founder)]] : []);
  add("一族", members.slice(-60).map((f) => [{ ref: f.id }, life(f)]));
  const ruled = Object.values(civ.states).flatMap((s) => { const rs = (s.reigns ?? []).filter((q) => civ.figures?.[q.figureId]?.houseId === x.id); return rs.length ? [[{ ref: s.id }, `（${rs.length}代、${when(rs[0].from)}から）`]] : []; });
  add("治めた国", ruled);
  add("婚姻", members.flatMap((f) => (f.persona?.spouses ?? []).filter((p) => p.daughterOf && civ.figures?.[p.daughterOf]).map((p) => {
    const other = civ.houses?.[civ.figures[p.daughterOf].houseId];
    return [{ ref: f.id }, `と${p.name}の結婚`, ...(other && other.id !== x.id ? ["（相手の家: ", { ref: other.id }, "）"] : [])];
  })).slice(-30));
  if (members.length && members.every((f) => f.diedAt != null)) add("断絶", [[`記録に残る一族は、${when(Math.max(...members.map((f) => f.diedAt)))}までに皆亡くなった。`]]);
}

/* 本文の中の固有名詞を参照に置き換える。自分自身の名と 1 文字の名はそのまま */
function linkNames(sections, ledger, self) {
  const byName = new Map();
  for (const y of ledger.values()) if (y.id !== self && y.name.length >= 2 && !byName.has(y.name)) byName.set(y.name, y.id);
  const own = ledger.get(self)?.name; if (own) byName.set(own, null); // 自分の名の一部を、別の記事へのリンクにしない
  const text = sections.flatMap((s) => s.lines.flat()).filter((p) => typeof p === "string").join("\n");
  const found = [...byName.keys()].filter((n) => text.includes(n)).sort((a, b) => b.length - a.length);
  if (!found.length) return sections;
  const re = new RegExp(`(${found.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);
  const split = (p) => (typeof p !== "string" ? [p] : p.split(re).map((t, i) => (i % 2 && byName.get(t) ? { ref: byName.get(t) } : t)).filter((t) => t !== ""));
  return sections.map((s) => ({ title: s.title, lines: s.lines.map((l) => l.flatMap(split)) }));
}
