// v7.12 M4: 文字・書物・学問。年に 1 回（12 か月ごと）だけ進める。
//   civ.wcde.letters = { seq, scripts:{id:{id,name,kind,langId,parent,bornAt,cell}}, scriptOf:{言語ID→文字ID}, books:{id:{id,kind,religionId,langId,title,bornAt}}, schools:{id:{id,stateId,kind,cell,name,bornAt}}, lit:{言語ID→true（聖典の言語）} }
//   ・文字: 記録の技術を持つ町・都市の集団の言語に興る。近隣に文字を持つ言語があれば、それを借りて作り替える（系統 parent）。
//   ・聖典: 権威を聖典に置く宗教（や、古い大きな宗教）は、信者の言語に文字があれば、聖典をまとめる。聖典の言語（聖典語）と文字を持つ言語は、分かれにくい（culture.js の litFactor）。
//   ・学問の機関: 学校・図書館・大学は、その技術を持つ大きな町に建つ。国ごとの「学問の補正」st.litFx.tech（最大 +6%）は、statefx.js が既存の上限の内側で足す。
import { makeEvent } from "../civ/events.js";
import { dominant } from "../civ/cohorts.js";
import { groupStage } from "../civ/settlements.js";
import { neighborGroups } from "../civ/spatial.js";
import { nameFor, languageOfGroup } from "./domains/language.js";
import { seeded, hasDeityName } from "./domains/religion-doctrine.js";

export const SCRIPT_KIND = Object.freeze({ logographic: "表語文字", syllabic: "音節文字", abjad: "子音文字", alphabet: "音素文字" });
export const BOOK_KIND = Object.freeze({ scripture: "聖典" });
export const SCHOOL_KIND = Object.freeze({ school: "学校", library: "図書館", university: "大学" });
export const LIT_CAP = 0.06;
export const lettersOf = (civ) => ((civ.wcde ??= {}).letters ??= { seq: 0, scripts: {}, scriptOf: {}, books: {}, schools: {}, lit: {} });
const known = (g, ...ks) => ks.some((k) => g.tech?.known?.[k] != null);

