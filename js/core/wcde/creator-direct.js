// v7.5.1: 創造主の直接上書き（続き）。宣戦・講和・関係値・人物の生死・旗の設定。
//   創造主は担当国がないときだけ使える（commands.js の authorities: CREATOR）。担当国は、これらを持たず、工作（covert.js）と通常の外交で動く。
//   どの命令も、世界の「編集の記録」（civ.wcde.edits）に残る。
import { makeEvent } from "../civ/events.js";
import { declareWar, endWar } from "../civ/diplomacy.js";
import { enthrone } from "../civ/states.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const edit = (civ, st, property, before, after) => (civ.wcde.edits ??= []).push({ at: civ.monthIndex, authority: "creator_intervention", targetId: st?.id ?? null, property, before, after });
const loc = (civ, st) => (civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null);

/** 宣戦: 2 国を戦争にする（同盟・理由・目的の検査は通常の宣戦と同じ） */
export function creatorDeclareWar(ctx, { aggressorId, defenderId, reason = "conquest" }) {
  const { civ } = ctx, a = civ.states[aggressorId], d = civ.states[defenderId]; if (!a?.alive || !d?.alive) return { ok: false, error: "国家が存在しません" }; if (a.id === d.id) return { ok: false, error: "同じ国どうしは戦えません" };
  if (Object.values(civ.wars ?? {}).some((w) => w.status === "active" && [...w.sides.a, ...w.sides.d].includes(a.id) && [...w.sides.a, ...w.sides.d].includes(d.id))) return { ok: false, error: "すでに戦争中です" };
  const w = declareWar(ctx, a, d, { reason, provenance: "creator" }); if (!w) return { ok: false, error: "宣戦できませんでした" }; edit(civ, a, "war", null, w.id); return { ok: true, warId: w.id };
}
/** 講和: 進行中の戦争を、白紙講和で終える */
export function creatorMakePeace(ctx, { warId }) {
  const { civ } = ctx, w = civ.wars?.[warId]; if (!w || w.status !== "active") return { ok: false, error: "進行中の戦争ではありません" };
  endWar(ctx, w, "negotiated", { kind: "white" }); edit(civ, civ.states[w.aggressor], "peace", w.id, "white"); return { ok: true };
}
/** 関係値: 2 国の関係を、両方向に決める（−100〜100） */
export function creatorSetRelation(ctx, { stateId, otherId, value }) {
  const { civ } = ctx, a = civ.states[stateId], b = civ.states[otherId]; if (!a?.alive || !b?.alive || a.id === b.id) return { ok: false, error: "国家が存在しません" }; if (!Number.isFinite(+value)) return { ok: false, error: "値が不正です" };
  const v = clamp(Math.round(+value), -100, 100), before = a.relations?.[b.id] ?? 0; (a.relations ??= {})[b.id] = v; (b.relations ??= {})[a.id] = v; edit(civ, a, `relation:${b.id}`, before, v); return { ok: true, before, after: v };
}
/** 人物の生死: 為政者なら継承が起きる。それ以外は記録に没年が入る。生き返らせることはしない */
export function creatorKillFigure(ctx, { figureId }) {
  const { civ } = ctx, f = civ.figures?.[figureId]; if (!f) return { ok: false, error: "その人物は台帳にありません" }; if (f.diedAt != null) return { ok: false, error: "すでに亡くなっています" };
  const st = civ.states[f.stateId]; f.diedAt = civ.monthIndex; f.history.push({ at: civ.monthIndex, kind: "died", why: "創造主の介入" }); const last = f.posts?.[f.posts.length - 1]; if (last && last.to == null) { last.to = civ.monthIndex; last.why = "死去"; }
  makeEvent(civ, ctx.ids, { kind: "figure_died", title: `${f.name}が亡くなった`, participants: [{ entityId: f.stateId, role: "state" }, { entityId: f.id, role: "figure" }], location: st ? loc(civ, st) : null, facts: { figureId: f.id, by: "creator" }, provenance: "creator" });
  if (st?.alive && st.leaderFigureId === f.id) enthrone(ctx, st, { kin: true }); edit(civ, st, `figure:${f.id}`, "alive", "dead"); ctx._byState = null; return { ok: true };
}
/** 旗（st.flags）の設定・削除。連鎖の条件（旗）を、直接立てたり下ろしたりする */
export function creatorSetFlag(ctx, { stateId, key, on = true }) {
  const { civ } = ctx, st = civ.states[stateId]; if (!st?.alive) return { ok: false, error: "国家が存在しません" }; if (!/^\w{1,24}$/.test(String(key ?? ""))) return { ok: false, error: "旗の名前は英数字 24 字まで" };
  const fl = (st.flags ??= {}), before = fl[key] ?? null; if (on) fl[key] = civ.monthIndex; else delete fl[key]; edit(civ, st, `flag:${key}`, before, on ? civ.monthIndex : null); return { ok: true };
}
