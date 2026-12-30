// カレンダーの「別の日にコピー」（2026-12-30 依頼者「コピーがうまいこと動いてない」）：全部のラベル・日付を選んだだけ・保存を押したとき・スマホ
const { chromium } = require("playwright"), assert = require("assert"), path = require("path"), fs = require("fs");
const { makeGas } = require("../gas/fakegas.js"); global.window = { __SG_EDITION: "v1" }; const E = require("../eng.cjs"), D = path.join(__dirname, "../gas/out");
(async () => {
  const g = makeGas(["Lib1_calcore.gs", "Lib2_merge.gs", "Lib3_calsync.gs", "Lib5_shift.gs", "Code.gs"].map((f) => path.join(D, f))); g.ctx.setup();
  const api = (t, m, a) => JSON.parse(JSON.stringify(g.ctx.api(t, m, JSON.parse(JSON.stringify(a)))));
  const pin0 = String(g.sheets.get("職員ID").data[1][3]).replace(/^'/, ""), t = api("", "auth.login", ["000", pin0, "n"]).data.token; api(t, "auth.changePin", [pin0, "5829"]);
  const m = E.mergeSeedMaster(null, E.seedMaster()); for (const k of ["master", "v2:master"]) api(t, "kv.cas", [{ key: k, rev: 0, value: m }]);
  const lib = m.users.find((u) => u.libertaAM || u.libertaPM).name, b = await chromium.launch();
  async function open(vp, date, name, phone) {
    const pg = await (await b.newContext({ viewport: vp, hasTouch: !!phone, isMobile: !!phone })).newPage(); pg.setDefaultTimeout(8000); pg.on("pageerror", (e) => { console.error(e); process.exit(1); }); pg.on("dialog", (d) => d.dismiss());
    await pg.exposeFunction("__gasApi", (tk, k, a) => api(tk, k, a));
    await pg.addInitScript(() => { window.google = { script: { run: (function mk(s, f) { return { withSuccessHandler: (x) => mk(x, f), withFailureHandler: (x) => mk(s, x), api: (tk, k, a) => window.__gasApi(tk, k, a).then((r) => s && s(r)) }; })() } }; });
    await pg.route("https://**/*", (r) => r.abort());
    fs.writeFileSync(path.join(__dirname, name), fs.readFileSync(path.join(D, "calendar.html"), "utf8").replace("/*__BOOT__*/", `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_DATE="${date}";`));
    await pg.goto("file://" + path.join(__dirname, name)); await pg.waitForSelector("#sghNo"); await pg.fill("#sghNo", "000"); await pg.waitForTimeout(120); await pg.fill("#sghPin", "5829"); await pg.click("#sghGo"); await pg.waitForSelector("#sghNo", { state: "detached" }); return pg;
  }
  const all = () => Object.values(api(t, "docs.query", [{ col: "days", from: "2026-12-01", to: "2027-02-28" }]).data.reduce((a, d) => Object.assign(a, d.events), {})).filter((e) => !e.deleted);
  const until = async (f, msg) => { for (let i = 0; i < 80; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(msg + " " + JSON.stringify(all().map((e) => [e.date, e.title]))); };
  // 1) 全部のラベル：もう入っている予定を開いて「＋1週間後」→「1日に入れる」。中身がそのまま同じ
  const day = "2026-12-08", nx = "2026-12-15", W = (o) => ({ date: day, endDate: day, allDay: true, start: "", end: "", place: "", memo: "メモ", members: [], ...o }), H = (s, e) => ({ allDay: false, start: s, end: e });
  const L = [
    W({ label: "leave", title: "日野 休み", sg: { type: "staff_off", staff: ["日野"] } }), W({ label: "leave", title: "八壁 PM休み", sg: { type: "staff_off", staff: ["八壁"], half: "pm" } }),
    W({ label: "leave", title: "白戸 中抜け", ...H("13:00", "15:00"), sg: { type: "staff_off", staff: ["白戸"], reason: "中抜け" } }),
    W({ label: "late", title: "春日 10:00出勤（遅刻）", sg: { type: "shift", staff: ["春日"], wstart: "10:00", reason: "遅刻" } }), W({ label: "early", title: "安達 15:30早退", sg: { type: "shift", staff: ["安達"], wend: "15:30", reason: "早退" } }),
    W({ label: "shift", title: "井川 10:00〜17:00", sg: { type: "shift", staff: ["井川"], wstart: "10:00", wend: "17:00", reason: "早出" } }), W({ label: "hwork", title: "岩田 休日出勤", ...H("09:00", "17:00"), sg: { type: "hwork", staff: ["岩田"] } }),
    W({ label: "sother", title: "高井 研修", ...H("10:00", "11:00"), tanto: ["高井"] }), W({ label: "other", title: "会議", ...H("10:00", "11:00") }),
    W({ label: "help", title: "ヘルプ（森）", ...H("10:00", "11:30"), sg: { type: "help", users: ["森"], staff: [] } }), W({ label: "hcancel", title: "黒田 8:00のヘルプキャンセル", sg: { type: "help_cancel", users: ["黒田"], at: "08:00" } }),
    W({ label: "idou", title: "ヘルプ（移動支援）森", ...H("13:00", "15:00"), sg: { type: "staff_plan", staff: [], users: ["森"] } }), W({ label: "user", title: "猪原 休み", sg: { type: "user_absent", users: ["猪原"] } }),
    W({ label: "ride", title: "森 迎え9:30", sg: { type: "user_time", users: ["森"], meet: "09:30" } }), W({ label: "rsend", title: "中村 送り先病院", sg: { type: "user_time", users: ["中村"], sendPlace: "病院" } }),
    W({ label: "extra", title: "馬場 利用日外利用", sg: { type: "user_extra", users: ["馬場"] } }), ...[["monitor", "モニタリング"], ["shien", "支援会議"], ["nintei", "認定調査"], ["mendan", "面談"]].map(([k, n]) => W({ label: k, title: `${n}（森）`, ...H("13:30", "14:30"), place: "自宅", sg: { type: "staff_plan", staff: ["日野", "八壁"], users: ["森"] } })),
    W({ label: "liberta", title: lib + " リベルタ", sg: { type: "liberta", users: [lib], lib: "off", lfrom: "am", lto: "pm" } }), W({ label: "ikiiki", title: "中村 いきいき", endDate: "2026-12-09", users: ["中村"], stay: { from: day, fromT: "17:00", to: "2026-12-10", toT: "09:00" } }),
    W({ label: "uother", title: "山崎 入浴", users: ["山崎"], tbd: true }) ];
  L.forEach((ev, i) => { const r = api(t, "cal.apply", [{ kind: "upsert", opId: "op_copy" + (1000 + i), id: "ev_copy" + (1000 + i), baseRev: null, ev }]); assert.ok(r.ok !== false, JSON.stringify(r)); });
  const P = await open({ width: 1280, height: 900 }, day, "g_copy.html"); await P.click(`[data-day="${day}"]`, { position: { x: 8, y: 8 } }); await P.waitForFunction((n) => document.querySelectorAll("#panel .ev-row").length >= n, L.length, { timeout: 5000 }).catch(async () => { console.log(await P.locator("#panel .ev-row").count(), all().length); await P.screenshot({ path: "g_copy_x.png" }); });
  const bad = [];
  for (let i = 0; i < L.length; i++) {
    const src = all().find((e) => e.id === "ev_copy" + (1000 + i)); await P.locator(`#panel [data-ev="${src.id}"]`).first().click(); await P.click("[data-copy-open]"); await P.click('[data-copy-next="7"]'); await P.click("[data-copy-go]");
    if (!(await P.locator("[data-copy-ok]").count())) { bad.push(L[i].label + "：" + (await P.textContent("#f-err"))); }
    else { assert.match(await P.textContent("[data-copy-ok]"), /12\/15\(火\) に入れました/); let c; const f = () => (c = all().find((e) => e.date === nx && e.label === src.label && JSON.stringify([e.sg && [e.sg.staff, e.sg.users, e.sg.half], e.tanto, e.users]) === JSON.stringify([src.sg && [src.sg.staff, src.sg.users, src.sg.half], src.tanto, src.users]))); for (let k = 0; k < 50 && !f(); k++) await P.waitForTimeout(100);
      if (!c) bad.push(src.label + "：入っていない"); else for (const k of ["allDay", "start", "end", "place", "memo", "tbd", "sg"]) try { assert.deepStrictEqual(c[k], src[k]); } catch (x) { bad.push(`${src.label} ${k}：${JSON.stringify(src[k])} → ${JSON.stringify(c[k])}`); } }
    await P.locator("#ov [data-close]").last().click(); await P.waitForSelector("#ov", { state: "detached" });
  }
  assert.deepStrictEqual(bad, [], "全部のラベルがコピーできる");
  assert.deepStrictEqual(all().find((e) => e.label === "ikiiki" && e.date === nx).stay, { from: nx, fromT: "17:00", to: "2026-12-17", toT: "09:00" });
  // 2) 何日も続く予定の「次の日」は、終わりの次の日から
  api(t, "cal.apply", [{ kind: "upsert", opId: "op_copylong1", id: "ev_copylong1", baseRev: null, ev: W({ label: "leave", title: "三島 休み", date: "2026-12-21", endDate: "2026-12-23", sg: { type: "staff_off", staff: ["三島"] } }) }]); await P.reload(); await P.waitForSelector('[data-day="2026-12-21"]'); await P.click('[data-day="2026-12-21"]', { position: { x: 8, y: 8 } }); await P.locator('#panel [data-ev="ev_copylong1"]').first().click();
  await P.click("[data-copy-open]"); await P.click('[data-copy-next="1"]'); assert.strictEqual(await P.locator('[data-copy-date="2026-12-24"]').count(), 1); await P.click("[data-copy-go]"); await until(() => all().some((e) => e.title === "三島 休み" && e.date === "2026-12-24" && e.endDate === "2026-12-26"), "続く予定"); await P.locator("#ov [data-close]").last().click();
  // 3) スマホ：日付を選んだだけで入る（「ほかの日も足す」を押さない）・新しい予定はまだ入っていないと出る・「保存」でも一緒に入る
  const M = await open({ width: 390, height: 844 }, "2027-01-12", "g_copy_sp.html", true); await M.waitForSelector('[data-day="2027-01-12"]');
  const nw = async (nm) => { await M.click("#addBtn"); await M.locator("label:has(#f-grp-user)").click(); await M.locator("label:has(#f-label-user)").click(); await M.fill("#f-date", "2027-01-12"); await M.fill("#f-enddate", "2027-01-12"); await M.fill("#f-sgq-users", nm); await M.click(`[data-sgpick="users"][data-name="${nm}"]`); await M.click("[data-copy-open]"); };
  const on = (nm) => all().filter((e) => e.label === "user" && e.sg.users[0] === nm && e.date >= "2027-01-01").map((e) => e.date).sort().join();
  await nw("森"); assert.ok(await M.locator("[data-copy-go]").isDisabled()); await M.fill("#cp-date", "2027-02-03"); assert.strictEqual(await M.textContent("[data-copy-go]"), "1日に入れる", "選んだだけで数に入る"); assert.strictEqual(await M.textContent("[data-copy-picked]"), "2/3(水) を選んでいます"); await M.locator("[data-copy-box]").scrollIntoViewIfNeeded(); await M.screenshot({ path: "g_copy_sp1.png" });
  await M.click("[data-copy-go]"); await until(() => on("森") === "2027-02-03", "日付を選んだだけで入る"); assert.match(await M.textContent("[data-copy-ok]"), /2\/3\(水\) に入れました.*1\/12\(火\) の分はまだ入っていません/s); await M.waitForTimeout(300); await M.screenshot({ path: "g_copy_sp2.png" });
  assert.strictEqual(await M.locator("[data-copy-date]").count(), 0); await M.click("[data-hsave]"); await until(() => on("森") === "2027-01-12,2027-02-03", "元の日も保存"); 
  await nw("中村"); await M.click('[data-copy-next="1"]'); await M.fill("#cp-date", "2027-01-20"); await M.click("[data-hsave]"); await until(() => on("中村") === "2027-01-12,2027-01-13,2027-01-20", "保存を押しても選んだ日に入る"); await M.waitForSelector("#ov", { state: "detached" });
  // 同じ予定がある日を選んで保存：だまって捨てず知らせる → もう一度「保存」で元の予定は入る
  await nw("森"); await M.fill("#f-date", "2027-01-14"); await M.fill("#f-enddate", "2027-01-14"); await M.fill("#cp-date", "2027-02-03"); await M.click("[data-hsave]"); await M.waitForSelector("#f-err:not([hidden])"); assert.match(await M.textContent("#f-err"), /2\/3\(水\)：同じ予定がもう入っています.*まだ保存していません/); assert.ok(!on("森").includes("01-14")); await M.click("[data-hsave]"); await until(() => on("森") === "2027-01-12,2027-01-14,2027-02-03", "もう一度保存");
  console.log("別の日にコピー OK " + L.length + "種類"); await b.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
