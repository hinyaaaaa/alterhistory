// v6 M3: 宗教。宗教ごとに 最高神（その文化の言語で命名）・聖地・分派の系譜を持つ。分派は、広がった宗教が地理的に離れて起こる（事実として記録）。
//   創始者は「分かっているときだけ」持つ（先史に生まれた宗教の創始者は未知 = null）。捏造しない。
import { hashSeed } from "../../civ/civ-state.js";
import { createReligion, splitFactor, RELIGION_KINDS } from "../../civ/culture.js";
import { makeEvent } from "../../civ/events.js";
import { nameFor, languageOfGroup } from "./language.js";
import { sectName } from "./naming.js";
import { ensureDoctrines, believersOf, inheritDoctrine, blendDoctrine, hasDeityName, seeded, schismCauseJa, KIND_OF_THEOLOGY } from "./religion-doctrine.js";
import { SPLIT_CAP } from "../../civ/culture.js";

const domRel = (g) => g.cohorts.reduce((b, c) => (c.share > b.share ? c : b));
/** 定義の補完（最高神・聖地・名前）と、教義・神々・教団の生成（v7.12）。最初の月次で一度だけ。名前は、その宗教の信者が多い集団の言語から。
 *  v7.12: 精霊・祖霊の信仰は最高神を持たず「〇〇信仰」「〇〇の道」と名付く。多神・二元・一神・汎神だけが「〇〇教」。古い保存の宗教は、名前を変えずに教義だけを足す */
export function defineReligions(ctx) {
  const { civ } = ctx, mi = civ.monthIndex; let pending = false;
  for (const r of Object.values(civ.religions)) { if (r.defined === undefined && (typeof r.deity === "string" || r.custom || r.parent)) r.defined = true; if (!r.defined || !r.doctrine) { pending = true; } }
  if (!pending) return;
  const by = believersOf(civ); ensureDoctrines(ctx, by);
  for (const r of Object.values(civ.religions).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (r.defined || !r.doctrine) continue;
    const gs = (by.get(r.id) ?? []).slice().sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1)), top = gs[0], lang = top ? languageOfGroup(top) : null;
    if (!lang || !civ.languages[lang]) { if (mi - (r.bornAt ?? 0) >= 24) { r.defined = true; r.founderId ??= null; } continue; }
    const rr = seeded(r.id, "name"), th = r.doctrine.theology, taken = new Set(Object.values(civ.religions).filter((x) => x !== r).map((x) => x.name)), word = () => nameFor(civ, rr, lang, "person");
    const form = (w) => (hasDeityName(th) ? `${w}教` : th === "spirit" ? `${w}信仰` : th === "ancestor" ? `${w}の道` : `${w}の教え`);
    let nm = form(hasDeityName(th) && r.deity ? r.deity : word()), k = 0; while (taken.has(nm) && k++ < 8) nm = form(word()); r.name = nm; r.founderId ??= null; r.defined = true; // 創始者は未知（先史に生まれた宗教）
  }
}
/** 分派（3か月ごとに評価）。信者の集団が多く、離れていて、古い宗教は分かれることがある */
export function stepReligion(ctx) {
  const { civ, ids, world } = ctx, mi = civ.monthIndex; if (!civ.options.wcde) return; defineReligions(ctx); if (mi % 12 === 5) stepSyncretism(ctx); if (mi % 3 !== 0) return;
  const byRel = new Map(); for (const g of Object.values(civ.groups)) { const c = domRel(g); if (c.religionId) { const a = byRel.get(c.religionId) ?? []; a.push(g); byRel.set(c.religionId, a); } }
  for (const [rid, gs] of [...byRel].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const r = civ.religions[rid]; if (!r || r.noSchism || gs.length < 4 || mi - r.bornAt < 480) continue; // v7.12: エンゲル教は分派しない if (((hashSeed(rid, mi) % 100000) / 100000) >= 0.004 * Math.min(4, gs.length / 4) * splitFactor(civ, "religion") * (r.org?.head === "single" ? 0.6 : 1)) continue;
    // 聖地から遠い側の集団が、新しい宗派へ
    const hc = r.holyCell ?? gs[0].cell, d = (g) => Math.hypot(world.cell.lat[g.cell] - world.cell.lat[hc], world.cell.lon[g.cell] - world.cell.lon[hc]), far = gs.slice().sort((a, b) => d(b) - d(a) || (a.id < b.id ? -1 : 1)).slice(0, Math.ceil(gs.length / 3));
    const nid = createReligion(civ, ids, ctx.rng, { parent: rid, kind: r.kind }), nr = civ.religions[nid]; nr.holyCell = far[0].cell; nr.founderId = null; nr.deity = r.deity;
    const lang = languageOfGroup(far[0]); if (lang && civ.languages[lang]) { const used = new Set(Object.values(civ.religions).filter((x) => x !== nr).map((x) => x.name)); let k = 0; do nr.name = sectName(r.name, nameFor(civ, ctx.rng, lang, "person")); while (used.has(nr.name) && k++ < 8); /* 元の名＋〇〇派。同じ名を避ける */ }
    nr.defined = true; const sc = r.doctrine ? inheritDoctrine(civ, r, nr, seeded(nid, "schism"), null) : null;
    for (const g of far) for (const c of g.cohorts) if (c.religionId === rid) c.religionId = nid;
    for (const g of far) { const s = g.stateId && civ.states[g.stateId]; if (s?.alive) (s.flags ??= {}).newFaithAt = mi; } // v7.5.1: 異端の連鎖（arcs）の原因
    makeEvent(civ, ids, { kind: "religion_schism", title: `${r.name}から${nr.name}が分かれた`, participants: [{ entityId: rid, role: "parent_religion" }, { entityId: nid, role: "new_religion" }, ...far.slice(0, 3).map((g) => ({ entityId: g.id, role: "converted_group" }))], location: { cell: far[0].cell }, effects: [{ targetId: nid, property: "religion.parent", before: null, after: rid }], provenance: "simulation", facts: sc ? { cause: sc.cause, changed: sc.changed } : null, why: "信者の集団が、元の宗教の中心から遠く離れていた" + (sc ? `。分かれた原因は${schismCauseJa(sc.cause)}` : "") });
  }
}

