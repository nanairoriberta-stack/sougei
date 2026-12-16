/* 送迎表のExcel出力：どの版で出したかが、表（一番下の行・印刷の右上）とファイル名に入る */
"use strict";
global.window = {};
const assert = require("assert");
const E = require("./eng.cjs");
// Excelの下の部署の表（2026-12-04〜）を読む：{部署名: {cnt:"13→14", staff:[名前]}}（結合したセルは親だけ）
const staffTable = (ws) => { const out = {};
  const isChild = (c) => c.isMerged && c.master && c.master.address !== c.address;
  ws.eachRow((r, ri) => r.eachCell((c, ci) => { const v = String(c.value || ""), mm = v.match(/^職員 (\d+→\d+)$/); if (!mm || isChild(c)) return;
    let c1 = ci; while (String(r.getCell(c1 + 1).value || "") === v) c1++;
    const names = []; for (let k = ci; k <= c1; k++) { const cc = ws.getRow(ri + 1).getCell(k); if (isChild(cc)) continue; String(cc.value || "").split("\n").filter(Boolean).forEach((x) => names.push(x.replace(/^(早|遅):/, ""))); }
    out[String(r.getCell(1).value || "").replace(/\n/g, "")] = { cnt: mm[1], staff: names }; }));
  return out; };
