// v7.6.1: 局面（Situation）の部品（テンプレートの組み立て・守りの絞り込み・結末の数え方）。テンプレート本体は sit-*.js。純粋なデータで、読み込みなし。
//   出来事を「選んで終わる 1 枚のカード」ではなく、段階を持って進み、世界に状態を残す「局面」にする。
//   ・1 つのテンプレート = 段階（stage）の列。各段階は 3 つの選択肢（＋「何もしない」）を持ち、選んだ結果が次の段階（to）を決める。
//   ・結果（cons）は数値の増減だけでなく、状態の変更を含む: law（法・制度）／legend（伝承）／inst（制度の誕生）／legacy（後の局面の原因になる痕跡）／seed（別の局面の予約）。
//   ・配役（cast: 誰が絡むか）と状況（rg 体制・eb 時代）で結果が変わる。結果のトークンの前に守り（@cast=… @rg=… @eb=…）を付ける。
//   ・「結末」の数え方: 守りを通ったトークン列（= 帰結のシグネチャ）が異なるものだけを、別の結末として数える（名前・見出しだけの違いは数えない）。
//   トークン: fac:{nob|mil|clr|mer|com|bur|art|clan}±n（勢力の支持 ±0.01n）／stab tre leg tens pop ±n（events.js の効果と同じ単位。tens は少数派の人々の緊張）／
//     law:{カテゴリ}={id}／legacy:{名}／legend:{種類}／inst:{名}／seed:{テンプレート id}@{月数}
export const CAST_JA = Object.freeze({ cleric: "高位の聖職者", scholar: "学僧", noble: "有力な貴族", commoner: "民間の説教師", merchant: "豪商", general: "将軍", official: "宮廷の高官",
  farmer: "農民の代表", guildmaster: "ギルドの親方", envoy: "使節", heir: "王家の若者", prophet: "預言者を名乗る者", hunter: "狩人", sailor: "船乗り", physician: "医師", banker: "両替商", inventor: "発明家", governor: "地方の総督", poet: "宮廷の詩人", soldier: "古参の兵" });
export const RG_LIST = Object.freeze(["dem", "auth", "mon"]); // 体制のくくり（arcs.js の regimeClass）
export const EB_LIST = Object.freeze(["early", "mid", "late"]); // 時代の帯: 0〜1／2〜3／4〜5
export const ERA_BAND = (era) => (era <= 1 ? "early" : era <= 3 ? "mid" : "late");

export const TEMPLATES = [];
// 選択肢の性格（nat）: open（開く・認める・寛容）／close（閉じる・抑える・正統を守る）／mid（どちらでもない）。
//   性格 × 体制 × 時代 × 配役の政治的な帰結を規則として足す（flavor: true のテンプレートだけ）。開く選択肢は民主的な体制で正統性を得て、権威的な体制では不安定を招く。
//   配役は、立場で受け止めが分かれる（学僧・民衆・豪商は開く側を、聖職者・貴族・将軍・高官は閉じる側を支持する）。
const FLAVOR = { open: ["@rg=dem leg+1", "@rg=auth stab-1", "@eb=late fac:com+1", "@eb=early tens-1"], close: ["@rg=auth stab+1", "@rg=dem leg-1", "@eb=late tens+1", "@eb=early stab+1"], mid: ["@rg=mon leg+1", "@eb=late stab-1"] };
const CAST_FAC = { cleric: "clr", scholar: "art", noble: "nob", commoner: "com", merchant: "mer", general: "mil", official: "bur", farmer: "com", guildmaster: "art", envoy: "bur", heir: "nob", prophet: "clr", hunter: "com", sailor: "mer", physician: "art", banker: "mer", inventor: "art", governor: "bur", poet: "art", soldier: "mil" };
const CAST_SIDE = { cleric: "close", scholar: "open", noble: "close", commoner: "open", merchant: "open", general: "close", official: "close", farmer: "open", guildmaster: "open", envoy: "close", heir: "close", prophet: "open", hunter: "open", sailor: "open", physician: "open", banker: "open", inventor: "open", governor: "close", poet: "open", soldier: "close" };
const flavorOf = (t, nat) => { const out = [...FLAVOR[nat]]; if (nat !== "mid") for (const c of t.cast) out.push(`@cast=${c} fac:${CAST_FAC[c]}${CAST_SIDE[c] === nat ? "+1" : "-1"}`); return out; };
export const T = (t) => {
  const stages = t.flavor ? t.stages.map((s) => ({ ...s, opts: s.opts.map((o) => (o.nat ? { ...o, cons: [...o.cons, ...flavorOf(t, o.nat).filter((x) => !o.cons.includes(x))] } : o)) })) : t.stages;
  TEMPLATES.push(Object.freeze({ w: 1, cd: 360, ...t, stages }));
};
export const O = (ja, cons, to, nat = null) => (nat ? { ja, cons, to, nat } : { ja, cons, to });
/** 段階（S）・最後の段階（Z）・「何もしない」（N）の短い書き方 */
export const S = (body, opts, none, gap = [2, 8]) => ({ body, gap, opts, none });
export const Z = (body, opts, none) => ({ body, gap: [0, 0], opts, none });
export const N = (cons, to) => O("何もしない", cons, to);


