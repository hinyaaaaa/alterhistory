import { REGIMES } from "../../core/wcde/regimes.js";
import { axisOf, ECONOMY, STRUCTURE, IDEOLOGY } from "../../core/wcde/polity30.js";
import { h } from "../v6/common.js";
export function axesRow(st) {
  const ax = axisOf(st, REGIMES[st.regime]), nm = (list, id) => list.find((x) => x.id === id)?.ja ?? id;
  return h("div", { class: "chips sm axes" }, h("span", {}, `経済 ${nm(ECONOMY, ax.economy)}`), h("span", {}, `構造 ${nm(STRUCTURE, ax.structure)}`), h("span", {}, `思想 ${nm(IDEOLOGY, ax.ideology)}`));
}