const deptOf = (t, name) => t[Object.keys(t).find((k) => k.startsWith(name))];
const ExcelJS = require("./pw/node_modules/exceljs");
(async () => {
  const m = E.mergeSeedMaster(null, E.seedMaster());
  const p = E.resolveSeedPattern(m, E.SEED_PATTERNS.mon);
  const sheet = Object.assign(E.emptySheet(), { runs: p.runs, blocks: p.blocks });
  const date = "2026-11-02";
  assert.strictEqual(E.appVerLabel(), "Ver293", "ログイン前（Google版の版が分からない）");
  global.window.SGHost = { me: { version: "2026.10.27f" } };
  const ver = E.appVerLabel(); assert.strictEqual(ver, "Ver293(2026.10.27f)");
  const wb = E.buildWorkbook(ExcelJS, m, sheet, date);
  E.buildWorkbook(ExcelJS, m, sheet, date, { wb, sheetName: "送迎表(ヘルプ車なし)", hideHelpVeh: true, gridOnly: true });
  // いったんファイルにして読み直す（Excelで開ける形か）
  const back = new ExcelJS.Workbook(); await back.xlsx.load(await wb.xlsx.writeBuffer());
  for (const name of ["送迎表", "送迎表(ヘルプ車なし)"]) {
    const ws = back.getWorksheet(name); assert.ok(ws, name);
    const last = ws.getRow(ws.rowCount).getCell(1).value;
    assert.ok(String(last).includes("送迎表 " + ver) && String(last).includes("2026-11-02(月)"), name + " の一番下: " + last);
    assert.ok(ws.headerFooter.oddHeader.includes(ver), name + " の印刷の右上: " + ws.headerFooter.oddHeader);
    console.log(name, "→", last, "／印刷:", ws.headerFooter.oddHeader);
  }
  assert.ok(back.getWorksheet("車両の動き"), "車両の動きのシートはそのまま");
  { // 用紙 A4／A3（2026-11-18 依頼者「エクセル出力の時にA4かA3を選択できるように」）
    assert.strictEqual(back.getWorksheet("送迎表").pageSetup.paperSize, 9, "いつもはA4");
    const w3 = E.buildWorkbook(ExcelJS, m, sheet, date, { paper: "A3" }); E.buildWorkbook(ExcelJS, m, sheet, date, { wb: w3, sheetName: "送迎表(ヘルプ車なし)", hideHelpVeh: true, gridOnly: true, paper: "A3" });
    const b3 = new ExcelJS.Workbook(); await b3.xlsx.load(await w3.xlsx.writeBuffer());
    for (const n of ["送迎表", "送迎表(ヘルプ車なし)", "車両の動き"]) { const ps = b3.getWorksheet(n).pageSetup; assert.strictEqual(ps.paperSize, 8, n + " はA3"); assert.strictEqual(ps.orientation, "landscape"); assert.strictEqual(ps.fitToHeight, 1, n + " 1枚に収める"); }
    assert.ok(E.buildExcelHtml(m, sheet, date, "A3").includes("<x:PaperSizeIndex>8<"), ".xls もA3");
    console.log("用紙 A4／A3 OK"); }
  { // 週間パターン・ヘルプ表にあるのに送迎表に無いヘルプ（2026-11-20 依頼者「黒田の8時のヘルプが送迎表から消えててもエラーとして上がらない」）
    const pk = E.resolveSeedPattern(m, E.SEED_PATTERNS.mon), wd = 1;
    assert.deepStrictEqual(E.missingHelpWarn(m, Object.assign(E.emptySheet(), pk), wd, pk), [], "パターンどおりならなし");
    const noK = (blocks) => blocks.filter((b) => !(b.label === "黒田ヘルプ" && b.time === "8:00"));
    const sh0 = Object.assign(E.emptySheet(), { runs: pk.runs, blocks: noK(pk.blocks) });
    assert.deepStrictEqual(E.missingHelpWarn(m, sh0, wd, pk), ["8:00の「黒田ヘルプ」が送迎表にありません（週間パターンにはあります）"]);
    assert.deepStrictEqual(E.requiredHelpWarn(m, sh0, wd).filter((x) => /黒田/.test(x)), [], "以前の「必須ヘルプ」は夕方の分があると通っていた（だから時刻ごとに見る）");
    const ck = E.collectSheetChecks(E.applyDayDept(m, wd, {}, null, null, "2026-11-02"), sh0, "2026-11-02", pk);
    assert.ok(ck.find((g) => /重大エラー/.test(g.title)).items.some((x) => x.startsWith("8:00の「黒田ヘルプ」が送迎表にありません")), "出力前の確認（Claudeの確認も同じ）の重大エラー");
    // コマだけ消したもの・カレンダーのヘルプキャンセルで消したもの・ヘルプ表だけにあるもの・時刻の書き方の違い
    const sh1 = Object.assign(E.emptySheet(), { runs: pk.runs, blocks: pk.blocks.map((b) => b.label === "黒田ヘルプ" && b.time === "8:00" ? { ...b, noteOnly: true } : b) });
    assert.deepStrictEqual(E.missingHelpWarn(m, sh1, wd, pk), ["8:00の「黒田ヘルプ」はコマだけ消しています（週間パターンにはあります）"]);
    const sh2 = Object.assign({}, sh0, { calApplied: { ev1: { cancelled: [{ id: "x", kind: "help", label: "黒田ヘルプ", time: "8:00" }] } } });
    assert.deepStrictEqual(E.missingHelpWarn(m, sh2, wd, pk), [], "ヘルプキャンセルで消したものは出さない");
    const sh3 = Object.assign(E.emptySheet(), { runs: pk.runs, blocks: pk.blocks.map((b) => b.label === "黒田ヘルプ" && b.time === "8:00" ? { ...b, time: "08:00" } : b) });
    assert.deepStrictEqual(E.missingHelpWarn(m, sh3, wd, pk), [], "08:00 と 8:00 は同じ");
    const m3 = JSON.parse(JSON.stringify(m)); m3.rules = Object.assign({}, m3.rules, { helpBase: [{ label: "井上入浴", time: "10:00", byDay: { 1: "日野" } }] });
    assert.deepStrictEqual(E.missingHelpWarn(m3, Object.assign(E.emptySheet(), pk), wd, null), ["10:00の「井上ヘルプ」が送迎表にありません（ヘルプ表にはあります）"], "ヘルプ表だけにあるもの（名前はそろえる）");
    console.log("無いヘルプの確認 OK"); }
  { // パートさんの本日だけの部署（2026-11-18 依頼者「パートさんも本日のみ部署変更あるときがある」）：Excelの職員の欄は変えた部署に（曜日ごとの部署があっても当日の変更が先）
    const m2 = JSON.parse(JSON.stringify(m)), mi = m2.staff.find((s) => s.name === "三島"), dY = mi.deptId, dT = m2.departments.find((d) => d.name.startsWith("津田")).id;
    mi.deptByDay = { 1: dY };
    const sh = Object.assign({}, sheet, { staffOv: { [mi.id]: { deptId: dT } } });
    const ws = E.buildWorkbook(ExcelJS, E.applyDayDept(m2, 1, sh.staffOv, null, null, date), sh, date).getWorksheet("送迎表");
    const t = staffTable(ws);
    assert.ok(deptOf(t, "嫁島") && deptOf(t, "津田"), "職員の欄 " + Object.keys(t));
    assert.ok(deptOf(t, "津田").staff.includes("三島"), "三島は津田の欄 " + deptOf(t, "津田").staff);
    assert.ok(!deptOf(t, "嫁島").staff.includes("三島"), "嫁島の欄にはいない " + deptOf(t, "嫁島").staff);
    const ws0 = E.buildWorkbook(ExcelJS, E.applyDayDept(m2, 1, {}, null, null, date), sheet, date).getWorksheet("送迎表");
    const t0 = deptOf(staffTable(ws0), "津田").cnt, cnt = (n) => deptOf(t, n).cnt;
    assert.notStrictEqual(cnt("津田"), t0, "津田の人数が変わる " + t0 + " → " + cnt("津田"));
    console.log("パートの本日の部署 OK", t0, "→", cnt("津田")); }
  { // ﾘﾍﾞﾙﾀのみ（2026-11-23 依頼者）：出勤の時刻のマスのいちばん上に「ﾘﾍﾞﾙﾀのみ」、下の部署の職員の欄に出さない。職員のタブ（いつも）・その日の staffOv.libOnly（カレンダー）
    // 部署の表（2026-12-04〜）の職員の名前をすべて
    const deptText = (ws) => "|" + Object.values(staffTable(ws)).flatMap((x) => x.staff).join("|");
    const cellsOf = (ws) => { const out = []; ws.eachRow((r) => r.eachCell((c) => { if (c.isMerged && c.master && c.master.address !== c.address) return; out.push(String(c.value || "")); })); return out; };
    const m4 = JSON.parse(JSON.stringify(m)), yk = m4.staff.find((s) => s.name === "八壁");
    const ws0 = E.buildWorkbook(ExcelJS, E.applyDayDept(m4, 1, {}, null, null, date), sheet, date).getWorksheet("送迎表");
    assert.ok(deptText(ws0).split(/[|\n･・]/).includes("八壁"), "いつもは部署の欄にいる");
    assert.ok(!cellsOf(ws0).some((v) => v.includes("ﾘﾍﾞﾙﾀのみ")), "いつもは出ない");
    for (const [why, mm, sh] of [["職員のタブ", (() => { const x = JSON.parse(JSON.stringify(m4)); x.staff.find((s) => s.id === yk.id).libOnly = true; return x; })(), sheet],
      ["その日だけ", m4, Object.assign({}, sheet, { staffOv: { [yk.id]: { libOnly: true } } })],
      ["勤務「早ﾏﾝｼｮﾝのみ」（ﾘﾍﾞﾙﾀ＝ﾏﾝｼｮﾝ）", m4, Object.assign({}, sheet, { staffOv: { [yk.id]: { start: "6:00", end: "14:00", noRide: true } } })]]) {
      const ws = E.buildWorkbook(ExcelJS, E.applyDayDept(mm, 1, sh.staffOv || {}, null, null, date), sh, date).getWorksheet("送迎表");
      assert.ok(!deptText(ws).split(/[|\n･・]/).includes("八壁"), why + "：部署の欄に出さない " + deptText(ws).slice(0, 200));
      const hit = cellsOf(ws).filter((v) => v.includes("ﾘﾍﾞﾙﾀのみ"));
      assert.strictEqual(hit.length, 1, why + "：ﾘﾍﾞﾙﾀのみのコマが1つ " + JSON.stringify(hit));
      assert.ok(hit[0].startsWith("ﾘﾍﾞﾙﾀのみ"), why + "：マスのいちばん上 " + hit[0]);
      assert.ok(E.buildExcelHtml(E.applyDayDept(mm, 1, sh.staffOv || {}, null, null, date), sh, date).includes("ﾘﾍﾞﾙﾀのみ"), why + "：.xls にも");
    }
    assert.strictEqual(E.libOnlySlot({ start: "8:30", libOnly: true }, null), 8 * 60 + 30, "出勤のマス");
    assert.strictEqual(E.libOnlySlot({ start: "8:30", libOnly: true }, { start: "10:10" }), 10 * 60, "時間を変えた日はその出勤のマス");
    assert.strictEqual(E.libOnlySlot({ start: "8:30", libOnly: true }, { off: true }), null, "休みの日は出さない");
    { const st = m4.staff.find((s) => s.id === yk.id), r0 = sheet.runs.find((r) => r.kind === "meet") || sheet.runs[0];
      assert.ok(E.runWarnings(Object.assign({}, r0, { staffId: yk.id }), Object.assign({}, m4, { staff: m4.staff.map((s) => s.id === yk.id ? { ...s, libOnly: true } : s) }), sheet, 1).some((t) => t.includes("送迎なし")), "ﾘﾍﾞﾙﾀのみの人に便を入れると注意");
      assert.ok(st, "八壁"); }
    console.log("ﾘﾍﾞﾙﾀのみ OK"); }
  // 予備の簡易形式(.xls)
  assert.ok(E.buildExcelHtml(m, sheet, date).includes(ver), ".xls の見出しにも");
  // ファイル名に使う文字（Windowsで使えない文字が入らない）
  assert.ok(!/[\\/:*?"<>|]/.test(ver), "ファイル名に使える");
  { // PM休（12:30まで）の職員：12:00のコマに「退勤」、12:30からは灰色。AM休（13:30から）の職員：13:00までは灰色
    const st1 = m.staff.find((x) => x.name === "八壁"), st2 = m.staff.find((x) => x.name === "日野");
    const dm = E.applyDayDept(m, 1, null, null, null, date);
    const sh2 = Object.assign({}, sheet, { staffOv: { [st1.id]: { end: "12:30" }, [st2.id]: { start: "13:30" } } });
    const wb2 = E.buildWorkbook(ExcelJS, dm, sh2, date); const b2 = new ExcelJS.Workbook(); await b2.xlsx.load(await wb2.xlsx.writeBuffer());
    const ws = b2.getWorksheet("送迎表"); let col1 = 0, col2 = 0, row12 = 0, row1230 = 0, row13 = 0;
    ws.eachRow((row, rn) => row.eachCell((c, cn) => { const v = String(c.value || ""); if (v === st1.name && !col1) col1 = cn; if (v === st2.name && !col2) col2 = cn; /* 上の表の名前の行（下の部署の表にも名前だけのセルがある） */ if (cn === 1 && v === "12:00") row12 = rn; if (cn === 1 && v === "13:00") row13 = rn; }));
    row1230 = row12 + 1;
    assert.ok(col1 && col2 && row12 && row13, "表の位置");
    assert.ok(String(ws.getRow(row12).getCell(col1).value || "").includes("退勤"), "PM休：12:00に退勤");
    const fillOf = (r, c) => ((ws.getRow(r).getCell(c).fill || {}).fgColor || {}).argb;
    assert.strictEqual(fillOf(row1230, col1), "FFF5F5F4", "PM休：12:30からは灰色"); assert.notStrictEqual(fillOf(row12, col1), "FFF5F5F4");
    assert.strictEqual(fillOf(row13, col2), "FFF5F5F4", "AM休：13:00は灰色"); assert.notStrictEqual(fillOf(row13 + 1, col2), "FFF5F5F4", "AM休：13:30から白");
    // 退勤は同じマスのコマのいちばん下。画面で上へ動かした位置（leaveAt）なら上（2026-11-17 依頼者「何時退勤を同一マス内で上下動かせるように」）
    { const sh3 = Object.assign({}, sh2, { blocks: [...(sheet.blocks || []), { id: "bL", kind: "block", time: "12:00", staffId: st1.id, label: "片付け", vehicleId: "" }] });
      const cellOf = async (sh) => { const w = E.buildWorkbook(ExcelJS, dm, sh, date), b = new ExcelJS.Workbook(); await b.xlsx.load(await w.xlsx.writeBuffer()); const x = b.getWorksheet("送迎表"); let c = 0, r = 0; x.eachRow((row, rn) => row.eachCell((cc, cn) => { const v = String(cc.value || ""); if (v === st1.name && !c) c = cn; if (cn === 1 && v === "12:00") r = rn; })); return String(x.getRow(r).getCell(c).value || ""); };
      const c1 = await cellOf(sh3); assert.ok(c1.indexOf("片付け") >= 0 && c1.indexOf("片付け") < c1.indexOf("退勤"), "はじめは下: " + JSON.stringify(c1));
      const c2 = await cellOf(Object.assign({}, sh3, { staffOv: { ...sh3.staffOv, [st1.id]: { end: "12:30", leaveAt: 0 } } })); assert.ok(c2.indexOf("退勤") < c2.indexOf("片付け"), "上へ動かした: " + JSON.stringify(c2));
      const x1 = E.buildExcelHtml(dm, Object.assign({}, sh3, { staffOv: { ...sh3.staffOv, [st1.id]: { end: "12:30", leaveAt: 0 } } }), date); assert.ok(x1.indexOf("退勤") < x1.indexOf("片付け"), ".xls も同じ位置"); }
    console.log("PM休・AM休のExcel OK");
  }
  { // 中抜け（2026-11-05 依頼者）：カレンダーの中抜けの「不在」はコマを出さず灰色。職員のいつもの中抜け（新見 14:00〜16:00）も灰色
    const yk = m.staff.find((x) => x.name === "日野"), ni = m.staff.find((x) => x.name === "新見");
    const dm = E.applyDayDept(m, 1, null, null, null, date);
    const sh4 = Object.assign({}, sheet, { blocks: [...sheet.blocks.filter((b) => b.staffId !== yk.id), { id: "cal_evnk_" + yk.id, kind: "block", time: "13:00", durMin: 60, staffId: yk.id, label: "不在（日野 中抜け）", calId: "evnk" }] });
    const wb4 = E.buildWorkbook(ExcelJS, dm, sh4, date); const b4 = new ExcelJS.Workbook(); await b4.xlsx.load(await wb4.xlsx.writeBuffer());
    const ws = b4.getWorksheet("送迎表"); let cy = 0, cn2 = 0; const rowOf = {};
    ws.eachRow((row, rn) => row.eachCell((c, cn) => { const v = String(c.value || ""); if (v === yk.name && !cy) cy = cn; if (v === ni.name && !cn2) cn2 = cn; if (cn === 1 && /^\d{1,2}:\d{2}$/.test(v)) rowOf[v] = rn; }));
    const fillOf = (r, c) => ((ws.getRow(r).getCell(c).fill || {}).fgColor || {}).argb, val = (r, c) => String(ws.getRow(r).getCell(c).value || "");
    assert.ok(cy && cn2 && rowOf["13:00"] && rowOf["14:00"] && rowOf["15:00"] && rowOf["16:00"], "表の位置 " + JSON.stringify(rowOf));
    assert.strictEqual(fillOf(rowOf["13:00"], cy), "FFF5F5F4", "中抜け（カレンダー）13:00は灰色"); assert.strictEqual(fillOf(rowOf["13:00"] + 1, cy), "FFF5F5F4");
    assert.notStrictEqual(fillOf(rowOf["14:00"], cy), "FFF5F5F4", "14:00から白"); assert.ok(!val(rowOf["13:00"], cy).includes("不在"), "コマの文字は出さない");
    assert.strictEqual(fillOf(rowOf["14:00"], cn2), "FFF5F5F4", "新見さんのいつもの中抜け 14:00は灰色"); assert.strictEqual(fillOf(rowOf["15:00"] + 1, cn2), "FFF5F5F4");
    assert.notStrictEqual(fillOf(rowOf["16:00"], cn2), "FFF5F5F4", "16:00から白"); assert.notStrictEqual(fillOf(rowOf["13:00"] + 1, cn2), "FFF5F5F4");
    assert.ok(E.buildAutoNotes(dm, sh4.blocks).staffNotes.some((l) => l.startsWith("不在（日野 中抜け）")), "特記事項(職員)には残る");
    // 遅番（13:00〜22:00）の人：Excelでも12:30までは灰色（2026-11-10 依頼者）
    { const lt = m.staff.find((x) => x.name === "日野"), m2 = JSON.parse(JSON.stringify(dm)); const t2 = m2.staff.find((x) => x.id === lt.id); t2.start = "13:00"; t2.end = "22:00"; t2.shiftByDay = {};
      const wb5 = E.buildWorkbook(ExcelJS, m2, sheet, date); const b5 = new ExcelJS.Workbook(); await b5.xlsx.load(await wb5.xlsx.writeBuffer());
      const w5 = b5.getWorksheet("送迎表"); let c5 = 0; const r5 = {};
      w5.eachRow((row, rn) => row.eachCell((c, cn) => { const v = String(c.value || ""); if (v === lt.name && !c5) c5 = cn; if (cn === 1 && /^\d{1,2}:\d{2}$/.test(v)) r5[v] = rn; }));
      const f5 = (r) => ((w5.getRow(r).getCell(c5).fill || {}).fgColor || {}).argb;
      assert.strictEqual(f5(r5["12:00"]), "FFF5F5F4", "遅番の人の12:00は灰色"); assert.notStrictEqual(f5(r5["13:00"]), "FFF5F5F4", "13:00から白"); }
    console.log("中抜けのExcel OK");
  }
  { // Excelを取り込んだ日でも、カレンダーから入った分（出勤・退勤の時刻・休み・ヘルプ）はカレンダーが優先（2026-11-06 依頼者「職員の出勤の時間とかうまく変わってない」）
    const C = require("./calsync.js"), T = require("./calcore.js"), S = (n) => m.staff.find((s) => s.name === n).id;
    const dm4 = E.applyDayDept(m, 1, null, null, null, date);
    const ev = (id, title, label, sg, x) => Object.assign({ id, rev: 1, date, endDate: date, allDay: true, title, label, sg: T.normSg(sg) }, x || {});
    const evs = [ev("e1", "春日 15:30早退", "early", { type: "shift", staff: ["春日"], wend: "15:30", reason: "早退" }), ev("e3", "日野 10:00出勤", "late", { type: "shift", staff: ["日野"], wstart: "10:00", reason: "遅刻" }),
      ev("e4", "中村 ヘルプ", "help", { type: "help", users: ["中村"] }, { allDay: false, start: "14:00", end: "15:00" })];
    const sh = C.reconcile(m, Object.assign(E.emptySheet(), { runs: p.runs, blocks: p.blocks }), evs, date);
    sh.blocks.find((b) => b.id.startsWith("cal_e4")).staffId = S("白戸");   // 送迎表でヘルプを白戸に
    const old = JSON.parse(JSON.stringify(sh)); old.staffOv[S("日野")] = { start: "9:00" }; old.staffOv[S("八壁")] = { off: true };   // 前に出したExcel（日野は手で9:00・八壁は手で休み）
    const wb5 = E.buildWorkbook(ExcelJS, dm4, old, date); const b5 = new ExcelJS.Workbook(); await b5.xlsx.load(await wb5.xlsx.writeBuffer());
    const ws5 = b5.getWorksheet("送迎表"), aoa5 = [];
    ws5.eachRow({ includeEmpty: true }, (row, rn) => { const a = []; row.eachCell({ includeEmpty: true }, (c, cn) => { const v = c.value; a[cn - 1] = v && v.richText ? v.richText.map((x) => x.text).join("") : v; }); aoa5[rn - 1] = a; });
    const res = E.importMondayGrid(aoa5, dm4);
    assert.ok(res.staffOv[S("八壁")] && res.staffOv[S("八壁")].off, "休みの職員（列は出さない）は特記事項(職員)の「休み：」から読み戻す");
    assert.ok(!/休み：/.test(res.notesStaff || ""), "「休み：」の行は特記事項に残さない（出力のたびに作り直す）");
    const imp = E.calWinsOverImport(sh, { ...sh, runs: res.runs, blocks: res.blocks, staffOv: res.staffOv });
    const r = C.reconcile(m, imp, evs, date);
    assert.deepStrictEqual(r.staffOv[S("日野")], { start: "10:00" }, "カレンダーの遅刻（10:00出勤）が残る");
    assert.deepStrictEqual(r.staffOv[S("春日")], { end: "15:30" }, "カレンダーの早退");
    assert.ok(r.staffOv[S("八壁")].off, "手で入れた休みも残る");
    const hs = r.blocks.filter((b) => b.time === "14:00" && /中村/.test(b.label || ""));
    assert.ok(hs.length === 1 && hs[0].id.startsWith("cal_e4") && hs[0].staffId === S("白戸"), "カレンダーのヘルプは1つだけ・担当そのまま " + JSON.stringify(hs.map((b) => [b.id, b.staffId, b.label])));
    console.log("import keeps calendar OK");
  }
  { // 出力したExcelを取り込む：車つきのその他予定（例：ケロ／会議）は1つのコマのまま戻る（2026-10-30）
    const yk = m.staff.find((x) => x.name === "八壁"), kero = m.vehicles.find((v) => /ケロ/.test(v.name)) || m.vehicles[0];
    const sh3 = Object.assign({}, sheet, { blocks: [...sheet.blocks, { id: "bk1", kind: "block", time: "13:00", staffId: yk.id, label: "会議", vehicleId: kero.id }] });
    const dm3 = E.applyDayDept(m, 1, null, null, null, date);
    const wb3 = E.buildWorkbook(ExcelJS, dm3, sh3, date); const b3 = new ExcelJS.Workbook(); await b3.xlsx.load(await wb3.xlsx.writeBuffer());
    const ws3 = b3.getWorksheet("送迎表"), aoa = [];
    ws3.eachRow({ includeEmpty: true }, (row, rn) => { const a = []; row.eachCell({ includeEmpty: true }, (c, cn) => { const v = c.value; a[cn - 1] = v && v.richText ? v.richText.map((x) => x.text).join("") : v; }); aoa[rn - 1] = a; });
    const back3 = E.importMondayGrid(aoa, dm3);
    const kb = back3.blocks.filter((b) => b.staffId === yk.id && b.time === "13:00");
    assert.ok(kb.some((b) => b.label === "会議" && b.vehicleId === kero.id), "会議に車が付いて戻る: " + JSON.stringify(kb));
    assert.ok(!back3.blocks.some((b) => b.staffId === yk.id && (b.label === kero.name || /^ケロ/.test(b.label))), "車の名前だけのコマはできない");
    console.log("取り込み：車つきの予定は1つのコマ OK");
    { // 迎えなし・送りなしを分けて出す（2026-11-27 依頼者「送迎なしでひとくくりにされてますが、迎えなし、と、送りなしに分けて表示してほしい」）
      const us = m.users.filter((u) => (u.days || []).includes(1)).slice(0, 3), [a1, a2, a3] = us;
      const sh4 = Object.assign({}, sheet, { noRide: { [a1.id]: { meet: "家族送り" }, [a2.id]: { send: "家族迎え" }, [a3.id]: { meet: "受診後来所", send: "母迎え" } } });
      const wb4 = E.buildWorkbook(ExcelJS, dm3, sh4, date); const b4 = new ExcelJS.Workbook(); await b4.xlsx.load(await wb4.xlsx.writeBuffer());
      const ws4 = b4.getWorksheet("送迎表"), aoa4 = []; let txt = "";
      ws4.eachRow({ includeEmpty: true }, (row, rn) => { const a = []; row.eachCell({ includeEmpty: true }, (c, cn) => { const v = c.value; const s = v && v.richText ? v.richText.map((x) => x.text).join("") : v; a[cn - 1] = s; if (typeof s === "string" && /◆/.test(s)) txt += s + "\n"; }); aoa4[rn - 1] = a; });
      assert.ok(!/◆送迎なし/.test(txt) && /◆迎えなし/.test(txt) && /◆送りなし/.test(txt), "見出しが分かれる " + txt);
      const meetPart = txt.slice(txt.indexOf("◆迎えなし"), txt.indexOf("◆送りなし")), sendPart = txt.slice(txt.indexOf("◆送りなし")).split(/\n\n|\n(?=◆)/)[0];
      assert.ok(meetPart.includes(`${a1.name}(家族送り)`) && meetPart.includes(`${a3.name}(受診後来所)`) && !meetPart.includes(a2.name + "("), "迎えなし " + meetPart);
      assert.ok(sendPart.includes(`${a2.name}(家族迎え)`) && sendPart.includes(`${a3.name}(母迎え)`) && !sendPart.includes(a1.name + "("), "送りなし " + sendPart + " / " + [a1.name, a2.name, a3.name].join(","));
      const back4 = E.importMondayGrid(aoa4, dm3);
      assert.deepStrictEqual([back4.noRide[a1.id], back4.noRide[a2.id], back4.noRide[a3.id]], [{ meet: "家族送り" }, { send: "家族迎え" }, { meet: "受診後来所", send: "母迎え" }], "取り込むと迎えなし・送りなしに戻る");
      console.log("Excel：迎えなし・送りなしを分ける OK"); }
    { // 2026-12-01 依頼者「下の配置をざっくりこういった位置配置に…余白をなるべく作らない」「◆欠席 ○○ 1行開けて ◆迎えなし…」「◆ヘルプも分けて」「◆その他作って」「嫁島・津田を上段、かわつ・あいのてを下段にして左にあつめて」
      const us5 = m.users.filter((u) => (u.days || []).includes(1)), [b1, b2, b3] = us5;
      const dOf = (u) => (dm3.departments.find((d) => d.id === (dm3.users.find((x) => x.id === u.id) || u).deptId) || {}).name;
      const b4 = us5.find((u) => u.id !== b1.id && u.id !== b2.id && dOf(u) && dOf(u) !== dOf(b3));   // ほかの部署の人（部署ごとの枠を確かめる）
      const sh5 = Object.assign({}, sheet, { userAbsent: { [b1.id]: true, [b2.id]: true }, noRide: { [b3.id]: { meet: "家族送り" }, [b4.id]: { meet: "家族送り" } }, notes: "南小は1人で帰る",
        blocks: [...(sheet.blocks || []), { id: "cal_idou1_hold", kind: "block", time: "13:00", durMin: 120, staffId: "__hold__", label: `ヘルプ（移動支援）${b3.name}`, calId: "idou1" }] });
      const wb5 = E.buildWorkbook(ExcelJS, dm3, sh5, date); const b5 = new ExcelJS.Workbook(); await b5.xlsx.load(await wb5.xlsx.writeBuffer());
      const ws5 = b5.getWorksheet("送迎表"), aoa5 = [], cells = [];
      ws5.eachRow({ includeEmpty: true }, (row, rn) => { const a = []; row.eachCell({ includeEmpty: true }, (c, cn) => { const v = c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value; a[cn - 1] = v; if (c.isMerged && c.master && c.master.address !== c.address) return; if (v != null && String(v)) cells.push({ r: rn, c: cn, v: String(v) }); }); aoa5[rn - 1] = a; });
      const nt = cells.filter((x) => x.v.includes("◆")).sort((x, y) => x.c - y.c).map((x) => x.v).join("\n");
      // 2026-12-02（その2）依頼者「枠を分けずに、1行ずつスペースを空けて見やすく」：◆のまとまりの中に「嫁島」→その部署の人→1行あけて「津田」…（部署ごとの枠・色・太い線はなし）
      const ls = nt.split("\n");
      const ai = ls.indexOf("◆欠席");
      assert.ok(ai >= 0 && ls[ai + 1] === dOf(b1) && ls.includes(b1.name), "◆欠席の下に部署の名前と1人1行 " + JSON.stringify(ls.slice(ai, ai + 6)));
      const mi = ls.indexOf("◆迎えなし"), mEnd = ls.findIndex((l, k) => k > mi && l.startsWith("◆")), mz = ls.slice(mi, mEnd < 0 ? undefined : mEnd);
      const d3 = mz.indexOf(dOf(b3)), d4 = mz.indexOf(dOf(b4)), [da, db] = d3 < d4 ? [d3, d4] : [d4, d3];
      assert.ok(da === 1 && db > da && mz[db - 1] === "" && !mz.some((l) => /^【/.test(l)), "◆迎えなしの中に部署の名前が2つ・あいだに1行あける・【】は付けない " + JSON.stringify(mz));
      assert.ok(mz.includes(`${b3.name}(家族送り)`) && mz.includes(`${b4.name}(家族送り)`), "どちらの人も入る");
      const noteH0 = cells.find((x) => x.v === "特記事項(利用者)"), nr = noteH0.r + 1;
      const nrow = []; ws5.getRow(nr).eachCell((c, cn) => { if (cn < noteH0.c || (c.isMerged && c.master && c.master.address !== c.address)) return; nrow.push({ v: String(c.value || ""), fill: c.fill && c.fill.fgColor && c.fill.fgColor.argb, b: c.border || {} }); });
      // 2026-12-03 依頼者「◆欠席や◆送りのタイトルだけ16くらい」「部署名を文字の色を変えて…14くらい」
      const runs = []; ws5.getRow(nr).eachCell((c) => { if (c.value && c.value.richText) runs.push(...c.value.richText); });
      const runOf = (t) => runs.find((x) => x.text.replace(/\n$/, "") === t);
      const hr = runOf("◆欠席"), dr3 = runOf(E.toHankakuKana(dOf(b3))), dr4 = runOf(E.toHankakuKana(dOf(b4))), ur = runOf(b1.name);
      assert.ok(hr && hr.font.size === 16 && ur && ur.font.size === 11, "◆見出しは16・名前は11 " + JSON.stringify([hr, ur]));
      assert.ok(dr3 && dr4 && dr3.font.size === 14 && dr3.font.color && dr4.font.color && dr3.font.color.argb !== dr4.font.color.argb, "部署の名前は14・部署ごとに違う色 " + JSON.stringify([dr3, dr4]));
      assert.ok(nrow.every((x) => !x.fill && !["left", "right", "top", "bottom"].some((k) => x.b[k] && x.b[k].style === "medium")), "部署の色・太い枠は付けない " + JSON.stringify(nrow.map((x) => [x.fill, x.b])));
      assert.ok(/◆ﾍﾙﾌﾟ\n黒田 8:00〜/.test(nt), "◆ヘルプに分ける・「ﾍﾙﾌﾟ」の字は出さない（2026-12-01 依頼者「黒田 8:00〜のように」） " + JSON.stringify(nt.slice(nt.indexOf("◆ﾍﾙﾌﾟ"), nt.indexOf("◆ﾍﾙﾌﾟ") + 60)));
      assert.ok(!/(^|\n)[^\n◆]*ﾍﾙﾌﾟ \d/.test(nt.slice(nt.indexOf("◆ﾍﾙﾌﾟ"))), "ヘルプの行に「ﾍﾙﾌﾟ」の字が残らない");
      assert.ok(/◆その他\n南小は1人で帰る/.test(nt), "◆その他に手で書いた特記事項");
      { // 移動支援はヘルプの一種（2026-12-16 依頼者）：◆ヘルプに「名前(移動支援) 13:00〜15:00」
        const hz = nt.slice(nt.indexOf("◆ﾍﾙﾌﾟ")).split(/\n◆/)[0], oz = nt.split("◆その他")[1] || "";
        assert.ok(hz.split("\n").some((l) => l.includes(E.toHankakuKana(b3.name)) && /移動支援/.test(l) && /13:00〜15:00/.test(l) && !/ﾍﾙﾌﾟ|ヘルプ/.test(l)), "移動支援は◆ヘルプに " + JSON.stringify(hz));
        assert.ok(!/移動支援/.test(oz), "◆その他には出さない " + JSON.stringify(oz)); }
      const helpIn = (nt.split("◆その他")[1] || "").split("\n").some((l) => /ﾍﾙﾌﾟ \d|ヘルプ \d/.test(l));
      assert.ok(!helpIn, "ヘルプは◆その他に入れない");
      // 部署：1行ずつの表（2026-12-04〜 依頼者の見本「利用者｜職員｜配車」）。左の列に部署の名前を縦に、上から 嫁島・津田・川津・あいのて。特記事項(利用者)は右
      const vt = (n) => [...E.toHankakuKana(n)].join("\n");
      const pos = Object.fromEntries(["嫁島", "津田", "川津", "あいのて"].map((n) => [n, cells.find((x) => x.c === 1 && x.v === vt(n))]));
      assert.ok(pos.嫁島 && pos.津田 && pos.川津 && pos.あいのて, "4つの部署 " + JSON.stringify(cells.filter((x) => x.c === 1).map((x) => x.v).slice(-8)));
      assert.ok(pos.嫁島.r < pos.津田.r && pos.津田.r < pos.川津.r && pos.川津.r < pos.あいのて.r, "上から 嫁島・津田・川津・あいのて");
      ["嫁島", "津田", "川津", "あいのて"].forEach((n) => { const hs = cells.filter((x) => x.r === pos[n].r && /^(利用者 \d+名|職員 \d+→\d+|配車)$/.test(x.v)).sort((p, q) => p.c - q.c).map((x) => x.v.split(" ")[0]);
        assert.deepStrictEqual(hs, ["利用者", "職員", "配車"], n + " の見出し（低い行） " + hs); });
      const noteH = cells.find((x) => x.v === "特記事項(利用者)"), sogeiH = cells.find((x) => x.v === "送迎");
      const leftEnd = Math.max(...cells.filter((x) => x.v === "配車").map((x) => x.c));
      assert.ok(noteH && sogeiH && noteH.r === sogeiH.r && noteH.c > leftEnd, "特記事項(利用者)は送迎と同じ段の右");
      ["連絡事項", "特記事項(職員)", "訓練", "パート職員"].map((h) => E.toHankakuKana(h)).forEach((h) => { const x = cells.find((y) => y.v === h); assert.ok(x && x.c >= noteH.c && x.r > noteH.r, h + " は右側の下"); });
      const rowOf2 = (h) => cells.find((y) => y.v === h).r;
      assert.ok(rowOf2(E.toHankakuKana("パート職員")) === pos.あいのて.r, "パート職員はいちばん下の部署の見出しの行（下までそろう）");
      assert.ok(rowOf2(E.toHankakuKana("連絡事項")) > pos.嫁島.r && cells.some((y) => y.r === rowOf2(E.toHankakuKana("連絡事項")) && y.c === 1), "連絡事項などの見出しは部署の見出しの低い行（2026-12-04 依頼者「項目のセルが大きすぎる」）");
      assert.ok((ws5.getRow(rowOf2(E.toHankakuKana("連絡事項"))).height || 0) <= 30, "見出しの行は低い " + ws5.getRow(rowOf2(E.toHankakuKana("連絡事項"))).height);
      // 取り込むと戻る（◆の見出し・列に分かれていても）
      const back5 = E.importMondayGrid(aoa5, dm3);
      assert.ok(back5.userAbsent[b1.id] && back5.userAbsent[b2.id] && back5.noRide[b3.id] && back5.noRide[b3.id].meet === "家族送り", "取り込み：欠席・迎えなし " + JSON.stringify(back5.noRide));
      assert.strictEqual(back5.notes, "南小は1人で帰る", "取り込み：◆その他は手で書いた特記事項に（ヘルプは入れない） ");
      console.log("Excel：下の段の配置・◆見出し OK", nt.split("\n").length, "行"); }
  }
  console.log("excel OK");
})().catch((e) => { console.error(e); process.exit(1); });
// ===== 井上入浴・黒田入浴は同じ時刻の井上ヘルプ・黒田ヘルプにそろえる（2026-10-29） =====
{
 const assert=require('assert'); const E2=require('./eng.cjs');
 assert.strictEqual(E2.canonHelpLabel('井上入浴'),'井上ヘルプ'); assert.strictEqual(E2.canonHelpLabel('黒田入浴ヘルプ'),'黒田ヘルプ');
 assert.strictEqual(E2.canonHelpLabel('黒田入浴'),'黒田ヘルプ'); assert.strictEqual(E2.canonHelpLabel('赤山入浴(津田)'),'赤山入浴(津田)','ほかの人はそのまま');
 const bl=E2.canonHelpBlocks([{kind:'help',label:'井上入浴',time:'17:00'},{kind:'block',label:'黒田入浴',time:'16:00'},{kind:'help',label:'藤井入浴'}]);
 assert.deepStrictEqual(bl.map(b=>b.label),['井上ヘルプ','黒田入浴','藤井入浴']);
 const m0=E2.mergeSeedMaster(null,E2.seedMaster()); const m1=JSON.parse(JSON.stringify(m0));
 m1.rules=Object.assign({},m1.rules,{helpBase:[{label:'井上ヘルプ',time:'17:00',byDay:{1:'井川'}},{label:'井上入浴',time:'17:00',byDay:{1:'近藤',3:'安部・井川'}}]});
 const hb=E2.rulesOf(m1).helpBase; assert.strictEqual(hb.length,1); assert.deepStrictEqual(hb[0].byDay,{1:'井川・近藤',3:'安部・井川'},'ヘルプ表の行もまとまる');
 // 木曜（井上入浴・黒田入浴）のパターンで、2名体制の警告が出ず、Excelにも「井上ヘルプ」で出る
 const p=E2.resolveSeedPattern(m0,E2.SEED_PATTERNS.thu); const sh=Object.assign(E2.emptySheet(),{runs:p.runs,blocks:p.blocks});
 const date='2026-11-05'; const chk=E2.collectSheetChecks(E2.applyDayDept(m0,4,null,null,null,date),sh,date,p);
 assert.ok(!/井上入浴|黒田入浴/.test(JSON.stringify(chk)),'チェックの文に「井上入浴」「黒田入浴」が出ない（藤井入浴などほかの入浴はそのままの名前＝2026-11-04 から車なしのエラーに名前が出る）');
 console.log('help merge OK');
}
// ===== 職員・車両・利用者の一覧は基本の部署の順（嫁島・津田・川津・あいのて・リベ）。同じ部署の中は今までの並び（2026-10-29） =====
{
 const assert=require('assert'); const E3=require('./eng.cjs');
 const m=E3.mergeSeedMaster(null,E3.seedMaster()); const dn=(id)=>(m.departments.find(d=>d.id===id)||{}).name||'';
 const rank=(n)=>["嫁島","津田","川津","あいのて","リベ"].findIndex(x=>n.startsWith(x));
 for(const key of ['users','staff','vehicles']){
  const shuffled=[...m[key]].reverse(); const out=E3.byBaseDept(m,shuffled);
  const rs=out.map(x=>rank(dn(x.deptId))); assert.deepStrictEqual(rs,[...rs].sort((a,b)=>a-b),key+' 部署の順');
  const firstDept=out.filter(x=>x.deptId===out[0].deptId).map(x=>x.id); assert.deepStrictEqual(firstDept,shuffled.filter(x=>x.deptId===out[0].deptId).map(x=>x.id),key+' 部署の中は元の並び');
 }
 // 職員はパートを各部署の下に
 const st=E3.byBaseDept(m,[...m.staff].reverse(),E3.partLast);
 for(const d of m.departments){const xs=st.filter(x=>x.deptId===d.id).map(x=>x.emp==="パート"?1:0);assert.deepStrictEqual(xs,[...xs].sort((a,b)=>a-b),d.name+' パートは下');}
 assert.ok(m.staff.some(x=>x.emp==="パート"),'見本にパートがいる');
 console.log('dept order OK');
}
// ===== PM休・早退：勤務の最後のコマに「退勤」、勤務時間の外は灰色（AM休も）（2026-10-30） =====
{
 const assert=require('assert'); const E4=require('./eng.cjs');
 const s={id:'x',start:'8:30',end:'17:30'};
 assert.strictEqual(E4.earlyLeaveSlot(s,{end:'12:30'},[]),12*60,'PM休(12:30まで)は12:00のコマに退勤');
 assert.strictEqual(E4.earlyLeaveSlot(s,{end:'17:30'},[]),null,'いつもどおりなら出さない');
 assert.strictEqual(E4.earlyLeaveSlot(s,{end:'12:30'},[{staffId:'x',label:'退勤',time:'12:00'}]),null,'もう退勤の予定があれば出さない');
 assert.strictEqual(E4.earlyLeaveSlot(s,{start:'13:30'},[]),null,'AM休は退勤を出さない');
 assert.ok(E4.outOfShiftSlot(s,{end:'12:30'},12*60+30)&&!E4.outOfShiftSlot(s,{end:'12:30'},12*60),'PM休の後は灰色');
 assert.ok(E4.outOfShiftSlot(s,{start:'13:30'},13*60)&&!E4.outOfShiftSlot(s,{start:'13:30'},13*60+30),'AM休の前は灰色');
 // いつもの勤務時間の外も灰色（2026-11-10 依頼者「早番・遅番・ほかの時間外の人も網掛けに」。以前はその日に時間を変えた人だけだった）
 assert.ok(E4.outOfShiftSlot(s,{},7*60)&&E4.outOfShiftSlot(s,{},17*60+30)&&!E4.outOfShiftSlot(s,{},8*60+30)&&!E4.outOfShiftSlot(s,{},17*60),'いつもの勤務時間（8:30〜17:30）の外は灰色・中は白');
 const late={id:'y',start:'13:00',end:'22:00'};
 assert.ok(E4.outOfShiftSlot(late,{},12*60+30)&&!E4.outOfShiftSlot(late,{},13*60),'遅番（13:00〜）は12:30まで灰色');
 console.log('leave slot OK');
}
// ===== 灰色の時間（休み・AM休・PM休）に入ったコマは、出力前の確認で「時間のエラー」（2026-10-30） =====
{
 const assert=require('assert'); const E5=require('./eng.cjs');
 const m=E5.mergeSeedMaster(null,E5.seedMaster()); const date='2026-11-02', wd=1;
 const S=(n)=>m.staff.find(x=>x.name===n); const dm=E5.applyDayDept(m,wd,null,null,null,date);
 const a=S('八壁'), b=S('日野'), c=S('高井');
 const sheet=Object.assign(E5.emptySheet(),{
  staffOv:{[a.id]:{off:true},[b.id]:{start:'13:30'},[c.id]:{end:'12:30'}},
  runs:[{id:'r1',kind:'meet',time:'9:00',staffId:b.id,vehicleId:'',userIds:[],staffRiderIds:[]},{id:'r2',kind:'send',time:'13:00',staffId:b.id,vehicleId:'',userIds:[],staffRiderIds:[]},{id:'r3',kind:'send',time:'12:30',staffId:c.id,vehicleId:'',userIds:[],staffRiderIds:[]},{id:'r4',kind:'meet',time:'12:00',staffId:c.id,vehicleId:'',userIds:[],staffRiderIds:[]}],
  blocks:[{id:'b1',kind:'help',time:'10:00',staffId:a.id,label:'中村ヘルプ'},{id:'b2',kind:'block',time:'15:00',staffId:c.id,label:'会議'},{id:'b3',kind:'block',time:'14:00',staffId:b.id,label:'会議'}]});
 const w=(id)=>E5.runWarnings(sheet.runs.find(r=>r.id===id),dm,sheet,wd).join(' ');
 assert.ok(w('r1').includes('勤務時間外(この日は13:30から出勤)'),'AM休の9:00の便: '+w('r1'));
 assert.ok(w('r2').includes('勤務時間外'),'AM休の13:00の便（13:30より前）: '+w('r2'));
 assert.ok(w('r3').includes('勤務時間外(この日は12:30で退勤)'),'PM休の12:30の便: '+w('r3'));
 assert.ok(!w('r4').includes('勤務時間外'),'PM休の12:00の便はよい: '+w('r4'));
 const bw=E5.offTimeBlockWarn(dm,sheet,wd).join(' / ');
 assert.ok(bw.includes('八壁 10:00【中村ヘルプ】: 休みの職員に入っています'),bw);
 assert.ok(bw.includes('高井 15:00【会議】: 勤務時間外(この日は12:30で退勤)'),bw);
 assert.ok(!bw.includes('日野 14:00'),'AM休の14:00の予定はよい');
 const chk=JSON.stringify(E5.collectSheetChecks(dm,sheet,date,null));
 assert.ok(chk.includes('休みの職員に入っています')&&chk.includes('勤務時間外(この日は12:30で退勤)'),'出力前の確認に出る');
 console.log('off-time check OK');
}
// 男性不在のエラー（2026-11-06 依頼者）：時間ごとの男性のいない区間はエラーにしない。利用者がいるのに一日中男性職員がいない部署だけエラー
{
 const E6=E;   // 同じ版のまま（読み直すと先に走っている出力の試しが混ざる）
 const m=E6.mergeSeedMaster(null,E6.seedMaster()), date='2026-11-02', p=E6.resolveSeedPattern(m,E6.SEED_PATTERNS.mon);
 const sheet=Object.assign(E6.emptySheet(),{runs:p.runs,blocks:p.blocks}), dm=E6.applyDayDept(m,1,null,null,null,date);
 const txt=(g)=>JSON.stringify(g);
 const g1=E6.collectSheetChecks(dm,sheet,date,null);
 assert.ok(!/男性職員不在が許容時間/.test(txt(g1)),'男性のいない区間はエラーにしない');
 // 嫁島の男性職員を全員休みにする → その部署は「一日中男性職員がいません」
 const yome=dm.departments.find((d)=>d.name==='嫁島');
 const ov={}; dm.staff.filter((s)=>s.isMale).forEach((s)=>{ ov[s.id]={off:true}; });
 const g2=E6.collectSheetChecks(dm,Object.assign({},sheet,{staffOv:ov}),date,null), t2=txt(g2);
 assert.ok(t2.includes('嫁島: 利用者がいるのに、一日中男性職員がいません'),'一日中男性がいないときはエラー '+t2.slice(0,300));
 assert.ok(g2.some((g)=>/男性が一日中いない/.test(g.title)),'見出し');
 // 車がどこにいるかの想定のエラー（出発時に○○に居る想定・基地に戻らない・1日の最終位置）は出さない（2026-11-06 依頼者）。以前は月〜金の初期パターンで6件出ていた
 { let n=0; [['mon',1,'2026-11-02'],['tue',2,'2026-11-03'],['wed',3,'2026-11-04'],['thu',4,'2026-11-05'],['fri',5,'2026-11-06']].forEach(([k,wd,d])=>{ const pp=E6.resolveSeedPattern(m,E6.SEED_PATTERNS[k]); const sh=Object.assign(E6.emptySheet(),{runs:pp.runs,blocks:pp.blocks});
   n+=(JSON.stringify(E6.collectSheetChecks(E6.applyDayDept(m,wd,null,null,null,d),sh,d,null)).match(/居る想定|最終位置|基地\(/g)||[]).length; }); assert.strictEqual(n,0,'車の位置の想定のエラーは出さない'); }
 // 職員数の下限・上限のエラーは出さない（2026-11-06 依頼者）：津田（最低3名・上限4名）の職員を全員休みにしても出ない
 { const tsu=dm.departments.find((d)=>d.name==='津田'); assert.ok(tsu&&tsu.staffMin!=null,'津田に下限がある');
   const ov2={}; dm.staff.filter((s)=>s.deptId===tsu.id).forEach((s)=>{ ov2[s.id]={off:true}; });
   const t3=txt(E6.collectSheetChecks(dm,Object.assign({},sheet,{staffOv:ov2}),date,null)); assert.ok(!/下回る|上限\d+名\(駐車/.test(t3),'職員数のエラーは出さない'); }
 console.log('male all-day OK', (g2.find((g)=>/男性が一日中/.test(g.title))||{items:[]}).items[0]);
}
// 紙で確かめる一覧（職員・車・ヘルプ表・利用者・ルール）：罫線つき・A4（職員・利用者は横）・並びは基本の部署の順（2026-10-31）
{
 const assert=require('assert'); const E6=require('./eng.cjs'); const m6=E6.mergeSeedMaster(null,E6.seedMaster());
 const secs=E6.masterPrintSections(m6);
 assert.deepStrictEqual(secs.map(s=>s.key),['staff','vehicles','help','users','rules']);
 const st=secs[0]; const today=new Date().toISOString().slice(0,10);
 assert.strictEqual(st.rows.length,m6.staff.filter(s=>!(s.retireDate&&s.retireDate<=today)).length,'職員は全員（退職した人を除く）');
 assert.deepStrictEqual(st.rows.map(r=>r[1]),E6.byBaseDept(m6,m6.staff.filter(s=>!(s.retireDate&&s.retireDate<=today)),E6.partLast).map(s=>s.name),'画面と同じ並び');
 assert.strictEqual(secs[1].rows.length,m6.vehicles.length); assert.strictEqual(secs[3].rows.length,m6.users.length);
 assert.ok(secs[4].rows.length>0,'ルールも出る');
 const m7=JSON.parse(JSON.stringify(m6)); m7.rules=Object.assign({},m7.rules,{helpBase:[{time:'10:00',label:'井上ヘルプ',byDay:{1:'日野',3:'八壁'}}]});
 const hp=E6.masterPrintSections(m7,['help'])[0]; assert.deepStrictEqual(hp.rows[0].slice(0,4),['10:00','井上ヘルプ','日野',''],'ヘルプ表は時刻・ヘルプ・月〜日');
 assert.ok(E6.buildPrintHtml(m6,['help']).includes('登録がありません'),'空のときもわかる');
 assert.ok(st.land&&secs[3].land&&!secs[1].land,'職員・利用者はA4横');
 const html=E6.buildPrintHtml(m6,['vehicles','rules']);
 assert.ok(/@page\{size:A4 portrait/.test(html)&&/@page land\{size:A4 landscape/.test(html),'A4');
 assert.ok(/th,td\{border:1px solid #000/.test(html),'罫線');
 assert.strictEqual((html.match(/data-print-sec=/g)||[]).length,2,'選んだものだけ');
 assert.ok(html.includes(m6.vehicles[0].name)&&!html.includes('<h1>職員'),'車はあり・職員はなし');
 assert.ok(!E6.buildPrintHtml(Object.assign({},m6,{users:[{id:'x',name:'<b>悪</b>',deptId:'',days:[]}]}),['users']).includes('<b>悪</b>'),'名前の < は文字のまま');
 require('fs').writeFileSync('pw/print_sample.html',E6.buildPrintHtml(m6));
 console.log('print lists OK', secs.map(s=>s.title+s.rows.length).join(' / '));
}
// りんく・ぷれいす版の初期データ（2026-10-31）：部署ぷれいす・車①〜④・職員6名・利用者1〜20。以前の仮の名前は中のIDのまま直す
{
 const assert=require('assert'); const E8=require('./eng.cjs');
 const f=E8.seedMasterLink();
 assert.deepStrictEqual(f.departments.map(d=>d.name),['ぷれいす']);
 assert.deepStrictEqual(f.vehicles.map(v=>v.name),['車①','車②','車③','車④']);
 assert.deepStrictEqual(f.staff.map(s=>s.name),['小瀧','鳥屋尾','石倉','山本','職員1','白戸']);
 assert.deepStrictEqual(f.users.map(u=>u.name),Array.from({length:20},(_,i)=>'利用者'+(i+1)));
 assert.ok(f.users.slice(0,10).every(u=>u.session==='am')&&f.users.slice(10).every(u=>u.session==='pm'),'1〜10は午前・11〜20は午後');
 // 以前の初期データ
 const d='d_old', st=(n)=>({id:'s_'+n,name:n,deptId:d,memo:'仮登録。職員タブで実名・勤務時間・性別に変更してください'});
 const old={departments:[{id:d,name:'りんく・ぷれいす'}],staff:[1,2,3,4,5].map(i=>st('職員'+i)),vehicles:[1,2,3].map(i=>({id:'v'+i,name:'車'+i,deptId:d})),
  users:[...Array.from({length:10},(_,i)=>({id:'a'+i,name:'午前'+(i+1),deptId:d})),...Array.from({length:10},(_,i)=>({id:'p'+i,name:'午後'+(i+1),deptId:d}))]};
 old.staff[3].name='山田';   // 画面で名前を変えた人はそのまま
 const u=E8.upgradeLinkSeed(old);
 assert.ok(u.linkSeed2&&u.departments[0].name==='ぷれいす'&&u.departments[0].id===d,'部署はIDのまま名前だけ');
 assert.deepStrictEqual(u.staff.map(s=>s.id+':'+s.name),['s_職員1:小瀧','s_職員2:鳥屋尾','s_職員3:石倉','s_職員4:山田','s_職員5:職員1',u.staff[5].id+':山本',u.staff[6].id+':白戸'],'IDのまま名前を直し、足りない人を足す');
 assert.ok(u.staff.slice(5).every(s=>s.deptId===d),'足した人もぷれいす');
 assert.deepStrictEqual(u.vehicles.map(v=>v.name),['車①','車②','車③','車④']); assert.strictEqual(u.vehicles[0].id,'v1');
 assert.strictEqual(u.users.find(x=>x.id==='a0').name,'利用者1'); assert.strictEqual(u.users.find(x=>x.id==='p9').name,'利用者20'); assert.strictEqual(u.users.length,20);
 assert.strictEqual(E8.upgradeLinkSeed(u),u,'2回目は何もしない');
 const real={departments:[{id:'x',name:'嫁島'}],staff:[{id:'y',name:'八壁',deptId:'x'}],vehicles:[],users:[]};
 const r2=E8.upgradeLinkSeed(real); assert.deepStrictEqual(r2.staff,real.staff,'ふつうのデータは触らない'); assert.ok(r2.linkSeed2);
 console.log('link seed OK', u.staff.map(s=>s.name).join('・'));
}

// カレンダーのその日の予定 → 特記事項（利用者・職員）・連絡事項。パート職員のPM休・中抜けもパート欄に（2026-11-03 依頼者）
(async () => {
  // 上のテストと同時に動くので、window や読み込みはそのまま使う
  const E9 = require("./eng.cjs"), C9 = require("./calsync.js");
  const m = E9.mergeSeedMaster(null, E9.seedMaster()), date = "2026-11-02";
  const p = E9.resolveSeedPattern(m, E9.SEED_PATTERNS.mon);
  const ev = (id, title, o) => Object.assign({ id, rev: 1, date, endDate: date, allDay: true, title, biz: "seikatsu" }, o || {});
  const evs = [
    ev("e1", "中村 受診後来所", { sg: { type: "user_time", users: ["中村"], meet: "10:30", noMeet: "受診後送り" } }),
    ev("e2", "松浦通院", { allDay: false, start: "10:00", end: "12:00" }),               // TimeTreeから写した予定（利用者の名前）
    ev("e10", "松養生高２女性 現場実習"),                                                   // どちらの名前も無い → 連絡事項
    ev("e3", "中村 歯科", { allDay: false, start: "15:30", end: "16:30" }),             // 利用者の名前が入った予定
    ev("e4", "三島 PM休み", { sg: { type: "staff_off", staff: ["三島"], half: "pm" } }),
    ev("e5", "鳥屋尾 中抜け", { allDay: false, start: "13:00", end: "15:00", sg: { type: "staff_off", staff: ["鳥屋尾"], reason: "中抜け" } }),
    ev("e6", "八壁 研修"),                                                                 // 職員の名前が入った予定
    ev("e7", "森 欠席", { sg: { type: "user_absent", users: ["森"] } }),                  // 欠席は欠席の欄にあるので出さない
    ev("e8", "放デイ 遠足", { biz: "houkago" }),                                          // ほかの事業の予定は出さない
    ev("e9", "消した予定 中村", { deleted: true }),
  ];
  const cn = E9.calNoteLines(m, evs, date, "v1");
  assert.deepStrictEqual(cn.user, ["中村 受診後来所", "松浦通院 10:00〜12:00", "中村 歯科 15:30〜16:30"], JSON.stringify(cn));
  assert.deepStrictEqual(cn.staff, ["三島 PM休み", "八壁 研修", "鳥屋尾 中抜け 13:00〜15:00"], JSON.stringify(cn));
  assert.deepStrictEqual(cn.biz, ["松養生高２女性 現場実習"], "名前の無い予定は連絡事項");
  const sh = C9.reconcile(m, Object.assign(E9.emptySheet(), { runs: p.runs, blocks: p.blocks }), evs, date);
  const an = E9.buildAutoNotes(m, sh.blocks);
  assert.ok(an.staffNotes.some((l) => l.startsWith("不在（鳥屋尾 中抜け）")), "カレンダーから入った不在のコマは職員へ " + JSON.stringify(an.staffNotes));
  assert.ok(!an.bizNotes.some((l) => l.includes("鳥屋尾")), "連絡事項には出さない");
  const wb = E9.buildWorkbook(ExcelJS, m, Object.assign({}, sh, { calNotes: cn }), date);
  const back = new ExcelJS.Workbook(); await back.xlsx.load(await wb.xlsx.writeBuffer());
  const txt = []; back.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => txt.push(String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || ""))));
  const all = txt.join("\n"), has = (s) => assert.ok(all.includes(s), "Excelに「" + s + "」");
  ["中村 受診後来所", "中村 歯科 15:30〜16:30", "三島 PM休み", "八壁 研修", "松浦通院 10:00〜12:00", "松養生高２女性 現場実習"].forEach(has);
  const ms = m.staff.find((s) => s.name === "三島"), mt = m.staff.find((s) => s.name === "鳥屋尾");
  has(`三島 ${ms.start}〜${sh.staffOv[ms.id].end}`);   // PM休はパート欄の退勤が早くなる
  assert.ok(!all.includes("森 欠席"), "欠席は特記事項に出さない");
  // ヘルプの行き先（家以外）は送迎表のコマ（保留）にも特記事項(利用者)にも（2026-11-09 依頼者）
  { const hv = [ev("h1", "園山 ヘルプ（○○病院）", { allDay: false, start: "10:00", end: "11:00", label: "help", sg: { type: "help", staff: [], users: ["園山"], note: "○○病院" } }),
      ev("h2", "中村 ヘルプ", { allDay: false, start: "14:00", end: "15:00", label: "help", sg: { type: "help", staff: [], users: ["中村"], note: "" } })];
    const hn = E9.calNoteLines(m, hv, date, "v1");
    assert.deepStrictEqual(hn.user, [], "カレンダーの行からは出さない（コマから出る＝二重にしない）");
    const hs = C9.reconcile(m, E9.emptySheet(), hv, date), hb = hs.blocks.find((b) => b.calId === "h1");
    assert.ok(hb && hb.note === "○○病院" && hb.staffId === "__hold__", "送迎表のコマに行き先");
    const hw = E9.buildWorkbook(ExcelJS, m, Object.assign({}, hs, { calNotes: hn }), date);
    const hb2 = new ExcelJS.Workbook(); await hb2.xlsx.load(await hw.xlsx.writeBuffer());
    const ht = []; hb2.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => ht.push(String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || ""))));
    const hall = ht.join("\n");
    assert.ok(/園山\(○○病院\)/.test(hall), "Excelの表（保留の列）に行き先 ");
    const an2 = E9.buildAutoNotes(m, hs.blocks);
    assert.deepStrictEqual(an2.userNotes, ["園山（○○病院） 10:00〜", "中村 14:00〜"], "特記事項(利用者)のヘルプに行き先 " + JSON.stringify(an2));
    assert.ok(hall.includes("園山（○○病院） 10:00〜"), "Excelの特記事項にも行き先 " + JSON.stringify(ht.filter((x) => x.includes("病院")))); }
  // カレンダーのメモも送迎表に（2026-11-10 依頼者）：コマの（ ）書き・特記事項の行
  { const mv = [ev("m1", "園山 ヘルプ", { allDay: false, start: "10:00", end: "11:00", label: "help", memo: "車いす\n玄関まで", sg: { type: "help", staff: [], users: ["園山"], note: "○○病院" } }),
      ev("m2", "中村 入浴", { allDay: false, start: "13:00", end: "14:00", label: "uother", users: ["中村"], memo: "着替え持参" }),
      ev("m3", "中村 受診後来所", { memo: "母が送る", sg: { type: "user_time", users: ["中村"], meet: "10:30", noMeet: "受診後送り" } }),
      ev("m4", "三島 研修", { label: "sother", tanto: ["三島"], memo: "松江で" })];
    const ms2 = C9.reconcile(m, E9.emptySheet(), mv, date);
    const b1 = ms2.blocks.find((b) => b.calId === "m1"), b2 = ms2.blocks.find((b) => b.calId === "m2"), b4 = ms2.blocks.find((b) => b.calId === "m4");
    assert.ok(b1 && b1.note === "○○病院・車いす 玄関まで", "ヘルプのコマに行き先とメモ " + JSON.stringify(b1));
    assert.ok(b2 && b2.note === "着替え持参" && b4 && b4.note === "松江で", "その他のコマにメモ " + JSON.stringify([b2, b4]));
    const mn = E9.calNoteLines(m, mv, date, "v1");
    assert.deepStrictEqual(mn.user, ["中村 受診後来所（母が送る）"], "特記事項の行にメモ " + JSON.stringify(mn));
    // 送迎表に載せない利用者その他（noKoma。2026-12-04 依頼者）はコマにならないので、特記事項(利用者)の行に出す
    { const uo = Object.assign(ev("uo1", "中村 入浴", { label: "uother", users: ["中村"] }), { users: ["中村"] });
      assert.ok(!E9.calNoteLines(m, [uo], date, "v1").user.some((l) => l.includes("入浴")), "載せる利用者その他はコマから出る（行には出さない）");
      assert.ok(E9.calNoteLines(m, [Object.assign({}, uo, { noKoma: true })], date, "v1").user.some((l) => l.includes("中村 入浴")), "載せないものは特記事項(利用者)に"); }
    // シフト表から入った予定（sh…）のメモは出さない（2026-11-27 依頼者「このカッコ内の文言はエクセルで表示させないで」）
    const shv = [Object.assign(ev("shm20261102_ab", "宮永 遅番", { label: "shift", tanto: ["宮永"] }), { memo: "シフト表から自動で入った予定です。直すときはシフト表で直してください（ここで直しても、次にシフト表を保存すると戻ります）", sg: { type: "shift", staff: ["宮永"], users: [], wstart: "14:00", wend: "22:00" } })];
    const shn = E9.calNoteLines(m, shv, date, "v1"), allL = [...shn.user, ...shn.staff, ...shn.biz];
    assert.ok(allL.some((x) => /^宮永 遅番/.test(x)) && !allL.some((x) => /シフト表から自動/.test(x)), "シフト表の予定のメモは出さない " + JSON.stringify(allL));
    const an3 = E9.buildAutoNotes(m, ms2.blocks);
    assert.ok(an3.userNotes.includes("中村 入浴（着替え持参） 13:00〜14:00") && an3.staffNotes.includes("三島 研修（松江で）"), "コマから特記事項にメモ " + JSON.stringify(an3)); }
  // 終日の予定から入ったコマ（8:30）は、特記事項に時刻を出さない。コマだけ消しても同じ（2026-11-11 依頼者）。送迎表で別の時刻へ動かしたらその時刻
  { const wv = [ev("w1", "避難訓練", { label: "other", tanto: [] })];
    const ws = C9.reconcile(m, E9.emptySheet(), wv, date), wb0 = ws.blocks.find((b) => b.calId === "w1");
    assert.ok(wb0 && wb0.time === "8:30" && wb0.wholeDay, "終日は8:30のコマ " + JSON.stringify(wb0));
    assert.deepStrictEqual(E9.buildAutoNotes(m, ws.blocks).bizNotes, ["避難訓練"], "時刻なし");
    wb0.noteOnly = true; assert.deepStrictEqual(E9.buildAutoNotes(m, ws.blocks).bizNotes, ["避難訓練"], "コマだけ消しても時刻なし");
    wb0.time = "13:00"; assert.deepStrictEqual(E9.buildAutoNotes(m, ws.blocks).bizNotes, ["避難訓練 13:00〜"], "動かした時刻は出す"); }
  // 2026-11-11 より前に入ったコマ（終日の印なし・コマだけ消したもの）も、保存のときに印が付いて時刻を出さない（2026-11-13 依頼者「コマ消したら時間消えるようになってる？」）
  { const wv = [ev("w2", "八壁ﾘﾍﾞﾙﾀ泊りなし", { label: "other", tanto: [] })];
    const s1 = C9.reconcile(m, E9.emptySheet(), wv, date), old = JSON.parse(JSON.stringify(s1));
    const ob = old.blocks.find((b) => b.calId === "w2"); delete ob.wholeDay; ob.noteOnly = true;
    const nl = (bs) => { const a = E9.buildAutoNotes(m, bs); return [...a.userNotes, ...a.staffNotes, ...a.bizNotes].filter((l) => l.includes("ﾘﾍﾞﾙﾀ")); };
    assert.deepStrictEqual(nl(old.blocks), ["八壁ﾘﾍﾞﾙﾀ泊りなし 8:30〜9:30"], "以前のコマは時刻が出ていた");
    const s2 = C9.reconcile(m, old, wv, date);
    assert.deepStrictEqual(nl(s2.blocks), ["八壁ﾘﾍﾞﾙﾀ泊りなし"], "印が付いて時刻なし " + JSON.stringify(s2.blocks.find((b) => b.calId === "w2")));
    assert.ok(s2.blocks.find((b) => b.calId === "w2").noteOnly, "コマだけ消したまま"); }
  // カレンダーの1日休み「八壁 休み」は、特記事項(職員)の先頭「休み：八壁」と二重にしない（2026-11-13 依頼者）。メモつき・PM休はそのまま
  { const ov = [ev("o1", "八壁 休み", { sg: { type: "staff_off", staff: ["八壁"] } }), ev("o2", "白戸 休み", { memo: "通院", sg: { type: "staff_off", staff: ["白戸"] } }), ev("o3", "三島 PM休み", { sg: { type: "staff_off", staff: ["三島"], half: "pm" } })];
    const os = C9.reconcile(m, E9.emptySheet(), ov, date), on = E9.calNoteLines(m, ov, date, "v1");
    const ow = E9.buildWorkbook(ExcelJS, m, Object.assign({}, os, { calNotes: on }), date);
    const ob = new ExcelJS.Workbook(); await ob.xlsx.load(await ow.xlsx.writeBuffer());
    const ot = []; ob.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => ot.push(String(c.value || ""))));
    const oall = ot.join("\n");
    assert.ok(/休み：[^\n]*八壁/.test(oall), "先頭の休み：に八壁");
    assert.ok(!oall.split("\n").includes("八壁 休み"), "「八壁 休み」は出さない（二重にしない）");
    assert.ok(oall.includes("白戸 休み（通院）") && oall.includes("三島 PM休み"), "メモつきはそのまま・PM休は「三島 PM休み」"); }
  // 特記事項(職員)：早退・遅刻・AM/PM休み・中抜けは種類ごとに1行、休みはいちばん下（2026-12-08 依頼者「休みを下部に　早退やAMPM休みをまとめて　表記を統一」）
  { const part = m.staff.find((x) => x.emp === "パート" && !["三島", "春日", "安部", "日野", "白戸", "八壁"].includes(x.name)), P = part.name;
    const M2 = m.staff.find((x) => x.emp !== "パート" && !x.retireDate && !["三島", "春日", "安部", "日野", "白戸", "八壁"].includes(x.name)).name;   // メモつきのPM休み（2026-12-09）
    const ov = [ev("k1", "八壁 休み", { sg: { type: "staff_off", staff: ["八壁"] } }), ev("k2", P + " 休み", { sg: { type: "staff_off", staff: [P] } }),
      Object.assign(ev("k3", "白戸 12:30早退", { sg: { type: "shift", staff: ["白戸"], wend: "12:30", reason: "早退" } }), { label: "early" }),
      Object.assign(ev("k4", "日野 10:00早退", { sg: { type: "shift", staff: ["日野"], wend: "10:00", reason: "早退" } }), { label: "early" }),
      ev("k5", "三島 PM休み", { sg: { type: "staff_off", staff: ["三島"], half: "pm" } }), ev("k6", "春日 AM休み", { sg: { type: "staff_off", staff: ["春日"], half: "am" } }),
      Object.assign(ev("k7", "安部 10:00出勤（遅刻）", { sg: { type: "shift", staff: ["安部"], wstart: "10:00", reason: "遅刻" } }), { label: "late" }),
      ev("k8", "八壁 研修", { label: "sother", tanto: ["八壁"] }),
      Object.assign(ev("k9", M2 + " PM休み", { sg: { type: "staff_off", staff: [M2], half: "pm" } }), { memo: "13:00まで" })];
    const os = C9.reconcile(m, E9.emptySheet(), ov, date), on = E9.calNoteLines(m, ov, date, "v1");
    const ow = E9.buildWorkbook(ExcelJS, m, Object.assign({}, os, { calNotes: on, notesStaff: "手で書いた連絡" }), date);
    const ob = new ExcelJS.Workbook(); await ob.xlsx.load(await ow.xlsx.writeBuffer());
    const cell = []; ob.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => cell.push(String(c.value || ""))));
    const box = cell.find((v) => v.includes("日野 早退(10:00)"));
    assert.ok(box, "早退の行がある " + JSON.stringify(cell.filter((v) => v.includes("早退"))));
    const L = box.split("\n").map((x) => x.replace(/･/g, "・"));
    console.log("特記事項(職員):", JSON.stringify(L));
    // 2026-12-09 依頼者「PM休みがまとまってないから　まとめて（三島 PM休み／白戸 PM休み／石倉 早退）」：メモつきも同じ種類に・AM/PM休みが先
    const W = ["春日 AM休み", "三島 PM休み", M2 + " PM休み（13:00まで）", "安部 遅刻(10:00)", "日野 早退(10:00)", "白戸 早退(12:30)"];
    W.forEach((x) => assert.ok(L.includes(x), "職員ごとに1行 " + x));
    for (let i = 1; i < W.length; i++) assert.ok(L.indexOf(W[i - 1]) < L.indexOf(W[i]), "AM・PM・遅刻・早退(時刻の順) の順 " + W[i]);
    assert.ok(L.indexOf("手で書いた連絡") < L.indexOf(W[0]), "ほかの行が上");
    assert.strictEqual(L[L.length - 1], "休み：八壁・" + P, "休みはいちばん下（列の無いパートも）");
    assert.ok(!L.some((x) => /[：:].*・/.test(x) && !/^休み：/.test(x)), "休み以外は種類でまとめない");
    assert.ok(!L.some((x) => /^(白戸 12:30早退|日野 10:00早退|八壁 休み|.* 休み)$/.test(x)), "元の書き方の行は出さない");
    // 取り込み：休みは読み戻す・取り込んだ行で出し直しても二重にならない
    const aoa = []; ob.getWorksheet("送迎表").eachRow({ includeEmpty: true }, (row, rn) => { const a = []; row.eachCell({ includeEmpty: true }, (c, cn) => { const v = c.value; a[cn - 1] = v && v.richText ? v.richText.map((x) => x.text).join("") : v; }); aoa[rn - 1] = a; });
    const res = E9.importMondayGrid(aoa, E9.applyDayDept(m, new Date(date + "T00:00:00").getDay(), null, null, null, date));
    assert.ok(!/休み：/.test(res.notesStaff || ""), "休みの行は取り込みで特記事項に残さない " + JSON.stringify(res.notesStaff));
    assert.ok((res.notesStaff || "").includes("手で書いた連絡"), "手で書いた行は残る");
    { const ow2 = E9.buildWorkbook(ExcelJS, m, Object.assign({}, os, { calNotes: on, notesStaff: String(res.notesStaff || "").replace(/･/g, "・") }), date);
      const ob2 = new ExcelJS.Workbook(); await ob2.xlsx.load(await ow2.xlsx.writeBuffer());
      const c2 = []; ob2.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => c2.push(String(c.value || ""))));
      const L2 = c2.find((v) => v.includes("日野 早退(10:00)")).split("\n").map((x) => x.replace(/･/g, "・"));
      assert.strictEqual(L2.filter((x) => x === "日野 早退(10:00)").length, 1, "取り込んで出し直しても二重にならない " + JSON.stringify(L2)); }
    const hk = m.staff.find((x) => x.name === "八壁"); assert.ok(res.staffOv[hk.id] && res.staffOv[hk.id].off, "休みは読み戻す"); }
  { // ◆迎え変更・◆送り変更（2026-12-09 依頼者「◆送り変更　◆迎え変更も特記事項に入れる事できる？」）
    const us = m.users.filter((u) => (u.days || []).includes(new Date(date + "T00:00:00").getDay()));
    const [u1, u2, u3] = us.map((u) => u.name);
    const ov = [ev("r1", u1 + " 迎え9:30・迎え先実家", { label: "ride", sg: { type: "user_time", users: [u1], meet: "09:30", meetPlace: "実家" } }),
      ev("r2", u2 + " 送り時刻未定・送り先病院", { label: "rsend", sg: { type: "user_time", users: [u2], sendTbd: true, sendPlace: "病院" } }),
      ev("r3", u3 + " 送り15:30", { label: "rsend", sg: { type: "user_time", users: [u3], send: "15:30" } })];
    const os = C9.reconcile(m, E9.emptySheet(), ov, date), on = E9.calNoteLines(m, ov, date, "v1");
    assert.ok(on.user.some((l) => l.startsWith(u1 + " 迎え")), "画面の特記事項の自動の欄には今までどおり出る");
    const ow = E9.buildWorkbook(ExcelJS, m, Object.assign({}, os, { calNotes: on }), date);
    const ob = new ExcelJS.Workbook(); await ob.xlsx.load(await ow.xlsx.writeBuffer());
    const cs = []; ob.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => cs.push(String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || ""))));
    const all = cs.join("\n").replace(/･/g, "・"), K = (x) => (E9.toHankakuKana ? E9.toHankakuKana(x) : x).replace(/･/g, "・");
    const lines = all.split("\n");
    assert.ok(lines.some((l) => /^◆迎え変更/.test(l)) && lines.some((l) => /^◆送り変更/.test(l)), "◆迎え変更・◆送り変更の見出し " + JSON.stringify(lines.filter((l) => l.startsWith("◆"))));
    assert.ok(lines.includes(K(u1 + "(9:30・迎え先：実家)")), "迎え変更の行 " + K(u1) + JSON.stringify(lines.slice(lines.findIndex((l) => l.startsWith("◆迎え変更")), lines.findIndex((l) => l.startsWith("◆迎え変更")) + 8)));
    assert.ok(lines.includes(K(u2 + "(時刻未定・送り先：病院)")) && lines.includes(K(u3 + "(15:30)")), "送り変更の行");
    assert.ok(!lines.some((l) => l.startsWith(K(u1 + " 迎え")) || l.startsWith(K(u3 + " 送り"))), "◆その他に元の行は出さない");
    assert.ok(!lines.includes(K(u3 + "(送15:30)")), "◆利用時間変更と二重にしない");
    console.log("ride change notes OK"); }
  { // 特別休暇（忌引・育休など。2026-11-30 依頼者）：送迎表は休み（列も出さない）、特記事項(職員)に「八壁 特別休暇（忌引）」を残す
    const T = require("./calcore.js"), ov = [ev("t1", "八壁 特別休暇（忌引）", { sg: T.normSg({ type: "staff_off", staff: ["八壁"], toku: true, note: "忌引" }) })];
    assert.ok(ov[0].sg.toku === true && ov[0].sg.note === "忌引", "特別休暇の印が残る");
    const hk = m.staff.find((x) => x.name === "八壁"), os = C9.reconcile(m, E9.emptySheet(), ov, date);
    assert.ok(os.staffOv[hk.id] && os.staffOv[hk.id].off, "送迎表は休み");
    const on = E9.calNoteLines(m, ov, date, "v1"), ow = E9.buildWorkbook(ExcelJS, m, Object.assign({}, os, { calNotes: on }), date);
    const ob = new ExcelJS.Workbook(); await ob.xlsx.load(await ow.xlsx.writeBuffer());
    const ot = []; ob.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => ot.push(String(c.value || "")))); const oall = ot.join("\n");
    assert.ok(oall.includes("八壁 特別休暇（忌引）"), "特記事項(職員)に特別休暇の行"); }
  if (!(mt.offDays || []).includes(1)) has("鳥屋尾"), assert.ok(/鳥屋尾 [^\n]*\(13:00〜15:00不在\)/.test(all), "中抜けはパート欄に（不在）");
  console.log("cal notes OK", cn.user.length, cn.staff.length, cn.biz.length, "/ パート:", (all.match(/三島 [^\n]*/) || [""])[0]);
})().catch((e) => { console.error(e); process.exit(1); });

