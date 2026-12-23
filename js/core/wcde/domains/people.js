// v6 M4: 人物・家系・都市。重要な人物（指導者）に 経歴・家系・所属を持たせ、継承は家系の事実として残す。
//   ・実際に起きたことだけを持つ: 親族は、シミュレーションが「継承者を立てた」ときに生まれた子だけ（誰かの子だったと後から作らない）。
//   ・知られていない系統は parents=null（未知）。出自は捏造しない。
//   ・出来事と結びつく: 指導者の交代・王朝の交代・政変は、イベントとして残り、人物から辿れる。
import { hashSeed, rngOf } from "../../civ/civ-state.js";
import { makeEvent } from "../../civ/events.js";
import { ensureProfile, nameFor, languageOfGroup } from "./language.js";
import { regnalOf, epithetGen, leaderRng, baseOfLeader, dynastyName, restartsOnDynasty } from "./naming.js";
import { recentEventsFor, asCauses } from "../../civ/graph.js";
import { enqueue } from "../../civ/compaction-queue.js";
import { stepTraits } from "../traits.js";
import { stepCharacter } from "../ai-character.js";
import { makePersona, ensurePersonas } from "../persona.js"; // v7.10: 人物の生い立ち・家族・没後の事実
import { stepLore } from "../../civ/lore.js";
import { rankOf, titlesOf, RANK_NAME } from "../../civ/titles.js";
import { noteReign, closeReign } from "../../civ/reigns.js";
import { grammarOf, displayName, markFor } from "../../civ/name-grammar.js";
import { stepChron } from "../../civ/chron.js";

const AGE_MIN = 14 * 12;
/** 人物を作る（civ.figures）。parents は既知の親の人物ID（なければ null＝未知） */
export function createFigure(ctx, st, { name, birthName = null, bornAt, houseId, parents = null, role = "leader", cause = null }) {
  const { civ, ids } = ctx, id = ids.next("person"), f = { id, name, ...(birthName ? { birthName } : {}), bornAt, diedAt: null, role, stateId: st.id, houseId, parents, children: [], speciesId: civ.groups[st.capitalGroupId]?.speciesId ?? "human", history: [{ at: civ.monthIndex, kind: "appeared", stateId: st.id }] };
  if (st.names2 && role !== "leader" && !/[ 　・＝]/.test(name)) {
    const cap = civ.groups[st.capitalGroupId], g = grammarOf(civ, cap?.languageId ?? st.id);
    const mark = markFor(g, { place: civ.settlements?.[cap?.settlementId]?.name ?? null, father: parents ? civ.figures?.[parents[0]]?.parts?.given : null, house: civ.houses?.[houseId]?.name });
    if (mark && mark !== name) { f.parts = { given: name, mark, ordinal: "" }; f.name = displayName(f.parts, g); }
  }
  (civ.figures ??= {})[id] = f; return f;
}
const newHouse = (ctx, st, founder) => { const { civ, ids } = ctx; const id = ids.next("house"); const fam = ctx.nameGen?.family?.(civ, civ.groups[st.capitalGroupId], rngOf(hashSeed(civ.historySeed, "house", st.id, civ.monthIndex))) ?? ""; if (restartsOnDynasty(st)) st.regnal = {}; (civ.houses ??= {})[id] = { id, name: dynastyName(st.polity, Object.values(civ.houses).filter((x) => x.stateId === st.id).length + 1, founder.parts?.given ?? (st.leaderFigureId ? founder.name : st.leader?.parts?.given ?? founder.name), fam, st.regime ?? ""), foundedAt: civ.monthIndex, stateId: st.id, founderId: founder.id }; return id; };

