// v7.12 M6: 建築・芸術・世界遺産・食文化。年に 1 回（12 か月ごと）だけ進める。
//   civ.wcde.material = { seq, monuments:{id:{id,kind,stateId,settlementId,cell,name,styleId,religionId,bornAt,state,wonder}}, styles:{id:{id,name,cultureId,traits[],bornAt}}, cuisines:{文化ID→{staple,drink,spice,taboos[],at}} }
//   ・記念建造物: 技術がそろった国が、大きな町に建てる（神殿・城塞・橋・水道・墓所・ドーム）。国教があれば神殿が多く、戒律（偶像の禁止など）で様式が決まる。
//   ・世界遺産: 200 年以上残り、大きな町か聖地にある建造物が、歴史のなかで「遺産」として記録される（世界で最大 40 件）。町が滅べば遺跡になる。
//   ・様式: 文化ごとに、最初の建造物のときに生まれる（名前は文化の言語から）。
//   ・食文化: 文化ごとに、生業・海・交易・宗教の食物の禁忌から決まる。
//   ・効果: 国の威信 st.matFx（安定度 最大 +2%、税収 最大 +1%）。statefx.js が既存の上限の内側で足す。
import { makeEvent } from "../civ/events.js";
import { dominant } from "../civ/cohorts.js";
import { groupStage } from "../civ/settlements.js";
import { nameFor, languageOfGroup } from "./domains/language.js";
import { seeded } from "./domains/religion-doctrine.js";

export const MONUMENT = Object.freeze({ temple: { ja: "神殿", tech: ["masonry", "bld_03"] }, fortress: { ja: "城塞", tech: ["masonry"] }, bridge: { ja: "石橋", tech: ["bld_09"] }, aqueduct: { ja: "水道橋", tech: ["aqueduct"] }, tomb: { ja: "墓所", tech: ["masonry"] }, dome: { ja: "大ドーム", tech: ["bld_07"] } });
export const STYLE_TRAITS = Object.freeze(["重厚な石造", "尖った塔", "丸い屋根", "幾何の文様", "彩色の壁", "簡素で広い", "高い柱", "木と石の混ぜ"]);
export const WONDER_MAX = 40;
export const materialOf = (civ) => ((civ.wcde ??= {}).material ??= { seq: 0, monuments: {}, styles: {}, cuisines: {} });
const known = (g, ks) => ks.some((k) => g?.tech?.known?.[k] != null);

function styleFor(ctx, M, g, st, religion) {
  const c = dominant(g).cultureId; let s = Object.values(M.styles).find((x) => x.cultureId === c); if (s) return s;
  const lang = languageOfGroup(g), rng = seeded(c, "style"), w = lang && ctx.civ.languages[lang] ? nameFor(ctx.civ, rng, lang, "person") : null; if (!w) return null; const id = ctx.ids.next("style"), pool = [...STYLE_TRAITS], traits = [];
  if (religion?.doctrine?.precepts?.includes("aniconic")) traits.push("幾何の文様"); while (traits.length < 2 + Math.floor(rng() * 2)) { const t = pool[Math.floor(rng() * pool.length)]; if (!traits.includes(t)) traits.push(t); }
  s = M.styles[id] = { id, name: `${w}様式`, cultureId: c, traits, bornAt: ctx.civ.monthIndex }; return s;
}
const cuisineOf = (ctx, M, cid, gs) => {
  const civ = ctx.civ, g = gs.slice().sort((a, b) => b.pop - a.pop)[0], sub = g.subsistence, coast = (ctx.world.cell.coastDist?.[g.cell] ?? 9) <= 1, rng = seeded(cid, "cuisine"), rel = civ.religions[dominant(g).religionId]?.doctrine, P = rel?.precepts ?? [];
  const staple = sub === "agriculture" ? ["穀物の粥", "平たいパン", "雑穀の団子", "芋の蒸し物"][Math.floor(rng() * 4)] : sub === "pastoral" ? "乳と肉" : sub === "fishing" || coast ? "魚と貝" : "狩りの肉と木の実";
  const taboos = [P.includes("food_meat") ? "肉" : null, P.includes("food_beast") ? "特定の獣" : null, P.includes("food_drink") ? "酒" : null].filter(Boolean);
  return { staple, drink: taboos.includes("酒") ? "茶や果汁" : sub === "agriculture" ? "醸した酒" : sub === "pastoral" ? "乳の酒" : "水と薬草の湯", spice: Object.keys(civ.wcde.contact?.routes ?? {}).length > 40 ? "遠くから来た香辛料" : "土地の香草", taboos, at: civ.monthIndex };
};

