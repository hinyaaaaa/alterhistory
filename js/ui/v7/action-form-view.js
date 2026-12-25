// v7.11: 国家行動の「中身」を決める全面画面。行動のカードの「中身を決める」から開く。
//   国教の制定なら宗教を選ぶか新しく興し、連邦制なら連邦の区切りと権限を決める、というように、行動ごとの項目（js/core/wcde/action-forms.js の FORMS）を並べる。
//   決めた中身は action.start の payload として渡り、世界を変えるのは action.start だけ（js/core/wcde/commands.js）。入力の途中の値は S.actDraft に持ち、世界には置かない。
import { H3, Btn, Mut, Slider, Tag, h } from "./ui.js";
import { S, act, aliveStates } from "../v6/store.js";
import { listActions } from "../../core/wcde/nation-actions.js";
import { ACTION_BY_ID, KIND_JA } from "../../core/wcde/nation-actions-data.js";
import { FORMS, defaultPayload, newReligionDefault, sanitizePayload, describePayload, religionsIn, languagesIn, culturesIn, cellsOf, partition, POWERS, POWER_SIDE, UNIT_LABELS } from "../../core/wcde/action-forms.js";
import { RELIGION_KINDS } from "../../core/civ/culture.js";
import { territoryOf } from "../../core/civ/population.js";
import { cellViewPolygon } from "../../core/world/sphere-mesh.js";

const ctxOf = () => S.w.sim.ctx;
const re = () => S.hooks.panel();
const pc = (x) => `${Math.round(x * 100)}%`;
const CORE = [["creation", "創世と秩序"], ["ancestors", "祖霊と共同体"], ["nature", "自然と循環"], ["salvation", "救済と来世"], ["precepts", "戒律と共同体"]];
const startLabel = (d) => (d.kind === "talks" ? "この中身で打診する" : d.kind === "order" ? "この中身で発令する" : "この中身で着手する");

/** 行動の中身の画面を開く */
export function openActionForm(stateId, aid, target = null) {
  S.actDraft = null; S.screen = { key: "actionform", id: stateId, aid, target }; re();
}
const back = (sid) => { S.actDraft = null; S.screen = { key: "actions", id: sid }; re(); };

/** screens.js から呼ぶ。S.screen = { key: "actionform", id, aid, target } */
export function actionFormSpec(sc) {
  const st = S.w.civ.states[sc.id], d = ACTION_BY_ID[sc.aid], form = FORMS[sc.aid]; if (!st || !d || !form) return null;
  const draft = S.actDraft?.aid === sc.aid && S.actDraft?.sid === sc.id ? S.actDraft : (S.actDraft = { aid: sc.aid, sid: sc.id, payload: defaultPayload(ctxOf(), st, d), target: sc.target ?? "", err: "" });
  return { key: "actionform", title: `${d.ja}　— 中身を決める`, build: () => body(st, d, form, draft), onClose: () => back(sc.id) };
}

