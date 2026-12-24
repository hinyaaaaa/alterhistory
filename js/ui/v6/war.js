// v6.5.0: 戦争ページ。一覧は左のパネル、詳細は全面タブ（地図を覆う）。HoI4 風に、戦場の小さな地図・戦線の綱引き・両陣営の戦力バー・士気を出す。
//   経過は「主要な流れ」だけを種類ごとに色分け（外交・同盟・戦闘・占領・講和）。講和条約は名前のリンクで外交の講和条約ページへ飛ぶ。
import { courseSection } from "../v7/war-course-view.js";
import { TACTICS, availableTactics, tacticSlots } from "../../core/wcde/war-tactics.js";
import { h, btn, pct, n0, colorOf } from "./common.js";
import { notify } from "./notify.js";
import { S, act, stateName, controlled } from "./store.js";
import { listRow, sectioned, clearHl } from "./views-a.js";
import { flag, icon } from "./visual.js";
import { peaceKey, peaceName, peacesOf } from "./diplo.js";
import { POSTURES, postureOf, placeName } from "../../core/wcde/warfare.js";
import { conveneBlock } from "../../core/wcde/war-peace.js";
import { formatWorldDate } from "../../core/wcde/world.js";

const civ = () => S.w.civ,
  date = (mi) => formatWorldDate(S.w, mi),
  ym = (e) => `${e.date.year}年${e.date.month}月`;
const OUT = {
  aggressor_victory: "攻撃側の勝利",
  defender_victory: "防衛側の勝利",
  stalemate: "決着つかず",
  negotiated: "講和",
  state_dissolved: "国家の消滅",
};
const KIND = {
  diplomacy: ["外交", "#a58bd0"],
  ally: ["同盟", "#6fa8c9"],
  battle: ["戦闘", "#d0605a"],
  occupy: ["占領", "#d8b45a"],
  peace: ["講和", "#9fbf8a"],
};
export const warTitle = (x) => {
  const s = `${stateName(x.aggressor)} 対 ${stateName(x.defender)}`;
  return x.name ? `${x.name}（${s}）` : s;
};

/** 一覧: 担当国の戦争 → 進行中 → 終結。行を押すと全面タブで詳細 */
export function pWar() {
  const c = civ(),
    mine = controlled(),
    all = Object.values(c.wars).sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? -1 : 1)),
    box = h("div", {}, h("h2", {}, "戦争"));
  const sel = c.wars[S.war];
  if (sel)
    S.full = {
      key: "war",
      title: sel.name ?? "戦争",
      build: () => warDetail(sel),
      onClose: () => {
        S.war = null;
        clearHl();
      },
    };
  (S.fold ??= {}).endedWars ??= false; // v7.5.0: 終結した戦争は、既定で畳む
  const inW = (x) => mine && [...x.sides.a, ...x.sides.d].includes(mine),
    live = all.filter((x) => x.status === "active");
  box.append(
    live.length ? null : h("p", { class: "n" }, "進行中の戦争はありません。"), // v7.9: 空の画面にも次の一手を書く
    sectioned(
      [
        { title: "あなたの国の戦争", rows: live.filter(inW) },
        { title: "進行中の戦争", rows: live.filter((x) => !inW(x)) },
        { title: "終結した戦争", rows: all.filter((x) => x.status !== "active"), fold: "endedWars" },
      ],
      56,
      (x) =>
        listRow(
          { type: "war", id: x.id },
          [
            flag(x.aggressor, 26),
            flag(x.defender, 26),
            h("span", { class: "g" }, x.name ?? "戦争", h("small", { style: "display:block" }, `${stateName(x.aggressor)} 対 ${stateName(x.defender)}・${date(x.startedAt).split("年")[0]}年`)),
            h(
              "small",
              {},
              x.status === "active" ? `開戦 ${date(x.startedAt).split("月")[0]}月` : x.outcome === "aggressor_victory" ? `${stateName(x.aggressor)}の勝利` : x.outcome === "defender_victory" ? `${stateName(x.defender)}の勝利` : (OUT[x.outcome] ?? x.outcome),
            ),
          ],
          () => {
            S.war = x.id;
            S.hooks.render();
          },
          inW(x) ? "mine" : x.status === "active" ? "" : "dead",
        ),
    ),
  );
  return box;
}

