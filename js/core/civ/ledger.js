/* 事物の台帳（2.2）。保存はせず、世界の記録から組み立てる（事実の正本は世界の側） */
import { TECH } from "./tech.js";

const KINDS = [["states", "国"], ["figures", "人物"], ["houses", "家"], ["settlements", "町"], ["wars", "戦争"], ["religions", "宗教"], ["languages", "言語"], ["cultures", "文化"], ["lore", "事物"]];
const LORE = { building: "建造物", relic: "遺物", work: "作品", school: "学派", route: "道", legend: "伝説", omen: "天変", book: "書物", invention: "発明", proverb: "ことわざ", dispute: "称号争い", saint: "聖者", holy: "聖地", taboo: "禁忌", heresy: "異端", festival: "祭り", memorial: "碑", prophecy: "予言", expedition: "探検", envoy: "使節" };

export function buildLedger(civ) {
  const map = new Map();
  for (const [key, kind] of KINDS) for (const [id, x] of Object.entries(civ[key] ?? {})) {
    const name = x.name ?? (key === "wars" ? `${civ.states[x.aggressor]?.name ?? "?"}と${civ.states[x.defender]?.name ?? "?"}の戦争` : null);
    if (!name) continue;
    map.set(id, { id, raw: x, kind: key === "lore" ? LORE[x.type] : kind, name, names: (x.nameHistory ?? []).map((n) => n.name ?? n), born: x.foundedAt ?? x.startedAt ?? x.bornAt ?? null, lost: x.diedAt ?? x.endedAt ?? x.lost ?? null, links: new Set(), events: [] });
  }
  const put = (id, kind, name, raw, born) => map.set(id, { id, raw, kind, name, names: [], born, lost: null, links: new Set(), events: [] });
  for (const w of Object.values(civ.wars ?? {})) for (const b of w.ops?.battles ?? []) if (b.notable) { put(`${w.id}:${b.id}`, "会戦", b.name, { war: w, battle: b }, b.at); for (const i of [w.id, b.a, b.d]) if (map.has(i)) { map.get(i).links.add(`${w.id}:${b.id}`); map.get(`${w.id}:${b.id}`).links.add(i); } }
  for (const s of Object.values(civ.states ?? {})) for (const [key, at] of Object.entries(s.techAdopted ?? {})) { const id = `tech_${key}`; if (!map.has(id) && TECH[key]) put(id, "技術", TECH[key].name, { key }, at); }
  for (const e of civ.events) {
    const ids = (e.participants ?? []).map((p) => p.entityId).filter((id) => map.has(id));
    if (map.has(e.facts?.loreId)) ids.push(e.facts.loreId);
    for (const id of ids) { const entry = map.get(id); entry.events.push(e); for (const other of ids) if (other !== id) entry.links.add(other); }
  }
  return map;
}
