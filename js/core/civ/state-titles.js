// v7.12 差分: 国名カタログ。固定の地名（大西洋・北太平洋など）は一切持たない。
// 名前の素材は、必ず生成済みの世界データから取る（首都の集落名・遺跡・滅んだ国・州の地方名・文化名・宗教名・資源・災厄の名）。
// 号（称号）は、時代では分けない。どの号も通常の時代にも災厄後にも使え、災厄後は「選ばれやすさ（重み）」と成立の経緯だけが変わる。
// 号なしの固有名（Night City 型）は例外ではなく、正式な命名方式の一つ（stateTitle: null）。
// 組織系の号（統治機構・評議会・戦線など）も、そのまま国名になり得る。国家か機関かは名前の字面では決めず、実体（領域・主権）で決まる。
//   formState が作る時点で、領域と主権を持つ政治体なので、ここで作る名前はすべて国名（機関名は別オブジェクト）。
import { hashSeed } from "./civ-state.js";
import { dominant } from "./cohorts.js";
import { RES_NAMES } from "../world/worldgen.js";
import { provinceNameOf } from "../wcde/domains/regions.js";
import { rngOf } from "./civ-state.js";
import { languageOfGroup, nameFor, rootWord } from "../wcde/domains/language.js";
import { LAND_WATER } from "../world/worldgen.js";