/** 戦場の小さな地図: 両陣営の領土（青＝攻撃側・赤＝防衛側）と、占領された区画（黄） */
function miniMap(x) {
  const c = civ(),
    M = S.map,
    W = 320,
    H = 170,
    pts = [],
    side = (id) => (x.sides.a.includes(id) ? "a" : x.sides.d.includes(id) ? "d" : null),
    occ = new Set(x.occupied ?? []);
  for (const g of Object.values(c.groups)) {
    const s = g.stateId && side(g.stateId);
    if (!s && !occ.has(g.id)) continue;
    const cells = g.cells?.length ? g.cells : [g.cell],
      step = Math.max(1, Math.ceil(cells.length / 30));
    for (let i = 0; i < cells.length; i += step) {
      const [px, py] = M.proj(M.geo.cen[cells[i] * 2], M.geo.cen[cells[i] * 2 + 1], M.cv.width, M.cv.height);
      pts.push([px, py, s, occ.has(g.id)]);
    }
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "minimap");
  svg.setAttribute("width", "100%");
  if (!pts.length) return svg;
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys),
    k = Math.min((W - 24) / Math.max(1, x1 - x0), (H - 24) / Math.max(1, y1 - y0), 6),
    ox = (W - (x1 - x0) * k) / 2,
    oy = (H - (y1 - y0) * k) / 2;
  svg.innerHTML =
    `<rect width="${W}" height="${H}" fill="#12161c"/>` +
    pts
      .map(
        ([px, py, s, o]) =>
          `<circle cx="${(ox + (px - x0) * k).toFixed(1)}" cy="${(oy + (py - y0) * k).toFixed(1)}" r="${o ? 3.2 : 2.2}" fill="${o ? "#d8b45a" : s === "a" ? "#6fa8c9" : "#d0605a"}" fill-opacity="${o ? 0.95 : 0.7}"/>`,
      )
      .join("");
  return svg;
}
/** 綱引き: 戦況スコア（-100〜100）。左が攻撃側 */
const tug = (score) =>
  h(
    "div",
    { class: "tug", title: `戦況 ${Math.round(score)}` },
    h("i", { class: "a", style: `width:${50 + score / 2}%` }),
    h("i", { class: "d", style: `width:${50 - score / 2}%` }),
    h("b", { style: `left:${50 + score / 2}%` }),
  );

function sideBox(x, s) {
  const c = civ(),
    ids = x.sides[s],
    fs = Object.values(x.ops?.forces ?? {}).filter((f) => f.side === s),
    size = fs.reduce((a, f) => a + f.size, 0),
    mor = fs.length ? fs.reduce((a, f) => a + f.morale * f.size, 0) / Math.max(1, size) : 0,
    sup = fs.length ? fs.reduce((a, f) => a + f.supply * f.size, 0) / Math.max(1, size) : 0;
  return {
    size,
    el: h(
      "div",
      { class: "wside " + s },
      h("div", { class: "flags" }, ...ids.slice(0, 5).map((i) => h("span", { title: stateName(i) }, flag(i, 36)))),
      h("small", {}, ids.map(stateName).join("・")),
      h("div", { class: "wm" }, icon("sword", 14), h("b", { class: "sz" }, n0(size))),
      h(
        "div",
        { class: "wm", title: `士気 ${pct(mor)}` },
        h("small", {}, "士気"),
        h("span", { class: "barv" }, h("i", { style: `width:${mor * 100}%;background:#9fbf8a` })),
      ),
      h(
        "div",
        { class: "wm", title: `補給 ${pct(sup)}` },
        h("small", {}, "補給"),
        h("span", { class: "barv" }, h("i", { style: `width:${sup * 100}%;background:#d8b45a` })),
      ),
    ),
  };
  void c;
}

