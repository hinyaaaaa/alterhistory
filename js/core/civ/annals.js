// 国の年次記録（v7.22.0）。毎年 1 回、国ごとの数値を [年, 人口, 国庫, 安定, 兵力] で残す。消さない。
export function stepAnnals(ctx) {
  const { civ } = ctx, y = civ.date.year, A = (civ.annals ??= {});
  for (const s of Object.values(civ.states)) if (s.alive) (A[s.id] ??= []).push([y, Math.round(s.pop ?? 0), Math.round(s.treasury ?? 0), Math.round((s.stability ?? 0) * 100), Math.round(s.army ?? 0)]);
}
