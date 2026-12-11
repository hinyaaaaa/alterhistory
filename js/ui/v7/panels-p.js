// v7 左パネル（担当国のモード）: 状況・内政・軍と戦争・外交・世界・年表。値を変えるだけの操作はここ（滑り棒）。
//   1 回の決定は確認カード、集中して作る作業は全面画面（screens.js）。docs/UI_RULES.md §4。
import { openPerson, personLink } from "./person-view.js";
import { H2, H3, Btn, Card, Row, Chips, Tabs, Mut, Slider, Spark, Gauge, Ring, Delta, h, n0, pct } from "./ui.js";
import { S, act, creator, stateName, aliveStates, controlled } from "../v6/store.js";
import { colorOf, polityJa, FACTION_JA, FACTION_COL } from "../v6/common.js";
import { civ, me, legacy, relOf, REL_NAME, REL_COL, REL_TAG, CAT, chronicle } from "./panels-common.js";
import { sample, prevOf } from "./series.js";
import { iterRecords } from "../../core/civ/archive.js";
import { effective } from "../../core/wcde/domains/effective.js";
import { FINANCE } from "../../core/wcde/identity.js";
import { regimeJa } from "../../core/wcde/regimes.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import { atWarWith } from "../../core/civ/diplomacy.js";
import { pendingOf } from "../../core/wcde/decision-state.js";
import { officesBox } from "../v6/views-a.js";
import { policyBox } from "../v6/policy.js";
import { pMilitary } from "../v6/military.js";
import { pWar } from "../v6/war.js";
import { pDiplo } from "../v6/diplo.js";
import { allianceBlocs, blocName } from "../v6/alliance.js";
import { pStats } from "../v6/stats.js";
import { pEntity } from "../v6/views-b.js";
import { openNationFull, openTech, openDoctrine, openInfoEdit } from "./screens.js";
import { stateFlagEl } from "../v6/flagview.js";

