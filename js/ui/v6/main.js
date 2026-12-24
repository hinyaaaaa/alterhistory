import { watchFall } from "../v7/fall.js";
// AlterHistory v6 UI。モック（alterhistory-v6-ui-mock.html）の意匠と構成（左ハブ・開閉パネル・地図・コールアウト・右のニュースと時間）に、実データと実コマンドを接続したもの。
//   ・左: ハブ（地理・国家・戦争・外交・文化・言語・宗教・統計・創造主・世界設定）／中央: 地図（上部中央に時計）。ニュースはコールアウトとトーストで出す（v6.3.0 で右のニュース欄・年表・検索・凡例を廃止）。
//   ・UI は WorldState を直接変えない。成功した Command の結果を、読み取りモデルへ反映するだけ。
//   ・パネルの開閉・切替で、地図の位置・拡大・選択・検索条件をリセットしない。
import { eventScope } from "../../core/wcde/events.js";
import { circleOf, toastWorthy } from "../../core/wcde/relevance.js";
import { toast } from "../v7/frame.js";
import { provinceNameOf } from "../../core/wcde/domains/regions.js";
import "./domsafe.js";
import { createNewWorld, formatWorldDate } from "../../core/wcde/world.js";
import { SPEEDS, timeOf, newsOf, newsContext, isRunning, startClockJob } from "../../core/wcde/clock.js";
import { h, btn, polityJa, n0, pct, colorOf, face, sv } from "./common.js";
import { buildFrame, openFull, closeFull, closeDialog } from "../v7/frame.js";
import { renderTop, renderRail, renderLayers, wireTools, showCard, modeOf, entryOf, toCreator, toPlayer, togglePanel } from "../v7/chrome.js";
import { PANEL } from "../v7/panels.js";
import { screenSpec, openGear, openTech, openDoctrine } from "../v7/screens.js";
import { mountExtensions } from "../v7/host79.js";
import { sample } from "../v7/series.js";
import { TECH } from "../../core/civ/tech.js";
import { ecoSummary } from "../../core/wcde/domains/ecosystem.js";
import { S, run, act, creator, stateName, aliveStates, controlled } from "./store.js";
import { MapView } from "./map.js";
import { openWizard } from "./wizard.js";
import { showTitle, showWorldConfig, runLoading, runSplash } from "./title.js";
import { eraLabel, eraOf } from "../../core/wcde/calendar.js";
import { initNotify, notify } from "./notify.js";
import { link, uprisingFull } from "./views-a.js";
import { renderDecision } from "./decision.js";
import { corpsMarkers } from "./military.js";
import { linkHistory, scheduleFlush } from "./history-link.js";
import { perf } from "../../core/perf/perf-monitor.js";
import { fileLoader } from "./views-b.js";
export { h };
const $ = (s) => document.querySelector(s),
  root = () => $("#v6-root");
