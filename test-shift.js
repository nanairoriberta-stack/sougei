/* シフト表（マンション職員）：穴の判定・LINE文・基本パターンの下書き・希望のまとめ */
"use strict";
const assert = require("assert");
const S = require("./shiftcore.js");
const ym = "2026-11", cfg = S.cfgOf("m");
assert.strictEqual(S.daysOfMonth(ym).length, 30);
assert.strictEqual(S.label("2026-11-03"), "11/3(火)");
// ほかの月の日付は入れない（2026-12-13 依頼者「1月の希望のところの日付がおかしい」＝12月の希望が1月の表に入っていた）
{ const bad = { days: { "2026-12-12": { d: ["秋山"] }, "2027-01-04": { d: ["近藤"] } }, wish: { 秋山: { "2026-12-12": "6:00~12:00", "2027-01-02": "休" } }, wishFit: { 秋山: { "2026-12-12": "6:00~12:00" } } };
  const t = S.trimMonth(bad, "2027-01");
  assert.deepStrictEqual(Object.keys(t.days), ["2027-01-04"]); assert.deepStrictEqual(t.wish.秋山, { "2027-01-02": "休" }); assert.deepStrictEqual(t.wishFit.秋山, {});
  assert.ok(bad.wish.秋山["2026-12-12"], "元はそのまま");
  assert.strictEqual(S.wishSummary(bad, "秋山", "2027-01"), "2(土)：休", "1月の希望の欄に12月の日付を出さない");
  assert.strictEqual(S.trimMonth(t, "2027-01"), t, "直すところが無ければ同じもの");
  assert.deepStrictEqual(Object.keys(S.monthOf("m", "2027-01", bad).days), ["2027-01-04"], "読んだ表もその月だけ"); }
assert.deepStrictEqual(cfg.members.map((m) => m.name), ["余村慎", "横田", "秋山", "長島", "近藤", "宮永", "橋本", "野津"], "写真の男性職員");
// 女性：依頼者の表（6-9＝早、16-22＝遅、17-22・17-20・9-18 は時間つき）
{ const fc = S.cfgOf("f"), fm = S.draft({}, fc, "2026-11");
  assert.deepStrictEqual(fc.members.map((m) => m.name), ["窪田", "森", "川島", "杉谷", "角", "中谷", "川谷", "青木"]);
  assert.strictEqual(S.holes(fm, fc, "2026-11").length, 0, "基本シフトで全部埋まる");
  const sat = fm.days["2026-11-07"];   // 土曜
  assert.deepStrictEqual(Object.values(sat.e).map((x) => x.n), ["杉谷", "角", "中谷"]);
  assert.deepStrictEqual(Object.values(sat.l), [{ n: "窪田", t: "17~22" }, { n: "川島", t: "17~20" }, { n: "川谷", t: "17~22" }], "遅番の時間も");
  assert.deepStrictEqual(sat.d, ["青木(9~18)"], "日勤の時間も");
  assert.strictEqual(S.patOf(fc, { name: "青木" }, 6), "日"); assert.strictEqual(S.patOf(fc, { name: "森" }, 5), "休");
  assert.deepStrictEqual(S.offList(fm, fc, "2026-11-05"), ["川島", "角", "中谷", "青木"], "木曜の休み");
  // 女性は①〜③が1週ごとに1つずつずれる（基準の週＝11/2〜8 が表のとおり）
  const mon = (d) => Object.values(fm.days[d].e).map((x) => x.n);
  assert.deepStrictEqual(mon("2026-11-02"), ["川島", "杉谷", "中谷"], "基準の週は表のとおり");
  assert.deepStrictEqual(mon("2026-11-09"), ["中谷", "川島", "杉谷"], "次の週は ①→② ②→③ ③→①");
  assert.deepStrictEqual(mon("2026-11-16"), ["杉谷", "中谷", "川島"], "その次の週");
  assert.deepStrictEqual(Object.values(fm.days["2026-11-10"].l).map((x) => x.n), ["青木", "森"], "2人の枠も入れ替わる");
  assert.deepStrictEqual(Object.values(fm.days["2026-11-01"].e).map((x) => x.n), ["杉谷", "中谷", "川島"], "前の週（11/1の日曜）は逆に1つ戻る");
  assert.strictEqual(S.weeksFrom(fc, "2026-12-07"), 5, "月をまたいでも続く");
  assert.strictEqual(S.weeksFrom(S.cfgOf("m"), "2026-12-07"), 0, "男性はずらさない"); }
// 男性11月の表の法則：希望休で空いた枠は、まずその日に日勤の人を回す（11/8 横田・秋山が休み → 早に日勤の近藤・野津）
{ const mc = S.cfgOf("m"), d8 = S.draft({ wish: { "横田": { "2026-11-08": "休" }, "秋山": { "2026-11-08": "休" } } }, mc, "2026-11").days["2026-11-08"];
  assert.deepStrictEqual(Object.values(d8.e).map((x) => x.n), ["近藤", "野津"], "日勤の人が早へ（紙の表と同じ）");
  assert.deepStrictEqual(d8.d, [], "日勤は空く");
  const lm = { days: { "2026-11-09": { e: { 1: { n: "橋本" }, 2: { n: "野津" } }, l: { 2: { n: "橋本" }, 3: { n: "野津" } }, d: ["横田", "近藤(~13)"] } }, wish: { "秋山": { "2026-11-09": "休" } } };
  assert.ok(S.lineText(lm, mc, "2026-11", { withNames: true }).includes("・11/9(月) 遅①（入れそうな人：横田さん(日勤から)・近藤さん(日勤から)"), "LINE文でも日勤の人を先に"); }

// 何も入っていない月：要る枠がすべて穴（日2+2・月2+3・火〜木3+3・金3+2・土2+2）
const need = { 0: 4, 1: 5, 2: 6, 3: 6, 4: 6, 5: 5, 6: 4 };
assert.strictEqual(S.holes({}, cfg, ym).length, S.daysOfMonth(ym).reduce((a, d) => a + need[S.wdOf(d)], 0));

// 11/2(月)：写真どおりに入れる → 穴なし。橋本は早①と遅②の両方
const month = { days: { "2026-11-02": { e: { 1: { n: "橋本" }, 2: { n: "野津" } }, l: { 1: { n: "宮永", t: "16~22" }, 2: { n: "橋本" }, 3: { n: "野津" } }, d: ["横田", "近藤", "秋山"] } },
  wish: { "余村慎": { "2026-11-03": "休" }, "近藤": { "2026-11-06": "PM休", "2026-11-13": "PM休" } }, wishNote: { "野津": "13〜17日 休" } };
assert.ok(!S.holes(month, cfg, ym).some((h) => h.date === "2026-11-02"), "11/2は埋まっている");
assert.deepStrictEqual(S.offList(month, cfg, "2026-11-02"), ["余村慎", "長島"], "休み＝どこにも入っていない人");

