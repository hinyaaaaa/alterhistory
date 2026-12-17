// v6 M3: 軍事組織。国家の軍（v5 の st.army＝総兵力）を、部隊（種類・規模・装備・練度）に分け、装備は産業・財政・技術から決まり、
//   ドクトリン（共通 20＋政体固有 10）の取得が軍事能力に効く。能力は st.milBonus（攻防の倍率）として、既存の戦力計算（milMult・strength）に接続される。
//   上限: ドクトリンによる攻撃の増分は +25%、防御は +40% まで（極端な一強にならないように）。
import { byState } from "../../civ/spatial.js";
import { makeEvent } from "../../civ/events.js";
import { effective } from "./effective.js";
import { stateFx } from "../statefx.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const has = (st, k) => st.techAdopted?.[k] != null;
import { stateCan } from "../../civ/tech.js";
// v6.1.0 M3: 部隊の種類の解禁は、技術ツリーの caps（unit:*）から導く
// v6.13.0: 兵種（陸・海・空 26 種）と人数の配分は orbat.js が持つ。ここは、その窓口（互換の export）と、部隊の月次の更新・ドクトリンの取得だけ
import { UNIT_TYPES, unitName, unitTerm, rosterOf, serviceOf, validateTarget } from "../orbat.js";
export const UNIT_KINDS = UNIT_TYPES;     // 互換: { ja, need(st, ctx) } を持つ兵種の表
export { unitName, unitTerm };
/** 部隊を「第 n ○○」の編成に分けて表示するための分割（規模に応じて 1〜6 個。読み取り専用・状態は持たない） */
export function formationsOf(st, u) {
  const per = has(st, "tank") ? 24000 : has(st, "breech_loading") ? 14000 : has(st, "gunpowder") ? 6000 : has(st, "iron_weapons") ? 3000 : 1200, n = Math.max(1, Math.min(6, Math.round(u.size / per))), term = unitName(st, u.kind), ORD = ["第一", "第二", "第三", "第四", "第五", "第六"];
  return Array.from({ length: n }, (_, i) => ({ name: n === 1 ? term : `${ORD[i]}${term}`, size: Math.round((u.size / n) * 10) / 10 }));
}

// v6.1.0 M6: ドクトリンは doctrine.js（共通 5 系統 × 5 段 ＋ 国家固有 3 系統）。ここは取得の検証・適用・軍事能力の更新だけを持つ
import { COMMON_NODES, COMMON_BY_ID, CAP, FX_KEYS, SCHOOLS, SCHOOL_BY_ID, SERVICE_JA, LINES, LINE_BY_ID, TIERS, nodeOf, nodesOf, branchesOf, doctrineFx, doctrineInfo, lineOf, tierOf, bestLine, chooseLine, migrateDoctrine, serviceFx, EXCL_TIERS, STANCES, isExclusiveTier, defaultStance, xpCost, xpOf, gainXp, subCap, subTier, SUB_MAX } from "./doctrine.js";
export { SCHOOLS, SCHOOL_BY_ID, SERVICE_JA, LINES, LINE_BY_ID, TIERS, lineOf, tierOf, bestLine, chooseLine, serviceFx };
export const DOCTRINES = COMMON_NODES;     // 互換: 共通ノードの一覧（国家固有のノードは国家ごとに st.military.special にある。nodesOf(st) で全体）
export const DOCTRINE = COMMON_BY_ID;
export const OFF_CAP = CAP.off, DEF_CAP = CAP.def;
export { nodesOf, nodeOf, branchesOf, doctrineFx };

