// V5-M5: 国家の行動レジストリ。AI もプレイヤーも「同じ候補生成・同じ実行」を通る（候補生成と手動操作の等価性）。
// 行動 = { key, domain, label, enabled, candidates(ctx, st, env) → 候補[], execute(ctx, st, cand) → {ok, error?, effects[]} }
// 候補 = { key, target, opt, factors（欲求ごとの評価 -1〜1）, eligible, reason }。国家の personality と戦略で重みづけして AI が選ぶ。
import { NODE } from "./techtree.js";
import { makeEvent } from "./events.js";
import { TECH, adoptable, touchAdopted, stateCan, gateReason, ACTION_CAP, TREATY_CAP, POLITY_CAP, learnByAnnexation } from "./tech.js";
import { byState, neighborGroups } from "./spatial.js";
import { foundSettlement } from "./population.js";
import { POLITY } from "./states.js";
import { retitle } from "../wcde/domains/naming.js";
import { neighborStates, strength, treatyBetween, atWarWith, signTreaty, endTreaty, declareWar, endWar, adjustRel, TREATY, rematchCooldown } from "./diplomacy.js";
import { dominant } from "./cohorts.js";
import { grievance } from "./interpret.js";
import { institutionCandidates, institutionExecute } from "./magic.js";
import { recentDisasterLoad, disasterMemory } from "./disaster.js";
import { moveCapitalTo } from "./settlements.js";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const cand = (key, f, o = {}) => ({ key, target: o.target ?? null, opt: o.opt ?? null, factors: f, eligible: o.eligible ?? true, reason: o.reason ?? null, label: o.label ?? null });
const bad = (key, reason, o = {}) => cand(key, {}, { ...o, eligible: false, reason });
const r3 = (x) => Math.round(x * 1000) / 1000;
const eff = (list, st, property, before, after) => { list.push({ targetId: st.id, property, before: typeof before === "number" ? Math.round(before * 1000) / 1000 : before, after: typeof after === "number" ? Math.round(after * 1000) / 1000 : after }); };
const spend = (st, n) => (st.treasury >= n ? ((st.treasury -= n), true) : false);

/** 観測（1回の評価につき1つ作る） */
export function observe(ctx, st) {
  const { civ } = ctx, gs = byState(ctx).get(st.id) ?? [], nb = neighborStates(ctx, st).map((i) => civ.states[i]).filter(Boolean);
  let tens = 0; for (const g of gs) { let t = 0; for (const c of g.cohorts) if (c.tension > t) t = c.tension; tens += t * g.pop; }
  const my = strength(civ, st), nbs = nb.map((o) => ({ st: o, pop: o.pop, strength: strength(civ, o), rel: st.relations[o.id] ?? 0, atWar: atWarWith(civ, st, o), treaties: { na: !!treatyBetween(civ, st, o, "nonaggression"), al: !!treatyBetween(civ, st, o, "alliance"), tr: !!treatyBetween(civ, st, o, "trade") } }));
  const techs = Object.keys(st.techAdopted).length, lag = nbs.length ? clamp((nbs.reduce((s, n) => s + Object.keys(n.st.techAdopted).length, 0) / nbs.length - techs) / 6) : 0;
  const myBase = st.pop * 0.005 * (0.5 + st.stability) * (my / (st.army + 1e-9) || 1) * (1 + st.defense * 0.5), maxThreat = nbs.reduce((m, n) => Math.max(m, n.strength / (myBase + 1)), 0); // 脅威は、自分の動員の程度に左右されない基準の戦力と比べる（動員→脅威が下がる→解除の往復を避ける）
  const seaNbs = ctx.warOps ? ctx.warOps.seaTargets(ctx, st).map((o) => ({ st: o, pop: o.pop, strength: strength(civ, o), rel: st.relations[o.id] ?? 0, atWar: atWarWith(civ, st, o), sea: true, treaties: { na: !!treatyBetween(civ, st, o, "nonaggression"), al: !!treatyBetween(civ, st, o, "alliance"), tr: !!treatyBetween(civ, st, o, "trade") } })) : [];
  return { gs, nbs, seaNbs, pop: st.pop, my, tension: st.pop ? tens / st.pop : 0, treasuryNeed: clamp(1 - st.treasury / (st.pop * 0.02 + 50)), techLag: lag, threat: clamp((maxThreat - 0.8) / 2), atWar: st.warIds.length > 0, mi: civ.monthIndex };
}
const free = (ctx, id) => ctx.civ.states[id];

