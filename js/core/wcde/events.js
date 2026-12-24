// v6.19.0: 出来事の仕組み。要件 §10。カタログは events-data.js（240 種）。
//   ・担当国: 年 0〜5 回（国の規模と時代で変わる）。時間を止めて決断（kind=event）を出し、3〜4 の選択肢（「何もしない」を含む）から選ばせる。
//   ・アルゴリズム国家（と、決断が出せない一括の進行）: 同じ出来事が、より低い頻度で起き、利害で選択肢が自動で選ばれる。結果は同じ仕組みで世界に反映される。
//   ・連鎖: 選択肢（または出来事）が、次の出来事を数か月後に予約する（st.evq）。予約は条件を満たす限り必ず起こる。
//   ・出来事は国の履歴（civ.events の kind=event_occurred）に、選んだ結果とともに残る。
import { declareOrCrisis } from "./crisis.js";
import { hashSeed } from "../civ/civ-state.js";
import { byState } from "../civ/spatial.js";
import { distKm, enthrone, runSecession } from "../civ/states.js";
import { declareWar, atWarWith } from "../civ/diplomacy.js";
import { makeEvent, withCause } from "../civ/events.js";
import { NODE } from "../civ/techtree.js";
import { addShock } from "./shocks.js";
import { regimeOf, REGIMES } from "./regimes.js";
import { igniteArc } from "./transition.js";
import { registerDecision, raise, DECISION_HOOKS } from "./decisions.js";
import { isLive, pendingOf } from "./decision-state.js";
import { queueEvent } from "./succession.js";
import { EVENTS, EVENTS_BY_ERA, EVENT_BY_ID, ARCH, EVENT_SCOPE } from "./events-data.js";
import { varOf } from "./event-variety.js";
import { castOf, decayScars, arcEligible, applyArcToken, regimeClass, isHereditary } from "./arcs.js";
import { TRIGGERS } from "./arcs-data.js"; // v7.5.0: 因果の連鎖
import { eraOf } from "./era.js";
import { modelProb } from "./covert.js";
import { stepSituations } from "./situations.js";
import { stepActions, stepAiInitiative } from "./nation-actions.js"; // v7.6.1: 国家行動（法・決断・交渉・行政命令・国家計画） // v7.6.1: 局面（段階を持って進み、世界に状態を残す出来事）
export { eraOf };
/** v7.5 A: 出来事の分類。"affairs"（国家運営に関わる。既定）／"ambient"（直接関わらない: 使節の到着・日食・祭礼など）。
 *  引数は civ.events の記録（kind と facts.eventId で判定）・種類の文字列・カタログの id のどれでもよい */
export function eventScope(evOrKind) {
  if (evOrKind == null) return "affairs";
  if (typeof evOrKind === "string") return EVENT_SCOPE[evOrKind] ?? "affairs";
  const f = evOrKind.facts; if (f?.eventId && EVENT_SCOPE[f.eventId]) return EVENT_SCOPE[f.eventId]; if (f?.scope === "ambient") return "ambient";
  return EVENT_SCOPE[evOrKind.kind] ?? EVENT_SCOPE[evOrKind.id] ?? "affairs";
}
import { shapeEvent, gambleHint, PRECURSOR, UR } from "./event-shape.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const U = (civ, ...p) => (hashSeed(civ.historySeed, "evt", ...p) % 1000003) / 1000003;
const FAC = { nob: "nobility", mil: "military", clr: "clergy", mer: "merchants", com: "commoners", bur: "bureaucrats", art: "artisans", clan: "clans" };
const FAC_JA = { nobility: "貴族", military: "軍", clergy: "聖職者", merchants: "商人", commoners: "民衆", bureaucrats: "官僚", artisans: "職人", clans: "氏族" };
/** 国の「時代」0〜5。採用した技術のうち、3 つ以上そろっている最も進んだ時代（stage）で決める（木の大きさに依らない）。
 *  0 部族 / 1 古代（青銅・鉄）/ 2 古典〜中世 / 3 近世 / 4 産業 / 5 現代以降 */
/** 重い出来事の型（これは standard でも必ず決断になる）。ほかは顧問が処理する */
const BIG_ARCH = new Set(["arc", "succession_crisis", "coup_threat", "rebel_peasant", "rebel_noble", "war_threat", "opportunity_war", "plague", "disaster", "tragedy_royal", "crisis"]);
const ERA_AT = [0.06, 0.15, 0.3, 0.5, 0.75], scaleOf = (st) => 20 + (st.pop ?? 0) * 0.0003;

