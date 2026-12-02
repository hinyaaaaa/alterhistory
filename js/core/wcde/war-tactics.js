// v7.3.0: 戦術。宣戦（と戦争中）に、ユーザーが選ぶ「どう戦うか」。部隊ごとの指揮はしない。
//   ・戦術は技術で解禁される（現代ならサイバー攻撃・無人機）。ドクトリン（国の軍の流儀。長く続く系統）とは別に、戦争ごとに選ぶ。
//   ・同時に使える数は時代で増える（1〜3）。切り替えには 3 か月かかり、そのあいだは効きが半分。
//   ・効果は 3 つだけ: atk（攻めの戦力）・def（守りの戦力）・sup（敵の補給を削る）。戦闘の式（warfare.js の battleOdds）が使う。
export const TACTICS = Object.freeze({
  shock: { ja: "機動突破", need: "horse_riding", fx: { atk: 0.07 }, note: "騎乗の機動で前線を突く" },
  raid: { ja: "補給路の襲撃", need: "horse_riding", fx: { sup: 0.1 }, note: "敵の補給線を断つ" },
  siege: { ja: "攻城戦", need: "siege_engines", fx: { atk: 0.06 }, note: "城や都市を落とすための攻め" },
  depth: { ja: "縦深防御", need: "fortification", fx: { def: 0.1 }, note: "城壁と拠点を重ねて守る" },
  logistics: { ja: "兵站の優先", need: "military_logistics", fx: { atk: 0.03, def: 0.03, sup: 0.04 }, note: "補給を厚くして長く戦う" },
  gunfire: { ja: "火力の集中", need: "gunpowder", fx: { atk: 0.07, def: 0.03 }, note: "火器を一点に集める" },
  barrage: { ja: "砲兵の制圧", need: "artillery", fx: { atk: 0.09, def: 0.04 }, note: "砲で陣地を制圧する" },
  armor: { ja: "装甲突破", need: "tank", fx: { atk: 0.12 }, note: "戦車で穴をあけて奥へ" },
  naval_block: { ja: "海上封鎖", need: "ship_of_the_line", fx: { sup: 0.1 }, note: "海で敵の補給と交易を絞る" },
  air: { ja: "制空と空爆", need: "military_aviation", fx: { atk: 0.1, def: 0.05 }, note: "空から戦場を支配する" },
  missile: { ja: "精密打撃", need: "guided_missiles", fx: { atk: 0.1, sup: 0.05 }, note: "ミサイルで要所を叩く" },
  drone: { ja: "無人機の運用", need: "drone_warfare", fx: { atk: 0.08, def: 0.06 }, note: "偵察と攻撃に無人機を使う" },
  cyber: { ja: "サイバー攻撃", need: "cyber_warfare", fx: { sup: 0.14, def: 0.04 }, note: "敵の指揮・補給・通信を乱す" },
});
const has = (st, k) => st.techAdopted?.[k] != null;
/** 使える戦術（その国が必要な技術を採用しているもの） */
export const availableTactics = (st) => Object.entries(TACTICS).filter(([, t]) => !t.need || has(st, t.need)).map(([id]) => id);
/** 同時に使える数: 1 + 技術が進むほど（採用 40 以上で 2、90 以上で 3） */
export const tacticSlots = (st) => { const n = Object.keys(st.techAdopted ?? {}).length; return 1 + (n >= 40) + (n >= 90); };
/** 効き: 戦争 w の国 st の戦術から、key（atk / def / sup）の合計。切り替えから 3 か月は半分 */
const AUTO = new WeakMap();
/** アルゴリズム国家は、使える戦術のうち効きの合計が大きいものを、枠の数だけ自動で使う（担当国と条件を揃える） */
function autoTactics(st) {
  const n = Object.keys(st.techAdopted ?? {}).length, hit = AUTO.get(st); if (hit && hit.n === n) return hit.list;
  const list = availableTactics(st).sort((a, b) => Object.values(TACTICS[b].fx).reduce((x, y) => x + y, 0) - Object.values(TACTICS[a].fx).reduce((x, y) => x + y, 0)).slice(0, tacticSlots(st)); AUTO.set(st, { n, list }); return list;
}
export function tacticFx(w, st, key, mi) {
  const d = w.ops?.direction?.[st.id], ids = d?.tactics ?? (st.player ? [] : autoTactics(st)); if (!ids.length) return 0; let v = 0;
  for (const id of ids) { const t = TACTICS[id]; if (t && (!t.need || has(st, t.need))) v += t.fx[key] ?? 0; }
  return v * (d?.tacticsAt != null && mi - d.tacticsAt < 3 ? 0.5 : 1);
}
export function setTactics(ctx, st, w, ids) {
  if (!Array.isArray(ids)) return { ok: false, error: "戦術は配列で指定してください" }; const uniq = [...new Set(ids)];
  if (uniq.length > tacticSlots(st)) return { ok: false, error: `同時に使える戦術は ${tacticSlots(st)} つまでです` };
  for (const id of uniq) { const t = TACTICS[id]; if (!t) return { ok: false, error: `未知の戦術 ${id}` }; if (t.need && !has(st, t.need)) return { ok: false, error: `${t.ja}は、まだ使えません（技術が足りません）` }; }
  const d = ((w.ops.direction ??= {})[st.id] ??= {}); const same = JSON.stringify([...(d.tactics ?? [])].sort()) === JSON.stringify([...uniq].sort()); d.tactics = uniq; if (!same) d.tacticsAt = ctx.civ.monthIndex; return { ok: true, tactics: uniq, changed: !same };
}
