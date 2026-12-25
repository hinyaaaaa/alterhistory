import { iterRecords } from "../js/core/civ/archive.js";
// v7.5.0 B1: 任命基盤（席・任命・解任・引退・AI の官制の再編）
import assert from "node:assert/strict";
import { createNewWorld, serializeWorld, deserializeWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as A } from "../js/core/wcde/contract.js";
import { postsOf, holderOf, careerOf, postMult, retireAge, MULT_LIMIT, POST_TRAITS } from "../js/core/wcde/posts.js";
import { officeEffects, officeInfo } from "../js/core/wcde/regimes.js";
import { validateRegistry } from "../js/core/wcde/domains/registry.js";

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 6).join(" | ")); } };
const { w: w0 } = createNewWorld({ worldSeed: "v750-b1", spec: { resolution: { targetCells: 4000 } }, magic: { enabled: false } });
dispatch(w0, { type: "founding.delegate", authority: A.ADMIN }); assert.ok(dispatch(w0, { type: "time.advance", authority: A.ADMIN, months: 600 }).ok);
const BASE = serializeWorld(w0), fresh = () => deserializeWorld(BASE);
const alive = (w) => Object.values(w.civ.states).filter((s) => s.alive).sort((a, b) => b.pop - a.pop);
const own = (w, k = 0) => { const s = alive(w)[k]; assert.ok(dispatch(w, { type: "control.take", authority: A.ADMIN, stateId: s.id }).ok); return s; };
const adv = (w, months) => assert.ok(dispatch(w, { type: "time.advance", authority: A.ADMIN, months }).ok);

console.log("=== 席と効果 ===");
await check("領域の台帳は整合している（stepPosts が登録されている）", () => { assert.deepEqual(validateRegistry(), []); });
await check("倍率は 0.8〜1.2 に収まる。能力が高く清廉なら上がり、低く汚職なら下がる", () => {
  assert.equal(postMult("admin", { sk: 0.5, tr: [] }), 1);
  assert.ok(postMult("admin", { sk: 0.95, tr: ["honest", "sharp"] }) > 1.1); assert.ok(postMult("admin", { sk: 0.05, tr: ["corrupt", "idle"] }) < 0.9);
  for (let i = 0; i < 200; i++) { const m = postMult("mil", { sk: Math.random(), tr: Object.keys(POST_TRAITS).filter(() => Math.random() < 0.4) }); assert.ok(m >= 1 - MULT_LIMIT - 1e-9 && m <= 1 + MULT_LIMIT + 1e-9, String(m)); }
});
await check("1 年進めると、全国の席に保有者の要約（能力・特性・生年）と倍率が付く。人物台帳は増えすぎない", () => {
  const w = fresh(), before = Object.keys(w.civ.figures).length; adv(w, 13);
  let seats = 0, withP = 0; for (const st of alive(w)) for (const e of st.offices ?? []) { if (officeInfo(e.id)?.dom === "ruler") continue; seats++; if (e.p && typeof e.mult === "number" && e.mult >= 0.8 && e.mult <= 1.2) withP++; }
  assert.ok(seats > 30 && withP / seats > 0.9, `${withP}/${seats}`);
  assert.ok(Object.keys(w.civ.figures).length - before < 200, `台帳 +${Object.keys(w.civ.figures).length - before}`); // 担当国が無ければ、国政の保有者は台帳に入らない
});

console.log("=== 担当国の任命・解任 ===");
await check("担当国は、席の保有者と候補が人物台帳に入る。postsOf / holderOf / careerOf が読める", () => {
  const w = fresh(), st = own(w); adv(w, 12);
  const posts = postsOf(w.civ, st.id), civil = posts.filter((p) => p.kind === "office"); assert.ok(civil.length >= 3);
  const withFig = civil.filter((p) => p.holder.figureId); assert.ok(withFig.length >= civil.length - 1, `${withFig.length}/${civil.length}`);
  const p = withFig[0], id = holderOf(w.civ, st.id, p.post); assert.equal(id, p.holder.figureId);
  const c = careerOf(w.civ, id); assert.ok(c.posts.length >= 1 && c.posts[0].post === p.post && c.posts.at(-1).to == null); assert.ok(typeof c.skill[p.domain] === "number");
  assert.ok(st.talent.length >= 2);
});
await check("post.appoint: 候補を任じると保有者・倍率・履歴・出来事が変わり、前任者は候補へ戻る。元首は対象外", () => {
  const w = fresh(), st = own(w); adv(w, 12);
  const seat = postsOf(w.civ, st.id).find((p) => p.kind === "office"), cand = st.talent.map((id) => w.civ.figures[id]).find((f) => f.skill[seat.domain] != null);
  const ev0 = w.civ.events.length, oldId = seat.holder.figureId;
  const r = dispatch(w, { type: "post.appoint", authority: A.PLAYER, stateId: st.id, post: seat.post, figureId: cand.id }); assert.ok(r.ok, JSON.stringify(r));
  const after = postsOf(w.civ, st.id).find((p) => p.post === seat.post); assert.equal(after.holder.figureId, cand.id); assert.equal(after.holder.name, cand.name);
  assert.ok(w.civ.events.length > ev0); assert.ok(careerOf(w.civ, cand.id).posts.at(-1).post === seat.post);
  if (oldId) { assert.ok(st.talent.includes(oldId)); assert.ok(careerOf(w.civ, oldId).posts.at(-1).to != null); }
  const bad = dispatch(w, { type: "post.appoint", authority: A.PLAYER, stateId: st.id, post: `off:${st.offices.find((e) => officeInfo(e.id).dom === "ruler").id}`, figureId: cand.id }); assert.ok(!bad.ok);
  const again = dispatch(w, { type: "post.appoint", authority: A.PLAYER, stateId: st.id, post: seat.post, figureId: "x" }); assert.ok(!again.ok);
});
await check("post.dismiss: 解任すると後任が補われ、解任された人は候補へ戻る。担当国でない国は任命できない", () => {
  const w = fresh(), st = own(w); adv(w, 12); const seat = postsOf(w.civ, st.id).find((p) => p.kind === "office" && p.holder.figureId);
  const r = dispatch(w, { type: "post.dismiss", authority: A.PLAYER, stateId: st.id, post: seat.post }); assert.ok(r.ok, JSON.stringify(r));
  const after = postsOf(w.civ, st.id).find((p) => p.post === seat.post); assert.ok(after.holder.name && after.holder.figureId !== seat.holder.figureId); assert.ok(st.talent.includes(seat.holder.figureId));
  const other = alive(w).find((s) => s.id !== st.id), o = dispatch(w, { type: "post.dismiss", authority: A.PLAYER, stateId: other.id, post: postsOf(w.civ, other.id)[0].post }); assert.ok(!o.ok);
});
await check("軍の席は既存の仕組みの上に載り、軍人も人物台帳に入って履歴を持つ", () => {
  const w = fresh(), st = own(w); dispatch(w, { type: "corps.refresh", authority: A.PLAYER, stateId: st.id }); adv(w, 12);
  const mil = postsOf(w.civ, st.id).filter((p) => p.kind === "corps" || p.kind === "chief" || p.kind === "deputy"); if (!mil.length) return; // 軍団を持たない世界では確かめない
  const held = mil.filter((p) => p.holder.name); assert.ok(held.every((p) => p.holder.figureId), "軍人が台帳に入っていない");
  const c = careerOf(w.civ, held[0].holder.figureId); assert.ok(c.posts.length >= 1);
});

