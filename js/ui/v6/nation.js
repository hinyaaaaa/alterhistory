import { ppl } from "./common.js";
// v6.17.0: 国家ページ。上部は「旗・国名・政体・担当」とタブだけ。6 つのサブタブ＝情報／内政／軍事／外交／技術ツリー／軍事ドクトリン。
//   情報: 旗・国名・成立年・政体・指導者・主要指標・文化／宗教／言語の構成・支持勢力。国名・政体・指導者・国旗はいつでも変えられ、代償が出る（identity.js）。
import { regimePreview } from "../../core/wcde/org.js";
import { nationData } from "../v7/nation-data.js";
import { guardButton } from "../v7/fall.js";
import { axesRow } from "../v7/axes-row.js";
import { pager } from "../v7/pager.js";
import { situationPanel } from "../v7/situation.js";
import { personLink } from "../v7/person-view.js";
import { h, lb, btn, pct, n0, face, hemi, FACTION_JA, FACTION_COL } from "./common.js";
import { S, run, act, creator, controlled } from "./store.js";
import { flag, icon, metric } from "./visual.js";
import { flagEl } from "./flagview.js";
import "./warconfirm.js";
import { dieBtn } from "./wizard.js";
import { REGIMES, regimeJa, regimeOf } from "../../core/wcde/regimes.js";
import { effective } from "../../core/wcde/domains/effective.js";
import { totalPower } from "../../core/wcde/power.js";
import "../../core/wcde/domains/military.js";
import "../../core/wcde/orbat.js";
import "../../core/civ/techfx.js";
import "../../core/civ/diplomacy.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import { composeStateName } from "../../core/wcde/domains/naming.js";
import { changeCost, leaderCandidates, playerRegimeOptions } from "../../core/wcde/identity.js";
import { shockLeft } from "../../core/wcde/shocks.js";
import { situationOf, METRIC_JA } from "../../core/wcde/transition.js";
import { LEADER_TRAITS } from "../../core/wcde/founding.js";
import {
  FLAG_FIELDS,
  FLAG_CHARGES,
  FLAG_COLORS,
  randomFlag,
  flagOfState,
  normalizeFlag,
  flagRuleOk,
  FLAG_BIAS_COUNT,
} from "../../core/names/flag.js";
import "./diplo.js";
import "../../core/wcde/regimes.js";