/** 主要な流れ: 開戦・同盟の参戦・名のある戦い・占領・講和。種類ごとに色分け。講和条約は名前のリンク */
function flowOf(x) {
  const c = civ(),
    items = [],
    ctx = S.w.sim.ctx;
  for (const e of c.events) {
    if (!e.participants.some((p) => p.entityId === x.id)) continue;
    const k = e.kind,
      t =
        k === "war_declared"
          ? "diplomacy"
          : k === "ally_joined"
            ? "ally"
            : k === "territory_occupied" || k === "cession"
              ? "occupy"
              : k === "war_ended"
                ? "peace"
                : null;
    if (t) items.push({ at: e.date.year * 12 + e.date.month, label: ym(e), text: e.title, t });
  }
  for (const b of x.ops?.battles ?? [])
    if (b.notable || b.kind === "siege" || b.kind === "naval")
      items.push({ mi: b.at, text: b.winner && b.winner !== "？" ? `${b.name}（${stateName(b.winner)}が制した）` : b.name, t: "battle", cell: b.cell });
  const peaces = peacesOf().filter((p) => p.warId === x.id);
  for (const p of peaces) items.push({ mi: p.at, text: "", t: "peace", peace: p });
  for (const p of (S.w.civ.wcde.diplomacy?.proposals ?? [])
    .filter((q) => q.kind === "peace" && q.warId === x.id && q.status === "rejected")
    .slice(-3))
    items.push({ mi: p.at, text: `${stateName(p.from)}が講和を申し入れたが、受け入れられなかった`, t: "diplomacy" });
  const key = (mi) => c.date.year * 12 + c.date.month + (mi - c.monthIndex);
  for (const it of items)
    if (it.mi != null) {
      it.label = date(it.mi).split("月")[0] + "月";
      it.at = key(it.mi);
    }
  items.sort((a, b) => a.at - b.at);
  const shown = items.length > 60 ? [...items.slice(0, 4), ...items.slice(-56)] : items; // v7.3.0: 経緯は畳まず、戦いは押すと地図がその場所へ飛ぶ
  void ctx;
  return h(
    "div",
    { class: "flow" },
    ...(shown.length
      ? shown.map((it) =>
          h(
            "div",
            { class: "fl t-" + it.t + (it.cell != null ? " go" : ""), style: `border-color:${KIND[it.t][1]}`, title: it.cell != null ? "押すと、地図がこの場所へ移ります" : "", onclick: it.cell != null ? () => { S.war = null; S.full = null; S.screen = null; S.hooks.render(); S.hooks.focusCell?.(it.cell); } : null },
            h("small", { class: "ft", style: `color:${KIND[it.t][1]}` }, KIND[it.t][0]),
            h("time", {}, it.label),
            it.peace
              ? h(
                  "a",
                  {
                    class: "lk",
                    href: "#",
                    onclick: (e) => {
                      e.preventDefault();
                      S.hub = "diplo";
                      S.dtab = "peace";
                      S.dip = null;
                      S.peaceSel = peaceKey(it.peace);
                      S.full = null;
                      S.war = null;
                      S.hooks.render();
                    },
                  },
                  peaceName(it.peace),
                )
              : h("span", {}, it.text),
          ),
        )
      : [h("p", { class: "n" }, "記録された出来事はまだありません")]),
  );
}