console.log("=== 引退と AI の官制 ===");
await check("年で引退・病没し、後任が就く。保有者の年齢は引退年齢を大きく超えない", () => {
  const w = fresh(), st = own(w); adv(w, 12 * 60);
  let rets = 0, over = 0; for (const f of Object.values(w.civ.figures)) if (f.role === "official") for (const p of f.posts) if (/引退|病没|老衰|欠員/.test(p.why ?? "") || p.to != null) rets++;
  for (const p of postsOf(w.civ, st.id)) if (p.kind === "office" && p.holder.age != null && p.holder.age > 80) over++;
  assert.ok(rets >= 3, `退任 ${rets}`); assert.equal(over, 0, `80 歳超の保有者 ${over}`);
  for (const p of postsOf(w.civ, st.id)) if (p.kind === "office") assert.ok(p.holder.name, `${p.label} が空席`);
  assert.ok(retireAge(w.civ, "a") >= 56 && retireAge(w.civ, "a") <= 75);
});
await check("AI は役職の構成も決める: 官制の改めが起き、国ごとの構成は多様になる。理由が出来事に残る", () => {
  const w = fresh(); const before = new Map(alive(w).map((s) => [s.id, (s.offices ?? []).map((e) => e.id).sort().join()]));
  const seen = new Map(); for (let i = 0; i < 40; i++) { adv(w, 60); for (const e of w.civ.events) if (e.kind === "office_reform" && /（.+）/.test(e.title)) seen.set(e.eventId, e); } // 古い出来事は歴史資料へ移るので、5 年ごとに集める
  const reforms = [...iterRecords(w.civ, { kinds: ["office_reform"] })].filter((r) => /（.+）/.test(r.title)); void seen; /* v7.11.1: 記録は失わず、3 年より古い分は資料へ移る。資料全体から数える（5 年ごとの採集では、3 年を過ぎた分を取りこぼす） */ assert.ok(reforms.length >= 30, `改め ${reforms.length}`);
  let changed = 0; for (const s of alive(w)) if (before.has(s.id) && before.get(s.id) !== (s.offices ?? []).map((e) => e.id).sort().join()) changed++; assert.ok(changed >= 3, `構成が変わった国 ${changed}`);
  const sets = new Set(alive(w).map((s) => (s.offices ?? []).map((e) => e.id).sort().join())); assert.ok(sets.size >= Math.min(8, alive(w).length - 1), `構成の種類 ${sets.size}/${alive(w).length}`);
  for (const s of alive(w)) { if (!s.offices?.length) continue; const e = officeEffects(s, w.civ.monthIndex); assert.ok(Number.isFinite(e.stab + e.tax + e.mil)); }
});
await check("決定的: 同じ世界を同じ年数進めると、席の保有者も同じ", () => {
  const sig = (w) => alive(w).slice(0, 6).map((s) => (s.offices ?? []).map((e) => `${e.id}:${e.holder?.name}:${e.mult}`).join("|")).join("#");
  const a = fresh(), b = fresh(); adv(a, 12 * 30); adv(b, 12 * 30); assert.equal(sig(a), sig(b));
});
await check("保存して読み直しても、席・候補・履歴が残る（整合性の検査も通る）", () => {
  const w = fresh(), st = own(w); adv(w, 12 * 10); const w2 = deserializeWorld(serializeWorld(w)), s2 = w2.civ.states[st.id];
  assert.deepEqual(postsOf(w2.civ, st.id).map((p) => [p.post, p.holder.figureId]), postsOf(w.civ, st.id).map((p) => [p.post, p.holder.figureId])); assert.deepEqual(s2.talent, st.talent);
  adv(w2, 12);
});

console.log(failed ? `\n${failed} 件失敗` : "\n全て成功");
process.exit(failed ? 1 : 0);