/** 国家の現在の指導者に人物を結びつける。後継の手順（継承者の誕生・登位・簒奪）をここで事実として残す */
export function stepPeople(ctx) {
  const { civ, ids } = ctx, mi = civ.monthIndex; if (!civ.options.wcde) return; stepTraits(ctx); stepCharacter(ctx); // v7.5.1: 為政者の特性（基本・経歴） civ.figures ??= {}; civ.houses ??= {}; 
  for (const st of Object.values(civ.states)) {
    if (!st.alive) { closeReign(civ, st); continue; } noteReign(civ, st);
    stepLore(ctx, st);
    stepChron(ctx, st);
    if (st.names2) { const rank = rankOf(civ, st); st.rank ??= 1;
      if (rank > st.rank) { st.rank = rank; makeEvent(civ, ctx.ids, { kind: "rank_raised", title: `${st.name}の君主が「${titlesOf(civ, st, rank).ruler}」（${RANK_NAME[rank]}）を名乗る`, participants: [{ entityId: st.id, role: "state" }], why: rank === 3 ? "二つ以上の国を従えた" : "治める町が増えた、または国を従えた" }); } } const L = st.leader; let cur = st.leaderFigureId ? civ.figures[st.leaderFigureId] : null;
    const heirFig = st.heirFigureId ? civ.figures[st.heirFigureId] : null;
    // 指導者が代わった（名前・生年が合わない、または政変で退けられた）
    // 創造主による指導者名の変更は、同じ人物の改名（家系・没年は変わらない）。人物の記録と国家の表示を一致させる
    if (cur && L.renamedByCreator) { if (cur.name !== L.name) { cur.history.push({ at: mi, kind: "renamed_by_creator", from: cur.name }); cur.name = L.name; } delete L.renamedByCreator; }
    if (cur && (cur.name !== L.name || cur.bornAt !== L.bornAt || L.deposed)) {
      const succeeded = heirFig && heirFig.diedAt == null && L.heirTaken !== false && !L.deposed && cur.diedAt == null;
      // v7.12: 政変で退けられた人物は没していない。官職を離れた月だけ残し、没年は寿命の処理（stepMortality）が決める
      if (L.deposed) { cur.leftOfficeAt = mi; cur.history.push({ at: mi, kind: "deposed" }); }
      else { cur.diedAt = mi; cur.history.push({ at: mi, kind: "left_office" }); enqueue(ctx, "hist", cur.id, mi); enqueue(ctx, "fig", cur.id, mi); }
      if (heirFig && heirFig.diedAt == null && !L.deposed) { // 継承者が登位する: 指導者の名前・生年を継承者に合わせる（実際に生まれていた人物）
        { const rg = regnalOf(st, heirFig.birthName ?? heirFig.parts?.given ?? heirFig.name, leaderRng(civ, st, "enthrone"), epithetGen(ctx, st, civ.groups[st.capitalGroupId])); heirFig.birthName = rg.birth; heirFig.name = rg.name; } L.name = heirFig.name; L.birthName = heirFig.birthName; L.bornAt = heirFig.bornAt; cur = heirFig; st.leaderFigureId = heirFig.id; cur.history.push({ at: mi, kind: "enthroned", stateId: st.id }); st.heirFigureId = null; L.heir = false;
        noteReign(civ, st, "継承"); // 出来事の題より先に、名乗りを定める
        makeEvent(civ, ids, { kind: "succession_by_heir", title: `${st.name}で、${cur.name}が父祖${civ.figures[cur.parents?.[0]]?.name ?? ""}の跡を継いだ`, participants: [{ entityId: st.id, role: "state" }, { entityId: cur.id, role: "successor" }, ...(cur.parents ? [{ entityId: cur.parents[0], role: "predecessor" }] : [])], provenance: "simulation", why: "先の指導者が退き、定められていた継承者が立った" });
        continue;
      }
      const old = cur; cur = null; const kin = L.kin && !L.deposed && old.houseId; L.deposed = false; L.kin = false;
      if (kin) { // v6.9.0: 同じ家系の親族が立つ（系譜は不明。出自は捏造しない）。王朝の交代ではない
        const nf = createFigure(ctx, st, { name: L.name, birthName: L.birthName, bornAt: L.bornAt, houseId: old.houseId }); st.leaderFigureId = nf.id; st.heirFigureId = null;
        makeEvent(civ, ids, { kind: "leader_succession", title: `${st.name}で、${civ.houses[old.houseId]?.name ?? "同じ家系"}の${nf.name}が${old.name}の跡を継いだ`, participants: [{ entityId: st.id, role: "state" }, { entityId: old.id, role: "predecessor" }, { entityId: nf.id, role: "successor" }], provenance: "simulation", why: "先の指導者が退き、同じ家系の親族が立った" });
        continue;
      }
      const nf = createFigure(ctx, st, { name: L.name, birthName: L.birthName, bornAt: L.bornAt, houseId: null }); nf.houseId = newHouse(ctx, st, nf); st.leaderFigureId = nf.id; st.heirFigureId = null; st.dynastyChangedAt = mi;
      const dcauses = asCauses(recentEventsFor(civ, [st.id], ["war_ended", "war_declared", "uprising", "regime_change", "instability", "famine", "disaster_struck"], 96, 2), "caused_by", "plausible"); // v6.9.0: 王朝の交代には原因（戦争・反乱・政変・不満・飢え）を結ぶ
      const ev = makeEvent(civ, ids, { kind: "dynasty_changed", causes: dcauses, title: `${st.name}で${civ.houses[nf.houseId]?.name ?? "新王朝"}が成立した（${civ.houses[old.houseId]?.name ?? "先の王朝"}の${old.name}が退いた）`, participants: [{ entityId: st.id, role: "state" }, { entityId: old.id, role: "predecessor" }, { entityId: nf.id, role: "successor" }], effects: [{ targetId: st.id, property: "leader.houseId", before: old.houseId, after: nf.houseId }], provenance: "simulation", why: "先の指導者が退き、継承者も同じ家系の親族もいなかったため、別の家系が立った" });
      continue;
    }
    if (!cur) { const f = createFigure(ctx, st, { name: L.name, birthName: L.birthName, bornAt: L.bornAt, houseId: null }); f.houseId = newHouse(ctx, st, f); st.leaderFigureId = f.id; cur = f; }
    // 継承者の指名（v5 の heir フラグ）: 指導者に実際の子が生まれる。出生は継承者として指名された時点の事実
    // v7.12: 世襲の国で継承者がいない（子がいない）まま年を重ねた元首には、20〜45 歳のうちに継承者が定まる（以前は 15 か国中 13 か国で空のままだった）
    if (!L.heir && !st.heirFigureId && cur.diedAt == null && mi % 12 === 0 && ["chiefdom", "kingdom", "empire", "theocracy"].includes(st.polity)) { const ag = (mi - cur.bornAt) / 12; if (ag >= 20 && ag <= 45 && hashSeed(civ.historySeed, "heir", st.id, mi) % 100 < 22) L.heir = true; }
    if (L.heir && !st.heirFigureId && cur.diedAt == null) {
      const grp = civ.groups[st.capitalGroupId], lang = languageOfGroup(grp), r = ctx.rng, ageGap = Math.max(AGE_MIN, 20 * 12 + Math.floor(r() * 120)), born = Math.min(mi - 12, cur.bornAt + ageGap);
      const fresh = (lang && civ.languages[lang] ? nameFor(civ, r, lang, "person") : null) ?? `${L.parts?.given ?? baseOfLeader(L.name)}の子`, kin = leaderRng(civ, st, "heirname"), roll = kin(), elder = st.names2 ? civ.figures[cur.parents?.[0]] : null, own = L.parts?.given ?? baseOfLeader(L.name), anc = roll < 0.35 ? own : elder && roll < 0.55 ? elder.parts?.given ?? baseOfLeader(elder.name) : fresh; // 親や祖父母の名を受け継ぐことがある
      const child = createFigure(ctx, st, { name: anc, bornAt: born, houseId: cur.houseId, parents: [cur.id], role: "heir" });
      cur.children.push(child.id); st.heirFigureId = child.id;
      makeEvent(civ, ids, { kind: "heir_named", title: `${st.name}の${cur.name}が継承者${child.name}を定めた`, participants: [{ entityId: st.id, role: "state" }, { entityId: cur.id, role: "parent" }, { entityId: child.id, role: "heir" }], provenance: "simulation", why: "指導者に子が生まれ、継承者に定められた" });
    }
    // v7.10: 為政者と継承者に、生い立ち・家族などの事実（persona）を一度だけ付ける。乱数は人物 ID から決まり、世界の乱数・採番を変えない
    if (cur && !cur.persona) cur.persona = makePersona(ctx, st, cur);
    { const hf = st.heirFigureId ? civ.figures[st.heirFigureId] : null; if (hf && !hf.persona) hf.persona = makePersona(ctx, st, hf); }
  }
  for (const st of Object.values(civ.states)) if (st.alive) noteReign(civ, st); // このステップで立った為政者を、同じ月の台帳に載せる
  if (mi % 12 === 0) stepMortality(ctx);
  if (mi % 12 === 0) ensurePersonas(ctx, { cap: 120 }); // 旧セーブの人物・没した人物の没後の事実を、年に 1 度ずつ補う
}
/* v7.12: 寿命。官職を離れた人物・継承者になれなかった人・党や状況の人物にも、没年がある。
 *   没する年齢は人物 ID から決まる（乱数列を使わないので世界の再現性を崩さない）。官職にある指導者と、いまの継承者は、
 *   これまでどおり世界の流れで退く。年に 1 度、寿命を過ぎた存命の人物の没年を、生年＋寿命の月に定める（旧セーブの「死なない人物」もここで直る）。 */
