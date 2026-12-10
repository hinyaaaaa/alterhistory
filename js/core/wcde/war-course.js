// v7.5.1: 戦争の「展開」。戦争を、史実の戦役のような経過にする。
//   ・粘り（grit）: 戦争ごとに、短期（0）・中期（1）・長期（2）・大戦争（3）のどれになりやすいかを開戦時に決める（時代・理由・両国の力の差から）。
//       粘りが高いほど、降伏と白紙講和が始まる月が遅く、戦況（戦争スコア）がゆっくり動く。力の差が大きいときは短期に終わる。
//   ・季節の戦役: 近代以前は冬に進軍が鈍り（冬営）、野外の部隊は凍えと病で消耗する。春は泥濘、夏・秋が戦役の盛り。鉄道・自動車の時代には季節の影響が消える。
//   ・補給: 補給が尽きると進軍が止まり（断念）、戦わずに兵が減る。
//   ・経過の記録（course）: 開戦・年ごとの戦役・攻囲（月数と結果）・有名な会戦・補給の断絶・戦局の逆転・冬営・講和を、時系列で残す。戦争画面の「経過」が読む。
import { hashSeed } from "../civ/civ-state.js";
import { eraOf } from "./era.js";

const U = (civ, ...p) => hashSeed(civ.historySeed, "wcourse", ...p) / 4294967296;
const SEASONS = ["冬", "冬", "春", "春", "春", "夏", "夏", "夏", "秋", "秋", "秋", "冬"];
export const seasonOf = (mi) => SEASONS[((mi % 12) + 12) % 12];
export const GRIT_JA = Object.freeze(["短期の戦争", "中期の戦争", "長期の戦争", "大戦争"]);
const MAX_LOG = 90;

export const gritOf = (w) => w.course?.grit ?? 0;
/** 降伏が始まる最短の月数への上乗せ・白紙講和の最短の月数・戦況の動きにくさ（近代以前だけ） */
export const gritCapMonths = (w) => 14 * gritOf(w);
export const gritWhiteMonths = (w) => 36 * gritOf(w);
export const scoreDamp = (ctx, w) => { const g = gritOf(w); if (!g) return 1; const era = Math.max(...[...w.sides.a, ...w.sides.d].map((i) => (ctx.civ.states[i]?.alive ? eraOf(ctx.civ.states[i]) : 0))); return era >= 4 ? 1 / (1 + 0.2 * g) : 1 / (1 + 0.5 * g); };

/** 開戦時に粘りを決める（決定的） */
export function initCourse(ctx, w) {
  const { civ } = ctx; if (w.course) return w.course; const A = civ.states[w.aggressor], D = civ.states[w.defender], year = civ.date?.year ?? 0;
  const base = year < 3000 ? [0.4, 0.28, 0.2, 0.12] : year < 4500 ? [0.5, 0.28, 0.14, 0.08] : [0.66, 0.24, 0.08, 0.02];
  let x = U(civ, w.id, "grit"); if (["religion", "succession", "subjugation", "independence", "unification"].includes(w.reason) && U(civ, w.id, "gritB") < 0.5) x *= 0.6; // 根の深い戦争は長引きやすい
  let g = 0, acc = 0; for (let i = 0; i < 4; i++) { acc += base[i]; if (x >= acc) g = i + 1; } g = Math.min(3, g);
  const pa = (A?.pop ?? 1) * (1 + (A?.army ?? 0) * 0.001), pd = (D?.pop ?? 1) * (1 + (D?.army ?? 0) * 0.001), ratio = Math.max(pa, pd) / Math.max(1, Math.min(pa, pd)); if (["independence", "civil_war", "religion", "succession"].includes(w.reason)) g = Math.max(g, 2); /* 根の深い戦争は、力の差があっても長引く */ else if (ratio > 10) g = 0; else if (ratio > 5) g = Math.min(g, 1);
  w.course = { grit: g, log: [], lead: 0, seen: 0, sieges: {}, cut: {}, lastScore: 0 };
  note(ctx, w, { kind: "opening", text: `${A?.name ?? "?"}と${D?.name ?? "?"}の戦争が始まった（${GRIT_JA[g]}になりそうな情勢）` }); return w.course;
}
export function courseNote(ctx, w, e) { return note(ctx, w, e); }
function note(ctx, w, { kind, text, place = null }) {
  const C = (w.course ??= { grit: 0, log: [], lead: 0, seen: 0, sieges: {}, cut: {}, lastScore: 0 }); C.log.push({ at: ctx.civ.monthIndex, kind, text, ...(place ? { place } : {}) });
  if (C.log.length > MAX_LOG) C.log.splice(5, C.log.length - MAX_LOG); // 開戦のころの記録は残す
}

/** 季節・時代による進軍の速さ・消耗・病（1 つの国の野外の部隊） */
export function courseFx(ctx, st, mi, w = null) {
  const era = eraOf(st), modern = era >= 4, semi = era === 3, s = seasonOf(mi), g = w?.course?.grit ?? 0, slow = 1 / (1 + (modern ? 0.1 : 0.3) * g); // 粘りの高い戦争は、占領がゆっくり進む
  if (modern) return { season: s, move: slow, attr: 0 };
  if (s === "冬") return { season: s, move: (semi ? 0.75 : 0.4) * slow, attr: semi ? 0.002 : 0.004 };
  if (s === "春") return { season: s, move: 0.9 * slow, attr: 0.0008 };
  if (s === "夏") return { season: s, move: 1.1 * slow, attr: 0.0012 }; // 夏の疫病
  return { season: s, move: 1.05 * slow, attr: 0 };
}

