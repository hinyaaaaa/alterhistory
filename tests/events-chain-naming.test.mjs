// v7.5 A 分野: 命名（国名の入力・戦争名・同盟名・地方名）と、出来事の連鎖・分類。
import assert from "node:assert/strict";
import { createNewWorld } from "../js/core/wcde/world.js";
import { dispatch, AUTHORITY as AU } from "../js/core/wcde/contract.js";
import { cleanStateName, bareBase, composeStateName, retitle, shortNameOf, warNameFor, allianceNameFor, scriptOf, STATE_NAME_MAX } from "../js/core/wcde/domains/naming.js";
import { provinceNameOf, geoKindOf } from "../js/core/wcde/domains/regions.js";
import { eventScope, EVENTS } from "../js/core/wcde/events.js";
import { AMBIENT_EVENT_IDS, EVENT_SCOPE } from "../js/core/wcde/events-data.js";
import { chainOf, causesOf, effectsOf, chainSummary } from "../js/core/wcde/event-chain.js";
import { makeEvent, chainStageOf, CHAIN_STAGES } from "../js/core/civ/events.js";
import { iterRecords } from "../js/core/civ/archive.js";
import { changeName } from "../js/core/wcde/identity.js";
import { WAR_REASON_JA } from "../js/core/civ/diplomacy.js";
let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("  OK  ", name); } catch (e) { failed++; console.log("  FAIL", name + ":", String(e.stack ?? e).split("\n").slice(0, 4).join(" | ")); } };

console.log("=== 国名の入力（漢字・かな・ローマ字・混在）===");
const NAMES = ["大和", "大日本帝国", "ゆめみ国", "Новая Русь", "ABC", "東方連合王国", "あ".repeat(30)];
await check("整形: 制御文字・不可視文字を除き、前後の空白を除き、30 文字で切る", () => {
  assert.equal(cleanStateName("  大和\u0007\u200b "), "大和"); assert.equal(cleanStateName("\u0000\u0001"), ""); assert.equal(cleanStateName(null), ""); assert.equal([...cleanStateName("𠮷".repeat(40))].length, STATE_NAME_MAX);
  for (const n of NAMES) assert.equal(cleanStateName(n), n);
});
await check("称号を二重にしない（大日本帝国・東方連合王国・ゆめみ国）。語根が 1 文字になる名前（中国）は剥がさない", () => {
  assert.equal(bareBase("大日本帝国"), "大日本"); assert.equal(bareBase("東方連合王国"), "東方"); assert.equal(bareBase("ゆめみ国"), "ゆめみ"); assert.equal(bareBase("中国"), "中国"); assert.equal(bareBase("ABC"), "ABC"); assert.equal(bareBase("Новая Русь"), "Новая Русь");
  for (const n of NAMES) for (const pol of ["kingdom", "empire", "republic", "federation", "chiefdom", "theocracy"]) { const c = composeStateName(n, pol, "agri_union", 5000); assert.ok(!/(帝国|王国|共和国|連邦|連合|国){2}$/.test(c) || /連合王国|連邦共和国|神聖王国/.test(c), `${n}/${pol} → ${c}`); assert.ok(!/undefined|null/.test(c)); }
  assert.equal(composeStateName("大日本帝国", "empire", "agri_union", 5000), "大日本帝国");
});
await check("国名を変えると、改称・呼び名がその名前に追従する（retitle・shortNameOf）", () => {
  const st = { name: "大日本帝国", nameBase: null, polity: "empire", via: "agri_union" }; const r = retitle(st, "republic", 5000); assert.ok(r && r.name.startsWith("大日本") && !/帝国/.test(r.name), JSON.stringify(r)); assert.equal(shortNameOf(st), "大日本");
  assert.equal(retitle({ name: "中国", nameBase: null, polity: "kingdom", via: "agri_union" }, "empire", 5000), null);
  assert.equal(scriptOf("大和"), "han"); assert.equal(scriptOf("ABC"), "latin"); assert.equal(scriptOf("Новая Русь"), "cyrillic");
});

