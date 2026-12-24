// v7.20: 滅亡のあと（後継国）、大災厄の回避行動、災厄の予約
import { h, Btn } from "./ui.js";
import { S, run, creator } from "../v6/store.js";
import { openDialog, closeDialog } from "./frame.js";
import { openWizard } from "../v6/wizard.js";
import { guardCost, isGuarded } from "../../core/wcde/guard.js";

// どれを選んでも国は滅びる。違うのは後継国に残るもの [名前, 説明, 国庫, 安定, 正統性]
export const ESCAPES = [
  ["地下に都市を掘る", "倉と工房を地下へ移す", 4000, 0, 0], ["高地へ遷都する", "人と役所を山へ移す", 1000, 0.1, 0],
  ["船団で海へ出る", "財を積んで沖へ逃れる", 6000, -0.05, 0], ["記録を封印する", "法と歴史を石室に残す", 0, 0, 0.2],
  ["王家を疎開させる", "血筋を遠くへ逃がす", 0, 0, 0.25], ["種と家畜を守る", "食の元を蔵に残す", 2000, 0.1, 0],
  ["隣国へ救いを求める", "民を他国に預ける", 1500, 0.05, 0.05], ["神に祈りを捧げる", "国を挙げて祈る", 0, 0.15, 0.05],
  ["軍で物資を確保する", "力で蓄えを集める", 5000, -0.1, -0.05], ["最後まで国に留まる", "運命を受け入れる", 0, 0.05, 0.15],
];
const veil = (title, ...body) => openDialog({ title, build: () => h("div", { class: "v-choices" }, ...body) });

export function chooseEscape(go) {
  veil("大災厄が迫っています（どれを選んでも国は滅びます）", ...ESCAPES.map(([ja, desc], i) => h("button", { type: "button", class: "v-choice", onclick: () => { (S.w.civ.wcde.legacy = { i }); closeDialog(); go(); } }, h("b", {}, ja), h("small", {}, desc))));
}

let watched = null;
/** 描画のたびに呼ぶ: 予約の実行と、担当国の滅亡（大災厄・併合など）の確認 */
export function watchFall() {
  const civ = S.w?.civ; if (!civ?.wcde) return;
  const due = civ.wcde.scheduled;
  if (due && civ.monthIndex >= due.at) { delete civ.wcde.scheduled; creator(due.cmd); }
  const id = civ.wcde.control?.stateId;
  if (id && civ.states[id]?.alive) { watched = { w: S.w, id }; return; }
  if (!watched || watched.w !== S.w || civ.states[watched.id]?.alive) return;
  const old = civ.states[watched.id]; watched = null;
  veil(`${old?.name ?? "担当国"}は滅びました`, h("p", {}, "後継の国を建てますか。"),
    Btn("後継国を建てる", () => { closeDialog(); openWizard({ mode: "creator", onDone: (r) => {
      run({ type: "control.take", stateId: r.stateId });
      const st = S.w.civ.states[r.stateId], L = civ.wcde.legacy && ESCAPES[civ.wcde.legacy.i];
      if (st && L) { st.treasury += L[2]; st.stability = Math.max(0, Math.min(1, st.stability + L[3])); if (st.legitimacy != null) st.legitimacy = Math.max(0, Math.min(1, st.legitimacy + L[4])); delete civ.wcde.legacy; }
      S.sel = r.stateId; S.hooks.render(); } }); }),
    Btn("建てない", () => closeDialog()));
}

export function guardButton(st) {
  const mi = S.w.civ.monthIndex, cost = guardCost(st);
  if (isGuarded(st, mi)) return h("p", {}, "政体は守られています（この間、政体は変わりません）。");
  return Btn(`政体を20年守る（費用 ${cost.toLocaleString("ja-JP")}）`, () => { if (st.treasury < cost) return; st.treasury -= cost; st.regimeGuardUntil = mi + 240; S.hooks.render(); });
}