/** 国の状況（条件の判定用）。1 回の判定で 1 度だけ作る */
function contextOf(ctx, st) {
  return { ...baseContext(ctx, st), faith: hasFaith(ctx.civ, st) };
}
function baseContext(ctx, st) {
  const { civ } = ctx, era = eraOf(st);
  let rival = null, friend = null, rv = -15, fv = 15; for (const id of Object.keys(st.relations ?? {}).sort()) { const o = civ.states[id]; if (!o?.alive || o.id === st.id) continue; const v = st.relations[id]; if (v < rv) { rv = v; rival = o; } if (v > fv) { fv = v; friend = o; } }
  const cap = civ.groups[st.capitalGroupId], S = scaleOf(st);
  return { mi: civ.monthIndex, era, rival, friend, war: st.warIds.length > 0, poly: st.polity, her: !!REGIMES[regimeOf(st)]?.heredity, stab: st.stability, poor: st.treasury < S * 4, rich: st.treasury > S * 20, big: st.pop > 150000, small: st.pop < 40000, coast: !!cap && (ctx.world?.cell?.coastDist?.[cap.cell] ?? 9) <= 1, S };
}
/* 本文が前提とする技術と信仰。前提のない国では起こさない */
const TECH_NEED = [[/鉄道|列車|地下鉄/, "railway"], [/石油|油田/, "petroleum"], [/電信/, "telegraph"], [/放送|ラジオ/, "electricity"], [/株価|株式/, "joint_stock"], [/中央銀行/, "central_bank"], [/火薬|大砲|銃/, "gunpowder"], [/新聞/, "newspapers"], [/自動車/, "motor_vehicle"], [/印刷/, "printing"], [/蒸気/, "steam_engine"]];
const FAITH_NEED = /聖堂|僧院|聖職|僧侶|司祭|神官|異端|巡礼|布教|改宗|教団/;
const needCache = new WeakMap();
function needsOf(ev) {
  let n = needCache.get(ev); if (n) return n;
  const text = JSON.stringify([ev.title, ev.body, ev.opts]);
  n = { tech: TECH_NEED.filter(([re]) => re.test(text)).map((x) => x[1]), faith: FAITH_NEED.test(text) }; needCache.set(ev, n); return n;
}
function meetsNeeds(ev, st, cx) {
  const n = needsOf(ev); if (!n.tech.every((k) => st.techAdopted?.[k])) return false;
  return !n.faith || cx.faith;
}
const hasFaith = (civ, st) => (civ.groups[st.capitalGroupId]?.cohorts ?? []).some((c) => c.religionId);
function eligible(ev, st, cx, chain) {
  const c = ev.cond; if (c.only && !chain) return false; if (c.e && (cx.era < c.e[0] || cx.era > c.e[1])) return false; if (c.po && !c.po.includes(cx.poly)) return false;
  if (c.her && !cx.her) return false; if (c.nher && cx.her) return false; if (c.war && !cx.war) return false; if (c.nwar && cx.war) return false; if (c.lows && cx.stab >= 0.45) return false; if (c.highs && cx.stab <= 0.65) return false;
  if (c.poor && !cx.poor) return false; if (c.rich && !cx.rich) return false; if (c.big && !cx.big) return false; if (c.small && !cx.small) return false; if (c.coast && !cx.coast) return false; if (c.rival && !cx.rival) return false; if (c.friend && !cx.friend) return false;
  if (!chain && (c.sc || c.fl || c.nfl || c.rg) && !arcEligible(c, st, cx.mi)) return false; if (!chain && c.lows && cx.stab >= 0.45) return false; // 予約された連鎖は、痕跡の下限などを問わず起こる // v7.5.0: 痕跡・旗・体制の条件
  return true;
}
const fill0 = (t, st, cx) => String(t).replaceAll("{s}", st.name).replaceAll("{L}", st.leader?.name ?? "指導者").replaceAll("{r}", cx.rival?.name ?? "敵国").replaceAll("{f}", cx.friend?.name ?? "友好国").replaceAll("{place}", cx.v?.place ?? st.name).replaceAll("{person2}", cx.v?.person2 ?? "ある人物").replaceAll("{person}", cx.v?.person ?? "ある人物");
const fill = (t, st, cx) => { const o = fill0(t, st, cx), k = cx.cast; return k ? o.replaceAll("{party}", k.party).replaceAll("{opp}", k.opp).replaceAll("{officer}", k.officer).replaceAll("{palace}", k.palace).replaceAll("{coup}", k.coup).replaceAll("{cw}", k.cw).replaceAll("{vote}", k.vote).replaceAll("{voteOpp}", k.voteOpp) : o; }; // v7.5.0: 連鎖の登場人物の名前

