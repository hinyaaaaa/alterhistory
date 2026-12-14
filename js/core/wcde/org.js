// v7.5.0: 組織図（xlsx「30 政体・役職候補ライブラリ」の設計ルール R01〜R20 に沿う）。
//   ・st.org = { nodes: [{ id（候補 ID）, name（国別の表示名・null なら候補名）, x, y, status: [状態の id…] }], links: [{ a, b, k: "command"|"appoint" }] }
//   ・st.offices は st.org.nodes の候補 ID と同じ（旧い効果・維持費の計算がそのまま使える）。
//   ・建国時・政体変更時は、前の組織図を引き継がず、その政体の候補から一から作る（R06）。
//   ・矢印は「指揮」と「任命」の 2 種だけ（R09）。状態は 6 種で、各状態は国に 1 つの役職にだけ付く。1 つの役職に複数の状態は可（R10）。付けるのは必要な役職だけ（R11）。
//   ・上にあるほど公式な序列が高い（R08。実際の影響力とは別）。名前を変えても、候補の元データ・効果は変わらない（R12）。
import { OFFICE_LIB, ORIGINS, NOTES } from "./office-library.js";

export const STATUSES = Object.freeze([["head", "国家元首"], ["gov", "政府首班"], ["leg", "立法府代表"], ["jud", "司法府代表"], ["mil", "最高軍事指揮官"], ["rel", "最高神祇官"]]);
export const STATUS_JA = Object.freeze(Object.fromEntries(STATUSES));
const FLAG = { head: "H", gov: "G", leg: "L", jud: "J", mil: "M", rel: "R" };
export const LINK_KINDS = Object.freeze({ command: "指揮", appoint: "任命" });
export const ORG_MIN = 3, NAME_MAX = 24;
const pad = (n, w) => String(n).padStart(w, "0");
export const libId = (no, i) => `AH-OFF-${pad(no, 2)}-${pad(i + 1, 3)}`;

/** 役職の ID → [表示名, 効果の分野]（regimes.js の OFFICES に足す）／政体ごとの候補 ID */
export const LIB_OFFICES = {}, LIB_BY_REGIME = {}, LIB_REGIME_OF = {};
for (const [rid, o] of Object.entries(OFFICE_LIB)) { const ids = []; o.rows.forEach((r, i) => { const id = libId(o.no, i); LIB_OFFICES[id] = [r[0], i === 0 ? "ruler" : r[4]]; LIB_REGIME_OF[id] = rid; ids.push(id); }); LIB_BY_REGIME[rid] = ids; }

/** その政体の候補（母集団）。cond: 宗教・文化・時代の条件がつく固有称号（宗教があるだけでは自動で解禁しない。R13） */
export function candidates(regime) {
  const o = OFFICE_LIB[regime]; if (!o) return [];
  return o.rows.map((r, i) => ({ id: libId(o.no, i), ja: r[0], field: r[1], origin: ORIGINS[r[2]], note: NOTES[r[3]], dom: i === 0 ? "ruler" : r[4], flags: r[5], cond: !!r[6], idx: i }));
}
export const tierOf = (regime) => OFFICE_LIB[regime]?.tier ?? "基礎型";
export const summaryOf = (regime) => OFFICE_LIB[regime]?.sum ?? "";
const KEEP = { 基礎型: 8, 中間型: 12, 高度型: 16 };

