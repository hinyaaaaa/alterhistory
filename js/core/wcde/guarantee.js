// v7.9.x M3 R4〜R6: 保障・中立・密約。参戦の呼びかけ（war-alliance.js）がここを読む。この層は war-alliance.js を読み込まない（循環を避ける）。
//   civ.wcde.crisisx = { seq, guarantees:[{id,by,to,since,active}], neutral:{国id:{since}}, secrets:[{id,a,b,kind,enemy,signedAt,exposed,exposedAt,exposedBy}], ledger:[…], truces:[…], aiOpen }  … 無ければ作る（素の JSON）
//   保障（R4）: 保障された国が「侵略」されたとき、保障国が参戦する（宣戦そのものではなく攻撃が引き金。英国とベルギーの型）。
//   中立（R5）: 中立を宣言した国は、「任意」の参戦要請を受けない。中立国への侵入は中立の侵犯となり、攻めた側の信用が下がる。保障国が呼ばれる。
//   密約（R6）: 公開の条約とは別に持つ。相手側からは見えず、発動すると暴露される。信用と関係に響く。諜報で事前に暴かれることもある。
import { adjustRel } from "../civ/diplomacy.js";
import { makeEvent } from "../civ/events.js";
import { hashSeed } from "../civ/civ-state.js";

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const crisisX = (civ) => { const c = (civ.wcde.crisisx ??= {}); c.seq ??= 0; c.guarantees ??= []; c.neutral ??= {}; c.secrets ??= []; c.ledger ??= []; c.truces ??= []; return c; };
const addCredit = (st, d) => { st.credibility = Math.round(clamp((st.credibility ?? 0.7) + d) * 100) / 100; };
const alive = (civ, id) => !!civ.states[id]?.alive;
export const nextId = (civ, p) => `${p}${++crisisX(civ).seq}`;

// ---- 保障（R4）
export const guaranteesFor = (civ, id) => crisisX(civ).guarantees.filter((g) => g.active && g.to === id && alive(civ, g.by));
export function giveGuarantee(ctx, by, to, { provenance = "simulation" } = {}) {
  const civ = ctx.civ, X = crisisX(civ); if (!by?.alive || !to?.alive || by.id === to.id) return { ok: false, error: "保障できない組み合わせ" };
  if (X.guarantees.some((g) => g.active && g.by === by.id && g.to === to.id)) return { ok: false, error: "すでに保障している" };
  const g = { id: nextId(civ, "gr"), by: by.id, to: to.id, since: civ.monthIndex, active: true }; X.guarantees.push(g); adjustRel(by, to, 12); addCredit(by, 0.01);
  makeEvent(civ, ctx.ids, { kind: "guarantee_given", title: `${by.name}が${to.name}の独立を保障した`, participants: [{ entityId: by.id, role: "guarantor" }, { entityId: to.id, role: "guaranteed" }], location: null, facts: { guaranteeNo: +String(g.id).replace(/\D/g, "") }, provenance, why: "侵略されたとき、保障国が参戦する約束" }); return { ok: true, guarantee: g };
}
export function revokeGuarantee(ctx, id, { by = null } = {}) { const civ = ctx.civ, g = crisisX(civ).guarantees.find((x) => x.id === id && x.active); if (!g) return { ok: false, error: "その保障はない" }; if (by && g.by !== by && g.to !== by) return { ok: false, error: "当事国ではない" }; g.active = false; g.endedAt = civ.monthIndex; const A = civ.states[g.by], B = civ.states[g.to]; if (A && B) { addCredit(A, -0.05); adjustRel(A, B, -10); } return { ok: true }; }

