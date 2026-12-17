// v7.5 A (E-3): 人物の wiki（全画面）。為政者の名前をダブルクリック → 経歴・家系・上下関係・関わった出来事・関係図。人物から人物へリンクで移れ、戻る/進む・Esc で閉じる。
//   読むだけ（世界は変えない）。今の人物台帳（civ.figures: parents・children・houseId・history）だけを使う。
//   「就いた役職の履歴・経歴」は、B 分野の任命基盤（postsOf・holderOf・careerOf）が届いてから足す（この画面には出さない）。
import { traitJa as traitJa0, CAREER_TRAITS } from "../../core/wcde/traits.js";
import { TRAITS as OFFICER_TRAITS } from "../../core/wcde/corps.js";
const traitJa = (k) => { const j = traitJa0(k); return j !== k ? j : (OFFICER_TRAITS[k]?.ja ?? OFFICER_TRAITS[k]?.name ?? k); }; // 基本の特性（為政者・人物）か、軍人の特性
import { h, sv, colorOf } from "../v6/common.js";
import { S } from "../v6/store.js";
import { civ } from "./panels-common.js";
import { H3, Mut, Btn } from "./ui.js";
import { chainBand, setPersonOpener } from "./chain-view.js";
import { iterRecords } from "../../core/civ/archive.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import { biographyOf } from "../../core/wcde/biography.js";
import { LAWS, INST } from "../../core/wcde/laws.js";
import { ACTION_BY_ID } from "../../core/wcde/nation-actions-data.js";
import { ancestorsOf } from "../../core/wcde/domains/people.js";

const fig = (id) => civ().figures?.[id] ?? archived(id), yearOf = (mi) => (mi == null ? "—" : formatWorldDate(S.w, mi).split("年")[0] + "年");
const nav = () => (S.personNav ??= { stack: [], i: -1 });
/** 人物を開く（全画面）。戻る・進むの履歴に積む */
/** v7.5.0: 古くなって台帳から消えた人物は、短い要約（名前・生没・在位・主な役職）から開く */
const archived = (id) => { const a = civ().figArchive?.[id]; if (!a) return null; const q = a.persona, persona = q ? { place: q.place ? { name: q.place } : null, religionId: q.religionId ?? null, cultureId: q.cultureId ?? null, spouses: q.spouses ?? [], end: q.end ?? null } : null; return { ...a, persona, history: [{ at: a.bornAt }], parents: [], children: [], archived: true, houseId: null }; }; // v7.10: 要約にも、出生地・配偶者の名・埋葬などが残る
export function openPerson(figId) {
  if (!fig(figId)) return; const n = nav();
  if (n.stack[n.i] !== figId) { n.stack = n.stack.slice(0, n.i + 1); n.stack.push(figId); n.i = n.stack.length - 1; }
  S.screen = { key: "person", id: figId }; S.hooks.panel();
}
const step = (d) => { const n = nav(), j = n.i + d; if (j < 0 || j >= n.stack.length) return; n.i = j; S.screen = { key: "person", id: n.stack[j] }; S.hooks.panel(); };
/** 名前の要素をダブルクリックで人物ページへ。title に案内を付ける */
setPersonOpener((id) => openPerson(id)); // v7.5.0: 出来事の連鎖に出る人物の名前から、人物ページへ
export function personLink(el, figId) { if (!figId || !fig(figId)) return el; el.addEventListener("dblclick", (e) => { e.stopPropagation(); openPerson(figId); }); el.style.cursor = "pointer"; el.title = (el.title ? el.title + "・" : "") + "ダブルクリックで人物ページ"; return el; }
const link = (id) => { const f = fig(id); return f ? h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); openPerson(id); } }, f.name) : h("span", { class: "v-mut" }, "—"); };

/** 同じ国で、前に・後に指導者だった人物（上下関係の「前任・後継」）。人物台帳の国と生年から */
function sequence(f) {
  const list = Object.values(civ().figures ?? {}).filter((x) => x.stateId === f.stateId && x.role === "leader").sort((a, b) => (a.history[0]?.at ?? 0) - (b.history[0]?.at ?? 0) || (a.id < b.id ? -1 : 1)), i = list.findIndex((x) => x.id === f.id);
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null, nth: i + 1, all: list.length };
}
function siblings(f) { const p = f.parents?.[0] && fig(f.parents[0]); return p ? (p.children ?? []).filter((id) => id !== f.id).map(fig).filter(Boolean) : []; }

