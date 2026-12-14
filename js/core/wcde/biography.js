// v7.7: 人物の記事。事実（人物台帳・出来事の記録）から、Wikipedia 調の項目表と、叙述の文章を起こす。世界は変えない純関数。
//   方針: 事実が唯一の根拠。文章は事実から一方向に作り、台帳にない事柄（容姿・性格の逸話など）は書かない。
//   文体: 概要・項目は Wikipedia 調（である調・中立）。「生涯」は歴史書の叙述（時系列、年を添える）。
//   入力 io: { year(mi) -> "123年", now(月), state, house, leaders: [{id, from, to}], seq: {prev, next, nth, all},
//              siblings: [人物], figs(id) -> 人物, events: [記録], postLabel(post), traitJa(key), domainJa(key), warKinds:Set }
//   出力: { lead: 段落, facts: [{k, segs}], sections: [{title, paras: [段落]}], see: [人物] }。段落は 文字列 と { id, t }（人物へのリンク）の配列。
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (arr, seed) => arr[hash(seed) % arr.length];
const L = (f) => ({ id: f.id, t: f.name });
const join = (items, sep = "、", last = "、") => items.reduce((a, x, i) => (i === 0 ? [x] : [...a, i === items.length - 1 ? last : sep, x]), []);
const jn = (a, sep = "・") => a.join(sep);
const DEATH = { 老衰: "老衰のため", 病没: "病のため", 戦死: "戦いのなかで", 処刑: "処刑によって", 暗殺: "暗殺によって", 創造主の介入: "世界の摂理によって" };
const IMPORTANT = (r) => (r.im ?? 1);