// ---- 効果
const fxOf = (ev, i) => { const a = ARCH[ev.arch], n = ev.opts.length; const base = i >= n ? a[3] : a[Math.min(i, 2)]; return `${base}${ev.x?.[i] ? " " + ev.x[i] : ""}`.trim(); };
function leaderChange(ctx, st, mode) {
  const { civ } = ctx, mi = civ.monthIndex;
  if (mode === "assn") { addShock(st, mi, "event", 0.05, 12); makeEvent(civ, ctx.ids, { kind: "leader_assassinated", title: `${st.name}の${st.leader?.name ?? "指導者"}が暗殺された`, participants: [{ entityId: st.id, role: "state" }], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, facts: { stateId: st.id }, provenance: "simulation" }); }
  if ((mode === "die" || mode === "assn" || mode === "abd" || mode === "coup") && st.player && isLive(civ) && DECISION_HOOKS.succession(ctx, st, mode)) return; // v6.21.0: 暗殺・急死・退位・政変のあとは、担当国が人をもう一度選ぶ // 担当国は、次の王を自分で決める
  enthrone(ctx, st, { kin: mode === "die" || mode === "abd" ? true : mode === "assn" ? ctx.rng() < 0.55 : false }); if (mode === "coup") { (st.flags ??= {}).coupAt = mi; st.stability = clamp(st.stability - 0.05); addShock(st, mi, "event", 0.04, 10); }
}
function farPart(ctx, st) {
  const gs = byState(ctx).get(st.id) ?? [], cap = ctx.civ.groups[st.capitalGroupId]; if (gs.length < 4 || !cap) return null;
  const far = gs.filter((g) => g.id !== cap.id).map((g) => [distKm(ctx.world, cap.cell, g.cell), g]).sort((a, b) => b[0] - a[0] || (a[1].id < b[1].id ? -1 : 1)).map((x) => x[1]); return far.slice(0, Math.max(1, Math.min(far.length - 1, Math.round(gs.length * 0.35))));
}
function shift(ctx, st, kind) { // v7.2.0: 出来事が政体の変化を起こすときも、局面（前兆→危機→決着）を通す。担当国は危機で決断できる
  const k = kind === "mil" ? "coup" : kind === "rev" ? "revolution" : "reform"; if (kind === "rev") (st.flags ??= {}).revolAt = ctx.civ.monthIndex;
  if (!st.arc) { const a = igniteArc(ctx, st, { kind: k, delay: 2, note: "ある出来事がきっかけになった" }); if (a) return true; }
  st.stability = clamp(st.stability - 0.04); return false;
}
function applyFx(ctx, st, fx, cx) {
  const { civ } = ctx, mi = civ.monthIndex, S = cx.S, F = st.politics?.factions;
  for (const t of fx.split(/\s+/).filter(Boolean)) {
    let m;
    if ((m = /^([a-zA-Z]+)([+-]\d+(?:\.\d+)?)$/.exec(t))) {
      const k = m[1], v = +m[2];
      if (k === "stab") st.stability = clamp(st.stability + v * 0.01); else if (k === "tre") st.treasury += v * S * 0.5;
      else if (k === "pop") { const f = 1 + v / 100; for (const g of byState(ctx).get(st.id) ?? []) g.pop = Math.max(1, g.pop * f); st.pop = Math.max(0, st.pop * f); }
      else if (k === "army") st.army = Math.max(0, st.army * (1 + v / 100)); else if (k === "leg") { if (v < 0) addShock(st, mi, "event", -v * 0.01, 10); else st.stability = clamp(st.stability + v * 0.005); }
      else if (k === "tens") for (const g of byState(ctx).get(st.id) ?? []) for (const c of g.cohorts ?? []) c.tension = clamp(c.tension * (1 + v * 0.05));
      else if (FAC[k]) { const f = F?.[FAC[k]]; if (f) f.support = clamp(f.support + v * 0.01); }
      else if (k === "relR" && cx.rival) { st.relations[cx.rival.id] = clamp((st.relations[cx.rival.id] ?? 0) + v, -100, 100); cx.rival.relations[st.id] = clamp((cx.rival.relations[st.id] ?? 0) + v, -100, 100); }
      else if (k === "relF" && cx.friend) { st.relations[cx.friend.id] = clamp((st.relations[cx.friend.id] ?? 0) + v, -100, 100); cx.friend.relations[st.id] = clamp((cx.friend.relations[st.id] ?? 0) + v, -100, 100); }
      else if (k === "relA") for (const id of Object.keys(st.relations ?? {})) { const o = civ.states[id]; if (o?.alive) st.relations[id] = clamp(st.relations[id] + v * 0.5, -100, 100); }
    } else if (applyArcToken(ctx, st, t, clamp)) { /* scar: flag: unflag: crush:party cwend */ }
    else if ((m = /^ldr:(\w+)$/.exec(t))) leaderChange(ctx, st, m[1]);
    else if ((m = /^rebel:(\w+)$/.exec(t))) {
      const k = m[1]; if (k === "coup") { leaderChange(ctx, st, "coup"); const f = F?.military; if (f) f.support = clamp(f.support + 0.05); }
      else if (k === "revolution") shift(ctx, st, "rev"); else { const part = farPart(ctx, st); if (part) runSecession(ctx, st, part); else st.stability = clamp(st.stability - 0.06); }
    } else if ((m = /^regime:(\w+)$/.exec(t))) shift(ctx, st, m[1]);
    else if ((m = /^(war|warby):R:(\w+)$/.exec(t))) {
      const r = cx.rival; if (!r?.alive || atWarWith(civ, st, r)) continue; const reason = m[2]; if (civ.monthIndex - Math.max(st.lastWarWith?.[r.id] ?? -9999, r.lastWarWith?.[st.id] ?? -9999) < (reason === "revenge" ? 240 : 96)) continue; /* 復讐戦は 20 年空ける */ /* v7.5.0: 同じ国どうしの戦争は、終わってから 8 年は繰り返さない（復讐を除く） */
      if (m[1] === "war") declareOrCrisis(ctx, st, r, { reason, provenance: "simulation" }); else if (st.player && isLive(civ) && DECISION_HOOKS.warIncoming(ctx, r, st, { reason })) { /* 担当国は、宣戦に答える */ } else declareOrCrisis(ctx, r, st, { reason, provenance: "simulation" }); /* v7.9.x M3: AI どうしの宣戦は、危機の段階を踏む */
    }
  }
  ctx._byState = null;
}
/** 効果の読み取り（選択肢の補足）。メリットとデメリットの両方が見えるように、方向だけを示す */
export function hintOf(fx) {
  const up = [], down = [], J = { stab: "安定度", tre: "国庫", pop: "人口", army: "軍", leg: "正統性", tens: "民の不満", relR: "敵国との関係", relF: "友好国との関係", relA: "諸国との関係" }, bad = new Set(["tens"]), sp = [];
  for (const t of fx.split(/\s+/).filter(Boolean)) { let m; if ((m = /^([a-zA-Z]+)([+-])\d/.exec(t))) { const name = J[m[1]] ?? (FAC[m[1]] ? `${FAC_JA[FAC[m[1]]]}の支持` : null); if (!name) continue; const good = (m[2] === "+") !== bad.has(m[1]); (good ? up : down).push(name); } else if (t.startsWith("ldr:")) sp.push("指導者が代わる"); else if (t.startsWith("rebel:")) sp.push("反乱が起きる"); else if (t.startsWith("regime:")) sp.push("政体が変わる"); else if (t.startsWith("war")) sp.push("戦争になる"); }
  return [...sp, up.length ? `＋${up.join("・")}` : "", down.length ? `−${down.join("・")}` : ""].filter(Boolean).join("　");
}

