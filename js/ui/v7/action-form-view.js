// v7.11: 国家行動の「中身」を決める全面画面。行動のカードの「中身を決める」から開く。
//   国教の制定なら宗教を選ぶか新しく興し、連邦制なら連邦の区切りと権限を決める、というように、行動ごとの項目（js/core/wcde/action-forms.js の FORMS）を並べる。
//   決めた中身は action.start の payload として渡り、世界を変えるのは action.start だけ（js/core/wcde/commands.js）。入力の途中の値は S.actDraft に持ち、世界には置かない。
import { H3, Btn, Mut, Slider, Tag, h } from "./ui.js";
import { S, act, aliveStates } from "../v6/store.js";
import { listActions } from "../../core/wcde/nation-actions.js";
import { ACTION_BY_ID, KIND_JA } from "../../core/wcde/nation-actions-data.js";
import { FORMS, defaultPayload, newReligionDefault, sanitizePayload, describePayload, religionsIn, languagesIn, culturesIn, cellsOf, partition, POWERS, POWER_SIDE, UNIT_LABELS } from "../../core/wcde/action-forms.js";
import { RELIGION_KINDS } from "../../core/civ/culture.js";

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
    const n = (key, label, ph, max) => h("label", { class: "v-fl" }, h("span", {}, label), h("input", { type: "text", class: "v-in", value: v[key] ?? "", maxlength: max, "aria-label": label, placeholder: ph, oninput: (e) => { v[key] = e.target.value; } }));
    kids.push(h("div", { class: "v-card v-newrel" }, n("name", "宗教の名前", "〇〇教", 16), n("deity", "信じる神・聖なるものの名", "", 14),
      h("label", { class: "v-fl" }, h("span", {}, "系統"), h("select", { class: "v-in", onchange: (e) => { v.kind = e.target.value; } }, ...RELIGION_KINDS.map((k) => h("option", { value: k, selected: v.kind === k }, k)))),
      h("label", { class: "v-fl" }, h("span", {}, "教えの中心"), h("select", { class: "v-in", onchange: (e) => { v.core = e.target.value; } }, ...CORE.map(([k, ja]) => h("option", { value: k, selected: v.core === k }, ja)))),
      Mut("成就すると、首都に最初の信徒が生まれ、世界の宗教の一つとして残ります。")));
  }
  return field(f.label, f.existingOnly ? "国民の宗教から選ぶ" : "国民の宗教から選ぶか、新しく興す", ...kids);
}
function divisionsIn(st, p, f) {
  const ctx = ctxOf(), v = p[f.k], cells = cellsOf(ctx, st), max = Math.max(1, Math.min(12, cells.length)), kids = [];
  const remake = (n) => { const q = partition(ctx, st, n); v.n = q.names.length; v.names = q.names; v.assign = q.assign; re(); };
  kids.push(h("div", {}, h("small", { class: "v-mut" }, `国には ${cells.length} の州があります。いくつの区画に分けますか`), h("div", {}, ...Array.from({ length: max }, (_, i) => chip(String(i + 1), v.n === i + 1, () => remake(i + 1))))));
  kids.push(h("div", {}, h("small", { class: "v-mut" }, "区画の呼び名"), h("div", {}, ...(UNIT_LABELS[f.kind] ?? []).map(([k, ja]) => chip(ja, v.label === k, () => { v.label = k; re(); })))));
  kids.push(h("div", { class: "v-row-btns" }, Btn("区割りをつくり直す（おまかせ）", () => remake(v.n), "g", { size: "s", title: "国の中心から離れた州を種にして、近い州をまとめ直す" })));
  kids.push(h("div", { class: "v-fgrid" }, ...v.names.map((nme, i) => h("label", { class: "v-fl" }, h("span", {}, `${v.label} ${i + 1}（${Object.values(v.assign).filter((a) => a === i).length} 州）`),
    h("input", { type: "text", class: "v-in", value: nme, maxlength: 20, "aria-label": `${v.label}${i + 1}の名前`, oninput: (e) => { v.names[i] = e.target.value; } })))));
  kids.push(h("details", { class: "v-ver" }, h("summary", {}, "州をどの区画に入れるか（押すと開く）"),
    h("div", { class: "v-fscroll" }, ...cells.map((c) => h("label", { class: "v-fl v-fl-row" }, h("span", {}, `${c.name}`), h("select", { class: "v-in", "aria-label": `${c.name}の区画`, onchange: (e) => { v.assign[c.cell] = Number(e.target.value); re(); } },
      ...v.names.map((nme, i) => h("option", { value: i, selected: v.assign[c.cell] === i }, nme || `${v.label}${i + 1}`))))))));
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
  const why = row?.reason ?? (d.kind === "talks" && !draft.target ? "相手の国を選んでください" : null);
  const go = () => {
    const chk = sanitizePayload(ctx, st, d, p); if (!chk.ok) { draft.err = chk.error; err.textContent = chk.error; return; }
    const r = act({ type: "action.start", stateId: st.id, key: d.id, target: d.kind === "talks" ? draft.target || null : null, payload: chk.payload });
    if (r.ok) back(st.id); else { draft.err = r.error ?? "着手できませんでした"; err.textContent = draft.err; }
  };
  root.append(sum, h("div", { class: "v-row-btns" },
    mine ? Btn(startLabel(d), go, "", { disabled: !!why, id: "form-go", "data-start": d.id }) : Tag("担当する国でのみ決められます"),
    Btn("おまかせで埋める", () => { draft.payload = defaultPayload(ctx, st, d, { random: true }); draft.err = ""; re(); }, "g", { id: "form-auto", title: "選択肢を決定的な乱数で選び直す（アルゴリズム国家が着手するときと同じ）" }),
    Btn("やめる", () => back(st.id), "g")), why ? h("span", { class: "v-why" }, why) : null, err);
  return root;
}
