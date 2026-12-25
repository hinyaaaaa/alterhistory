// v6 UI: 地理・国家（一覧と 5 タブの詳細）。すべて Query で読み、Command で変える。
import { openOrgChart } from "../v7/orgchart.js";
import { orgFromIds } from "../../core/wcde/org.js";
import { eraOf } from "../../core/wcde/era.js"; // v7.12: 組織図の要素の解禁
import "../../core/wcde/polity30.js";
import { h, lb, btn, n0, r2, vlist } from "./common.js";
import { S, act, creator, stateName, aliveStates, controlled } from "./store.js";
import "./map.js";
import "./trees.js";
import { available, ADOPT_COVER } from "../../core/civ/tech.js";
import "../../core/wcde/calendar.js";
import "../../core/civ/actions.js";
import "../../core/civ/techfx.js";
import "../../core/wcde/domains/military.js";
import "../../core/wcde/domains/politics.js";
import "../../core/wcde/domains/doctrine.js";
import { FIELDS, effective, nominalOf } from "../../core/wcde/domains/effective.js";
import { interventionsOf } from "../../core/wcde/intervention.js";
import "../../core/wcde/warlab.js";
import "../../core/wcde/negotiation.js";
import "../../core/civ/diplomacy.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import { UPRISING_KINDS } from "../../core/wcde/uprising.js";
import { openWizard } from "./wizard.js";
import { notify } from "./notify.js";
import { doctrineBoard } from "./doctrine.js";
import { officeSummary } from "./policy.js";
import { regimeOf, REGIMES, officeJa, defaultOffices } from "../../core/wcde/regimes.js";
import "../../core/civ/archive.js";
import { tInfoV, nationHero } from "./nation.js";
import "./warconfirm.js";
/** 介入の数値表示: 3 以下の小数は %、大きな数は桁区切りと万・億。生の小数は出さない */
const fmtIv = (v) => { if (v == null || !Number.isFinite(v)) return "なし"; const a = Math.abs(v); if (a >= 1e12) return "上限なし"; if (a >= 1e8) return (v / 1e8).toFixed(1).replace(/\.0$/, "") + "億"; if (a >= 1e4) return Math.round(v / 1e4).toLocaleString("ja-JP") + "万"; if (a >= 100) return Math.round(v).toLocaleString("ja-JP"); return a <= 3 && !Number.isInteger(v) ? Math.round(v * 100) + "%" : String(Math.round(v * 100) / 100); };
const DOMAIN_JA = {
  economy: "経済",
  military: "軍事",
  politics: "政治",
  states: "国家",
  population: "人口",
  war_diplomacy: "外交",
};
const civ = () => S.w.civ,
  date = (mi) => formatWorldDate(S.w, mi);
export const link = (id) =>
  civ().states[id]
    ? h(
        "a",
        {
          class: "lk",
          href: "#",
          onclick: (e) => {
            e.preventDefault();
            S.hooks.select(id);
          },
        },
        stateName(id),
      )
    : String(id);
const note = (t) => h("p", { class: "n" }, t),
  why = (t) => h("p", { class: "n err", id: "why" }, t);

/* ---------- 地理: レイヤー（Azgaar 方式。各層を独立に ON/OFF。上の層ほど手前。プリセットで一括切替） ---------- */

