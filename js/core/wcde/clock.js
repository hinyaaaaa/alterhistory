// v6 M8: ニュースと時間制御（状態機械）。仕様 §12。
//   v6.1.2: 重大ニュース（時間を止めるもの）は「自国（担当国）に関する重大な出来事」と「世界大戦」だけ。基準の利用者設定（news.configure）は廃止。
//   ・月次 tick を確定したあとに、その月の事実イベントから重大ニュースを判定し、キューへ入れる。キューがあれば世界時計を止める（hold）。
//   ・hold 中は、OK（ack）が押されるまで、世界時計・国家 AI の月次行動・時間依存の更新を一切進めない（clock.run / time.advance は拒否）。
//   ・全件を確認し終えたら、停止直前の進行速度へ自動で戻る。hold 中にユーザーが速度を変えたら、その選択が優先され、復帰時の速度になる（0 = 停止のままにする）。
//   ・同じ月の途中状態は外へ出さない: ニュースの判定は tick の確定後だけ。重大ニュースが出た月で必ず止まる（その先へ進めない）。
//   ・ニュースは UI 向けの投影で、正本ではない。キュー・確認済み ID・停止前の速度・走査位置だけを保存し、画面の一覧は事実イベントから都度作る。
//   ・時間を早送りする管理命令（time.advance）は、ニュースを判定せず走査位置だけを進める（早送りで飛ばした出来事で、後から全画面が出ない）。
import { inLiveRange, findRecord } from "../civ/archive.js";
import { beginMonth, finalizeRoll, drainJob, ROLL_CHUNK } from "../sim/month-transaction.js"; // v6.20.0: 取り消し点は葉のモジュール（contract.js を import しない。循環 import の解消）
import { hasPending, decisionsOf } from "./decision-state.js";

export const SPEEDS = Object.freeze([{ id: 0, label: "停止", mps: 0 }, { id: 1, label: "月", mps: 1 }, { id: 2, label: "3月", mps: 3 }, { id: 3, label: "年", mps: 12 }, { id: 4, label: "5年", mps: 60 }]);
export const DEFAULT_SPEED = 1, ACK_KEEP = 400, MAX_RUN = 240, COOLDOWN = 60; // 同じ種類・同じ国の重大ニュースは、60か月は繰り返さない（次は通常の「主要ニュース」に格下げ）
export const timeOf = (civ) => (civ.wcde.time ??= { speed: DEFAULT_SPEED, hold: false, resumeSpeed: null });
export const newsOf = (civ) => (civ.wcde.news ??= { queue: [], acked: [], scanned: civ.events.length });
export const isRunning = (civ) => { const t = timeOf(civ); return !t.hold && t.speed > 0; };

/** 重大度の判定。重大ニュース（時間を止めて、中央で確認するまで進まないもの）は、次の 2 つだけ。利用者が基準を変えることはできない。
 *   ① 自国（担当国）に関する重大な出来事: OWN_CRITICAL の種類で、担当国が当事者のもの
 *   ② 世界大戦: 開戦時の参戦国が WORLD_WAR の条件を満たす戦争（1 つの戦争につき 1 回）
 *  担当国がない（見守り）ときは ② だけ。それ以外の出来事は、規模の点（世界の人口に対する国家の割合）で「主要」（右のニュース欄に出る）か「通常」になる。 */