// 11/3(火)：早①②だけ入っている → 早③・遅①②③が穴
month.days["2026-11-03"] = { e: { 1: { n: "横田" }, 2: { n: "橋本" } }, l: {}, d: [] };
const h3 = S.holes(month, cfg, ym).filter((h) => h.date === "2026-11-03").map((h) => h.kind + h.idx);
assert.deepStrictEqual(h3, ["e3", "l1", "l2", "l3"]);
// 入れそうな人：その日入っていない・希望休ではない（余村慎は3日休み希望）。遅番の曜日の人が先
const c3 = S.candidates(month, cfg, "2026-11-03", "l");
assert.ok(!c3.includes("余村慎") && !c3.includes("横田") && !c3.includes("橋本"), c3.join());
assert.strictEqual(c3[0], "長島", "火曜が遅の長島が先");

// LINE文
const txt = S.lineText(month, cfg, ym, { groupName: "男性", withNames: true });
assert.ok(txt.startsWith("【11月のシフト（男性） 出勤のお願い】"), txt);
assert.ok(txt.includes("・11/3(火) 早③・遅①・遅②・遅③（入れそうな人："), txt);
assert.ok(!txt.includes("11/2(月)"), "埋まっている日は出さない");
assert.ok(txt.includes("出勤できる方は、日付と「早・遅」を返信してください。"));
assert.ok(!S.lineText(month, cfg, ym, {}).includes("入れそうな人"), "名前なしも選べる");
const full = { days: Object.fromEntries(S.daysOfMonth(ym).map((d) => [d, { e: { 1: { n: "a" }, 2: { n: "b" }, 3: { n: "c" } }, l: { 1: { n: "d" }, 2: { n: "e" }, 3: { n: "f" } } }])) };
assert.ok(S.lineText(full, cfg, ym, {}).includes("空いている枠はありません"));

// 希望休なのに入っている
month.days["2026-11-06"] = { e: { 1: { n: "近藤" } } };
assert.deepStrictEqual(S.conflicts(month, cfg, ym), [{ date: "2026-11-06", name: "近藤", wish: "PM休" }]);

// 基本パターンの下書き：空いている枠だけ埋める。入っている枠・希望休は守る
const dr = S.draft(month, cfg, ym);
assert.deepStrictEqual(dr.days["2026-11-02"], Object.assign({}, month.days["2026-11-02"], { e: month.days["2026-11-02"].e, l: month.days["2026-11-02"].l }), "埋まっていた日はそのまま");
assert.strictEqual(dr.days["2026-11-03"].e[1].n, "横田", "入っている枠は変えない");
assert.ok(!S.workers(dr, "2026-11-03").has("余村慎"), "希望休の日は入れない");
const wed = dr.days["2026-11-04"];   // 水曜の基本シフト（依頼者の表）：早①余村慎・②橋本・③横田、遅①橋本・②宮永・③長島
assert.deepStrictEqual(Object.values(wed.e).map((s) => s.n), ["余村慎", "橋本", "横田"], "基本シフトの番号どおり");
assert.deepStrictEqual([1, 2, 3].map((i) => wed.l[i].n), ["橋本", "宮永", "長島"], "早・遅の橋本は両方に入る。遅番3人の日の橋本さんは①（決まり）");
assert.strictEqual(wed.e[2].n, "橋本", "早番3人の日の橋本さんは②（決まり）");
// 職員ごとの決まり（2026-11-07 依頼者：橋本さんは早番2人の日は①・3人の日は②、遅番は2人でも3人でも①）
assert.strictEqual(S.ruleSlot(cfg, "橋本", "l", "2026-11-04"), 1);
assert.strictEqual(S.ruleSlot(cfg, "橋本", "l", "2026-11-06"), 1, "金曜は遅番2人＝①");
assert.strictEqual(S.ruleSlot(cfg, "橋本", "e", "2026-11-04"), 2, "早番3人＝②");
assert.strictEqual(S.ruleSlot(cfg, "橋本", "e", "2026-11-02"), 1, "月曜は早番2人＝①");
assert.deepStrictEqual(cfg.rules.map(S.ruleText), ["橋本さんは早番2人の日は①", "橋本さんは早番3人の日は②", "橋本さんは遅番2人の日は①", "橋本さんは遅番3人の日は①"]);
// 以前の決まり（遅番3人の日は②だけ）で保存されていた設定は新しい決まりになる。自分で決めた決まりはそのまま
assert.strictEqual(S.cfgOf("m", { rules: [{ n: "橋本", k: "l", cnt: 3, slot: 2 }] }).rules.length, 4);
assert.deepStrictEqual(S.cfgOf("m", { rules: [{ n: "森", k: "e", cnt: 0, slot: 1 }] }).rules, [{ n: "森", k: "e", cnt: 0, slot: 1 }]);
assert.deepStrictEqual(S.cfgOf("m", { rulesV2: true, rules: [] }).rules, [], "新しくしたあとで消した決まりは戻さない");
{ const nov = S.monthOf("m", ym, null), ri = S.ruleIssues(nov, cfg, ym);
  assert.ok(ri.length > 0 && ri.every((x) => x.name === "橋本" && x.kind === "l" && x.slot === 1 && x.now !== 1), JSON.stringify(ri));
  assert.ok(ri.some((x) => x.date === "2026-11-02" && x.now === 2), "紙の11/2は遅②橋本");
  const fx = S.fixRules(nov, cfg, ym);
  assert.deepStrictEqual(S.ruleIssues(fx, cfg, ym), [], "並べ替えたら決まりどおり");
  assert.deepStrictEqual([1, 2, 3].map((i) => fx.days["2026-11-02"].l[i].n), ["橋本", "宮永", "野津"], "入れ替えるだけ（ほかの人はそのまま）");
  assert.strictEqual(S.holes(fx, cfg, ym).length, S.holes(nov, cfg, ym).length, "空きは増えない");
  const man = { days: { "2026-11-04": { l: { 2: { n: "橋本" } } } } }, dm = S.draft(man, cfg, ym);
  assert.strictEqual(dm.days["2026-11-04"].l[2].n, "橋本", "手で入れた枠は下書きで動かさない"); }