/* ---------- 一覧の共通部品（v6.4.0）: プレイヤー（担当）を最上位、存続中と滅亡を区別。カーソルを置くと地図で赤線強調 ---------- */
/** 一覧の 1 行。hl: 地図で強調する対象 { type, id } */
export function listRow(hl, kids, onclick, cls = "") {
  return h(
    "div",
    {
      class: "lrow " + cls,
      onmouseenter: () => {
        if (S.map && hl) {
          S.map.hl = hl;
          S.map.draw();
        }
      },
      onmouseleave: () => {
        if (S.map) {
          S.map.hl = null;
          S.map.draw();
        }
      },
      onclick,
    },
    ...kids,
  );
}
/** セクション見出しつきの仮想一覧。sections: [{ title, rows: [...] , collapsed? }] */
export function sectioned(sections, rowH, renderRow) {
  const rows = [];
  for (const sec of sections) {
    if (!sec.rows.length) continue;
    const closed = !!(sec.fold && S.fold?.[sec.fold]);
    // v7.9: 畳める見出しは押して開閉できる（以前は畳んだまま開く手段がなく、終結した戦争の一覧に辿り着けなかった）
    rows.push({ hdr: `${sec.fold ? (closed ? "▸ " : "▾ ") : ""}${sec.title}（${sec.rows.length}）`, fold: sec.fold });
    if (!closed) for (const r of sec.rows) rows.push(r);
  }
  return vlist(rows, rowH, (r) => (r.hdr ? h("div", { class: "grp", style: r.fold ? "cursor:pointer" : "cursor:default", ...(r.fold ? { role: "button", tabindex: "0", onclick: () => { (S.fold ??= {})[r.fold] = !S.fold[r.fold]; S.hooks.panel(); }, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (S.fold ??= {})[r.fold] = !S.fold[r.fold]; S.hooks.panel(); } } } : {}) }, r.hdr) : renderRow(r)));
}
export const clearHl = () => {
  if (S.map) {
    S.map.hl = null;
  }
};

