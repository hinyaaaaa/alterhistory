// v7 左パネルの入口表。モード（p=担当国／c=創造主）× 入口（S.hub）→ 中身を作る関数。
//   担当国: 状況／内政／軍隊／外交／技術（全画面）／統計／戦争履歴／年表
//   創造主: コマンド／統計／国家一覧／年表／戦争履歴／外交俯瞰
import { pStatus, pDomestic, pWarP, pDiploP, pWorldP, pChron, pWarsHist, pTechP } from "./panels-p.js";
import { pWorldC, pNationsC, pWarsC, pOverviewC, pIntervene } from "./panels-c.js";
export const PANEL = {
  p: { status: pStatus, domestic: pDomestic, military: pWarP, diplo: pDiploP, tech: pTechP, stats: pWorldP, wars: () => pWarsHist("07"), chron: pChron },
  c: { command: pIntervene, stats: pWorldC, nations: pNationsC, chron: pChron, wars: pWarsC, overview: pOverviewC },
};
