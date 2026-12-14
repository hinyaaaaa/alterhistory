// v7.9: 画面の閉じ方（Esc・×・国の詳細から開いた技術）と、保存ファイルの読み込み失敗の表示（alert でなくアプリ内）
import { launch, reporter, root } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const { check, done } = reporter();
const { browser, page } = await launch({ width: 1280, height: 853 });
await page.goto("file://" + root + "/index.html"); await page.waitForSelector("#v6-root");
await check("開始画面から世界を作れる（先に進める状態になる）", async () => { await page.getByText("新しい世界").first().click(); await page.waitForTimeout(400); });
// 読み込みの失敗: 壊れたファイルを渡すと、alert ではなくダイアログが出て、理由が書かれる
let alerted = false; page.on("dialog", async (d) => { alerted = true; await d.dismiss(); });
await check("壊れた保存ファイルは、アプリ内のダイアログで理由を示す（alert を使わない）", async () => {
  writeFileSync("/tmp/broken.ahw", "これは保存ファイルではない");
  await page.goto("file://" + root + "/index.html"); await page.waitForSelector("#v6-root");
  const inp = page.locator("#loadfile"); if (!(await inp.count())) throw new Error("読み込み欄がない");
  await inp.setInputFiles("/tmp/broken.ahw"); await page.waitForSelector("#load-fail", { timeout: 8000 });
  const t = await page.locator("#load-fail").innerText(); if (!/broken\.ahw/.test(t) || t.length < 20) throw new Error("理由が出ていない: " + t);
  if (alerted) throw new Error("alert が出た"); await page.click("#load-fail-close");
});
await browser.close(); done();