export function biographyOf(f, io) {
  const st = io.state, house = io.house, name = f.name, alive = f.diedAt == null;
  const born = f.bornAt, endAt = f.diedAt ?? io.now, age = born != null ? Math.floor((endAt - born) / 12) : null;
  const y = io.year;
  const leader = f.role === "leader", seq = io.seq ?? { all: 0, nth: 0 };
  const posts = (f.posts ?? []).filter((p) => p.from != null);
  const cur = posts.filter((p) => p.to == null), past = posts.filter((p) => p.to != null);
  const died = (f.history ?? []).find((h) => h.kind === "died");
  const parents = (f.parents ?? []).map(io.figs).filter(Boolean), kids = (f.children ?? []).map(io.figs).filter(Boolean), sibs = io.siblings ?? [];
  const first = f.history?.[0]?.at ?? born;
  const tenure = leader && first != null ? Math.max(1, Math.round((endAt - first) / 12)) : null;
  const rank = tenure != null && io.leaders?.length > 1 ? 1 + io.leaders.filter((x) => (x.to ?? io.now) - x.from > endAt - first).length : null;
  const warEv = (io.events ?? []).filter((r) => io.warKinds?.has(r.kind)), otherEv = (io.events ?? []).filter((r) => !io.warKinds?.has(r.kind));
  const wars = new Set(warEv.map((r) => r.eventId?.split?.(":")?.[0] ?? r.title)).size;
  const traits = (f.traits ?? []).map(io.traitJa), top = Object.entries(f.skill ?? {}).filter(([, v]) => v >= 0.55).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => io.domainJa(k));
  const low = Object.entries(f.skill ?? {}).length && Object.values(f.skill).every((v) => v < 0.4);
  const place = st ? st.name : "不明の国";
  const title = f.role === "heir" ? `${place}の後継者（世継ぎ）` : f.role === "party_officer" ? `${place}の${f.career === "party_leader" ? "政党の指導者" : "政党の幹部"}` : leader ? (seq.nth ? `${place}の第${seq.nth}代の為政者` : `${place}の為政者`) : cur.length ? `${place}の${io.postLabel(cur[0])}` : past.length ? `${place}の${io.postLabel(past[past.length - 1])}を務めた人物` : `${place}の人物`;

  // 概要
  const span = `${born != null ? y(born) : "生年不詳"} - ${alive ? "" : y(f.diedAt)}`;
  const lead = [{ b: name }, f.birthName && f.birthName !== name ? `（${f.birthName}、${span}）` : `（${span}）`, `は、${title}。`];
  if (house) lead.push(`${house.name}の出身。`);
  if (tenure != null) lead.push(`在位は約${tenure}年${alive ? "に及ぶ" : ""}。`);
  if (traits.length) lead.push(`${jn(traits.slice(0, 2))}の人物${alive ? "である" : "として知られる"}。`);
  else if (top.length) lead.push(`${jn(top)}に優れたとされる人物${alive ? "である" : ""}。`);
  if (wars) lead.push(`生涯に${wars}件の戦争に関わった。`);

  // 項目表
  const facts = [];
  facts.push({ k: "氏名", segs: [name + (f.birthName && f.birthName !== name ? `（出生名: ${f.birthName}）` : "")] });
  facts.push({ k: "生没", segs: [`${born != null ? y(born) : "不詳"} – ${alive ? "存命" : y(f.diedAt)}${age != null ? `（${alive ? "現在" : "享年"}${age}歳）` : ""}`] });
  facts.push({ k: "国", segs: [place + (st && !st.alive ? "（滅亡）" : "")] });
  if (house) facts.push({ k: "家", segs: [house.name] });
  if (cur.length) facts.push({ k: "現職", segs: [cur.map((p) => `${io.postLabel(p)}（${y(p.from)}〜）`).join("、")] });
  if (leader && first != null) facts.push({ k: "在位", segs: [`${y(first)} – ${alive ? "" : y(f.diedAt)}${tenure ? `（約${tenure}年）` : ""}`] });
  if (io.seq?.prev) facts.push({ k: "前任", segs: [L(io.seq.prev)] });
  if (io.seq?.next) facts.push({ k: "後継", segs: [L(io.seq.next)] });
  if (parents.length) facts.push({ k: "父母", segs: join(parents.map(L)) });
  if (kids.length) facts.push({ k: "子", segs: join(kids.map(L)) });
  if (sibs.length) facts.push({ k: "きょうだい", segs: join(sibs.map(L)) });
  const sk = Object.entries(f.skill ?? {}).filter(([, v]) => v > 0.05).map(([k, v]) => `${io.domainJa(k)} ${Math.round(v * 100)}`);
  if (sk.length) facts.push({ k: "能力", segs: [sk.join("・")] });
  if (traits.length) facts.push({ k: "特性", segs: [traits.join("・")] });
  if (!alive && died?.why) facts.push({ k: "死因", segs: [died.why] });
  if (wars) facts.push({ k: "関わった戦争", segs: [`${wars} 件`] });

  const sections = [];
  // 生涯（歴史書の叙述）
  const life = [];
  const origin = [];
  if (born != null) origin.push(`${y(born)}、${house ? `${house.name}に` : `${place}に`}生まれた。`);
  if (parents.length) origin.push("父母は", ...join(parents.map(L), "と", "と"), "。");
  if (sibs.length) origin.push(`${sibs.length}人のきょうだいがいた。`);
  if (origin.length) life.push(origin);
  const cr = f.career && io.career?.(f.career);
  if (cr) { const w = String(cr.why).replace(/[。.]$/, ""); life.push([/(した|れた|った|いた|えた|なった)$/.test(w) ? `経歴は「${cr.ja}」。${w}。` : `経歴は「${cr.ja}」で、${w}。`]); }
  const acc = [];
  if (leader && first != null) {
    const prev = io.seq?.prev;
    acc.push(`${y(first)}、`, ...(prev ? [L(prev), "の後を継いで"] : [""]), `${place}の為政者となった。`);
    if (tenure != null) acc.push(`以後${alive ? "現在まで" : ""}約${tenure}年にわたって国を率いた。`);
  } else if (past.length || cur.length) {
    const all = [...past, ...cur].sort((a, b) => a.from - b.from).slice(0, 6);
    acc.push(`${y(all[0].from)}、${io.postLabel(all[0])}に就いた。`);
    for (const p of all.slice(1)) acc.push(`${y(p.from)}には${io.postLabel(p)}となった。`);
    for (const p of past.slice(-3)) if (p.to != null && p.why) acc.push(`${io.postLabel(p)}は${y(p.to)}に${p.why}で退いた。`);
  }
  for (const h of f.history ?? []) {
    if (h.kind === "rose_to_prominence" && h.note) acc.push(`${y(h.at)}、${String(h.note).replace(/[。.]$/, "")}。`);
    else if (h.kind === "career_trait" && h.note) acc.push(`${y(h.at)}、${String(h.note).replace(/[。.]$/, "")}。`);
    else if (h.kind === "enthroned" && !leader) acc.push(`${y(h.at)}、即位した。`);
    else if (h.kind === "left_office" && (alive || (f.diedAt != null && h.at !== f.diedAt))) acc.push(`${y(h.at)}、${leader ? "退位" : "官を退"}した。`);
  }
  if (acc.length) life.push(acc);
  // 在位中・在職中の出来事（重要なものを年の順に）
  const evs = [...(io.events ?? [])].filter((r) => !/跡を継|後を継|指導者が代わ|継承/.test(String(r.title))).sort((a, b) => IMPORTANT(b) - IMPORTANT(a) || (a.date?.year ?? 0) - (b.date?.year ?? 0)).slice(0, 10).sort((a, b) => (a.date?.year ?? 0) - (b.date?.year ?? 0));
  if (evs.length) {
    const sents = []; const lastYear = new Map();
    evs.forEach((r, i) => {
      const yr = r.date?.year; const conn = i === 0 ? "" : i === evs.length - 1 && !alive ? pick(["晩年には、", "最後の時期には、"], name + i) : pick(["その後、", "やがて", "この頃、", "続いて、"], name + i);
      const when = yr == null ? "" : lastYear.get(yr) ? "同じ年、" : `${yr}年、`; lastYear.set(yr, true);
      sents.push(`${conn}${when}${String(r.title).replace(/[。.]$/, "")}。`);
    });
    life.push(sents);
  }
  if (!alive) { const d = [`${y(f.diedAt)}、`]; if (age != null) d.push(`${age}歳で`); d.push(died?.why ? `${DEATH[died.why] ?? died.why}世を去った。` : "世を去った。"); if (io.seq?.next && leader) d.push("後を継いだのは", L(io.seq.next), "である。"); life.push(d); }
  if (life.length) sections.push({ title: "生涯", paras: life });

  // 在位中の国の出来事（本人は参加者でなくても、その時代の国に起きたこと）
  const se = [...(io.stateEvents ?? [])].filter((r) => !/跡を継|後を継|指導者が代わ|継承/.test(String(r.title)) && !(io.events ?? []).some((q) => q.eventId === r.eventId)).sort((a, b) => IMPORTANT(b) - IMPORTANT(a) || (a.date?.year ?? 0) - (b.date?.year ?? 0)).slice(0, 12).sort((a, b) => (a.date?.year ?? 0) - (b.date?.year ?? 0));
  if (se.length) { const ps = []; for (let i = 0; i < se.length; i += 4) { let py = null; ps.push(se.slice(i, i + 4).map((r) => { const yr = r.date?.year, head = yr == null ? "" : yr === py ? "同じ年、" : `${yr}年、`; py = yr; return `${head}${String(r.title).replace(/[。.]$/, "")}。`; })); } sections.push({ title: leader ? "在位中の国" : "この時代の国", paras: ps }); }
  // 人物
  const per = [];
  if (traits.length) per.push([`${jn(traits, "、")}の気質を持つ人物とされる。`]);
  if (top.length) per.push([`能力では${jn(top, "と")}が優れていた。`]);
  else if (low) per.push(["いずれの分野でも、目立った才能は伝わらない。"]);
  if (per.length) sections.push({ title: "人物", paras: per });

  // 家族
  const fam = [];
  if (parents.length) fam.push(["父母は", ...join(parents.map(L), "と", "と"), "。"]);
  if (kids.length) fam.push([`${kids.length}人の子があり、`, ...join(kids.map(L)), "が知られる。"]);
  if (sibs.length) fam.push(["きょうだいに", ...join(sibs.map(L)), "がいる。"]);
  if (fam.length) sections.push({ title: "家族", paras: fam });

  // 評価（事実から導けるものだけ）
  const ev = [];
  if (tenure != null && rank != null && io.leaders.length > 1) ev.push([`在位の長さは、この国の歴代${io.leaders.length}人の為政者のうち${rank === 1 ? "最も長い" : `${rank}番目に長い`}。`]);
  if (wars) ev.push([`戦争との関わりは${wars}件で、${wars >= 3 ? "戦いの多い生涯であった" : "戦いは多くなかった"}。`]);
  if (otherEv.length >= 3) ev.push([`記録に残る出来事は、戦争を除いて${otherEv.length}件。`]);
  if (ev.length) sections.push({ title: "評価と記録", paras: ev });

  const see = [io.seq?.prev, io.seq?.next, ...parents, ...kids].filter(Boolean).slice(0, 8);
  return { lead, facts, sections, see, chars: JSON.stringify([lead, sections]).length };
}