const LIFESPAN_ROLES_SKIP = new Set(["official", "officer"]); // 在職中だけ官職の処理（posts.js）が没を決める
export const lifespanMonths = (civ, id) => { const a = hashSeed(civ.historySeed, "life", id, 1) % 1000, b = hashSeed(civ.historySeed, "life", id, 2) % 1000; return Math.round((36 + ((a + b) / 2000) * 52) * 12); }; // 36〜88 歳（中央 62 歳）
export function stepMortality(ctx, cap = 800) {
  const { civ } = ctx, mi = civ.monthIndex, inUse = new Set();
  for (const st of Object.values(civ.states)) if (st.alive) { if (st.leaderFigureId) inUse.add(st.leaderFigureId); if (st.heirFigureId) inUse.add(st.heirFigureId); }
  let n = 0;
  const inOffice = (f) => { const o = f.posts?.[f.posts.length - 1]; return !!o && o.to == null && !!civ.states[o.stateId]?.alive; };
  for (const f of Object.values(civ.figures ?? {})) {
    if (f.diedAt != null || inUse.has(f.id) || (LIFESPAN_ROLES_SKIP.has(f.role) && inOffice(f)) || f.bornAt == null) continue;
    const end = f.bornAt + lifespanMonths(civ, f.id); if (end > mi) continue;
    f.diedAt = Math.max(end, f.leftOfficeAt ?? 0, f.history?.[0]?.at ?? 0); f.history.push({ at: f.diedAt, kind: "died", why: "老衰" });
    enqueue(ctx, "hist", f.id, f.diedAt); enqueue(ctx, "fig", f.id, f.diedAt);
    if (++n >= cap) break;
  }
  return n;
}
/** 過去の時点の人物（生没で判定）。history の過去復元と同じ考え方 */
export const figuresAt = (civ, month) => Object.values(civ.figures ?? {}).filter((f) => f.history[0].at <= month && (f.diedAt == null || f.diedAt > month));
/** 家系を辿る（祖先）。知られている親だけ */
export function ancestorsOf(civ, id) { const out = []; let cur = civ.figures?.[id]; while (cur?.parents) { const p = civ.figures[cur.parents[0]]; if (!p) break; out.push(p.id); cur = p; } return out; }