/* ---------- 状況 ---------- */
/** 対応が必要なこと（レールの数字にも使う）。実際の状態から導く */
export function alertsOf(st) {
  const c = civ(), out = [];
  if (!st) return out;
  for (const wid of st.warIds ?? []) {
    const w = c.wars[wid];
    if (!w || w.status !== "active") continue;
    const foe = [...w.sides.a, ...w.sides.d].filter((x) => x !== st.id)[0];
    out.push({ c: "var(--dn)", t: `${w.name ?? stateName(foe) + "との戦争"}が続いている`, s: "戦争", go: () => { S.hub = "war"; S.war = w.id; S.hooks.render(); } });
  }
  if (st.stability < 0.35) out.push({ c: "var(--dn)", t: `安定度が低い（${Math.round(st.stability * 100)}）`, s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  if (st.treasury < 0) out.push({ c: "var(--dn)", t: "国庫が赤字", s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  const leg = st.politics ? effective(c, st, "legitimacy") : 1;
  if (leg < 0.35) out.push({ c: "var(--wa)", t: `正統性が低い（${Math.round(leg * 100)}）`, s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  if (st.arc && st.arc.kind !== "election") out.push({ c: "var(--wa)", t: `政局が動いている（${{ revolution: "革命", coup: "軍の掌握", reform: "制度改革" }[st.arc.kind] ?? "政変"}の${st.arc.stage === "crisis" ? "山場" : "前兆"}）`, s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  const pend = pendingOf(c).length;
  if (pend) out.push({ c: "var(--wa)", t: `決断が${pend}件、待っている`, s: "決断", go: () => S.hooks.render() });
  return out;
}
const chg = (label, value, d, prev, series, parts, color) =>
  h("div", { class: "v-card v-chg" }, h("div", { class: "v-ch1" }, h("span", {}, label), Spark(series, { color })), h("div", { class: "v-ch2" }, h("b", {}, value), d, h("small", {}, prev)), parts.length ? h("div", { class: "v-parts" }, ...parts.map(([k, v]) => h("span", {}, h("i", {}, k), v))) : null);
const totalSupport = (P) => {
  const rows = Object.values(P?.factions ?? {}), w = rows.reduce((a, x) => a + x.influence, 0) || 1;
  return rows.reduce((a, x) => a + x.support * x.influence, 0) / w;
};
export function pStatus() {
  const st = me(), c = civ(), box = h("div", {}, H2("01", "状況"));
  if (!st) return box;
  const a = sample(c, st), cur = a.at(-1), pv = prevOf(a), al = alertsOf(st);
  box.append(H3("対応が必要", al.length ? `${al.length}件` : null));
  if (!al.length) box.append(Mut("いま対応が必要なことはありません。"));
  for (const x of al.slice(0, 5)) box.append(Row({ color: x.c, title: x.t, small: x.s, onclick: x.go }));
  box.append(H3("先月の変化", pv ? "前月との差" : "月が進むと差が出ます"));
  const dd = (k) => (pv ? cur[k] - pv[k] : null), ser = (k) => a.map((x) => x[k]);
  const money = cur.tax + cur.trade;
  box.append(
    chg("税収（月額）", n0(money), Delta(pv ? money - (pv.tax + pv.trade) : null, { digits: 0 }), pv ? `前月 ${n0(pv.tax + pv.trade)}` : "", a.map((x) => x.tax + x.trade), [["税", "+" + n0(cur.tax)], ["交易", "+" + n0(cur.trade)]], "#7fc29a"),
    chg("安定度", Math.round(cur.stability * 100), Delta(pv ? dd("stability") * 100 : null, { digits: 0 }), pv ? `前月 ${Math.round(pv.stability * 100)}` : "", ser("stability"), [], "#e0806f"),
    chg("国庫", n0(cur.treasury), Delta(dd("treasury"), { digits: 0 }), pv ? `前月 ${n0(pv.treasury)}` : "", ser("treasury"), [], "#9db4c0"),
  );
  { // v7.3.0: 起きた出来事も、ここに出す（通知だけにしない）。直近 3 か月の、この国に関わる記録
    const mi = c.monthIndex, evs = [], KINDS = new Set(["event_precursor"]);
    for (const r of iterRecords(c, { from: mi - 3 })) { if (!r?.title || !(r.participants ?? []).some((p) => p.entityId === st.id)) continue; evs.push(r); }
    evs.sort((x, y) => (y.date?.year ?? 0) * 12 + (y.date?.month ?? 0) - ((x.date?.year ?? 0) * 12 + (x.date?.month ?? 0))); void KINDS;
    box.append(H3("最近の出来事", evs.length ? null : "なし"));
    for (const r of evs.slice(0, 6)) box.append(Row({ color: r.kind === "event_precursor" ? "var(--wa)" : "var(--br)", title: r.title, small: r.date ? `${r.date.year}年${r.date.month ?? ""}月` : "" }));
  }
  const P = st.politics;
  if (P) {
    const tot = totalSupport(P), rows = Object.entries(P.factions ?? {}).sort((x, y) => y[1].influence - x[1].influence), inf = rows.reduce((q, [, v]) => q + v.influence, 0) || 1;
    box.append(
      H3("支持層"),
      h("div", { class: "v-card v-sup" }, Ring(tot, "総合支持"), h("div", { style: "flex:1;min-width:0" }, ...rows.slice(0, 6).map(([k, v]) => h("div", { class: "v-sr", title: `影響 ${pct(v.influence)}・支持 ${pct(v.support)}` }, h("span", {}, `${FACTION_JA[k] ?? k} ${Math.round((v.influence / inf) * 100)}%`), Gauge(v.support, FACTION_COL[k] ?? "#9db4c0"), h("em", {}, Math.round(v.support * 100)))))),
    );
  }
  box.append(H3("国の情報"), h("div", { class: "v-acts", style: "margin-top:0" }, Btn("国名・政体・指導者・国旗", () => openInfoEdit(st.id), "g", { size: "s" }), Btn("国の詳細", () => openNationFull(st.id), "g", { size: "s" })));
  return box;
}

/* ---------- 内政 ---------- */
export function pDomestic() {
  const st = me(), c = civ(), box = h("div", {}, H2("02", "内政"));
  if (!st) return box;
  const sample_ = sample(c, st).at(-1), money = sample_.tax + sample_.trade;
  box.append(H3("財政", "割合を滑り棒で決める"));
  for (const key of ["tax", "mobilization", "tolerance", "assimilation", "autonomy"]) {
    const F = FINANCE[key];
    box.append(Slider({ label: F.ja, min: F.min, max: F.max, step: F.step, value: st.policy[key], fmt: (v) => Math.round(v * 100) + "%", id: "fin-" + key, onchange: (v) => { act({ type: "state.setFinance", stateId: st.id, key, value: v }); S.hooks.panel(); } }));
  }
  box.append(h("div", { class: "v-card", style: "display:flex;justify-content:space-between;align-items:baseline" }, h("span", { class: "v-mut" }, "月の収入（税＋交易）"), h("b", { class: "v-num", style: "font-size:22px;color:var(--ok)" }, "+" + n0(money))));
  { // v7.3.0: 軍の状態（装備・練度・軍事能力・要塞）は、軍の画面ではなく内政に置く（国の体力の一部）
    const e = (k) => effective(c, st, k), rows = [["装備", e("equipLevel"), "#d8b45a"], ["練度", e("readiness"), "#9fbf8a"], ["軍事能力", Math.min(1, Math.max(0, 0.5 + (st.milBonus ?? 0))), "#d0605a"], ["要塞", Math.min(1, st.defense ?? 0), "#8fb3b0"]];
    box.append(H3("軍の状態", "技術・財政・ドクトリンで決まる"), h("div", { class: "v-card v-milst" }, ...rows.map(([k, v, col]) => h("div", { class: "v-sr" }, h("span", {}, k), Gauge(Math.max(0, Math.min(1, v)), col), h("b", {}, Math.round(v * 100))))));
  }
  box.append(H3("技術と軍事ドクトリン"), h("div", { class: "v-acts", style: "margin-top:0" }, Btn("技術ツリー", () => openTech(st.id), "g", { size: "s", id: "open-tech" }), Btn("軍事ドクトリン", () => openDoctrine(st.id), "g", { size: "s", id: "open-doctrine" })));
  box.append(H3("役職・政策"), legacy(h("div", {}, officesBox(st, true), st.alive ? policyBox(st, true) : null)));
  return box;
}

/* ---------- 軍と戦争 ---------- */
export function pWarP() {
  const box = h("div", {}, H2("03", "軍と戦争"));
  // v7.5.0: 戦争と軍団は別の面に分ける（長い 1 枚の縦並びをやめる）。戦争の面は進行中を先に、終結した戦争は畳む
  const tab = S.warTab ?? "war", n = Object.values(civ().wars ?? {}).filter((x) => x.status === "active").length;
  box.append(Tabs([["war", `戦争${n ? `（進行中 ${n}）` : ""}`], ["army", "軍団・兵科"]], tab, (k) => { S.warTab = k; S.hooks.panel(); }), tab === "war" ? legacy(pWar()) : legacy(pMilitary()));
  return box;
}

/* ---------- 外交 ---------- */
/** 関係表（行と列に国。自国を先頭に、関係のある国・大きい国の順で最大 11 か国） */
export function relationMatrix(baseId, cap = 11) {
  const c = civ(), base = c.states[baseId], all = aliveStates();
  const rel = new Map(all.map((s) => [s.id, s === base ? { k: "x" } : relOf(c, base, s)]));
  const list = [base, ...all.filter((s) => s !== base).sort((x, y) => (rel.get(y.id).k !== "-") - (rel.get(x.id).k !== "-") || y.pop - x.pop).slice(0, cap)];
  const cell = (A, B) => {
    if (A === B) return h("i", { class: "v-mc d" });
    const r = relOf(c, A, B);
    return h("i", { class: "v-mc x" + r.k, title: `${A.name} と ${B.name}: ${REL_NAME[r.k]}${r.ja ? "（" + r.ja + "）" : ""}` }, "");
  };
  const g = h("div", { class: "v-mx", style: `grid-template-columns:128px repeat(${list.length},1fr)` }, h("span"));
  for (const s of list) g.append(h("span", { class: "v-mh", style: `--c:${colorOf(s.id)}`, title: s.name }, s.name));
  for (const A of list) {
    g.append(h("span", { class: "v-ml" + (A === base ? " me" : ""), onclick: () => S.hooks.select(A.id), title: A.name }, A.name));
    for (const B of list) g.append(cell(A, B));
  }
  const leg = h("div", { class: "v-leg" }, ...["a", "f", "n", "v", "h"].map((k) => h("span", {}, h("i", { class: "v-mc x" + k }), REL_NAME[k])));
  return h("div", {}, g, leg);
}
export function pDiploP() {
  const st = me(), c = civ(), box = h("div", {}, H2("04", "外交"));
  if (!st) return box;
  box.append(H3("関係の一覧", "条約と戦争から導く"), relationMatrix(st.id));
  const blocs = allianceBlocs(c);
  if (blocs.length) {
    box.append(H3("陣営"));
    for (const b of blocs.slice(0, 6)) {
      const warring = b.members.some((id) => c.states[id].warIds?.some((w) => c.wars[w]?.status === "active"));
      box.append(h("div", { class: "v-card", style: "margin-bottom:8px" }, h("div", { style: "display:flex;align-items:center;gap:8px;margin-bottom:6px" }, h("b", { style: "font:700 14px var(--mi)" }, blocName(c, b)), warring ? h("span", { class: "v-tag v-t-h" }, "交戦中") : null, h("small", { class: "v-mut", style: "margin-left:auto" }, `${b.members.length}か国`)), ...b.members.slice(0, 8).map((id) => h("div", { class: "v-bm", onclick: () => S.hooks.select(id) }, h("i", { class: "v-dt", style: `--c:${colorOf(id)}` }), stateName(id), id === b.leader ? h("small", { class: "v-t-a" }, "盟主") : null))));
    }
  }
  { const others = aliveStates().filter((s) => s.id !== st.id).sort((a, b) => b.pop - a.pop).slice(0, 12); if (others.length) { box.append(H3("相手国の為政者", "名前を押すと人物ページ")); for (const s of others) box.append(h("div", { class: "v-kvr" }, h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); S.hooks.select(s.id); } }, s.name), personLink(h("span", {}, s.leader?.name ?? "—"), s.leaderFigureId))); } } // v7.5.1: 外交の一覧から人物ページへ
  box.append(H3("条約・使節・制裁"), legacy(pDiplo()));
  return box;
}

/* ---------- 世界 ---------- */
export function pWorldP() {
  const box = h("div", {}, H2("05", "世界")), tab = S.worldTab ?? "stats";
  box.append(Tabs([["stats", "統計"], ["culture", "文化"], ["language", "言語"], ["religion", "宗教"]], tab, (k) => { S.worldTab = k; S.hooks.panel(); }));
  box.append(legacy(tab === "stats" ? pStats() : pEntity(tab)));
  return box;
}

/* ---------- 年表 ---------- */
export function pChron() {
  const mine = !!me(), box = h("div", {}, H2("06", "年表")), f = (S.chronF ??= { r: 1, m: 1, d: 1, s: 1, i: 1, w: 1 }), n = (S.chronN ??= 40);
  const sc = (S.chronS ??= { own: 1, ally: 1, world: 1 }), all = !!S.chronAll;
  const chip = (on, label, fn) => h("span", { class: "v-chip" + (on ? " on" : ""), onclick: () => { fn(); S.hooks.panel(); } }, label);
  box.append(h("div", {}, ...(mine ? [chip(sc.own, "自国", () => (sc.own = sc.own ? 0 : 1)), chip(sc.ally, "同盟国", () => (sc.ally = sc.ally ? 0 : 1))] : []), chip(sc.world, "世界", () => (sc.world = sc.world ? 0 : 1)), ...(mine ? [] : [chip(all, "すべての国", () => (S.chronAll = !all))])));
  box.append(h("div", {}, ...Object.entries(CAT).map(([k, [ja]]) => chip(f[k], ja, () => (f[k] = f[k] ? 0 : 1)))));
  const list = chronicle(n, { cats: f, scopes: sc, all: !mine && all });
  if (!list.length) box.append(Mut("条件に合う出来事はありません。"));
  for (const { ev, cat, scope } of list) {
    const col = CAT[cat][1], who = (ev.participants ?? []).map((p) => p.entityId).filter((id) => civ().states[id]);
    box.append(h("div", { class: "v-ev", style: `--c:${col}` }, h("div", { class: "yr" }, String(ev.date.year), h("small", {}, `${ev.date.month}月`)), h("div", { class: "rl" }, h("i")), h("div", { class: "bd" }, h("b", {}, ev.title ?? ev.kind), mine && scope !== "other" ? h("small", { class: "v-mut", style: "margin-left:6px" }, { own: "自国", ally: "同盟国", world: "世界" }[scope]) : null, ev.why ? h("p", { class: "why" }, "因: " + ev.why) : null, who.length ? h("p", {}, ...who.slice(0, 4).map((id) => h("a", { class: "lk", href: "#", style: "margin-right:8px", onclick: (e) => { e.preventDefault(); S.hooks.select(id); } }, stateName(id)))) : null, (() => { const ppl = (ev.participants ?? []).map((p) => p.entityId).filter((id) => civ().figures?.[id] ?? civ().figArchive?.[id]).slice(0, 4); return ppl.length ? h("p", {}, ...ppl.map((id) => h("a", { class: "lk", href: "#", style: "margin-right:8px", title: "人物ページを開く", onclick: (e) => { e.preventDefault(); openPerson(id); } }, (civ().figures?.[id] ?? civ().figArchive?.[id]).name))) : null; })())));
  }
  if (list.length >= n) box.append(Btn("さらに表示", () => { S.chronN = n + 60; S.hooks.panel(); }, "g", { wide: true }));
  return box;
}
