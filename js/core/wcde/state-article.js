// v7.12: 国の記事。Wikipedia の国の項目のように、概要・歴史・政治・軍事と外交・社会の節で、その国の実際のデータから文章を組み立てる。
//   固定の文型に数を埋めるのではなく、規模・順位・時代・状況に応じて、言い方そのものを変える（決定的。同じ国・同じ年なら同じ文）。
//   入力 d は画面側が集めた事実だけの素朴なオブジェクト。この関数は世界を読まない。
import { hashSeed } from "../civ/civ-state.js";

const pick = (arr, key) => arr[hashSeed("sa", key) % arr.length];
const jn = (xs, sep = "・") => xs.filter(Boolean).join(sep);
const n0 = (x) => Math.round(x).toLocaleString("ja-JP");
const man = (p) => (p >= 100000 ? `${n0(p / 10000)}万人` : p >= 10000 ? `${(p / 10000).toFixed(1)}万人` : `${n0(p)}人`);
const rankWord = (r, n) => (r === 1 ? "世界最大" : `${n}か国中${r}位`);
const strip = (s) => String(s ?? "").replace(/[。.]$/, "");

export function stateArticleOf(d) {
  const k = (t) => `${d.id}|${t}|${Math.floor(d.nowYear / 25)}`, S = [];
  const size = d.pop < 30000 ? "ごく小さな" : d.pop < 300000 ? "小さな" : d.pop < 3000000 ? "中規模の" : d.pop < 20000000 ? "大きな" : "巨大な";
  // ---- 概要
  const lead = [];
  lead.push(`${d.name}は、${d.capName ? `${d.capName}を都とする` : ""}${size}${d.polityJa ?? "国"}。`);
  if (d.formedYear != null) lead.push(pick([`${d.formedYear}年に成立し、${d.nowYear - d.formedYear}年の歴史を持つ。`, `成立は${d.formedYear}年にさかのぼる。`, `${d.formedYear}年に国としての形を整えた。`], k("form")));
  lead.push(`人口は約${man(d.pop)}${d.area ? `、面積は${n0(d.area)}km²` : ""}${d.density != null ? `（人口密度は1km²あたり${d.density.toFixed(1)}人）` : ""}。`);
  if (d.langTop || d.relTop?.[0]) lead.push(jn([d.langTop ? `最も話されているのは${d.langTop}` : null, d.relTop?.[0] ? `${d.relTop[0].name}の信者が最も多い（${Math.round(d.relTop[0].share * 100)}%）` : null], "。") + "。");
  if (d.curLeader) lead.push(`現在の元首は${d.curLeader.name}${d.curLeader.from != null ? `（${d.curLeader.from}年から在位）` : ""}。`);
  S.push({ title: "概要", paras: [lead.join("")] });

  // ---- 歴史（重要な出来事を年代順に、接続の言葉を変えながら）
  const ev = (d.events ?? []).slice().sort((a, b) => b.im - a.im).slice(0, 10).sort((a, b) => a.year - b.year), hist = [];
  if (ev.length) {
    let line = [], prevYear = null;
    ev.forEach((e, i) => {
      const gap = prevYear != null ? e.year - prevYear : 0, t = strip(e.title);
      line.push(i === 0 ? `${e.year}年、${t}。` : gap <= 5 ? `${e.year}年には、${t}。` : gap <= 40 ? `${pick(["やがて", "その後"], k(`l${i}`))}${e.year}年、${t}。` : gap <= 120 ? `${gap}年後の${e.year}年、${t}。` : `${pick(["長い歳月を経た", "数世代ののち", "それから幾世代も過ぎた"], k(`g${i}`))}${e.year}年、${t}。`);
      prevYear = e.year;
      if (line.length >= 3) { hist.push(line.join("")); line = []; }
    });
    if (line.length) hist.push(line.join(""));
  } else hist.push("記録に残る大きな出来事は、まだない。");
  S.push({ title: "歴史", paras: hist });

  // ---- 政治
  const pol = [];
  pol.push(`政体は${d.polityJa ?? "不明"}${d.regimeJa ? `（${d.regimeJa}）` : ""}。`);
  if (d.leaders?.length > 1) { const long = d.leaders.slice().sort((a, b) => (b.to ?? d.nowYear) - b.from - ((a.to ?? d.nowYear) - a.from))[0]; pol.push(`これまでに${d.leaders.length}人が元首を務め、最も長く在位したのは${long.name}（約${(long.to ?? d.nowYear) - long.from}年）。`); }
  const st = d.stability ?? 0.5;
  pol.push(st >= 0.75 ? pick(["国内は安定しており、大きな不満は表に出ていない。", "政情は落ち着いている。"], k("st")) : st >= 0.5 ? pick(["政情はおおむね安定しているが、不満の火種もある。", "目立った混乱はないが、安定とも言いきれない。"], k("st")) : st >= 0.3 ? pick(["政情は不安定で、いつ政変が起きてもおかしくない。", "民の不満がたまり、統治は綱渡りの状態にある。"], k("st")) : "国は崩れかけており、反乱や政変の危険が極めて高い。");
  if (d.laws?.length) pol.push(`施行されている主な法・制度は、${jn(d.laws.slice(0, 5), "、")}${d.laws.length > 5 ? `など${d.laws.length}件` : ""}。`);
  S.push({ title: "政治", paras: [pol.join("")] });

  // ---- 軍事と外交
  const mil = [];
  if (d.powerRank) mil.push(`軍事力は${rankWord(d.powerRank, d.nStates)}。${d.army ? `兵力は約${man(d.army)}。` : ""}`);
  if (d.activeWars?.length) mil.push(`いまは${jn(d.activeWars.map((w) => `${w.foe}（${w.since}年から）`), "、")}と交戦中である。`);
  else if (d.warCount) mil.push(`これまでに${d.warCount}度の戦争を経験した${d.wonCount != null ? `（勝利${d.wonCount}、敗北${d.lostCount ?? 0}）` : ""}。いまは戦争状態にない。`);
  else mil.push("これまで大きな戦争は経験していない。");
  if (d.overlord) mil.push(`${d.overlord}に従属している。`);
  if (d.vassals?.length) mil.push(`${jn(d.vassals, "・")}を従えている。`);
  if (d.blocs?.length || d.allies?.length) mil.push(`${jn([...(d.blocs ?? []).map((b) => `「${b}」`), ...(d.allies ?? [])], "・")}と同盟関係にある。`);
  else mil.push(pick(["どの国とも同盟を結んでいない。", "同盟には加わっていない。"], k("noally")));
  if (d.nb?.length) mil.push(`${jn(d.nb.slice(0, 6), "・")}${d.nb.length > 6 ? `ほか${d.nb.length - 6}か国` : ""}と国境を接する。`);
  S.push({ title: "軍事と外交", paras: [mil.join("")] });

  // ---- 社会・経済
  const soc = [];
  if (d.relTop?.length > 1) soc.push(`宗教は${jn(d.relTop.slice(0, 3).map((r) => `${r.name}（${Math.round(r.share * 100)}%）`), "、")}が主な信仰である。`);
  if (d.cultTop?.length) soc.push(`文化は${jn(d.cultTop.slice(0, 3).map((r) => `${r.name}（${Math.round(r.share * 100)}%）`), "、")}の人々が多い。`);
  if (d.biggest) soc.push(`最大の都市は${d.biggest.name}（人口約${man(d.biggest.pop)}）${d.cityCount > 1 ? `で、ほかに${d.cityCount - 1}つの集落がある` : ""}。`);
  if (d.techN != null) soc.push(`採用している技術は${d.techN}件。${d.treasury != null ? `国庫は${n0(d.treasury)}。` : ""}`);
  if (soc.length) S.push({ title: "社会と経済", paras: [soc.join("")] });
  return S;
}
