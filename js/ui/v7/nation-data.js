// v7.5 A (E-4・E-5): 国家ページのデータ項目（実在の国の wiki の「基礎データ」に近い項目。文章は除く。世界のデータから計算できるものだけ）と、
//   出来事の 2 つの一覧（国家運営／その他＝使節・日食・祭礼など）。読むだけ。比較表は docs/handoff/NATION_PAGE_GAP.md。
import { h, n0, colorOf } from "../v6/common.js";
import { S } from "../v6/store.js";
import { totalPower } from "../../core/wcde/power.js";
import { civ } from "./panels-common.js";
import { H3, Mut } from "./ui.js";
import { territoryOf } from "../../core/civ/population.js";
import { provinceNameOf } from "../../core/wcde/domains/regions.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import { openPerson, personLink } from "./person-view.js";
import { stateEvents, eventList } from "./chain-view.js";
import { capitalCell, jumpToCapital } from "../v6/nav-a.js";
import { stateArticleOf } from "../../core/wcde/state-article.js";
import { polityJa } from "../v6/common.js";
import { aliveStates } from "../v6/store.js";
import { epithetOf, kinOf } from "../../core/civ/reigns.js";
import { encyclopediaEl } from "./encyclopedia.js";
import { royalEl } from "./royal.js";
import { linkArticles } from "./linkify.js";
import { nationExtrasEl } from "./chronicle-nation.js";

