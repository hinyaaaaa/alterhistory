// v6 M0/M5: 命令の定義。どの権限で・どの段階で・何を変えられるか（権限の表）。すべて dispatch（contract.js）を通る。
import { runOp } from "./covert.js";
import { creatorDeclareWar, creatorMakePeace, creatorSetRelation, creatorKillFigure, creatorSetFlag } from "./creator-direct.js";
import { setPace } from "./pace.js";
import { AUTHORITY as A, defineCommand, safeAdvance } from "./contract.js";
import { foundAsPlayer, foundAsCreator, delegateToWorld, refreshCandidates, foundingOptions } from "./founding.js";
import { setOrg, planUprising, startUprising, setOffices } from "./uprising.js";
import { takeControl, releaseControl, creatorEditState, creatorRename, creatorReligionSet } from "./control.js";
import { reorganize, adoptDoctrine, setOrbat } from "./domains/military.js";
import { applyDisplayEdit } from "./calendar.js";
import { clockRun, ackNews, setSpeed, skipNews, timeOf } from "./clock.js";
import { createCatastrophe, planCatastrophe } from "./catastrophe.js";
import { createIntervention, cancelIntervention, planIntervention } from "./intervention.js";
import { negotiatePeace, negotiateTreaty } from "./negotiation.js";
import { createPact, leavePact, joinPact, pactAccepts, pactsOf, PACT_PURPOSES } from "./pacts.js";
import { atWarWith, endTreaty, declareWar } from "../civ/diplomacy.js";
import { directWar } from "./warfare.js";
import { resolveDecision } from "./decisions.js";
import { pursueRegime } from "./transition.js";
import { creatorForceEvent, creatorDismissLeader, creatorSetScar } from "./events.js";
import { canonRegime } from "./regimes.js";
import { changeName, changeRegime, changeFlag, changeLeader, setFinance } from "./identity.js";
import { renameSettlement } from "../civ/settlements.js";
import { setTactics } from "./war-tactics.js";
import { ensureCorps, renameCorps, renameUnit, splitCorps, mergeCorps, transferUnits, convertUnit, appoint, dismiss, setOrder, commitWar, setComposition, appointChief, dismissChief } from "./corps.js";
import { tickField, orderWing, orderAll, reinforce, setAuto } from "./battlefield.js";
import { covertOp, nuclearStrike, nukeTargets } from "./special-ops.js";
import { switchLine, switchCost } from "./domains/military.js";
import { createCorps } from "./corps.js";
import { pendingOf } from "./decision-state.js";
import { planTechEdit, techEdit, techEditReset, techGrant } from "./techedit.js";
import { registerWarCommands } from "./war-commands.js";
import { registerTechCommands } from "./tech-commands.js";
import { registerCrisisCommands } from "./crisis-commands.js";
import { registerPostCommands, stepMilitaryPosts } from "./posts.js";
import { startAction, cancelAction, forceAction } from "./nation-actions.js";
import { creatorStartSituation, creatorSetLaw } from "./situations.js";

