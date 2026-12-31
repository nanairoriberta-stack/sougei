// 駐車場わりあて（?page=parking、2026-12-24）：送迎表の「車通勤」の職員・車両が出る・動かす・入れ替え・自動・休み・軽のみ・電波切れ・見るだけ
const { chromium } = require("playwright");
const assert = require("assert");
const path = require("path"), fs = require("fs");
const { makeGas } = require("../gas/fakegas.js");
global.window = {}; global.SGKV = require("../kvsync.js");
const engFor = (ed) => { global.window = { __SG_EDITION: ed }; delete require.cache[require.resolve("../eng.cjs")]; return require("../eng.cjs"); };
const D = path.join(__dirname, "../gas/out");
(async () => {
  const g = makeGas(["Lib1_calcore.gs", "Lib2_merge.gs", "Lib3_calsync.gs", "Lib5_shift.gs", "Code.gs"].map((f) => path.join(D, f))); g.ctx.setup(); g.ctx.today_ = () => "2026-12-24";   // 放デイの並びは2月から変わる
  const api = (t, m, a) => JSON.parse(JSON.stringify(g.ctx.api(t, m, JSON.parse(JSON.stringify(a)))));
  const rows = () => g.sheets.get("職員ID").data.slice(1).filter((r) => r[0] !== "" && r[0] !== undefined);
  const pin0 = String(rows()[0][3]);
  let t = api("", "auth.login", ["000", pin0, "node"]).data.token; api(t, "auth.changePin", [pin0, "5829"]);
  const date = "2026-11-02";
  for (const ed of ["v1", "v2"]) { const E = engFor(ed), ns = ed === "v1" ? "" : "v2:"; const m = E.mergeSeedMaster(null, E.seedMaster()); api(t, "kv.cas", [{ key: ns + "master", rev: 0, value: m }]); const p = E.resolveSeedPattern(m, E.SEED_PATTERNS.mon); api(t, "kv.cas", [{ key: ns + "sheet:" + date, rev: 0, value: Object.assign(E.emptySheet(), { runs: p.runs, blocks: p.blocks }) }]); }
  { const m1 = api(t, "kv.get", ["master"]).data.value; api(t, "kv.cas", [{ key: "v3:master", rev: 0, value: { ...m1, users: [{ ...m1.users[0], id: "k_hoshino", name: "星野こども" }], staff: [...m1.staff.slice(0, 3), { ...m1.staff[0], id: "st_hd1", name: "放デイ太郎" }] } }]); }   // りんく・ぷれいす版（放課後デイ）の利用者・職員
  { const s0 = api(t, "kv.get", ["sheet:" + date]).data.value, m0 = api(t, "kv.get", ["master"]).data.value;   // その他予定「黒田給食利用」（コマだけ消すの試し）
    api(t, "kv.merge", [{ key: "sheet:" + date, base: s0, baseKnown: true, mine: { ...s0, blocks: [...s0.blocks, { id: "blkNote1", kind: "block", time: "12:00", staffId: m0.staff.find((x) => x.name === "八壁").id, label: "黒田給食利用", vehicleId: "" }] } }]); }
  { const E2 = engFor("v2"), m2 = api(t, "kv.get", ["v2:master"]).data.value; api(t, "kv.cas", [{ key: "v2:pattern:1", rev: 0, value: E2.resolveSeedPattern(m2, E2.SEED_PATTERNS.mon) }]); }   // 月曜の週間パターン（いつもの時刻・2026-11-12）
  const yo = rows().find((r) => r[1] === "余村慎");
  const LOC = { "react.production.min.js": "node_modules/react/umd/react.production.min.js", "react-dom.production.min.js": "node_modules/react-dom/umd/react-dom.production.min.js", "three.min.js": "node_modules/three/build/three.min.js", "exceljs.min.js": "node_modules/exceljs/dist/exceljs.min.js", "mammoth.browser.min.js": "node_modules/mammoth/mammoth.browser.min.js" };
  const b = await chromium.launch(); const CALLS = []; let DELAY = null;
  async function open(file, vp, boot, outName, extraInit) {
    const ctx = await b.newContext({ viewport: vp, colorScheme: "light" }); const pg = await ctx.newPage();
    const errs = []; pg.on("pageerror", (e) => errs.push(String(e))); pg.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text().slice(0, 200)); });
    await pg.exposeFunction("__gasApi", async (tk, m, a) => { CALLS.push([m, Date.now()]); if (DELAY) await DELAY(m, a); return api(tk, m, a); });
    await pg.addInitScript(() => { window.google = { script: { run: (function mk(s, f) { return { withSuccessHandler: (x) => mk(x, f), withFailureHandler: (x) => mk(s, x), api: (tk, m, a) => { if (m === "names.list" && window.__failNames) { setTimeout(() => f && f(new Error("テストの失敗")), 30); return; } const h = m === "docs.query" && window.__HOLDQ; if (h) window.__QN = (window.__QN || 0) + 1; setTimeout(() => window.__gasApi(tk, m, a).then((r) => setTimeout(() => s && s(r), h || 0), (e) => f && f(e)), 30); } }; })() } }; });
    if (extraInit) await pg.addInitScript(extraInit);
    await pg.route("https://**/*", async (r) => { const u = r.request().url(); for (const k in LOC) if (u.endsWith(k)) return r.fulfill({ path: LOC[k], contentType: "application/javascript" }); return r.abort(); });
    const html = fs.readFileSync(path.join(D, file), "utf8").replace("/*__BOOT__*/", boot);
    const out = "g_" + (outName || file);   // 同じ画面を別の版で開くときは別の名前（開き直したときに混ざらない）
    fs.writeFileSync(path.join(__dirname, out), html);
    await pg.goto("file://" + path.join(__dirname, out)); return { pg, errs };
  }

  const kv = (k) => api(t, "kv.get", [k]).data.value, day = (d) => (api(t, "park.get", []).data.pat[d] || {}).v;
  const MON = "2026-12-14", TUE = "2026-12-15";
  { const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)), S = (n) => m.staff.find((x) => x.name === n), dep = m.departments.find((d) => d.name === "津田").id;
    for (const n of ["日野", "八壁", "白戸"]) Object.assign(S(n), { commute: true, deptId: dep, deptByDay: {}, offDays: [] }); S("日野").carType = "軽";
    m.vehicles.forEach((v, i) => { v.deptId = i === 0 ? dep : m.departments.find((d) => d.name === "嫁島").id; if (i === 0) v.homeAt = "津田"; });
    api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]); }
  const boot = (d) => `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_DATE="${d}";`;
  const login = async (pg, no, pin) => { await pg.waitForSelector("#sghNo"); await pg.waitForTimeout(120); /* 画面が出て0.05秒後に番号の欄へ移る。それより速く打つと暗証番号が入らない */ await pg.fill("#sghNo", no); await pg.fill("#sghPin", pin); await pg.click("#sghGo"); await pg.waitForSelector("[data-park-wait]", { timeout: 15000 }); assert.strictEqual(await pg.locator('[data-sc="1"]').getAttribute("aria-pressed"), "true", "はじめは①朝いちばん"); await pg.click('[data-sc="2"]'); };
  const P = await open("parking.html", { width: 390, height: 844 }, boot(TUE), "parking_t.html"), pg = P.pg;
  await login(pg, "000", "5829"); await pg.click('[data-day="0"]');
  const car = (n) => pg.locator(`#view [data-car="${n}"]`), spot = (n) => pg.locator(`#view .slot:has([data-car="${n}"])`).getAttribute("data-spot-id").catch(() => null);
  const inSpot = async (n) => (await pg.locator(`#view .slot:has([data-car="${n}"])`).count()) ? spot(n) : null;
  const settle = async () => { for (let i = 0; i < 40; i++) { await pg.waitForTimeout(100); if (!(await pg.textContent("#pend"))) return; } throw new Error("送信が終わらない " + await pg.textContent("#pend")); };
  assert.strictEqual(await car("s:日野").locator(".kei").count(), 1, "軽の札"); assert.strictEqual(await car("s:白戸").locator(".kei").count(), 0);
  // 登録：車は送迎表の一覧から。車両のタブで足した車が、読み直すと出る
  await pg.click('[data-tab="set"]'); assert.match(await pg.textContent("[data-park-from]"), /新体制版/);
  for (const v of kv("v2:master").vehicles) assert.strictEqual(await pg.locator(`[data-car-row="v:${v.name}"]`).count(), 1, v.name + " が一覧に");
  { const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)); m.vehicles.push({ ...m.vehicles[1], id: "vh_park9", name: "新しい車" }); api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]); }
  await pg.click('[data-act="reread"]'); await pg.waitForSelector('[data-car-row="v:新しい車"]');
  // 登録：津田の4つめを軽のみに
 await pg.click('[data-open="a3"]'); await pg.click('[data-kei="a3s0"]'); await settle();
  assert.ok(api(t, "park.get", []).data.conf.spots.find((s) => s.id === "a3s0").kei, "軽のみを保存");
  await pg.click('[data-tab="lot"]'); await pg.click('[data-site="d1"]');
  assert.match(await pg.textContent("[data-park-issues]"), /場所がまだ決まっていない車が4台/, "まだ決めていないとエラー");
  // 自動：4台（公用車1・通勤3）が津田の4区画に。軽のみには軽
  await pg.click('[data-act="auto"]'); await settle();
  assert.strictEqual(await inSpot("s:日野"), "a3s0", "軽のみの区画には軽");
  for (const n of ["s:八壁", "s:白戸"]) assert.match(await inSpot(n), /^a3s[123]$/, n + " は津田の普通の区画");
  assert.strictEqual(await pg.locator("[data-park-issues]").count(), 0, "全部入ればエラーは消える"); await pg.screenshot({ path: "g_parking.png" });
  { // うまくいかないとき：軽のみに普通車 → エラー。区画が足りない → エラー → 画面の「＋ 増やす」・部署に駐車場を追加で直る
    await car("s:日野").click(); await car("s:八壁").click(); await settle(); assert.match(await pg.textContent("[data-park-issues]"), /軽のみの区画ですが、普通車の八壁/); await pg.click("#undo"); await settle(); assert.strictEqual(await pg.locator("[data-park-issues]").count(), 0);
    const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)); Object.assign(m.staff.find((x) => x.name === "井川"), { commute: true, deptId: m.departments.find((d) => d.name === "津田").id, deptByDay: {}, offDays: [] }); api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]);
    await pg.click('[data-tab="set"]'); await pg.click('[data-act="reread"]'); await pg.waitForSelector('[data-car-row="s:井川"]'); await pg.click('[data-tab="lot"]');
    assert.match(await pg.textContent("[data-park-issues]"), /津田：1台分の区画が足りません：井川/); await pg.screenshot({ path: "g_parking_err.png" });
    await pg.click('[data-plus][data-a="a3"]'); await settle(); assert.match(await pg.textContent("[data-park-issues]"), /決まっていない車が1台/); await pg.click('[data-act="auto"]'); await settle(); assert.strictEqual(await pg.locator("[data-park-issues]").count(), 0, "増やして入れると消える");
    await pg.click('[data-tab="set"]'); await pg.click('[data-act="addArea"][data-dept="d2"]'); await settle(); const c = api(t, "park.get", []).data.conf, na = c.areas[c.areas.length - 1];
    assert.ok(na.dept === "d2" && na.name === "川津 追加1" && c.spots.filter((s) => s.area === na.id).length === 1, "川津に駐車場を追加 " + JSON.stringify(na));
    await pg.click(`[data-cnt="1"][data-a="${na.id}"]`); await settle(); assert.strictEqual(api(t, "park.get", []).data.conf.spots.filter((s) => s.area === na.id).length, 2);
    { const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)); m.staff.find((x) => x.name === "井川").commute = false; api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]); }
    await pg.reload(); await pg.waitForSelector("[data-park-wait]"); await pg.click('[data-day="0"]'); await pg.click('[data-site="d1"]'); }
  // 嫁島は建物のまわりに1〜23番（依頼者の図の並び）
  { await pg.click('[data-site="d0"]'); const bx = async (n) => pg.locator("[data-park-map] .slot").filter({ has: pg.locator(`small:text-is("${n}")`) }).boundingBox(), B = {}; for (let n = 1; n <= 23; n++) B[n] = await bx(n);
    const row = (...l) => l.forEach((n, i) => { if (i) assert.ok(Math.abs(B[n].y - B[l[0]].y) < 3 && B[n].x > B[l[i - 1]].x, "横の並び " + n); }), colm = (...l) => l.forEach((n, i) => { if (i) assert.ok(Math.abs(B[n].x - B[l[0]].x) < 3 && B[n].y > B[l[i - 1]].y, "縦の並び " + n); });
    row(22, 23, 11, 12, 13, 14, 15); row(1, 2); row(9, 10); row(18, 19, 20); colm(1, 3, 5, 7, 9, 19); colm(2, 4, 6, 8, 10, 20, 21); colm(16, 17); colm(15, 18);
    const T = await pg.locator(".bld").boundingBox(); assert.ok(T.y + T.height <= B[11].y + 3 && T.x + T.width <= B[1].x + 3, "たてもの");
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "図の中だけ横に動く"); await pg.locator(".area").first().screenshot({ path: "g_parking_ym.png" });
    await pg.click('[data-act="auto"]'); await settle(); await pg.locator("[data-park-map] .car").first().click(); await pg.click('[data-spot-id="a2s3"]'); await settle(); assert.ok(Object.values(day(1).at).includes("a2s3"), "図の21番へ"); await pg.click('[data-site="d1"]');
    const Y = {}; for (const i of [0, 1, 2, 3]) Y[i] = await pg.locator(`[data-park-map="a3"] [data-spot-id="a3s${i}"]`).boundingBox(); assert.ok(Y[0].x < Y[1].x && Y[1].x < Y[2].x && Y[2].x < Y[3].x && Math.abs(Y[0].y - Y[2].y) < 3 && Y[3].y > Y[2].y + Y[2].height, "津田の4番は右下"); await pg.locator(".area").first().screenshot({ path: "g_parking_td.png" });
    await pg.click('[data-site="d2"]'); const K = {}; for (let n = 1; n <= 7; n++) K[n] = await pg.locator('[data-park-map="a4"] .slot').filter({ has: pg.locator(`small:text-is("${n}")`) }).boundingBox();
    assert.ok(K[1].x === K[2].x && K[2].y > K[1].y && K[3].x > K[2].x && K[3].y > K[2].y && K[4].x > K[3].x && K[5].x > K[4].x && K[6].x === K[4].x && K[7].x === K[5].x && K[6].y > K[4].y + K[4].height, "川津の並び"); await pg.locator(".area").first().screenshot({ path: "g_parking_kw.png" });
    await pg.click('[data-site="d3"]'); for (let n = 1; n <= 7; n++) K[n] = await pg.locator('[data-park-map="a5"] .slot').filter({ has: pg.locator(`small:text-is("${n}")`) }).boundingBox(); const AB = await pg.locator(".bld").boundingBox();
    assert.ok(K[1].x < K[2].x && K[3].x < K[4].x && K[1].y === K[4].y && K[4].y + K[4].height < AB.y && K[5].x < AB.x && K[6].x === K[5].x && K[6].y > K[5].y && K[7].x >= AB.x + AB.width && K[7].y === K[5].y && K[7].x + K[7].width <= 391 && K[2].x >= AB.x - 3, "あいのての並び（スマホの幅に収まる）"); await pg.locator(".area").first().screenshot({ path: "g_parking_ai.png" });
    await pg.click('[data-site="d4"]'); const HD = {}; for (const n of [1, 2, 3, 4, 5, 7]) HD[n] = await pg.locator('[data-park-map="a6"] .slot').filter({ has: pg.locator(`small:text-is("${n}")`) }).boundingBox(); const HB = await pg.locator(".bld").boundingBox();
    assert.strictEqual(await pg.locator(".area .slot").count(), 6, "放デイは6台"); assert.ok(HD[1].y === HD[7].y && HD[1].x < HD[2].x && HD[4].x < HD[5].x && HD[7].x > HD[5].x + HD[5].width + 5 && HB.y > HD[1].y + HD[1].height && HB.x + HB.width <= HD[7].x && HD[7].x + HD[7].width <= 391, "放デイの並び"); await pg.locator(".area").first().screenshot({ path: "g_parking_hd.png" });
    await pg.click('[data-site="d1"]'); }
  // タップで入れ替え
  const a = await inSpot("s:八壁"), b1 = await inSpot("s:白戸"); await car("s:八壁").click(); await car("s:白戸").click(); await settle();
  assert.deepStrictEqual([await inSpot("s:八壁"), await inSpot("s:白戸")], [b1, a], "入れ替え"); assert.strictEqual(day(1).at["s:八壁"], b1, "サーバーにも");
  // 元に戻す：そのあとほかの人が変えたところは消さない
  { const v = day(1); api(t, "park.save", [{ path: "park/pat/1", base: v, baseKnown: true, mine: { ...v, off: { ...v.off, "s:日野": true } } }]); }
  await pg.click("#undo"); await settle(); assert.strictEqual(day(1).at["s:八壁"], a, "元に戻る"); assert.strictEqual(day(1).off["s:日野"], true, "ほかの人が入れた休みは残る");
  // カレンダーの1日だけの休みでは、曜日の配置は変わらない（職員休みなしの状態がいつものパターン）。固定休の曜日は公休・曜日別の部署はその曜日だけ
  api(t, "cal.apply", [{ kind: "upsert", opId: "op_pkui0001", id: "ev_pkui0001", baseRev: null, ev: { title: "白戸 休み", date: TUE, endDate: TUE, allDay: true, start: "", end: "", label: "leave", place: "", memo: "", members: [], sg: { type: "staff_off", staff: ["白戸"], users: [], meet: "", send: "", noMeet: "", noSend: "", half: "" } } }]);
  { const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)), y = m.staff.find((x) => x.name === "白戸"); y.offDays = [4]; y.deptByDay = { 5: m.departments.find((d) => d.name === "あいのて").id }; api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]); }
  await pg.reload(); await pg.waitForSelector("[data-park-wait]"); assert.strictEqual(await pg.locator('[data-day="1"]').getAttribute("aria-pressed"), "true", "開いた日付（火曜）の曜日"); await pg.click('[data-site="d1"]');
  assert.strictEqual(await pg.locator('[data-park-off] [data-car="s:白戸"]').count(), 0, "1日だけの休みは入らない"); assert.ok(!/\d+\/\d+/.test(await pg.textContent(".days")), "日付は出さない");
  await pg.click('[data-day="3"]'); assert.strictEqual(await pg.locator('[data-park-off] [data-car="s:白戸"]').count(), 1, "固定休の木曜は公休");
  await pg.click('[data-day="4"]'); assert.strictEqual(await car("s:白戸").count(), 0, "金曜は津田に出ない"); await pg.click('[data-site="d3"]'); assert.strictEqual(await car("s:白戸").count(), 1, "金曜はあいのて"); await pg.click('[data-site="d1"]');
  await pg.click('[data-tab="off"]'); const cell = pg.locator('[data-off="s:白戸"][data-d="3"]'); assert.strictEqual(await cell.textContent(), "公休");
  await cell.click(); await settle(); assert.strictEqual(await cell.textContent(), "○"); assert.strictEqual(day(4).off["s:白戸"], false);
  await cell.click(); await settle(); assert.strictEqual(await cell.textContent(), "公休"); assert.ok(!("s:白戸" in day(4).off), "固定休どおりに戻る");
  // 月曜の配置を月〜金に写す → 元に戻す
  { await pg.click('[data-tab="lot"]'); await pg.click('[data-day="0"]'); const h = day(1).at["s:八壁"], b4 = JSON.stringify([2, 3, 4, 5].map((w) => ((day(w) || {}).at) || {})); await pg.click('[data-act="toAll"]'); await settle();
    for (const w of [2, 3, 4, 5]) assert.strictEqual(day(w).at["s:八壁"], h, w + "に写る"); assert.ok(!day(5).at["s:白戸"], "別の部署の曜日には写さない"); await pg.screenshot({ path: "g_parking_wk.png" });
    await pg.click("#undo"); await settle(); assert.strictEqual(JSON.stringify([2, 3, 4, 5].map((w) => ((day(w) || {}).at) || {})), b4, "元に戻る"); await pg.click('[data-tab="off"]'); }
  await pg.screenshot({ path: "g_parking_off.png" });
  // 「車通勤」のチェックがない職員は、どこにも出ない（2026-12-25 依頼者）。前に置いてあっても消える・チェックを入れると同じ場所に出る・公休の人は選べない
  { const chk = async (on) => { const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)), I = m.staff.find((x) => x.name === "井川"); Object.assign(I, { commute: on, deptId: m.departments.find((d) => d.name === "津田").id, deptByDay: {}, offDays: [3] }); api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]); await pg.click('[data-tab="set"]'); await pg.click('[data-act="reread"]'); await pg.waitForTimeout(600); };
    { const l = kv("v3:master"), lb = JSON.parse(JSON.stringify(l)); l.staff.filter((x) => x.name === "井川").forEach((x) => (x.offDays = [3])); api(t, "kv.merge", [{ key: "v3:master", base: lb, mine: l, baseKnown: true }]); }   // 両方の版にいる人は、どちらも休みの曜日だけ公休
    await chk(false); assert.strictEqual(await pg.locator('[data-car-row*="井川"]').count(), 0, "登録の車の一覧には出さない");
    await pg.click('[data-tab="lot"]'); await pg.click('[data-day="0"]'); await pg.click('[data-site="d1"]'); assert.ok(!/井川/.test(await pg.textContent("#view")), "画面のどこにも出ない"); assert.strictEqual(await pg.locator("[data-park-staff]").count(), 0);
    const free = pg.locator("#view .slot.free").first(), sp = await free.getAttribute("data-spot-id"); await free.click(); await pg.waitForSelector("#pick .pkb"); assert.ok(!/井川/.test(await pg.textContent("#pick")), "選ぶ画面にも出ない"); await pg.screenshot({ path: "g_parking_pick0.png" }); await pg.click("[data-pick-x]");
    { const v = day(1), n = JSON.parse(JSON.stringify(v)); n.at["p:井川"] = sp; delete n.at["s:井川"]; api(t, "park.save", [{ path: "park/pat/1", base: v, baseKnown: true, mine: n }]); } await pg.click('[data-tab="set"]'); await pg.click('[data-act="reread"]'); await pg.waitForTimeout(600); await pg.click('[data-tab="lot"]');
    assert.strictEqual(await pg.locator('#view [data-car$=":井川"]').count(), 0, "前の版で置いた人も出ない"); assert.ok(await pg.locator(`.slot.free[data-spot-id="${sp}"]`).count(), "その区画は空き");
    await chk(true); await pg.click('[data-tab="lot"]'); assert.strictEqual(await inSpot("s:井川"), sp, "チェックすると置いてあった場所に");
    await car("s:井川").click(); await pg.click('[data-bar="wait"]'); await settle(); assert.ok(!("p:井川" in day(1).at)); assert.strictEqual(await pg.locator('[data-park-wait] [data-car="s:井川"]').count(), 1, "外すと未定に");
    await pg.locator(`[data-spot-id="${sp}"]`).click(); await pg.waitForSelector("#pick .pkb"); await pg.screenshot({ path: "g_parking_pick.png" }); assert.match(await pg.textContent("#pick section:has([data-pick-car='s:井川']) h3"), /津田（月曜に出勤）/);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await pg.keyboard.press("Escape"); assert.ok(!(await pg.locator("#pick").isVisible())); await pg.locator(`[data-spot-id="${sp}"]`).click();
    await pg.click('[data-pick-car="s:井川"]'); await settle(); assert.strictEqual(day(1).at["s:井川"], sp, "サーバーにも");
    await car("s:井川").click(); await pg.click('[data-bar="all"]'); await settle(); assert.deepStrictEqual([1, 2, 3, 4, 5].map((w) => (day(w).at["s:井川"] === sp)), [true, true, false, true, true], "公休の水曜は入らない");
    await pg.click('[data-day="2"]'); await pg.locator("#view .slot.free").first().click(); assert.strictEqual(await pg.locator('[data-pick-car="s:井川"]').count(), 0); assert.match(await pg.textContent("#pick"), /水曜は公休・来ない人：[^]*井川/); await pg.click("[data-pick-x]"); await pg.click('[data-day="1"]');
    const h = await inSpot("s:八壁"); if (h) { await car("s:井川").click(); await car("s:八壁").click(); await settle(); assert.deepStrictEqual([await inSpot("s:井川"), await inSpot("s:八壁")], [h, sp], "入れ替え"); }
    for (const w of [1, 2, 4, 5]) { const v = day(w), n = JSON.parse(JSON.stringify(v)); n.at["s:井川"] = null; if (w === 2 && h) n.at["s:八壁"] = h; api(t, "park.save", [{ path: "park/pat/" + w, base: v, baseKnown: true, mine: n }]); } await pg.reload(); await pg.waitForSelector("[data-park-wait]"); await pg.click('[data-site="d1"]'); }
  // 電波が切れても端末に残り、開き直すと送る
  await pg.click('[data-tab="lot"]'); await pg.click('[data-day="2"]');
  DELAY = async (m) => { if (m === "park.save") throw new Error("offline"); };
  await car("s:日野").click(); await pg.click('[data-spot-id="a3s2"]'); await pg.waitForTimeout(400); assert.match(await pg.textContent("[data-park-issues]"), /保存がまだ届いていません/);
  assert.strictEqual(await inSpot("s:日野"), "a3s2", "画面にはすぐ出る"); assert.match(await pg.textContent("#pend"), /未送信|保存中/); assert.ok(!(day(3) || { at: {} }).at["s:日野"]);
  DELAY = null; await pg.reload(); await pg.waitForSelector("[data-park-wait]", { timeout: 15000 }); await settle(); await pg.waitForTimeout(500);
  assert.strictEqual(day(3).at["s:日野"], "a3s2", "開き直すと送られる");
  await pg.click('[data-tab="sum"]'); await pg.screenshot({ path: "g_parking_sum.png", fullPage: true }); await pg.click('[data-tab="set"]'); await pg.screenshot({ path: "g_parking_set.png" });
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "スマホで横にはみ出さない");
  // パソコン：ドラッグ・メニューから開ける
  const Q = await open("parking.html", { width: 1300, height: 900 }, boot(MON), "parking_pc.html"); await login(Q.pg, "000", "5829"); await Q.pg.click('[data-day="3"]'); await Q.pg.click('[data-site="d1"]');
  await Q.pg.locator('#view [data-car="s:八壁"]').dragTo(Q.pg.locator('[data-spot-id="a3s3"]')); await Q.pg.waitForTimeout(900); assert.strictEqual(day(4).at["s:八壁"], "a3s3", "ドラッグ"); 
  { // 未定の職員をつかんで区画へ・別の区画へ・未定に戻す（2026-12-25）
    const qp = Q.pg, C = qp.locator('#view [data-car="s:井川"]'), fr = await qp.locator("#view .slot.free").evaluateAll((l) => l.map((x) => x.dataset.spotId)); assert.ok(fr.length >= 2); assert.strictEqual(await qp.locator('[data-park-wait] [data-car="s:井川"]').count(), 1, "左の一覧にいる");
    const grab = async (to) => { const f = await C.boundingBox(), h = await qp.locator(to).boundingBox(); await qp.mouse.move(f.x + f.width / 2, f.y + f.height / 2); await qp.mouse.down(); await qp.mouse.move(f.x + 40, f.y + 30, { steps: 4 }); await qp.mouse.move(h.x + h.width / 2, h.y + Math.min(h.height / 2, 40), { steps: 8 }); await qp.mouse.up(); await qp.waitForTimeout(900); };
    await grab(`[data-spot-id="${fr[0]}"]`); assert.strictEqual(day(4).at["s:井川"], fr[0], "つかんで置く"); await qp.screenshot({ path: "g_parking_pc.png" });
    await grab(`[data-spot-id="${fr[1]}"]`); assert.strictEqual(day(4).at["s:井川"], fr[1], "つかんで別の区画へ");
    await grab("[data-park-wait] h2"); assert.strictEqual(day(4).at["s:井川"], null, "未定へ戻す"); assert.ok(await qp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
  await Q.pg.click('[data-site="d0"]'); await Q.pg.screenshot({ path: "g_parking_ympc.png", fullPage: true });
  await Q.pg.click("[data-menu-btn]"); assert.ok(await Q.pg.locator('.sgh-menu a[href*="page=calendar"]').count()); await Q.pg.screenshot({ path: "g_parking_menu.png" });
  { // 朝の3つの場面（2026-12-25）：①公用車だけ → ②職員が出勤 → ③公用車が各部署へ移動・空いた区画に職員
    const qp = Q.pg, V3 = (sc) => qp.evaluate((sc) => { const v = window.__parkDebug.view(4, sc), n = (l) => l.map((c) => c.name); return { at: v.at, wait: n(v.wait), out: n(v.out), clash: n(v.clash), later: n(v.later), by: Object.values(v.by).map((c) => c.id) }; }, sc), wait = () => qp.waitForTimeout(700), q = (x) => qp.locator(x);
    const grab = async (id, to) => { const c = q(`#view [data-car="${id}"]`), t = q(to); await c.scrollIntoViewIfNeeded(); const f = await c.boundingBox(); await qp.mouse.move(f.x + f.width / 2, f.y + f.height / 2); await qp.mouse.down(); await qp.mouse.move(f.x + 40, f.y + 25, { steps: 3 }); let h = await t.boundingBox(); await qp.mouse.move(h.x + h.width / 2, h.y + Math.min(h.height / 2, 30), { steps: 6 }); await qp.mouse.up(); await wait(); };
    await qp.setViewportSize({ width: 1300, height: 1500 });
    { const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)), m1 = kv("master"); for (const n of ["安達", "岩田", "余村慎"]) Object.assign(m.staff.find((x) => x.name === n), { commute: true, carType: "普通", deptId: m.departments.find((d) => d.name === "嫁島").id, deptByDay: {}, offDays: [] }); for (const v of m.vehicles) { const o = m1.vehicles.find((x) => x.name === v.name), n = o && (m1.departments.find((d) => d.id === o.deptId) || {}).name, d = n && m.departments.find((x) => x.name === n); if (d) v.deptId = d.id; if (v.name === "ドラ") v.deptId = m.departments.find((x) => x.name === "津田").id; } api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]); await qp.reload(); await qp.waitForSelector("[data-park-wait]"); }   // 車の所属を元の一覧どおりに
    await qp.click('[data-day="4"]'); await qp.click('[data-site=""]'); await qp.click('[data-sc="1"]'); assert.strictEqual(await q('#view .car:not(.pub)').count(), 0, "①に職員の車は無い"); assert.strictEqual(await q("[data-park-staff]").count(), 0);
    await qp.click('[data-act="auto"]'); await wait(); const v1 = await V3(1); assert.ok(v1.by.length > 5 && v1.by.every((x) => x.startsWith("v:")), "①は公用車だけ入る"); assert.ok(!Object.entries(day(5).at).some(([k, x]) => !k.startsWith("v:") && x), "①の自動は職員をさわらない"); await qp.screenshot({ path: "g_parking_s1.png", fullPage: true });
    await qp.click('[data-sc="2"]'); const ym = Object.entries(v1.at).filter(([, s]) => /^a[012]s/.test(s)), [vid, vs] = ym.find(([k]) => k === "v:ピカチュウ"); const free0 = await q('[data-park-map="a0"] .slot.free').first().getAttribute("data-spot-id");
    await grab("s:安達", `[data-spot-id="${free0}"]`); assert.strictEqual(day(5).at["s:安達"], free0); await qp.screenshot({ path: "g_parking_s2.png", fullPage: true });
    // ③：はじめは②のまま。公用車をつかんで津田へ → ②は変わらない・元の区画が空く
    await qp.click('[data-sc="3"]'); assert.deepStrictEqual((await V3(3)).at, (await V3(2)).at, "はじめは②のまま"); assert.match(await q("[data-park-moves]").textContent(), /まだ動かしていない公用車：.*ピカチュウ（所属は津田）/); assert.ok(!/ノンタン|トラッキー|ドラ（/.test(await q("[data-park-moves]").textContent()), "ずっとその部署にいる車は動かさない");
    const td = await q('[data-park-map="a3"] .slot.free').evaluateAll((l) => l.map((x) => x.dataset.spotId)); assert.ok(td.length >= 2);
    await qp.locator(`#view [data-car="${vid}"]`).click(); await qp.click(`[data-spot-id="${td[0]}"]`); await wait(); assert.deepStrictEqual([day(5).mv[vid].to, day(5).at[vid]], [td[0], vs]); assert.strictEqual((await V3(1)).at[vid], vs, "①はそのまま"); assert.strictEqual((await V3(2)).at[vid], vs, "②はそのまま");
    assert.ok(await q(`[data-spot-id="${vs}"].went`).count(), "元の区画は空く"); assert.match(await q(`[data-move="${vid}"]`).textContent(), /嫁島 .* → 津田/);
    assert.strictEqual(await q("[data-who], [data-park-moves] select").count(), 0, "乗っていく人の欄は無い");
    // 空いた区画に職員：②では「③で停める人」、③で停まる
    await qp.click(`[data-spot-id="${vs}"]`); await qp.click('[data-pick-car="s:岩田"]'); await wait(); assert.deepStrictEqual([day(5).mv["s:岩田"], day(5).at["s:岩田"]], [{ to: vs }, null]); assert.strictEqual((await V3(3)).at["s:岩田"], vs); assert.deepStrictEqual((await V3(2)).later, ["岩田"]); assert.ok(!(await V3(2)).wait.includes("岩田"), "②の未定にしない");
    // 人の車がいる区画には動かせない・②で行き先をふさぐと③にエラー → 外すと直る
    const oth = ym.find(([k]) => k !== vid)[0]; await q(`#view [data-car="${oth}"]`).click(); await qp.click(`[data-spot-id="${vs}"]`); await wait(); assert.ok(!(day(5).mv[oth]), "職員の車がいる所へは動かない"); assert.match(await q("#toast").textContent(), /岩田の車がいます/);
    await qp.click('[data-sc="2"]'); assert.match(await q("[data-later]").textContent(), /岩田/); await qp.click(`[data-spot-id="${td[0]}"]`); const blk = q('#pick [data-pick-car^="s:"]').first(), bn = (await blk.getAttribute("data-pick-car")).slice(2); await blk.click(); await wait(); const cl = await V3(3);
    assert.deepStrictEqual(cl.clash, ["ピカチュウ"]); await qp.click('[data-sc="3"]'); assert.match(await q("[data-park-issues]").textContent(), new RegExp(`ピカチュウの行き先「津田 .*」には${bn}の車がいます`)); await qp.click("#undo"); await wait(); assert.deepStrictEqual((await V3(3)).clash, []);
    // 出たまま・所属の部署へ自動・月〜金に写す・やり直す
    await q(`#view [data-car="${oth}"]`).click(); await qp.click('[data-bar="off"]'); await wait(); assert.strictEqual(day(5).mv[oth].to, "out"); assert.ok((await V3(3)).out.length === 1); await qp.click("#undo"); await wait(); assert.ok(!day(5).mv[oth]);
    await qp.click('.tools [data-act="auto"]'); await wait(); { const v = await V3(3), R = await qp.evaluate(() => { const C = window.__parkDebug.get("park/conf"); return window.__parkDebug.cars(4).filter((c) => c.pub && c.work && c.dept === "d0").map((c) => [c.id, c.work, (C.areas.find((a) => a.id === (C.spots.find((s) => s.id === window.__parkDebug.view(4, 3).at[c.id]) || {}).area) || {}).dept]); }); assert.ok(R.length >= 3); const okN = R.filter(([, w, d]) => w === d).length; assert.ok(okN >= 3, "所属の部署へ " + JSON.stringify(R)); assert.strictEqual(v.at[vid], td[0], "手で動かした車はそのまま"); assert.strictEqual(new Set(Object.values(v.at)).size, Object.keys(v.at).length); }
    assert.ok(await qp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); for (const n of ["1", "2", "3"]) { await qp.click(`[data-sc="${n}"]`); assert.ok(!/\$\{|undefined|\[object/.test(await q("#view").innerText()), "変な文字が出ない " + n); }
    await qp.screenshot({ path: "g_parking_s3.png", clip: { x: 0, y: 0, width: 1300, height: 1200 } });
    { const M = await open("parking.html", { width: 390, height: 844 }, boot(MON), "parking_m3.html"); await login(M.pg, "000", "5829"); await M.pg.click('[data-day="4"]'); await M.pg.click('[data-sc="3"]'); await M.pg.click('[data-site="d1"]'); assert.ok(await M.pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "スマホではみ出さない"); await M.pg.screenshot({ path: "g_parking_m3.png", fullPage: true }); await M.pg.close(); }
    assert.ok(new Set(await q("[data-area-box]").evaluateAll((l) => l.slice(0, 6).map((x) => getComputedStyle(x).borderTopColor))).size >= 5, "部署ごとに色のちがう枠"); await qp.screenshot({ path: "g_parking_box.png", fullPage: true });
    // パソコンの「すべて」：全部の駐車場がスクロールなしで1画面に。部署を押すと大きく
    for (const [w, h] of [[1920, 950], [1366, 768]]) { await qp.setViewportSize({ width: w, height: h }); await qp.evaluate(() => scrollTo(0, 0)); await qp.waitForTimeout(500); const B = await q("[data-area-box]").evaluateAll((l) => l.map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, x.dataset.areaBox]; })); await qp.screenshot({ path: `g_parking_fit${w}.png` });
      assert.ok(B.length >= 6 && await qp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); for (const r of B) assert.ok(r[3] <= h && r[2] <= w, `${w}×${h} に収まる ` + JSON.stringify(B));
      for (let i = 0; i < B.length; i++) for (let k = 0; k < i; k++) assert.ok(B[i][0] >= B[k][2] - 1 || B[k][0] >= B[i][2] - 1 || B[i][1] >= B[k][3] - 1 || B[k][1] >= B[i][3] - 1, "重ならない");
      const over = await q(".fit .slot .car").evaluateAll((l) => l.filter((x) => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1).map((x) => x.textContent)); assert.deepStrictEqual(over, [], "名前が切れない"); assert.strictEqual(await q(".fit .plus").evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().right > x.closest(".area").getBoundingClientRect().right).length), 0, "増やすボタンが切れない");
      assert.strictEqual(await q(".fit .slot .car").evaluateAll((l) => l.filter((x) => x.getBoundingClientRect().bottom > x.parentElement.getBoundingClientRect().bottom - 8).length), 0, "車がマスからはみ出さない"); }
    await qp.click('[data-site="d0"]'); assert.strictEqual(await q(".lots.fit").count(), 0); await qp.click('[data-site=""]'); await qp.setViewportSize({ width: 1300, height: 1500 }); await qp.waitForTimeout(400);
    { // 離したその場で画面が変わる（待たない）。そのあと元に戻す
      const r = await qp.evaluate(() => { const c = document.querySelector('.slot .car'), to = [...document.querySelectorAll('.slot')].find((x) => !x.querySelector('.car') && x.dataset.drop), a = c.getBoundingClientRect(), z = to.getBoundingClientRect(), id = c.dataset.car, k = to.dataset.drop;
        const ev = (t, x, y, el) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: x, clientY: y })); ev("pointerdown", a.x + 5, a.y + 5, c); ev("pointermove", z.x + 9, z.y + 9, document.body); ev("pointermove", z.x + 10, z.y + 10, document.body); ev("pointerup", z.x + 10, z.y + 10, document.body);
        return !![...document.querySelectorAll('.slot')].find((x) => x.dataset.drop === k).querySelector(`[data-car="${id}"]`); });
      assert.ok(r, "離したらすぐその区画に"); await qp.waitForTimeout(400); await qp.click("#undo"); await qp.waitForFunction(() => !document.querySelector("#pend").textContent); }
    const b1 = JSON.stringify(day(1)); await qp.click('[data-act="toAll"]'); await wait(); assert.strictEqual(day(1).mv[vid].to, td[0], "③の移動も写る"); await qp.click("#undo"); await wait(); assert.strictEqual(JSON.stringify(Object.entries(day(1).at).sort()), JSON.stringify(Object.entries(JSON.parse(b1).at).sort())); assert.ok(!(day(1).mv || {})[vid]);
    await qp.click('[data-tab="sum"]'); assert.strictEqual(await q('[data-sc="3"]').getAttribute("aria-pressed"), "true"); await qp.click('[data-tab="lot"]');
    await qp.reload(); await qp.waitForSelector("[data-park-moves]"); await qp.click('[data-day="4"]'); assert.ok(await q(`[data-move="${vid}"]`).count(), "開き直しても同じ場面・移動が残る");
    // まとめて自動：手で動かした車はそのまま・火曜も①〜③が入る・かぶらない → 元に戻す
    { const b5 = day(2) && JSON.stringify(day(2).at); await qp.click('[data-act="autoW"]'); await qp.waitForTimeout(1500); assert.strictEqual(day(5).mv[vid].to, td[0]); assert.ok(Object.keys(day(2).mv).length >= 3 && day(2).at[vid], "火曜の①と③"); for (const d of [0, 1, 2, 3, 4]) { const v = await qp.evaluate((d) => Object.values(window.__parkDebug.view(d, 3).at), d); assert.strictEqual(new Set(v).size, v.length); } await qp.click("#undo"); await qp.waitForTimeout(1500); assert.ok(!Object.keys((day(2) || {}).mv || {}).length); }
    await qp.click('[data-act="home"]'); await wait(); assert.deepStrictEqual(day(5).mv, {}); assert.strictEqual(day(5).at[vid], vs, "①②は残る"); await qp.click('[data-sc="2"]'); }
  // 一般職員は見るだけ
  const yk = rows().find((r) => r[1] === "八壁"), no = String(yk[0]).replace(/^'/, "").padStart(3, "0"), pin = String(yk[3]).replace(/^'/, "").padStart(4, "0");
  { const tk = api("", "auth.login", [no, pin, "x"]).data.token; api(tk, "auth.changePin", [pin, "6281"]); }
  const G = await open("parking.html", { width: 390, height: 844 }, boot(MON), "parking_ro.html"); await login(G.pg, no, "6281");
  assert.ok(await G.pg.locator("#ro").isVisible()); assert.strictEqual(await G.pg.locator("[data-act]").count(), 0, "変えるボタンは出ない"); await G.pg.locator("#view .car").first().click(); assert.ok(!(await G.pg.locator("#bar").isVisible())); await G.pg.locator("#view .slot.free").first().click(); assert.ok(!(await G.pg.locator("#pick").isVisible()), "見るだけの人は選べない");
  // 送迎表の職員・車両のタブに車通勤と普通車／軽
  const V = await open("sougei.html", { width: 1400, height: 900 }, boot(MON).replace('"v1"', '"v2"'), "sougei_park.html"); await V.pg.waitForSelector("#sghNo"); await V.pg.waitForTimeout(120); await V.pg.fill("#sghNo", "000"); await V.pg.fill("#sghPin", "5829"); await V.pg.click("#sghGo"); await V.pg.waitForTimeout(5000); await V.pg.screenshot({ path: "g_parking_v.png" });
  await V.pg.click('button:text-is("職員")'); const id = kv("v2:master").staff.find((x) => x.name === "井川").id;
  await V.pg.check(`[data-commute="${id}"]`); await V.pg.selectOption(`[data-car-type="${id}"]`, "軽"); let st = {}; for (let i = 0; i < 30 && st.carType !== "軽"; i++) { await V.pg.waitForTimeout(300); st = kv("v2:master").staff.find((x) => x.name === "井川"); }
  assert.ok(st.commute && st.carType === "軽", "職員のタブで保存"); await V.pg.screenshot({ path: "g_parking_staff.png" });
  { await V.pg.click('button:text-is("週間パターン")'); const l = V.pg.locator("[data-pattern-park]"); await l.waitFor(); assert.match(await l.getAttribute("href"), /page=parking&d=\d{4}-\d\d-\d\d/, "週間パターンから駐車場へ"); }
  const vid = kv("v2:master").vehicles[0].id; await V.pg.click('button:text-is("車両")'); await V.pg.selectOption(`[data-veh-type="${vid}"]`, "軽"); await V.pg.waitForTimeout(2500); assert.strictEqual(kv("v2:master").vehicles[0].carType, "軽", "車両のタブで保存");
  { // 朝の置き場（公用車）・停める所（職員）を送迎表で選ぶ → 駐車場の一覧に出る
    const vh = (n) => kv("v2:master").vehicles.find((x) => x.name === n), sel = (n) => V.pg.locator(`[data-veh-home="${vh(n).id}"]`);
    assert.deepStrictEqual([await sel("トラッキー").inputValue(), await sel("ノンタン").inputValue(), await sel("セレナ").inputValue()], ["川津", "あいのて", "嫁島"]); assert.match(await sel("ドラ").inputValue(), /^リベ/);
    await sel("ノンタン").selectOption("津田"); await V.pg.screenshot({ path: "g_parking_veh.png" }); await V.pg.click('button:text-is("職員")'); await V.pg.selectOption(`[data-park-at="${id}"]`, "嫁島");
    for (let i = 0; i < 30 && !(kv("v2:master").staff.find((x) => x.id === id).parkAt && vh("ノンタン").homeAt); i++) await V.pg.waitForTimeout(300); await V.pg.locator(`[data-park-at="${id}"]`).scrollIntoViewIfNeeded(); await V.pg.screenshot({ path: "g_parking_staff.png" });
    assert.strictEqual(vh("ノンタン").homeAt, "津田"); await Q.pg.click('[data-tab="set"]').catch(() => {}); await Q.pg.reload(); await Q.pg.waitForSelector("[data-park-wait]"); await Q.pg.click('[data-tab="set"]');
    assert.match(await Q.pg.textContent('[data-car-row="s:井川"]'), /嫁島に停める/); assert.match(await Q.pg.textContent('[data-car-row="v:ノンタン"]'), /津田に停める（所属はあいのて）/); assert.strictEqual(await Q.pg.locator('[data-area="a7"]').inputValue(), "リベルタ"); await Q.pg.screenshot({ path: "g_parking_set2.png" }); }
  { // ログインの画面で番号を入れている途中・ログインした直後に、裏の読み込みの「ログインが要る」返事が届いても、入れた番号は消えない・ログインの画面に戻らない
    const L = await open("parking.html", { width: 390, height: 844 }, boot(MON), "parking_login.html"), lp = L.pg; await lp.waitForSelector("#sghNo");
    await lp.fill("#sghNo", "000"); await lp.fill("#sghPin", "5829"); const code = await lp.evaluate(() => SGHost.call("push.prefs").then(() => "ok", (e) => e.code)); assert.strictEqual(code, "auth");
    assert.deepStrictEqual([await lp.inputValue("#sghNo"), await lp.inputValue("#sghPin")], ["000", "5829"], "入れた番号が残る");
    DELAY = async (m) => { if (m === "push.prefs") await new Promise((r) => setTimeout(r, 2500)); };
    await lp.evaluate(() => { window.__late = SGHost.call("push.prefs").then(() => "ok", (e) => e.code); }); await lp.click("#sghGo"); await lp.waitForSelector("[data-park-wait]", { timeout: 15000 });
    assert.strictEqual(await lp.evaluate(() => window.__late), "auth"); await lp.waitForTimeout(200); DELAY = null; assert.strictEqual(await lp.locator("#sghLogin").count(), 0, "ログインしたまま"); }
  { // 車通勤の職員が1人もいない → 「全員の場所が決まっています」と出さない・理由と、現体制版だけにチェックがある人を出す（2026-12-30 依頼者）
    const k0 = {}; for (const k of ["master", "v2:master", "v3:master"]) { const m = kv(k), base = JSON.parse(JSON.stringify(m)); k0[k] = base; m.staff.forEach((x) => { x.commute = k === "master" && x.name === "日野"; }); api(t, "kv.merge", [{ key: k, base, mine: m, baseKnown: true }]); }
    const N = await open("parking.html", { width: 1280, height: 860 }, boot(MON), "parking_none.html"), np = N.pg; await login(np, "000", "5829"); await np.click('[data-sc="1"]'); assert.match(await np.textContent("[data-park-default]"), /いつもの形.*カレンダーの休み・時間休み・時間変更は入りません/); assert.strictEqual(await np.locator("[data-staff-why]").count(), 0, "①は公用車だけ");
    for (const sc of [2, 3]) { await np.click(`[data-sc="${sc}"]`); assert.match(await np.textContent("[data-park-wait] h2"), /職員の車は1台も出ていません/); }
    const w = (await np.locator("[data-staff-why]").allTextContents()).join(); assert.match(w, /チェックが付いている職員がいません。送迎表（新体制版）/); assert.match(w, /現体制版だけで.*日野/); assert.match(w, /新体制版の職員の一覧：\d+人のうち、チェックは0人・最後の保存 \d+\/\d+ \d+:\d+/); await np.screenshot({ path: "g_parking_none.png" });
    { // 2026-12-31 依頼者「新体制版でも☑入ってるはず」：職員のタブで「変更を使い始める日」に先の日付を入れてから付けた☑でも、駐車場に名前が出る
      const m = kv("v2:master"), base = JSON.parse(JSON.stringify(m)), h = m.staff.find((x) => x.name === "井川"), old = JSON.parse(JSON.stringify(h)); h.commute = true; m.peopleUntil = [{ until: "2027-03-31", staff: { [h.id]: old } }]; api(t, "kv.merge", [{ key: "v2:master", base, mine: m, baseKnown: true }]);
      await np.click('[data-tab="set"]'); await np.click('[data-act="reread"]'); await np.click('[data-tab="lot"]').catch(() => {}); await np.click('[data-sc="2"]'); await np.waitForFunction(() => { const h = document.querySelector("[data-park-wait]"); return h && !/1台も/.test(h.textContent) && /井川/.test(document.body.textContent); }, null, { timeout: 8000 }); assert.strictEqual((await np.locator("[data-staff-why]").allTextContents()).filter((x) => /付いている職員がいません|来ない/.test(x)).length, 0); }
    for (const k in k0) { const m = kv(k); api(t, "kv.merge", [{ key: k, base: m, mine: k0[k], baseKnown: true }]); } await np.click('[data-tab="set"]'); await np.click('[data-act="reread"]'); await np.click('[data-tab="lot"]').catch(() => {}); await np.waitForFunction(() => document.querySelector("[data-park-wait] h2") && !/1台も/.test(document.querySelector("[data-park-wait] h2").textContent), null, { timeout: 8000 }); assert.match(await np.textContent("[data-park-wait] h2"), /職員\d+人の場所が決まっています|場所が未定/); }
  // 2月1日からの放デイ（13台）
  g.ctx.today_ = () => "2027-02-01"; const F = await open("parking.html", { width: 390, height: 844 }, boot(MON), "parking_feb.html"), fp = F.pg; await login(fp, "000", "5829"); await fp.click('[data-site="d4"]');
  { const H = {}; for (let n = 1; n <= 13; n++) H[n] = await fp.locator('[data-park-map="a6"] .slot').filter({ has: fp.locator(`small:text-is("${n}")`) }).boundingBox(); const B = await fp.locator(".bld").boundingBox();
    assert.strictEqual(await fp.locator(".area .slot").count(), 13, "2月から13台"); await fp.locator(".area").first().screenshot({ path: "g_parking_hd2.png" }); assert.ok(H[1].y === H[3].y && H[4].x === H[1].x && H[12].x === H[3].x && H[12].y > H[9].y && H[3].x + H[3].width <= B.x + 2 && H[13].y + H[13].height < B.y && H[13].x > H[3].x + 100 && H[13].x + H[13].width <= 391, "2月の放デイの並び " + JSON.stringify([H[3], H[12], H[13], B])); }
  const real = (e) => e.filter((x) => !/net::ERR|Failed to load|offline|propList/.test(x)); for (const x of [P, Q, G, V, F]) assert.deepStrictEqual(real(x.errs), []);
  console.log("駐車場 OK"); await b.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