/** 詳細（全面タブの中身） */
export /** v6.18.0: 戦争の地図。実際の地図（本体の地図を切り出したもの）に、交戦した場所へ×（勝った側の色）、名のある戦いはコールアウト、占領地は黄の点。下の時間軸で、開戦から終戦までの戦況を再現する */
function warMap(x, t) {
  const M = S.map,
    c = civ(),
    W = 800,
    H = 450,
    wrap = h("div", { class: "warmap" });
  if (!M?.cv || !M.geo) return wrap;
  const at = (cell) => M.proj(M.geo.cen[cell * 2], M.geo.cen[cell * 2 + 1], M.cv.width, M.cv.height),
    bs = (x.ops?.battles ?? []).filter((b) => b.at <= t && b.cell != null),
    occ = new Map();
  for (const o of (x.ops?.occHist ?? []).filter((o) => o.at <= t)) occ.set(o.gid, o);
  if (!x.ops?.occHist && x.status === "active")
    for (const g of x.occupied ?? []) {
      const gg = c.groups[g];
      if (gg) occ.set(g, { cell: gg.cell, side: x.ops?.occ?.[g] ?? "a" });
    }
  const pts = [...bs.map((b) => at(b.cell)), ...[...occ.values()].filter((o) => o.side).map((o) => at(o.cell))];
  for (const side of ["a", "d"])
    for (const id of x.sides[side]) {
      const cg = c.groups[c.states[id]?.capitalGroupId];
      if (cg) pts.push(at(cg.cell));
    }
  if (!pts.length) return wrap;
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  let x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  let sw = Math.max(260, (x1 - x0) * 1.5),
    sh = sw * (H / W);
  if ((y1 - y0) * 1.5 > sh) {
    sh = (y1 - y0) * 1.5;
    sw = sh * (W / H);
  }
  const sx = Math.max(0, Math.min(M.cv.width - sw, cx - sw / 2)),
    sy = Math.max(0, Math.min(M.cv.height - sh, cy - sh / 2)),
    k = W / sw,
    cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  cv.className = "wmcv";
  try {
    const g2 = cv.getContext("2d");
    g2.fillStyle = "#12161c";
    g2.fillRect(0, 0, W, H);
    g2.drawImage(
      M.cv,
      sx,
      sy,
      Math.min(sw, M.cv.width - sx),
      Math.min(sh, M.cv.height - sy),
      0,
      0,
      W * Math.min(1, (M.cv.width - sx) / sw),
      H * Math.min(1, (M.cv.height - sy) / sh),
    );
  } catch (e) {
    /* 描けなければ背景だけ */
  }
  const P = (cell) => {
      const p = at(cell);
      return [(p[0] - sx) * k, (p[1] - sy) * k];
    },
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "wmsvg");
  let html = "";
  for (const o of occ.values())
    if (o.side) {
      const [px, py] = P(o.cell);
      html += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5" fill="#d8b45a" fill-opacity=".85" stroke="#12161c"/>`;
    }
  for (const side of ["a", "d"])
    for (const id of x.sides[side]) {
      const cg = c.groups[c.states[id]?.capitalGroupId];
      if (!cg) continue;
      const [px, py] = P(cg.cell);
      html += `<rect x="${(px - 5).toFixed(1)}" y="${(py - 5).toFixed(1)}" width="10" height="10" fill="${side === "a" ? "#6fa8c9" : "#d0605a"}" stroke="#fff" stroke-width="1.5"/>`;
    }
  const top = [...bs]
      .sort((m, n) => n.deadA + n.deadD - (m.deadA + m.deadD))
      .slice(0, 6)
      .map((b) => b.id),
    lab = [];
  for (const b of bs) {
    const [px, py] = P(b.cell),
      col = colorOf(b.winner ?? b.a, 58),
      r = b.kind === "nuclear" ? 13 : 9;
    if (b.kind === "nuclear")
      html += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r + 6}" fill="#d0605a" fill-opacity=".25" stroke="#d0605a" stroke-width="2"/>`;
    html +=
      b.kind === "covert"
        ? `<path d="M${px - 7} ${py}L${px} ${py - 7}L${px + 7} ${py}L${px} ${py + 7}Z" fill="${col}" stroke="#12161c" stroke-width="2"/>`
        : `<path d="M${px - r} ${py - r}L${px + r} ${py + r}M${px + r} ${py - r}L${px - r} ${py + r}" stroke="#12161c" stroke-width="7" stroke-linecap="round"/><path d="M${px - r} ${py - r}L${px + r} ${py + r}M${px + r} ${py - r}L${px - r} ${py + r}" stroke="${col}" stroke-width="4" stroke-linecap="round"/>`;
    if (top.includes(b.id)) lab.push([b, px, py]);
  }
  lab.forEach(([b, px, py], i) => {
    const tx = Math.min(W - 150, Math.max(6, px + 14)),
      ty = Math.max(22, Math.min(H - 10, py - 16 - (i % 3) * 22));
    html += `<path d="M${px.toFixed(1)} ${py.toFixed(1)}L${tx.toFixed(1)} ${(ty + 4).toFixed(1)}" stroke="#e8e2d4" stroke-width="1.5"/><text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" font-size="17" font-weight="700" fill="#f2ecdc" stroke="#12161c" stroke-width="4" paint-order="stroke">${b.name}</text>`;
  });
  svg.innerHTML = html;
  wrap.append(cv, svg);
  return wrap;
}
const snapCard = (label, s) =>
  h(
    "div",
    { class: "snap" },
    h("small", {}, label),
    ...["a", "d"].map((k) =>
      h(
        "div",
        { class: "sn " + k },
        h("b", {}, n0(s?.[k]?.size ?? 0)),
        h(
          "span",
          { class: "barv" },
          h("i", { style: `width:${((s?.[k]?.size ?? 0) / Math.max(1, s?.a?.size ?? 0, s?.d?.size ?? 0)) * 100}%;background:${k === "a" ? "#6fa8c9" : "#d0605a"}` }),
        ),
      ),
    ),
  );
