import { ERA_ACTIONS } from "./nation-actions-era.js";
// v7.6.1: 法・制度（国家の規則）。st.laws = { カテゴリ: { id, since, prev } }（カテゴリごとに 1 つ）、st.inst = { 制度の名前: 設けた月 }。
//   ・法は「状態」として保存する。制定の時点で、寛容度・同化度・自治（st.policy）を実際に動かし（既存の人口の緊張・同化の計算がそれを読む）、
//     別の法に替えるときは、前の法が動かした分を戻してから新しい法を適用する。
//   ・法・制度・行政命令は、国の規則として stateFx（statefx.js）へ小さく合流する（税収・安定・技術・軍・外交・勢力の支持の目標）。
//     法そのものが数値を持つのではなく、「どの規則が敷かれているか」から読み取る。経済・産業の連鎖（労働→生産など）は、ROADMAP の将来計画のシステムが来たときに、
//     この読み取り口（lawFxOf）をその計算へ差し替える。
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), r4 = (x) => Math.round(x * 10000) / 10000;
const L = (ja, desc, pol, fx) => Object.freeze({ ja, desc, pol: pol ?? null, fx: fx ?? null });

export const LAW_CATS = Object.freeze({ religion: "宗教", funeral: "葬送", labor: "労働", wage: "賃金", education: "教育", suffrage: "選挙", constitution: "憲法", structure: "国家構造", nationality: "国籍", language: "言語", admin: "行政", economy: "経済", culture: "文化" });
export const LAWS = Object.freeze({
  religion: Object.freeze({
    state: L("国教の制定", "一つの宗教を国の教えと定める。異なる信仰への風当たりが強まり、同化が進む。", { tolerance: -0.35, assimilation: 0.15 }, { stab: 0.005, fac: { clergy: 0.04, commoners: -0.01 } }),
    tolerant: L("宗教的寛容", "複数の信仰を認める。少数派の不満は和らぐが、聖職者の力は落ちる。", { tolerance: 0.4, assimilation: -0.05 }, { fac: { clergy: -0.03, merchants: 0.02 } }),
    secular: L("政教分離", "国の統治と教会を切り離す。官僚と職人は歓迎し、聖職者は強く反発する。", { tolerance: 0.3 }, { tech: 0.01, fac: { clergy: -0.05, bureaucrats: 0.03, artisans: 0.02 } }),
    none: L("国教制度の廃止", "国の教えを定めない状態に戻す。", { tolerance: 0.15 }, { fac: { clergy: -0.03 } }),
  }),
  funeral: Object.freeze({ rites: L("葬送の法", "死者の扱いを定める。", null, { fac: { clergy: 0.01 } }) }),
  labor: Object.freeze({
    protect: L("労働者保護法", "労働の条件に国の規則を敷く。民衆と職人は支え、商人と貴族は渋る。", null, { stab: 0.01, tax: -0.01, fac: { commoners: 0.04, artisans: 0.03, merchants: -0.03, nobility: -0.02 } }),
    union: L("労働組合の承認", "職人・労働者の団体を公に認める。", null, { stab: 0.012, tax: -0.015, tech: 0.005, fac: { artisans: 0.05, commoners: 0.03, merchants: -0.04 } }),
  }),
  wage: Object.freeze({ minimum: L("最低賃金制度", "賃金の下限を定める。", null, { stab: 0.005, tax: -0.005, fac: { commoners: 0.03, merchants: -0.02 } }) }),
  education: Object.freeze({
    schools: L("国立学校制度", "国が学校を設け、読み書きを広げる。", null, { tech: 0.015, fac: { bureaucrats: 0.02, clergy: -0.01 } }),
    university: L("大学制度", "高等の学問の場を国が支える。", null, { tech: 0.025, tax: -0.005, fac: { artisans: 0.01, clergy: -0.01, bureaucrats: 0.02 } }),
    compulsory: L("義務教育", "子どもを学校へ通わせることを国民の務めとする。費用はかさむが、国の知が底上げされる。", null, { tech: 0.03, tax: -0.01, fac: { bureaucrats: 0.02, artisans: 0.02, clergy: -0.02 } }),
  }),
  suffrage: Object.freeze({
    census: L("制限選挙", "一定の財産や身分のある者に投票を認める。", null, { stab: 0.005, fac: { merchants: 0.03, nobility: -0.01, commoners: -0.01 } }),
    universal: L("普通選挙", "成年の国民すべてに投票を認める。", null, { stab: 0.01, fac: { commoners: 0.05, nobility: -0.04, merchants: 0.01 } }),
  }),
  constitution: Object.freeze({ written: L("憲法の制定", "国の根本の規則を文章にして定める。", null, { stab: 0.015, fac: { bureaucrats: 0.02, nobility: -0.02 } }) }),
  structure: Object.freeze({
    centralized: L("中央集権化", "地方の権限を国に集める。税は集めやすくなるが、貴族が反発する。", { autonomy: -0.25 }, { stab: -0.005, tax: 0.02, fac: { nobility: -0.04, bureaucrats: 0.04 } }),
    devolved: L("地方自治権の拡大", "地方に統治を委ねる範囲を広げる。", { autonomy: 0.3 }, { stab: 0.005, tax: -0.01, fac: { nobility: 0.03, bureaucrats: -0.02 } }),
    federal: L("連邦制", "国を構成する地域に、それぞれの政府を認める。", { autonomy: 0.2 }, { stab: 0.01, dipl: 0.02, fac: { nobility: 0.02, merchants: 0.02, bureaucrats: -0.01 } }),
  }),
  nationality: Object.freeze({
    civic: L("出生地主義の国籍", "国に生まれた者を国民とする。", { assimilation: 0.1 }, { fac: { merchants: 0.01, commoners: 0.01 } }),
    ethnic: L("血統主義の国籍", "祖先を同じくする者を国民とする。", { assimilation: 0.15, tolerance: -0.1 }, { fac: { nobility: 0.01 } }),
    plural: L("少数民族の権利", "少数の民族に、固有の権利を認める。", { tolerance: 0.15, assimilation: -0.1 }, { stab: 0.005 }),
  }),
  language: Object.freeze({
    official: L("公用語の制定", "役所と学校で使う言葉を一つに定める。", { assimilation: 0.2 }, { fac: { bureaucrats: 0.02 } }),
    plural: L("多言語の公認", "複数の言葉を公に認める。", { assimilation: -0.1, autonomy: 0.05 }, { stab: 0.005 }),
  }),
  admin: Object.freeze({
    bureaucracy: L("官僚制度", "試験と職務の規則で動く役所を整える。", null, { tax: 0.03, fac: { bureaucrats: 0.04, nobility: -0.02 } }),
    districts: L("行政区画の再編", "地方の区切りを引き直す。", null, { stab: 0.005, tax: 0.01, fac: { bureaucrats: 0.02 } }),
  }),
  economy: Object.freeze({
    property: L("財産権の確立", "私有の財産を法で守る。", null, { tax: 0.015, fac: { merchants: 0.03, commoners: -0.01 } }),
    regulation: L("商業規制", "市場に規則を敷く。", null, { stab: 0.008, tax: 0.005, fac: { merchants: -0.02, artisans: 0.01 } }),
    state_enterprise: L("国営事業", "国が工房や交易を直接営む。", null, { tax: 0.02, tech: -0.005, fac: { merchants: -0.03, bureaucrats: 0.02 } }),
  }),
  culture: Object.freeze({ protection: L("文化保護制度", "固有の文化を国が守る。", null, { stab: 0.005, fac: { clergy: 0.01, artisans: 0.02 } }) }),
});

