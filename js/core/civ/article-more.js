/* 記事の種類ごとの節（6.5・7・8・13章）。材料のある節だけを足す */
import { battleCard, battlesOf, causesOf, warNames } from "./war-record.js";
import { h } from "./chron.js";
import { anecdote, crest, lastWords, motto, ordinal, placeLore, theories } from "./phrase.js";
import { TECH } from "./tech.js";
import { TRAITS } from "../wcde/corps.js";
import { officeJa } from "../wcde/regimes.js";

const n = (v) => Math.round(v ?? 0).toLocaleString("ja-JP");
const lines = (a) => a.filter(Boolean).map((x) => (Array.isArray(x) ? x : [x]));

export function moreSections(civ, ledger, x, when, add, world = null) {
  const r = x.raw ?? {}, ref = (i) => (ledger.has(i) ? { ref: i } : "不明");
  const mine = (t) => Object.values(civ.lore ?? {}).filter((l) => l.stateId === x.id && l.type === t);
  if (x.kind === "戦争") {
    const nmz = warNames(civ, r, when);
    add("呼び名の違い", lines([nmz.winner !== nmz.base && `勝った側: ${nmz.winner}`, nmz.loser !== nmz.base && `敗れた側: ${nmz.loser}`]));
    add("原因", causesOf(civ, r, when).map(([k, v]) => [`${k}: ${v}`]));
    add("会戦", battlesOf(r).filter((b) => b.notable).slice(-12).map((b) => [ref(`${r.id}:${b.id}`), `（${when(b.at)}）`]));
    add("戦後", lines([...(r.log ?? []).filter((e) => /peace|conference|capitulat|terms|treaty/.test(e.kind)).map((e) => `${when(e.at)} ${e.text}`), ...Object.values(civ.lore ?? {}).filter((l) => l.type === "memorial" && l.about === x.id).map((l) => [ref(l.id), `: ${l.record}`])]));
  }
  if (x.kind === "会戦") add("会戦の記録", lines(battleCard(civ, r.war, r.battle, when)));
  if (x.kind === "技術") add("広まり", lines(Object.values(civ.states).filter((s) => s.techAdopted?.[r.key] != null).map((s) => [ref(s.id), `（${when(s.techAdopted[r.key])}に採用）`])));
  if (x.kind === "国") stateSections(civ, x, r, when, add, ref, mine);
  if (x.kind === "人物") figureSections(civ, x, r, when, add, ref);
  if (x.kind === "町") townSections(civ, x, r, when, add, ref, world);
  if (x.kind === "家") {
    const no = ordinal(civ.houses, x.id);
    add("紋章", [[crest(no, "house")]]);
    add("家の言葉", [[motto(no, "house")]]);
    const parent = civ.houses?.[civ.figures?.[civ.figures?.[r.founderId]?.parents?.[0]]?.houseId];
    if (parent && parent.id !== x.id) add("分家", [[ref(parent.id), "から分かれた家"]]);
    const states = new Set(Object.values(civ.states).filter((s) => s.reigns?.some((q) => civ.figures?.[q.figureId]?.houseId === x.id)).map((s) => s.id));
    const foes = new Map();
    for (const w of Object.values(civ.wars ?? {})) for (const [mineSide, other] of [["a", "d"], ["d", "a"]]) if (w.sides[mineSide].some((i) => states.has(i))) for (const i of w.sides[other]) { const hid = civ.figures?.[civ.states[i]?.reigns?.find((q) => q.from <= w.startedAt && (q.to == null || q.to >= w.startedAt))?.figureId]?.houseId; if (hid && hid !== x.id) foes.set(hid, (foes.get(hid) ?? 0) + 1); }
    add("仇の家", [...foes].filter(([, c]) => c >= 2).map(([i, c]) => [ref(i), `（${c}度戦った）`]));
    add("家宝", Object.values(civ.lore ?? {}).filter((l) => l.type === "relic" && l.owners.some((o) => [...states].includes(o.state))).slice(-8).map((l) => [ref(l.id)]));
  }
  if (r.type) loreSections(civ, x, r, when, add, ref);
}

