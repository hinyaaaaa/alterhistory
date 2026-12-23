/* 指示書v2 の年次の記録（新しい世界のみ）。世界の乱数は使わず、種と ID から決める */
import { makeEvent } from "./events.js";
import { word, titlesOf } from "./titles.js";
import { TECH } from "./tech.js";
import { layer, proverb, rumor, taboo } from "./phrase.js";
import { createFigure } from "../wcde/domains/people.js";

export const h = (...p) => { let n = 2166136261; for (const c of p.join(":")) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };
export const pick = (a, ...p) => a[h(...p) % a.length];
const HEREDITARY = new Set(["chiefdom", "kingdom", "empire", "theocracy"]);

/* lore への登録。同じ鍵は二度作らない */
export function addLore(ctx, st, type, key, name, data, why, quiet = false) {
  const civ = ctx.civ, id = `lore_${st.id}_${type}_${key}`, L = (civ.lore ??= {});
  if (L[id]) return null;
  const x = (L[id] = { id, type, name, stateId: st.id, bornAt: civ.monthIndex, owners: [], ...data });
  if (!quiet) makeEvent(civ, ctx.ids, { kind: `lore_${type}`, title: `${st.name}: ${name}`, participants: [{ entityId: st.id, role: "state" }], facts: { loreId: id }, why });
  return x;
}

export function stepChron(ctx, st) {
  const civ = ctx.civ, mi = civ.monthIndex;
  if (!st.names2 || ((mi % 12) + 12) % 12) return;
  const year = Math.floor(mi / 12), mine = Object.values(civ.lore ?? {}).filter((x) => x.stateId === st.id), has = (t) => mine.filter((x) => x.type === t);
  const reign = st.reigns?.at(-1), ruler = st.leader?.name, groups = Object.values(civ.groups).filter((g) => g.stateId === st.id);
  const t = titlesOf(civ, st);

  // 時系列（領土・人口・富）。10 年ごと
  if (year % 10 === 0) (st.series ??= []).push({ at: mi, pop: Math.round(st.pop ?? 0), treasury: Math.round(st.treasury ?? 0), cells: groups.map((g) => g.cell) });

  // 元号と摂政
  if (reign && reign.to == null) {
    if (t.eraName) reign.era ??= word(`${st.id}:${reign.seq}:era`);
    if (HEREDITARY.has(st.polity) && reign.bornAt != null && reign.from - reign.bornAt < 180 && !reign.regent && mi - reign.bornAt < 180) {
      const f = createFigure(ctx, st, { name: word(`${st.id}:${reign.seq}:regent`, 3), bornAt: mi - (360 + (h(st.id, reign.seq) % 300)), houseId: null, role: "regent" });
      reign.regent = { figureId: f.id, name: f.name, title: t.regent, from: reign.from };
      makeEvent(civ, ctx.ids, { kind: "regency", title: `${st.name}で${f.name}が${t.regent}となり、幼い君主を支える`, participants: [{ entityId: st.id, role: "state" }, { entityId: f.id, role: "regent" }], why: "君主が 15 歳に満たない" });
    }
    if (reign.regent && !reign.regent.to && reign.bornAt != null && mi - reign.bornAt >= 180) reign.regent.to = mi;
  }

  // 政府首班（君主とは別の役職の第一席）
  const head = st.offices?.[1]?.holder?.name;
  if (head) { const list = (st.premiers ??= []), cur = list.at(-1); if (cur?.name !== head) { if (cur) cur.to = mi; list.push({ seq: list.length + 1, name: head, office: st.offices[1].id, from: mi, to: null }); } }

  // 併合した国の称号を併せ名乗る
  for (const s of Object.values(civ.states)) if (s.mergedInto === st.id && s.reigns?.length && !(st.extraTitles ?? []).some((x) => x.from === s.id)) {
    const title = `${s.name}の${titlesOf(civ, s).ruler}`;
    (st.extraTitles ??= []).push({ from: s.id, title, at: mi });
    makeEvent(civ, ctx.ids, { kind: "title_added", title: `${st.name}の君主が「${title}」の称号を併せ名乗る`, participants: [{ entityId: st.id, role: "state" }, { entityId: s.id, role: "absorbed" }], why: "その国を併合した" });
  }
  // 称号争い: 同じ称号を名乗る国
  if (year % 25 === 0) for (const s of Object.values(civ.states)) if (s.alive && s.id > st.id && s.names2 && titlesOf(civ, s).ruler === t.ruler) addLore(ctx, st, "dispute", s.id, `「${t.ruler}」の称号争い`, { rival: s.id, record: `${st.name}と${s.name}の君主が、同じ称号を名乗る` }, "二つの国が同じ称号を持つ");

  buildings(ctx, st, has, groups, year);
  relics(ctx, st, has, year);
  letters(ctx, st, has, reign, ruler, year);
  faith(ctx, st, has, groups, year);
  travel(ctx, st, has, groups, year);
  bonds(ctx, st);
}

