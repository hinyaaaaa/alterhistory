// v7.5.0: 組織図（xlsx「30 政体・役職候補ライブラリ」の設計ルール R01〜R20 に沿う）。
//   ・st.org = { nodes: [{ id（候補 ID）, name（国別の表示名・null なら候補名）, x, y, status: [状態の id…], k（役職の種類）, els: [要素の id…] }], links: [{ a, b, k: "command"|"appoint"|"oversee"|"fund"|"advise" }], els2: true, manual?: true }
//   ・v7.12: 役職は「統治の要素」（gov-elements.js。仕事内容で定義した 92 個）を入れる器。名前は政体の候補から自動で付く（文化限定・宗教条件付きは使わない）。矢印は 5 種類。
//   ・st.offices は st.org.nodes の候補 ID と同じ（旧い効果・維持費の計算がそのまま使える）。
//   ・建国時・政体変更時は、前の組織図を引き継がず、その政体の候補から一から作る（R06）。
//   ・矢印は「指揮」と「任命」の 2 種だけ（R09）。状態は 6 種で、各状態は国に 1 つの役職にだけ付く。1 つの役職に複数の状態は可（R10）。付けるのは必要な役職だけ（R11）。
//   ・上にあるほど公式な序列が高い（R08。実際の影響力とは別）。名前を変えても、候補の元データ・効果は変わらない（R12）。
import { OFFICE_LIB, ORIGINS, NOTES } from "./office-library.js";
import { composeGov, fillElements, ELEMENT_BY_ID } from "./gov-elements.js"; // v7.12: 統治の要素から役職を組み立てる
import { POLITY_LIST } from "./polity30.js";

export const STATUSES = Object.freeze([["head", "国家元首"], ["gov", "政府首班"], ["leg", "立法府代表"], ["jud", "司法府代表"], ["mil", "最高軍事指揮官"], ["rel", "最高神祇官"]]);
export const STATUS_JA = Object.freeze(Object.fromEntries(STATUSES));
export const LINK_KINDS = Object.freeze({ command: "指揮", appoint: "任命", oversee: "監査", fund: "予算", advise: "助言" }); // v7.12: 5 種類。指揮・任命は従来どおり／監督: 下の役職の不正・暴走を抑える（維持費がかかる）／予算: 財源を握り、下の役職の効きを支える／助言: 強制力のない知恵の流れ
export const HERED = Object.freeze(Object.fromEntries(POLITY_LIST.map((r) => [r.id, !!r.heredity])));
export const ORG_MIN = 3, NAME_MAX = 24;
const pad = (n, w) => String(n).padStart(w, "0");
export const libId = (no, i) => `AH-OFF-${pad(no, 2)}-${pad(i + 1, 3)}`;

/** 役職の ID → [表示名, 効果の分野]（regimes.js の OFFICES に足す）／政体ごとの候補 ID */
export const LIB_OFFICES = {}, LIB_BY_REGIME = {}, LIB_REGIME_OF = {};
for (const [rid, o] of Object.entries(OFFICE_LIB)) { const ids = []; o.rows.forEach((r, i) => { const id = libId(o.no, i); LIB_OFFICES[id] = [r[0], i === 0 ? "ruler" : r[4]]; LIB_REGIME_OF[id] = rid; ids.push(id); }); LIB_BY_REGIME[rid] = ids; }

/** その政体の候補（母集団）。cond: 宗教・文化・時代の条件がつく固有称号（宗教があるだけでは自動で解禁しない。R13） */
export function candidates(regime) {
  const o = OFFICE_LIB[regime]; if (!o) return [];
  return o.rows.map((r, i) => ({ id: libId(o.no, i), ja: r[0], field: r[1], origin: ORIGINS[r[2]], note: NOTES[r[3]], dom: i === 0 ? "ruler" : r[4], flags: r[5], cond: !!r[6], idx: i, o: r[2] }));
}
export const tierOf = (regime) => OFFICE_LIB[regime]?.tier ?? "基礎型";
export const summaryOf = (regime) => OFFICE_LIB[regime]?.sum ?? "";