export const MAJOR_SCORE = 40;
export const OWN_CRITICAL = new Set(["state_dissolved", "war_declared", "war_ended", "ally_joined", "conquest", "regime_change", "state_formed"]);
export const WORLD_WAR = Object.freeze({ minStates: 6, minPerSide: 2, minPopShare: 0.35 }); // 参戦国 6 か国以上・両陣営とも 2 か国以上・参戦国の人口が世界の 35% 以上
const SAME_KIND_COOLDOWN_EXEMPT = new Set(["state_dissolved", "war_declared", "war_ended", "ally_joined"]); // 戦争と滅亡は、そのたびに必ず知らせる（ほかの種類は、同じ国で 60 か月は繰り返さない）
/** 自国として扱う国家の ID: いま担当している国と、直近に失った担当国（担当が外れたあとでも、滅亡の月のニュースを自国のこととして扱うため） */
export function ownIds(civ) {
  const out = new Set(), id = civ.wcde.control?.stateId; if (id) out.add(id);
  const log = civ.wcde.log ?? []; for (let i = log.length - 1; i >= 0 && log[i].at >= civ.monthIndex - 2; i--) if (log[i].type === "control.lost" && log[i].stateId) out.add(log[i].stateId);
  return out;
}
/** 世界大戦の条件を満たすか（参戦国は、両陣営の生存している国） */
export function isWorldWar(civ, war) {
  if (!war) return false; const alive = (ids) => ids.filter((i) => civ.states[i]?.alive), a = alive(war.sides.a), d = alive(war.sides.d);
  if (a.length < WORLD_WAR.minPerSide || d.length < WORLD_WAR.minPerSide || a.length + d.length < WORLD_WAR.minStates) return false;
  let total = 0, inWar = 0; for (const s of Object.values(civ.states)) if (s.alive) total += s.pop; for (const i of [...a, ...d]) inWar += civ.states[i].pop;
  return total > 0 && inWar / total >= WORLD_WAR.minPopShare;
}
const warIdOf = (ev) => ev.facts?.warId ?? ev.participants.find((p) => p.role === "war")?.entityId ?? null;
const worldWarTitle = (civ, war) => { const n = (x) => civ.states[x]?.name ?? "?"; return `世界大戦: ${n(war.aggressor)}と${n(war.defender)}の戦争に ${war.sides.a.length + war.sides.d.length} か国が参戦した`; };
export function newsContext(civ) {
  const alive = Object.values(civ.states).filter((s) => s.alive), total = alive.reduce((a, s) => a + s.pop, 0) || 1, n = Math.max(1, alive.length), rel = {};
  for (const s of Object.values(civ.states)) rel[s.id] = (s.pop / total) * n; // 相対規模: 1 = 平均的な国。国の数が増えても「大きな国かどうか」で判断する
  return { rel, own: ownIds(civ) };
}
const KIND = { leader_assassinated: 30, ruin_discovered: 45, world_destroyed: 120, world_reborn: 100, state_dissolved: 40, war_declared: 25, war_ended: 30, regime_change: 25, conquest: 35, state_formed: 20, religion_founded: 25, religion_schism: 20, famine: 15, disaster_struck: 15, climate_shift: 20, dynasty_changed: 15, culture_diverged: 10, language_diverged: 10, tech_lost: 20 };
const SIZE_K = 15; // 規模の加点: SIZE_K × log2(1 + 相対規模)。相対規模 6（平均の6倍の国どうしの戦争）で +42
export function classifyEvent(civ, ev, cx = newsContext(civ)) {
  const lv = (score, extra = {}) => ({ level: score >= MAJOR_SCORE ? "major" : "normal", score, ...extra });
  { const wid = ev.kind === "war_declared" ? warIdOf(ev) : null, war = wid ? civ.wars[wid] : null; if (war && civ.wcde.news?.worldWars?.[wid] === ev.eventId) return { level: "critical", score: 200, title: worldWarTitle(civ, war), reason: "world_war" }; } // 世界大戦（開戦時に記録したもの）
  if (ev.kind === "catastrophe") { const m = ev.facts?.mortality ?? 0; return lv(Math.round(70 + 40 * m + (ev.facts?.scope === "world" ? 20 : 0))); } // 創造主の災厄: 規模（損失の割合・世界規模か）で決める。重大にはしない（自分で起こしたものなので）
  const own = cx.own?.size && OWN_CRITICAL.has(ev.kind) && ev.participants.some((p) => cx.own.has(p.entityId)); // 自国に関する重大な出来事（点数表にない種類でも、自国のことなら重大）
  const base = KIND[ev.kind]; if (base == null || base === 0) return own ? { level: "critical", score: 100, reason: "own" } : { level: "normal", score: 0 };
  const ids = ev.participants.map((p) => p.entityId).filter((i) => civ.states[i]), sum = ids.reduce((a, i) => a + (cx.rel[i] ?? 0), 0), big = Math.max(0, ...ids.map((i) => cx.rel[i] ?? 0));
  let score = base + SIZE_K * Math.log2(1 + sum);
  if (ev.kind === "regime_change" || ev.kind === "dynasty_changed") score = base + SIZE_K * Math.log2(1 + big); // 小国の政変は規模が小さい
  if (ev.kind === "culture_diverged" || ev.kind === "language_diverged" || ev.kind === "famine" || ev.kind === "disaster_struck") score = Math.min(score, 69);
  score = Math.round(score);
  if (own) return { level: "critical", score: Math.max(score, 100), reason: "own" };
  return lv(score);
}
export const newsItem = (civ, ev, c) => ({ id: "news_" + ev.eventId, eventId: ev.eventId, date: ev.date, kind: ev.kind, title: c.title ?? ev.title, level: c.level, score: c.score, entityIds: [...new Set(ev.participants.map((p) => p.entityId))] });

