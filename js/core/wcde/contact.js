// v7.12 M5: 交易路・疫病・探検と植民。年に 1 回（12 か月ごと）だけ進める。
//   civ.wcde.contact = { seq, routes:{街道ID→量}, plagues:{id:{…}}, voyages:{id:{…}} }
//   ・交易路: 街道・航路（civ.roads）の両端の集落の規模から、年ごとの流れの量を数える（新しい道は作らない）。国ごとの交易量は st.cntFx.tax（最大 +3%）に出る。
//   ・疫病: 大きな町から興り、街道・航路に沿って広がる。流れの太い道ほど広がり、検疫・公衆衛生の技術で弱まる。集団の人口が 1 年に 25% を超えて減ることはなく、感染した集落は 1〜2 年で治って 40 年のあいだ免疫を持つ。
//   ・探検と植民: 航海の技術をもつ国が、海を渡って遠い土地を見つける（空き地なら新しい土地、すでに人が暮らす別の大陸なら接触）。空き地のときだけ、ときに植民団が上陸し、独立した小さな集団（のちの国の種）が生まれる。
import { makeEvent } from "../civ/events.js";
import { spawnGroup, foundSettlement } from "../civ/population.js";
import { groupStage } from "../civ/settlements.js";
import { nameFor, languageOfGroup } from "./domains/language.js";
import { seeded } from "./domains/religion-doctrine.js";

export const PLAGUE_CAP = Object.freeze({ lossPerYear: 0.25, immuneYears: 40, maxActive: 2 });
export const contactOf = (civ) => ((civ.wcde ??= {}).contact ??= { seq: 0, routes: {}, plagues: {}, voyages: {} });
const R2D = 180 / Math.PI; // セルの緯度・経度はラジアン
const known = (g, ...ks) => ks.some((k) => g?.tech?.known?.[k] != null);

function adjacency(civ, C) {
  const adj = new Map(), S = civ.settlements; C.routes = {};
  for (const r of civ.roads ?? []) { const a = S[r.a], b = S[r.b]; if (!a || !b) continue; const w = Math.sqrt(Math.max(0, a.pop) * Math.max(0, b.pop)) / 1000 * (r.kind === "sea" ? 1.5 : 1); C.routes[r.id] = Math.round(w * 10) / 10; for (const [x, y] of [[r.a, r.b], [r.b, r.a]]) { let l = adj.get(x); if (!l) adj.set(x, (l = [])); l.push({ to: y, w, sea: r.kind === "sea" }); } }
  return adj;
}
const stateOfSettlement = (civ, sid) => { const s = civ.settlements[sid], g = s ? civ.groups[s.groupId] : null; return g?.stateId ? civ.states[g.stateId] : null; };

export function stepContact(ctx) {
  const { civ, ids, world } = ctx, mi = civ.monthIndex; if (!civ.options.wcde) return; const C = contactOf(civ), adj = adjacency(civ, C);
  // ---- 国ごとの交易量
  const vol = new Map(); for (const r of civ.roads ?? []) { const w = C.routes[r.id]; if (!w) continue; for (const e of [r.a, r.b]) { const st = stateOfSettlement(civ, e); if (st) vol.set(st.id, (vol.get(st.id) ?? 0) + w); } }
  for (const st of Object.values(civ.states)) { if (!st.alive) { if (st.cntFx) delete st.cntFx; continue; } const v = vol.get(st.id) ?? 0, tax = Math.min(0.03, 0.005 * Math.log10(1 + v)); if (tax > 0.001) st.cntFx = { ...(st.cntFx ?? {}), tax: Math.round(tax * 10000) / 10000, stab: st.cntFx?.stab ?? 0, at: mi, trade: Math.round(v) }; else if (st.cntFx) { st.cntFx.tax = 0; st.cntFx.trade = 0; } if (st.cntFx && st.cntFx.stab && mi - (st.cntFx.stabAt ?? 0) > 120) st.cntFx.stab = 0; }
  stepPlagues(ctx, C, adj); stepVoyages(ctx, C);
  void world; void ids;
}

