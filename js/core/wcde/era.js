// v7.3.0: 国の「時代」0〜5（events.js から分離。継承の候補などからも使う）。採用した技術のうち、3 つ以上そろっている最も進んだ時代（stage）で決める。
import { NODE } from "../civ/techtree.js";
import { sigOf } from "../civ/tech.js";
const eraCache = new WeakMap();
const ERA_STAGE = [2, 4, 6, 8, 10];
const ERA_KEY = [null, ["writing"], null, ["steam_engine"], ["electricity"]]; // 時代の要となる技術
export function eraOf(st) { const o = st.techAdopted; if (!o) return eraNow(st); const sg = sigOf(o), c = eraCache.get(o); if (c && c.sg === sg) return c.era; const era = eraNow(st); eraCache.set(o, { sg, era }); return era; } // v7.9.1 軽量化: 採用技術が変わらない限り使い回す
function eraNow(st) {
  const cnt = new Array(13).fill(0); for (const k in st.techAdopted ?? {}) { const t = NODE[k]; if (t && !t.hidden && t.lane !== "mil") cnt[t.stage]++; }
  let top = 0; for (let s = 12; s >= 0; s--) if (cnt[s] >= 3) { top = s; break; }
  let era = 0; while (era < 5 && top >= ERA_STAGE[era] && (ERA_KEY[era] ?? []).every((k) => st.techAdopted?.[k])) era++; return era;
}