console.log("=== 戦争名・同盟名 ===");
const R = createNewWorld({ worldSeed: "a750-core", spec: { resolution: { targetCells: 3000 } }, magic: { enabled: false } }), w = R.w, civ = w.civ;
dispatch(w, { type: "founding.delegate", authority: AU.ADMIN }); assert.ok(dispatch(w, { type: "time.advance", authority: AU.ADMIN, months: 900 }).ok);
const ids = Object.keys(civ.states).filter((i) => civ.states[i].alive).sort();
await check("changeName: 漢字・かな・ローマ字・混在の国名を受け付ける。制御文字は除く。31 文字は拒否", () => {
  const ctx = w.sim.ctx, st = civ.states[ids[0]]; const seen = new Set(Object.values(civ.states).map((s) => s.name));
  for (const n of NAMES) { if (seen.has(n)) continue; const r = changeName(ctx, st, `\u200b ${n} `); assert.ok(r.ok, `${n}: ${r.error}`); assert.equal(st.name, n); assert.ok(!/undefined|null/.test(shortNameOf(st))); }
  assert.equal(changeName(ctx, st, "あ".repeat(31)).ok, false); assert.equal(changeName(ctx, st, "\u0007\u200b").ok, false);
});
await check("戦争名: 禁止語（征討戦争）が出ない。原因・文化・時代で型が変わり、世界の戦争名は重ならない", () => {
  const fake = (i, reason) => ({ id: `t${i}`, aggressor: ids[i % ids.length], defender: ids[(i + 1) % ids.length], reason, startedAt: 10 }), names = [], c0 = { civ: { ...civ, wars: {} } };
  for (const reason of Object.keys(WAR_REASON_JA)) for (let era = 0; era <= 5; era++) for (let i = 0; i < 3; i++) names.push(warNameFor(c0, fake(i + era, reason), i === 0 ? null : () => "ハラガ", { era }));
  assert.ok(names.every((n) => n && !/征討戦争|undefined|null|NaN|\{|\}/.test(n)), names.filter((n) => /征討戦争|undefined|\{/.test(n)).join());
  const kinds = new Set(names.map((n) => n.replace(/^第.次/, "").replace(/^.*?(の乱|の役|の戦い|戦争|征伐|遠征|征服|平定|之戦|之乱|合戦|の反乱|継承戦争|独立戦争|統一戦争|通商戦争|宗教戦争|干渉戦争|奪還戦争|奪還の戦い|の変|攻め|への侵攻|の聖戦|の争い).*$/, "$1"))); assert.ok(kinds.size >= 8, `型が少ない: ${[...kinds].join(",")}`);
  const real = Object.values(civ.wars).map((x) => x.name); assert.ok(real.length === 0 || (real.every(Boolean) && new Set(real).size === real.length));
  // 同じ組が続くと「第二次」
  const A = ids[0], D = ids[1], prev = { id: "p", aggressor: A, defender: D, reason: "conquest", startedAt: 100, name: warNameFor({ civ: { ...civ, wars: {} } }, { id: "p", aggressor: A, defender: D, reason: "conquest", startedAt: 100 }, null, { era: 3 }) };
  const again = warNameFor({ civ: { ...civ, wars: { p: prev } } }, { id: "q", aggressor: A, defender: D, reason: "conquest", startedAt: 150 }, null, { era: 3 }); assert.ok(/^第二次/.test(again) || again !== prev.name, `${prev.name} → ${again}`);
});
await check("同盟名: 5 つの kind・古代〜近代で、文字列が返り、religion でも壊れない。同じ名前の同盟があれば「第二次」", () => {
  const c = { civ: { ...civ, wcde: { ...civ.wcde, alliances: { items: {} }, pacts: { items: {} } } } };
  for (const kind of ["defense", "offense_defense", "trade", "counter", "military", "religion"]) for (const year of [200, 3500, 4600, 5100, 5300]) for (const n of [2, 3, 6]) { const s = allianceNameFor(c, { kind, leaderId: ids[0], memberIds: ids.slice(0, n), year, enemyId: ids[1] }); assert.equal(typeof s, "string"); assert.ok(s.length >= 3 && !/undefined|null|NaN|宗教同盟/.test(s), `${kind}/${year}/${n}: ${s}`); }
  assert.ok(/機構|同盟|協約|盟約/.test(allianceNameFor(c, { kind: "military", leaderId: ids[0], memberIds: ids.slice(0, 3), year: 5300 })));
  const nm = allianceNameFor(c, { kind: "defense", leaderId: ids[0], memberIds: ids.slice(0, 2), year: 4000 }); const c2 = { civ: { ...civ, wcde: { alliances: { items: { a: { name: nm } } }, pacts: { items: {} } } } };
  assert.ok(/^第二次/.test(allianceNameFor(c2, { kind: "defense", leaderId: ids[0], memberIds: ids.slice(0, 2), year: 4000 })));
});

console.log("=== 地方名 ===");
await check("provinceNameOf: 決定的で、ほぼ重ならず、地形の語が付く。範囲外は null", () => {
  const wd = w.sim.ctx.world, n = wd.cell.landWater.length, names = []; for (let p = 0; p < n; p += 2) { const a = provinceNameOf({ civ, world: wd }, p), b = provinceNameOf(civ, p, wd); assert.equal(a, b); assert.ok(a && !/undefined|null/.test(a), String(a)); names.push(a); }
  assert.ok(new Set(names).size / names.length > 0.97, `重複 ${names.length - new Set(names).size}/${names.length}`); assert.equal(provinceNameOf({ civ, world: wd }, -1), null); assert.equal(provinceNameOf({ civ, world: wd }, n + 5), null); assert.ok(["mountain", "valley", "coast", "sea", "bay"].some((k) => names.some((x, i) => geoKindOf(wd, i * 2) === k)));
});

console.log("=== 出来事の分類（scope）と連鎖（chain）===");
await check("全ての出来事の種類に scope がある。ambient は決断にならない印を持つ", () => {
  assert.ok(EVENTS.every((e) => e.scope === "affairs" || e.scope === "ambient")); for (const id of AMBIENT_EVENT_IDS) { assert.ok(EVENTS.some((e) => e.id === id), `カタログに無い: ${id}`); assert.equal(eventScope(id), "ambient"); }
  assert.equal(eventScope("coup_threat"), "affairs"); assert.equal(eventScope("war_declared"), "affairs"); assert.equal(eventScope(undefined), "affairs"); assert.equal(eventScope({ kind: "culture_diverged" }), "ambient"); assert.equal(eventScope({ kind: "event_occurred", facts: { eventId: "omen_eclipse" } }), "ambient"); assert.equal(eventScope({ kind: "event_occurred", facts: { eventId: "coup_threat" } }), "affairs");
  assert.ok(Object.keys(EVENT_SCOPE).length >= EVENTS.length);
});
await check("連鎖: 前兆→山場→結果が chain で結ばれ、chainOf・causesOf・effectsOf で辿れる", () => {
  const c2 = civ, ids2 = w.sim.ctx.ids; c2.events.length = Math.min(c2.events.length, c2.events.length);
  const st = { entityId: ids[0], role: "state" }, mk = (kind, causes = [], extra = {}) => makeEvent(c2, ids2, { kind, title: kind, participants: [st], causes, ...extra });
  const a = mk("event_precursor"), b = mk("event_occurred", [{ targetId: a.eventId, relation: "caused_by", basis: "direct" }]), c = mk("uprising_crushed", [{ targetId: b.eventId, relation: "caused_by", basis: "direct" }]), z = mk("battle_fought");
  assert.equal(a.chain.stage, "omen"); assert.equal(b.chain.stage, "climax"); assert.equal(c.chain.stage, "outcome"); assert.equal(c.chain.id, a.eventId); assert.equal(c.chain.prev, b.eventId); assert.deepEqual(c.chain.causes, [b.eventId]); assert.equal(z.chain, undefined, "連鎖に載らない種類");
  const ex = mk("regime_change", [], { chain: { stage: "outcome", prev: c.eventId, causes: [c.eventId], id: a.eventId } }); assert.equal(ex.chain.id, a.eventId); // B 分野が明示で渡す形
  assert.ok(CHAIN_STAGES.includes(chainStageOf("event_occurred", "omen"))); assert.equal(chainStageOf("event_occurred", "omen"), "climax"); assert.equal(chainStageOf("event_occurred", "climax"), "progress");
});
await check("実世界: 連鎖が記録され、chainOf が前後を返す。失われた出来事でも壊れない", () => {
  const all = [...iterRecords(civ)]; const chained = all.filter((e) => e.chain); assert.ok(chained.length > 0, "900 か月で連鎖が 1 つも無い"); assert.ok(chained.every((e) => CHAIN_STAGES.includes(e.chain.stage) && typeof e.chain.id === "string" && Array.isArray(e.chain.causes)));
  const e = chained.find((x) => x.chain.prev) ?? chained[0], ch = chainOf(civ, e.eventId); assert.ok(ch && ch.members.length >= 1 && ch.members.some((m) => m.eventId === e.eventId)); assert.ok(Object.keys(ch.stages).join() === CHAIN_STAGES.join()); const sm = chainSummary(ch); assert.ok(sm.count >= 1);
  assert.ok(Array.isArray(causesOf(civ, e.eventId)) && Array.isArray(effectsOf(civ, e.eventId))); assert.equal(chainOf(civ, "event_zzzzzz"), null); assert.deepEqual(causesOf(civ, "event_zzzzzz"), []);
  // 原因の出来事が失われた（作業バッファから消えた）状態でも、例外にならず lost として返す
  const keep = civ.events.slice(); const tgt = keep.find((x) => (x.causes ?? []).some((c) => c.basis === "direct")); if (tgt) { const gone = tgt.causes.find((c) => c.basis === "direct").targetId; civ.events = keep.filter((x) => x.eventId !== gone); const r = causesOf(civ, tgt.eventId); assert.ok(r.every((x) => "lost" in x)); chainOf(civ, tgt.eventId); civ.events = keep; }
});
console.log(failed ? `\n${failed} 件失敗` : "\nすべて成功"); process.exit(failed ? 1 : 0);