function stateSections(civ, x, st, when, add, ref, mine) {
  const cap = civ.groups[st.capitalGroupId], town = civ.settlements?.[cap?.settlementId], series = st.series ?? [];
  const origin = mine("legend")[0]?.legend, sno = ordinal(civ.states, x.id);
  const early = x.events.filter((e) => Math.abs((civ.monthIndex - ((civ.date.year - e.date.year) * 12 + civ.date.month - e.date.month)) - st.formedAt) <= 120);
  add("建国の事情と伝説", lines([`記録: ${when(st.formedAt)}に建国された。`, origin && `言い伝え: ${origin}`, early.length > 1 ? `後世の研究: 建国から10年ほどの出来事は${early.length}件が伝わり、最も古いのは「${early[0].title}」。` : `後世の研究: 建国のころを伝える出来事の記録はほとんどない。`]));
  add("国号の意味と変遷", lines([st.nameBase && `国号は「${st.nameBase}」にもとづく。`, x.names.length > 1 && x.names.join(" → ")]));
  add("紋章と旗", [[st.flag?.colors ? `旗の色: ${[].concat(st.flag.colors).join("・")}` : `${crest(sno, "flag")}を描いた旗`]]);
  if (town) add("都", [["都は", ref(town.id), "。"]]);
  add("領土と人口と富の推移", series.slice(-20).map((s) => [`${when(s.at)}: 領域${s.cells.length}区画、人口 約${n(s.pop)}人、国庫 ${n(s.treasury)}`]));
  add("制度と法", lines([`政体: ${{ tribal: "部族", chiefdom: "首長国", theocracy: "神権政", kingdom: "王国", republic: "共和国", empire: "帝国" }[st.polity] ?? st.polity}`, st.offices?.length && `役職: ${st.offices.map((o) => `${officeJa(o.id)}（${o.holder?.name ?? "空席"}）`).join("、")}`]));
  add("政府の首班", (st.premiers ?? []).slice(-20).map((p) => [`${p.seq}代 ${p.name}（${when(p.from)}〜${p.to == null ? "" : when(p.to)}）`]));
  add("併せ名乗る称号", (st.extraTitles ?? []).map((t) => [`${t.title}（${when(t.at)}から）`]));
  add("戦争", Object.values(civ.wars ?? {}).filter((w) => [...w.sides.a, ...w.sides.d].includes(x.id)).slice(-30).map((w) => [ref(w.id), `（${when(w.startedAt)}）`]));
  add("家", [...new Set((st.reigns ?? []).map((q) => civ.figures?.[q.figureId]?.houseId).filter(Boolean))].map((i) => [ref(i)]));
  const groups = Object.values(civ.groups).filter((g) => g.stateId === x.id), tally = (key, dict) => { const m = new Map(); for (const g of groups) for (const c of g.cohorts ?? []) if (c[key]) m.set(c[key], (m.get(c[key]) ?? 0) + (c.pop ?? c.share ?? 1)); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).filter(([i]) => dict?.[i]).map(([i]) => [ref(i)]); };
  add("宗教", tally("religionId", civ.religions)); add("言語", tally("languageId", civ.languages));
  add("隣国との関係史", Object.entries(st.relations ?? {}).filter(([i]) => civ.states[i]).slice(0, 12).map(([i, v]) => { const w = Object.values(civ.wars ?? {}).filter((q) => [...q.sides.a, ...q.sides.d].includes(i) && [...q.sides.a, ...q.sides.d].includes(x.id)).length, val = typeof v === "number" ? v : v?.value ?? v?.score; return [ref(i), `: 戦争${w}回${Number.isFinite(val) ? `、今の関係 ${Math.round(val)}` : ""}`]; }));
  add("知っている世界", Object.entries(st.known ?? {}).filter(([i]) => civ.states[i]).slice(0, 30).map(([i, k]) => (k.level === "伝聞" ? [`伝聞: 「${k.name}」という国。${k.rumor}`] : [ref(i), `（${when(k.at)}から接触${k.was ? `。それ以前は「${k.was}」と呼ばれていた` : ""}）`])));
  if (st.alive === false) add("滅亡とその後", lines([`${when(st.dissolvedAt ?? civ.monthIndex)}に滅んだ。`, st.mergedInto && ["のちに", ref(st.mergedInto), "に組み込まれた。"]]));
}

