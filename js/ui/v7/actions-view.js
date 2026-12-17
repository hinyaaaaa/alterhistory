// v7.9: 国家行動（法・決断・交渉・行政命令・国家計画）の画面。別エージェントの js/ui/v6/actions-ui.js（内政タブに 1 枚で全部を並べる作り）を、
//   docs/UI_RULES.md に合わせて作り直したもの。操作の 3 段階（§4）に従い、
//   ・内政の左パネルには「いまの規則・進めている行動・機運の上位」だけを出し（値の確認）、
//   ・行動を選んで着手する作業は全面画面「国家行動」に出す（集中して選ぶ）。
//   世界を変えるのは action.start / action.cancel / action.force だけ（js/core/wcde/commands.js）。
import { H3, Btn, Row, Mut, Tabs, Chips, Gauge, Tag, h } from "./ui.js";
import { S, act, aliveStates } from "../v6/store.js";
import { listActions, MAX_ACT, stanceOf, FAC_JA, techNameOf, hasForm } from "../../core/wcde/nation-actions.js";
import { describePayload } from "../../core/wcde/action-forms.js"; // v7.11: 行動の中身
import { openActionForm } from "./action-form-view.js";
import { ACTION_BY_ID, KIND_JA } from "../../core/wcde/nation-actions-data.js";
import { LAWS, LAW_CATS, INST } from "../../core/wcde/laws.js";
import { pressureOf, PRESS_KEYS, PRESS_JA } from "../../core/wcde/pressure.js";
import { chronicleOf, memoryOf, legendsOf, TRUTH_JA } from "../../core/wcde/chronicle.js";

const KINDS = ["law", "decision", "talks", "order", "plan", "story"];
const ctxOf = () => S.w.sim.ctx;
const monthsLeft = (a) => Math.max(0, a.due - S.w.civ.monthIndex);
const re = () => S.hooks.panel();
const kindLabel = { law: "法を定める", decision: "決断を下す", talks: "交渉する", order: "命令を出す", plan: "計画を進める" };
const startLabel = (d) => (d.kind === "talks" ? "打診する" : d.kind === "order" ? "発令する" : "着手する");

/** 敷かれている法・制度の札（最大 n 個。残りは「ほか n」） */
function ruleChips(st, n) {
  const laws = Object.entries(st.laws ?? {}).map(([c, v]) => ({ k: LAW_CATS[c] ?? c, t: LAWS[c]?.[v.id]?.ja ?? v.id, d: [LAWS[c]?.[v.id]?.desc ?? "", ...(st.actDetail?.[`law.${c}.${v.id}`]?.lines ?? [])].filter(Boolean).join("\n") }));
  const inst = Object.keys(st.inst ?? {}).filter((k) => INST[k]?.ja).map((k) => ({ k: "制度", t: INST[k].ja, d: INST[k].desc || INST[k].ja }));
  const all = [...laws, ...inst];
  if (!all.length) return Mut("まだ、国として定めた法も設けた制度もありません。「国家行動」で定められます。");
  return h("div", {}, ...all.slice(0, n).map((x) => h("span", { class: "v-chip", title: x.d }, `${x.k}　${x.t}`)), all.length > n ? h("span", { class: "v-mut" }, `　ほか ${all.length - n}`) : null);
}
/** 進めている行動 1 件の行（進み具合の帯つき）。mine なら強行・取りやめも出す */
function runningRow(st, mine, a) {
  const d = ACTION_BY_ID[a.key];
  if (!d) return null;
  const total = Math.max(1, a.due - a.start), prog = Math.min(1, (S.w.civ.monthIndex - a.start) / total), to = a.target ? S.w.civ.states[a.target]?.name : null;
  const gate = (d.kind === "law" || d.kind === "decision") && !a.forced;
  return h("div", { class: "v-arun", "data-act": a.id },
    Row({ color: "var(--br)", title: d.ja, sub: `${KIND_JA[d.kind]}${to ? `・${to}へ` : ""}・あと ${monthsLeft(a)} か月${a.forced ? "・強行" : ""}`, small: gate ? `通りやすさ ${a.margin >= 0 ? "＋" : ""}${Math.round(a.margin * 100)}` : null }),
    h("div", { class: "v-pbar" }, h("i", { style: `width:${Math.round(prog * 100)}%` })),
    a.payload ? h("small", { class: "v-mut v-adetail" }, describePayload(S.w.sim.ctx, st, d, a.payload).slice(0, 3).join("　/　")) : null,
    mine ? h("div", { class: "v-row-btns" }, gate ? Btn("強行する", () => act({ type: "action.force", stateId: st.id, actId: a.id }), "g", { size: "s", title: "反対を押し切る。確実に・早く成就するが、正統性と安定を失い、反対する勢力が離れる" }) : null, Btn("取りやめる", () => act({ type: "action.cancel", stateId: st.id, actId: a.id }), "g", { size: "s" })) : null);
}
/** 内政の左パネルに出す要約 */
export function actionsSummary(st, mine, openScreen) {
  const box = h("div", { id: "actionbox" }), run = (st.act ?? []).map((a) => runningRow(st, mine, a)).filter(Boolean);
  box.append(H3("国家行動", `${run.length}／${MAX_ACT} 件を進行中`), ruleChips(st, 6));
  if (run.length) box.append(...run); else box.append(Mut("進めている行動はありません。"));
  const p = pressureOf(ctxOf(), st), top = PRESS_KEYS.map((k) => [k, p[k]]).filter(([, v]) => v >= 0.3).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length) box.append(h("div", { class: "v-card v-press", title: "国の状態から導く 0〜100。高いほど、その分野の法や決断が求められている" }, ...top.map(([k, v]) => h("div", { class: "v-sr" }, h("span", {}, PRESS_JA[k]), Gauge(v, v >= 0.5 ? "var(--dn)" : "var(--wa)"), h("b", {}, Math.round(v * 100))))));
  box.append(h("div", { class: "v-acts" }, Btn("国家行動を開く", () => openScreen(st.id), "", { id: "open-actions" })));
  return box;
}