assert.strictEqual(S.patOf(cfg, cfg.members.find((m) => m.name === "橋本"), 3), "早・遅", "パターンは基本シフトから");
assert.strictEqual(S.patOf(cfg, cfg.members.find((m) => m.name === "近藤"), 3), "休");
// 基本の人が希望休 → その番号の枠は、その曜日のパターンが合う別の人（いなければ空き）
const m3 = { wish: { "宮永": { "2026-11-04": "休" } } }, dr3 = S.draft(m3, cfg, ym);
assert.ok(!S.workers(dr3, "2026-11-04").has("宮永"));
// 紙のシフト表（2026年11月・男性）を最初から入れておく。まだ保存していない月だけ
const nov = S.monthOf("m", "2026-11", null);
assert.deepStrictEqual(nov.days["2026-11-06"].e[2], { n: "余村慎", t: "6~9" });
assert.deepStrictEqual(nov.days["2026-11-06"].d, ["近藤(~13)", "宮永"], "日勤に時間を添えられる");
assert.strictEqual(nov.days["2026-11-03"].note, "開所日");
assert.strictEqual(S.holes(nov, cfg, ym).length, 0, "紙の表は全部埋まっている");
assert.deepStrictEqual(S.conflicts(nov, cfg, ym), [{ date: "2026-11-03", name: "余村慎", wish: "休" }], "PM休の近藤(~13)は時間つきなので希望どおり。余村慎の3日は紙でも希望休なのに6~9");
assert.deepStrictEqual(S.offList(nov, cfg, "2026-11-06"), ["横田", "長島", "橋本"]);
assert.strictEqual(S.wishSummary(nov, "近藤"), "6(金)・13(金)・20(金)・27(金)：PM休　22(日)：休");
assert.strictEqual(S.monthOf("m", "2026-12", null), null, "ほかの月は空から");
assert.strictEqual(S.monthOf("m", "2026-11", { days: {} }).days["2026-11-06"], undefined, "保存したものがあればそれを使う");
assert.ok(S.holes(dr, cfg, ym).length < S.holes(month, cfg, ym).length, "下書きで穴が減る");
// 長島が11/11(水)に希望休 → その日の遅③が空く（その日がLINE文に出る）
const m2 = JSON.parse(JSON.stringify(month)); m2.wish["長島"] = { "2026-11-11": "休" };
const dr2 = S.draft(m2, cfg, ym);
assert.deepStrictEqual(S.holes(dr2, cfg, ym).filter((h) => h.date === "2026-11-11").map((h) => h.kind + h.idx), ["l3"], "希望休で空いた枠が穴に残る");
assert.ok(S.lineText(dr2, cfg, ym, {}).includes("・11/11(水) 遅③"));

// 希望のまとめ（写真の「今月の希望休・希望勤務」）
assert.strictEqual(S.wishSummary(month, "近藤"), "6(金)・13(金)：PM休");
assert.strictEqual(S.wishSummary(month, "野津"), "13〜17日 休");
assert.strictEqual(S.wishSummary(month, "長島"), "なし");
console.log("shift OK", S.holes(dr, cfg, ym).length, "の穴が下書きのあとに残る");

// Excel（紙のシフト表と同じカレンダーの形）：題・曜日・各日の早遅・日勤・休み・空き・下の表
(async () => {
  const ExcelJS = require("./pw/node_modules/exceljs");
  const S2 = require("./shiftcore.js"), cfg2 = S2.cfgOf("m");
  let mo = S2.draft({ wish: { "秋山": { "2026-11-09": "休" } } }, cfg2, "2026-11");
  delete mo.days["2026-11-11"].l[3];   // 1つ空ける
  mo.days["2026-11-03"].e[3] = { n: "余村慎", t: "6~9" };
  const wb = S2.buildWorkbook(ExcelJS, mo, cfg2, "2026-11", "男性");
  const buf = await wb.xlsx.writeBuffer();
  require("fs").writeFileSync("pw/shift_sample.xlsx", Buffer.from(buf));
  const back = new ExcelJS.Workbook(); await back.xlsx.load(buf); const ws = back.worksheets[0];
  const txt = (c) => { const v = c.value; return v && v.richText ? v.richText.map((x) => x.text).join("") : String(v == null ? "" : v); };
  const all = []; ws.eachRow((row, r) => row.eachCell((c, col) => all.push({ r, col, t: txt(c) })));
  const find = (re) => all.find((x) => re.test(x.t));
  assert.strictEqual(txt(ws.getCell(1, 1)), "2026年11月　リベルタけやき坂とおり シフト表（男性職員）");
  assert.deepStrictEqual([1, 3, 5, 7, 9, 11, 13].map((c) => txt(ws.getCell(2, c))), ["月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日", "日曜日"], "月曜始まり（2026-11-07 依頼者）");
  const d2 = find(/^2$/); assert.ok(d2 && d2.col === 1, "11/2は月曜の列（いちばん左）");
  assert.ok(find(/^1$/).col === 13, "11/1(日)はいちばん右");
  assert.strictEqual(txt(ws.getCell(d2.r + 1, 1)), "早①：橋本"); assert.strictEqual(txt(ws.getCell(d2.r + 3, 2)), "遅③：野津");
  assert.ok(find(/^早③：余村慎\(6~9\)$/), "時間の補足");
  const hole = find(/^遅③：空き$/); assert.ok(hole && ws.getCell(hole.r, hole.col).fill.fgColor.argb === "FFFEF3C7", "空きは黄色");
  assert.ok(find(/^休み：秋山、近藤、野津$/), "休みの行");
  assert.ok(find(/^日勤：/), "日勤の行");
  const pt = find(/^今月の希望休・希望勤務$/); assert.ok(pt);
  assert.ok(find(/^9\(月\)：休$/), "下の表に今月の希望");
  assert.strictEqual(ws.pageSetup.orientation, "landscape"); assert.strictEqual(ws.pageSetup.fitToWidth, 1); assert.strictEqual(ws.pageSetup.fitToHeight, 1, "A4横1枚に収める");
  assert.strictEqual(S2.fileName("2026-11", "男性"), "シフト表_男性_2026年11月.xlsx");
  console.log("shift excel OK");
})().catch((e) => { console.error(e); process.exit(1); });

// 遅番の次の日は早番にしない（2026-11-03 依頼者）
{
  const ym2 = "2026-11", cm = S.cfgOf("m", null), cf = S.cfgOf("f", null);
  for (const c of [cm, cf]) { const d = S.draft({}, c, ym2); assert.deepStrictEqual(S.lateEarly(d, c, ym2), [], "下書きは遅番の次の日に早番を入れない"); assert.strictEqual(S.holes(d, c, ym2).length, 0); }
  // 基本シフトで早・遅の両方の曜日（橋本さん）の次の日は数えない
  assert.ok(!S.lateEarly({ days: { "2026-11-02": { e: { 1: { n: "橋本" } }, l: { 1: { n: "橋本" } } }, "2026-11-03": { e: { 1: { n: "橋本" } } } } }, cm, ym2).length);
  const one = { days: { "2026-11-04": { l: { 1: { n: "長島" } } }, "2026-11-05": { e: { 1: { n: "長島" } }, d: ["近藤"] } } };
  assert.deepStrictEqual(S.lateEarly(one, cm, ym2), [{ date: "2026-11-05", name: "長島", slot: 1 }]);
  const f1 = S.fixLateEarly(one, cm, ym2);
  assert.deepStrictEqual(f1.month.days["2026-11-05"].e[1], { n: "近藤" }, "その日の日勤の人に替える"); assert.deepStrictEqual(f1.month.days["2026-11-05"].d, []);
  assert.ok(!S.candidates(one, cm, "2026-11-05", "e").includes("長島"), "候補に前の日が遅番の人は出さない");
  // 11月の紙の表は直してある：11/17 遅③(16~22) 余村慎 → 近藤（日勤から）。替われる人がいない2件はLINE文で聞く
  const nov = S.monthOf("m", ym2, null);
  assert.deepStrictEqual(nov.days["2026-11-17"].l[3], { n: "近藤", t: "16~22" });
  assert.deepStrictEqual(S.lateEarly(nov, cm, ym2).map((x) => x.date + x.name), ["2026-11-17秋山", "2026-11-26宮永"]);
  const lt = S.lineText(nov, cm, ym2, { withNames: true, groupName: "男性" });
  assert.ok(lt.includes("・11/17(火) 早②(6~9)　秋山さんが前の日遅番のため（入れそうな人：宮永さん）"), lt);
  console.log("late→early OK");
}

