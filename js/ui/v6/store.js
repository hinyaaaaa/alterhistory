// v6 UI の状態（画面の一時状態だけ。世界の正本は w にあり、ここには置かない）
import { dispatch, AUTHORITY as A } from "../../core/wcde/contract.js";
import { notify, notifyBlocked, notifyOutcome } from "./notify.js";
export const S = {
  w: null,
  hub: null,
  sel: null,
  tab: "info",
  map: null,
  timer: null,
  notice: "",
  q: "",
  fileWarn: [],
  layerOpen: null,
  war: null,
  entity: { culture: null, language: null, religion: null },
  tech: null,
  doc: null,
  fin: false,
  hooks: {},
};
/** 操作の名前（通常通知の文面）。操作の結果は、成功も失敗も、短く具体的に通知する */
const LABEL = {
  "state.act": "国家の行動",
  "state.reorganize": "編制の変更",
  "state.adoptDoctrine": "ドクトリンの取得",
  "diplomacy.peace": "講和の申し入れ",
  "war.direct": "戦争の方針の指示",
  "war.mobilize": "動員と戦略の決定",
  "settlement.rename": "集落の改名",
  "creator.intervene": "介入",
  "creator.catastrophe": "災厄",
  "creator.editState": "国家の編集",
  "creator.rename": "名前の編集",
  "creator.religion.set": "宗教の教義の編集",
  "creator.cancelIntervention": "介入の取り消し",
  "control.take": "国家の担当",
  "control.release": "担当の解除",
  "calendar.edit": "暦の表示名の変更",
  "creator.techGrant": "技術の付与",
  "alliance.create": "同盟の結成",
  "alliance.expel": "同盟からの除名",
  "alliance.invite": "同盟への招待",
  "alliance.leave": "同盟からの脱退",
  "alliance.rename": "同盟の改名",
  "alliance.respondCall": "参戦要請への返答",
  "alliance.setObligation": "同盟の義務の変更",
  "alliance.suggestName": "同盟名の提案",
  "alliance.transferLead": "盟主の交代",
  "capital.move": "遷都",
  "clock.run": "時間の進行",
  "clock.setSpeed": "速さの変更",
  "conference.bid": "講和の要求",
  "conference.convene": "講和会議の招集",
  "conference.finish": "講和会議の決着",
  "conference.retract": "要求の取り下げ",
  "creator.declareWar": "創造主による宣戦",
  "creator.dismissLeader": "為政者の罷免",
  "creator.forceEvent": "出来事の発生",
  "creator.found": "国の創設",
  "creator.killFigure": "人物の死亡",
  "creator.makePeace": "創造主による講和",
  "creator.setFlag": "状態の設定",
  "creator.setRelation": "関係値の変更",
  "creator.setScar": "歴史の傷の設定",
  "creator.techEdit": "技術の編集",
  "creator.techEditReset": "技術編集の取り消し",
  "decision.resolve": "決断",
  "diplomacy.dependency": "従属関係の変更",
  "diplomacy.pactCreate": "条約の結成",
  "diplomacy.pactJoin": "条約への加盟",
  "diplomacy.pactLeave": "条約からの離脱",
  "diplomacy.propose": "条約の提案",
  "doctrine.switch": "ドクトリンの切り替え",
  "doctrine.switchCost": "ドクトリン切り替えの費用の確認",
  "founding.delegate": "世界に任せる",
  "founding.found": "建国",
  "founding.options": "建国の候補",
  "founding.refresh": "候補の引き直し",
  "news.ack": "ニュースの確認",
  "ops.covert": "工作",
  "ops.nuclear": "核の使用",
  "ops.nukeTargets": "核の標的の確認",
  "ops.run": "作戦の実行",
  "pace.set": "歩調の設定",
  "peace.accept": "講和の受諾",
  "peace.predict": "講和の見込み",
  "peace.propose": "講和の提案",
  "peace.reject": "講和の拒否",
  "post.appoint": "任命",
  "post.dismiss": "解任",
  "state.setOffices": "役職の設定",
  "state.setOrbat": "軍の編成",
  "state.setOrg": "官制の変更",
  "surrender.accept": "降伏の受諾",
  "surrender.counter": "降伏への逆提案",
  "surrender.resist": "降伏の拒否",
  "tech.preview": "技術の確認",
  "time.advance": "時間の進行",
  "uprising.plan": "反乱の計画",
  "uprising.start": "反乱の開始",
  "view.past": "過去の表示",
  "war.callToArms": "参戦の要請",
  "war.declare": "宣戦",
  "war.predict": "戦況の予測",
  "war.setPlan": "作戦計画の設定",
  "war.setStance": "方針の設定",
  "war.setTactics": "戦術の設定",
  "war.view": "戦争の表示",
};
/** 一覧にない命令は、前半（action / law など）から分野の名前を作る。「この操作」だけにはしない */
const AREA = { action: "国家行動", act: "国家行動", law: "法の施行", policy: "政策の変更", war: "戦争の操作", diplomacy: "外交の操作", state: "国の操作", creator: "創造主の操作", ops: "作戦", tech: "技術の操作", post: "役職の操作", founding: "建国", peace: "講和", decision: "決断", doctrine: "ドクトリンの操作", surrender: "降伏の操作", uprising: "反乱の操作", pact: "条約の操作", treaty: "条約の操作", army: "軍の操作", orbat: "軍の編成" };
const labelOf = (type) => LABEL[type] ?? AREA[String(type ?? "").split(".")[0]] ?? "操作";
const tell = (c, r, quiet) => {
  const n = labelOf(c.type); // 内部の命令名は出さない
  if (r.ok) return;
  // 断られた・受け入れられなかった等は「失敗」ではなく結果として知らせる（赤にしない）
  if (/受け入れられなかった|断られ|応じなかった|拒否された/.test(r.error ?? "")) notifyOutcome(n, r.error);
  else notifyBlocked(n, r.error ?? "理由は分かりません");
};
export const run = (c) => {
  const r = dispatch(S.w, { authority: A.ADMIN, ...c });
  S.notice = r.ok ? "" : (r.error ?? "失敗");
  if (!r.ok && !["clock.run", "clock.setSpeed", "news.ack"].includes(c.type)) tell(c, r);
  else if (r.ok && LABEL[c.type]) tell(c, r);
  return r;
};
/** 担当国家の行動（権限は担当）。失敗は理由を表示する */
export const act = (c) => {
  const r = dispatch(S.w, { authority: A.PLAYER, ...c });
  S.notice = r.ok ? "" : (r.error ?? "失敗");
  tell(c, r);
  S.hooks.render?.();
  return r;
};
export const creator = (c) => {
  const r = dispatch(S.w, { authority: A.CREATOR, ...c });
  S.notice = r.ok ? "" : (r.error ?? "失敗");
  tell(c, r);
  S.hooks.render?.();
  return r;
};
export const stateName = (id) => S.w.civ.states[id]?.name ?? id;
export const aliveStates = () => Object.values(S.w.civ.states).filter((s) => s.alive);
export const controlled = () => S.w.civ.wcde.control.stateId;
