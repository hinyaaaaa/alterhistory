// v7.5.1: 役職システムの効果（xlsx「30 政体・役職候補ライブラリ」の設計ルールに沿う）。
//   ① 候補ごとの個別の効果（libMod）: 分野の効果に、候補ごとの揺らぎ（0.8〜1.2）と、状態の印・名前の語から来る固有の効果が付く。同じ分野でも、候補によって違う。
//   ② 矢印の効果（linkEffects）: 「指揮」は、上の役職の担い手の能力が、下の役職の効きを動かす（±10%）。1 つの役職が率いる下が 6 を超えると、統制が散って安定度が下がる。
//        「任命」は、任命する役職の能力が、任命された席に就く人物の質（能力の下限）を動かす（posts.js の fill）。元首からの任命は、元首の勢力（後ろ盾）の支持を少し上げる。
//   ③ 6 つの状態の効果（STATUS_FX / statusEffects）: 元首・政府首班・立法府代表・司法府代表・最高軍事指揮官・最高神祇官は、それぞれの担い手の能力に応じて国の数値を動かす。空席は小さな減点。
//   ④ 条件付きの称号（R13）: 宗教・文化・時代の条件がつく称号は、その国の主な宗教・文化が解禁するものだけ選べる（condOk）。宗教があるだけでは解禁しない。
//   ⑥ v7.12: 統治の要素の効果（役職に入れた要素 1 つずつの小さな効果。空席の役職は半分）と、矢印 5 種類の効果（指揮・任命は従来どおり／監督: 安定度を少し支え維持費がかかる／予算: 下の役職の効きを支える／助言: 技術と外交を少し上げる）。
//   ⑤ 元首の別称（R15）: 君主・大統領などの元首の称号を、国の文化に合わせて選ぶ（headTitleFor）。
import { OFFICE_LIB } from "./office-library.js";
import { candidates } from "./org.js";
import { ELEMENT_BY_ID, elementFx, ELEMENT_UPKEEP, isCultureBound } from "./gov-elements.js"; // v7.12: 統治の要素
import { eraOf } from "./era.js";

const r4 = (x) => Math.round(x * 10000) / 10000, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hash01 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100003) / 100003; };

// ---- 候補の行
const ROW = new Map();
function rowOf(id) {
  if (ROW.has(id)) return ROW.get(id); const m = /^AH-OFF-(\d\d)-(\d{3})$/.exec(id); if (!m) { ROW.set(id, null); return null; }
  for (const o of Object.values(OFFICE_LIB)) if (o.no === Number(m[1])) { const r = o.rows[Number(m[2]) - 1] ?? null; ROW.set(id, r); return r; }
  ROW.set(id, null); return null;
}
// ---- ① 個別の効果
const FLAG_FX = { H: { stab: 0.004 }, G: { tax: 0.004 }, L: { fac: { commoners: 0.004 } }, J: { stab: 0.003 }, M: { mil: 0.004, fac: { military: 0.004 } }, R: { cult: 0.003, fac: { clergy: 0.004 } } };
const WORD_FX = [[/財務|財政|大蔵|宝庫|国庫|会計|税/, { tax: 0.006 }], [/軍|兵|将|元帥|司令|参謀|防衛/, { mil: 0.005 }], [/外務|使節|外交|通商/, { dipl: 0.05 }], [/学|書記|文書|史官|図書|教育|研究/, { tech: 0.004 }], [/監察|検察|検事|監査|裁判|法/, { stab: 0.003 }], [/諜報|情報|密偵|治安|警/, { scout: 0.05 }], [/祭|神|聖|教|僧/, { cult: 0.004 }], [/農|土地|領/, { tax: 0.003 }]];
/** 役職の効果（officeInfo の fx）に、候補ごとの個別の効果を足す。info をその場で更新して返す */
export function libMod(id, info) {
  const r = rowOf(id); if (!r || info.dom === "ruler") return info; const m = 0.8 + 0.4 * hash01(id), name = String(r[0] ?? ""), fx = { ...info.fx };
  for (const k of Object.keys(fx)) fx[k] = r4(fx[k] * m);
  const add = (o) => { for (const [k, v] of Object.entries(o)) if (k === "fac") { info.fac = { ...info.fac }; for (const [f, x] of Object.entries(v)) info.fac[f] = r4((info.fac[f] ?? 0) + x); } else fx[k] = r4((fx[k] ?? 0) + v); };
  for (const f of String(r[5] ?? "")) if (FLAG_FX[f]) add(FLAG_FX[f]);
  for (const [re, o] of WORD_FX) if (re.test(name)) { add(o); break; }
  if (r[6]) for (const k of Object.keys(fx)) fx[k] = r4(fx[k] * 1.15); // 条件付きの称号は、格が高い
  info.fx = fx; info.cand = true; return info;
}