function stepPlagues(ctx, C, adj) {
  const { civ, ids } = ctx, mi = civ.monthIndex, S = civ.settlements, active = Object.values(C.plagues).filter((p) => !p.ended);
  // ---- 発生: 大きな町が多い世界で、まれに
  const towns = Object.values(S).filter((s) => s.pop >= 3000).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (active.length < PLAGUE_CAP.maxActive && towns.length >= 30 && (mi / 12) > 400) {
    const rng = seeded("plague", mi, civ.historySeed ?? ""); if (rng() < 0.003 * Math.min(2, towns.length / 150)) {
      let tot = 0; for (const s of towns) tot += s.pop; let x = rng() * tot, o = towns[0]; for (const s of towns) { x -= s.pop; if (x < 0) { o = s; break; } }
      const g = civ.groups[o.groupId], lang = g ? languageOfGroup(g) : null, w = lang && civ.languages[lang] ? nameFor(civ, rng, lang, "person") : null, id = ids.next("plague");
      const p = C.plagues[id] = { id, name: `${w ?? "名もなき"}の疫病`, bornAt: mi, origin: o.id, lethal: Math.round((0.02 + 0.1 * rng()) * 1000) / 1000, spread: Math.round((0.2 + 0.25 * rng()) * 100) / 100, infected: { [o.id]: 1 + Math.floor(rng() * 2) }, immune: {}, dead: 0, hitStates: {}, ended: false };
      const st = stateOfSettlement(civ, o.id); p.eventId = makeEvent(civ, ids, { kind: "plague_began", title: `${o.name}で、${p.name}が広がりはじめた`, participants: [{ entityId: id, role: "plague" }, { entityId: o.id, role: "origin" }, ...(st ? [{ entityId: st.id, role: "state" }] : [])], location: { cell: o.cell }, why: "人と物の行き来が多い大きな町で、病が持ち込まれた" }).eventId; active.push(p);
    }
  }
  for (const p of active.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const rng = seeded(p.id, mi), next = {}, hitNow = new Map(), fade = Math.max(0, 1 - (mi - p.bornAt) / 12 / 20); /* 病は代を重ねると広がる力が落ち、20 年で新しい町には及ばなくなる */ let spreadEvents = Object.keys(p.hitStates).length;
    for (const sid of Object.keys(p.infected).sort()) {
      const s = S[sid]; if (!s) continue; const g = civ.groups[s.groupId]; if (!g) continue; const st = g.stateId ? civ.states[g.stateId] : null;
      const cure = known(g, "quarantine", "med_06", "sanitation") ? 0.5 : known(g, "med_04") ? 0.85 : 1, sp = known(g, "quarantine", "med_06") ? 0.6 : 1, share = 1 / Math.max(1, g.settlementIds?.length ?? 1);
      const loss = Math.min(PLAGUE_CAP.lossPerYear, p.lethal * share * cure * (0.8 + 0.4 * rng())), d = g.pop * loss; if (d > 0 && g.pop - d >= 5) { g.pop -= d; p.dead += d; if (st) { hitNow.set(st.id, (hitNow.get(st.id) ?? 0) + d); st.pop = Math.max(0, (st.pop ?? 0) - d); st.army = Math.max(0, (st.army ?? 0) * (1 - loss * 0.5)); } }
      if (st && loss > 0.05) { (st.flags ??= {}).newFaithAt = mi; st.flags.plagueAt = mi; }
      for (const e of adj.get(sid) ?? []) { if (p.infected[e.to] || next[e.to] || (p.immune[e.to] ?? 0) > mi) continue; const pr = p.spread * sp * (0.3 + 0.7 * Math.min(1, e.w / 30)) * (e.sea ? 1.2 : 1) * fade; if (rng() < pr) next[e.to] = 1 + Math.floor(rng() * 2); }
      for (const sid2 of g.settlementIds ?? []) if (sid2 !== sid && !p.infected[sid2] && !next[sid2] && (p.immune[sid2] ?? 0) <= mi && rng() < p.spread * 0.5 * sp * fade) next[sid2] = 1;
      p.infected[sid] -= 1; if (p.infected[sid] <= 0) { delete p.infected[sid]; p.immune[sid] = mi + 12 * PLAGUE_CAP.immuneYears; }
    }
    for (const k of Object.keys(next)) p.infected[k] = next[k];
    for (const [sid, d] of [...hitNow].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { const st = civ.states[sid]; if (!st?.alive) continue; const first = !p.hitStates[sid]; p.hitStates[sid] = Math.round((p.hitStates[sid] ?? 0) + d); if (first && spreadEvents < 8) { spreadEvents++; makeEvent(civ, ids, { kind: "plague_spread", title: `${p.name}が${st.name}に及んだ`, participants: [{ entityId: p.id, role: "plague" }, { entityId: sid, role: "state" }], location: null, causes: p.eventId ? [{ targetId: p.eventId, relation: "caused_by", basis: "direct" }] : [], why: "街道と航路をつたって、病が広がった" }); } if (st.cntFx) { st.cntFx.stab = -0.01; st.cntFx.stabAt = mi; } else st.cntFx = { stab: -0.01, stabAt: mi, tax: 0, trade: 0, at: mi }; }
    if (!Object.keys(p.infected).length) { p.ended = true; p.endedAt = mi; for (const sid of Object.keys(p.immune)) if (p.immune[sid] <= mi) delete p.immune[sid];
      makeEvent(civ, ids, { kind: "plague_ended", title: `${p.name}が収まった（死者およそ ${Math.round(p.dead).toLocaleString("ja-JP")} 人）`, participants: [{ entityId: p.id, role: "plague" }, ...Object.keys(p.hitStates).slice(0, 6).map((s) => ({ entityId: s, role: "state" }))], location: null, causes: p.eventId ? [{ targetId: p.eventId, relation: "caused_by", basis: "direct" }] : [], facts: { plagueId: p.id, dead: Math.round(p.dead) }, why: "広がる先が尽き、感染した町が治って、免疫が残った" }); }
  }
}

function stepVoyages(ctx, C) {
  const { civ, ids, world } = ctx, mi = civ.monthIndex, cell = world.cell; if (!cell.lat) return;
  const occ = new Set(); for (const g of Object.values(civ.groups)) { occ.add(g.cell); if (Array.isArray(g.cells)) for (const c of g.cells) occ.add(c); }
  const lastBy = {}; for (const v of Object.values(C.voyages)) lastBy[v.stateId] = Math.max(lastBy[v.stateId] ?? -1e9, v.bornAt);
  let n = 0; for (const st of Object.values(civ.states).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!st.alive || n >= 2 || (st.pop ?? 0) < 20000 || mi - (lastBy[st.id] ?? -1e9) < 12 * 30) continue;
    const rng = seeded(st.id, "voyage", mi); if (rng() >= 0.02) continue;
    // 出港する集落: 国の中で、海に面して最も大きく、航海の技術をもつもの
    let port = null, pg = null; for (const g of Object.values(civ.groups)) { if (g.stateId !== st.id || !g.settlementId || !known(g, "navigation", "trans_10")) continue; const s = civ.settlements[g.settlementId]; if (!s || (cell.coastDist?.[s.cell] ?? 9) > 1) continue; if (!port || s.pop > port.pop) { port = s; pg = g; } }
    if (!port || !pg) continue; const lat0 = cell.lat[port.cell], lon0 = cell.lon[port.cell], N = cell.lat.length; let best = null, bs = -1;
    for (let k = 0; k < 90; k++) { const c = Math.floor(rng() * N); if (cell.landWater?.[c] === 0) continue; if (!(cell.fertility?.[c] > 0.15) || (cell.coastDist?.[c] ?? 9) > 1) continue; const d = Math.hypot(cell.lat[c] - lat0, cell.lon[c] - lon0) * R2D; if (d < 6 || d > 50) continue; const far = !cell.continent || cell.continent[c] !== cell.continent[port.cell], free = !occ.has(c); if (!free && !far) continue; if (far === false && d < 14) continue; const sc = cell.fertility[c] + (free ? 0.5 : 0) + 0.2 * rng() - d / 200; if (sc > bs) { bs = sc; best = c; } }
    if (!best) continue; n++; const free = !occ.has(best), lang = languageOfGroup(pg), id = ids.next("voyage"), colonize = free && rng() < 0.55 && pg.pop > 8000, nm = lang && civ.languages[lang] ? nameFor(civ, rng, lang, "place") : null;
    if (!colonize && Object.values(civ.states).some((x) => x.alive && x.techAdopted?.satellites)) continue; // 衛星で地表が分かったあとは、航海での「発見」はない
    const v = C.voyages[id] = { id, stateId: st.id, from: port.id, to: best, bornAt: mi, kind: colonize ? "colony" : "discovery", name: nm };
    const ev = makeEvent(civ, ids, { kind: "voyage", title: free ? `${st.name}の船団が${port.name}を発ち、海の向こうの${nm ? `「${nm}」` : "新しい土地"}に着いた` : `${st.name}の船団が${port.name}を発ち、海の向こうに、人々の暮らす土地${nm ? `「${nm}」` : ""}を見つけた`, participants: [{ entityId: id, role: "voyage" }, { entityId: st.id, role: "state" }, { entityId: port.id, role: "port" }], location: { cell: best }, why: free ? "航海の技術と大きな港がそろい、遠い海岸をめざす船団が出た" : "航海の技術と大きな港がそろい、遠い海岸をめざした船団が、別の人々の土地にたどり着いた" });
    if (colonize) { const pop = Math.round(Math.min(600, pg.pop * 0.02)); const cg = spawnGroup(civ, ids, pg, best, pop); pg.pop -= pop; cg.stateId = null; cg.colony = { from: st.id, at: mi }; occ.add(best); const s = foundSettlement(world, civ, ids, cg, ev.eventId); v.groupId = cg.id; v.settlementId = s?.id ?? null;
      makeEvent(civ, ids, { kind: "colony_founded", title: `${st.name}の植民団が${nm ? `「${nm}」` : "新しい土地"}に上陸し、${s?.name ?? "集落"}を開いた`, participants: [{ entityId: cg.id, role: "colony" }, { entityId: st.id, role: "state" }, ...(s ? [{ entityId: s.id, role: "settlement" }] : [])], location: { cell: best }, causes: [{ targetId: ev.eventId, relation: "caused_by", basis: "direct" }], why: "船団が持ち帰った土地へ、人を送った" }); }
  }
}