function figureSections(civ, x, f, when, add, ref) {
  const no = ordinal(civ.figures, x.id), st = civ.states[f.stateId], end = f.diedAt ?? civ.monthIndex, p = f.persona ?? {}, b = f.bonds;
  const during = x.events.filter((e) => e.date);
  add("出自", lines([f.parents?.length && ["親: ", ref(f.parents[0])], civ.houses?.[f.houseId] && ["家: ", ref(f.houseId)], st && ["国: ", ref(st.id)]]));
  const young = during.filter((e) => e.date.year * 12 + e.date.month - 1 < f.bornAt + 300);
  add("若き日", young.slice(0, 6).map((e) => [`${e.date.year}年 ${e.title}`]));
  const wars = Object.values(civ.wars ?? {}).filter((w) => [...w.sides.a, ...w.sides.d].includes(f.stateId) && w.startedAt <= end && (w.endedAt ?? end) >= (f.bornAt ?? 0) + 216);
  const lost = wars.filter((w) => (w.outcome === "aggressor_victory" && w.sides.d.includes(f.stateId)) || (w.outcome === "defender_victory" && w.sides.a.includes(f.stateId)));
  add("事績", during.slice(-8).map((e) => [`${e.date.year}年 ${e.title}`]));
  add("敗北", lost.map((w) => [ref(w.id), "に敗れた時代を生きた"]));
  const traits = (f.traits ?? []).map((t) => TRAITS[t]?.ja).filter(Boolean);
  add("性格", lines([traits.length && traits.join("、"), p.interests?.length && `好んだもの: ${p.interests.join("、")}`]));
  if (b) {
    add("人間関係", lines([b.patron && ["恩人: ", ref(b.patron)], b.foe && ["仇: ", ref(b.foe)], b.teacher && ["師: ", ref(b.teacher)], b.friend && ["友: ", ref(b.friend)]]));
    add("望みと恐れ", lines([`望み: ${b.wish}`, `恐れ: ${b.fear}`]));
  }
  if (f.diedAt != null) {
    add("最期", [[`${when(f.diedAt)}、${Math.floor((f.diedAt - f.bornAt) / 12)}歳で没した。`]]);
    if (wars.some((w) => Math.abs((w.endedAt ?? end) - f.diedAt) < 12)) add("最期の諸説", theories(no, "death").map((t) => [t]));
    const reign = st?.reigns?.find((q) => q.figureId === x.id);
    if (reign) { // 評価は治世の事実を並べる
      const years = Math.floor(((reign.to ?? civ.monthIndex) - reign.from) / 12), mineWars = wars.filter((w) => w.startedAt <= (reign.to ?? civ.monthIndex) && (w.endedAt ?? civ.monthIndex) >= reign.from), beaten = mineWars.filter((w) => lost.includes(w)).length;
      add("死後の評価", [[`${years}年の治世で、戦争は${mineWars.length ? `${mineWars.length}度${beaten ? `、うち${beaten}度敗れた` : ""}` : "一度もなかった"}。${beaten * 2 > mineWars.length ? "敗れた君主として語られがちである。" : years >= 25 ? "世の長さそのものが記憶に残った。" : years < 5 ? "何を成そうとしたかは、伝わるものが少ない。" : mineWars.length > beaten ? "戦を耐え抜いた人として名が出る。" : "穏やかな世の人として名が出る。"}`]]);
    }
    add("伝えられる言葉", [[`「${lastWords(no, "last")}」（言い伝え）`]]);
  }
  if (h(x.id, "anec") % 2 === 0 && b) add("逸話", [[anecdote(no, "anec")]]);
}

