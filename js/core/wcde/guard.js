// v7.20: 政体の防衛。防衛費を払った期間か、戒厳令の間は、政体が勝手に変わらない
export const isGuarded = (st, mi) => (st.regimeGuardUntil ?? 0) > mi || (st.act ?? []).some((a) => a.key === "order.martial_law");
export const guardCost = (st) => Math.max(5000, Math.round((st.treasury ?? 0) * 0.5));
