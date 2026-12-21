// v7.10: 人物の記事。事実（人物台帳・persona・出来事の記録）から、Wikipedia 調の項目表と、項目立ての文章を起こす。世界は変えない純関数。
//   方針: 事実が唯一の根拠。文章は事実から一方向に作り、台帳にない事柄（容姿・性格の逸話など）は書かない。
//   文体: 概要・項目は Wikipedia 調（である調・中立）。本文は歴史書の叙述（時系列、年を添える）。
//   構成（Wikipedia の人物記事に倣う）: 概要 → 生い立ち → 経歴 → 内政 → 外交 → 戦争 → 宗教・文化 → 災厄と国の危機 → 晩年と死 → 人物 → 家族 → 評価 → 系譜 → 脚注 → 関連項目。
//     ・内政は、国家行動（法・決断・計画・交渉）の成就・停滞の記録から、「何を制定し、何を断行し、何が頓挫したか」を書く。
//     ・脚注は、本文が拠った出来事の記録（eventId）。{ ref: n } の記号で本文に付き、notes に一覧が出る。
//   入力 io: { year(mi) -> "123年", now(月), state, house, leaders: [{id, from, to}], seq: {prev, next, nth, all},
//              siblings, figs(id), events: [記録], stateEvents: [記録], postLabel(post), traitJa(key), domainJa(key), warKinds:Set,
//              career(key), religionName(id), cultureName(id), languageName(id), stateName(id), actionDef(key) -> {ja, kind}, lawJa(cat, id), instJa(id),
//              ancestors: [人物] }
//   出力: { lead, facts: [{k, segs}], sections: [{title, paras: [段落]}], notes: [{n, eventId, title, year}], see: [人物], chars }。
//     段落は 文字列 と { id, t }（人物へのリンク）・{ b }（太字）・{ ref }（脚注）の配列。
import { UPBRINGING } from "./persona.js";

const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (arr, seed) => arr[hash(seed) % arr.length];
const L = (f) => ({ id: f.id, t: f.name });
const join = (items, sep = "、", last = "、") => items.reduce((a, x, i) => (i === 0 ? [x] : [...a, i === items.length - 1 ? last : sep, x]), []);
const jn = (a, sep = "・") => a.join(sep);
const DEATH = { 老衰: "老衰のため", 病没: "病のため", 戦死: "戦いのなかで", 処刑: "処刑によって", 暗殺: "暗殺によって", 創造主の介入: "世界の摂理によって" };
const IMPORTANT = (r) => (r.im ?? 1);
const strip = (s) => String(s ?? "").replace(/[。.]$/, "");
const SKIP = /跡を継|後を継|指導者が代わ|継承/;