const ROW = { カ: "ガ", キ: "ギ", ク: "グ", ケ: "ゲ", コ: "ゴ", サ: "ザ", シ: "ジ", ス: "ズ", セ: "ゼ", ソ: "ゾ", タ: "ダ", テ: "デ", ト: "ド", ハ: "バ", ヒ: "ビ", フ: "ブ", ヘ: "ベ", ホ: "ボ", ガ: "カ", ギ: "キ", グ: "ク", ゲ: "ケ", ゴ: "コ", ザ: "サ", ジ: "シ", ダ: "タ", デ: "テ", ド: "ト", バ: "ハ", ビ: "ヒ", ブ: "フ", ベ: "ヘ", ボ: "ホ", ラ: "ナ", ル: "ヌ", レ: "ネ", ロ: "ノ", ナ: "ラ", ヌ: "ル", ネ: "レ", ノ: "ロ", マ: "ミ", ミ: "マ", ム: "モ", モ: "ム", ヤ: "ア", ユ: "ウ", ヨ: "オ" };
/** 旧世界の名の訛り: 一つの音が濁る・変わる、または語中の一音が落ちる（残りが 3 字以上のとき） */
export function worn(name, h) {
  const cs = [...name]; const k = 1 + (h % Math.max(1, cs.length - 1)); if (ROW[cs[k]]) cs[k] = ROW[cs[k]]; else if (cs.length >= 5 && h % 3 === 0) cs.splice(k, 1); return cs.join("");
}
const strip = (s, re) => String(s ?? "").replace(/[（(].*$/, "").replace(re, "");

const tCache = new WeakMap();
/** 陸塊と水域（海・湖）の連結成分。世界ごとに 1 回だけ作る。水域名・大陸名・方角の素材になる（名前は世界にあらかじめ無いので、ここから決定的に作る）。 */
function terrainOf(world) {
  let T = tCache.get(world); if (T) return T;
  const c = world.cell, m = world.mesh, V = m.cellCount, off = m.neighborOffsets, nb = m.neighborIds, lw = c.landWater, lat = c.lat;
  const lab = new Int32Array(V).fill(-1), q = new Int32Array(V), size = [], cls = [], latMin = [], latMax = []; let n = 0, landCells = 0;
  for (let s0 = 0; s0 < V; s0++) {
    if (lab[s0] >= 0) continue; const k0 = lw[s0]; let hq = 0, tq = 0, lo = Infinity, hi = -Infinity; q[tq++] = s0; lab[s0] = n;
    while (hq < tq) { const x = q[hq++]; if (lat[x] < lo) lo = lat[x]; if (lat[x] > hi) hi = lat[x]; for (let k = off[x]; k < off[x + 1]; k++) { const j = nb[k]; if (lab[j] < 0 && lw[j] === k0) { lab[j] = n; q[tq++] = j; } } }
    size.push(tq); cls.push(k0); latMin.push(lo); latMax.push(hi); if (k0 === LAND_WATER.LAND) landCells += tq; n++;
  }
  T = { lab, size, cls, latMin, latMax, V, landCells }; tCache.set(world, T); return T;
}
/** 首都から近い水域（歩いて 6 セル以内）の成分番号。なければ -1 */
function nearestWater(world, cell, T, depth = 6) {
  const m = world.mesh, off = m.neighborOffsets, nb = m.neighborIds, seen = new Set([cell]); let cur = [cell];
  for (let d = 0; d < depth; d++) { const nx = []; for (const x of cur) for (let k = off[x]; k < off[x + 1]; k++) { const j = nb[k]; if (seen.has(j)) continue; seen.add(j); if (world.cell.landWater[j] !== LAND_WATER.LAND) return T.lab[j]; nx.push(j); } cur = nx; }
  return -1;
}
/** 資源から、企業の事業の語（世界に実在する資源だけ） */
const INDUSTRY = Object.freeze({ 鉄: "製鉄", 銅: "精銅", 錫: "製錬", 金: "金鉱", 石炭: "炭鉱", 塩: "製塩", 木材: "林業", 漁場: "水産", 石材: "採石", 粘土: "窯業", 宝石: "宝飾" });
const GENERIC_BIZ = Object.freeze(["商会", "運輸", "開発", "興業"]);
const SYMBOL_KEYS = Object.freeze(["wolf", "horse", "sun", "moon", "star", "fire", "wind", "iron", "gold", "stone", "salt"]);
const safe = (f) => { try { return f(); } catch { return null; } };

/** 素材（世界データ）を集める。無いものは空配列＝その素材を要する号は選ばれない。 */
function gatherMaterials(civ, world, cap, base, h, dist) {
  const M = { place: [], former: [], people: [], faith: [], res: [], event: [], founder: [], region: [], water: [], land: [], corp: [], corpPre: [], symbol: [], nick: [], compound: [], facility: [], waterKind: null, landKind: null, dir: null };
  const D = civ.wcde?.darkAge, settle = cap.settlementId ? civ.settlements?.[cap.settlementId] : null, lang = languageOfGroup(cap);
  if (settle?.name) M.place.push({ t: settle.name, o: "place" });
  if (base) M.place.push({ t: base, o: "generated" });
  // 遺跡（旧世界の都市）: 近いものの名を、土地の音で崩した形（旧称継承）。崩す前の名は旧施設の固有名
  let ruin = null, bd = 900; for (const r of civ.wcde?.ruins ?? []) { if (!r.name) continue; const d = dist(world, cap.cell, r.cell); if (d < bd) { bd = d; ruin = r.name; } }
  if (ruin) { M.former.push({ t: worn(ruin, h >>> 3), o: "ruin" }); M.facility.push({ t: ruin, o: "facility" }); }
  // 滅んだ国: 近くに首都があった国の語根（旧国家名）
  let n = 0; for (const s of Object.values(civ.states)) {
    if (s.alive || n > 400) continue; const cg = civ.groups?.[s.capitalGroupId]; if (!cg) continue; n++;
    if (dist(world, cap.cell, cg.cell) > 900) continue; const b = strip(s.nameBase ?? s.name, /(共和国|王国|帝国|公国|連邦|連合|同盟|連盟|共同体)$/); if (b && [...b].length >= 2) M.former.push({ t: b, o: "former", polity: s.polity });
  }
  const dm = dominant(cap), cu = dm?.cultureId ? civ.cultures?.[dm.cultureId]?.name : null, rel = dm?.religionId ? civ.religions?.[dm.religionId] : null, rl = rel?.name;
  if (cu) { const b = strip(cu, /(人|族)$/); if ([...b].length >= 2) M.people.push({ t: b, o: "ethnic" }); }
  if (rl) { const b = strip(rl, /(教|派|信仰)$/); if ([...b].length >= 2) M.faith.push({ t: b, o: "faith" }); }
  let pv = null; try { pv = provinceNameOf(civ, cap.cell, world); } catch { /* 州の名が作れない世界では使わない */ }
  if (pv) M.region.push({ t: pv, o: "region" });
  const mask = world.cell?.resource?.[cap.cell] ?? 0; for (const b of Object.keys(RES_NAMES)) if (mask & Number(b)) M.res.push({ t: RES_NAMES[b], o: "resource" }); // 実在する資源だけ
  const cat = (civ.wcde?.catastrophes ?? []).slice(-1)[0]; if (cat?.name && cat.name !== "名もなき災厄" && [...cat.name].length <= 8 && !/[「」『』]/.test(cat.name)) M.event.push({ t: cat.name, o: "event" });
  // 水域名・大陸名・方角: 世界の地形（連結成分）から。名前は成分ごとに決定的に作る
  if (lang && world.mesh && world.cell?.landWater) {
    const T = terrainOf(world), word = (tag, label) => safe(() => nameFor(civ, rngOf(hashSeed(civ.historySeed, tag, label)), lang, "place", { max: 4 })), w = nearestWater(world, cap.cell, T);
    if (w >= 0 && T.size[w] >= 3) {
      const isLake = T.cls[w] === LAND_WATER.LAKE, share = T.size[w] / T.V, kind = isLake ? "湖" : share >= 0.03 ? "洋" : share >= 0.003 ? "海" : "湾", stem = word("waterbody", w);
      if (stem) { M.water.push({ t: stem + kind, o: "water" }); M.waterKind = kind; }
    }
    const L = T.lab[cap.cell]; if (L >= 0 && T.cls[L] === LAND_WATER.LAND && T.size[L] >= 4) {
      const share = T.size[L] / Math.max(1, T.landCells), kind = share >= 0.12 ? "大陸" : "島", stem = word("landmass", L);
      if (stem) { M.land.push({ t: stem + kind, o: "landmass" }); M.landKind = kind; }
      const span = T.latMax[L] - T.latMin[L]; if (kind === "大陸" && span > 0.35) { const r = (world.cell.lat[cap.cell] - T.latMin[L]) / span; M.dir = r > 0.75 ? "北" : r < 0.25 ? "南" : null; } // 方角は、大陸が十分に広く、首都が端にあるときだけ
    }
  }
  // 企業: 世界に企業のデータは無いので、旧世界の企業の名残（遺跡）か、株式会社・機械工業の技術から、事業の名を作る。素材は実在する資源・土地の名
  const known = cap.tech?.known ?? {};
  if (known.joint_stock || known.industry || (D && ruin)) {
    const pre = [settle?.name, ruin ? worn(ruin, h >>> 3) : null, base].filter(Boolean), biz = M.res.length ? M.res.map((r) => INDUSTRY[r.t]).filter(Boolean) : [];
    const nouns = biz.length ? biz : GENERIC_BIZ;
    pre.slice(0, 3).forEach((P, i) => { M.corpPre.push({ t: P, o: "corp" }); const nn = nouns[(h >>> (4 + i)) % nouns.length]; M.corp.push({ t: P + nn, o: "corp", pre: P }); });
  }
  // 象徴: 言語の語根（狼・馬・日・月・星・火・風・鉄・金・石・塩）の語と、宗教の神の名
  if (lang) for (let i = 0; i < 3; i++) { const w = safe(() => rootWord(civ, lang, SYMBOL_KEYS[(h >>> (5 + i * 3)) % SYMBOL_KEYS.length])); if (w && !M.symbol.some((x) => x.t === w)) M.symbol.push({ t: w, o: "symbol" }); }
  if (rel?.deity) { const d = strip(rel.deity, /(神|の神)$/); if ([...d].length >= 2) M.symbol.push({ t: d, o: "symbol" }); }
  // 通称: 周りの勢力がつける呼び名（資源・宗教・水辺・大地から）
  for (const r of M.res) M.nick.push({ t: `${r.t}の民`, o: "nickname" }); for (const f of M.faith) M.nick.push({ t: `${f.t}の民`, o: "nickname" });
  for (const x of M.water) M.nick.push({ t: `${x.t}の民`, o: "nickname" }); for (const x of M.land) M.nick.push({ t: `${x.t}の民`, o: "nickname" });
  // 合成固有名: 都市の名と、旧世界・民族・信仰・地方・資源の名を結ぶ
  const A = M.place[0]; if (A) for (const k of ["former", "people", "faith", "region", "res"]) { const B = M[k][0]; if (B && B.t !== A.t) M.compound.push({ t: `${A.t}・${B.t}`, o: "compound" }); }
  M.hasRegion = M.region.length > 0; M.disasterAt = D?.from ?? null;
  return M;
}

/** カタログ。w(k): 選ばれやすさ（0 で候補から外れる）。base: 素材の種類（null は素材不要）。fmt(B): 国名。bare: 号なし。 */
const E = (id, family, base, fmt, w, o = {}) => ({ id, family, base, fmt, w, ...o });
const CATALOG = [
  // 固有名型（号なし）
  E("N01", "bare", "place", (B) => B, (k) => (k.early ? 1.0 : 1.5) * (k.city ? 1.4 : 1), { bare: true }),
  E("N13", "bare", "former", (B) => B, (k) => (k.early ? 1.5 : 0.6), { bare: true }),
  E("N03", "bare", "people", (B) => B, (k) => 0.7, { bare: true }),
  E("N10", "bare", "faith", (B) => B, (k) => (k.via === "religious_polity" ? 1.3 : 0.25), { bare: true }),
  E("N05", "bare", "event", (B) => B, (k) => (k.early ? 0.5 : 0), { bare: true }),
  E("N02", "bare", "founder", (B) => B, (k) => (k.city ? 0.35 : 0), { bare: true }),
  E("N09", "bare", "region", (B) => B, (k) => 0.5, { bare: true }),
  // 君主・世襲
  E("T02", "monarchy", "place", (B) => `${B}王国`, (k) => (k.pol === "kingdom" ? 1.6 : 0)),
  E("T04", "monarchy", "place", (B) => `${B}公国`, (k) => (k.pol === "kingdom" ? 0.6 : k.pol === "chiefdom" && k.city ? 0.5 : 0)),
  E("T03", "monarchy", "place", (B) => `${B}帝国`, (k) => (k.pol === "empire" && k.nG >= 6 ? 1.4 : 0)), // 領土が広いだけでは付けない。帝制の政体に限る
  E("T11", "monarchy", "founder", (B) => `${B}王朝`, (k) => (k.pol === "kingdom" || k.pol === "empire" ? 0.4 : 0)),
  E("T06", "monarchy", "people", (B) => `${B}首長国`, (k) => (k.pol === "chiefdom" ? 0.8 : 0)),
  // 共和・市民
  E("T01", "republic", "place", (B) => `${B}共和国`, (k) => (k.pol === "republic" ? 1.6 : 0)),
  E("T09", "republic", "place", (B) => `${B}市民共和国`, (k) => (k.pol === "republic" && k.city ? 1.0 : 0)),
  E("T12", "republic", "place", (B) => `${B}都市共和国`, (k) => (k.pol === "republic" && k.city ? 0.9 : 0)),
  // 神権・宗教
  E("T07", "faith", "faith", (B) => `${B}神権国`, (k) => (k.pol === "theocracy" ? 1.2 : 0)),
  E("O02", "faith", "faith", (B) => `${B}教団領`, (k) => (k.pol === "theocracy" || k.via === "religious_polity" ? 0.9 : 0)),
  E("T13", "faith", "faith", (B) => `${B}聖庁領`, (k) => (k.pol === "theocracy" ? 0.7 : 0)),
  E("O16", "faith", "faith", (B) => `${B}信徒共同体`, (k) => (k.via === "religious_polity" ? 0.8 : 0.1)),
  E("O04", "faith", "faith", (B) => `${B}守護団`, (k) => (k.early && k.via === "religious_polity" ? 0.5 : 0.1)),
  // 氏族・民族
  E("I01", "clan", "people", (B) => `${B}氏族連合`, (k) => (k.via === "nomad_confederation" || k.pol === "tribal" || k.pol === "chiefdom" ? 1.1 : 0.15)),
  E("I02", "clan", "people", (B) => `${B}諸氏族同盟`, (k) => (k.nG >= 3 && (k.pol === "tribal" || k.via === "nomad_confederation") ? 0.8 : 0)),
  E("I03", "clan", "people", (B) => `${B}汗国`, (k) => (k.via === "nomad_confederation" ? 1.0 : 0)),
  // 連合・統合（構成単位が複数あるときだけ）
  E("U05", "composite", "place", (B) => `${B}連邦`, (k) => (k.nG >= 3 && k.via === "agri_union" ? 1.5 : k.nG >= 3 ? 0.3 : 0)),
  E("U03", "composite", "place", (B) => `${B}連合`, (k) => (k.nG >= 3 && k.via === "defense_league" ? 1.4 : k.nG >= 3 ? 0.3 : 0)),
  E("U01", "composite", "people", (B) => `${B}同盟`, (k) => (k.nG >= 2 && k.via === "defense_league" ? 1.1 : 0.1)),
  E("U02", "composite", "place", (B) => `${B}連盟`, (k) => (k.nG >= 3 && k.via === "defense_league" ? 0.8 : 0)),
  E("U06", "composite", "people", (B) => `${B}共同体`, (k) => (k.nG >= 3 ? 0.7 : 0)),
  E("U04", "composite", "faith", (B) => `${B}連合体`, (k) => (k.nG >= 3 ? 0.5 : 0)),
  E("U08", "composite", "place", (B) => `${B}諸都市連合`, (k) => (k.nG >= 4 && (k.via === "defense_league" || k.via === "city_state") ? 0.8 : 0)),
  E("U09", "composite", "region", (B) => `${B}諸地域連合`, (k) => (k.nG >= 4 && k.hasRegion ? 0.6 : 0)),
  // 都市・自治（都市の法的地位。実在の都市名・立地から）
  E("R01", "city", "place", (B) => `${B}自由市`, (k) => (k.city ? (k.early ? 1.1 : 0.7) : 0)),
  E("R03", "city", "place", (B) => `${B}独立市`, (k) => (k.city || k.via === "secession" ? 0.9 : 0)),
  E("R02", "city", "place", (B) => `${B}自治市`, (k) => (k.city ? 0.7 : 0)),
  E("T10", "city", "place", (B) => `${B}市`, (k) => (k.city ? 1.3 : 0)),
  E("S01", "site", "place", (B) => `${B}湊市`, (k) => (k.city && k.coast ? (k.early ? 0.5 : 1.0) : 0)), // 海に面しているときだけ
  E("S02", "site", "place", (B) => `${B}泉市`, (k) => (k.city && k.river ? (k.early ? 0.4 : 0.9) : 0)),
  E("S03", "site", "place", (B) => `${B}砦市`, (k) => (k.city ? (k.early ? 0.5 : 0.8) : 0)),
  E("S04", "site", "place", (B) => `${B}工房市`, (k) => (k.city && k.hasRes ? (k.early ? 0.4 : 0.9) : 0)),
  E("S05", "site", "place", (B) => `${B}谷国`, (k) => (!k.city && k.river ? (k.early ? 0.3 : 0.9) : 0)),
  E("S06", "site", "place", (B) => `${B}の堰国`, (k) => (!k.city && k.river ? (k.early ? 0.3 : 0.8) : 0)),
  E("S07", "site", "place", (B) => `${B}砦国`, (k) => (!k.city ? (k.early ? 0.3 : 0.8) : 0)),
  // 地域自治（州に相当する区画が世界に成立しているときだけ）
  E("R04", "region", "region", (B) => `${B}自由州`, (k) => (k.hasRegion && !k.city ? (k.via === "secession" ? 1.4 : 0.5) : 0)),
  E("R05", "region", "region", (B) => `${B}自治州`, (k) => (k.hasRegion && !k.city ? (k.via === "secession" ? 1.0 : 0.4) : 0)),
  E("R07", "region", "region", (B) => `${B}自治領`, (k) => (k.hasRegion && !k.city ? 0.5 : 0)),
  E("R08", "region", "region", (B) => `${B}自由領`, (k) => (k.hasRegion && !k.city ? 0.4 : 0)),
  // 継承・再建（旧世界の名が実在するときだけ。号は時代で分けない）
  E("G01", "succession", "former", (B) => `${B}継承政府`, (k) => (k.early ? 0.9 : 0.25)),
  E("G02", "succession", "former", (B) => `${B}再建政府`, (k) => (k.early ? 1.0 : 0.25)),
  E("G06", "succession", "former", (B) => `${B}復興政府`, (k) => (k.early ? 0.8 : 0.2)),
  E("G03", "succession", "place", (B) => `${B}臨時政府`, (k) => (k.early ? 1.0 : 0.15)),
  E("G04", "succession", "place", (B) => `${B}暫定政府`, (k) => (k.early ? 0.7 : 0.1)),
  E("A01", "succession", "former", (B) => `新${B}`, (k) => (k.early ? 1.0 : 0.5)),
  E("A02", "succession", "former", (B) => `${B}再興国`, (k) => (k.early ? 0.9 : 0.4)),
  E("A03", "succession", "former", (B) => `${B}復興共和国`, (k) => (k.pol === "republic" ? (k.early ? 1.0 : 0.4) : 0)),
  E("A04", "succession", "former", (B) => `第二${B}共和国`, (k) => (k.pol === "republic" && k.formerRepublic ? 0.9 : 0), { needFormerRepublic: true }), // 滅んだ共和制の国が実在するときだけ
  // 運動・戦線（最初は運動でも、国家として成立すれば国名になる）
  E("O06", "movement", "people", (B) => `${B}統一戦線`, (k) => (k.via === "defense_league" ? 1.1 : 0.15)),
  E("O05", "movement", "people", (B) => `${B}解放戦線`, (k) => (k.via === "secession" ? 1.2 : 0.1)),
  E("O08", "movement", "region", (B) => `${B}独立運動`, (k) => (k.via === "secession" ? 0.9 : 0)),
  E("O07", "movement", "former", (B) => `${B}再建運動`, (k) => (k.early ? 0.8 : 0.1)),
  // 評議・機構（国名にもなる。素材のいらない「中央統治機構」型もある）
  E("G11", "organ", null, () => "中央統治機構", (k) => (k.early ? 0.5 : 0.1)),
  E("G09", "organ", "place", (B) => `${B}統治評議会`, (k) => (k.early ? 0.8 : 0.3), { ab: "治評" }),
  E("G05", "organ", "place", (B) => `${B}統合評議会`, (k) => (k.nG >= 2 ? (k.early ? 0.8 : 0.4) : 0), { ab: "合評" }),
  E("G08", "organ", "place", (B) => `${B}国家評議会`, (k) => 0.35, { ab: "国評" }),
  E("G12", "organ", "place", (B) => `${B}行政機構`, (k) => (k.early ? 0.5 : 0.2), { ab: "行機" }),
  E("G10", "organ", "former", (B) => `${B}復興委員会`, (k) => (k.early ? 0.7 : 0.1), { ab: "復委" }),
  E("O12", "organ", "place", (B) => `${B}保全機構`, (k) => (k.early ? 0.4 : 0.1), { ab: "保機" }),
  // 象徴・通称・合成・施設（固有名型の残り）
  E("N04", "bare", "symbol", (B) => B, (k) => (k.early ? 0.8 : 0.5), { bare: true }),
  E("N06", "bare", "nick", (B) => B, (k) => (k.early ? 0.35 : 0.5), { bare: true }),
  E("N14", "bare", "compound", (B) => B, (k) => 0.4, { bare: true }),
  E("N08", "bare", "facility", (B) => B, (k) => (k.early ? 0.35 : 0.1), { bare: true }),
  E("O01", "symbol", "symbol", (B) => `${B}同胞団`, (k) => (k.early ? 0.7 : 0.3)),
  E("O03", "symbol", "symbol", (B) => `${B}騎士団`, (k) => (k.early ? 0.45 : 0.2)),
  E("O15", "symbol", "symbol", (B) => `${B}結社`, (k) => (k.early ? 0.5 : 0.25)),
  // 水域・大陸・方角（世界の地形から作った名前だけ）
  E("W01", "water", "water", (B) => `環${B}連盟`, (k) => ((k.waterKind === "洋" || k.waterKind === "海") && k.coast && k.nG >= 3 ? (k.early ? 0.5 : 1.0) : 0)),
  E("W02", "water", "water", (B) => `${B}沿岸連合`, (k) => (k.waterKind && k.coast && k.nG >= 3 ? 1.0 : 0)),
  E("W03", "water", "water", (B) => `${B}商業共同体`, (k) => (k.waterKind && k.coast && k.trade ? (k.early ? 0.4 : 0.9) : 0)),
  E("W04", "water", "water", (B) => `${B}諸港連合`, (k) => (k.waterKind && k.coast && k.nG >= 3 && k.trade ? 0.7 : 0)),
  E("W05", "water", "water", (B) => `${B}同盟`, (k) => (k.waterKind && k.coast && k.nG >= 2 ? 0.5 : 0)),
  E("L01", "land", "land", (B) => `${B}連邦`, (k) => (k.landKind === "大陸" && k.nG >= 3 ? 0.8 : 0)),
  E("L02", "land", "land", (B) => `${B}交易同盟`, (k) => (k.landKind === "大陸" && k.trade ? (k.early ? 0.4 : 0.9) : 0)),
  E("L03", "land", "land", (B) => `${B}諸国連合`, (k) => (k.landKind === "大陸" && k.nG >= 3 ? 0.6 : 0)),
  E("L04", "land", "land", (B) => `${B}自治共同体`, (k) => (k.landKind === "島" ? 0.8 : 0)),
  E("L05", "land", "land", (B) => `${B}連合`, (k) => (k.landKind === "島" && k.nG >= 2 ? 0.6 : 0)),
  E("D01", "dir", null, (B, k) => `${k.dir}方諸地域連合`, (k) => (k.dir && k.hasRegion ? 0.8 : 0)),
  E("D02", "dir", null, (B, k) => `${k.dir}方同盟`, (k) => (k.dir && k.nG >= 2 ? 0.7 : 0)),
  E("D03", "dir", null, (B, k) => `${k.dir}方資源連合`, (k) => (k.dir && k.hasRes ? 0.6 : 0)),
  E("D04", "dir", null, (B, k) => `${k.dir}方自由州`, (k) => (k.dir && k.hasRegion && !k.city ? 0.6 : 0)),
  E("D05", "dir", null, (B, k) => `${k.dir}方統合評議会`, (k) => (k.dir && k.early ? 0.5 : 0)),
  E("D06", "dir", null, (B, k) => `${k.dir}方企業諸領`, (k) => (k.dir && k.hasCorp ? 0.8 : 0)),
  // 企業・産業（企業は、旧世界の遺跡か、株式会社・機械工業の技術があるときの事業として作る）
  E("N11", "enterprise", "corp", (B) => B, (k) => (k.city ? (k.early ? 0.5 : 0.35) : 0.15), { bare: true }),
  E("E01", "enterprise", "corpPre", (B) => `${B}企業連合`, (k) => (k.early ? 1.0 : 0.8), { ab: "企連" }),
  E("E02", "enterprise", "corpPre", (B) => `${B}企業諸領`, (k) => (k.early ? 0.8 : 0.6), { ab: "企領" }),
  E("E03", "enterprise", "corp", (B) => `${B}管理領`, (k) => (k.early ? 0.9 : 0.7)),
  E("E12", "enterprise", "corp", (B) => `${B}企業自治領`, (k) => (k.early ? 0.6 : 0.5)),
  E("E13", "enterprise", "corp", (B) => `${B}産業管理政府`, (k) => (k.early ? 0.6 : 0.4)),
  E("E04", "enterprise", "corpPre", (B) => `${B}産業連合`, (k) => (k.hasRes ? 0.7 : 0.3), { ab: "産連" }),
  E("E14", "enterprise", "corpPre", (B) => `${B}開発機構`, (k) => (k.early ? 0.6 : 0.4)),
  E("E15", "enterprise", "corpPre", (B) => `${B}コーポレート連合`, (k) => 0.35),
  E("E16", "enterprise", "corpPre", (B) => `${B}企業連盟`, (k) => (k.nG >= 3 ? 0.6 : 0.3)),
  // 交易・資源（世界に実在する資源・交易の立地だけ）
  E("E06", "trade", "place", (B) => `${B}交易同盟`, (k) => (k.trade ? (k.early ? 0.4 : 1.0) : 0), { ab: "交盟" }),
  E("E05", "trade", "place", (B) => `${B}商業連盟`, (k) => (k.trade ? (k.early ? 0.3 : 0.8) : 0), { ab: "商盟" }),
  E("E07", "trade", "res", (B) => `${B}資源管理区`, (k) => (k.hasRes ? (k.early ? 0.4 : 0.7) : 0)),
  E("E08", "trade", "res", (B) => `${B}経済共同圏`, (k) => (k.hasRes && k.trade ? 0.5 : 0)),
  E("E11", "trade", "place", (B) => `${B}水利連合`, (k) => (k.river && k.agri ? 0.8 : 0)),
];
export const TITLE_CATALOG = Object.freeze(CATALOG.map((e) => Object.freeze({ id: e.id, family: e.family, base: e.base, bare: !!e.bare })));

const pickW = (arr, h) => { const tot = arr.reduce((s, e) => s + e.w, 0); let r = ((h >>> 0) % 100000) / 100000 * tot; for (const e of arr) { r -= e.w; if (r < 0) return e; } return arr[arr.length - 1]; };

/**
 * 災厄後の国名。世界データの素材と、政体・成立経緯から、号を選んで名前を作る。決定的。
 * 戻り値: { name, official, abbr, base, title, origin, family, id, short, corp, nick }（作れない・重なるときは null）。
 *   title は号（号なしは null）、origin は素材の由来（place/ruin/former/ethnic/faith/region/resource/event/founder/generated/water/landmass/corp/symbol/nickname/compound/facility）、official は正式名（略称型のとき name と異なる）、corp は由来の企業名、nick は周りの勢力の通称、short は号を除いた短称。
 * opts: { st（作成中の国。polity・leader を使う）, dist（球面距離 km の関数）, nG（成立する集団の数） }
 */
export function postCollapseNameParts(civ, world, cap, base, via, id, opts) {
  const { st, dist, nG = 1 } = opts, h = hashSeed(civ.historySeed, "pcname", id), D = civ.wcde?.darkAge, age = Math.max(0, (civ.monthIndex - (D?.until ?? 0)) / 12);
  const M = gatherMaterials(civ, world, cap, base, h, dist);
  const fn = st?.leader?.birthName ?? st?.leader?.name; if (fn) { const parts = String(fn).split(/[・＝]/).filter(Boolean), sur = parts[parts.length - 1]; if (sur && [...sur].length >= 2) M.founder.push({ t: sur, o: "founder" }); }
  const settle = cap.settlementId ? civ.settlements?.[cap.settlementId] : null, ce = world.cell ?? {};
  const k = {
    early: age < 50, via, pol: st?.polity ?? "tribal", nG,
    city: via === "city_state" || settle?.stage === "city", coast: (ce.coastDist?.[cap.cell] ?? 99) <= 2, river: !!ce.river?.[cap.cell],
    hasRegion: M.hasRegion, hasRes: M.res.length > 0, hasCorp: M.corp.length > 0, waterKind: M.waterKind, landKind: M.landKind, dir: M.dir, agri: cap.subsistence === "agriculture",
    trade: (settle?.stage === "town" || settle?.stage === "city") && (((ce.coastDist?.[cap.cell] ?? 99) <= 2) || !!ce.river?.[cap.cell] || (civ.roads ?? []).some((r) => r.a === cap.settlementId || r.b === cap.settlementId)),
    formerRepublic: M.former.some((f) => f.polity === "republic"),
  };
  const taken = new Set(Object.values(civ.states).filter((x) => x.alive).map((x) => x.name));
  let pool = CATALOG.map((e) => ({ e, w: Math.max(0, e.w(k) || 0) })).filter((x) => x.w > 0 && (x.e.base === null || M[x.e.base]?.length) && (!x.e.needFormerRepublic || k.formerRepublic)).map((x) => ({ ...x.e, w: x.w }));
  for (let t = 0; t < 8 && pool.length; t++) {
    const e = pickW(pool, (h >>> ((t * 3) % 20)) ^ Math.imul(t, 40503)), cands = e.base === null ? [null] : e.id === "A04" ? M.former.filter((f) => f.polity === "republic") : M[e.base], c = cands[(h >>> 9) % cands.length];
    const B = c ? c.t : null, full = e.fmt(B, k);
    let name = full, abbr = false; // 略称型: 長い組織名は、略した形を国名にすることがある（正式名は officialName に残す）
    if (e.ab && B && [...full].length >= 8 && ((h >>> 13) % 10) < 3) { name = `${B}${e.ab}`; abbr = true; }
    if (name && !taken.has(name) && !taken.has(full) && (e.bare ? [...name].length >= 2 : true)) {
      const corp = c?.o === "corp" ? (c.pre ? c.t : (M.corp.find((x) => x.pre === c.t)?.t ?? null)) : null, nick = e.id === "N06" ? null : (M.nick[(h >>> 15) % Math.max(1, M.nick.length)]?.t ?? null);
      return { name, official: full, abbr, base: B, title: e.bare ? null : (B ? full.replace(B, "") : full) || null, origin: c ? c.o : "organ", family: e.family, id: e.id, short: e.bare || !B ? name : B, corp, nick };
    }
    pool = pool.filter((x) => x !== e);
  }
  return null;
}