/* ---------- 起動: スタート画面 → 世界の設定 → 生成（ロード画面）→ 建国 ---------- */
function setup() {
  const loader = fileLoader((w, warn) => {
    S.w = w;
    S.fileWarn = warn;
    start();
  });
  showTitle(root(), {
    loader,
    onNew: () =>
      showWorldConfig(root(), {
        onBack: setup,
        onStart: (cfg) =>
          runLoading(
            root(),
            cfg,
            (w) => {
              S.w = w;
              founding();
            },
            (err) => {
              setup();
              notify("error", err);
            },
          ),
      }),
  });
}
const sp0 = (pre, k) => (pre.species?.[k]?.at ?? null);
function founding() {
  const c = run({ type: "founding.refresh" }).candidates ?? S.w.civ.wcde.candidates ?? [],
    civ = S.w.civ,
    pre = civ.wcde.prehistory ?? {},
    ce = S.w.world.cell,
    ja = new Proxy({}, { get: (_, k) => polityJa(k) });
  const nowTxt = formatWorldDate(S.w),
    era = eraLabel(civ.wcde.config.calendar, civ.monthIndex),
    msg = h("div", {}, h("p", { class: "n" }, `${civ.wcde.config.name}　${nowTxt}`)),
    list = h("div", {});
  void list;
  void c;
  const yrsAgo = (m) => Math.round(((civ.wcde.foundedAt ?? civ.monthIndex) - m) / 12);
  const fmtYears = (y) => (y >= 10000 ? `約 ${Math.round(y / 1000) / 10} 万年前` : `約 ${n0(y)} 年前`);
  // 先史の観察: 系統の移行・技術の出現・人口の推移（読み取り専用）
  const techTl = Object.entries(pre.firstTech ?? {})
    .sort((x, y) => x[1] - y[1])
    .map(([k, m]) => `${fmtYears(yrsAgo(m))}　${TECH[k]?.name ?? k}`);
  const ep = pre.epochs ?? [],
    mx = Math.max(1, ...ep.map((e) => Math.log10(Math.max(10, e.pop)))),
    spark = sv(
      "svg",
      { viewBox: "0 0 300 60", style: "width:100%;height:60px" },
      sv("polyline", {
        points: ep
          .map(
            (e, i) => `${(i / Math.max(1, ep.length - 1)) * 300},${58 - (Math.log10(Math.max(10, e.pop)) / mx) * 54}`,
          )
          .join(" "),
        fill: "none",
        stroke: "#6fa8c9",
        "stroke-width": 1.6,
      }),
      sv("polyline", {
        points: ep.map((e, i) => `${(i / Math.max(1, ep.length - 1)) * 300},${58 - (e.ice ?? 0) * 54}`).join(" "),
        fill: "none",
        stroke: "#c97a6f",
        "stroke-width": 1,
        "stroke-dasharray": "3 3",
      }),
    );
  const eco = ecoSummary(S.w.world, civ),
    sp = pre.species ?? {};
  // v7.5 A (E-6): 先史の観察を読みやすく。要約の札（等幅の数字）→ 年表（目盛り・色・凡例・絞り込み）→ 人口と氷期のグラフ（軸と凡例）→ 生態系の棒。1280×853 で 13px 以上
  const nm = (x) => h("b", { class: "pre-n" }, n0(x)), tile = (k, v, sub) => h("div", { class: "pre-t" }, h("span", { class: "pre-k" }, k), v, sub ? h("small", {}, sub) : null);
  const popNow = Math.round(Object.values(civ.groups).reduce((a, g) => a + g.pop, 0)), spanY = Math.max(1, yrsAgo(Math.min(...[...Object.values(pre.firstTech ?? {}), sp0(pre, "archaic"), sp0(pre, "human")].filter((x) => x != null), civ.wcde.foundedAt ?? civ.monthIndex)));
  const KIND = { human: ["#e0b86a", "人類"], tech: ["#6fa8c9", "技術"] }, evs = [];
  if (pre.species?.archaic) evs.push({ y: yrsAgo(pre.species.archaic.at), k: "human", t: "古代型人類の集団が現れる" });
  if (pre.species?.human) evs.push({ y: yrsAgo(pre.species.human.at), k: "human", t: `現生人類が現れる（置き換わり・混血 ${n0(pre.assimilated ?? 0)} 集団）` });
  for (const [k, m] of Object.entries(pre.firstTech ?? {})) evs.push({ y: yrsAgo(m), k: "tech", t: TECH[k]?.name ?? k });
  evs.sort((x, y) => y.y - x.y);
  const filt = { human: true, tech: true }, tl = h("div", { class: "pre-tl" }), drawTl = () => tl.replaceChildren(...evs.filter((e) => filt[e.k]).map((e) => h("div", { class: "pre-ev", style: `--c:${KIND[e.k][0]}` }, h("span", { class: "pre-y" }, fmtYears(e.y)), h("i", { style: `left:${Math.max(0, Math.min(100, 100 - (e.y / spanY) * 100))}%` }), h("span", { class: "pre-tx" }, e.t))));
  drawTl();
  const legend = h("div", { class: "pre-lg" }, ...Object.entries(KIND).map(([k, [col, ja]]) => h("label", { style: `--c:${col}` }, h("input", { type: "checkbox", checked: true, onchange: (e) => { filt[k] = e.target.checked; drawTl(); } }), ja)));
  const obs = h(
    "details",
    { class: "dt pre" },
    h("summary", {}, "先史の観察", h("small", { class: "v-mut" }, `　集団 ${n0(pre.groups ?? Object.keys(civ.groups).length)}・人口 ${n0(popNow)}`)),
    h("div", { class: "pre-tiles" }, tile("集団", nm(pre.groups ?? Object.keys(civ.groups).length)), tile("人口", nm(popNow)), tile("定住", nm(pre.settlements ?? 0)), tile("氷期の最大", h("b", { class: "pre-n" }, `${Math.round((pre.glacialMax ?? 0) * 100)}%`)), tile("海を渡った", nm(pre.seaCrossings ?? 0))),
    h("h4", { class: "pre-h" }, "年表（左ほど古い。小さな線は時期）"), legend, tl,
    h("h4", { class: "pre-h" }, "人口と氷期の推移"),
    h("div", { class: "pre-gr" }, spark, h("div", { class: "pre-ax" }, h("span", {}, fmtYears(spanY)), h("span", {}, "建国")), h("div", { class: "pre-lg2" }, h("span", { style: "--c:#6fa8c9" }, "人口（対数）"), h("span", { style: "--c:#c97a6f" }, "氷期の厚み（破線）"))),
    eco ? h("div", { class: "pre-eco" }, ...[["植物", eco.flora, "#8fbf9a"], ["動物", eco.fauna, "#d0a060"], ["荒廃した土地", eco.degraded, "#c97a6f"]].map(([k, v, col]) => h("div", {}, h("span", {}, k), h("i", {}, h("b", { style: `width:${Math.round(v * 100)}%;background:${col}` })), h("em", { class: "pre-n" }, `${Math.round(v * 100)}%`)))) : null,
  );
  // v7.3.0: HoI4 のシナリオ選択のように、大きな 2 枚の札から選ぶ。先史の観察は下に畳む
  const scn = (id, title, lead, items, fn, tone) => h("button", { class: `scn ${tone}`, id, onclick: fn }, h("h2", {}, title), h("p", { class: "lead" }, lead), h("ul", {}, ...items.map((t) => h("li", {}, t))), h("span", { class: "go" }, "選ぶ ›"));
  const pop0 = Math.round(Object.values(civ.groups).reduce((a, g) => a + g.pop, 0));
  root().replaceChildren(
    h(
      "div",
      { class: "center scnbox" },
      h("h1", {}, "建国"),
      h("p", { class: "n scn-sub" }, `${civ.wcde.config.name}　${nowTxt}　・　集団 ${n0(pre.groups ?? Object.keys(civ.groups).length)}　人口 ${n0(pop0)}　定住 ${n0(pre.settlements ?? 0)}`),
      h("div", { class: "scn-grid" },
        scn("found", "建国して、その国を担当する", "ひとつの国の指導者として、歴史を歩む。", ["首都・国名・国旗・政体・為政者を決める", "役職と国家行動で国を整え、戦争と外交を指導する", "出来事の決断は、あなたが下す"], () => openWizard({ mode: "player", onDone: () => start(), onCancel: () => {} }), "play"),
        scn("delegate", "世界に任せて始める", "国を担当せず、創造主として世界の歴史を見守る。", ["国々は自らの意思で興り、争い、滅びる", "必要なときだけ、災厄や介入で歴史に手を入れる", "あとから、好きな国を担当できる"], () => { run({ type: "founding.delegate" }); start(); }, "watch")),
      obs,
    ),
  ); // v6.4.0: 国名→政体→役職→為政者→首都→技術・ドクトリンの流れ（ウィザード）
}