// ---- 項目の部品
const field = (label, hint, ...kids) => h("div", { class: "v-ff" }, H3(label, hint), ...kids);
const chip = (text, on, onclick, title = null) => h("span", { class: "v-chip" + (on ? " on" : ""), onclick, title }, text);
function textIn(p, f) {
  return field(f.label, null, h("input", { type: "text", class: "v-in", value: p[f.k] ?? "", maxlength: f.max, "aria-label": f.label, oninput: (e) => { p[f.k] = e.target.value; } }));
}
function selectIn(p, f) {
  return field(f.label, null, h("select", { class: "v-in", "aria-label": f.label, onchange: (e) => { p[f.k] = e.target.value; } }, ...f.opts.map(([v, ja]) => h("option", { value: v, selected: p[f.k] === v }, ja))));
}
function multiIn(p, f) {
  return field(f.label, "いくつでも選べる", h("div", {}, ...f.opts.map(([v, ja]) => chip(ja, p[f.k].includes(v), () => { const a = p[f.k], i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); re(); }))));
}
function rangeIn(p, f) {
  return field(f.label, null, Slider({ label: "", min: f.min, max: f.max, step: f.step, value: p[f.k], fmt: (v) => `${v}${f.unit}`, onchange: (v) => { p[f.k] = v; re(); } }));
}
/** 登録簿から選ぶ札（single: 1 つだけ／複数） */
function pickIn(p, f, rows, { single }) {
  const empty = Mut("この国には、選べるものがありません。");
  if (!rows.length) return field(f.label, null, empty);
  const cur = p[f.k], has = (id) => (single ? cur === id : (cur ?? []).includes(id));
  return field(f.label, single ? null : "いくつでも選べる", h("div", {}, ...rows.map((r) => chip(`${r.name}　${pc(r.share)}`, has(r.id), () => {
    if (single) p[f.k] = r.id; else { const a = (p[f.k] ??= []), i = a.indexOf(r.id); if (i >= 0) a.splice(i, 1); else a.push(r.id); } re();
  }))));
}
function religionIn(st, p, f) {
  const rows = religionsIn(ctxOf(), st), v = p[f.k], kids = [];
  kids.push(h("div", {}, ...rows.map((r) => chip(`${r.name}　${pc(r.share)}`, v.mode === "existing" && v.id === r.id, () => { p[f.k] = { mode: "existing", id: r.id }; re(); }, `${r.kind ?? ""}`)),
    f.existingOnly ? null : chip("＋ 新しい宗教を興す", v.mode === "new", () => { if (v.mode !== "new") { p[f.k] = newReligionDefault(ctxOf(), st); re(); } })));
  if (!rows.length && f.existingOnly) kids.push(Mut("この国には、宗教がありません。"));
  if (v.mode === "new") {
    const n = (key, label, ph, max) => h("label", { class: "v-flab" }, h("span", {}, label), h("input", { type: "text", class: "v-in", value: v[key] ?? "", maxlength: max, "aria-label": label, placeholder: ph, oninput: (e) => { v[key] = e.target.value; } }));
    kids.push(h("div", { class: "v-card v-newrel" }, n("name", "宗教の名前", "〇〇教", 16), n("deity", "信じる神・聖なるものの名", "", 14),
      h("label", { class: "v-flab" }, h("span", {}, "系統"), h("select", { class: "v-in", onchange: (e) => { v.kind = e.target.value; } }, ...RELIGION_KINDS.map((k) => h("option", { value: k, selected: v.kind === k }, k)))),
      h("label", { class: "v-flab" }, h("span", {}, "教えの中心"), h("select", { class: "v-in", onchange: (e) => { v.core = e.target.value; } }, ...CORE.map(([k, ja]) => h("option", { value: k, selected: v.core === k }, ja)))),
      Mut("成就すると、首都に最初の信徒が生まれ、世界の宗教の一つとして残ります。")));
  }
  return field(f.label, f.existingOnly ? "国民の宗教から選ぶ" : "国民の宗教から選ぶか、新しく興す", ...kids);
}
const HUES = ["#c9a45c", "#5c9bd1", "#c96a5c", "#6cbf7a", "#a97bc9", "#d68fb8", "#5cc2b4", "#c7c95c", "#8d93d6", "#d9975c", "#7fa35c", "#b0b7bf"];
let brush = 0; // 塗る区画
/* 区画を選んで、地図の州を押すと塗り替わる。州は実際の形（球面メッシュの区画）で描き、区画の境目を太線にする */
function paintMap(st, v, cells) {
  brush = Math.min(brush, v.names.length - 1);
  const { mesh, cell } = S.w.world, D = Math.PI / 180, TAU = 2 * Math.PI;
  const lon0 = cell.lon[cells[0].cell] * D, k = Math.cos((cells.reduce((s, c) => s + cell.lat[c.cell], 0) / cells.length) * D) || 1;
  const xyz = mesh.centerXYZ, near = (x) => { let best = cells[0], bd = -2; for (const c of cells) { const d = xyz[3 * x] * xyz[3 * c.cell] + xyz[3 * x + 1] * xyz[3 * c.cell + 1] + xyz[3 * x + 2] * xyz[3 * c.cell + 2]; if (d > bd) { bd = d; best = c; } } return best; };
  const land = new Map(cells.map((c) => [c.cell, c]));
  for (const g of Object.values(S.w.civ.groups)) if (g.stateId === st.id) for (const x of g.cells ?? territoryOf(S.w.world, g.cell)) if (!land.has(x)) land.set(x, near(x));
  const shapes = [...land].map(([id, c]) => {
    const q = cellViewPolygon(mesh, id), turn = Math.round((lon0 - cell.lon[c.cell] * D) / TAU) * TAU; // 経度の継ぎ目をまたぐ国は、同じ側へ寄せる
    return { c, id, pts: Array.from(q.lon, (lo, i) => [(lo + turn) * k, -q.lat[i]]) };
  });
  const all = shapes.flatMap((x) => x.pts), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, ht = Math.max(...ys) - y0 || 1, SC = 1000 / Math.max(w, ht), pad = 8;
  const X = (x) => ((x - x0) * SC + pad).toFixed(1), Y = (y) => ((y - y0) * SC + pad).toFixed(1);
  const NS = "http://www.w3.org/2000/svg", el = (n, a) => { const e = document.createElementNS(NS, n); for (const key in a) e.setAttribute(key, a[key]); return e; };
  const svg = el("svg", { viewBox: `0 0 ${(w * SC + pad * 2).toFixed(0)} ${(ht * SC + pad * 2).toFixed(0)}`, class: "v-paint", role: "group", "aria-label": "区画の地図" });
  const edges = new Map();
  for (const { c, id, pts } of shapes) {
    const part = v.assign[c.cell], poly = el("polygon", { points: pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" "), fill: HUES[part % HUES.length], class: "v-paint-cell", "data-cell": id });
    const t = el("title", {}); t.textContent = `${c.name}（${v.names[part] || `${v.label}${part + 1}`}）`; poly.append(t);
    poly.addEventListener("click", () => { v.assign[c.cell] = brush; re(); });
    svg.append(poly);
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], e = [`${X(a[0])},${Y(a[1])}`, `${X(b[0])},${Y(b[1])}`], key = [...e].sort().join(" "); const cur = edges.get(key); if (cur) cur.parts.add(part); else edges.set(key, { e, parts: new Set([part]), n: 0 }); edges.get(key).n++; });
  }
  for (const { e, parts, n } of edges.values()) if (parts.size > 1 || n === 1) { const [a, b] = e.map((s) => s.split(",")); svg.append(el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: "v-paint-edge" })); }
  for (const { c, id, pts } of shapes) {
    if (id !== c.cell) continue;
    const t = el("text", { x: X(pts.reduce((s, p) => s + p[0], 0) / pts.length), y: Y(pts.reduce((s, p) => s + p[1], 0) / pts.length), class: "v-paint-no" });
    t.textContent = v.assign[c.cell] + 1; svg.append(t);
  }
  return h("div", { class: "v-paintbox" }, h("small", { class: "v-mut" }, "塗る区画を選んで、地図の州を押してください"),
    h("div", { class: "wchips" }, ...v.names.map((n, i) => h("button", { type: "button", class: "wchip" + (i === brush ? " on" : ""), "aria-pressed": i === brush, style: `border-left:10px solid ${HUES[i % HUES.length]}`, onclick: () => { brush = i; re(); } }, `${i + 1}　${n || `${v.label}${i + 1}`}`))), svg);
}
function divisionsIn(st, p, f) {
  const ctx = ctxOf(), v = p[f.k], cells = cellsOf(ctx, st), max = Math.max(1, Math.min(12, cells.length)), kids = [];
  const remake = (n) => { const q = partition(ctx, st, n); v.n = q.names.length; v.names = q.names; v.assign = q.assign; re(); };
  kids.push(h("div", {}, h("small", { class: "v-mut" }, `国には ${cells.length} の州があります。いくつの区画に分けますか`), h("div", {}, ...Array.from({ length: max }, (_, i) => chip(String(i + 1), v.n === i + 1, () => remake(i + 1))))));
  kids.push(h("div", {}, h("small", { class: "v-mut" }, "区画の呼び名"), h("div", {}, ...(UNIT_LABELS[f.kind] ?? []).map(([k, ja]) => chip(ja, v.label === k, () => { v.label = k; re(); })))));
  kids.push(h("div", { class: "v-row-btns" }, Btn("区割りをつくり直す（おまかせ）", () => remake(v.n), "g", { size: "s", title: "国の中心から離れた州を種にして、近い州をまとめ直す" })));
  kids.push(h("div", { class: "v-fgrid" }, ...v.names.map((nme, i) => h("label", { class: "v-flab" }, h("span", {}, `${v.label} ${i + 1}（${Object.values(v.assign).filter((a) => a === i).length} 州）`),
    h("input", { type: "text", class: "v-in", value: nme, maxlength: 20, "aria-label": `${v.label}${i + 1}の名前`, oninput: (e) => { v.names[i] = e.target.value; } })))));
  kids.push(paintMap(st, v, cells));
  if (v.powers) {
    kids.push(H3("権限の配分", "それぞれを、中央が持つか、構成する地域が持つか、共有するか"));
    kids.push(h("div", { class: "v-powers" }, ...POWERS.map(([k, ja]) => h("div", { class: "v-pw" }, h("b", {}, ja), h("div", {}, ...Object.entries(POWER_SIDE).map(([s, sja]) => chip(sja, v.powers[k] === s, () => { v.powers[k] = s; re(); })))))));
  }
  return field(f.label, null, ...kids);
}
function controlOf(st, p, f) {
  const ctx = ctxOf();
  switch (f.t) {
    case "text": return textIn(p, f);
    case "select": return selectIn(p, f);
    case "multi": return multiIn(p, f);
    case "range": return rangeIn(p, f);
    case "religion": return religionIn(st, p, f);
    case "religions": return pickIn(p, f, religionsIn(ctx, st), { single: false });
    case "language": return pickIn(p, f, languagesIn(ctx, st), { single: true });
    case "languages": return pickIn(p, f, languagesIn(ctx, st), { single: false });
    case "cultures": return pickIn(p, f, f.minority ? culturesIn(ctx, st).slice(1) : culturesIn(ctx, st), { single: false });
    case "divisions": return divisionsIn(st, p, f);
  }
  return null;
}

