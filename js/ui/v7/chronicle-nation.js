/* 国のページの人物伝・都市・出来事の原因・同時代の窓。記録にある事実だけを出す */
import { folkOf } from "../../core/civ/folk.js";
import { relationOf } from "../../core/civ/kinship.js";

export function nationExtrasEl(st, civ, yr, h) {
  const fold = (title, ...body) => h("details", {}, h("summary", {}, title), ...body);
  const miOf = (d) => civ.monthIndex - ((civ.date.year - d.year) * 12 + civ.date.month - d.month);
  const rulers = new Set((st.reigns ?? []).map((r) => r.figureId));

  const people = Object.values(civ.figures ?? {}).filter((f) => f.stateId === st.id && !rulers.has(f.id)).sort((a, b) => a.bornAt - b.bornAt).slice(-60);
  const about = new Map();
  for (const e of civ.events) for (const x of e.participants ?? []) { const l = about.get(x.entityId); if (l) l.push(e); else about.set(x.entityId, [e]); }
  const lives = people.map((f) => fold(`${f.name}（${yr(f.bornAt)}〜${f.diedAt == null ? "" : yr(f.diedAt)}）`,
    ...(f.parents ?? []).map((id) => civ.figures[id] && h("p", {}, `親: ${civ.figures[id].name}`)).filter(Boolean),
    ...(f.children ?? []).map((id) => civ.figures[id] && h("p", {}, `子: ${civ.figures[id].name}`)).filter(Boolean),
    ...(about.get(f.id) ?? []).slice(-8).map((e) => h("p", {}, `${yr(miOf(e.date))} ${e.title}`))));

  const cities = Object.values(civ.settlements ?? {}).filter((s) => civ.groups[s.groupId]?.stateId === st.id).sort((a, b) => b.pop - a.pop);
  const cityEls = cities.map((s) => fold(`${s.name}${s.groupId === st.capitalGroupId ? "（首都）" : ""}`,
    h("p", {}, `成立: ${s.foundedAt == null ? "記録なし" : yr(s.foundedAt)}／人口: 約${Math.round(s.pop).toLocaleString("ja-JP")}人`),
    s.nameHistory?.length > 1 ? h("p", {}, `呼び名の移り変わり: ${s.nameHistory.map((n) => n.name ?? n).join(" → ")}`) : ""));

  const town = cities[0], folk = h("div", {});
  if (town) folk.replaceChildren(...[0, 1, 2, 3, 4, 5].map((i) => { const p = folkOf(civ, town, st.id, i, yr); return h("p", {}, `${p.name}（${p.age}歳・${p.job}・${town.name}）${p.lived}。${p.note}`); }));

  const byId = new Map(civ.events.map((e) => [e.eventId, e]));
  const causal = civ.events.filter((e) => JSON.stringify(e.participants ?? []).includes(`"${st.id}"`) && (e.why || e.causes?.some((c) => byId.has(c.targetId)))).slice(-40).reverse();
  const causeEls = causal.map((e) => fold(`${yr(miOf(e.date))} ${e.title}`,
    e.why ? h("p", {}, `理由: ${e.why}`) : "",
    ...(e.causes ?? []).map((c) => byId.get(c.targetId)).filter(Boolean).map((c) => h("p", {}, `先行する出来事: ${yr(miOf(c.date))} ${c.title}`))));

  const kin = Object.values(civ.figures ?? {}).filter((f) => f.stateId === st.id).sort((a, b) => a.bornAt - b.bornAt).slice(-100);
  const answer = h("p", {});
  const pick = (label) => h("select", { "aria-label": label }, ...kin.map((f) => h("option", { value: f.id }, `${f.name}（${yr(f.bornAt)}生）`)));
  const one = pick("一人目"), two = pick("二人目");
  const tell = () => { answer.textContent = `二人目は一人目の: ${relationOf(civ.figures, one.value, two.value)}`; };
  one.addEventListener("change", tell); two.addEventListener("change", tell);
  if (kin.length > 1) { two.value = kin[1].id; tell(); }

  // 同時代の窓: 年を選ぶと、その時の各国の為政者を並べる
  const list = h("div", {});
  const show = (mi) => list.replaceChildren(h("p", {}, yr(mi)), ...Object.values(civ.states).map((s) => {
    const r = s.reigns?.find((q) => q.from <= mi && (q.to == null ? s.alive !== false : q.to > mi));
    return r && h("div", {}, `${s.name}: ${r.name}`);
  }).filter(Boolean));
  const froms = Object.values(civ.states).flatMap((s) => (s.reigns ?? []).map((r) => r.from));
  const slider = froms.length ? h("input", { type: "range", min: String(Math.min(...froms)), max: String(civ.monthIndex), step: "12", value: String(civ.monthIndex), style: "width:100%", "aria-label": "年" }) : null;
  if (slider) { slider.addEventListener("input", () => show(Number(slider.value))); show(civ.monthIndex); }

  return h("div", {},
    town ? fold("町の人びと", folk) : "",
    lives.length ? fold(`人物伝（${lives.length}人）`, ...lives) : "",
    cityEls.length ? fold(`都市（${cityEls.length}）`, ...cityEls) : "",
    causeEls.length ? fold("出来事とその原因", ...causeEls) : "",
    kin.length > 1 ? fold("二人の間柄", one, two, answer) : "",
    slider ? fold("同時代の窓", slider, list) : "");
}
