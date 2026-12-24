// v6 UI: 地図（実データの描画）。レイヤーは Azgaar 方式: 各レイヤーを独立に ON/OFF でき、決まった重なり順で積み重なる。よく使う組み合わせはプリセットで切り替える。
//   ・地図の描画用データは WorldState から都度導出する。正本は持たない。
//   ・色相だけに頼らない: 国境線（実線）・交戦国（赤の破線の縁取り）・都市（点）・陰影を重ねる。凡例は選んだ層の実データから作る。
//   ・軽さ: 地形・気候の層と陰影は、見ている範囲が変わったときだけ描き直して画像として持つ。ドラッグ・ズームの最中は画像を動かすだけにして、止まってから描き直す。
import { provinceNameOf } from "../../core/wcde/domains/regions.js";
import { cellRand } from "../../core/world/sites.js";
import { colorOf, polityJa, assignColors, resetColors, hasColor } from "./common.js";
import { pastView } from "../../core/civ/archive.js";
import { hasExternal, pastViewAsync } from "../../core/civ/history-store.js";
import {
  Geo,
  RAMPS,
  BIOME_COLORS,
  BIOME_JA,
  LAND_BASE,
  LAKE_COLOR,
  hillshade,
  reliefMarks,
  drawMarks,
  riverPaths,
  textureTile,
  clamp,
} from "./terrain.js";
const LABEL_LIGHT = "#fff4cf"; // 地図上の地名の文字色
const TAU = Math.PI * 2;

/** レイヤー: [id, 表示名, 区分]。配列の順が重なり順（下から上）。 */
export const LAYERS = [
  ["heightmap", "標高", "ground"],
  ["biomes", "バイオーム", "ground"],
  ["temperature", "気温", "ground"],
  ["precipitation", "降水", "ground"],
  ["population", "人口", "social"],
  ["religions", "宗教", "social"],
  ["cultures", "文化", "social"],
  ["languages", "言語", "social"],
  ["states", "国家", "social"],
  ["relief", "陰影・山岳", "mark"],
  ["rivers", "河川", "line"],
  ["borders", "国境線", "line"],
  ["routes", "交易路", "line"],
  ["war", "戦争（交戦国の縁）", "line"],
  ["fronts", "戦線・占領", "line"],
  ["cities", "都市（名前は近づくと出る）", "mark"],
  ["armies", "軍（旗札）", "mark"],
  ["labels", "国名", "mark"],
  ["regions", "地方名（近づくと出る）", "mark"],
  ["grid", "経緯線", "line"],
  ["cells", "区画線", "line"],
];
export const GROUPS = [
  ["ground", "地形・気候", "GROUND"],
  ["social", "社会", "SOCIETY"],
  ["mark", "記号・文字", "MARK"],
  ["line", "線", "LINE"],
];
export const FILL_IDS = LAYERS.filter(([, , g]) => g === "ground" || g === "social").map(([id]) => id);
/** プリセット: [id, 表示名, レイヤー] */
/** 初期に表示する層（v6.3.0 でプリセットは廃止。層は個別に切り替える） */
export const DEFAULT_LAYERS = ["states", "relief", "rivers", "borders", "cities", "armies", "labels", "regions"];
export const DEFAULT_ALPHA = {
  heightmap: 1,
  biomes: 1,
  temperature: 0.8,
  precipitation: 0.8,
  population: 0.85,
  religions: 0.66,
  cultures: 0.66,
  languages: 0.66,
  states: 0.66,
};
const SEA_DEEP = RAMPS.sea(5200),
  mkCanvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };

export function buildGeometry(world) {
  // 互換用（形状の読み取り専用）。描画は Geo を使う
  const g = new Geo(world.mesh);
  return { cen: g.cen, N: g.N, geo: g };
}
const dominant = (g, key) => g.cohorts?.reduce?.((b, x) => (x.share > b.share ? x : b), { share: -1 })?.[key] ?? null;
const idOf = {
  states: (g) => g.stateId ?? null,
  cultures: (g) => dominant(g, "cultureId"),
  languages: (g) => dominant(g, "languageId"),
  religions: (g) => dominant(g, "religionId"),
};