function townSections(civ, x, t, when, add, ref, world) {
  const g = civ.groups[t.groupId], cell = g?.cell, name = x.name, no = ordinal(civ.settlements, x.id), P = placeLore(world, cell, no);
  if (P) add("名の意味と異名", lines([`言い伝え: 名は「${P.meaning}」を指すという。`, `異名: ${P.nickname}`]));
  const founder = Object.values(civ.figures ?? {}).find((f) => f.stateId === g?.stateId && x.born != null && f.bornAt < x.born - 240 && (f.diedAt == null || f.diedAt > x.born));
  add("建設者", founder ? [["町ができたころの人では", ref(founder.id), "の名が伝わる。"]] : []);
  const pops = Object.values(civ.states).find((s) => s.capitalGroupId === t.groupId)?.series ?? [];
  add("人口の推移", lines([...pops.slice(-8).map((s) => `${when(s.at)}: 国全体で約${n(s.pop)}人`), `現在: 約${n(t.pop)}人`]));
  const sites = Object.values(civ.lore ?? {}).filter((l) => l.cell === cell && ["building", "holy"].includes(l.type));
  add("名所", sites.map((l) => [ref(l.id)]));
  if (P) add("産物と名物", [[`${P.land}の土地で、産物は${P.goods}。名物は${P.specialty}。`]]);
  add("出身者", Object.values(civ.figures ?? {}).filter((f) => f.persona?.place?.settlementId === x.id).slice(0, 12).map((f) => [ref(f.id)]));
  const layers = lines([...civ.events.filter((e) => e.location?.cell === cell).slice(-12).map((e) => `${e.date.year}年の層: ${e.title}`), ...sites.flatMap((l) => (l.history ?? []).map((q) => `${when(q.at)}の層: ${l.name}が${q.text}`))]);
  add("地層", layers);
  // 見聞録は、その町にある事実だけを、町ごとに違う順で書く
  const seen = [`人はおよそ${n(t.pop)}`, P && `土地は${P.land}。${P.warmth}`, P && `市には${P.goods}が並ぶ`, sites[0] && `${sites[0].name}を見上げた`, (civ.states[g?.stateId]?.warIds?.length ?? 0) > 0 && "どの戸口でも戦の話を聞いた", g?.stateId && civ.states[g.stateId]?.leader && `酒場では${civ.states[g.stateId].leader.name}の噂が出た`].filter(Boolean).map((s) => s.replace(/。$/, ""));
  const start = h(x.id, "walk") % seen.length, picked = [...seen.slice(start), ...seen.slice(0, start)].slice(0, 3);
  if (g) add("旅人の見聞録", [[`「${name}にて。${picked.join("。")}。」`]]);
}

function loreSections(civ, x, r, when, add, ref) {
  if (r.type === "building") add("建造の記録", lines([r.artisan && `匠: ${r.artisan}`, r.cost && `費用: 国庫${r.cost}`, r.completedAt && `完成: ${when(r.completedAt)}`, r.deaths && `工事の犠牲: ${r.deaths}人`, ...(r.history ?? []).map((q) => `${when(q.at)} ${q.text}`)]));
  if (r.type === "book") add("書物", lines([`題材: ${r.subject}／作者: ${r.author}`, r.gist, r.verse && `収められた詩（語り）: ${r.verse}`, r.school && ["学派: ", ref(r.school)], r.lost != null ? `${when(r.lost)}に失われた（${r.lostWhy}）` : `写本は${r.copies}部`]));
  if (r.type === "school") add("師弟の系譜", (r.heads ?? []).map((q) => [`${when(q.from)} ${q.name}${q.teacher ? `（${q.teacher}の弟子）` : "（開祖）"}`]));
  if (r.type === "work") add("語りの変化", (r.layers ?? []).map((q) => [`言い伝え（${when(q.at)}ごろから）: ${q.text}`]));
  if (r.type === "invention") add("発明と人", [[`${TECH[r.tech]?.name ?? "技術"}は${r.person}の名とともに伝わる。`]]);
  if (r.type === "prophecy") add("予言の行方", [[r.result ?? "まだ定まっていない"]]);
  if (r.type === "expedition") add("探検の記録", lines([`船${r.ships}隻・約${r.crew}人で出た。失われた船${r.lostShips}隻、帰らなかった者 約${r.missing}人。`, r.patron && `送り出した君主: ${r.patron}`]));
  if (r.type === "route") add("運んだもの", (r.carried ?? []).map((c) => [c]));
  if (r.fake) add("偽物の疑い", [[`${when(r.fake.at)}、${r.fake.by}が作った偽物が出回った。どれが本物か争われている。`]]);
}