// 2026-11-07 依頼者：希望が「早番」などの人は「休み」の行に出さない／自動でシフトを作る／カレンダーは基本シフトと違う日だけ
{ const cm = S.cfgOf("m", null), ym3 = "2026-12";
  const w = { days: { "2026-12-01": { e: { 1: { n: "横田" } } } }, wish: { "余村慎": { "2026-12-01": "早" }, "秋山": { "2026-12-01": "休" } } };
  const off = S.offList(w, cm, "2026-12-01");
  assert.ok(!off.includes("余村慎") && off.includes("秋山") && !off.includes("横田"), "希望が早番の人は休みに出さない " + off.join());
  const empty = { days: {}, wish: { "橋本": { "2026-12-07": "休" } } }, r = S.autoShift(empty, cm, ym3);
  assert.ok(S.holes(empty, cm, ym3).length > 100 && r.holes.length < 10, "自動で作ると空きが埋まる " + r.holes.length);
  assert.ok(!S.workers(r.month, "2026-12-07").has("橋本"), "希望休の日は入れない");
  assert.deepStrictEqual(S.ruleIssues(r.month, cm, ym3), [], "決まりどおり");
  assert.deepStrictEqual(S.lateEarly(r.month, cm, ym3), [], "遅番の次の日に早番を入れない");
  const keep = { days: { "2026-12-02": { e: { 1: { n: "長島" } } } }, wish: {} };
  assert.strictEqual(S.autoShift(keep, cm, ym3).month.days["2026-12-02"].e[1].n, "長島", "手で入れた枠はそのまま");
  // カレンダー：基本シフトどおりの人は出さない。違う日だけ「余村慎 早番①」、基本では出る日に入っていなければ「休み」
  const nov = S.monthOf("m", "2026-11", null), all = S.calItems(nov, "2026-11"), diff = S.calItems(nov, "2026-11", cm);
  assert.ok(diff.length > 0 && diff.length < all.length / 2, `${all.length} → ${diff.length}`);
  assert.ok(!diff.some((x) => x.date === "2026-11-01"), "11/1は基本シフトどおり");
  assert.ok(diff.some((x) => x.date === "2026-11-03" && x.title === "余村慎 早番(6~9)"), "基本とちがう勤務は出る（①②③は付けない 2026-11-26）");
  assert.ok(!diff.some((x) => /[①②③]/.test(x.title)), "題名に番号なし");
  // 送迎表に反映する中身（2026-11-26 依頼者「勤務変更にしといてもらわないと送迎表に反映されない」）
  const c3 = S.calSgOf(diff.find((x) => x.date === "2026-11-03" && x.name === "余村慎"));
  assert.ok(c3.label === "shift" && c3.sg.type === "shift" && c3.sg.wstart === "06:00" && c3.sg.wend === "09:00" && c3.sg.reason === "早番", JSON.stringify(c3));
  const off3 = S.calSgOf(diff.find((x) => x.date === "2026-11-03" && x.title === "近藤 休み"));
  assert.ok(off3.label === "leave" && off3.sg.type === "staff_off" && off3.sg.staff[0] === "近藤" && !off3.sg.half, "休み＝職員休み");
  const hb2 = S.calSgOf({ name: "橋本", duty: [{ k: "e", t: "" }, { k: "l", t: "" }] });
  assert.ok(hb2.sg.wstart === "06:00" && hb2.sg.wend === "22:00" && !hb2.sg.afrom && hb2.sg.reason === "早番・遅番", "早番＋遅番（間が空かなければ中抜けなし＝いつもの中抜けのまま） " + JSON.stringify(hb2.sg));
  const n9 = S.calSgOf({ name: "余村慎", duty: [{ k: "l", t: "" }] }); assert.ok(n9.sg.wstart === "13:00" && n9.sg.wend === "22:00", "9時間の人の遅番");
  const hw = S.calSgOf({ name: "長島", hwork: true, duty: [{ k: "d", t: "~13" }] });
  assert.ok(hw.label === "hwork" && hw.sg.type === "hwork" && !hw.allDay && hw.start === "09:00" && hw.end === "13:00", "基本では休みの曜日＝休日出勤 " + JSON.stringify(hw));
  // 日勤は 9:00〜18:00、嘱託の宮永さんは 9:00〜17:30（2026-11-27 依頼者）
  assert.deepStrictEqual(S.dutyTimes("近藤", "d", ""), ["09:00", "18:00"], "ﾘﾍﾞﾙﾀの日勤");
  assert.deepStrictEqual(S.dutyTimes("宮永", "d", ""), ["09:00", "17:30"], "宮永さんの日勤");
  assert.deepStrictEqual(S.dutyTimes("宮永", "d", "~13"), ["09:00", "13:00"], "時間の補足はその時刻");
  const sat = S.calSgOf({ name: "秋山", duty: [{ k: "d", t: "" }] }); assert.ok(sat.sg.wstart === "09:00" && sat.sg.wend === "18:00", "職員時間変更の日勤 " + JSON.stringify(sat.sg));
  const away = S.calSgOf({ name: "野津", duty: [{ k: "e", t: "6~9" }, { k: "l", t: "17~22" }] });
  assert.ok(away.sg.wstart === "06:00" && away.sg.wend === "22:00" && away.sg.afrom === "09:00" && away.sg.ato === "17:00", "早番と遅番の間は中抜け");
  const sun = diff.filter((x) => x.hwork); assert.ok(sun.every((x) => S.calSgOf(x).label === "hwork"));
  assert.ok(diff.some((x) => x.date === "2026-11-03" && x.title === "近藤 休み"), "基本は出る日に入っていなければ休み");
  const tue = Object.assign(JSON.parse(JSON.stringify(nov)), {}); const b2 = S.baseFor(cm, "2026-11-10");
  assert.deepStrictEqual(S.calItems({ days: { "2026-11-10": { e: Object.fromEntries((b2.e || []).map((n, i) => [i + 1, { n }])), l: Object.fromEntries((b2.l || []).map((n, i) => [i + 1, { n }])), d: b2.d || [] } } }, "2026-11", cm).filter((x) => x.date === "2026-11-10"), [], "基本シフトどおりの日は何も出さない");
  assert.deepStrictEqual(S.calItems({ days: {} }, "2026-11", cm), [], "まだ組んでいない月は何も出さない"); }
