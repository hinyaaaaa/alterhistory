import { chooseEscape } from "../v7/fall.js";
import { ppl } from "./common.js";
// v6 UI: 戦争・世界の外交・文化/言語/宗教・年表・統計・検索・世界設定。
import "../v7/person-view.js";
import { assistBox } from "../v7/assist.js";
import { h, lb, btn, holdBtn, table, n0, colorOf } from "./common.js";
import { S, run, creator, controlled } from "./store.js";
import { nestedLineage, miniLineage } from "./trees.js";
import { pWar } from "./war.js";
import { pDiplo } from "./diplo.js";
import { pStats } from "./stats.js";
export { pWar, pDiplo, pStats };
import "./notify.js";
import { listRow, sectioned } from "./views-a.js";
import "./wizard.js";
import { doctrineSections, doctrineEditor } from "./religion-view.js";
import { SEVERITY_KEYS, SEVERITY_JA } from "../../core/wcde/aftermath.js";
import "./alliance.js";
import "../../core/wcde/warlab.js";
import "../../core/wcde/warfare.js";
import "../../core/wcde/negotiation.js";
import "../../core/civ/diplomacy.js";
import "../../core/wcde/intervention.js";
import "../../core/wcde/domains/effective.js";
import { formatWorldDate } from "../../core/wcde/world.js";
import "../../core/civ/archive.js";
import { packSaveGzAsync, unpackSaveAsync } from "../../core/wcde/savefile.js";
import { perfPanel } from "./perf-panel.js";
import { ensureStore } from "./history-link.js";
import { hasExternal, collectRecords } from "../../core/civ/history-store.js";
import { checkWcdeIntegrity } from "../../core/wcde/integrity.js";
import { timeOf } from "../../core/wcde/clock.js";
import { exportVaultZip } from "../../io/vault-writer.js";
import { APP_VERSION_LABEL, APP_BUILD_ID } from "../../version.js";
const civ = () => S.w.civ,
  date = (mi) => formatWorldDate(S.w, mi),
  note = (t) => h("p", { class: "n" }, t),
  head = (_code, ja) => [h("h2", {}, ja)]; // v7.9: 英語の見出しは出さない（第 1 引数は旧呼び出しとの互換のため残す）

