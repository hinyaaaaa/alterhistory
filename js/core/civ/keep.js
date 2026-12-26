// 上限で外れる記録の原本を残す（v7.22.0）。ゲームの計算は civ.keep を読まない。セーブと出力のためだけに持つ。
export function spill(civ, key, items) { if (!items.length) return; const T = ((civ.keep ??= {}).trimmed ??= {}); (T[key] ??= []).push(...items.map((x) => structuredClone(x))); }