export const ACTIONS = [
  { key: "set_tax", domain: "finance", label: "税率の調整", enabled: true,
    candidates(ctx, st, e) { const t = st.policy.tax, out = []; if (t < Math.min(0.4, st.politics?.taxCeiling ?? 0.4)) out.push(cand("set_tax", { prosperity: 0.9 * e.treasuryNeed, stability: -0.4 - e.tension }, { opt: "up", label: "増税" })); else out.push(bad("set_tax", "税率が上限", { opt: "up" })); if (t > 0.03) out.push(cand("set_tax", { stability: 0.2 + 0.7 * e.tension, prosperity: -0.3 * e.treasuryNeed }, { opt: "down", label: "減税" })); else out.push(bad("set_tax", "税率が下限", { opt: "down" })); return out; },
    execute(ctx, st, c) { const ef = [], b = st.policy.tax, a = r3(clamp(b + (c.opt === "up" ? 0.05 : -0.05), 0.02, 0.4)); st.policy.tax = a; eff(ef, st, "policy.tax", b, a); return { ok: true, effects: ef, title: c.opt === "up" ? "増税" : "減税" }; } },
  { key: "adopt_tech", domain: "tech", label: "技術の採用", enabled: true,
    candidates(ctx, st, e) { const cache = (ctx.civ.adoptCache ??= {}), hit = cache[st.id]; /* v6: 保存対象（civ）に技術のキーだけを置く。ctx に置くと保存・復元で計算の時点がずれ、未来が変わる */ const keys = hit && e.mi - hit.mi < 12 ? hit.keys : (cache[st.id] = { mi: e.mi, keys: adoptable(ctx, st, e.gs).map((t) => t.key) }, cache[st.id].keys); const list = keys.map((k) => TECH[k]).filter(Boolean); return list.filter((t) => st.techAdopted[t.key] == null).slice(0, 3).map((t) => { const cost = t.tier * 15; return st.treasury >= cost ? cand("adopt_tech", { tech: 0.3 + 0.12 * t.tier + e.techLag * 0.4, prosperity: 0.15, prestige: 0.05 * t.tier }, { opt: t.key, label: `${t.name}を採用` }) : bad("adopt_tech", "財政が足りない", { opt: t.key }); }); },
    execute(ctx, st, c) { const t = TECH[c.opt]; if (!t || st.techAdopted[t.key] != null) return { ok: false, error: "採用できない技術" }; if (!spend(st, t.tier * 15)) return { ok: false, error: "財政が足りない" }; st.techAdopted[t.key] = ctx.civ.monthIndex; touchAdopted(st); return { ok: true, kind: "tech_institutionalized", silent: NODE[t.key]?.rec === false /* v7.1.0: 新しい項目（500 項目のうち主要でないもの）の採用は、年表に 1 件ずつ残さない */, why: `技術「${t.name}」の採用条件がそろい、費用（国庫 ${t.tier * 15}）を払えた`, effects: [{ targetId: st.id, property: `techAdopted.${t.key}`, before: null, after: ctx.civ.monthIndex }], title: `${t.name}を採用` }; } },
  { key: "change_polity", domain: "institution", label: "政体の変更", enabled: true,
    candidates(ctx, st) { const a = st.techAdopted, out = [], p = st.polity, n = st.pop;
      if (p === "tribal") out.push(n >= 2000 && stateCan(ctx.civ, st, "polity:chiefdom") ? cand("change_polity", { stability: 0.3, prestige: 0.2 }, { opt: "chiefdom" }) : bad("change_polity", n < 2000 ? "人口が足りない" : gateReason(ctx.civ, st, "polity:chiefdom"), { opt: "chiefdom" }));
      if (p === "chiefdom" || p === "theocracy") { out.push(stateCan(ctx.civ, st, "polity:kingdom") && n >= 15000 ? cand("change_polity", { stability: 0.3, prestige: 0.4 }, { opt: "kingdom" }) : bad("change_polity", n < 15000 ? "人口が足りない" : gateReason(ctx.civ, st, "polity:kingdom"), { opt: "kingdom" })); if (p === "chiefdom") out.push(stateCan(ctx.civ, st, "polity:republic") && n >= 15000 && st.policy.tolerance > 0.5 ? cand("change_polity", { stability: 0.25, culture: 0.2 }, { opt: "republic" }) : bad("change_polity", gateReason(ctx.civ, st, "polity:republic") ?? "人口と寛容が足りない", { opt: "republic" })); }
      if (p === "kingdom") out.push(stateCan(ctx.civ, st, "polity:empire") && n >= 150000 ? cand("change_polity", { stability: 0.2, prestige: 0.6, expansion: 0.2 }, { opt: "empire" }) : bad("change_polity", n < 150000 ? "人口が足りない" : gateReason(ctx.civ, st, "polity:empire"), { opt: "empire" })); return out; },
    execute(ctx, st, c) { const ok = POLITY[c.opt]; if (!ok) return { ok: false, error: "未知の政体" }; { const gr = gateReason(ctx.civ, st, POLITY_CAP[c.opt]); if (gr) return { ok: false, error: gr }; } const ef = []; eff(ef, st, "polity", st.polity, c.opt); st.polity = c.opt; st.interpDirty = true; const rt = retitle(st, c.opt); if (rt) { eff(ef, st, "name", st.name, rt.name); st.name = rt.name; st.nameBase = rt.base; } /* v6.2.0: 国号の称号も政体に合わせて改まる */ return { ok: true, facts: { stateId: st.id, polity: c.opt, ...(rt ? { name: rt.name } : {}) }, effects: ef, title: `政体を${POLITY[c.opt]}へ${rt ? `（国号は${rt.name}）` : ""}` }; } },
  { key: "designate_heir", domain: "leader", label: "継承者の指名", enabled: true,
    candidates(ctx, st) { return st.leader.heir ? [bad("designate_heir", "すでに指名済み")] : [cand("designate_heir", { stability: 0.35 })]; },
    execute(ctx, st) { if (st.leader.heir) return { ok: false, error: "すでに指名済み" }; st.leader.heir = true; return { ok: true, effects: [{ targetId: st.id, property: "leader.heir", before: false, after: true }] }; } },
  { key: "encourage_settlement", domain: "population", label: "定住・入植の奨励", enabled: true,
    candidates(ctx, st) { return st.boostUntil > ctx.civ.monthIndex ? [bad("encourage_settlement", "奨励中")] : st.treasury >= 30 ? [cand("encourage_settlement", { prosperity: 0.3, expansion: 0.25 })] : [bad("encourage_settlement", "財政が足りない")]; },
    execute(ctx, st) { if (!spend(st, 30)) return { ok: false, error: "財政が足りない" }; st.boostUntil = ctx.civ.monthIndex + 60; return { ok: true, effects: [{ targetId: st.id, property: "boostUntil", before: null, after: st.boostUntil }] }; } },
  { key: "set_mobilization", domain: "mobilization", label: "動員", enabled: true,
    candidates(ctx, st, e) { const want = e.atWar || e.threat > 0.7 ? 0.15 : e.threat > 0.4 ? 0.05 : 0; // 脅威に応じた望ましい水準へ（行ったり来たりしない）
      return [0, 0.05, 0.15].filter((v) => v !== st.policy.mobilization).map((v) => cand("set_mobilization", v === want ? { security: 0.5, prosperity: v < st.policy.mobilization ? 0.2 : -0.1 } : { security: -0.3 }, { opt: String(v), label: `動員率${v}` })); },
    execute(ctx, st, c) { const v = Number(c.opt); if (!(v >= 0 && v <= 0.15)) return { ok: false, error: "動員率が範囲外" }; const ef = []; eff(ef, st, "policy.mobilization", st.policy.mobilization, v); st.policy.mobilization = v; return { ok: true, effects: ef }; } },
  { key: "build_fortification", domain: "military", label: "要塞の整備", enabled: true,
    candidates(ctx, st, e) { if (st.techAdopted.fortification == null) return [bad("build_fortification", "城壁の技術を採用していない")]; if (st.defense >= 0.5) return [bad("build_fortification", "整備済み")]; return st.treasury >= 40 ? [cand("build_fortification", { security: 0.3 + e.threat * 0.6 })] : [bad("build_fortification", "財政が足りない")]; },
    execute(ctx, st) { if (st.techAdopted.fortification == null) return { ok: false, error: "城壁の技術がない" }; if (!spend(st, 40)) return { ok: false, error: "財政が足りない" }; const ef = []; eff(ef, st, "defense", st.defense, Math.min(0.5, st.defense + 0.1)); st.defense = Math.min(0.5, st.defense + 0.1); return { ok: true, effects: ef }; } },
  { key: "plan_conquest", domain: "war", label: "征服の計画", enabled: true,
    candidates(ctx, st, e) { if (st.campaign) return [bad("plan_conquest", "別の計画が進行中")]; if (e.mi - (st.lastWarEnd ?? -999) < 180) return [bad("plan_conquest", "戦争の疲弊から回復していない")]; return [...e.nbs, ...(e.seaNbs ?? [])].filter((n) => !n.atWar && !n.treaties.na && !n.treaties.al && !(st.lastWarWith?.[n.st.id] != null && e.mi - st.lastWarWith[n.st.id] < rematchCooldown(ctx.civ.date.year))).map((n) => { const ratio = (e.my + 1) / (n.strength + 1); const gr = grievance(ctx.civ, st, n.st.id); return ratio >= 1.3 ? cand("plan_conquest", { expansion: clamp((ratio - 1) / 2) - 0.1 * st.warIds.length + 0.35 * gr + (st.flags?.revancheReady != null && (st.grudges?.[n.st.id] ?? 0) > 0 ? 0.3 : 0) - 0.1 * (ctx.character?.affinity ? ctx.character.affinity(st, n.st) : 0), prestige: 0.1 + 0.3 * gr, stability: -0.2, prosperity: -0.3 }, { target: n.st.id, label: `${n.st.name}の征服` }) : bad("plan_conquest", "戦力が足りない", { target: n.st.id }); }); },
    execute(ctx, st, c) { const t = free(ctx, c.target); if (!t?.alive) return { ok: false, error: "相手が存在しない" }; if (st.campaign) return { ok: false, error: "別の計画が進行中" }; st.campaign = { kind: "conquest", target: t.id, stage: "prepare", startedAt: ctx.civ.monthIndex, deadline: ctx.civ.monthIndex + 60, warId: null }; return { ok: true, effects: [{ targetId: st.id, property: "campaign", before: null, after: `conquest:${t.id}` }], title: `${t.name}の征服を計画`, targetId: t.id }; } },
  { key: "declare_war", domain: "war", label: "宣戦", enabled: true,
    candidates() { return []; }, // AI は「征服の計画」の手順として行う。プレイヤーは対象を指定して実行できる
    execute(ctx, st, c) { const t = free(ctx, c.target); if (!t?.alive || t.id === st.id) return { ok: false, error: "相手が存在しない" }; if (atWarWith(ctx.civ, st, t)) return { ok: false, error: "すでに交戦中" }; if (treatyBetween(ctx.civ, st, t, "nonaggression") || treatyBetween(ctx.civ, st, t, "alliance")) return { ok: false, error: "条約があるため宣戦できない（先に破棄する）" }; if (!(ctx.warOps ? ctx.warOps.canReach(ctx, st, t) : neighborStates(ctx, st).includes(t.id))) return { ok: false, error: ctx.warOps ? "陸で接しておらず、海からも届かない" : "隣接していない" }; { const r = t.player && !st.player ? ctx.decisions?.warIncoming(ctx, st, t, c) : null; if (r) return r; } /* v6.12.0: 担当国への宣戦は、受けて立つか・要求をのむかを決断する */ const w = declareWar(ctx, st, t, { decisionId: c.decisionId, provenance: c.provenance }); if (st.campaign?.target === t.id) { st.campaign.stage = "war"; st.campaign.warId = w.id; } return { ok: true, effects: [], warId: w.id, silent: true, targetId: t.id }; } },
  { key: "sue_for_peace", domain: "war", label: "講和", enabled: true,
    candidates(ctx, st) { return st.warIds.map((i) => ctx.civ.wars[i]).filter((w) => st.player || !ctx.negotiate?.peaceWorth || ctx.negotiate.peaceWorth(ctx, st, w)).map((w) => { const mine = w.sides.a.includes(st.id) ? w.score : -w.score; return cand("sue_for_peace", { security: clamp(-mine / 50) + 0.1, stability: 0.2 }, { target: w.id, label: "講和" }); }); },
    execute(ctx, st, c) { const w = ctx.civ.wars[c.target]; if (!w || w.status !== "active" || !st.warIds.includes(w.id)) return { ok: false, error: "その戦争は進行中ではない" }; { const r = ctx.negotiate?.peace(ctx, st, w, c); if (r) return r; } /* v6: 講和は専用の手続き（受諾されたときだけ終わる） */ endWar(ctx, w, "negotiated"); return { ok: true, effects: [], silent: true, targetId: w.id }; } },
  { key: "sign_treaty", domain: "diplomacy", label: "条約の締結", enabled: true,
    candidates(ctx, st, e) { const out = []; for (const n of e.nbs) { if (n.atWar) continue; for (const type of ["nonaggression", "alliance", "trade"]) { const have = type === "nonaggression" ? n.treaties.na : type === "alliance" ? n.treaties.al : n.treaties.tr; if (have) continue; if (grievance(ctx.civ, st, n.st.id) > 0.5) { out.push(bad("sign_treaty", "歴史的な恨みが深い", { target: n.st.id, opt: type })); continue; } if (n.rel < -20 || (type === "alliance" && n.rel < 10)) { out.push(bad("sign_treaty", "関係が良くない", { target: n.st.id, opt: type })); continue; } const af = ctx.character?.affinity ? ctx.character.affinity(st, n.st) : 0; /* v7.5.1: 信仰・文化・政体・恨みの相性が、条約の望ましさを動かす */ const f = type === "trade" ? { prosperity: 0.35 + 0.15 * af } : type === "nonaggression" ? { security: 0.2 + clamp(n.strength / (e.my + 1) - 0.8) * 0.5 + 0.1 * af } : { security: 0.3 + e.threat * 0.5 + 0.2 * af, prestige: 0.15 + 0.1 * af }; if (!st.player && ctx.negotiate?.worthProposing && !ctx.negotiate.worthProposing(ctx, st, n.st, type)) continue; /* v6.20.1: 結べない・断られる提案は出さない（毎月の「不成立」の記録を積まない） */ out.push(cand("sign_treaty", f, { target: n.st.id, opt: type, label: `${n.st.name}と${TREATY[type].ja}` })); } } return out; },
    execute(ctx, st, c) { const t = free(ctx, c.target); if (!t?.alive || !TREATY[c.opt]) return { ok: false, error: "相手または条約の種類が不正" }; if (atWarWith(ctx.civ, st, t)) return { ok: false, error: "交戦中の相手とは結べない" }; if (treatyBetween(ctx.civ, st, t, c.opt)) return { ok: false, error: "すでに結んでいる" }; { const r = ctx.negotiate?.treaty(ctx, st, t, c.opt, c); if (r) return r; } /* v6: 提案 → 相手の評価 → 再検証 → 締結 */ const rel = st.relations[t.id] ?? 0; if (rel < -20 || (c.opt === "alliance" && rel < 10)) return { ok: false, error: "相手との関係が十分でなく、受け入れられなかった", diplomacyFailure: true, targetId: t.id }; signTreaty(ctx, c.opt, st, t, { decisionId: c.decisionId, provenance: c.provenance }); return { ok: true, effects: [], silent: true, targetId: t.id }; } },
  { key: "break_treaty", domain: "diplomacy", label: "条約の破棄", enabled: true,
    candidates(ctx, st) { if (st.player) return ctx.civ.activeTreatyIds.map((i) => ctx.civ.treaties[i]).filter((x) => x.active && (x.a === st.id || x.b === st.id)).map((x) => cand("break_treaty", { expansion: 0, prestige: -0.5 }, { target: x.id })); /* 担当国は、結んでいる条約をいつでも破棄できる（AI は征服の準備のときだけ） */ const camp = st.campaign; if (!camp || camp.stage !== "prepare") return []; const t = treatyBetween(ctx.civ, st, free(ctx, camp.target), "nonaggression"); return t ? [cand("break_treaty", { expansion: 0.3, prestige: -0.5 }, { target: t.id })] : []; },
    execute(ctx, st, c) { const t = ctx.civ.treaties[c.target]; if (!t?.active || (t.a !== st.id && t.b !== st.id)) return { ok: false, error: "その条約は有効ではない" }; endTreaty(ctx, t, "破棄された", st.id); adjustRel(st, ctx.civ.states[t.a === st.id ? t.b : t.a], -30); return { ok: true, effects: [], silent: true, targetId: t.id }; } },
  { key: "impose_sanctions", domain: "sanctions", label: "経済制裁", enabled: true,
    candidates(ctx, st, e) { return e.nbs.filter((n) => !n.atWar && n.rel < -10 && !(n.st.sanctions[st.id] > e.mi)).map((n) => cand("impose_sanctions", { security: 0.15, prestige: 0.2, prosperity: -0.15 }, { target: n.st.id, label: `${n.st.name}へ制裁` })); },
    execute(ctx, st, c) { const t = free(ctx, c.target); if (!t?.alive) return { ok: false, error: "相手が存在しない" }; t.sanctions[st.id] = ctx.civ.monthIndex + 36; adjustRel(st, t, -15); return { ok: true, effects: [{ targetId: t.id, property: `sanctions.${st.id}`, before: null, after: t.sanctions[st.id] }], targetId: t.id }; } },
  { key: "covert_op", domain: "covert", label: "秘密工作", enabled: true,
    candidates(ctx, st, e) { return e.nbs.filter((n) => !n.atWar && n.rel < 0 && st.treasury >= (ctx.covert?.cost?.(st) ?? 25)).map((n) => cand("covert_op", { expansion: 0.15, security: 0.15, prestige: -0.1 }, { target: n.st.id, label: `${n.st.name}への工作` })); },
    execute(ctx, st, c) { const t = free(ctx, c.target); if (!t?.alive) return { ok: false, error: "相手が存在しない" };
      if (ctx.covert) { /* v7.5.1: 工作は、担当国と同じ仕組み（資金援助・報道・武器の供与・候補者の擁立・軍との接触）。何をするかは国の性格と相手の体制で決まる */ const r = ctx.covert.run(st, t); if (!r.ok) return { ok: false, error: r.error ?? "工作できなかった" }; return r.success ? { ok: true, effects: [], targetId: t.id, title: r.exposed ? "秘密工作が成功（露見）" : "秘密工作が成功" } : { ok: false, error: "工作が発覚した", diplomacyFailure: true, targetId: t.id }; }
      if (!spend(st, 25)) return { ok: false, error: "財政が足りない" }; const p = 0.35 + (st.techAdopted.writing != null ? 0.1 : 0) + (st.techAdopted.administration != null ? 0.1 : 0);
      if (ctx.rng() < p) { const b = t.stability; t.stability = Math.max(0, t.stability - 0.08); return { ok: true, effects: [{ targetId: t.id, property: "stability", before: Math.round(b * 1000) / 1000, after: Math.round(t.stability * 1000) / 1000 }], targetId: t.id, title: "秘密工作が成功" }; }
      adjustRel(st, t, -20); return { ok: false, error: "工作が発覚した", diplomacyFailure: true, targetId: t.id }; } },
  { key: "suppress_unrest", domain: "rebellion", label: "不満の鎮圧", enabled: true,
    candidates(ctx, st, e) { return st.treasury >= 20 ? [cand("suppress_unrest", { stability: 0.5 * e.tension + (st.stability < 0.45 ? 0.4 : 0), culture: -0.1 })] : [bad("suppress_unrest", "財政が足りない")]; },
    execute(ctx, st, c, ) { if (!spend(st, 20)) return { ok: false, error: "財政が足りない" }; const ef = []; for (const g of byState(ctx).get(st.id) ?? []) for (const co of g.cohorts) co.tension *= 0.8; eff(ef, st, "stability", st.stability, Math.min(1, st.stability + 0.06)); st.stability = Math.min(1, st.stability + 0.06); return { ok: true, effects: ef }; } },
  { key: "grant_autonomy", domain: "rebellion", label: "自治の容認", enabled: true,
    candidates(ctx, st, e) { return st.policy.autonomy >= 1 ? [bad("grant_autonomy", "最大")] : [cand("grant_autonomy", { stability: 0.6 * e.tension, culture: 0.2, prestige: -0.1 })]; },
    execute(ctx, st) { const ef = [], b = st.policy.autonomy; st.policy.autonomy = r3(clamp(b + 0.2)); eff(ef, st, "policy.autonomy", b, st.policy.autonomy); for (const g of byState(ctx).get(st.id) ?? []) for (const c of g.cohorts) c.tension *= 0.85; return { ok: true, effects: ef }; } },
  { key: "promote_culture", domain: "culture", label: "同化政策", enabled: true,
    candidates(ctx, st, e) { return st.policy.assimilation >= 1 ? [bad("promote_culture", "最大")] : [cand("promote_culture", { culture: 0.45, stability: -0.3 * e.tension })]; },
    execute(ctx, st) { const ef = [], b = st.policy.assimilation; st.policy.assimilation = r3(clamp(b + 0.2)); eff(ef, st, "policy.assimilation", b, st.policy.assimilation); return { ok: true, effects: ef }; } },
  { key: "set_tolerance", domain: "religion", label: "宗教政策", enabled: true,
    candidates(ctx, st, e) { const t = st.policy.tolerance; return [t < 1 ? cand("set_tolerance", { stability: 0.4 * e.tension, culture: -0.1 }, { opt: "up", label: "寛容" }) : bad("set_tolerance", "最大", { opt: "up" }), t > 0 ? cand("set_tolerance", { culture: 0.3, stability: -0.3 * e.tension }, { opt: "down", label: "国教の強化" }) : bad("set_tolerance", "最小", { opt: "down" })]; },
    execute(ctx, st, c) { const ef = [], b = st.policy.tolerance, a = r3(clamp(b + (c.opt === "up" ? 0.2 : -0.2))); st.policy.tolerance = a; eff(ef, st, "policy.tolerance", b, a); return { ok: true, effects: ef }; } },
  { key: "found_city", domain: "territory", label: "都市の建設", enabled: true,
    candidates(ctx, st, e) { return e.gs.filter((g) => !g.settlementId && (g.subsistence === "agriculture" || g.subsistence === "fishing") && g.pop >= 250).sort((a, b) => b.pop - a.pop).slice(0, 2).map((g) => cand("found_city", { prosperity: 0.3, expansion: 0.25 }, { target: g.id })); },
    execute(ctx, st, c) { const g = ctx.civ.groups[c.target]; if (!g || g.stateId !== st.id || g.settlementId || g.pop < 250 || g.subsistence === "forage" || g.subsistence === "pastoral") return { ok: false, error: "その集団では建設できない" }; const s = foundSettlement(ctx.world, ctx.civ, ctx.ids, g), ev = ctx.civ.events.at(-1); ev.provenance = c.provenance ?? "simulation"; ev.decisionId = c.decisionId ?? null; return { ok: true, effects: [], silent: true, targetId: s.id }; } },
  { key: "annex_group", domain: "territory", label: "周辺集団の編入", enabled: true,
    candidates(ctx, st, e) { const out = []; for (const g of e.gs) for (const o of neighborGroups(ctx, g)) { const t = ctx.civ.groups[o]; if (t && !t.stateId && !t.player && t.pop < st.pop) out.push(cand("annex_group", { expansion: 0.45, prosperity: 0.1 }, { target: o })); } const seen = new Set(); return out.filter((c) => !seen.has(c.target) && seen.add(c.target)).slice(0, 3); },
    execute(ctx, st, c) { const t = ctx.civ.groups[c.target]; if (!t || t.stateId || t.player) return { ok: false, error: "その集団は編入できない" }; if (!spend(st, 20)) return { ok: false, error: "財政が足りない" }; t.stateId = st.id; learnByAnnexation(ctx, st, t); return { ok: true, facts: { stateId: st.id, cell: t.cell }, effects: [{ targetId: t.id, property: "stateId", before: null, after: st.id }], targetId: t.id, title: "周辺の集団を編入" }; } },
  { key: "move_capital", domain: "city", label: "遷都", enabled: true,
    candidates(ctx, st, e) { const cap = ctx.civ.groups[st.capitalGroupId], big = e.gs.reduce((a, b) => (b.pop > (a?.pop ?? 0) ? b : a), null); return big && cap && big.id !== cap.id && big.pop > cap.pop * 2 ? [cand("move_capital", { stability: 0.2, prestige: 0.15 }, { target: big.id })] : []; },
    execute(ctx, st, c) { const g = ctx.civ.groups[c.target]; if (!g || g.stateId !== st.id) return { ok: false, error: "その集団は国内にない" }; const ef = []; eff(ef, st, "capitalGroupId", st.capitalGroupId, g.id); st.capitalGroupId = g.id; moveCapitalTo(ctx, st, g); /* v7.0.0: その集団の最大の集落が首都になる */ return { ok: true, effects: ef, targetId: g.id }; } },
  { key: "reconcile", domain: "peace", label: "和解", enabled: true,
    candidates(ctx, st, e) { return e.nbs.filter((n) => !n.atWar && n.rel < -20 && st.treasury >= 15).map((n) => cand("reconcile", { security: 0.3 + 0.3 * grievance(ctx.civ, st, n.st.id), prestige: 0.1 }, { target: n.st.id })); },
    execute(ctx, st, c) { const t = free(ctx, c.target); if (!t?.alive) return { ok: false, error: "相手が存在しない" }; if (!spend(st, 15)) return { ok: false, error: "財政が足りない" }; adjustRel(st, t, 25); return { ok: true, effects: [], targetId: t.id, title: "和解の使節" }; } },
  // 後続マイルストーンで有効にする行動（登録だけして、候補は出さない）
  { key: "disaster_relief", domain: "disaster", label: "災害救済", enabled: true,
    candidates(ctx, st, e) { const load = recentDisasterLoad(ctx.civ, st, 18); if (load <= 0) return []; return st.treasury >= 30 ? [cand("disaster_relief", { stability: 0.6 * load + 0.2, prosperity: 0.3 * load, culture: 0.1 }, {})] : [bad("disaster_relief", "財政が足りない")]; },
    execute(ctx, st) { if (!spend(st, 30)) return { ok: false, error: "財政が足りない" }; const ef = []; let n = 0; for (const g of byState(ctx).get(st.id) ?? []) if (g.capUntil > ctx.civ.monthIndex && g.capMult < 1) { g.capMult = Math.min(1, Math.round((g.capMult + 0.2) * 1000) / 1000); for (const c of g.cohorts) c.tension *= 0.85; n++; } eff(ef, st, "stability", st.stability, Math.min(1, st.stability + 0.02 + 0.01 * Math.min(n, 3))); st.stability = Math.min(1, st.stability + 0.02 + 0.01 * Math.min(n, 3)); return { ok: true, effects: ef, title: `災害の救済（${n}集団）` }; } },
  { key: "build_granary", domain: "disaster", label: "備蓄・治水の整備", enabled: true,
    candidates(ctx, st) { const mem = disasterMemory(ctx.civ, st); if ((st.resilience ?? 0) >= 0.5) return [bad("build_granary", "整備済み")]; if (st.treasury < 40) return [bad("build_granary", "財政が足りない")]; return [cand("build_granary", { stability: 0.9 * Math.min(1, mem), security: 0.4 * Math.min(1, mem), prosperity: 0.1 * Math.min(1, mem) }, {})]; }, // 過去の災害の記憶が強い国ほど備える
    execute(ctx, st) { if ((st.resilience ?? 0) >= 0.5) return { ok: false, error: "整備済み" }; if (!spend(st, 40)) return { ok: false, error: "財政が足りない" }; const ef = [], b = st.resilience ?? 0; st.resilience = Math.round(Math.min(0.5, b + 0.1) * 1000) / 1000; eff(ef, st, "resilience", b, st.resilience); return { ok: true, effects: ef, title: "備蓄・治水の整備" }; } },
  { key: "magic_institution", domain: "magic", label: "魔法制度", enabled: true, candidates: (ctx, st, e) => (ctx.civ.options.magic === false ? [] : institutionCandidates(ctx, st, e, cand, bad)), execute: (ctx, st, c) => institutionExecute(ctx, st, c) },
  { key: "nuclear_program", domain: "nuclear", label: "核計画", enabled: false, disabledReason: "核は技術「核」の採用後（後続）", candidates: () => [], execute: () => ({ ok: false, error: "未実装" }) },
];
// v6: 行動は後から登録できる（WCDE の新領域の行動）。AI もプレイヤー命令も同じレジストリを通る
export const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.key, a]));
export function registerAction(def) { if (ACTION[def.key]) return; ACTIONS.push(def); ACTION[def.key] = def; }
// v6.1.0 M3: 行動の利用条件は技術ツリーの caps から導く（候補の生成も、命令の実行も、同じ表を通る。UI のボタンの表示条件もここ）
for (const a of ACTIONS) {
  const cap = ACTION_CAP[a.key]; if (!cap || a.enabled === false) continue; const c0 = a.candidates, x0 = a.execute;
  a.requires = cap; a.candidates = (ctx, st, e) => { const r = gateReason(ctx.civ, st, cap); return r ? [bad(a.key, r)] : c0(ctx, st, e); }; a.execute = (ctx, st, c) => { const r = gateReason(ctx.civ, st, cap); return r ? { ok: false, error: r } : x0(ctx, st, c); };
}
{ const sg = ACTION.sign_treaty, c0 = sg.candidates, x0 = sg.execute; sg.candidates = (ctx, st, e) => c0(ctx, st, e).map((c) => { const r = gateReason(ctx.civ, st, TREATY_CAP[c.opt]); return r && !c.blocked ? bad("sign_treaty", r, { target: c.target, opt: c.opt }) : c; }); sg.execute = (ctx, st, c) => { const r = gateReason(ctx.civ, st, TREATY_CAP[c.opt]); return r ? { ok: false, error: r } : x0(ctx, st, c); }; }
/** 国家が今できる行動とその理由（UI のボタンの有効・無効の表示に使う。caps の欠けがあれば理由つき） */
export const actionGate = (civ, st, key) => { const a = ACTION[key]; if (!a) return { ok: false, reason: "未知の行動" }; const cap = ACTION_CAP[a.key]; const r = cap ? gateReason(civ, st, cap) : null; return r ? { ok: false, reason: r } : { ok: true, reason: null }; };
// v6.1.0 M4: 歴史資料に残すのは意味のある結果だけ。連続値の小さな調整（税率・動員・政策の傾き・救済・備蓄など）は、個別の出来事にしない
const RECORDED = new Set(["adopt_tech", "change_polity", "build_fortification", "plan_conquest", "declare_war", "sue_for_peace", "sign_treaty", "break_treaty", "impose_sanctions", "covert_op", "found_city", "annex_group", "move_capital", "reconcile", "grant_autonomy", "nuclear_program"]);
export const isRecordedAction = (key) => RECORDED.has(key);
const ACTION_WHY = { move_capital: "国内に、首都の2倍を超える人口の集団ができた", reconcile: "関係が悪化した隣国がいて、国庫に余裕があった", annex_group: "隣に国に属さない小さな集団がいて、国庫で編入できた", build_fortification: "城壁の技術があり、国庫に余裕があって、防備が整っていなかった", plan_conquest: "自国の戦力が、近隣の相手の1.3倍以上あった", grant_autonomy: "少数の人々の不満が高く、自治を認める余地があった", impose_sanctions: "関係が悪化した近隣国があった", covert_op: "関係の悪い近隣国があり、国庫に余裕があった", break_treaty: "征服の準備を進める相手との不可侵条約が、邪魔になった", found_city: "領内に、農耕か漁で暮らす人口250人以上の、集落のない集団があった" }; // v6.20.1: 候補が成り立つ条件そのもの

