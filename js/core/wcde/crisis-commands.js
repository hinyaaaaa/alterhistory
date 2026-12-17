// v7.9.x M3 命令（追加）。commands.js の末尾から registerCrisisCommands を呼ぶ。docs/CRISIS_API.md
//   危機: crisis.open／crisis.demand.set／crisis.escalate／crisis.respond／crisis.backdown／crisis.mobilize／crisis.mediate／crisis.view／crisis.list／crisis.tension
//   約束: guarantee.give／guarantee.revoke／neutrality.declare／pact.secret.sign／secret.list／alliance.breach
//   戦争中: war.separatePeace／war.truce／war.contribution／call.bid
import { atWarWith } from "../civ/diplomacy.js";
import { openCrisis, setDemands, escalate, respondUltimatum, backdown, mobilize, mediate, crisesOf, crisisView, tensionOf, isActiveCrisis, CRISIS_STAGES } from "./crisis.js";
import { giveGuarantee, revokeGuarantee, declareNeutrality, signSecret, secretsVisibleTo, crisisX } from "./guarantee.js";
import { separatePeace, truceWar, contributionOf, makeBid, ledgerOf } from "./wardiplo.js";
import { alliancesOf, leaveAlliance } from "./war-alliance.js";
import { sideOf } from "./war-core.js";