const yr = (mi) => (mi == null ? "—" : formatWorldDate(S.w, mi).split("年")[0] + "年");
let ownerCache = { mi: -1, map: null };
function ownerMap(c, world) { if (ownerCache.mi === c.monthIndex && ownerCache.map) return ownerCache.map; const m = new Map(); for (const g of Object.values(c.groups)) if (g.stateId) for (const x of g.cells ?? territoryOf(world, g.cell)) m.set(x, g.stateId); ownerCache = { mi: c.monthIndex, map: m }; return m; }
const top = (obj, n = 1) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
/** 国の基礎データ（行の配列。値が無いものは「—」） */
export function nationFacts(st) {
  const c = civ(), world = S.w.world, mine = Object.values(c.groups).filter((g) => g.stateId === st.id), cells = new Set();
  for (const g of mine) for (const x of g.cells ?? territoryOf(world, g.cell)) cells.add(x);
  const area = [...cells].reduce((a, x) => a + (world.cell.areaKm2[x] ?? 0), 0), sets = Object.values(c.settlements).filter((s) => s.name && mine.some((g) => g.id === s.groupId || g.settlementId === s.id)).sort((a, b) => b.pop - a.pop);
  const lang = {}, rel = {}; for (const g of mine) for (const co of g.cohorts ?? []) { lang[co.languageId ?? g.languageId] = (lang[co.languageId ?? g.languageId] ?? 0) + g.pop * co.share; rel[co.religionId ?? "none"] = (rel[co.religionId ?? "none"] ?? 0) + g.pop * co.share; }
  const owner = ownerMap(c, world), nb = new Set(); for (const x of cells) for (let k = world.mesh.neighborOffsets[x]; k < world.mesh.neighborOffsets[x + 1]; k++) { const o = owner.get(world.mesh.neighborIds[k]); if (o && o !== st.id) nb.add(o); }
  const allies = new Set(); for (const id of c.activeTreatyIds ?? []) { const t = c.treaties[id]; if (t?.type === "alliance" && (t.a === st.id || t.b === st.id)) allies.add(t.a === st.id ? t.b : t.a); }
  const blocs = Object.values(c.wcde?.alliances?.items ?? {}).filter((a) => (a.members ?? a.memberIds ?? []).some((m) => (m?.id ?? m) === st.id)).map((a) => a.name).filter(Boolean);
  const cap = capitalCell(c, st), leaders = Object.values(c.figures ?? {}).filter((f) => f.stateId === st.id && f.role === "leader").concat(Object.values(c.figArchive ?? {}).filter((f) => f.stateId === st.id && f.role === "leader").map((f) => ({ ...f, history: [{ at: f.bornAt ?? 0 }] }))).sort((a, b) => (a.history[0]?.at ?? 0) - (b.history[0]?.at ?? 0)); // v7.5.1: 台帳から消えた為政者も、要約から人物ページを開ける
  const nameOf = (id) => c.states[id]?.name ?? "—", capSet = c.settlements[c.groups[st.capitalGroupId]?.settlementId];
  return { c, cells, area, sets, mine, cap, nb: [...nb], allies: [...allies], blocs, leaders, capSet, lang: top(lang)[0], rel: top(rel)[0], nameOf };
}
const kvEl = (k, v, title) => h("div", { class: "v-kvr", title }, h("span", { class: "v-mut" }, k), h("b", {}, v ?? "—"));
const kv = (k, v, title) => h("div", { class: "v-kvr", title }, h("span", { class: "v-mut" }, k), h("b", {}, v ?? "—"));
/** 国の記事（概要・歴史・政治・軍事と外交・社会）。画面側で事実を集めて、文章は core/wcde/state-article.js が作る */
function nationArticle(st, F) {
  const c = F.c, now = c.date?.year ?? 0, yOf = (mi) => (mi == null ? null : +formatWorldDate(S.w, mi).split("年")[0].replace(/\D/g, "")), A = aliveStates();
  const wars = Object.values(c.wars ?? {}).filter((w) => [...w.sides.a, ...w.sides.d].includes(st.id)), act = wars.filter((w) => w.status === "active"), done = wars.filter((w) => w.status !== "active");
  const won = done.filter((w) => (w.sides.a.includes(st.id) && w.outcome === "aggressor_victory") || (w.sides.d.includes(st.id) && w.outcome === "defender_victory")).length, lost = done.filter((w) => (w.sides.a.includes(st.id) && w.outcome === "defender_victory") || (w.sides.d.includes(st.id) && w.outcome === "aggressor_victory")).length;
  const foeName = (w) => c.states[w.sides.a.includes(st.id) ? w.aggressor === st.id ? w.defender : w.defender : w.aggressor]?.name ?? "敵国";
  const pw = A.map((x) => [x.id, (() => { try { return totalPower(c, x); } catch { return 0; } })()]).sort((a, b) => b[1] - a[1]), prank = pw.findIndex(([id]) => id === st.id) + 1;
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0), shares = (o, nameOf) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ name: nameOf(id), share: v / Math.max(1, total(o)) }));
  const lang = {}, rel = {}, cul = {}; for (const g of F.mine) for (const co of g.cohorts ?? []) { const w = g.pop * co.share; lang[co.languageId ?? g.languageId] = (lang[co.languageId ?? g.languageId] ?? 0) + w; rel[co.religionId ?? "none"] = (rel[co.religionId ?? "none"] ?? 0) + w; cul[co.cultureId ?? g.cultureId] = (cul[co.cultureId ?? g.cultureId] ?? 0) + w; }
  const dep = c.dependencies ?? c.wcde?.dependencies ?? {}, ov = Object.values(dep).find((x) => x?.vassal === st.id || x?.dependent === st.id), over = ov ? c.states[ov.overlord ?? ov.lord]?.name : null;
  const leaders = F.leaders.map((f) => ({ name: f.name, from: yOf(f.history?.[0]?.at ?? f.bornAt), to: f.diedAt != null ? yOf(f.diedAt) : null })).filter((x) => x.from != null);
  const events = stateEvents(c, st.id, "affairs", { years: 600, limit: 120 }).filter((e) => e.date?.year != null).map((e) => ({ year: e.date.year, title: e.title, im: e.im ?? 1 }));
  return stateArticleOf({
    id: st.id, name: st.name, nowYear: now, polityJa: polityJa(st.polity), regimeJa: st.regimeName ?? null, formedYear: yOf(st.formedAt), capName: F.capSet?.name ?? null, pop: st.pop, area: F.area, density: F.area ? st.pop / F.area : null,
    langTop: Object.keys(lang).length ? c.languages[shares(lang, (x) => x)[0]?.name]?.name ?? null : null, relTop: shares(rel, (id) => (id === "none" ? "無宗教" : c.religions[id]?.name ?? "—")), cultTop: shares(cul, (id) => c.cultures[id]?.name ?? "—"),
    curLeader: leaders.at(-1) && F.leaders.at(-1)?.diedAt == null ? leaders.at(-1) : null, leaders, stability: st.stability, laws: st.lawNames ?? null,
    powerRank: prank || null, nStates: A.length, army: st.army, activeWars: act.map((w) => ({ foe: foeName(w), since: yOf(w.startedAt) })), warCount: done.length || null, wonCount: won, lostCount: lost, overlord: over, vassals: null,
    blocs: F.blocs, allies: F.allies.map(F.nameOf), nb: F.nb.map(F.nameOf), biggest: F.sets[0] ? { name: F.sets[0].name, pop: F.sets[0].pop } : null, cityCount: F.sets.length, techN: Object.keys(st.techAdopted ?? {}).length, treasury: st.treasury, events,
  });
}
export function nationData(st) {
  const F = nationFacts(st), c = F.c, civName = (id) => c.languages[id]?.name ?? "—", relName = (id) => (id === "none" ? "無宗教" : c.religions[id]?.name ?? "—");
  const link = (id) => h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); S.hooks.select?.(id); } }, F.nameOf(id));
  const rows = [
    kvEl("首都", F.capSet?.name ? h("a", { href: "#", class: "lk", title: "地図でこの都市へ移る", onclick: (e) => { e.preventDefault(); jumpToCapital(c, st); } }, F.capSet.name) : "—"), kv("首都の地方", F.cap != null ? provinceNameOf({ civ: c, world: S.w.world }, F.cap) : "—"),
    kv("最大都市", F.sets[0] ? `${F.sets[0].name}（${n0(F.sets[0].pop)} 人）` : "—"), kv("主要都市", F.sets.slice(0, 5).map((s) => s.name).join("・") || "—"),
    kv("公用語（最も多い言語）", F.lang ? civName(F.lang[0]) : "—"), kv("主な宗教", F.rel ? relName(F.rel[0]) : "—"),
    kv("建国", yr(st.formedAt)), kv("兵力", n0(st.army)), kv("領域の区画数", n0(F.cells.size)),
  ];
  const nbEl = h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "隣国"), h("b", {}, ...(F.nb.length ? F.nb.flatMap((id, i) => [i ? "・" : "", link(id)]) : ["—"]))),
    alEl = h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "同盟"), h("b", {}, ...(F.allies.length || F.blocs.length ? [...F.blocs, ...F.allies.map((id) => F.nameOf(id))].join("・") : "—"))),
    ldEl = st.reigns?.length ? reignTable(st)
      : h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "歴代の元首"), h("b", {}, ...(F.leaders.length ? F.leaders.slice(-12).flatMap((f, i) => [i ? "・" : "", personLinkEl(f)]) : ["—"])));
  const reigns = ldEl;
  const royal = linkArticles(h("div", {}, royalEl(st, S.w.civ, yr, h), nationExtrasEl(st, S.w.civ, yr, h, (i) => [S.w.world.cell.lon[i], -S.w.world.cell.lat[i]])));
  const book = encyclopediaEl(S.w.civ, st.id, yr, h, S.w.world);
  // 同じ日付・同じ題の出来事は 1 件にまとめる（同じ文が何行も並ばないように）
  const uniq = (xs) => { const seen = new Set(); return xs.filter((e) => { const k = `${e.date?.year}.${e.date?.month}|${e.title}`; if (seen.has(k)) return false; seen.add(k); return true; }); };
  const aff = uniq(stateEvents(c, st.id, "affairs", { years: 25, limit: 40 })).slice(0, 20), amb = uniq(stateEvents(c, st.id, "ambient", { years: 25, limit: 30 })).slice(0, 15);
  const page = (...n) => h("div", { class: "v-ndata" }, ...n);
  const art = nationArticle(st, F).map((sec) => [["政治", "社会"].includes(sec.title) ? "政治と社会" : sec.title, [page(H3(sec.title), ...sec.paras.map((t) => h("p", { class: "v-art-p" }, t)))]]);
  return [
    ...art,
    ["概要", [page(H3("国の基礎データ"), h("div", { class: "v-kv2" }, ...rows, nbEl, alEl))]],
    ["元首と王家", [page(reigns, royal)]],
    ["歴史", [page(book)]],
    ["出来事", [page(H3("国家運営の出来事"), eventList(c, aff, "最近の出来事はありません（古い出来事は失われることがあります）"),
      h("details", { class: "v-fold" }, h("summary", {}, `その他の出来事（${amb.length} 件・使節・天文・祭礼など）`), eventList(c, amb, "ありません")))]],
  ];
}
/* 歴代為政者の表。行を押すと人物のページ。狭い画面では 1 人 1 枚のカードになる（css/nation.css） */
function reignTable(st) {
  const c = S.w.civ, cols = ["代", "添え名", "名前", "家", "続柄", "生年", "没年", "在位", "即位の経緯", "終わり方", "戦争", "元号・摂政"];
  const rows = st.reigns.map((r, i) => {
    const f = c.figures?.[r.figureId] ?? c.figArchive?.[r.figureId], until = r.to != null ? yr(r.to) : st.alive === false ? "滅亡" : "現在";
    const cells = [String(r.seq), epithetOf(r, c.monthIndex) || "—", f ? personLinkEl({ id: r.figureId, name: r.name }) : r.name, r.house ?? "—", kinOf(r, st.reigns[i - 1]), r.bornAt == null ? "—" : yr(r.bornAt), f?.diedAt == null ? "—" : yr(f.diedAt),
      `${yr(r.from)}〜${until}（${Math.floor(((r.to ?? c.monthIndex) - r.from) / 12)}年）`, r.how, r.end ?? "—", r.wars?.length ? `${r.wars.length}件` : "—", [r.era && `${r.era}元号`, r.regent && `${r.regent.title} ${r.regent.name}`].filter(Boolean).join("／") || "—"];
    return h("tr", f ? { onclick: (e) => { if (e.target.tagName !== "A") openPerson(r.figureId); }, style: "cursor:pointer" } : {}, ...cells.map((v, k) => h("td", { "data-label": cols[k] }, v)));
  });
  return h("div", { class: "v-reigns" }, h("div", { class: "v-mut" }, "歴代為政者"), h("table", {}, h("thead", {}, h("tr", {}, ...cols.map((t) => h("th", {}, t)))), h("tbody", {}, ...rows)));
}
function personLinkEl(f) { const a = h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); openPerson(f.id); } }, f.name); return a; }
export { personLink };