// ---- 発生と解決
function chainAfter(ctx, st, ev, i, par = null) { const { civ } = ctx; for (const c of ev.ch) { if (c.only && !c.only.includes(i)) continue; if (typeof c.p === "string") { /* v7.5.1: 分かれ目は、国の状況から計算した確率で、どちらか一方だけが起こる（選挙・政変・内戦） */ const k = c.p.replace("!", ""), P = modelProb(ctx, st, k), u = U(civ, st.id, civ.monthIndex, ev.id, k, "fork"); if ((c.p[0] === "!" ? u >= P : u < P)) queueEvent(st, c.id, c.delay, civ.monthIndex, null, par); } else if (U(civ, st.id, civ.monthIndex, ev.id, c.id) < c.p) queueEvent(st, c.id, c.delay, civ.monthIndex, null, par); } } // v6.20.1: 連鎖の次の出来事は、前の出来事を直接の原因にする
function resolve(ctx, st, ev, i, cx, par = null, shape = null) {
  (st.legacy ??= {})["ev_" + ev.arch] = ctx.civ.monthIndex; // v7.6.1: 旧来の出来事の型ごとの痕跡。局面の条件が読む（旧来の出来事と新しい局面が、同じ因果の網に入る）
  if (ev.arch === "plague") (st.flags ??= {}).plagueAt = ctx.civ.monthIndex; // v7.5.0: 疫病のあとの農民の反乱（連鎖）の原因
  const { civ } = ctx, chosen = i >= ev.opts.length ? "何もしなかった" : ev.opts[i]; (st.evSeen ??= {})[ev.id] = civ.monthIndex; st.evLast = civ.monthIndex;
  // v6.20.1: 出来事の記録を先に作り、選択肢の効果（政変・戦争など）と連鎖の次の出来事を、その直接の結果として結ぶ
  const me = makeEvent(civ, ctx.ids, { kind: "event_occurred", why: par ? null : `この種の出来事が起こりうる国の状況（規模・時代・体制・近隣）に合っていた`, causes: par ? [{ targetId: par, relation: "caused_by", basis: "direct" }] : [], title: `${st.name}で「${cx.v ? fill(cx.v.incident, st, cx) : fill(ev.title, st, cx)}」→ ${chosen}`, participants: [{ entityId: st.id, role: "state" }], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, facts: { eventId: ev.id, option: i, cat: ev.cat, ...(ev.scope === "ambient" ? { scope: "ambient" } : {}) }, provenance: st.player ? "player" : "simulation" });
  withCause(me.eventId, () => applyFx(ctx, st, shape?.fx?.[i] != null ? `${shape.fx[i]} ${ev.x?.[i] ?? ""}`.trim() : fxOf(ev, i), cx)); chainAfter(ctx, st, ev, i, me.eventId); if (st.evPre) delete st.evPre[ev.id];
  return chosen;
}
/** アルゴリズム国家の選択: 効果の見込みを点数にし、国ごとのゆらぎを足して選ぶ */
function autoPick(ctx, st, ev, cx, shape = null) {
  const { civ } = ctx, W = { stab: 3, tre: 1, pop: 2, army: 0.6, leg: 2, tens: -1, relR: 0.1, relF: 0.15, relA: 0.1 }; let best = 0, bv = -1e9;
  for (let i = 0; i <= ev.opts.length; i++) { let v = 0; const src = shape?.fx?.[i] != null && !(shape.gamble && shape.gamble.i === i) ? `${shape.fx[i]} ${ev.x?.[i] ?? ""}` : fxOf(ev, i); for (const t of src.split(/\s+/)) { let m2; const m = /^([a-zA-Z]+)([+-]\d+(?:\.\d+)?)$/.exec(t); if (m) v += (W[m[1]] ?? 0.5) * +m[2]; else if ((m2 = /^scar:(\w+)([+-]\d+(?:\.\d+)?)$/.exec(t))) v -= (m2[1] === "reparation" || m2[1] === "inflation" ? 1.5 : 3) * +m2[2]; /* 痕跡は、あとの連鎖の原因になる。先を読む国ほど避ける */ else if (t.startsWith("rebel:") || t.startsWith("war")) v -= 3; else if (t.startsWith("ldr:")) v -= 1; } v += 3 * U(civ, st.id, civ.monthIndex, ev.id, i) - (i === ev.opts.length ? 0.4 : 0); if (v > bv) { bv = v; best = i; } }
  return best;
}
function fire(ctx, st, ev, cx0 = contextOf(ctx, st), par = null) {
  const { civ } = ctx, cx = { ...cx0, v: varOf(ctx, st, ev), cast: castOf(ctx, st, { fig: !!ev.arc }) }, shape = shapeEvent(ctx, st, ev, cx, (i) => fxOf(ev, i)); if (st.player && isLive(civ) && ev.scope !== "ambient") { // v7.5 A: ambient（国家運営に直接関わらない出来事）は、時間を止める決断にしない // v6.21.0: 場所・人物・事件名／v7.3.0: 深刻度・状況で変わる効果・並び順
    const n = ev.opts.length, heavy = BIG_ARCH.has(ev.arch), all = [...ev.opts.map((o, i) => ({ id: String(i), ja: o, hint: shape.gamble?.i === i ? [hintOf(fxOf(ev, i)), gambleHint(shape.gamble, i)].filter(Boolean).join("　") : hintOf(`${shape.fx[i]} ${ev.x?.[i] ?? ""}`) }))], options = [...shape.order.map((i) => all[i]), { id: String(n), ja: "何もしない", hint: hintOf(`${shape.fx[n]} ${ev.x?.[n] ?? ""}`) || "何も起こらずに済むかもしれない" }];
    const d = raise(ctx, { kind: "event", heavy, key: `ev|${st.id}|${ev.id}|${civ.monthIndex}`, stateId: st.id, title: fill(cx.v.incident, st, cx), body: `〈${fill(ev.title, st, cx)}〉${fill(ev.body, st, cx)}${fill(cx.v.scene, st, cx)}${shape.backdrop ? " " + shape.backdrop : ""}${shape.urgency ? " " + shape.urgency : ""}`, options, payload: { evId: ev.id, v: cx.v, shape, ...(par ? { par } : {}) } }); if (d) { st.evLast = civ.monthIndex; (st.evSeen ??= {})[ev.id] = civ.monthIndex; return true; }
  }
  resolve(ctx, st, ev, autoPick(ctx, st, ev, cx, shape), cx, par, shape); return true;
}
registerDecision("event", (ctx, d, opt) => {
  const st = ctx.civ.states[d.stateId], ev = EVENT_BY_ID[d.payload.evId]; if (!st?.alive || !ev) return { ok: true, note: "出来事はすでに過ぎていた" }; const i = Number(opt); if (!Number.isInteger(i) || i < 0 || i > ev.opts.length) return { ok: false, error: "その選択肢はありません" };
  const cx = { ...contextOf(ctx, st), v: d.payload.v ?? varOf(ctx, st, ev) }, chosen = resolve(ctx, st, ev, i, cx, d.payload.par ?? null, d.payload.shape ?? null); return { ok: true, note: chosen };
});