export function registerCrisisCommands(defineCommand, A) {
  const P = [A.PLAYER], PQ = [A.PLAYER, A.ADMIN, A.CREATOR];
  const st = (w, c) => w.civ.states[c.stateId], crisis = (w, c) => w.civ.wars && crisesOf(w.civ)[c.crisisId];
  const need = (w, c) => { const s = st(w, c); if (!s?.alive) return { error: "国が見つかりません" }; const k = crisis(w, c); if (!k) return { error: "危機が見つかりません" }; return { s, k }; };
  const out = (r, w, extra = {}) => (r.ok ? { ok: true, result: { ...extra, ...r, crisis: r.crisis ? crisisView(w.sim.ctx, r.crisis) : undefined } } : { ok: false, error: r.error });
  defineCommand("crisis.open", { authorities: P, control: true, apply: (w, c) => { const a = st(w, c), b = w.civ.states[c.target]; const r = openCrisis(w.sim.ctx, a, b, { why: c.why ?? "", provenance: "player" }); return out(r, w); } });
  defineCommand("crisis.demand.set", { authorities: P, control: true, apply: (w, c) => { const n = need(w, c); if (n.error) return { ok: false, error: n.error }; if (n.k.a !== n.s.id) return { ok: false, error: "要求する側だけが設定できる" }; return out(setDemands(w.sim.ctx, n.k, { primary: c.primary ?? [], secondary: c.secondary ?? [], months: c.months ?? null }), w); } });
  defineCommand("crisis.escalate", { authorities: P, control: true, apply: (w, c) => { const n = need(w, c); if (n.error) return { ok: false, error: n.error }; return out(escalate(w.sim.ctx, n.k, { by: n.s.id }), w); } });
  defineCommand("crisis.respond", { authorities: P, control: true, apply: (w, c) => { const n = need(w, c); if (n.error) return { ok: false, error: n.error }; if (n.k.b !== n.s.id) return { ok: false, error: "最後通牒を受けた側だけが答えられる" }; if (!["accept", "reject"].includes(c.choice)) return { ok: false, error: "choice は accept / reject" }; return out(respondUltimatum(w.sim.ctx, n.k, c.choice), w); } });
  defineCommand("crisis.backdown", { authorities: P, control: true, apply: (w, c) => { const n = need(w, c); if (n.error) return { ok: false, error: n.error }; return out(backdown(w.sim.ctx, n.k, n.s.id), w); } });
  defineCommand("crisis.mobilize", { authorities: P, control: true, apply: (w, c) => { const n = need(w, c); if (n.error) return { ok: false, error: n.error }; if (!["partial", "full"].includes(c.level ?? "partial")) return { ok: false, error: "level は partial / full" }; return out(mobilize(w.sim.ctx, n.k, n.s.id, c.level ?? "partial"), w); } });
  defineCommand("crisis.mediate", { authorities: P, control: true, apply: (w, c) => { const n = need(w, c); if (n.error) return { ok: false, error: n.error }; return out(mediate(w.sim.ctx, n.k, n.s.id), w); } });
  defineCommand("crisis.view", { authorities: PQ, mutates: false, phases: ["running"], apply: (w, c) => { const k = crisis(w, c); return k ? { ok: true, result: crisisView(w.sim.ctx, k) } : { ok: false, error: "危機が見つかりません" }; } });
  defineCommand("crisis.list", { authorities: PQ, mutates: false, phases: ["running"], apply: (w, c) => { let ks = Object.values(crisesOf(w.civ)); if (!c.all) ks = ks.filter(isActiveCrisis); if (c.stateId) ks = ks.filter((k) => k.a === c.stateId || k.b === c.stateId || k.blocs.a.includes(c.stateId) || k.blocs.b.includes(c.stateId)); return { ok: true, result: { stages: CRISIS_STAGES, list: ks.map((k) => crisisView(w.sim.ctx, k)) } }; } });
  defineCommand("crisis.tension", { authorities: PQ, mutates: false, phases: ["running"], apply: (w, c) => { const a = st(w, c), b = w.civ.states[c.target]; if (!a?.alive || !b?.alive) return { ok: false, error: "国が見つかりません" }; return { ok: true, result: tensionOf(w.sim.ctx, a, b) }; } });
  // ---- 約束
  defineCommand("guarantee.give", { authorities: P, control: true, apply: (w, c) => { const r = giveGuarantee(w.sim.ctx, st(w, c), w.civ.states[c.target], { provenance: "player" }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  defineCommand("guarantee.revoke", { authorities: P, control: true, apply: (w, c) => { const r = revokeGuarantee(w.sim.ctx, c.guaranteeId, { by: c.stateId }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  defineCommand("neutrality.declare", { authorities: P, control: true, apply: (w, c) => { const r = declareNeutrality(w.sim.ctx, st(w, c), { provenance: "player" }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  defineCommand("pact.secret.sign", { authorities: P, control: true, apply: (w, c) => { const r = signSecret(w.sim.ctx, st(w, c), w.civ.states[c.target], { kind: c.kind ?? "alliance", enemy: c.enemy ?? null, provenance: "player" }); return r.ok ? { ok: true, result: { secret: r.secret } } : { ok: false, error: r.error }; } });
  defineCommand("secret.list", { authorities: PQ, mutates: false, phases: ["running"], apply: (w, c) => ({ ok: true, result: { list: secretsVisibleTo(w.civ, c.stateId ?? null, { all: !!c.all }) } }) });
  defineCommand("alliance.breach", { authorities: P, control: true, apply: (w, c) => { const s = st(w, c), al = alliancesOf(w.civ).items[c.allianceId]; if (!s?.alive || !al?.active || !al.members.includes(s.id)) return { ok: false, error: "同盟が見つかりません" }; s.credibility = Math.max(0, Math.round(((s.credibility ?? 0.7) - 0.1) * 100) / 100); leaveAlliance(w.sim.ctx, al, s, { why: "条約を破棄して離脱した" }); return { ok: true, result: { left: al.id } }; } });
  // ---- 戦争中の外交
  defineCommand("war.separatePeace", { authorities: P, control: true, apply: (w, c) => { const war = w.civ.wars[c.warId]; if (!war) return { ok: false, error: "戦争がありません" }; const r = separatePeace(w.sim.ctx, war, c.stateId); return r.ok ? { ok: true, result: { warId: war.id } } : { ok: false, error: r.error }; } });
  defineCommand("war.truce", { authorities: P, control: true, apply: (w, c) => { const war = w.civ.wars[c.warId]; if (!war) return { ok: false, error: "戦争がありません" }; if (c.stateId !== war.aggressor && c.stateId !== war.defender) return { ok: false, error: "当事国だけが休戦できる" }; const r = truceWar(w.sim.ctx, war, c.months ?? 12); return r.ok ? { ok: true, result: { truce: r.truce } } : { ok: false, error: r.error }; } });
  defineCommand("war.contribution", { authorities: PQ, mutates: false, phases: ["running"], apply: (w, c) => { const war = w.civ.wars[c.warId]; if (!war) return { ok: false, error: "戦争がありません" }; const ids = [...war.sides.a, ...war.sides.d]; return { ok: true, result: { list: ids.map((id) => ({ id, name: w.civ.states[id]?.name, side: sideOf(war, id), ...contributionOf(w.sim.ctx, war, id) })) } }; } });
  defineCommand("call.bid", { authorities: P, control: true, apply: (w, c) => { const war = w.civ.wars[c.warId]; if (!war) return { ok: false, error: "戦争がありません" }; const r = makeBid(w.sim.ctx, war, c.stateId, c.target, c.offer ?? {}); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  defineCommand("call.ledger", { authorities: PQ, mutates: false, phases: ["running"], apply: (w, c) => ({ ok: true, result: { list: ledgerOf(w.civ, c.warId ?? null) } }) });
  void atWarWith; void crisisX;
}
