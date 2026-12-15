/* かんたんデータベース：本物の画面（index.html）を、google.script.run を模擬のGoogle（Code.gs）につないで試す
   ・電波なしで入力 → 画面を閉じて開き直す → 電波が戻ると自動で届く
   ・2つの画面で同時に直しても両方残る ・削除→元に戻す ・照合とメモ ・No.が変わらない ・CSV書き出し */
"use strict";
const path = require("path"), fs = require("fs"), assert = require("assert");
const { chromium } = require("playwright");
const { makeGas } = require("../gas/fakegas.js");
const HTML = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const g = makeGas([path.join(__dirname, "Code.gs")]); g.ctx.setup();
const net = { offline: false };
const SHIM = `(function(){var c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)window.__lastDl=this.download;return c.apply(this,arguments)}})();window.google={script:{run:(function mk(s,f){return {withSuccessHandler:function(x){return mk(x,f)},withFailureHandler:function(x){return mk(s,x)},
  api:function(m,a){window.__gas(m,JSON.stringify(a)).then(function(r){if(r===null)f&&f(new Error('NetworkError: Connection failure'));else s&&s(r)})}}})()}};`;
const serverRecs = () => JSON.parse(g.ctx.api("load", [])).data.records;
let n = 0;
const ok = (name) => { n++; console.log("✔ " + name); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1100, height: 900 } });
  await ctx.exposeFunction("__gas", async (m, a) => { await new Promise((r) => setTimeout(r, 30)); if (net.offline) return null; return g.ctx.api(m, JSON.parse(a)); });
  await ctx.addInitScript(SHIM);
  await ctx.route("**/*", (r) => { const u = r.request().url(); if (u.startsWith("http://kdb.test/")) return r.fulfill({ contentType: "text/html", body: HTML }); return r.abort(); });
  const errs = [];
  const open = async () => { const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept()); await p.goto("http://kdb.test/"); await p.waitForFunction(() => /保存済み/.test(document.querySelector("#stt").textContent)); return p; };
  const add = async (p, name, tel) => { await p.click('nav [data-v="form"]'); await p.fill("#i_f0", name); if (tel) await p.fill("#i_f3", tel); await p.click("#sbtn"); };
  const settle = (p) => p.waitForFunction(() => window.__kdb.Q.length === 0 && /保存済み/.test(document.querySelector("#stt").textContent), null, { timeout: 15000 });

  const A = await open();
  // 必須チェック
  await A.click("#sbtn"); assert.match(await A.textContent("#ferr"), /氏名/); ok("必須の項目が空なら保存しない");
  await add(A, "山田 太郎", "0312345678"); await add(A, "佐藤 花子"); await add(A, "鈴木 一郎");
  await settle(A);
  assert.deepStrictEqual(serverRecs().map((r) => r.no).sort(), [1, 2, 3]);
  assert.strictEqual(serverRecs().find((r) => r.no === 1).v.f3, "0312345678");
  ok("入力するとGoogleに保存され、No.1〜3が付く");

  // 電波なしで入力 → 開き直しても残る → 電波が戻ると届く
  net.offline = true;
  await add(A, "電波なし 一号"); await add(A, "電波なし 二号");
  await A.waitForFunction(() => /未送信 2件/.test(document.querySelector("#stt").textContent), null, { timeout: 10000 });
  await A.close();
  const A2 = await ctx.newPage(); A2.on("pageerror", (e) => errs.push(e.message)); A2.on("dialog", (d) => d.accept());
  await A2.goto("http://kdb.test/");
  await A2.click('nav [data-v="list"]');
  await A2.waitForFunction(() => document.querySelector("#tbl").textContent.includes("電波なし 二号"));
  assert.match(await A2.textContent("#tbl"), /送信待ち/);
  ok("電波がないときの入力は、画面を閉じて開き直しても端末に残っている");
  net.offline = false;
  await A2.evaluate(() => window.dispatchEvent(new Event("online")));
  await settle(A2);
  assert.strictEqual(serverRecs().length, 5);
  assert.deepStrictEqual(serverRecs().map((r) => r.no).sort((a, b) => a - b), [1, 2, 3, 4, 5]);
  ok("電波が戻ると自動で送られ、二重にならない");

  // 2つの画面で同時に直す（別々の項目）
  const B = await open();
  const id1 = serverRecs().find((r) => r.no === 1).id;
  await A2.click(`[data-e="${id1}"]`); await A2.fill("#i_f1", "山田商事"); await A2.click("#sbtn");
  await B.click('nav [data-v="list"]'); await B.click(`[data-e="${id1}"]`); await B.fill("#i_f2", "yamada@example.jp"); await B.click("#sbtn");
  await settle(A2); await settle(B);
  const r1 = serverRecs().find((r) => r.no === 1);
  assert.strictEqual(r1.v.f1, "山田商事"); assert.strictEqual(r1.v.f2, "yamada@example.jp"); assert.strictEqual(r1.v.f0, "山田 太郎");
  ok("2つの画面で別々の項目を直しても、両方の変更が残る");
  await B.evaluate(() => window.__kdb.poll()); await B.waitForFunction(() => document.querySelector("#tbl").textContent.includes("山田商事"));
  ok("ほかの画面の変更が読み直しで届く");

  // 削除 → No. は詰まらない → 元に戻す
  const id2 = serverRecs().find((r) => r.no === 2).id;
  await A2.click('nav [data-v="list"]'); await A2.click(`[data-d="${id2}"]`); await settle(A2);
  assert.strictEqual(serverRecs().find((r) => r.no === 2).del, 1);
  await A2.click('nav [data-v="check"]'); await A2.selectOption("#cmode", "all");
  const nos = await A2.$$eval(".ckh b", (bs) => bs.map((b) => b.textContent.trim()));
  assert.deepStrictEqual(nos, ["No.1", "No.3", "No.4", "No.5"]);
  ok("削除しても No. は振り直されない（紙の番号とずれない）");
  await A2.click('nav [data-v="list"]'); await A2.click("#trashBtn"); await A2.click(`[data-r="${id2}"]`); await settle(A2);
  assert.ok(!serverRecs().find((r) => r.no === 2).del);
  ok("ゴミ箱から元に戻せる");

  // 照合：連打・要確認のメモ
  await A2.click('nav [data-v="check"]');
  const id3 = serverRecs().find((r) => r.no === 3).id;
  for (let i = 0; i < 5; i++) await A2.click(`.ckb[data-id="${id3}"] [data-c="ok"]`);   // 5回押す＝一致
  await A2.click(`.ckb[data-id="${id1}"] [data-c="ng"]`);
  await A2.fill(`.ckm[data-id="${id1}"]`, "電話番号が紙と違う"); await A2.press(`.ckm[data-id="${id1}"]`, "Tab");
  await settle(A2);
  const s3 = serverRecs().find((r) => r.no === 3), s1 = serverRecs().find((r) => r.no === 1);
  assert.strictEqual(s3.ck, "ok"); assert.strictEqual(s1.ck, "ng"); assert.strictEqual(s1.ckm, "電話番号が紙と違う");
  assert.strictEqual(await A2.textContent("#pok"), "1"); assert.strictEqual(await A2.textContent("#png"), "1");
  ok("照合の連打は最後の状態で保存・要確認の理由をメモできる");

  // 要確認だけの書き出し
  await A2.selectOption("#cshow", "ng");
  const [dl] = await Promise.all([A2.waitForEvent("download"), A2.click("#cexport")]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  assert.ok(csv.startsWith("﻿No.,氏名"), csv.slice(0, 40));
  assert.ok(/\r\n1,山田 太郎,山田商事,yamada@example\.jp,0312345678,.*要確認,電話番号が紙と違う\r\n$/.test(csv), csv);
  assert.match(await A2.evaluate(() => window.__lastDl), /^顧客リスト_要確認_\d{8}\.csv$/);
  ok("要確認だけをCSVで書き出せる（No.・照合メモつき）");

  // CSVを取り込む
  await A2.click('nav [data-v="list"]');
  fs.writeFileSync(path.join(require("os").tmpdir(), "kdb_imp.csv"), "氏名,電話,関係ない列\r\n\"高橋, 次郎\",090-1,x\r\n伊藤,,y\r\n");
  await A2.setInputFiles("#impFile", path.join(require("os").tmpdir(), "kdb_imp.csv"));
  await A2.click("#dlgA button.pri"); await settle(A2);
  assert.ok(serverRecs().some((r) => r.v.f0 === "高橋, 次郎" && r.v.f3 === "090-1"));
  assert.strictEqual(serverRecs().length, 7);
  ok("CSVを取り込める（項目名が合う列だけ）");

  // 項目設計：項目を足すとフォームに出る、ほかの画面にも届く
  await A2.click('nav [data-v="design"]'); await A2.click("#dadd");
  await A2.fill('#dfields .drow:last-child [data-k="n"]', "担当者"); await A2.click("#dsave"); await settle(A2);
  await A2.click('nav [data-v="form"]'); assert.match(await A2.textContent("#fields"), /担当者/);
  await B.evaluate(() => window.__kdb.poll()); await B.click('nav [data-v="form"]');
  await B.waitForFunction(() => document.querySelector("#fields").textContent.includes("担当者"));
  ok("項目設計の変更が保存され、ほかの画面にも届く");

  // スマホの画面で崩れない（スクリーンショットも残す）
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await m.exposeFunction("__gas", async (mm, a) => g.ctx.api(mm, JSON.parse(a)));
  await m.addInitScript(SHIM);
  await m.route("**/*", (r) => r.request().url().startsWith("http://kdb.test/") ? r.fulfill({ contentType: "text/html", body: HTML }) : r.abort());
  const P = await m.newPage(); P.on("pageerror", (e) => errs.push(e.message));
  await P.goto("http://kdb.test/"); await P.waitForFunction(() => /保存済み/.test(document.querySelector("#stt").textContent));
  const out = process.env.KDB_SHOTS;
  for (const v of ["form", "list", "check", "design"]) {
    await P.click(`nav [data-v="${v}"]`);
    const w = await P.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(w <= 390, v + " が横にはみ出す " + w);
    if (out) await P.screenshot({ path: path.join(out, "kdb_" + v + ".png"), fullPage: true });
  }
  ok("スマホの幅で横にはみ出さない");

  assert.deepStrictEqual(errs, []);
  ok("画面のエラーなし");
  await browser.close();
  console.log(`すべて通りました（${n}件）`);
})().catch((e) => { console.log("✘ " + (e.stack || e)); process.exit(1); });
