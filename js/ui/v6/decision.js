// v6.12.0: 決断ウィンドウ。担当国が決めるべき場面（条約の申し出・宣戦・参戦要請・継承・反乱・前兆・会戦）で、時間が止まり、急使の報せとして選択肢が出る。
//   決断に答えるまで時間は進まない。会戦は 3 手番で、戦場を地図に映したまま構えを選ぶ（残りの手番・敵の構えの見立て・これまでの流れを見せる）。
import { h, btn, pct, n0, bar, face, FACTION_JA, FACTION_COL } from "./common.js";
import { S, act } from "./store.js";
import { notify } from "./notify.js";
import { tryAssist } from "../v7/assist.js";
import { pendingOf } from "../../core/wcde/decision-state.js";
import { newsOf } from "../../core/wcde/clock.js";
import { DECISION_JA } from "../../core/wcde/decisions.js";
import { battleScreen, stopBattle } from "./battle.js";
import { TRAITS } from "../../core/wcde/corps.js";
import { skillFxText } from "../../core/wcde/regimes.js";
const $ = (s) => document.querySelector(s);
const GLYPH = { assault: "突", hold: "守", flank: "回", withdraw: "退" };
const SEAL = {
  event: "事",
  treaty_offer: "約",
  peace_offer: "和",
  war_incoming: "戦",
  ally_call: "盟",
  succession: "継",
  rebellion: "乱",
  omen: "兆",
  battle: "陣",
  commander_death: "将",
  transition: "政",
};

function resolve(d, option) {
  const r = act({ type: "decision.resolve", decisionId: d.id, option });
  if (!r.ok) return;
  const res = r.result ?? {};
  S.decFocus = null;
  // v7.6: 講和会議の「要求を自分で選ぶ」は、決断を残したまま会議の机を開く（以前は何も起きなかった）。机を閉じれば、決断の窓が戻る
  if (res.step === "manual" && d.kind === "conference") { import("../v7/war-screens.js").then((m) => { m.openPeace(d.payload.warId); S.hooks.render?.(); }); return; }
  S.hooks.render?.();
}
/** 選択肢の説明を、増えるもの・減るもの・見込みに分けて読みやすくする（元の文は title に残す）。「＋A・B　−C　成否に幅あり」の形でないものは、そのまま出す */
function hintView(hint) {
  const parts = String(hint).split(/[\s　]+/).filter(Boolean), up = [], dn = [], rest = [];
  for (const p of parts) { if (/^[＋+]/.test(p)) up.push(...p.slice(1).split("・")); else if (/^[−－-]/.test(p)) dn.push(...p.slice(1).split("・")); else rest.push(p); }
  if (!up.length && !dn.length) return h("small", {}, hint);
  return h("small", { class: "decfx" }, up.length ? h("span", { class: "up" }, "増える　", up.join("・")) : null, dn.length ? h("span", { class: "dn" }, "減る　", dn.join("・")) : null, rest.length ? h("span", { class: "risk" }, rest.join(" ")) : null);
}
const optBtn = (d, o, extra = "") =>
  h(
    "button",
    {
      class: "decopt" + extra + (o.ja === "何もしない" ? " quiet" : ""),
      "data-opt": o.id,
      disabled: !!o.disabled,
      title: o.disabled ?? o.hint ?? "",
      onclick: () => resolve(d, o.id),
    },
    h("b", {}, o.ja),
    o.hint ? (o.disabled ? h("small", {}, o.disabled) : hintView(o.hint)) : null,
  );
/** 本文: 先頭の〈題〉の重複を除き、文の切れ目で段落に分ける（空白でつながった文を読みやすくする） */
function bodyParas(title, body) {
  let t = String(body ?? "").replace(/^〈[^〉]*〉/, "").trim();
  const sents = t.split(/(?<=。)\s*/).filter(Boolean), out = [];
  for (let i = 0; i < sents.length; i += 2) out.push(sents.slice(i, i + 2).join(""));
  return out.length ? out.map((p) => h("p", { class: "decbody" }, p)) : [h("p", { class: "decbody" }, t)];
}

