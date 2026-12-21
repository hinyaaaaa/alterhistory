// v6.1.0 M7: 創造主の災厄。仕様 §10.3。
//   ・創造主が任意の時点で、世界規模または地域規模の大きな災厄を起こせる。名称・理由は任意（原因の説明が無くてもよい）。人口の最大 95% まで失われる規模を指定できる。
//   ・これは世界の中の抽象的な出来事で、現実の災害・攻撃・破壊の手段や方法は扱わない（「何が起きたか」ではなく「どれだけの人が失われ、世界がどう反応するか」だけを持つ）。
//   ・創造主の行為は台帳（civ.wcde.catastrophes）に残し、世界の中の結果は事実の出来事（kind: catastrophe）として別に残す（理由の注釈は事実の側へ出さない）。
//   ・発生後は人口・軍・安定・文化の緊張・収容力へ即座に反映され、そこから生産・財政・交易・軍事は通常の計算で伝播する。発生前の状態へは戻さない。
//   ・乱数は ctx.rng を使わず、(historySeed, 月, 災厄ID, 集団) のハッシュから導く（他の領域の乱数を動かさない。保存・復元後も同じ結果）。
import { makeEvent } from "../civ/events.js";
import { hashSeed } from "../civ/civ-state.js";
import { distKm } from "../civ/states.js";
import { planRecovery, collapseStates, recordRuins, scheduleCollapse } from "./rebirth.js";
import { catastropheForget } from "../civ/tech.js";
import { keeperSet, applyAftermath, checkAftermathArgs, autoSeverity, religionCountFor } from "./aftermath.js";

export const MAX_MORTALITY = 1, MIN_MORTALITY = 0.01, NAME_MAX = 40, REASON_MAX = 200;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), r3 = (x) => Math.round(x * 1000) / 1000, fin = (x) => typeof x === "number" && Number.isFinite(x);
export const catastrophesOf = (civ) => (civ.wcde.catastrophes ??= []);
const U = (civ, ...p) => hashSeed(civ.historySeed, "catastrophe", ...p) / 4294967296;

/** 検証だけ（何も変えない）。{ ok, plan } または { ok:false, error } */
export function planCatastrophe(w, { name = "", reason = "", mortality, recoveryYears = null, recoveryMonths = null, traces = true, severity = null, religionCount = null }) {
  // v6.19.0: 災厄は世界全体だけ。復活までは年数で決める（人口は、その年 ±30 年で戻る）。
  // v7.3.0: 100% でも世界は作り直さない。人口は 1〜2% まで減り（生き残りが散らばる）、国々は順に崩壊し、技術は多くが失われる。そこから技術がぽつぽつと戻り、新しい国が生まれる。歴史は消えない
  const fail = (error) => ({ ok: false, error });
  if (typeof name !== "string" || name.trim().length > NAME_MAX) return fail(`災厄の名前は ${NAME_MAX} 文字までの文字列です`);
  if (typeof reason !== "string" || reason.length > REASON_MAX) return fail(`理由の注釈は ${REASON_MAX} 文字までの文字列です`);
  if (!fin(mortality) || mortality < MIN_MORTALITY || mortality > MAX_MORTALITY) return fail(`人口の損失の割合は ${MIN_MORTALITY * 100}〜${MAX_MORTALITY * 100}% で指定してください`);
  const years = fin(recoveryYears) ? recoveryYears : fin(recoveryMonths) ? recoveryMonths / 12 : 100; if (!(years >= 1 && years <= 20000)) return fail("復活までの年数は 1〜20000 年で指定してください");
  const bad = checkAftermathArgs({ severity, religionCount }); if (bad) return fail(bad); // v7.12: 壊れ方（制度・記憶・都市・土地）と、生まれる宗教の数（1〜3）。指定しなければ損失から自動
  const sev = severity ? Object.fromEntries(Object.entries(severity).map(([k, v]) => [k, Math.round(v * 100) / 100])) : null;
  return { ok: true, plan: { severity: sev, religionCount: religionCount ?? null, name: name.trim(), reason: reason.trim(), scope: "world", cell: null, radius: null, mortality: r3(mortality), recoveryMonths: Math.round(years * 12), recoveryYears: Math.round(years), annihilation: mortality >= 1, traces: traces !== false } };
}