/** 既定の組織図（その政体の候補から一から作る）。元首＋各状態の担い手＋分野ごとの代表。矢印と配置も自動 */
export function defaultOrg(regime, opt = {}) {
  const cs = candidates(regime); if (!cs.length) return { nodes: [], links: [] };
  const org = composeGov(cs, { tier: tierOf(regime), hered: HERED[regime] !== false, era: opt.era ?? 2, seed: opt.seed ?? "" }); // v7.12: 解禁された要素から役職を組み立てる（名前は候補から自動）
  autoLayout(org); return org;
}
/** v7.12: 置かれていない（解禁済みの）要素を役職へ入れる。古い保存の組織図の移行にも使う。置いた数を返す */
export const fillOrg = (org, regime, era = 2) => fillElements(org, { era, hered: HERED[regime] !== false, domOf: (id) => LIB_OFFICES[id]?.[1] });

/** 自動の配置: 上が高い序列。元首が最上段、状態を持つ役職が次の段、そのほかは親の下に並べる */
export function autoLayout(org) {
  const by = new Map(org.nodes.map((n) => [n.id, n])), depth = new Map(), kids = new Map();
  for (const l of org.links) { if (l.k !== "command" && l.k !== "appoint") continue; (kids.get(l.a) ?? kids.set(l.a, []).get(l.a)).push(l.b); } // 配置は指揮と任命の流れで決める
  const head = org.nodes.find((n) => n.status?.includes("head")) ?? org.nodes[0]; if (!head) return org;
  const q = [[head.id, 0]]; depth.set(head.id, 0); while (q.length) { const [id, d] = q.shift(); for (const k of kids.get(id) ?? []) if (!depth.has(k)) { depth.set(k, d + 1); q.push([k, d + 1]); } }
  for (const n of org.nodes) if (!depth.has(n.id)) depth.set(n.id, 1 + Math.max(0, ...depth.values()));
  const parent = new Map(); for (const [a, bs] of kids) for (const b of bs) if (!parent.has(b) && depth.get(b) === depth.get(a) + 1) parent.set(b, a);
  const rows = new Map(); for (const n of org.nodes) (rows.get(depth.get(n.id)) ?? rows.set(depth.get(n.id), []).get(depth.get(n.id))).push(n);
  let y = 0;
  for (const d of [...rows.keys()].sort((a, b) => a - b)) {
    const ns = rows.get(d).sort((a, b) => (by.get(parent.get(a.id))?.x ?? 0) - (by.get(parent.get(b.id))?.x ?? 0));
    for (let i = 0; i < ns.length; i += 4) { const line = ns.slice(i, i + 4); line.forEach((n, k) => { n.x = Math.round((k - (line.length - 1) / 2) * 280); n.y = y; }); y += 100; }
    y += 40;
  }
  return org;
}

/** 組織図の検証。エラー文または null */
export function checkOrg(regime, org) {
  const o = OFFICE_LIB[regime]; if (!o) return "未知の政体";
  if (!org || !Array.isArray(org.nodes) || !Array.isArray(org.links)) return "組織図が必要です";
  const ids = new Set(), st = new Map();
  for (const n of org.nodes) {
    if (typeof n?.id !== "string" || !n.id) return "役職の ID が不正です"; if (ids.has(n.id)) return "同じ役職が重複しています"; ids.add(n.id);
    if (LIB_REGIME_OF[n.id] !== regime) return `「${LIB_OFFICES[n.id]?.[0] ?? n.id}」は、この政体の候補にありません`;
    if (n.name != null && (typeof n.name !== "string" || !n.name.trim() || n.name.length > NAME_MAX)) return `表示名は 1〜${NAME_MAX} 文字`;
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) return "役職の位置が不正です";
    for (const s of n.status ?? []) { if (!STATUS_JA[s]) return "未知の状態です"; if (st.has(s)) return `状態「${STATUS_JA[s]}」は国に 1 つの役職にだけ付けられます`; st.set(s, n.id); }
  }
  { const seenEl = new Set(); for (const n of org.nodes) for (const e of n.els ?? []) { if (!ELEMENT_BY_ID[e]) return "未知の要素です"; if (seenEl.has(e)) return `要素「${ELEMENT_BY_ID[e].ja}」が重複しています`; seenEl.add(e); } } // v7.12: 1 つの要素は 1 つの役職にだけ入る
  if (org.nodes.length < ORG_MIN) return `役職は ${ORG_MIN} 以上`; if (!st.has("head")) return "国家元首の状態が付いた役職が必要です";
  const seen = new Set(); for (const l of org.links) { if (!LINK_KINDS[l?.k]) return "矢印は「指揮」「任命」「監督」「予算」「助言」の 5 種類だけです"; if (!ids.has(l.a) || !ids.has(l.b) || l.a === l.b) return "矢印の端が不正です"; const key = `${l.a}>${l.b}>${l.k}`; if (seen.has(key)) return "同じ矢印が重複しています"; seen.add(key); }
  return null;
}
export const orgToOffices = (org) => org.nodes.map((n) => n.id);
export const headOf = (org) => org?.nodes.find((n) => n.status?.includes("head"))?.id ?? null;
export const nameOf = (org, id, fallback) => org?.nodes.find((n) => n.id === id)?.name ?? fallback;
/** 役職の ID の一覧から組織図を作る（建国・AI・古い保存・役職の増減）。
 *  prev（同じ政体の前の組織図）があれば、残る役職の位置・表示名・状態・矢印を引き継ぐ。なければ、既定の組織図と同じ一覧ならそれを返し、違えば状態を候補の印から付けて配置する。
 *  別の政体の役職（旧い役職を含む）は入れない。入る役職がなければ既定の組織図。 */
