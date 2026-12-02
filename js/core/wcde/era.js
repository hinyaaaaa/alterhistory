// v7.3.0: 国の「時代」0〜5（events.js から分離。継承の候補などからも使う）。採用した技術のうち、3 つ以上そろっている最も進んだ時代（stage）で決める。
import { NODE } from "../civ/techtree.js";
const ERA_STAGE = [2, 4, 6, 8, 10];
export function eraOf(st) {
  const cnt = new Array(13).fill(0); for (const k in st.techAdopted ?? {}) { const t = NODE[k]; if (t && !t.hidden && t.lane !== "mil") cnt[t.stage]++; }
  let top = 0; for (let s = 12; s >= 0; s--) if (cnt[s] >= 3) { top = s; break; }
  let era = 0; while (era < 5 && top >= ERA_STAGE[era]) era++; return era;
}