/* ---------- 文化・言語・宗教: 系統図・詳細・（創造主の）編集 ---------- */
const KINDS = {
  culture: ["cultures", "文化", "CULTURE"],
  language: ["languages", "言語", "LANGUAGE"],
  religion: ["religions", "宗教", "RELIGION"],
};
export function pEntity(kind) {
  const [key, ja, code] = KINDS[kind],
    c = civ(),
    items = Object.values(c[key]),
    cur = c[key][S.entity[kind]],
    box = h("div", {}, ...head(code, ja));
  const use = new Map(),
    fk = kind === "culture" ? "cultureId" : kind === "language" ? "languageId" : "religionId";
  for (const g of Object.values(c.groups))
    for (const co of g.cohorts ?? []) if (co[fk]) use.set(co[fk], (use.get(co[fk]) ?? 0) + g.pop * co.share);
  if (cur) {
    S.full = { key: "entity", title: cur.name, build: () => h("div", { class: "v-entity" }, miniLineage(items, cur.id, { onPick: (x) => { S.entity[kind] = x.id; S.hooks.panel(); } }), entityDetail(kind, cur, use)), onClose: () => { S.entity[kind] = null; } };
  }
  const mine = controlled(),
    ms = mine ? c.states[mine] : null,
    mset = new Set();
  if (ms)
    for (const g of Object.values(c.groups))
      if (g.stateId === ms.id) for (const co of g.cohorts ?? []) if (co[fk] && co.share >= 0.2) mset.add(co[fk]);
  const type = { culture: "cultures", language: "languages", religion: "religions" }[kind],
    byPop = [...items].sort((a, b) => (use.get(b.id) ?? 0) - (use.get(a.id) ?? 0)),
    alive = byPop.filter((x) => (use.get(x.id) ?? 0) > 0.5);
  const view = (S.entView ??= {})[kind] ?? "list",
    setView = (v) => {
      S.entView[kind] = v;
      S.hooks.panel();
    };
  box.append(
    h(
      "div",
      { class: "tabs" },
      h("b", { class: view === "list" ? "on" : "", "data-view": "list", onclick: () => setView("list") }, "一覧"),
      h("b", { class: view === "tree" ? "on" : "", "data-view": "tree", onclick: () => setView("tree") }, "系統"),
    ),
  );
  if (view === "tree")
    return (
      box.append(
        nestedLineage(items, {
          selected: null,
          pop: (id) => use.get(id) ?? 0,
          onHover: (id) => {
            if (S.map) {
              S.map.hl = id ? { type, id } : null;
              S.map.draw();
            }
          },
          onPick: (x) => {
            S.entity[kind] = x.id;
            S.hooks.panel();
          },
        }),
      ) || box
    );
  box.append(
    sectioned(
      [
        { title: `あなたの国の${ja}`, rows: byPop.filter((x) => mset.has(x.id)) },
        { title: `存続している${ja}`, rows: alive.filter((x) => !mset.has(x.id)) },
        { title: `消滅した${ja}`, rows: byPop.filter((x) => (use.get(x.id) ?? 0) <= 0.5), fold: "dead_" + kind },
      ],
      34,
      (x) =>
        listRow(
          { type, id: x.id },
          [
            h("span", { class: "sw", style: `background:${colorOf(x.id)}` }),
            x.name,
            h("small", {}, (use.get(x.id) ?? 0) > 0.5 ? ppl(use.get(x.id)) : "消滅"),
          ],
          () => {
            S.entity[kind] = x.id;
            S.hooks.panel();
          },
          (mset.has(x.id) ? "mine " : "") + ((use.get(x.id) ?? 0) > 0.5 ? "" : "dead"),
        ),
    ),
  );
  return box;
}
const noHead = (t) => { t.querySelector("thead")?.remove(); return t; };
function entityDetail(kind, x, use) {
  const c = civ(),
    nm = h("input", { id: "ent-name", value: x.name }),
    par = x.parent ? c[KINDS[kind][0]][x.parent]?.name : "（起源）",
    kids = Object.values(c[KINDS[kind][0]]).filter((y) => y.parent === x.id),
    rows = [
      ["名前", x.name],
      ["系統（親）", par],
      ["派生した先", kids.length ? kids.map((k) => k.name).join("・") : "なし"],
      ["成立", date(Math.max(0, x.bornAt))],
      ["現在の人口", ppl(use.get(x.id) ?? 0)],
    ];
  if (kind === "religion")
    rows.push(
      ...(x.deity ? [["最高神", x.deity]] : []),
      ...(x.doctrine ? [] : [["信仰形態", x.kind ?? "—"]]),
      ...(x.founderId && c.figures?.[x.founderId] ? [["創始者", c.figures[x.founderId].name]] : []),
    );
  if (kind === "language" && x.phon)
    rows.push(
      ["子音", x.phon.c.join(" ")],
      ["母音", x.phon.v.join(" ")],
      ["音節末の子音", x.phon.coda ? "あり" : "なし"],
      ["促音", x.phon.geminate ? "あり" : "なし"],
      ["音の変化", `${x.phon.changes.length} 件`],
    );
  if (kind === "culture")
    rows.push(
      ["発祥の区画", x.cell != null ? `区画 ${x.cell}` : "—"],
      ["名前の固定", x.nameFixed ? "固定（創造主の編集）" : "自動"],
    );
  const doc = kind === "religion" ? doctrineSections(c, x) : null, ed = kind === "religion" ? doctrineEditor(x, (path, value) => creator({ type: "creator.religion.set", id: x.id, path, value })) : null; // v7.12: 教義・神々・教団・聖地
  return h(
    "div",
    { class: "dt rs" },
    h("b", {}, x.name),
    noHead(table(["項目", "内容"], rows)),
    ...(doc ?? (kind === "religion" ? [h("div", { class: "n" }, "教義は、時間が進むと自動で決まります。")] : [])),
    ...(ed && !controlled() ? [ed] : []),
    controlled() ? null : h(
      "div",
      { class: "rowb" },
      nm,
      btn("名前を変える", () => creator({ type: "creator.rename", kind, id: x.id, name: nm.value }), "", {
        id: "ent-rename",
      }),
    ),
    note(
      "編集は創造主の介入として記録されます。過去の出来事は変わりません。",
    ),
  );
}