/* ---------- 画面の骨格（モックと同じ構成） ---------- */
function start() {
  S.newsSeen = null;
  S.dirty = null;
  linkHistory(S.w);
  S.hub = null;
  S.screen = null;
  S.sel = controlled() ?? null;
  S.hooks = {
    founding,
    render,
    panel: renderPanel,
    mapOnly: () => {
      S.map.draw();
    },
    select,
    focusCell,
    openTech,
    openDoctrine,
    clock: () => renderTop(),
    gear: (k) => openGear(k),
    loaded: (w, warn) => {
      S.w = w;
      S.fileWarn = warn;
      start();
    },
  };
  mountExtensions(); // v7.9: js/ui/v79 の拡張（無ければ何もしない）
  shell();
  render();
  clearInterval(S.timer);
  S.timer = setInterval(tick, 250);
}
/** 画面の中から開く全面画面（編集・軍団の詳細・反乱）。閉じると下の画面へ戻る */
const CHILD_FULL = ["nedit", "corps", "corpsnew", "upr", "actionform"]; // v7.11: 行動の中身の画面は、閉じると国家行動の画面へ戻る
function shell() {
  const cv = h("canvas", { id: "map", "aria-label": "世界地図" });
  buildFrame(root(), cv);
  $("#prefresh").onclick = () => renderPanel();
  $("#full-close").onclick = () => closeAny();
  $("#dg-close").onclick = () => closeDialog();
  wireTools();
  S.map = new MapView(cv, S.w);
  S.map.sel = S.sel;
  S.map.onPick = callout;
  requestAnimationFrame(() => {
    S.map.draw();
    // v7.12: 担当国があれば、自国の領土全体がパネルの右側に収まるように寄せる（地図は歪ませない）
    const mine = S.w.civ.wcde?.control?.stateId; if (mine) requestAnimationFrame(() => S.map.fitState(mine));
  });
  window.addEventListener("resize", () => { S.map?.clamp(); S.map?.draw(); });
}
/** 全面画面を閉じる（開いている画面の onClose を呼び、地図の強調を戻す） */
function closeAny() {
  const f = S.full;
  f?.onClose?.();
  S.full = null;
  if (!CHILD_FULL.includes(f?.key)) { S.screen = null; S.detail = false; } /* 編集・軍団の詳細は、下の画面（国の詳細など）へ戻る。v7.9: 画面を全部閉じたら、国の詳細のフラグも戻す（技術・国家行動などを国の詳細から開いて閉じると true のまま残っていた） */
  render();
}
function render() {
  queueMicrotask(watchFall);
  if (!$("#v7")) return;
  renderTop();
  renderRail();
  renderPanel();
  renderNews();
  renderDecision();
  if (S.cardId && S.w.civ.states[S.cardId]) showCard(S.cardId);
  S.map.sel = S.sel;
  S.map.corps = corpsMarkers();
  S.map.draw();
}
function renderPanel() {
  S.full = null;
  S.paintedMonth = S.w?.civ.monthIndex ?? null;
  $("#prefresh")?.classList.remove("on");
  S.hub = entryOf();
  if (S.map?.hl) { S.map.hl = null; S.map.draw(); } // 描き直しで離れた行の強調を残さない
  const keep = $("#lp").scrollTop;
  sample(S.w.civ, S.w.civ.states[controlled()]);
  $("#lpin").replaceChildren(PANEL[modeOf()][S.hub]());
  $("#lp").scrollTop = keep;
  if (S.upr?.open && S.upr.stateId && S.w.civ.states[S.upr.stateId])
    S.full = {
      key: "upr",
      title: "反乱・革命を起こす",
      build: () => uprisingFull(S.w.civ.states[S.upr.stateId]),
      onClose: () => {
        S.upr = null;
      },
    };
  /* 開いている画面（宣戦・講和・技術ツリーなど）は、戦争の詳細などの上に重ねる。画面の中から開く編集・軍団の詳細は、その画面の上に出す */
  if (S.screen && !CHILD_FULL.includes(S.full?.key)) S.full = screenSpec() ?? S.full;
  renderFull();
}
/** 全面画面（地図の上に重なる）。建国フロー・戦争の詳細・反乱の作成・技術ツリーなど。値を変えるだけの操作は左パネルの滑り棒 */
function renderFull(depth = 0) {
  const f = S.full;
  if (!f || S.upr?.picking) {
    closeFull();
    return;
  }
  openFull({ key: f.key, title: f.title, build: f.build, side: f.side, bare: f.bare, footer: f.footer?.() ?? [] });
  /* 画面の中身を作る途中で、旧部品が別の全面画面（編集・軍団の詳細）を S.full に指定することがある。その場合は、そちらを重ねて出し直す */
  if (S.full !== f && S.full && depth < 3) renderFull(depth + 1);
}
function select(id) {
  S.sel = id;
  S.map.sel = id;
  S.map.draw();
  showCard(id);
  $("#callout").classList.remove("on");
}
function focusCell(cell) {
  const M = S.map,
    g = M.geo,
    W = M.cv.width,
    H = M.cv.height,
    [x, y] = M.proj(g.cen[cell * 2], g.cen[cell * 2 + 1], W, H);
  M.view.k = 4;
  M.view.x = W / 2 - x * 4;
  M.view.y = H / 2 - y * 4;
  M.clamp();
  M.draw();
}
/** 地図上の選択: コールアウトが基本の情報提示。詳細パネルや他領域への入口も置く */
function callout(p) {
  if (S.upr?.picking) {
    // v6.4.0: 反乱の中心地を地図から選ぶ
    const r = run({
        type: "uprising.plan",
        authority: "player_order",
        stateId: S.upr.stateId,
        kind: S.upr.kind,
        cell: p.cell,
      }),
      res = r.result ?? r;
    if (!r.ok || res.ok === false) {
      notify("error", res.error ?? r.error ?? "その場所は選べません");
      return;
    }
    S.upr.plan = res;
    S.upr.picking = false;
    S.upr.open = true;
    S.map.pins = [{ cell: res.center.cell, big: true, color: "#ff8a5c" }];
    S.map.draw();
    renderPanel();
    return;
  }
  const c = $("#callout"),
    civ = S.w.civ,
    st = p.stateId ? civ.states[p.stateId] : null,
    ce = S.w.world.cell,
    mine = st && controlled() === st.id;
  if (st && !p.settlement) {
    select(st.id);
    return;
  }
  if (!p.dbl) { // v7.5 A: 一度のクリックでは吹き出しを出さない。国は右の窓、都市もその国を選ぶだけ。吹き出しはダブルクリックで
    $("#callout").classList.remove("on");
    if (st) { S.cardId = st.id; showCard(st.id); S.sel = st.id; S.map.sel = st.id; S.map.draw(); } // 国は従来どおり、右の窓（国のカード）に出す
    return;
  }
  if (st) { S.cardId = st.id; showCard(st.id); } // 都市を押したときも、その国の情報は右の窓に出す
  const STAGE = { city: "都市", town: "町", village: "村" };
  const body = st
    ? p.settlement // v7.3.0: 都市の情報は吹き出し、国の情報は右の窓（国のカード）。吹き出しに国のボタンは置かない
      ? [
          h("h3", {}, p.settlement.name ?? "名もなき集落"),
          h("div", { class: "sub" }, `${STAGE[p.settlement.stage] ?? "集落"}・人口 ${n0(p.settlement.pop)}`),
          provinceNameOf({ civ: S.w.civ, world: S.w.world }, p.cell) ? h("div", { class: "sub" }, `地方: ${provinceNameOf({ civ: S.w.civ, world: S.w.world }, p.cell)}`) : null,
          h("div", { class: "sub" }, h("span", { class: "sw", style: `background:${colorOf(st.id)};display:inline-block;margin-right:6px;width:10px;height:10px` }), `${st.name}${st.capitalGroupId && S.w.civ.groups[st.capitalGroupId]?.settlementId === p.settlement.id ? "の首都" : ""}`),
          p.settlement.foundedAt != null ? h("div", { class: "sub" }, `創設から ${Math.max(0, Math.round((S.w.civ.monthIndex - p.settlement.foundedAt) / 12))} 年`) : null,
          p.settlement && (mine || !controlled()) ? renameRow(p.settlement) : null,
        ]
      : null
    : [
        h("h3", {}, p.settlement?.name ?? "未所属の地"),
        h(
          "div",
          { class: "sub" },
          `${provinceNameOf({ civ: S.w.civ, world: S.w.world }, p.cell) ?? "区画 " + p.cell}・標高 ${Math.round(ce.elevation[p.cell] * 100) / 100}・気温 ${Math.round(ce.temp[p.cell])}`,
        ),
        p.settlement
          ? h("div", { class: "sub" }, `人口 ${n0(p.settlement.pop)}`)
          : h("div", { class: "sub" }, "国家に属していません"),
      ];
  c.replaceChildren(...body);
  const W = $("#stage").clientWidth;
  c.style.left = Math.min(Math.max(8, p.x + 10), W - 280) + "px";
  c.style.top = Math.max(8, p.y + 10) + "px";
  c.classList.add("on");
  if (st) {
    S.sel = st.id;
    S.map.sel = st.id;
    S.map.draw();
  }
}

