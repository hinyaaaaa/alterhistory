// v7.5.1: 戦争画面の「経過」。戦争の長さの見込み・季節・方面ごとの戦況・有名な会戦・時系列の経過。読むだけ（世界は変えない）。
import { h } from "../v6/common.js";
import { S } from "../v6/store.js";
import { H3, Mut, Row, Gauge } from "./ui.js";
import { courseView } from "../../core/wcde/war-course.js";
import { formatWorldDate } from "../../core/wcde/world.js";

const KIND_COL = { battle: "var(--dn)", siege_fall: "var(--dn)", siege: "var(--br)", supply: "var(--ac)", winter: "var(--ac)", season: "var(--ok)", turn: "var(--wa)", lead: "var(--wa)", stalemate: "var(--ac)", opening: "var(--br)", widen: "var(--wa)" };
const KIND_JA = { battle: "会戦", siege_fall: "攻略", siege: "攻囲", supply: "補給", winter: "冬営", season: "戦役", turn: "逆転", lead: "優勢", stalemate: "膠着", opening: "開戦", widen: "拡大" };
const when = (mi) => { try { return formatWorldDate(S.w, mi).split("日")[0]; } catch { return `${Math.floor(mi / 12)}年`; } };
/** 戦争の経過のひとまとまり。w: 戦争 */
export function courseSection(w) {
  const v = courseView(S.w.sim.ctx, w), root = h("div", { class: "v-course" });
  root.append(h("div", { class: "lb" }, "経過", h("small", {}, `${v.gritJa}${w.status === "active" ? `・${v.years} 年目・いまは${v.season}` : ""}`)));
  if (v.theaters.length) root.append(H3("方面ごとの戦況"), ...v.theaters.map((t) => Row({ title: t.name, sub: `${t.a} 対 ${t.d}`, small: t.control > 0.15 ? `${t.a}が優勢` : t.control < -0.15 ? `${t.d}が優勢` : "拮抗", lead: Gauge(Math.abs(t.control), t.control >= 0 ? "var(--ac)" : "var(--dn)", 6) })));
  // v7.12: 時系列は、下の「経緯」（外交・戦闘・占領・講和。押すと地図がその場所へ移る）に一本化した。ここでは戦況の見立てだけを出す
  return root;
}