/** 関係図（SVG）: 中央が本人。上=親、下=子、左=前任、右=後継、横=きょうだい。ノードを押すとその人物へ */
function graph(f) {
  const seq = sequence(f), parents = (f.parents ?? []).map(fig).filter(Boolean), kids = (f.children ?? []).map(fig).filter(Boolean).slice(0, 6), sibs = siblings(f).slice(0, 3), W = 640, H = 300, nodes = [], edges = [];
  const add = (x, y, p, kind) => { nodes.push({ x, y, p, kind }); return nodes.length - 1; };
  const me = add(W / 2, H / 2, f, "me");
  parents.forEach((p, i) => { const n = add(W / 2 + (i - (parents.length - 1) / 2) * 190, 44, p, "parent"); edges.push([n, me, "親"]); });
  kids.forEach((p, i) => { const n = add(W / 2 + (i - (kids.length - 1) / 2) * 104, H - 44, p, "child"); edges.push([me, n, "子"]); });
  if (seq.prev) edges.push([add(86, H / 2, seq.prev, "seq"), me, "前任"]);
  if (seq.next) edges.push([me, add(W - 86, H / 2, seq.next, "seq"), "後継"]);
  sibs.forEach((p, i) => { const n = add(W / 2 - 200 + i * 0 - 0, H / 2 - 80 + i * 56, p, "sib"); nodes[n].x = W / 2 + 200; nodes[n].y = H / 2 - 70 + i * 56; edges.push([me, n, "兄弟"]); });
  const col = colorOf(f.stateId) ?? "#9db4c0", svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "v-pg", role: "img", "aria-label": "関係図", style: "width:100%;max-width:680px;height:auto" });
  for (const [a, b, lab] of edges) { const A = nodes[a], B = nodes[b]; svg.append(sv("line", { x1: A.x, y1: A.y, x2: B.x, y2: B.y, stroke: "#5e7480", "stroke-width": 1.4 }), sv("text", { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 - 3, "text-anchor": "middle", fill: "#7e95a1", "font-size": 10 }, lab)); }
  for (const n of nodes) { const w = Math.max(70, [...n.p.name].length * 13 + 16), g = sv("g", { class: "v-pn", tabindex: "0", role: "button", style: "cursor:pointer", onclick: () => n.kind !== "me" && openPerson(n.p.id) }, sv("rect", { x: n.x - w / 2, y: n.y - 15, width: w, height: 30, rx: 5, fill: n.kind === "me" ? col : "#18232a", stroke: n.kind === "me" ? "#f0e0b0" : "#5e7480", "stroke-width": n.kind === "me" ? 2 : 1 }), sv("text", { x: n.x, y: n.y + 4, "text-anchor": "middle", fill: n.kind === "me" ? "#10161a" : "#dfe9ee", "font-size": 12, "font-weight": 600 }, n.p.name.length > 12 ? n.p.name.slice(0, 11) + "…" : n.p.name)); g.append(sv("title", {}, n.p.name)); svg.append(g); }
  return svg;
}
/** 本人の関わった出来事（参加者に本人が入っているもの）。生涯の範囲だけを探す（古い記録は失われていることがある） */
function involved(f) {
  const c = civ(), t0 = f.history?.[0]?.at ?? f.bornAt ?? 0, t1 = f.diedAt ?? c.monthIndex, rows = [];
  for (const r of iterRecords(c, { from: Math.max(0, t0), to: Math.min(c.monthIndex, Math.max(t1, t0 + 1)) })) if ((r.participants ?? []).some((p) => p.entityId === f.id)) rows.push(r);
  return rows;
}
const WAR_KINDS = new Set(["war_declared", "war_ended", "battle_fought", "peace_signed", "peace", "capitulated", "war_joined"]);
/** 人物の全画面の定義（screens.js の screenSpec から呼ぶ） */
function postLabel(c, f, p) {
  const st = c.states[f.stateId], id = String(p.post), k = id.split(":")[0];
  if (k === "off") { const oid = id.slice(4), n = st?.org?.nodes.find((x) => x.id === oid); return n?.name ?? officeJa(oid); }
  if (k === "chief") return `${id.slice(6)}の最高司令官`; if (k === "cmd") return "軍団の司令官"; if (k === "dep") return "軍団の副司令官"; return id;
}
/** 役職・経歴: 現職と、これまでの役職（いつからいつまで・退いた理由）。能力・特性も */
function careerBox(f) {
  const c = civ(), posts = f.posts ?? [], cur = posts.filter((p) => p.to == null), past = posts.filter((p) => p.to != null).slice(-8).reverse(), kv = (a, b) => h("div", {}, h("span", { class: "v-mut" }, a), b);
  const sk = Object.entries(f.skill ?? {}).filter(([, v]) => v > 0.05).map(([k, v]) => `${OFFICE_DOMAIN_JA[k] ?? k} ${Math.round(v * 100)}`).join("・");
  return h("div", { class: "v-kv" }, kv("現職", cur.length ? cur.map((p) => `${postLabel(c, f, p)}（${yearOf(p.from)}〜）`).join("、") : f.role === "leader" && !f.archived ? `${c.states[f.stateId]?.name ?? "—"}の為政者` : "なし"),
    past.length ? kv("これまで", past.map((p) => `${postLabel(c, f, p)}（${yearOf(p.from)}〜${yearOf(p.to)}${p.why ? "・" + p.why : ""}）`).join("、")) : null, sk ? kv("能力", sk) : null, (f.traits ?? []).length ? kv("特性", f.traits.map((k) => traitJa(k)).join("・")) : null, f.career ? kv("経歴の特性", `${traitJa(f.career)}（${CAREER_TRAITS[f.career]?.why ?? ""}）`) : null);
}