/** 吹き出しでの集落の改名（自国の集落。創造主はどの集落でも）。履歴は nameHistory に残る（settlement.rename） */
function renameRow(set) {
  const inp = h("input", { type: "text", value: set.name ?? "", id: "rename-in", style: "width:100%;margin-top:8px", "aria-label": "都市の名前" });
  const go = () => {
    const name = inp.value.trim();
    if (!name || name === set.name) return;
    const cmd = { type: "settlement.rename", settlementId: set.id, name };
    const r = controlled() ? act({ ...cmd, stateId: controlled() }) : creator(cmd);
    if (r.ok) {
      notify("ok", `${set.name} を ${name} に改めました`);
      $("#callout").classList.remove("on");
    }
  };
  inp.addEventListener("keydown", (e) => e.key === "Enter" && go());
  return h("div", {}, inp, h("div", { class: "bt" }, btn("名前を改める", go, "p", { id: "rename-go" })));
}
/* ---------- 時間・ニュース（時計は上部バー） ---------- */
function renderRight() {
  renderTop();
}
/* v7.6: 地図の上に出していたニュースのコールアウト（#newscall）は廃止。通知は右下だけ（eventToasts） */
/** タイトルの中の国名を、その場でリンクにする。文中に見つからない国だけは、末尾に添える */
function inlineLinks(title, ids) {
  const states = ids.filter((i) => S.w.civ.states[i]).sort((x, y) => S.w.civ.states[y].name.length - S.w.civ.states[x].name.length);
  let parts = [title], rest = [];
  for (const id of states) {
    const nm = S.w.civ.states[id].name; let hit = false, next = [];
    for (const p of parts) { if (typeof p !== "string" || hit || !p.includes(nm)) { next.push(p); continue; } const k = p.indexOf(nm); hit = true; next.push(p.slice(0, k), link(id), p.slice(k + nm.length)); }
    parts = next; if (!hit) rest.push(id);
  }
  return [...parts.filter((p) => p !== ""), ...(rest.length ? [" ", ...rest.flatMap((i) => [link(i), " "])] : [])];
}
/* 重大ニュースの札は、10 秒で自動的に確認済みになる。全画面や確認画面が開いている間は数えない（時間も止まっている） */
let newsFor = null, newsLeft = 0, newsTimer = null;
const NEWS_LIFE_S = 10;
const ackNews = (id) => {
  clearInterval(newsTimer); newsTimer = null; newsFor = null;
  run({ type: "news.ack", id });
  renderRight();
  renderNews();
  S.map.draw();
};
function armNewsAuto(id) {
  if (newsFor === id) return;
  clearInterval(newsTimer);
  newsFor = id; newsLeft = NEWS_LIFE_S;
  newsTimer = setInterval(() => {
    if (document.querySelector("#fs.on, #dg.on, .wiz, .fullmodal, #decmodal:not([hidden])")) return;
    if (--newsLeft <= 0) ackNews(id);
  }, 1000);
}
function renderNews() {
  const m = $("#newsmodal"),
    q = newsOf(S.w.civ).queue;
  if (!q.length) {
    clearInterval(newsTimer); newsTimer = null; newsFor = null;
    m.hidden = true;
    m.replaceChildren();
    return;
  }
  const n = q[0];
  const fresh = newsFor !== n.id;
  m.hidden = false;
  m.replaceChildren(
    h(
      "div",
      { class: "modalbox" },
      h("div", { class: "code", style: "justify-content:center" }, `重大ニュース（残り ${q.length} 件）`),
      h("div", { class: "n" }, `${n.date.year}年${n.date.month}月`),
      h("h2", {}, ...inlineLinks(n.title, n.entityIds)), // v7.3.0: 国名は、文章の中のリンクにする（別の行に並べない）
      h("div", { class: "rowb", style: "justify-content:center;margin-top:16px" }, btn("OK", () => ackNews(n.id), "p", { id: "ack" })),
      h("div", { class: "newsbar" + (fresh ? " run" : " run") }, h("i", {})),
    ),
  );
  armNewsAuto(n.id);
}
/** 全画面・確認画面・建国の画面が開いている間は進行を止め、閉じたら自動で再開する（速度の設定は変えない） */
const overlayOpen = () => {
  const on = (id) => {
    const e = document.getElementById(id);
    return !!e && !e.hidden;
  };
  return !!document.querySelector("#fs.on, #dg.on, .wiz, .fullmodal") || on("decmodal") || on("newsmodal");
};
function tick() {
  const w = S.w;
  if (!w || w.viewPast != null || !isRunning(w.civ) || overlayOpen()) return;
  if (S.job && !S.job.done) return; // 前回の区切り実行がまだ続いている
  if (performance.now() - (S.inputAt ?? -1e9) < INPUT_QUIET_MS) return; // 入力（クリック・キー・スクロール）の直後は進めない。操作を優先する
  const T = timeOf(w.civ),
    mps = SPEEDS.find((s) => s.id === T.speed)?.mps ?? 0;
  if (S.syncPlay) { /* 計測用: 旧方式（月の計算をまとめて同期で行う） */ const r = run({ type: "clock.run", months: Math.max(1, Math.round(mps / 4)) }); if (!r.ok && r.code !== "news_hold" && r.code !== "decision_hold") run({ type: "clock.setSpeed", speed: 0 }); if (r.ok) afterRun(); live(); return; }
  const job = startClockJob(w, Math.max(1, Math.round(mps / 4))); // v7.5.0: 区切り実行。処理（ハンドラ）ごとに画面へ処理を返しながら進める（1 回の再生で画面が数十〜数百 ms 止まらない）
  S.job = job;
  pumpJob(w, job);
}
/** 区切り実行を、約 6 ms ごとに画面へ処理を返しながら進める。途中で命令・保存・入力があれば、その前に最後まで進められる（job.done になる） */
function pumpJob(w, job) {
  const go = () => {
    if (S.w !== w) return; // 世界が入れ替わった（読み込み・新規）
    if (!job.done) job.step(JOB_BUDGET_MS);
    if (!job.done) { setTimeout(go, 0); return; }
    if (S.job === job) S.job = null;
    const r = job.result ?? { ok: false, error: "不明" };
    S.notice = r.ok ? "" : (r.error ?? "失敗");
    if (!r.ok && r.code !== "news_hold" && r.code !== "decision_hold") run({ type: "clock.setSpeed", speed: 0 });
    if (r.ok) afterRun();
    live();
  };
  go();
}
const JOB_BUDGET_MS = 6, INPUT_QUIET_MS = 150;
/** 入力があったら、進行中の月を最後まで終える（クリック処理が月の途中の世界を読まないため）。入力の直後は新しい再生を始めない */
if (typeof document !== "undefined") for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) document.addEventListener(ev, () => { S.inputAt = performance.now(); const j = S.w?._job; if (j && !j.done) j.drain(); }, { capture: true, passive: true });
/** 進行のあと: 履歴の外部保存を進め、12 か月ごとに診断のサンプルを残す */
/** v7.6: 右下の通知は、自国・同盟国・世界全体に大きく関わる出来事だけ。世界大戦や滅亡などは「世界」、担当国がなければ世界のことだけ。時間は止めない。1 回に最大 2 件 */
function eventToasts() {
  const c = S.w.civ, ev = c.events, seen = (S.ambSeen ??= new Set());
  if (!S.ambInit) { for (const e of ev) seen.add(e.eventId); S.ambInit = true; return; }
  const circle = circleOf(c, c.wcde?.control?.stateId ?? null), cx = newsContext(c), fresh = [];
  for (let i = ev.length - 1, lim = Math.max(0, ev.length - 80); i >= lim; i--) { const e = ev[i]; if (seen.has(e.eventId)) break; seen.add(e.eventId); const sc = toastWorthy(c, e, circle, cx); if (sc) fresh.push({ e, sc }); }
  fresh.sort((x, y) => ({ own: 0, ally: 1, world: 2 })[x.sc] - ({ own: 0, ally: 1, world: 2 })[y.sc]);
  const HEAD = { own: "自国", ally: "同盟国", world: "世界" };
  for (const { e, sc } of fresh.slice(0, 2)) toast({ sev: "n", head: HEAD[sc], title: e.title.length > 60 ? e.title.slice(0, 60) + "…" : e.title, ms: 6000 });
  if (seen.size > 5000) { S.ambSeen = new Set(ev.map((e) => e.eventId)); }
}
function afterRun() {
  const c = S.w.civ;
  try { const id = c.wcde?.control?.stateId; if (id && c.states[id]) sample(c, c.states[id]); } catch { /* 推移の記録 */ }
  try { eventToasts(); } catch { /* 通知は世界に関わらない */ }
  scheduleFlush();
  if (c.monthIndex - (S.perfAt ?? -1e9) >= 12) {
    S.perfAt = c.monthIndex;
    import("../../core/civ/history-store.js").then((m) => {
      const hs = m.historyStatus(c);
      perf.sample({
        year: c.date.year,
        monthIndex: c.monthIndex,
        events: c.events.length,
        resident: hs.resident,
        external: hs.records,
        cached: hs.cached,
      });
    });
  }
}
/** 再生中の更新: 時計・ニュース・地図だけを毎回更新する。左のパネルは勝手に描き直さない（読んでいる最中・入力中・スクロール中の内容が変わらないように）。
 *  世界が進んでパネルの内容が古くなったときは、パネルの右上に「最新の状態に更新」を出し、押したときだけ描き直す */
