// v7.10: 人物の台帳に載せる「人となり」の事実（Wikipedia の項目表・生い立ち・私生活に当たる部分）。
//   出生地・文化・宗教・言語・育ち・学んだこと・関心・配偶者・没地・埋葬・没後の呼び名を、人物 1 人につき一度だけ作って f.persona に保存する。
//   方針:
//     ・乱数は ctx.rng を使わず、(historySeed, 人物 ID, 項目名) から決まる rngOf で引く。世界の乱数の流れも、人物 ID の採番も変えない（既存の世界の進み方に影響しない）。
//     ・作る時点の国の状態（首都の集団・文化・宗教・言語・集落）から決める。一度作ったら変えない（事実として残る）。
//     ・世界のデータにないもの（容姿・性別・細かな逸話）は作らない。配偶者は人物台帳の人物ではなく、persona の中の記録（名前・生年・結婚年・出身）として持つ。
//   入口: ensurePersonas(ctx, { cap })（月次または年次に、まだ無い人物へ作る）、makePersona / makeEnd（純関数。テスト用）。
import { hashSeed, rngOf } from "../civ/civ-state.js";
import { nameFor, languageOfGroup } from "./domains/language.js";
import { eraOf } from "./era.js";

export const PERSONA_VERSION = 1;
const pickW = (rng, items) => { let t = 0; for (const [, w] of items) t += w; let r = rng() * t; for (const [v, w] of items) { r -= w; if (r <= 0) return v; } return items[items.length - 1][0]; };
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
const sample = (rng, arr, n) => { const a = [...arr], out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(rng() * a.length), 1)[0]); return out; };

/** 育ち（時代 era 0〜5 と、人物の立場から）。{place} は育った土地の名 */
export const UPBRINGING = Object.freeze({
  tent: { ja: "部族の野営地", t: "部族の野営地で育った", era: [0, 1], w: 3 },
  hearth: { ja: "氏族の集落", t: "{place}近くの氏族の集落で育った", era: [0, 2], w: 3 },
  court: { ja: "宮廷", t: "{place}の宮廷で育った", era: [1, 4], w: 4, noble: true },
  temple: { ja: "神殿", t: "幼いころ{place}の神殿に預けられ、聖職者のもとで育った", era: [1, 4], w: 1.6 },
  manor: { ja: "所領の館", t: "所領の館で、家臣と家庭教師に囲まれて育った", era: [2, 5], w: 2.4, noble: true },
  merchant: { ja: "商家", t: "{place}の商家で、帳簿と荷の出入りを見て育った", era: [2, 5], w: 1.4 },
  village: { ja: "近郊の村", t: "{place}近郊の村で、農作業の合間に育った", era: [0, 5], w: 1.8 },
  barracks: { ja: "兵営", t: "兵営の近くで、武人たちの間に育った", era: [1, 5], w: 1.5 },
  town: { ja: "市街", t: "{place}の市街で育った", era: [2, 5], w: 2 },
  household: { ja: "中流の家", t: "{place}の中流の家庭で育った", era: [4, 5], w: 2.6 },
  scholar: { ja: "学者の家", t: "{place}の学者の家に生まれ、書物に囲まれて育った", era: [3, 5], w: 1.2 },
});

/** 学んだこと（時代ごと）。人物の能力（f.skill）の高い分野があれば、それを優先して選ぶ */
const STUDY = [
  [[0, 1], ["狩りの作法", "口伝の歴史", "祭祀の歌", "火と刃物の扱い", "星の見分け方"]],
  [[2, 2], ["文字と算術", "礼法", "武芸", "祭礼の手順", "交易の言葉", "馬術"]],
  [[3, 3], ["修辞", "法と慣習", "兵法", "古典", "数と測量", "外つ国の言葉"]],
  [[4, 4], ["法学", "自然学", "兵学", "語学", "経理", "神学"]],
  [[5, 5], ["法学", "経済学", "軍事学", "自然科学", "外国語", "統計", "工学"]],
];
/** 関心・嗜好（時代で解禁される） */
const INTEREST = [
  [0, ["狩猟", "歌", "火祭り", "石細工"]],
  [1, ["馬術", "弓", "鷹狩り", "詩作", "星の観察"]],
  [2, ["造園", "建築", "書物の蒐集", "音楽", "盤上遊戯", "薬草"]],
  [3, ["天文", "航海", "彫刻", "舞踏", "美食", "博物"]],
  [4, ["機械いじり", "地図", "植物", "演劇", "旅行"]],
  [5, ["写真", "登山", "読書", "音楽鑑賞", "園芸", "鉄道旅行"]],
];
const LEAD_SKILL_STUDY = { military: "兵法", diplomacy: "外つ国の言葉", economy: "経理", culture: "古典", administration: "法と慣習", faith: "祭礼の手順", science: "自然学" };

