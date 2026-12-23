// v7.12 M3: 宗教の詳細画面の「教義・神々・教団・聖地」の区画と、創造主の編集欄。表示は定義（r.doctrine など）をそのまま読む。編集は creator.religion.set（固定つき。「自動」を選ぶと固定を外す）。
import { h, table } from "./common.js";
import { FIELD_SPECS, PRECEPTS, GOD_DOMAIN, GOD_TEMPER, MYTH_CREATION, MYTH_ORIGIN, MYTH_END, FESTIVAL, THEOLOGY, ORIGIN_TYPE, doctrineRows, schismCauseJa } from "../../core/wcde/domains/religion-doctrine.js";

const noHead = (t) => { t.querySelector("thead")?.remove(); return t; };
const det = (title, ...kids) => h("details", { class: "dt-sec", open: true }, h("summary", {}, title), ...kids);
/** 宗教 x の教義の区画（読むだけ）。教義がまだ無い（時間が進んでいない）ときは null */
export function doctrineSections(c, x) {
  const rows = doctrineRows(x); if (!rows) return null; const d = x.doctrine, out = [];
  out.push(det("教義", noHead(table(["項目", "内容"], [...rows.filter((r) => !r.path.startsWith("org.")).map((r) => [r.ja, r.value + (r.fixed ? "（固定）" : "")]), ["戒律", d.precepts.length ? d.precepts.map((k) => PRECEPTS[k]).join("・") : "なし"], ["創世の神話", `${MYTH_CREATION[d.myth.creation]}／${MYTH_ORIGIN[d.myth.origin]}／終わり: ${MYTH_END[d.myth.end]}`]]))));
  if (x.pantheon?.length) out.push(det("神々", (x.pantheon?.length ? table(["名", "司るもの", "性格", "位"], x.pantheon.map((g) => [g.name, GOD_DOMAIN[g.domain] ?? g.domain, GOD_TEMPER[g.temper] ?? g.temper, g.rank === "high" ? "主神" : g.rank === "servant" ? "従者" : g.rank === "defied" ? "不服従の相手" : "小神"])) : h("div", { class: "n" }, `神を持たない信仰です（${THEOLOGY[d.theology]}）`))));
  const sc = x.org?.scripture ? c.wcde?.letters?.books?.[x.org.scripture] : null;
  out.push(det("教団", noHead(table(["項目", "内容"], [...rows.filter((r) => r.path.startsWith("org.")).map((r) => [r.ja, r.value + (r.fixed ? "（固定）" : "")]), ["聖典", sc ? `「${sc.title}」（${c.languages?.[sc.langId]?.name ?? "—"}で記された）` : "なし（口伝え）"]]))));
  const holy = x.sites?.holy ?? [], pil = x.sites?.pilgrimRoutes ?? [];
  out.push(det("聖地・巡礼・儀礼", noHead(table(["項目", "内容"], [["聖地", holy.length ? `${holy.length}か所` : "—"], ["巡礼路", pil.length ? `${pil.length} 本の街道` : d.precepts.includes("pilgrimage") ? "（まだ無い）" : "巡礼の義務なし"], ["祭日", (x.sites?.festivals ?? []).map((f) => `${f.month}月の${FESTIVAL[f.kind]}`).join("・") || "—"]]))));
  if (x.origin) out.push(h("div", { class: "n" }, `${ORIGIN_TYPE[x.origin.type] ?? x.origin.type}（災厄「${c.wcde?.catastrophes?.find((k) => k.id === x.origin.catastropheId)?.name ?? "—"}」のあとに生まれた）${x.noSchism ? "・分派しない" : ""}`));
  if (x.schism) out.push(h("div", { class: "n" }, `分かれた原因: ${schismCauseJa(x.schism.cause)}（親から変わった項目: ${x.schism.changed.join("・")}）`));
  if (x.mixed && x.parents) out.push(h("div", { class: "n" }, `混淆: ${x.parents.map((id) => c.religions[id]?.name ?? id).join(" と ")} から生まれた`));
  return out;
}
/** 創造主の編集欄。fire(path, value) が creator.religion.set を呼ぶ */
export function doctrineEditor(x, fire) {
  const d = x.doctrine; if (!d) return null; const out = [];
  for (const [path, ja, tbl] of FIELD_SPECS) {
    const cur = path.startsWith("org.") ? x.org?.[path.slice(4)] : d[path];
    if (tbl) { const sel = h("select", { id: `de-${path}` }, h("option", { value: "auto" }, "自動（固定しない）"), ...Object.entries(tbl).map(([k, v]) => h("option", { value: k, ...(k === cur ? { selected: "" } : {}) }, v))); sel.onchange = () => fire(path, sel.value); out.push(h("label", { class: "rowb" }, ja, sel)); }
    else { const inp = h("input", { id: `de-${path}`, type: "number", step: path === "org.ranks" ? "1" : "0.05", min: path === "org.ranks" ? "1" : "0", max: path === "org.ranks" ? "5" : "1", value: String(cur ?? "") }); inp.onchange = () => fire(path, inp.value === "" ? "auto" : Number(inp.value)); out.push(h("label", { class: "rowb" }, ja, inp)); }
  }
  const box = h("div", { class: "rowb" }); for (const [k, ja] of Object.entries(PRECEPTS)) { const cb = h("input", { type: "checkbox", id: `de-p-${k}`, ...(d.precepts.includes(k) ? { checked: "" } : {}) }); cb.onchange = () => fire(`precepts.${k}`, cb.checked); box.append(h("label", {}, cb, ja, " ")); }
  out.push(h("div", { class: "n" }, "戒律"), box); return h("details", { class: "dt-sec" }, h("summary", {}, "教義を編集（創造主）"), ...out, h("div", { class: "n" }, "編集した項目は固定され、分派や自動の変化で上書きされません。「自動」を選ぶと固定を外します。"));
}