/** 月ごとの経過の記録（stepWar の最後から）。何も変えない（記録だけ） */
export function stepCourse(ctx, w) {
  const { civ } = ctx, mi = civ.monthIndex, ops = w.ops; if (!ops) return; const C = w.course ?? initCourse(ctx, w), age = mi - w.startedAt;
  { const n = w.sides.a.length + w.sides.d.length, g0 = C.grit ?? 0; if (n >= 4 && g0 < 2) { C.grit = 2; note(ctx, w, { kind: "widen", text: "戦争は多くの国を巻き込み、長引く様相を見せはじめた" }); } else if (n >= 6 && g0 < 3) { C.grit = 3; note(ctx, w, { kind: "widen", text: "戦火は諸国に広がり、大戦争となった" }); } } // 参戦国が増えるほど長期化する
  const A = civ.states[w.aggressor]?.name ?? "?", D = civ.states[w.defender]?.name ?? "?", premodern = [...w.sides.a, ...w.sides.d].every((i) => !civ.states[i]?.alive || eraOf(civ.states[i]) < 4);
  if (mi % 12 === 2 && age >= 10) note(ctx, w, { kind: "season", text: `春。第${Math.floor(age / 12) + 1}年の戦役が始まった（${A}・${D}）` });
  if (mi % 12 === 11 && age >= 10 && premodern && Object.values(ops.campaigns).some((c) => c.phase === "active")) note(ctx, w, { kind: "winter", text: "冬。両軍は雪と寒さのなかで冬営に入り、進軍が止まった" });
  const bs = ops.battles; for (; C.seen < bs.length; C.seen++) { const b = bs[C.seen]; if (b.notable || (b.deadA ?? 0) + (b.deadD ?? 0) > 4000) { const win = civ.states[b.winner]?.name; note(ctx, w, { kind: b.kind === "siege" ? "siege_fall" : "battle", text: `${b.name}${win ? `（${win}の勝利）` : ""}`, place: b.cell ?? null }); } }
  for (const c of Object.values(ops.campaigns)) if (c.kind === "siege") { const k = c.id; if (c.phase === "active" && !C.sieges[k]) C.sieges[k] = { at: mi, g: c.targetGroupId }; else if (c.phase === "done" && C.sieges[k] && !C.sieges[k].done) { C.sieges[k].done = 1; const m = mi - C.sieges[k].at, g = civ.groups[C.sieges[k].g], st = civ.states[ops.forces[c.forceId]?.stateId]; if (m >= 4) note(ctx, w, { kind: "siege", text: `${st?.name ?? ""}の包囲は${m}か月に及び、${c.result === "success" ? "城は落ちた" : "解かれた"}`, place: g?.cell ?? null }); } }
  const lead = w.score >= 20 ? "a" : w.score <= -20 ? "d" : 0; if (lead !== C.lead && lead !== 0) { if (C.lead !== 0) note(ctx, w, { kind: "turn", text: `戦局が逆転し、${lead === "a" ? A : D}の側が優勢になった` }); else if (age >= 6) note(ctx, w, { kind: "lead", text: `${lead === "a" ? A : D}が優勢になった` }); C.lead = lead; } else if (lead === 0 && C.lead !== 0 && Math.abs(w.score) < 8) { note(ctx, w, { kind: "stalemate", text: "戦線は膠着した" }); C.lead = 0; }
  C.lastScore = w.score;
  if ((C.grit ?? 0) >= 2 && premodern) for (const id of [...w.sides.a, ...w.sides.d]) { const st = civ.states[id]; if (st?.alive && st.warLoss > 0) st.warLoss *= 0.985; } // 長い戦争では、新たな徴募で戦意が持ち直す（国の疲弊が積もりにくい）
}
/** 戦争画面の「経過」。時系列・方面・有名な会戦・包囲・戦果 */
export function courseView(ctx, w) {
  const { civ } = ctx, ops = w.ops, C = w.course ?? { grit: 0, log: [] }, nm = (id) => civ.states[id]?.name ?? "？";
  const famous = (ops?.battles ?? []).filter((b) => b.notable || (b.deadA ?? 0) + (b.deadD ?? 0) > 4000).map((b) => ({ at: b.at, name: b.name, kind: b.kind, winner: nm(b.winner), dead: Math.round((b.deadA ?? 0) + (b.deadD ?? 0)) })).sort((a, b) => b.dead - a.dead).slice(0, 6);
  const theaters = Object.values(ops?.theaters ?? {}).map((t) => ({ name: t.name, kind: t.kind, control: Math.round((t.control ?? 0) * 100) / 100, a: nm(t.a), d: nm(t.d) }));
  const end = w.endedAt ?? civ.monthIndex; return { grit: C.grit, gritJa: GRIT_JA[C.grit ?? 0], years: Math.round(((end - w.startedAt) / 12) * 10) / 10, season: seasonOf(civ.monthIndex), score: Math.round(w.score), timeline: [...(C.log ?? [])].sort((a, b) => a.at - b.at), theaters, famous, stats: { battles: ops?.stats?.battles ?? 0, big: ops?.stats?.big ?? 0, sieges: ops?.stats?.sieges ?? 0, naval: ops?.stats?.naval ?? 0, dead: Math.round(w.casualties ?? 0) } };
}
void makeEventUnused;
function makeEventUnused() {}