/* 9章: 匠・費用・完成・焼失・再建 */
function buildings(ctx, st, has, groups, year) {
  const civ = ctx.civ, mi = civ.monthIndex;
  for (const b of has("building")) {
    b.artisan ??= word(`${b.id}:artisan`, 3); b.cost ??= 20 + (h(b.id, "cost") % 200); b.cell ??= civ.groups[st.capitalGroupId]?.cell ?? null;
    b.completedAt ??= mi - b.bornAt >= (b.buildYears ?? 5) * 12 ? b.bornAt + (b.buildYears ?? 5) * 12 : null;
    if (b.completedAt && b.deaths == null) b.deaths = (b.buildYears ?? 5) * (h(b.id, "d") % 7);
    const war = !b.burnedAt && Object.values(civ.wars ?? {}).find((w) => w.status === "active" && (w.occupied ?? []).some((g) => civ.groups[g]?.cell === b.cell));
    if (war) { b.burnedAt = mi; b.lost = mi; (b.history ??= []).push({ at: mi, text: "戦火で焼けた", warId: war.id }); }
    else if (b.burnedAt && mi - b.burnedAt >= 240 && (st.treasury ?? 0) > b.cost) { (b.history ??= []).push({ at: mi, text: "再建された" }); b.burnedAt = null; b.lost = null; }
  }
}

/* 9章: 婚姻・盗難・埋葬・発掘・偽物で遺物が移る */
function relics(ctx, st, has, year) {
  const civ = ctx.civ, mi = civ.monthIndex;
  for (const r of has("relic")) {
    const owner = r.owners.at(-1)?.state, holderState = civ.states[owner] ?? st, ruler = holderState.leader?.name;
    const move = (how, state = owner, holder = ruler) => { r.owners.push({ state, holder, from: mi, how }); };
    if (r.lost == null) {
      const bride = Object.values(civ.figures ?? {}).find((f) => f.stateId !== owner && (f.persona?.spouses ?? []).some((s) => s.originStateId === owner && s.daughterOf && Math.abs(mi - s.marriedAt) < 12));
      if (bride && civ.states[bride.stateId]?.alive && h(r.id, year, "m") % 3 === 0) move("婚姻で渡る", bride.stateId, bride.name);
      else if (h(r.id, year, "s") % 400 === 0) { r.lost = mi; move("盗まれる", owner, "行方不明"); }
      else if (holderState.reigns?.length > 1 && mi - holderState.reigns.at(-1).from < 12 && h(r.id, year, "b") % 25 === 0) { r.lost = mi; r.buriedWith = holderState.reigns.at(-2).name; move("埋葬される", owner, r.buriedWith); }
    } else if (r.buriedWith && mi - r.lost >= 2400 && h(r.id, year, "x") % 100 === 0) { r.lost = null; r.buriedWith = null; move("墓の発掘で見つかる", st.id, st.leader?.name); }
    else if (!r.fake && h(r.id, year, "f") % 200 === 0) { r.fake = { at: mi, by: word(`${r.id}:forger`, 3) }; r.disputed = true; }
  }
}

