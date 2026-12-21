// v7.12 M2: 宗教の教義を、国家の小さな補正（st.relFx）と、聖地・巡礼路（r.sites）に結ぶ。年に 1 回（12 か月ごと）だけ数え直す。
//   ・効果は国の信者の割合で重みづけた合計に、上限をかける（魔法 magic.js と同じ流儀）。上限は RELFX_CAP。
//   ・国教は 1.0 倍、公認の宗教は 0.5 倍、国教や公認があるときのその他は 0.25 倍、国教も公認も無いときは 0.6 倍。
//   ・statefx.js が st.relFx / st.litFx / st.cntFx / st.matFx を読み、既存の上限（安定度 ±0.08 など）の内側で足す。ここでは決まった値を保存するだけで、状態の正本は書き換えない。
import { dominant } from "../civ/cohorts.js";

export const RELFX_CAP = Object.freeze({ stab: [-0.04, 0.03], tax: [-0.02, 0.04], mil: [-0.06, 0.06], tech: [-0.08, 0.08], pop: 0.03, fac: 0.06 });
const clamp = (v, [a, b]) => (v < a ? a : v > b ? b : v), cl1 = (v, m) => (v < -m ? -m : v > m ? m : v), r4 = (x) => Math.round(x * 10000) / 10000;
const OTHERS_K = Object.freeze({ "黙認する": 0.7, "活動を制限する": 1, "禁じる": 1.3 });

/** 国ごとの宗教の効果（純関数）。shares: Map(宗教ID→信者の割合), holy: 国の中にある聖地の巡礼の義務を持つ宗教の聖地の数 */
export function relFxOf(civ, st, shares, holy = 0) {
  const official = !!st.stateReligion || (st.recognizedReligions?.length ?? 0) > 0, mult = (rid) => (st.stateReligion?.id === rid ? 1 : st.recognizedReligions?.includes(rid) ? 0.5 : official ? 0.25 : 0.6);
  let stab = 0, tax = 0, mil = 0, tech = 0, pop = 0, clergy = 0, merchants = 0, commoners = 0;
  for (const [rid, sh] of shares) {
    const d = civ.religions[rid]?.doctrine; if (!d) continue; const e = sh * mult(rid), P = d.precepts;
    tech += e * (d.learning === "encourage" ? 0.05 : d.learning === "restrict" ? -0.05 : 0);
    mil += e * (d.war === "holy_war" ? 0.06 : d.war === "pacifist" ? -0.06 : d.war === "defensive" ? 0.01 : 0);
    stab += e * (d.secular === "theocracy" ? 0.01 : 0) + e * (d.war === "pacifist" ? 0.005 : 0);
    tax += e * ((P.includes("alms") ? 0.01 : 0) - (P.includes("no_usury") ? 0.005 : 0));
    pop += e * ((P.includes("asceticism") ? -0.03 : 0) + (P.includes("polygyny") ? 0.03 : 0) + (P.includes("monogamy") ? -0.005 : 0) + (P.includes("fasting") ? -0.005 : 0));
    clergy += e * (d.secular === "theocracy" ? 0.06 : d.secular === "separate" ? -0.03 : 0.01);
    merchants += e * (P.includes("no_usury") ? -0.04 : 0); commoners += e * (P.includes("alms") ? 0.015 : 0);
  }
  const sr = st.stateReligion ? civ.religions[st.stateReligion.id]?.doctrine : null;
  if (sr) { const share = shares.get(st.stateReligion.id) ?? 0, minor = Math.max(0, 1 - share); stab -= 0.04 * sr.exclusivity * minor * (OTHERS_K[st.stateReligion.others] ?? 0.7); if (st.stateReligion.clergy === "国が任命する") clergy -= 0.02; }
  tax += Math.min(0.03, holy * 0.01);
  const fac = { clergy: r4(cl1(clergy, RELFX_CAP.fac)), merchants: r4(cl1(merchants, RELFX_CAP.fac)), commoners: r4(cl1(commoners, RELFX_CAP.fac)) };
  return { stab: r4(clamp(stab, RELFX_CAP.stab)), tax: r4(clamp(tax, RELFX_CAP.tax)), mil: r4(clamp(mil, RELFX_CAP.mil)), tech: r4(clamp(tech, RELFX_CAP.tech)), pop: r4(cl1(pop, RELFX_CAP.pop)), fac };
}
const isZero = (f) => !f.stab && !f.tax && !f.mil && !f.tech && !f.pop && !f.fac.clergy && !f.fac.merchants && !f.fac.commoners;

