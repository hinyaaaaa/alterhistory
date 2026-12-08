// v7.5 A: 画面どうしの直接の移動（国のカード・外交・首都）。読むだけ。世界は変えない。
import { S, aliveStates, controlled } from "./store.js";
/** 国の首都の地図上のセル（無ければ null） */
export function capitalCell(civ, st) { const g = st && civ.groups[st.capitalGroupId]; if (!g) return null; return civ.settlements?.[g.settlementId]?.cell ?? g.cell ?? null; }
/** 地図をその国の首都へ移す（拡大率は focusCell に従う） */
export function jumpToCapital(civ, st) { const c = capitalCell(civ, st); if (c != null) S.hooks.focusCell?.(c); return c != null; }
/** 外交の画面を、その国を選んだ状態で開く（コールアウトを経由しない）。担当国が無い（創造主）ときは、最大の他国との関係を見せる */
export function openDiploWith(civ, stateId) {
  const me = controlled(), base = me && me !== stateId ? me : aliveStates().filter((s) => s.id !== stateId).sort((a, b) => b.pop - a.pop)[0]?.id ?? stateId;
  S.dip = { a: base, b: stateId }; S.prop = null; S.hub = "diplo"; S.detail = false; S.hooks.render();
}