// 国の集団と名のある町。byState（月ごとの索引）は使わない: 索引を早く作ると、同じ月の後の処理が見る索引の時点が変わり、世界の進み方に影響しうる
const sources = (ctx, st) => {
  const gs = []; for (const id in ctx.civ.groups) { const g = ctx.civ.groups[id]; if (g.stateId === st.id) gs.push(g); }
  const named = gs.map((g) => g.settlementId && ctx.civ.settlements?.[g.settlementId]).filter((s) => s?.name && s.stage !== "village");
  return { gs, named };
};
const capitalGroup = (ctx, st) => ctx.civ.groups?.[st.capitalGroupId] ?? null;
const domCohort = (g) => (g?.cohorts?.length ? g.cohorts.reduce((b, c) => (c.share > b.share ? c : b)) : null);
const nameLang = (g) => languageOfGroup(g);

/** 出生地の名: 首都の都市、無ければ国内の名のある町、それも無ければ国名 */
function birthplaceOf(ctx, st, rng, roleLeaderLike) {
  const { civ } = ctx, cap = capitalGroup(ctx, st), capSet = cap?.settlementId && civ.settlements?.[cap.settlementId];
  const { named } = sources(ctx, st);
  if (capSet?.name && (roleLeaderLike || rng() < 0.55)) return { name: capSet.name, kind: "capital", settlementId: capSet.id };
  if (named.length) { const s = pick(rng, named); return { name: s.name, kind: s.id === capSet?.id ? "capital" : "town", settlementId: s.id }; }
  if (capSet?.name) return { name: capSet.name, kind: "capital", settlementId: capSet.id };
  return { name: null, kind: "land", settlementId: null };
}

/** 配偶者の記録（名前・生年・結婚年・出身）。生涯の終わり（没年か現在）までに結婚した分だけ */
function spousesOf(ctx, st, f, rng, endAt, era) {
  const { civ } = ctx, born = f.bornAt; if (born == null) return [];
  const age = Math.floor((endAt - born) / 12); if (age < 18) return [];
  const hereditary = ["chiefdom", "kingdom", "empire", "theocracy"].includes(st.polity);
  const n = pickW(rng, hereditary && f.role !== "party_officer" ? [[0, 5], [1, 58], [2, 25], [3, 12]] : [[0, 14], [1, 78], [2, 8]]);
  const cap = capitalGroup(ctx, st), lang = nameLang(cap), out = []; let from = born + (16 + Math.floor(rng() * 12)) * 12;
  const neighbors = Object.values(civ.states ?? {}).filter((s) => s.id !== st.id && s.alive);
  for (let i = 0; i < n; i++) {
    const at = from + i * (24 + Math.floor(rng() * 96)); if (at > endAt) break;
    const origin = pickW(rng, [["home", 5], ["noble", hereditary ? 4 : 1], ["merchant", era >= 2 ? 2 : 0], ["foreign", neighbors.length ? 2.2 : 0], ["clergy", era >= 1 ? 1 : 0]]);
    const foreign = origin === "foreign" ? pick(rng, neighbors) : null;
    const gname = foreign ? civ.groups?.[foreign.capitalGroupId] : cap, l2 = foreign ? nameLang(gname) : lang;
    const nm = l2 && civ.languages?.[l2] ? nameFor(civ, rng, l2, "person") : null; if (!nm) { if (!out.length && i === 0) continue; break; }
    const sb = Math.min(born + Math.floor((rng() * 14 - 7) * 12), at - 16 * 12); // 婚姻時に 16 歳以上
    // v7.12: 他国から迎えた配偶者は、その国の実在の元首の娘とする（世襲の国で、元首が妻より 16 歳以上年上のとき）。隣国の王家と、実際につながる
    const lf = foreign?.leaderFigureId ? civ.figures?.[foreign.leaderFigureId] : null, hered2 = foreign && ["chiefdom", "kingdom", "empire", "theocracy"].includes(foreign.polity);
    const dau = hered2 && lf && lf.bornAt != null && sb - lf.bornAt >= 16 * 12 && (lf.diedAt == null || lf.diedAt > sb) ? lf.id : null;
    out.push({ name: nm, bornAt: sb, marriedAt: at, origin, originStateId: foreign?.id ?? null, ...(dau ? { daughterOf: dau } : {}) });
  }
  return out;
}