/* 10章: 書物・叙事詩・学派・発明・ことわざ・詩 */
const PARTS = [["川", "山", "灯", "帆", "門", "雪", "麦", "鐘"], ["は遠く", "は沈まず", "を数えて", "に立てば", "も知らず", "は帰らず"], ["名を呼ぶ", "春を待つ", "道は続く", "火は残る", "人は眠る"]];
const poem = (seed) => [0, 1].map((i) => PARTS[0][h(seed, i, "a") % 8] + PARTS[1][h(seed, i, "b") % 6] + "　" + PARTS[2][h(seed, i, "c") % 5]).join("／");
function letters(ctx, st, has, reign, ruler, year) {
  const civ = ctx.civ, mi = civ.monthIndex, key = `${st.id}:${year}`;
  const schools = has("school");
  if (reign && year % 40 === h(st.id) % 40 && has("book").length < 8) {
    const subject = pick(["歴史書", "法の注釈", "天の観測記", "農の手引き", "旅の記", "詩集"], key, "g");
    addLore(ctx, st, "book", year, `『${word(`${key}:book`, 3)}』`, { subject, author: word(`${key}:auth`, 3), patron: ruler, school: schools.length ? pick(schools, key).id : null, gist: `${st.name}の${ruler ?? "君主"}の時代、${(st.warIds?.length ?? 0) ? "戦のさなかに" : year - Math.floor((reign.from ?? mi) / 12) < 5 ? "代替わりして間もないころに" : "治世が落ち着いたころに"}書かれた${subject}`, copies: 1, record: "写本として伝わる", verse: subject === "詩集" ? poem(key) : null }, "学びに余裕のある治世");
  }
  for (const b of has("book")) {
    if (b.lost != null) continue;
    if (year % 50 === 0 && h(b.id, year) % 2) b.copies += 1;
    const sack = Object.values(civ.wars ?? {}).find((w) => w.status === "active" && (w.occupied ?? []).includes(st.capitalGroupId));
    if (sack && b.copies <= 1) { b.lost = mi; b.lostWhy = "都が占領され、書庫が焼けた"; } else if (sack) b.copies -= 1;
  }
  for (const s of schools) {
    s.heads ??= [{ name: s.founder, from: s.bornAt }];
    if (mi - s.heads.at(-1).from >= 300 + (h(s.id, s.heads.length) % 120)) s.heads.push({ name: word(`${s.id}:${s.heads.length}`, 3), from: mi, teacher: s.heads.at(-1).name });
    if (!s.rival && s.heads.length >= 3) { const r = addLore(ctx, st, "school", `rival${s.id}`, `${word(`${s.id}:rival`)}学派`, { founder: s.heads.at(-2).name, rival: s.id, record: `${s.name}から分かれた` }, "師の教えの解釈が分かれた"); if (r) s.rival = r.id; }
  }
  // 発明と発見には人の名が結びつく
  for (const [k, at] of Object.entries(st.techAdopted ?? {})) if (mi - at <= 12 && at > (st.formedAt ?? 0) + 12 && has("invention").length < 20) addLore(ctx, st, "invention", k, `${TECH[k]?.name ?? "新しい技術"}を広めた${word(`${st.id}:${k}`, 3)}`, { tech: k, person: word(`${st.id}:${k}`, 3), record: "この人の名とともに伝わる" }, "この技術が国に採り入れられた", true);
  // ことわざは出来事から
  const ev = [...civ.events].reverse().find((e) => ["famine", "war_ended", "dynasty_changed", "disaster_struck"].includes(e.kind) && e.participants?.some((p) => p.entityId === st.id) && e.date.year === civ.date.year - 1);
  if (ev && has("proverb").length < 6 && h(ev.eventId) % 3 === 0) {
    const text = proverb(ev.kind, Object.values(civ.lore ?? {}).filter((x) => x.type === "proverb").length);
    if (!Object.values(civ.lore ?? {}).some((p) => p.name === `「${text}」`)) addLore(ctx, st, "proverb", ev.eventId, `「${text}」`, { event: ev.eventId, record: `${ev.title}から生まれた言い回し` }, "出来事が語り草になった", true);
  }
  // 後世の語り: 戦い・王の誇張と悪人化（30年・100年・300年）
  for (const w of has("work")) { const age = (mi - w.bornAt) / 12; w.layers ??= []; const want = age >= 300 ? 3 : age >= 100 ? 2 : age >= 30 ? 1 : 0; while (w.layers.length < want) w.layers.push({ at: mi, text: layer(w.layers.length, Object.keys(civ.lore).indexOf(w.id)) }); }
}