// 集落の描画位置。メッシュのセル中心に載せると格子状に見えるので、セルの中で決定的にずらす（近くのセル 2 つへ寄せる）
const SITE_CACHE = new WeakMap();
function sitePos(geo, cell) {
  let m = SITE_CACHE.get(geo);
  if (!m) SITE_CACHE.set(geo, (m = new Map()));
  let p = m.get(cell);
  if (p) return p;
  const cen = geo.cen,
    mesh = geo.mesh,
    off = mesh.neighborOffsets,
    nb = mesh.neighborIds,
    n = off[cell + 1] - off[cell],
    x = cen[2 * cell],
    y = cen[2 * cell + 1];
  if (n <= 0) return [x, y];
  const pick = (salt) => nb[off[cell] + Math.floor(cellRand(7, cell, salt) * n)];
  let px = x,
    py = y; // 近くのセル 2 つへ、それぞれ 0〜0.38 だけ寄せる（向きと量が集落ごとにばらける）
  for (const [salt, ts] of [
    [11, 12],
    [13, 14],
  ]) {
    const k = pick(salt),
      t = 0.38 * cellRand(7, cell, ts);
    let dx = cen[2 * k] - x;
    const dy = cen[2 * k + 1] - y;
    if (Math.abs(dx) > Math.PI) dx = 0;
    px += t * dx;
    py += t * dy;
  } // 地図の継ぎ目をまたぐ隣は使わない
  p = [px, py];
  m.set(cell, p);
  return p;
}
export class MapView {
  constructor(canvas, w) {
    this.cv = canvas;
    this.w = w;
    this.geo = new Geo(w.world.mesh);
    this.layers = new Set(DEFAULT_LAYERS);
    this.alpha = { ...DEFAULT_ALPHA };
    this.onPick = null;
    this.sel = null;
    this.hl = null;
    this.pins = null;
    this.overlays = null;
    this.view = { x: 0, y: 0, k: 1 };
    this._own = null;
    this._ownAt = -1;
    this._idc = {};
    this.gc = null;
    this.rc = null;
    this.frame = null;
    this.frameView = null;
    this.T = null;
    this.wKey = 0;
    resetColors();
    canvas.addEventListener("click", (e) => {
      if (!this.moved) this.click(e);
    });
    canvas.addEventListener("dblclick", (e) => { this.click(e, true); }); // v7.5 A: 都市の吹き出しは、ダブルクリックしたときだけ
    this.pan();
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement)
      new ResizeObserver(() => this.draw()).observe(canvas.parentElement);
  }
  /* ---------- レイヤーの操作 ---------- */
  isOn(id) {
    return this.layers.has(id);
  }
  toggle(id) {
    this.layers.has(id) ? this.layers.delete(id) : this.layers.add(id);
  }
  /** 凡例に出す層: 塗りのうち、いちばん上にあるもの（なければ陸地の凡例） */

  /* ---------- 操作（ドラッグ・ズーム）: 動かす間は画像を動かすだけ。止まったら描き直す ---------- */
  pan() {
    const cv = this.cv;
    let drag = null;
    this.moved = false;
    cv.addEventListener("pointerdown", (e) => {
      drag = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y };
      this.moved = false;
    });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.moved = true;
      if (this.moved) {
        this.view.x = drag.vx + dx;
        this.view.y = drag.vy + dy;
        this.clamp();
        this.interact();
      }
    });
    const up = () => {
      drag = null;
      setTimeout(() => (this.moved = false), 0);
    };
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointerleave", up);
    cv.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const r = cv.getBoundingClientRect(),
          mx = e.clientX - r.left,
          my = e.clientY - r.top,
          k0 = this.view.k,
          k1 = clamp(k0 * (e.deltaY < 0 ? 1.2 : 1 / 1.2), 1, 16);
        this.view.x = mx - ((mx - this.view.x) / k0) * k1;
        this.view.y = my - ((my - this.view.y) / k0) * k1;
        this.view.k = k1;
        this.clamp();
        this.interact();
      },
      { passive: false },
    );
  }
  /** v7.12: 左パネル（地図の上に重なる）の、地図の画素での幅。パネルが畳まれていれば 0 */
  panelPx() {
    const lp = document.querySelector("#lp"); if (!lp || document.body.classList.contains("min")) return 0;
    const r = lp.getBoundingClientRect(), c = this.cv.getBoundingClientRect(), sx = this.cv.width / (c.width || this.cv.width);
    return Math.max(0, (r.right - c.left) * sx);
  }
  clamp() {
    const v = this.view,
      W = this.cv.width,
      H = this.cv.height,
      pl = this.panelPx(); // パネルの幅だけ、西の端を右へ寄せてよい（地図は引き伸ばさない。見える範囲が変わるだけ）
    v.x = Math.min(pl, Math.max(Math.min(pl, W - W * v.k), v.x));
    v.y = Math.min(0, Math.max(H - H * v.k, v.y));
  }
  /** v7.12: 国の領土全体が、パネルの右側の見える範囲に収まるように寄せる（歪ませない。縮尺と位置だけを変える） */
  fitState(id, { maxK = 6, margin = 0.82 } = {}) {
    const own = this.owner(); if (!own || !this.geo) return false;
    const g = this.geo, W = this.cv.width, H = this.cv.height; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0, ref = null;
    for (const [c, o] of own) { if (o.stateId !== id) continue; const [x, y] = this.proj(g.cen[2 * c], g.cen[2 * c + 1], W, H); if (ref == null) ref = x; let dx = x - ref; dx -= W * Math.round(dx / W); const xx = ref + dx; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; n++; }
    if (!n) return false;
    const pl = this.panelPx(), availW = Math.max(240, W - pl), bw = Math.max(60, x1 - x0), bh = Math.max(60, y1 - y0);
    const k = Math.max(1, Math.min(maxK, margin * Math.min(availW / bw, H / bh)));
    this.view.k = k; this.view.x = pl + availW / 2 - ((x0 + x1) / 2) * k; this.view.y = H / 2 - ((y0 + y1) / 2) * k;
    this.clamp(); this.draw(); return true;
  }
  interact() {
    if (!this.fastDraw()) {
      this.draw();
      return;
    }
    clearTimeout(this._it);
    this._it = setTimeout(() => this.draw(), 110);
  }
  fastDraw() {
    const ctx = this.cv.getContext("2d");
    if (!ctx || !this.frame || !this.frameView) return false;
    const v = this.view,
      f = this.frameView,
      r = v.k / f.k,
      W = this.cv.width,
      H = this.cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SEA_DEEP;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(r, 0, 0, r, v.x - f.x * r, v.y - f.y * r);
    ctx.drawImage(this.frame, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return true;
  }
  size() {
    const host = this.cv.parentElement,
      W = Math.max(480, Math.floor((host?.clientWidth || this.cv.getBoundingClientRect().width || 900) - (this.cv.offsetLeft || 0))), // v7.3.0: 左パネルの右側が地図の領域（パネルに隠れない）
      H = Math.max(300, Math.floor(host?.clientHeight || W / 2));
    /* v6.3.1: 上下の黒帯をなくすため、地図を画面の高さいっぱいに引き伸ばす（球面の等距円筒図。ズームの下限は 1 のまま） */ if (
      this.cv.width !== W ||
      this.cv.height !== H
    ) {
      this.cv.width = W;
      this.cv.height = H;
      this.clamp();
    }
    return [W, H];
  }
  proj(lon, lat, W, H) {
    return [((lon + Math.PI) / TAU) * W, ((Math.PI / 2 - lat) / Math.PI) * H];
  }

  /* ---------- 世界の地形から 1 回だけ作るもの ---------- */
  terr() {
    if (this.T) return this.T;
    const ce = this.w.world.cell,
      N = this.geo.N,
      m = this.geo.mesh,
      off = m.neighborOffsets,
      nb = m.neighborIds,
      isSea = new Uint8Array(N),
      el = ce.elevation;
    for (let c = 0; c < N; c++) isSea[c] = ce.landWater[c] === 0 || el[c] <= 0 ? 1 : 0;
    const smooth = (want) => {
      const o = new Float32Array(N);
      for (let c = 0; c < N; c++) {
        if (!!isSea[c] !== want) continue;
        let s = el[c] * 2,
          n = 2;
        for (let k = off[c]; k < off[c + 1]; k++)
          if (!!isSea[nb[k]] === want) {
            s += el[nb[k]];
            n++;
          }
        o[c] = s / n;
      }
      return o;
    };
    let seaS = smooth(true);
    for (let i = 0; i < 3; i++) {
      const prev = seaS;
      seaS = new Float32Array(N);
      for (let c = 0; c < N; c++) {
        if (!isSea[c]) continue;
        let s = prev[c] * 2,
          n = 2;
        for (let k = off[c]; k < off[c + 1]; k++)
          if (isSea[nb[k]]) {
            s += prev[nb[k]];
            n++;
          }
        seaS[c] = s / n;
      }
    }
    /* v7.12: 海の色（水深）。標高データの粗い帯がそのまま出て不自然だったので、陸からの距離を主にした、なめらかな陸棚→大陸斜面→深海にした。
     *   水深 = 0.65 × 距離から決めた深さ + 0.35 × 元の標高の深さ。そのあと数回ならして、輪郭の段を消す。 */
    {
      const dist = new Int16Array(N).fill(-1), q = [];
      for (let c = 0; c < N; c++) if (!isSea[c]) { dist[c] = 0; q.push(c); }
      for (let h = 0; h < q.length; h++) { const c = q[h]; for (let k = off[c]; k < off[c + 1]; k++) { const nn = nb[k]; if (dist[nn] < 0) { dist[nn] = dist[c] + 1; q.push(nn); } } }
      let dep = new Float32Array(N);
      for (let c = 0; c < N; c++) { if (!isSea[c]) continue; const t = Math.min(1, Math.max(0, (dist[c] < 0 ? 30 : dist[c]) / 22)), e = t * t * (3 - 2 * t); dep[c] = 0.65 * (30 + 5200 * e) + 0.35 * Math.min(6500, Math.max(0, -seaS[c])); }
      for (let i = 0; i < 5; i++) { const pv = dep; dep = new Float32Array(N); for (let c = 0; c < N; c++) { if (!isSea[c]) continue; let sum = pv[c] * 2, n = 2; for (let k = off[c]; k < off[c + 1]; k++) if (isSea[nb[k]]) { sum += pv[nb[k]]; n++; } dep[c] = sum / n; } }
      for (let c = 0; c < N; c++) if (isSea[c]) seaS[c] = -dep[c];
    }
    this.T = { isSea, elS: smooth(false), seaS, shade: hillshade(this.geo, el, isSea), col: {} };
    return this.T;
  }
  /** 画面の幅が変わったときだけ、形状まわりのキャッシュを作り直す */
  ensureGeo(W, H) {
    const T = this.terr();
    if (this.wKey === W) return;
    this.wKey = W;
    this.geo.build(W, H);
    this.cp = this.geo.paths(T.isSea);
    T.marks = reliefMarks(this.geo, this.w.world.cell, T.isSea);
    const ce = this.w.world.cell,
      g = this.geo;
    T.coast = g.edgesWhere((c, n) => !T.isSea[c] && T.isSea[n]);
    T.lakeEdge = g.edgesWhere((c, n) => ce.landWater[c] !== 2 && !T.isSea[c] && ce.landWater[n] === 2);
    T.cellsP = null;
    T.rivers = riverPaths(g, ce, T.isSea);
    T.grid = null;
    this.gc = this.rc = this.frame = null;
    this._labelsAt = -1;
    T.tex = null;
    try {
      const t = textureTile(mkCanvas);
      T.tex = t && this.cv.getContext("2d")?.createPattern(t, "repeat");
    } catch {
      T.tex = null;
    }
  }
  cellColors(id) {
    const T = this.T,
      ce = this.w.world.cell,
      N = this.geo.N;
    if (T.col[id]) return T.col[id];
    const a = new Array(N).fill(null);
    for (let c = 0; c < N; c++) {
      if (T.isSea[c]) continue;
      if (ce.landWater[c] === 2) {
        a[c] = LAKE_COLOR;
        continue;
      }
      if (id === "heightmap") a[c] = RAMPS.land(T.elS[c]);
      else if (id === "biomes") a[c] = BIOME_COLORS[ce.biome[c]] ?? LAND_BASE;
      else if (id === "temperature") a[c] = RAMPS.temp(ce.temp[c]);
      else if (id === "precipitation") a[c] = RAMPS.precip(ce.precip[c]);
    }
    return (T.col[id] = a);
  }

  /* ---------- 所有・色 ---------- */
  owner() {
    const civ = this.w.civ,
      pv = this.w.viewPast,
      key = pv ?? civ.monthIndex;
    if (this._own && this._ownAt === key) return this._own;
    const o = new Map();
    if (pv != null) {
      /* 過去の閲覧: 残っている歴史資料から再構成した領域だけを描く（資料の無い土地は塗らない。読み取り専用） */ const pvw =
        hasExternal(civ)
          ? this._pv?.month === pv
            ? this._pv.view
            : (this._pvBusy !== pv &&
                ((this._pvBusy = pv),
                pastViewAsync(civ, pv).then((v) => {
                  this._pv = { month: pv, view: v };
                  this._own = null;
                  this._pvBusy = null;
                  this.draw();
                })),
              null)
          : pastView(civ, pv);
      /* v6.20.0: 外部保存の履歴は非同期に集める（読み込み中は何も塗らない） */ for (const [
        cell,
        stateId,
      ] of pvw?.owner ?? [])
        o.set(cell, { cell, cells: [cell], stateId, pop: 1, cohorts: [] });
    } else
      for (const g of Object.values(civ.groups)) {
        const cells = g.cells?.length ? g.cells : [g.cell];
        for (const c of cells) o.set(c, g);
      }
    if (pv == null) this.tidyOwner(o);
    this._own = o;
    this._ownAt = key;
    this._idc = {};
    this._labelsAt = -1;
    this.assign(o);
    return o;
  }
  /** v7.12: 国境の見た目を整える（地図の表示だけ。世界の領土は変えない）。
   *   ① 国の内側に取り残された小さな空き地を、取り巻く国に塗る  ② 他国に取り巻かれた小さな飛び地を、取り巻く国に塗る
   *   ③ 周りの大半が別の 1 国の、ぽつんと突き出た 1 区画（ギザギザ）を、その国に塗る */
  tidyOwner(o) {
    const T = this.terr(), m = this.geo.mesh, off = m.neighborOffsets, nb = m.neighborIds, N = this.geo.N, sidOf = (c) => o.get(c)?.stateId ?? null;
    const nbs = (c) => { const r = []; for (let k = off[c]; k < off[c + 1]; k++) r.push(nb[k]); return r; };
    // ① 空き地: 陸で持ち主のいない区画のつながりが小さく、縁にいるのが 1 国だけで、海に接していないもの
    const seen = new Uint8Array(N);
    for (let c0 = 0; c0 < N; c0++) {
      if (T.isSea[c0] || o.has(c0) || seen[c0]) continue;
      const comp = [], q = [c0], edge = new Map(); let touchesSea = false; seen[c0] = 1;
      while (q.length && comp.length <= 60) { const c = q.pop(); comp.push(c); for (const n of nbs(c)) { if (T.isSea[n]) { touchesSea = true; continue; } const g = o.get(n); if (g) { const sid = g.stateId ?? "-"; const e = edge.get(sid); edge.set(sid, e ? { g: e.g, n: e.n + 1 } : { g, n: 1 }); } else if (!seen[n]) { seen[n] = 1; q.push(n); } } }
      if (comp.length > 60 || q.length || touchesSea || edge.size !== 1) continue;
      const only = [...edge.values()][0]; if (only.g.stateId) for (const c of comp) o.set(c, only.g);
    }
    // ② 飛び地: 同じ国の区画のつながりが小さく（8 区画以下）、周りが全部ほかの国（空き・海に接しない）
    const seen2 = new Uint8Array(N);
    for (const [c0, g0] of [...o]) {
      const sid = g0.stateId; if (!sid || seen2[c0]) continue;
      const comp = [], q = [c0], around = new Map(); let open = false; seen2[c0] = 1;
      while (q.length && comp.length <= 9) { const c = q.pop(); comp.push(c); for (const n of nbs(c)) { const g = o.get(n); if (T.isSea[n] || !g || !g.stateId) { open = true; continue; } if (g.stateId === sid) { if (!seen2[n]) { seen2[n] = 1; q.push(n); } } else { const e = around.get(g.stateId); around.set(g.stateId, e ? { g: e.g, n: e.n + 1 } : { g, n: 1 }); } } }
      if (comp.length > 8 || q.length || open || !around.size) continue;
      if (comp.some((c) => (o.get(c)?.id && this.w.civ.states[sid]?.capitalGroupId === o.get(c).id) || this.w.civ.states[sid]?.player)) continue;
      const best = [...around.values()].sort((a, b) => b.n - a.n)[0]; for (const c of comp) o.set(c, best.g);
    }
    // ③ 突き出た 1 区画: 持ち主のいる隣のうち 4 区画以上が同じ別の国で、自分の国の隣は 1 区画以下
    const flips = [];
    for (const [c, g] of o) {
      const sid = g.stateId; if (!sid) continue; let own = 0; const cnt = new Map();
      for (const n of nbs(c)) { const gn = o.get(n); if (!gn?.stateId) continue; if (gn.stateId === sid) own++; else { const e = cnt.get(gn.stateId); cnt.set(gn.stateId, e ? { g: e.g, n: e.n + 1 } : { g: gn, n: 1 }); } }
      if (own > 1) continue; const top = [...cnt.values()].sort((a, b) => b.n - a.n)[0]; if (top && top.n >= 4) flips.push([c, top.g]);
    }
    for (const [c, g] of flips) o.set(c, g);
  }
  /** id（国家・文化・言語・宗教）の色を、隣り合うものが似ないように割り当てる（決めた色は変えない） */
  assign(own) {
    const civ = this.w.civ,
      tabs = { states: civ.states, cultures: civ.cultures, languages: civ.languages, religions: civ.religions },
      nb = this.geo.mesh;
    for (const [type, tab] of Object.entries(tabs)) {
      const ids = Object.keys(tab ?? {}).filter((i) => !hasColor(i));
      if (!ids.length) continue;
      const adj = new Map(),
        f = idOf[type],
        off = nb.neighborOffsets,
        ni = nb.neighborIds;
      for (const [c, g] of own) {
        const a = f(g);
        if (!a) continue;
        for (let k = off[c]; k < off[c + 1]; k++) {
          const o = own.get(ni[k]),
            b = o && f(o);
          if (b && b !== a) {
            let s = adj.get(a);
            if (!s) adj.set(a, (s = new Set()));
            s.add(b);
          }
        }
      }
      assignColors(ids, adj);
    }
  }
  idColor(type, g, maxDen) {
    if (type === "population") {
      const n = g.cells?.length || 1,
        d = g.pop / n,
        t = clamp(Math.log1p(d) / Math.log1p(maxDen), 0, 1);
      return RAMPS.pop(t);
    }
    const id = idOf[type](g);
    return id ? colorOf(id) : null;
  }

  /* ---------- 描画 ---------- */
  /** layerPass: alpha が 1 未満の層は、別の紙に不透明で塗ってから重ねる（区画の継ぎ目が濃く出ないように） */
  pass(target, W, H, alpha, paint) {
    const v = this.view;
    if (alpha >= 0.995) {
      target.lineWidth = 0.9 / v.k;
      paint(target);
      return;
    }
    this.tmp ??= mkCanvas(W, H);
    if (this.tmp.width !== W || this.tmp.height !== H) {
      this.tmp.width = W;
      this.tmp.height = H;
    }
    const t = this.tmp.getContext("2d");
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.clearRect(0, 0, W, H);
    t.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    t.lineJoin = "round";
    t.lineWidth = 0.9 / v.k;
    paint(t);
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalAlpha = alpha;
    target.drawImage(this.tmp, 0, 0);
    target.restore();
  }
  paintCells(g, cells, colorAt) {
    const cp = this.cp;
    for (const c of cells) {
      const col = colorAt(c);
      if (!col) continue;
      g.fillStyle = col;
      g.strokeStyle = col;
      g.fill(cp[c]);
      g.stroke(cp[c]);
    }
  }
  /** 地形・気候（静的）: 海の深さ・海岸・陸・標高/バイオーム/気温/降水 */
  renderGround(g, W, H) {
    const T = this.T,
      geo = this.geo,
      v = this.view,
      cp = this.cp,
      N = geo.N,
      cpx = geo.cellPx,
      seaIds = [],
      landIds = [];
    for (let c = 0; c < N; c++) (T.isSea[c] ? seaIds : landIds).push(c);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = SEA_DEEP;
    g.fillRect(0, 0, W, H);
    g.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    g.lineJoin = "round";
    g.lineWidth = 0.9 / v.k;
    if (!T.seaCol) T.seaCol = Array.from({ length: N }, (_, c) => (T.isSea[c] ? RAMPS.sea(-T.seaS[c]) : null));
    this.paintCells(g, seaIds, (c) => T.seaCol[c]);
    g.lineCap = "round";
    for (const [w, a] of [
      [0.95, 0.09],
      [0.6, 0.12],
      [0.3, 0.17],
    ]) {
      g.lineWidth = cpx * w;
      g.strokeStyle = `rgba(200,238,246,${a})`;
      g.stroke(T.coast);
    }
    g.lineWidth = 0.9 / v.k;
    g.fillStyle = LAND_BASE;
    g.fill(geo.land);
    for (const id of ["heightmap", "biomes", "temperature", "precipitation"])
      if (this.layers.has(id)) {
        const col = this.cellColors(id);
        this.pass(g, W, H, this.alpha[id], (t) => this.paintCells(t, landIds, (c) => col[c]));
      }
    if (!T.lakes) {
      const ce = this.w.world.cell;
      T.lakes = landIds.filter((c) => ce.landWater[c] === 2);
    }
    this.paintCells(g, T.lakes, () => LAKE_COLOR);
    g.strokeStyle = "rgba(24,38,52,.7)";
    g.lineWidth = Math.max(0.5, 1.1 / Math.sqrt(v.k));
    g.stroke(T.coast);
    g.strokeStyle = "rgba(24,38,52,.45)";
    g.stroke(T.lakeEdge);
  }
  /** 陰影・山岳・紙の模様（静的）。透明な紙に描き、塗りの上に重ねる */
  renderRelief(g, W, H) {
    const T = this.T,
      v = this.view,
      cp = this.cp,
      N = this.geo.N;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    for (let c = 0; c < N; c++) {
      if (T.isSea[c]) continue;
      const s = T.shade[c];
      if (s < -0.035) g.fillStyle = `rgba(22,18,40,${Math.min(0.28, -s * 0.8).toFixed(3)})`;
      else if (s > 0.035) g.fillStyle = `rgba(255,252,240,${Math.min(0.2, s * 0.65).toFixed(3)})`;
      else continue;
      g.fill(cp[c]);
    }
    if (T.tex) {
      g.globalAlpha = 0.55;
      g.fillStyle = T.tex;
      g.fill(this.geo.land);
      g.globalAlpha = 1;
    }
    drawMarks(g, T.marks, v.k);
  }
  cached(slot, key, W, H, fn) {
    const c = this[slot];
    if (c && c.key === key) return c.cv;
    const cv = c?.cv && c.cv.width === W && c.cv.height === H ? c.cv : mkCanvas(W, H),
      g = cv.getContext("2d");
    fn(g, W, H);
    this[slot] = { key, cv };
    return cv;
  }
  draw() {
    const ctx = this.cv.getContext("2d");
    if (!ctx) return;
    const [W, H] = this.size();
    this.ensureGeo(W, H);
    const T = this.T,
      geo = this.geo,
      v = this.view,
      civ = this.w.civ,
      own = this.owner(),
      cell = this.w.world.cell;
    const vk = `${W}|${v.k.toFixed(4)}|${v.x.toFixed(1)}|${v.y.toFixed(1)}`,
      gsig =
        vk +
        FILL_IDS.slice(0, 4)
          .map((i) => (this.layers.has(i) ? i + this.alpha[i] : ""))
          .join(",");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(
      this.cached("gc", gsig, W, H, (g) => this.renderGround(g, W, H)),
      0,
      0,
    );
    // 社会の塗り（人口・宗教・文化・言語・国家）: 月ごとに変わるので毎回描く
    ctx.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    ctx.lineJoin = "round";
    let maxDen = 1;
    if (this.layers.has("population"))
      for (const g of own.values()) {
        const d = g.pop / (g.cells?.length || 1);
        if (d > maxDen) maxDen = d;
      }
    for (const [id, , grp] of LAYERS)
      if (grp === "social" && this.layers.has(id))
        this.pass(ctx, W, H, this.alpha[id], (t) => {
          const cp = this.cp;
          for (const [c, g] of own) {
            if (cell.landWater[c] === 2) continue;
            const col = this.idColor(id, g, maxDen);
            if (!col) continue;
            t.fillStyle = col;
            t.strokeStyle = col;
            t.fill(cp[c]);
            t.stroke(cp[c]);
          }
        });
    if (this.layers.has("relief")) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(
        this.cached("rc", vk, W, H, (g) => this.renderRelief(g, W, H)),
        0,
        0,
      );
    }
    ctx.setTransform(v.k, 0, 0, v.k, v.x, v.y);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    this.lines(ctx, own, W, H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    this.frame ??= mkCanvas(W, H);
    if (this.frame.width !== W || this.frame.height !== H) {
      this.frame.width = W;
      this.frame.height = H;
    }
    const fx = this.frame.getContext("2d");
    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.clearRect(0, 0, W, H);
    fx.drawImage(this.cv, 0, 0);
    this.frameView = { x: v.x, y: v.y, k: v.k };
    void civ;
    void geo;
  }
  /** 線・記号・文字（月ごとに変わるものを含む。毎回描く） */
  lines(ctx, own, W, H) {
    const T = this.T,
      geo = this.geo,
      v = this.view,
      civ = this.w.civ,
      L = this.layers,
      k = v.k,
      sk = Math.sqrt(k),
      cen = geo.cen,
      ln = (a, b, p) => {
        const [x1, y1] = geo.proj(cen[2 * a], cen[2 * a + 1]);
        let [x2, y2] = geo.proj(cen[2 * b], cen[2 * b + 1]);
        x2 += W * Math.round((x1 - x2) / W);
        p.moveTo(x1, y1);
        p.lineTo(x2, y2);
      };
    if (L.has("grid")) {
      if (!T.grid) {
        const p = new Path2D();
        for (let lo = -150; lo <= 180; lo += 30) {
          const [x] = geo.proj((lo * Math.PI) / 180, 0);
          p.moveTo(x, 0);
          p.lineTo(x, H);
        }
        for (let la = -60; la <= 60; la += 30) {
          const [, y] = geo.proj(0, (la * Math.PI) / 180);
          p.moveTo(0, y);
          p.lineTo(W, y);
        }
        T.grid = p;
      }
      ctx.strokeStyle = "rgba(255,255,255,.22)";
      ctx.lineWidth = 0.8 / k;
      ctx.setLineDash([4 / k, 4 / k]);
      ctx.stroke(T.grid);
      ctx.setLineDash([]);
    }
    if (L.has("cells")) {
      T.cellsP ??= geo.edgesWhere((c, n) => c < n);
      ctx.strokeStyle = "rgba(20,24,30,.28)";
      ctx.lineWidth = 0.6 / k;
      ctx.stroke(T.cellsP);
    }
    if (L.has("rivers") && T.rivers.length) {
      ctx.strokeStyle = "#4f97d4";
      [
        [0, 0.5, 3],
        [1, 0.75, 1.4],
        [2, 1.15, 0],
      ].forEach(([b, w, kmin]) => {
        if (k < kmin) return;
        ctx.lineWidth = (w * geo.cellPx * 0.11) / Math.pow(k, 0.55);
        ctx.globalAlpha = 0.95;
        ctx.stroke(T.rivers[b]);
      });
      ctx.globalAlpha = 1;
    }
    const stateOf = (c) => own.get(c)?.stateId ?? null;
    if (L.has("borders")) {
      const p = geo.edgesWhere((c, n) => {
        const a = stateOf(c),
          b = stateOf(n);
        return a && a !== b && !T.isSea[n] && (b ? c < n : true);
      }, own.keys());
      ctx.strokeStyle = "rgba(24,22,30,.45)";
      ctx.lineWidth = 3.2 / sk;
      ctx.stroke(p);
      ctx.strokeStyle = "#f6f1e2";
      ctx.lineWidth = 1.5 / sk;
      ctx.stroke(p);
    }
    if (L.has("war")) {
      const warring = new Set();
      for (const id of civ.activeWarIds) {
        const x = civ.wars[id];
        for (const s of [...x.sides.a, ...x.sides.d]) warring.add(s);
      }
      const p = geo.edgesWhere((c, n) => {
        const a = stateOf(c);
        return a && warring.has(a) && stateOf(n) !== a && !T.isSea[n];
      }, own.keys());
      ctx.strokeStyle = "#e0463c";
      ctx.lineWidth = 2.4 / sk;
      ctx.setLineDash([5 / sk, 3 / sk]);
      ctx.stroke(p);
      ctx.setLineDash([]);
    }
    if (L.has("routes")) {
      ctx.strokeStyle = "#e8b64a";
      ctx.globalAlpha = 0.85;
      ctx.setLineDash([6 / sk, 4 / sk]);
      const seen = new Set();
      for (const s of Object.values(civ.states)) {
        if (!s.alive) continue;
        const a = civ.groups[s.capitalGroupId];
        for (const [oid, amt] of Object.entries(s.econ?.trade ?? {})) {
          const o = civ.states[oid],
            key = s.id < oid ? s.id + oid : oid + s.id;
          if (!o?.alive || !(amt > 0) || seen.has(key)) continue;
          seen.add(key);
          const b = civ.groups[o.capitalGroupId];
          if (!a || !b) continue;
          ctx.lineWidth = Math.min(3, 0.8 + amt * 0.02) / sk;
          const p = new Path2D();
          ln(a.cell, b.cell, p);
          ctx.stroke(p);
        }
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    if (L.has("fronts")) {
      ctx.strokeStyle = "#e0463c";
      for (const wid of civ.activeWarIds ?? []) {
        const wr = civ.wars[wid];
        for (const gid of wr?.occupied ?? []) {
          const g = civ.groups[gid];
          if (!g) continue;
          const [x, y] = geo.proj(cen[2 * g.cell], cen[2 * g.cell + 1]),
            r = 3.4 / sk;
          ctx.lineWidth = 1.6 / sk;
          ctx.beginPath();
          ctx.moveTo(x - r, y - r);
          ctx.lineTo(x + r, y + r);
          ctx.moveTo(x + r, y - r);
          ctx.lineTo(x - r, y + r);
          ctx.stroke();
        }
        ctx.setLineDash([3 / sk, 3 / sk]);
        ctx.lineWidth = 1.4 / sk;
        for (const f of Object.values(wr?.ops?.forces ?? {})) {
          const tg = f.target,
            g = civ.groups[f.groupId ?? f.at];
          if (tg == null || !g || typeof tg !== "number") continue;
          const p = new Path2D();
          ln(g.cell, tg, p);
          ctx.stroke(p);
        }
        ctx.setLineDash([]);
      }
    }
    if (L.has("cities")) {
      ctx.lineWidth = 1.2 / sk;
      for (const s of Object.values(civ.settlements)) {
        if (s.pop < 800) continue;
        // v7.7: 大きな集落ほど先に（遠くからでも）見え、小さな集落は拡大したときに現れる。丸の大きさも人口に応じて変える（均一に散らばって見えないように）
        const kd = Math.min(2.8, Math.max(0.6, 2.8 - Math.log10(s.pop / 800) * 1.6)); if (k < kd + 0.7) continue;
        const [x, y] = geo.proj(...sitePos(geo, s.cell)),
          big = s.stage === "city",
          r = (1 + Math.min(1.2, Math.max(0, Math.log10(s.pop / 800) * 0.6)) + (big ? 0.4 : 0)) / sk;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.globalAlpha = 0.75; ctx.lineWidth = 0.8 / sk;
        ctx.fillStyle = LABEL_LIGHT;
        ctx.fill();
        ctx.strokeStyle = "rgba(42,32,24,.6)";
        ctx.stroke();
        if (big) {
          ctx.beginPath();
          ctx.arc(x, y, r * 0.38, 0, TAU);
          ctx.fillStyle = "#2a2018";
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (L.has("cities")) { // v7.5 A: 首都は拡大率が低くても必ず見分けられる（二重の輪と星。担当国は大きく・金色。国名を添える）
      const me = this.me ?? null; ctx.lineJoin = "round";
      for (const st of Object.values(civ.states)) {
        if (!st.alive) continue; const g = civ.groups[st.capitalGroupId], c = g ? (civ.settlements[g.settlementId]?.cell ?? g.cell) : null; if (c == null) continue;
        const [x, y] = geo.proj(...sitePos(geo, c)), mine = st.id === me || st.player, r = (mine ? 5.4 : 3.4) / sk, col = colorOf(st.id);
        ctx.beginPath(); ctx.arc(x, y, r * 1.35, 0, TAU); ctx.lineWidth = 2.2 / sk; ctx.strokeStyle = "rgba(20,16,10,.9)"; ctx.stroke(); ctx.lineWidth = 1.2 / sk; ctx.strokeStyle = mine ? "#e8c76a" : col; ctx.stroke();
        ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fillStyle = mine ? "#ffe9a0" : LABEL_LIGHT; ctx.fill(); ctx.lineWidth = 1 / sk; ctx.strokeStyle = "#2a2018"; ctx.stroke();
      }
    }
    /* v7.12: 地名は Google マップ式に置く。重要なものから順に、実際の文字の幅で重なりを調べ、置けなければ出さない
     *   （以前は格子の升に 1 つずつで、地名が等間隔に並んで見えた）。順序は 地方名（広い所ほど先）→ 首都 → 大きな集落 → 小さな集落。
     *   地方名は、同じ地方の見えている土地の重心に、字間を広げて置く。集落の名は点の右、置けなければ左・上・下へ。 */
    if (k >= 1.5 && (L.has("cities") || L.has("regions"))) {
      const vw = this.cv.width, vh = this.cv.height, rects = [], sx0 = (x) => x * k + v.x, sy0 = (y) => y * k + v.y;
      const vis = (x, y, m = 40) => sx0(x) > -m && sx0(x) < vw + m && sy0(y) > -m && sy0(y) < vh + m;
      const freeR = (r) => !rects.some((q) => !(r.x2 < q.x1 || r.x1 > q.x2 || r.y2 < q.y1 || r.y1 > q.y2));
      const textW = (t, px, sp = 0) => [...t].length * px * (1 + sp);
      // 国名の札（drawLabels が後で描く）と重ならないよう、国名の置き場所を先に取っておく
      for (const it of this._lay?.items ?? []) { const sx = (it.e.x0 + it.e.ax) * k + v.x, sy = it.e.ay * k + v.y, w = Math.max(...it.lines.map((t) => [...t].length)) * it.px, hh = it.lines.length * it.px * 1.15; rects.push({ x1: sx - w / 2, x2: sx + w / 2, y1: sy - hh / 2, y2: sy + hh / 2 }); }
      ctx.textBaseline = "middle"; ctx.lineJoin = "round";
      if (L.has("regions") && k >= 2.0) {
        const wd = this.w.world, nCell = wd.cell.landWater.length, cache = (this._pn ??= new Map()), grp = new Map(), sp0 = Math.sqrt((this.cv.width * this.cv.height) / nCell);
        for (let c = 0; c < nCell; c++) { if (wd.cell.landWater[c] !== 1) continue; const [x, y] = geo.proj(cen[2 * c], cen[2 * c + 1]); if (!vis(x, y, 0)) continue; let nm = cache.get(c); if (nm === undefined) { nm = provinceNameOf({ civ, world: wd }, c); cache.set(c, nm); } if (!nm) continue; let e = grp.get(nm); if (!e) grp.set(nm, (e = { nm, n: 0, sx: 0, sy: 0 })); e.n++; e.sx += x; e.sy += y; }
        const regs = [...grp.values()].filter((e) => e.n >= 5).sort((p, q) => q.n - p.n).slice(0, 36);
        ctx.textAlign = "center"; ctx.globalAlpha = Math.min(0.85, (k - 2.0) / 0.8 + 0.25);
        for (const e of regs) {
          const x = e.sx / e.n, y = e.sy / e.n, px = Math.max(10, Math.min(19, 8 + (Math.sqrt(e.n) * sp0 * k) / 20)), sp = 0.28, w = textW(e.nm, px, sp), r = { x1: sx0(x) - w / 2 - 6, x2: sx0(x) + w / 2 + 6, y1: sy0(y) - px * 0.7, y2: sy0(y) + px * 0.7 };
          if (!freeR(r)) continue; rects.push(r);
          ctx.font = `italic 500 ${px / k}px "Zen Old Mincho", "Noto Serif JP", serif`; if ("letterSpacing" in ctx) ctx.letterSpacing = `${(px * sp) / k}px`;
          ctx.lineWidth = 2.6 / k; ctx.strokeStyle = "rgba(14,18,20,.8)"; ctx.strokeText(e.nm, x, y); ctx.fillStyle = "#e9e2cc"; ctx.fillText(e.nm, x, y);
          if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        }
        ctx.globalAlpha = 1;
      }
      if (L.has("cities")) {
        const capIds = new Set(Object.values(civ.states).filter((st) => st.alive).map((st) => civ.groups[st.capitalGroupId]?.settlementId).filter(Boolean));
        const list = Object.values(civ.settlements).filter((s) => s.name && s.pop >= 800).sort((p, q) => (capIds.has(q.id) - capIds.has(p.id)) || q.pop - p.pop);
        ctx.textAlign = "left"; let shown = 0;
        for (const s of list) {
          if (shown >= 140) break; const cap = capIds.has(s.id), kmin = cap ? 1.8 : Math.min(6, Math.max(2.2, 6.2 - Math.log10(s.pop / 800) * 2.3)); if (k < kmin - 0.15) continue;
          const [x, y] = geo.proj(...sitePos(geo, s.cell)); if (!vis(x, y)) continue;
          const px = cap ? 14 : s.stage === "city" ? 12.5 : 11, w = textW(s.name, px), gap = (cap ? 9 : 6), X = sx0(x), Y = sy0(y);
          const tries = [[X + gap, Y, "left"], [X - gap - w, Y, "left"], [X - w / 2, Y - px - 3, "left"], [X - w / 2, Y + px + 3, "left"]];
          let put = null; for (const [rx, ry] of tries) { const r = { x1: rx - 2, x2: rx + w + 2, y1: ry - px * 0.65, y2: ry + px * 0.65 }; if (freeR(r)) { put = { r, rx, ry }; break; } }
          if (!put) continue; rects.push(put.r); shown++;
          ctx.globalAlpha = Math.min(1, Math.max(0, (k - kmin) / 0.9 + 0.4));
          ctx.font = `${cap ? 700 : 600} ${px / k}px "Zen Kaku Gothic New", "Noto Sans JP", sans-serif`; ctx.lineWidth = 3 / k; ctx.strokeStyle = "rgba(20,16,10,.85)";
          const wx = (put.rx - v.x) / k, wy = (put.ry - v.y) / k; ctx.strokeText(s.name, wx, wy); ctx.fillStyle = cap ? "#ffe9a0" : LABEL_LIGHT; ctx.fillText(s.name, wx, wy);
        }
        ctx.globalAlpha = 1;
      }
    }
    if (L.has("armies")) { // v7.3.0: 軍の旗札（Azgaar 風）。担当国は軍団ごとに駐屯地へ、ほかの国は首都のそばに総兵力を出す
      const mk = (g, st, n, dy, mine) => { if (!g) return; const [x, y] = geo.proj(cen[2 * g.cell], cen[2 * g.cell + 1]), w = 15 / sk, hgt = 9 / sk, X = x - w / 2, Y = y + 7 / sk + dy / sk; ctx.fillStyle = colorOf(st.id) ?? "#888"; ctx.strokeStyle = mine ? "#f0c14d" : "rgba(10,10,14,.9)"; ctx.lineWidth = (mine ? 1.8 : 1.1) / sk; ctx.beginPath(); ctx.rect(X, Y, w, hgt); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = `700 ${7.2 / sk}px sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = 1.6 / sk; const t = n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)); ctx.strokeText(t, x, Y + hgt / 2 + 0.3 / sk); ctx.fillText(t, x, Y + hgt / 2 + 0.3 / sk); };
      const me = civ.wcde?.control?.stateId, warring = new Set(); for (const id of civ.activeWarIds ?? []) for (const q of [...civ.wars[id].sides.a, ...civ.wars[id].sides.d]) warring.add(q);
      for (const st of Object.values(civ.states)) { if (!st.alive || !(st.army > 0)) continue; const mine = st.id === me, show = mine || warring.has(st.id) || k >= 2.2; if (!show) continue; const cap = civ.groups[st.capitalGroupId];
        if (mine && st.corps?.list?.length) { const by = new Map(); for (const cp of st.corps.list) { const g = civ.groups[cp.at] ?? cap; by.set(g?.id, [...(by.get(g?.id) ?? []), cp]); } for (const [gid, cps] of by) { cps.slice(0, 3).forEach((cp, i) => mk(civ.groups[gid], st, cp.size, i * 10, true)); if (cps.length > 3 && civ.groups[gid]) { const [bx, by2] = geo.proj(cen[2 * civ.groups[gid].cell], cen[2 * civ.groups[gid].cell + 1]); ctx.font = `700 ${10 / sk}px sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = "#f0c14d"; ctx.strokeStyle = "rgba(10,10,14,.9)"; ctx.lineWidth = 3 / sk; ctx.strokeText(`＋${cps.length - 3}`, bx + 9 / sk, by2 + 27 / sk); ctx.fillText(`＋${cps.length - 3}`, bx + 9 / sk, by2 + 27 / sk); } } /* v7.5 A: 重なった部隊は 3 つまで描き、残りは「＋n」にまとめる */ } else mk(cap, st, st.army, 0, mine); }
    }
    if (L.has("armies")) { // v7.5 A: 部隊の行き先（点線の矢印）・包囲（二重の輪）・占領（四角）。担当国の軍団と、担当国が関わる戦争の占領地を、既存の出力から読むだけ（戦争の計算は変えない）
      const me2 = civ.wcde?.control?.stateId, stm = me2 && civ.states[me2], pt = (gid) => { const g = civ.groups[gid]; return g ? geo.proj(cen[2 * g.cell], cen[2 * g.cell + 1]) : null; };
      if (stm?.corps?.list) for (const cp of stm.corps.list) {
        const o = cp.order, a = pt(cp.at), b = o?.targetGroupId ? pt(o.targetGroupId) : null; if (!a || !b || !["march", "siege", "retreat"].includes(o.kind)) continue;
        const col = o.kind === "retreat" ? "#9fb0c0" : o.kind === "siege" ? "#e0a050" : "#f0c14d", ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        ctx.setLineDash([5 / sk, 4 / sk]); ctx.strokeStyle = "rgba(10,10,14,.85)"; ctx.lineWidth = 3.4 / sk; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 1.8 / sk; ctx.stroke(); ctx.setLineDash([]);
        const ah = 7 / sk; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - ah * Math.cos(ang - 0.45), b[1] - ah * Math.sin(ang - 0.45)); ctx.lineTo(b[0] - ah * Math.cos(ang + 0.45), b[1] - ah * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
        if (o.kind === "siege") for (const r of [6, 9]) { ctx.beginPath(); ctx.arc(b[0], b[1], r / sk, 0, TAU); ctx.strokeStyle = r === 6 ? "#e0a050" : "rgba(224,160,80,.5)"; ctx.lineWidth = 1.6 / sk; ctx.stroke(); }
      }
      if (stm) for (const wid of stm.warIds ?? []) { const w = civ.wars[wid]; if (!w || w.status !== "active") continue; for (const gid of w.occupied ?? []) { const p = pt(gid), side = w.ops?.occ?.[gid]; if (!p || !side) continue; const r = 5 / sk, col = colorOf(side === "a" ? w.aggressor : w.defender) ?? "#fff"; ctx.strokeStyle = "rgba(10,10,14,.9)"; ctx.lineWidth = 3.2 / sk; ctx.strokeRect(p[0] - r, p[1] - r, r * 2, r * 2); ctx.strokeStyle = col; ctx.lineWidth = 1.6 / sk; ctx.strokeRect(p[0] - r, p[1] - r, r * 2, r * 2); } }
    }
    { // v7.3.0: 戦地の印。担当国が関わる戦争の、直近 2 年の戦いに×（勝った側の色）。名のある戦いは拡大すると名前が出る。再生用の時間軸の代わり
      const me = civ.wcde?.control?.stateId, st0 = me && civ.states[me];
      if (st0) for (const wid of st0.warIds ?? []) { const w = civ.wars[wid]; if (!w || w.status !== "active") continue;
        for (const b of (w.ops?.battles ?? []).slice(-16)) { if (b.cell == null) continue; const age = civ.monthIndex - b.at; if (age > 24 || age < 0) continue; const [x, y] = geo.proj(cen[2 * b.cell], cen[2 * b.cell + 1]), r = 4.5 / sk;
          ctx.globalAlpha = 1 - age / 32; ctx.strokeStyle = "rgba(0,0,0,.8)"; ctx.lineWidth = 4 / sk; ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
          ctx.strokeStyle = colorOf(b.winner) ?? "#fff"; ctx.lineWidth = 2.2 / sk; ctx.stroke();
          if (b.notable && k >= 2) { ctx.font = `600 ${11 / k}px "Noto Sans JP", sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.lineWidth = 3 / k; ctx.strokeStyle = "rgba(20,16,10,.85)"; ctx.strokeText(b.name, x + r * 1.6, y); ctx.fillStyle = "#ffe9b0"; ctx.fillText(b.name, x + r * 1.6, y); } }
        ctx.globalAlpha = 1; }
    }
    if (this.sel) {
      const p = geo.edgesWhere(
        (c, n) => stateOf(n) !== this.sel,
        [...own].filter(([, g]) => g.stateId === this.sel).map(([c]) => c),
      );
      ctx.strokeStyle = "rgba(20,16,8,.6)";
      ctx.lineWidth = 4.2 / sk;
      ctx.stroke(p);
      ctx.strokeStyle = "#f0c14d";
      ctx.lineWidth = 2.4 / sk;
      ctx.stroke(p);
    }
    if (this.hl) {
      // v6.4.0: 一覧にカーソルを置いた国家・文化・言語・宗教・戦争を、地図で赤線強調する
      const h = this.hl,
        inSet =
          h.type === "war"
            ? (() => {
                const x = civ.wars[h.id],
                  ss = new Set(x ? [...x.sides.a, ...x.sides.d] : []);
                return (g) => ss.has(g.stateId);
              })()
            : (g) => idOf[h.type]?.(g) === h.id;
      if (h.from) { // 関係の行: 首都どうしを線で結ぶ
        const at = (id) => { const g = civ.groups[civ.states[id]?.capitalGroupId]; return g ? geo.proj(cen[2 * g.cell], cen[2 * g.cell + 1]) : null; }, a = at(h.from), b = at(h.id);
        if (a && b) { ctx.save(); ctx.setLineDash([8 / sk, 6 / sk]); ctx.strokeStyle = "#ffe9a0"; ctx.lineWidth = 2.5 / sk; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.restore(); }
      }
      const mine = [...own].filter(([, g]) => inSet(g)).map(([c]) => c),
        set = new Set(mine);
      if (mine.length) {
        const p = geo.edgesWhere((c, n) => !set.has(n), mine);
        ctx.strokeStyle = "rgba(60,0,0,.65)";
        ctx.lineWidth = 5 / sk;
        ctx.stroke(p);
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = 2.8 / sk;
        ctx.stroke(p);
      }
    }
    const ovs = typeof this.overlays === "function" ? this.overlays() : this.overlays;
    if (ovs?.length) {
      // v7.9.1 M4: 講和の机。区画の塗り・縁取り・都市名を重ねる。overlays は配列か、配列を返す関数（画面が閉じたら null を返せば消える）= [{ cells, fill?, alpha?, stroke?, dash?, width?, labels?: [{ cell, text }] }]。null で消す
      for (const o of ovs) {
        const cells = [...(o.cells ?? [])]; if (!cells.length) continue; const set = new Set(cells);
        if (o.fill && this.cp) { ctx.globalAlpha = o.alpha ?? 0.5; ctx.fillStyle = o.fill; for (const c of cells) if (this.cp[c]) ctx.fill(this.cp[c]); ctx.globalAlpha = 1; }
        if (o.stroke) { const p = geo.edgesWhere((c, n) => !set.has(n), cells); ctx.setLineDash(o.dash ? [7 / sk, 5 / sk] : []); ctx.strokeStyle = o.stroke; ctx.lineWidth = (o.width ?? 2.6) / sk; ctx.stroke(p); ctx.setLineDash([]); }
        for (const lb of o.labels ?? []) {
          const [x, y] = geo.proj(cen[2 * lb.cell], cen[2 * lb.cell + 1]); ctx.font = `600 ${12 / sk}px "Noto Sans JP", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
          ctx.lineWidth = 3.4 / sk; ctx.strokeStyle = "rgba(20,10,10,.9)"; ctx.strokeText(lb.text, x, y - 5 / sk); ctx.fillStyle = "rgb(255,217,212)"; ctx.fillText(lb.text, x, y - 5 / sk);
        }
      }
    }
    if (this.pins)
      for (const pin of this.pins) {
        const [x, y] = geo.proj(cen[2 * pin.cell], cen[2 * pin.cell + 1]),
          r = (pin.big ? 7 : 4.2) / sk;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fillStyle = pin.color ?? "#f0c14d";
        ctx.globalAlpha = pin.big ? 1 : 0.85;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.4 / sk;
        ctx.strokeStyle = "#10141a";
        ctx.stroke();
        if (pin.big) {
          ctx.beginPath();
          ctx.arc(x, y, r * 1.9, 0, TAU);
          ctx.strokeStyle = "#ff3b30";
          ctx.lineWidth = 2 / sk;
          ctx.stroke();
        }
      }
    if (this.corps?.length) {
      // v6.12.0: 担当国の軍団の印（番号つき）。選んだ軍団は行軍ルートと目標を描く
      for (const m of this.corps) {
        if (m.route?.length) {
          ctx.beginPath();
          const [sx, sy] = geo.proj(cen[2 * m.cell], cen[2 * m.cell + 1]);
          ctx.moveTo(sx, sy);
          for (const c of m.route) {
            const [x, y] = geo.proj(cen[2 * c], cen[2 * c + 1]);
            ctx.lineTo(x, y);
          }
          ctx.setLineDash([5 / sk, 4 / sk]);
          ctx.lineWidth = 2 / sk;
          ctx.strokeStyle = "#f0c14d";
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (m.target != null) {
          const [x, y] = geo.proj(cen[2 * m.target], cen[2 * m.target + 1]);
          ctx.beginPath();
          ctx.arc(x, y, 6 / sk, 0, TAU);
          ctx.lineWidth = 2 / sk;
          ctx.strokeStyle = "#ff3b30";
          ctx.stroke();
        }
      }
      for (const m of this.corps) {
        const [x, y] = geo.proj(cen[2 * m.cell], cen[2 * m.cell + 1]),
          r = (m.sel ? 8.5 : 7) / sk;
        ctx.beginPath();
        ctx.rect(x - r, y - r, 2 * r, 2 * r);
        ctx.fillStyle = m.color;
        ctx.fill();
        ctx.lineWidth = (m.sel ? 2.4 : 1.4) / sk;
        ctx.strokeStyle = m.sel ? "#ffffff" : "#10141a";
        ctx.stroke();
        ctx.fillStyle = "#10141a";
        ctx.font = `bold ${Math.round((10 / sk) * 10) / 10}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(m.label, x, y + 0.5 / sk);
      }
    }
    if (L.has("labels")) this.drawLabels(ctx, own, W);
  }
  /** v7.7: 国名。領域の「いちばん詰まった所」に、領域に収まる大きさで置く。重なる名前は大きい国を残し、小さい国は拡大したときに現れる。
   *  配置は拡大率ごとに 1 回だけ決める（パンでは再計算しない）。画面上の文字は 10〜26px。担当国は必ず出す。 */
  drawLabels(ctx, own, W) {
    const geo = this.geo, civ = this.w.civ, k = this.view.k, v = this.view;
    if (this._labelsAt !== this._ownAt || this._labelsW !== W) {
      const m = new Map();
      for (const [c, g] of own) {
        const id = g.stateId; if (!id) continue;
        const [x, y] = geo.proj(geo.cen[2 * c], geo.cen[2 * c + 1]);
        let e = m.get(id); if (!e) m.set(id, (e = { x0: x, xs: [], ys: [], n: 0 }));
        let dx = x - e.x0; dx -= W * Math.round(dx / W); e.xs.push(dx); e.ys.push(y); e.n++;
      }
      this._labels = [...m].map(([id, e]) => {
        const st = civ.states[id]; let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
        for (let i = 0; i < e.n; i++) { if (e.xs[i] < x1) x1 = e.xs[i]; if (e.xs[i] > x2) x2 = e.xs[i]; if (e.ys[i] < y1) y1 = e.ys[i]; if (e.ys[i] > y2) y2 = e.ys[i]; }
        const R = Math.max((x2 - x1), (y2 - y1), 1) / 12, bk = new Map(), key = (i, j) => i * 100003 + j;
        for (let i = 0; i < e.n; i++) { const kk = key(Math.floor((e.xs[i] - x1) / R), Math.floor((e.ys[i] - y1) / R)); bk.set(kk, (bk.get(kk) ?? 0) + 1); }
        let best = -1, bi = 0, bj = 0; // 周り 3×3 の升に最も多くの区画がある所 = 領域の詰まった中心（三日月形でも陸の上に置ける）
        for (const kk of bk.keys()) { const i = Math.round(kk / 100003), j = kk - i * 100003; let t = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) t += bk.get(key(i + di, j + dj)) ?? 0; if (t > best) { best = t; bi = i; bj = j; } }
        let sx = 0, sy = 0, c = 0; for (let i = 0; i < e.n; i++) { const ci = Math.floor((e.xs[i] - x1) / R), cj = Math.floor((e.ys[i] - y1) / R); if (Math.abs(ci - bi) <= 1 && Math.abs(cj - bj) <= 1) { sx += e.xs[i]; sy += e.ys[i]; c++; } }
        const sp = Math.sqrt(Math.max(1e-9, ((x2 - x1) * (y2 - y1) * 0.55) / e.n)); // 区画の間隔の見積もり
        return { id, x0: e.x0, ax: sx / c, ay: sy / c, xs: e.xs, ys: e.ys, n: e.n, sp, power: (st?.pop ?? 0) + 4 * (st?.army ?? 0) };
      }).sort((a, b) => b.power - a.power || b.n - a.n);
      this._labelsAt = this._ownAt; this._labelsW = W; this._lay = null;
    }
    const lk = Math.round(k * 25);
    if (!this._lay || this._lay.lk !== lk) {
      const placed = [], items = [], mineId = civ.wcde?.control?.stateId;
      const run = (e, band) => { // 帯（高さ band）に入る区画の、アンカーを含む連続した幅
        const xs = []; for (let i = 0; i < e.n; i++) if (Math.abs(e.ys[i] - e.ay) <= band / 2) xs.push(e.xs[i]); xs.sort((p, q) => p - q);
        const gap = e.sp * 2.2; let i0 = 0; while (i0 < xs.length && xs[i0] < e.ax) i0++;
        let hi = e.ax, lo = e.ax; for (let i = i0; i < xs.length; i++) { if (xs[i] - hi <= gap) hi = xs[i]; else break; }
        for (let i = i0 - 1; i >= 0; i--) { if (lo - xs[i] <= gap) lo = xs[i]; else break; }
        return Math.max(e.sp, hi - lo + e.sp);
      };
      const order = [...this._labels].sort((a, b) => (b.id === mineId) - (a.id === mineId));
      for (const e of order) {
        const name = civ.states[e.id]?.name; if (!name) continue; const mine = e.id === mineId, len = [...name].length;
        const opts = []; // 1 行／2 行。画面上の px の大きい候補から試す
        for (const px of [26, 22, 18, 15, 13, 11, 10]) {
          const fsM = px / k, w1 = run(e, fsM * 1.25) * k;
          if (len * px * 1.0 <= w1 * 0.94) { opts.push({ px, lines: [name] }); break; }
        }
        const splitAt = (nm) => { const L2 = [...nm].length, dot = nm.indexOf("・"); if (dot > 0 && dot < nm.length - 1) return dot + 1; for (const suf of ["神聖王国", "王国", "教国"]) { const i = nm.lastIndexOf(suf); if (i >= 2 && i + suf.length === nm.length) return i; } return L2 >= 6 ? Math.ceil(L2 / 2) : 0; }; // 読める切れ目だけ（短い名前は 1 行のまま）
        const cut = splitAt(name);
        if (cut && (!opts.length || opts[0].px < 13)) { const l2 = [name.slice(0, cut), name.slice(cut)];
          const need = Math.max(...l2.map((t) => [...t].length));
          for (const px of [22, 18, 15, 13, 11, 10]) { const w2 = run(e, (px / k) * 2.4) * k; if (need * px <= w2 * 0.94) { opts.push({ px, lines: l2 }); break; } } }
        opts.sort((p, q) => q.px - p.px); let pick = opts[0] ?? (mine ? { px: 11, lines: [name] } : null); if (!pick) continue;
        for (;;) { // 他の名前と重なるなら、小さくしてみる。10px でも重なれば、拡大したときまで出さない
          const sx = (e.x0 + e.ax) * k + v.x, sy = e.ay * k + v.y, w = Math.max(...pick.lines.map((t) => [...t].length)) * pick.px, h = pick.lines.length * pick.px * 1.15;
          const r = { x1: sx - w / 2 - 4, x2: sx + w / 2 + 4, y1: sy - h / 2 - 2, y2: sy + h / 2 + 2 };
          if (!placed.some((p) => !(r.x2 < p.x1 || r.x1 > p.x2 || r.y2 < p.y1 || r.y1 > p.y2)) || mine) { placed.push(r); items.push({ e, ...pick }); break; }
          if (pick.px <= 10) break; pick = { px: Math.max(10, pick.px - 3), lines: pick.lines };
        }
      }
      this._lay = { lk, items };
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const { e, px, lines } of this._lay.items) {
      const fs = px / k; ctx.font = `600 ${fs}px "Shippori Mincho","Noto Serif JP","Yu Mincho",serif`; ctx.lineWidth = fs * 0.22; ctx.strokeStyle = "rgba(16,18,24,.78)"; ctx.fillStyle = "#f7f2e4";
      // v7.9: 地図の端（左パネルの縁・画面の縁）をまたぐ国名は、領土が見えている範囲で、全部が見える位置へ寄せる（以前は縁で字が切れていた）
      const hw = (Math.max(...lines.map((t) => [...t].length)) * px) / 2 + 6, hh = (lines.length * px * 1.15) / 2 + 4, CW = this.cv.width, CH = this.cv.height;
      let maxX = -1e9, minX = 1e9, maxY = -1e9, minY = 1e9;
      for (let i = 0; i < e.n; i++) { if (e.xs[i] > maxX) maxX = e.xs[i]; if (e.xs[i] < minX) minX = e.xs[i]; if (e.ys[i] > maxY) maxY = e.ys[i]; if (e.ys[i] < minY) minY = e.ys[i]; }
      for (const o of [0, W, -W]) {
        const x = e.x0 + e.ax + o; if (x * k + v.x < -80 || x * k + v.x > this.cv.width + 80) continue;
        let sx = x * k + v.x, sy = e.ay * k + v.y;
        const lim = (a, b, hi) => Math.min(Math.max(a, b), hi); // 寄せる先の上限: 領土の端
        if (sx - hw < 0 && sx + hw > 0) sx = lim(hw + 2, sx, (e.x0 + maxX + o) * k + v.x);
        else if (sx + hw > CW && sx - hw < CW) sx = Math.max((e.x0 + minX + o) * k + v.x, Math.min(sx, CW - hw - 2));
        if (sy - hh < 0 && sy + hh > 0) sy = lim(hh + 2, sy, maxY * k + v.y);
        else if (sy + hh > CH && sy - hh < CH) sy = Math.max(minY * k + v.y, Math.min(sy, CH - hh - 2));
        const xw = (sx - v.x) / k, yw = (sy - v.y) / k, dy = yw - e.ay;
        lines.forEach((t, i) => { const y = e.ay + dy + (i - (lines.length - 1) / 2) * fs * 1.15; ctx.strokeText(t, xw, y); ctx.fillText(t, xw, y); });
      }
    }
  }

  click(e, dbl = false) {
    const r = this.cv.getBoundingClientRect(),
      v = this.view,
      x = ((e.clientX - r.left) * (this.cv.width / r.width) - v.x) / v.k,
      y = ((e.clientY - r.top) * (this.cv.height / r.height) - v.y) / v.k,
      W = this.cv.width,
      H = this.cv.height,
      lon = (x / W) * TAU - Math.PI,
      lat = Math.PI / 2 - (y / H) * Math.PI;
    let best = -1,
      bd = 9;
    for (let c = 0; c < this.geo.N; c++) {
      let dl = Math.abs(this.geo.cen[c * 2] - lon);
      if (dl > Math.PI) dl = TAU - dl;
      const d = dl * Math.cos(lat) + Math.abs(this.geo.cen[c * 2 + 1] - lat);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    const g = this.owner().get(best),
      st = Object.values(this.w.civ.settlements).find((s) => s.cell === best);
    this.onPick?.({
      cell: best,
      stateId: g?.stateId ?? null,
      group: g ?? null,
      settlement: st ?? null,
      dbl,
      x: e.clientX - r.left,
      y: e.clientY - r.top,
    });
  }
}
export { polityJa };
