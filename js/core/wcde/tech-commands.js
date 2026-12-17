// v7.9.x M2 命令（追加・読み取り専用）。commands.js の末尾から registerTechCommands を呼ぶ。docs/TECH_VIEW_API.md
//   tech.view { stateId, field? } … 一覧表・節点・辺（techview.js）
//   tech.path { stateId, techId } … その技術に至る未採用の前提
//   doctrine.why { stateId } … 国の系統と、その理由（M.doc.why）
//   doctrine.setSub { stateId, line|null } … 副流派（主流派が 4 段以上。効果は半分）。state.adoptDoctrine は stance（a 攻勢／b 守勢）を受ける（5・9・13 段）
//   doctrine.xp { stateId } … 経験値と、段ごとの必要量・副流派の上限・排他の段
import { techView, techPath } from "./techview.js";
import { setSubLine } from "./domains/military.js";
import { xpOf, xpCost, subCap, STANCES, EXCL_TIERS } from "./domains/doctrine.js";
export function registerTechCommands(defineCommand, A) {
  const Q = [A.PLAYER, A.ADMIN, A.CREATOR];
  defineCommand("tech.view", { authorities: Q, mutates: false, phases: ["running"], apply: (w, c) => { if (c.stateId && !w.civ.states[c.stateId]) return { ok: false, error: "その国はありません" }; return { ok: true, result: techView(w.civ, { stateId: c.stateId ?? null, field: c.field ?? null }) }; } });
  defineCommand("tech.path", { authorities: Q, mutates: false, phases: ["running"], apply: (w, c) => { if (!w.civ.states[c.stateId]) return { ok: false, error: "その国はありません" }; return { ok: true, result: techPath(w.civ, c.stateId, c.techId) }; } });
  defineCommand("doctrine.why", { authorities: Q, mutates: false, phases: ["running"], apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st) return { ok: false, error: "その国はありません" }; const d = st.military?.doc ?? null; return { ok: true, result: { line: d?.line ?? null, sub: d?.sub ?? null, since: d?.since ?? null, why: d?.why ?? [], xp: d?.xp ?? 0 } }; } });
  defineCommand("doctrine.setSub", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const r = setSubLine(w.sim.ctx, st, c.line ?? null, { provenance: "player" }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.reason }; } });
  defineCommand("doctrine.xp", { authorities: Q, mutates: false, phases: ["running"], apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st) return { ok: false, error: "その国はありません" }; return { ok: true, result: { xp: xpOf(st), cost: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, xpCost(i + 1)])), subCap: subCap(st), exclusiveTiers: EXCL_TIERS, stances: Object.fromEntries(Object.entries(STANCES).map(([k, v]) => [k, v.ja])) } }; } });
}