// ---- 中立（R5）
export const isNeutral = (civ, id) => !!crisisX(civ).neutral[id];
export function declareNeutrality(ctx, st, { provenance = "simulation" } = {}) {
  const civ = ctx.civ, X = crisisX(civ); if (!st?.alive) return { ok: false, error: "国が存在しない" }; if (X.neutral[st.id]) return { ok: false, error: "すでに中立を宣言している" };
  if (st.warIds.length) return { ok: false, error: "戦争中の国は中立を宣言できない" };
  if (Object.values(civ.wcde.alliances?.items ?? {}).some((a) => a.active && a.kind !== "trade" && a.members.includes(st.id))) return { ok: false, error: "同盟に加わっている国は中立を宣言できない" };
  X.neutral[st.id] = { since: civ.monthIndex }; makeEvent(civ, ctx.ids, { kind: "neutrality_declared", title: `${st.name}が中立を宣言した`, participants: [{ entityId: st.id, role: "state" }], location: null, facts: {}, provenance, why: "どの陣営にも加わらない" }); return { ok: true };
}
export function endNeutrality(civ, id) { delete crisisX(civ).neutral[id]; }
/** 中立国が攻められた（中立の侵犯）。攻めた側の信用・関係が下がる。保障国の参戦は callAlliances が受け持つ */
export function violateNeutrality(ctx, atk, def) {
  const civ = ctx.civ; if (!isNeutral(civ, def.id)) return false; endNeutrality(civ, def.id); addCredit(atk, -0.1);
  for (const id of Object.keys(civ.states)) { const s = civ.states[id]; if (s.alive && s.id !== atk.id && s.id !== def.id) adjustRel(s, atk, -6); }
  makeEvent(civ, ctx.ids, { kind: "neutrality_violated", title: `${atk.name}が中立の${def.name}を侵した`, participants: [{ entityId: atk.id, role: "violator" }, { entityId: def.id, role: "neutral" }], location: null, facts: {}, provenance: "simulation", why: "中立国への侵入。保障国が参戦する引き金になる" }); return true;
}

// ---- 密約（R6）
export function signSecret(ctx, a, b, { kind = "alliance", enemy = null, provenance = "simulation" } = {}) {
  const civ = ctx.civ, X = crisisX(civ); if (!a?.alive || !b?.alive || a.id === b.id) return { ok: false, error: "密約を結べない組み合わせ" }; if (kind !== "alliance" && kind !== "nonaggression") return { ok: false, error: "kind は alliance / nonaggression" };
  if (X.secrets.some((s) => !s.exposed && ((s.a === a.id && s.b === b.id) || (s.a === b.id && s.b === a.id)) && s.kind === kind)) return { ok: false, error: "すでに密約がある" };
  const s = { id: nextId(civ, "sp"), a: a.id, b: b.id, kind, enemy, signedAt: civ.monthIndex, exposed: false }; X.secrets.push(s); return { ok: true, secret: s }; // 密約は、結ぶ時点では出来事に残さない（相手に見えない）
}
export const secretsOf = (civ, id) => crisisX(civ).secrets.filter((s) => !s.exposed && (s.a === id || s.b === id) && alive(civ, s.a) && alive(civ, s.b));
/** 見える範囲: 当事国と創造主・管理には見える。それ以外には、暴露されたものだけ */
export const secretsVisibleTo = (civ, viewerId, { all = false } = {}) => crisisX(civ).secrets.filter((s) => all || s.exposed || s.a === viewerId || s.b === viewerId);
export function exposeSecret(ctx, s, { by = null, how = "発動" } = {}) {
  if (s.exposed) return false; const civ = ctx.civ; s.exposed = true; s.exposedAt = civ.monthIndex; s.exposedBy = by; const A = civ.states[s.a], B = civ.states[s.b]; if (!A || !B) return true;
  addCredit(A, -0.08); addCredit(B, -0.08); for (const o of Object.values(civ.states)) if (o.alive && o.id !== A.id && o.id !== B.id) { adjustRel(o, A, -4); adjustRel(o, B, -4); }
  makeEvent(civ, ctx.ids, { kind: "secret_exposed", title: `${A.name}と${B.name}の密約が暴かれた（${how}）`, participants: [{ entityId: A.id, role: "party" }, { entityId: B.id, role: "party" }], location: null, facts: { secretNo: +String(s.id).replace(/\D/g, ""), kind: s.kind, how }, provenance: "simulation", why: how === "発動" ? "密約が発動して、世に知られた" : "諜報によって暴かれた" }); return true;
}
/** 月次: 密約は、諜報で暴かれることがある（決定的。1 件あたり月に約 1/300） */
export function stepSecrets(ctx) { const civ = ctx.civ, mi = civ.monthIndex; for (const s of crisisX(civ).secrets) { if (s.exposed) continue; if (!alive(civ, s.a) || !alive(civ, s.b)) { s.exposed = true; s.exposedBy = "end"; continue; } if (hashSeed(s.id, mi, "leak") % 300 === 0) exposeSecret(ctx, s, { by: "covert", how: "諜報" }); } }
