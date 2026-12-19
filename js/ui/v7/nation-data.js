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
const kv = (k, v, title) => h("div", { class: "v-kvr", title }, h("span", { class: "v-mut" }, k), h("b", {}, v ?? "—"));
export function nationData(st) {
  const F = nationFacts(st), c = F.c, civName = (id) => c.languages[id]?.name ?? "—", relName = (id) => (id === "none" ? "無宗教" : c.religions[id]?.name ?? "—");
  const link = (id) => h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); S.hooks.select?.(id); } }, F.nameOf(id));
  const rows = [
    kv("首都", F.capSet?.name ?? "—"), kv("首都の地方", F.cap != null ? provinceNameOf({ civ: c, world: S.w.world }, F.cap) : "—"),
    kv("面積", F.area ? `${n0(F.area)} km²` : "—"), kv("人口密度", F.area ? `${(st.pop / F.area).toFixed(1)} 人/km²` : "—", "人口 ÷ 面積"),
    kv("最大都市", F.sets[0] ? `${F.sets[0].name}（${n0(F.sets[0].pop)} 人）` : "—"), kv("主要都市", F.sets.slice(0, 5).map((s) => s.name).join("・") || "—"),
    kv("公用語（最も多い言語）", F.lang ? civName(F.lang[0]) : "—"), kv("主な宗教", F.rel ? relName(F.rel[0]) : "—"),
    kv("建国", yr(st.formedAt)), kv("国庫", n0(st.treasury)), kv("軍事力", n0((() => { try { return totalPower(c, st); } catch { return 0; } })()), "上部バー・戦争の見立てと同じ値（兵力×装備・練度・ドクトリン）"), kv("兵力", n0(st.army)), kv("領域の区画数", n0(F.cells.size)),
  ];
  const nbEl = h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "隣国"), h("b", {}, ...(F.nb.length ? F.nb.flatMap((id, i) => [i ? "・" : "", link(id)]) : ["—"]))),
    alEl = h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "同盟"), h("b", {}, ...(F.allies.length || F.blocs.length ? [...F.blocs, ...F.allies.map((id) => F.nameOf(id))].join("・") : "—"))),
    ldEl = h("div", { class: "v-kvr" }, h("span", { class: "v-mut" }, "歴代の元首（押すと人物ページ）"), h("b", {}, ...(F.leaders.length ? F.leaders.slice(-12).flatMap((f, i) => [i ? "・" : "", personLinkEl(f)]) : ["—"])));
  const aff = stateEvents(c, st.id, "affairs", { years: 25, limit: 20 }), amb = stateEvents(c, st.id, "ambient", { years: 25, limit: 15 });
  return h("div", { class: "v-ndata" }, H3("国の基礎データ"), h("div", { class: "v-kv2" }, ...rows, nbEl, alEl, ldEl),
    h("div", { class: "v-acts" }, h("button", { class: "v-btn", onclick: () => jumpToCapital(c, st) }, "首都へ移動")),
    H3("国家運営の出来事", "押すと連鎖（前兆→経過→山場→結果）が開く"), eventList(c, aff, "最近の出来事はありません（古い出来事は失われることがあります）"),
    H3("その他の出来事", "使節の到着・天文・祭礼など。国の運営には直接関わらない"), eventList(c, amb, "ありません"));
}
function personLinkEl(f) { const a = h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); openPerson(f.id); } }, f.name); return a; }
export { personLink };