const civ = () => S.w.civ;
const can$ = (st, mine) => st.alive && (mine || !controlled());
const doit = (mine, c) => (mine ? act(c) : creator(c));
const yearOf = (mi) => formatWorldDate(S.w, mi).split("年")[0] + "年";
const hashCol = (s, l = 58) => {
  let k = 7;
  for (const ch of String(s)) k = (k * 31 + ch.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(k) % 360} 45% ${l}%)`;
};

/** 頭: 旗・国名・政体・担当ボタン。数値は情報タブへ */
export function nationHero(st, mine) {
  return h(
    "div",
    { class: "hero slim" },
    h(
      "div",
      { class: "hrow" },
      flag(st.id, 48),
      h(
        "div",
        { class: "hname" },
        h("h3", {}, st.name),
        h("div", { class: "sub" }, `${regimeJa(st)}${st.alive ? "" : "・滅亡"}`),
      ),
      mine
        ? btn(
            "担当を解除",
            () => {
              run({ type: "control.release" });
              S.hooks.render();
            },
            "p",
            { id: "release" },
          )
        : btn(
            "この国を担当する",
            () => {
              run({ type: "control.take", stateId: st.id });
              S.hooks.render();
            },
            "p",
            { id: "take", disabled: !st.alive },
          ),
    ),
  );
}

/* ---------- 情報 ---------- */
const pips = (n, max = 4, col = "#d0605a") =>
  h(
    "span",
    { class: "pips" },
    ...Array.from({ length: max }, (_, i) =>
      h("i", { class: i < n ? "on" : "", style: i < n ? `background:${col}` : "" }),
    ),
  );
/** 代償の見積りを、数字と点で見せる */
export // v7.3.0: 変更の代償は、「何が・どれだけ・いつまで」を文で示す（アイコンと数字だけにしない）
const costChips = (cost) =>
  h(
    "div",
    { class: "costs costs2" },
    h("b", { class: "cs-h" }, "この変更の代償"),
    cost.legit ? h("div", { class: "cs-r" }, icon("crown", 16, "#a58bd0"), h("span", {}, "正統性"), h("b", {}, `−${Math.max(1, Math.round(cost.legit * 100))}%`), h("small", {}, `${cost.years} 年かけて元に戻る`)) : null,
    cost.stab ? h("div", { class: "cs-r" }, icon("shield", 16, "#d0605a"), h("span", {}, "安定度"), h("b", {}, `−${Math.max(1, Math.round(cost.stab * 100))}%`), h("small", {}, "しばらく国が揺れる")) : null,
    cost.fac ? h("div", { class: "cs-r" }, icon("pop", 16, "#d8b45a"), h("span", {}, "有力者の支持"), h("b", {}, `−${Math.max(1, Math.round(cost.fac * 100))}%`), h("small", {}, "貴族・聖職者に響きやすい")) : null,
    cost.count ? h("div", { class: "cs-r rep" }, h("small", {}, `直近 60 年で ${cost.count} 回目の変更。重ねるほど代償が重くなる`)) : null,
  );
const edBtn = (st, kind, can, label) =>
  can
    ? h(
        "button",
        {
          class: "ed",
          title: label,
          "data-edit": kind,
          onclick: () => {
            S.edit = { id: st.id, kind, salt: 0 };
            S.hooks.panel();
          },
        },
        "変更",
      )
    : null;
function compOf(st) {
  const c = civ(),
    out = { culture: {}, religion: {}, language: {} };
  let tot = 0;
  for (const id in c.groups) {
    const g = c.groups[id];
    if (g.stateId !== st.id) continue;
    for (const co of g.cohorts ?? []) {
      const n = g.pop * co.share;
      tot += n;
      out.culture[co.cultureId] = (out.culture[co.cultureId] ?? 0) + n;
      const r = co.religionId ?? "none";
      out.religion[r] = (out.religion[r] ?? 0) + n;
      out.language[co.languageId] = (out.language[co.languageId] ?? 0) + n;
    }
  }
  return { out, tot: tot || 1 };
}
/** 構成: 積み上げ棒 1 本と凡例 */
function compBlock(ic, ja, map, tot, nameOf) {
  const rows = Object.entries(map).map(([id, n]) => ({ id, f: n / tot })).sort((a, b) => b.f - a.f),
    top = rows.slice(0, 5), other = rows.slice(5).reduce((a, x) => a + x.f, 0);
  return h("div", { class: "comp", "data-comp": ja },
    h("div", { class: "comph" }, icon(ic, 18), h("b", {}, ja)),
    h("div", { class: "v-stack" }, ...rows.map((x) => h("i", { style: `flex:${x.f};background:${hashCol(x.id)}`, title: `${nameOf(x.id)} ${(x.f * 100).toFixed(1)}%` }))),
    h("div", { class: "v-legend" }, ...top.map((x) => h("span", {}, h("i", { class: "v-dt", style: `--c:${hashCol(x.id)}` }), `${nameOf(x.id)} ${Math.round(x.f * 100)}%`)), other > 0.005 ? h("span", {}, `その他 ${Math.round(other * 100)}%`) : null));
}
const mood = (s, col, r) => {
  const mouth =
    s > 0.6
      ? `M${-r * 0.4} ${r * 0.25}Q0 ${r * 0.6} ${r * 0.4} ${r * 0.25}`
      : s < 0.35
        ? `M${-r * 0.4} ${r * 0.5}Q0 ${r * 0.1} ${r * 0.4} ${r * 0.5}`
        : `M${-r * 0.35} ${r * 0.38}H${r * 0.35}`;
  return `<circle r="${r}" fill="${col}" fill-opacity=".92" stroke="#0d1214" stroke-width="1.5"/><circle cx="${-r * 0.33}" cy="${-r * 0.22}" r="${r * 0.1}" fill="#14181d"/><circle cx="${r * 0.33}" cy="${-r * 0.22}" r="${r * 0.1}" fill="#14181d"/><path d="${mouth}" stroke="#14181d" stroke-width="${Math.max(1.2, r * 0.1)}" fill="none" stroke-linecap="round"/>`;
};
/** 円卓（君主制）: 中央が玉座、距離が忠誠、大きさが影響力、顔が機嫌 */
function roundtable(rows) {
  const n = rows.length || 1,
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 260 260");
  svg.setAttribute("class", "rtable");
  let g = `<circle cx="130" cy="130" r="112" fill="#141a20" stroke="#2c343d"/><circle cx="130" cy="130" r="70" fill="none" stroke="#2c343d" stroke-dasharray="3 5"/><circle cx="130" cy="130" r="30" fill="#2a2418" stroke="#d8b45a" stroke-width="2"/><g transform="translate(118 118) scale(1)" fill="none" stroke="#d8b45a" stroke-width="1.6" stroke-linejoin="round"><path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" transform="scale(.9)"/></g>`;
  rows.forEach(([k, v], i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2,
      d = 52 + (1 - v.support) * 52,
      r = 11 + Math.min(1, v.influence * 2.2) * 11,
      x = 130 + Math.cos(a) * d,
      y = 130 + Math.sin(a) * d;
    g += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><title>${FACTION_JA[k] ?? k}　影響 ${Math.round(v.influence * 100)}%　支持 ${Math.round(v.support * 100)}%</title>${mood(v.support, FACTION_COL[k] ?? "#6fa8c9", r)}<text y="${r + 11}" text-anchor="middle" font-size="11" fill="#c9cfd6">${FACTION_JA[k] ?? k}</text></g>`;
  });
  svg.innerHTML = g;
  return svg;
}
function factionsView(st) {
  const P = st.politics;
  if (!P) return null;
  const rows = Object.entries(P.factions ?? {}),
    her = REGIMES[regimeOf(st)].heredity;
  const legend = h(
    "div",
    { class: "facs" },
    ...rows.map(([k, v]) =>
      h(
        "div",
        { class: "fac", title: `影響 ${pct(v.influence)}・支持 ${pct(v.support)}` },
        h("i", { style: `background:${FACTION_COL[k] ?? "#6fa8c9"}` }),
        h("span", {}, FACTION_JA[k] ?? k),
        h(
          "span",
          { class: "barv" },
          h("i", {
            style: `width:${v.support * 100}%;background:${v.support < 0.35 ? "#d0605a" : (FACTION_COL[k] ?? "#6fa8c9")}`,
          }),
        ),
        h("b", {}, pct(v.support)),
      ),
    ),
  );
  const wrap = h("div", { class: "facview", id: "factions" }, lb("支持層"));
  void roundtable; void hemi; void her; // v7.3.0: 円卓の図と棒の二重表示をやめ、勢力ごとの棒 1 本にした
  wrap.append(legend);
  return wrap;
}
export function tInfoV(st, mine) {
  const c = civ(),
    L = st.leader,
    P = st.politics,
    can = can$(st, mine),
    leg = P ? effective(c, st, "legitimacy") : 0,
    out = h("div", { class: "info" });
  if (S.edit?.id === st.id) openEditor(st, mine);
  const sh = shockLeft(st, c.monthIndex);
  out.append(
    h(
      "div",
      { class: "idcard" },
      h(
        "div",
        { class: "idflag" },
        can
          ? h(
              "button",
              {
                class: "flagbtn",
                "data-edit": "flag",
                title: "国旗を変える",
                onclick: () => {
                  S.edit = { id: st.id, kind: "flag", spec: normalizeFlag(flagOfState(st)) };
                  S.hooks.panel();
                },
              },
              flag(st.id, 120),
            )
          : flag(st.id, 120),
      ),
      h(
        "div",
        { class: "idtxt" },
        h("div", { class: "idn" }, h("h3", {}, st.name), edBtn(st, "name", can, "国名を変える")),
        h(
          "div",
          { class: "idr" },
          icon("crown", 16),
          h("b", {}, regimeJa(st)),
          edBtn(st, "regime", can, "政体を変える"),
        ),
        h("small", { class: "dim" }, `建国 ${yearOf(st.formedAt)}`),
      ),
      h(
        "div",
        { class: "idleader" },
        face(L?.name ?? "—", st.id, L?.look ?? null),
        h(
          "div",
          {},
          h("small", {}, L?.title ?? "為政者"),
          personLink(h("b", {}, L?.name ?? "—"), st.leaderFigureId),
          edBtn(st, "leader", can, "指導者を替える"),
        ),
      ),
    ),
  );
  if (sh.length)
    out.append(
      h(
        "div",
        { class: "shocks", title: "国名・政体・指導者・国旗の変更の代償" },
        icon("crown", 16, "#a58bd0"),
        ...sh.map((x) =>
          h("span", { class: "chip bad", title: "時間とともに薄れる" }, h("b", {}, { name: "国名の変更", regime: "体制の変更", leader: "指導者の交代", flag: "国旗の変更", capital: "遷都" }[x.kind] ?? "変更"), `　正統性 −${Math.max(1, Math.round(x.legit * 100))}%　あと ${x.left} 年で消える`),
        ),
      ),
    );
  out.append(
    h(
      "div",
      { class: "metrics" },
      metric("pop", "人口", ppl(st.pop)),
      metric("coin", "国庫", n0(st.treasury), { color: "#d8b45a" }),
      metric("gear", "産業力", n0(effective(c, st, "industry"))),
      metric("sword", "軍事力", n0((() => { try { return totalPower(c, st); } catch { return 0; } })()), {
        color: "#d0605a",
        title: `軍事能力 ${(st.milBonus >= 0 ? "+" : "") + pct(st.milBonus ?? 0)}`,
      }),
      metric("shield", "安定度", pct(st.stability), {
        bar: st.stability,
        color: st.stability < 0.35 ? "#d0605a" : "#9fbf8a",
      }),
      metric("crown", "正統性", pct(leg), { bar: leg, color: "#a58bd0" }),
    ),
  );
  if (st.politics) out.append(situationBox(st));
  const { out: cp, tot } = compOf(st);
  const head = [...out.querySelectorAll(":scope > .metrics")];
  const comps = h(
      "div",
      { class: "comps", id: "nv-comp" },
      compBlock("book", "文化", cp.culture, tot, (id) => c.cultures[id]?.name ?? "—"),
      compBlock("temple", "宗教", cp.religion, tot, (id) =>
        id === "none" ? "無宗教" : (c.religions[id]?.name ?? "—"),
      ),
      compBlock("scroll", "言語", cp.language, tot, (id) => c.languages[id]?.name ?? "—"),
    );
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn("nation page", e); return d; } };
  out.append(
    pager([
      ["概要", []],
      ["状況", [...head, st.player ? guardButton(st) : null, safe(() => situationPanel(st), null)]],
      ["政治と社会", [axesRow(st), comps, factionsView(st)]],
      ...safe(() => nationData(st), []),
    ]),
  );
  return out;
}

/** 政情: 不満・改革の機運・軍の台頭と、進行中の政局（前兆・危機）。高いほど政体が揺らぐ */
function situationBox(st) {
  const sit = situationOf(st),
    col = (v, hot) => (v >= hot ? "#d0605a" : v >= hot * 0.75 ? "#d8b45a" : "#9fbf8a"),
    stage = { omen: "前兆", crisis: "山場" };
  return h(
    "div",
    { class: "metrics situation" },
    metric("flag", METRIC_JA.unrest, pct(sit.unrest), { bar: sit.unrest, color: col(sit.unrest, 0.55) }),
    metric("scroll", METRIC_JA.reformMood, pct(sit.reformMood), { bar: sit.reformMood, color: col(sit.reformMood, 0.45) }),
    metric("gun", METRIC_JA.militaryRise, pct(sit.militaryRise), { bar: sit.militaryRise, color: col(sit.militaryRise, 0.5) }),
    sit.arc
      ? h(
          "span",
          { class: "chip bad" },
          `${sit.arc.ja}の${stage[sit.arc.stage] ?? ""}${sit.arc.to ? `（${sit.arc.to}へ）` : ""}`,
        )
      : sit.ruling
        ? h("span", { class: "chip" }, `与党 ${sit.ruling}`)
        : null,
  );
}
/* ---------- 編集（全画面）: 国名・政体・指導者・国旗 ---------- */
function openEditor(st, mine) {
  const E = S.edit,
    ctx = S.w.sim.ctx,
    mi = civ().monthIndex,
    titles = { name: "国名を変える", regime: "政体を変える", leader: "指導者を替える", flag: "国旗を変える" };
  const build = () =>
    ({ name: nameEd, regime: regimeEd, leader: leaderEd, flag: flagEd })[E.kind](st, mine, ctx, mi, E);
  S.full = {
    key: "nedit",
    title: `${st.name} ・ ${titles[E.kind]}`,
    build,
    onClose: () => {
      S.edit = null;
    },
  };
}
const redo = () => S.hooks.panel();
function nameEd(st, mine, ctx, mi, E) {
  const cost = changeCost(st, mi, "name"),
    inp = h("input", {
      id: "ed-name",
      class: "bigin",
      value: E.name ?? st.name,
      maxlength: 30,
      oninput: (e) => {
        E.name = e.target.value;
      },
    });
  const roll = () => {
    const g = civ().groups[st.capitalGroupId] ?? Object.values(civ().groups)[0],
      core = REGIMES[regimeOf(st)].core;
    for (let k = 0; k < 14; k++) {
      try {
        const p = ctx.nameGen?.stateParts?.(civ(), g, "city_state", Math.random, core);
        if (p?.base) {
          const nm = composeStateName(p.base, core, "city_state", civ().date.year, p.sfx ?? "");
          if (nm !== st.name && !Object.values(civ().states).some((x) => x.alive && x.name === nm)) {
            E.name = nm;
            inp.value = nm;
            return;
          }
        }
      } catch {
        /* 次の候補 */
      }
    }
  };
  return h(
    "div",
    { class: "edpage" },
    h("div", { class: "dicefield big" }, inp, dieBtn(roll, { id: "ed-dice-name" })),
    costChips(cost),
    h(
      "div",
      { class: "rowb" },
      btn(
        "国名を改める",
        () => {
          const r = doit(mine, { type: "state.rename", stateId: st.id, name: (E.name ?? st.name).trim() });
          if (r.ok) {
            S.edit = null;
            S.full = null;
            S.hooks.render();
          }
        },
        "p",
        { id: "ed-go" },
      ),
    ),
  );
}
function regimeEd(st, mine, ctx, mi, E) {
  const cur = regimeOf(st), opts = (mine ? playerRegimeOptions(ctx, st) : Object.keys(REGIMES).filter((id) => id !== cur).map((id) => ({ id, scale: REGIMES[id].core === REGIMES[cur].core ? 0.15 : 0.6 }))).sort((a, b) => a.scale - b.scale); // v7.5.0: 創造主は、どの政体へも直接移せる
  if (!opts.length) return h("div", { class: "edpage" }, h("small", { class: "dim" }, "いま移れる政体はありません"));
  const sel = opts.find((x) => x.id === E.to) ?? null,
    cost = sel ? changeCost(st, mi, "regime", { scale: sel.scale, crossFamily: sel.scale > 0.3 }) : null;
  return h(
    "div",
    { class: "edpage" },
    h(
      "div",
      { class: "rgrid" },
      ...opts.map((o) =>
        h(
          "button",
          {
            class: "rcard" + (sel?.id === o.id ? " on" : ""),
            "data-regime": o.id,
            onclick: () => {
              E.to = o.id;
              redo();
            },
          },
          h("b", {}, REGIMES[o.id].ja),
          pips(o.scale < 0.2 ? 1 : o.scale < 0.45 ? 2 : o.scale < 0.7 ? 3 : 4),
          h("small", {}, `元首 ${REGIMES[o.id].heredity ? "世襲" : "選出"}`),
          sel?.id === o.id ? (() => { const pv = regimePreview(o.id); return h("div", { class: "wpv", "data-preview": o.id }, h("small", {}, `${pv.tier}・候補 ${pv.candidates} 件`), ...pv.holders.map((t) => h("small", {}, t)), pv.sample.length ? h("small", { class: "dim" }, `主な役職: ${pv.sample.join("・")}`) : null, h("small", { class: "dim" }, "政体が変わると、組織図は一から作り直されます")); })() : null,
        ),
      ),
    ),
    cost ? costChips(cost) : null,
    h(
      "div",
      { class: "rowb" },
      btn(
        "移行を始める",
        () => {
          const r = doit(mine, { type: "state.setRegime", stateId: st.id, regime: sel.id });
          if (r.ok) {
            S.edit = null;
            S.full = null;
            S.hooks.render();
          }
        },
        "p",
        { id: "ed-go", disabled: !sel },
      ),
    ),
  );
}
function leaderEd(st, mine, ctx, mi, E) {
  // v7.3.0: 交代の方法は、何が起きるかを文で示す。強制で退けるとき、継承者は候補に出ない（王朝が代わる）。候補は政体と時代で変わる
  E.mode ??= "abdicate";
  const her = REGIMES[regimeOf(st)].heredity, all = leaderCandidates(ctx, st, null, String(E.salt ?? 0)), cands = E.mode === "depose" ? all.filter((x) => !x.heir) : all,
    cur = E.pick != null ? cands[E.pick] : null, cost = changeCost(st, mi, "leader", { mode: E.mode });
  const MODE = { abdicate: [her ? "退位を促す" : "円満に交代する", her ? "同じ家系の中で、穏やかに代替わりする。反発は小さい" : "任期や信任の中で交代する。反発は小さい"], depose: ["強制的に退ける", her ? "力で退位させる。新しい王朝になり、反発と傷が大きい" : "解任して入れ替える。反発と傷が大きい"] };
  return h(
    "div",
    { class: "edpage" },
    h("div", { class: "modes modes2" }, ...["abdicate", ...(mine ? [] : ["depose"])].map((m) => h("button", { class: "mode" + (E.mode === m ? " on" : ""), "data-mode": m, onclick: () => { E.mode = m; E.pick = null; redo(); } }, h("b", {}, MODE[m][0]), h("small", {}, MODE[m][1])))),
    h("div", { class: "wcands" }, ...cands.map((cd, i) => h("button", { class: "wcand" + (E.pick === i ? " on" : ""), "data-cand": i, onclick: () => { E.pick = i; redo(); } }, face(cd.name, st.id, cd.look), h("b", {}, cd.name), h("small", {}, `${cd.age}歳・${cd.origin}`), h("div", { class: "chips" }, ...cd.traits.map((k) => h("span", { class: "chip" }, LEADER_TRAITS[k] ?? k)))))),
    h("div", { class: "rowb", style: "justify-content:flex-start;margin:6px 0" }, btn("別の候補を探す", () => { E.salt = (E.salt ?? 0) + 1; E.pick = null; redo(); }, "g", { id: "ed-dice-cands" })),
    costChips(cost),
    h("div", { class: "rowb" }, btn("替える", () => { const r = doit(mine, { type: "state.changeLeader", stateId: st.id, mode: E.mode, cand: cur }); if (r.ok) { S.edit = null; S.full = null; S.hooks.render(); } }, "p", { id: "ed-go", disabled: !cur })),
  );
}
const COLS = Object.keys(FLAG_COLORS);
function flagEd(st, mine, ctx, mi, E) {
  const spec = (E.spec = normalizeFlag(E.spec ?? flagOfState(st))),
    cost = changeCost(st, mi, "flag"),
    set = (fn) => {
      fn(spec);
      E.spec = normalizeFlag(spec);
      redo();
    };
  const sw = (cur, on, id) =>
    h(
      "div",
      { class: "swrow", id },
      ...COLS.map((k) =>
        h("button", {
          class: "sw2" + (cur === k ? " on" : ""),
          style: `background:${FLAG_COLORS[k]}`,
          title: k,
          onclick: () => on(k),
        }),
      ),
    );
  const kinds = h(
    "div",
    { class: "kgrid" },
    ...FLAG_FIELDS.map((f) =>
      h(
        "button",
        {
          class: "kc" + (spec.field.kind === f.kind ? " on" : ""),
          title: f.ja,
          onclick: () =>
            set((s) => {
              s.field = { kind: f.kind, c: s.field.c };
            }),
        },
        flagEl({ field: { kind: f.kind, c: ["blue", "white", "red"].slice(0, f.n) }, charge: null }, 54),
      ),
    ),
  );
  const charges = h(
    "div",
    { class: "kgrid" },
    ...FLAG_CHARGES.map((f) =>
      h(
        "button",
        {
          class: "kc" + ((spec.charge?.kind ?? "none") === f.kind ? " on" : ""),
          title: f.ja,
          onclick: () =>
            set((s) => {
              s.charge =
                f.kind === "none" ? null : { kind: f.kind, c: s.charge?.c ?? "white", size: s.charge?.size ?? 1 };
            }),
        },
        f.kind === "none"
          ? h("small", {}, "なし")
          : flagEl({ field: { kind: "plain", c: ["blue"] }, charge: { kind: f.kind, c: "white", size: 1 } }, 54),
      ),
    ),
  );
  return h(
    "div",
    { class: "edpage flagpage" },
    h(
      "div",
      { class: "fbig" },
      flagEl(spec, 360),
      dieBtn(
        () => {
          E.spec = normalizeFlag(randomFlag(Math.random, Math.floor(Math.random() * FLAG_BIAS_COUNT)));
          redo();
        },
        { id: "ed-dice-flag", class: "die big" },
      ),
    ),
    h(
      "div",
      { class: "fctl" },
      h("div", { class: "lb" }, "図形"),
      kinds,
      h("div", { class: "lb" }, "地の色"),
      ...spec.field.c.map((cl, i) =>
        sw(
          cl,
          (k) =>
            set((s) => {
              s.field.c[i] = k;
            }),
          "fc" + i,
        ),
      ),
      h("div", { class: "lb" }, "意匠"),
      charges,
      spec.charge
        ? h(
            "div",
            {},
            h("div", { class: "lb" }, "意匠の色"),
            sw(
              spec.charge.c,
              (k) =>
                set((s) => {
                  s.charge.c = k;
                }),
              "fcc",
            ),
            h("input", {
              type: "range",
              min: 0.6,
              max: 1.4,
              step: 0.05,
              value: spec.charge.size,
              oninput: (e) => {
                spec.charge.size = Number(e.target.value);
                E.spec = normalizeFlag(spec);
              },
              onchange: redo,
            }),
          )
        : null,
      flagRuleOk(spec) ? null : h("small", { class: "dim" }, "明暗が近く、見分けにくい配色"),
      costChips(cost),
      h(
        "div",
        { class: "rowb" },
        btn(
          "この国旗にする",
          () => {
            const r = doit(mine, { type: "state.setFlag", stateId: st.id, flag: spec });
            if (r.ok) {
              S.edit = null;
              S.full = null;
              S.hooks.render();
            }
          },
          "p",
          { id: "ed-go" },
        ),
      ),
    ),
  );
}

/* ---------- 内政: 財政・官職・政策 ---------- */
/* v7.7.1: 旧「内政」の面（tDomesticV）は、内政のハブ（panels-p.js）と重複していたので捨てた */


