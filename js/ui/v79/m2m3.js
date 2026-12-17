// v7.9.x M2・M3 の画面（拡張。js/ui/v79/index.js の register(api) から register(api) を呼ぶ）。docs/UI_HOST_API.md に従い、既存の画面・CSS・地図は書き換えず api だけを通す。
//   技術の一覧表 : openScreen("techmatrix", { id: 国 })  … 分野 × 時代段の表。セルを押すと、その技術の一覧（採用済み・採用可・前提不足、最初の発見国・年）
//   外交の危機   : openScreen("crisis", { id: 国, crisisId? }) … 危機の一覧と、段階・期限・動員の時計を 1 本の帯に。要求・同盟ブロック・経緯。担当国の操作（命令は crisis-commands.js）
//   読むだけは core を直接読む（世界は書き換えない）。世界を変えるのは api.act の命令だけ。
import { techView } from "../../core/wcde/techview.js";
import { crisesOf, crisisView, isActiveCrisis, CRISIS_STAGES } from "../../core/wcde/crisis.js";

const css = `
.m23-tbl { border-collapse: collapse; width: 100%; font: 12px/1.4 var(--go); }
.m23-tbl th, .m23-tbl td { border: 1px solid var(--ln); padding: 4px 6px; text-align: center; }
.m23-tbl th { color: var(--mu); font-weight: 700; background: var(--fill); }
.m23-tbl td.lane { text-align: left; color: var(--tx); white-space: nowrap; }
.m23-tbl td.cell { cursor: pointer; color: var(--mu); }
.m23-tbl td.cell.some { color: var(--tx); }
.m23-tbl td.cell.avail { border-color: var(--br); color: var(--br); }
.m23-tbl td.cell.sel { background: var(--fill2); outline: 1px solid var(--lh); }
.m23-bar { display: flex; gap: 2px; margin: 8px 0; }
.m23-bar > div { flex: 1; padding: 6px 4px; text-align: center; font: 700 12px/1.2 var(--go); border: 1px solid var(--ln); color: var(--mu); }
.m23-bar > div.done { color: var(--ok); border-color: var(--ok); }
.m23-bar > div.cur { color: var(--on-br); background: var(--br); border-color: var(--br); }
.m23-clock { height: 8px; background: var(--fill); border: 1px solid var(--ln); margin: 2px 0 8px; }
.m23-clock > i { display: block; height: 100%; background: var(--br); }
`;
let styled = false;
const ensureStyle = () => { if (styled || typeof document === "undefined") return; const s = document.createElement("style"); s.textContent = css; document.head.append(s); styled = true; };
const STATE_JA = { adopted: "採用済み", available: "採用できる", locked: "前提が足りない" };
const STATE_CLS = { adopted: "ok", available: "wa", locked: "" };

