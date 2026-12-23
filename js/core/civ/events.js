import { mediaOf } from "./archive.js";
// v5: イベントの正本レコード（指示書 §8.1 の最小形。M6 で因果グラフ・索引へ拡張する）。
// IDは発行時の連番。タイトル・年月から識別子を作らない。原因はIDで持つ（文字列の逆引きをしない）。
export const RELATIONS = Object.freeze(["caused_by", "contributed_to", "reaction_to", "enabled_by", "part_of", "succeeded_by", "influenced_by", "related_to"]);
export const BASES = Object.freeze(["direct", "strong", "plausible", "contested", "unknown"]);
// 根拠（basis）は「関係の確からしさの帯」。校正された確率ではない（指示書 §8.3）。ユーザー編集の因果は causes[].userEdited: true で区別する。
// v6.20.1: ある出来事の「効果」として同じ処理の中で起きる出来事（選択肢の効果で起きる政変・戦争など）には、その出来事を直接の原因として結ぶ
let AMBIENT = null;
export function withCause(eventId, fn) { const p = AMBIENT; AMBIENT = eventId; try { return fn(); } finally { AMBIENT = p; } }
// ---- v7.5 A: 出来事の連鎖（chain: { id, stage, prev, causes }）。stage は "omen"（前兆）・"progress"（経過）・"climax"（山場）・"outcome"（結果）。
//   id は連鎖の最初の出来事の ID。prev は直前の出来事、causes は原因の出来事の ID（配列）。戦争・講和・同盟の連鎖は B 分野が、同じスキーマで明示的に渡す（opts.chain）。
//   ここでは、直接の原因（caused_by・basis=direct）が作業バッファにあり、両方が連鎖を作る種類のときに、自動で連鎖に載せる。
export const CHAIN_STAGES = Object.freeze(["omen", "progress", "climax", "outcome"]);
const OMEN_KINDS = new Set(["event_precursor", "regime_omen", "famine", "disaster_struck", "omen"]);
const CLIMAX_KINDS = new Set(["uprising", "leader_assassinated", "coup", "rebellion", "war_declared"]);
const OUTCOME_KINDS = new Set(["regime_change", "regime_arc_result", "uprising_crushed", "leader_succession", "succession_by_heir", "dynasty_changed", "state_dissolved", "state_merged", "office_reform", "election_held", "treaty_ended", "treaty_signed", "war_ended", "peace", "peace_signed", "alliance_formed", "alliance_dissolved", "capital_changed"]);
/** 連鎖に載りうる種類（戦争の細かい出来事は B 分野の担当。明示の chain で載せる） */
export const CHAIN_KINDS = new Set([...OMEN_KINDS, ...CLIMAX_KINDS, ...OUTCOME_KINDS, "event_occurred", "treaty", "tech_lost", "religion_schism", "state_formed", "state_renamed", "doctrine_switched", "autonomy_peak"]);
/** 種類と直前の出来事の段階から、段階を決める */
export function chainStageOf(kind, prevStage = null) {
  if (OMEN_KINDS.has(kind)) return prevStage && prevStage !== "omen" ? "progress" : "omen";
  if (OUTCOME_KINDS.has(kind)) return "outcome";
  if (CLIMAX_KINDS.has(kind)) return "climax";
  return prevStage === "omen" ? "climax" : "progress"; // event_occurred など: 前兆のあとなら山場、それ以外は経過
}
function stampChain(civ, ev, directIds, explicit) {
  if (explicit) { const id = explicit.id ?? ev.eventId, st = CHAIN_STAGES.includes(explicit.stage) ? explicit.stage : chainStageOf(ev.kind); ev.chain = { id, stage: st, prev: explicit.prev ?? null, causes: [...(explicit.causes ?? directIds)] }; return; }
  if (!CHAIN_KINDS.has(ev.kind)) return;
  if (!directIds.length) { if (OMEN_KINDS.has(ev.kind)) ev.chain = { id: ev.eventId, stage: "omen", prev: null, causes: [] }; return; } // 前兆は、連鎖の最初になる（自分自身にだけ印を付ける）
  let prev = null; for (let i = civ.events.length - 1, lim = Math.max(0, civ.events.length - 400); i >= lim; i--) if (civ.events[i].eventId === directIds[0]) { prev = civ.events[i]; break; } if (!prev || !CHAIN_KINDS.has(prev.kind)) return; // 直前の出来事が作業バッファに無い（古い）なら、連鎖は始めない
  // 直前の出来事は書き換えない（取り消し点が、すでに作業バッファにある出来事の変更を戻さないため）。起点に印が無いときは、起点の ID を連鎖の ID にする
  ev.chain = { id: prev.chain?.id ?? prev.eventId, stage: chainStageOf(ev.kind, prev.chain?.stage ?? chainStageOf(prev.kind)), prev: prev.eventId, causes: [...directIds] };
}
export function makeEvent(civ, ids, { kind, title, participants = [], location = null, causes = [], effects = [], provenance = "simulation", facts = null, decisionId = null, why = null, chain = null }) {
  void decisionId; // v6.1.0: AI の判断は保存しない。出来事は結果だけを持つ
  for (const c of causes) { if (!RELATIONS.includes(c.relation)) throw new Error(`未知の関係: ${c.relation}`); if (!BASES.includes(c.basis)) throw new Error(`未知の根拠: ${c.basis}`); }
  // v6.1.0 §11.3: 因果リンクは、直接かつ明確に対応付けられるもの（direct）だけを保存する。推測（strong・plausible・contested・unknown）は、確定した歴史のように残さない
  const direct = causes.filter((c) => c.basis === "direct"); if (AMBIENT && !direct.some((c) => c.targetId === AMBIENT)) direct.push({ targetId: AMBIENT, relation: "caused_by", basis: "direct" });
  const ev = { eventId: ids.next("event"), date: { ...civ.date }, kind, title, participants, location, causes: direct, effects, provenance, media: mediaOf(civ, participants, kind) };
  stampChain(civ, ev, direct.filter((c) => c.relation === "caused_by").map((c) => c.targetId), chain);
  if (facts) ev.facts = facts;
  const warRef = participants.find((x) => x.role === "war"), war = warRef ? civ.wars?.[warRef.entityId] : null;
  if (war && war.endedAt != null) { ev.outcome = war.outcome ?? "ended"; if (war.casualties) ev.losses = { casualties: Math.round(war.casualties) }; }
  if (facts?.deaths > 0) ev.losses = { ...ev.losses, deaths: Math.round(facts.deaths) };
  if (why) ev.why = why; // v6.20.1: 先行する出来事がなくても、起きた理由（シミュレーションが知っている直接の条件）を一言で残す。推測ではなく、その処理が実際に使った条件だけを書く
  if (civ.names2 && !ev.location) { // 場所の指定がない出来事は、当事国の都に置く
    const s = participants.map((p) => civ.states?.[p.entityId]).find(Boolean), cell = civ.groups?.[s?.capitalGroupId]?.cell;
    if (cell != null) ev.location = { cell };
  }
  civ.events.push(ev); return ev;
}