/** 人物の persona を作る（純関数。世界は変えない）。f は人物台帳の 1 件、st はその国 */
export function makePersona(ctx, st, f) {
  const { civ } = ctx, rng = rngOf(hashSeed(civ.historySeed, "persona", f.id)), era = eraOf(st), cap = capitalGroup(ctx, st), co = domCohort(cap);
  const leaderLike = f.role === "leader" || f.role === "heir";
  const endAt = f.diedAt ?? civ.monthIndex;
  const place = birthplaceOf(ctx, st, rng, leaderLike);
  const noble = !!(f.houseId && leaderLike);
  const ups = Object.entries(UPBRINGING).filter(([, u]) => era >= u.era[0] && era <= u.era[1] && (!u.noble || noble)).map(([k, u]) => [k, u.w * (u.noble && noble ? 2 : 1)]);
  const upbringing = ups.length ? pickW(rng, ups) : "village";
  const pool = (STUDY.find(([r]) => era >= r[0] && era <= r[1]) ?? STUDY[STUDY.length - 1])[1];
  const lead = Object.entries(f.skill ?? {}).filter(([, v]) => v >= 0.55).sort((a, b) => b[1] - a[1]).map(([k]) => LEAD_SKILL_STUDY[k]).filter(Boolean)[0];
  const study = sample(rng, pool, 2); if (lead && !study.includes(lead) && rng() < 0.7) study[1] = lead;
  const interests = sample(rng, INTEREST.filter(([e]) => e <= era).flatMap(([, a]) => a), 1 + (rng() < 0.45 ? 1 : 0));
  const spouses = spousesOf(ctx, st, f, rng, endAt, era);
  const issue = Math.max(0, Math.min(8, spouses.length ? Math.floor(rng() * 6) : rng() < 0.15 ? 1 : 0) - (f.children?.length ?? 0));
  const p = { v: PERSONA_VERSION, at: civ.monthIndex, place, cultureId: co?.cultureId ?? null, religionId: co?.religionId ?? null, languageId: co?.languageId ?? nameLang(cap) ?? null, upbringing, study, interests, spouses, issue };
  if (f.diedAt != null) p.end = makeEnd(ctx, st, f, p);
  return p;
}

