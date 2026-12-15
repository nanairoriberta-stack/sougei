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
const OUR = { day: 2, vno: 5 }; // 画面で足す行：6/2 伝票5 材料仕入高 / 普通預金(見本銀行) 1,200
const cellOf = (r) => { const a = new Array(44).fill(null); a[0] = new Date(Date.UTC(2026, 5, r[0])); a[1] = r[1];
  if (r[2]) { [3, 4, 5, 6, 7, 8].forEach((c, i) => { a[c] = r[2][i] || null; }); a[15] = a[17] = r[2][6]; }
  if (r[3]) { [18, 19, 20, 21, 22, 23].forEach((c, i) => { a[c] = r[3][i] || null; }); a[30] = a[32] = r[3][6]; a[37] = 9; }
  a[33] = r[4] || null; a[34] = r[5] || null; a[36] = r[6] || null; return a; };

async function fixture(file) {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Sheet1");
  ws.addRow(HEAD);
  ROWS.forEach((r) => { const row = ws.addRow(cellOf(r));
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
  await dlgBtn("仕訳も取り込む"); await settle();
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

  assert.deepStrictEqual(errs, []);
  await browser.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\nかんたんデータベース（仕訳）：${n}件 通りました`);
})().catch((e) => { console.error(e); process.exit(1); });