/** 都市の一覧（集落の段階が町・都市のもの）と、その属性（国家・交易・資源）。名前は言語から */
export function listCities(ctx) {
  const { world, civ } = ctx, ce = world.cell, out = [];
  for (const s of Object.values(civ.settlements)) {
    if (s.stage === "village") continue; const g = civ.groups[s.groupId]; if (!g) continue;
    const st = g.stateId ? civ.states[g.stateId] : null;
    out.push({ id: s.id, name: s.name ?? null, stage: s.stage, pop: s.pop, cell: s.cell, stateId: st?.id ?? null, coastal: ce.coastDist[s.cell] <= 1, river: !!ce.river[s.cell], resource: ce.resource ? ce.resource[s.cell] : 0, trade: st ? Object.values(st.econ?.trade ?? {}).reduce((a, b) => a + b, 0) : 0 });
  }
  return out.sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1));
}
/** 月次: 町以上になった集落に、その土地の言語で名前を付ける（一度だけ。付いた名前は変わらない） */
export function stepCities(ctx) {
  const { civ } = ctx; if (!civ.options.wcde || civ.monthIndex % 12 !== 0) return;
  for (const s of Object.values(civ.settlements)) {
    if (s.name || s.stage === "village") continue; const g = civ.groups[s.groupId]; const lang = languageOfGroup(g); if (!lang) continue;
    s.name = nameFor(civ, ctx.rng, lang, "place") ?? null;
  }
}
// v6.20.0: 人物の履歴の整理（没して 60 年以上: 履歴を最初と最後の 2 件に縮める）と、古い人物の整理は、コンパクション・キュー（civ/compaction-queue.js）が毎月、決まった件数ずつ行う。