/** 結果のトークンを、守り（@cast= @rg= @eb=）で絞る。v = { cast, rg, eb } */
export function liveTokens(tokens, v) {
  const out = [];
  for (const t of tokens) {
    let s = t, ok = true;
    while (s.startsWith("@")) { const sp = s.indexOf(" "); const g = s.slice(1, sp); s = s.slice(sp + 1); const [k, val] = g.split("="); if (v[k] !== val) ok = false; }
    if (ok) out.push(s);
  }
  return out;
}

/** その局面が起こりうる時代の帯 */
export const bandsOf = (tpl) => { const [a, b] = tpl.e ?? [0, 5], s = new Set(); for (let e = a; e <= b; e++) s.add(ERA_BAND(e)); return EB_LIST.filter((x) => s.has(x)); };

/** 結末の数え方。帰結のシグネチャ（守りを通ったトークン列の、段階ごとの連結）が異なるものだけを 1 つと数える。見出し・名前だけの違いは数えない。
 *  raw は、配役 × 体制 × 時代の帯 × 経路の総当たりの数。distinct はシグネチャの種類。
 *  structural は、世界の「構造」を変えるトークン（法・伝承・制度・痕跡・別の局面の予約）だけで数えた種類。勢力の支持や安定度のような小さな違いを除いた、より厳しい数え方。 */
const STRUCT = /^(law|legend|inst|legacy|seed|spread|war|fig):/;
export function enumerateEndings(tpl) {
  const sigs = new Set(), structs = new Set(); let raw = 0; const rgs = tpl.rg ?? RG_LIST, ebs = bandsOf(tpl);
  for (const cast of tpl.cast) for (const rg of rgs) for (const eb of ebs) {
    const v = { cast, rg, eb };
    const walk = (si, acc, accS) => { const s = tpl.stages[si]; for (const o of [...s.opts, s.none]) { const toks = liveTokens(o.cons, v), sig = (acc ? acc + ">" : "") + toks.join(" "), ss = (accS ? accS + ">" : "") + toks.filter((x) => STRUCT.test(x)).join(" "); if (o.to == null) { raw++; sigs.add(sig); structs.add(ss); } else walk(o.to, sig, ss); } };
    walk(0, "", "");
  }
  return { raw, distinct: sigs.size, structural: structs.size };
}
/** 全テンプレートの結末の数 */
export function countEndings() {
  const per = {}; let raw = 0, distinct = 0, structural = 0;
  for (const t of TEMPLATES) { const r = enumerateEndings(t); per[t.id] = r; raw += r.raw; distinct += r.distinct; structural += r.structural; }
  return { templates: TEMPLATES.length, raw, distinct, structural, per };
}

/** テンプレートをまたぐ軌跡の数。局面 A の構造の結末が、局面 B の始まりの条件（痕跡）・予約（seed）・波及（spread）になるものだけを「つながり」とし、
 *  つながった局面の結末の並び（A の結末 × B の結末 × …）を数える。1 つの局面の中の分岐ではなく、「ある出来事が、のちの別の出来事（別の国でも）の原因になる」歴史の厚みの指標。
 *  pairs は 2 局面、triples は 3 局面、quads は 4 局面の連鎖（同じ局面は 1 つの連鎖に 1 度だけ）。 */
export function countTrajectories() {
  const ends = {}, STR = /^(law|legend|inst|legacy|seed|spread|war|fig):/;
  for (const t of TEMPLATES) { const out = new Set(), rgs = t.rg ?? RG_LIST, ebs = bandsOf(t);
    for (const cast of t.cast) for (const rg of rgs) for (const eb of ebs) { const v = { cast, rg, eb }; const walk = (si, acc) => { const s = t.stages[si]; for (const o of [...s.opts, s.none]) { const sig = (acc ? acc + ">" : "") + liveTokens(o.cons, v).filter((x) => STR.test(x)).join(" "); if (o.to == null) out.add(sig); else walk(o.to, sig); } }; walk(0, ""); }
    ends[t.id] = [...out]; }
  const W = {}, links = {};
  for (const B of TEMPLATES) for (const A of TEMPLATES) { if (A.id === B.id) continue; const tags = B.needs?.legacy; let n = 0;
    for (const sig of ends[A.id]) if ((tags && tags.some((k) => sig.includes(`legacy:${k}`))) || sig.includes(`seed:${B.id}@`) || sig.includes(`spread:${B.id}@`)) n++;
    if (n) { (W[A.id] ??= {})[B.id] = n; links[`${A.id}>${B.id}`] = n * ends[B.id].length; } }
  let pairs = 0, triples = 0, quads = 0;
  for (const A of TEMPLATES) for (const [b, nab] of Object.entries(W[A.id] ?? {})) { pairs += nab * ends[b].length;
    for (const [c, nbc] of Object.entries(W[b] ?? {})) { if (c === A.id) continue; triples += nab * nbc * ends[c].length;
      for (const [d, ncd] of Object.entries(W[c] ?? {})) { if (d === A.id || d === b) continue; quads += nab * nbc * ncd * ends[d].length; } } }
  return { pairs, triples, quads, links };
}