/** 変更のあった部分だけ更新する（Dirty Rendering）。時間だけが進んだときは時計だけ。新しい出来事があればニュース。戦争中・年の区切りは地図も */
const dirtySig = (c) =>
  `${c.events.length}|${c.archive?.evBase ?? 0}|${c.activeWarIds.length}|${newsOf(c).queue.length}`;
/** 左パネルを、ユーザーの操作を妨げないときだけ自動で作り直す（入力中・全面画面・1 秒以内は待つ） */
function quietRefresh() {
  if (S.w.civ.monthIndex === S.paintedMonth) return;
  const a = document.activeElement, busy = a && $("#lp")?.contains(a) && ["INPUT", "SELECT", "TEXTAREA"].includes(a.tagName);
  if (busy || S.full || S.screen || $("#fs")?.classList.contains("on") || performance.now() - (S.quietAt ?? 0) < 1000) return;
  S.quietAt = performance.now(); S.paintedMonth = S.w.civ.monthIndex;
  const keep = $("#lp").scrollTop; try { $("#lpin").replaceChildren(PANEL[modeOf()][S.hub]()); } catch { return; } $("#lp").scrollTop = keep;
}
function live() {
  if (!$("#v7")) return;
  const c = S.w.civ,
    sig = dirtySig(c),
    fresh = sig !== S.dirty;
  S.dirty = sig;
  S.dirtyNews = fresh;
  renderRight();
  if (fresh) renderNews();
  renderDecision();
  if (fresh || c.activeWarIds.length > 0 || c.monthIndex % 12 === 0 || S.mapForce) {
    S.mapForce = false;
    S.map.corps = corpsMarkers();
    S.map.draw();
  }
  quietRefresh(); // v7.3.0: 更新ボタンは廃止。月が進んだら、触っていないときに自動で更新する
}
/** ショートカット（入力欄・選択欄にいるときは効かせない）。一覧は歯車メニューの「ショートカット」 */
function keys(e) {
  if (!$("#v7") || !S.w || e.ctrlKey && !["k", "s", "d"].includes(e.key.toLowerCase()) || e.altKey || e.metaKey) return;
  const t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
  if (e.key === "Escape") {
    if (!$("#dg").classList.contains("on") && $("#fs").classList.contains("on")) return closeAny();
    if ($("#dg").classList.contains("on")) return closeDialog();
    $("#gearmenu").classList.remove("on");
    for (const id of ["#lay", "#srch", "#cc"]) $(id).classList.remove("on");
    S.cardId = null;
    return;
  }
  if (e.ctrlKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    $("#bs").click();
    return;
  }
  if (e.ctrlKey && e.key.toLowerCase() === "s") { // v7.3.0: 保存ファイルを書き出す（設定の画面を開いて押す）
    e.preventDefault(); openGear("settings"); setTimeout(() => document.querySelector("#save")?.click(), 80); return;
  }
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "d") { e.preventDefault(); S.dev = !S.dev; S.hooks.panel?.(); return; } // 開発者向けの診断（設定の画面の最下部）
  if (typing || overlayOpen()) return;
  if (e.key === " ") {
    e.preventDefault();
    const T = timeOf(S.w.civ);
    if (T.speed) S.lastSpeed = T.speed;
    run({ type: "clock.setSpeed", speed: T.speed ? 0 : S.lastSpeed || 1 });
    renderTop();
  } else if (/^[1-4]$/.test(e.key)) {
    run({ type: "clock.setSpeed", speed: Number(e.key) });
    renderTop();
  } else if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") {
    const T = timeOf(S.w.civ), d = e.key === "+" || e.key === "=" ? 1 : -1, v = Math.min(4, Math.max(1, (T.speed || S.lastSpeed || 1) + d));
    run({ type: "clock.setSpeed", speed: v }); renderTop();
  } else if (e.key === "[" || e.key === "]") togglePanel();
  else if (e.key === "?" || e.key === "/") openGear("shortcut");
  else if (e.key === "!") { S.hub = "status"; S.hooks.render(); }
    else if (e.key === "g" || e.key === "G") { const id = S.w.civ.wcde?.control?.stateId ?? S.sel; if (id) S.map.fitState(id); }
  else if (e.key.toLowerCase() === "l") $("#bl").click();
  else if (e.key.toLowerCase() === "g") { const st = S.w.civ.states[S.w.civ.wcde.control?.stateId], cg = st && S.w.civ.groups[st.capitalGroupId]; if (cg) S.hooks.focusCell(cg.cell); }
  else if ("qwerty".includes(e.key.toLowerCase()) && e.key.length === 1) $("#rail").querySelectorAll(".v-rb")[("qwerty").indexOf(e.key.toLowerCase())]?.click();
}
export function boot() {
  if (!document.getElementById("v6-root")) return;
  initNotify();
  document.addEventListener("keydown", keys);
  setup();
  runSplash();
}
if (typeof window !== "undefined") {
  window.__v6 = { S, run, act, render: () => S.hooks.render?.(), start };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
}