// ヘルプに車が無いときは出力前の確認でエラー・ヘルプの車にバス（2026-11-04 依頼者）
(async () => {
  const E10 = require("./eng.cjs"), m = E10.mergeSeedMaster(null, E10.seedMaster()), date = "2026-11-02";
  const p = E10.resolveSeedPattern(m, E10.SEED_PATTERNS.mon);
  const st = m.staff.find((s) => s.name === "八壁");
  const blocks = [...p.blocks.map((b) => (b.kind === "help" && !b.vehicleId ? { ...b, vehicleId: "__walk__" } : b)),
    { id: "hb1", kind: "help", time: "14:00", staffId: st.id, label: "中村ヘルプ", vehicleId: "__bus__" },
    { id: "hb2", kind: "help", time: "15:00", staffId: st.id, label: "森ヘルプ", vehicleId: "" },
    { id: "hb3", kind: "help", time: "15:30", staffId: "__hold__", label: "保留のヘルプ", vehicleId: "" },
    { id: "hb4", kind: "help", time: "16:00", staffId: st.id, label: "コマだけ消したヘルプ", vehicleId: "", noteOnly: true }];
  assert.deepStrictEqual(E10.helpNoCarWarn(m, { blocks }), ["八壁 15:00【ヘルプ】森ヘルプ: 車が入っていません(公用車・自車・バス・徒歩から選んでください)"], "車なしのヘルプだけ（保留・コマだけ消したものは除く）");
  const sh = Object.assign(E10.emptySheet(), { runs: p.runs, blocks });
  const wb = E10.buildWorkbook(ExcelJS, m, sh, date);
  const back = new ExcelJS.Workbook(); await back.xlsx.load(await wb.xlsx.writeBuffer());
  const txt = []; back.getWorksheet("送迎表").eachRow((r) => r.eachCell((c) => txt.push(String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || ""))));
  const cell = txt.find((x) => x.includes("[ﾍﾙﾌﾟ]") && x.includes("中村")) || "";   // Excelは半角（[ﾍﾙﾌﾟ] ﾊﾞｽ 中村）
  assert.ok(/ﾊﾞｽ|バス/.test(cell), "Excelのヘルプにバス " + JSON.stringify(cell));
  console.log("help car OK", JSON.stringify(cell));
  { // 利用者が乗っていない車（2026-12-08 依頼者「利用者の乗ってない車があれば、エラーとして最後出るように」）
    const car = m.vehicles[0], u1 = m.users[0], u2 = m.users[1];
    const runs = [{ id: "r1", kind: "meet", time: "08:30", staffId: st.id, vehicleId: car.id, userIds: [] },
      { id: "r2", kind: "send", time: "15:30", staffId: st.id, vehicleId: car.id, userIds: [u1.id] },
      { id: "r3", kind: "send", time: "16:00", staffId: st.id, vehicleId: car.id, userIds: [u2.id] },
      { id: "r4", kind: "meet", time: "09:00", staffId: st.id, vehicleId: "__walk__", userIds: [] },
      { id: "r5", kind: "meet", time: "09:30", staffId: st.id, vehicleId: "", userIds: [] }];
    const w = E10.emptyCarRunWarn(m, { runs, userAbsent: { [u2.id]: true } });
    assert.deepStrictEqual(w.map((x) => x.split(" ")[1].slice(0, 5)), ["08:30", "16:00"], "だれも乗っていない・欠席の人だけの車の便 " + JSON.stringify(w));
    assert.ok(w[0].includes(car.name) && w[0].includes("利用者が乗っていません"), w[0]);
    const g = E10.collectSheetChecks(m, Object.assign(E10.emptySheet(), { runs: p.runs.concat([runs[0]]), blocks: p.blocks }), date, p);
    assert.strictEqual(g[g.length - 1].title, "利用者が乗っていない車", "確認のいちばん最後 " + g.map((x) => x.title).join("/"));
    const fullRuns = p.runs.filter((r) => !((r.kind === "meet" || r.kind === "send") && r.vehicleId && !(r.userIds || []).length));
    assert.ok(!E10.collectSheetChecks(m, Object.assign(E10.emptySheet(), { runs: fullRuns, blocks: p.blocks }), date, p).some((x) => x.title === "利用者が乗っていない車"), "みんな乗っていれば出ない");
    console.log("empty car OK", w[0]); }
})().catch((e) => { console.error(e); process.exit(1); });