// ---- 出来事の分類
const WAR = new Set(["war_declared", "war_ended", "battle_fought", "peace_signed", "peace", "capitulated", "capitulation_reversed", "war_joined", "war_epilogue", "world_war", "conquest", "territory_occupied", "liberated", "annexed", "nuclear_strike", "nuclear_retaliation", "campaign_abandoned", "call_answered", "ally_joined"]);
const DIPLO = new Set(["treaty_signed", "treaty_ended", "alliance_formed", "alliance_dissolved", "alliance_left", "pact_formed", "pact_joined", "pact_left", "pact_ended", "vassalized", "trade_route_opened", "trade_cut", "diplomacy_failed", "conference_opened", "conference_failed", "demand_raised", "state_merged"]);
const DOM = new Set(["national_action", "state_action", "state_plan_started", "state_plan_done", "office_reform", "doctrine_adopted", "doctrine_switched", "regime_change", "regime_arc_result", "election_held", "capital_changed", "uprising", "uprising_crushed", "instability", "dynasty_changed", "state_constituted", "state_formed", "border_tidied", "settlement_founded", "ideology_emerged"]);
const FAITH = new Set(["religion_founded", "religion_schism", "religion_spread", "culture_diverged", "language_diverged", "culture_contact"]);
const CALAM = new Set(["famine", "disaster_struck", "catastrophe", "climate_shift", "tech_lost", "magic_incident", "magic_backlash", "ruin_discovered", "settlement_abandoned", "group_extinct"]);
const TPL_CLASS = { rel: "faith", sci: "faith", leg: "faith", odd: "faith", eco: "domestic", pol: "domestic", echo: "domestic", nat: "calam", war: "war", dip: "diplomacy" };
export function classOf(r) {
  const k = r.kind;
  if (k === "situation_stage") return TPL_CLASS[String(r.facts?.templateId ?? "").split(".")[0]] ?? "other";
  if (WAR.has(k)) return "war"; if (DIPLO.has(k)) return "diplomacy"; if (DOM.has(k)) return "domestic"; if (FAITH.has(k)) return "faith"; if (CALAM.has(k)) return "calam"; return "other";
}
const ACT_VERB = { law: "制定した", decision: "断行した", plan: "完成させた", order: "発令した", talks: "取り結んだ" };
/** 国家行動の記録を 1 つの述部にする。意味のない段階（着手・取りやめ・命令の終了）は null */
function actionPhrase(r, io) {
  const f = r.facts ?? {}, d = io.actionDef?.(f.key); if (!d) return null; const tgt = (r.participants ?? []).find((p) => p.role === "target")?.entityId, to = tgt && io.stateName ? io.stateName(tgt) : null;
  if (f.stage === "done") { if (d.kind === "order") return null; if (d.kind === "talks") return f.accepted === false ? `${to ?? "相手の国"}に「${d.ja}」を持ちかけたが、受け入れられなかった` : `${to ? `${to}と` : ""}「${d.ja}」を取り結んだ`; return `「${d.ja}」を${f.forced ? "反対を押し切って" : ""}${ACT_VERB[d.kind]}`; }
  if (f.stage === "failed") return `${to ?? "相手の国"}に「${d.ja}」を持ちかけたが、受け入れられなかった`;
  if (f.stage === "stalled") return `「${d.ja}」を図ったが、反対にあって頓挫した`;
  return null;
}
const BURIAL = { royal_tomb: "王陵に葬られた", capital_grave: "に墓が営まれた", home_tomb: "故郷の墓所に葬られた", temple: "の神殿に葬られた", simple: "質素な墓に葬られた", cemetery: "の墓地に葬られた", common: "罪人として共同の墓に葬られた", unmarked: "墓標も立てられなかった", battlefield: "戦場の土に葬られた" };
const ORIGIN = { home: "国内の家の出", noble: "貴族の家の出", merchant: "商家の出", clergy: "聖職者の家の出" };
const spouseOrigin = (s, io) => (s.origin === "foreign" ? (s.originStateId && io.stateName?.(s.originStateId) ? (s.daughterOf && io.figs?.(s.daughterOf)?.name ? `${io.stateName(s.originStateId)}の${io.figs(s.daughterOf).name}の娘` : `${io.stateName(s.originStateId)}の出身`) : "他国の出身") : ORIGIN[s.origin] ?? "");