function successionCards(d) {
  const st = S.w.civ.states[d.stateId], solo = d.options.filter((o) => d.payload[o.id]?.cand).length === 1; // v7.3.0: 候補が 1 人なら即位の確認だけ（多いときは格子で並べる）
  return h(
    "div",
    { class: "cands" + (solo ? " solo" : d.options.length > 6 ? " many" : "") },
    ...d.options.map((o) => {
      const pl = d.payload[o.id],
        c = pl?.cand,
        rg = pl?.regent;
      if (!c) return optBtn(d, o);
      const col = FACTION_COL[c.backer] ?? "#6fa8c9";
      return h(
        "button",
        { class: "cand", "data-opt": o.id, onclick: () => resolve(d, o.id) },
        face(c.name, st?.id ?? "x"),
        h(
          "div",
          { class: "ci" },
          h("b", {}, c.name),
          h("small", {}, `${c.relation}・${c.ageYears}歳${c.kin ? "" : "・王朝が代わる"}`),
          h(
            "div",
            { class: "cb" },
            h("span", {}, "能力"),
            bar(c.skill, "#6fa8c9"),
            h("span", {}, "正統性"),
            bar(c.legit, "#d8b45a"),
          ),
          h("small", { class: "fxl" }, `国への効き　${skillFxText(c.skill)}`),
          h("small", { style: `color:${col}` }, `${FACTION_JA[c.backer] ?? c.backer}が支持`),
          rg
            ? h(
                "small",
                { class: "rg" },
                `摂政：${rg.relation} ${rg.name}（能力${Math.round(rg.skill * 100)}・${FACTION_JA[rg.backer] ?? rg.backer}）`,
              )
            : null,
        ),
      );
    }),
  );
}
function commanderCards(d) {
  const p = d.payload,
    st = S.w.civ.states[d.stateId];
  return h(
    "div",
    { class: "cands" },
    ...d.options.map((o) => {
      const c = p.cands[o.id],
        q = c?.p;
      if (!q) return optBtn(d, o);
      const col = FACTION_COL[q.backer] ?? "#6fa8c9";
      return h(
        "button",
        { class: "cand", "data-opt": o.id, onclick: () => resolve(d, o.id) },
        face(q.name, st?.id ?? "x"),
        h(
          "div",
          { class: "ci" },
          h("b", {}, q.name),
          h("small", {}, `${c.from}`),
          h("div", { class: "cb" }, h("span", {}, "能力"), bar(q.skill, "#6fa8c9")),
          h("div", { class: "chips" }, ...(q.traits ?? []).map((t) => h("span", { class: "chip" }, TRAIT_JA[t] ?? t))),
          h("small", { style: `color:${col}` }, `${FACTION_JA[q.backer] ?? q.backer}が支持`),
        ),
      );
    }),
  );
}
const TRAIT_JA = new Proxy({}, { get: (_, k) => TRAITS[k]?.ja ?? k });

/** 決断ウィンドウを描く（未決の先頭 1 件）。重大ニュースの確認が先にあるときは、そちらを先に出す */
export function renderDecision() {
  const m = $("#decmodal");
  if (!m) return;
  const civ = S.w?.civ,
    cs = civ?.wcde.control.stateId,
    q = cs ? pendingOf(civ) : [];
  if (!q.length || newsOf(civ).queue.length) {
    stopBattle();
    m.hidden = true;
    m.replaceChildren();
    m.classList.remove("battle");
    return;
  }
  const d = q[0],
    battle = d.kind === "battle";
  if (!battle && tryAssist(civ, d)) { S.hooks.render?.(); return; } // v7.12: 同じ選択が続いた決断は、補助が前回と同じ選択をする
  if (d.kind === "conference" && S.screen?.key === "peace" && S.screen.warId === d.payload?.warId) { m.hidden = true; m.replaceChildren(); return; } // v7.6: 会議の机を開いている間は、決断の窓を隠す
  m.hidden = false;
  m.classList.toggle("battle", battle);
  if (!battle) stopBattle();
  if (battle && S.decFocus !== d.id) {
    S.decFocus = d.id;
    const g = civ.groups[d.payload.siteId];
    if (g) S.hooks.focusCell?.(g.cell);
  }
  if (battle) {
    m.replaceChildren(battleScreen(d));
    return;
  }
  const body =
    d.kind === "succession"
      ? successionCards(d)
      : d.kind === "commander_death"
        ? commanderCards(d)
        : h("div", { class: "decopts" }, ...d.options.map((o) => optBtn(d, o)));
  m.replaceChildren(
    h(
      "div",
      { class: "decbox k-" + d.kind },
      h("div", { class: "decseal" }, SEAL[d.kind] ?? "決"),
      h("div", { class: "code" }, `${DECISION_JA[d.kind] ?? "決断"}（未決 ${q.length} 件）`),
      h("div", { class: "n" }, `${d.date.year}年${d.date.month}月`),
      h("h2", {}, d.title),
      ...bodyParas(d.title, d.body),
      body,
    ),
  );
}
void pct;
