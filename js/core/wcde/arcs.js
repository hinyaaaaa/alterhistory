// v7.5.0: 因果の連鎖（アーク）の実行側。データは arcs-data.js。
//   ・痕跡（st.scar）: 戦争の敗北・賠償・屈辱・不満・過激化・インフレなど。月ごとにゆっくり薄れる。のちの出来事の「原因」になる。
//   ・旗（st.flags）: 出来事の履歴の短い記憶（月の番号）。同じ連鎖が短い間に繰り返されないようにする。
//   ・登場人物（st.cast）: その国の「過激な政党」「穏健な野党」「将校」「宮殿」「政変名」「内戦名」。連鎖のあいだ、同じ名前で語られる。
import { hashSeed } from "../civ/civ-state.js";
import { byState } from "../civ/spatial.js";
import { pname } from "./domains/naming.js";
import { regimeOf, REGIMES } from "./regimes.js";
import { ensureCastFigure, fateOfOfficer, voteShare, decayTilt } from "./covert.js";

const U = (civ, ...p) => (hashSeed(civ.historySeed, "arc", ...p) % 1000003) / 1000003;
const pick = (arr, u) => arr[Math.min(arr.length - 1, Math.floor(u * arr.length))];
const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const KAN = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const PARTY_RADICAL = ["国民再建党", "祖国統一戦線", "民族復興同盟", "国民奉仕会", "祖国防衛団", "鉄十字党", "新生国民運動", "愛国者同盟", "統一国民党", "民族社会党"];
const PARTY_RADICAL_L = ["労働者評議党", "人民解放戦線", "赤旗同盟", "農民連盟", "革命行動党", "民衆解放同盟"];
const PARTY_MAIN = ["国民党", "自由改革党", "共和同盟", "民権党", "進歩党", "中央党", "立憲同志会", "市民連合"];
const PALACE = ["ガラスの城", "白い塔", "灰色の宮", "鏡の間", "北の離宮", "赤い広間", "時計の宮殿", "玉座の間"];
const CW_BASE = ["南北", "東西", "北部", "南部", "東部", "西部", "王党と共和", "旧体制と革命", "都市と地方", "首都と辺境"];

/** 政体の大きなくくり。"dem"（選挙で政権が代わる）／"auth"（権威主義）／"mon"（君主・世襲） */
export function regimeClass(st) {
  const r = regimeOf(st) ?? ""; if (["parliamentary_republic", "presidential_republic", "semi_presidential", "direct_democracy", "consociational_republic", "parliamentary_monarchy"].includes(r)) return "dem";
  if (["absolute_monarchy", "dual_monarchy", "elective_monarchy", "estates_monarchy"].includes(r)) return "mon";
  return "auth";
}

export const isHereditary = (st) => !!REGIMES[regimeOf(st)]?.heredity;

/** その国の登場人物（決定的）。党が壊滅したら、次は別の党（gen が進む）。 */
export function castOf(ctx, st, { fig = false } = {}) {
  const { civ } = ctx, c = (st.cast ??= { gen: 0, cwN: 0 }), h = (k) => U(civ, st.id, k, c.gen);
  if (!c.party) { const left = h("lr") < 0.35; c.party = pick(left ? PARTY_RADICAL_L : PARTY_RADICAL, h("party")); c.left = left; }
  if (!c.opp) c.opp = pick(PARTY_MAIN, h("opp"));
  if (!c.palace) c.palace = pick(PALACE, h("palace"));
  if (!c.cwBase) c.cwBase = pick(CW_BASE, h("cw"));
  if (!c.officer || c.officerGen !== c.gen) {
    const g = civ.groups[st.capitalGroupId] ?? (byState(ctx).get(st.id) ?? [])[0];
    c.officer = (g && pname(ctx.nameGen, civ, g, rngOf(hashSeed(civ.historySeed, "arcofficer", st.id, c.gen, civ.monthIndex >> 6)))) ?? `${st.name}の将校`; c.officerGen = c.gen;
  }
  if (fig) ensureCastFigure(ctx, st, c); const vs = voteShare(st), y = civ.date?.year ?? Math.floor(civ.monthIndex / 12);
  return { vote: `${Math.round(vs.party * 100)}`, voteOpp: `${Math.round(vs.opp * 100)}`, officerId: c.officerId ?? null, party: c.party, opp: c.opp, palace: c.palace, officer: c.officer, coup: `${String(((y % 100) + 100) % 100).padStart(2, "0")}政変`, cw: `${c.cwN > 0 ? `第${KAN[Math.min(10, c.cwN + 1)]}次` : ""}${c.cwBase}戦争` };
}

/** 痕跡のゆっくりした薄れ（月ごと）。0.4 を下回ったら消す */
export function decayScars(st) {
  decayTilt(st); const sc = st.scar; if (!sc) return; for (const k of Object.keys(sc)) { sc[k] *= k === "radical" || k === "coupfear" ? 0.994 : 0.992; if (sc[k] < 0.15) delete sc[k]; }
}

/** 条件の判定（events.js の eligible から）。ev.cond の sc / fl / nfl / rg */
export function arcEligible(c, st, mi) {
  if (c.sc) for (const k of Object.keys(c.sc)) if ((st.scar?.[k] ?? 0) < c.sc[k]) return false;
  if (c.fl) for (const k of c.fl) if (st.flags?.[k] == null) return false;
  if (c.nfl) for (const k of c.nfl) if (st.flags?.[k] != null && mi - st.flags[k] < 120) return false;
  if (c.rg && regimeClass(st) !== c.rg) return false;
  if (c.her && !isHereditary(st)) return false;
  return true;
}

/** 効果の記法（events.js の applyFx から）。扱ったら true */
export function applyArcToken(ctx, st, t, clamp) {
  const { civ } = ctx, mi = civ.monthIndex; let m;
  if ((m = /^scar:(\w+)([+-]\d+(?:\.\d+)?)$/.exec(t))) { const sc = (st.scar ??= {}); sc[m[1]] = clamp((sc[m[1]] ?? 0) + +m[2], 0, 6); if (sc[m[1]] <= 0) delete sc[m[1]]; return true; }
  if ((m = /^flag:(\w+)$/.exec(t))) { (st.flags ??= {})[m[1]] = mi; return true; }
  if ((m = /^unflag:(\w+)$/.exec(t))) { if (st.flags) delete st.flags[m[1]]; return true; }
  if (t === "crush:party") { const c = (st.cast ??= { gen: 0, cwN: 0 }); c.gen += 1; c.party = null; c.officer = null; (st.flags ??= {}).partyCrushed = mi; return true; }
  if ((m = /^(execute|pardon|exile):officer$/.exec(t))) { fateOfOfficer(ctx, st, m[1]); return true; }
    if (t === "cwend") { const c = (st.cast ??= { gen: 0, cwN: 0 }); c.cwN += 1; return true; /* 同じ名前のまま「第二次」になる */ }
  return false;
}