console.log("shift extra ok");
// 自動で作る流れ（2026-11-07 依頼者）：希望どおり → 日勤から → 早遅 → 休日出勤（12日連続にしない）、遅番の次の日の早番はさける（野津・橋本さんは除く）
{ const cm = S.cfgOf("m", null), ym4 = "2026-12";
  assert.deepStrictEqual(cm.turnFree, ["野津", "橋本"]);
  const wishes = { "近藤": { "2026-12-03": "早" }, "秋山": { "2026-12-04": "日" }, "宮永": { "2026-12-05": "9:00~15:00" } };
  const r = S.autoShift({ days: {}, wish: wishes }, cm, ym4);
  assert.ok(S.entries(r.month, "2026-12-03").some((e) => e.n === "近藤") && Object.values(r.month.days["2026-12-03"].e).some((x) => x.n === "近藤"), "希望の早番に入る");
  assert.ok((r.month.days["2026-12-04"].d || []).includes("秋山"), "希望の日勤");
  assert.ok((r.month.days["2026-12-05"].d || []).includes("宮永(9:00~15:00)"), "希望の時刻");
  const le = S.lateEarly(r.month, cm, ym4); assert.ok(le.every((x) => !["野津", "橋本"].includes(x.name)), "野津・橋本さんは数えない");
  // 多くの人が休みの週：日勤から・早遅・休日出勤で埋める。12日連続にはしない
  const off = {}; for (const n of ["余村慎", "横田", "秋山", "長島"]) { off[n] = {}; for (let d = 7; d <= 13; d++) off[n][`2026-12-${String(d).padStart(2, "0")}`] = "休"; }
  const r2 = S.autoShift({ days: {}, wish: off }, cm, ym4);
  assert.ok(r2.filled.length > 0, "足りない枠を埋める " + JSON.stringify(r2.filled.map((x) => x.how)));
  assert.ok(r2.filled.every((x) => ["日勤から", "早遅", "休日出勤"].includes(x.how)));
  for (let d = 7; d <= 13; d++) for (const n of ["余村慎", "横田", "秋山", "長島"]) assert.ok(!S.workers(r2.month, `2026-12-${String(d).padStart(2, "0")}`).has(n), "希望休は入れない");
  for (const mb of cm.members) { let c = 0, mx = 0; for (const dt of S.daysOfMonth(ym4)) { c = S.workers(r2.month, dt).has(mb.name) ? c + 1 : 0; mx = Math.max(mx, c); }
    assert.ok(mx < 12 || !r2.filled.some((x) => x.name === mb.name && x.how === "休日出勤"), `${mb.name} 休日出勤で12日連続にしない ${mx}`); }
  console.log("auto shift:", r2.filled.map((x) => `${x.date.slice(8)}${x.kind}${x.idx} ${x.name} ${x.how}`).join(" / "), "空き", r2.holes.length, "遅→早", S.lateEarly(r2.month, cm, ym4).length); }
