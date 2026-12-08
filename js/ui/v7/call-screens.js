// v7.5.0 全画面（参戦を求める）: 戦争に出ていない国へ、見返りに「戦争目標の分け前」を示して参戦を求める。命令は war.callToArms だけ。
//   受けた国は、敵の盟主に対する戦争目標（領土・賠償・従属化）を持って参戦し、講和会議でその範囲を要求できる。断られると、関係と信頼が少し下がる。
import { H3, Btn, Row, Mut, h } from "./ui.js";
import { S, act, controlled } from "../v6/store.js";
import { civ } from "./panels-common.js";
import { notify } from "../v6/notify.js";
import { aiAcceptsCall, CALL_GOALS } from "../../core/wcde/war-alliance.js";
import { GOAL_KINDS, sideOf, otherSide, leaderOf } from "../../core/wcde/war-core.js";

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const G = () => (S.callSel ??= { target: null, goal: "territory" });
export const openCall = (warId) => { S.callSel = { target: null, goal: "territory" }; S.screen = { key: "callarms", warId }; S.hooks.panel(); };
export function callSpec(sc) {
  const c = civ(), w = c.wars[sc.warId], me = controlled(); if (!w || w.status !== "active" || !me || !sideOf(w, me)) return null;
  return { key: "callarms", title: "参戦を求める", build: () => body(w, c.states[me]), footer: () => [Btn("閉じる", () => { S.screen = null; S.callSel = null; S.hooks.panel(); }, "g", { id: "call-close" })], onClose: () => { S.screen = null; S.callSel = null; } };
}
function body(w, st) {
  const c = civ(), g = G(), side = sideOf(w, st.id), foe = c.states[leaderOf(w, otherSide(side))], ctx = S.w.sim.ctx, re = () => S.hooks.panel();
  const cands = Object.values(c.states).filter((s) => s.alive && s.id !== st.id && s.id !== foe?.id && !sideOf(w, s.id) && !s.dependency).sort((a, b) => (st.relations[b.id] ?? 0) - (st.relations[a.id] ?? 0)).slice(0, 30);
  const sel = cands.find((s) => s.id === g.target) ?? null, tried = (id) => w.calls?.[id];
  const left = h("div", {}, Mut(`${foe?.name ?? "敵"}に対する戦争です。まだ参戦していない国のうち、関係の良い順に出します。`));
  left.append(H3("候補", `${cands.length} か国`));
  for (const s of cands) {
    const a = aiAcceptsCall(ctx, w, st, s, foe, g.goal), p = a.why ? null : Math.round(clamp(a.score ?? 0, 0.05, 0.9) * 100), t = tried(s.id);
    left.append(Row({ title: s.name, sub: `関係 ${Math.round(st.relations[s.id] ?? 0)}`, small: t ? (t.result === "joined" ? "参戦した" : t.result === "declined" ? "断られた" : "返事を待っている") : a.why ? `応じない（${a.why}）` : `受けてくれそうな度合い ${p}%`, on: sel?.id === s.id, onclick: () => { g.target = s.id; re(); }, id: `call-${s.id}` }));
  }
  const right = h("div", {});
  right.append(H3("見返り", "敵の盟主に対する戦争目標の分け前"));
  right.append(h("div", { class: "v-chips", style: "display:flex;gap:6px;flex-wrap:wrap" }, ...Object.keys(CALL_GOALS).map((k) => h("button", { class: "v-chip" + (g.goal === k ? " on" : ""), "data-goal": k, onclick: () => { g.goal = k; re(); } }, GOAL_KINDS[k].ja))));
  right.append(Mut(`${GOAL_KINDS[g.goal].note}。大きな分け前ほど、相手は受けやすくなります（領土は 30、従属化は 40、賠償は 15 の魅力）。`));
  if (!sel) right.append(Mut("左から、参戦を求める国を選んでください。"));
  else {
    const t = tried(sel.id), a = aiAcceptsCall(ctx, w, st, sel, foe, g.goal);
    right.append(H3(sel.name, `関係 ${Math.round(st.relations[sel.id] ?? 0)}`));
    right.append(Mut(t ? "この戦争では、すでに要求しました（1 国に 1 度だけ）。" : a.why ? `いまは応じません: ${a.why}。` : `受けてくれそうな度合い ${Math.round(clamp(a.score ?? 0, 0.05, 0.9) * 100)}%。断られると、関係と信頼が少し下がります。`));
    right.append(Btn("参戦を求める", () => { const r = act({ type: "war.callToArms", stateId: st.id, warId: w.id, target: sel.id, goal: g.goal }); const res = r.result ?? r; if (!r.ok) return; notify(res.state === "joined" ? "ok" : "info", res.state === "joined" ? `${sel.name}が参戦した（見返り: ${GOAL_KINDS[g.goal].ja}）` : `${sel.name}に断られた${res.why ? `（${res.why}）` : ""}`); re(); }, "p", { id: "call-send", disabled: !!t || !!a.why }));
  }
  return h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px" }, left, right);
}