export const initMilitary = () => ({ units: [], equipLevel: 0.3, readiness: 0.5, doctrine: { taken: {} }, doc: { line: null, since: 0 }, confusion: 0, shares: null, orbat: { mode: "auto" }, school: { land: null, sea: null, air: null }, special: [], fx: Object.fromEntries(FX_KEYS.map((k) => [k, 0])), exp: { won: 0, lost: 0, defended: 0, sieges: 0, sea: 0, wars: 0 } });
/** 取れるか。理由つき（UI の表示条件と AI の候補・命令の検証は、この同じ関数を通る） */
export function canAdopt(st, id, { stance = null } = {}) {
  const d = nodeOf(st, id); if (!d) return { ok: false, reason: "そのドクトリンはありません" }; const M = st.military;
  if (M?.doctrine.taken[id] != null) return { ok: false, reason: "すでに取得済み" };
  const cur = M?.doc?.line ?? null, sub = M?.doc?.sub ?? null;
  if (cur && cur !== d.branch) { if (sub && d.branch === sub) { if (d.tier > subCap(st)) return { ok: false, reason: `副流派は、主流派より 2 段以上浅く、${SUB_MAX} 段まで（いまは ${subCap(st)} 段まで）` }; } else return { ok: false, reason: `いまの系統は「${LINE_BY_ID[cur]?.ja}」${sub ? `（副流派は「${LINE_BY_ID[sub]?.ja}」）` : ""}。主流派と副流派の 2 つまで（切り替えると、一部の段を失う）` }; }
  if (stance && !STANCES[stance]) return { ok: false, reason: "姿勢は a（攻勢）か b（守勢）" }; if (stance && !isExclusiveTier(d.tier)) return { ok: false, reason: "姿勢を選ぶのは 5・9・13 段だけ" };
  for (const p of d.prereq) if (M?.doctrine.taken[p] == null) return { ok: false, reason: `前提のドクトリン「${nodeOf(st, p)?.ja ?? p}」が未取得` };
  for (const t of d.tech) if (!has(st, t)) return { ok: false, reason: `技術「${t}」が必要` };
  if (st.treasury < d.cost) return { ok: false, reason: `財政が足りない（${d.cost}）` };
  if (xpOf(st) < xpCost(d.tier)) return { ok: false, reason: `戦いの経験が足りない（必要 ${xpCost(d.tier)}・いま ${Math.floor(xpOf(st))}）。訓練・戦争・戦後の総括で貯まる` };
  return { ok: true };
}
export function adoptDoctrine(ctx, st, id, { provenance = "simulation", decisionId = null, stance = null } = {}) {
  const c = canAdopt(st, id, { stance }); if (!c.ok) return c; const { civ, ids } = ctx, d = nodeOf(st, id); const M = (st.military ??= initMilitary());
  st.treasury -= d.cost; M.doctrine.taken[id] = civ.monthIndex; M.doc ??= { line: null, since: null }; M.doc.xp = Math.max(0, Math.round(((M.doc.xp ?? 0) - xpCost(d.tier)) * 100) / 100);
  if (isExclusiveTier(d.tier)) { (M.doctrine.choice ??= {})[id] = stance ?? defaultStance(ctx, st, id); } /* 排他の段: 攻勢か守勢か。選ばなかった側は取れない */
  const isSub = d.branch !== (M.doc.line ?? d.branch); if (isSub) { /* 副流派の段。主流派の記録（line・理由）は変えない */ recompute(ctx, st); return { ok: true, eventId: null, sub: true }; } M.doc = { ...M.doc, line: d.branch, since: M.doc?.since ?? civ.monthIndex, ...(M.doc?.line === d.branch && M.doc.why ? { why: M.doc.why } : provenance === "player" ? {} : { why: chooseLine(ctx, st, d.branch).why }) };
  const ev = makeEvent(civ, ids, { kind: "doctrine_adopted", title: `${st.name}が「${d.ja}」を取り入れた`, participants: [{ entityId: st.id, role: "state" }], effects: [{ targetId: st.id, property: "military.doctrine", before: null, after: id }], provenance, decisionId, why: "技術が進み、新しい戦いかたの系統が選べるようになった" });
  recompute(ctx, st); return { ok: true, eventId: ev?.eventId ?? null };
}
/** 系統の切り替え費用（いまの段が高いほど重い。まだ何も取っていなければ無料） */
export const switchCost = (st) => { const t = tierOf(st); return t ? 30 + 15 * t : 0; };
/** 主流派を切り替える（v7.9.x）。全部を失うのではなく一部を失う。
 *   ・副流派にしていた系統へ替える（入れ替え）: 段はすべて残り、旧主流派が副流派になる。副流派の上限（主流派より 2 段浅く・9 段）を超えた段だけ失う
 *   ・無関係の系統へ替える: 旧主流派は副流派として半分の段（切り捨て）が残り、残りと旧副流派を失う
 *   混乱は 3 か月 + 失った段数（最大 18 か月。効果が最大 6 割落ちる）。担当国・AI・創造主が同じ関数を通る */