/** 制度（国の仕組み）。行動・局面の結果として st.inst に入る */
const FAC_ID = { clans: "clans", military: "military", clergy: "clergy", commoners: "commoners", artisans: "artisans", merchants: "merchants", nobility: "nobility", bureaucrats: "bureaucrats" };
const eraInst = Object.fromEntries(ERA_ACTIONS.map(([id, ja, , , , fx, pro, con]) => [id, L(ja.replace(/(を|に).*$/, "の制度"), ja, null, { ...Object.fromEntries(fx.split(",").map((t) => { const [k, v] = t.split(":"); return [k, v / 1000]; })), fac: { [FAC_ID[pro]]: 0.03, [FAC_ID[con]]: -0.02 } })]));
export const INST = Object.freeze({
  ...eraInst,
  synod: L("教会会議", "教義を定める会議の仕組み。", null, { fac: { clergy: 0.02 } }),
  religious_office: L("宗務の官庁", "宗教を役所の仕事として扱う。", null, { stab: 0.003, fac: { bureaucrats: 0.02 } }),
  pilgrim_road: L("巡礼路", "巡礼者を迎える道と宿。", null, { tax: 0.01, fac: { merchants: 0.01 } }),
  festival: L("年中行事", "民が集う祭り。", null, { stab: 0.006 }),
  memorial_rite: L("供養の儀式", "死者を悼む国の儀式。", null, { stab: 0.004 }),
  burial_law: L("埋葬の定め", "", null, null), faith_ombud: L("信仰の苦情係", "信仰をめぐる訴えを聞く役所。", null, { stab: 0.004 }),
  assembly: L("国民議会", "身分や地域の代表が集まる議会。", null, { stab: 0.01, fac: { nobility: 0.01, merchants: 0.02 } }),
  census: L("国勢調査", "人口と土地の台帳。", null, { tax: 0.02 }), archive: L("国家公文書館", "記録を集めて保つ。", null, { tech: 0.01, fac: { bureaucrats: 0.01 } }),
  culture_house: L("国立文化機関", "芸術と学問の拠点。", null, { stab: 0.005, fac: { artisans: 0.02 } }),
  railway: L("鉄道網", "全国を結ぶ線路。", null, { tax: 0.03, tech: 0.01, mil: 0.02 }), bureaucracy_plan: L("整った官僚機構", "", null, { tax: 0.02, fac: { bureaucrats: 0.03 } }),
  schools: L("全国の教育機関", "", null, { tech: 0.02 }), irrigation: L("灌漑・治水網", "", null, { tax: 0.02, stab: 0.005 }), roads: L("街道網", "", null, { tax: 0.015, mil: 0.01 }),
  quarantine: L("検疫の仕組み", "疫病の流入を抑える。", null, { stab: 0.005 }), printing_house: L("印刷所", "", null, { tech: 0.015 }), calendar_office: L("暦の官庁", "", null, { stab: 0.003 }),
  granary: L("国の穀倉", "", null, { stab: 0.006 }), dikes: L("堤防", "", null, { stab: 0.004, tax: 0.005 }), bank_charter: L("銀行の特許", "", null, { tax: 0.012, fac: { merchants: 0.02 } }),
  // v7.10: 技術の解禁で増えた国家行動の制度
  canals: L("運河網", "水路で都市と穀倉を結ぶ。", null, { tax: 0.015, stab: 0.003, fac: { merchants: 0.02 } }), library: L("国立図書館", "書物を集めて公に開く。", null, { tech: 0.012, fac: { artisans: 0.02 } }),
  hospitals: L("公立の施療院", "病人を受け入れる施設。", null, { stab: 0.006, fac: { commoners: 0.02 } }), postal: L("駅伝・郵便", "公の通信と荷の網。", null, { tax: 0.012, mil: 0.005, fac: { merchants: 0.01, bureaucrats: 0.02 } }),
  standard_measures: L("統一された度量衡", "ますと秤を国で揃える。", null, { tax: 0.012, fac: { merchants: 0.02 } }), standing_army: L("常備軍", "平時にも維持される職業軍。", null, { mil: 0.03, tax: -0.01, stab: 0.003, fac: { military: 0.03 } }),
  conscription_system: L("徴兵制", "国民から広く兵を集める。", null, { mil: 0.04, stab: -0.004, fac: { military: 0.02, commoners: -0.03 } }), naval_yard: L("海軍工廠", "艦を造り整える造船所。", null, { mil: 0.02, tax: 0.005, fac: { merchants: 0.01 } }),
  civil_exam: L("官吏登用試験", "試験で役人を選ぶ。", null, { tax: 0.015, stab: 0.004, fac: { bureaucrats: 0.04, nobility: -0.03 } }), patent_office: L("特許局", "発明を保護する役所。", null, { tech: 0.015, fac: { artisans: 0.02 } }),
  central_bank: L("中央銀行", "通貨と信用を預かる。", null, { tax: 0.02, stab: 0.004, fac: { merchants: 0.02 } }), public_health: L("公衆衛生局", "衛生を担う役所。", null, { stab: 0.006, tax: 0.005, fac: { bureaucrats: 0.01 } }),
  divine_right: L("王権神授の宣言", "支配の正統を神に求める。", null, { stab: 0.006, fac: { clergy: 0.03, commoners: -0.01 } }), legal_code: L("成文の法典", "法を一冊にまとめる。", null, { stab: 0.008, tax: 0.005, fac: { bureaucrats: 0.02 } }),
  social_insurance: L("社会保険", "病・老い・失業への備え。", null, { stab: 0.012, tax: -0.012, fac: { commoners: 0.04, merchants: -0.03 } }), broadcaster: L("国営放送", "声を全土へ届ける。", null, { stab: 0.004, tech: 0.005, fac: { bureaucrats: 0.01 } }),
  waterworks: L("上水道網", "清い水を都市へ引く。", null, { stab: 0.005, tax: 0.005 }), harbors: L("整備された港湾", "大型船を迎える港。", null, { tax: 0.02, fac: { merchants: 0.02 } }),
  power_grid: L("電力網", "発電と送電の網。", null, { tax: 0.03, tech: 0.01, mil: 0.01 }), sewers: L("下水道網", "汚水を都市の外へ流す。", null, { stab: 0.006 }),
  telecom_net: L("通信網", "電線で結ぶ情報の網。", null, { tax: 0.01, tech: 0.008, fac: { bureaucrats: 0.01 } }), border_forts: L("国境要塞線", "国境に連なる砦。", null, { mil: 0.02, stab: 0.004, tax: -0.005, fac: { military: 0.02 } }),
  guild_hall: L("ギルドの会所", "", null, { fac: { artisans: 0.02 } }), mint_reform: L("貨幣制度の改革", "", null, { tax: 0.01, fac: { merchants: 0.01 } }), courts: L("法廷の整備", "", null, { stab: 0.006, fac: { bureaucrats: 0.01 } }),
});