/** 災厄を起こす。台帳に記録し、人口などへ結果を反映し、世界の事実の出来事を 1 件残す。{ ok, id, dead, groups, states } */
export function createCatastrophe(w, args) {
  const p = planCatastrophe(w, args); if (!p.ok) return p; const { civ, world } = w, pl = p.plan, ctx = w.sim.ctx, mi = civ.monthIndex, id = ctx.ids.next("catastrophe"), name = pl.name || "名もなき災厄";
  const base = new Map(Object.entries(civ.groups).map(([k, g]) => [k, g.pop]));
  const hit = [], cs = null;
  for (const gid of Object.keys(civ.groups).sort()) { const g = civ.groups[gid]; let k = 1; if (pl.scope === "region") { const d = distKm(world, cs, g.cell); if (d > pl.radius) continue; k = 1 - 0.6 * (d / pl.radius); } hit.push([g, k]); }
  const keepers = keeperSet(civ), before = Object.values(civ.groups).reduce((a, g) => a + g.pop, 0); let dead = 0; const states = new Map(), effects = [];
  for (const [g, k] of hit) {
    const jitter = 0.98 + 0.02 * U(civ, id, g.id, "j"), frac = pl.annihilation ? (U(civ, id, g.id, "ref") < 0.07 ? 0.9 + 0.06 * U(civ, id, g.id, "r2") : 0.985 + 0.014 * U(civ, id, g.id, "r3")) : clamp(pl.mortality * k * jitter, 0, MAX_MORTALITY), b = g.pop, a = Math.max(Math.min(b, 5), b * (1 - frac)); /* 5 人未満へは落とさない（集団の消滅は人口の通常の処理に任せ、首都の集団が突然消えて国家の整合が崩れるのを避ける） */ // 集団ごとの損失は指定値を超えない（世界全体で最大 95%）
    g.pop = a; dead += b - a; g.capMult = r3(Math.min(g.capUntil > mi ? g.capMult : 1, clamp(1 - 0.7 * frac, pl.annihilation ? 0.5 : 0.25, 1))); g.capUntil = Math.max(g.capUntil ?? 0, mi + pl.recoveryMonths);
    for (const c of g.cohorts ?? []) c.tension = clamp((c.tension ?? 0) + 0.3 * frac);
    if (g.stateId) { const e = states.get(g.stateId) ?? { b: 0, a: 0, frac: 0, n: 0 }; e.b += b; e.a += a; states.set(g.stateId, e); }
  }
  const touched = []; for (const [sid, e] of [...states].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const st = civ.states[sid]; if (!st?.alive) continue; const f = e.b ? 1 - e.a / e.b : 0, sb = st.stability; st.pop = Math.max(0, st.pop - (e.b - e.a)); st.army = Math.max(0, st.army * (1 - f)); st.stability = clamp(pl.annihilation ? 0.04 : st.stability - 0.3 * f); st.treasury -= Math.max(0, st.treasury) * 0.15 * f; // 軍・安定・国庫へ。生産・交易は人口から通常の計算で伝播する
    touched.push(sid); effects.push({ targetId: sid, property: "pop", before: Math.round(e.b), after: Math.round(e.a) }, { targetId: sid, property: "stability", before: r3(sb), after: r3(st.stability) });
  }
  const total = before > 0 ? dead / before : 0; let forgot = 0, scheduled = 0, collapsed;
  if (pl.annihilation) { // v7.3.0: 人口は自然に増えて戻る（強制の回復はしない）。技術は忘れ、国は順に崩壊する。旧世界の都市は遺跡として残る
    for (const [g] of hit) forgot += catastropheForget(civ, g, keepers.has(g.id)); // 担い手のいる集団は、失う技術が「書物に残る」
    civ.wcde.darkAge = { from: mi, until: mi + 12 * Math.round(40 + 20 * U(civ, id, "dark")), id }; const ruins = recordRuins(w); civ.wcde.ruins = [...(civ.wcde.ruins ?? []), ...ruins.map((r, i) => ({ ...r, id: `ruin${(civ.wcde.ruins?.length ?? 0) + i + 1}` }))].slice(0, 200);
    for (const st of Object.values(civ.states)) if (st.alive) { st.army = Math.max(0, st.army * 0.02); st.treasury = Math.min(st.treasury, 0); }
    collapsed = collapseStates(ctx, id); scheduled = scheduleCollapse(ctx, id);
  } else { planRecovery(civ, id, base, pl.recoveryMonths); collapsed = collapseStates(ctx, id); }
  const label = pl.scope === "world" ? "世界を" : "ある地域を";
  const ev = makeEvent(civ, ctx.ids, { kind: "catastrophe", title: pl.annihilation ? `大災厄「${name}」が世界を襲った（人口の約 ${Math.round(total * 1000) / 10}% が失われた。国々は崩れ、多くの技術が忘れられていく）` : `大災厄「${name}」が${label}襲った（人口の約 ${Math.round(total * 100)}% が失われた）`, participants: touched.slice(0, 8).map((s) => ({ entityId: s, role: "affected" })), location: cs != null ? { cell: cs } : null, effects: effects.slice(0, 16), facts: { catastropheId: id, scope: pl.scope, mortality: r3(total), dead: Math.round(dead) }, provenance: "creator" });
  catastrophesOf(civ).push({ id, at: mi, name, reason: pl.reason, scope: pl.scope, center: cs, radiusKm: pl.radius, mortality: pl.mortality, recoveryMonths: pl.recoveryMonths, authority: "creator_intervention", recoveryYears: pl.recoveryYears, severity: pl.severity ?? autoSeverity(total), religionCount: pl.religionCount ?? religionCountFor(total), result: { dead: Math.round(dead), share: r3(total), groups: hit.length, states: touched.length, collapsed: collapsed.length, scheduled, forgot } });
  const aft = applyAftermath(w, { id, name, pl, hit, base, total, keepers, ev }); const led = catastrophesOf(civ)[catastrophesOf(civ).length - 1]; led.result.forgot += aft.forgot; led.result.recorded = aft.recorded; led.result.lost = aft.lost.scripts + aft.lost.books + aft.lost.schools + aft.lost.monuments; forgot += aft.forgot; // v7.12: 技術の選別・文字・聖典・学校・建造物・文化・土地・生まれる宗教の予定
  ctx._byState = null; return { ok: true, id, dead: Math.round(dead), share: r3(total), groups: hit.length, states: touched.length, collapsed: collapsed.length, scheduled, forgot, religions: aft.count, recorded: aft.recorded };
}

/** 構造の検査（記録の整合のみ。因果的に奇妙でもよい） */
export function checkCatastrophes(civ) {
  const errs = [], L = civ.wcde?.catastrophes; if (!L) return errs; const ids = new Set();
  for (const r of L) { if (ids.has(r.id)) errs.push(`災厄 ${r.id} が重複`); ids.add(r.id); if (!fin(r.mortality) || r.mortality > MAX_MORTALITY || r.mortality < 0) errs.push(`災厄 ${r.id} の損失の割合が範囲外`); if (!fin(r.result?.share) || r.result.share > MAX_MORTALITY + 1e-9) errs.push(`災厄 ${r.id} の結果が範囲外`); }
  return errs;
}
