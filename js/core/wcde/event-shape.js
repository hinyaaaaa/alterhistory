// v7.3.0: 出来事の「形づくり」。同じ型の出来事でも、状況によって最善手が変わるようにする。
//   ・深刻度（sev）: 出来事ごと・国の状況ごとに 0.3〜1.6。小さな問題は「何もしない」が最善になりうる。本文の一文で匂わせる（数字は見せない）。
//   ・選択肢の効果: 強行は軍の支持と安定度に、懐柔は国庫に、賭けは指導者の力量と運に左右される。出来事ごとの個性（±）も重ねる。
//   ・並び順: 選択肢の表示順は出来事ごとに入れ替える（位置で覚えられないように）。
//   ・前兆: 重い出来事は、いきなり起こさず数か月前に兆しを出す。その間の国の状態が、本番の深刻度に効く。
//   ・背景の一文: 国の現状（戦争・財政・派閥）を本文に足す。
import { hashSeed } from "../civ/civ-state.js";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), r1 = (x) => Math.round(x * 10) / 10;
const BAD = new Set(["tens"]); // 増えると悪い項目
const SPECIAL = /^(ldr|rebel|regime|war|warby):/;
const POSITIVE_ARCH = new Set(["trade_boom", "culture_boom", "tech_boom", "diplomacy_chance", "opportunity_war"]);
const STAB_ARCH = new Set(["coup_threat", "rebel_peasant", "rebel_noble", "crisis", "succession_crisis", "tragedy_royal", "reform", "person"]);
const WAR_ARCH = new Set(["war_threat", "border", "opportunity_war"]);
const HARD_ARCH = new Set(["fiscal", "famine", "plague", "disaster"]);

/** 決定的な 0〜1 の乱数 */
export const UR = (civ, ...k) => (hashSeed(civ.historySeed, "esh", ...k) % 1000003) / 1000003;

const sup = (st, k) => st.politics?.factions?.[k]?.support ?? 0.4;

/** 前兆の文（型ごと）。{place} は場所 */
export const PRECURSOR = Object.freeze({
  coup_threat: ["軍の一部が、不穏な集まりを重ねているという。", "将たちのあいだで、声をひそめた話し合いが増えている。", "兵営の空気が、どこか尖っている。"],
  rebel_peasant: ["{place}の村々で、年貢への不満が公然と語られはじめた。", "{place}で、不穏な寄り合いが続いている。", "{place}から、逃げ出す農民が増えたとの報せがある。"],
  rebel_noble: ["有力な貴族の屋敷に、人の出入りが増えている。", "貴族たちが、互いに書状を交わしているという。", "{place}の領主が、兵を増やしているらしい。"],
  war_threat: ["国境の向こうで、軍勢が動いているとの報せがある。", "隣国の使節が、急に姿を見せなくなった。", "{place}の国境で、見慣れない旗が増えた。"],
  opportunity_war: ["隣国の様子に、隙がうかがえる。", "{place}の向こうの守りが薄いと、商人が話している。"],
  plague: ["遠方の地で、病が広まっているという。", "交易路の向こうから、病の噂が届いた。", "{place}で、原因の分からぬ熱病が出た。"],
  disaster: ["家畜が騒ぎ、空模様がおかしい。", "古老たちが、不吉な兆しを口にしている。", "{place}で、普段と違うことが続いている。"],
  tragedy_royal: ["宮廷の空気が、張りつめている。", "王家のまわりに、不穏なささやきが流れている。", "近侍たちが、妙に口数を減らしている。"],
  succession_crisis: ["継承をめぐり、宮廷で派閥が固まりつつある。", "世継ぎの周辺で、人の動きが慌ただしい。"],
  crisis: ["{place}の民の不満が、高まっているという。", "{place}で、役人への怨嗟の声が増えた。"],
});

/** 国の現状から、本文に足す背景の一文（なければ null） */
function backdropOf(ctx, st, cx, u) {
  const out = [];
  if (cx.war) out.push("戦のさなかで、手を割く余裕は乏しい。", "戦時の最中であり、軽々しくは動けない。");
  if (cx.poor) out.push("国庫に余裕はなく、できることは限られる。", "蔵は乏しく、費用のかかる手は取りにくい。");
  if (cx.rich) out.push("蔵には余裕があり、手を打つ金には困らない。");
  if (cx.stab < 0.4) out.push("国内はすでに不安定で、火種は他にも残っている。", "民心は落ち着かず、小さなことが大きくなりやすい。");
  if (cx.stab > 0.7) out.push("国内は落ち着いており、多少の波は呑み込めそうだ。");
  const f = st.politics?.factions ?? {}, ent = Object.entries(f).filter(([, v]) => v && typeof v.support === "number").sort((a, b) => b[1].support - a[1].support), J = { nobility: "貴族", military: "軍", clergy: "聖職者", merchants: "商人", commoners: "民衆", bureaucrats: "官僚", artisans: "職人", clans: "氏族" };
  if (ent.length >= 2) { if (ent[0][1].support > 0.7) out.push(`${J[ent[0][0]] ?? "有力な勢力"}の支持は厚い。それだけに、その意向は無視しにくい。`); const lo = ent[ent.length - 1]; if (lo[1].support < 0.28) out.push(`${J[lo[0]] ?? "ある勢力"}は、近ごろ政権に冷ややかである。`); }
  if (cx.rival) out.push(`${cx.rival.name}との関係も、いまは穏やかとは言えない。`);
  if (!out.length) return null;
  return out[Math.min(out.length - 1, Math.floor(u * out.length))];
}