/** 行政命令（期間限定）の間だけ効く規則 */
export const ORDER_FX = Object.freeze({
  "order.education": { tech: 0.02, tax: -0.005 }, "order.agriculture": { tax: 0.015, stab: 0.003 }, "order.efficiency": { tax: 0.012, fac: { bureaucrats: 0.02 } },
  "order.culture": { stab: 0.008, fac: { artisans: 0.02, clergy: 0.01 } }, "order.disaster": { stab: 0.01, tax: -0.005 },
  "order.industry": { tax: 0.02, stab: -0.004 }, "order.public_works": { tax: 0.01, stab: 0.004 }, "order.trade_fair": { tax: 0.02, fac: { merchants: 0.02 } },
  "order.literacy": { tech: 0.025, tax: -0.005 }, "order.martial_law": { stab: 0.02, mil: 0.02, fac: { commoners: -0.03 } }, "order.health": { stab: 0.006, tax: 0.005 },
});

export const lawOf = (st, cat) => st.laws?.[cat]?.id ?? null;
export const instOf = (st, id) => st.inst?.[id] != null;
const POLS = ["tolerance", "assimilation", "autonomy"];
function movePol(st, rule, sign) { if (!rule?.pol || !st.policy) return; for (const k of POLS) if (rule.pol[k] && st.policy[k] != null) st.policy[k] = r4(clamp(st.policy[k] + sign * rule.pol[k])); }
/** 法を制定する。すでに同じ法なら false。同じカテゴリの前の法が動かした分を戻してから、新しい法の分を動かす */
export function setLaw(st, cat, id, mi) {
  const rule = LAWS[cat]?.[id]; if (!rule) return false; const cur = st.laws?.[cat]; if (cur?.id === id) return false;
  if (cur) movePol(st, LAWS[cat]?.[cur.id], -1);
  (st.laws ??= {})[cat] = { id, since: mi, prev: cur?.id ?? null }; movePol(st, rule, +1); return true;
}

