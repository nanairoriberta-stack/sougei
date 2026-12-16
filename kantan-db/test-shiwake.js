/* かんたんデータベース：会計ソフトの仕訳（「Excel読込みのための仕訳抽出」の44列）
   ・その形のExcelから入力欄（科目・補助・部門・取引先の選択肢）を作って仕訳を取り込む
   ・画面で1行足す（月日・伝票番号は次の行に残る・補助は選んだ科目のものだけ）
   ・「会計ソフト用Excel」で書き出すと、元のファイルと同じ値・同じ形（文字のコード・日付・金額の書式）になる
   ・借方と貸方が合わない伝票は書き出す前に知らせる
   見本のファイルはここで作る（依頼者の本物の帳簿は入れない） */
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), assert = require("assert");
const { chromium } = require("playwright");
const ExcelJS = require("../pw/node_modules/exceljs");
const { makeGas } = require("../gas/fakegas.js");
const HTML = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const XLSXJS = fs.readFileSync(path.join(__dirname, "../pw/node_modules/xlsx/dist/xlsx.full.min.js"), "utf8");
const g = makeGas([path.join(__dirname, "Code.gs")]); g.ctx.setup();
const serverRecs = () => JSON.parse(g.ctx.api("load", [])).data.records.filter((r) => !r.del);
let n = 0;
const ok = (name) => { n++; console.log("✔ " + name); };

const HEAD = ["月日","伝票番号","証憑番号","借方科目コード","借方科目名","借方補助コード","借方口座名","借方部門コード","借方部門名","借方課税区分","借方事業区分","借方消費税額自動計算か否か","借方軽減税率か否か","借方税率","借方控除割合","借方取引金額","借方消費税等","借方税抜き金額","貸方科目コード","貸方科目名","貸方補助コード","貸方口座名","貸方部門コード","貸方部門名","貸方課税区分","貸方事業区分","貸方消費税額自動計算か否か","貸方軽減税率か否か","貸方税率","貸方控除割合","貸方取引金額","貸方消費税等","貸方税抜き金額","取引先コード","取引先名","取引先の事業者登録番号","元帳摘要","実際の仕入れ年月日表示区分","実際の仕入れ年月日１","実際の仕入れ年月日２","収支区分コード","収支区分名","内訳区分コード","内訳区分名"];
// [日, 伝票, 借方[科目コード,科目名,補助コード,口座名,部門コード,部門名,金額] | null, 貸方 同じ | null, 取引先コード, 取引先名, 摘要]
const ROWS = [
  [1, 1, ["5412", "材料仕入高", "", "", "008", "作業会計", 3300], ["1111", "現金", "02", "作業会計", "008", "作業会計", 3300], "000097", "見本商店", "材料代"],
  [1, 2, ["1216", "工具、器具及び備品", "", "", "002", "生活介護　よめしま", 52800], ["1113", "普通預金", "01", "見本銀行", "", "", 52800], "", "見本電器", "掃除機"],
  [2, 3, ["1113", "普通預金", "02", "見本信金", "", "", 120000], null, "", "", "家賃入金"],
  [2, 3, null, ["4113", "居住費収入", "01", "家賃", "005", "グループホーム", 120000], "", "", "家賃入金"],
  [3, 4, ["2117", "預り金", "01", "源泉所得税", "001", "本部", 69984], ["1113", "普通預金", "01", "見本銀行", "001", "本部", 139968], "000120", "見本税務署", "源泉所得税 納付"],
  [3, 4, ["2117", "預り金", "02", "住民税", "001", "本部", 69984], null, "000120", "見本税務署", ""],
];
// 用紙の形（購入伺・執行伺）の見本：現金の補助（運営会計・作業会計）・事業の部門・補助のある科目
const ROWS2 = [
  [10, 1, ["6114", "備品消耗品費", "01", "消耗品費", "002", "生活介護　よめしま", 500], ["1111", "現金", "01", "運営会計", "", "", 500], "", "見本店", "電池"],
  [11, 2, ["6114", "備品消耗品費", "02", "備品費", "007", "生活介護　かわつ", 9800], ["1111", "現金", "02", "作業会計", "", "", 9800], "", "見本店", "棚"],
  [12, 3, ["1111", "現金", "02", "作業会計", "", "", 3000], ["4112", "事業収益", "01", "生活介護事業収益", "007", "生活介護　かわつ", 3000], "", "", "作品売上"],
  [13, 4, ["6118", "その他の事業費", "01", "雑費", "003", "居宅介護", 200], ["1111", "現金", "01", "運営会計", "", "", 200], "", "", "切手"],
];
const OUR = { day: 2, vno: 5 }; // 画面で足す行：6/2 伝票5 材料仕入高 / 普通預金(見本銀行) 1,200
const cellOf = (r) => { const a = new Array(44).fill(null); a[0] = new Date(Date.UTC(2026, 5, r[0])); a[1] = r[1];
  if (r[2]) { [3, 4, 5, 6, 7, 8].forEach((c, i) => { a[c] = r[2][i] || null; }); a[15] = a[17] = r[2][6]; }
  if (r[3]) { [18, 19, 20, 21, 22, 23].forEach((c, i) => { a[c] = r[3][i] || null; }); a[30] = a[32] = r[3][6]; a[37] = 9; }
  a[33] = r[4] || null; a[34] = r[5] || null; a[36] = r[6] || null; return a; };