export function switchLine(ctx, st, line, { provenance = "simulation", free = false, why = null } = {}) {
  const l = LINE_BY_ID[line]; if (!l) return { ok: false, reason: "その系統はありません" }; const M = (st.military ??= initMilitary());
  if (M.doc?.line === line) return { ok: false, reason: "すでにその系統です" };
  const cost = free ? 0 : switchCost(st); if (st.treasury < cost) return { ok: false, reason: `財政が足りない（${cost}）` };
  const oldMain = M.doc?.line ?? null, oldSub = M.doc?.sub ?? null, from = oldMain ? LINE_BY_ID[oldMain]?.ja : null, before = tierOf(st), taken = M.doctrine.taken, tiersOf = (ln) => { let t = 0; for (let i = 1; i <= TIERS; i++) if (taken[`${ln}:${i}`] != null) t = i; return t; };
  st.treasury -= cost; const keep = {}, dropLine = (ln, upTo) => { for (let i = upTo + 1; i <= TIERS; i++) delete taken[`${ln}:${i}`]; }; let lost = 0;
  if (oldMain && line === oldSub) { // 入れ替え
    const cap = Math.max(0, Math.min(SUB_MAX, tiersOf(line) - 2)), t = tiersOf(oldMain); if (t > cap) { lost = t - cap; dropLine(oldMain, cap); } M.doc = { ...M.doc, line, sub: oldMain, since: ctx.civ.monthIndex, ...(why ? { why } : {}) };
  } else { // 無関係の系統
    if (oldSub) { lost += tiersOf(oldSub); dropLine(oldSub, 0); }
    if (oldMain) { const t = tiersOf(oldMain), kept = Math.floor(t / 2); lost += t - kept; dropLine(oldMain, kept); if (kept === 0) M.doc = { ...M.doc, line, sub: null, since: ctx.civ.monthIndex, ...(why ? { why } : {}) }; else M.doc = { ...M.doc, line, sub: oldMain, since: ctx.civ.monthIndex, ...(why ? { why } : {}) }; } else M.doc = { ...(M.doc ?? {}), line, sub: null, since: ctx.civ.monthIndex, ...(why ? { why } : {}) };
    if (M.doctrine.choice) for (const k of Object.keys(M.doctrine.choice)) if (taken[k] == null) delete M.doctrine.choice[k];
  }
  if (M.doctrine.choice) for (const k of Object.keys(M.doctrine.choice)) if (taken[k] == null) delete M.doctrine.choice[k];
  if (from) M.confusion = Math.min(18, 3 + lost); void keep;
  const ev = makeEvent(ctx.civ, ctx.ids, { kind: "doctrine_switched", title: from ? `${st.name}が戦い方を「${from}」から「${l.ja}」へ改めた` : `${st.name}が戦い方を「${l.ja}」と定めた`, participants: [{ entityId: st.id, role: "state" }], effects: [{ targetId: st.id, property: "military.doc", before: oldMain, after: line }], facts: { lostTiers: lost, tiersBefore: before, sub: M.doc.sub ?? null }, provenance });
  recompute(ctx, st); return { ok: true, cost, lost, eventId: ev?.eventId ?? null };
}
/** 副流派を決める（null で外す）。主流派が 4 段以上で、主流派とは別の系統。外す・替えると、旧副流派の段は失う。費用は 80 */
export function setSubLine(ctx, st, line, { provenance = "simulation", free = false } = {}) {
  const M = (st.military ??= initMilitary()), main = M.doc?.line ?? null; if (!main) return { ok: false, reason: "主流派がまだない" };
  if (line != null && !LINE_BY_ID[line]) return { ok: false, reason: "その系統はありません" }; if (line === main) return { ok: false, reason: "主流派と同じ系統は選べない" }; if ((M.doc.sub ?? null) === (line ?? null)) return { ok: false, reason: "すでにそうなっている" };
  if (line != null && tierOf(st) < 4) return { ok: false, reason: "副流派は、主流派が 4 段以上になってから" }; const cost = free || line == null ? 0 : 80; if (st.treasury < cost) return { ok: false, reason: `財政が足りない（${cost}）` };
  st.treasury -= cost; const old = M.doc.sub ?? null; let lost = 0; if (old) for (let i = 1; i <= TIERS; i++) if (M.doctrine.taken[`${old}:${i}`] != null) { delete M.doctrine.taken[`${old}:${i}`]; delete M.doctrine.choice?.[`${old}:${i}`]; lost++; }
  M.doc.sub = line ?? null; const ev = makeEvent(ctx.civ, ctx.ids, { kind: "doctrine_sub", title: line ? `${st.name}が「${LINE_BY_ID[line].ja}」を副流派に加えた` : `${st.name}が副流派をやめた`, participants: [{ entityId: st.id, role: "state" }], effects: [{ targetId: st.id, property: "military.doc.sub", before: old, after: line ?? null }], facts: { lostTiers: lost }, provenance });
  recompute(ctx, st); return { ok: true, cost, lost, eventId: ev?.eventId ?? null };
}
/** 経験値の月次の加算（stepMilitary から）。訓練（平時）・戦争（1 国あたり）・同盟国の戦争の観察 */
export function xpStep(ctx, st) { const { civ } = ctx; if (!st.military) return; let n = (st.army ?? 0) > 0 ? 0.1 : 0; n += Math.min(2, st.warIds?.length ?? 0) * 1.0; let obs = 0; for (const a of Object.values(civ.wcde?.alliances?.items ?? {})) if (a.active && a.members.includes(st.id)) for (const m of a.members) if (m !== st.id && civ.states[m]?.warIds?.length) obs += 0.2; n += Math.min(0.6, obs); gainXp(st, n); }
function recompute(ctx, st) {
  const M = st.military, ind = effective(ctx.civ, st, "perCapita"), wTech = (has(st, "bronze_weapons") ? 0.08 : 0) + (has(st, "iron_weapons") ? 0.12 : 0) + (has(st, "steel") ? 0.05 : 0) + (has(st, "gunpowder") ? 0.1 : 0);
  M.equipLevel = clamp(0.15 + 0.35 * clamp(ind / 1.6) + wTech + (st.treasury > 0 ? 0.1 : -0.1) + 0.1 * (st.econ?.investment ?? 0), 0, 1);
  M.readiness = clamp(0.5 * effective(ctx.civ, st, "stability") + 0.3 * (st.treasury >= 0 ? 1 : 0) + 0.2 * (1 - (st.politics ? effective(ctx.civ, st, "fatigue") : 0)), 0, 1);
  const fx = doctrineFx(st), off = fx.off, def = fx.def; M.fx = fx;
  const eqE = effective(ctx.civ, st, "equipLevel"), rdE = effective(ctx.civ, st, "readiness"); // 介入があれば有効値（通常値＋補正）で軍事能力を決める
  const sfx = stateFx(st); st.milBonus = Math.round(clamp(0.35 * (eqE - 0.3) + 0.15 * (rdE - 0.5) + off + sfx.mil, -0.6, 0.6) * 1000) / 1000; st.milDef = Math.round(clamp(def + sfx.def, 0, 0.4) * 1000) / 1000; /* v6.13.0: ドクトリンの守りが増えたので、検証の範囲（0〜0.4）で止める */ // v6.12.0: 役職・国策のバフ
}
/** 月次（3か月ごと）: 総兵力を兵種ごとの人数に分け（自動／手動）、装備・練度・軍事能力を更新 */
export function stepMilitary(ctx) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (!civ.options.wcde || mi % 3 !== 0) return;
  for (const st of Object.values(civ.states)) {
    if (!st.alive) continue; const M = (st.military ??= initMilitary()); M.orbat ??= { mode: "auto" }; if (!M.doc || M.special?.length || M.v6180 == null) { migrateDoctrine(st, M.doc?.line ? null : doctrineInfo(ctx, st)); M.v6180 = 1; } if (M.confusion > 0) M.confusion = Math.max(0, M.confusion - 3);
    xpStep(ctx, st); // v7.9.x: 経験値（訓練・戦争・同盟国の観察）
    if (!st.player && M.doc?.line && !M.doc.sub && tierOf(st) >= 6 && mi % 60 === 0 && st.treasury >= 250) { const c = chooseLine(ctx, st, M.doc.line), main = M.doc.line; let pick = null; for (const l of LINES) { if (l.id === main) continue; const v = c.scores[l.id]; if (v >= c.scores[main] - 0.4 && (!pick || v > pick.v + 1e-9)) pick = { id: l.id, v }; } if (pick) setSubLine(ctx, st, pick.id, { provenance: "simulation" }); } // 副流派: 主流派から大きく離れない、次点の系統
    if (!st.player && !M.doc?.line && mi % 12 === 0) { const c = chooseLine(ctx, st); switchLine(ctx, st, c.id, { free: true, why: c.why }); } // v7.9.x: 系統は、取得の競争（防御に寄る行動が勝ちやすい）にまかせず、国の事情から先に決める
    if (!st.player && M.doc?.line) { // v7.9.x: 平時は 3 年ごと（浅いうち）、戦時は負け越していれば 1 年ごとに、国ごとの個性・同盟国・敵の流派から見直す（決定的。理由は M.doc.why）
      const calm = mi % 36 === 0 && tierOf(st) <= 3 && st.warIds.length === 0, war = mi % 12 === 0 && tierOf(st) <= 8 && st.warIds.length > 0;
      if (calm || war) { const c = chooseLine(ctx, st, M.doc.line); if (c.id !== M.doc.line && (calm || c.scores[c.id] - c.scores[M.doc.line] >= 0.15)) switchLine(ctx, st, c.id, { free: tierOf(st) <= 3, why: c.why }); } }
    recompute(ctx, st);
    if (M.shares) { M.shares = null; } // 旧版の配分（比率）は使わない
    if (M.orbat.mode === "manual") { const keep = Object.fromEntries(Object.entries(M.orbat.target ?? {}).filter(([k]) => UNIT_TYPES[k]?.need(st, ctx))); if (!Object.keys(keep).length) M.orbat = { mode: "auto" }; else M.orbat.target = keep; } // 使えなくなった兵種は、指定から外れる
    const roster = rosterOf(ctx, st), old = new Map(M.units.map((u) => [u.kind, u])), next = [];
    for (const [k, heads] of Object.entries(roster)) {
      if (!(heads > 0.05)) continue; const u = old.get(k) ?? { id: ids.next("unit"), kind: k, name: unitName(st, k), since: mi };
      u.name = unitName(st, k); u.service = serviceOf(k);
      u.size = Math.round(heads * 10) / 10; u.equip = Math.round(clamp(effective(ctx.civ, st, "equipLevel") + (k === "firearms" ? 0.1 : k === "cavalry" ? 0.03 : k === "armor" || k === "fighter" ? 0.06 : 0)) * 100) / 100; u.readiness = Math.round(effective(ctx.civ, st, "readiness") * 100) / 100; next.push(u);
    }
    M.units = next; M.armyBasis = st.army; // 部隊は、この時点の総兵力の配分（兵力はその後の月で変わる）
  }
}
/** 兵種ごとの人数の設定（プレイヤー・創造主の命令）。mode: "auto" なら自動。"manual" なら heads={兵種: 人数}。費用は、変わった人数の 0.1% */
export function setOrbat(ctx, st, { mode, heads }) {
  const M = (st.military ??= initMilitary());
  if (mode === "auto") { M.orbat = { mode: "auto" }; stepMilitaryNow(ctx, st); return { ok: true, cost: 0 }; }
  if (mode !== "manual") return { ok: false, reason: "mode は auto か manual" };
  const v = validateTarget(ctx, st, heads); if (!v.ok) return v;
  const cur = Object.fromEntries(M.units.map((u) => [u.kind, u.size])); let diff = 0; for (const k of new Set([...Object.keys(cur), ...Object.keys(v.target)])) diff += Math.abs((v.target[k] ?? 0) - (cur[k] ?? 0));
  const cost = Math.round(diff * 0.0005 * 10) / 10; if (st.treasury < cost) return { ok: false, reason: `再編の費用 ${cost} が足りない` };
  st.treasury -= cost; M.orbat = { mode: "manual", target: v.target }; stepMilitaryNow(ctx, st); return { ok: true, cost };
}
/** 旧版の命令（配分の比率）。人数へ換算して手動にする */
export function reorganize(ctx, st, shares) {
  const sum = Object.values(shares).reduce((a, b) => a + b, 0); if (Math.abs(sum - 1) > 0.01) return { ok: false, reason: "配分の合計は 1" };
  for (const [k, v] of Object.entries(shares)) { if (!UNIT_KINDS[k]) return { ok: false, reason: `未知の部隊 ${k}` }; if (!(v >= 0)) return { ok: false, reason: "配分は 0 以上" }; if (v > 0 && !UNIT_KINDS[k].need(st, ctx)) return { ok: false, reason: `${UNIT_KINDS[k].ja}は今の技術・地理では編制できない` }; }
  const heads = Object.fromEntries(Object.entries(shares).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(st.army * v)]));
  return setOrbat(ctx, st, { mode: "manual", heads });
}
function stepMilitaryNow(ctx, st) { const mi = ctx.civ.monthIndex; const prev = ctx.civ.monthIndex; ctx.civ.monthIndex = mi - (mi % 3); try { const states = ctx.civ.states; const keep = Object.values(states).filter((s) => s !== st).map((s) => [s, s.alive]); for (const [s] of keep) s.alive = false; stepMilitary(ctx); for (const [s, a] of keep) s.alive = a; } finally { ctx.civ.monthIndex = prev; } }