function body(st, d, form, draft) {
  const ctx = ctxOf(), p = draft.payload, mine = S.w.civ.wcde?.control?.stateId === st.id, row = listActions(ctx, st).find((x) => x.def.id === d.id);
  const root = h("div", { class: "v-aform" }), kids = [];
  kids.push(h("p", { class: "v-ad" }, d.desc), form.intro ? Mut(form.intro) : null);
  if (row) kids.push(h("small", { class: "v-mut" }, `${KIND_JA[d.kind]}　${d.kind === "order" || d.kind === "plan" ? `${d.months}か月・月 ${Math.round(row.mcost * 10) / 10}` : d.kind === "talks" ? "返答まで数か月" : `約 ${row.months}か月・費用 ${Math.round(row.cost)}`}${d.kind === "law" || d.kind === "decision" ? `　いまの通りやすさ ${pc(row.p)}` : ""}`));
  if (d.kind === "talks") kids.push(field("相手の国", null, h("select", { class: "v-in", "aria-label": "相手の国", onchange: (e) => { draft.target = e.target.value; (S.actTarget ??= {})[d.id] = draft.target; } }, h("option", { value: "" }, "相手の国を選ぶ"),
    ...aliveStates().filter((s) => s.id !== st.id).sort((a, b) => (a.name < b.name ? -1 : 1)).map((s) => h("option", { value: s.id, selected: draft.target === s.id }, s.name)))));
  for (const f of form.fields) kids.push(controlOf(st, p, f));
  root.append(...kids.filter(Boolean));
  // 下: 決まる中身の確認と、決定
  const sum = h("div", { class: "v-card v-fsum" }, H3("決まる中身"), ...describePayload(ctx, st, d, p).map((l) => h("div", { class: "v-fsum-l" }, l)));
  const err = h("span", { class: "v-why" }, draft.err || "");
  const why = (row ? row.reason : "いまの技術・時代では着手できません") ?? (d.kind === "talks" && !draft.target ? "相手の国を選んでください" : null);
  const go = () => {
    const chk = sanitizePayload(ctx, st, d, p); if (!chk.ok) { draft.err = chk.error; err.textContent = chk.error; return; }
    const r = act({ type: "action.start", stateId: st.id, key: d.id, target: d.kind === "talks" ? draft.target || null : null, payload: chk.payload });
    if (r.ok) back(st.id); else { draft.err = r.error ?? "着手できませんでした"; re(); } // 命令は画面を作り直すので、理由は下書きに置いて描き直す
  };
  root.append(sum, h("div", { class: "v-row-btns" },
    mine ? Btn(startLabel(d), go, "", { disabled: !!why, id: "form-go", "data-start": d.id }) : Tag("担当する国でのみ決められます"),
    Btn("おまかせで埋める", () => { draft.payload = defaultPayload(ctx, st, d, { random: true }); draft.err = ""; re(); }, "g", { id: "form-auto", title: "選択肢を決定的な乱数で選び直す（アルゴリズム国家が着手するときと同じ）" }),
    Btn("やめる", () => back(st.id), "g")), why ? h("span", { class: "v-why" }, why) : null, err);
  return root;
}