/* 11章: 聖者・聖地・祭り・禁忌・異端・予言 */
function faith(ctx, st, has, groups, year) {
  const civ = ctx.civ, mi = civ.monthIndex, cap = civ.groups[st.capitalGroupId], rel = cap?.cohorts?.[0]?.religionId, religion = civ.religions?.[rel];
  if (religion) {
    const dead = Object.values(civ.figures ?? {}).find((f) => f.stateId === st.id && f.diedAt != null && mi - f.diedAt >= 600 && h(f.id, "saint") % 40 === 0);
    if (dead && has("saint").length < 4) addLore(ctx, st, "saint", dead.id, `聖者${dead.name}`, { about: dead.id, religion: rel, legend: "没後に奇跡が語られるようになった" }, "死後 50 年がたち、崇敬が始まった");
    if (year % 60 === h(st.id, "holy") % 60 && !has("holy").length) addLore(ctx, st, "holy", year, `${civ.settlements[cap.settlementId]?.name ?? st.name}の聖地`, { religion: rel, cell: cap.cell, record: `${religion.name}の信徒が詣でる` }, "都に信仰が根づいた");
    if (year % 90 === h(st.id, "taboo") % 90 && has("taboo").length < 2) addLore(ctx, st, "taboo", year, taboo(Object.keys(civ.lore ?? {}).length, "taboo"), { religion: rel, record: `${religion.name}の信徒の禁忌` }, "戒めが定着した", true);
    if (religion.parent && !has("heresy").some((x) => x.religion === rel)) addLore(ctx, st, "heresy", rel, `${religion.name}をめぐる異端論争`, { religion: rel, parent: religion.parent, record: `${civ.religions[religion.parent]?.name ?? "元の教え"}の側は異端と呼んだ` }, "分派の信徒が国にいる", true);
  }
  const won = Object.values(civ.wars ?? {}).find((w) => w.endedAt != null && mi - w.endedAt < 12 && mi - w.endedAt >= 0 && ((w.outcome === "aggressor_victory" && w.aggressor === st.id) || (w.outcome === "defender_victory" && w.defender === st.id)));
  if (won && has("festival").length < 5) addLore(ctx, st, "festival", won.id, `${won.name ?? "戦勝"}の記念祭`, { about: won.id, month: won.endedAt % 12 + 1, record: "毎年この月に祝う" }, "戦いに勝った", true);
  if (won && (won.casualties ?? 0) > 2000) addLore(ctx, st, "memorial", won.id, `${won.name ?? "戦い"}の碑`, { about: won.id, record: `死者約${Math.round(won.casualties)}人を悼む` }, "多くの死者が出た", true);
  if (year % 120 === h(st.id, "proph") % 120) addLore(ctx, st, "prophecy", year, `${word(`${st.id}:${year}:seer`, 3)}の予言`, { dueAt: mi + 1200, claim: pick(["fall", "war", "house"], st.id, year), house: st.reigns?.at(-1)?.house ?? null, record: "百年のうちに起こると語られた", result: null }, "不安な世に予言者が現れた", true);
  for (const p of has("prophecy")) if (p.result == null) {
    const came = p.claim === "fall" ? !st.alive : p.claim === "war" ? (st.warIds ?? []).length > 0 : p.house != null && st.reigns?.at(-1)?.house !== p.house;
    if (came) p.result = "当たったと語られる"; else if (mi >= p.dueAt) p.result = "外れた";
  }
}