// 利用者の休み：別の行・セルではなく、利用者の枠の中に段落を分けて「休み：〇〇」（2026-11-04 依頼者）
(async () => {
  const E11 = require("./eng.cjs"), m = E11.mergeSeedMaster(null, E11.seedMaster()), date = "2026-11-02";
  const p = E11.resolveSeedPattern(m, E11.SEED_PATTERNS.mon);
  const wd = 1, us = m.users.filter((u) => (u.days || []).includes(wd));
  const a = us[0], b = us.find((u) => u.deptId === a.deptId && u.id !== a.id);
  const sh = Object.assign(E11.emptySheet(), { runs: p.runs, blocks: p.blocks, userAbsent: { [a.id]: true, [b.id]: true } });
  { // 2026-12-04〜 部署を1行ずつの表（いつもの形）。2026-12-09〜 休みの人は表に出さない（依頼者「この（休）○○は不要」）
    const wt = E11.buildWorkbook(ExcelJS, m, sh, date), bt = new ExcelJS.Workbook(); await bt.xlsx.load(await wt.xlsx.writeBuffer());
    const cs = []; bt.getWorksheet("送迎表").eachRow((r, ri) => r.eachCell((c, ci) => cs.push({ ri, ci, v: String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || "") })));
    const k2 = (s) => E11.toHankakuKana ? E11.toHankakuKana(s) : s;
    assert.ok(!cs.some((x) => x.v.includes("(休)")), "表の形：(休)名前 は出さない");
    const pres = us.find((u) => u.deptId === a.deptId && !sh.userAbsent[u.id]);
    const ur = cs.find((x) => !x.v.startsWith("◆") && x.v.split("\n").includes(k2(pres.name))).ri;   // 利用者の名前の行
    assert.ok(![a, b].some((u) => cs.some((x) => x.ri === ur && !x.v.startsWith("◆") && x.v.split("\n").includes(k2(u.name)))), "表の形：休みの人は来る人の並びに入れない");
    assert.ok(cs.some((x) => x.v.includes("◆欠席")) && [a, b].every((u) => cs.some((x) => x.v.includes(k2(u.name)) && x.ri !== ur)), "休みの人は特記事項の◆欠席に出る");
    const dn = m.departments.find((d) => d.id === a.deptId).name;
    assert.ok(cs.some((x) => x.ci === 1 && x.v === [...k2(dn)].join("\n")), "表の形：左の列に部署の名前を縦に " + dn);
    assert.ok(cs.some((x) => /^利用者 \d+名$/.test(x.v)) && cs.some((x) => /^職員 \d+→\d+$/.test(x.v)), "表の形：部署ごとの見出し（利用者 N名｜職員 N→N）");
    console.log("dept table OK");
  }
  const wb = E11.buildWorkbook(ExcelJS, m, sh, date, { deptTable: false });   // 以前の形（2つずつの部署）
  const back = new ExcelJS.Workbook(); await back.xlsx.load(await wb.xlsx.writeBuffer());
  const ws = back.getWorksheet("送迎表"), cells = [];
  ws.eachRow((r, ri) => r.eachCell((c, ci) => cells.push({ ri, ci, v: String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || "") })));
  const kana = (s) => E11.toHankakuKana ? E11.toHankakuKana(s) : s;
  const cell = cells.find((x) => x.v.includes("\n\n休み：") && x.v.includes(kana(a.name)) && x.v.includes(kana(b.name)));
  assert.ok(cell, "利用者の枠の中に「休み：」 " + JSON.stringify(cells.filter((x) => x.v.includes("休み")).map((x) => x.v).slice(0, 4)));
  assert.ok(!cell.v.split("休み：")[0].includes(kana(a.name)), "休みの人は来る人の並びに入れない");
  assert.ok(!cells.some((x) => x.v.includes("(車)") || x.v.includes("(ｸﾙﾏ)")), "利用者の名前のあとの「(車)」は出さない（2026-11-05 依頼者）");
  assert.ok(!cells.some((x) => x.ci === 1 && x.v === "休み"), "「休み」の行は無くなった");
  console.log("absent in user cell OK", JSON.stringify(cell.v.slice(-40)));
})().catch((e) => { console.error(e); process.exit(1); });

