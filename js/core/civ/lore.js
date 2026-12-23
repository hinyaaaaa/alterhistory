/* 9〜12・15章: 建造物・遺物・書物と作品・学派・伝説・航路・天変。年に一度、実際の状態を条件にして記録する */
import { makeEvent } from "./events.js";
import { word } from "./titles.js";
import { layer } from "./phrase.js";

const h = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };
const pick = (a, s) => a[h(s) % a.length];

export function stepLore(ctx, st) {
  const civ = ctx.civ, mi = civ.monthIndex, year = Math.floor(mi / 12);
  if (!st.names2 || (mi % 12 + 12) % 12) return;
  const L = (civ.lore ??= {}), mine = Object.values(L).filter((x) => x.stateId === st.id), has = (t) => mine.filter((x) => x.type === t);
  const ruler = st.leader?.name, cur = st.reigns?.at(-1), years = cur ? (mi - cur.from) / 12 : 0;
  const add = (type, name, data, why) => {
    const id = `lore_${st.id}_${type}_${mi}`, x = (L[id] = { id, type, name, stateId: st.id, bornAt: mi, owners: [], ...data });
    makeEvent(civ, ctx.ids, { kind: `lore_${type}`, title: `${st.name}で${name}が${type === "relic" ? "伝えられ始める" : "生まれる"}`, participants: [{ entityId: st.id, role: "state" } ], facts: { loreId: id }, why });
    return x;
  };
  const key = `${st.id}:${year}`;
  if (cur && years >= 8 && has("building").length < 3 && !has("building").some((b) => b.reign === cur.seq))
    add("building", `${word(key)}の${pick(["大門", "神殿", "堤", "塔", "王墓", "大橋", "水路", "鐘楼", "学堂", "穀倉", "回廊", "灯台", "記念柱", "庭園", "城壁", "浴場"], key)}`, { reign: cur.seq, patron: ruler, buildYears: 2 + (h(key) % 20), record: `発願者は${ruler}` }, "治世が8年以上続いた");
  if (cur && !has("relic").length) add("relic", `${word(key)}の${pick(["剣", "冠", "印章", "像", "旗", "杖", "鏡", "首飾り", "杯", "太鼓", "書板", "指輪", "兜", "鈴"], key)}`, { owners: [{ state: st.id, holder: ruler, from: mi, how: "伝来" }], record: "国の最初の宝" }, "君主が立った");
  for (const r of has("relic")) {
    const war = Object.values(civ.wars ?? {}).find((w) => w.endedAt > mi - 12 && w.outcome === "aggressor_victory" && w.defender === r.owners.at(-1)?.state);
    if (war && !r.lost) r.owners.push({ state: war.aggressor, holder: civ.states[war.aggressor]?.leader?.name, from: mi, how: "戦利" });
    else if (!r.lost && h(`${r.id}:${year}`) % 300 === 0) r.lost = mi;
    else if (r.lost && h(`${r.id}:f:${year}`) % 120 === 0) { r.lost = null; r.disputed = true; r.owners.push({ state: st.id, holder: ruler, from: mi, how: "再発見（真贋に異論）" }); }
  }
  for (const w of Object.values(civ.wars ?? {})) if (w.endedAt != null && mi - w.endedAt >= 360 && mi - w.endedAt < 372 && w.aggressor === st.id && has("work").length < 6)
    add("work", `『${word(`${w.id}:t`, 3)}の${pick(["叙事詩", "歌", "劇", "壁画"], w.id)}』`, { about: w.id, author: word(`${w.id}:a`, 3), record: "戦いから三十年後の作", legend: `${layer(0, Object.keys(L).length)}` }, "戦争から30年がたった");
  if (!has("school").length && years >= 15 && h(key) % 4 === 0) add("school", `${word(key)}学派`, { founder: word(`${key}:f`, 3), record: "師から弟子へ伝わる" }, "長い治世のもとで学ぶ者が集まった");
  const pact = Object.values(civ.treaties ?? {}).find((t) => t.active && t.type === "trade" && t.a === st.id);
  if (pact && !has("route").length) add("route", `${word(key)}の道`, { to: pact.b, goods: pick(["塩", "布", "香料", "金属", "穀物"], key), record: "交易の約束から開けた道" }, "交易条約がある");
  const founded = st.reigns?.[0]?.from;
  if (founded != null && mi - founded >= 1200 && !has("legend").length) add("legend", `${st.reigns[0].name}の伝説`, { about: st.reigns[0].figureId ?? null, record: "言い伝え", legend: `${year}年ごろから、天から下った者と語られる` }, "建国から100年がたった");
  if (h(`${key}:sky`) % 90 === 0) add("omen", `${year}年の${pick(["彗星", "日食"], `${key}:o`)}`, { record: `当時の人は${ruler ?? "君主"}の世の兆しと解した` }, "天と地の異変");
}