/* ---------- 国家: 一覧（担当国が最上位・存続中／滅亡）と詳細（一覧は詳細の下には出さない） ---------- */
export function stateDetail(st) {
  // v7.3.0: 6 つのタブをやめた。サイドバー（地図を見たまま短く操作）と全画面（広さが要る作業）を使い分ける。
  //   この全画面は「国の情報」だけ。内政・軍・外交は左パネルの入口へ、技術ツリーとドクトリンはそれぞれの全画面へ飛ぶ。
  const c = civ(), mine = controlled() === st.id, hub = (k) => () => { S.screen = null; S.hub = k; S.hooks.render(); };
  const go = (ja, fn, id) => h("button", { class: "b", id, onclick: fn }, ja);
  return h(
    "div",
    { class: "rs" },
    nationHero(c.states[st.id], mine),
    mine ? null : h("div", { class: "nav-go" }, go("技術ツリー", () => S.hooks.openTech?.(st.id), "go-tech"), go("軍事ドクトリン", () => S.hooks.openDoctrine?.(st.id), "go-doctrine")),
    S.notice ? why(S.notice) : null,
    tInfoV(st, mine),
  );
}
/** v7.7.1: 役職の唯一の画面。組織図の全画面で、任命・解任・役職の構成・矢印・状態をまとめて扱う */
export function openStateOrg(st, mine) {
  const rg = regimeOf(st), offs = st.offices ?? [], can = st.alive && (mine || !controlled());
  const org0 = st.org && st.orgRegime === rg ? st.org : orgFromIds(rg, offs.length ? offs.map((o) => o.id) : defaultOffices(rg));
  openOrgChart({ regime: rg, org: org0, title: `${st.name}の組織図`, live: { stateId: st.id }, era: (() => { try { return eraOf(st); } catch { return 2; } })(), onSave: can ? (o) => { S.notice = null; if (mine) act({ type: "state.setOrg", org: o }); else creator({ type: "state.setOrg", stateId: st.id, org: o }); S.hooks.panel(); } : () => {} });
}
/* ---------- 官制・役職（v6.4.0）: 担当国（と創造主）は、いつでも組み替えられる ---------- */
export function officesBox(st, mine, opts = {}) {
  const rg = regimeOf(st),
    R = REGIMES[rg],
    offs = st.offices ?? [],
    can = st.alive && (mine || !controlled()),
    box = h("div", {}, opts.bare ? null : lb("官制・役職"), note(`${R.ja}・元首は${officeJa(R.ruler)}`), st.alive ? h("button", { class: "v-btn s", id: "open-posts", onclick: () => openStateOrg(st, mine) }, "組織図を開く（任命・構成）") : null); // v7.5.0: 任命の全画面（post-screens.js）への入口
  // v7.20.3: 役職の一覧は出さない（任命と名称は組織図で扱う）
  {
    const sm = officeSummary(st);
    if (sm) box.append(sm);
  }
  return box;
}
/* ---------- 反乱・革命（v6.4.0）: 型を選び、中心地を地図で選ぶ。規模は WCDE が決める ---------- */
export function uprisingBox(st) {
  return h(
    "div",
    {},
    lb("反乱・革命"),
    h(
      "div",
      { class: "rowb" },
      btn(
        "反乱・革命を起こす",
        () => {
          S.upr = { stateId: st.id, kind: S.upr?.kind ?? Object.keys(UPRISING_KINDS)[0], open: true };
          S.hooks.panel();
        },
        "",
        { id: "upr-open" },
      ),
    ),
  );
}
/** 反乱の作成（全面タブ）: 型を選び、中心地を地図で選び、規模・見通しを見て決行する。規模は WCDE が決める */
export function uprisingFull(st) {
  const U = S.upr,
    box = h("div", { class: "uprfull" }),
    sel = h(
      "select",
      {
        id: "upr-kind",
        onchange: (e) => {
          U.kind = e.target.value;
          U.plan = null;
          S.hooks.panel();
        },
      },
      ...Object.entries(UPRISING_KINDS).map(([k, K]) => h("option", { value: k, selected: U.kind === k }, K.ja)),
    );
  box.append(
    h(
      "div",
      { class: "kcards" },
      ...Object.entries(UPRISING_KINDS).map(([k, K]) =>
        h(
          "div",
          {
            class: "kcard" + (U.kind === k ? " on" : ""),
            onclick: () => {
              U.kind = k;
              U.plan = null;
              S.hooks.panel();
            },
          },
          h("b", {}, K.ja),
          h("small", {}, K.blurb),
        ),
      ),
    ),
    h(
      "div",
      { class: "rowb" },
      sel,
      btn(
        "中心地を地図から選ぶ",
        () => {
          U.kind = sel.value;
          U.picking = true;
          U.open = false;
          S.map.pins = null;
          notify("ok", "地図で、反乱の中心地をクリックしてください（首都以外）");
          S.hooks.panel();
        },
        "p",
        { id: "upr-pick" },
      ),
    ),
  );
  if (U.plan) {
    const p = U.plan,
      K = UPRISING_KINDS[p.kind],
      opt = K.state === "optional",
      st$ = K.state === "required" || (opt && U.asState);
    box.append(
      h(
        "div",
        { class: "card", id: "upr-plan" },
        h("b", {}, K.ja),
        h(
          "div",
          { class: "pcols" },
          h(
            "div",
            {},
            h("small", {}, "規模"),
            h("b", {}, p.scaleLabel),
            h("small", {}, `反乱側 ${n0(p.rebelPop)}（国の ${Math.round(p.share * 100)}%）`),
          ),
          h("div", {}, h("small", {}, "見通し"), h("b", {}, p.oddsLabel)),
        ),
        opt
          ? h(
              "label",
              { class: "n" },
              h("input", {
                type: "checkbox",
                id: "upr-state",
                checked: !!U.asState,
                onchange: (e) => {
                  U.asState = e.target.checked;
                  S.hooks.panel();
                },
              }),
              " 独立した国をつくる",
            )
          : null,
        h(
          "div",
          { class: "rowb" },
          btn(
            st$ ? "国名・政体を決めて決行する" : "新しい体制を決めて決行する",
            () =>
              openWizard({
                mode: st$ ? "rebel" : "reform",
                rebel: st$ ? { stateId: st.id, kind: p.kind, cell: p.center.cell, plan: p } : null,
                reform: st$ ? null : { stateId: st.id, kind: p.kind, cell: p.center.cell },
                onDone: (r) => {
                  S.upr = null;
                  if (S.map) S.map.pins = null;
                  notify(
                    "ok",
                    r.outcome === "new_state"
                      ? "新しい国が独立を宣言し、戦争になりました"
                      : r.outcome === "success"
                        ? "革命が成功し、新しい体制になりました"
                        : "反乱は鎮圧されました",
                  );
                  S.hooks.render();
                },
              }),
            "p",
            { id: "upr-go" },
          ),
        ),
      ),
    );
  }
  return box;
}
/** 創造主の介入（計算値への一時的な補正）。入力だけで画面が変わる偽装はしない: すべて有効値として下流に効く */
export function creatorBox(st) {
  const c = civ(),
    field = h(
      "select",
      { id: "iv-field" },
      ...Object.entries(FIELDS).map(([k, f]) =>
        h(
          "option",
          { value: k },
          `${DOMAIN_JA[f.domain ?? { industry: "economy", perCapita: "economy", tradeIncome: "economy", foodBalance: "economy", taxRevenue: "economy", equipLevel: "military", readiness: "military", legitimacy: "politics", fatigue: "politics" }[k]] ?? ""}・${f.ja}`,
        ),
      ),
    ),
    other = h(
      "select",
      { id: "iv-other", style: "display:none" },
      ...aliveStates()
        .filter((x) => x.id !== st.id)
        .sort((a, b) => b.pop - a.pop)
        .slice(0, 60)
        .map((x) => h("option", { value: x.id }, x.name)),
    ),
    val = h("input", { id: "iv-val", type: "number", step: "any", "aria-label": "補正する値", style: "width:100%" }),
    half = h("input", { id: "iv-half", type: "number", "aria-label": "補正が半分に薄れるまでの月数", style: "width:100%" }),
    rsn = h("input", { id: "iv-why", placeholder: "理由の注釈", "aria-label": "介入の理由の注釈" }),
    info = h("p", { class: "n", id: "iv-info" });
  const upd = () => {
    const k = field.value,
      pair = !!FIELDS[k].pair;
    other.style.display = pair ? "" : "none";
    const o = pair ? other.value : null,
      nm = nominalOf(c, st, k, o);
    info.textContent =
      nm == null
        ? "まだ算出されていません"
        : `現在 ${fmtIv(effective(c, st, k, o))}${fmtIv(nm) !== fmtIv(effective(c, st, k, o)) ? `（通常 ${fmtIv(nm)}）` : ""}。${Number.isFinite(FIELDS[k].max) ? `範囲は ${fmtIv(FIELDS[k].min)}〜${fmtIv(FIELDS[k].max)}。` : ""}補正は ${FIELDS[k].half} か月で半分になります。`;
  };
  field.addEventListener("change", upd);
  other.addEventListener("change", upd);
  setTimeout(upd, 0);
  const mineIv = interventionsOf(c)
    .filter((r) => r.targetId === st.id)
    .slice(-6)
    .reverse();
  return h(
    "div",
    {},
    lb("創造主の介入"),
    h("div", { class: "rowb" }, field, other),
    h("div", { class: "rowb ivf" }, h("label", {}, h("small", {}, "補正する値"), val), h("label", {}, h("small", {}, "半分に薄れるまで（月）"), half)),
    rsn,
    h(
      "div",
      { class: "rowb" },
      btn(
        "介入する",
        () =>
          creator({
            type: "creator.intervene",
            stateId: st.id,
            field: field.value,
            otherId: FIELDS[field.value].pair ? other.value : null,
            value: Number(val.value),
            halfLifeMonths: half.value ? Number(half.value) : null,
            reason: rsn.value,
          }),
        "p",
        { id: "iv-go" },
      ),
    ),
    info,
    ...mineIv.map((r) =>
      h(
        "div",
        { class: "row" },
        h(
          "span",
          { class: "g" },
          `${FIELDS[r.field]?.ja ?? r.field}${r.otherId ? "（→" + stateName(r.otherId) + "）" : ""} → ${r2(r.target)}`,
          h("br"),
          h(
            "small",
            {},
            `${{ active: "有効（残り " + r2(r.residual) + "）", converged: "収束", superseded: "置き換え", cancelled: "取り消し", target_gone: "対象消滅" }[r.status]}・${date(r.startMonth)}${r.reason ? "・" + r.reason : ""}`,
          ),
        ),
        r.status === "active" ? btn("取り消す", () => creator({ type: "creator.cancelIntervention", id: r.id })) : null,
      ),
    ),
  );
}