// 表と「送迎」の間の細い空行（高さ6）は出さない（印刷で上の行の文字を隠すことがあった。2026-11-04 依頼者）
(async () => {
  const E12 = require("./eng.cjs"), m = E12.mergeSeedMaster(null, E12.seedMaster()), p = E12.resolveSeedPattern(m, E12.SEED_PATTERNS.mon);
  const wb = E12.buildWorkbook(ExcelJS, m, Object.assign(E12.emptySheet(), { runs: p.runs, blocks: p.blocks }), "2026-11-02");
  const back = new ExcelJS.Workbook(); await back.xlsx.load(await wb.xlsx.writeBuffer());
  const ws = back.getWorksheet("送迎表"); const thin = [];
  ws.eachRow({ includeEmpty: true }, (r, ri) => { if (r.height != null && r.height < 10) thin.push(ri + ":" + r.height); });
  assert.deepStrictEqual(thin, [], "細い空行が無い");
  let sogeiRow = 0; ws.eachRow((r, ri) => { if (!sogeiRow && String(r.getCell(1).value || "") === "送迎") sogeiRow = ri; });
  assert.ok(sogeiRow > 2 && ws.getRow(sogeiRow - 1).height >= 15 && /\d{1,2}:\d{2}/.test(String(ws.getRow(sogeiRow - 2).getCell(1).value || "")), "「送迎」のすぐ上は表の最後の時間（30分ずつ2行）" + sogeiRow);
  console.log("no thin row OK (送迎は" + sogeiRow + "行目、すぐ上は " + ws.getRow(sogeiRow - 2).getCell(1).value + " の行)");
})().catch((e) => { console.error(e); process.exit(1); });

