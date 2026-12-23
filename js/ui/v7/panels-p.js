import { ppl } from "../v6/common.js";
import { openDiploWith, jumpToCapital } from "../v6/nav-a.js";
import { totalPower } from "../../core/wcde/power.js";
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
import { pMilitary } from "../v6/military.js";
import { pWar } from "../v6/war.js";
import { pDiplo } from "../v6/diplo.js";
import { allianceBlocs, blocName } from "../v6/alliance.js";
import { pStatsV7 } from "./stats-view.js";
import { pEntity } from "../v6/views-b.js";
import { openNationFull, openTech, openDoctrine, openInfoEdit, openActions } from "./screens.js";
import { actionsSummary } from "./actions-view.js";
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
    out.push({ c: "var(--dn)", t: `${w.name ?? stateName(foe) + "との戦争"}が続いている`, s: "戦争", go: () => { S.hub = "wars"; S.war = w.id; S.hooks.render(); } });
  }
  if (st.stability < 0.35) out.push({ c: "var(--dn)", t: `安定度が低い（${Math.round(st.stability * 100)}）`, s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  if (st.treasury < 0) out.push({ c: "var(--dn)", t: "国庫が赤字", s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  const leg = st.politics ? effective(c, st, "legitimacy") : 1;
  if (leg < 0.35) out.push({ c: "var(--wa)", t: `正統性が低い（${Math.round(leg * 100)}）`, s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  if (st.arc && st.arc.kind !== "election") out.push({ c: "var(--wa)", t: `政局が動いている（${{ revolution: "革命", coup: "軍の掌握", reform: "制度改革" }[st.arc.kind] ?? "政変"}の${st.arc.stage === "crisis" ? "山場" : "前兆"}）`, s: "内政", go: () => { S.hub = "domestic"; S.hooks.render(); } });
  for (const pre of Object.values(st.evPre ?? {}).sort((a, b) => a.at - b.at).slice(0, 2)) out.push({ c: "var(--wa)", t: pre.text, s: `前触れ・あと ${Math.max(1, pre.at - c.monthIndex)} か月ほど`, go: () => { S.hub = "status"; S.hooks.render(); } });
  const pend = pendingOf(c).length;
  if (pend) out.push({ c: "var(--wa)", t: `決断が${pend}件、待っている`, s: "決断", go: () => S.hooks.render() });
  return out;
}
const chg = (label, value, d, prev, series, parts, color) =>
  h("div", { class: "v-card v-chg" }, h("div", { class: "v-ch1" }, h("span", {}, label), Spark(series, { color })), h("div", { class: "v-ch2" }, value == null ? null : h("b", {}, value), d, h("small", {}, prev)), parts.length ? h("div", { class: "v-parts" }, ...parts.map(([k, v]) => h("span", {}, h("i", {}, k), v))) : null);
const totalSupport = (P) => {
  const rows = Object.values(P?.factions ?? {}), w = rows.reduce((a, x) => a + x.influence, 0) || 1;
  return rows.reduce((a, x) => a + x.support * x.influence, 0) / w;
};
export function pStatus() {
  const st = me(), c = civ(), box = h("div", {}, H2("01", "状況"));
  if (!st) return box;
  const a = sample(c, st), cur = a.at(-1), pv = prevOf(a), al = alertsOf(st);
  box.append(H3("対応が必要", al.length ? `${al.length}件` : "なし"));
  for (const x of al.slice(0, 5)) box.append(Row({ color: x.c, title: x.t, small: x.s, onclick: x.go }));
  box.append(H3("前回からの変化", pv ? null : "月が進むと差が出ます"));
  const dd = (k) => (pv ? cur[k] - pv[k] : null), ser = (k) => a.map((x) => x[k]);
  const money = cur.tax + cur.trade, ago = pv && cur.m - pv.m > 1 ? `${cur.m - pv.m}か月前` : "前月";
  // v7.9: 安定度・国庫の現在値は上部バーにあるので、ここでは「前月との差と推移」だけを出す（数字の三重表示をやめた）。月が進むまで差が無いものは出さない
  box.append(chg("税収（月額）", n0(money), Delta(pv ? money - (pv.tax + pv.trade) : null, { digits: 0 }), pv ? `${ago} ${n0(pv.tax + pv.trade)}` : "", a.map((x) => x.tax + x.trade), cur.trade > 0 ? [["税", "+" + n0(cur.tax)], ["交易", "+" + n0(cur.trade)]] : [], "var(--ok)"));
  if (pv) box.append(
    chg("安定度", `${Math.round(cur.stability * 100)}`, Delta(dd("stability") * 100, { digits: 0 }), `${ago} ${Math.round(pv.stability * 100)}`, ser("stability"), [], "var(--dn)"),
    chg("国庫", n0(cur.treasury), Delta(dd("treasury"), { digits: 0 }), `${ago} ${n0(pv.treasury)}`, ser("treasury"), [], "var(--ac)"),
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
      h("div", { class: "v-card v-sup" }, Ring(tot, "総合支持"), h("div", { style: "flex:1;min-width:0" }, h("div", { class: "v-sr v-mut" }, h("span", {}, "勢力（影響）"), h("span", {}), h("em", {}, "支持")), ...rows.slice(0, 6).map(([k, v]) => h("div", { class: "v-sr", title: `影響 ${pct(v.influence)}・支持 ${pct(v.support)}` }, h("span", {}, `${FACTION_JA[k] ?? k} ${Math.round((v.influence / inf) * 100)}%`), Gauge(v.support, FACTION_COL[k] ?? "var(--ac)"), h("em", {}, Math.round(v.support * 100)))))),
    );
  }
  return box;
}

/* ---------- 内政 ---------- */
export function pDomestic() {
  const st = me(), c = civ(), box = h("div", {}, H2("02", "内政"));
  if (!st) return box;
  const sample_ = sample(c, st).at(-1), money = sample_.tax + sample_.trade;
  // 1. 元首と国（旧・状況の「国の情報」）。王家などは、その国にあるものだけを出す
  const L = st.leader, fig = st.leaderFigureId ? c.figures?.[st.leaderFigureId] : null, house = fig?.houseId ? c.houses?.[fig.houseId] : null;
  const nm = personLink(h("b", { style: "font:700 18px var(--mi)" }, L?.name ?? "（元首なし）"), st.leaderFigureId);
  box.append(H3("元首と国"), h("div", { class: "v-card" }, nm, h("div", { class: "v-mut", style: "margin-top:4px" }, [polityJa(st.polity), L?.title, house ? `${house.name}の家系` : null].filter(Boolean).join("・")), h("div", { class: "v-acts" }, Btn("国の詳細", () => openNationFull(st.id), "g", { size: "s" }), Btn("首都へ", () => jumpToCapital(c, st), "g", { size: "s" }))));
  // 2. 国家行動（法・決断・交渉・行政命令・国家計画。全画面の行動・政変へつなぐ入口）
  box.append(actionsSummary(st, true, openActions)); // v7.9: 国家行動（法・決断・交渉・行政命令・国家計画）。財政の次＝国の規則を決める場所
  // 3. 財政
  box.append(H3("財政"));
  for (const key of ["tax", "mobilization", "tolerance", "assimilation", "autonomy"]) {
    const F = FINANCE[key];
    box.append(Slider({ label: F.ja, min: F.min, max: F.max, step: F.step, value: st.policy[key], fmt: (v) => Math.round(v * 100) + "%", id: "fin-" + key, onchange: (v) => { act({ type: "state.setFinance", stateId: st.id, key, value: v }); S.hooks.panel(); } }));
  }
  box.append(h("div", { class: "v-card", style: "display:flex;justify-content:space-between;align-items:baseline" }, h("span", { class: "v-mut" }, "月の収入（税＋交易）"), h("b", { class: "v-num", style: "font-size:22px;color:var(--ok)" }, "+" + n0(money))));
  box.append(H3("技術・軍事ドクトリン"), Btn("開く", () => { S.screen = { key: "techdoc", id: st.id }; S.hooks.panel(); }, "g", { wide: true }));
  // 4. 役職・組織図
  box.append(H3("役職"), legacy(h("div", {}, officesBox(st, true, { bare: true }))));
  return box;
}
// 軍の状態（装備・練度・軍事能力・要塞）は、軍隊のページへ移した
export const milStateBox = (st, c) => {
  const box = h("div", {});
  {
    const e = (k) => effective(c, st, k), rows = [["装備", e("equipLevel"), "var(--br)"], ["練度", e("readiness"), "var(--ok)"], ["軍事能力", Math.min(1, Math.max(0, 0.5 + (st.milBonus ?? 0))), "var(--br)"], ["要塞", Math.min(1, st.defense ?? 0), "var(--ac)"]];
    box.append(H3("軍の状態"), h("div", { class: "v-card v-milst" }, ...rows.map(([k, v, col]) => h("div", { class: "v-sr" }, h("span", {}, k), Gauge(Math.max(0, Math.min(1, v)), col), h("b", {}, Math.round(v * 100))))));
  }
  return box;
};

/* ---------- 軍と戦争 ---------- */
export function pWarP() {
  // 軍隊: 軍団の編成・指揮官・兵力・練度・兵科。戦争そのものは「戦争履歴」へ分けた（v7.12）
  const box = h("div", {}, H2("03", "軍隊")), st = me();
  if (st) box.append(milStateBox(st, civ()));
  box.append(legacy(pMilitary()), H3("戦争"), legacy(pWar()));
  return box;
}
/** 戦争履歴: 進行中の戦争を先頭に、終結した戦争。宣戦・講和・参戦要請は外交の行動として別にある */
export function pWarsHist(no = "07") {
  const box = h("div", {}, H2(no, "戦争履歴"));
  box.append(legacy(pWar()));
  return box;
}
/** 技術・ドクトリン: 全画面で開く。パネル側は入口のボタンだけ */
export function pTechP() {
  const st = me(), box = h("div", {}, H2("05", "技術・軍事ドクトリン"));
  if (!st) return box;
  box.append(Mut("技術ツリーと軍事ドクトリンは、全画面で見ます。"), Btn("全画面で開く", () => { S.screen = { key: "techdoc", id: st.id }; S.hooks.panel(); }, "pri", { wide: true }));
  return box;
}

/* ---------- 外交 ---------- */
/** 関係の一覧（v7.9: 11×11 の表は、380px の左パネルでは字が縦に潰れて読めなかったので、1 国 1 行の一覧にした）。
 *  相手の国ごとに、関係の札・為政者・人口。札で絞り込める。行を押すと国のカード（そこから外交・宣戦）。 */
export function relationList(baseId, cap = 60) {
  const c = civ(), base = c.states[baseId], all = aliveStates().filter((s) => s !== base);
  const f = (S.relF ??= "all"), rows = all.map((s) => ({ s, r: relOf(c, base, s) }));
  const order = { h: 0, a: 1, v: 2, f: 3, n: 4, "-": 5 };
  const cnt = (k) => rows.filter((x) => (k === "all" ? true : k === "war" ? x.r.ja === "戦争中" : x.r.k === k)).length;
  const FIL = [["all", "すべて"], ["war", "戦争中"], ["a", "同盟"], ["f", "友好"], ["h", "敵対"]];
  const shown = rows.filter((x) => (f === "all" ? true : f === "war" ? x.r.ja === "戦争中" : x.r.k === f)).sort((x, y) => (order[x.r.k] - order[y.r.k]) || y.s.pop - x.s.pop).slice(0, cap);
  const box = h("div", { class: "v-rl" });
  box.append(Chips(FIL.filter(([k]) => k === "all" || k === f || cnt(k) > 0).map(([k, ja]) => [k, `${ja} ${cnt(k)}`]), f, (k) => { S.relF = k; S.hooks.panel(); })); // 0 件の札は出さない（押しても空になるだけ）
  if (!shown.length) box.append(Mut("この条件に合う国はありません。"));
  for (const { s, r } of shown) box.append(Row({ color: colorOf(s.id), title: s.name, sub: `${s.leader?.name ?? "—"}・人口 ${ppl(s.pop)}`, tag: r.k === "-" ? null : { t: r.ja && r.ja !== REL_NAME[r.k] ? `${REL_NAME[r.k]}・${r.ja}` : REL_NAME[r.k], c: REL_TAG[r.k] }, onclick: () => S.hooks.select(s.id) }));
  return box;
}
/** v7.12: 外交の一覧。フィルタの札で切り替える形をやめ、関係ごとの区画（戦争中／同盟・従属／友好／敵対／ほか）に分けて、全体を一度に見渡せるようにした。
 *  上に件数の帯。各区画は 6 国まで出し、残りは「ほか N 国」で開く。行を押すと国のカード（そこから外交・宣戦）。 */
function relationGroups(baseId) {
  const c = civ(), base = c.states[baseId], rows = aliveStates().filter((s) => s !== base).map((s) => ({ s, r: relOf(c, base, s) }));
  const GROUPS = [["war", "戦争中", (x) => x.r.ja === "戦争中", "var(--dn)"], ["a", "同盟・従属", (x) => x.r.k === "a" || x.r.k === "v", "var(--ok)"], ["f", "友好", (x) => x.r.k === "f", "var(--bl)"], ["h", "敵対", (x) => x.r.k === "h", "var(--wa)"], ["n", "ほかの国", () => true, "var(--mu)"]];
  const left = new Set(rows), box = h("div", { class: "v-rg" }), strip = h("div", { class: "v-rstrip" }); box.append(strip);
  const open = (S.relOpen ??= {});
  for (const [k, ja, test, col] of GROUPS) {
    const list = [...left].filter(test).sort((x, y) => y.s.pop - x.s.pop); for (const x of list) left.delete(x);
    if (list.length) strip.append(h("div", { class: "v-rs", style: `--c:${col}` }, h("b", {}, String(list.length)), h("small", {}, ja)));
    if (!list.length) continue;
    const more = list.length > 6 && !open[k], show = more ? list.slice(0, 6) : list;
    box.append(h("div", { class: "v-rh", style: `--c:${col}` }, ja, h("small", {}, ` ${list.length}`)));
    for (const { s, r } of show) box.append(Row({ color: col, title: s.name, sub: `人口 ${ppl(s.pop)}・軍事力 ${n0((() => { try { return totalPower(c, s); } catch { return 0; } })())}・${s.leader?.name ?? "—"}`, tag: r.k === "-" ? null : { t: r.ja && r.ja !== REL_NAME[r.k] ? `${REL_NAME[r.k]}・${r.ja}` : REL_NAME[r.k], c: REL_TAG[r.k] }, onclick: () => openDiploWith(c, s.id) }));
    if (more) box.append(h("button", { class: "v-more", onclick: () => { open[k] = true; S.hooks.panel(); } }, `ほか ${list.length - 6} 国を見る`));
  }
  return box;
}
export function pDiploP() {
  const st = me(), c = civ(), box = h("div", {}, H2("04", "外交"));
  if (!st) return box;
  // 外交の危機（宣戦の前の段階: 抗議・最後通牒・動員）。起きているときだけ出す
  const live = Object.values(c.wcde?.crises ?? {}).filter((k) => ["tension", "protest", "ultimatum", "mobilizing"].includes(k.stage) && (k.a === st.id || k.b === st.id || k.blocs?.a?.includes(st.id) || k.blocs?.b?.includes(st.id)));
  if (live.length) box.append(H3("外交の危機", `${live.length} 件`), Btn("危機の画面を開く", () => { S.screen = { key: "crisis", id: st.id }; S.hooks.panel(); }, "pri"));
  // 相手の国を選んでいるときは、その国への行動（和解・制裁・宣戦・条約）を先頭に出す
  const target = !!S.dip; if (target) box.append(H3("条約・使節・制裁", "選んだ国への行動"), legacy(pDiplo()));
  box.append(H3("各国との関係"), relationGroups(st.id));
  // 陣営は、自国が入っているものを先頭に（ほかは外交俯瞰・世界の統計側で見る）
  const blocs = allianceBlocs(c).sort((x, y) => (y.members.includes(st.id) - x.members.includes(st.id)) || y.members.length - x.members.length).slice(0, 3);
  if (blocs.length) {
    box.append(H3("陣営"));
    for (const b of blocs) {
      const warring = b.members.some((id) => c.states[id].warIds?.some((w) => c.wars[w]?.status === "active"));
      box.append(h("div", { class: "v-card", style: "margin-bottom:8px" }, h("div", { style: "display:flex;align-items:center;gap:8px;margin-bottom:6px" }, h("b", { style: "font:700 14px var(--mi)" }, blocName(c, b)), b.members.includes(st.id) ? h("span", { class: "v-tag" }, "自国の陣営") : null, warring ? h("span", { class: "v-tag v-t-h" }, "交戦中") : null, h("small", { class: "v-mut", style: "margin-left:auto" }, `${b.members.length}か国`)), ...b.members.slice(0, 8).map((id) => Row({ color: colorOf(id), title: c.states[id].name, onclick: () => S.hooks.select(id) }))));
    }
  }
  if (!target) box.append(H3("条約・使節・制裁"), legacy(pDiplo()));
  return box;
}

/* ---------- 世界 ---------- */
export function pWorldP() {
  const box = h("div", {}, H2("06", "統計")), tab = S.worldTab ?? "stats";
  box.append(Tabs([["stats", "統計"], ["culture", "文化"], ["language", "言語"], ["religion", "宗教"]], tab, (k) => { S.worldTab = k; S.hooks.panel(); }));
  box.append((tab === "stats" ? pStatsV7() : legacy(pEntity(tab))));
  return box;
}

/* ---------- 年表 ---------- */
export function pChron() {
  // v7.12: 絞り込みは「ひとつだけ選ぶ」形に改めた（以前は全部が点灯していて、見たい種類だけを残すには残りを全部消す必要があった）。
  //   範囲: 担当国は 自国／自国と同盟国／世界／すべて、創造主は 世界全体／すべての国。種類: すべて／政体／戦争／外交／…（出来事の分類ごと）。
  const mine = !!me(), box = h("div", {}, H2("08", "年表")), n = (S.chronN ??= 40);
  const sc = (S.chronScope ??= mine ? "circle" : "all"), catK = S.chronCat ?? null;
  const seg = (items, cur, fn) => h("div", { class: "v-seg" }, ...items.map(([k, ja]) => h("button", { class: k === cur ? "on" : "", onclick: () => { fn(k); S.chronN = 40; S.hooks.panel(); } }, ja)));
  const scopeItems = mine ? [["own", "自国"], ["circle", "自国と同盟国"], ["world", "世界"], ["all", "すべて"]] : [["world", "世界の出来事"], ["all", "すべての国"]];
  const validScope = scopeItems.some(([k]) => k === sc) ? sc : scopeItems[0][0];
  box.append(seg(scopeItems, validScope, (k) => (S.chronScope = k)));
  box.append(seg([[null, "すべて"], ...Object.entries(CAT).map(([k, [ja]]) => [k, ja])].map(([k, ja]) => [k ?? "_all", ja]), catK ?? "_all", (k) => (S.chronCat = k === "_all" ? null : k)));
  const f = Object.fromEntries(Object.keys(CAT).map((k) => [k, catK == null || catK === k ? 1 : 0]));
  const scopes = { own: validScope === "own" || validScope === "circle" || validScope === "all" ? 1 : 0, ally: validScope === "circle" || validScope === "all" ? 1 : 0, world: validScope === "world" || validScope === "all" || !mine ? 1 : 0 };
  const all = validScope === "all";
  const list = chronicle(n, { cats: f, scopes, all: all && !mine ? true : all });
  if (!list.length) box.append(Mut("条件に合う出来事はありません。"));
  for (const { ev, cat, scope } of list) {
    const col = CAT[cat][1], who = [...new Set((ev.participants ?? []).map((p) => civ().states[p.entityId] ? p.entityId : civ().groups[p.entityId]?.stateId).filter((id) => civ().states[id]))];
    box.append(h("div", { class: "v-ev", style: `--c:${col}` }, h("div", { class: "yr" }, `${ev.date.year}年`, h("small", {}, `${ev.date.month}月`)), h("div", { class: "rl" }, h("i")), h("div", { class: "bd" }, h("b", {}, who.length && (ev.title ?? "").length <= 8 ? `${stateName(who[0])}で${ev.title}` : (ev.title ?? ev.kind)), mine && scope !== "other" ? h("small", { class: "v-mut", style: "margin-left:6px" }, { own: "自国", ally: "同盟国", world: "世界" }[scope]) : null, ev.why ? h("p", { class: "why" }, "原因: " + ev.why) : null, who.length ? h("p", {}, ...who.slice(0, 4).map((id) => h("a", { class: "lk", href: "#", style: "margin-right:8px", onclick: (e) => { e.preventDefault(); S.hooks.select(id); } }, stateName(id)))) : null, (() => { const ppl = (ev.participants ?? []).map((p) => p.entityId).filter((id) => civ().figures?.[id] ?? civ().figArchive?.[id]).slice(0, 4); return ppl.length ? h("p", {}, ...ppl.map((id) => h("a", { class: "lk", href: "#", style: "margin-right:8px", title: "人物ページを開く", onclick: (e) => { e.preventDefault(); openPerson(id); } }, (civ().figures?.[id] ?? civ().figArchive?.[id]).name))) : null; })())));
  }
  if (list.length >= n) box.append(Btn("さらに表示", () => { S.chronN = n + 60; S.hooks.panel(); }, "g", { wide: true }));
  return box;
}