/** v7: 担当国の戦争の操作（講和・降伏・動員と戦略）。命令は peace.propose / surrender.* / war.mobilize（docs/WAR_API.md） */
/** v7.1.0: 戦況ボード。担当国が参戦中の戦争で、知りたいこと（どちらが優勢か・降伏までの距離）と、する操作（方針・投入・重点・講和）だけを出す。
 *  作戦の細部（行軍・包囲）はお任せ。細かい指示が要るときは「動員と戦略」へ。 */
function warControls(x, me, cur, commit, d) {
  // v7.3.0: 操作は「戦術」と「講和」だけ（部隊ごとの指揮・重点戦線はなし）。画面の下に固定する
  const c = civ(), st = c.states[me], box = h("div", { class: "wctl" });
  const send = (patch) => act({ type: "war.direct", stateId: me, warId: x.id, posture: cur, commit, focus: d.focus ?? null, ...patch });
  const seg = (items, on, fn, cls = "") => h("div", { class: "wseg " + cls }, ...items.map(([k, ja, note]) => h("button", { class: on === k ? "on" : "", title: note ?? "", "data-k": k, onclick: () => fn(k) }, ja)));
  const slots = tacticSlots(st), cur_t = x.ops?.direction?.[me]?.tactics ?? [], avail = new Set(availableTactics(st));
  box.append(h("div", { class: "wc-row" }, h("b", {}, "方針"), seg([["offensive", "攻める", "敵地へ進み、都市を落とす"], ["balanced", "均衡", "状況に合わせる"], ["defensive", "守る", "自国を守り、消耗を抑える"]], cur, (k) => { send({ posture: k }); S.hooks.panel(); }, "p3"), h("b", {}, "規模"), seg([[0.5, "控えめ"], [0.75, "標準"], [1, "総力"]], [0.5, 0.75, 1].reduce((b, v) => (Math.abs(v - commit) < Math.abs(b - commit) ? v : b), 0.75), (k) => { send({ commit: Number(k) }); S.hooks.panel(); }, "p3")));
  if (avail.size) box.append(h("div", { class: "wc-row" }, h("b", {}, `戦術（${cur_t.length}／${slots}）`), h("div", { class: "wc-t" }, ...Object.entries(TACTICS).filter(([id]) => avail.has(id)).map(([id, t]) => { const on = cur_t.includes(id); return h("button", { class: "v-chip" + (on ? " on" : ""), "data-tactic": id, title: t.note, onclick: () => { const next = on ? cur_t.filter((q) => q !== id) : cur_t.length < slots ? [...cur_t, id] : [...cur_t.slice(1), id], r = act({ type: "war.setTactics", stateId: me, warId: x.id, tactics: next }); if (!r.ok) notify("error", r.error ?? "変えられませんでした"); S.hooks.panel(); } }, t.ja); }))));
  const sr = x.surrender?.[me]; void sr;
  box.append(h("div", { class: "wact" }, x.phase === "conference" ? btn("講和会議を開く", () => import("../v7/war-screens.js").then((m) => m.openPeace(x.id)), "p", { id: "war-conf" }) : btn("講和を申し込む", () => import("../v7/war-screens.js").then((m) => m.openPeace(x.id)), "p", { id: "war-peace" }), btn("戦場を地図で見る", () => { const cs = [...(x.ops?.battles ?? []).slice(-6).map((b) => b.cell), ...(x.occupied ?? []).slice(-6).map((g) => c.groups[g]?.cell)].filter((v) => v != null); S.war = null; S.full = null; S.screen = null; S.hooks.render(); if (cs.length) S.hooks.focusCell?.(cs[cs.length - 1]); }, "", { id: "war-look" })));
  if (x.status === "active" && x.phase === "active" && (x.sides.a.includes(me) || x.sides.d.includes(me))) { const why = conveneBlock(S.w.sim.ctx, x, me); // 押して失敗させない: 招集できない間はボタンを無効にして、理由を横に出す
      box.lastChild?.append?.(btn("講和会議を招集する", () => { const r = act({ type: "conference.convene", stateId: me, warId: x.id }); if (!r.ok) return; S.hooks.panel(); if (S.w.civ.wars[x.id]?.phase === "conference") import("../v7/war-screens.js").then((m) => m.openPeace(x.id)); }, "", why ? { id: "war-convene", disabled: true, title: why } : { id: "war-convene" }));
      if (why) box.lastChild?.append?.(h("div", { class: "sub", id: "war-convene-why" }, why)); } // v7.5.0: 会議はいつでも招集できる（劣勢な側の招集は、AI の勝者が応じたときだけ）
  if (x.status === "active" && x.phase !== "conference") box.lastChild?.append?.(btn("参戦を求める", () => import("../v7/call-screens.js").then((m) => m.openCall(x.id)), "", { id: "war-call" })); // v7.5.0: 敵の盟主に対する戦争目標の分け前を見返りに、他国へ参戦を求める
  { const a = box.querySelector(".wact"); if (a) { a.remove(); box.acts = a; } } // v7.9: 講和・参戦要請などの押しボタンは、下の固定帯ではなく戦況の直下に出す
  return box;
}
function warBoard(x, me) {
  const c = civ(), mySide = x.sides.a.includes(me) ? "a" : "d", foeSide = mySide === "a" ? "d" : "a", d = x.ops?.direction?.[me] ?? {};
  const cur = d.posture ?? postureOf(S.w.sim.ctx, x, c.states[me]), commit = d.commit ?? 0.75, th = Object.values(x.ops?.theaters ?? {}), box = h("div", { class: "wboard" });
  const tone = (v) => (v >= 66 ? "bad" : v >= 40 ? "mid" : "ok");
  const gauge = (label, st, rec) => { const v = Math.round(rec?.vpPct ?? 0), lim = rec?.limit ?? 80; return h("div", { class: "wg" }, h("div", { class: "wgt" }, h("b", {}, label), h("small", {}, rec?.capitulated ? "降伏した" : `${v > 0 ? `占領された価値 ${v}%` : "まだ土地を奪われていない"}・限度 ${lim}% で降伏${rec?.limit != null && rec.limit < 80 ? "（戦争支持が下がり、限度も下がる）" : ""}`)), h("div", { class: "wgb" }, h("i", { class: tone(Math.round((v / Math.max(1, lim)) * 100)), style: `width:${Math.min(100, Math.round((v / Math.max(1, lim)) * 100))}%` }))); };
  const leadOf = (side) => (side === "a" ? x.aggressor : x.defender), nameOf = (side) => (c.states[leadOf(side)]?.name ?? "？");
  const lead = mySide === "a" ? x.score : -x.score, word = lead > 25 ? "優勢" : lead > 8 ? "やや優勢" : lead < -25 ? "劣勢" : lead < -8 ? "やや劣勢" : "互角";
  box.append(
    h("div", { class: "wsum" }, h("b", {}, word), h("small", {}, `戦況スコア ${lead > 0 ? "+" : ""}${Math.round(lead)}`)),
    gauge(`${nameOf(foeSide)}（敵）の降伏まで`, null, x.surrender?.[leadOf(foeSide)]),
    gauge(`${nameOf(mySide)}（自国）の耐久`, null, x.surrender?.[me]),
  );
  box.ctl = () => warControls(x, me, cur, commit, d);
  return box;
}
function warDetail(x) {
  // v7.3.0: 戦争の画面は「情報が主」。上に戦況、真ん中に経緯（畳まない・戦いは押すと地図へ）、下に操作（戦術と講和）だけ。
  //   時間軸の再生と、切り出しの小さな地図はやめた（戦地の印は本体の地図に出る）。
  const c = civ(), mine = controlled(), inWar = [...x.sides.a, ...x.sides.d].includes(mine), A = sideBox(x, "a"), D = sideBox(x, "d"), live = x.status === "active";
  const out = h("div", { class: "wardetail" + (live ? "" : " ended") },
    h("div", { class: "whead" }, h("div", { class: "sub" }, `${live ? "進行中" : (OUT[x.outcome] ?? x.outcome)}・${date(x.startedAt)}${x.endedAt != null ? " 〜 " + date(x.endedAt) : ""}`)),
    h("div", { class: "wflags" }, A.el, h("div", { class: "wmid" }, tug(x.score)), D.el),
  );
  const board = live && inWar ? warBoard(x, mine) : null; let ctl0 = null; if (board) { out.append(board); try { ctl0 = board.ctl(); if (ctl0.acts) out.append(ctl0.acts); } catch (e) { console.warn("warControls", e); } }
  const sn = x.ops?.snap;
  if (sn) {
    const mil = x.ops.mil ?? (() => { const o = { a: 0, d: 0 }; for (const [id, v] of Object.entries(x.ops.stats?.dead ?? {})) { const sd = x.sides.a.includes(id) ? "a" : x.sides.d.includes(id) ? "d" : null; if (sd) o[sd] += v; } return o; })(), cv = x.ops.civ ?? { a: 0, d: 0 };
    out.append(h("div", { class: "lb" }, "兵力と損害", h("small", {}, `青: ${x.sides.a.map(stateName).join("・")}　赤: ${x.sides.d.map(stateName).join("・")}（人）`)), h("div", { class: "snaps" }, snapCard("開戦", sn.start), snapCard("最大", sn.peak), snapCard(live ? "現在" : "終戦", sn.end ?? sn.last)), h("div", { class: "loss" }, h("div", {}, h("small", {}, "戦死"), h("b", { class: "a" }, n0(mil.a)), h("b", { class: "d" }, n0(mil.d))), h("div", {}, h("small", {}, "民間人"), h("b", { class: "a" }, n0(cv.a)), h("b", { class: "d" }, n0(cv.d)))));
  }
  try { out.append(courseSection(x)); } catch (e) { console.warn("courseSection", e); } // v7.5.1: 戦争の経過（季節の戦役・攻囲・会戦・補給・戦局の逆転）
  out.append(h("div", { class: "lb" }, "戦いの記録", h("small", {}, "押すと地図へ")), flowOf(x));
  if (ctl0) out.append(ctl0);
  void colorOf;
  void placeName;
  return out;
}