// Excelの文字が切れないように行の高さを確かめる（2026-11-05 依頼者「文字の下の方が切れることがある」）
(async () => {
  const E13 = require("./eng.cjs"), m = E13.mergeSeedMaster(null, E13.seedMaster()), p = E13.resolveSeedPattern(m, E13.SEED_PATTERNS.mon);
  // 長いメモ（特記事項）と長い名前の予定を入れても、出力したあとにもう一度確かめると直す行が無い（＝もう足りている）
  const long = Array.from({ length: 14 }, (_, i) => `メモ${i + 1} ずっと長い特記事項の文です。折り返しても切れないように`).join("\n");
  const sh = Object.assign(E13.emptySheet(), { runs: p.runs, blocks: [...p.blocks, { id: "lb1", kind: "block", time: "10:00", staffId: p.blocks[0].staffId, label: "とても長い名前の予定（市役所で手続きのあと病院へ寄って書類を受け取る）" }], notes: long, contact: long, notesStaff: long });
  const wb = E13.buildWorkbook(ExcelJS, m, sh, "2026-11-02");
  for (const name of ["送迎表", "車両の動き"]) assert.strictEqual(E13.fitRowHeights(wb.getWorksheet(name)), 0, name + "：出力の時点で高さが足りている");
  // 低すぎる行は高くなる（1つのセル・縦に結合したセル）
  const ws = new ExcelJS.Workbook().addWorksheet("t");
  ws.getColumn(1).width = 11; ws.getColumn(2).width = 11;
  ws.getCell(1, 1).value = "あいうえおかきくけこさしすせそたちつてと"; ws.getCell(1, 1).font = { size: 11 }; ws.getCell(1, 1).alignment = { wrapText: true }; ws.getRow(1).height = 15;
  ws.mergeCells(2, 2, 3, 2); ws.getCell(2, 2).value = "一\n二\n三\n四\n五\n六"; ws.getCell(2, 2).font = { size: 11 }; ws.getCell(2, 2).alignment = { wrapText: true }; ws.getRow(2).height = 15; ws.getRow(3).height = 15;
  assert.strictEqual(E13.fitRowHeights(ws), 2);
  assert.ok(ws.getRow(1).height >= 4 * 11 * 1.5, "4行ぶん以上 " + ws.getRow(1).height);
  assert.ok(ws.getRow(2).height + ws.getRow(3).height >= 6 * 11 * 1.5, "結合したセルは合わせて6行ぶん以上");
  assert.strictEqual(E13.fitRowHeights(ws), 0, "2回目は何もしない");
  { // 2026-11-18 依頼者「やはり特記事項(利用者)の下部が文字がきれる」：Excelの1行の高さは409まで。特記事項が多いと1行に800を超える高さを入れていて、Excelが409にして下が切れた
    //  → 1行409まで・足りない分は枠の上の行へ・それでも入らなければ列を増やす・最後は文字を小さく
    const tv = (v) => String(v && v.richText ? v.richText.map((x) => x.text).join("") : v || "");
    for (const n of [12, 25, 40, 80]) {
      const notes = Array.from({ length: n }, (_, i) => `利用者${i} 通院のため10:00〜12:00不在（○○病院・家族付き添い）`).join("\n");
      const w3 = E13.buildWorkbook(ExcelJS, m, Object.assign(E13.emptySheet(), { runs: p.runs, blocks: p.blocks, notes }), "2026-11-02").getWorksheet("送迎表");
      w3.eachRow({ includeEmpty: true }, (r, ri) => assert.ok((r.height || 0) <= E13.XL_MAX_ROW_H, n + "件：" + ri + "行目が" + r.height + "（409まで）"));
      let cell = null; w3.eachRow((r) => r.eachCell((c) => { if (!cell && /(^|\n)利用者0 /.test(tv(c.value))) cell = c; }));
      const mg = Object.values(w3._merges).map((x) => x.model || x).find((x) => w3.getCell(x.top, x.left).address === cell.address);
      let H = 0; for (let r = mg.top; r <= mg.bottom; r++) H += w3.getRow(r).height || 15;
      let W = 0; for (let c = mg.left; c <= mg.right; c++) W += w3.getColumn(c).width || 9;
      const need = E13.cellNeedH(tv(cell.value), W, cell.font.size, false, true);   // 余裕をもった見積り（2026-11-28 依頼者「まだ切れる」：字数15%少なめ＋1行）
      const need0 = E13.cellNeedH(tv(cell.value), W, cell.font.size);
      assert.ok(H + 0.5 >= need && need > need0, n + "件：特記事項の枠の高さ " + H + " ≥ 余裕をもった高さ " + need.toFixed(1) + "（以前の見積り " + need0.toFixed(1) + "）");
      assert.strictEqual(E13.fitRowHeights(w3), 0, n + "件：もう足りている");
      console.log("特記事項" + n + "件：枠の高さ " + H + "・文字 " + cell.font.size + "pt OK");
    }
  }
  // 2026-11-13 依頼者「エクセルで下がきれる文字がある」：半角の時刻・ｶﾅまじりの行がちょうど1行に収まる見積りだと、Excelでは折り返して下が切れた
  //  → 1行に入る字数は少なめ・行の高さは文字の大きさの1.75倍で見る（11ptの全角で幅11の列に約4字。以前は5字で数えた）
  const ws2 = new ExcelJS.Workbook().addWorksheet("t2");
  ws2.getColumn(1).width = 11;
  ws2.getCell(1, 1).value = "ﾄﾞﾗ 通院\n八壁 8:30〜9:30"; ws2.getCell(1, 1).font = { size: 11, bold: true }; ws2.getCell(1, 1).alignment = { wrapText: true }; ws2.getRow(1).height = 15;
  E13.fitRowHeights(ws2);
  assert.ok(ws2.getRow(1).height >= 4 * 11 * 1.75, "半角まじりの2行は折り返して4行ぶん以上 " + ws2.getRow(1).height);
  console.log("fit row heights OK", Math.round(ws.getRow(1).height), Math.round(ws.getRow(2).height + ws.getRow(3).height));
})().catch((e) => { console.error(e); process.exit(1); });

