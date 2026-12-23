/* 任意の二人の間柄（5章）。親の記録だけから求める */
function ancestors(figures, id) {
  const depth = new Map([[id, 0]]), queue = [id];
  while (queue.length) {
    const x = queue.shift(), d = depth.get(x);
    if (d >= 8) continue;
    for (const p of figures[x]?.parents ?? []) if (!depth.has(p)) { depth.set(p, d + 1); queue.push(p); }
  }
  return depth;
}
export function relationOf(figures, a, b) {
  if (a === b) return "本人";
  const A = ancestors(figures, a), B = ancestors(figures, b);
  let best = null;
  for (const [id, x] of A) if (B.has(id) && (!best || x + B.get(id) < best[0] + best[1])) best = [x, B.get(id)];
  if (!best) return "血縁の記録なし";
  const [x, y] = best;
  const up = (n) => (n === 1 ? "親" : n === 2 ? "祖父母" : `${n}代前の先祖`);
  const down = (n) => (n === 1 ? "子" : n === 2 ? "孫" : `${n}代後の子孫`);
  if (x === 0) return up(y);
  if (y === 0) return down(x);
  if (x === 1 && y === 1) return "きょうだい";
  if (x === 1 && y === 2) return "おじ・おば";
  if (x === 2 && y === 1) return "甥・姪";
  if (x === 2 && y === 2) return "いとこ";
  return `遠縁（共通の先祖まで${x}代と${y}代）`;
}