async function fixture(file, rows = ROWS) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Sheet1");
  ws.addRow(HEAD);
  rows.forEach((r) => { const row = ws.addRow(cellOf(r));
    row.eachCell({ includeEmpty: true }, (c, i) => { const col = i - 1;
      c.numFmt = col === 0 ? "yyyy/mm/dd;@" : col === 1 || col === 37 ? "0_ " : [15, 17, 30, 32].includes(col) ? "#,##0" : "@"; }); });
  await wb.xlsx.writeFile(file);
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kdb-shw-")), src = path.join(dir, "Excel読込みのための仕訳抽出_見本.xlsx");
  await fixture(src);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1100, height: 900 } });
  await ctx.exposeFunction("__gas", async (m, a) => g.ctx.api(m, JSON.parse(a)));
  await ctx.addInitScript(`window.google={script:{run:(function mk(s,f){return {withSuccessHandler:function(x){return mk(x,f)},withFailureHandler:function(x){return mk(s,x)},api:function(m,a){window.__gas(m,JSON.stringify(a)).then(function(r){s&&s(r)})}}})()}};`);
  await ctx.route("**/*", (r) => { const u = r.request().url();
    if (u.startsWith("http://kdb.test/")) return r.fulfill({ contentType: "text/html", body: HTML });
    if (u === "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js") return r.fulfill({ contentType: "text/javascript", body: XLSXJS });
    return r.abort(); });
  const errs = [];
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.goto("http://kdb.test/");
  const settle = () => p.waitForFunction(() => window.__kdb.Q.length === 0 && /保存済み/.test(document.querySelector("#stt").textContent), null, { timeout: 15000 });
  await settle();
  const dlgBtn = (t) => p.click(`#dlgA button:text-is("${t}")`);

  // 1) 会計ソフトのExcelから入力欄を作り、仕訳も取り込む
  await p.click('nav [data-v="design"]');
  await p.setInputFiles("#shwFile", { name: path.basename(src), mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: fs.readFileSync(src) });
  await p.waitForSelector("#dlg[open]"); assert.match(await p.textContent("#dlgB"), /6行/);
  await dlgBtn("借方・貸方の形で仕訳も取り込む"); await settle();
  const sch = JSON.parse(g.ctx.api("load", [])).data.schema;
  assert.strictEqual(sch.kind, "shiwake");
  const F = Object.fromEntries(sch.fields.map((f) => [f.r, f]));
  assert.ok(F.dacc.o.split("\n").includes("1216 工具、器具及び備品"), "読点の入った科目も1つの選択肢");
  assert.ok(F.dsub.o.split("\n").includes("02 作業会計【現金】"));
  assert.ok(F.ddep.o.split("\n").includes("002 生活介護　よめしま"));
  assert.ok(F.party.o.split("\n").includes("000097 見本商店") && F.party.o.split("\n").includes("見本電器"));
  assert.strictEqual(serverRecs().length, 6);
  const r4 = serverRecs().find((r) => r.v[F.vno.id] === "4" && r.v[F.cacc.id]);
  assert.strictEqual(r4.v[F.amt.id], "69984"); assert.strictEqual(r4.v[F.camt.id], "139968");
  ok("会計ソフトのExcelから仕訳の入力欄（科目・補助・部門・取引先の選択肢）を作り、仕訳を取り込む");

  // 2) 画面で1行足す：補助は選んだ科目のものだけ・月日と伝票番号は次の行に残る
  await p.click('nav [data-v="form"]');
  await p.fill(`#i_${F.date.id}`, "2026-06-02"); await p.fill(`#i_${F.vno.id}`, String(OUR.vno));
  await p.selectOption(`#i_${F.dacc.id}`, "5412 材料仕入高");
  await p.selectOption(`#i_${F.cacc.id}`, "1111 現金");
  const subs = await p.$$eval(`#i_${F.csub.id} option`, (os) => os.map((o) => o.value).filter(Boolean));
  assert.deepStrictEqual(subs, ["02 作業会計【現金】"]);
  await p.selectOption(`#i_${F.cacc.id}`, "1113 普通預金");
  assert.deepStrictEqual(await p.$$eval(`#i_${F.csub.id} option`, (os) => os.map((o) => o.value).filter(Boolean)), ["01 見本銀行【普通預金】", "02 見本信金【普通預金】"]);
  await p.selectOption(`#i_${F.csub.id}`, "01 見本銀行【普通預金】");
  await p.fill(`#i_${F.amt.id}`, "1200"); await p.fill(`#i_${F.party.id}`, "000097 見本商店"); await p.fill(`#i_${F.memo.id}`, "画面から");
  await p.click("#sbtn");
  assert.strictEqual(await p.inputValue(`#i_${F.date.id}`), "2026-06-02"); assert.strictEqual(await p.inputValue(`#i_${F.vno.id}`), "5");
  assert.strictEqual(await p.inputValue(`#i_${F.dacc.id}`), "");
  await settle(); assert.strictEqual(serverRecs().length, 7);
  ok("画面で仕訳を入れる（補助は選んだ科目のものだけ・月日と伝票番号は次の行に残る）");

  // 3) 会計ソフト用Excelで書き出す → 元のファイルと同じ値・同じ形
  await p.click('nav [data-v="list"]');
  await p.waitForSelector("#xacc:not([hidden])");
  await p.click("#xacc"); await p.waitForSelector("#dlg[open]");
  assert.strictEqual(await p.inputValue("#axf"), "2026-06-01"); assert.strictEqual(await p.inputValue("#axt"), "2026-06-30");
  const [dl] = await Promise.all([p.waitForEvent("download"), dlgBtn("書き出す")]);
  const out = path.join(dir, "out.xlsx"); await dl.saveAs(out);
  assert.match(await p.textContent("#xmsg"), /Excel読込みのための仕訳抽出_2026-06\.xlsx/);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(out); const ws = wb.worksheets[0];
  assert.strictEqual(ws.name, "Sheet1");
  assert.deepStrictEqual(ws.getRow(1).values.slice(1), HEAD); assert.strictEqual(ws.getCell(1, 1).numFmt, "@");
  const want = ROWS.slice(0, 4).map(cellOf).concat([null], ROWS.slice(4).map(cellOf));
  // 画面で足した行（6/2 伝票5）は 6/2 伝票3 のあと
  const got = []; for (let r = 2; r <= ws.rowCount; r++) { const a = []; for (let c = 1; c <= 44; c++) a.push(ws.getCell(r, c).value ?? null); got.push(a); }
  assert.strictEqual(got.length, 7);
  [0, 1, 2, 3].forEach((i) => assert.deepStrictEqual(got[i], want[i], "行" + (i + 2)));
  [5, 6].forEach((i) => assert.deepStrictEqual(got[i], want[i], "行" + (i + 2)));
  const mine = got[4];
  assert.strictEqual(+mine[0], Date.UTC(2026, 5, 2)); assert.strictEqual(mine[1], 5); assert.strictEqual(mine[3], "5412"); assert.strictEqual(mine[15], 1200);
  assert.strictEqual(mine[18], "1113"); assert.strictEqual(mine[20], "01"); assert.strictEqual(mine[21], "見本銀行");
  assert.strictEqual(mine[30], 1200); assert.strictEqual(mine[37], 9); assert.strictEqual(mine[33], "000097"); assert.strictEqual(mine[34], "見本商店");
  // 書式：日付・伝票番号・金額・文字のコード（先頭の0が残る）
  const c = (r, col) => ws.getCell(r, col + 1);
  assert.strictEqual(c(2, 0).numFmt, "yyyy/mm/dd;@"); assert.strictEqual(c(2, 1).numFmt, "0_ "); assert.strictEqual(c(2, 15).numFmt, "#,##0");
  assert.strictEqual(c(2, 7).numFmt, "@"); assert.strictEqual(typeof c(2, 7).value, "string"); assert.strictEqual(c(2, 7).value, "008");
  assert.strictEqual(c(2, 37).value, 9); assert.strictEqual(c(4, 37).value, null, "借方だけの行は9を入れない");
  ok("会計ソフト用Excel：元のファイルと同じ44列・同じ値・同じ書式（コードは文字のまま・先頭の0も残る）");

  // 4) 借方と貸方が合わない伝票は書き出す前に知らせる
  await p.click('nav [data-v="form"]');
  await p.fill(`#i_${F.date.id}`, "2026-06-03"); await p.fill(`#i_${F.vno.id}`, "9");
  await p.selectOption(`#i_${F.dacc.id}`, "5412 材料仕入高"); await p.fill(`#i_${F.amt.id}`, "500"); await p.click("#sbtn"); await settle();
  await p.click('nav [data-v="list"]'); await p.click("#xacc"); await p.waitForSelector("#dlg[open]");
  await dlgBtn("書き出す");
  await p.waitForFunction(() => /確かめてください/.test(document.querySelector("#dlgT").textContent));
  assert.match(await p.textContent("#dlgB"), /伝票9：借方 500 と貸方 0 が合いません/);
  await dlgBtn("やめて直す");
  ok("借方と貸方が合わない伝票は、書き出す前に知らせる");

  // 5) 購入伺・執行伺の用紙の形で入れる → 会計ソフト用Excel
  const src2 = path.join(dir, "uk.xlsx"); await fixture(src2, ROWS2);
  await p.click('nav [data-v="design"]');
  await p.setInputFiles("#shwFile", { name: "仕訳.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: fs.readFileSync(src2) });
  await p.waitForSelector("#dlg[open]"); await dlgBtn("用紙の形で作る"); await settle();
  const us = JSON.parse(g.ctx.api("load", [])).data.schema, U = Object.fromEntries(us.fields.map((f) => [f.r, f]));
  assert.strictEqual(us.kind, "ukagai");
  assert.deepStrictEqual(U.biz.o.split("\n"), ["生活介護よめしま【002 生活介護　よめしま】", "生活介護かわつ【007 生活介護　かわつ】", "居宅介護【003 居宅介護】", "地域生活支援", "放課後等デイサービス"]);
  assert.deepStrictEqual(U.tek.o.split("\n"), ["運営会計【01 運営会計】", "作業会計【02 作業会計】", "その他"]);
  const accs = U.acc.o.split("\n");
  assert.ok(accs.includes("6114 備品消耗品費／02 備品費") && accs.includes("4112 事業収益／01 生活介護事業収益") && !accs.some((a) => a.startsWith("1111")));
  assert.match(await p.textContent("#dmsg"), /地域生活支援・放課後等デイサービス/);
  ok("会計ソフトのExcelから、購入伺・執行伺の用紙の形の入力欄を作る（事業→部門・適用→現金の補助を名前で合わせる）");

  await p.click('nav [data-v="form"]');
  assert.strictEqual(await p.getAttribute("#fields", "class"), "ukf");
  assert.strictEqual(await p.getAttribute(`[data-seg="${U.kbn.id}"] [data-o="支出"]`, "aria-pressed"), "true");
  assert.strictEqual(await p.getAttribute(`[data-seg="${U.tek.id}"] [data-o="運営会計【01 運営会計】"]`, "aria-pressed"), "true");
  await p.fill(`#i_${U.date.id}`, "2026-11-29");
  const dsb = (k) => p.click(`[data-dstep="${U.date.id}"] [data-ds="${k}"]`);
  await dsb(1); assert.strictEqual(await p.inputValue(`#i_${U.date.id}`), "2026-11-30");
  await dsb(1); assert.strictEqual(await p.inputValue(`#i_${U.date.id}`), "2026-12-01", "月をまたぐ");
  await dsb(0); const td = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
  assert.strictEqual(await p.inputValue(`#i_${U.date.id}`), td, "今日");
  await p.fill(`#i_${U.date.id}`, "2026-12-01"); await dsb(-1); await dsb(-1);
  assert.strictEqual(await p.inputValue(`#i_${U.date.id}`), "2026-11-29", "前の日");
  ok("日付の欄の「今日」と ← →（前の日・次の日）");
  await p.click("#sbtn"); assert.match(await p.textContent("#ferr"), /購入物.*事業.*一金/);
  await p.fill(`#i_${U.item.id}`, "スノーブロワー"); await p.selectOption(`#i_${U.acc.id}`, "6114 備品消耗品費／02 備品費");
  await p.click(`[data-seg="${U.biz.id}"] button:text-is("生活介護よめしま")`);
  await p.fill(`#i_${U.amt.id}`, "17160"); assert.strictEqual(await p.textContent("#ukyen"), "17,160 円");
  await p.fill(`#i_${U.party.id}`, "アマゾン"); await p.click("#sbtn");
  await p.waitForFunction(() => document.querySelector("#ferr").textContent === "");
  await p.click(`[data-seg="${U.kbn.id}"] [data-o="収入"]`);
  assert.strictEqual(await p.getAttribute(`[data-seg="${U.kbn.id}"] [data-o="支出"]`, "aria-pressed"), "false");
  await p.fill(`#i_${U.date.id}`, "2026-11-30"); await p.fill(`#i_${U.item.id}`, "作品売上"); await p.selectOption(`#i_${U.acc.id}`, "4112 事業収益／01 生活介護事業収益");
  await p.click(`[data-seg="${U.biz.id}"] button:text-is("生活介護かわつ")`); await p.click(`[data-seg="${U.tek.id}"] button:text-is("作業会計")`);
  await p.fill(`#i_${U.amt.id}`, "3000"); await p.click("#sbtn"); await settle();
  const ur = serverRecs().filter((r) => r.v[U.item.id]);
  assert.strictEqual(ur.length, 2);
  const sb = ur.find((r) => r.v[U.item.id] === "スノーブロワー").v;
  assert.strictEqual(sb[U.kbn.id], "支出"); assert.strictEqual(sb[U.biz.id], "生活介護よめしま【002 生活介護　よめしま】"); assert.strictEqual(sb[U.tek.id], "運営会計【01 運営会計】");
  await p.click('nav [data-v="list"]');
  const lt = await p.textContent("#tbl"); assert.ok(lt.includes("生活介護よめしま") && !lt.includes("【002"), "一覧には【】の中を出さない");
  ok("用紙と同じ並び（日付・購入物・科目／支出・収入と事業はボタン／一金／適用はボタン／取引先）で入れる");

  await p.click("#xacc"); await p.waitForSelector("#dlg[open]");
  assert.strictEqual(await p.inputValue("#axf"), "2026-11-01"); await p.fill("#axv", "5");
  const [dl2] = await Promise.all([p.waitForEvent("download"), dlgBtn("書き出す")]);
  const out2 = path.join(dir, "out2.xlsx"); await dl2.saveAs(out2);
  const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.readFile(out2); const w2 = wb2.worksheets[0];
  const row = (r) => { const a = []; for (let c = 1; c <= 44; c++) a.push(w2.getCell(r, c).value ?? null); return a; };
  assert.strictEqual(w2.rowCount, 3);
  const e1 = new Array(44).fill(null); e1[0] = new Date(Date.UTC(2026, 10, 29)); e1[1] = 5;
  Object.assign(e1, { 3: "6114", 4: "備品消耗品費", 5: "02", 6: "備品費", 7: "002", 8: "生活介護　よめしま", 15: 17160, 17: 17160, 18: "1111", 19: "現金", 20: "01", 21: "運営会計", 30: 17160, 32: 17160, 34: "アマゾン", 36: "スノーブロワー", 37: 9 });
  const e2 = new Array(44).fill(null); e2[0] = new Date(Date.UTC(2026, 10, 30)); e2[1] = 6;
  Object.assign(e2, { 3: "1111", 4: "現金", 5: "02", 6: "作業会計", 15: 3000, 17: 3000, 18: "4112", 19: "事業収益", 20: "01", 21: "生活介護事業収益", 22: "007", 23: "生活介護　かわつ", 30: 3000, 32: 3000, 36: "作品売上", 37: 9 });
  assert.deepStrictEqual(row(2), e1); assert.deepStrictEqual(row(3), e2);
  assert.strictEqual(w2.getCell(2, 8).numFmt, "@"); assert.strictEqual(w2.getCell(2, 2).numFmt, "0_ ");
  ok("用紙の形の会計ソフト用Excel：支出＝借方 科目・部門／貸方 現金・適用、収入はその逆・伝票番号は日付の順に付ける");

  // 過去のデータ：購入物に打つと過去の購入物と科目が出て、押すと科目に入る
  const ROWS3 = [
    [5, 1, ["6230", "支払手数料", "", "", "", "", 440], ["1111", "現金", "01", "運営会計", "", "", 440], "", "見本銀行", "振込手数料"],
    [6, 2, ["6230", "支払手数料", "", "", "", "", 220], ["1111", "現金", "01", "運営会計", "", "", 220], "", "見本銀行", "振込手数料"],
    [7, 3, ["6231", "その他の管理費", "01", "雑費", "", "", 110], ["1111", "現金", "01", "運営会計", "", "", 110], "", "見本市", "証明書　手数料"],
    [8, 4, ["1111", "現金", "01", "運営会計", "", "", 5000], ["1113", "普通預金", "01", "見本銀行", "", "", 5000], "", "見本銀行", "預金引き出し"],
    [9, 5, ["6116", "燃料費", "", "", "", "", 3000], ["1111", "現金", "01", "運営会計", "", "", 3000], "", "見本石油", "ガソリン代"],
    [2, 6, ["6230", "支払手数料", "", "", "", "", 660], ["1111", "現金", "01", "運営会計", "", "", 660], "", "見本銀行", "口振手数料"],
    [1, 7, ["6230", "支払手数料", "", "", "", "", 550], ["1111", "現金", "01", "運営会計", "", "", 550], "", "見本銀行", "IB手数料"],
    [3, 8, ["6225", "通信運搬費", "", "", "", "", 330], ["1111", "現金", "01", "運営会計", "", "", 330], "", "見本郵便", "送金手数料"],
    [4, 9, ["6221", "会議費", "", "", "", "", 770], ["1111", "現金", "01", "運営会計", "", "", 770], "", "見本会館", "会議 手数料"],
  ];
  const src3 = path.join(dir, "past.xlsx"); await fixture(src3, ROWS3);
  await p.click('nav [data-v="form"]');
  await p.fill(`#i_${U.item.id}`, "手数料");
  await p.waitForSelector("#pastBox [data-past-empty]");
  await p.fill(`#i_${U.item.id}`, "");
  await p.click('nav [data-v="design"]');
  assert.match(await p.textContent("#pmsg"), /まだありません/);
  const xl = { mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  await p.setInputFiles("#pastFile", [{ name: "past.xlsx", ...xl, buffer: fs.readFileSync(src3) }, { name: "uk.xlsx", ...xl, buffer: fs.readFileSync(src2) }]);
  await p.waitForFunction(() => /ファイルを読みました/.test(document.querySelector("#pmsg").textContent), null, { timeout: 15000 });
  assert.match(await p.textContent("#pmsg"), /12行を足しました.*今の過去のデータ：12行（2026年：6月）/);
  const pl = JSON.parse(g.ctx.api("pastList", [])).data;
  assert.strictEqual(pl.length, 12, "現金と預金のあいだ（預金引き出し）は入れない");
  assert.deepStrictEqual(pl.find((a) => a[2] === "作品売上").slice(1, 4), ["収入", "作品売上", "4112 事業収益／01 生活介護事業収益"]);
  await p.setInputFiles("#pastFile", [{ name: "past.xlsx", ...xl, buffer: fs.readFileSync(src3) }]);
  await p.waitForFunction(() => /0行を足しました/.test(document.querySelector("#pmsg").textContent), null, { timeout: 15000 });
  await settle();
  assert.ok(JSON.parse(g.ctx.api("load", [])).data.schema.fields.find((f) => f.r === "acc").o.split("\n").includes("6230 支払手数料"), "過去のデータの科目が科目の選択肢に足される");
  ok("過去のデータ（会計ソフトのExcel）を何ファイルもまとめて読み込む・同じ行は二度入らない");

  await p.click('nav [data-v="form"]');
  assert.ok(await p.isHidden("#pastBox"));
  await p.fill(`#i_${U.item.id}`, "手数料");
  await p.waitForSelector("#pastBox:not([hidden])");
  const items = await p.$$eval("#pastBox li button", (bs) => bs.map((b) => [b.querySelector("b").textContent, b.querySelector("span").textContent]));
  assert.deepStrictEqual(items, [["6230 支払手数料", "4回"], ["6231 その他の管理費／01 雑費", "1回"], ["6221 会議費", "1回"]], "科目のちがう候補を3つまで・回数の合計の多い科目→新しいものが先");
  assert.match(await p.textContent("#pastBox li button small"), /振込手数料・口振手数料・IB手数料.*例：振込手数料・見本銀行・最後 2026\/6\/6・220円/);
  assert.match(await p.textContent("#pastBox"), /ほかの科目が1つ/);
  await p.click("#pastBox li:nth-child(2) button");
  assert.strictEqual(await p.inputValue(`#i_${U.acc.id}`), "6231 その他の管理費／01 雑費");
  assert.ok(await p.isHidden("#pastBox")); assert.strictEqual(await p.inputValue(`#i_${U.item.id}`), "手数料", "購入物はそのまま");
  await p.fill(`#i_${U.item.id}`, "ｽﾉｰ");
  await p.waitForSelector("#pastBox:not([hidden])");
  assert.match(await p.textContent("#pastBox li button"), /6114 備品消耗品費／02 備品費.*スノーブロワー.*このアプリで入力/, "このアプリで入れたデータも候補（半角カナでも）");
  await p.focus(`#i_${U.item.id}`); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter");
  assert.strictEqual(await p.inputValue(`#i_${U.acc.id}`), "6114 備品消耗品費／02 備品費", "キーボードでも選べる");
  await p.fill(`#i_${U.item.id}`, "あいうえお"); await p.waitForSelector("#pastBox:not([hidden])");
  assert.match(await p.textContent("#pastBox"), /合うものはありません/);
  await p.fill(`#i_${U.item.id}`, "ガソリン");
  if (process.env.KDB_SHOTS) await p.screenshot({ path: path.join(process.env.KDB_SHOTS, "past_pc.png"), fullPage: true });
  await p.setViewportSize({ width: 390, height: 800 });
  if (process.env.KDB_SHOTS) await p.screenshot({ path: path.join(process.env.KDB_SHOTS, "past_390.png"), fullPage: true });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "候補が出てもスマホの幅ではみ出さない");
  await p.click("#fclear");
  ok("購入物に打つと過去の購入物と科目が下に出て、押すと科目に入る");

  await p.setViewportSize({ width: 390, height: 800 }); await p.click('nav [data-v="form"]');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "スマホの幅で横にはみ出さない");
  if (process.env.KDB_SHOTS) await p.screenshot({ path: path.join(process.env.KDB_SHOTS, "ukagai_390.png"), fullPage: true });
  await p.setViewportSize({ width: 1100, height: 900 });
  if (process.env.KDB_SHOTS) await p.screenshot({ path: path.join(process.env.KDB_SHOTS, "ukagai_pc.png"), fullPage: true });
  ok("用紙の形の入力画面はスマホの幅でもはみ出さない");

  // 照合：1枚ずつ（紙と同じ並び）・Enter／Backspace・検索・番号でまとめて確認完了／取り消し
  await p.click('nav [data-v="check"]');
  assert.strictEqual(await p.inputValue("#cmode"), "one"); assert.ok(await p.isVisible("#csheet")); assert.ok(!(await p.isVisible("#clist")));
  const total = serverRecs().length;
  await p.fill("#cq", "作品"); await p.waitForTimeout(100);
  assert.match(await p.textContent("#csheet .snav b"), /^1 \/ 1枚目$/);
  const on = await p.$$eval("#csheet .pp-opts span.on", (x) => x.map((e) => e.textContent));
  assert.deepStrictEqual(on, ["収入", "生活介護かわつ", "作業会計"]);
  assert.strictEqual(await p.textContent("#csheet .pp-amt .v"), "3,000"); assert.strictEqual(await p.textContent("#csheet .pp-date"), "2026年11月30日");
  assert.strictEqual(await p.textContent("#csheet .pp-h"), "執行伺");
  const offs = await p.$$eval("#csheet .pp-box .pp-opts:nth-child(2) span:not(.on)", (x) => x.map((e) => e.textContent));
  assert.ok(offs.includes("生活介護よめしま") && offs.includes("放課後等デイサービス"), "選ばなかった事業も紙と同じに並ぶ " + offs);
  if (process.env.KDB_SHOTS) await p.screenshot({ path: path.join(process.env.KDB_SHOTS, "sheet_pc.png"), fullPage: true });
  await p.fill("#cq", ""); await p.waitForTimeout(100); await p.click("#csheet .snav b");
  assert.strictEqual(await p.textContent("#csheet .snav b"), `1 / ${total}枚目`);
  await p.keyboard.press("Enter"); assert.strictEqual(await p.textContent("#csheet .snav b"), `2 / ${total}枚目`);
  await p.keyboard.press("Enter"); assert.strictEqual(await p.textContent("#csheet .snav b"), `3 / ${total}枚目`);
  await p.keyboard.press("Backspace"); assert.strictEqual(await p.textContent("#csheet .snav b"), `2 / ${total}枚目`);
  const id2 = await p.getAttribute("#csheet [data-sheet]", "data-sheet");
  await p.click('#csheet [data-c="oknext"]'); assert.strictEqual(await p.textContent("#csheet .snav b"), `3 / ${total}枚目`);
  await p.keyboard.press("Enter"); assert.strictEqual(await p.textContent("#csheet .snav b"), `4 / ${total}枚目`, "ボタンを押したあともEnterは次へ（ボタンを押し直さない）");
  await settle(); assert.strictEqual(serverRecs().find((r) => r.id === id2).ck, "ok");
  await p.fill("#cq", "2"); await p.keyboard.press("Tab"); await p.waitForTimeout(100);   // 数字だけ＝No.2 も探す
  assert.ok((await p.textContent("#csheet .snav")).includes("No.2"));
  await p.fill("#cq", ""); await p.waitForTimeout(100);
  ok("照合を1枚ずつ紙と同じ並びで見る（Enter＝次・Backspace＝前・検索・確認完了にして次へ）");

  const nos = serverRecs().map((r) => r.no).sort((x, y) => x - y), lo = nos[0], hi = nos[3];
  await p.fill("#rfrom", String(lo)); await p.fill("#rto", "\uFF10".repeat(0) + String(hi).replace(/\d/g, (d) => String.fromCharCode(0xFF10 + +d)));   // 全角でも読む
  let msg = ""; p.on("dialog", (d) => { msg = d.message(); });
  await p.click("#rok"); await settle();
  assert.match(msg, new RegExp(`No\\.${lo}〜No\\.${hi}の3件を確認完了`));
  assert.strictEqual(serverRecs().filter((r) => r.no >= lo && r.no <= hi && r.ck === "ok").length, 4);
  assert.strictEqual(serverRecs().filter((r) => r.ck === "ok").length, 4, "範囲の外は変えない");
  await p.click("#rclr"); await settle();
  assert.strictEqual(serverRecs().filter((r) => r.ck).length, 0, "確認を取り消すと未確認に戻る");
  await p.click('#csheet [data-c="ok"]'); await settle(); assert.strictEqual(serverRecs().filter((r) => r.ck === "ok").length, 1);
  assert.match(await p.textContent('#csheet [data-c="ok"]'), /取り消し/);
  await p.click('#csheet [data-c="ok"]'); await settle(); assert.strictEqual(serverRecs().filter((r) => r.ck).length, 0, "1枚ずつでも確認完了を取り消せる");
  ok("No.〇〜〇番をまとめて確認完了にする・あとから取り消す");

  await p.setViewportSize({ width: 390, height: 800 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "照合もスマホの幅で横にはみ出さない");
  if (process.env.KDB_SHOTS) await p.screenshot({ path: path.join(process.env.KDB_SHOTS, "sheet_390.png"), fullPage: true });
  await p.setViewportSize({ width: 1100, height: 900 });

  assert.deepStrictEqual(errs, []);
  await browser.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\nかんたんデータベース（仕訳）：${n}件 通りました`);
})().catch((e) => { console.error(e); process.exit(1); });