/* ---------- 全面画面 ---------- */
const stanceLine = (d) => {
  const m = stanceOf(d), nm = (arr) => arr.map(([k]) => FAC_JA[k]).join("・");
  const pro = Object.entries(m).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]), con = Object.entries(m).filter(([, w]) => w < 0).sort((a, b) => a[1] - b[1]);
  return [pro.length ? `支持 ${nm(pro)}` : null, con.length ? `反対 ${nm(con)}` : null].filter(Boolean).join("　");
};
function card(st, mine, x) {
  const d = x.def, blocked = !!x.reason, tgt = S.actTarget?.[d.id] ?? "", gate = d.kind === "law" || d.kind === "decision";
  const cost = d.kind === "order" || d.kind === "plan" ? `${d.months}か月・月 ${Math.round(x.mcost * 10) / 10}` : d.kind === "talks" ? "返答まで数か月" : `約 ${x.months}か月・費用 ${Math.round(x.cost)}`;
  const kids = [h("div", { class: "v-ah" }, h("b", {}, d.ja), x.relevance >= 0.3 ? Tag("機運", "v-t-h") : null), h("small", { class: "v-mut" }, cost), h("p", { class: "v-ad" }, d.desc)];
  if (d.tech?.length) kids.push(h("small", { class: "v-mut v-atech" + (x.missing?.length ? " lock" : ""), title: "この行動は、技術ツリーの技術を国が採用すると起こせるようになる" }, `${x.missing?.length ? "未解禁・要る技術" : "解禁済みの技術"}: ${d.tech.map((k) => (x.missing?.includes(k) ? `${techNameOf(k)}（未採用）` : techNameOf(k))).join("・")}${x.near ? "　あと一歩" : ""}`)); // v7.10: 技術による解禁
  if (gate) kids.push(h("small", { class: "v-mut" }, `${stanceLine(d)}${stanceLine(d) ? "　" : ""}いまの通りやすさ ${Math.round(x.p * 100)}%`));
  if (d.kind === "talks") {
    const opts = aliveStates().filter((s) => s.id !== st.id).sort((a, b) => (a.name < b.name ? -1 : 1));
    kids.push(h("select", { class: "v-in", "data-tgt": d.id, "aria-label": `${d.ja}の相手の国`, onchange: (e) => { (S.actTarget ??= {})[d.id] = e.target.value; re(); } }, h("option", { value: "" }, "相手の国を選ぶ"), ...opts.map((s) => h("option", { value: s.id, selected: s.id === tgt }, s.name))));
  }
  // 押せない理由は、ボタンの横の 1 行に（押してから失敗させない）
  const noTarget = d.kind === "talks" && !tgt, why = x.reason ?? (noTarget ? "相手の国を選んでください" : null);
  if (mine) kids.push(h("div", { class: "v-row-btns" },
    hasForm(d.id) ? Btn("中身を決める", () => openActionForm(st.id, d.id, d.kind === "talks" ? tgt || null : null), "", { size: "s", disabled: !!x.reason, "data-form": d.id, id: "form-" + d.id, title: "国教の宗教や連邦の区切りなど、この行動で実際に決める中身を、全面画面で決める" }) : null,
    Btn(hasForm(d.id) ? `おまかせで${startLabel(d)}` : startLabel(d), () => act({ type: "action.start", stateId: st.id, key: d.id, target: d.kind === "talks" ? tgt || null : null }), hasForm(d.id) ? "g" : "", { size: "s", disabled: !!why, "data-start": d.id, id: "start-" + d.id, title: hasForm(d.id) ? "中身は国の事情から自動で決まる" : null }),
    why ? h("span", { class: "v-why" }, why) : null));
  return h("div", { class: "v-acard" + (blocked ? " blocked" : ""), "data-key": d.id }, ...kids);
}
export function actionsScreen(st, mine) {
  const kind = KINDS.includes(S.actTab) ? S.actTab : "law", list = listActions(ctxOf(), st), p = pressureOf(ctxOf(), st);
  const root = h("div", { class: "v-actions" });
  // 上: いまの規則と進行中の行動、国の機運（8 つ全部）
  root.append(h("div", { class: "v-agrid" },
    h("div", {}, H3("いまの規則"), ruleChips(st, 14)),
    h("div", {}, H3(`進めている行動`, `${st.act?.length ?? 0}／${MAX_ACT} 件`), ...((st.act ?? []).map((a) => runningRow(st, mine, a)).filter(Boolean)).concat(st.act?.length ? [] : [Mut("進めている行動はありません。下から着手できます。")])),
    h("div", {}, H3("国の機運", "高いほど、その分野の法や決断が求められている"), h("div", { class: "v-press" }, ...PRESS_KEYS.map((k) => h("div", { class: "v-sr" }, h("span", {}, PRESS_JA[k]), Gauge(p[k], p[k] >= 0.5 ? "var(--dn)" : p[k] >= 0.3 ? "var(--wa)" : "var(--ac)"), h("b", {}, Math.round(p[k] * 100))))))));
  root.append(detailsView(st));
  root.append(Tabs(KINDS.map((k) => [k, k === "story" ? "この国の歴史" : `${KIND_JA[k]}　${list.filter((x) => x.def.kind === k && !x.reason).length}`]), kind, (k) => { S.actTab = k; re(); }));
  if (kind === "story") { root.append(storyView(st)); return root; }
  const rows = list.filter((x) => x.def.kind === kind).sort((a, b) => (!!a.reason - !!b.reason) || (!!b.near - !!a.near) * (a.missing?.length && b.missing?.length ? 1 : 0) || b.relevance - a.relevance || (a.def.id < b.def.id ? -1 : 1));
  if (!rows.length) { root.append(Mut(`この時代に${kindLabel[kind]}ことは、まだできません。技術ツリーの技術を採用すると増えます。`)); return root; }
  if (kind === "law") {
    for (const c of [...new Set(rows.map((x) => x.def.cat))]) root.append(H3(LAW_CATS[c] ?? c, st.laws?.[c] ? `いま: ${LAWS[c][st.laws[c].id]?.ja}` : "未制定"), h("div", { class: "v-agrid2" }, ...rows.filter((x) => x.def.cat === c).map((x) => card(st, mine, x))));
  } else root.append(h("div", { class: "v-agrid2" }, ...rows.map((x) => card(st, mine, x))));
  return root;
}