/** 創造主の災厄（世界全体だけ）。人口の損失と、復活までの年数を決める。100% でも世界は作り直さない（人口は 1〜2% 残り、国は崩れ、技術は忘れられ、そこから国が再び興る）。長押しで実行 */
export function catastropheBox() {
  const c = civ(),
    nm = h("input", { id: "cat-name", placeholder: "災厄の名前（任意）", style: "width:100%" }),
    why = h("input", { id: "cat-why", placeholder: "理由の注釈（任意）", style: "width:100%" });
  const mor = h("input", { id: "cat-mort", type: "number", value: 30, min: 1, max: 100, step: 1, style: "width:70px" }),
    sl = h("input", { type: "range", min: 1, max: 100, value: 30, style: "flex:1" }),
    rec = h("input", { id: "cat-rec", type: "number", value: 100, min: 1, style: "width:80px" });
  // v7.12: 災厄の「壊れ方」（制度・記憶・都市・土地）と、生まれる宗教の数。指定しなければ、損失から自動で決まる
  const sevAuto = h("input", { id: "cat-sev-auto", type: "checkbox", checked: "" }), sev = Object.fromEntries(SEVERITY_KEYS.map((k) => [k, h("input", { id: `cat-sev-${k}`, type: "number", min: 0, max: 100, step: 5, value: 50, disabled: "", style: "width:60px", "aria-label": `壊れ方 ${SEVERITY_JA[k]} %` })]));
  const sevRow = h("div", { class: "rowb", hidden: "" }, ...SEVERITY_KEYS.flatMap((k) => [h("small", {}, `${SEVERITY_JA[k]} %`), sev[k]]));
  sevAuto.onchange = () => { sevRow.hidden = sevAuto.checked; for (const k of SEVERITY_KEYS) sev[k].disabled = sevAuto.checked; };
  const warn = h("small", { id: "cat-warn", class: "g" }, ""),
    sync = (from) => {
      const v = Math.max(1, Math.min(100, Number(from.value) || 1));
      mor.value = sl.value = v;
      warn.textContent = v >= 100 ? "人口は 1〜2% まで減り、すべての国が順に崩壊し、多くの技術が忘れられます。歴史と遺跡は残り、生き残りから技術がぽつぽつと戻り、新しい国が生まれます" : "";
    };
  mor.addEventListener("input", () => sync(mor));
  sl.addEventListener("input", () => sync(sl));
  const whenY = h("input", { type: "number", id: "cat-year", placeholder: "年", class: "v-in" }),
    whenM = h("input", { type: "number", id: "cat-month", placeholder: "月", min: 1, max: 12, class: "v-in" });
  const go = () => {
    const civ = S.w.civ, cmd = {
      type: "creator.catastrophe",
      name: nm.value,
      reason: why.value,
      mortality: Number(mor.value) / 100,
      recoveryYears: Number(rec.value),
      severity: sevAuto.checked ? undefined : Object.fromEntries(SEVERITY_KEYS.map((k) => [k, Math.max(0, Math.min(100, Number(sev[k].value) || 0)) / 100])),
      religionCount: 1,
    };
    const Y = Number(whenY.value), at = civ.monthIndex + (Y - civ.date.year) * 12 + ((Number(whenM.value) || 1) - (civ.date.month ?? 1));
    const fire = () => {
    if (Y && at > civ.monthIndex) { civ.wcde.scheduled = { at, cmd }; S.hooks.render(); return; }
    const r = creator(cmd);
    if (r.ok && S.w.civ.wcde.phase === "founding") S.hooks.founding?.();
    };
    if (cmd.mortality >= 1 && civ.wcde.control?.stateId) chooseEscape(fire); else fire();
  };
  const log = (c.wcde.catastrophes ?? []).slice(-4).reverse();
  return h(
    "div",
    {},
    lb("創造主の災厄"),
    nm,
    why,
    h("div", { class: "rowb" }, h("small", {}, "人口の損失（%）"), mor, sl),
    h("div", { class: "rowb" }, h("small", {}, "復活までの年数"), rec),
    h("div", { class: "rowb" }, h("small", {}, "壊れ方を自動にする"), sevAuto),
    sevRow,
    h("div", { class: "n" }, "災厄のあとは、エンゲル教が生まれます。"),
    warn,
    h("div", { class: "rowb" }, h("div", { class: "rowb" }, h("small", {}, "起こす時期（空欄なら今すぐ）"), whenY, whenM), S.w.civ.wcde.scheduled ? h("small", {}, "予約があります（指定の時期に起きます）") : null,
    holdBtn("災厄を起こす（長押し）", go, "p", { id: "cat-go" })),
    ...log.map((r) =>
      h(
        "div",
        { class: "row" },
        h(
          "span",
          { class: "g" },
          `「${r.name}」`,
          h("br"),
          h(
            "small",
            {},
            `${date(r.at)}・実際の損失 ${Math.round(r.result.share * 100)}%（約 ${n0(r.result.dead)} 人）${r.result.collapsed ? `・滅んだ国 ${r.result.collapsed}` : ""}`,
          ),
        ),
      ),
    ),
  );
}
/* ---------- 世界設定・出力・バージョン ---------- */
function pSettingsBase() {
  const c = civ(),
    cf = c.wcde.config,
    T = timeOf(c),
    errs = checkWcdeIntegrity(S.w.world, c),
    msg = h("p", { class: "n", id: "exp-msg" }),
    cal = cf.calendar;
  const dl = (blob, name) => {
    const a = h("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    a.remove();
  };
  const save = async () => {
    msg.textContent = "圧縮して書き出しています…";
    const p = await packSaveGzAsync(S.w);
    /* v6.20.0: 外部保存の履歴を含めて、単体で復元できる形で書き出す */ dl(
      new Blob([p.bytes], { type: "application/gzip" }),
      `alterhistory-${cf.worldSeed}-${c.date.year}.ahw`,
    );
    msg.textContent = `保存ファイルを書き出しました（圧縮 ${(p.bytes.length / 1048576).toFixed(1)} MB／元 ${(p.rawBytes / 1048576).toFixed(1)} MB）`;
  };
  // v6.14.0: フォルダへ直接書かず、常に ZIP（.md の束）にして保存する。創作に要らない内部データは出さない軽量モード。展開して vault として開く
  const obs = async () => {
    const nm = String(cf.name || cf.worldSeed),
      mb = (b) => (b / 1048576).toFixed(1),
      t0 = performance.now(),
      prog = (p) => {
        msg.textContent = `ZIP を作っています… ${p.files} ファイル（${mb(p.bytes)} MB）`;
      };
    msg.textContent = "ZIP を作っています…";
    try {
      const evs = hasExternal(c) ? await collectRecords(c) : undefined,
        r = await exportVaultZip(S.w.world, c, nm, { onProgress: prog, lean: false, eventNotes: true, decisionNotes: true, ...(evs ? { evs } : {}) });
      /* v6.20.0: 外部保存の履歴も出力に含める */ let n = 0;
      for (const part of r.parts) {
        dl(new Blob([part.bytes], { type: "application/zip" }), part.name);
        n++;
        if (r.parts.length > 1) await new Promise((res) => setTimeout(res, 800));
      }
      const sec = ((performance.now() - t0) / 1000).toFixed(1);
      msg.textContent =
        n === 1
          ? `ZIP を保存しました: ${r.files} ファイル（${mb(r.parts[0].bytes.length)} MB・${sec} 秒）。展開してできた「${r.root}」フォルダを、Obsidian の vault として開いてください`
          : `${n} 個の ZIP を保存しました（${r.files} ファイル）。すべて同じフォルダへ展開すると、1 つの vault になります`;
    } catch (e) {
      msg.textContent = "書き出せませんでした: " + e.message;
    }
  };
  const eraY = h("input", {
      id: "era-year",
      type: "number",
      min: 0,
      placeholder: "開始から何年",
      style: "width:130px",
    }),
    eraN = h("input", { id: "era-name", placeholder: "時代の名前", style: "width:170px", maxlength: 12 });
  const eraRows = (cal.eras ?? []).map((e) => {
    const inp = h("input", { value: e.name, style: "width:150px", class: "eranm" });
    return h(
      "div",
      { class: "rowb" },
      h("small", {}, `${e.startYear}年から`),
      inp,
      btn("改名", () => {
        run({ type: "calendar.edit", edit: { eraNames: { [e.id]: inp.value } } });
        S.hooks.render();
      }),
      btn("消す", () => {
        run({ type: "calendar.edit", edit: { removeEra: e.id } });
        S.hooks.render();
      }, "d"),
    );
  });
  return h(
    "div",
    {},
    ...head("SETTINGS", "世界・保存"),
    noHead(table(
      ["項目", "値"],
      [
        ["世界の名前", cf.name ?? "—"],
        ["先史の長さ", `${n0(cf.prehistory?.years ?? 0)} 年`],
        ...(errs.length ? [["整合性の検査", `${errs.length} 件の問題`]] : []),
      ],
    )),
    lb("時代"),
    ...eraRows,
    h(
      "div",
      { class: "rowb" },
      h("label", {}, h("small", {}, "開始年"), eraY),
      h("label", {}, h("small", {}, "名前"), eraN),
      btn(
        "時代を足す",
        () => {
          run({
            type: "calendar.edit",
            edit: { addEra: { name: eraN.value, startYear: Math.round(Number(eraY.value)) } },
          });
          S.hooks.render();
        },
        "",
        { id: "era-add" },
      ),
    ),
    lb("保存・読み込み・出力"),
    h(
      "div",
      { class: "rowb" },
      btn("保存ファイルを書き出す", save, "p", { id: "save" }),
      fileLoader(),
      btn("Obsidian 用 Markdown を ZIP で書き出す", obs, "", { id: "obs" }),
    ),
    msg,
    ...S.fileWarn.map((x) => h("p", { class: "warn" }, x)),
    S.dev ? perfPanel() : null, // v7.3.0: 診断は開発者向け（Ctrl+Shift+D で出す）
    S.dev ? h("p", { class: "n" }, `${APP_VERSION_LABEL}／ビルド ${APP_BUILD_ID}`) : null,
    null,
  );
}
export function fileLoader(done) {
  const inp = h("input", {
    type: "file",
    accept: ".ahw",
    id: "loadfile",
    hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const veil = h("div", { class: "v-loading", role: "status" }, h("b", {}, "セーブデータを読み込んでいます"), h("small", {}, f.name), h("i", {}));
      document.body.append(veil);
      try {
        await new Promise((r) => setTimeout(r, 50)); // 読み込みで固まる前に画面を描かせる
      let r;
      try {
        r = await unpackSaveAsync(new Uint8Array(await f.arrayBuffer()), {}, { store: await ensureStore() });
      } catch (err) {
        r = { ok: false, errors: [`ファイルを読み取れませんでした（${err?.message ?? err}）。壊れているか、保存ファイルではありません`] };
      }
      e.target.value = ""; // 同じファイルをもう一度選べるように
      if (!r.ok) {
        // v7.9: alert() をやめ、アプリ内のダイアログに理由を出す
        const { openDialog, closeDialog } = await import("../v7/frame.js"), { Btn, Mut } = await import("../v7/ui.js");
        openDialog({ title: "読み込めません", build: () => h("div", { id: "load-fail" }, Mut(`「${f.name}」は開けませんでした。理由:`), h("ul", {}, ...r.errors.map((m) => h("li", {}, m)))), footer: [Btn("閉じる", closeDialog, "", { id: "load-fail-close" })] });
        return;
      }
      (done ?? S.hooks.loaded)(r.w, r.warnings);
      } finally { veil.remove(); }
    },
  });
  return h(
    "span",
    {},
    inp,
    btn("保存ファイルを読み込む", () => inp.click(), "", { id: "load" }),
  );
}

/** 設定（v7.12: 担当国の補助の欄を末尾に足す） */
export function pSettings() {
  const world = pSettingsBase(), help = assistBox(), tab = S.setTab === "help" ? "help" : "world";
  const pick = (k, ja) => h("button", { class: tab === k ? "on" : "", onclick: () => { S.setTab = k; S.hooks.panel(); } }, ja);
  return h("div", {}, h("nav", { class: "v-toc" }, pick("world", "世界・保存"), pick("help", "決断の補助")), tab === "help" ? help : world);
}