/** 深刻度の文 */
function urgencyOf(sev, positive, u) {
  const L = positive
    ? [[0.7, ["ささやかな好機にとどまる。", "大きな話ではないが、無駄にはならない。"]], [1.1, ["悪くない機会だ。", "いまを逃せば、次はいつになるか分からない。"]], [9, ["またとない好機である。", "この機会は大きい。"]]]
    : [[0.62, ["まだ小さな動きにとどまっている。", "いまのところ、大事には見えない。"]], [0.95, ["放っておけば、広がるかもしれない。", "見過ごせば、やや厄介になりそうだ。"]], [1.25, ["看過できない状況になりつつある。", "このままでは済まないだろう。"]], [9, ["一刻を争う事態である。", "ことは急を要する。"]]];
  for (const [t, a] of L) if (sev < t) return a[Math.min(a.length - 1, Math.floor(u * a.length))];
  return "";
}

/** 効果文字列の数値項目を、良い側／悪い側で別々に拡大・縮小する。特殊項目（ldr:, rebel: など）はそのまま */
export function scaleFx(fx, posMul, negMul) {
  return String(fx).split(/\s+/).filter(Boolean).map((t) => {
    if (SPECIAL.test(t)) return t; const m = /^([a-zA-Z]+)([+-])(\d+(?:\.\d+)?)$/.exec(t); if (!m) return t;
    const good = (m[2] === "+") !== BAD.has(m[1]), v = +m[3] * (good ? posMul : negMul), r = r1(v); if (r < 0.1) return null; return `${m[1]}${m[2]}${r}`;
  }).filter(Boolean).join(" ");
}

/** 出来事 1 回ぶんの形。決定的（同じ世界・月・国・出来事なら同じ）。payload に入れて、選んだあとも同じ結果にする */
export function shapeEvent(ctx, st, ev, cx, baseFx) {
  const { civ } = ctx, mi = civ.monthIndex, n = ev.opts.length, positive = POSITIVE_ARCH.has(ev.arch);
  const u = (...k) => UR(civ, st.id, mi, ev.id, ...k);
  // 1) 深刻度
  let press = 0;
  if (STAB_ARCH.has(ev.arch)) press += (0.6 - st.stability) * 0.9;
  if (WAR_ARCH.has(ev.arch)) press += cx.rival ? clamp(-(st.relations?.[cx.rival.id] ?? 0) / 100, 0, 0.6) : 0;
  if (HARD_ARCH.has(ev.arch)) press += (cx.poor ? 0.25 : 0) + (cx.war ? 0.1 : 0);
  if (cx.war && !WAR_ARCH.has(ev.arch)) press += 0.08;
  const pre = st.evPre?.[ev.id]; if (pre) press += clamp((0.55 - st.stability) * 0.5, -0.25, 0.3) + (pre.eased ? -0.2 : 0); // 前兆のあいだの国の状態
  const sev = r1(clamp(0.24 + 0.9 * u("sev") + press, 0.3, 1.6) * 10) / 10 || 0.3;
  // 2) 選択肢ごとの効果
  const mil = sup(st, "military"), com = sup(st, "commoners"), richness = clamp((st.treasury ?? 0) / ((cx.S ?? 20) * 12));
  const lead = clamp(st.leader?.skill ?? st.leader?.ability ?? 0.5), fx = [];
  const bias = (i) => 0.78 + 0.44 * ((hashSeed(ev.id, "bias", i) % 1000) / 1000); // 出来事ごとの個性
  let gambleIdx = -1, gambleP = 0;
  for (let i = 0; i <= n; i++) {
    const b = baseFx(i);
    if (i === n) { // 何もしない: 小さな問題ならほぼ無傷。大きな問題では、たいへん痛い
      const sv = positive ? sev * 0.9 : sev, relief = sv < 0.75 ? ` tre+${r1((0.75 - sv) * 3)}` : ""; fx.push(`${scaleFx(b, sv, sv < 0.8 ? Math.pow(sv, 2.5) * 0.6 : sv * 1.15)}${relief}`.trim()); continue;
    }
    let pm = Math.pow(sev, 1.5) * bias(i), nm = 0.95 + 0.1 * u("c", i);
    if (i === 0) { pm *= 0.65 + 0.9 * clamp(mil * 0.6 + st.stability * 0.5); nm *= 1 + 0.5 * clamp(com - 0.4, 0, 0.6) + (cx.war ? 0.1 : 0); }
    else if (i === 1) { pm *= 0.65 + 0.85 * richness; nm *= 1 + 0.3 * (1 - richness); }
    else if (i === 2 && n >= 3) { gambleIdx = i; gambleP = clamp(0.3 + 0.4 * lead + 0.15 * (st.stability - 0.5) + 0.3 * (u("lk") - 0.5), 0.12, 0.85); fx.push(null); continue; }
    fx.push(scaleFx(b, pm, nm));
  }
  // 賭け: 当たれば大きく、外れれば痛い。結果は選んだ時に決まる（決定的）
  let gamble = null;
  if (gambleIdx >= 0) {
    const b = baseFx(gambleIdx), ok = u("g") < gambleP; gamble = { i: gambleIdx, p: r1(gambleP * 10) / 10, ok };
    fx[gambleIdx] = ok ? scaleFx(b, sev * 1.55 * bias(gambleIdx), 0.55) : scaleFx(b, 0.15, sev * 1.5 + 0.3);
  }
  // 3) 表示順（何もしないは最後）
  const order = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(u("o", i) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { sev, fx, gamble, order, urgency: urgencyOf(sev, positive, u("urg")), backdrop: backdropOf(ctx, st, cx, u("bd")) };
}
export const gambleHint = (g, i) => (g && g.i === i ? (g.p >= 0.62 ? "成否に幅あり（見込みは高い）" : g.p >= 0.42 ? "成否に幅あり（五分五分）" : "成否に幅あり（見込みは低い）") : "");