/** 出来事の重み。幅の広い（ほぼ全時代の）出来事は控えめにし、その時代に固有の出来事を出やすくする（v7.1.0: 時代が進んでも同じ出来事ばかり、を避ける） */
function weightFor(ev, era) { const c = ev.cond, e = c.e; if (!e) return c.w * 0.5; const width = e[1] - e[0]; return c.w * (width >= 4 ? 0.45 : width >= 3 ? 0.7 : 1.3); }
/** 1 年あたりの出来事の回数（担当国）: 規模と時代で 0.4〜4.5 回 */
export const annualRate = (st, era) => 0.85 * clamp(0.3 + 1.5 * clamp(Math.log10(Math.max(1, (st.pop ?? 0) / 2000)) / 2.5) * (0.6 + 0.1 * era), 0.25, 2.2); // v7.1.0: 旧版は 0.3〜4.5 回／年

/** 前触れを出す出来事の型（重いもの）。前兆のあと 3〜9 か月で本番になる */
const PRE_ARCH = new Set(["succession_crisis", "coup_threat", "rebel_peasant", "rebel_noble", "war_threat", "plague", "disaster", "tragedy_royal", "crisis"]);
function foreshadow(ctx, st, ev, cx) {
  const { civ } = ctx, mi = civ.monthIndex, v = varOf(ctx, st, ev), list = PRECURSOR[ev.arch] ?? PRECURSOR.crisis, text = list[Math.min(list.length - 1, Math.floor(UR(civ, st.id, mi, ev.id, "pt") * list.length))].replaceAll("{place}", v.place), delay = 3 + Math.floor(UR(civ, st.id, mi, ev.id, "pd") * 7);
  const pre = makeEvent(civ, ctx.ids, { kind: "event_precursor", title: `${st.name}:${text}`, participants: [{ entityId: st.id, role: "state" }], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, facts: { eventId: ev.id, cat: ev.cat }, provenance: "simulation" });
  queueEvent(st, ev.id, delay, mi, null, pre.eventId); (st.evPre ??= {})[ev.id] = { at: mi + delay, text, place: v.place, arch: ev.arch }; st.evLast = mi; (st.evSeen ??= {})[ev.id] = mi; // v7.5 A: 本番の出来事は、前兆を直接の原因にする（前兆→山場の連鎖）
}
/** 状況への適合度: 国の状況に合う出来事ほど起こりやすい（唐突さを減らす） */
const STABISH = new Set(["coup_threat", "rebel_peasant", "rebel_noble", "crisis", "succession_crisis"]);
function fitWeight(ev, st, cx) {
  let m = 1; const a = ev.arch;
  if (STABISH.has(a)) m *= clamp(0.35 + 2.2 * (0.62 - cx.stab), 0.25, 2.4);
  if (a === "fiscal") m *= cx.poor ? 2 : cx.rich ? 0.3 : 1;
  if (a === "famine" || a === "disaster") m *= cx.poor ? 1.3 : 1;
  if (a === "war_threat" || a === "border" || a === "opportunity_war") m *= cx.rival ? (cx.war ? 0.6 : 1.8) : 0.25;
  if (a === "trade_boom" || a === "culture_boom" || a === "tech_boom") m *= (cx.stab > 0.55 && !cx.war ? 1.5 : 0.6);
  if (a === "diplomacy_chance") m *= cx.friend ? 1.6 : 0.5;
  return m;
}
/** v7.5.0: 原因から結果への引き金。敗戦→賠償の要求、過激化→政党の集会、不満の高まり→革命への道、疫病→農民の反乱、世襲の国の不安定→継承の争い、飢饉、恐慌、抗議…（arcs-data2.js の TRIGGERS）。
 *  痕跡・旗・国の状態を毎月見て、連鎖の最初の出来事を予約する（予約された出来事は、条件を満たす限り必ず起こる）。時代ごとに、起きる連鎖が違う。 */