/** 走査: 前回以降の事実イベントから重大ニュースを判定してキューへ入れる。入れた件数を返す */
export function scanNews(civ) {
  const N = newsOf(civ), T = timeOf(civ); if (N.scanned > civ.events.length) N.scanned = civ.events.length; delete N.settings; /* 旧版の「ニュースの基準」の設定は廃止（基準は固定） */ const cx = newsContext(civ), fresh = [];
  for (let i = N.scanned; i < civ.events.length; i++) {
    const ev = civ.events[i];
    if (ev.kind === "war_declared") { const wid = warIdOf(ev), war = wid ? civ.wars[wid] : null, ww = (N.worldWars ??= {}); if (war && !ww[wid] && isWorldWar(civ, war)) ww[wid] = ev.eventId; } // 世界大戦: 開戦の時点で 1 度だけ判定して記録する（以後も同じ判定になる）
    const c = classifyEvent(civ, ev, cx);
    if (c.level === "critical" && c.reason === "own" && !SAME_KIND_COOLDOWN_EXEMPT.has(ev.kind)) { const keys = ev.participants.filter((p) => cx.own.has(p.entityId)).map((p) => ev.kind + "|" + p.entityId), mi = civ.monthIndex, last = (N.lastCrit ??= {}); if (keys.some((k) => last[k] != null && mi - last[k] < COOLDOWN)) c.level = "major"; else for (const k of keys) last[k] = mi; }
    if (c.level === "critical" && !N.acked.includes(ev.eventId) && !N.queue.some((q) => q.eventId === ev.eventId)) fresh.push(newsItem(civ, ev, c));
  }
  N.scanned = civ.events.length; fresh.sort((a, b) => b.score - a.score || (a.eventId < b.eventId ? -1 : 1)); /* 同じ月に複数あるときは、世界大戦・規模の大きいものから順に。すべて確認するまで時間は進まない */ N.queue.push(...fresh);
  if (N.queue.length && !T.hold) { T.hold = true; T.resumeSpeed = T.speed; } return fresh.length;
}
export const skipNews = (civ) => { newsOf(civ).scanned = civ.events.length; };

/** 世界時計を最大 months か月進める（UI の再生が呼ぶ）。重大ニュースが出た月で止まる。hold 中は拒否 */
function* clockRunSteps(w, months) {
  const { civ } = w, T = timeOf(civ); if (T.hold) return hasPending(civ) ? { ok: false, code: "decision_hold", error: "決断が必要です（選ぶまで時間は進みません）。重大ニュースの確認待ちが残っていれば、先に OK を押してください" } : { ok: false, code: "news_hold", error: "重大ニュースの確認待ちです（OK を押すまで時間は進みません）" };
  const n = Math.max(1, Math.min(MAX_RUN, months | 0)); let done = 0, held = false;
  // v7.5.0: 取り消し点は 120 か月ごとに 1 回（呼び出しをまたいで使い回す）。他の命令・保存の前に finalizeRoll で確定する（contract.js・world.js）
  if (w._roll && (w._roll.months + n > ROLL_CHUNK || !w._roll.tx.open)) { finalizeRoll(w); yield; }
  decisionsOf(civ).live = true; // v6.12.0: 人間が時間を進めている間だけ、決断（条約の申し出・宣戦・継承・反乱・会戦）が出る。取り消し点より前に立てる（失敗時の再現も、同じ live で進める）
  let roll = w._roll; if (!roll) { roll = w._roll = { tx: beginMonth(w), months: 0 }; yield; } const tx = roll.tx; // v6.20.0: 差分型の月次トランザクション
  try { for (; done < n; done++) { yield* w.sim.advanceMonthSteps(); if (scanNews(civ) > 0 || timeOf(civ).hold) { done++; held = true; break; } } } catch (err) {
    // 失敗した月の手前まで、取り消し点から決定的に再現する（取り消し点以降の成功した月すべて＋今回の成功した月）。その月の途中状態は一切残さない
    tx.restoreAgain(); const msg = String(err?.message ?? err), replay = roll.months + done; w._roll = null; try { for (let i = 0; i < replay; i++) w.sim.advanceMonth(); if (civ.options?.wcde) w.sim.commit(); } finally { tx.commit(); }
    skipNews(civ); timeOf(civ).speed = 0; civ.wcde.diagnostics.push({ at: civ.monthIndex, failedMonth: civ.monthIndex + 1, message: msg }); if (civ.wcde.diagnostics.length > 50) civ.wcde.diagnostics.shift();
    return { ok: false, advanced: replay, error: msg, haltedAt: { ...civ.date } };
  } finally { if (civ.wcde?.decisions) civ.wcde.decisions.live = false; }
  roll.months += done; // 確定（commit）と歴史資料の整理は、120 か月たったとき・他の命令の前・保存の前に行う
  return { ok: true, advanced: done, held, date: { ...civ.date } };
}