export function stepMaterial(ctx) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (!civ.options.wcde) return; const M = materialOf(civ), groups = Object.values(civ.groups).filter((g) => g.pop > 0 && g.cohorts?.length);
  // ---- 食文化（文化ごと）
  const byCulture = new Map(); for (const g of groups) { const c = dominant(g).cultureId; if (c) (byCulture.get(c) ?? byCulture.set(c, []).get(c)).push(g); }
  for (const [cid, gs] of [...byCulture].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (gs.length >= 2 && (!M.cuisines[cid] || mi - M.cuisines[cid].at >= 12 * 50)) M.cuisines[cid] = cuisineOf(ctx, M, cid, gs);
  // ---- 記念建造物
  const perState = new Map(); for (const m of Object.values(M.monuments)) if (m.state === "standing") perState.set(m.stateId, (perState.get(m.stateId) ?? 0) + 1);
  const built = new Set(Object.values(M.monuments).filter((m) => m.state === "standing").map((m) => m.settlementId));
  for (const st of Object.values(civ.states).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!st.alive || (st.treasury ?? 0) <= 0 || (st.stability ?? 0) < 0.3 || (perState.get(st.id) ?? 0) >= 8) continue; const rng = seeded(st.id, "monument", mi); if (rng() >= 0.02) continue;
    let best = null, bg = null; for (const g of groups) { if (g.stateId !== st.id || !g.settlementId || built.has(g.settlementId)) continue; const s = civ.settlements[g.settlementId], stg = groupStage(civ, g); if (!s || (stg !== "city" && stg !== "town")) continue; if (!best || s.pop > best.pop) { best = s; bg = g; } }
    if (!best) continue; const kinds = Object.keys(MONUMENT).filter((k) => known(bg, MONUMENT[k].tech)); if (!kinds.length) continue;
    const rel = st.stateReligion ? civ.religions[st.stateReligion.id] : civ.religions[dominant(bg).religionId], w = kinds.map((k) => (k === "temple" ? (rel ? 4 : 1) : k === "tomb" ? 1.5 : k === "fortress" ? 2 : 1)); let x = rng() * w.reduce((a, b) => a + b, 0), kind = kinds[0]; for (let i = 0; i < kinds.length; i++) { x -= w[i]; if (x < 0) { kind = kinds[i]; break; } }
    const style = styleFor(ctx, M, bg, st, rel), id = ids.next("site"), nm = kind === "temple" && rel ? `${rel.deity ?? rel.name}の神殿` : `${best.name}の${MONUMENT[kind].ja}`;
    M.monuments[id] = { id, kind, stateId: st.id, settlementId: best.id, cell: best.cell, name: nm, styleId: style?.id ?? null, religionId: kind === "temple" ? rel?.id ?? null : null, bornAt: mi, state: "standing", wonder: false }; built.add(best.id); perState.set(st.id, (perState.get(st.id) ?? 0) + 1);
    makeEvent(civ, ids, { kind: "monument_built", title: `${st.name}が${best.name}に${nm}を建てた${style ? `（${style.name}）` : ""}`, participants: [{ entityId: id, role: "monument" }, { entityId: st.id, role: "state" }, { entityId: best.id, role: "place" }], location: { cell: best.cell }, why: `国庫に余裕があり、${MONUMENT[kind].ja}を営む技術がそろっていた` });
  }
  // ---- 遺産と遺跡
  let wonders = Object.values(M.monuments).filter((m) => m.wonder).length;
  for (const m of Object.values(M.monuments).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (m.state === "standing" && !civ.settlements[m.settlementId]) { m.state = "ruin"; m.fellAt = mi; makeEvent(civ, ids, { kind: "monument_fell", title: `${m.name}が、町とともに廃墟になった`, participants: [{ entityId: m.id, role: "monument" }], location: { cell: m.cell }, why: "それを営んだ町が失われた" }); continue; }
    if (m.state !== "standing" || m.wonder || wonders >= WONDER_MAX || mi - m.bornAt < 12 * 200) continue; const s = civ.settlements[m.settlementId], holy = Object.values(civ.religions).some((r) => r.sites?.holy?.includes(m.cell));
    if (!(s.pop >= 15000 || holy) || seeded(m.id, "wonder", mi)() >= 0.008) continue; m.wonder = true; m.wonderAt = mi; wonders++;
    makeEvent(civ, ids, { kind: "heritage_recognized", title: `${m.name}が、時代をこえて残る遺産として語り継がれるようになった`, participants: [{ entityId: m.id, role: "monument" }], location: { cell: m.cell }, why: `${Math.floor((mi - m.bornAt) / 12)} 年のあいだ残り、${holy ? "聖地として" : "大きな町の象徴として"}人々を集めた` });
  }
  // ---- 国ごとの威信
  const own = new Map(); for (const m of Object.values(M.monuments)) if (m.state === "standing") { const e = own.get(m.stateId) ?? { n: 0, w: 0 }; e.n++; if (m.wonder) e.w++; own.set(m.stateId, e); }
  for (const st of Object.values(civ.states)) { const e = own.get(st.id); if (!st.alive || !e) { if (st.matFx) delete st.matFx; continue; } st.matFx = { stab: Math.min(0.02, 0.003 * e.n + 0.004 * e.w), tax: Math.min(0.01, 0.002 * e.n + 0.002 * e.w), at: mi }; }
}