/** 今月、飢えが起きた集団を持つ国（月に 1 度だけ集団を走査する） */
function famineSet(ctx) { const mi = ctx.civ.monthIndex; if (ctx._famAt !== mi) { ctx._famAt = mi; const s = new Set(); for (const g of Object.values(ctx.civ.groups)) if (g.stateId && g.famineAt >= mi - 12) s.add(g.stateId); ctx._famSet = s; } return ctx._famSet; }
/** 首都の集団に、主な文化と別の文化・言語の人々が 2 割以上いる国（民族運動の下地） */
function multiCulture(ctx, st) { const g = ctx.civ.groups[st.capitalGroupId]; if (!g?.cohorts?.length || g.cohorts.length < 2) return false; const by = {}; for (const c of g.cohorts) by[c.cultureId ?? c.languageId ?? "?"] = (by[c.cultureId ?? c.languageId ?? "?"] ?? 0) + c.share; const v = Object.values(by).sort((a, b) => b - a); return v.length > 1 && v[1] >= 0.2; }
const rivalOf = (civ, st) => { let o = null, v = 0; for (const id of Object.keys(st.relations ?? {}).sort()) { const x = civ.states[id]; if (!x?.alive || x.id === st.id) continue; if (st.relations[id] < v) { v = st.relations[id]; o = x; } } return o ? { o, v } : null; };
function arcTriggers(ctx, st) {
  const { civ } = ctx, mi = civ.monthIndex, fl = (st.flags ??= {}), pend = (id) => st.evq?.some((q) => q.id === id);
  const go = (id, d, p) => { if (pend(id) || U(civ, st.id, mi, id, "trig") >= p) return; queueEvent(st, id, d, mi); };
  if (fl.lostWarAt != null && fl.lostWarAt !== fl.lostWarSeen) { fl.lostWarSeen = fl.lostWarAt; delete fl.w1; if ((st.scar?.reparation ?? 0) >= 0.8) go("a.w01", 3 + (hashSeed(st.id, "w01", fl.lostWarAt) % 6), 1); /* 賠償を実際に払わされた（または割譲した）ときだけ、賠償の連鎖が始まる */ }
  const EC = (ctx._arcEra ??= new Map()); if (!EC.has(st.id) || ((mi + hashSeed(st.id, "arcera")) & 3) === 0) EC.set(st.id, eraOf(st)); // 時代の判定は、4 か月ごと（保存はしない）
  const era = EC.get(st.id), plagueNew = fl.plagueAt != null && fl.plagueAt !== fl.plagueSeen; if (plagueNew) fl.plagueSeen = fl.plagueAt;
  const rv = rivalOf(civ, st), k = { famine: famineSet(ctx).has(st.id), newFaith: fl.newFaithAt != null && fl.newFaithAt !== fl.newFaithSeen, big: (st.pop ?? 0) > 150000, multiCulture: multiCulture(ctx, st), rival: rv?.o ?? null, rivalRel: rv?.v ?? 0, atWar: (st.warIds?.length ?? 0) > 0, era, stab: st.stability ?? 0.5, tens: st.tension ?? 0, her: isHereditary(st), dem: regimeClass(st) === "dem", poor: (st.treasury ?? 0) < 4 + (st.pop ?? 0) * 0.00002, recentWar: fl.lostWarAt != null ? false : (st.lastWarEnd != null && mi - st.lastWarEnd < 48), plagueNew, sc: st.scar ?? {}, electionMonth: (mi + (hashSeed(st.id, "elect") % 48)) % 48 === 0, recent: (name, months) => fl[name] != null && mi - fl[name] < months };
  if (k.newFaith) fl.newFaithSeen = fl.newFaithAt; for (const t of TRIGGERS) if (t.when(k)) go(t.root, t.d, t.p);
}
export function stepEvents(ctx) {
  const { civ } = ctx; if (!civ.options.wcde) return; const mi = civ.monthIndex, live = isLive(civ), pend = pendingOf(civ).length > 0;
  for (const id of Object.keys(civ.states)) {
    const st = civ.states[id]; if (!st.alive) continue; if (st.scar) decayScars(st); arcTriggers(ctx, st); stepSituations(ctx, st); stepAiInitiative(ctx, st); stepActions(ctx, st); const q = st.evq?.find((x) => x.at <= mi);
    if (q) { if (st.player && live && pend) continue; st.evq = st.evq.filter((x) => x !== q); const ev = EVENT_BY_ID[q.id]; if (ev) { const cx = contextOf(ctx, st); if (eligible(ev, st, cx, true)) fire(ctx, st, ev, cx, q.par ?? null); } continue; }
    let go = false;
    if (st.player) { if (pend && live) continue; if (mi - (st.evLast ?? -99) < 12) continue; go = U(civ, st.id, mi, "roll") < annualRate(st, 2) / 12; }
    else { if ((hashSeed(st.id, "evo") % 12) !== mi % 12) continue; const pop = st.pop ?? 0; go = U(civ, st.id, mi, "roll") < clamp(0.04 + 0.16 * clamp(Math.log10(Math.max(1, pop / 2000)) / 2.5), 0.04, 0.2); }
    if (!go) continue; const cx = contextOf(ctx, st), seen = st.evSeen ?? {}, pool = [];
    if (st.player) go = U(civ, st.id, mi, "roll2") < annualRate(st, cx.era) / annualRate(st, 2); if (!go) continue;
    for (const ev of EVENTS_BY_ERA[Math.max(0, Math.min(5, cx.era))]) if (eligible(ev, st, cx, false) && mi - (seen[ev.id] ?? -9999) > 240) pool.push(ev); if (!pool.length) continue;
    const wt = (e) => weightFor(e, cx.era) * fitWeight(e, st, cx), tot = pool.reduce((a, e) => a + wt(e), 0); let x = U(civ, st.id, mi, "pick") * tot, pick = pool[0]; for (const e of pool) { x -= wt(e); if (x <= 0) { pick = e; break; } }
    if (st.player && live && PRE_ARCH.has(pick.arch) && !st.evPre?.[pick.id]) { foreshadow(ctx, st, pick, cx); continue; } // v7.3.0: 重い出来事は、前触れのあとに起こる
    fire(ctx, st, pick, cx);
  }
}