/* 12章: 知っている世界・探検・使節・航路の荷と病 */
function travel(ctx, st, has, groups, year) {
  const civ = ctx.civ, mi = civ.monthIndex, known = (st.known ??= {});
  const near = new Set(Object.keys(st.relations ?? {}));
  for (const w of Object.values(civ.wars ?? {})) if ([...w.sides.a, ...w.sides.d].includes(st.id)) for (const i of [...w.sides.a, ...w.sides.d]) near.add(i);
  for (const t of Object.values(civ.treaties ?? {})) if (t.a === st.id) near.add(t.b); else if (t.b === st.id) near.add(t.a);
  for (const o of Object.values(civ.states)) {
    if (o.id === st.id || !o.alive) continue;
    const k = known[o.id];
    if (near.has(o.id)) { if (!k) known[o.id] = { level: "接触", at: mi }; else if (k.level === "伝聞") { known[o.id] = { level: "接触", at: mi, was: k.name }; } }
    else if (!k && h(st.id, o.id) % 3 === 0) known[o.id] = { level: "伝聞", at: mi, name: `${o.name.slice(0, 2)}${word(`${st.id}:${o.id}`, 2)}`, rumor: rumor(h(st.id, o.id), "rumor") };
  }
  const sail = Object.keys(st.techAdopted ?? {}).some((k) => /sail|navigation|ship/.test(k));
  if (sail && year % 75 === h(st.id, "exp") % 75) {
    const ships = 2 + (h(st.id, year) % 6), lost = h(st.id, year, "l") % (ships + 1), target = Object.entries(known).find(([, k]) => k.level === "伝聞");
    addLore(ctx, st, "expedition", year, `${word(`${st.id}:${year}:cap`, 3)}の探検`, { patron: st.leader?.name, leader: word(`${st.id}:${year}:cap`, 3), ships, lostShips: lost, crew: ships * 40, missing: lost * 40, target: target?.[0] ?? null, record: lost === ships ? "一隻も帰らなかった" : `${ships - lost}隻が帰った` }, "海を渡る技術がある");
    if (target && lost < ships) known[target[0]] = { level: "接触", at: mi, was: target[1].name };
    if (lost === ships) { const x = civ.lore[`lore_${st.id}_expedition_${year}`]; if (x) x.lost = mi; }
  }
  for (const t of Object.values(civ.treaties ?? {})) if (t.active && t.a === st.id && t.type !== "trade" && mi - (t.startedAt ?? t.signedAt ?? mi) < 12) addLore(ctx, st, "envoy", t.id ?? `${t.b}${mi}`, `${civ.states[t.b]?.name ?? "他国"}への使節${word(`${st.id}:${t.b}:${year}`, 3)}`, { to: t.b, record: "約束を結ぶために赴いた" }, "条約を結んだ", true);
  for (const r of has("route")) { r.carried ??= [r.goods]; if (year % 100 === 0) { const idea = civ.religions?.[civ.groups[st.capitalGroupId]?.cohorts?.[0]?.religionId]?.name; if (idea && !r.carried.includes(`${idea}の教え`)) r.carried.push(`${idea}の教え`); } if ((civ.events.slice(-40)).some((e) => e.kind === "disaster_struck" && /疫/.test(e.title)) && !r.carried.includes("疫病")) r.carried.push("疫病"); }
}

/* 7章: 望み・恐れ・恩人・仇・師・友。記録にある相手から一度だけ結ぶ */
function bonds(ctx, st) {
  const civ = ctx.civ, mine = Object.values(civ.figures ?? {}).filter((f) => f.stateId === st.id);
  for (const f of mine) {
    if (f.bonds || f.bornAt == null || civ.monthIndex - f.bornAt < 240) continue;
    const peers = mine.filter((o) => o.id !== f.id && Math.abs((o.bornAt ?? 0) - f.bornAt) < 120), elders = mine.filter((o) => f.bornAt - (o.bornAt ?? f.bornAt) > 240);
    const war = Object.values(civ.wars ?? {}).find((w) => w.status === "active" && [...w.sides.a, ...w.sides.d].includes(st.id));
    const foe = war && civ.states[war.sides.a.includes(st.id) ? war.defender : war.aggressor]?.leaderFigureId;
    const hard = civ.events.slice(-200).some((e) => e.kind === "famine" && e.participants?.some((p) => p.entityId === st.id));
    f.bonds = { friend: peers.length ? pick(peers, f.id, "f").id : null, teacher: elders.length ? pick(elders, f.id, "t").id : null, patron: f.parents?.[0] ?? null, foe: foe && foe !== f.id ? foe : null,
      wish: war ? "戦を終わらせること" : hard ? "民を飢えさせないこと" : pick(["国を広げること", "名を残すこと", "学びを興すこと", "家を絶やさないこと"], f.id, "w"), fear: war ? "敗れて家が絶えること" : hard ? "蔵が空になること" : pick(["忘れられること", "身内の背き", "病"], f.id, "x") };
  }
}