/** 行動を実行し、成功なら結果イベントを記録する（AI もプレイヤーもここを通る） */
export function runAction(ctx, st, def, c, { decisionId = null, provenance = "ai" } = {}) {
  const cc = { ...c, decisionId, provenance }, r = def.execute(ctx, st, cc), { civ, ids } = ctx;
  if (!r.ok) { // 失敗した外交（不成立・発覚）は、意味のある結果として個別のイベントに残す（指示書 §7.5・§11.3）
    if (r.diplomacyFailure) { const ev = makeEvent(civ, ids, { kind: "diplomacy_failed", title: `${st.name}の「${def.label}」は不成立（${r.error}）`, participants: [{ entityId: st.id, role: "actor" }, ...(r.targetId ? [{ entityId: r.targetId, role: "target" }] : [])], location: null, effects: [], decisionId, provenance }); return { ok: false, error: r.error, eventIds: [ev.eventId] }; }
    return { ok: false, error: r.error, eventIds: [] };
  }
  let eventId = civ.events.length ? civ.events[civ.events.length - 1].eventId : null;
  if (!r.silent && RECORDED.has(def.key)) { const ev = makeEvent(civ, ids, { kind: r.kind ?? "state_action", title: `${st.name}: ${r.title ?? def.label}`, participants: [{ entityId: st.id, role: "actor" }, ...(r.targetId ? [{ entityId: r.targetId, role: "target" }] : [])], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, effects: r.effects ?? [], facts: r.facts ?? null, provenance, why: r.why ?? ACTION_WHY[def.key] ?? null }); eventId = ev.eventId; }
  return { ok: true, eventIds: [eventId], warId: r.warId ?? null };
}
/** 命令（プレイヤー）用: 候補の一覧から対象・種類が一致するものを探す */
export function findCandidate(ctx, st, def, { target = null, opt = null }) {
  const e = observe(ctx, st), list = def.key === "declare_war" ? [cand("declare_war", {}, { target })] : def.candidates(ctx, st, e);
  return list.find((c) => (c.target ?? null) === (target ?? null) && (c.opt ?? null) === (opt ?? null)) ?? null;
}
