// v7.5.1: 戦争画面の「経過」。戦争の長さの見込み・季節・方面ごとの戦況・有名な会戦・時系列の経過。読むだけ（世界は変えない）。
import { h } from "../v6/common.js";
import { S } from "../v6/store.js";
import { H3, Mut, Row, Gauge } from "./ui.js";
import { courseView } from "../../core/wcde/war-course.js";
import { formatWorldDate } from "../../core/wcde/world.js";

const KIND_COL = { battle: "#d0605a", siege_fall: "#d0605a", siege: "#d8b45a", supply: "#9db4c0", winter: "#9db4c0", season: "#8fbf9a", turn: "#e0a040", lead: "#e0a040", stalemate: "#9db4c0", opening: "#b8a06a", widen: "#e0a040" };
const KIND_JA = { battle: "会戦", siege_fall: "攻略", siege: "攻囲", supply: "補給", winter: "冬営", season: "戦役", turn: "逆転", lead: "優勢", stalemate: "膠着", opening: "開戦", widen: "拡大" };
const when = (mi) => { try { return formatWorldDate(S.w, mi).split("日")[0]; } catch { return `${Math.floor(mi / 12)}年`; } };
/** 戦争の経過のひとまとまり。w: 戦争 */
export function courseSection(w) {
  const v = courseView(S.w.sim.ctx, w), root = h("div", { class: "v-course" });
  root.append(h("div", { class: "lb" }, "経過", h("small", {}, `${v.gritJa}・${v.years} 年${w.status === "active" ? `・いまは${v.season}` : ""}`)));
  if (v.theaters.length) root.append(H3("方面ごとの戦況"), ...v.theaters.map((t) => Row({ title: t.name, sub: `${t.a} 対 ${t.d}`, small: t.control > 0.15 ? `${t.a}が優勢` : t.control < -0.15 ? `${t.d}が優勢` : "拮抗", lead: Gauge(Math.abs(t.control), t.control >= 0 ? "#9db4c0" : "#d0605a", 6) })));
  if (v.famous.length) root.append(H3("名高い戦い"), ...v.famous.map((b) => Row({ title: b.name, sub: `${when(b.at)}・${b.winner}の勝利`, small: b.dead ? `死者 約${b.dead}` : "" })));
  root.append(H3("戦役の経過", "古いものから"));
  if (!v.timeline.length) root.append(Mut("まだ記録がありません。"));
  else root.append(h("div", { class: "v-tl v-scroll", style: "max-height:320px;overflow:auto" }, ...v.timeline.map((e) => Row({ color: KIND_COL[e.kind] ?? null, title: e.text, sub: when(e.at), tag: { t: KIND_JA[e.kind] ?? "" } }))));
  return root;
}
