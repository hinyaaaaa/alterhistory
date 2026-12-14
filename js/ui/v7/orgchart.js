// v7.5.0: 組織図の全画面キャンバス（設計ルール R06〜R12）。
//   役職のノードを自由に置く（ドラッグ）。拡大縮小・移動・検索・追加・削除・改名ができる。矢印は「指揮」と「任命」の 2 種類だけ。
//   状態は 6 種（国家元首・政府首班・立法府代表・司法府代表・最高軍事指揮官・最高神祇官）で、各状態は国に 1 つの役職にだけ付く。1 つの役職に複数の状態は可。
//   上にあるほど公式な序列が高い（実際の影響力とは別）。名前を変えても、候補の元データ・効果は変わらない。
import { h, sv } from "../v6/common.js";
import { candidates, STATUSES, STATUS_JA, LINK_KINDS, autoLayout, defaultOrg, checkOrg, headOf, tierOf, summaryOf, NAME_MAX } from "../../core/wcde/org.js";
import { officeInfo, OFFICE_DOMAIN_JA, BUFF_JA } from "../../core/wcde/regimes.js";
import { postsOf, postIdOf, postMult } from "../../core/wcde/posts.js";
import { S as APP, act, controlled } from "../v6/store.js";
import { civ } from "./panels-common.js";
import { traitJa, sgn, seatCandidates } from "./post-seats.js";

const SHORT = { head: "元", gov: "政", leg: "立", jud: "司", mil: "軍", rel: "神" }, W = 168, H = 50, COL = { command: "#8fb7d8", appoint: "#d8b45a" };
const clone = (o) => JSON.parse(JSON.stringify(o));