const ALL = ["prehistory", "founding", "running"];
let registered = false;
export function registerCommands() {
  if (registered) return; registered = true;
  // 建国（段階: founding）
  defineCommand("founding.found", { authorities: [A.PLAYER], phases: ["founding"], apply: (w, c) => foundAsPlayer(w, c) });
  defineCommand("founding.delegate", { authorities: [A.ADMIN], phases: ["founding"], apply: (w) => delegateToWorld(w) });
  defineCommand("founding.options", { authorities: [A.ADMIN], mutates: false, phases: ["founding", "running"], apply: (w, c) => foundingOptions(w, { regime: c.regime ?? null, capital: c.capital ?? null, techs: c.techs ?? [] }) }); // v6.4.0: 建国の各段階の選択肢（何も変えない）
  defineCommand("creator.found", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => foundAsCreator(w, c) }); // v6.4.0: 創造主が新しい国家を作る（担当しない。建国と同じ流れ）
  defineCommand("founding.refresh", { authorities: [A.ADMIN], phases: ["founding"], apply: (w) => ({ ok: true, candidates: refreshCandidates(w) }) });
  // v6.4.0: 担当国内の反乱・革命、役職の組み替え
  defineCommand("uprising.plan", { authorities: [A.PLAYER], control: true, mutates: false, apply: (w, c) => planUprising(w, c) });
  defineCommand("uprising.start", { authorities: [A.PLAYER], control: true, apply: (w, c) => startUprising(w, c) });
  defineCommand("state.setOrg", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => setOrg(w, c) }); // v7.5.0: 組織図
  defineCommand("state.setOffices", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => setOffices(w, c) });
  // 担当（段階: running）。表示する国家は UI の状態で、ここでは扱わない
  defineCommand("control.take", { authorities: [A.ADMIN], apply: (w, c) => takeControl(w, c.stateId) });
  defineCommand("control.release", { authorities: [A.ADMIN], apply: (w) => releaseControl(w) });
  // 時間（チェックポイントは safeAdvance が持つので、命令の取り消し点は取らない）
  defineCommand("time.advance", { authorities: [A.ADMIN], checkpoint: false, validate: (w, c) => (timeOf(w.civ).hold ? { ok: false, error: "重大ニュースの確認待ちです（OK を押すまで時間は進みません）" } : (Number.isInteger(c.months) && c.months >= 1 && c.months <= 120000 ? null : { ok: false, error: "months は 1〜120000 の整数" })), apply: (w, c) => { const r = safeAdvance(w, c.months); skipNews(w.civ); return r.ok ? { ok: true, ...r } : { ok: false, error: `${r.error}（${r.haltedAt.year}年${r.haltedAt.month}月で停止）`, ...r }; } });
  // 再生（UI の時間制御）。重大ニュースの月で止まり、OK まで進まない。速度は停止前の値へ自動で戻る
  defineCommand("clock.run", { authorities: [A.ADMIN], checkpoint: false, validate: (w, c) => (Number.isInteger(c.months) && c.months >= 1 && c.months <= 240 ? null : { ok: false, error: "months は 1〜240 の整数" }), apply: (w, c) => { const r = clockRun(w, c.months); return r.ok ? r : { ...r, ok: false }; } });
  defineCommand("clock.setSpeed", { authorities: [A.ADMIN], mutates: false, phases: ALL, apply: (w, c) => setSpeed(w, c) });
  defineCommand("news.ack", { authorities: [A.ADMIN], mutates: false, phases: ALL, apply: (w, c) => ackNews(w, c) });
  // 過去の閲覧（世界を変えない）
  defineCommand("view.past", { authorities: [A.ADMIN], mutates: false, phases: ALL, validate: (w, c) => (c.month == null || (Number.isInteger(c.month) && c.month <= w.civ.monthIndex) ? null : { ok: false, error: "month は現在以前の整数、または null（現在へ戻る）" }), apply: (w, c) => { w.viewPast = c.month ?? null; return { ok: true }; } });
  // 担当国家の命令（player_order）。AI と同じ行動レジストリ・同じ検証
  defineCommand("state.act", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const r = w.sim.command({ type: "stateAction", stateId: c.stateId, action: c.action, target: c.target ?? null, opt: c.opt ?? null }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  // 講和は一般条約の行動ではなく、戦争ごとの専用の手続き（担当国だけが申し入れられる。受諾されたときだけ戦争が終わる）
  defineCommand("diplomacy.peace", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId], war = w.civ.wars[c.warId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const r = negotiatePeace(w.sim.ctx, st, war, { terms: c.terms }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  // v6.16.0: 条約の提案（候補の一覧を経由しない専用の入口）。相手は国を問わない。従属・同君連合では reverse で「従う側として申し出る」
  defineCommand("diplomacy.propose", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId], to = w.civ.states[c.target]; if (!st?.alive || !st.player) return { ok: false, error: "その国家は担当国ではありません" }; if (!to?.alive || to.id === st.id) return { ok: false, error: "相手の国が見つかりません" }; const r = negotiateTreaty(w.sim.ctx, st, to, String(c.treaty), { reverse: !!c.reverse, provenance: "player" }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  // 従属の解消（宗主が解く）／独立（従う側が破棄して宣戦）
  defineCommand("diplomacy.dependency", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const { civ } = w, ctx = w.sim.ctx, st = civ.states[c.stateId]; if (!st?.alive || !st.player) return { ok: false, error: "その国家は担当国ではありません" };
    const d = c.target ? civ.states[c.target] : st, dep = d?.dependency; if (!dep || !civ.treaties[dep.treaty]?.active) return { ok: false, error: "従属関係がありません" };
    if (c.mode === "release") { if (dep.overlord !== st.id) return { ok: false, error: "宗主だけが解消できます" }; endTreaty(ctx, civ.treaties[dep.treaty], "解消された", st.id); return { ok: true, result: {} }; }
    if (c.mode === "independence") { if (d.id !== st.id) return { ok: false, error: "従う側だけが独立を求められます" }; const o = civ.states[dep.overlord]; endTreaty(ctx, civ.treaties[dep.treaty], "従う側が破棄した", st.id); if (o?.alive && !atWarWith(civ, st, o)) declareWar(ctx, st, o, { reason: "independence", provenance: "player" }); return { ok: true, result: {} }; }
    return { ok: false, error: "不明な操作です" }; } });
  // 盟約（3 か国以上）。結成は、誘った国が受けたものだけで成立（3 か国未満なら成立しない）
  defineCommand("diplomacy.pactCreate", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const { civ } = w, ctx = w.sim.ctx, st = civ.states[c.stateId]; if (!st?.alive || !st.player) return { ok: false, error: "その国家は担当国ではありません" }; if (!PACT_PURPOSES[c.purpose]) return { ok: false, error: "盟約の目的が不明です" };
    const target = c.purpose === "counter" ? c.target : null; if (c.purpose === "counter" && !civ.states[target]?.alive) return { ok: false, error: "対抗する国を選んでください" };
    const asked = [...new Set(c.members ?? [])].filter((i) => i !== st.id && civ.states[i]?.alive && i !== target), res = asked.map((i) => ({ id: i, ...pactAccepts(ctx, civ.states[i], st, c.purpose, target) })), ok = res.filter((r) => r.ok).map((r) => r.id);
    if (ok.length < 2) return { ok: false, error: `3 か国以上が必要です（応じた国 ${ok.length}。断られた理由: ${res.filter((r) => !r.ok).map((r) => `${civ.states[r.id].name}は${r.why}`).slice(0, 3).join("、") || "—"}）` };
    const p = createPact(ctx, { purpose: c.purpose, leaderId: st.id, memberIds: ok, target, name: c.name || null }); return p ? { ok: true, result: { pactId: p.id } } : { ok: false, error: "結成できませんでした" }; } });
  defineCommand("diplomacy.pactJoin", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const { civ } = w, ctx = w.sim.ctx, st = civ.states[c.stateId], p = pactsOf(civ).items[c.pactId]; if (!st?.alive || !st.player || !p?.active) return { ok: false, error: "盟約が見つかりません" }; if (p.members.includes(st.id)) return { ok: false, error: "すでに加盟しています" }; const L = civ.states[p.leaderId], r = pactAccepts(ctx, st, L, p.purpose, p.target); if (!r.ok) return { ok: false, error: `盟主に受け入れられなかった（${r.why}）` }; return joinPact(ctx, p, st) ? { ok: true, result: {} } : { ok: false, error: "加盟できませんでした" }; } });
  defineCommand("diplomacy.pactLeave", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const { civ } = w, ctx = w.sim.ctx, st = civ.states[c.stateId], p = pactsOf(civ).items[c.pactId]; if (!st?.alive || !st.player || !p?.active || !p.members.includes(st.id)) return { ok: false, error: "盟約が見つかりません" }; leavePact(ctx, p, st); return { ok: true, result: {} }; } });
  // v6.12.0: 決断（条約の申し出・宣戦・継承・反乱・会戦）。担当国だけが答えられる。時間は、すべての決断に答えるまで止まったまま
  // v6.18.0: 戦場（リアルタイムの会戦）。決断（kind=battle）の戦場を日ごとに進め、翼へ命令する。取り消し点は取らない
  const fieldOf = (w, c) => { const d = pendingOf(w.civ).find((x) => x.id === c.decisionId && x.kind === "battle"); return d ? d.payload.field : null; };
  const fcmd = (name, fn) => defineCommand(name, { authorities: [A.PLAYER], control: true, checkpoint: false, apply: (w, c) => { const f = fieldOf(w, c); if (!f) return { ok: false, error: "その戦いは、すでに終わっています" }; return fn(f, c); } });
  fcmd("battle.tick", (f, c) => { tickField(f, Math.max(1, Math.min(3, Number(c.days) || 1))); return { ok: true, done: f.done }; });
  fcmd("battle.order", (f, c) => (c.lane === "all" ? orderAll(f, c.order) : orderWing(f, Number(c.lane), c.order)));
  fcmd("battle.reinforce", (f, c) => reinforce(f, Number(c.lane)));
  fcmd("battle.auto", (f, c) => setAuto(f, c.on));
  // v6.18.0: 系統の切り替え・軍団の新設・核作戦・隠密作戦
  defineCommand("doctrine.switch", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const r = switchLine(w.sim.ctx, st, c.line, { provenance: "player" }); return r.ok ? r : { ok: false, error: r.reason }; } });
  defineCommand("doctrine.switchCost", { authorities: [A.PLAYER, A.ADMIN], mutates: false, phases: ALL, apply: (w, c) => ({ ok: true, cost: switchCost(w.civ.states[c.stateId] ?? {}) }) });
  defineCommand("ops.covert", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive || !st.player) return { ok: false, error: "その国家は担当国ではありません" }; return covertOp(w.sim.ctx, st, { kind: c.kind, target: c.target }); } });
  defineCommand("ops.nuclear", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive || !st.player) return { ok: false, error: "その国家は担当国ではありません" }; return nuclearStrike(w.sim.ctx, st, { target: c.target, group: c.group ?? null, scale: c.scale ?? "tactical" }); } });
  defineCommand("ops.nukeTargets", { authorities: [A.PLAYER], control: true, mutates: false, apply: (w, c) => ({ ok: true, list: nukeTargets(w.sim.ctx, w.civ.states[c.stateId], c.target, c.scale ?? "tactical") }) });
  defineCommand("pace.set", { authorities: [A.PLAYER, A.ADMIN], control: false, checkpoint: false, validate: (w, c) => (typeof c.mode === "string" && ["calm", "standard", "all"].includes(c.mode) ? null : { ok: false, error: "mode は calm / standard / all" }), apply: (w, c) => (setPace(w.civ, c.mode) ? { ok: true, effects: [], mode: c.mode } : { ok: false, error: "不明なモード" }) });
  defineCommand("decision.resolve", { authorities: [A.PLAYER], control: true, checkpoint: true, validate: (w, c) => (typeof c.decisionId === "string" && typeof c.option === "string" ? null : { ok: false, error: "decisionId と option が必要です" }), apply: (w, c) => resolveDecision(w, { id: c.decisionId, option: c.option, extra: c.extra ?? null, auto: !!c.auto }) });
  // v6.12.0: 軍団（名前・兵力・指揮官を持つ部隊）の編成・人事・作戦命令。担当国家だけ。検証は corps.js（失敗したら何も変えない）
  const cs = (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return null; ensureCorps(w.sim.ctx, st); return st; };
  const corpsCmd = (type, fn) => defineCommand(type, { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = cs(w, c); if (!st) return { ok: false, error: "その国家は存在しません" }; const r = fn(w.sim.ctx, st, c); if (r?.ok === false) return { ok: false, error: r.error ?? r.reason }; w.sim.ctx._byState = null; stepMilitaryPosts(w.sim.ctx, st); return { ok: true, result: r }; } });
  corpsCmd("corps.refresh", () => ({ ok: true })); // 担当国の軍団を、まだ作っていなければ作る（画面が最初に開いたとき）
  corpsCmd("corps.rename", (ctx, st, c) => renameCorps(st, c, ctx));
  corpsCmd("corps.renameUnit", (ctx, st, c) => renameUnit(st, c));
  corpsCmd("corps.create", (ctx, st, c) => createCorps(ctx, st, c));