// 希望に合わせて、その日のほかの番の枠を空ける（2026-11-11 依頼者「秋山は基本早番だが、日勤希望となった場合、早の秋山の欄を空ける」）
{ const D = "2026-12-12";
  const m0 = { days: { [D]: { e: { 1: { n: "秋山" }, 2: { n: "近藤" } }, l: { 1: { n: "余村慎" }, 2: { n: "宮永" } }, d: ["横田", "長島", "野津"] } }, wish: {} };
  const m1 = { ...m0, wish: { "秋山": { [D]: "日" } } };
  const a = S.fitWishes(m0, m1);
  assert.ok(!a.days[D].e[1] && a.days[D].e[2].n === "近藤", "早①の秋山を空ける " + JSON.stringify(a.days[D].e));
  assert.ok(a.days[D].d.includes("秋山"), "日勤に入れる");
  assert.ok(m1.days[D].e[1], "元の月は変えない");
  const b = S.fitWishes(m0, { ...m0, wish: { "近藤": { [D]: "遅" } } });
  assert.ok(!b.days[D].e[2] && !Object.values(b.days[D].l).some((x) => x.n === "近藤"), "遅番の希望：早番から外す（遅番に入れるのは自動で作る・手で）");
  // 休みの希望は、早番・遅番・日勤のすべてから外す（2026-11-16 依頼者「休みの希望でも自動で空けるように」）
  const c = S.fitWishes(m0, { ...m0, wish: { "横田": { [D]: "休" }, "秋山": { [D]: "休" } } });
  assert.ok(!c.days[D].d.includes("横田") && c.days[D].d.includes("長島"), "休みの希望：日勤から外す " + JSON.stringify(c.days[D].d));
  assert.ok(!c.days[D].e[1] && c.days[D].e[2].n === "近藤", "休みの希望：早番の枠を空ける");
  assert.ok(!S.conflicts(c, S.cfgOf("m", null), "2026-12").some((x) => x.date === D), "空けたので「希望とちがう」に出ない");
  const c3 = S.fitWishes(null, { days: { [D]: { e: { 3: { n: "横田", t: "6~9" } }, d: ["横田(~13)"] } }, wish: { "横田": { [D]: "休" } } });
  assert.ok(c3.days[D].e[3] && c3.days[D].d.includes("横田(~13)"), "時間の補足つきで入れた枠は残す");
  const c2 = { days: { "2026-11-04": { e: { 2: { n: "橋本" } }, l: { 1: { n: "橋本" } } } }, wish: { "橋本": { "2026-11-04": "休" } } };
  assert.strictEqual(S.fitPending(c2, "2026-11"), c2, "確定した月（11月の紙の表）は動かさない");
  const e = S.fitWishes(m0, { ...m0, wish: { "秋山": { [D]: "PM休" } } });
  assert.deepStrictEqual(e.days, m0.days, "AM休・PM休は変えない");
  // 前から入っていた希望（新しい版の前）にも当てる。当てたら覚えて、そのあと手で戻した枠は動かさない（2026-11-11 依頼者「きえてないよ」）
  const f = S.fitPending(m1);
  assert.ok(!f.days[D].e[1] && f.wishFit["秋山"][D] === "日", "前から入っていた日勤の希望にも当てる");
  const g = JSON.parse(JSON.stringify(f)); g.days[D].e[1] = { n: "秋山" };
  assert.strictEqual(S.fitPending(g), g, "一度当てた希望は、手で戻した枠を動かさない");
  const h = JSON.parse(JSON.stringify(g)); delete h.wish["秋山"][D];
  assert.ok(!S.fitPending(h).wishFit, "希望を消すと覚えも消える");
  // 時刻の希望（2026-12-11 依頼者「秋山 6:00~12:00 と時間で入れた希望が、確定を押しても反映されていない」）：その日の勤務1つに時間の補足を付ける
  const tw = S.fitPending({ days: { [D]: { e: { 1: { n: "橋本" }, 2: { n: "秋山" } }, l: { 1: { n: "秋山" } }, d: ["近藤"] } },
    wish: { "秋山": { [D]: "6:00~12:00" }, "近藤": { [D]: "10:00~15:30" }, "横田": { [D]: "14:00~22:00" } } }, "2026-12");
  assert.deepStrictEqual(tw.days[D].e[2], { n: "秋山", t: "6~12" }, "早番の枠に時間の補足 " + JSON.stringify(tw.days[D]));
  assert.ok(!tw.days[D].l[1], "ほかの番（遅番）からは外す");
  assert.deepStrictEqual(tw.days[D].d, ["近藤(10~15:30)", "横田(14~22)"], "日勤の人は日勤に時間・どこにもいない人は日勤に入れる");
  const tsg = S.calSgOf(S.calItems(tw, "2026-12", S.cfgOf("m", null)).find((x) => x.date === D && x.name === "秋山")).sg;
  assert.deepStrictEqual([tsg.type, tsg.wstart, tsg.wend], ["shift", "06:00", "12:00"], "カレンダー・送迎表に 6:00〜12:00 " + JSON.stringify(tsg));
  assert.strictEqual(S.fitPending(tw, "2026-12"), tw, "一度当てたら二度は当てない");
  // 時刻つきの勤務の希望（2026-12-24 依頼者「マンションのみ17:00～など時間指定できるように　早遅とかも」）
  { const el = "早遅ﾏﾝのみ(6:00~9:00・17:00~22:00)", mk = (wish, d) => ({ days: { [D]: Object.assign({ e: {}, l: {}, d: [] }, d) }, wish: Object.fromEntries(Object.entries(wish).map(([n, w]) => [n, { [D]: w }])) });
    const cf = S.cfgOf("m", null), sgOf = (m, n) => S.calSgOf(S.calItems(m, "2026-12", cf).find((x) => x.date === D && x.name === n)).sg;
    const a = S.fitPending(mk({ 横田: "遅ﾏﾝのみ(17:00~)", 近藤: "日(10:00~15:30)", 野津: el, 秋山: "遅" }, { e: { 1: { n: "横田" }, 2: { n: "野津" } }, l: { 1: { n: "横田" }, 2: { n: "秋山", t: "18~22" } }, d: ["近藤", "野津"] }), "2026-12");
    assert.deepStrictEqual(a.days[D], { e: { 2: { n: "野津", t: "6~9" } }, l: { 1: { n: "横田", t: "17~" }, 2: { n: "秋山", t: "18~22" } }, d: ["近藤(10~15:30)"] });
    assert.deepStrictEqual(S.overflow(a, D), { e: [], l: ["野津"] }, "早遅の希望で遅番の枠に入っていない人は超過に"); assert.ok(!S.unplaced(mk({ 野津: el }), cf, D).includes("野津") && !S.offList(mk({ 野津: el }), cf, D).includes("野津"));
    a.days[D].l[3] = { n: "野津" }; S.putWishT(a, D, { k: "l", n: "野津" }); assert.deepStrictEqual(a.days[D].l[3], { n: "野津", t: "17~22" }, "枠に入れると希望の時刻が付く");
    assert.deepStrictEqual([sgOf(a, "横田").wstart, sgOf(a, "横田").wend], ["17:00", "22:00"]); { const n = sgOf(a, "野津"); assert.deepStrictEqual([n.wstart || "06:00", n.wend || "22:00", n.afrom, n.ato], ["06:00", "22:00", "09:00", "17:00"], "間は中抜け"); }
    const b = JSON.parse(JSON.stringify(a)); b.wish["横田"][D] = "遅"; delete b.wish["近藤"][D]; const c2 = S.fitPending(b, "2026-12"); assert.deepStrictEqual([c2.days[D].l[1], c2.days[D].d], [{ n: "横田" }, ["近藤"]], "時刻をやめると時間の補足も外れる");
    const au = S.autoShift({ wish: { 秋山: { [D]: "遅ﾏﾝのみ(17:00~)" }, 野津: { [D]: el }, 近藤: { [D]: "日(10:00~)" } } }, cf, "2026-12").month.days[D], at = (k, n) => (Object.values(au[k]).find((x) => x.n === n) || {}).t;
    assert.deepStrictEqual([at("l", "秋山"), at("e", "野津"), at("l", "野津"), au.d.filter((x) => x.startsWith("近藤"))], ["17~", "6~9", "17~22", ["近藤(10~)"]], "自動で作るでも希望の時刻 " + JSON.stringify(au)); }
  console.log("fit wish OK"); }
