// 読むための Obsidian 出力（v7.22.0）。国・戦争・人物・出来事の記事と年表を作り、たがいにリンクする。
// 記事は「後の世に残った書物」の立場で書く: 戦死の総数と勝敗の評価は各国の年代記の主張を並べ、真相の数は本文に出さない。
import { iterRecords } from "../core/civ/archive.js";
import { LAWS } from "../core/wcde/laws.js";
import { traitJa } from "../core/wcde/traits.js";
import { UPBRINGING } from "../core/wcde/persona.js";
import { regimeJa } from "../core/wcde/regimes.js";

const yr = (t) => Math.floor(t / 12);
const jn = (a) => a.join("、");
const uniq = (a) => [...new Set(a)];
const span = (a, b) => (a === b ? `${a}年` : `${a}〜${b}年`);
const about = (n) => (n >= 10000 ? `約${Math.round(n / 1000) / 10}万` : n >= 100 ? `約${(Math.round(n / 100) * 100).toLocaleString("ja-JP")}` : `約${Math.round(n)}`);
const safe = (s) => String(s ?? "").replace(/[\\/:*?"<>|#^[\]\n\r\t]/g, "_").trim().slice(0, 60) || "無名";
const quoted = (s) => /「(.+?)」/.exec(s)?.[1];
const monthOf = (r) => r.t ?? r.date.year * 12 + r.date.month - 1;
const OUT = { aggressor_victory: "攻めた側の勝利", defender_victory: "守った側の勝利", negotiated: "交渉による終戦", stalemate: "引き分け", white_peace: "引き分け" };
const COUNT_PER_CENTURY = 100;

export async function* wikiFiles(world, civ, worldName, { evs = null } = {}) {
  const root = safe(worldName || "世界");
  const byId = new Map();
  for (const r of evs ?? iterRecords(civ, { includeLost: true })) byId.set(r.eventId, r);
  for (const e of civ.events) if (!byId.has(e.eventId)) byId.set(e.eventId, e);
  const R = [...byId.values()].map((r) => ({ ...r, t: monthOf(r), facts: r.facts ?? {}, participants: r.participants ?? [] })).filter((r) => !(r.kind === "covert_op" && r.facts.secret)).sort((a, b) => a.t - b.t);
  const byEnt = new Map(), byWar = new Map();
  for (const r of R) {
    for (const id of uniq(r.participants.map((p) => p.entityId))) { if (!byEnt.has(id)) byEnt.set(id, []); byEnt.get(id).push(r); }
    if (r.facts.warId) { if (!byWar.has(r.facts.warId)) byWar.set(r.facts.warId, []); byWar.get(r.facts.warId).push(r); }
  }
  const of = (id) => byEnt.get(id) ?? [];
  const S = civ.states, states = Object.values(S), wars = Object.values(civ.wars ?? {}).sort((a, b) => a.startedAt - b.startedAt);
  const figOf = (id) => civ.figures?.[id] ?? civ.keep?.figures?.[id] ?? civ.figArchive?.[id] ?? null;
  const works = Object.values(civ.works ?? {}), lore = Object.values(civ.lore ?? {});

  // ---- ページの名前
  const used = new Set(), page = new Map();
  const reg = (id, folder, title) => { let t = safe(title), n = 1; while (used.has(t)) t = `${safe(title)}（${++n}）`; used.add(t); page.set(id, { folder, title: t }); return t; };
  const L = (id, label) => { const p = page.get(id); const name = label ?? S[id]?.name ?? civ.wars?.[id]?.name ?? figOf(id)?.name ?? "（名の伝わらない者）"; if (!p) return name; return p.title === name ? `[[${p.title}]]` : `[[${p.title}|${name}]]`; };
  for (const s of states) reg(s.id, "国", s.name);
  for (const w of wars) reg(w.id, "戦争", w.name ?? `${S[w.aggressor]?.name}と${S[w.defender]?.name}の戦争`);

  // ---- 人物: 君主と、記録に 3 回以上現れる人
  const rulers = new Map();
  for (const s of states) for (const g of s.reigns ?? []) if (g.figureId) rulers.set(g.figureId, { s, g });
  const people = uniq([...rulers.keys(), ...Object.keys(civ.figures ?? {}).filter((id) => of(id).length >= 5)]);
  for (const id of people) reg(id, "人物", rulers.get(id)?.g.name ?? figOf(id)?.name);

  const others = Object.keys(civ.figures ?? {}).filter((id) => !page.has(id) && of(id).length > 0);

  // ---- 出来事の記事: 政変・併合・局面のまとまり・大きな災害
  const events = [], eventOfRec = new Map();
  const addEvent = (id, title, recs, kind, stateId) => { reg(id, "出来事", title); events.push({ id, recs, kind, stateId }); for (const r of recs) eventOfRec.set(r.eventId, id); };
  for (const r of R) {
    const st = r.participants.find((p) => S[p.entityId])?.entityId;
    if (r.kind === "regime_change") addEvent(r.eventId, `${S[r.facts.stateId]?.name ?? ""}の政変（${yr(r.t)}年）`, [r], "regime", r.facts.stateId ?? st);
    else if (r.kind === "state_merged") addEvent(r.eventId, `${S[r.facts.absorbed]?.name ?? "小国"}の併合（${yr(r.t)}年）`, [r], "merge", r.facts.stateId ?? st);
  }
  for (const s of states) {
    const groups = new Map();
    for (const r of of(s.id)) if (r.kind === "situation_stage") { const k = quoted(r.title); if (!k) continue; if (!groups.has(k)) groups.set(k, []); const g = groups.get(k); const last = g.at(-1); if (last && r.t - last.at(-1).t <= 180) last.push(r); else g.push([r]); }
    for (const [k, clusters] of groups) for (const c of clusters) if (c.length >= 3) addEvent(`sit:${s.id}:${c[0].eventId}`, `${s.name}の「${k}」（${yr(c[0].t)}年）`, c, "sit", s.id);
  }
  for (const d of Object.values(civ.disasters ?? {})) { const recs = of(d.id); if (new Set(recs.flatMap((r) => r.participants.map((p) => p.entityId)).filter((id) => S[id])).size >= 3) addEvent(d.id, `${yr(recs[0].t)}年の${recs[0].title.split("（")[0]}`, recs, "disaster", null); }

  const annal = (id, y) => { const a = civ.annals?.[id]; if (!a?.length) return null; let best = a[0]; for (const row of a) if (Math.abs(row[0] - y) < Math.abs(best[0] - y)) best = row; return Math.abs(best[0] - y) <= 10 ? { pop: best[1], army: best[4] } : null; };
  // 年次記録の行: [年, 人口, 国庫, 安定(%), 兵力]
  const rowsIn = (id, a, b) => (civ.annals?.[id] ?? []).filter((r) => r[0] >= a && r[0] <= b);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const unrest = (v) => (v >= 70 ? "おおむね治まっていた" : v >= 45 ? "不安を抱えていた" : "大きく乱れていた");
  /** 時代や治世の状況。理由を推し量る手がかりとして、国の数値の動きを言葉にする */
  const condition = (id, a, b) => {
    const rows = rowsIn(id, a, b); if (rows.length < 3) return "";
    const head = rows.slice(0, 3), tail = rows.slice(-3), m = (x, i) => mean(x.map((r) => r[i]));
    const low = rows.reduce((x, r) => (r[3] < x[3] ? r : x), rows[0]);
    const trend = (i, up, down, flat) => (m(tail, i) > m(head, i) * 1.3 ? up : m(tail, i) < m(head, i) * 0.7 ? down : flat);
    return `世情は${unrest(m(rows, 3))}${low[3] < 40 ? `（とくに${low[0]}年ごろが険しい）` : ""}。国庫は${trend(2, "次第に豊かになり", "次第に細り", "大きくは動かず")}、兵の数は${trend(4, "増えた", "減った", "ほぼ変わらなかった")}。`;
  };
  const SUBSIST = { farming: "農耕", agriculture: "農耕", pastoral: "牧畜", fishing: "漁労", forage: "狩猟採集", foraging: "狩猟採集", hunting: "狩猟", gathering: "採集", horticulture: "園耕", mixed: "混合の生業", trade: "交易", industrial: "工業" };
  const share = (gs, keyOf) => { const m = new Map(); let tot = 0; for (const g of gs) { const k = keyOf(g); tot += g.pop ?? 0; if (k) m.set(k, (m.get(k) ?? 0) + (g.pop ?? 0)); } return [...m].sort((a, b) => b[1] - a[1]).slice(0, 4).filter(([, v]) => v >= tot * 0.05).map(([k, v]) => `${k}（${Math.round((v / tot) * 100)}%）`); };
  const societyOf = (s, ev) => {
    const out = [], gs = Object.values(civ.groups ?? {}).filter((g) => g.stateId === s.id);
    if (gs.length) {
      const parts = gs.flatMap((g) => (g.cohorts ?? []).map((c) => ({ ...c, pop: (g.pop ?? 0) * (c.share ?? 0) }))); // 文化・言葉・信仰は、集団の中の人びとの層が持つ
      const cul = share(parts, (c) => civ.cultures?.[c.cultureId]?.name), rel = share(parts, (c) => civ.religions?.[c.religionId]?.name), lang = share(parts, (c) => civ.languages?.[c.languageId]?.name), job = share(gs, (g) => SUBSIST[g.subsistence]);
      if (cul.length) out.push(`住む人びとの文化は${jn(cul)}。`);
      if (lang.length) out.push(`言葉は${jn(lang)}。`);
      if (rel.length) out.push(`信仰は${jn(rel)}。`);
      if (job.length) out.push("", `暮らしの中心は${jn(job)}。`);
      const cities = Object.values(civ.settlements ?? {}).filter((c) => ["town", "city"].includes(c.stage) && gs.some((g) => g.settlementId === c.id)).slice(0, 8);
      if (cities.length) out.push(`主な町は${jn(cities.map((c) => c.name).filter(Boolean))}。`);
    }
    const partners = new Map();
    for (const r of ev) if (r.kind === "trade_route_opened") for (const p of r.participants) if (p.entityId !== s.id && S[p.entityId]) partners.set(p.entityId, (partners.get(p.entityId) ?? 0) + 1);
    if (partners.size) out.push("", `交易の相手として${jn([...partners].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => L(id)))}が現れる。`);
    const count = (k) => ev.filter((r) => r.kind === k).length, fam = count("famine_started") + count("famine"), up = count("uprising");
    if (fam || up) out.push("", `${fam ? `飢饉は${fam}度` : ""}${fam && up ? "、" : ""}${up ? `民の蜂起は${up}度` : ""}記録されている。`);
    return out;
  };
  const side = (w, id) => (w.sides.a.includes(id) ? "a" : "d");
  const foe = (w, id) => (side(w, id) === "a" ? w.defender : w.aggressor);
  const won = (w, id) => (w.outcome === "aggressor_victory" && side(w, id) === "a") || (w.outcome === "defender_victory" && side(w, id) === "d");
  const warsOf = (id) => wars.filter((w) => w.sides.a.includes(id) || w.sides.d.includes(id));
  const battles = (w) => (byWar.get(w.id) ?? []).filter((r) => r.kind === "battle_fought");
  const accounts = (w) => { const ids = new Set((byWar.get(w.id) ?? []).map((r) => r.eventId)); return works.filter((x) => ids.has(x.targetEventId) && x.claims?.length); };
  const accountText = (w) => {
    const a = accounts(w), out = [], dead = [], res = new Set();
    for (const x of a) {
      const c = Object.fromEntries(x.claims.map((k) => [k.property, k.claimed])); let t = `- ${L(x.authorId)}の記録: ${x.text}`;
      if (c["war.casualties"]) { dead.push(c["war.casualties"]); t += `両軍の死者は${about(c["war.casualties"])}とする。`; }
      if (c["war.outcome"]) { res.add(c["war.outcome"]); t += `結末は「${OUT[c["war.outcome"]] ?? "不詳"}」と記す。`; }
      out.push(t);
    }
    if (dead.length > 1 && Math.max(...dead) > Math.min(...dead) * 1.3) out.push("", `死者の数は書によって${about(Math.min(...dead))}から${about(Math.max(...dead))}まで開きがあり、定まらない。`);
    if (res.size > 1) out.push("", "勝敗の記し方も一致しない。");
    return out.length ? out : ["この戦いを評した記録は伝わらない。"];
  };
  const linkEvent = (r, label) => (eventOfRec.has(r.eventId) ? L(eventOfRec.get(r.eventId), label) : label);
  const nameLinks = (text, ids) => { let out = text; for (const id of ids) { const n = S[id]?.name ?? civ.wars?.[id]?.name ?? figOf(id)?.name; if (n && page.has(id) && out.includes(n) && !out.includes(`[[${n}`)) out = out.replace(n, () => L(id, n)); } return out; };
  const line = (r) => linkEvent(r, r.title) === r.title ? nameLinks(r.title, r.participants.map((p) => p.entityId).concat(r.facts.warId ?? [])) : linkEvent(r, r.title);
  const file = (id, lines) => ({ path: `${root}/${page.get(id).folder}/${page.get(id).title}.md`, data: [`# ${page.get(id).title}`, "", ...lines].join("\n").replace(/\n{3,}/g, "\n\n") + "\n", kind: page.get(id).folder });

  // ---- 戦争
  for (const w of wars) {
    const a = w.aggressor, b = w.defender, rec = byWar.get(w.id) ?? [], bt = battles(w), log = w.course?.log ?? [], end = w.endedAt, y0 = yr(w.startedAt);
    const wins = bt.filter((r) => r.facts.winnerStateId === a).length, failed = (w.log ?? []).some((x) => x.kind === "demand_failed") && !w.peace?.demands?.length;
    let lead = `${page.get(w.id).title}は、${end == null ? `${y0}年に始まり、なお続いている` : `${span(y0, yr(end))}の`}、${L(a)}と${L(b)}の戦争。`;
    if (bt.length >= 3 && wins === bt.length) lead += `記録に残る${bt.length}度の会戦はすべて${L(a)}が制した。`;
    else if (bt.length >= 3 && wins === 0) lead += `記録に残る${bt.length}度の会戦はすべて${L(b)}が制した。`;
    if (failed) lead += "しかし講和の要求は実を結ばず、**勝者が何も得なかった戦争**となった。";
    const out = [lead, "", "## 背景", ""];
    const prior = of(a).filter((r) => r.t < w.startedAt && r.participants.some((p) => p.entityId === b)).slice(-4);
    out.push(prior.length ? `両国には戦前から因縁があった。${prior.map((r) => `${yr(r.t)}年、${line(r)}。`).join("")}` : "両国の間に、これ以前の衝突や条約は伝わっていない。");
    const before = warsOf(a).filter((x) => x.startedAt < w.startedAt);
    if (before.length) out.push("", `${L(a)}はそれまでに${before.length}度の戦争を経ていた（直前は${L(before.at(-1).id)}）。`);
    const sa = annal(a, y0), sb = annal(b, y0);
    if (sa?.pop && sb?.pop) out.push("", `開戦の頃の人口は${L(a)}が${about(sa.pop)}、${L(b)}が${about(sb.pop)}と伝わる。${sa.pop > sb.pop * 1.5 ? `国力の差はおよそ${(sa.pop / sb.pop).toFixed(1)}倍であった。` : sb.pop > sa.pop * 1.5 ? "攻める側が人の数で劣る戦いであった。" : "両国の人の数は大きく違わなかった。"}`);
    out.push("", "## 経過", "");
    const years = uniq(log.map((x) => yr(x.at)).concat(bt.map((r) => yr(r.t)))).sort((x, y) => x - y);
    for (const y of years) {
      const xs = log.filter((x) => yr(x.at) === y), bs = bt.filter((r) => yr(r.t) === y), supply = xs.filter((x) => x.kind === "supply").length, sieges = xs.filter((x) => x.kind === "siege").length;
      let t = "";
      if (bs.length) t += `${jn(bs.map((r) => `${r.facts.name}（${L(r.facts.winnerStateId)}の勝ち）`))}が戦われた。`;
      for (const r of rec) if (r.kind === "territory_occupied" && yr(r.t) === y) t += `${r.title}。`;
      if (sieges) t += "城を囲んだが落とせなかった。";
      if (supply) t += supply === 1 ? "補給が続かず進撃を断念した。" : `補給の途絶で進撃の断念が${supply}度に及んだ。`;
      if (xs.some((x) => x.kind === "winter")) t += "冬には両軍が足を止めた。";
      if (t) out.push(`**${y}年**　${t}`, "");
    }
    if (end != null) {
      out.push("## 終戦と講和", "");
      const cap = rec.find((r) => r.kind === "capitulated"), peace = rec.find((r) => r.kind === "peace_signed");
      out.push(`${yr(end)}年に終わった（${OUT[w.outcome] ?? "結末は不詳"}）。${cap ? `${line(cap)}。${cap.why ? `伝えられる理由は「${cap.why}」である。` : ""}` : ""}${peace ? `${line(peace)}。` : ""}`);
      for (const r of of(a).filter((r) => ["vassalized", "conquest", "state_merged"].includes(r.kind) && r.facts.warId === w.id)) out.push("", `${line(r)}。`);
    }
    const supplyAll = log.filter((x) => x.kind === "supply").length;
    if (end != null && (supplyAll >= 3 || failed)) out.push("", "## 評価の手がかり", "", `経過には補給の失敗が${supplyAll}度記されている。${failed ? "講和で得るものがなかった事情を直接述べた史料はない。" : ""}`);
    out.push("", "## 史料と異説", "", ...accountText(w));
    const later = warsOf(a).find((x) => x.startedAt > w.startedAt && foe(x, a) === b), merged = of(a).find((r) => r.kind === "state_merged" && r.t > w.startedAt && r.participants.some((p) => p.entityId === b));
    if (later || merged) out.push("", "## その後", "", (later ? `両国は${yr(later.startedAt)}年に再び戦った（${L(later.id)}）。` : "") + (merged ? `${yr(merged.t)}年、${linkEvent(merged, merged.title)}。` : ""));
    yield file(w.id, out);
  }

  // ---- 国
  for (const s of states) {
    const ev = of(s.id), ya = yr(s.formedAt), alive = s.alive, yb = alive ? civ.date.year : yr(s.dissolvedAt), ws = warsOf(s.id), rs = s.reigns ?? [], into = s.mergedInto;
    let lead = `${s.name}は、${alive ? `${ya}年に成り、今も続く国` : `${ya}年から${yb}年まで続いた国`}。`;
    if (rs.length) lead += `${rs.length}代の君主が伝わる。`;
    const houses = uniq(rs.map((g) => g.house).filter(Boolean)); if (houses.length === 1 && rs.length > 2) lead += `君主の家は${houses[0]}で一貫した。`;
    if (ws.length) lead += `${ws.length}度の戦争を戦った。`;
    if (!alive && into) lead += `最後は${L(into)}に統合された。`;
    const out = [lead, ""];
    const cuts = [];
    if (rs[0]?.to != null) cuts.push([yr(rs[0].to), "建国の時代"]);
    for (const r of ev) if (["state_merged", "regime_change"].includes(r.kind) && r.facts.stateId === s.id && r.t !== s.dissolvedAt) { const y = yr(r.t); if (y - (cuts.at(-1)?.[0] ?? ya) >= 40 && yb - y >= 30) cuts.push([y, r.kind === "state_merged" ? `${S[r.facts.absorbed]?.name}併合までの時代` : `政変（${y}年）までの時代`]); }
    cuts.sort((a, b) => a[0] - b[0]); cuts.push([Math.max(yb, cuts.at(-1)?.[0] ?? ya), alive ? "現代まで" : "晩期と終焉"]);
    const periods = []; let from = ya; for (const [to, label] of cuts) { if (to >= from) periods.push([label, from, to]); from = to; }
    out.push("## 時代区分", "", "| 時期 | 名称 |", "|---|---|", ...periods.map(([n, a, b]) => `| ${span(a, b)} | ${n} |`), "");
    for (const [n, a, b] of periods) {
      const last = b === yb, e = ev.filter((r) => yr(r.t) >= a && (yr(r.t) < b || (last && yr(r.t) <= b)));
      out.push(`## ${n}（${span(a, b)}）`, "");
      const rr = rs.filter((g) => yr(g.from) < b && (g.to == null || yr(g.to) >= a));
      const p0 = annal(s.id, a + 3), p1 = annal(s.id, b - 1);
      let t = rr.length ? `君主は${jn(rr.map((g) => L(g.figureId, g.name)))}。` : "";
      if (p0?.pop && p1?.pop) t += `人口は${about(p0.pop)}から${about(p1.pop)}へ${p1.pop > p0.pop * 1.3 ? "大きく増えた" : p1.pop < p0.pop * 0.85 ? "減った" : "ほぼ保たれた"}。`;
      t += condition(s.id, a, b);
      if (t) out.push(t, "");
      const w_ = ws.filter((w) => yr(w.startedAt) >= a && (yr(w.startedAt) < b || (last && yr(w.startedAt) <= b)));
      const joined = e.filter((r) => r.kind === "group_joined_state").length, merges = e.filter((r) => r.kind === "state_merged" && r.facts.stateId === s.id);
      let bg = "";
      if (w_.length) bg += `この時期には${w_.length}度の戦争があった（${jn(w_.map((w) => L(w.id)))}）。`;
      if (joined) bg += `${joined}の集団が国に加わった。`;
      for (const r of merges) bg += `${yr(r.t)}年、${linkEvent(r, r.title)}。`;
      for (const r of e.filter((r) => r.kind === "regime_change" && r.facts.stateId === s.id)) bg += `${yr(r.t)}年、${linkEvent(r, r.title)}。`;
      if (bg) out.push(bg, "");
      const done = uniq(e.filter((r) => r.kind === "national_action" && r.title.includes("成し遂げた")).map((r) => quoted(r.title)).filter(Boolean));
      const trade = e.filter((r) => r.kind === "trade_route_opened").length, cut = e.filter((r) => r.kind === "trade_cut").length, dis = uniq(e.filter((r) => r.kind === "disaster_struck").map((r) => r.participants[0]?.entityId));
      let soc = "";
      if (done.length) soc += `内政では${jn(done.slice(0, 6).map((x) => `「${x}」`))}${done.length > 6 ? `など${done.length}の事業` : ""}が成った。`;
      if (trade || cut) soc += `交易の道は${trade}度開かれ、${cut}度途絶えた。`;
      if (dis.length) soc += `大きな災害は${dis.length}度記録される${dis.some((id) => page.has(id)) ? `（うち広域のものは${jn(dis.filter((id) => page.has(id)).slice(0, 3).map((id) => L(id, page.get(id).title)))}）` : ""}。`;
      if (soc) out.push(soc, "");
      const sits = uniq(e.map((r) => eventOfRec.get(r.eventId)).filter((id) => id?.startsWith("sit:")));
      if (sits.length) out.push(`この時代の騒ぎとして、${jn(sits.map((id) => L(id, page.get(id).title)))}が伝わる。`, "");
    }
    const soc_ = societyOf(s, ev); if (soc_.length) out.push(`## 人びとと経済${alive ? "" : "（残る記録から）"}`, "", ...soc_, "");
    // 社会と文化
    const laws = Object.entries(s.laws ?? {}).map(([c, v]) => [LAWS[c]?.[v.id]?.ja, yr(v.since)]).filter(([n]) => n);
    const things = lore.filter((x) => x.stateId === s.id);
    const made = things.filter((x) => ["building", "book", "school", "work", "relic", "legend"].includes(x.type)), feasts = things.filter((x) => x.type === "festival");
    if (laws.length || made.length || (s.regimeHistory ?? []).length) {
      out.push("## 社会と文化", "");
      out.push(`政体は${regimeJa(s)}。${(s.regimeHistory ?? []).map((h) => `${yr(h.at)}年に改まった。`).join("")}`, "");
      if (laws.length) out.push(`${alive ? "今" : "末期"}の法と制度は${jn(laws.map(([n, y]) => `${n}（${y}年から）`))}。`, "");
      if (made.length) out.push("この国が生んだもの:", "", ...made.map((x) => `- ${yr(x.bornAt)}年　**${x.name}**${x.record ? `　${x.record}` : ""}`), "");
      if (feasts.length) out.push(`祝祭には${jn(feasts.map((x) => x.name))}がある。`, "");
    }
    const foes = new Map(); for (const w of ws) { const f = foe(w, s.id); if (!foes.has(f)) foes.set(f, []); foes.get(f).push(w); }
    const rivals = [...foes].filter(([, x]) => x.length >= 2);
    if (rivals.length) out.push("## 宿敵", "", ...rivals.map(([f, x]) => `- ${L(f)}　${x.length}度戦った（${jn(x.map((w) => L(w.id)))}）`), "");
    if (rs.length) out.push("## 歴代の君主", "", "| 代 | 名 | 在位 |", "|---:|---|---|", ...rs.map((g) => `| ${g.seq} | ${L(g.figureId, g.name).replace("|", "\\|")} | ${g.to == null ? `${yr(g.from)}年〜` : span(yr(g.from), yr(g.to))} |`), "");
    if (ws.length) out.push("## 戦争", "", "| 戦争 | 年 | 相手 | 結末 |", "|---|---|---|---|", ...ws.map((w) => `| ${L(w.id).replace("|", "\\|")} | ${yr(w.startedAt)} | ${L(foe(w, s.id)).replace("|", "\\|")} | ${w.endedAt == null ? "継続中" : won(w, s.id) ? "勝利" : w.outcome === "aggressor_victory" || w.outcome === "defender_victory" ? "敗北" : "和睦"} |`), "");
    if (!alive && into) {
      const me = annal(s.id, yb - 2), it = annal(into, yb);
      out.push("## 終焉", "", `${yb}年、${L(into)}に統合された。${me?.pop && it?.pop ? `直前の人口は${s.name}が${about(me.pop)}、${S[into]?.name}が${about(it.pop)}。` : ""}事情を直接述べた史料は伝わらない。`);
    }
    yield file(s.id, out);
  }

  // ---- 人物
  for (const id of people) {
    const f = figOf(id) ?? {}, ru = rulers.get(id), p = f.persona ?? {}, mine = of(id), out = [];
    const s = ru?.s ?? S[f.stateId], g = ru?.g;
    let lead = g ? `${g.name}は、${L(s.id)}の${g.seq === 1 ? "初代" : `第${g.seq}代`}の${g.title ?? "君主"}（在位${g.to == null ? `${yr(g.from)}年〜` : span(yr(g.from), yr(g.to))}）。` : `${f.name}は、${s ? `${L(s.id)}の` : ""}人物。`;
    out.push(lead, "", "## 生い立ち", "");
    let t = f.bornAt != null ? (f.bornAt < 0 ? `暦の始まる${Math.round(-f.bornAt / 12)}年前に生まれた。` : `${yr(f.bornAt)}年に生まれた。`) : "生年は伝わらない。";
    if (p.place?.name) t += `${p.place.name}の人という。`;
    if (UPBRINGING[p.upbringing]) t += `${UPBRINGING[p.upbringing].ja}で育ったと伝わる。`;
    if (p.study?.length) t += `若くして${jn(p.study)}を学んだ。`;
    if (p.interests?.length) t += `${jn(p.interests)}を好んだという。`;
    if (f.traits?.length) t += `人物評には「${jn(f.traits.map(traitJa))}」の語がある。`;
    if (f.bonds?.wish) t += `願いは${f.bonds.wish}、恐れは${f.bonds.fear}であったともいう。`;
    out.push(t, "");
    if (g) {
      const e = of(s.id).filter((r) => r.t >= g.from && r.t <= (g.to ?? Infinity)), ws = warsOf(s.id).filter((w) => w.startedAt >= g.from && w.startedAt <= (g.to ?? Infinity));
      const head = out.length; out.push("## 治世", "");
      const cond = condition(s.id, yr(g.from), g.to == null ? civ.date.year : yr(g.to)); if (cond) out.push(`治世の${cond}`, "");
      for (const w of ws) out.push(`${yr(w.startedAt)}年、${L(foe(w, s.id))}と戦端を開いた（${L(w.id)}）。${w.endedAt == null ? "" : `${yr(w.endedAt)}年に${won(w, s.id) ? "勝利した" : "終わった"}。`}`);
      const joined = e.filter((r) => r.kind === "group_joined_state").length, done = uniq(e.filter((r) => r.kind === "national_action" && r.title.includes("成し遂げた")).map((r) => quoted(r.title)).filter(Boolean)), sits = uniq(e.map((r) => eventOfRec.get(r.eventId)).filter((x) => x && (x.startsWith("sit:") || events.find((v) => v.id === x)?.stateId === s.id)));
      if (joined) out.push("", `在位のうちに${joined}の集団が国に加わった。`);
      if (done.length) out.push("", `完成させた事業は${jn(done.map((x) => `「${x}」`))}。`);
      if (sits.length) out.push("", `治世の出来事: ${jn(sits.map((x) => L(x, page.get(x).title)))}。`);
      const made = lore.filter((x) => x.stateId === s.id && x.bornAt >= g.from && x.bornAt <= (g.to ?? Infinity) && ["building", "relic", "book", "school"].includes(x.type));
      if (out.length === head + 2) out.length = head;
      if (made.length) out.push("", "## 遺したもの", "", ...made.map((x) => `- **${x.name}**${x.deaths ? `　工事で${x.deaths}人が命を落としたと伝わる` : ""}`));
      if (g.to != null) {
        const nx = (s.reigns ?? []).find((x) => x.seq === g.seq + 1);
        out.push("", "## 死と継承", "", `${yr(g.to)}年に${g.end === "死去" || f.diedAt != null ? `${p.end?.place ?? ""}で没した` : "位を退いた"}。${p.end?.burialPlace ? `墓は${p.end.burialPlace}にある。` : ""}${nx ? `跡は${L(nx.figureId, nx.name)}が継いだ。` : ""}`);
      }
    } else if (mine.length) out.push("## 足跡", "", ...mine.map((r) => `- ${yr(r.t)}年　${line(r)}`));
    const kin = uniq([...(f.parents ?? []), ...(f.children ?? [])]).filter((x) => figOf(x));
    if (kin.length) out.push("", "## 血縁", "", ...kin.map((x) => `- ${(f.parents ?? []).includes(x) ? "親" : "子"}: ${L(x)}`));
    yield file(id, out);
  }

  // ---- 出来事
  for (const x of events) {
    const r = x.recs[0], out = [];
    if (x.kind === "sit") {
      const s = S[x.stateId], k = quoted(r.title), starts = x.recs.filter((e) => e.facts.stage === 0), end = yr(x.recs.at(-1).t);
      out.push(`${span(yr(r.t), end)}に${L(s.id)}で起きた「${k}」をめぐる一連の出来事。${starts.length > 1 ? `同じ騒ぎが${starts.length}度くり返された。` : ""}`, "");
      if (r.facts.text) out.push("## 発端", "", r.facts.text, "");
      out.push("## 経過", "", ...x.recs.map((e) => `- ${yr(e.t)}年　${e.title.replace(/^.*?」(（.+?）)?: ?/, "$1 ").trim()}`));
    } else if (x.kind === "merge") {
      const big = r.facts.stateId, small = r.facts.absorbed, y = yr(r.t), a = annal(big, y), b = annal(small, y - 1);
      out.push(`${y}年、${L(small)}が${L(big)}に統合された。`, "", "## 背景", "");
      if (r.why) out.push(`記録は事情を「${r.why}」と伝える。`);
      if (a?.pop && b?.pop) out.push("", `直前の人口は${S[big]?.name}が${about(a.pop)}、${S[small]?.name}が${about(b.pop)}。`);
      const ws = wars.filter((w) => w.startedAt < r.t && [w.aggressor, w.defender].includes(big) && [w.aggressor, w.defender].includes(small));
      if (ws.length) out.push("", `両国は過去に${ws.length}度戦っている（${jn(ws.map((w) => L(w.id)))}）。`);
    } else if (x.kind === "regime") {
      const id = r.facts.stateId ?? x.stateId;
      out.push(`${r.title}。${yr(r.t)}年のことである。`, "", "## 背景", "");
      const omens = of(id).filter((e) => e.kind === "regime_omen" && e.t <= r.t && r.t - e.t <= 240);
      out.push(omens.length ? omens.map((e) => `${yr(e.t)}年、${e.title}。${e.why ? `${e.why}。` : ""}`).join("\n\n") : "前ぶれを伝える記録はない。");
    } else {
      out.push(`${r.title}。`, "", "## 被害を受けた国", "", ...uniq(x.recs.flatMap((e) => e.participants.map((p) => p.entityId)).filter((id) => S[id])).map((id) => `- ${L(id)}`));
    }
    yield file(x.id, out);
  }

  // ---- 年表（全件。100 年ごと）
  const century = new Map(); for (const r of R) { const c = Math.floor(yr(r.t) / COUNT_PER_CENTURY); if (!century.has(c)) century.set(c, []); century.get(c).push(r); }
  const eras = [];
  for (const [c, rs] of [...century].sort((a, b) => a[0] - b[0])) {
    const title = `年表 ${c * 100}〜${c * 100 + 99}年`; eras.push(title);
    const out = [`# ${title}`, ""]; let y = null;
    for (const r of rs) { if (yr(r.t) !== y) { y = yr(r.t); out.push("", `## ${y}年`, ""); } out.push(`- ${line(r)}`); }
    yield { path: `${root}/年表/${title}.md`, data: out.join("\n") + "\n", kind: "年表" };
  }
  const list = (folder) => [...page.values()].filter((p) => p.folder === folder).map((p) => `- [[${p.title}]]`);
  if (others.length) yield { path: `${root}/人物一覧.md`, kind: "index", data: ["# 人物一覧", "", "記事を立てるほどの記録がない人びと。", "", ...others.map((id) => { const f = figOf(id), r = of(id)[0]; return `- ${f.name}　${yr(r.t)}年　${line(r)}`; })].join("\n") + "\n" };
  yield { path: `${root}/はじめに.md`, kind: "index", data: [`# ${worldName}`, "", `${civ.date.year}年までの記録。`, "", "## 国", "", ...list("国"), "", "## 戦争", "", ...list("戦争"), "", "## 出来事", "", ...list("出来事"), "", "## 人物", "", ...(others.length ? ["- [[人物一覧]]"] : []), ...list("人物"), "", "## 年表", "", ...eras.map((e) => `- [[${e}]]`), ""].join("\n") };
}