/** 既定の組織図（その政体の候補から一から作る）。元首＋各状態の担い手＋分野ごとの代表。矢印と配置も自動 */
/** v7.5.1: 既定の組織図に置かない候補: 王家の身内・名誉の称号・摂政など、実務の席でないもの（絶対君主制に「皇后」「摂政」が並ぶなどの不自然を避ける）。選べないわけではなく、手で足せる */
const ROYAL = /(皇后|王妃|皇太子|王太子|皇太后|太后|摂政|女官|侍従|乳母|名誉|公爵夫人|王女|皇女|后妃|側室|王子|皇子|太上皇|上皇|先王|先帝)/;
export function defaultOrg(regime) {
  const cs = candidates(regime); if (!cs.length) return { nodes: [], links: [] };
  const pick = [cs[0]], status = new Map([[cs[0].id, ["head"]]]), used = new Set([cs[0].id]);
  const STRICT = { gov: /^(首相|宰相|大宰相|総理|内閣総理大臣|首席大臣|首席宰相|執政官|行政長官|政府首班|政府評議会議長|閣僚会議議長|首席執政|総督)/, leg: /(議長|民会の議長|議会代表)$/, jud: /(最高裁判所長官|大法官|裁判所長官|最高法院長|最高検察総長|検事総長|司法長官)/, mil: /(元帥|最高司令官|総司令官|参謀総長|統合参謀|国防大臣|軍事長官)/, rel: /(教皇|大祭司|総主教|大司教|カリフ|最高神官|大神官|宗教最高|最高宗教)/ };
  for (const s of ["gov", "leg", "jud", "mil", "rel"]) {
    const ok = (x) => x.idx > 0 && !x.cond && !used.has(x.id) && x.dom !== "ruler" && !ROYAL.test(x.ja), c = cs.find((x) => ok(x) && STRICT[s].test(x.ja)) ?? cs.find((x) => ok(x) && x.flags.includes(FLAG[s]) && s !== "gov" && s !== "mil") ?? (s === "mil" ? cs.find((x) => ok(x) && x.dom === "mil") : null);
    if (c) { pick.push(c); used.add(c.id); status.set(c.id, [s]); } else if (s === "gov") status.get(cs[0].id).push("gov"); // 政府首班がいなければ、元首が兼ねる
  }
  /* 元首の別称（国王／皇帝など）は、同じ国に併存させない（R15） */ const K = KEEP[tierOf(regime)] ?? 8, byField = new Map(); for (const c of cs) { if (c.idx === 0 || c.cond || c.dom === "ruler" || used.has(c.id) || ROYAL.test(c.ja) || /(国王|女王|皇帝|女帝|大統領|国家元首|国家主席|首長|族長|総統)$/.test(c.ja)) continue; (byField.get(c.field) ?? byField.set(c.field, []).get(c.field)).push(c); }
  const lists = [...byField.values()]; for (let r = 0; pick.length < K && lists.some((l) => l[r]); r++) for (const l of lists) if (l[r] && pick.length < K) { pick.push(l[r]); used.add(l[r].id); }
  const nodes = pick.map((c) => ({ id: c.id, name: null, x: 0, y: 0, status: status.get(c.id) ?? [] })), links = [];
  const head = nodes[0], gov = nodes.find((n) => n.status.includes("gov")) ?? head, fieldOf = new Map(cs.map((c) => [c.id, c.field]));
  for (let i = 1; i < nodes.length; i++) { const n = nodes[i]; let p = n.status.length ? head : null; if (!p) for (let j = 1; j < i && !p; j++) if (!nodes[j].status.length && fieldOf.get(nodes[j].id) === fieldOf.get(n.id)) p = nodes[j]; /* v7.9: 分野の先頭の役職から扇形に（以前は直前の役職につなぐ鎖で、縦に長かった）。効果は矢印の深さに依存しない */ p ??= gov; if (p === n) p = head; links.push({ a: p.id, b: n.id, k: n.status.length || p === head ? "appoint" : "command" }); }
  const org = { nodes, links }; autoLayout(org); return org;
}

/** 自動の配置: 上が高い序列。元首が最上段、状態を持つ役職が次の段、そのほかは親の下に並べる */
export function autoLayout(org) {
  const by = new Map(org.nodes.map((n) => [n.id, n])), depth = new Map(), kids = new Map();
  for (const l of org.links) (kids.get(l.a) ?? kids.set(l.a, []).get(l.a)).push(l.b);
  const head = org.nodes.find((n) => n.status?.includes("head")) ?? org.nodes[0]; if (!head) return org;
  const q = [[head.id, 0]]; depth.set(head.id, 0); while (q.length) { const [id, d] = q.shift(); for (const k of kids.get(id) ?? []) if (!depth.has(k)) { depth.set(k, d + 1); q.push([k, d + 1]); } }
  for (const n of org.nodes) if (!depth.has(n.id)) depth.set(n.id, 1 + Math.max(0, ...depth.values()));
  const rows = new Map(); for (const n of org.nodes) (rows.get(depth.get(n.id)) ?? rows.set(depth.get(n.id), []).get(depth.get(n.id))).push(n);
  for (const [d, ns] of rows) ns.forEach((n, i) => { n.x = Math.round((i - (ns.length - 1) / 2) * 190); n.y = d * 84; });
  void by; return org;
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
  if (org.nodes.length < ORG_MIN) return `役職は ${ORG_MIN} 以上`; if (!st.has("head")) return "国家元首の状態が付いた役職が必要です";
  const seen = new Set(); for (const l of org.links) { if (!LINK_KINDS[l?.k]) return "矢印は「指揮」と「任命」の 2 種類だけです"; if (!ids.has(l.a) || !ids.has(l.b) || l.a === l.b) return "矢印の端が不正です"; const key = `${l.a}>${l.b}>${l.k}`; if (seen.has(key)) return "同じ矢印が重複しています"; seen.add(key); }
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
  const old = new Map((prev?.nodes ?? []).map((n) => [n.id, n])), nodes = keep.map((id) => { const o = old.get(id); return o ? { id, name: o.name ?? null, x: o.x, y: o.y, status: [...(o.status ?? [])] } : { id, name: null, x: 0, y: 0, status: [] }; });
  const taken = new Set(nodes.flatMap((n) => n.status)), pickBy = (flag, st) => { if (taken.has(st)) return; const c = keep.map((id) => idx.get(id)).find((x) => x.flags.includes(flag) && !x.cond); if (c) { nodes.find((n) => n.id === c.id).status.push(st); taken.add(st); } };
  if (!taken.has("head")) { const h = idx.has(lib[0].id) && keep.includes(lib[0].id) ? lib[0].id : (keep.map((id) => idx.get(id)).find((x) => x.flags.includes("H")) ?? idx.get(keep[0])).id; nodes.find((n) => n.id === h).status.push("head"); taken.add("head"); }
  if (!prev) { for (const [st, f] of [["gov", "G"], ["leg", "L"], ["jud", "J"], ["mil", "M"], ["rel", "R"]]) pickBy(f, st); if (!taken.has("gov")) { nodes.find((n) => n.status.includes("head")).status.push("gov"); taken.add("gov"); } }
  const links = (prev?.links ?? []).filter((l) => keep.includes(l.a) && keep.includes(l.b)), org = { nodes, links }, hid = headOf(org);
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