/** v7.11: 決めた中身（国教の宗教・連邦の区切り・憲法の条項など）の一覧。成就した行動の分だけ出る */
function detailsView(st) {
  const rows = Object.entries(st.actDetail ?? {}).filter(([id, v]) => ACTION_BY_ID[id] && v.lines?.length).sort((a, b) => b[1].at - a[1].at);
  if (!rows.length) return h("div", { class: "v-adetails" }, Mut("まだ、決めた中身はありません。「中身を決める」で行動に着手し、成就するとここに残ります。"));
  return h("details", { class: "v-ver v-adetails", open: rows.length <= 4 }, h("summary", {}, h("b", {}, "国の定め（決めた中身）"), `　${rows.length} 件`),
    ...rows.map(([id, v]) => h("div", { class: "v-card v-adet", "data-detail": id }, h("b", {}, ACTION_BY_ID[id].ja), h("small", { class: "v-mut" }, `　${Math.floor(v.at / 12)}年`), ...v.lines.map((l) => h("div", { class: "v-fsum-l" }, l)))));
}
const FATE_JA = { die: "処刑", exile: "追放", jail: "投獄", rise: "栄達" };
/** この国の歴史: 局面の物語（連鎖ごと）・国の記憶（実在の人物の行く末）・伝承 */
function storyView(st) {
  const civ = S.w.civ, ch = chronicleOf(civ, st.id, { years: 200, limit: 12 }), mem = memoryOf(st, 12), lg = legendsOf(st, 16), yr = (m) => Math.floor(m / 12), box = h("div", { class: "v-story" });
  if (!ch.length && !mem.length && !lg.length) return Mut("まだ、語り継がれるほどの出来事はありません。法や決断が積み重なると、ここに物語が残ります。");
  box.append(H3("局面の物語", "連鎖ごと。押すと経過が開く"));
  for (const c of ch) box.append(h("details", { class: "v-ver", "data-story": c.id }, h("summary", {}, h("b", {}, c.title), ` ${c.from === c.to ? c.from : `${c.from}〜${c.to}`}年${c.truth ? `・${TRUTH_JA[c.truth] ?? ""}` : ""}${c.ended ? "" : "・進行中"}`), ...c.lines.map((l) => h("p", { class: "n" }, `${l.year}年　${l.text ?? ""} → ${l.did}`))));
  if (mem.length) box.append(H3("国の記憶"), h("div", {}, ...mem.map((m) => h("span", { class: "v-chip", title: `${yr(m.at)}年・${FATE_JA[m.kind] ?? ""}` }, `${m.name}（${FATE_JA[m.kind] ?? ""}）`))));
  if (lg.length) box.append(H3("伝承"), h("div", {}, ...lg.map((l) => h("span", { class: "v-chip", title: `${l.from ?? ""}${l.place ? `・${l.place}` : ""}・${yr(l.at)}年` }, l.ja))));
  return box;
}