/** 国に敷かれた規則（法・制度・行政命令）の合算。stateFx から呼ぶ。{ stab, tax, tech, mil, dipl, fac } */
export function lawFxOf(st) {
  const out = { stab: 0, tax: 0, tech: 0, mil: 0, dipl: 0, fac: {} }; let any = false;
  const add = (fx) => { if (!fx) return; any = true; out.stab += fx.stab ?? 0; out.tax += fx.tax ?? 0; out.tech += fx.tech ?? 0; out.mil += fx.mil ?? 0; out.dipl += fx.dipl ?? 0; if (fx.fac) for (const k in fx.fac) out.fac[k] = (out.fac[k] ?? 0) + fx.fac[k]; };
  add(st.constitution?.fx); // 憲法の中身
  if (st.laws) for (const cat in st.laws) add(LAWS[cat]?.[st.laws[cat].id]?.fx);
  if (st.inst) for (const id in st.inst) { const k = st.instScale?.[id] ?? 1, f = INST[id]?.fx; add(f && k !== 1 ? Object.fromEntries(Object.entries(f).map(([a, v]) => [a, a === "fac" ? v : v * k])) : f); } // 徹底の度合い
  if (st.act) for (const a of st.act) if (a.kind === "order") add(ORDER_FX[a.key]);
  return any ? out : null;
}