// NGの条件（2026-11-13 依頼者「横田は土曜早番基本NGなどの条件を入れたり出したり」）
{ const S = require("./shiftcore.js"), ym = "2026-12";
  const c = Object.assign(S.cfgOf("m", null), { ng: [{ n: "秋山", wd: 6, k: "e" }, { n: "近藤", wd: -1, k: "a" }] });
  const sats = S.daysOfMonth(ym).filter((d) => S.wdOf(d) === 6), all = S.daysOfMonth(ym);
  const r = S.autoShift({ wish: { "秋山": { [sats[1]]: "早" } } }, c, ym);
  for (const d of sats) { const e = Object.values(r.month.days[d].e).map(S.slotName);
    if (d === sats[1]) assert.ok(e.includes("秋山"), "本人の希望（早番）は希望が先 " + d);
    else assert.ok(!e.includes("秋山"), "土曜の早番に秋山を入れない " + d + " " + e); }
  assert.ok(all.every((d) => !S.workers(r.month, d).has("近藤")), "毎日の出勤NGの近藤は入れない");
  assert.ok(sats.filter((d) => d !== sats[1]).every((d) => Object.values(r.month.days[d].e).filter(S.slotName).length >= 2), "空いた土曜の早番はほかの人で埋まる");
  assert.ok(!S.candidates({}, c, sats[0], "e").some((n) => /^秋山/.test(n)), "入れそうな人にも出さない");
  const man = { days: { [sats[0]]: { e: { 1: { n: "秋山" } }, l: {}, d: [] } } };
  const iss = S.ngIssues(man, c, ym);
  assert.deepStrictEqual(iss, [{ date: sats[0], name: "秋山", kind: "e", slot: 1 }], "手で入れた枠は動かさず、NGの条件とちがうに出す");
  assert.strictEqual(S.ngText(c.ng[0]), "秋山さんは土曜日の早番はNG");
  assert.strictEqual(S.ngText(c.ng[1]), "近藤さんは毎日の出勤はNG");
  assert.deepStrictEqual(S.ngIssues(man, S.cfgOf("m", null), ym), [], "条件が無ければ何も出ない");
  console.log("ng conditions OK"); }
{ // 希望休のあとの調整：日勤の人を早番・遅番に振り分ける（2026-11-23 依頼者「早番に入れたら日勤からは消える、日勤に入れたら早か遅から消える」）
  const d = { e: { 1: { n: "秋山" } }, l: { 1: { n: "橋本" }, 2: { n: "宮永", t: "17~22" } }, d: ["近藤", "青木(9~18)", "野津"] };
  d.e[2] = { n: "近藤" }; assert.deepStrictEqual(S.moveToSlot(d, "e", "近藤", ""), ["日勤"]);
  assert.deepStrictEqual(d.d, ["青木(9~18)", "野津"], "早番に入れたら日勤から消える");
  d.l[3] = { n: "青木" }; assert.deepStrictEqual(S.moveToSlot(d, "l", "青木", ""), [], "時間を添えた日勤は残す");
  assert.deepStrictEqual(S.moveToSlot(d, "e", "野津", "6~9"), [], "時間を添えて早番に入れたときは日勤のまま");
  assert.deepStrictEqual(d.d, ["青木(9~18)", "野津"]);
  d.d = [...d.d, "秋山", "宮永"];
  assert.deepStrictEqual(S.moveToDay(d, ["秋山", "宮永"]), ["秋山（早①）"], "日勤に入れたら早番から消える（時間を添えた遅番の宮永は残す）");
  assert.ok(!d.e[1] && d.l[2] && d.l[2].n === "宮永", "枠は空きになる");
  assert.deepStrictEqual(S.moveToDay(d, ["青木(9~18)"]), [], "時間を添えた日勤は早番・遅番から外さない");
  console.log("日勤⇔早番・遅番の振り分け OK"); }
{ // 早番・遅番の超過（2026-11-23 依頼者「早番の枠が埋まっている場合、希望が出たらすぐ下に超過分として出して」）
  const m = { days: { "2026-12-01": { e: { 1: { n: "秋山" }, 2: { n: "近藤" } }, l: { 1: { n: "橋本" } }, d: [] } },
    wish: { "横田": { "2026-12-01": "早" }, "秋山": { "2026-12-01": "早" }, "宮永": { "2026-12-01": "遅ﾏﾝのみ" }, "野津": { "2026-12-01": "休" } } };
  assert.deepStrictEqual(S.overflow(m, "2026-12-01"), { e: ["横田"], l: ["宮永"] }, "枠に入っていない早番・遅番の希望の人");
  assert.deepStrictEqual(S.overflow(m, "2026-12-02"), { e: [], l: [] });
  console.log("早番・遅番の超過 OK"); }
{ // 配置未定（2026-11-23 依頼者）：基本では出る日なのにどの枠にも入っていない人は休みではなく配置未定。休みの希望なら休み。確定した月は今までどおり
  const c = S.cfgOf("m", null), ym = "2026-12", r = S.autoShift({ days: {} }, c, ym), m0 = r.month || r;
  assert.deepStrictEqual(S.unplacedAll(m0, c, ym), [], "自動で作った月は配置未定なし");
  const date = S.daysOfMonth(ym).find((d) => Object.values((m0.days[d] || {}).e || {}).length);
  const m = JSON.parse(JSON.stringify(m0)), k = Object.keys(m.days[date].e)[0], n = S.slotName(m.days[date].e[k]); delete m.days[date].e[k];
  if (!S.workers(m, date).has(n)) {
    assert.deepStrictEqual(S.unplaced(m, c, date), [n], "枠から外した人は配置未定");
    assert.ok(!S.offList(m, c, date).includes(n), "休みの行には出ない");
    assert.deepStrictEqual(S.unplacedAll(m, c, ym), [{ date, names: [n] }]);
    m.wish = { [n]: { [date]: "休" } }; assert.deepStrictEqual(S.unplaced(m, c, date), [], "休みの希望なら休み"); assert.ok(S.offList(m, c, date).includes(n));
    m.wish = {}; m.fixed = { at: "x" }; assert.deepStrictEqual(S.unplaced(m, c, date), [], "確定した月は出さない");
  }
  console.log("配置未定 OK"); }
{ // いつもの勤務（基本シフト）と違う人（2026-11-24 依頼者「希望でなくても通常の勤務と違う部分は文字の色が変わるように」）
  const c = S.cfgOf("m", null), ym = "2026-12", r = S.autoShift({ days: {} }, c, ym), m0 = r.month || r;
  const date = S.daysOfMonth(ym).find((d) => Object.values((m0.days[d] || {}).e || {}).length && (m0.days[d].d || []).length);
  const base = S.changedFromBase(m0, c, date);
  const m = JSON.parse(JSON.stringify(m0)), dd = m.days[date], x = S.splitName(dd.d[0]).n;
  dd.d = dd.d.slice(1); dd.e[9] = { n: x };   // 日勤の人を早番へ
  const after = S.changedFromBase(m, c, date);
  assert.ok(after.has(x), "日勤の人を早番に入れたら「いつもと違う」");
  assert.ok(!base.has(x), "入れる前は違わない");
  const k1 = Object.keys(dd.e).find((k) => k !== "9"), n1 = S.slotName(dd.e[k1]), k2 = Object.keys(dd.e).find((k) => k !== "9" && k !== k1);
  if (k2) { const t = dd.e[k1]; dd.e[k1] = dd.e[k2]; dd.e[k2] = t; assert.ok(!S.changedFromBase(m, c, date).has(n1) || base.has(n1), "①②③の入れ替えだけでは違うにしない"); }
  console.log("いつもと違う勤務 OK", date, x); }
{ // 希望による変更（緑）とこちらで変えた勤務（紫）を分ける・Excelにも色（2026-11-24 依頼者「希望休＆希望変更と、こちらで変更した勤務変更の文字の色は別に。アプリもエクセルも」）
  const c = S.cfgOf("m", null), ym = "2026-12", r = S.autoShift({ days: {} }, c, ym), m0 = r.month || r;
  const date = S.daysOfMonth(ym).find((d) => (m0.days[d] && (m0.days[d].d || []).length >= 1 && Object.values(m0.days[d].e || {}).filter(Boolean).length >= 2));
  const m = JSON.parse(JSON.stringify(m0)), dd = m.days[date];
  const x = S.splitName(dd.d[0]).n; dd.d = dd.d.slice(1); dd.e[9] = { n: x };            // 日勤→早番（希望あり）
  m.wish = { [x]: { [date]: "早番" } };
  const ek = Object.keys(dd.e).find((k) => k !== "9" && S.slotName(dd.e[k])), y = S.slotName(dd.e[ek]);
  delete dd.e[ek]; dd.l[9] = { n: y };                                                  // 早番→遅番（希望なし＝こちらで変えた）
  const k = S.changeKinds(m, c, date);
  assert.strictEqual(k[x], "wish", "希望がある人の変更は wish");
  assert.strictEqual(k[y], "ours", "希望のない変更は ours");
  const offN = (c.members || []).map((mm) => mm.name).find((n) => S.workers(m, date).has(n) && n !== x && n !== y);
  for (const kk of ["e", "l"]) for (const i of Object.keys(dd[kk] || {})) if (S.slotName(dd[kk][i]) === offN) delete dd[kk][i];
  dd.d = (dd.d || []).filter((v) => S.splitName(v).n !== offN); m.wish[offN] = { [date]: "休" };
  assert.strictEqual(S.changeKinds(m, c, date)[offN], "wish", "いつもは出る日に希望休＝wish");
  (async () => {
    const ExcelJS = require("./pw/node_modules/exceljs");
    const wb = S.buildWorkbook(ExcelJS, m, c, ym, "男性"), buf = await wb.xlsx.writeBuffer();
    const back = new ExcelJS.Workbook(); await back.xlsx.load(buf); const ws = back.worksheets[0];
    const runs = []; ws.eachRow((row, rr) => row.eachCell((cc) => { const v = cc.value; if (v && v.richText) for (const t of v.richText) runs.push({ t: t.text, color: t.font && t.font.color && t.font.color.argb, fill: cc.fill && cc.fill.fgColor && cc.fill.fgColor.argb, all: v.richText.map((q) => q.text).join("") }); }));
    const run = (n, re) => runs.find((q) => q.t === n && re.test(q.all));
    const rx = run(x, new RegExp(`^早9：${x}$`)), ry = run(y, new RegExp(`^遅9：${y}$`));
    assert.ok(rx && rx.color === "FF0F766E" && rx.fill === "FFCCFBF1", "希望で変わった人は緑の字・緑の背景");
    assert.ok(ry && ry.color === "FF7C3AED" && ry.fill === "FFEDE9FE", "こちらで変えた人は紫の字・紫の背景");
    assert.ok(runs.find((q) => q.t === offN && /^休み：/.test(q.all) && q.color === "FF0F766E"), "希望休の人は休みの行で緑");
    assert.ok(runs.find((q) => /緑＝希望/.test(q.t)) && runs.find((q) => /紫＝こちらで変えた/.test(q.t)), "上に色の説明");
    console.log("希望の変更・こちらの変更の色 OK", date, x, y, offN);
  })().catch((e) => { console.error(e); process.exit(1); }); }
{ // 勤務の入れ替え（2026-11-25 依頼者「日勤の人Aが遅番希望なら、遅番①の人と入れ替える」「通常勤務の人同士は、この人と勤務を入れ替えるボタン」）
  const S = require("./shiftcore.js"), c = S.cfgOf("m", null), date = "2026-12-02";
  const day = { e: { 1: { n: "橋本" }, 2: { n: "余村慎" } }, l: { 1: { n: "野津" }, 2: { n: "宮永" }, 3: { n: "秋山", t: "17~22" } }, d: ["近藤", "長島(~13)"] };
  let d = JSON.parse(JSON.stringify(day)), r = S.swapDuty(d, c, date, "近藤", "l", 1);
  assert.deepStrictEqual(r, { from: "日勤", other: "野津", to: "日勤" });
  assert.strictEqual(d.l[1].n, "近藤"); assert.ok(d.d.includes("野津") && !d.d.includes("近藤"), "日勤の人と遅①の人が入れ替わる " + JSON.stringify(d));
  d = JSON.parse(JSON.stringify(day)); r = S.swapDuty(d, c, date, "余村慎", "l", 2);
  assert.strictEqual(d.l[2].n, "余村慎"); assert.strictEqual(d.e[2].n, "宮永", "早②と遅②の人が入れ替わる"); assert.strictEqual(r.to, "早②");
  d = JSON.parse(JSON.stringify(day)); assert.strictEqual(S.swapDuty(d, c, date, "近藤", "l", 3), null, "時間を添えた枠の人は入れ替えない");
  assert.strictEqual(S.swapDuty(JSON.parse(JSON.stringify(day)), c, date, "長島", "l", 1), null, "時間を添えた日勤の人も入れ替えない");
  // 希望で日勤から外れた人（どこにも入っていない）：基本シフトのその日の勤務をもとの勤務とみる
  const b = S.baseFor(c, date), dn = (b.d || []).map((x) => S.splitName(x).n).find(Boolean);
  if (dn) { d = { e: {}, l: { 1: { n: "野津" } }, d: [] }; r = S.swapDuty(d, c, date, dn, "l", 1);
    assert.strictEqual(d.l[1].n, dn); assert.ok(d.d.includes("野津"), "基本が日勤の人なら、そこにいた人は日勤へ " + JSON.stringify(d)); }
  d = { e: {}, l: { 1: { n: "野津" } }, d: [] }; S.swapDuty(d, { base: {} }, date, "だれか", "l", 1);
  assert.deepStrictEqual(d.d, ["野津"], "もとの勤務が分からないときは、そこにいた人を日勤へ（休みにしない）");
  console.log("勤務の入れ替え OK"); }
{ // 休日出勤の人は別の色（2026-11-25 依頼者「休日出勤になっている人もまた別で文字の色を付けて。休日出勤がわかりやすくなるよう」）
  const S = require("./shiftcore.js"), c = S.cfgOf("m", null), ym = "2026-12";
  const date = S.daysOfMonth(ym).find((d) => { const b = S.baseFor(c, d); return b && c.members.some((m) => ![...(b.e || []), ...(b.l || []), ...(b.d || [])].some((x) => S.splitName(x).n === m.name)); });
  const b = S.baseFor(c, date), offN = c.members.map((m) => m.name).find((n) => ![...(b.e || []), ...(b.l || []), ...(b.d || [])].some((x) => S.splitName(x).n === n));
  const m = { days: { [date]: { e: { 1: { n: offN } }, l: {}, d: [] } }, wish: {} };
  assert.strictEqual(S.changeKinds(m, c, date)[offN], "hwork", "基本シフトで出ない日に入っている人は休日出勤");
  m.wish = { [offN]: { [date]: "早番" } };
  assert.strictEqual(S.changeKinds(m, c, date)[offN], "hwork", "希望で入っても休日出勤の色");
  (async () => {
    const ExcelJS = require("./pw/node_modules/exceljs");
    const wb = S.buildWorkbook(ExcelJS, m, c, ym, "男性"), buf = await wb.xlsx.writeBuffer();
    const back = new ExcelJS.Workbook(); await back.xlsx.load(buf); const ws = back.worksheets[0];
    let hit = null, legend = false; ws.eachRow((row) => row.eachCell((cc) => { const v = cc.value; if (!(v && v.richText)) return;
      for (const t of v.richText) { if (t.text === offN && /^早①：/.test(v.richText.map((q) => q.text).join(""))) hit = { color: t.font.color.argb, fill: cc.fill.fgColor.argb }; if (/桃＝休日出勤/.test(t.text)) legend = true; } }));
    assert.ok(hit && hit.color === "FFBE185D" && hit.fill === "FFFCE7F3", "Excelでも桃色 " + JSON.stringify(hit));
    assert.ok(legend, "上の説明に休日出勤");
    console.log("休日出勤の色 OK", date, offN);
  })().catch((e) => { console.error(e); process.exit(1); }); }
