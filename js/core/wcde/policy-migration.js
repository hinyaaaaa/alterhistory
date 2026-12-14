// v7.6.1: 国策の廃止。数値のバフを選ぶ「国策」は、国家行動（法・制度・決断・行政命令・計画）に置き換えた。
//   旧来のセーブ（st.focus を持つ国）は、取り入れていた国策のうち、国の規則・制度として意味の通るものを、法・制度に移す。
//   移せないもの（軍・外交・文化の純粋なバフ。例: 徴兵制・婚姻外交・英雄叙事詩）は、国家行動に対応が無いので取り下げる。取り下げた一覧は st.legacy に残し、年表に 1 行で記す。
import { setLaw, LAWS, INST } from "./laws.js";

/** 国策 id → 法 [カテゴリ, id] または制度 { inst: 名前 } */
export const POLICY_TO_ACTION = Object.freeze({
  state_religion: ["religion", "state"], tolerance: ["religion", "tolerant"], secular: ["religion", "secular"],
  centralize: ["structure", "centralized"], autonomy: ["structure", "devolved"], provincial_governors: ["structure", "centralized"],
  public_ed: ["education", "schools"], scholarship: ["education", "schools"], scripture_ed: ["education", "schools"], craft_schools: ["education", "schools"],
  admin_reform: ["admin", "bureaucracy"], exam: ["admin", "bureaucracy"], language: ["language", "official"],
  free_market: ["economy", "property"], mercantile: ["economy", "property"], planned: ["economy", "state_enterprise"], monopoly: ["economy", "state_enterprise"],
  arts: { inst: "culture_house" }, festivals: { inst: "festival" }, national_myth: { inst: "festival" }, libraries: { inst: "archive" }, chronicles: { inst: "archive" },
  printing: { inst: "printing_house" }, granary: { inst: "granary" }, relief: { inst: "granary" }, river_works: { inst: "irrigation" }, public_works: { inst: "roads" },
  legal_code: { inst: "courts" }, census_taking: { inst: "census" }, land_survey: { inst: "census" }, calendar_reform: { inst: "calendar_office" },
  guild_charter: { inst: "guild_hall" }, currency: { inst: "mint_reform" }, medicine: { inst: "quarantine" }, temple_building: { inst: "memorial_rite" }, pilgrimage: { inst: "pilgrim_road" },
});

/** 国策を持つ国を、法・制度へ移す。移した数と取り下げた数を返す（持たなければ null） */
export function migrateFocus(st, mi) {
  if (!st.focus) return null;
  const adopted = []; for (const slots of Object.values(st.focus)) for (const s of slots ?? []) if (s?.id) adopted.push(s.id);
  let moved = 0, dropped = 0; const droppedIds = [];
  for (const id of adopted) {
    const to = POLICY_TO_ACTION[id];
    if (Array.isArray(to) && LAWS[to[0]]?.[to[1]]) { if (!st.laws?.[to[0]]) { setLaw(st, to[0], to[1], mi); moved++; } else dropped++; }
    else if (to?.inst && INST[to.inst]) { (st.inst ??= {})[to.inst] ??= mi; moved++; }
    else { dropped++; droppedIds.push(id); }
  }
  delete st.focus; delete st.slotSeen; if (droppedIds.length) (st.legacy ??= {}).policies_retired = mi;
  return { moved, dropped, droppedIds };
}
