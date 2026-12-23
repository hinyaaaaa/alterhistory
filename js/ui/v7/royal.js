/* 国のページの王家・為政者の伝・戦史。記録にある事実だけを書く */
import { epithetOf, kinOf } from "../../core/civ/reigns.js";

import { titlesOf, rankOf, epithetSound } from "../../core/civ/titles.js";

const OUTCOME = { aggressor_victory: "攻めた側の勝利", defender_victory: "守った側の勝利" };

export function royalEl(st, civ, yr, h) {
  const reigns = st.reigns ?? [], now = civ.monthIndex;
  const nameOf = (id) => civ.states[id]?.name ?? "不明の国";
  const wars = Object.values(civ.wars ?? {}).filter((w) => w.sides.a.includes(st.id) || w.sides.d.includes(st.id)).sort((a, b) => a.startedAt - b.startedAt);
  const foes = (w) => (w.sides.a.includes(st.id) ? w.sides.d : w.sides.a).map(nameOf).join("・");
  const result = (w) => (w.endedAt == null ? "継続中" : OUTCOME[w.outcome] ?? "講和・終結");
  const span = (a, b) => `${yr(a)}〜${b == null ? "" : yr(b)}`;
  const town = (id) => civ.settlements?.[civ.groups?.[civ.states[id]?.capitalGroupId]?.settlementId]?.name ?? nameOf(id);
  const warName = (w) => {
    if (w.endedAt == null) return `${foes(w)}との戦争`;
    const won = w.outcome === (w.sides.a.includes(st.id) ? "aggressor_victory" : "defender_victory");
    const name = `${town(w.defender)}${w.endedAt - w.startedAt >= 60 ? "大戦" : "の役"}`;
    return w.outcome && !won ? `${name}（こちらでは「${yr(w.endedAt)}の敗戦」）` : name;
  };
  const fold = (title, ...body) => h("details", {}, h("summary", {}, title), ...body);
  const during = (r, w) => w.startedAt <= (r.to ?? now) && (w.endedAt ?? now) >= r.from;

  // 家ごとの系図（親が同じ家の台帳にいれば一段下げる）
  const houses = new Map();
  for (const r of reigns) { const k = r.house ?? "家の記録なし"; if (!houses.has(k)) houses.set(k, []); houses.get(k).push(r); }
  const tree = [...houses].map(([house, rs]) => {
    const depth = new Map();
    const members = Object.values(civ.figures ?? {}).filter((f) => f.diedAt == null && civ.houses?.[f.houseId]?.name === house);
    return fold(`${house}（${rs.length}代）`,
      h("p", {}, `最初に位についた人: ${rs[0].name}／王位にあった期間: ${span(rs[0].from, rs.at(-1).to)}／存命の一族: ${members.map((f) => f.name).join("、") || "記録なし"}`),
      ...rs.map((r) => {
      const d = Math.max(0, ...(r.parents ?? []).map((p) => (depth.has(p) ? depth.get(p) + 1 : 0)));
      if (r.figureId) depth.set(r.figureId, d);
      return h("div", { style: `padding-left:${Math.min(d, 6)}em` }, `${d ? "└ " : ""}${r.seq}代 ${r.name}（${span(r.from, r.to)}）`);
    }));
  });

  const lives = reigns.map((r, i) => {
    const mine = wars.filter((w) => during(r, w));
    const peers = Object.values(civ.states).filter((s) => s.id !== st.id).map((s) => { const x = s.reigns?.find((q) => q.from <= r.from && (q.to ?? now) > r.from); return x && `${s.name}の${x.name}`; }).filter(Boolean).slice(0, 4);
    const years = Math.floor(((r.to ?? now) - r.from) / 12);
    const age = r.bornAt == null ? null : Math.floor((r.from - r.bornAt) / 12);
    return fold(`${r.seq}代 ${epithetOf(r, now)}${r.name}`,
      r.to != null && epithetOf(r, now) ? h("p", {}, `死後または退位後の呼び名: ${r.name}＝${epithetSound(civ, st, epithetOf(r, now))}（${epithetOf(r, now).replace(/の$/, "")}の意）`) : "",
      h("p", {}, `${yr(r.from)}、${age == null ? "" : `${age}歳で`}${r.how}により立った（${kinOf(r, reigns[i - 1])}）。在位${years}年。${r.to == null ? "" : `${r.end ?? "交代"}により治世を終えた。`}`),
      mine.length ? h("p", {}, `治世中の戦争: ${mine.map((w) => `${foes(w)}との戦い（${result(w)}）`).join("、")}`) : h("p", {}, "治世中に戦争の記録はない。"),
      peers.length ? h("p", { class: "v-mut" }, `同じ時代: ${peers.join("、")}`) : "");
  });

  const warRows = wars.map((w) => fold(`${span(w.startedAt, w.endedAt)} ${warName(w)}`,
    h("p", {}, `相手: ${foes(w)}`),
    h("p", {}, `攻撃側: ${w.sides.a.map(nameOf).join("・")}／防衛側: ${w.sides.d.map(nameOf).join("・")}`),
    h("p", {}, `結果: ${result(w)}${w.casualties ? `。死者 約${Math.round(w.casualties).toLocaleString("ja-JP")}人` : ""}`),
    ...[...(w.log ?? []), ...(w.course?.log ?? [])].sort((a, b) => a.at - b.at).map((e) => h("p", {}, `${yr(e.at)} ${e.text}`)),
    h("p", {}, `当時の為政者: ${reigns.filter((r) => during(r, w)).map((r) => r.name).join("、") || "記録なし"}`)));

  const t = titlesOf(civ, st, st.rank ?? rankOf(civ, st));
  const titleEls = [`君主の称号: ${t.ruler}（語根の意味は「${t.meaning}」／格は${t.rankName}）`, `世継ぎ: ${t.heir}／配偶者: ${t.consort}`, `摂政: ${t.regent}／退位者: ${t.former}／僭称者: ${t.pretender}`,
    `即位の儀式: ${t.rite}／王の象徴: ${t.regalia}${t.eraName ? "／治世ごとに元号を立てる" : ""}`].map((x) => h("p", {}, x));

  const eras = [];
  for (const r of reigns) if (!eras.length || (r.house && r.house !== eras.at(-1).house)) eras.push({ house: r.house, from: r.from, first: r.name });
  const eraEls = eras.map((e, i) => h("p", {}, `${e.house ?? e.first}の時代（${span(e.from, eras[i + 1]?.from)}）`));

  return h("div", {},
    eraEls.length ? fold("後世の時代区分", ...eraEls) : "",
    reigns.length ? fold("称号と位", ...titleEls) : "",
    reigns.length ? fold("王家と系図", ...tree) : "",
    reigns.length ? fold("為政者の伝", ...lives) : "",
    warRows.length ? fold(`戦史（${warRows.length}件）`, ...warRows) : "");
}