/** 組織図を開く。regime: 政体 id／org: 現在の組織図／onSave(org): 保存（検証済み）／title: 見出し */
export function openOrgChart({ regime, org, title = "組織図", onSave, note = "", live = null }) {
  // v7.7.1: live = { stateId } のとき、組織図が「役職・任命」の唯一の画面になる（席の人物・任命・解任・軍の席）。任命はすぐ世界に反映され、構成の変更は「この組織図にする」で反映される
  const st0 = () => (live ? civ().states[live.stateId] : null), mine = () => !!live && controlled() === live.stateId;
  const seats = () => (live ? postsOf(civ(), live.stateId) : []), seatOf = (id) => seats().find((x) => x.post === postIdOf.office(id));
  const lib = candidates(regime), byId = new Map(lib.map((c) => [c.id, c]));
  const O = clone(org?.nodes?.length ? org : defaultOrg(regime));
  const V = { x: 0, y: 0, k: 1 }, S = { tool: "move", sel: null, seat: null, from: null, q: "", err: "", drag: null };
  const root = h("div", { class: "ogc" }), svg = sv("svg", { class: "ogc-svg" }), gl = sv("g", {}), gn = sv("g", {});
  svg.append(sv("defs", {}, ...Object.entries(COL).map(([k, c]) => sv("marker", { id: "ogc-ar-" + k, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, sv("path", { d: "M0 0L10 5L0 10z", fill: c })))), gl, gn);
  const nameOf = (n) => n.name ?? byId.get(n.id)?.ja ?? n.id, node = (id) => O.nodes.find((n) => n.id === id);
  const apply = () => svg.setAttribute("viewBox", `${V.x} ${V.y} ${svg.clientWidth / V.k || 1000} ${svg.clientHeight / V.k || 700}`);
  const center = (all = false) => { const xs = O.nodes.map((n) => n.x), ys = O.nodes.map((n) => n.y), cx = (Math.min(...xs) + Math.max(...xs) + W) / 2, cy = (Math.min(...ys) + Math.max(...ys) + H) / 2, w = svg.clientWidth || 1000, hh = svg.clientHeight || 700; V.k = Math.min(1, w / (Math.max(...xs) - Math.min(...xs) + W * 2), hh / (Math.max(...ys) - Math.min(...ys) + H * 3)); if (!all) { V.k = Math.max(V.k, 0.8); V.y = Math.min(...ys) - 30; V.x = cx - w / V.k / 2; apply(); return; } V.x = cx - w / V.k / 2; V.y = cy - hh / V.k / 2; apply(); };
  const toWorld = (e) => { const r = svg.getBoundingClientRect(); return [V.x + (e.clientX - r.left) / V.k, V.y + (e.clientY - r.top) / V.k]; };

  const draw = () => {
    gl.replaceChildren(); gn.replaceChildren();
    for (const l of O.links) { const a = node(l.a), b = node(l.b); if (!a || !b) continue; const x1 = a.x + W / 2, y1 = a.y + H, x2 = b.x + W / 2, y2 = b.y, my = (y1 + y2) / 2; gl.append(sv("path", { d: `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`, fill: "none", stroke: COL[l.k], "stroke-width": 2, "stroke-dasharray": l.k === "appoint" ? "7 4" : "", "marker-end": `url(#ogc-ar-${l.k})`, "data-link": `${l.a}>${l.b}>${l.k}`, onclick: () => { if (S.tool !== "move") return; O.links = O.links.filter((x) => x !== l); draw(); } })); }
    const q = S.q.trim();
    for (const n of O.nodes) {
      const info = officeInfo(n.id), hit = q && (nameOf(n).includes(q) || byId.get(n.id)?.ja.includes(q)), sel = S.sel === n.id, from = S.from === n.id;
      const g = sv("g", { transform: `translate(${n.x} ${n.y})`, class: "ogc-n" + (sel ? " sel" : "") + (hit ? " hit" : ""), "data-node": n.id, onpointerdown: (e) => { e.stopPropagation(); if (S.tool === "move") { const [wx, wy] = toWorld(e); S.drag = { id: n.id, dx: wx - n.x, dy: wy - n.y, moved: false }; try { svg.setPointerCapture?.(e.pointerId); } catch { /* 合成イベントなど */ } S.sel = n.id; S.seat = null; panel(); } else { S.sel = n.id; if (!S.from) S.from = n.id; else { const a = S.from, b = n.id; S.from = null; if (a !== b) { const ex = O.links.find((l) => l.a === a && l.b === b && l.k === S.tool); if (ex) O.links = O.links.filter((l) => l !== ex); else O.links.push({ a, b, k: S.tool }); } } draw(); panel(); } } },
        sv("rect", { width: W, height: H, rx: 9, fill: "var(--panel, #1b222b)", stroke: from ? "#fff" : sel ? "#d8b45a" : hit ? "#6fc28a" : "rgba(255,255,255,.22)", "stroke-width": sel || from || hit ? 2.2 : 1 }),
        sv("text", { x: 10, y: 21, fill: "currentColor", "font-size": 13, "font-weight": 700 }, nameOf(n).length > 11 ? nameOf(n).slice(0, 10) + "…" : nameOf(n)),
        sv("text", { x: 10, y: 39, fill: "currentColor", "font-size": 10, opacity: 0.7 }, (live && seatOf(n.id) ? (seatOf(n.id).holder.name ?? "空席") : `${OFFICE_DOMAIN_JA[info?.dom] ?? ""}${n.name != null && byId.get(n.id) ? "　（" + byId.get(n.id).ja + "）" : ""}`).slice(0, 22)),
        sv("text", { x: W - 8, y: H - 7, "text-anchor": "end", "font-size": 9, opacity: 0.55 }, `維持 ${info?.tier ?? 1}`), // v7.5.1: 役職の維持の重さ（段）
        ...n.status.map((s, i) => sv("g", { transform: `translate(${W - 6 - (i + 1) * 20} -9)` }, sv("circle", { cx: 9, cy: 9, r: 9, fill: "#d8b45a" }), sv("text", { x: 9, y: 13, "text-anchor": "middle", "font-size": 10, "font-weight": 800, fill: "#222" }, SHORT[s]))));
      gn.append(g);
    }
    { const units = O.nodes.reduce((a, n) => a + (officeInfo(n.id)?.tier ?? 1), 0); up.textContent = `維持費 ${units} 段（人口が多いほど重い）`; up.title = "役職の維持の重さの合計。国庫から 3 か月ごとに引かれる"; }
  };

  // ---- 右の欄（選んだ役職）と左の欄（候補） ----
  const side = h("div", { class: "ogc-side" }), cand = h("div", { class: "ogc-cand" }), err = h("div", { class: "ogc-err" }), cnt = h("span", { class: "ogc-cnt" }), up = h("span", { class: "ogc-cnt", style: "margin-left:8px" });
  const toggleStatus = (n, s) => { if (n.status.includes(s)) n.status = n.status.filter((x) => x !== s); else { for (const o of O.nodes) o.status = o.status.filter((x) => x !== s); n.status.push(s); } draw(); panel(); };
  const seatBlock = (seat) => {
    if (!live || !seat) return live ? [h("small", { class: "ogc-hint" }, "この役職は、「この組織図にする」を押すと席ができます")] : [];
    const hd = seat.holder, can = mine(), cs = seatCandidates(st0(), seat), after = () => { draw(); panel(); seatList(); APP.hooks.panel?.(); };
    return [h("hr", {}), h("b", {}, "いまの担当者"), h("div", { class: "ogc-holder" }, h("b", {}, hd.name ?? "空席"), hd.name ? h("small", {}, `${hd.age ?? "?"}歳・能力 ${Math.round((hd.skill ?? 0) * 100)}・${hd.traits.map(traitJa).join("・") || "特性なし"}${seat.kind === "office" ? `・効果 ${sgn(hd.mult)}` : ""}`) : null),
      can && hd.name && seat.kind !== "corps" ? h("button", { class: "ogc-del", id: "post-dismiss", onclick: () => { act({ type: "post.dismiss", stateId: live.stateId, post: seat.post }); after(); } }, "解任する") : null,
      h("b", {}, "候補"), cs.length ? h("div", { class: "ogc-cands" }, ...cs.map((c) => h("div", { class: "ogc-crow" }, h("span", {}, h("b", {}, c.name), h("small", {}, `${c.age}歳・能力 ${Math.round(c.skill * 100)}${c.traits.length ? "・" + c.traits.map(traitJa).join("・") : ""}${seat.kind === "office" ? `・効果 ${sgn(postMult(seat.domain, { sk: c.skill, tr: c.traits }))}` : ""}`)), can ? h("button", { class: "ogc-tool ok", id: `appoint-${c.id}`, onclick: () => { act({ type: "post.appoint", stateId: live.stateId, post: seat.post, figureId: c.id }); after(); } }, "任命") : null))) : h("small", { class: "ogc-hint" }, "候補はまだいません（年に一度、補充されます）"),
      can ? null : h("small", { class: "ogc-hint" }, "担当国ではないので、見るだけです")];
  };
  const liveBlock = (seat) => seatBlock(seat);
  const seatBox = h("div", { class: "ogc-seats" });
  const seatList = () => {
    seatBox.replaceChildren(); if (!live) return;
    const ms = seats().filter((x) => x.kind !== "office"); if (!ms.length) return;
    seatBox.append(h("b", {}, `軍の席（${ms.length}）`), ...ms.map((x) => h("button", { class: "ogc-row" + (S.seat === x.post ? " used" : ""), onclick: () => { S.seat = x.post; S.sel = null; panel(); seatList(); } }, h("b", {}, x.label), h("small", {}, x.holder.name ?? "空席"))));
  };
  const panel = () => {
    const n = S.sel ? node(S.sel) : null; side.replaceChildren(); cnt.textContent = `${O.nodes.length} 役職`;
    const st = h("div", { class: "ogc-stat" }, ...STATUSES.map(([s, ja]) => { const at = O.nodes.find((x) => x.status.includes(s)); return h("small", { class: at ? "on" : "" }, `${ja}: ${at ? nameOf(at) : "—"}`); }));
    side.append(h("b", {}, "状態（各 1 役職だけ）"), st);
    if (!n && S.seat) { const sx = seats().find((x) => x.post === S.seat); if (sx) { side.append(h("hr", {}), h("b", {}, sx.label), ...seatBlock(sx)); return; } }
    if (!n) { side.append(h("p", { class: "ogc-hint" }, "役職を選ぶと、名前・状態・効果を編集できます。矢印は「指揮」「任命」の道具で、元の役職→先の役職の順にクリックします（もう一度で消えます）。上にあるほど、公式な序列が高い扱いです。")); return; }
    const c = byId.get(n.id), info = officeInfo(n.id), fx = info ? Object.entries(info.fx).filter(([, v]) => v).map(([k, v]) => `${BUFF_JA[{ stab: "s", tax: "t", mil: "m", cult: "c", tech: "h", scout: "k", dipl: "d" }[k]] ?? k}${v > 0 ? "＋" : "－"}`).join("・") : "";
    const inp = h("input", { value: nameOf(n), maxlength: NAME_MAX, class: "ogc-in", onchange: (e) => { const v = e.target.value.trim(); n.name = v && v !== c?.ja ? v.slice(0, NAME_MAX) : null; draw(); panel(); } });
    side.append(h("hr", {}), h("b", {}, "役職"), inp, h("small", {}, `元の名前: ${c?.ja ?? n.id}／分野: ${c?.field ?? ""}`), h("small", {}, `由来: ${c?.origin ?? ""}`), c?.note ? h("small", {}, `条件・注意: ${c.note}`) : null, h("small", {}, fx ? `効果: ${fx}` : "効果: 軽微（分野の勢力の支持）"),
      ...liveBlock(seatOf(n.id)),
      h("div", { class: "ogc-chips" }, ...STATUSES.map(([s, ja]) => h("button", { class: "ogc-chip" + (n.status.includes(s) ? " on" : ""), onclick: () => toggleStatus(n, s) }, ja))),
      h("button", { class: "ogc-del", disabled: O.nodes.length <= 3 || undefined, onclick: () => { O.nodes = O.nodes.filter((x) => x !== n); O.links = O.links.filter((l) => l.a !== n.id && l.b !== n.id); S.sel = null; draw(); panel(); list(); } }, "この役職を外す"));
  };
  const list = () => {
    const q = S.q.trim(), placed = new Set(O.nodes.map((n) => n.id)); cand.replaceChildren();
    const rows = lib.filter((c) => (q ? c.ja.includes(q) || c.field.includes(q) : !c.cond || placed.has(c.id))).slice(0, 400); // 条件付きの固有称号は、検索したときだけ出す
    cand.append(...rows.map((c) => h("button", { class: "ogc-row" + (placed.has(c.id) ? " used" : ""), disabled: placed.has(c.id) || undefined, title: [c.field, c.origin, c.note].filter(Boolean).join("／"), onclick: () => { const [wx, wy] = [V.x + (svg.clientWidth / V.k) / 2 - W / 2, V.y + (svg.clientHeight / V.k) / 2 - H / 2]; O.nodes.push({ id: c.id, name: null, x: Math.round(wx), y: Math.round(wy), status: [] }); const hid = headOf(O); if (hid) O.links.push({ a: hid, b: c.id, k: "command" }); S.sel = c.id; draw(); panel(); list(); } }, h("b", {}, c.ja), h("small", {}, c.field + (c.cond ? "　条件付き" : "")))));
    if (!rows.length) cand.append(h("p", { class: "ogc-hint" }, "該当する候補がありません"));
  };

  // ---- 操作 ----
  svg.addEventListener("pointermove", (e) => { if (S.drag) { const n = node(S.drag.id), [wx, wy] = toWorld(e); n.x = Math.round(wx - S.drag.dx); n.y = Math.round(wy - S.drag.dy); S.drag.moved = true; draw(); } else if (S.pan) { V.x = S.pan.vx - (e.clientX - S.pan.sx) / V.k; V.y = S.pan.vy - (e.clientY - S.pan.sy) / V.k; apply(); } });
  svg.addEventListener("pointerup", () => { S.drag = null; S.pan = null; });
  svg.addEventListener("pointerdown", (e) => { S.sel = null; S.from = null; S.pan = { sx: e.clientX, sy: e.clientY, vx: V.x, vy: V.y }; draw(); panel(); });
  svg.addEventListener("wheel", (e) => { e.preventDefault(); const [wx, wy] = toWorld(e), k = Math.min(2.5, Math.max(0.25, V.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); V.x = wx - (e.clientX - svg.getBoundingClientRect().left) / k; V.y = wy - (e.clientY - svg.getBoundingClientRect().top) / k; V.k = k; apply(); }, { passive: false });
  const tool = (k, ja) => h("button", { class: "ogc-tool" + (S.tool === k ? " on" : ""), "data-tool": k, onclick: () => { S.tool = k; S.from = null; bar.querySelectorAll(".ogc-tool").forEach((b) => b.classList.toggle("on", b.dataset.tool === k)); draw(); } }, ja);
  const search = h("input", { class: "ogc-in", placeholder: "検索（役職名・分野）", oninput: (e) => { S.q = e.target.value; list(); draw(); } });
  const close = () => root.remove();
  const bar = h("div", { class: "ogc-bar" }, h("b", {}, title), h("small", {}, `${tierOf(regime)}　${summaryOf(regime).split("｜")[1] ?? ""}`), tool("move", "移動"), tool("command", "指揮の矢印"), tool("appoint", "任命の矢印"),
    h("button", { class: "ogc-tool", onclick: () => { autoLayout(O); draw(); center(); } }, "自動配置"), h("button", { class: "ogc-tool", onclick: () => center(true) }, "全体を表示"),
    h("button", { class: "ogc-tool", onclick: () => { Object.assign(O, defaultOrg(regime)); S.sel = null; draw(); panel(); list(); center(); } }, "初めの形に戻す"), search, cnt, up,
    h("button", { class: "ogc-tool ok", id: "ogc-save", onclick: () => { const e = checkOrg(regime, O); if (e) { err.textContent = e; return; } onSave?.(clone(O)); close(); } }, "この組織図にする"), h("button", { class: "ogc-tool", onclick: close }, "閉じる"));
  root.append(bar, err, h("div", { class: "ogc-body" }, h("div", { class: "ogc-left" }, h("b", {}, `置ける役職（${lib.length}）`), cand, seatBox), h("div", { class: "ogc-main" }, svg), side));
  if (note) err.textContent = note;
  document.body.append(root); draw(); panel(); list(); seatList(); center();
  return { close, org: () => clone(O) };
}
