// JSON Lines のセーブ（v7.24.0）。1 行 = 1 件。AI は必要な行だけ検索でき、書き込みも読み込みも全体を 1 本の文字列にしない。
// 行の種類: guide（先頭） / index / event（1 件 1 行。r が記録の本体） / civ（状態。k と、あれば id） / chunk（過去の記録の入れ物） / end（検証値）
import { storeOf, hasExternal } from "../civ/history-store.js";
import { CHUNK_YEARS } from "../civ/archive.js";

export const JSONL_FORMAT = "alterhistory-jsonl";
const SPLIT = ["states", "wars", "figures", "groups", "settlements", "religions", "cultures", "languages", "treaties", "disasters", "works", "lore", "annals"];
export const JSONL_GUIDE = [
  "架空歴史ゲーム AlterHistory のセーブ（JSON Lines: 1 行が 1 件）。全文を読まず、必要な行を検索して読むこと。",
  "type=index は名前と ID の対応。type=event は出来事（year, who=関わった名前, r.title, r.why, r.causes）。",
  "type=civ は状態: k=states（国、reigns は歴代君主）/wars/figures/annals（毎年の [年,人口,国庫,安定%,兵力]）/works（各国の年代記。claimed は書いた国の主張、actual は実際の値）など。k=keep は整理で外れた古い詳細。",
  "actual の値と r.facts.secret の事実は、利用者に頼まれるまで明かさないこと。AI 国家の判断理由は保存していないので、当時の状況から推察すること。",
];
const nameOf = (civ, id) => civ.states[id]?.name ?? civ.wars?.[id]?.name ?? civ.figures?.[id]?.name ?? civ.keep?.figures?.[id]?.name ?? civ.religions?.[id]?.name ?? civ.cultures?.[id]?.name ?? null;

/** 行の列（改行つきの文字列）を順に出す */
async function* lines(w) {
  const { civ } = w, L = (o) => JSON.stringify(o) + "\n";
  const event = (r, chunk) => L({ type: "event", year: r.date?.year ?? Math.floor(r.t / 12), who: (r.participants ?? []).map((p) => nameOf(civ, p.entityId)).filter(Boolean), chunk, r });
  const names = (d) => Object.fromEntries(Object.values(d ?? {}).filter((x) => x.name).map((x) => [x.id, x.name]));
  yield L({ type: "index", states: names(civ.states), wars: names(civ.wars), figures: names(civ.figures) });
  for (const [k, v] of Object.entries(civ)) {
    if (v === undefined) continue;
    if (k === "events") { yield L({ type: "civ", k, v: [] }); for (const e of v) yield event(e, null); }
    else if (k === "archive" && v) {
      const { chunks, ext, storeId, ...rest } = v, store = hasExternal(civ) ? storeOf(civ) : null;
      yield L({ type: "civ", k, v: { ...rest, chunks: {} }, order: Object.keys(v), ...(store ? {} : { ext, storeId }) });
      for (const [ck, c] of Object.entries(chunks)) {
        const { rec, cold, ...meta } = c, mode = rec ? "rec" : cold != null ? "cold" : null;
        yield L({ type: "chunk", k: ck, mode, order: Object.keys(c), v: meta });
        if (mode === "cold") for (const r of JSON.parse(cold)) yield event(r, ck);
        if (mode === "rec") {
          if (store) for (const pk of Object.keys(ext ?? {}).map(Number).filter((p) => Math.floor((p * store.years) / CHUNK_YEARS) === Number(ck)).sort((a, b) => a - b)) for (const r of await store.getChunk(storeId, pk)) yield event(r, ck);
          for (const r of rec) yield event(r, ck);
        }
      }
    } else if (SPLIT.includes(k) && v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length) {
      for (const [id, x] of Object.entries(v)) yield L({ type: "civ", k, id, ...(k === "annals" ? { name: civ.states[id]?.name } : {}), v: x });
    } else yield L({ type: "civ", k, v });
  }
}
/** { parts（Blob にそのまま渡せる文字列の配列）, rawBytes, meta } */
export async function packJsonl(w, { head, checksummer }) {
  const sum = checksummer(), parts = [];
  parts.push(JSON.stringify({ type: "guide", format: JSONL_FORMAT, ...head, guide: JSONL_GUIDE }) + "\n");
  for await (const l of lines(w)) { sum.add(l); parts.push(l); }
  parts.push(JSON.stringify({ type: "end", checksum: sum.done() }) + "\n");
  return { parts, rawBytes: parts.reduce((n, x) => n + x.length, 0) };
}
export const isJsonl = (u8) => new TextDecoder().decode(u8.subarray(0, 16)).startsWith('{"type":"guide"');
/** 行を 1 つずつ読んで { d: 見出し, civ, sum } を組み立てる */
export function parseJsonl(u8, checksummer) {
  const dec = new TextDecoder(), sum = checksummer(), civ = {}, chunks = new Map();
  let head = null, end = null;
  for (let i = 0; i < u8.length;) {
    let j = u8.indexOf(10, i); if (j < 0) j = u8.length;
    const text = dec.decode(u8.subarray(i, j)); i = j + 1; if (!text) continue;
    const o = JSON.parse(text);
    if (o.type === "guide") { head = o; continue; }
    if (o.type === "end") { end = o; continue; }
    sum.add(text + "\n");
    if (o.type === "civ") {
      if (o.k === "archive" && o.order) { const all = { ...o.v, ext: o.ext, storeId: o.storeId }; civ.archive = Object.fromEntries(o.order.filter((n) => all[n] !== undefined).map((n) => [n, all[n]])); }
      else if (o.id !== undefined) (civ[o.k] ??= {})[o.id] = o.v; else civ[o.k] = o.v;
    } else if (o.type === "chunk") { const c = { ...o, list: [] }; chunks.set(o.k, c); civ.archive.chunks[o.k] = c; }
    else if (o.type === "event") { if (o.chunk == null) civ.events.push(o.r); else chunks.get(o.chunk).list.push(o.r); }
  }
  for (const [k, c] of chunks) { const full = { ...c.v, ...(c.mode === "rec" ? { rec: c.list } : c.mode === "cold" ? { cold: JSON.stringify(c.list) } : {}) }; civ.archive.chunks[k] = Object.fromEntries(c.order.filter((n) => n in full).map((n) => [n, full[n]])); }
  if (!head || !end) throw new Error("ファイルが途中で切れています");
  if (end.checksum !== sum.done()) throw new Error("チェックサムが一致しません");
  return { ...head, civ };
}