/** v7.12: 混淆。二つの宗教の信者が一つの集団に同じほど居ると、まれに両方を受け継いだ新しい宗教が生まれる（年に 1 つまで） */
function stepSyncretism(ctx) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (Object.keys(civ.religions).length >= SPLIT_CAP.religion + 40) return;
  for (const g of Object.values(civ.groups)) {
    if (g.cohorts.length < 2) continue; const rel = g.cohorts.filter((c) => c.religionId && c.share >= 0.25).sort((a, b) => b.share - a.share || (a.religionId < b.religionId ? -1 : 1)); if (rel.length < 2 || rel[0].religionId === rel[1].religionId) continue;
    const ra = civ.religions[rel[0].religionId], rb = civ.religions[rel[1].religionId]; if (!ra?.doctrine || !rb?.doctrine || ra.noSchism || rb.noSchism || ra.parent === rb.id || rb.parent === ra.id) continue;
    if (((hashSeed(g.id, mi) % 100000) / 100000) >= 0.02) continue; const lang = languageOfGroup(g); if (!lang || !civ.languages[lang]) continue;
    const higher = RELIGION_KINDS.indexOf(ra.kind) >= RELIGION_KINDS.indexOf(rb.kind) ? ra.kind : rb.kind, nid = createReligion(civ, ids, ctx.rng, { parent: ra.id, kind: higher }), nr = civ.religions[nid];
    blendDoctrine(civ, ra, rb, nr, seeded(nid, "blend")); nr.kind = KIND_OF_THEOLOGY[nr.doctrine.theology] ?? higher; nr.holyCell = g.cell; nr.founderId = null; nr.defined = true; nr.sites.holy = [g.cell];
    const taken = new Set(Object.values(civ.religions).filter((x) => x !== nr).map((x) => x.name)); const form = (w) => (hasDeityName(nr.doctrine.theology) ? `${w}教` : nr.doctrine.theology === "spirit" ? `${w}信仰` : `${w}の道`), rr = seeded(nid, "name"); let nm = form(nameFor(civ, rr, lang, "person")), k = 0; while (taken.has(nm) && k++ < 8) nm = form(nameFor(civ, rr, lang, "person")); nr.name = nm; nr.deity = hasDeityName(nr.doctrine.theology) ? (nr.pantheon[0]?.name ?? ra.deity ?? null) : null;
    for (const c of g.cohorts) if (c.religionId === ra.id || c.religionId === rb.id) c.religionId = nid;
    const key = (c) => `${c.cultureId}|${c.religionId}|${c.speciesId}`, seen = new Map(); g.cohorts = g.cohorts.filter((c) => { const e = seen.get(key(c)); if (e) { e.share += c.share; return false; } seen.set(key(c), c); return true; });
    const s = g.stateId && civ.states[g.stateId]; if (s?.alive) (s.flags ??= {}).newFaithAt = mi;
    makeEvent(civ, ids, { kind: "religion_syncretism", title: `${ra.name}と${rb.name}が混ざり、${nr.name}が生まれた`, participants: [{ entityId: ra.id, role: "parent_religion" }, { entityId: rb.id, role: "parent_religion" }, { entityId: nid, role: "new_religion" }, { entityId: g.id, role: "converted_group" }], location: { cell: g.cell }, effects: [{ targetId: nid, property: "religion.parent", before: null, after: ra.id }], provenance: "simulation", why: "二つの宗教の信者が同じ土地に同じほど暮らし、祭りや教えが重なり合った" });
    return; // 年に 1 つまで
  }
}