/** v7.5.0: 創造主の直接命令。出来事の強制発生（選択肢を指定しなければ、その国の流儀で決まる）・指導者の解任・痕跡の設定。担当国は呼べない（commands.js） */
export function creatorForceEvent(ctx, { stateId, eventId, option = null }) {
  const st = ctx.civ.states[stateId], ev = EVENT_BY_ID[eventId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!ev) return { ok: false, error: "その出来事はありません" };
  const cx = { ...contextOf(ctx, st), v: varOf(ctx, st, ev), cast: castOf(ctx, st, { fig: !!ev.arc }) }; const i = option == null ? autoPick(ctx, st, ev, cx, null) : Number(option);
  if (!Number.isInteger(i) || i < 0 || i > ev.opts.length) return { ok: false, error: "その選択肢はありません" };
  const chosen = resolve(ctx, st, ev, i, cx, null, null); (ctx.civ.wcde.edits ??= []).push({ at: ctx.civ.monthIndex, authority: "creator_intervention", targetId: st.id, property: `event:${eventId}`, before: null, after: chosen }); return { ok: true, chosen };
}
export function creatorDismissLeader(ctx, { stateId }) {
  const { civ } = ctx, st = civ.states[stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const old = st.leader?.name ?? "指導者";
  enthrone(ctx, st, { kin: false }); makeEvent(civ, ctx.ids, { kind: "leader_deposed", title: `${st.name}で、${old}が退けられた`, participants: [{ entityId: st.id, role: "state" }], location: civ.groups[st.capitalGroupId] ? { cell: civ.groups[st.capitalGroupId].cell } : null, facts: { stateId: st.id, by: "creator" }, provenance: "creator" });
  (civ.wcde.edits ??= []).push({ at: civ.monthIndex, authority: "creator_intervention", targetId: st.id, property: "leader", before: old, after: st.leader?.name ?? null }); ctx._byState = null; return { ok: true, from: old, to: st.leader?.name ?? null };
}
export function creatorSetScar(ctx, { stateId, key, value }) {
  const st = ctx.civ.states[stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!/^\w{1,24}$/.test(String(key ?? "")) || !Number.isFinite(+value) || +value < 0 || +value > 6) return { ok: false, error: "痕跡の名前（英数字）と 0〜6 の値を指定してください" };
  const before = st.scar?.[key] ?? 0; (st.scar ??= {})[key] = +value; if (+value <= 0) delete st.scar[key]; (ctx.civ.wcde.edits ??= []).push({ at: ctx.civ.monthIndex, authority: "creator_intervention", targetId: st.id, property: `scar:${key}`, before, after: +value }); return { ok: true };
}
export { EVENTS };