// ---- ③ 状態の効果
export const STATUS_FX = Object.freeze({ head: { stab: 0.03 }, gov: { tax: 0.05, stab: 0.01 }, leg: { fac: { commoners: 0.03 } }, jud: { stab: 0.03 }, mil: { mil: 0.05, fac: { military: 0.02 } }, rel: { cult: 0.03, fac: { clergy: 0.04 } } });
const skillOf = (e) => (typeof e?.p?.sk === "number" ? e.p.sk : null);
/** 組織図の状態・矢印の効果（officeEffects が合計に足す）。o: 合計の入れ物。entries: st.offices */
export function orgEffects(st, o, infoOf = null) {
  const org = st.org; if (!org?.nodes?.length) return o; const ent = new Map((st.offices ?? []).map((e) => [e.id, e])), L = st.leader; let vacant = 0;
  for (const n of org.nodes) for (const s of n.status ?? []) {
    const f = STATUS_FX[s]; if (!f) continue; const e = ent.get(n.id), sk = s === "head" ? (typeof L?.skill === "number" ? L.skill : null) : skillOf(e);
    if (sk == null) { if (s !== "head" && e && !e.holder) vacant++; continue; } const d = sk - 0.5;
    for (const [k, v] of Object.entries(f)) { if (k === "fac") for (const [fk, fv] of Object.entries(v)) o.fac[fk] = (o.fac[fk] ?? 0) + fv * d; else o[k] = (o[k] ?? 0) + v * d; }
  }
  o.stab -= 0.004 * vacant; // 重職（状態を持つ役職）が空席のあいだ
  const span = new Map(); for (const l of org.links ?? []) if (l.k === "command") span.set(l.a, (span.get(l.a) ?? 0) + 1);
  for (const [, c] of span) if (c > 6) o.stab -= Math.min(0.02, 0.003 * (c - 6)); // 1 つの役職が率いる数が多すぎる（統制が散る）
  if (infoOf) for (const l of org.links ?? []) { if (l.k !== "command") continue; const eb = ent.get(l.b), sa = l.a === headId(org) ? (typeof L?.skill === "number" ? L.skill : null) : skillOf(ent.get(l.a)); if (sa == null || !eb) continue; const i = infoOf(l.b); if (!i) continue; const adj = 0.2 * (sa - 0.5) * (eb.mult ?? 1); for (const [k, v] of Object.entries(i.fx)) if (k in o) o[k] += v * adj; } // 上の役職の担い手の能力が、指揮の下の役職の効きを ±10% 動かす
  { // v7.12: 要素の効果と、監督・予算・助言の矢印
    let era = 0; try { era = eraOf(st); } catch { /* 既定 */ }
    for (const n of org.nodes) {
      const e = ent.get(n.id), mult = (e?.mult ?? 1) * (e && !e.holder && !n.status?.includes("head") ? 0.5 : 1); let cnt = 0;
      for (const id of n.els ?? []) { const el = ELEMENT_BY_ID[id]; if (!el || el.era > era) continue; cnt++; const f = elementFx(el); for (const [k, v] of Object.entries(f.fx)) if (k in o) o[k] += v * mult; for (const [k, v] of Object.entries(f.fac)) o.fac[k] = (o.fac[k] ?? 0) + v * mult; }
      o.units += ELEMENT_UPKEEP * cnt;
    }
    const skAt = (id) => (id === headId(org) ? (typeof L?.skill === "number" ? L.skill : null) : skillOf(ent.get(id))); let ov = 0, fd = 0, ad = 0;
    for (const l of org.links ?? []) {
      if (l.k === "oversee") { if (ov++ >= 6) continue; o.stab += 0.0015 + 0.004 * ((skAt(l.a) ?? 0.5) - 0.5); o.units += 0.3; }
      else if (l.k === "fund") { if (fd++ >= 8) continue; o.units += 0.2; const i = infoOf?.(l.b), eb = ent.get(l.b); if (i && eb) { const adj = (0.06 + 0.2 * ((skAt(l.a) ?? 0.5) - 0.5)) * (eb.mult ?? 1); for (const [k, v] of Object.entries(i.fx)) if (k in o) o[k] += v * adj; } }
      else if (l.k === "advise") { if (ad++ >= 6) continue; const q = 1 + ((skAt(l.a) ?? 0.5) - 0.5); o.tech += 0.0008 * q; o.dipl += 0.003 * q; }
    }
  }
  return o;
}
const headId = (org) => org?.nodes.find((n) => n.status?.includes("head"))?.id ?? null;
/** ② 任命: この席を任命する役職の担い手の能力（0〜1）。任命の矢印がなければ null。fill が人物の質の下限を動かす */
export function appointerSkill(st, officeId) {
  const l = (st.org?.links ?? []).find((x) => x.k === "appoint" && x.b === officeId); if (!l) return null;
  if (l.a === headId(st.org)) return typeof st.leader?.skill === "number" ? st.leader.skill : 0.5; const e = (st.offices ?? []).find((x) => x.id === l.a); return skillOf(e);
}
/** 任命の矢印の元が元首なら、その席の後ろ盾の勢力を少し上げる分（0 か 0.004） */
export const headAppointBonus = (st, officeId) => ((st.org?.links ?? []).some((x) => x.k === "appoint" && x.b === officeId && x.a === headId(st.org)) ? 0.004 : 0);

