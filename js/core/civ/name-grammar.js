/* 名前の文法（3章）。言語ごとに保存し、分かれた言語は親の文法の一軸だけが変わる */
const AXES = {
  mark: ["place", "father", "house", "clan", "generation"], // 家の示し方
  order: ["given-first", "mark-first"],                      // 語順
  join: ["・", "＝", "　"],                                  // つなぎ方
  disamb: ["ordinal", "place"],                              // 同名の区別
};
const hash = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };

export function grammarOf(civ, languageId) {
  const store = (civ.nameGrammar ??= {});
  if (store[languageId]) return store[languageId];
  const parent = civ.languages?.[languageId]?.parent;
  let g;
  if (parent && parent !== languageId) {
    g = { ...grammarOf(civ, parent) };
    const axis = Object.keys(AXES)[hash(languageId) % 4], options = AXES[axis].filter((v) => v !== g[axis]);
    g[axis] = options[hash(`${languageId}:${axis}`) % options.length];
  } else g = Object.fromEntries(Object.entries(AXES).map(([k, v]) => [k, v[hash(`${languageId}:${k}`) % v.length]]));
  return (store[languageId] = g);
}

/* 名前は部品で持ち、表示はここに集める */
export function displayName(parts, g) {
  const { given, mark, ordinal } = parts, tail = ordinal ?? "";
  if (!mark) return given + tail;
  return (g.order === "mark-first" ? `${mark}${g.join}${given}` : `${given}${g.join}${mark}`) + tail;
}

export function markFor(g, { place, father, house, generation }) {
  if (g.mark === "father" && father) return `${father}の子`;
  if (g.mark === "house" && house) return house;
  if (g.mark === "clan" && place) return `${place}氏`;
  if (g.mark === "generation" && generation) return `第${generation}代`;
  return place ?? null;
}
