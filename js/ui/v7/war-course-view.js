// v7.5.1: 戦争画面の「経過」。戦争の長さの見込み・季節・方面ごとの戦況・有名な会戦・時系列の経過。読むだけ（世界は変えない）。
import { h } from "../v6/common.js";
import { S } from "../v6/store.js";
import { H3, Row, Gauge } from "./ui.js";
import { courseView } from "../../core/wcde/war-course.js";
import "../../core/wcde/world.js";

/** 戦争の経過のひとまとまり。w: 戦争 */
export function courseSection(w) {
  const v = courseView(S.w.sim.ctx, w), root = h("div", { class: "v-course" });
  root.append(h("div", { class: "lb" }, "経過", h("small", {}, `${v.gritJa}${w.status === "active" ? `・${v.years} 年目・いまは${v.season}` : ""}`)));
  if (v.theaters.length) root.append(H3("方面ごとの戦況"), ...v.theaters.map((t) => Row({ title: t.name, sub: `${t.a} 対 ${t.d}`, small: t.control > 0.15 ? `${t.a}が優勢` : t.control < -0.15 ? `${t.d}が優勢` : "拮抗", lead: Gauge(Math.abs(t.control), t.control >= 0 ? "var(--ac)" : "var(--dn)", 6) })));
  // v7.12: 時系列は、下の「経緯」（外交・戦闘・占領・講和。押すと地図がその場所へ移る）に一本化した。ここでは戦況の見立てだけを出す
  return root;
}