// ---- ④ 条件付きの称号（R13）
const FAITH = /最高司祭|高位聖職者|総主教|大司教|司教|大祭司|大神官|最高神官|信徒の長|導師|ラマ|座主|法王|宗務|神祇|聖/;
/** 条件付きの称号を、その国が選べるか。信仰の称号はその国の主な宗教が、そのほかは主な文化が決める（解禁するものは、宗教・文化ごとに一定の 6 割ほど） */
export function condOk(ctx, st, id) {
  const r = rowOf(id); if (!r || !r[6]) return true; const g = ctx.civ.groups[st.capitalGroupId], d = g?.cohorts?.length ? g.cohorts.reduce((b, c) => (c.share > b.share ? c : b)) : null;
  const key = FAITH.test(String(r[0])) || r[4] === "faith" ? d?.religionId : d?.cultureId; if (!key) return false; return hash01(`${key}|${id}`) < 0.6;
}
/** 組織図の中の、その国が選べない条件付きの称号。なければ null（文字列は理由） */
export function orgCondError(ctx, st, org) { for (const n of org?.nodes ?? []) if (!condOk(ctx, st, n.id)) { const r = rowOf(n.id); return `「${r?.[0] ?? n.id}」は、この国の宗教・文化では解禁されていません（条件付きの称号）`; } return null; }

// ---- ⑤ 元首の別称（R15）
const HEAD_ALIAS = /(国王|女王|皇帝|女帝|大統領|国家元首|国家主席|首長|族長|総統|大公|公|王|可汗|ハーン|スルタン|シャー|ファラオ|祭王|将軍|共和国首席)$/;
export const isHeadAlias = (ja) => HEAD_ALIAS.test(String(ja ?? ""));
/** 元首の称号の候補の中から、国の文化・時代に合うものを決定的に選ぶ（ほかの別称は同じ国に併存させない） */
export function headTitleFor(ctx, st, cands) {
  const heads = (cands ?? []).filter((c) => isHeadAlias(c.ja ?? c)), g = ctx.civ.groups[st.capitalGroupId], d = g?.cohorts?.length ? g.cohorts.reduce((b, c) => (c.share > b.share ? c : b)) : null;
  if (!heads.length) return null; const key = d?.cultureId ?? st.id, i = Math.floor(hash01(`${key}|head`) * heads.length); return heads[Math.min(heads.length - 1, i)];
}
void clamp;
/** 元首の役職の表示名を、文化に合う別称にする（名前がまだ付いていないときだけ） */
export function applyHeadTitle(ctx, st) {
  const org = st.org, hn = org?.nodes?.find((n) => n.status?.includes("head")); if (!hn || hn.name != null) return false;
  const rg = st.orgRegime ?? null; if (!rg) return false; const cs = candidates(rg).filter((c) => !isCultureBound(c) && (c.idx === 0 || isHeadAlias(c.ja))); const pick = headTitleFor(ctx, st, cs); if (!pick) return false;
  const base = candidates(rg).find((c) => c.id === hn.id); if (pick.ja !== base?.ja) { hn.name = pick.ja; return true; } return false;
}