export function orgFromIds(regime, ids, prev = null) {
  const lib = candidates(regime), idx = new Map(lib.map((c) => [c.id, c])), keep = [...new Set(ids)].filter((id) => idx.has(id));
  if (keep.length < ORG_MIN) return defaultOrg(regime);
  const def = defaultOrg(regime); if (!prev && keep.length === def.nodes.length && def.nodes.every((n) => keep.includes(n.id))) return def;
  const old = new Map((prev?.nodes ?? []).map((n) => [n.id, n])), nodes = keep.map((id) => { const o = old.get(id); return o ? { id, name: o.name ?? null, x: o.x, y: o.y, status: [...(o.status ?? [])], ...(o.k ? { k: o.k } : {}), els: [...(o.els ?? [])] } : { id, name: null, x: 0, y: 0, status: [], els: [] }; });
  const taken = new Set(nodes.flatMap((n) => n.status)), pickBy = (flag, st) => { if (taken.has(st)) return; const c = keep.map((id) => idx.get(id)).find((x) => x.flags.includes(flag) && !x.cond); if (c) { nodes.find((n) => n.id === c.id).status.push(st); taken.add(st); } };
  if (!taken.has("head")) { const h = idx.has(lib[0].id) && keep.includes(lib[0].id) ? lib[0].id : (keep.map((id) => idx.get(id)).find((x) => x.flags.includes("H")) ?? idx.get(keep[0])).id; nodes.find((n) => n.id === h).status.push("head"); taken.add("head"); }
  if (!prev) { for (const [st, f] of [["gov", "G"], ["leg", "L"], ["jud", "J"], ["mil", "M"], ["rel", "R"]]) pickBy(f, st); if (!taken.has("gov")) { nodes.find((n) => n.status.includes("head")).status.push("gov"); taken.add("gov"); } }
  const links = (prev?.links ?? []).filter((l) => keep.includes(l.a) && keep.includes(l.b)), org = { nodes, links, ...(prev?.els2 ? { els2: true } : {}), ...(prev?.manual ? { manual: true } : {}) }, hid = headOf(org);
  const linked = new Set(links.flatMap((l) => [l.b])); for (const n of nodes) if (n.id !== hid && !linked.has(n.id)) links.push({ a: hid, b: n.id, k: n.status.length ? "appoint" : "command" });
  if (!prev || nodes.some((n) => !old.has(n.id))) { const fresh = nodes.filter((n) => !old.has(n.id)); if (!prev) autoLayout(org); else { const my = Math.max(0, ...nodes.filter((n) => old.has(n.id)).map((n) => n.y)); fresh.forEach((n, i) => { n.x = Math.round((i - (fresh.length - 1) / 2) * 190); n.y = my + 120; }); } }
  return org;
}

/** v7.5.0: 政体の中身の軽い紹介（建国・政体変更のとき、選ぶ前に見せる）。段階・候補数・既定の組織図の状態の担い手・主な役職の例 */
export function regimePreview(regime) {
  const org = defaultOrg(regime), c = candidates(regime), ja = new Map(c.map((x) => [x.id, x.ja]));
  const holders = STATUSES.map(([s, label]) => { const n = org.nodes.find((x) => x.status.includes(s)); return n ? `${label}: ${ja.get(n.id)}` : null; }).filter(Boolean);
  const sample = org.nodes.filter((n) => !n.status.length).slice(0, 5).map((n) => ja.get(n.id));
  return { tier: tierOf(regime), candidates: c.length, defaults: org.nodes.length, holders, sample, summary: summaryOf(regime) };
}