/** 世界時計を最大 months か月進める（UI の再生が呼ぶ）。重大ニュースが出た月で止まる。hold 中は拒否。同期版（区切り版を最後まで回す。結果は同じ） */
export function clockRun(w, months) { const g = clockRunSteps(w, months); let r; do { r = g.next(); } while (!r.done); return r.value; }
/** v7.5.0: 区切り実行。UI の再生が、数ミリ秒ごとに処理を画面へ返しながら進めるための仕組み。進行中のジョブがある間は、命令・保存・入力の前に drain（最後まで進める）する */
export function startClockJob(w, months) {
  drainJob(w); const g = clockRunSteps(w, months);
  const job = { done: false, result: null, step(budgetMs = 6) { if (job.done) return job; const t0 = performance.now(); try { do { const r = g.next(); if (r.done) { job.done = true; job.result = r.value; break; } } while (performance.now() - t0 < budgetMs); } catch (err) { job.done = true; job.result = { ok: false, error: String(err?.message ?? err) }; } if (job.done && w._job === job) w._job = null; return job; }, drain() { while (!job.done) job.step(Infinity); return job; } };
  w._job = job; return job;
}

/** 重大ニュースの確認（OK）。先頭だけ確認できる。最後の 1 件を確認したら、停止前の速度へ自動復帰 */
export function ackNews(w, { id = null } = {}) {
  const { civ } = w, N = newsOf(civ), T = timeOf(civ), head = N.queue[0]; if (!head) return { ok: false, error: "確認待ちのニュースはありません" };
  if (id != null && id !== head.id) return { ok: false, error: "最初のニュースから順に確認してください" };
  N.queue.shift(); N.acked.push(head.eventId); if (N.acked.length > ACK_KEEP) N.acked.splice(0, N.acked.length - ACK_KEEP);
  if (!N.queue.length && hasPending(civ)) return { ok: true, resumed: false, next: null, decisionsPending: true }; // v6.12.0: 決断が残っているあいだは時間を止めたまま
  if (!N.queue.length) { T.hold = false; T.speed = T.resumeSpeed ?? DEFAULT_SPEED; T.resumeSpeed = null; return { ok: true, resumed: true, speed: T.speed, next: null }; }
  return { ok: true, resumed: false, next: N.queue[0] };
}
/** 速度の変更。hold 中は、復帰時の速度として記録する（ユーザーの明示的な選択が優先） */
export function setSpeed(w, { speed }) {
  const { civ } = w, T = timeOf(civ); if (!SPEEDS.some((s) => s.id === speed)) return { ok: false, error: "その速度はありません" };
  if (T.hold) { T.resumeSpeed = speed; return { ok: true, held: true, willResume: speed }; } T.speed = speed; return { ok: true, speed };
}
/** 右パネル用のニュース一覧（事実イベントから都度作る。保存しない）。新しい順 */
export function newsFeed(civ, { limit = 40, minLevel = "major", before = null } = {}) {
  const cx = newsContext(civ), out = [], rank = { normal: 0, major: 1, critical: 2 }; for (let i = (before ?? civ.events.length) - 1; i >= 0 && out.length < limit; i--) { const ev = civ.events[i], c = classifyEvent(civ, ev, cx); if (rank[c.level] >= rank[minLevel]) out.push(newsItem(civ, ev, c)); } return out;
}
export function checkClock(civ) {
  const errs = [], T = civ.wcde.time, N = civ.wcde.news; if (!T && !N) return errs;
  if (T) { if (!SPEEDS.some((s) => s.id === T.speed)) errs.push("時間の速度が不正"); if (T.hold && !(N?.queue.length) && !hasPending(civ)) errs.push("停止中なのに確認待ちのニュースも決断もない（時間が止まったままになる）"); if (!T.hold && (N?.queue.length || hasPending(civ))) errs.push("確認待ちのニュースか決断があるのに時間が止まっていない"); if (T.hold && T.resumeSpeed != null && !SPEEDS.some((s) => s.id === T.resumeSpeed)) errs.push("復帰時の速度が不正"); }
  if (N) { const seen = new Set(); for (const q of N.queue) { if (seen.has(q.id)) errs.push(`ニュース ${q.id} が重複`); seen.add(q.id); if (!civ.events.some((e) => e.eventId === q.eventId) && (inLiveRange(civ, q.eventId) || !findRecord(civ, q.eventId))) errs.push(`ニュース ${q.id} の元の事実イベントがない`); if (N.acked.includes(q.eventId)) errs.push(`確認済みのニュース ${q.id} がキューにある`); } if (N.scanned > civ.events.length || !Number.isInteger(N.scanned) || N.scanned < 0) errs.push("ニュースの走査位置が不正"); }
  return errs;
}