// 用紙いっぱいに：列の幅をいくつか試して、一番大きく印刷できる幅で出す（2026-11-05 依頼者「余白がかなりある」）
(async () => {
  const E14 = require("./eng.cjs"), m = E14.mergeSeedMaster(null, E14.seedMaster());
  for (const k of ["mon", "thu"]) {
    const p = E14.resolveSeedPattern(m, E14.SEED_PATTERNS[k]), sh = Object.assign(E14.emptySheet(), { runs: p.runs, blocks: p.blocks });
    const sc = (w) => E14.printScaleOf(E14.buildWorkbook(ExcelJS, m, sh, "2026-11-02", w ? { colw: w } : {}).getWorksheet("送迎表"));
    const w = E14.bestColW(ExcelJS, m, sh, "2026-11-02"), s0 = sc(11), s1 = sc(w);
    assert.ok(s1 >= s0, "今までより小さくならない");
    for (const x of [10, 12, 14, 16]) assert.ok(s1 + 0.005 >= sc(x), `幅${x}より大きく出る`);
    console.log(`fill page OK ${k}: 列の幅 ${w}（印刷の倍率 ${Math.round(s0 * 100)}% → ${Math.round(s1 * 100)}%）`);
  }
})().catch((e) => { console.error(e); process.exit(1); });