export function biographyOf(f, io) {
  const st = io.state, house = io.house, name = f.name, alive = f.diedAt == null, P = f.persona ?? null, E = P?.end ?? null;
  const born = f.bornAt, endAt = f.diedAt ?? io.now, age = born != null ? Math.floor((endAt - born) / 12) : null, y = io.year;
  const leader = f.role === "leader", seq = io.seq ?? { all: 0, nth: 0 };
  const posts = (f.posts ?? []).filter((p) => p.from != null), cur = posts.filter((p) => p.to == null), past = posts.filter((p) => p.to != null);
  const died = (f.history ?? []).find((h) => h.kind === "died");
  const parents = (f.parents ?? []).map(io.figs).filter(Boolean), kids = (f.children ?? []).map(io.figs).filter(Boolean), sibs = io.siblings ?? [];
  const first = f.history?.[0]?.at ?? born;
  const tenure = leader && first != null ? Math.max(1, Math.round((endAt - first) / 12)) : null;
  const rank = tenure != null && io.leaders?.length > 1 ? 1 + io.leaders.filter((x) => (x.to ?? io.now) - x.from > endAt - first).length : null;
  const mine = io.events ?? [], ctxEv = io.stateEvents ?? [], seen = new Set(), merged = [];
  for (const r of leader ? [...mine, ...ctxEv] : mine) { if (seen.has(r.eventId)) continue; seen.add(r.eventId); merged.push(r); }
  const body = merged.filter((r) => !SKIP.test(String(r.title)));
  const warEv = mine.filter((r) => io.warKinds?.has(r.kind) || WAR.has(r.kind)), otherEv = mine.filter((r) => !(io.warKinds?.has(r.kind) || WAR.has(r.kind)));
  const wars = new Set(warEv.map((r) => r.eventId?.split?.(":")?.[0] ?? r.title)).size;
  const traits = (f.traits ?? []).map(io.traitJa), top = Object.entries(f.skill ?? {}).filter(([, v]) => v >= 0.55).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => io.domainJa(k));
  const low = Object.entries(f.skill ?? {}).length && Object.values(f.skill).every((v) => v < 0.4);
  const place = st ? st.name : "不明の国";
  const title = f.role === "heir" ? `${place}の後継者（世継ぎ）` : f.role === "party_officer" ? `${place}の${f.career === "party_leader" ? "政党の指導者" : "政党の幹部"}` : leader ? (seq.nth ? `${place}の第${seq.nth}代の為政者` : `${place}の為政者`) : cur.length ? `${place}の${io.postLabel(cur[0])}` : past.length ? `${place}の${io.postLabel(past[past.length - 1])}を務めた人物` : `${place}の人物`;
  const religion = P?.religionId && io.religionName?.(P.religionId), culture = P?.cultureId && io.cultureName?.(P.cultureId), language = P?.languageId && io.languageName?.(P.languageId);
  const spouses = (P?.spouses ?? []).map((s) => (typeof s === "string" ? { name: s } : s)), byname = E?.byname ?? null;

  // ---- 脚注（本文が拠った記録）
  const notes = [], noteOf = new Map();
  const cite = (r) => { if (!r?.eventId) return null; let n = noteOf.get(r.eventId); if (!n) { n = notes.length + 1; noteOf.set(r.eventId, n); notes.push({ n, eventId: r.eventId, title: strip(r.title), year: r.date?.year ?? null }); } return { ref: n }; };

  // ---- 国家行動（在位中に成した法・制度・断行・計画・交渉）
  const acts = leader ? ctxEv.filter((r) => r.kind === "national_action" && (r.facts?.stage === "done" || r.facts?.stage === "stalled" || r.facts?.stage === "failed")).map((r) => ({ r, d: io.actionDef?.(r.facts?.key), f: r.facts })).filter((x) => x.d) : [];
  const enacted = acts.filter((x) => x.f.stage === "done" && (x.d.kind === "law" || x.d.kind === "decision" || x.d.kind === "plan"));

  // ---- 概要
  const span = `${born != null ? y(born) : "生年不詳"} - ${alive ? "" : y(f.diedAt)}`;
  const lead = [{ b: name }, f.birthName && f.birthName !== name ? `（${f.birthName}、${span}）` : `（${span}）`, `は、${title}。`];
  if (house) lead.push(`${house.name}の出身。`);
  if (P?.place?.name) lead.push(`${P.place.name}に生まれた。`);
  if (tenure != null) lead.push(`在位は約${tenure}年${alive ? "に及ぶ" : ""}。`);
  if (traits.length) lead.push(`${jn(traits.slice(0, 2))}の人物${alive ? "である" : "として知られる"}。`);
  else if (top.length) lead.push(`${jn(top)}に優れたとされる人物${alive ? "である" : ""}。`);
  if (enacted.length) lead.push(`在位中に${enacted.length}件の法・制度・計画を成し遂げた。`);
  if (wars) lead.push(`生涯に${wars}件の戦争に関わった。`);
  if (byname) lead.push(`没後は「${byname}」と呼ばれた。`);

  // ---- 項目表
  const facts = [];
  facts.push({ k: "氏名", segs: [name + (f.birthName && f.birthName !== name ? `（出生名: ${f.birthName}）` : "")] });
  if (byname) facts.push({ k: "通称", segs: [byname] });
  facts.push({ k: "生誕", segs: [`${born != null ? y(born) : "不詳"}${P?.place?.name ? `、${P.place.name}` : ""}`] });
  facts.push({ k: "死没", segs: [alive ? `存命（現在${age ?? "?"}歳）` : `${y(f.diedAt)}${E?.place ? `、${E.place}` : ""}${age != null ? `（享年${age}歳）` : ""}`] });
  if (!alive && E?.burial) facts.push({ k: "埋葬地", segs: [E.burialPlace ? `${E.burialPlace}${E.burial === "royal_tomb" ? "の王陵" : E.burial === "temple" ? "の神殿" : E.burial === "cemetery" ? "の墓地" : E.burial === "capital_grave" ? "の墓" : "の墓所"}` : (BURIAL[E.burial] ?? "").replace(/に葬られた$|が営まれた$|られた$/, "")] });
  facts.push({ k: "国", segs: [place + (st && !st.alive ? "（滅亡）" : "")] });
  if (house) facts.push({ k: "家", segs: [house.name] });
  if (cur.length) facts.push({ k: "現職", segs: [cur.map((p) => `${io.postLabel(p)}（${y(p.from)}〜）`).join("、")] });
  if (leader && first != null) facts.push({ k: "在位", segs: [`${y(first)} – ${alive ? "" : y(f.diedAt)}${tenure ? `（約${tenure}年）` : ""}`] });
  if (io.seq?.prev) facts.push({ k: "前任", segs: [L(io.seq.prev)] });
  if (io.seq?.next) facts.push({ k: "後継", segs: [L(io.seq.next)] });
  if (parents.length) facts.push({ k: "父母", segs: join(parents.map(L)) });
  if (spouses.length) facts.push({ k: "配偶者", segs: [spouses.map((s) => `${s.name}${s.marriedAt != null ? `（${y(s.marriedAt)}婚）` : ""}`).join("、")] });
  if (kids.length || P?.issue) facts.push({ k: "子", segs: [...(kids.length ? join(kids.map(L)) : []), ...(P?.issue ? [`${kids.length ? "ほか" : ""}${P.issue}人`] : [])] });
  if (sibs.length) facts.push({ k: "きょうだい", segs: join(sibs.map(L)) });
  if (religion) facts.push({ k: "宗教", segs: [religion] });
  if (culture) facts.push({ k: "文化", segs: [culture] });
  if (language) facts.push({ k: "言語", segs: [language] });
  if (P?.study?.length) facts.push({ k: "学問", segs: [jn(P.study)] });
  if (P?.interests?.length) facts.push({ k: "関心", segs: [jn(P.interests)] });
  const sk = Object.entries(f.skill ?? {}).filter(([, v]) => v > 0.05).map(([k, v]) => `${io.domainJa(k)} ${Math.round(v * 100)}`);
  if (sk.length) facts.push({ k: "能力", segs: [sk.join("・")] });
  if (traits.length) facts.push({ k: "特性", segs: [traits.join("・")] });
  if (enacted.length) facts.push({ k: "主な業績", segs: [jn(enacted.slice(0, 4).map((x) => x.d.ja), "、") + (enacted.length > 4 ? `ほか${enacted.length - 4}件` : "")] });
  if (!alive && died?.why) facts.push({ k: "死因", segs: [died.why] });
  if (wars) facts.push({ k: "関わった戦争", segs: [`${wars} 件`] });

  const sections = [];
  // ---- 生い立ち
  const origin = [];
  if (born != null) { const par = parents.length ? parents.length === 1 ? [L(parents[0]), "の子として"] : [...join(parents.map(L), "・", "・"), "の子として"] : []; origin.push(`${y(born)}、`, ...(P?.place?.name ? [`${P.place.name}で`] : []), ...(house ? [`${house.name}に`] : par.length ? [] : [`${place}に`]), ...par, "生まれた。"); }
  if (sibs.length) origin.push(`${sibs.length}人のきょうだいがいた。`);
  const rearing = [];
  { const bits = []; if (culture) bits.push(`${culture}の文化に属し`); if (religion) bits.push(`${religion}を信仰した`); if (bits.length) rearing.push(`${bits.join("、")}${religion ? "" : "た"}。`.replace("属した。", "属した。").replace("し。", "した。")); }
  const U = P?.upbringing && UPBRINGING[P.upbringing]; if (U) rearing.push(`${U.t.replaceAll("{place}", P.place?.name ?? place)}。`);
  if (P?.study?.length) rearing.push(pick([`幼いころから${jn(P.study.slice(0, 2), "と")}を学んだ。`, `${jn(P.study.slice(0, 2), "と")}の素養を身につけた。`, `師について${jn(P.study.slice(0, 2), "と")}を修めた。`], name + "study"));
  const cr = f.career && io.career?.(f.career); if (cr) { const w = strip(cr.why); rearing.push(/(した|れた|った|いた|えた|なった)$/.test(w) ? `経歴は「${cr.ja}」。${w}。` : `経歴は「${cr.ja}」で、${w}。`); }
  { const g = []; if (origin.length) g.push(origin); if (rearing.length) g.push(rearing); if (g.length) sections.push({ title: "生い立ち", paras: g }); }

  // ---- 経歴（役職・即位）
  const acc = [];
  if (leader && first != null) {
    const prev = io.seq?.prev; acc.push(`${y(first)}、`, ...(prev ? [L(prev), "の後を継いで"] : [""]), `${place}の為政者となった。`);
    if (tenure != null) acc.push(`以後${alive ? "現在まで" : ""}約${tenure}年にわたって国を率いた。`);
  } else if (past.length || cur.length) {
    const all = [...past, ...cur].sort((a, b) => a.from - b.from).slice(0, 6);
    acc.push(`${y(all[0].from)}、${io.postLabel(all[0])}に就いた。`);
    for (const p of all.slice(1)) acc.push(`${y(p.from)}には${io.postLabel(p)}となった。`);
    for (const p of past.slice(-3)) if (p.to != null && p.why) acc.push(`${io.postLabel(p)}は${y(p.to)}に${p.why}で退いた。`);
  }
  for (const h of f.history ?? []) {
    if (h.kind === "rose_to_prominence" && h.note) acc.push(`${y(h.at)}、${strip(h.note)}。`);
    else if (h.kind === "career_trait" && h.note) acc.push(`${y(h.at)}、${strip(h.note)}。`);
    else if (h.kind === "enthroned" && !leader) acc.push(`${y(h.at)}、即位した。`);
    else if (h.kind === "left_office" && (alive || (f.diedAt != null && h.at !== f.diedAt))) acc.push(`${y(h.at)}、${leader ? "退位" : "官を退"}した。`);
  }
  if (acc.length) sections.push({ title: "経歴", paras: [acc] });

  // ---- 治世・在任の項目別（内政・外交・戦争・宗教と文化・災厄）
  const rel = (r) => { const t = r.t ?? (r.date?.year != null ? r.date.year * 12 : null); if (!leader || first == null || t == null || endAt <= first) return null; return Math.max(0, Math.min(1, (t - first) / (endAt - first))); };
  const whenOf = (r, prevYear, i) => {
    const yr = r.date?.year; if (yr == null) return ""; if (yr === prevYear) return "同じ年、"; const p = rel(r);
    if (p != null && i === 0 && p < 0.2) return `${yr}年、${pick(["即位して間もなく、", "在位の初めに、"], name + r.eventId)}`;
    if (p != null && p > 0.82) return `${yr}年、${pick(["在位の終わりに近く、", "晩年に近いころ、"], name + r.eventId)}`;
    return `${yr}年、`;
  };
  const part = (cls, N, title, ph) => {
    const rows = body.filter((r) => classOf(r) === cls).map((r) => ({ r, s: ph(r) })).filter((x) => x.s);
    const take = rows.sort((a, b) => IMPORTANT(b.r) - IMPORTANT(a.r) || (a.r.date?.year ?? 0) - (b.r.date?.year ?? 0)).slice(0, N).sort((a, b) => (a.r.date?.year ?? 0) - (b.r.date?.year ?? 0));
    if (!take.length) return; const paras = []; let py = null;
    for (let i = 0; i < take.length; i += 4) paras.push(take.slice(i, i + 4).flatMap((x, j) => { const w = whenOf(x.r, py, i + j); py = x.r.date?.year ?? py; return [`${w}${x.s}。`, cite(x.r)].filter(Boolean); }));
    sections.push({ title, paras });
  };
  const plain = (r) => strip(r.title);
  if (leader) {
    part("domestic", 12, "内政", (r) => (r.kind === "national_action" ? actionPhrase(r, io) : plain(r)));
    part("diplomacy", 8, "外交", (r) => (r.kind === "national_action" ? actionPhrase(r, io) : plain(r)));
    part("war", 8, "戦争・軍事", plain);
    part("faith", 6, "宗教・文化", plain);
    part("calam", 6, "災厄と国の危機", plain);
  } else {
    part("war", 6, "戦争・軍事", plain);
    part("domestic", 6, "この時代の国", plain);
  }

  // ---- 晩年と死
  if (!alive) {
    const d = [`${y(f.diedAt)}、`]; if (age != null) d.push(`${age}歳で`); if (E?.place) d.push(`${E.place}にて`);
    d.push(died?.why ? `${DEATH[died.why] ?? died.why}世を去った。` : "世を去った。");
    if (E?.burial) { const b = BURIAL[E.burial]; if (b) d.push(E.burialPlace && /^に|^の/.test(b) ? `${E.burialPlace}${b}。` : `${b}。`); }
    if (io.seq?.next && leader) d.push("後を継いだのは", L(io.seq.next), "である。");
    sections.push({ title: "晩年と死", paras: [d] });
  }

  // ---- 人物
  const per = [];
  if (traits.length) per.push([`${jn(traits, "、")}の気質を持つ人物とされる。`]);
  if (top.length) per.push([`能力では${jn(top, "と")}が優れていた。`]);
  else if (low) per.push(["いずれの分野でも、目立った才能は伝わらない。"]);
  if (P?.interests?.length) per.push([`${jn(P.interests, "や")}を好んだ。`]);
  if (byname && !alive) per.push([`没後は「${byname}」の名で語られた。`]);
  if (per.length) sections.push({ title: "人物", paras: per });

  // ---- 家族
  const fam = [];
  if (parents.length) fam.push(["父母は", ...join(parents.map(L), "と", "と"), "。"]);
  if (spouses.length) fam.push(spouses.flatMap((s, i) => [`${s.marriedAt != null ? y(s.marriedAt) + "、" : ""}${spouseOrigin(s, io) ? spouseOrigin(s, io) + "の" : ""}${s.name}と結婚した。`]));
  if (kids.length || P?.issue) fam.push([...(kids.length ? [`${kids.length + (P?.issue ?? 0)}人の子があり、`, ...join(kids.map(L)), `${P?.issue ? `のほか${P.issue}人` : ""}が知られる。`] : [`${P.issue}人の子があった。`])]);
  if (sibs.length) fam.push(["きょうだいに", ...join(sibs.map(L)), "がいる。"]);
  if (fam.length) sections.push({ title: "家族", paras: fam });

  // ---- 評価
  // ---- 略年譜（Wikipedia の人物記事にある年表。重要な出来事を、年の順に 1 行ずつ。本文と重なっても、一覧として引ける）
  { const rows = body.filter((r) => r.date?.year != null).sort((a, b) => IMPORTANT(b) - IMPORTANT(a)).slice(0, 14).sort((a, b) => (a.date.year - b.date.year) || ((a.date.month ?? 0) - (b.date.month ?? 0)));
    const lines = []; if (born != null) lines.push([`${io.year(born)}年　生まれる。`]); for (const r of rows) lines.push([`${r.date.year}年${r.date.month ? `${r.date.month}月` : ""}　${strip(r.title)}。`]); if (f.diedAt != null) lines.push([`${io.year(f.diedAt)}年　没する。`]);
    if (lines.length >= 5) sections.push({ title: "略年譜", paras: lines, list: true }); }
  const ev = [];
  if (tenure != null && rank != null && io.leaders.length > 1) ev.push([`在位の長さは、この国の歴代${io.leaders.length}人の為政者のうち${rank === 1 ? "最も長い" : `${rank}番目に長い`}。`]);
  if (enacted.length) ev.push([`在位中の国家行動では、${jn(enacted.slice(0, 5).map((x) => `「${x.d.ja}」`), "、")}${enacted.length > 5 ? `ほか${enacted.length - 5}件` : ""}を成し遂げた。`]);
  if (leader && st?.laws) { const lasting = Object.entries(st.laws).filter(([, v]) => v?.since != null && first != null && v.since >= first && v.since <= endAt).map(([c, v]) => io.lawJa?.(c, v.id)).filter(Boolean); if (lasting.length) ev.push([`在位中に定められた${jn(lasting.slice(0, 4).map((s) => `「${s}」`), "、")}は、${st.alive ? "いまも国の規則として残っている" : "国の滅亡まで残った"}。`]); }
  { const stalled = acts.filter((x) => x.f.stage === "stalled").length; if (stalled >= 2) ev.push([`反対にあって頓挫した国家行動も${stalled}件あり、改革は順風ではなかった。`]); }
  if (wars) ev.push([`戦争との関わりは${wars}件で、${wars >= 3 ? "戦いの多い生涯であった" : "戦いは多くなかった"}。`]);
  if (otherEv.length >= 3) ev.push([`記録に残る出来事は、戦争を除いて${otherEv.length}件。`]);
  if (ev.length) sections.push({ title: "評価と記録", paras: ev });

  // ---- 系譜
  const anc = io.ancestors ?? [];
  if (anc.length) sections.push({ title: "系譜", paras: [["遡れる限りでは、", ...anc.slice(0, 6).flatMap((a, i) => [i ? "、その親の" : "親は", L(a)]), "と続く。"]] });

  const see = [io.seq?.prev, io.seq?.next, ...parents, ...kids].filter(Boolean).slice(0, 8);
  return { lead, facts, sections, notes, see, chars: JSON.stringify([lead, sections]).length };
}