// ---- 技術タブ（v6.1.0 M3）。状態は 5 つ: 制度化（国が採用）／採用できる（国内の 3 割以上が知っている）／保有（一部の集団だけが知る）／失われた／未発見
export function techStatus(st) {
  const c = civ(),
    groups = Object.values(c.groups).filter((g) => g.stateId === st.id),
    total = groups.reduce((a, g) => a + g.pop, 0) || 1,
    have = {},
    lostHere = new Set();
  for (const g of groups) {
    for (const k in g.tech?.known ?? {}) have[k] = (have[k] ?? 0) + g.pop;
    for (const k in g.tech?.lost ?? {}) lostHere.add(k);
  }
  const cov = (k) => (have[k] ?? 0) / total,
    f = (t) =>
      st.techAdopted?.[t.key] != null
        ? "adopted"
        : cov(t.key) >= ADOPT_COVER
          ? "available"
          : cov(t.key) > 0
            ? "known"
            : lostHere.has(t.key)
              ? "lost"
              : "locked";
  f.cov = cov;
  return f;
}
export const CAP_JA = {
  "polity:chiefdom": "首長制へ",
  "polity:kingdom": "王国へ",
  "polity:republic": "共和政へ",
  "polity:empire": "帝国へ",
  "action:found_city": "都市を建設できる",
  "action:build_fortification": "要塞を整備できる",
  "action:covert_op": "秘密工作",
  "action:impose_sanctions": "経済制裁",
  "action:nuclear_program": "核計画",
  "treaty:nonaggression": "不可侵条約",
  "treaty:alliance": "同盟",
  "treaty:trade": "交易条約",
  "unit:ranged": "弓・投射兵",
  "unit:cavalry": "騎兵",
  "unit:navy": "水軍",
  "unit:garrison": "守備兵",
  "unit:firearms": "銃兵",
  "unit:armor": "機甲",
  "unit:air": "航空",
  "econ:coinage": "貨幣経済",
  "econ:credit": "信用・金融",
  "subsist:agriculture": "農耕",
  "subsist:pastoral": "牧畜",
  "subsist:fishing": "漁撈",
  "move:sea": "海を渡る",
  "move:ocean": "外洋航海",
  "trade:land_long": "陸の遠距離交易",
  "trade:sea_long": "海の遠距離交易",
  "trade:rail": "鉄道輸送",
  "admin:records": "記録",
  "admin:officials": "官職",
  "admin:courier": "公の通信網",
  "admin:land_survey": "土地の測量",
  "war:far": "遠征の補給",
  "war:naval": "海戦",
  "pop:cold": "寒冷地に住める",
  "pop:steppe": "草原で生きる",
  "storage:pottery": "貯蔵",
  "policy:tax_high": "高い税率",
  "policy:parliament": "議会制",
};
export const FX_JA = {
  cap: "収容力",
  tax: "税収",
  trade: "交易",
  ind: "産業力",
  off: "攻撃",
  def: "防御",
  health: "衛生",
  learn: "学習・伝播",
};
export function tDoctrine(st, mine) {
  return doctrineBoard(st, mine);
}