// 休みの職員の列は印刷に出さない（2026-11-05 依頼者「ウ」）。その人に残っていたコマは保留の列へ、休みの人は特記事項(職員)に
(async () => {
  const E15 = require("./eng.cjs"), m = E15.mergeSeedMaster(null, E15.seedMaster()), date = "2026-11-02";
  const p = E15.resolveSeedPattern(m, E15.SEED_PATTERNS.mon);
  const withItem = p.blocks.find((b) => b.staffId && b.staffId !== "__hold__" && !b.noteOnly), offA = m.staff.find((s) => s.id === withItem.staffId);
  const offB = m.staff.find((s) => s.id !== offA.id && s.emp !== "パート" && !s.noGrid && !(s.offDays || []).includes(1));
  const base = Object.assign(E15.emptySheet(), { runs: p.runs, blocks: p.blocks });
  const sh = Object.assign({}, base, { staffOv: { [offA.id]: { off: true }, [offB.id]: { off: true } } });
  const read = async (s) => { const wb = E15.buildWorkbook(ExcelJS, m, s, date, { colw: E15.bestColW(ExcelJS, m, s, date) }); const back = new ExcelJS.Workbook(); await back.xlsx.load(await wb.xlsx.writeBuffer()); const ws = back.getWorksheet("送迎表"), t = []; ws.eachRow((r, ri) => r.eachCell((c, ci) => t.push({ ri, ci, v: String(c.value || "") }))); return { ws, t, sc: E15.printScaleOf(wb.getWorksheet("送迎表")) }; };
  const a = await read(base), b = await read(sh);
  const nameRow = (x) => { const hit = x.t.find((c) => c.v === E15.toHankakuKana(offB.name) || c.v === offB.name); return hit ? hit.ri : -1; };
  const ri = nameRow(a);
  assert.ok(ri > 0, "いつもは列がある");
  assert.ok(!b.t.some((c) => c.ri === ri && (c.v === offB.name || c.v === E15.toHankakuKana(offB.name) || /\(休/.test(c.v))), "休みの人の列は出さない");
  assert.strictEqual(b.ws.columnCount, a.ws.columnCount - 2 + (a.t.some((c) => c.v === "保留") ? 0 : 1), "列が2つ減る（保留の列が無かった日は1つ増える）");
  // 表の中（「送迎」より上）の保留の列に。表ではヘルプのコマは「[ﾍﾙﾌﾟ] 黒田」の形（以前の試験は右下の特記事項の文字に当たって通っていた。2026-12-01 に直した）
  const lbl = E15.toHankakuKana(String(withItem.label).replace(/ヘルプ$/, "")), holdCol = (b.t.find((h) => h.v === "保留" && h.ri < 5) || {}).ci, sogeiR = (b.t.find((c) => c.v === "送迎") || {}).ri;
  assert.ok(holdCol && b.t.some((c) => c.ci === holdCol && c.ri < sogeiR && c.v.split("\n").includes(lbl)), "休みの人のコマは保留の列に（消えない） " + lbl);
  assert.ok(b.t.some((c) => c.v.includes("休み：") && c.v.includes(E15.toHankakuKana(offA.name)) && c.v.includes(E15.toHankakuKana(offB.name))), "特記事項(職員)に「休み：」");
  const bestOf = (s, o) => { let best = 0; for (const w of [10.5, 11, 11.5, 12, 12.5, 13, 14, 15]) best = Math.max(best, E15.printScaleOf(E15.buildWorkbook(ExcelJS, m, s, date, Object.assign({ colw: w }, o)).getWorksheet("送迎表"))); return best; };
  // 実際はカレンダーで休みにするとその人のコマは保留へ移る（calsync）。同じ状態で、休みの列を出す・出さないを比べる
  const toHold = (x) => (x.staffId === offA.id || x.staffId === offB.id ? Object.assign({}, x, { staffId: "__hold__" }) : x);
  const real = Object.assign({}, sh, { runs: sh.runs.map(toHold), blocks: sh.blocks.map(toHold) });
  const shown = bestOf(real, { showOffCols: true }), hidden = bestOf(real, {});
  assert.ok(hidden >= shown, "休みの列を出さないほうが大きく印刷できる " + shown + " " + hidden);
  console.log("off columns hidden OK", offA.name, offB.name, "同じ日で 休みの列あり", Math.round(shown * 1000) / 10 + "% → なし", Math.round(hidden * 1000) / 10 + "%");
})().catch((e) => { console.error(e); process.exit(1); });
// 便の時刻のずれの警告は利用者タブの時刻と比べる（週間パターンから入った利用時間では比べない。カレンダーの送迎変更は使う）（2026-11-12 依頼者）
{
 const assert=require('assert'); const E6=require('./eng.cjs');
 const m=E6.mergeSeedMaster(null,E6.seedMaster()); const date='2026-11-02', wd=1; const dm=E6.applyDayDept(m,wd,null,null,null,date);
 const u=dm.users.find(x=>!x.libertaAM&&!x.libertaPM&&(x.days||[]).includes(wd)); u.meetTime='9:00'; u.timeByDay={};
 const st=dm.staff[0];
 const mk=(ut,ca)=>Object.assign(E6.emptySheet(),{userTime:ut,calApplied:ca||{},runs:[{id:'r1',kind:'meet',time:'9:00',staffId:st.id,vehicleId:'',userIds:[u.id],staffRiderIds:[]}]});
 const w=(sh)=>E6.runWarnings(sh.runs[0],dm,sh,wd).join(' ');
 assert.ok(!/希望迎え/.test(w(mk({[u.id]:{meet:'11:00'}}))),'パターンから入った利用時間(11:00)では警告しない（利用者タブは9:00で便も9:00）: '+w(mk({[u.id]:{meet:'11:00'}})));
 const ca={ev_x:{userTime:{[u.id]:{prev:null,mine:{meet:'11:00'}}}}};
 assert.ok(/希望迎え\(11:00\)/.test(w(mk({[u.id]:{meet:'11:00'}},ca))),'カレンダーで11:00にした日は警告する');
 const sh2=mk({}); sh2.runs[0].time='11:00';
 assert.ok(/希望迎え\(9:00\)/.test(w(sh2)),'利用者タブ(9:00)と2時間ずれたら警告');
 console.log('time gap vs user tab OK');
}
{ // 「■利用時間変更」は、ほんとうに変わった時刻だけ（2026-11-25 依頼者「カレンダーにも送迎表のタブにもない情報がエクセルの特記事項(利用者)に出てくる」）
  const E14 = require("./eng.cjs"), m = E14.mergeSeedMaster(null, E14.seedMaster()), D = "2026-11-02", wd = 1;
  const us = m.users.filter((u) => (u.days || []).includes(wd));
  const withTab = us.find((u) => ((u.timeByDay || {})[wd] || {}).send || u.sendTime), noTab = us.find((u) => !(((u.timeByDay || {})[wd] || {}).send || u.sendTime));
  const tabSend = ((withTab.timeByDay || {})[wd] || {}).send || withTab.sendTime;
  const notesOf = (sheet) => { const ws = E14.buildWorkbook(ExcelJS, m, Object.assign(E14.emptySheet(), sheet), D).getWorksheet("送迎表"); let t = ""; ws.eachRow((r) => r.eachCell((c) => { const v = String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || ""); if (v.includes("◆") || v.includes("【")) t += v; })); return t; };
  // 週間パターンから入った「いつもの時刻」（利用者タブと同じ）は出さない
  let t = notesOf({ userTime: { [withTab.id]: { send: tabSend.replace(/^(\d):/, "0$1:") } } });
  assert.ok(!t.includes(withTab.name + "(送"), "いつもの時刻は利用時間変更に出さない " + t);
  // 利用者タブと違う時刻は出す
  const other = (toM) => { const x = toM + 60; return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`; };
  const [h, mi] = tabSend.split(":").map(Number), chg = other(h * 60 + mi);
  t = notesOf({ userTime: { [withTab.id]: { send: chg } } });
  assert.ok(t.includes(`${withTab.name}(送${chg})`), "変えた時刻は出す " + t);
  if (noTab) {   // 利用者タブに時刻の無い人：パターンから入った時刻は出さない・カレンダーで入れた時刻は出す
    t = notesOf({ userTime: { [noTab.id]: { send: "16:00" } } });
    assert.ok(!t.includes(noTab.name + "(送"), "タブに時刻の無い人のパターンの時刻は出さない " + t);
    t = notesOf({ userTime: { [noTab.id]: { send: "16:00" } }, calApplied: { ev1: { rev: 1, userTime: { [noTab.id]: { prev: null, mine: { send: "16:00" } } } } } });
    assert.ok(t.includes(noTab.name + "(送16:00)"), "カレンダーで入れた時刻は出す " + t);
  }
  console.log("利用時間変更はほんとうに変わった時刻だけ OK", withTab.name, noTab && noTab.name);
}
{ // 2026-11-25（その2）依頼者「まだ■利用時間変更が出る」：週間パターンの利用時間（以前に取り込んだExcelから）と同じなら出さない
  const E15 = require("./eng.cjs"), m = E15.mergeSeedMaster(null, E15.seedMaster()), D = "2026-11-02", wd = 1;
  const u = m.users.find((x) => (x.days || []).includes(wd) && (((x.timeByDay || {})[wd] || {}).send || x.sendTime));
  const tab = ((u.timeByDay || {})[wd] || {}).send || u.sendTime, [h, mi] = tab.split(":").map(Number), pat = `${h + 1}:${String(mi).padStart(2, "0")}`, other = `${h + 2}:${String(mi).padStart(2, "0")}`;
  const notesOf = (sheet) => { const ws = E15.buildWorkbook(ExcelJS, m, Object.assign(E15.emptySheet(), sheet), D).getWorksheet("送迎表"); let t = ""; ws.eachRow((r) => r.eachCell((c) => { t += String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || "") + "|"; })); return t; };
  let t = notesOf({ userTime: { [u.id]: { send: pat } }, patUserTime: { [u.id]: { send: pat } } });
  assert.ok(!t.includes(`${u.name}(送`), "週間パターンと同じ時刻は出さない（利用者タブと違っても） " + u.name + pat);
  t = notesOf({ userTime: { [u.id]: { send: other } }, patUserTime: { [u.id]: { send: pat } } });
  assert.ok(t.includes(`${u.name}(送${other})`), "週間パターンと違う時刻は出す");
  t = notesOf({ userTime: { [u.id]: { send: pat } }, patUserTime: { [u.id]: { send: pat } }, calApplied: { e1: { rev: 1, userTime: { [u.id]: { prev: null, mine: { send: pat } } } } } });
  assert.ok(t.includes(`${u.name}(送${pat})`), "カレンダーで入れた時刻は出す");
  console.log("利用時間変更は週間パターンと比べる OK", u.name, tab, pat);
}
{ // その日の利用者でない人は便から外す（2026-11-25 依頼者「利用曜日を消しても送迎表から消えてない」）
  const E16 = require("./eng.cjs"), m0 = E16.mergeSeedMaster(null, E16.seedMaster());
  const mon = "2026-12-07", u = m0.users.find((x) => (x.days || []).includes(1)), v = m0.users.find((x) => x.id !== u.id && (x.days || []).includes(1));
  // v は12月から月曜をやめた（11/30までは月曜も利用＝日付の区切り）
  const m = JSON.parse(JSON.stringify(m0)); const vNow = m.users.find((x) => x.id === v.id); vNow.days = vNow.days.filter((d) => d !== 1);
  m.peopleUntil = [{ until: "2026-11-30", staff: {}, users: { [v.id]: JSON.parse(JSON.stringify(v)) } }];
  const runs = [{ id: "r1", kind: "meet", time: "9:00", userIds: [u.id, v.id], places: { [v.id]: "病院" } }];
  let out = E16.dropOffDayRiders(runs, m, mon, {});
  assert.deepStrictEqual(out[0].userIds, [u.id], "利用曜日でない人は便から外す"); assert.ok(!(out[0].places || {})[v.id], "その日だけの行き先も");
  assert.deepStrictEqual(E16.dropOffDayRiders(runs, m, "2026-11-30", {})[0].userIds, [u.id, v.id], "区切りの前（11/30まで）はまだ月曜の利用者");
  assert.deepStrictEqual(E16.dropOffDayRiders(runs, m, mon, { [v.id]: true })[0].userIds, [u.id, v.id], "今日だけ利用の人は残す");
  assert.deepStrictEqual(E16.dropOffDayRiders([{ id: "r2", userIds: ["nobody"] }], m, mon, {})[0].userIds, ["nobody"], "送迎表の名前に無いIDはさわらない");
  // Excel にも出ない
  const ws = E16.buildWorkbook(ExcelJS, m, Object.assign(E16.emptySheet(), { runs: E16.dropOffDayRiders(runs, m, mon, {}) }), mon).getWorksheet("送迎表");
  let t = ""; ws.eachRow((r) => r.eachCell((c) => { t += String(c.value && c.value.richText ? c.value.richText.map((x) => x.text).join("") : c.value || "") + "|"; }));
  console.log("その日の利用者でない人は便から外す OK", u.name, v.name, t.includes(v.name) ? "(名前はほかの欄に)" : "");
}