/** 年次: 聖地・巡礼路の更新と、国ごとの効果の数え直し */
export function stepReligionFx(ctx) {
  const { civ, world } = ctx, mi = civ.monthIndex, groups = Object.values(civ.groups); if (!civ.options.wcde) return;
  const per = new Map(), by = new Map(); // 国→{tot, rel: Map}、宗教→集団
  for (const g of groups) {
    if (!(g.pop > 0)) continue; const d = dominant(g); if (d.religionId) { const a = by.get(d.religionId) ?? []; a.push(g); by.set(d.religionId, a); }
    if (!g.stateId) continue; let e = per.get(g.stateId); if (!e) per.set(g.stateId, (e = { tot: 0, rel: new Map() })); e.tot += g.pop;
    for (const c of g.cohorts) if (c.religionId) e.rel.set(c.religionId, (e.rel.get(c.religionId) ?? 0) + g.pop * c.share);
  }
  // 聖地: 創始の地に加え、信者が多い大きな集落（離れたもの）を最大 2 つ。巡礼の義務をもつ宗教は、聖地につながる街道を巡礼路とする
  const settleAt = new Map(); for (const s of Object.values(civ.settlements)) if (!settleAt.has(s.cell)) settleAt.set(s.cell, s);
  const holyOwner = new Map(); // 聖地の集落ID → [宗教ID]
  const dist = (a, b) => Math.hypot(world.cell.lat[a] - world.cell.lat[b], world.cell.lon[a] - world.cell.lon[b]) * (180 / Math.PI); // 度（セルの緯度・経度はラジアン）
  for (const r of Object.values(civ.religions).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!r.doctrine) continue; const gs = by.get(r.id); r.sites ??= { holy: [], pilgrimRoutes: [], festivals: [] };
    const holy = r.holyCell != null ? [r.holyCell] : [];
    if (gs && gs.length >= 6) for (const g of gs.slice().sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1))) { if (holy.length >= 3) break; const c = g.settlementId ? civ.settlements[g.settlementId]?.cell : null; if (c == null || holy.some((h) => h === c || dist(h, c) < 6)) continue; holy.push(c); }
    r.sites.holy = holy;
    if (r.doctrine.precepts.includes("pilgrimage")) for (const c of holy) { const s = settleAt.get(c); if (s) (holyOwner.get(s.id) ?? holyOwner.set(s.id, []).get(s.id)).push(r.id); }
    else r.sites.pilgrimRoutes = [];
  }
  if (holyOwner.size && Array.isArray(civ.roads)) {
    const routes = new Map(); for (const road of civ.roads) for (const end of [road.a, road.b]) { const o = holyOwner.get(end); if (o) for (const rid of o) (routes.get(rid) ?? routes.set(rid, []).get(rid)).push(road); }
    for (const [rid, rs] of [...routes].sort((a, b) => (a[0] < b[0] ? -1 : 1))) civ.religions[rid].sites.pilgrimRoutes = rs.sort((a, b) => a.cost - b.cost || (a.id < b.id ? -1 : 1)).slice(0, 8).map((x) => x.id);
    for (const rid of [...by.keys()]) { const r = civ.religions[rid]; if (r?.doctrine?.precepts.includes("pilgrimage") && !routes.has(rid) && r.sites) r.sites.pilgrimRoutes = []; }
  }
  const holyIn = new Map(); // 国→聖地（巡礼の義務をもつ宗教で、信者が 5% 以上）の数
  for (const [sid, e] of per) for (const [rid, pop] of e.rel) { const r = civ.religions[rid]; if (!r?.doctrine?.precepts.includes("pilgrimage") || pop / e.tot < 0.05) continue; for (const c of r.sites?.holy ?? []) { const s = settleAt.get(c); const g = s ? civ.groups[s.groupId] : null; if (g?.stateId === sid) holyIn.set(sid, (holyIn.get(sid) ?? 0) + 1); } }
  for (const st of Object.values(civ.states)) {
    if (!st.alive) { if (st.relFx) delete st.relFx; continue; } const e = per.get(st.id); if (!e || !(e.tot > 0)) { if (st.relFx) delete st.relFx; continue; }
    const shares = new Map(); for (const [rid, p] of e.rel) shares.set(rid, p / e.tot); const f = relFxOf(civ, st, shares, holyIn.get(st.id) ?? 0);
    if (isZero(f)) { if (st.relFx) delete st.relFx; } else { f.at = mi; st.relFx = f; }
  }
}