export function stepLetters(ctx) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (!civ.options.wcde) return; const L = lettersOf(civ), groups = Object.values(civ.groups).filter((g) => g.pop > 0 && g.cohorts?.length);
  // ---- 文字
  const best = new Map(); // 言語ID→記録の技術をもつ、最も人口の多い町以上の集団
  for (const g of groups) { const lang = languageOfGroup(g); if (!lang || L.scriptOf[lang] || !civ.languages[lang]) continue; const stg = groupStage(civ, g); if ((stg === "town" || stg === "city") && known(g, "record_keeping", "writing")) { const b = best.get(lang); if (!b || g.pop > b.pop) best.set(lang, g); } }
  let made = 0; for (const [lang, g] of [...best].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (made >= 2) break; const rng = seeded(lang, "script", mi); let lender = null; // 近隣の、文字をもつ言語
    for (const nid of neighborGroups(ctx, g, 6)) { const o = civ.groups[nid]; const ol = o ? languageOfGroup(o) : null; if (ol && ol !== lang && L.scriptOf[ol]) { lender = L.scripts[L.scriptOf[ol]]; break; } }
    if (rng() >= (lender ? 0.12 : known(g, "writing") ? 0.06 : 0.03)) continue;
    const word = nameFor(civ, rng, lang, "person"); if (!word) continue; const rr = rng(), kind = lender ? (rr < 0.7 ? lender.kind : rr < 0.9 ? "alphabet" : "syllabic") : rr < 0.3 ? "logographic" : rr < 0.6 ? "syllabic" : rr < 0.75 ? "abjad" : "alphabet";
    const id = ids.next("script"); L.scripts[id] = { id, name: `${word}文字`, kind, langId: lang, parent: lender?.id ?? null, bornAt: mi, cell: g.cell }; L.scriptOf[lang] = id; made++;
    makeEvent(civ, ids, { kind: lender ? "script_adopted" : "script_invented", title: lender ? `${civ.languages[lang].name}の文字「${L.scripts[id].name}」が、${lender.name}をもとに作られた` : `${civ.languages[lang].name}を書き表す文字「${L.scripts[id].name}」（${SCRIPT_KIND[kind]}）が生まれた`, participants: [{ entityId: id, role: "script" }, { entityId: lang, role: "language" }, { entityId: g.id, role: "origin" }], location: { cell: g.cell }, why: lender ? "近隣の文字を見て、自分たちの言葉に合わせて作り替えた" : "町が大きくなり、帳簿や記録のために文字が要るようになった" });
  }
  // ---- 聖典（信者の言語に文字があるとき）
  const by = new Map(); for (const g of groups) { const c = dominant(g); if (c.religionId) { const a = by.get(c.religionId) ?? []; a.push(g); by.set(c.religionId, a); } }
  for (const [rid, gs] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const r = civ.religions[rid]; if (!r?.doctrine || !r.org || r.org.scripture || gs.length < 2) continue; const age = (mi - (r.bornAt ?? 0)) / 12; if (age < 20) continue;
    const top = gs.slice().sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1))[0], lang = languageOfGroup(top); if (!lang || !L.scriptOf[lang]) continue;
    const rng = seeded(rid, "scripture", mi); const th = r.doctrine.theology, au = r.doctrine.authority, pr = au === "scripture" ? 0.2 : au === "prophet" ? 0.08 : au === "clergy" && (th === "polytheism" || th === "monotheism" || th === "dualism") && age > 300 ? 0.01 : au === "inner" && th === "nontheist" && age > 200 ? 0.015 : 0; // 口伝を守る信仰（精霊・祖霊など）は、聖典を持たないことが多い
    if (rng() >= pr) continue;
    const w = nameFor(civ, rng, lang, "person"); if (!w) continue; const id = ids.next("book"); L.books[id] = { id, kind: "scripture", religionId: rid, langId: lang, title: `${w}書`, bornAt: mi }; r.org.scripture = id; L.lit[lang] = true;
    makeEvent(civ, ids, { kind: "scripture_compiled", title: `${r.name}の聖典「${L.books[id].title}」がまとめられた`, participants: [{ entityId: id, role: "book" }, { entityId: rid, role: "religion" }, { entityId: lang, role: "language" }, { entityId: top.id, role: "place" }], location: { cell: top.cell }, why: `教えが${Math.floor(age)}年のあいだ口伝えされ、${civ.languages[lang].name}で書き留められた` });
  }
  // ---- 学問の機関と、国ごとの補正
  const per = new Map(); // 国→{school,library,university,printing,best:{kind→集団}}
  for (const g of groups) { if (!g.stateId) continue; const stg = groupStage(civ, g); if (stg !== "city" && stg !== "town") continue; let e = per.get(g.stateId); if (!e) per.set(g.stateId, (e = { school: null, library: null, university: null, printing: false })); const set = (k, tk) => { if (known(g, tk) && (!e[k] || g.pop > e[k].pop)) e[k] = g; }; set("school", "edu_03"); set("library", "edu_05"); set("university", "edu_07"); if (known(g, "printing", "comm_07")) e.printing = true; }
  const have = new Set(Object.values(L.schools).filter((s) => !s.lostAt).map((s) => s.stateId + "|" + s.kind));
  for (const [sid, e] of [...per].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const st = civ.states[sid]; if (!st?.alive) continue;
    for (const kind of ["school", "library", "university"]) {
      const g = e[kind]; if (!g || have.has(sid + "|" + kind)) continue; const s = g.settlementId ? civ.settlements[g.settlementId] : null; if (!s) continue; const id = ids.next("site"), nm = `${s.name}${SCHOOL_KIND[kind]}`;
      L.schools[id] = { id, stateId: sid, kind, cell: s.cell, settlementId: s.id, name: nm, bornAt: mi }; have.add(sid + "|" + kind);
      makeEvent(civ, ids, { kind: "institution_founded", title: `${st.name}の${nm}が開かれた`, participants: [{ entityId: id, role: "institution" }, { entityId: sid, role: "state" }, { entityId: s.id, role: "place" }], location: { cell: s.cell }, why: `${SCHOOL_KIND[kind]}を営む技術がそろい、${s.name}が大きな町になっていた` });
    }
  }
  for (const st of Object.values(civ.states)) {
    if (!st.alive) { if (st.litFx) delete st.litFx; continue; } const cap = civ.groups[st.capitalGroupId], lang = cap ? languageOfGroup(cap) : null, e = per.get(st.id);
    const kinds = new Set(Object.values(L.schools).filter((s) => s.stateId === st.id && !s.lostAt).map((s) => s.kind)); let t = (lang && L.scriptOf[lang] ? 0.01 : 0) + (kinds.has("school") ? 0.01 : 0) + (kinds.has("library") ? 0.01 : 0) + (kinds.has("university") ? 0.015 : 0) + (e?.printing ? 0.01 : 0);
    let bk = 0; for (const b of Object.values(L.books)) { if (b.lostAt) continue; const r = civ.religions[b.religionId]; if (r && (st.stateReligion?.id === b.religionId || (cap && dominant(cap).religionId === b.religionId))) bk++; } t += Math.min(0.01, bk * 0.005); t = Math.min(LIT_CAP, t);
    if (t > 0) st.litFx = { tech: Math.round(t * 10000) / 10000, at: mi }; else if (st.litFx) delete st.litFx;
  }
}
/** 画面用: 文字・聖典の要約 */
export const scriptOfLanguage = (civ, langId) => { const L = civ.wcde?.letters; return L?.scriptOf?.[langId] ? L.scripts[L.scriptOf[langId]] : null; };
export { hasDeityName };
