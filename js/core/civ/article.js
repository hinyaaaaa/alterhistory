/* 記事エンジン（2.3）。ページを開いたときに、材料のある節だけを組み立てる。
   行は [文字列 | {ref: id}] の並びで、固有名詞は表示側でリンクになる */
export function buildArticle(civ, ledger, id, when) {
  const x = ledger.get(id); if (!x) return [];
  const ref = (i) => ({ ref: i });
  const at = (e) => when(civ.monthIndex - ((civ.date.year - e.date.year) * 12 + civ.date.month - e.date.month));
  const byEvent = new Map(civ.events.map((e) => [e.eventId, e]));
  const out = [], add = (title, lines) => { if (lines.length) out.push({ title, lines }); };
  const born = x.born == null ? "" : `${when(x.born)}に始まる`;
  const gone = x.lost == null ? "" : `、${when(x.lost)}に終わる`;
  add("要約", [[`${x.name}は${x.kind}の記録。${born}${gone}。関わる出来事は${x.events.length}件。`]]);
  const r = x.raw ?? {};
  add("記録", r.record ? [[r.record]] : []);
  add("言い伝え", r.legend ? [[r.legend]] : []);
  add("諸説", r.disputed ? [["本物かどうか、異論がある。"]] : []);
  add("持ち主の列", (r.owners ?? []).map((o) => [`${when(o.from)} ${civ.states[o.state]?.name ?? ""} ${o.holder ?? ""}（${o.how}）`]));
  add("呼び名", x.names.length > 1 ? [[x.names.join(" → ")]] : []);
  const first = x.events[0], last = x.events.at(-1);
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
  return out;
}