corpsCmd("corps.split", (ctx, st, c) => splitCorps(ctx, st, c));
  corpsCmd("corps.merge", (ctx, st, c) => mergeCorps(st, c));
  corpsCmd("corps.transfer", (ctx, st, c) => transferUnits(st, c));
  corpsCmd("corps.convert", (ctx, st, c) => convertUnit(ctx, st, c));
  corpsCmd("corps.appoint", (ctx, st, c) => appoint(ctx, st, c));
  corpsCmd("corps.dismiss", (ctx, st, c) => dismiss(st, c));
  corpsCmd("corps.setComposition", (ctx, st, c) => setComposition(ctx, st, c)); // v6.13.0: 部隊の兵種ごとの人数（自動／手動）
corpsCmd("corps.appointChief", (ctx, st, c) => appointChief(ctx, st, c));
corpsCmd("corps.dismissChief", (ctx, st, c) => dismissChief(st, c));
corpsCmd("corps.order", (ctx, st, c) => setOrder(ctx, st, c));
  corpsCmd("corps.commit", (ctx, st, c) => commitWar(ctx, st, c));
  // v6.12.0: 国策（分野ごとの枠に入れる）。担当国家だけ
  // 戦争の高位の方針（posture 攻勢/均衡/守勢・投入割合・重点の戦域）。作戦の立案と実行は AI と同じ経路（プレイヤーは個々の作戦を直接動かさない）
  defineCommand("war.direct", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId], war = w.civ.wars[c.warId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!war) return { ok: false, error: "その戦争はありません" }; const r = directWar(w.sim.ctx, st, war, { posture: c.posture ?? null, commit: c.commit ?? null, focus: c.focus }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  // 動員と戦略を一度に決める入口（画面はこれだけ呼べばよい）。corpsIds＝出す部隊、posture/commit/focus＝戦略、orders＝自分で指揮する部隊（省略可）。
  //   orders に入れない動員部隊は「お任せ（auto）」のまま＝AI が、目標・戦略・ドクトリン・補給を見て自動で戦う
  // v7.3.0: 戦術（技術で解禁された戦略を、戦争ごとに選ぶ。部隊ごとの指揮はしない）
  defineCommand("war.setTactics", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId], war = w.civ.wars[c.warId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!war) return { ok: false, error: "その戦争はありません" }; const r = setTactics(w.sim.ctx, st, war, c.tactics ?? []); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  defineCommand("war.mobilize", { authorities: [A.PLAYER], control: true, apply: (w, c) => {
    const st = w.civ.states[c.stateId], war = w.civ.wars[c.warId], ctx = w.sim.ctx; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; if (!war) return { ok: false, error: "その戦争はありません" };
    let r = commitWar(ctx, st, { corpsIds: c.corpsIds ?? [], warId: c.warId }); if (!r.ok) return { ok: false, error: r.error ?? r.reason };
    const manual = new Set((c.orders ?? []).map((o) => o.corpsId));
    for (const cp of st.corps?.list ?? []) if (cp.warId === c.warId && !manual.has(cp.id) && cp.order?.kind !== "auto") cp.order = { kind: "auto", since: w.civ.monthIndex };
    for (const o of c.orders ?? []) { r = setOrder(ctx, st, { corpsId: o.corpsId, kind: o.kind, targetGroupId: o.targetGroupId ?? null, warId: c.warId }); if (!r.ok) return { ok: false, error: r.error ?? r.reason }; }
    if (c.posture != null || c.commit != null || c.focus !== undefined) { r = directWar(ctx, st, war, { posture: c.posture ?? null, commit: c.commit ?? null, focus: c.focus }); if (!r.ok) return { ok: false, error: r.error }; }
    return { ok: true, result: { corps: (c.corpsIds ?? []).length, manual: manual.size, auto: (c.corpsIds ?? []).length - manual.size } };
  } });
  defineCommand("state.reorganize", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; return reorganize(w.sim.ctx, st, c.shares); } });
  defineCommand("state.setOrbat", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const r = setOrbat(w.sim.ctx, st, c); return r.ok ? { ok: true, result: r } : { ok: false, error: r.reason }; } }); // v6.13.0: 兵種ごとの人数（自動／手動）
  defineCommand("state.adoptDoctrine", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const r = adoptDoctrine(w.sim.ctx, st, c.doctrineId ?? c.id, { provenance: "player", stance: c.stance ?? null }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.reason }; } });
  // v6.17.0: 国名・政体・国旗・指導者・財政値（代償つき。identity.js）
  const idCmd = (name, fn) => defineCommand(name, { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; if (!st?.alive) return { ok: false, error: "その国家は存在しません" }; const r = fn(w.sim.ctx, st, c); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  // 集落の改名（自国の集落だけ。創造者は誰のでも）。履歴は nameHistory に残る
  defineCommand("settlement.rename", { authorities: [A.PLAYER, A.CREATOR], control: true, apply: (w, c) => {
    const s = w.civ.settlements[c.settlementId]; if (!s) return { ok: false, error: "その集落は存在しません" };
    if (c.authority !== A.CREATOR && w.civ.groups[s.groupId]?.stateId !== c.stateId) return { ok: false, error: "自国の集落ではありません" };
    const r = renameSettlement(w.sim.ctx, s.id, c.name, "rename"); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error };
  } });
  // v7.2.0: 担当国の政体変更は、一瞬では変わらず局面を始める（危機で方法を選ぶ）。創造主は直接変える
  idCmd("state.rename", (ctx, st, c) => changeName(ctx, st, c.name)); idCmd("state.setRegime", (ctx, st, c) => (c.authority === A.CREATOR ? changeRegime(ctx, st, c.regime, { creator: true }) : pursueRegime(ctx, st, canonRegime(c.regime)))); idCmd("state.setFlag", (ctx, st, c) => changeFlag(ctx, st, c.flag));
  // v7.6.1: 国家行動（法・決断・交渉・行政命令・国家計画）。着手・中止・強行。創造主の直接命令: 局面を始める・法を定める
  idCmd("action.start", (ctx, st, c) => { const r = startAction(ctx, st, String(c.key), { target: c.target ?? null, payload: c.payload ?? null, via: c.authority === A.CREATOR ? "creator" : "player" }); return r.ok ? { ok: true, id: r.act.id, months: r.months } : r; });
  idCmd("action.cancel", (ctx, st, c) => cancelAction(ctx, st, String(c.actId)));
  idCmd("action.force", (ctx, st, c) => forceAction(ctx, st, String(c.actId)));
  defineCommand("creator.startSituation", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorStartSituation(w.sim.ctx, c) });
  defineCommand("creator.setLaw", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorSetLaw(w.sim.ctx, c) });
  idCmd("state.changeLeader", (ctx, st, c) => (c.authority !== A.CREATOR && c.mode === "depose" ? { ok: false, error: "担当国は、指導者を直接は解任できない。世論・議会・軍への働きかけで、選挙や政変へ導く" } : changeLeader(ctx, st, { mode: c.mode, cand: c.cand }))); idCmd("state.setFinance", (ctx, st, c) => setFinance(ctx, st, { key: c.key, value: c.value })); /* v7.5.0: 解任の直接命令は創造主だけ */
  // 創造主の直接編集（担当の有無に依らない）
  defineCommand("creator.editState", { authorities: [A.CREATOR], apply: (w, c) => creatorEditState(w, c) });
  defineCommand("creator.forceEvent", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorForceEvent(w.sim.ctx, c) }); // v7.5.0: 創造主の直接命令（出来事・解任・痕跡）
  defineCommand("creator.dismissLeader", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorDismissLeader(w.sim.ctx, c) });
  defineCommand("creator.setScar", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorSetScar(w.sim.ctx, c) });
  // v7.5.1: 創造主の直接上書き（宣戦・講和・関係値・人物の生死・旗）
  defineCommand("creator.declareWar", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorDeclareWar(w.sim.ctx, c) });
  defineCommand("creator.makePeace", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorMakePeace(w.sim.ctx, c) });
  defineCommand("creator.setRelation", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorSetRelation(w.sim.ctx, c) });
  defineCommand("creator.killFigure", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorKillFigure(w.sim.ctx, c) });
  defineCommand("creator.setFlag", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorSetFlag(w.sim.ctx, c) });
  // v7.5.1: 担当国の間接的な工作（資金援助・報道・武器の供与・候補者の擁立・軍との接触）。直接命令の代わり
  defineCommand("ops.run", { authorities: [A.PLAYER], control: true, apply: (w, c) => { const st = w.civ.states[c.stateId]; const r = runOp(w.sim.ctx, st, { targetId: c.targetId ?? c.stateId, kind: c.kind, side: c.side }); return r.ok ? { ok: true, result: r } : { ok: false, error: r.error }; } });
  defineCommand("creator.religion.set", { authorities: [A.CREATOR], phases: ["running"], apply: (w, c) => creatorReligionSet(w, c) }); // v7.12: 宗教の教義・戒律・教団の編集（固定つき）
  defineCommand("creator.rename", { authorities: [A.CREATOR], phases: ["founding", "running"], apply: (w, c) => creatorRename(w, c) });
  // 創造主の介入（計算値への一時的な補正。AI・プレイヤーは呼べない）
  defineCommand("creator.intervene", { authorities: [A.CREATOR], validate: (w, c) => { const p = planIntervention(w, c); return p.ok ? null : p; }, apply: (w, c) => createIntervention(w, c) });
  defineCommand("tech.preview", { authorities: [A.CREATOR], mutates: false, phases: ALL, apply: (w, c) => planTechEdit(w, c) });               // 影響の確認だけ（何も変えない）
  defineCommand("creator.techEdit", { authorities: [A.CREATOR], apply: (w, c) => techEdit(w, c) });                                  // 技術ツリーの前提・効果・解禁を重ね書き
  defineCommand("creator.techEditReset", { authorities: [A.CREATOR], apply: (w, c) => techEditReset(w, c) });
  defineCommand("creator.techGrant", { authorities: [A.CREATOR], apply: (w, c) => techGrant(w, c) });                               // 集団・国家への付与／剥奪
  defineCommand("creator.catastrophe", { authorities: [A.CREATOR], validate: (w, c) => { const p = planCatastrophe(w, c); return p.ok ? null : p; }, apply: (w, c) => createCatastrophe(w, c) }); // 世界規模・地域規模の災厄（最大 95%）。介入台帳に記録し、事実の結果は別に残す
  defineCommand("creator.cancelIntervention", { authorities: [A.CREATOR], apply: (w, c) => cancelIntervention(w, c) });
  // 暦の表示設定（時代区分の名前・表示形式。日付・境界は変えない）
  defineCommand("calendar.edit", { authorities: [A.ADMIN, A.CREATOR], phases: ALL, apply: (w, c) => { const r = applyDisplayEdit(w.civ.wcde.config.calendar, c.edit ?? {}); if (r.errors.length) return { ok: false, error: r.errors.join(" / ") }; w.civ.wcde.config.calendar = r.calendar; return { ok: true }; } });
  // ---- v7.0.0: 戦争システムの再設計（別ブロック。docs/WAR_API.md）
  registerWarCommands(defineCommand, A);
  registerTechCommands(defineCommand, A); // v7.9.x M2
  registerCrisisCommands(defineCommand, A); // v7.9.x M3
  registerPostCommands(defineCommand, A); // v7.5.0: 席の任命・解任（post.appoint・post.dismiss）
}