const BYNAME = [
  ["war", "武勇王", "勇将", "戦いの人"], ["admin", "賢王", "名宰相", "治世の人"], ["faith", "敬虔王", "聖職の友", "祈りの人"], ["culture", "文雅王", "文化の庇護者", "雅の人"], ["trade", "商王", "実業の人", "交易の人"], ["long", "長寿王", "古老", "長く務めた人"], ["short", "短命王", "早世の人", "束の間の人"], ["plain", "", "", ""],
];
const SKILL_TO_BYNAME = { military: "war", administration: "admin", faith: "faith", culture: "culture", economy: "trade", diplomacy: "admin", science: "culture" };
/** 没後の事実（没地・埋葬・没後の呼び名）。人物が没した後に一度だけ作る */
export function makeEnd(ctx, st, f, p = f.persona) {
  const { civ } = ctx, rng = rngOf(hashSeed(civ.historySeed, "persona-end", f.id)), died = (f.history ?? []).find((h) => h.kind === "died"), why = died?.why ?? null;
  const { named } = sources(ctx, st), cap = capitalGroup(ctx, st), capSet = cap?.settlementId && civ.settlements?.[cap.settlementId], era = eraOf(st);
  const leaderLike = f.role === "leader" || f.role === "heir";
  const bornPlace = p?.place?.name ?? null;
  let deathPlace = null, kind = "home";
  if (why === "戦死") { deathPlace = null; kind = "field"; }
  else if (why === "処刑") { deathPlace = capSet?.name ?? null; kind = "prison"; }
  else if (why === "暗殺") { deathPlace = capSet?.name ?? (named[0]?.name ?? null); kind = "palace"; }
  else if (named.length && rng() < 0.2) { deathPlace = pick(rng, named).name; kind = "town"; }
  else { deathPlace = capSet?.name ?? bornPlace; kind = leaderLike ? "palace" : "home"; }
  const burial = pickW(rng, why === "戦死" ? [["home_tomb", 3], ["battlefield", 2]] : why === "処刑" ? [["common", 3], ["unmarked", 2]] : leaderLike ? [["royal_tomb", era <= 3 ? 6 : 2], ["capital_grave", 3], ["home_tomb", 2], ["temple", era <= 3 ? 2 : 0.5], ["simple", 1], ["cemetery", era >= 4 ? 4 : 0]] : [["home_tomb", 2], ["cemetery", era >= 3 ? 4 : 0], ["temple", 1.2], ["simple", 2]]);
  const tenureY = f.history?.length ? Math.max(0, Math.round(((f.diedAt ?? civ.monthIndex) - (f.history[0].at ?? 0)) / 12)) : 0;
  const top = Object.entries(f.skill ?? {}).filter(([, v]) => v >= 0.6).sort((a, b) => b[1] - a[1])[0]?.[0];
  const key = f.role !== "leader" ? "plain" : tenureY >= 40 ? "long" : top ? SKILL_TO_BYNAME[top] ?? "plain" : tenureY > 0 && tenureY <= 3 ? "short" : "plain";
  const b = BYNAME.find((x) => x[0] === key) ?? BYNAME[BYNAME.length - 1], byname = b[1] && f.role === "leader" && ["kingdom", "empire", "chiefdom", "theocracy"].includes(st.polity) ? b[1] : b[2] ? (rng() < 0.5 ? b[2] : null) : null;
  return { place: deathPlace, kind, burial, burialPlace: burial === "home_tomb" ? bornPlace : burial === "royal_tomb" || burial === "capital_grave" || burial === "temple" ? capSet?.name ?? deathPlace : null, byname: key === "plain" ? null : byname };
}
/** 年に 1 度（または必要なとき）、persona の無い人物へ作る。没した人物の没後の事実も補う。1 回の件数の上限は cap */
export function ensurePersonas(ctx, { cap = 80 } = {}) {
  const { civ } = ctx; let n = 0;
  for (const f of Object.values(civ.figures ?? {})) {
    if (n >= cap) break; const st = civ.states?.[f.stateId]; if (!st) continue;
    if (!f.persona) { f.persona = makePersona(ctx, st, f); n++; }
    else if (f.diedAt != null && !f.persona.end) { f.persona.end = makeEnd(ctx, st, f, f.persona); n++; }
  }
  return n;
}
/** 要約（古い人物の台帳が消えるとき、短い記録として残す）: 出生地・配偶者の名・没地・埋葬・没後の呼び名だけ */
export const personaSummary = (p) => (p ? { place: p.place?.name ?? null, religionId: p.religionId ?? null, cultureId: p.cultureId ?? null, spouses: (p.spouses ?? []).slice(0, 3).map((s) => s.name), end: p.end ? { place: p.end.place ?? null, burial: p.end.burial, byname: p.end.byname ?? null } : null } : null);