/** v7.7: 人物の記事（Wikipedia 調の概要・項目表・叙述）。事実は人物台帳と出来事の記録から集め、文章は core/wcde/biography.js が起こす */
/** 本人の在任の期間に、その国に起きた出来事（本人が参加者でなくてもよい）。重要なものだけを上位に使う */
function stateEventsOf(f) {
  const c = civ(), t0 = f.history?.[0]?.at ?? f.bornAt ?? 0, t1 = f.diedAt ?? c.monthIndex, rows = [];
  for (const r of iterRecords(c, { from: Math.max(0, t0), to: Math.min(c.monthIndex, Math.max(t1, t0 + 1)) })) if ((r.participants ?? []).some((p) => p.entityId === f.stateId)) rows.push(r);
  return rows;
}
function articleOf(f) {
  const c = civ(), st = c.states[f.stateId], house = f.houseId && c.houses?.[f.houseId], seq = sequence(f);
  const leaders = Object.values(c.figures ?? {}).filter((x) => x.stateId === f.stateId && x.role === "leader").map((x) => ({ id: x.id, from: x.history?.[0]?.at ?? x.bornAt ?? 0, to: x.diedAt ?? null }));
  return biographyOf(f, { year: (mi) => yearOf(mi), now: c.monthIndex, state: st, house, leaders, seq: { prev: seq.prev, next: seq.next, nth: seq.nth, all: seq.all }, siblings: siblings(f), figs: fig, events: f.archived ? [] : involved(f), stateEvents: f.archived ? [] : stateEventsOf(f), career: (k) => CAREER_TRAITS[k], postLabel: (p) => postLabel(c, f, p), traitJa, domainJa: (k) => OFFICE_DOMAIN_JA[k] ?? k, warKinds: WAR_KINDS, religionName: (id) => c.religions?.[id]?.name ?? null, cultureName: (id) => c.cultures?.[id]?.name ?? null, languageName: (id) => c.languages?.[id]?.name ?? null, stateName: (id) => c.states?.[id]?.name ?? null, actionDef: (k) => ACTION_BY_ID[k] ?? null, lawJa: (cat, id) => LAWS[cat]?.[id]?.ja ?? null, instJa: (id) => INST[id]?.ja ?? null, ancestors: f.archived ? [] : ancestorsOf(c, f.id).map((id) => c.figures?.[id]).filter(Boolean) });
}
const seg = (x) => (typeof x === "string" ? x : x.ref != null ? h("sup", { class: "v-fnref" }, h("a", { href: "#fn-" + x.ref, onclick: (e) => { e.preventDefault(); document.getElementById("fn-" + x.ref)?.scrollIntoView({ block: "center" }); } }, `[${x.ref}]`)) : x.b ? h("b", {}, x.b) : h("a", { href: "#", class: "lk", onclick: (e) => { e.preventDefault(); openPerson(x.id); } }, x.t)); // v7.10: { ref } は脚注の番号
const para = (p) => h("p", { class: "v-art" }, ...p.map(seg));
function article(f) {
  const a = articleOf(f);
  return h("div", { class: "v-article" },
    h("div", { class: "v-art-main" }, para(a.lead), ...a.sections.flatMap((s) => [H3(s.title), ...s.paras.map(para)]), a.see.length ? H3("関連項目") : null, a.see.length ? h("p", { class: "v-art" }, ...a.see.flatMap((x, i) => [i ? "・" : "", seg({ id: x.id, t: x.name })])) : null, a.notes?.length ? H3("脚注", "本文が拠った出来事の記録。押すと連鎖が開く") : null, a.notes?.length ? h("div", { class: "v-fnotes" }, ...a.notes.map((n) => { const box = h("div", {}); return h("div", { id: "fn-" + n.n, class: "v-fn" }, h("div", { class: "v-evh", role: "button", tabindex: "0", onclick: () => { if (box.firstChild) box.replaceChildren(); else box.append(chainBand(civ(), n.eventId, {}) ?? h("p", { class: "v-mut", style: "font-size:11px" }, "連鎖は記録されていません")); } }, h("span", { class: "v-mut" }, `[${n.n}] ${n.year != null ? n.year + "年" : "—"}`), "　", n.title), box); })) : null),
    h("aside", { class: "v-art-box", "aria-label": "人物の項目表" }, h("div", { class: "v-art-cap" }, f.name), ...a.facts.map((x) => h("div", { class: "v-art-row" }, h("span", { class: "v-mut" }, x.k), h("span", {}, ...x.segs.map(seg))))));
}
export function personSpec(sc) {
  const f = fig(sc.id); if (!f) return null; const c = civ(), st = c.states[f.stateId], house = f.houseId && c.houses?.[f.houseId], seq = sequence(f), n = nav();
  return { key: "person", title: f.name, onClose: () => { S.screen = null; }, build: () => h("div", { class: "v-person" },
    h("div", { class: "v-acts" }, Btn("◀ 戻る", () => step(-1), "g", { size: "s", disabled: n.i <= 0 }), Btn("進む ▶", () => step(1), "g", { size: "s", disabled: n.i >= n.stack.length - 1 })),
    H3(f.name, f.birthName && f.birthName !== f.name ? `（${f.birthName}）` : null), article(f),
    H3("記録の詳細", "記事のもとになる記録"),
    h("div", { class: "v-mut" }, `${st?.name ?? "—"}の${f.role === "leader" ? "為政者" : "人物"}${st && !st.alive ? "（滅亡）" : ""}${house ? `・${house.name}` : ""}`),
    h("div", { class: "v-kv" }, h("div", {}, h("span", { class: "v-mut" }, "生没"), `${yearOf(f.bornAt)} – ${f.diedAt == null ? "存命" : yearOf(f.diedAt)}`), h("div", {}, h("span", { class: "v-mut" }, "登場"), yearOf(f.history?.[0]?.at)), h("div", {}, h("span", { class: "v-mut" }, "順"), seq.all ? `この国の指導者として ${seq.nth} / ${seq.all} 人目` : "—")),
    H3("関係図", "押すとその人物へ"), graph(f),
    H3("家系"), h("div", { class: "v-kv" }, h("div", {}, h("span", { class: "v-mut" }, "親"), ...((f.parents ?? []).length ? f.parents.map((id) => link(id)) : ["記録なし"])), h("div", {}, h("span", { class: "v-mut" }, "子"), ...((f.children ?? []).length ? f.children.map((id) => link(id)) : ["記録なし"])), h("div", {}, h("span", { class: "v-mut" }, "きょうだい"), ...(siblings(f).length ? siblings(f).map((x) => link(x.id)) : ["記録なし"])), h("div", {}, h("span", { class: "v-mut" }, "配偶者"), (f.persona?.spouses ?? []).length ? f.persona.spouses.map((s) => (typeof s === "string" ? s : `${s.name}${s.marriedAt != null ? `（${yearOf(s.marriedAt)}婚）` : ""}`)).join("、") : "記録なし")),
    H3("役職・経歴", f.archived ? "古い記録の要約" : null), careerBox(f),
    H3("上下関係"), h("div", { class: "v-kv" }, h("div", {}, h("span", { class: "v-mut" }, "前任"), seq.prev ? link(seq.prev.id) : "—"), h("div", {}, h("span", { class: "v-mut" }, "後継"), seq.next ? link(seq.next.id) : "—")),
    ...(() => { const ev = involved(f), wars = ev.filter((r) => WAR_KINDS.has(r.kind)), rest = ev.filter((r) => !WAR_KINDS.has(r.kind)).slice(-25).reverse(); const row = (r) => { const box = h("div", {}); return h("div", {}, h("div", { class: "v-evh", role: "button", tabindex: "0", onclick: () => { if (box.firstChild) box.replaceChildren(); else box.append(chainBand(c, r.eventId, {}) ?? h("p", { class: "v-mut", style: "font-size:11px" }, "連鎖は記録されていません")); } }, h("span", { class: "v-mut" }, r.date ? `${r.date.year}年` : "—"), "　", r.title), box); };
      return [H3("関わった出来事", "押すと連鎖が開く"), rest.length ? h("div", {}, ...rest.map(row)) : Mut("記録された出来事はありません（古い出来事は失われることがあります）"), H3("関わった戦争"), wars.length ? h("div", {}, ...wars.slice(-15).reverse().map(row)) : Mut("記録はありません")]; })(),
  ) };
}