export function register(api) {
  const { h } = { h: (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props ?? {})) { if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (v === true) el.setAttribute(k, ""); else if (v !== false && v != null) el.setAttribute(k, v); } for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); return el; } };
  const { H3, Btn, Row, Mut, Tag } = api.ui, civ = () => api.world().civ;
  const nameOf = (id) => civ().states[id]?.name ?? "（不明）";

  // ---- 技術の一覧表
  const TM = { lane: null, stage: null };
  api.registerScreen("techmatrix", (sc) => ({
    key: "techmatrix", title: "技術の一覧表", wide: true, onClose: () => { api.closeScreen(); },
    build: () => {
      ensureStyle(); const v = techView(civ(), { stateId: sc.id }), root = h("div", {});
      root.append(Mut(`採用 ${v.totals.adopted} / ${v.totals.all}。分野をまたぐ前提の辺は ${v.totals.cross} 本。表のマスを押すと、その技術が並びます。`));
      const tbl = h("table", { class: "m23-tbl" }), head = h("tr", {}, h("th", {}, "分野"), ...v.stages.map((s) => h("th", {}, s.ja ?? s)));
      tbl.append(head);
      for (const l of v.lanes) { const row = h("tr", {}, h("td", { class: "lane" }, l.ja)); v.matrix[l.id].forEach((c, i) => row.append(h("td", { class: "cell" + (c.total ? " some" : "") + (c.available ? " avail" : "") + (TM.lane === l.id && TM.stage === i ? " sel" : ""), onclick: () => { TM.lane = l.id; TM.stage = i; api.rerender(); } }, c.total ? `${c.adopted}/${c.total}` : "ー"))); tbl.append(row); }
      root.append(h("div", { style: "overflow-x:auto" }, tbl));
      if (TM.lane != null) { const list = v.nodes.filter((n) => n.lane === TM.lane && n.stage === TM.stage || false); const full = techView(civ(), { stateId: sc.id, field: TM.lane }).nodes.filter((n) => n.stage === TM.stage), ja = v.lanes.find((l) => l.id === TM.lane)?.ja; void list;
        root.append(H3(`${ja}・${v.stages[TM.stage]?.ja ?? v.stages[TM.stage]}`, `${full.length} 件`)); for (const n of full) root.append(Row({ title: n.ja, sub: n.first ? `最初の発見: ${n.first.name ?? "先史"}${n.first.year != null ? `（${n.first.year}年）` : ""}` : null, tag: Tag(STATE_JA[n.state], STATE_CLS[n.state]) })); }
      return root;
    },
  }));

  // ---- 外交の危機
  const CV = { id: null };
  api.registerScreen("crisis", (sc) => ({
    key: "crisis", title: "外交の危機", wide: true, onClose: () => { api.closeScreen(); },
    build: () => {
      ensureStyle(); const ctx = api.world().sim.ctx, me = sc.id, all = Object.values(crisesOf(civ())).filter((c) => isActiveCrisis(c) && (!me || c.a === me || c.b === me || c.blocs.a.includes(me) || c.blocs.b.includes(me))), root = h("div", {});
      if (!all.length) { root.append(Mut("いま開いている危機はありません。危機は、緊張・最後通牒・動員の段階を踏んでから戦争になります。")); return root; }
      const cur = all.find((c) => c.id === (sc.crisisId ?? CV.id)) ?? all[0]; CV.id = cur.id;
      for (const c of all) root.append(Row({ title: `${nameOf(c.a)}と${nameOf(c.b)}`, sub: CRISIS_STAGES[c.stage], on: c.id === cur.id, onclick: () => { CV.id = c.id; api.rerender(); } }));
      const v = crisisView(ctx, cur), mine = me === cur.a || me === cur.b;
      root.append(H3(`${v.a.name}と${v.b.name}`, v.name ?? v.stageJa), h("div", { class: "m23-bar" }, ...v.order.map((o) => h("div", { class: o.done ? "done" : o.current ? "cur" : "" }, o.ja))));
      if (v.monthsLeft != null) root.append(Mut(`最後通牒の期限まで ${v.monthsLeft} か月`));
      for (const id of [v.a.id, v.b.id]) { const p = v.mobil[id] ?? 0, sp = id === v.a.id ? v.speed.a : v.speed.b; root.append(h("div", {}, h("small", {}, `${nameOf(id)}の動員 ${Math.round(p * 100)}%${sp ? `（月 ${Math.round(sp.rate * 100)}%）` : ""}`), h("div", { class: "m23-clock" }, h("i", { style: `width:${Math.round(p * 100)}%` })))); }
      if (v.demands.primary.length) root.append(H3("要求"), Mut(`主要（受け入れれば履行される）: ${v.demands.primary.join("・")}`), v.demands.secondary.length ? Mut(`副次（戦争になったときだけ有効）: ${v.demands.secondary.join("・")}`) : null);
      root.append(H3("同盟ブロック"), Mut(`${v.a.name}側: ${v.blocs.a.map((x) => x.name).join("・") || "なし"}`), Mut(`${v.b.name}側: ${v.blocs.b.map((x) => x.name).join("・") || "なし"}`));
      if (v.tension) root.append(H3("緊張の内訳", `${Math.round(v.tension.value * 100)}%`), ...v.tension.parts.filter((p) => p.v > 0).map((p) => Mut(`${p.k}: ${Math.round(p.v * 100)}`)));
      if (mine && api.state().controlled !== false) { const go = (type, extra = {}) => { api.act({ type, stateId: me, crisisId: cur.id, ...extra }); api.rerender(); }; const bar = h("div", { class: "v-actions" });
        if (me === cur.b && cur.stage === "ultimatum") bar.append(Btn("主要要求を受け入れる", () => go("crisis.respond", { choice: "accept" }), "pri"), Btn("拒否する", () => go("crisis.respond", { choice: "reject" })));
        if (me === cur.a) bar.append(Btn("次の段階へ進める", () => go("crisis.escalate"), "pri"));
        if (cur.stage !== "tension") bar.append(Btn("部分動員", () => go("crisis.mobilize", { level: "partial" })), Btn("総動員", () => go("crisis.mobilize", { level: "full" })));
        bar.append(Btn("引き下がる", () => go("crisis.backdown"))); root.append(bar); }
      else if (me) root.append(Btn("調停する", () => { api.act({ type: "crisis.mediate", stateId: me, crisisId: cur.id }); api.rerender(); }), Mut("調停できるのは第三国だけ。同じブロックの国は調停しにくい"));
      root.append(H3("経緯")); for (const x of [...v.history].reverse().slice(0, 12)) root.append(Mut(`${x.byName ? `${x.byName}: ` : ""}${x.reason}`));
      return root;
    },
  }));
}
