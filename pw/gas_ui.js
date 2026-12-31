// ブラウザでGoogle版の画面を動かす：google.script.run を Node 側の模擬サーバーにつなぐ
const { chromium } = require("playwright");
// 送迎表の日付選び（DatePop）で日を選ぶ。今日の月から前の月へ戻って押し、日付が変わったのを確かめる（今日の日付に左右されないように）
async function goDay(pg, ds) {
  const [y, m, d] = ds.split("-").map(Number), want = `${m}/${d}(`;
  for (let t = 0; t < 3; t++) {
    if (!(await pg.locator('[aria-label="日付を選ぶ"]').count())) await pg.click("[data-datepop]");
    await pg.waitForSelector('[aria-label="日付を選ぶ"]');
    for (let i = 0; i < 24 && !(await pg.locator(`[aria-label="日付を選ぶ"] [data-day="${ds}"]`).count()); i++) { await pg.click('[aria-label="日付を選ぶ"] [aria-label="前の月"]'); await pg.waitForTimeout(100); }
    if (!(await pg.locator(`[aria-label="日付を選ぶ"] [data-day="${ds}"]`).count())) { await pg.waitForTimeout(1000); continue; }   // 開いた直後に日付が入り直ると月が戻る＝もう一度
    await pg.click(`[aria-label="日付を選ぶ"] [data-day="${ds}"]`); await pg.waitForTimeout(300);
    if ((await pg.textContent("[data-datepop]")).startsWith(want)) return;
  }
  throw new Error("日付を選べませんでした " + ds + " / " + (await pg.textContent("[data-datepop]")));
}
const assert = require("assert");
const path = require("path"), fs = require("fs");
const { makeGas } = require("../gas/fakegas.js");
global.window = {}; global.SGKV = require("../kvsync.js");
const engFor = (ed) => { global.window = { __SG_EDITION: ed }; delete require.cache[require.resolve("../eng.cjs")]; return require("../eng.cjs"); };
// ラベルは2段（2026-11-05）：1段目（職員／利用者／その他予定）を押してから2段目
const pickLabel = async (pg, k) => { const g = { leave: "staff", late: "staff", early: "staff", shift: "staff", hwork: "staff", sother: "staff", other: "other" }[k] || "user"; await pg.locator(`label:has(#f-grp-${g})`).click(); await pg.waitForTimeout(250); if (k !== "other") await pg.locator(`label:has(#f-label-${k})`).click(); };
const D = path.join(__dirname, "../gas/out");
(async () => {
  const g = makeGas(["Lib1_calcore.gs", "Lib2_merge.gs", "Lib3_calsync.gs", "Lib5_shift.gs", "Code.gs"].map((f) => path.join(D, f))); g.ctx.setup();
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
  const b = await chromium.launch();
  async function open(file, vp, boot, outName, extraInit) {
    const ctx = await b.newContext({ viewport: vp, colorScheme: "light" }); const pg = await ctx.newPage();
    const errs = []; pg.on("pageerror", (e) => errs.push(String(e))); pg.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text().slice(0, 200)); });
    await pg.exposeFunction("__gasApi", (tk, m, a) => api(tk, m, a));
    await pg.addInitScript(() => { window.google = { script: { run: (function mk(s, f) { return { withSuccessHandler: (x) => mk(x, f), withFailureHandler: (x) => mk(s, x), api: (tk, m, a) => { if (m === "names.list" && window.__failNames) { setTimeout(() => f && f(new Error("テストの失敗")), 30); return; } const h = m === "docs.query" && window.__HOLDQ; if (h) window.__QN = (window.__QN || 0) + 1; setTimeout(() => window.__gasApi(tk, m, a).then((r) => setTimeout(() => s && s(r), h || 0), (e) => f && f(e)), 30); } }; })() } }; });
    if (extraInit) await pg.addInitScript(extraInit);
    await pg.route("https://**/*", async (r) => { const u = r.request().url(); for (const k in LOC) if (u.endsWith(k)) return r.fulfill({ path: LOC[k], contentType: "application/javascript" }); return r.abort(); });
    const html = fs.readFileSync(path.join(D, file), "utf8").replace("/*__BOOT__*/", boot);
    const out = "g_" + (outName || file);   // 同じ画面を別の版で開くときは別の名前（開き直したときに混ざらない）
    fs.writeFileSync(path.join(__dirname, out), html);
    await pg.goto("file://" + path.join(__dirname, out)); return { pg, errs };
  }
  // ログインしたままのアドレス（…&k=鍵。iPhoneのSafariは閉じるとログインの記録が消えることがある。2026-11-10 依頼者）：記録の無い端末でも鍵でログインして開く
  { const key = api(t, "auth.deviceLink", []).data.key;
    const K = await open("calendar.html", { width: 390, height: 844 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_KEY="${key}";`, "calendar_key.html");
    await K.pg.waitForTimeout(2500);
    assert.strictEqual(await K.pg.locator("#sghNo").count(), 0, "鍵のアドレスならログイン画面を出さない");
    assert.ok(await K.pg.locator(".sgh-chip").count() > 0, "ログインしている");
    assert.strictEqual((await K.pg.locator("[data-menu-btn]").innerText()).trim(), "☰ メニュー", "ボタンの名前は「メニュー」（番号は出さない。2026-11-21 依頼者）");
    assert.strictEqual((await K.pg.locator("[data-me-name]").innerText()).trim(), "管理者", "名字はとなりに別で");
    { // 通知の設定：種類ごとにチェック（2026-11-21 依頼者）
      await K.pg.locator(".sgh-chip").first().click(); await K.pg.waitForTimeout(200); await K.pg.click('[data-a="push"]');
      await K.pg.waitForSelector('[data-pp="tomorrow"]', { timeout: 10000 });
      assert.strictEqual(await K.pg.locator("[data-pp]").count(), 6, "6つの種類");
      await K.pg.uncheck('[data-pp="tomorrow"]'); await K.pg.waitForSelector("text=保存しました ✓", { timeout: 10000 });
      assert.strictEqual(api(key, "push.prefs", []).data.tomorrow, false, "サーバーに覚える");
      await K.pg.check('[data-pp="tomorrow"]'); await K.pg.waitForTimeout(1500); assert.strictEqual(api(key, "push.prefs", []).data.tomorrow, true);
      // 今日の予定の通知を自分に試し送り（2026-11-30 依頼者「当日の通知が来ない」）：登録の無い人には登録のしかたを出す
      await K.pg.click("[data-push-test]"); await K.pg.waitForFunction(() => !/送っています/.test(document.querySelector("[data-push-test-msg]").textContent) && document.querySelector("[data-push-test-msg]").textContent, null, { timeout: 15000 });
      const tm = await K.pg.textContent("[data-push-test-msg]"); assert.ok(/登録がありません|準備ができていません|台に送りました/.test(tm), "試し送りの結果 " + tm);
      await K.pg.click("#sghClose"); await K.pg.waitForTimeout(200); console.log("通知の設定（種類ごと）OK"); }
    await K.pg.locator(".sgh-chip").first().click(); await K.pg.waitForTimeout(200);
    await K.pg.click('[data-a="keep"]'); await K.pg.waitForTimeout(200); await K.pg.click("#sghKeepGo"); await K.pg.waitForTimeout(1500);
    const link = await K.pg.locator("#sghKeepUrl").inputValue();
    assert.ok(/^https:\/\/script\.google\.com\/macros\/s\/TEST\/exec\?page=calendar&k=[0-9a-f]{64}$/.test(link), "専用のアドレス " + link);
    assert.deepStrictEqual(await K.pg.evaluate(() => { const a = document.querySelector("[data-keep-open]"); return [a.textContent.trim(), a.target, a.getAttribute("href")]; }), ["ブラウザ（Safari）で開く", "_blank", link], "ブラウザで開く（新しいページ。2026-12-15 依頼者「ホーム画面に追加のボタンが出ない」）");
    await K.pg.locator("[data-keep]").screenshot({ path: "g_keep_link.png" });
    { // iPhone では Safari そのものを開く「x-safari-https://…」（2026-12-16 依頼者「サファリで開いた状態にならずに、下から共有のマークがだせない」）
      await K.pg.evaluate(() => Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148" }));
      await K.pg.click("#sghClose").catch(() => {}); await K.pg.waitForTimeout(200);
      await K.pg.locator(".sgh-chip").first().click(); await K.pg.waitForTimeout(200);
      await K.pg.click('[data-a="keep"]'); await K.pg.waitForTimeout(200); await K.pg.click("#sghKeepGo"); await K.pg.waitForTimeout(1500);
      const l2 = await K.pg.locator("#sghKeepUrl").inputValue(), h2 = await K.pg.getAttribute("[data-keep-open]", "href");
      assert.strictEqual(h2, "x-safari-" + l2, "iPhoneは x-safari-https://…");
      assert.ok(/Safari が開きます/.test(await K.pg.textContent("[data-keep]")), "案内"); }
    assert.deepStrictEqual(K.errs.filter((x) => !/Failed to load resource/.test(x)), [], "画面エラーなし"); await K.pg.context().close();
    api(key, "auth.logout", [key]);
    const K2 = await open("calendar.html", { width: 390, height: 844 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_KEY="${key}";`, "calendar_key2.html");
    await K2.pg.waitForTimeout(2500);
    assert.ok(await K2.pg.locator("#sghNo").count() > 0, "ログアウトした鍵ではログイン画面");
    await K2.pg.context().close();
    // 端末に古い（使えなくなった）ログインが残っていても、鍵のアドレスで開けば鍵でログインする（2026-11-21 依頼者「ログイン維持する画面がやはり毎回ログインを求められる」）
    const kOld = api(t, "auth.deviceLink", []).data.key, kNew = api(t, "auth.deviceLink", []).data.key;
    const bootK = (k) => `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_KEY="${k}";`;
    const K3 = await open("calendar.html", { width: 390, height: 844 }, bootK(kOld), "calendar_key3.html");
    await K3.pg.waitForTimeout(2500); assert.strictEqual(await K3.pg.locator("#sghNo").count(), 0, "前の鍵でログイン");
    api(kOld, "auth.logout", [kOld]);   // 端末に残っている前のログインは使えなくなる
    fs.writeFileSync(path.join(__dirname, "g_calendar_key4.html"), fs.readFileSync(path.join(D, "calendar.html"), "utf8").replace("/*__BOOT__*/", bootK(kNew)));
    await K3.pg.goto("file://" + path.join(__dirname, "g_calendar_key4.html")); await K3.pg.waitForTimeout(2500);
    assert.strictEqual(await K3.pg.locator("#sghNo").count(), 0, "新しい鍵のアドレスで開くと、古いログインが残っていても鍵でログイン");
    assert.strictEqual(await K3.pg.evaluate(() => SGHost.store.get("sg:token")), kNew, "端末にも新しい鍵を覚える");
    await K3.pg.context().close(); console.log("ログインしたままのアドレス OK（古いログインが残っていても）"); }
  { // 入口のページ（Cloudflare）の中で開いたとき：画面どうしのリンクも入口を通す。送迎表の右のカレンダーだけは Google を直接（2026-11-16）
    const W = await open("calendar.html", { width: 390, height: 844 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_WRAP="https://nanairo.example.workers.dev";`, "calendar_wrap.html");
    await W.pg.waitForTimeout(500);
    const u = await W.pg.evaluate(() => [SGHost.url("?page=shift"), SGHost.url("?page=sougei&e=v2"), SGHost.url("?page=calendar&embed=1"), SGHost.wrap]);
    assert.deepStrictEqual(u, ["https://nanairo.example.workers.dev/?page=shift", "https://nanairo.example.workers.dev/?page=sougei&e=v2", "https://nanairo.example.workers.dev/?page=calendar&embed=1", "https://nanairo.example.workers.dev"], JSON.stringify(u));
    const W2 = await open("calendar.html", { width: 390, height: 844 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_WRAP="javascript:alert(1)";`, "calendar_wrap2.html");
    await W2.pg.waitForTimeout(500);
    assert.strictEqual(await W2.pg.evaluate(() => SGHost.url("?page=shift")), "https://script.google.com/macros/s/TEST/exec?page=shift", "おかしな入口は使わない");
    await W.pg.context().close(); await W2.pg.context().close(); console.log("入口のページのリンク OK"); }
  // スマホ：余村慎がログインして AM休 を押す
  const boot = `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_DATE="${date}";try{localStorage.setItem("sg:dGo",JSON.stringify({d:"${date}",at:Date.now()}))}catch(e){}`;
  const { pg, errs } = await open("calendar.html", { width: 390, height: 844 }, boot);
  await pg.waitForTimeout(800); await pg.screenshot({ path: "g_login.png" });
  await pg.fill("#sghNo", yo[0]); await pg.fill("#sghPin", String(yo[3])); await pg.click("#sghGo"); await pg.waitForTimeout(800);
  await pg.fill("#sghOld", String(yo[3])); await pg.fill("#sghNew", "3871"); await pg.fill("#sghNew2", "3871");
  await pg.evaluate(() => { const f = document.getElementById("sghPinF"); f.requestSubmit(); f.requestSubmit(); });   // 2回押し（Enterとクリック）でもエラーにならない await pg.waitForTimeout(2500);
  await pg.screenshot({ path: "g_cal.png" });
  await pg.waitForTimeout(500); assert.ok(await pg.locator("#shiftBtn").isVisible(), "男性のシフト表に入っている余村慎さん（一般）にはシフト表のボタン");
  await pg.click(`.cell[data-day="${date}"]`); await pg.waitForTimeout(400);   // スマホは日を押すと一覧が出て、その中に「休みを入れる」
  assert.strictEqual(await pg.locator("#qKind, .ds-quick, .quick").count(), 0, "「予定を入れる（この日）」の欄は出さない");
  { // 日の一覧の前の日・次の日（2026-11-17 依頼者）。月をまたいでも移る
    const h = () => pg.locator(".ds-head h2").innerText(), step = async (d) => { await pg.click(`.daysheet [data-day-step="${d}"]`); await pg.waitForTimeout(300); };
    await step(1); assert.ok((await h()).startsWith("11月3日 火曜日"), "次の日 " + await h());
    await step(-1); await step(-1); assert.ok((await h()).startsWith("11月1日 日曜日"), "前の日 " + await h());
    await step(-1); assert.ok((await h()).startsWith("10月31日 土曜日"), "前の月へ " + await h());
    await step(1); await step(1); assert.ok((await h()).startsWith("11月2日 月曜日"), "戻る " + await h());
    // 左右になぞっても移る（2026-11-17 依頼者「左右スワイプで日付が変わるように」）。左へ＝次の日
    const swipe = (x0, x1) => pg.evaluate(([a, b]) => { const el = document.querySelector(".daysheet .ds-list, .daysheet .empty, .daysheet .ds-head h2");
      const mk = (type, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] })); };
      mk("touchstart", a); for (let k = 1; k <= 6; k++) mk("touchmove", a + (b - a) * k / 6); mk("touchend", b); }, [x0, x1]);
    // 紙を送るように：作り直すのは中身だけ（日の一覧の枠はそのまま＝下から出てくる動きをやり直さない＝ちかちかしない）。高さは日によって変わらない（2026-11-17 依頼者）
    await pg.evaluate(() => { document.querySelector(".daysheet").dataset.keep = "1"; });
    const hgt = () => pg.evaluate(() => Math.round(document.querySelector(".daysheet").getBoundingClientRect().height));
    const h0 = await hgt();
    await swipe(320, 80); await pg.waitForTimeout(700); assert.ok((await h()).startsWith("11月3日 火曜日"), "左へなぞると次の日 " + await h());
    assert.strictEqual(await pg.evaluate(() => document.querySelector(".daysheet").dataset.keep), "1", "枠は作り直さない");
    assert.strictEqual(await hgt(), h0, "高さは同じ");
    await swipe(80, 320); await pg.waitForTimeout(700); assert.ok((await h()).startsWith("11月2日 月曜日"), "右へなぞると前の日 " + await h());
    await swipe(200, 170); await pg.waitForTimeout(500); assert.ok((await h()).startsWith("11月2日 月曜日"), "少しだけなら移らない（元に戻る）");
    assert.strictEqual(await pg.evaluate(() => document.querySelector(".ds-page").style.transform), "", "ページは元の位置");
    assert.ok(await pg.locator(".daysheet").isVisible(), "日の一覧は開いたまま");
    await pg.screenshot({ path: "g_cal_daystep.png" });
    console.log("日の一覧の前の日・次の日 OK"); }
  await pg.click(".daysheet [data-add-day]"); await pg.waitForTimeout(400);   // ＋から職員休み（AM休）
  await pickLabel(pg, "leave"); await pg.waitForTimeout(300);
  await pg.locator('label:has(input[name="w-leave"][value="am"])').click(); await pg.waitForTimeout(300);
  await pg.click("[data-hsave]"); await pg.waitForTimeout(2500);
  await pg.click("[data-day-close]"); await pg.waitForTimeout(300);
  await pg.screenshot({ path: "g_cal_after.png" });
  await pg.click("#addBtn"); await pg.waitForTimeout(400); await pg.screenshot({ path: "g_editor.png" });
  // 一般職員もすべてのラベルを使える（2026-10-31〜）。ほかの職員の分も入れられる
  const dis = await pg.$$eval('input[name="f-label"]', (o) => o.filter((x) => x.disabled).map((x) => x.value));
  assert.deepStrictEqual(dis, [], "押せないラベルはない");
  assert.strictEqual(await pg.evaluate(() => document.querySelector('input[name="f-label"]:checked').value), "leave", "一般職員の新しい予定は職員休みから");
  for (const k of ["help", "ride", "rsend", "user", "extra"]) {
    await pickLabel(pg, k); await pg.waitForTimeout(250);
    assert.ok(await pg.locator("#f-sgq-users").isVisible(), k + "：利用者を選ぶ欄が出る");
  }
  await pickLabel(pg, "help"); await pg.waitForTimeout(250);
  assert.ok(await pg.locator("#w-dest").isVisible(), "ヘルプの行き先も入力できる");
  await pg.locator(".sheet").screenshot({ path: "g_label_all.png" });
  await pickLabel(pg, "hwork"); await pg.waitForTimeout(400);
  await pg.click('[data-sgrm="staff"][data-name="余村慎"]'); await pg.waitForTimeout(200);
  assert.strictEqual(await pg.locator("#f-sgq-staff").count(), 1, "最初は自分。×で外すとほかの職員を選べる（2026-10-31〜）");
  await pg.fill("#f-sgq-staff", "余村慎"); await pg.click('[data-sgpick="staff"][data-name="余村慎"]'); await pg.waitForTimeout(300);
  await pg.locator(".sgbox").screenshot({ path: "g_sgbox.png" });
  const self = await pg.locator(".sgbox .sgchip").innerText(); assert.ok(self.includes("余村慎"));
  await pg.fill("#f-start", "09:00"); await pg.fill("#f-end", "17:00");      // 休日出勤は時間を入れる
  // スマホ：打っている間は下の帯を隠し、保存は右上（TimeTreeのように）
  assert.ok(await pg.evaluate(() => document.documentElement.classList.contains("kb")), "入力中の印");
  assert.ok(await pg.locator(".sheet-foot").isHidden(), "入力中は下の帯を隠す");
  assert.ok(await pg.locator("[data-hsave]").isVisible(), "右上に保存");
  // 右下にも保存（2026-11-11 依頼者）：入力中も見えている所の右下。押すと保存
  { const fb = await pg.locator("[data-fsave]").boundingBox(), vp = pg.viewportSize();
    assert.ok(fb && fb.x + fb.width > vp.width - 40 && fb.y + fb.height > vp.height - 80 && fb.y + fb.height <= vp.height, "右下に保存 " + JSON.stringify(fb)); }
  await pg.click("[data-fsave]"); await pg.waitForTimeout(2500);
  console.log("一般職員が選べないラベル:", dis.join("/"), "/ 休日出勤の職員:", self);
  const m = api(t, "kv.get", ["master"]).data.value, s = api(t, "kv.get", ["sheet:" + date]).data.value; const sid = m.staff.find((x) => x.name === "余村慎").id;
  assert.ok(s.staffOv[sid].workToday && s.staffOv[sid].start === "9:00" && s.staffOv[sid].end === "17:00", "休日出勤（時間）が送迎表に");
  console.log("スマホでAM休＋休日出勤 → 送迎表:", JSON.stringify(s.staffOv[sid]), "/ 画面エラー:", errs);
  const real = (a) => a.filter((x) => !/Failed to load resource/.test(x));   // 外部への通信はテストでは止めている（フォント・画像）
  assert.deepStrictEqual(real(errs), []);
  // 事務所PC：管理者が送迎表（現体制版）を開く
  api(t, "cal.apply", [{ kind: "upsert", opId: "op_pmleave1", id: "ev_pmleave1", baseRev: null, ev: { title: "高井 PM休", date, endDate: date, allDay: true, start: "", end: "", label: "leave", place: "", memo: "", members: [], sg: { type: "staff_off", staff: ["高井"], half: "pm" } } }]);   // PM休（退勤のコマ）
  { // 退勤のマスにほかのコマも入れておく（退勤を上下に動かす試し。2026-11-17 依頼者）
    const tk = api(t, "kv.get", ["master"]).data.value.staff.find((x) => x.name === "高井"), s0 = api(t, "kv.get", ["sheet:" + date]).data.value;
    const en = s0.staffOv[tk.id].end, [h, mi] = en.split(":").map(Number), sl = Math.floor((h * 60 + mi - 1) / 30) * 30, tm = `${Math.floor(sl / 60)}:${String(sl % 60).padStart(2, "0")}`;
    api(t, "kv.merge", [{ key: "sheet:" + date, base: s0, baseKnown: true, mine: { ...s0, blocks: [...s0.blocks, { id: "blkLeave1", kind: "block", time: tm, staffId: tk.id, label: "片付け", vehicleId: "" }],
      userAbsent: { ...(s0.userAbsent || {}), [api(t, "kv.get", ["master"]).data.value.users.find((x) => x.name === "猪原").id]: true } } }]); }   // 猪原（いつもは母と来所・母迎え）を欠席に
  const P = await open("sougei.html", { width: 1400, height: 900 }, boot);
  await P.pg.waitForTimeout(500); await P.pg.fill("#sghNo", "000"); await P.pg.fill("#sghPin", "5829"); await P.pg.click("#sghGo"); await P.pg.waitForTimeout(5000);
  await P.pg.screenshot({ path: "g_sougei.png" });
  { const tk = api(t, "kv.get", ["master"]).data.value.staff.find((x) => x.name === "高井");   // PM休：勤務の最後のコマに「退勤」
    const lv = P.pg.locator(`[data-leave="${tk.id}"]`); assert.strictEqual(await lv.count(), 1, "PM休の退勤のコマ"); assert.ok((await lv.innerText()).startsWith("退勤"));
    console.log("PM休の退勤:", await lv.innerText());
    // 同じマスのコマ（片付け）の下にある → ▲で上へ → 保存される → ▼で下へ
    const order = () => P.pg.evaluate((id) => { const td = document.querySelector(`[data-leave="${id}"]`).closest("td"); return [...td.querySelectorAll("[data-leave], [data-item-id]")].map((x) => x.dataset.leave ? "退勤" : x.lastElementChild.innerText.trim()); }, tk.id);
    const o0 = await order(); assert.ok(o0.length >= 2 && o0[o0.length - 1] === "退勤" && o0.includes("片付け"), "はじめはいちばん下 " + JSON.stringify(o0));
    await P.pg.click(`[data-leave-up="${tk.id}"]`); await P.pg.waitForTimeout(300);
    const o1 = await order(); assert.deepStrictEqual(o1, [...o0.slice(0, -2), "退勤", o0[o0.length - 2]], "▲で1つ上へ " + JSON.stringify(o1));
    for (let i = 0; i < o0.length; i++) if (!(await P.pg.locator(`[data-leave-up="${tk.id}"]`).isDisabled())) { await P.pg.click(`[data-leave-up="${tk.id}"]`); await P.pg.waitForTimeout(250); }
    assert.strictEqual((await order())[0], "退勤", "いちばん上まで（▲は押せなくなる）");
    await P.pg.waitForTimeout(3500);
    assert.strictEqual(api(t, "kv.get", ["sheet:" + date]).data.value.staffOv[tk.id].leaveAt, 0, "位置が保存される");
    await P.pg.click(`[data-leave-down="${tk.id}"]`); await P.pg.waitForTimeout(300);
    assert.strictEqual((await order())[1], "退勤", "▼で1つ下へ");
    console.log("退勤を同じマスで上下に動かす OK"); }
  { // 欠席の人は「迎え不要・送り不要（理由あり）」に出さない（2026-11-17 依頼者「猪原休みが入っているのに、こちらが消えていない」）。馬場さん（家族送り）は出る
    const tx = await P.pg.evaluate(() => [...document.querySelectorAll("div")].filter((d) => /^(迎え|送り)不要/.test((d.firstElementChild || {}).innerText || "")).map((d) => d.innerText).join(" | "));
    assert.ok(tx.includes("馬場") && !tx.includes("猪原"), "欠席の猪原さんは出さない: " + tx.slice(0, 300));
    console.log("欠席の人は迎え不要・送り不要に出さない OK"); }
  { const body0 = await P.pg.locator("#root").innerText();   // 見ていない箱（送迎の抜け・使える車）は出さない
    assert.ok(!body0.includes("送迎の抜けがあります") && !body0.includes("🚗 使える車") && !body0.includes("全員に迎え・送りが入っています"), "右の箱を出さない"); }
  // 日付ボタンの📅：カレンダーはボタンのすぐ下・左そろえに出る。日を押すとその日に
  { await P.pg.click("[data-datepop]"); await P.pg.waitForTimeout(200);
    const r = await P.pg.evaluate(() => { const b = document.querySelector("[data-datepop]").getBoundingClientRect(), p = document.querySelector('[aria-label="日付を選ぶ"]').getBoundingClientRect(); return { dx: Math.round(p.left - b.left), dy: Math.round(p.top - b.bottom) }; });
    await P.pg.locator('[aria-label="日付を選ぶ"]').screenshot({ path: "g_datepop.png" });
    assert.ok(Math.abs(r.dx) <= 1 && r.dy >= 0 && r.dy <= 8, "日付のカレンダーの位置 " + JSON.stringify(r));
    await P.pg.click('[data-day="2026-11-03"]'); await P.pg.waitForTimeout(400);
    assert.ok((await P.pg.locator("[data-datepop]").innerText()).startsWith("11/3"), "選んだ日に移る");
    await goDay(P.pg, "2026-11-02"); await P.pg.waitForTimeout(1500);
    assert.ok((await P.pg.locator("[data-datepop]").innerText()).startsWith("11/2")); console.log("日付のカレンダー: ボタンの下", JSON.stringify(r)); }
  // 訓練送り：チェックしない人は送り漏れに出る（通常の送りが別にある）、「通常の送りと同じ」にチェックした人は出ない
  { const m0 = api(t, "kv.get", ["master"]).data.value, s0 = api(t, "kv.get", ["sheet:" + date]).data.value;
    const r0 = s0.runs.find((r) => r.kind === "send" && !r.mode && r.userIds.length && !r.trainBothIds && !r.trainUserIds); const un = m0.users.find((u) => u.id === r0.userIds[0]).name;
    const unsent = async () => (await P.pg.locator('[data-unasg="send"] button').allInnerTexts()).some((x) => x.startsWith(un));
    const edit = async (fn) => { await P.pg.click(`[data-item-id="${r0.id}"]`); await P.pg.waitForTimeout(300); await fn(); await P.pg.click('button:text-is("保存")'); await P.pg.waitForTimeout(1500); };
    const kindSel = () => P.pg.locator('select:has(option[value="train_send"])');
    assert.ok(!(await unsent()), "はじめは送り漏れにいない");
    await edit(async () => { await kindSel().selectOption("train_send"); assert.ok(await P.pg.locator("[data-trainsame]").isVisible(), "訓練送りの便に「通常の送りと同じ」の欄"); });
    assert.ok(await unsent(), "チェックなしの訓練送り → 送り漏れに出る");
    await edit(async () => { await P.pg.locator(`[data-same="${un}"]`).check(); await P.pg.locator(".fixed [data-trainsame]").screenshot({ path: "g_trainsame.png" }).catch(() => {}); });
    assert.ok(!(await unsent()), "「通常の送りと同じ」→ 送り漏れに出ない");
    const s1 = api(t, "kv.get", ["sheet:" + date]).data.value.runs.find((r) => r.id === r0.id); assert.ok(s1.mode === "train" && s1.trainBothIds.includes(r0.userIds[0]));
    await edit(async () => { await P.pg.locator(`[data-same="${un}"]`).uncheck(); await kindSel().selectOption("send"); });   // 元に戻す
    // その時間に使えない車は赤字（2026-11-11 依頼者「この時間帯使用不可の車は赤文字に」）：ほかの便で使っている車・活動時間の車
    { const sx = api(t, "kv.get", ["sheet:" + date]).data.value, mv = api(t, "kv.get", ["master"]).data.value;
      const rA = sx.runs.find((r) => r.vehicleId && r.id !== r0.id && (r.kind === "meet" || r.kind === "send"));
      await P.pg.click(`[data-item-id="${r0.id}"]`); await P.pg.waitForTimeout(300);
      const tSel = P.pg.locator('input[placeholder="8:30"]').first(); const orig = await tSel.inputValue();
      await tSel.fill(rA.time); await P.pg.waitForTimeout(200);
      const ng = await P.pg.$$eval("[data-veh-ng]", (l) => l.map((o) => ({ id: o.getAttribute("data-veh-ng"), t: o.textContent, c: getComputedStyle(o).color, bg: getComputedStyle(o).backgroundColor })));
      assert.ok(ng.some((x) => x.id === rA.vehicleId && /^✕ /.test(x.t) && /使用中/.test(x.t) && x.c === "rgb(156, 163, 175)" && x.bg === "rgb(229, 231, 235)"), "同じ時間にほかの便で使う車は薄い灰色＋灰色の背景＋✕ " + JSON.stringify(ng).slice(0, 300));
      await P.pg.selectOption("select:has([data-veh-ng])", rA.vehicleId); await P.pg.waitForTimeout(200);
      assert.ok(/この車は使えません/.test(await P.pg.textContent("[data-veh-ng-sel]")), "使えない車を選ぶと下に注意");
      await tSel.fill("11:00"); await P.pg.waitForTimeout(200);
      const pika = mv.vehicles.find((v) => v.name === "ピカチュウ");
      if (pika) assert.ok((await P.pg.$$eval("[data-veh-ng]", (l) => l.map((o) => o.getAttribute("data-veh-ng")))).includes(pika.id), "活動時間（11:00）のピカチュウは使えない色");
      await P.pg.click('button:text-is("キャンセル")').catch(async () => { await P.pg.keyboard.press("Escape"); }); await P.pg.waitForTimeout(300);
      console.log("使えない車は赤字:", ng.length, "台", orig); }
    const s2 = api(t, "kv.get", ["sheet:" + date]).data.value.runs.find((r) => r.id === r0.id); assert.ok(!s2.mode && !s2.trainBothIds, "元に戻る");
    console.log("訓練送り:", un, "チェックなし→送り漏れ / 通常の送りと同じ→出ない"); }
  // ルール：「使い始める日」を選ぶと、その前の日までは前のルールのままと出る
  { await P.pg.click('button:text-is("ルール")'); await P.pg.waitForTimeout(400);
    assert.ok(await P.pg.locator("[data-rulefrom]").isVisible(), "ルールの画面に「使い始める日」");
    await P.pg.click("[data-rulefrom] [data-datepop]"); const day = await P.pg.locator("[data-rulefrom] [data-day]").nth(14).getAttribute("data-day");
    await P.pg.click(`[data-rulefrom] [data-day="${day}"]`); await P.pg.waitForTimeout(200);
    const txt = await P.pg.locator("[data-rulefrom]").innerText(); const [, mm, dd] = day.split("-").map(Number);
    assert.ok(txt.includes(`${mm}/${dd}からの送迎表`) && txt.includes(`${mm}/${dd - 1}までの送迎表`), txt);
    await P.pg.locator("[data-rulefrom]").screenshot({ path: "g_rulefrom.png" });
    await P.pg.click('button:text-is("送迎表(日別)")'); await P.pg.waitForTimeout(400);
    console.log("ルールの使い始める日:", txt.split("\n")[1]); }
  // 職員・利用者も日付で切り替える（2026-11-14 依頼者「職員の時間帯・休み、利用者の利用日・時間などもこの日以降変更。ルールと同じように」）
  { await P.pg.click('button:text-is("職員")'); await P.pg.waitForTimeout(400);
    assert.ok(await P.pg.locator("[data-peoplefrom]").isVisible(), "職員のタブに「使い始める日」");
    await P.pg.click("[data-peoplefrom] [data-datepop]"); const day = await P.pg.locator("[data-peoplefrom] [data-day]").nth(20).getAttribute("data-day");
    await P.pg.click(`[data-peoplefrom] [data-day="${day}"]`); await P.pg.waitForTimeout(200);
    const sid = await P.pg.locator("[data-staff-start]").first().getAttribute("data-staff-start");
    const m0 = api(t, "kv.get", ["master"]).data.value, s0 = m0.staff.find((x) => x.id === sid);
    await P.pg.fill(`[data-staff-start="${sid}"]`, "10:00"); await P.pg.locator(`[data-staff-start="${sid}"]`).blur(); await P.pg.waitForTimeout(3500);
    const m1 = api(t, "kv.get", ["master"]).data.value, cut = (m1.peopleUntil || [])[0];
    assert.ok(cut && cut.staff && cut.staff[sid] && cut.staff[sid].start === s0.start, "前の日までの勤務時間が区切りに残る " + JSON.stringify(m1.peopleUntil));
    assert.strictEqual(m1.staff.find((x) => x.id === sid).start, "10:00", "一覧は新しい時間");
    const txt = await P.pg.locator("[data-peoplefrom]").innerText();
    assert.ok(txt.includes(`${s0.name}（勤務時間）`), "区切りの説明 " + txt);
    await P.pg.locator("[data-peoplefrom]").screenshot({ path: "g_peoplefrom.png" });
    await P.pg.click("[data-peoplefrom-clear]"); await P.pg.waitForTimeout(100);
    await P.pg.click(`[data-peoplecut-del="${cut.until}"]`); await P.pg.click('button:text-is("はい")'); await P.pg.waitForTimeout(3500);
    assert.ok(!api(t, "kv.get", ["master"]).data.value.peopleUntil, "区切りを消すと無くなる");
    await P.pg.fill(`[data-staff-start="${sid}"]`, s0.start); await P.pg.locator(`[data-staff-start="${sid}"]`).blur(); await P.pg.waitForTimeout(3000);
    assert.strictEqual(api(t, "kv.get", ["master"]).data.value.staff.find((x) => x.id === sid).start, s0.start, "元に戻す");
    await P.pg.click('button:text-is("送迎表(日別)")'); await P.pg.waitForTimeout(400);
    console.log("職員の使い始める日:", txt.split("\n").slice(-2).join(" / ")); }
  { // 職員・車両・利用者のタブは基本の部署の順（職員はパートが各部署の下）
    for (const tb of ["職員", "車両", "利用者"]) { await P.pg.click(`button:text-is("${tb}")`); await P.pg.waitForTimeout(400); }
    await P.pg.click('button:text-is("職員")'); await P.pg.waitForTimeout(300); await P.pg.screenshot({ path: "g_staff_tab.png" });
    await P.pg.click('button:text-is("送迎表(日別)")'); await P.pg.waitForTimeout(500); assert.strictEqual(await P.pg.locator("[data-link-col]").count(), 0, "11/1からの日は、現体制版に「りんくからの依頼」の枠を出さない（つながるのは新体制版）"); await P.pg.click('button:text-is("職員")'); await P.pg.waitForTimeout(300);
    assert.strictEqual(await P.pg.locator("[data-copy-v1]").count(), 0, "現体制版には引き継ぎのボタンを出さない");
    const rowsDept = await P.pg.$$eval("[data-dept-row]", (rs) => rs.map((r) => ({ d: r.dataset.deptRow, bg: r.style.background, bt: r.style.borderTop })));
    assert.ok(rowsDept.every((r) => r.bg), "部署ごとに背景の色");
    const changes = rowsDept.filter((r, i) => i > 0 && rowsDept[i - 1].d !== r.d); assert.ok(changes.length >= 2 && changes.every((r) => r.bt.includes("3px")), "部署が変わる行に区切り線");
    assert.strictEqual(new Set(rowsDept.map((r) => r.d)).size, changes.length + 1, "同じ部署はまとまっている");
    { // 🖨 一覧を印刷：選んだ一覧だけを罫線つきの表で（A4）。印刷用の見えない枠に入る
      await P.pg.click("[data-print-btn]"); await P.pg.waitForTimeout(300);
      assert.ok(await P.pg.locator("[data-print-dialog]").isVisible(), "印刷の画面");
      assert.strictEqual(await P.pg.locator("[data-print-kind]:checked").count(), 5, "はじめは全部");
      await P.pg.locator("[data-print-dialog]").screenshot({ path: "g_print_dialog.png" });
      await P.pg.uncheck('[data-print-kind="users"]'); await P.pg.uncheck('[data-print-kind="rules"]');
      await P.pg.evaluate(() => { window.print = () => {}; });
      await P.pg.click("[data-print-go]"); await P.pg.waitForTimeout(800);
      const doc = await P.pg.$eval("[data-print-frame]", (f) => f.srcdoc);
      assert.deepStrictEqual([...doc.matchAll(/data-print-sec="(\w+)"/g)].map((x) => x[1]), ["staff", "vehicles", "help"], "選んだ一覧だけ");
      assert.ok(doc.includes("border:1px solid #000") && doc.includes("A4"), "罫線・A4");
      // テストの画面はファイルから開いているため、ブラウザがファイル名を使わない。画面が付けた名前と中身を確かめる
      await P.pg.evaluate(() => { const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = { name: this.download, href: this.href }; return; } return o.call(this); }; });
      await P.pg.click("[data-print-file]"); await P.pg.waitForTimeout(300);
      const f = await P.pg.evaluate(async () => ({ name: window.__dl.name, body: await (await fetch(window.__dl.href)).text() }));
      f.suggestedFilename = () => f.name;
      assert.ok(/送迎表の一覧_.*\.html$/.test(f.name) && f.body.includes('data-print-sec="staff"'), "ファイルにも保存できる " + f.name);
      await P.pg.click('[data-print-dialog] button:text-is("閉じる")'); await P.pg.waitForTimeout(200);
      console.log("一覧の印刷: 職員・車・ヘルプ表 / ファイル", f.suggestedFilename()); }
    { // 「⇄ 版の切替」は公開URL（…/exec）で開く。開いたときの __SG_BASE が届いていなくても中身用のアドレスへ飛ばない（2026-10-31 実機で真っ白）
      await P.pg.evaluate(() => { window.__SG_BASE = ""; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.target === "_top") { window.__go = this.getAttribute("href"); return; } return o.call(this); }; });
      await P.pg.click('button:has-text("版の切替")'); await P.pg.waitForTimeout(200);
      await P.pg.click('button:has-text("りんく・ぷれいす版")'); await P.pg.waitForTimeout(200);
      const go = await P.pg.evaluate(() => window.__go);
      assert.ok(/^https:\/\/script\.google\.com\/.*\/exec\?page=sougei&e=v3&d=2026-11-02$/.test(go || ""), "公開URLで、見ている日付のまま開く " + go);
      await P.pg.click(".sgh-chip"); await P.pg.waitForTimeout(200);   // 右下の名前のメニューのリンクも日付つき
      const hrefs = await P.pg.$$eval(".sgh-menu a", (as) => as.map((x) => x.getAttribute("href")));
      assert.ok(hrefs.some((h) => /e=v3&d=2026-11-02$/.test(h)) && hrefs.some((h) => /page=calendar&d=2026-11-02$/.test(h)), "メニューも日付つき " + hrefs.join(" "));
      await P.pg.click(".sgh-chip"); await P.pg.waitForTimeout(200);
      console.log("版の切替:", go); }
    { // 本物のGoogleでは、サーバーが画面に書いた版（__SG_EDITION）が届かないことがある → アドレス（?e=v3）から読む（2026-10-31 実機：りんく・ぷれいす版が現体制版で開いた）
      const R = await open("sougei.html", { width: 1400, height: 900 }, "", "sougei_noboot.html",
        () => { const w = setInterval(() => { if (window.google && window.google.script && !window.google.script.url) { window.google.script.url = { getLocation: (cb) => setTimeout(() => cb({ parameter: { page: "sougei", e: "v3" }, parameters: {}, hash: "" }), 50) }; clearInterval(w); } }, 0); });
      await R.pg.waitForTimeout(800); await R.pg.fill("#sghNo", "000"); await R.pg.fill("#sghPin", "5829"); await R.pg.click("#sghGo"); await R.pg.waitForTimeout(4000);
      assert.strictEqual(await R.pg.evaluate(() => window.__SG_EDITION), "v3", "アドレスの版");
      assert.ok((await R.pg.locator("body").innerText()).includes("りんく・ぷれいす版"), "りんく・ぷれいす版で開く");
      assert.deepStrictEqual(real(R.errs), [], "画面エラーなし");
      console.log("アドレスから版を読む: v3 で開いた"); await R.pg.context().close(); }
    await P.pg.click('button:text-is("送迎表(日別)")'); await P.pg.waitForTimeout(400);
    assert.deepStrictEqual(real(P.errs), [], "タブを開いても画面エラーなし"); }
  // その他予定「コマだけ消す」：表からは消えて、特記事項には残る。下の一覧から表に戻せる
  { assert.ok(await P.pg.locator('[data-item-id="blkNote1"]').isVisible(), "はじめは表にコマ");
    await P.pg.click('[data-item-id="blkNote1"]'); await P.pg.waitForTimeout(300);
    await P.pg.click("[data-note-only]"); await P.pg.waitForTimeout(800);
    assert.strictEqual(await P.pg.locator('[data-item-id="blkNote1"]').count(), 0, "表からコマが消える");
    let b1 = null; for (let i = 0; i < 20 && !(b1 && b1.noteOnly); i++) { await P.pg.waitForTimeout(500); b1 = api(t, "kv.get", ["sheet:" + date]).data.value.blocks.find((b) => b.id === "blkNote1"); }
    assert.ok(b1 && b1.noteOnly, "データは残る（サーバーにも保存）");
    const tg = P.pg.locator('button:has-text("特記事項・男性カバー・配車を表示")'); if (await tg.count()) { await tg.click(); await P.pg.waitForTimeout(300); }
    assert.ok((await P.pg.locator("[data-noteonly-list]").innerText()).includes("黒田給食利用"), "表に出していない予定の一覧");
    assert.ok((await P.pg.locator("#root").innerText()).includes("黒田給食利用 12:00〜"), "特記事項（自動）に残る");
    await P.pg.locator("[data-noteonly-list]").screenshot({ path: "g_noteonly.png" });
    await P.pg.click('[data-note-restore="blkNote1"]'); await P.pg.waitForTimeout(800);
    assert.ok(await P.pg.locator('[data-item-id="blkNote1"]').isVisible(), "表に戻す");
    console.log("コマだけ消す: 表から消えて特記事項に残る → 表に戻す"); }
  // Excel出力のあとにカレンダーが変わったら、送迎表の画面にお知らせ（ほかの日も）。その日を開くと上に帯
  { // お知らせは「昨日以降」の日だけ（日本時間）。テストを動かす日に左右されないように、明日の日付で試す（2026-11-05 に 11/3 固定で落ちた）
    const jst = new Date(Date.now() + 9 * 3600e3 + 864e5), d3 = jst.toISOString().slice(0, 10), d3Label = `${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日(${"日月火水木金土"[jst.getUTCDay()]})`;
    const s0 = api(t, "kv.get", ["sheet:" + date]).data.value;
    api(t, "kv.merge", [{ key: "sheet:" + d3, base: null, baseKnown: false, mine: { ...s0, calApplied: {}, exportedAt: "2026-11-02T06:00:00.000Z", exportSnap: {} } }]);
    api(t, "cal.apply", [{ kind: "upsert", opId: "op_expui001", id: "ev_expui001", baseRev: null, ev: { title: "白戸 休み", date: d3, endDate: d3, allDay: true, start: "", end: "", label: "leave", place: "", memo: "", members: [], sg: { type: "staff_off", staff: ["白戸"] } } }]);
    await P.pg.reload(); await P.pg.waitForTimeout(5000);
    const pop = await P.pg.locator("[data-exp-popup]").innerText();
    assert.ok(pop.includes(d3Label + "のカレンダーに変更があります") && pop.includes("白戸 休み（追加）"), pop);
    await P.pg.locator("[data-exp-popup]").screenshot({ path: "g_exp_popup.png" });
    await P.pg.click(`[data-exp-open="${d3}"]`); await P.pg.waitForTimeout(1500);
    assert.ok((await P.pg.locator("[data-exp-banner]").innerText()).includes("白戸 休み（追加）"), "その日の上に帯");
    assert.strictEqual(await P.pg.locator("[data-exp-popup]").count(), 0, "開いている日のお知らせは帯だけ");
    await P.pg.locator("[data-exp-banner]").screenshot({ path: "g_exp_banner.png" });
    await goDay(P.pg, "2026-11-02"); await P.pg.waitForTimeout(1500);
    assert.ok(await P.pg.locator("[data-exp-popup]").isVisible(), "ほかの日を見ているとお知らせ " + (await P.pg.textContent("[data-datepop]")));
    await P.pg.click("[data-exp-close]"); await P.pg.waitForTimeout(300); assert.strictEqual(await P.pg.locator("[data-exp-popup]").count(), 0, "閉じる");
    console.log("Excel出力後の変更:", pop.replace(/\n/g, " ")); }
  // 送迎表の右にカレンダーを出す（パソコン）。開いている間、送迎表はその分よける。幅と開いているかは端末に覚える
  { const calHtml = fs.readFileSync(path.join(D, "calendar.html"), "utf8").replace("/*__BOOT__*/", boot + "window.__SG_EMBED=1;");   // 本物は START がアドレスの embed=1 を読む（ここの擬似の画面はアドレスを読まない）
    await P.pg.route("https://script.google.com/**", (r) => r.fulfill({ body: calHtml, contentType: "text/html" }));   // 公開URLの代わりに、ここで作ったカレンダーを出す
    await P.pg.click("[data-calside-btn]"); await P.pg.waitForTimeout(400);
    assert.ok(await P.pg.locator("[data-calside]").isVisible(), "右にカレンダー");
    const src = await P.pg.locator("[data-calside-frame]").getAttribute("src"); assert.ok(/\/exec\?page=calendar&embed=1&d=2026-11-02$/.test(src), "開いた日の送迎表の日付で開く " + src);
    const mr = await P.pg.evaluate(() => getComputedStyle(document.querySelector("#root > div")).marginRight); assert.strictEqual(mr, "440px", "送迎表は右をあける");
    const fr = P.pg.frameLocator("[data-calside-frame]");
    await fr.locator("#sghNo").waitFor({ timeout: 10000 }); await fr.locator("#sghNo").fill("000"); await fr.locator("#sghPin").fill("5829"); await fr.locator("#sghGo").click();
    await fr.locator(".cell").first().waitFor({ timeout: 10000 }); await P.pg.waitForTimeout(1500);
    assert.ok(await fr.locator("#addBtn").isVisible(), "右のカレンダーが動く（狭いのでスマホと同じ形）");
    // 送迎表の日付で開き、送迎表の日付を変えるとついていく（2026-11-20 依頼者）
    await fr.locator('[data-pg-day="2026-11-02"]').waitFor({ timeout: 10000 });
    await P.pg.click("[data-datepop]"); await P.pg.click('[data-day="2026-11-05"]');
    await fr.locator('[data-pg-day="2026-11-05"]').waitFor({ timeout: 10000 });
    await P.pg.click("[data-datepop]"); await P.pg.click('[data-day="2026-11-10"]');
    await fr.locator('[data-pg-day="2026-11-10"]').waitFor({ timeout: 10000 });
    assert.strictEqual(await P.pg.locator("[data-calside-frame]").getAttribute("src"), src, "読み直さない（アドレスはそのまま）");
    await goDay(P.pg, "2026-11-02"); await P.pg.waitForTimeout(800);
    console.log("右のカレンダー：送迎表の日付についていく OK");
    await P.pg.screenshot({ path: "g_calside.png" });
    { // 右下の「名字 ☰ メニュー」は右のカレンダーに重ならない（2026-11-25 依頼者「被ってて使いづらい」＝カレンダーの入力画面の保存ボタンに重なっていた）
      const box = await P.pg.locator(".sgh-chipbox").boundingBox(), side = await P.pg.locator("[data-calside]").boundingBox();
      assert.ok(box && side && box.x + box.width <= side.x, "メニューのボタンはカレンダーの左 " + JSON.stringify({ box, side })); }
    await P.pg.click("[data-calside-close]"); await P.pg.waitForTimeout(300); assert.strictEqual(await P.pg.locator("[data-calside]").count(), 0, "閉じる");
    { const box = await P.pg.locator(".sgh-chipbox").boundingBox(), vw = P.pg.viewportSize().width; assert.ok(box.x + box.width >= vw - 20, "閉じると右下に戻る " + JSON.stringify(box)); }
    console.log("右のカレンダー:", src); }
  { // パソコンのカレンダー：マスの日付の右を押すと、その日の予定を追加
    const C2 = await open("calendar.html", { width: 1280, height: 900 }, boot, "calendar_pc.html");
    await C2.pg.waitForTimeout(500); await C2.pg.fill("#sghNo", "000"); await C2.pg.fill("#sghPin", "5829"); await C2.pg.click("#sghGo"); await C2.pg.waitForTimeout(2500);
    await C2.pg.hover('.cell[data-day="2026-11-12"]'); await C2.pg.waitForTimeout(200);
    await C2.pg.locator('.cell[data-day="2026-11-12"] .cell-head').screenshot({ path: "g_cell_add.png" });
    await C2.pg.click('[data-add-cell="2026-11-12"]'); await C2.pg.waitForTimeout(400);
    assert.ok(await C2.pg.locator("#evForm").isVisible(), "日付の右で予定を追加"); assert.strictEqual(await C2.pg.inputValue("#f-date"), "2026-11-12");
    assert.deepStrictEqual(real(C2.errs), []); await C2.pg.context().close(); console.log("パソコンのカレンダー: 日付の右で追加"); }
  { // マンションのカレンダー（2026-11-17 依頼者）：ﾏﾝｼｮﾝイベント・全体のタブには出さない・日付に活動計画書（Excel・Word）を貼って見る・消す
    const ExcelJS = require("exceljs"), JSZip = require("jszip");
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("11月20日"); ws.addRow(["時刻", "活動"]); ws.addRow(["10:00", "朝の体操"]); ws.addRow(["14:00", "誕生日会"]);
    fs.writeFileSync(path.join(__dirname, "t_plan.xlsx"), await wb.xlsx.writeBuffer());
    const z = new JSZip();
    z.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    z.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file("word/document.xml", '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>11月の活動計画（散歩・買い物）</w:t></w:r></w:p></w:body></w:document>');
    fs.writeFileSync(path.join(__dirname, "t_plan.docx"), await z.generateAsync({ type: "nodebuffer" }));
    const M = await open("calendar.html", { width: 1280, height: 900 }, boot, "calendar_mansion.html");
    await M.pg.waitForTimeout(500); await M.pg.fill("#sghNo", "000"); await M.pg.fill("#sghPin", "5829"); await M.pg.click("#sghGo"); await M.pg.waitForTimeout(2500);
    await M.pg.click('[data-biz="mansion"]'); await M.pg.waitForTimeout(400);
    assert.strictEqual(await M.pg.evaluate(() => document.documentElement.dataset.biz), "mansion", "マンションのタブ");
    await M.pg.hover('.cell[data-day="2026-11-20"]'); await M.pg.click('[data-add-cell="2026-11-20"]'); await M.pg.waitForTimeout(400);
    assert.ok(await M.pg.locator("[data-mansion-ev]").isVisible(), "マンションの予定（事業・ラベルは選ばない）"); assert.strictEqual(await M.pg.locator(".grppick").count(), 0);
    await M.pg.fill("#f-title", "誕生日会"); await M.pg.fill("#f-place", "マンション1F"); await M.pg.click("[data-save]"); await M.pg.waitForTimeout(2000);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-20", to: "2026-11-20" }]).data.reduce((a, d) => Object.assign(a, d.events || {}), {}));
    const me1 = evs.find((e) => e.title === "誕生日会"); assert.ok(me1 && me1.biz === "mansion" && me1.label === "mevent" && !me1.sg, "保存 " + JSON.stringify(me1));
    assert.ok((await M.pg.locator('.cell[data-day="2026-11-20"]').innerText()).includes("誕生日会"), "マンションのタブに出る");
    await M.pg.click('[data-biz="all"]'); await M.pg.waitForTimeout(400);
    assert.ok(!(await M.pg.locator('.cell[data-day="2026-11-20"]').innerText()).includes("誕生日会"), "全体のタブには出さない");
    await M.pg.click('[data-biz="mansion"]'); await M.pg.waitForTimeout(400);
    await M.pg.click('.cell[data-day="2026-11-20"] .num'); await M.pg.waitForTimeout(400);
    assert.ok(await M.pg.locator("#panel [data-mf-zone]").isVisible(), "日の欄に活動計画書");
    await M.pg.setInputFiles("#panel [data-mf-file]", [path.join(__dirname, "t_plan.xlsx"), path.join(__dirname, "t_plan.docx")]); await M.pg.waitForTimeout(3000);
    const names = await M.pg.$$eval("#panel [data-mf-view]", (l) => l.map((x) => x.innerText)); assert.deepStrictEqual(names, ["t_plan.xlsx", "t_plan.docx"], "2つ入る");
    assert.ok(await M.pg.locator('[data-mf-dot="2026-11-20"]').count(), "月のマスに📄");
    await M.pg.screenshot({ path: "g_mansion.png" });
    await M.pg.click('#panel [data-mf-view]:text-is("t_plan.xlsx")'); await M.pg.waitForSelector("#mfOv .mf-tbl", { timeout: 15000 });
    assert.ok((await M.pg.locator("#mfOv").innerText()).includes("朝の体操"), "Excelの中身が見える");
    await M.pg.screenshot({ path: "g_mansion_xlsx.png" });
    await M.pg.click("[data-mf-close]"); await M.pg.waitForTimeout(200);
    await M.pg.click('#panel [data-mf-view]:text-is("t_plan.docx")'); await M.pg.waitForSelector("#mfOv .mf-doc", { timeout: 15000 });
    assert.ok((await M.pg.locator("#mfOv .mf-doc").innerText()).includes("11月の活動計画（散歩・買い物）"), "Wordの中身が見える");
    await M.pg.click("[data-mf-close]"); await M.pg.waitForTimeout(200);
    const docxId = await M.pg.getAttribute('#panel [data-mf-view]:text-is("t_plan.docx")', "data-mf-view");
    M.pg.once("dialog", (d) => d.accept()); await M.pg.click(`#panel [data-mf-del="${docxId}"]`); await M.pg.waitForTimeout(1500);
    assert.deepStrictEqual(api(t, "mfile.list", [{ date: "2026-11-20" }]).data.items.map((x) => x.name), ["t_plan.xlsx"], "消すとサーバーからも消える");
    // マンションの人でない職員：見るだけ（＋・ファイルを選ぶは出さない）
    { // パソコンの右の日の欄も紙を送るように：トラックパッドの横なぞり・画面に触れて左右になぞる（2026-11-17 依頼者「この部分の滑らかな左右スワイプ」）
      const pd = () => M.pg.locator("#panel .panel-date").innerText();
      assert.ok((await pd()).startsWith("11月20日"), await pd());
      await M.pg.hover("#panel .panel-head"); for (let k = 0; k < 6; k++) { await M.pg.mouse.wheel(40, 0); await M.pg.waitForTimeout(16); }
      await M.pg.waitForTimeout(900); assert.ok((await pd()).startsWith("11月21日"), "横なぞりで次の日 " + await pd());
      for (let k = 0; k < 6; k++) { await M.pg.mouse.wheel(0, 40); await M.pg.waitForTimeout(16); }
      await M.pg.waitForTimeout(500); assert.ok((await pd()).startsWith("11月21日"), "縦のスクロールでは変わらない");
      await M.pg.evaluate(() => { const el = document.querySelector("#panel .panel-date");
        const mk = (type, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 200 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] })); };
        mk("touchstart", 1000); for (let k = 1; k <= 6; k++) mk("touchmove", 1000 + 240 * k / 6); mk("touchend", 1240); });
      await M.pg.waitForTimeout(700); assert.ok((await pd()).startsWith("11月20日"), "右へなぞると前の日 " + await pd()); }
    assert.deepStrictEqual(real(M.errs), []); await M.pg.context().close();
    { const hr = rows().find((r) => r[1] === "日野"), hp = String(hr[3]), ht = api("", "auth.login", [String(hr[0]).padStart(3, "0"), hp, "node"]).data.token; api(ht, "auth.changePin", [hp, "4826"]);
      const H = await open("calendar.html", { width: 1280, height: 900 }, boot, "calendar_mansion2.html");
      await H.pg.waitForTimeout(500); await H.pg.fill("#sghNo", String(hr[0]).padStart(3, "0")); await H.pg.fill("#sghPin", "4826"); await H.pg.click("#sghGo"); await H.pg.waitForTimeout(2500);
      await H.pg.click('[data-biz="mansion"]'); await H.pg.waitForTimeout(400); await H.pg.click('.cell[data-day="2026-11-20"] .num'); await H.pg.waitForTimeout(1200);
      assert.strictEqual(await H.pg.locator("#panel [data-mf-file]").count(), 0, "貼れない"); assert.ok(await H.pg.locator("#addBtn").isDisabled(), "＋も押せない");
      assert.ok((await H.pg.locator("#panel [data-mf-zone]").innerText()).includes("t_plan.xlsx"), "見られる");
      await H.pg.click('#panel [data-ev]'); await H.pg.waitForTimeout(400);
      assert.ok((await H.pg.locator("[data-ro-why]").innerText()).includes("マンションの勤務の人と管理者だけ"), "予定は見るだけ");
      assert.deepStrictEqual(real(H.errs), []); await H.pg.context().close(); }
    console.log("マンションのカレンダー・活動計画書 OK"); }
  // りんく・ぷれいす版：担当を「生活介護へ依頼」にした便 → 生活介護（11/1からは新体制版）の保留欄に【りんく依頼】。担当・車が決まるとりんく側の便に出る
  { const v3m = api(t, "kv.get", ["v3:master"]).data.value, kid = v3m.users[0];
    api(t, "kv.merge", [{ key: "v3:sheet:" + date, base: null, baseKnown: false, mine: { runs: [{ id: "rqUI", kind: "meet", time: "15:00", staffId: "__req__", vehicleId: "", userIds: [kid.id], staffRiderIds: [], note: "" }], blocks: [] } }]);
    const lk = api(t, "kv.get", ["v2:sheet:" + date]).data.value.blocks.find((b) => b.id === "lk_rqUI"); assert.ok(lk && lk.staffId === "__hold__", "生活介護の保留欄に");
    const m1 = api(t, "kv.get", ["v2:master"]).data.value, st = m1.staff.find((x) => x.name === "八壁"), veh = m1.vehicles[0];
    api(t, "kv.merge", [{ key: "v2:sheet:" + date, base: null, baseKnown: false, mine: { ...api(t, "kv.get", ["v2:sheet:" + date]).data.value, blocks: api(t, "kv.get", ["v2:sheet:" + date]).data.value.blocks.map((b) => (b.id === "lk_rqUI" ? { ...b, staffId: st.id, vehicleId: veh.id } : b)) } }]);
    const Q = await open("sougei.html", { width: 1400, height: 900 }, boot.replace('__SG_EDITION="v1"', '__SG_EDITION="v3"'), "sougei_v3.html");
    await Q.pg.waitForTimeout(500); await Q.pg.fill("#sghNo", "000"); await Q.pg.fill("#sghPin", "5829"); await Q.pg.click("#sghGo"); await Q.pg.waitForTimeout(5000);
    const stTxt = await Q.pg.locator('[data-reqst="rqUI"]').innerText(); assert.ok(stTxt.includes(`生活介護：八壁・${veh.name}で対応`), stTxt);
    await Q.pg.locator('[data-item-id="rqUI"]').screenshot({ path: "g_req_chip.png" });
    assert.ok(await Q.pg.locator("[data-req-col]").isVisible(), "りんく版の表に「生活介護へ依頼」の枠");
    assert.strictEqual(await Q.pg.evaluate(() => { const th = document.querySelector("[data-req-col]"); return th.previousElementSibling && th.previousElementSibling.textContent; }), "時間", "時間のすぐ右（2026-10-31〜。右端では見つけにくい）");
    assert.strictEqual(await Q.pg.locator('[data-req-cell] [data-item-id="rqUI"]').count(), 1, "依頼の便はその枠に出る");
    await Q.pg.screenshot({ path: "g_req_col.png" });
    await Q.pg.hover('[data-req-cell="16:00"]'); await Q.pg.click('[data-req-cell="16:00"] button[title*="生活介護へ依頼"]'); await Q.pg.waitForTimeout(400);
    assert.ok((await Q.pg.locator("[data-reqnote]").count()) === 1, "枠の＋で依頼の便を入れられる"); await Q.pg.click('button:text-is("キャンセル")'); await Q.pg.waitForTimeout(300);
    await Q.pg.click('[data-item-id="rqUI"]'); await Q.pg.waitForTimeout(400);
    assert.ok((await Q.pg.locator("[data-reqnote]").innerText()).includes("八壁"), "編集画面にも出る");
    await Q.pg.locator(".fixed [data-reqnote]").screenshot({ path: "g_req_note.png" }).catch(() => {});
    console.log("りんく依頼:", stTxt, "/ 画面エラー:", real(Q.errs)); assert.deepStrictEqual(real(Q.errs), []); await Q.pg.context().close(); }
  { // 生活介護の版（11/1からは新体制版）の表に「🤝 りんくからの依頼」の枠。担当が決まっていない依頼はここに出て、職員の欄へ動かすと担当が決まる
    const v3s = api(t, "kv.get", ["v3:sheet:" + date]).data.value, kid = api(t, "kv.get", ["v3:master"]).data.value.users[0];
    api(t, "kv.merge", [{ key: "v3:sheet:" + date, base: v3s, baseKnown: true, mine: { ...v3s, runs: [...v3s.runs, { id: "rqLK", kind: "send", time: "16:00", staffId: "__req__", vehicleId: "", userIds: [kid.id], staffRiderIds: [], note: "" }] } }]);
    const V = await open("sougei.html", { width: 1400, height: 900 }, boot.replace('__SG_EDITION="v1"', '__SG_EDITION="v2"'), "sougei_v2.html");
    await V.pg.waitForTimeout(500); await V.pg.fill("#sghNo", "000"); await V.pg.fill("#sghPin", "5829"); await V.pg.click("#sghGo"); await V.pg.waitForTimeout(5000);
    assert.ok(await V.pg.locator("[data-link-col]").isVisible(), "生活介護の表に「りんくからの依頼」の枠");
    assert.strictEqual(await V.pg.locator('[data-link-cell] [data-item-id="lk_rqLK"]').count(), 1, "担当未定の依頼は枠に出る");
    assert.strictEqual(await V.pg.locator('[data-link-cell] [data-item-id="lk_rqUI"]').count(), 0, "担当が決まった依頼は職員の欄");
    await V.pg.screenshot({ path: "g_link_col.png" });
    const m2 = api(t, "kv.get", ["v2:master"]).data.value, hino = m2.staff.find((x) => x.name === "日野");
    const heads = await V.pg.$$eval("thead th", (ths) => ths.map((x) => x.innerText.split("\n")[0].trim())); const ci = heads.indexOf("日野"); assert.ok(ci > 0, heads.join(","));
    await V.pg.click('[data-link-cell] [data-item-id="lk_rqLK"]'); await V.pg.waitForTimeout(400);   // 開いて担当に日野を選ぶ
    await V.pg.selectOption('select:has(option[value="__hold__"])', hino.id); await V.pg.click('button:text-is("保存")'); await V.pg.waitForTimeout(800);
    let lk = null; for (let i = 0; i < 20; i++) { await V.pg.waitForTimeout(400); lk = api(t, "kv.get", ["v2:sheet:" + date]).data.value.blocks.find((b) => b.id === "lk_rqLK"); if (lk && lk.staffId === hino.id) break; }
    assert.ok(lk && lk.staffId === hino.id, "担当を決めると職員の欄へ " + JSON.stringify(lk));
    assert.strictEqual(await V.pg.locator('[data-link-cell] [data-item-id="lk_rqLK"]').count(), 0, "枠から消える");
    let st3 = null; for (let i = 0; i < 20; i++) { await V.pg.waitForTimeout(300); st3 = (api(t, "kv.get", ["v3:sheet:" + date]).data.value.reqStatus || {}).rqLK; if (st3 && st3.staff) break; }
    assert.strictEqual(st3.staff, "日野", "りんく側にも担当が出る");
    { // 🔁 現体制版から引き継ぐ（2026-12-24 依頼者）：職員・利用者・車・部署・ルール・週間パターンを写す・控えから戻せる
      const v2m0 = api(t, "kv.get", ["v2:master"]).data.value, v1m = api(t, "kv.get", ["master"]).data.value, v1p = api(t, "kv.get", ["pattern:1"]).data.value;
      await V.pg.click('button:text-is("職員")'); await V.pg.waitForTimeout(400);
      await V.pg.click("[data-copy-v1]"); await V.pg.waitForTimeout(800);
      assert.ok(await V.pg.locator("[data-copy-dialog]").isVisible(), "確かめる画面");
      assert.strictEqual(await V.pg.locator("[data-copy-undo]").count(), 0, "まだ控えはない");
      await V.pg.click("[data-copy-go]"); await V.pg.locator("[data-copy-done]").waitFor({ timeout: 15000 });
      const v2m = api(t, "kv.get", ["v2:master"]).data.value; for (const k of ["staff", "users", "vehicles", "departments"]) assert.deepStrictEqual(v2m[k].map((x) => x.name), v1m[k].map((x) => x.name), "新体制版の" + k + "が現体制版と同じ");
      { const nm = (m, p) => ((p && p.runs) || []).map((x) => [x.time, (m.staff.find((y) => y.id === x.staffId) || {}).name, (x.userIds || []).map((i) => (m.users.find((y) => y.id === i) || {}).name)]); assert.deepStrictEqual(nm(v2m, api(t, "kv.get", ["v2:pattern:1"]).data.value), nm(v1m, v1p), "週間パターンも（名前で比べて同じ）"); }
      { const sh = api(t, "kv.get", ["v2:sheet:" + date]).data.value; assert.ok(sh.runs.length && sh.runs.every((x) => !x.staffId || /^__/.test(x.staffId) || v2m.staff.some((y) => y.id === x.staffId)), "日ごとの送迎表の職員が消えない"); }
      await V.pg.screenshot({ path: "g_copy_v1.png" });
      await V.pg.click("[data-copy-undo]"); await V.pg.waitForTimeout(2500);
      assert.deepStrictEqual(api(t, "kv.get", ["v2:master"]).data.value, v2m0, "元に戻す");
      await V.pg.click("[data-copy-close]"); console.log("現体制版から引き継ぐ: OK"); }
    assert.deepStrictEqual(real(V.errs), []); await V.pg.context().close(); console.log("りんくからの依頼の枠: OK"); }
  { // 生活介護のその日の表がまだ保存されていない日でも、りんく・ぷれいす版からの依頼が「りんくからの依頼」の枠に出る（2026-10-31 実機：10/1で出なかった）
    const D5 = "2026-10-01", m3 = api(t, "kv.get", ["v3:master"]).data.value;
    assert.ok(!api(t, "kv.get", ["sheet:" + D5]).data.value, "生活介護（現体制版）の10/1はまだ無い");
    api(t, "kv.cas", [{ key: "v3:sheet:" + D5, rev: 0, value: { runs: [{ id: "rqNEW", kind: "meet", time: "9:00", staffId: "__req__", vehicleId: "", userIds: [m3.users[0].id], staffRiderIds: [], note: "" }], blocks: [], staffOv: {} } }]);
    const W = await open("sougei.html", { width: 1400, height: 900 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_DATE="${D5}";try{localStorage.setItem("sg:dGo",JSON.stringify({d:"${D5}",at:Date.now()}))}catch(e){}`, "sougei_v1_1001.html");
    await W.pg.waitForTimeout(500); await W.pg.fill("#sghNo", "000"); await W.pg.fill("#sghPin", "5829"); await W.pg.click("#sghGo"); await W.pg.waitForTimeout(5000);
    assert.strictEqual(await W.pg.locator('[data-link-cell] [data-item-id="lk_rqNEW"]').count(), 1, "まだ保存されていない日でも依頼が出る");
    assert.ok((await W.pg.locator('[data-item-id="lk_rqNEW"]').innerText()).includes("りんく依頼"));
    await W.pg.screenshot({ path: "g_link_unsaved.png" });
    assert.deepStrictEqual(real(W.errs), []); await W.pg.context().close(); console.log("まだ無い日のりんく依頼: OK"); }
  { // シフト表（マンション職員・男性/女性）：基本パターンで下書き → 空き → LINE文、枠の入れ替え、希望休、設定、表の職員は自分の希望だけ（2026-11-02）
    const sb = `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_DATE="2026-11-02";try{localStorage.setItem("sg:dGo",JSON.stringify({d:"2026-11-02",at:Date.now()}))}catch(e){}`;
    const T = await open("shift.html", { width: 1400, height: 1000 }, sb, "shift.html");
    await T.pg.waitForTimeout(500); await T.pg.fill("#sghNo", "000"); await T.pg.fill("#sghPin", "5829"); await T.pg.click("#sghGo"); await T.pg.waitForTimeout(2500);
    assert.ok((await T.pg.locator(".sh-title").innerText()).includes("男性職員"), "男性の表");
    assert.deepStrictEqual(await T.pg.$$eval(".sh-grid thead th", (o) => o.map((x) => x.textContent)), ["月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日", "日曜日"], "シフト表も月曜始まり");
    assert.strictEqual(await T.pg.evaluate(() => { const r = document.querySelector(".sh-grid tbody tr"); const cs = [...r.children]; return cs.findIndex((c) => c.dataset.day === "2026-11-01"); }), 6, "11/1(日)は1週目のいちばん右");
    assert.ok(await T.pg.locator('[data-act="calendar"]').isVisible(), "シフト表からカレンダーへ戻るボタン");
    assert.strictEqual(await T.pg.locator(".sh-month b").innerText(), "2026年11月");
    // 2026年11月（男性）は依頼者の紙のシフト表が最初から入っている
    assert.strictEqual(await T.pg.locator(".slot.hole").count(), 0, "紙の表は全部埋まっている");
    const d6 = await T.pg.locator('td[data-day="2026-11-06"]').innerText();
    assert.ok(d6.includes("早②余村慎(6~9)") && d6.includes("日勤：近藤(~13)、宮永") && d6.includes("希望：近藤 PM休"), d6);
    assert.ok((await T.pg.locator('td[data-day="2026-11-03"]').innerText()).includes("開所日"));
    assert.ok((await T.pg.locator("[data-conf-list]").innerText()).includes("11/3(火) 余村慎さんは「休」の希望ですが入っています"), "紙でも希望休の日に入っている");
    await T.pg.click('[data-act="draft"]'); await T.pg.waitForTimeout(1500);
    assert.strictEqual(await T.pg.locator(".slot.hole").count(), 0, "下書きしても変わらない（入っている枠は変えない）");
    const wed = await T.pg.locator('td[data-day="2026-11-04"]').innerText();
    assert.ok(wed.includes("早①余村慎") && wed.includes("遅③長島") && wed.includes("休み：秋山、近藤、野津"), wed);
    // 基本シフト（依頼者の表：月〜日・早①②③・遅①②③・日勤・休み）
    const base = await T.pg.locator(".sh-base").innerText();
    assert.ok(/月\s+火\s+水\s+木\s+金\s+土\s+日/.test(base), "月〜日の並び " + base.slice(0, 80));
    assert.strictEqual(await T.pg.locator('[data-bslot="1|e|1"]').innerText(), "橋本", "月曜の早①は橋本");
    assert.strictEqual(await T.pg.locator('[data-bslot="3|l|3"]').innerText(), "長島");
    await T.pg.locator(".sh-base").screenshot({ path: "g_shiftpage_base.png" });
    await T.pg.click('[data-bslot="6|l|2"]'); await T.pg.waitForTimeout(200); await T.pg.click('[data-bpick="長島"]'); await T.pg.waitForTimeout(2500);
    assert.strictEqual(api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.cfg.value.base[6].l[1], "長島", "基本シフトを変えると保存");
    await T.pg.click('[data-bslot="6|l|2"]'); await T.pg.waitForTimeout(200); await T.pg.click('[data-bpick="宮永"]'); await T.pg.waitForTimeout(1500);   // 元に戻す
    // 職員ごとの決まり（2026-11-07 依頼者：橋本さんは遅番は2人でも3人でも①）：紙の表の11/2 遅②橋本は「決まりとちがう」→ 並べ替え
    assert.ok((await T.pg.locator(".sh-h2").innerText()).includes("橋本さんは遅番3人の日は①"), "基本シフトの見出しに決まり");
    assert.ok((await T.pg.locator("[data-rule-list]").innerText()).includes("11/2(月) 橋本さんは遅①の決まりですが遅②に入っています"));
    assert.ok(await T.pg.locator('[data-slot="2026-11-02|l|2"].rule').count() === 1, "枠に印");
    await T.pg.click('[data-act="fixrules"]'); await T.pg.waitForTimeout(2500);
    assert.strictEqual(await T.pg.locator("[data-rule-list]").count(), 0, "並べ替えたら消える");
    { const fv = api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.days["2026-11-02"].l;
      assert.deepStrictEqual([fv[1].n, fv[2].n, fv[3].n], ["橋本", "宮永", "野津"], "サーバーに保存"); }
    // 遅①と遅③を入れ替える（2026-11-07 依頼者）：遅①を押して、遅③にいる人を選ぶ
    await T.pg.click('[data-slot="2026-11-02|l|1"]'); await T.pg.waitForTimeout(200);
    assert.ok((await T.pg.locator('[data-pick="野津"] [data-swap]').innerText()).includes("遅③に入っています"), "入れ替えの案内");
    await T.pg.click('[data-pick="野津"]'); await T.pg.waitForTimeout(2500);
    { const fv = api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.days["2026-11-02"].l;
      assert.deepStrictEqual([fv[1].n, fv[2].n, fv[3].n], ["野津", "宮永", "橋本"], "遅①と遅③が入れ替わる（二重にならない）"); }
    await T.pg.click('[data-slot="2026-11-02|l|3"]'); await T.pg.waitForTimeout(200); await T.pg.click('[data-pick="野津"]'); await T.pg.waitForTimeout(2500);   // 元に戻す
    { const fv = api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.days["2026-11-02"].l;
      assert.deepStrictEqual([fv[1].n, fv[2].n, fv[3].n], ["橋本", "宮永", "野津"], "もう一度で元に戻る"); }
    { // 日勤の人を早番・遅番に振り分ける（2026-11-23 依頼者「早番に入れたら日勤からは消える、日勤に入れたら早か遅から消える」）
      const D = "2026-11-02", day = () => api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.days[D];
      const d0 = day(), orig = d0.e[1] && d0.e[1].n, x = (d0.d || []).find((v) => !/\(/.test(v) && !Object.values(d0.e).concat(Object.values(d0.l)).some((o) => o && o.n === v));
      assert.ok(orig && x, "試す人 " + JSON.stringify(d0));
      await T.pg.click(`[data-slot="${D}|e|1"]`); await T.pg.waitForTimeout(200); await T.pg.click(`[data-pick="${x}"]`); await T.pg.waitForTimeout(400);
      assert.ok((await T.pg.locator("#shToast").innerText()).includes(`${x}さんを日勤から早①へ移しました`), "お知らせ");
      await T.pg.waitForTimeout(2200);
      assert.ok(day().e[1].n === x && !(day().d || []).includes(x), "早番に入れたら日勤から消える " + JSON.stringify(day()));
      { const el = T.pg.locator(`[data-slot="${D}|e|1"]`);   // いつもの勤務と違う人は紫の太字・紫の枠（2026-11-24 依頼者「パッと見て通常と違うと分かるように」）
        assert.ok(/\bchgs\b/.test(await el.getAttribute("class")), "枠が紫");
        assert.strictEqual(await el.locator(`[data-chg="${x}"]`).count(), 1, "名前が紫の太字");
        assert.strictEqual(await el.evaluate((b) => getComputedStyle(b).backgroundColor), "rgb(237, 233, 254)", "薄い紫の背景");
        assert.ok(await T.pg.locator("[data-legend-chg]").isVisible(), "説明が出る");
        assert.ok((await T.pg.locator("[data-legend-chg]").innerText()).includes("桃＝休日出勤"), "説明に休日出勤（2026-11-25）");
        { const hw = await T.pg.$$eval("[data-hwork]", (l) => l.map((e) => [e.textContent, getComputedStyle(e).color]));
          assert.ok(hw.every(([, c]) => c === "rgb(190, 24, 93)"), "休日出勤の人は桃色 " + JSON.stringify(hw)); console.log("休日出勤の印", hw.length, "人", hw.slice(0, 3).map((x) => x[0]).join("・")); }
        // 本人の希望（早番）があると緑に変わる（2026-11-24 依頼者「希望休＆希望変更と、こちらで変更した勤務変更の文字の色は別に」）
        await T.pg.click('[data-mode="wish"]'); await T.pg.waitForTimeout(200); await T.pg.selectOption("#shWho", x);
        await T.pg.click(`td[data-day="${D}"] .dnum`); await T.pg.waitForTimeout(200); await T.pg.click('[data-wpick="早"]'); await T.pg.waitForTimeout(300);
        assert.ok(/\bwchgs\b/.test(await el.getAttribute("class")) && !/\bchgs\b/.test(await el.getAttribute("class")), "希望による変更は緑の枠");
        assert.strictEqual(await el.locator(`[data-wchg="${x}"]`).count(), 1, "名前が緑の太字");
        assert.strictEqual(await el.evaluate((b) => getComputedStyle(b).backgroundColor), "rgb(204, 251, 241)", "薄い緑の背景");
        assert.strictEqual(await el.locator(`[data-wchg="${x}"]`).evaluate((b) => getComputedStyle(b).color), "rgb(15, 118, 110)", "緑の文字");
        await T.pg.click(`td[data-day="${D}"] .dnum`); await T.pg.waitForTimeout(200); await T.pg.click('[data-wpick=""]'); await T.pg.waitForTimeout(300);
        assert.ok(/\bchgs\b/.test(await el.getAttribute("class")), "希望を消すと紫に戻る");
        await T.pg.click('[data-mode="shift"]'); await T.pg.waitForTimeout(2200); }
      await T.pg.click(`[data-dk="${D}"]`); await T.pg.waitForTimeout(200); await T.pg.check(`[data-dkn="${x}"]`); await T.pg.click("[data-dk-save]"); await T.pg.waitForTimeout(400);
      assert.ok((await T.pg.locator("#shToast").innerText()).includes("早番・遅番の枠を空けました"), "お知らせ");
      await T.pg.waitForTimeout(2200);
      assert.ok(!day().e[1] && (day().d || []).includes(x), "日勤に入れたら早番から消える（枠は空き） " + JSON.stringify(day()));
      await T.pg.click(`[data-slot="${D}|e|1"]`); await T.pg.waitForTimeout(200); await T.pg.click(`[data-pick="${orig}"]`); await T.pg.waitForTimeout(2500);   // 元に戻す
      assert.strictEqual(day().e[1].n, orig, "元に戻す");
      console.log("日勤⇔早番・遅番の振り分け（画面）OK", x); }
    await T.pg.click('[data-act="settings"]'); await T.pg.waitForTimeout(200);
    assert.strictEqual(await T.pg.locator('[data-rn="0"]').inputValue(), "橋本"); assert.strictEqual(await T.pg.locator('[data-rc="0"]').inputValue(), "2"); assert.strictEqual(await T.pg.locator('[data-rs="0"]').inputValue(), "1");
    await T.pg.locator(".pk.wide").screenshot({ path: "g_shiftpage_rules.png" }); await T.pg.click("[data-set-close]"); await T.pg.waitForTimeout(200);
    // 遅番の次の日は早番にしない（2026-11-03 依頼者）：紙の表は直してある（11/17 遅③ 近藤）。替われる人がいない2件は一覧とLINE文
    assert.ok((await T.pg.locator('[data-slot="2026-11-17|l|3"]').innerText()).includes("近藤(16~22)"), "11/17 遅③は近藤さん");
    assert.ok((await T.pg.locator("[data-turn-list]").innerText()).includes("11/17(火) 早② 秋山さんは前の日が遅番です"));
    assert.ok(await T.pg.locator('[data-slot="2026-11-26|e|2"].turn').count() === 1, "枠に印");
    assert.ok((await T.pg.inputValue("#shLine")).includes("秋山さんが前の日遅番のため"), "LINE文で替われる人を聞く");
    // 11/11(水)の遅③を空ける → 穴になり、LINE文に出る
    await T.pg.click('[data-slot="2026-11-11|l|3"]'); await T.pg.waitForTimeout(200); await T.pg.click("[data-pick-clear]"); await T.pg.waitForTimeout(300);
    assert.ok(await T.pg.locator('[data-slot="2026-11-11|l|3"].hole').count() === 1, "空けた枠は穴");
    const line = await T.pg.inputValue("#shLine");
    assert.ok(line.includes("【11月のシフト（男性） 出勤のお願い】") && line.includes("・11/11(水) 遅③（入れそうな人：") && line.includes("返信してください"), line);
    await T.pg.uncheck("#shNames"); await T.pg.waitForTimeout(200);
    assert.ok(!(await T.pg.inputValue("#shLine")).includes("入れそうな人"), "名前なしにもできる");
    await T.pg.locator("#shHoles").screenshot({ path: "g_shiftpage_line.png" });
    { // Excelで出力（紙と同じカレンダーの形）。テストの画面はファイルから開いているので、画面が付けた名前と中身を確かめる
      await T.pg.evaluate(() => { const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = { name: this.download, href: this.href }; return; } return o.call(this); }; });
      await T.pg.click('[data-act="excel"]'); await T.pg.waitForFunction(() => window.__dl, null, { timeout: 15000 });
      const x = await T.pg.evaluate(async () => ({ name: window.__dl.name, size: (await (await fetch(window.__dl.href)).arrayBuffer()).byteLength }));
      assert.ok(x.name === "シフト表_男性_2026年11月.xlsx" && x.size > 5000, "Excelを出力 " + JSON.stringify(x)); }
    await T.pg.click('[data-act="copy"]'); await T.pg.waitForTimeout(300);
    assert.ok((await T.pg.locator("#shToast").innerText()).includes("コピー"), "コピー");
    // 枠を入れ替える（時間の補足つき）
    await T.pg.click('[data-slot="2026-11-03|e|3"]'); await T.pg.waitForTimeout(200);
    await T.pg.fill("#shTime", "6~9"); await T.pg.click('[data-pick="余村慎"]'); await T.pg.waitForTimeout(300);
    assert.ok((await T.pg.locator('[data-slot="2026-11-03|e|3"]').innerText()).includes("余村慎(6~9)"));
    // 希望を入れる：秋山 11/12(木) 休 → 早③に入っているので「希望とちがう」
    await T.pg.click('[data-mode="wish"]'); await T.pg.waitForTimeout(200); await T.pg.selectOption("#shWho", "秋山");
    const wp = async (date, v) => { await T.pg.click(`td[data-day="${date}"] .dnum`); await T.pg.waitForTimeout(200); await T.pg.click(`[data-wpick="${v}"]`); await T.pg.waitForTimeout(250); };
    { // 早番の枠が埋まっていて早番の希望が出たら、枠のすぐ下に「超過」（2026-11-23 依頼者）
      const D = "2026-11-19", inE = await T.pg.$$eval(`[data-slot^="${D}|e|"]`, (l) => l.map((x) => x.innerText).join(" "));
      const who = (await T.pg.$$eval("#shWho option", (o) => o.map((x) => x.value))).find((n) => n && !inE.includes(n));
      await T.pg.selectOption("#shWho", who); await wp(D, "早");
      const ov = T.pg.locator(`[data-over="${D}|e"]`);
      assert.ok((await ov.innerText()).includes("早超過") && (await ov.innerText()).includes(who), "超過に出る " + (await ov.innerText()));
      assert.strictEqual(await ov.evaluate((el) => !!el.previousElementSibling && el.previousElementSibling.classList.contains("pair")), true, "枠のすぐ下");
      { const col = (c) => T.pg.$eval(`td[data-day="${D}"] .line.wish [data-wcls="${c}"]`, (el) => getComputedStyle(el).color);   // 希望の文字の色（2026-11-23 依頼者）
        assert.strictEqual(await col("wE"), "rgb(194, 65, 12)", "早番の希望は赤橙");
        await wp(D, "遅"); assert.strictEqual(await col("wL"), "rgb(29, 78, 216)", "遅番の希望は青");
        await wp(D, "日"); assert.strictEqual(await col("wD"), "rgb(21, 128, 61)", "日勤の希望は緑");
        await wp(D, "早"); }
      await T.pg.locator(`td[data-day="${D}"]`).screenshot({ path: "g_shift_over.png" });
      { // 超過の人と、その番の枠の人の勤務を入れ替える（2026-11-25 依頼者「日勤の人Aが遅番希望なら、遅番①の人と入れ替える」）
        await T.pg.click('[data-mode="shift"]'); await T.pg.waitForTimeout(200);
        const bt = T.pg.locator(`[data-over="${D}|e"] [data-swapin]`).first();
        const j = (await bt.getAttribute("data-swapin")).split("|")[2], b = (await bt.innerText()).match(/早. (.+)を入れ替え/)[1];
        await bt.click(); await T.pg.waitForTimeout(400);
        assert.ok(/勤務を入れ替えました|へ入れました/.test(await T.pg.locator("#shToast").innerText()), "お知らせ " + await T.pg.locator("#shToast").innerText());
        assert.ok((await T.pg.locator(`[data-slot="${D}|e|${j}"]`).innerText()).includes(who), "超過の人が早番の枠へ");
        assert.strictEqual(await T.pg.locator(`[data-over="${D}|e"]`).count(), 0, "超過は消える");
        await T.pg.waitForTimeout(2200);
        const day = api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.days[D];
        assert.strictEqual(day.e[j].n, who, "保存"); const unp = await T.pg.locator(`[data-unplaced="${D}"]`).count() ? await T.pg.locator(`[data-unplaced="${D}"]`).innerText() : "";
        assert.ok((day.d || []).includes(b) || Object.values(day.l || {}).concat(Object.values(day.e || {})).some((x) => x && x.n === b) || unp.includes(b), "枠にいた人は消えない（日勤・ほかの枠・配置未定のどこかに） " + b);
        console.log("超過の人と入れ替え OK", who, "⇄", b, JSON.stringify(day));
        await T.pg.click('[data-mode="wish"]'); await T.pg.waitForTimeout(200); await T.pg.selectOption("#shWho", who); }
      await wp(D, ""); assert.strictEqual(await T.pg.locator(`[data-over="${D}|e"]`).count(), 0, "希望を消すと消える");
      await T.pg.selectOption("#shWho", "秋山"); console.log("早番の超過 OK", who); }
    await wp("2026-11-12", "休");
    assert.ok((await T.pg.locator(".sh-pat").innerText()).includes("12(木)：休"), "今月の希望の列");
    assert.ok((await T.pg.locator("[data-conf-list]").innerText()).includes("11/12(木) 秋山さんは「休」の希望ですが入っています"));
    // 日勤の希望を入れると、その日の早番・遅番の枠を空けて日勤へ（2026-11-11 依頼者「秋山は基本早番だが、日勤希望となった場合、早の秋山の欄を空ける」）
    { const D3 = "2026-11-17", inE = async () => (await T.pg.$$eval(`[data-slot^="${D3}|e|"]`, (l) => l.map((x) => x.innerText))).some((x) => x.includes("秋山"));
      const had = await inE(); assert.ok(had, "11/17は秋山が早番に入っている（紙の表）");
      await wp(D3, "日"); assert.ok(await inE(), "確定した月（11月の紙の表）は動かさない");
      await wp(D3, "");   // 消す
      T.pg.once("dialog", (d) => d.accept()); await T.pg.click('[data-act="unfix"]'); await T.pg.waitForTimeout(800);   // 確定を取り消す
      assert.ok(await T.pg.locator('[data-fix="off"]').isVisible(), "確定を取り消した");
      await wp(D3, "日");
      assert.ok(!(await inE()), "早番の枠から秋山が外れる");
      assert.ok((await T.pg.locator(`td[data-day="${D3}"]`).innerText()).includes("秋山"), "日勤に入る");
      await wp(D3, "");
      // 休みの希望でも枠を空ける（2026-11-16 依頼者）：日勤からも外れ、「希望とちがう」に出ない
      await wp(D3, "休");
      { const tx = await T.pg.locator(`td[data-day="${D3}"]`).innerText(), dl = tx.split("\n").find((l) => l.startsWith("日勤")) || "";
        assert.ok(!(await inE()) && !dl.includes("秋山"), "休みの希望：早番・日勤から外れる " + JSON.stringify(tx));
        assert.ok(!(await T.pg.locator("[data-conf-list]").innerText().catch(() => "")).includes("11/17(火) 秋山"), "希望とちがうに出ない"); }
      // 手で戻した枠は動かさない → 「🔄 希望の入った状態に戻す」でもう一度空ける（2026-11-16 依頼者）
      await T.pg.click('[data-mode="shift"]'); await T.pg.waitForTimeout(200);
      await T.pg.click(`[data-slot="${D3}|e|1"]`); await T.pg.waitForTimeout(200); await T.pg.click('[data-pick="秋山"]'); await T.pg.waitForTimeout(300);
      if (await T.pg.locator("button[data-close-pick]").count()) { await T.pg.click("button[data-close-pick]").catch(() => {}); await T.pg.waitForTimeout(200); }
      assert.ok(await inE(), "手で早番に戻した枠はそのまま");
      T.pg.once("dialog", (d) => d.accept()); await T.pg.click("[data-refit]"); await T.pg.waitForTimeout(400);
      assert.ok(!(await inE()), "希望の入った状態に戻すで空く");
      assert.ok((await T.pg.locator("#shToast").innerText()).includes("希望の入った状態に戻しました"), "お知らせ");
      await T.pg.click('[data-mode="wish"]'); await T.pg.waitForTimeout(200); await T.pg.selectOption("#shWho", "秋山");
      await wp(D3, "");
      await T.pg.click('[data-mode="shift"]'); await T.pg.waitForTimeout(200);   // 元に戻す（シフトを組む画面で早①に秋山）
      await T.pg.click(`[data-slot="${D3}|e|1"]`); await T.pg.waitForTimeout(200);
      if (await T.pg.locator('[data-pick="秋山"]').count()) { await T.pg.click('[data-pick="秋山"]'); await T.pg.waitForTimeout(300); }
      if (await T.pg.locator("[data-close-pick]").count()) { await T.pg.click("button[data-close-pick]").catch(() => {}); await T.pg.waitForTimeout(200); }
      assert.ok(await inE(), "早番に戻した");
      { // 配置未定（2026-11-23 依頼者「本来入っていた人を外しても休みになるのはおかしい。配置未定の枠で残して、その状態で確定するとエラー」）
        const un = await T.pg.$$eval("[data-unplaced]", (l) => l.map((x) => [x.dataset.unplaced, [...x.querySelectorAll("span")].map((s) => s.textContent)]));
        assert.ok(un.length > 0, "確定を取り消した11月（紙の表）は、基本では出る日なのに入っていない人が配置未定に出る");
        for (const [dt, ns] of un) { const off = (await T.pg.locator(`td[data-day="${dt}"] .line.off`).innerText()); for (const n of ns) assert.ok(!off.includes(n), `${dt} ${n} は休みの行に出ない ` + off); }
        let msg = ""; T.pg.once("dialog", (d) => { msg = d.message(); d.accept(); }); await T.pg.click("[data-fix-btn]"); await T.pg.waitForTimeout(500);
        assert.ok(msg.includes("配置未定の人がいるので確定できません") && msg.includes(un[0][1][0]), "確定するとエラー " + msg);
        assert.ok(await T.pg.locator('[data-fix="off"]').isVisible(), "確定されない");
        await T.pg.click('[data-mode="wish"]'); await T.pg.waitForTimeout(200);
        for (const [dt, ns] of un) for (const n of ns) { await T.pg.selectOption("#shWho", n); await wp(dt, "休"); }   // 休みにすると配置未定から外れる
        assert.strictEqual(await T.pg.locator("[data-unplaced]").count(), 0, "休みにすると配置未定は消える");
        await T.pg.click('[data-mode="shift"]'); await T.pg.waitForTimeout(200);
        console.log("配置未定 OK", JSON.stringify(un)); }
      T.pg.once("dialog", (d) => d.accept()); await T.pg.click("[data-fix-btn]"); await T.pg.waitForTimeout(800);   // 確定し直す
      assert.ok(await T.pg.locator('[data-fix="on"]').isVisible(), "確定し直した");
      await T.pg.click('[data-mode="wish"]'); await T.pg.waitForTimeout(200); await T.pg.selectOption("#shWho", "秋山"); }
    // 希望は日付を押すと出る小さな画面で選ぶ（2026-11-07 依頼者「日付選んでポップアップで」）：早ﾏﾝｼｮﾝのみ・その他（時刻）・消す
    await T.pg.click('td[data-day="2026-11-13"] .dnum'); await T.pg.waitForTimeout(200);
    assert.ok((await T.pg.locator("[data-wish-pick] h3").innerText()).includes("11/13(金) 秋山さんの希望"), "その日・その人の希望の画面");
    assert.deepStrictEqual(await T.pg.$$eval("[data-wish-pick] [data-wpick]", (o) => o.map((x) => x.textContent)), ["休み", "AM休", "PM休", "早番", "遅番", "日勤", "早ﾏﾝｼｮﾝのみ", "遅ﾏﾝｼｮﾝのみ", "早番と遅番", "早遅ﾏﾝｼｮﾝのみ"], "希望のボタン");
    await T.pg.click('[data-wpick="早ﾏﾝのみ"]'); await T.pg.waitForTimeout(250);
    assert.strictEqual(await T.pg.locator("[data-wish-pick]").count(), 0, "選ぶと閉じる");
    await T.pg.click('td[data-day="2026-11-14"] .dnum'); await T.pg.waitForTimeout(200); await T.pg.fill("#shPenFrom", "09:00"); await T.pg.fill("#shPenTo", "15:00"); await T.pg.click("[data-wpick-time]"); await T.pg.waitForTimeout(250);
    // 時刻を決めて入れる（2026-12-24 依頼者「マンションのみ17:00～など時間指定できるように　早遅とかも」）
    { const D = "2026-11-19", op = async () => { await T.pg.click(`td[data-day="${D}"] .dnum`); await T.pg.waitForTimeout(200); }, li = () => T.pg.locator("[data-wish-list]").innerText(), go = async () => { await T.pg.click("[data-wpick-time]"); await T.pg.waitForTimeout(250); };
      await op(); await T.pg.selectOption("#shPenKind", "遅ﾏﾝのみ"); assert.strictEqual(await T.pg.inputValue("#shPenFrom"), "14:00", "いつもの時刻から直す"); await T.pg.fill("#shPenFrom", "17:00"); await T.pg.fill("#shPenTo", ""); await T.pg.evaluate(() => window.dispatchEvent(new Event("online"))); await T.pg.waitForTimeout(1200); assert.strictEqual(await T.pg.inputValue("#shPenFrom"), "17:00", "入れかけの時刻は消えない"); await T.pg.locator("[data-wish-pick]").screenshot({ path: "g_shift_wt.png" }); await go();
      assert.ok((await li()).includes("11/19(木) 遅ﾏﾝｼｮﾝのみ(17:00~)"), await li()); await op(); assert.deepStrictEqual([await T.pg.inputValue("#shPenKind"), await T.pg.inputValue("#shPenFrom")], ["遅ﾏﾝのみ", "17:00"], "開き直すと今の時刻");
      await T.pg.selectOption("#shPenKind", "早遅ﾏﾝのみ"); await T.pg.fill("#shPenFrom2", "18:00"); await T.pg.waitForTimeout(1500); /* 前の保存の返事で描き直すのが落ち着くまで（撮っている最中に描き直すと落ちた） */ assert.deepStrictEqual([await T.pg.inputValue("#shPenKind"), await T.pg.inputValue("#shPenFrom2")], ["早遅ﾏﾝのみ", "18:00"], "描き直しても入れかけは残る"); await T.pg.locator("[data-wish-pick]").screenshot({ path: "g_shift_wt2.png" }); await go(); assert.ok((await li()).includes("11/19(木) 早遅ﾏﾝｼｮﾝのみ(6:00~9:00・18:00~22:00)"), await li());
      await T.pg.click(`[data-wish-del="${D}"]`); await T.pg.waitForTimeout(250); }
    await wp("2026-11-15", "休"); await T.pg.click('td[data-day="2026-11-15"] .dnum'); await T.pg.waitForTimeout(200);
    assert.ok((await T.pg.locator('[data-wpick=""]').innerText()).includes("今：休み"), "今の希望が分かる"); await T.pg.click('[data-wpick=""]'); await T.pg.waitForTimeout(250);
    { const pat = (await T.pg.locator(".sh-pat").innerText()).split("\n").find((l) => l.startsWith("秋山")) || ""; assert.ok(pat.includes("13(金)：早ﾏﾝのみ") && pat.includes("14(土)：9:00~15:00") && !pat.includes("15(日)"), "ポップアップの希望 " + pat); }
    assert.ok((await T.pg.locator("[data-wish-list]").innerText()).includes("11/13(金) 早ﾏﾝｼｮﾝのみ"), "その人の希望の一覧");
    await T.pg.click('[data-wish-del="2026-11-13"]'); await T.pg.waitForTimeout(250);
    assert.ok(!(await T.pg.locator("[data-wish-list]").innerText()).includes("11/13"), "×で消える");
    // 送っている間に月を切り替えても「未送信」にならず、11月の分が保存される（2026-11-07 実機：null is not an object (evaluating 'q.mine')）
    await T.pg.click('td[data-day="2026-11-21"] .dnum'); await T.pg.waitForTimeout(150); await T.pg.click('[data-wpick="遅"]'); await T.pg.click('[data-mon="1"]'); await T.pg.waitForTimeout(3500);
    assert.strictEqual(await T.pg.locator("[data-sh-failed]").count(), 0, "未送信にならない");
    assert.strictEqual(api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.wish["秋山"]["2026-11-21"], "遅", "11月の分が保存された");
    assert.strictEqual(await T.pg.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("sh:pend:")).length), 0, "送れていない分が残っていない");
    await T.pg.click('[data-mon="-1"]'); await T.pg.waitForTimeout(1500);
    await T.pg.click('[data-wish-del="2026-11-21"]'); await T.pg.waitForTimeout(300);
    await T.pg.waitForTimeout(2500);
    const sv = api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value;
    assert.deepStrictEqual(sv.days["2026-11-03"].e[3], { n: "余村慎", t: "6~9" }, "サーバーに保存");
    assert.ok(!sv.days["2026-11-11"].l[3], "空けた枠も保存");
    assert.strictEqual(sv.wish["秋山"]["2026-11-12"], "休");
    assert.deepStrictEqual(sv.days["2026-11-06"].d, ["近藤(~13)", "宮永"], "紙から入れた中身も保存されている");
    await T.pg.click('[data-mode="shift"]'); await T.pg.waitForTimeout(200);
    await T.pg.screenshot({ path: "g_shiftpage.png", fullPage: true });
    // 女性の表：職員を設定で入れる
    await T.pg.click('[data-group="f"]'); await T.pg.waitForTimeout(1500);
    assert.ok((await T.pg.locator(".sh-pat").innerText()).includes("青木"), "女性の職員（依頼者の表）");
    assert.strictEqual(await T.pg.locator('[data-bslot="6|l|1"]').innerText(), "窪田(17~22)", "時間つきの基本シフト");
    await T.pg.click('[data-act="settings"]'); await T.pg.waitForTimeout(200);
    await T.pg.click("[data-madd]"); await T.pg.fill('[data-mname="8"]', "女性A"); await T.pg.click("[data-madd]"); await T.pg.fill('[data-mname="9"]', "女性B");
    await T.pg.selectOption('[data-need="e|1"]', "1"); await T.pg.locator(".pk.wide").screenshot({ path: "g_shiftpage_settings.png" });
    await T.pg.click("[data-set-save]"); await T.pg.waitForTimeout(2500);
    assert.ok((await T.pg.locator(".sh-pat").innerText()).includes("女性A"), "女性の職員");
    assert.ok((await T.pg.locator(".sh-title").innerText()).includes("女性職員"));
    assert.strictEqual(api(t, "shift.get", [{ group: "f", ym: "2026-11" }]).data.cfg.value.members.length, 10, "8人＋足した2人");
    // NGの条件を足す・外す（2026-11-13 依頼者「横田は土曜早番基本NGなどの条件を入れたり出したり」）
    await T.pg.click('[data-act="settings"]'); await T.pg.waitForTimeout(200);
    await T.pg.click("[data-gadd]"); await T.pg.click("[data-gadd]"); await T.pg.waitForTimeout(100);
    await T.pg.selectOption('[data-gn="0"]', "女性A"); await T.pg.selectOption('[data-gw="0"]', "6"); await T.pg.selectOption('[data-gk="0"]', "e");
    await T.pg.selectOption('[data-gn="1"]', "女性B"); await T.pg.selectOption('[data-gw="1"]', "-1"); await T.pg.selectOption('[data-gk="1"]', "l");
    await T.pg.locator("[data-ng-row]").first().screenshot({ path: "g_shift_ng.png" });
    await T.pg.click('[data-gdel="1"]'); await T.pg.waitForTimeout(100);
    assert.strictEqual(await T.pg.locator("[data-ng-row]").count(), 1, "外すと消える");
    await T.pg.click("[data-set-save]"); await T.pg.waitForTimeout(2500);
    assert.deepStrictEqual(api(t, "shift.get", [{ group: "f", ym: "2026-11" }]).data.cfg.value.ng, [{ n: "女性A", wd: 6, k: "e" }], "NGの条件が保存される");
    assert.ok((await T.pg.locator(".sh-h2").first().innerText()).includes("女性Aさんは土曜日の早番はNG"), "基本シフトの見出しにNGの条件");
    assert.deepStrictEqual(real(T.errs), [], "画面エラーなし"); await T.pg.context().close();
    // 表の職員（横田・一般）：スマホで開くと自分の希望だけ入れられる
    const yk = rows().find((r) => r[1] === "横田");
    const Y = await open("shift.html", { width: 390, height: 844 }, sb, "shift_m.html");
    await Y.pg.waitForTimeout(500); await Y.pg.fill("#sghNo", String(yk[0]).replace(/^'/, "")); await Y.pg.fill("#sghPin", String(yk[3])); await Y.pg.click("#sghGo"); await Y.pg.waitForTimeout(1000);
    if (await Y.pg.locator("#sghNew").count()) { await Y.pg.fill("#sghOld", String(yk[3])); await Y.pg.fill("#sghNew", "3871"); await Y.pg.fill("#sghNew2", "3871"); await Y.pg.click("#sghPinF .go"); await Y.pg.waitForTimeout(2500); }
    assert.strictEqual(await Y.pg.locator('[data-act="draft"]').count(), 0, "組むボタンはない");
    assert.ok((await Y.pg.locator(".sh-wishbar").innerText()).includes("横田"), "自分の希望");
    assert.strictEqual(await Y.pg.locator("#shWho").count(), 0, "表の職員は自分（ログインした人）が選ばれている"); await Y.pg.click('td[data-day="2026-11-20"] .dnum'); await Y.pg.waitForTimeout(200); await Y.pg.click('[data-wpick="休"]'); await Y.pg.waitForTimeout(2500);
    assert.strictEqual(api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value.wish["横田"]["2026-11-20"], "休", "自分の希望が保存");
    // 確定した月は、表の職員にも全員のシフトが見える（2026-11-25 依頼者「確定したシフトが全員分見れるようになってほしい」）
    const m11 = () => api(t, "shift.get", [{ group: "m", ym: "2026-11" }]).data.month.value;
    const setFixed = (v) => { const cur = m11(); api(t, "shift.save", [{ group: "m", ym: "2026-11", kind: "month", base: cur, baseKnown: true, mine: Object.assign({}, cur, { fixed: v }) }]); };
    setFixed({ at: "2026-11-25T10:00:00", by: "管理者" }); await Y.pg.click('[data-mon="1"]'); await Y.pg.waitForTimeout(1500); await Y.pg.click('[data-mon="-1"]'); await Y.pg.waitForTimeout(2500);
    assert.ok(await Y.pg.locator("[data-slot]").count() > 30, "確定した月は全員の勤務の枠が見える " + await Y.pg.locator("[data-slot]").count());
    assert.ok(await Y.pg.locator(".line.off").count() > 0, "休みの行も見える");
    assert.strictEqual(await Y.pg.locator("[data-mine-duty]").count(), 0, "はじめは全員");
    // 自分のシフトだけ表示（2026-11-25 依頼者）
    await Y.pg.click("[data-mine]"); await Y.pg.waitForTimeout(400);
    assert.strictEqual(await Y.pg.locator("[data-slot]").count(), 0, "自分のだけにすると、ほかの人の枠は出さない");
    { const d11 = m11().days, ws = [];
      for (const [dt, d] of Object.entries(d11)) { const inE = Object.values(d.e || {}).some((x) => x && x.n === "横田"), inL = Object.values(d.l || {}).some((x) => x && x.n === "横田"), inD = (d.d || []).some((x) => String(x).split("(")[0] === "横田");
        const tx = await Y.pg.locator(`[data-mine-duty="${dt}"]`).allInnerTexts(), j = tx.join(" ");
        if (inE) assert.ok(/早/.test(j), dt + " 早番 " + j); else if (inL) assert.ok(/遅/.test(j), dt + " 遅番 " + j); else if (inD) assert.ok(/日勤/.test(j), dt + " 日勤 " + j); else ws.push(j); }
      assert.ok(ws.every((j) => /休み|配置未定/.test(j)), "入っていない日は休み " + ws.join(","));
      assert.ok(/横田さん：早番\d+回・遅番\d+回・日勤\d+日・休み\d+日/.test(await Y.pg.locator("[data-mine-sum]").innerText()), "回数のまとめ"); }
    await Y.pg.screenshot({ path: "g_shift_mine.png" });
    await Y.pg.click("[data-mine]"); await Y.pg.waitForTimeout(400); assert.ok(await Y.pg.locator("[data-slot]").count() > 30, "全員に戻せる");
    // 確定していない月は、今までどおり希望を入れる画面だけ（2026-11-10 依頼者）：勤務の枠・日勤・休み・基本シフト・曜日のパターンは出さない
    setFixed(false); await Y.pg.click('[data-mon="1"]'); await Y.pg.waitForTimeout(1500); await Y.pg.click('[data-mon="-1"]'); await Y.pg.waitForTimeout(2500);
    assert.strictEqual(await Y.pg.locator("[data-slot]").count(), 0, "勤務の枠は出さない");
    assert.strictEqual(await Y.pg.locator(".sh-base, .sh-pat, .line.off, [data-legend], [data-mine]").count(), 0, "基本シフト・パターン・休みの行・自分だけボタンは出さない");
    assert.ok((await Y.pg.locator('td[data-day="2026-11-20"]').innerText()).includes("横田 休"), "希望は見える");
    // スマホでも日付のマスに高さがある（2026-11-13 依頼者「日付が縦にすごく狭くて打ちづらい」）
    { const hs = await Y.pg.$$eval("td[data-day]", (l) => l.map((e) => e.getBoundingClientRect().height)); assert.ok(Math.min(...hs) >= 60, "マスの高さ " + Math.min(...hs));
      assert.ok(await Y.pg.locator('td[data-day="2026-11-04"] .dnum').evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 16), "日付の数字は大きめ");
      assert.strictEqual((await Y.pg.locator(".sh-grid th").first().innerText()).trim(), "月", "スマホの見出しは「月」だけ"); }
    await Y.pg.screenshot({ path: "g_shiftpage_mobile.png" });
    assert.deepStrictEqual(real(Y.errs), [], "画面エラーなし"); await Y.pg.context().close();
    // スマホでは早番（赤）・遅番（青）を1列にして名前が見える（2026-11-07 依頼者「スマホだと名前わからない」。組む人＝管理者の画面で）
    const Y2 = await open("shift.html", { width: 390, height: 844 }, sb, "shift_m2.html");
    await Y2.pg.waitForTimeout(500); await Y2.pg.fill("#sghNo", "000"); await Y2.pg.fill("#sghPin", "5829"); await Y2.pg.click("#sghGo"); await Y2.pg.waitForTimeout(2000);
    { const Y = Y2, sl = Y.pg.locator('[data-slot="2026-11-04|e|1"]'), bx = await sl.boundingBox(), td = await Y.pg.locator('td[data-day="2026-11-04"]').boundingBox();
      assert.ok(bx.width > td.width * 0.8, "スマホは1列（枠いっぱい） " + bx.width + "/" + td.width);
      assert.ok(await sl.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), "名前が切れない");
      assert.ok(!(await sl.innerText()).includes("早"), "「早」の字は出さない（色で分かる） " + await sl.innerText());
      assert.strictEqual(await sl.evaluate((e) => getComputedStyle(e).color), "rgb(220, 38, 38)", "早番は赤");
      assert.strictEqual(await Y.pg.locator('[data-slot="2026-11-04|l|1"]').evaluate((e) => getComputedStyle(e).color), "rgb(29, 78, 216)", "遅番は青");
      assert.ok(await Y.pg.locator("[data-legend]").isVisible(), "赤＝早番・青＝遅番の説明"); }
    assert.deepStrictEqual(real(Y2.errs), [], "画面エラーなし"); await Y2.pg.context().close();
    // 男性の表は ?d= が無ければ翌月から開く・「🤖 シフトを自動で作る」で空きが埋まる（2026-11-07 依頼者）
    { const nx = new Date(); nx.setDate(1); nx.setMonth(nx.getMonth() + 1); const nym = `${nx.getFullYear()}-${String(nx.getMonth() + 1).padStart(2, "0")}`;
      const Z = await open("shift.html", { width: 1400, height: 1000 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";`, "shift_next.html");
      await Z.pg.waitForTimeout(500); await Z.pg.fill("#sghNo", "000"); await Z.pg.fill("#sghPin", "5829"); await Z.pg.click("#sghGo"); await Z.pg.waitForTimeout(2500);
      assert.strictEqual(await Z.pg.locator(".sh-month b").innerText(), `${nx.getFullYear()}年${nx.getMonth() + 1}月`, "男性の表は翌月から");
      const h0 = await Z.pg.locator(".slot.hole").count(); assert.ok(h0 > 50, "まだ組んでいない月 " + h0);
      Z.pg.once("dialog", (d) => d.accept()); await Z.pg.click('[data-act="auto"]'); await Z.pg.waitForTimeout(3000);
      const h1 = await Z.pg.locator(".slot.hole").count(); assert.ok(h1 < 10, `自動で作ると空きが埋まる ${h0}→${h1}`);
      const sv = api(t, "shift.get", [{ group: "m", ym: nym }]).data.month.value; assert.ok(Object.keys(sv.days || {}).length >= 28, "サーバーに保存");
      assert.ok((await Z.pg.locator("body").innerText()).includes("自動で作りました"), "結果のお知らせ");
      // 確定ボタン（2026-11-07 依頼者）：まだ確定していない → 確定 → 取り消し
      assert.ok(await Z.pg.locator('[data-fix="off"]').isVisible(), "まだ確定していない");
      Z.pg.once("dialog", (d) => d.accept()); await Z.pg.click("[data-fix-btn]"); await Z.pg.waitForTimeout(2500);
      assert.ok(await Z.pg.locator('[data-fix="on"]').isVisible(), "確定した");
      assert.ok(api(t, "shift.get", [{ group: "m", ym: nym }]).data.month.value.fixed.at, "サーバーに確定が残る");
      await Z.pg.locator("[data-fix]").screenshot({ path: "g_shift_fixed.png" });
      assert.deepStrictEqual(real(Z.errs), [], "画面エラーなし"); await Z.pg.context().close(); }
    console.log("シフト表: 下書き→穴→LINE文・希望・設定・職員の希望・自動で作る OK"); }
  console.log(await P.pg.evaluate(() => ({ react: !!window.React, root: document.getElementById("root").innerHTML.length, kv: !!window.__sgkv, setkv: typeof window.__sgSetKV, st: window.__sgkv && window.__sgkv.status() })));
  assert.strictEqual(await P.pg.getByRole("button", { name: /AI調整|AIと相談/ }).count(), 0, "料金がかかるAIのボタンは、キーが無ければ出ない");
  console.log("送迎表の表示:", (await P.pg.locator("text=/📅 カレンダー/").first().innerText().catch(() => "なし")), (await P.pg.locator('button[title="保存と同期の状況"]').innerText().catch(() => "なし")), "/ 画面エラー:", P.errs);
  // 管理者がカレンダーで「送迎」「ヘルプ」「利用者休み」「勤務時間変更」「その他予定」を入れる → 送迎表に反映
  // よみがな：送迎表の名前は「よみがな」シートに自動で並ぶ。読みを入れると、ひらがなで予測が出る
  const ys = g.sheets.get("よみがな"); assert.ok(ys && ys.data.some((r) => r[0] === "中村" && r[2] === "利用者"), "よみがなシートに利用者が並ぶ");
  ys.data.forEach((r) => { if (r[0] === "中村") r[1] = "なかむら"; if (r[0] === "日野") r[1] = "ひの"; });
  for (const k of [...g.cache.keys()]) if (k === "names9") g.cache.delete(k);
  { // ヘルプで利用者の候補が出ない（2026-11-23 依頼者）：名前の一覧が読めないときは理由と「もう一度読む」。一度読めた一覧は端末に覚えて、読めないときに使う
    const key = api(t, "auth.deviceLink", []).data.key;
    const N = await open("calendar.html", { width: 390, height: 844 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_KEY="${key}";`, "calendar_names.html", () => { window.__failNames = 1; });
    await N.pg.waitForSelector("#addBtn", { timeout: 10000 }); await N.pg.waitForTimeout(6000);
    await N.pg.click("#addBtn"); await N.pg.waitForTimeout(400);
    assert.strictEqual(await N.pg.evaluate(() => { const c = document.querySelector('input[name="f-label"]:checked'); return c && c.value; }), "help", "ヘルプ");
    await N.pg.focus("#f-sgq-users"); await N.pg.waitForTimeout(400);
    assert.match(await N.pg.locator("#sghits-users").innerText(), /利用者の名前の一覧を読み込めませんでした（テストの失敗）/, "読めないときは「見つかりません」でなく理由");
    await N.pg.evaluate(() => { window.__failNames = 0; }); await N.pg.click("[data-names-retry]"); await N.pg.waitForTimeout(1500);
    assert.ok(await N.pg.locator('#sghits-users [data-sgpick="users"][data-name="中村"]').count(), "もう一度読むと候補が出る");
    assert.ok(await N.pg.evaluate(() => !!localStorage.getItem("sg:names1")), "読めた一覧を端末に覚える");
    await N.pg.reload(); await N.pg.waitForSelector("#addBtn", { timeout: 10000 }); await N.pg.waitForTimeout(6000);   // また読めない（__failNames=1）
    await N.pg.click("#addBtn"); await N.pg.waitForTimeout(400); await N.pg.focus("#f-sgq-users"); await N.pg.fill("#f-sgq-users", "中村"); await N.pg.waitForTimeout(400);
    assert.ok(await N.pg.locator('#sghits-users [data-sgpick="users"][data-name="中村"]').count(), "読めなくても前に読んだ一覧で候補が出る");
    assert.deepStrictEqual(N.errs.filter((e) => !/fonts|ERR_|テストの失敗/.test(e)), [], "画面エラーなし");
    await N.pg.context().close(); console.log("名前の一覧が読めないとき OK");
  }
  const A = await open("calendar.html", { width: 390, height: 844 }, boot);
  await A.pg.waitForTimeout(500); await A.pg.fill("#sghNo", "000"); await A.pg.fill("#sghPin", "5829"); await A.pg.click("#sghGo"); await A.pg.waitForTimeout(2500);
  const pick = async (kind, name) => { await A.pg.fill("#f-sgq-" + kind, name); await A.pg.click(`[data-sgpick="${kind}"][data-name="${name}"]`); };
  await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300);
  assert.deepStrictEqual(await A.pg.$$eval('input[name="f-grp"]', (o) => o.map((x) => x.value)), ["staff", "user", "other"], "ラベルの1段目の並び");
  assert.deepStrictEqual(await A.pg.$$eval('input[name="f-label"]', (o) => o.map((x) => x.value)), ["help", "hcancel", "idou", "user", "ride", "rsend", "extra", "monitor", "shien", "nintei", "mendan", "liberta", "ikiiki", "uother"], "利用者の中の並び");
  assert.strictEqual(await A.pg.evaluate(() => { const c = document.querySelector('input[name="f-label"]:checked'); return c && c.value + (document.activeElement === c ? ":focus" : ""); }), "help:focus", "開いたときはヘルプ");
  await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200);
  const add = async (label) => { if (await A.pg.locator("#askOv").count()) { await A.pg.click('[data-ask-send="no"]'); await A.pg.waitForTimeout(200); } await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300); await pickLabel(A.pg, label); await A.pg.waitForTimeout(300); };
  const save = async (ms) => { await A.pg.click("[data-hsave]"); await A.pg.waitForTimeout(ms || 1500); };
  { // 週は月曜始まり（2026-11-07 依頼者）：曜日の見出しは 月〜日、マスの1つ目は月曜
    assert.strictEqual((await A.pg.locator(".dow").innerText()).replace(/\s+/g, ""), "月火水木金土日", "見出しは月曜から");
    const first = await A.pg.locator("#grid .cell[data-day]").first().getAttribute("data-day");
    assert.strictEqual(new Date(first + "T00:00:00").getDay(), 1, "いちばん左上は月曜 " + first); }
  { // ラベルを変えても選んだ名前はそのまま（職員の中・利用者の中）。打った名前が候補にそのままあれば選ばなくてよい（2026-11-07 依頼者）
    const chipsOf = (k) => A.pg.$$eval(`.sgbox [data-sgrm="${k}"]`, (o) => o.map((x) => x.dataset.name));
    await add("help"); await pick("users", "中村"); await A.pg.waitForTimeout(200);
    for (const L of ["hcancel", "user", "ride", "extra", "monitor", "uother", "help"]) { await pickLabel(A.pg, L); await A.pg.waitForTimeout(250); assert.deepStrictEqual(await chipsOf("users"), ["中村"], "利用者の中でラベルを変えても中村のまま: " + L); }
    await pickLabel(A.pg, "late"); await A.pg.waitForTimeout(250);
    if ((await chipsOf("staff")).length) { await A.pg.click('.sgbox [data-sgrm="staff"]'); await A.pg.waitForTimeout(200); }
    await pick("staff", "日野"); await A.pg.waitForTimeout(200);
    for (const L of ["early", "shift", "leave", "hwork", "sother", "late"]) { await pickLabel(A.pg, L); await A.pg.waitForTimeout(250); assert.deepStrictEqual(await chipsOf("staff"), ["日野"], "職員の中でラベルを変えても日野のまま: " + L); }
    await pickLabel(A.pg, "user"); await A.pg.waitForTimeout(250); assert.deepStrictEqual(await chipsOf("users"), ["中村"], "職員→利用者に戻しても中村のまま");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    // 打った名前が候補にそのままある → 選ばなくても入る（保存のとき・ほかを押したとき）
    const D24 = "2026-11-26";
    await add("user"); await A.pg.fill("#f-date", D24); await A.pg.fill("#f-enddate", D24); await A.pg.fill("#f-sgq-users", "中村"); await A.pg.waitForTimeout(300);
    await pickLabel(A.pg, "ride"); await A.pg.waitForTimeout(300); assert.deepStrictEqual(await chipsOf("users"), ["中村"], "打った名前はラベルを変えても入っている");
    await pickLabel(A.pg, "user"); await A.pg.waitForTimeout(250);
    if ((await chipsOf("users")).length) { await A.pg.click('.sgbox [data-sgrm="users"]'); await A.pg.waitForTimeout(200); }
    await A.pg.fill("#f-sgq-users", "中村"); await save(2000);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D24, to: D24 }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    assert.ok(evs.some((e) => e.label === "user" && (e.sg.users || []).join() === "中村"), "選ばずに保存しても中村の欠席が入る " + evs.map((e) => e.title).join(","));
    await add("user"); await A.pg.fill("#f-sgq-users", "なかむ"); await save(600);
    assert.match(await A.pg.locator("#f-err").textContent(), /「なかむ」はまだ選ばれていません/, "途中まで（候補にそのままない名前）は入れない");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    { // 2026-11-11 依頼者「利用者の名前をプルダウンから選択せずに終わると名前が消えて、プルダウンからも消えて選択できない」
      // よみがなの無い人をひらがなで打つ（ばば）→ 「合う名前がありません」と全員の一覧（選べる）。ほかのボタンを押しても打った文字は残り、「まだ選ばれていません」
      await add("ride"); await A.pg.fill("#f-sgq-users", "ばば"); await A.pg.waitForTimeout(300);
      assert.ok(await A.pg.locator("[data-sg-nohit]").isVisible(), "合う名前が無いと案内");
      assert.ok(await A.pg.locator('#sghits-users [data-sgpick="users"][data-name="馬場"]').count(), "それでも一覧から選べる");
      await A.pg.click('label:has(input[name="w-meet"][value="time"])'); await A.pg.waitForTimeout(400);
      assert.strictEqual(await A.pg.inputValue("#f-sgq-users"), "ばば", "ほかを押しても打った文字は消えない");
      assert.match(await A.pg.locator('[data-sg-unpicked="users"]').innerText(), /まだ選ばれていません/);
      await save(600); assert.match(await A.pg.locator("#f-err").textContent(), /「ばば」はまだ選ばれていません/, "保存のときも分かる");
      await A.pg.click("#f-sgq-users"); await A.pg.waitForTimeout(300);
      await A.pg.click('#sghits-users [data-sgpick="users"][data-name="馬場"]'); await A.pg.waitForTimeout(300);
      assert.deepStrictEqual(await chipsOf("users"), ["馬場"], "一覧から選べる");
      assert.strictEqual(await A.pg.locator('[data-sg-unpicked="users"]').count(), 0, "選んだら案内は消える");
      await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    { // 2026-11-11 依頼者「名前を入れて送り先の変更に入っていた文字を消すと、利用者名が消える」
      // 原因：打っている途中の下書き保存（readForm→readSg→typedPick）が「森」を選んだことにして欄を空にし、表示は作り直さず、一覧からも外していた
      await add("rsend"); await A.pg.fill("#f-sgq-users", "森"); await A.pg.waitForTimeout(900);
      assert.strictEqual(await A.pg.inputValue("#f-sgq-users"), "森", "打っている途中で勝手に選ばない（森井と打つつもりかもしれない）");
      await A.pg.click("#f-sgq-users"); await A.pg.waitForTimeout(300);
      assert.ok(await A.pg.locator('#sghits-users [data-sgpick="users"][data-name="森"]').count(), "一覧から森を選べる");
      await A.pg.fill("#f-sgq-users", "森井"); await A.pg.click('#sghits-users [data-sgpick="users"][data-name="森井"]'); await A.pg.waitForTimeout(300);
      assert.deepStrictEqual(await chipsOf("users"), ["森井"], "森井を選べる（森と取り違えない）");
      await A.pg.click('label:has(input[name="w-send"][value="time"])'); await A.pg.waitForTimeout(300);   // 送り先の欄は「時間・場所変更」のときだけ（2026-11-12）
      await A.pg.click("#w-splace"); await A.pg.keyboard.type("実家"); await A.pg.waitForTimeout(300);
      for (let k = 0; k < 2; k++) await A.pg.keyboard.press("Backspace"); await A.pg.click("#w-sendt"); await A.pg.waitForTimeout(900);
      assert.deepStrictEqual(await chipsOf("users"), ["森井"], "送り先を消しても名前はそのまま");
      await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
      // 打ったまま保存すれば（候補とそのまま同じ名前なら）入る＝以前どおり
      await add("rsend"); await A.pg.fill("#f-sgq-users", "森"); await A.pg.click('label:has(input[name="w-send"][value="time"])'); await A.pg.waitForTimeout(300);
      assert.deepStrictEqual(await chipsOf("users"), ["森"], "ほかのボタンを押して作り直すときは、打った名前が入る");
      await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    console.log("ラベルを変えても名前はそのまま・打った名前はそのまま入る OK"); }
  { // カレンダーからシフト表へ切り替えるボタン（使える人だけ。2026-11-02）
    await A.pg.waitForTimeout(500);
    assert.ok(await A.pg.locator("#shiftBtn").isVisible(), "管理者にはシフト表のボタン");
    await A.pg.evaluate(() => { const o = HTMLAnchorElement.prototype.click; window.__goShift = null; HTMLAnchorElement.prototype.click = function () { if (this.target === "_top") { window.__goShift = this.getAttribute("href"); return; } return o.call(this); }; });
    await A.pg.click("#shiftBtn"); await A.pg.waitForTimeout(200);
    assert.strictEqual(await A.pg.evaluate(() => window.__goShift), "https://script.google.com/macros/s/TEST/exec?page=shift", "シフト表を開く"); }
  { // 職員時間変更の理由に「早出残業」（2026-10-31）
    await add("shift"); const fills = await A.pg.$$eval('[data-fill="w-reason"]', (b) => b.map((x) => x.textContent));
    assert.deepStrictEqual(fills, ["早出", "早出残業", "遅出", "残業", "遅刻・早退"]);
    await A.pg.click('[data-fill="w-reason"][data-v="早出残業"]'); await A.pg.waitForTimeout(200);
    assert.strictEqual(await A.pg.inputValue("#w-reason"), "早出残業", "押すと理由に入る");
    assert.strictEqual(await A.pg.locator("[data-ro-why]").count(), 0, "入力できる画面には理由の帯は出ない");
    await A.pg.locator("[data-close]").first().click(); await A.pg.waitForTimeout(300);
    if (await A.pg.locator("#evForm").count()) { await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); } }
  { // 入力欄の中で押して、枠の外で離しても閉じない。外側で押して離すと閉じる（2026-11-06 依頼者「ドラッグして枠からはみ出すとポップアップ画面が落ちる」）
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300); await pickLabel(A.pg, "other"); await A.pg.waitForTimeout(300);
    await A.pg.fill("#f-title", "なぞって選ぶ試しの文字");
    const ib = await A.pg.locator("#f-title").boundingBox(), sb = await A.pg.locator("#ov .sheet").boundingBox(), vp = A.pg.viewportSize();
    await A.pg.mouse.move(ib.x + 10, ib.y + ib.height / 2); await A.pg.mouse.down();
    const ox = sb.x > 30 ? sb.x / 2 : Math.min(vp.width - 5, sb.x + sb.width + 20), oy = sb.y > 30 ? sb.y / 2 : ib.y + ib.height / 2;
    await A.pg.mouse.move(ox, oy, { steps: 5 }); await A.pg.mouse.up(); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#evForm").count(), "なぞって外で離しても入力画面は閉じない " + JSON.stringify({ ox, oy, sb }));
    const ov = await A.pg.locator("#ov").boundingBox();
    if (sb.x > 30 || sb.y > 30) { await A.pg.mouse.click(sb.x > 30 ? sb.x / 2 : ox, sb.y > 30 ? sb.y / 2 : oy); await A.pg.waitForTimeout(300); assert.strictEqual(await A.pg.locator("#evForm").count(), 0, "外側を押すと閉じる"); }
    else { await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    if (await A.pg.locator("#evForm").count()) { await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    try { await A.pg.evaluate(() => { try { Object.keys(localStorage).filter((k) => /draft/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch {} }); } catch {}
    console.log("なぞって外で離しても閉じない OK", ov && Math.round(ov.width)); }
  { // 保存せずに閉じても、入力していたら書きかけとして残る・開き直しても残る・別の予定を開くと先に書きかけを開くか聞く（2026-11-24 依頼者「絶対消えないように」）
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300); await pickLabel(A.pg, "other"); await A.pg.waitForTimeout(200);
    await A.pg.fill("#f-title", "書きかけの試し 会議"); await A.pg.waitForTimeout(100);   // すぐ閉じる（0.5秒待たない）
    await A.pg.click("[data-close] >> nth=0"); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("#evForm").count(), 0, "閉じた");
    assert.match(await A.pg.locator("#toast, .toast").first().innerText().catch(() => ""), /書きかけを残しました/, "お知らせ");
    assert.ok((await A.pg.locator("body").innerText()).includes("書きかけの予定「書きかけの試し 会議」が残っています"), "上に書きかけ");
    await A.pg.reload(); await A.pg.waitForTimeout(2500);
    assert.ok((await A.pg.locator("body").innerText()).includes("書きかけの予定「書きかけの試し 会議」が残っています"), "開き直しても残る");
    let msg = ""; A.pg.once("dialog", (d) => { msg = d.message(); d.accept(); });
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(400);
    assert.ok(msg.includes("書きかけの予定「書きかけの試し 会議」が残っています"), "別の予定を開くと聞く " + msg);
    assert.strictEqual(await A.pg.inputValue("#f-title"), "書きかけの試し 会議", "OKで書きかけを開く");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    await A.pg.click("[data-draft-drop]"); await A.pg.waitForTimeout(300);
    assert.ok(!(await A.pg.locator("body").innerText()).includes("書きかけの予定「書きかけの試し 会議」"), "破棄で消える");
    // 何も入力せずに閉じたら残さない
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300); await A.pg.click("[data-close] >> nth=0"); await A.pg.waitForTimeout(300);
    assert.ok(!(await A.pg.locator("body").innerText()).includes("書きかけの予定"), "入力していなければ残さない");
    console.log("書きかけを残す OK"); }
  { // ラベルの2段（2026-11-05）：職員の中の「その他」・利用者の中の「その他」・その他予定（2段目なし）
    const D21 = "2026-11-21", setDay = async () => { await A.pg.fill("#f-date", D21); await A.pg.fill("#f-enddate", D21); };
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300);
    await A.pg.locator("label:has(#f-grp-staff)").click(); await A.pg.waitForTimeout(250);
    assert.deepStrictEqual(await A.pg.$$eval('input[name="f-label"]', (o) => o.map((x) => x.value)), ["leave", "late", "early", "shift", "hwork", "sother"], "職員の中の並び");
    await A.pg.locator("label:has(#f-grp-other)").click(); await A.pg.waitForTimeout(250);
    assert.strictEqual(await A.pg.locator("[data-lbl2]").count(), 0, "その他予定は2段目なし");
    assert.ok(await A.pg.locator("#f-title").isVisible(), "その他予定はタイトルを入れる");
    await A.pg.locator("label:has(#f-grp-user)").click(); await A.pg.waitForTimeout(250);
    assert.strictEqual(await A.pg.evaluate(() => document.querySelector('input[name="f-label"]:checked').value), "help", "利用者に戻すと前に選んでいたヘルプ");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    await add("sother"); assert.ok(await A.pg.evaluate(() => { const b = document.querySelector(".sgbox"), t = document.getElementById("f-title"); return !!(b && t && (b.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING)); }), "職員のその他は名前が上・タイトルが下");
    await setDay(); await A.pg.fill("#f-title", "職員その他の試し"); if (await A.pg.isChecked("#f-allday")) { await A.pg.uncheck("#f-allday"); await A.pg.waitForTimeout(200); } await A.pg.fill("#f-start", "13:00"); await A.pg.fill("#f-end", "14:00");
    await save(); assert.match(await A.pg.locator("#f-err").textContent(), /職員を選んで/, "職員のその他は職員が要る");
    await pick("staff", "八壁"); await A.pg.check("#w-plan"); await A.pg.waitForTimeout(250); await save(2500);
    await add("uother"); await setDay(); await A.pg.fill("#f-title", "利用者その他の試し"); if (await A.pg.isChecked("#f-allday")) { await A.pg.uncheck("#f-allday"); await A.pg.waitForTimeout(200); } await A.pg.fill("#f-start", "10:00"); await A.pg.fill("#f-end", "11:00");
    await pick("users", "中村");
    assert.ok(await A.pg.isChecked("#w-koma"), "利用者その他：「送迎表にも載せる」は最初はチェックあり（2026-12-04）");
    await save(2500);
    // チェックを外すと送迎表のコマにしない（2026-12-04 依頼者「送迎表に出すのチェックボックスほしい」）
    await add("uother"); await setDay(); await A.pg.fill("#f-title", "載せない試し"); await pick("users", "中村");
    await A.pg.uncheck("#w-koma"); await A.pg.waitForTimeout(300);
    assert.match(await A.pg.locator("#sgArea").innerText(), /カレンダーだけの予定/, "外すと案内が変わる");
    await save(2500);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D21, to: D21 }]).data).flatMap((x) => Object.values((x && x.events) || {}));
    { const nk = evs.find((e) => e.title === "中村 載せない試し"), yk = evs.find((e) => e.title === "中村 利用者その他の試し");
      assert.ok(nk && nk.noKoma === true && yk && !yk.noKoma, "チェックを外した予定だけ noKoma " + JSON.stringify(nk));
      await A.pg.evaluate(() => [...document.querySelectorAll("#panel .ev-row")].find((b) => b.textContent.includes("中村 載せない試し")).click()); await A.pg.waitForTimeout(400);
      assert.strictEqual(await A.pg.isChecked("#w-koma"), false, "開き直してもチェックなしのまま");
      await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    const so = evs.find((e) => e.title === "八壁 職員その他の試し"), uo = evs.find((e) => e.title === "中村 利用者その他の試し");   // 題名は「名前 内容」（2026-11-07）
    assert.ok(so && so.label === "sother" && so.tanto.join() === "八壁" && so.sg && so.sg.type === "staff_plan", "職員のその他：担当と送迎表の予定");
    assert.ok(uo && uo.label === "uother" && uo.users.join() === "中村" && !uo.sg, "利用者のその他：利用者だけ・送迎表には入れない");
    assert.ok((await A.pg.locator("#panel .ev-row", { hasText: "中村 利用者その他の試し" }).innerText()).includes("利用者：中村"), "一覧に利用者");
    // 以前に入れた「PM検診」（題名に名前なし）も一覧では「横田 PM検診」（2026-11-07 依頼者）
    api(t, "cal.apply", [{ kind: "upsert", opId: "op_oldso001", id: "ev_oldso001", baseRev: null, ev: { title: "PM検診", date: D21, endDate: D21, allDay: true, start: "", end: "", label: "sother", tanto: ["横田"], place: "", memo: "", members: [] } }]);
    await A.pg.evaluate(() => window.SGHost.refreshCalendar()); await A.pg.waitForTimeout(1500);
    assert.ok(await A.pg.locator("#panel .ev-row .t", { hasText: "横田 PM検診" }).count() === 1, "名前が前に付く " + (await A.pg.locator("#panel .ev-row .t").allInnerTexts()).join(","));
    await A.pg.evaluate(() => [...document.querySelectorAll("#panel .ev-row")].find((b) => b.textContent.includes("八壁 職員その他の試し")).click()); await A.pg.waitForTimeout(400);
    assert.deepStrictEqual(await A.pg.evaluate(() => [document.querySelector('input[name="f-grp"]:checked').value, document.querySelector('input[name="f-label"]:checked').value]), ["staff", "sother"], "開き直しても職員のその他のまま");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
  }
  { // 職員時間変更の勤務（2026-11-12 依頼者）：早番・早ﾏﾝｼｮﾝ 6:00〜14:00、遅番・遅ﾏﾝｼｮﾝ 14:00〜22:00、早遅ﾏﾝｼｮﾝ 6:00〜22:00＋中抜け9:00〜17:00（職員で変わらない）。ﾏﾝｼｮﾝは送迎なし。休みは中抜け・時間休みの題名
    const D20 = "2026-11-20", setDay = async () => { await A.pg.fill("#f-date", D20); await A.pg.fill("#f-enddate", D20); };
    const kin = async (k) => { await A.pg.locator(`label:has(input[name="w-kinmu"][value="${k}"])`).click(); await A.pg.waitForTimeout(300); };
    const times = async () => [await A.pg.inputValue("#w-wst"), await A.pg.inputValue("#w-wet")];
    await add("shift"); await setDay(); await pick("staff", "森");
    assert.deepStrictEqual(await A.pg.$$eval('input[name="w-kinmu"]', (o) => o.map((x) => x.value)), ["", "中抜け", "早番", "遅番", "日勤", "早遅ﾏﾝｼｮﾝのみ", "早ﾏﾝｼｮﾝのみ", "遅ﾏﾝｼｮﾝのみ"]);
    await kin("早ﾏﾝｼｮﾝのみ"); assert.deepStrictEqual(await times(), ["06:00", "15:00"], "森は9時間：早ﾏﾝｼｮﾝ 6:00〜15:00");
    assert.ok((await A.pg.locator(".sgbox").innerText()).includes("送迎（便）には入りません"));
    await kin("遅ﾏﾝｼｮﾝのみ"); assert.deepStrictEqual(await times(), ["13:00", "22:00"], "森は9時間：遅ﾏﾝｼｮﾝ 13:00〜22:00");
    await kin("早遅ﾏﾝｼｮﾝのみ"); assert.deepStrictEqual(await times(), ["06:00", "22:00"], "早遅ﾏﾝｼｮﾝ 6:00〜22:00");
    assert.deepStrictEqual([await A.pg.inputValue("#w-awf"), await A.pg.inputValue("#w-awt")], ["09:00", "17:00"], "早遅は中抜け9:00〜17:00");
    assert.match(await A.pg.locator("[data-away-two]").innerText(), /06:00〜09:00 と 17:00〜22:00/, "勤務は 6:00〜9:00 と 17:00〜22:00");
    await kin("早番"); assert.deepStrictEqual(await times(), ["06:00", "15:00"], "森の早番 6:00〜15:00");
    assert.strictEqual(await A.pg.locator("#w-awf").count(), 0, "早番に変えると中抜けは外れる");
    await kin("遅番"); assert.deepStrictEqual(await times(), ["13:00", "22:00"], "森の遅番 13:00〜22:00");
    await A.pg.click('[data-sgrm="staff"][data-name="森"]'); await A.pg.waitForTimeout(200); await pick("staff", "八壁"); await A.pg.waitForTimeout(200);
    await kin("早ﾏﾝｼｮﾝのみ"); assert.deepStrictEqual(await times(), ["06:00", "14:00"], "八壁は早ﾏﾝｼｮﾝ 6:00〜14:00");
    await kin("遅番"); assert.deepStrictEqual(await times(), ["14:00", "22:00"], "八壁の遅番 14:00〜22:00");
    for (const [nm, end] of [["余村和", "14:00"], ["余村慎", "15:00"], ["窪田", "15:00"]]) {   // 9時間は余村慎・森・窪田（余村和さんは8時間）
      await A.pg.click('.sgbox [data-sgrm="staff"]'); await A.pg.waitForTimeout(200); await pick("staff", nm); await A.pg.waitForTimeout(200); await kin("早番");
      assert.strictEqual(await A.pg.inputValue("#w-wet"), end, nm); }
    await A.pg.click('.sgbox [data-sgrm="staff"]'); await A.pg.waitForTimeout(200); await pick("staff", "八壁"); await A.pg.waitForTimeout(200); await kin("早ﾏﾝｼｮﾝのみ");
    await A.pg.locator(".sgbox").screenshot({ path: "g_kinmu.png" });
    await save(1500);
    await add("shift"); await setDay(); await pick("staff", "窪田"); await kin("早遅ﾏﾝｼｮﾝのみ"); await save(1500);
    await add("shift"); await setDay(); await pick("staff", "日野"); await kin("早番"); await A.pg.fill("#w-wst", "07:00"); await A.pg.fill("#w-wet", "15:00"); await save(1500);
    await add("leave"); await setDay(); await pick("staff", "白戸"); await A.pg.locator('label:has(input[name="w-leave"][value="naka"])').click(); await A.pg.waitForTimeout(300);
    await A.pg.fill("#f-start", "10:00"); await A.pg.fill("#f-end", "11:00"); await save(1500);
    await add("leave"); await setDay(); await pick("staff", "白戸"); await A.pg.locator('label:has(input[name="w-leave"][value="hours"])').click(); await A.pg.waitForTimeout(300);
    await A.pg.fill("#f-start", "13:00"); await A.pg.fill("#f-end", "15:00"); await save(1500);
    await add("leave"); await setDay(); await pick("staff", "安部"); await A.pg.locator('label:has(input[name="w-leave"][value="pm"])').click(); await A.pg.waitForTimeout(300); await save(1500);
    // 特別休暇（忌引・育休など。2026-11-30 依頼者）
    await add("leave"); await setDay(); await pick("staff", "春日"); assert.strictEqual(await A.pg.locator("#w-tokuk").count(), 0, "チェックするまで種類の欄は出ない");
    await A.pg.check("#w-toku"); await A.pg.waitForSelector("#w-tokuk"); await A.pg.fill("#w-tokuk", "忌引"); await save(1500);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D20, to: D20 }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const by = (tt) => evs.find((e) => e.title === tt);
    { const tk = by("春日 特別休暇（忌引）"); assert.ok(tk && tk.sg.type === "staff_off" && tk.sg.toku === true && tk.sg.note === "忌引" && tk.allDay, "特別休暇の題名・印 " + evs.map((e) => e.title).join(",")); }
    assert.ok(by("八壁 早ﾏﾝｼｮﾝのみ") && by("八壁 早ﾏﾝｼｮﾝのみ").sg.noRide === true && by("八壁 早ﾏﾝｼｮﾝのみ").sg.wstart === "06:00", "題名・送迎なし " + evs.map((e) => e.title).join(","));
    const kb = by("窪田 早遅ﾏﾝｼｮﾝのみ");
    assert.ok(kb && kb.sg.noRide && kb.sg.wstart === "06:00" && kb.sg.wend === "22:00" && kb.sg.afrom === "09:00" && kb.sg.ato === "17:00", "早遅ﾏﾝｼｮﾝ：送迎なし・中抜け9:00〜17:00 " + JSON.stringify(kb && kb.sg));
    assert.ok(by("日野 早番") && !by("日野 早番").sg.noRide && by("日野 早番").sg.wstart === "07:00", "早番は送迎あり・時刻は直せる");
    assert.ok(by("白戸 中抜け") && by("白戸 2時間休み") && by("安部 PM休み"), "中抜け・時間休み・PM休みの題名 " + evs.map((e) => e.title).join(","));
    { // 職員の休みは1つの枠で囲む（2026-11-26 依頼者「職員の休みだけで枠を囲むような。3個あれば3個の外側に」）
      await A.pg.click(`.cell[data-day="${D20}"]`); await A.pg.waitForTimeout(500);
      const bx = await A.pg.evaluate(() => [...document.querySelectorAll("[data-leave-box]")].filter((b) => b.offsetParent).map((b) => ({ n: b.getAttribute("data-leave-box"), rows: [...b.querySelectorAll("[data-ev]")].map((r) => r.textContent), head: b.querySelector(".lv-head").textContent, out: [...b.closest("ul").querySelectorAll(":scope > li > [data-ev]")].map((r) => r.textContent) })));
      assert.ok(bx.length === 1 && bx[0].n === "4" && bx[0].rows.length === 4 && bx[0].rows.every((t) => /白戸|安部|春日 特別休暇/.test(t)) && /職員の休み.*4件/.test(bx[0].head), "休み4件（特別休暇も）が1つの枠に " + JSON.stringify(bx));
      const wk = await A.pg.evaluate(() => [...document.querySelectorAll('[data-box="work"]')].filter((b) => b.offsetParent).map((b) => [...b.querySelectorAll("[data-ev]")].map((r) => r.textContent)));
      assert.ok(wk.length === 1 && wk[0].some((t) => /八壁/.test(t)) && wk[0].some((t) => /日野/.test(t)) && !wk[0].some((t) => /白戸|安部/.test(t)), "時間変更は「職員の勤務」の枠（休みとは別） " + JSON.stringify(wk));
      assert.ok(await A.pg.evaluate(() => [...document.querySelectorAll(".ev-list [data-ev], .ds-list [data-ev]")].filter((r) => r.offsetParent).every((r) => r.closest(".lv-box"))), "どの予定もどれかの枠の中");
      await A.pg.locator("[data-leave-box]").filter({ visible: true }).first().screenshot({ path: "g_leavebox.png" });
      if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
      console.log("職員の休みの枠 OK"); }
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300);   // 選んでいる日を元に戻す
    console.log("勤務・休みの題名:", evs.map((e) => e.title).join(" / ")); }
  { // 職員時間変更「中抜け」（2026-11-05 依頼者：新見さん 9:30〜14:00と16:00〜19:00）：いつもの時間が入り、この日だけ直せる
    const D22 = "2026-11-24";
    await add("shift"); await A.pg.fill("#f-date", D22); await A.pg.fill("#f-enddate", D22);
    await A.pg.locator('label:has(input[name="w-kinmu"][value="中抜け"])').click(); await A.pg.waitForTimeout(300);
    assert.match(await A.pg.locator("#sgArea").innerText(), /職員を選ぶと、いつもの勤務時間と中抜けの時間が入ります/);
    if (await A.pg.locator('[data-sgrm="staff"]').count()) { await A.pg.click('[data-sgrm="staff"]'); await A.pg.waitForTimeout(200); }
    await pick("staff", "新見"); await A.pg.waitForTimeout(300);
    assert.deepStrictEqual(await A.pg.evaluate(() => ["w-wst", "w-wet", "w-awf", "w-awt"].map((id) => document.getElementById(id) && document.getElementById(id).value)), ["09:30", "19:00", "14:00", "16:00"], "いつもの勤務時間と中抜け");
    assert.match(await A.pg.locator("#sgArea").innerText(), /勤務は 09:30〜14:00 と 16:00〜19:00 になります/);
    assert.ok((await A.pg.locator('[data-away-row]').innerText()).includes("いつもどおり（14:00〜16:00）"), "いつもの中抜けが分かる");
    await A.pg.fill("#w-awf", "13:00"); await A.pg.fill("#w-awt", "15:30");
    assert.match(await A.pg.locator("[data-away-two]").innerText(), /勤務は 09:30〜13:00 と 15:30〜19:00 になります/, "直すとすぐ変わる"); await A.pg.locator(".sheet").screenshot({ path: "g_away.png" }); await save(2000);
    const ev = Object.values(api(t, "docs.query", [{ col: "days", from: D22, to: D22 }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "shift" && (e.sg.staff || [])[0] === "新見");
    assert.ok(ev && ev.title === "新見 中抜け" && ev.sg.afrom === "13:00" && ev.sg.ato === "15:30" && ev.sg.wstart === "09:30", "中抜けの予定 " + JSON.stringify(ev && { t: ev.title, sg: ev.sg }));
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    console.log("中抜け:", ev.title, ev.sg.wstart, ev.sg.afrom + "〜" + ev.sg.ato, ev.sg.wend); }
  { // 時間変更の出勤〜退勤を一覧の行のラベルの下に・「この日は ﾘﾍﾞﾙﾀのみ」（2026-11-23 依頼者）
    const D27 = "2026-11-27";
    await add("shift"); await A.pg.fill("#f-date", D27); await A.pg.fill("#f-enddate", D27);
    if (await A.pg.locator('.sgbox [data-sgrm="staff"]').count()) { await A.pg.click('.sgbox [data-sgrm="staff"]'); await A.pg.waitForTimeout(200); }
    await pick("staff", "日野"); await A.pg.waitForTimeout(200);
    await A.pg.locator('label:has(input[name="w-ws"][value="time"])').click(); await A.pg.waitForTimeout(200); await A.pg.fill("#w-wst", "10:00");
    await A.pg.check("#w-libonly"); await A.pg.waitForTimeout(300);
    assert.match(await A.pg.locator("#sgArea").innerText(), /下の部署の職員の欄にも出ません/, "ﾘﾍﾞﾙﾀのみの説明");
    assert.match(await A.pg.locator("#sgArea").innerText(), /送迎（便）には入りません/, "ﾘﾍﾞﾙﾀ＝ﾏﾝｼｮﾝなので送迎なし");
    await A.pg.locator('label:has(input[name="w-kinmu"][value="早ﾏﾝｼｮﾝのみ"])').click(); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("#w-libonly").count(), 0, "勤務がﾏﾝｼｮﾝのみならチェックは出さない（それでﾘﾍﾞﾙﾀのみ）");
    await A.pg.locator('label:has(input[name="w-kinmu"][value=""])').click(); await A.pg.waitForTimeout(300);
    if (!(await A.pg.isChecked('input[name="w-ws"][value="time"]'))) { await A.pg.locator('label:has(input[name="w-ws"][value="time"])').click(); await A.pg.waitForTimeout(200); }
    await A.pg.fill("#w-wst", "10:00"); if (!(await A.pg.isChecked("#w-libonly"))) await A.pg.check("#w-libonly"); await A.pg.waitForTimeout(300);
    await save(2000);
    const ev = Object.values(api(t, "docs.query", [{ col: "days", from: D27, to: D27 }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "shift" && (e.sg.staff || [])[0] === "日野");
    assert.ok(ev && ev.sg.libOnly === true && ev.sg.wstart === "10:00", "ﾘﾍﾞﾙﾀのみの予定 " + JSON.stringify(ev && ev.sg));
    await A.pg.click(`.cell[data-day="${D27}"]`); await A.pg.waitForTimeout(500);
    const wt = await A.pg.locator(`#dayRoot [data-ev="${ev.id}"] [data-worktime]`).innerText();
    assert.match(wt, /^勤務 10:00〜\d{1,2}:\d{2}・ﾘﾍﾞﾙﾀのみ$/, "ラベルの下に勤務の時刻 " + wt);
    await A.pg.locator(`#dayRoot [data-ev="${ev.id}"]`).click(); await A.pg.waitForTimeout(400);
    assert.ok(await A.pg.isChecked("#w-libonly"), "開き直してもﾘﾍﾞﾙﾀのみ");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    console.log("時間変更の勤務の時刻・ﾘﾍﾞﾙﾀのみ:", wt); }
  { // 遅刻（○時出勤）・早退（○時早退）・家族迎えの時刻（2026-11-06 依頼者「春日15:30早退」「森 家族迎え16:30」）
    const D23 = "2026-11-25", setDay = async () => { await A.pg.fill("#f-date", D23); await A.pg.fill("#f-enddate", D23); };
    const clr = async () => { if (await A.pg.locator('.sgbox [data-sgrm="staff"]').count()) { await A.pg.click('.sgbox [data-sgrm="staff"]'); await A.pg.waitForTimeout(200); } };
    await add("late"); await setDay(); await clr(); await pick("staff", "春日"); await A.pg.waitForTimeout(200);
    assert.match(await A.pg.locator("#sgArea").innerText(), /何時に出勤しますか[\s\S]*いつもは8:30出勤です/);
    await save(); assert.match(await A.pg.locator("#f-err").textContent(), /何時に出勤するか/, "時刻が要る");
    await A.pg.fill("#w-lt", "10:00"); await save(2000);
    // 時刻未定（用事が済み次第出勤。2026-11-16 依頼者「病院受診後終わり次第出社で正確な時間がわからない」）
    await add("late"); await setDay(); await clr(); await pick("staff", "日野"); await A.pg.waitForTimeout(200);
    await A.pg.check('input[name="w-ltm"][value="tbd"]'); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#w-ltr").isVisible(), "何のあとに出勤しますか の欄"); await A.pg.fill("#w-ltr", "病院受診");
    await A.pg.locator("#sgArea").screenshot({ path: "g_late_tbd.png" });
    await save(2000);
    await add("early"); await setDay(); await clr(); await pick("staff", "春日"); await A.pg.fill("#w-et", "15:30"); await save(2000);
    await add("rsend"); await setDay(); await pick("users", "森"); await A.pg.check('input[name="w-send"][value="r:家族迎え"]'); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator('[data-nrt="send"]').isVisible(), "家族迎えを選ぶと時刻の欄"); await A.pg.fill("#w-nrst", "16:30");
    assert.strictEqual(await A.pg.locator("#w-splace").count(), 0, "送り先の欄は出さない"); await save(2000);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D23, to: D23 }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const by = (tt) => evs.find((e) => e.title === tt);
    const la = by("春日 10:00出勤（遅刻）"), ea = by("春日 15:30早退"), fm = by("森 家族迎え16:30");
    assert.ok(la && la.label === "late" && la.sg.type === "shift" && la.sg.wstart === "10:00" && !la.sg.wend, "遅刻 " + evs.map((e) => e.title).join(","));
    assert.ok(ea && ea.label === "early" && ea.sg.wend === "15:30" && !ea.sg.wstart, "早退");
    const tb = by("日野 病院受診後出勤（時刻未定）");
    assert.ok(tb && tb.label === "late" && tb.sg.tbd && tb.sg.note === "病院受診" && !tb.sg.wstart, "時刻未定の遅刻 " + evs.map((e) => e.title).join(","));
    assert.ok(fm && fm.sg.noSend === "家族迎え16:30" && !fm.sg.send, "家族迎えの時刻 " + JSON.stringify(fm && fm.sg));
    const v1 = api(t, "kv.get", ["sheet:" + D23]).data, sid = api(t, "kv.get", ["master"]).data.value.staff.find((x) => x.name === "春日").id;
    if (v1 && v1.value) assert.deepStrictEqual(v1.value.staffOv[sid], { start: "10:00", end: "15:30" }, "送迎表：出勤10:00・退勤15:30");
    await A.pg.locator("#panel .ev-row", { hasText: "春日 10:00出勤" }).evaluate((b) => b.click()); await A.pg.waitForTimeout(400);
    assert.deepStrictEqual(await A.pg.evaluate(() => [document.querySelector('input[name="f-grp"]:checked').value, document.querySelector('input[name="f-label"]:checked').value, document.getElementById("w-lt").value]), ["staff", "late", "10:00"], "開き直しても遅刻のまま");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    await A.pg.locator("#panel .ev-row", { hasText: "森 家族迎え16:30" }).evaluate((b) => b.click()); await A.pg.waitForTimeout(400);
    assert.deepStrictEqual(await A.pg.evaluate(() => [document.querySelector('input[name="w-send"]:checked').value, document.getElementById("w-nrst").value]), ["r:家族迎え", "16:30"], "開き直しても家族迎え16:30");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    console.log("遅刻・早退・家族迎えの時刻:", [la.title, ea.title, fm.title].join(" / ")); }
  { // いつもは家族送迎の人（馬場）を、この日はこちらから迎える（2026-11-11 依頼者「送迎変更ラベルで」）
    const D24 = "2026-11-26";
    await add("ride"); await A.pg.fill("#f-date", D24); await A.pg.fill("#f-enddate", D24);
    assert.strictEqual(await A.pg.locator('input[name="w-meet"][value="go"]').count(), 0, "名前を選ぶ前は出さない");
    await pick("users", "馬場"); await A.pg.waitForTimeout(300);
    assert.match(await A.pg.locator('[data-go-hint="meet"]').innerText(), /いつもは「家族送り」/, "いつもの家族送りを案内");
    await A.pg.check('input[name="w-meet"][value="go"]'); await A.pg.waitForTimeout(300);
    await save(); assert.match(await A.pg.locator("#f-err").textContent(), /時刻を入れて/, "迎えに行く時刻が要る");
    await A.pg.fill("#w-meett", "09:00"); await save(2500);
    assert.ok(await A.pg.locator("[data-ask-send-box]").isVisible(), "送りも変更しますか？");
    await A.pg.click('[data-ask-send="no"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("#askOv").count() + await A.pg.locator("#ov").count(), 0, "いいえ → 閉じる（入力画面は開かない）");
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D24, to: D24 }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const ev = evs.find((e) => e.users && e.users.includes("馬場") || (e.sg && (e.sg.users || []).includes("馬場")));
    assert.ok(ev && ev.sg.goMeet === true && ev.sg.meet === "09:00" && /馬場 こちらから迎え/.test(ev.title), "予定 " + JSON.stringify(ev && { t: ev.title, sg: ev.sg }));
    const mm = api(t, "kv.get", ["master"]).data.value, uid = mm.users.find((x) => x.name === "馬場").id, v = api(t, "kv.get", ["sheet:" + D24]).data;
    if (v && v.value) assert.ok(v.value.noRide[uid].meet === "" && v.value.noRide[uid].send, "送迎表：迎えは送迎する・送りはいつもの家族迎え " + JSON.stringify(v.value.noRide[uid]));
    // 送迎表に出る「時刻」のコマ（時刻を入れたので、普通の迎えの時刻の変更と同じ）
    if (v && v.value) assert.strictEqual(v.value.userTime[uid].meet, "9:00", "送迎表の時刻は頭の0なし（ほかの時刻と同じ）");
    // 開き直しても「こちらから迎える」
    await A.pg.locator("#panel .ev-row", { hasText: "馬場 こちらから迎え" }).evaluate((b) => b.click()).catch(() => {}); await A.pg.waitForTimeout(400);
    if (await A.pg.locator('input[name="w-meet"]').count()) { assert.strictEqual(await A.pg.evaluate(() => document.querySelector('input[name="w-meet"]:checked').value), "go", "開き直しても"); await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    console.log("家族送迎の人をこちらから迎える:", ev.title); }
  { // 迎え先だけ変えて時刻は未定（2026-12-09 依頼者「送迎の変更で、場所だけ変えて時間未定の場合もある」）
    const D = "2026-11-30";
    await add("ride"); await A.pg.fill("#f-date", D); await A.pg.fill("#f-enddate", D); await pick("users", "森"); await A.pg.waitForTimeout(200);
    await A.pg.check('input[name="w-meet"][value="time"]'); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#w-meett").count(), "はじめは時刻の欄");
    await A.pg.check('input[name="w-mtm"][value="tbd"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("#w-meett").count(), 0, "時刻は未定 → 時刻の欄は出さない");
    assert.ok(await A.pg.locator("[data-tbd-note]").isVisible(), "案内");
    await A.pg.fill("#w-mplace", "実家"); await save(2000);
    if (await A.pg.locator("#askOv").count()) { await A.pg.click('[data-ask-send="no"]'); await A.pg.waitForTimeout(300); }
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D, to: D }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const ev = evs.find((e) => /^森 /.test(e.title) && e.sg && e.sg.type === "user_time");
    assert.ok(ev && ev.sg.meetTbd === true && !ev.sg.meet && ev.sg.meetPlace === "実家" && ev.title === "森 迎え時刻未定・迎え先実家", "予定 " + JSON.stringify(ev && { t: ev.title, sg: ev.sg }));
    await A.pg.locator("#panel .ev-row", { hasText: "森 迎え時刻未定" }).evaluate((b) => b.click()).catch(() => {}); await A.pg.waitForTimeout(400);
    if (await A.pg.locator('input[name="w-mtm"]').count()) { assert.ok(await A.pg.isChecked('input[name="w-mtm"][value="tbd"]'), "開き直しても時刻は未定"); await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    console.log("迎え先だけ変えて時刻は未定:", ev.title); }
  { // 時刻はいつもどおりで、送り先だけ変える（2026-12-09 依頼者「時間変わらず、場所だけ変わる場合もある」）
    const D = "2026-11-29";
    await add("rsend"); await A.pg.fill("#f-date", D); await A.pg.fill("#f-enddate", D); await pick("users", "森"); await A.pg.waitForTimeout(200);
    await A.pg.check('input[name="w-send"][value="time"]'); await A.pg.waitForTimeout(300);
    await A.pg.check('input[name="w-stm"][value="keep"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("#w-sendt").count(), 0, "いつもの時刻のまま → 時刻の欄は出さない");
    assert.ok(await A.pg.locator("[data-keep-note]").isVisible(), "送り先を入れる案内");
    await save(600); assert.match(await A.pg.locator("#f-err").textContent(), /送り先を入れて/, "送り先が要る");
    await A.pg.fill("#w-splace", "病院"); await save(2000);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D, to: D }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const ev = evs.find((e) => /^森 /.test(e.title) && e.sg && e.sg.type === "user_time");
    assert.ok(ev && !ev.sg.send && !ev.sg.sendTbd && ev.sg.sendPlace === "病院" && ev.title === "森 送り先病院", "予定 " + JSON.stringify(ev && { t: ev.title, sg: ev.sg }));
    await A.pg.locator("#panel .ev-row", { hasText: "森 送り先病院" }).evaluate((b) => b.click()).catch(() => {}); await A.pg.waitForTimeout(400);
    if (await A.pg.locator('input[name="w-stm"]').count()) { assert.ok(await A.pg.isChecked('input[name="w-stm"][value="keep"]'), "開き直してもいつもの時刻のまま"); await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    console.log("時刻はそのまま送り先だけ:", ev.title); }
  { // 別の日にコピー（2026-12-09 依頼者「全く同じ内容を別日にコピーできる機能が全体的に欲しい」）
    const D0 = "2026-12-01";
    const cpc = async (sel) => { await A.pg.locator(sel).first().evaluate((b) => b.scrollIntoView({ block: "center" })); await A.pg.waitForTimeout(100); await A.pg.click(sel); };
    await add("user"); await A.pg.fill("#f-date", D0); await A.pg.fill("#f-enddate", D0); await pick("users", "猪原"); await A.pg.waitForTimeout(200);
    await cpc("[data-copy-open]"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("[data-copy-box]").isVisible(), "コピーの欄");
    await cpc('[data-copy-next="1"]'); await A.pg.waitForTimeout(200); await cpc('[data-copy-next="7"]'); await A.pg.waitForTimeout(200);
    assert.deepStrictEqual(await A.pg.$$eval("[data-copy-date]", (o) => o.map((x) => x.dataset.copyDate)), ["2026-12-02", "2026-12-09"], "次の日・1週間後");
    await A.pg.fill("#cp-date", "2026-12-04"); await cpc("[data-copy-add]"); await A.pg.waitForTimeout(200);
    await cpc('[data-copy-del="2026-12-09"]'); await A.pg.waitForTimeout(200);
    assert.match(await A.pg.locator("[data-copy-go]").innerText(), /2日に入れる/, "2日");
    await cpc("[data-copy-go]"); await A.pg.waitForTimeout(2500);
    const q = (d) => Object.values(api(t, "docs.query", [{ col: "days", from: d, to: d }]).data.reduce((a, x) => Object.assign(a, x.events), {})).filter((e) => !e.deleted && e.sg && e.sg.type === "user_absent" && (e.sg.users || []).includes("猪原"));
    assert.strictEqual(q("2026-12-02").length, 1, "12/2 に入った"); assert.strictEqual(q("2026-12-04").length, 1, "12/4 に入った"); assert.strictEqual(q("2026-12-09").length, 0, "外した日は入らない");
    assert.ok(await A.pg.locator("#ov").count(), "入力画面はそのまま（元の予定はまだ保存していない）");
    assert.strictEqual(q(D0).length, 0, "元の予定はそのまま（まだ入っていない）");
    // 同じ日にもう一度 → 入れない
    await cpc("[data-copy-open]"); await A.pg.waitForTimeout(300); await cpc('[data-copy-next="1"]'); await A.pg.waitForTimeout(200);
    await cpc("[data-copy-go]"); await A.pg.waitForTimeout(800);
    assert.match(await A.pg.locator("#f-err").textContent(), /同じ予定がもう入っています/, "二重には入れない");
    assert.strictEqual(q("2026-12-02").length, 1, "12/2 は1つのまま");
    await cpc("[data-copy-cancel]"); await A.pg.waitForTimeout(200);
    await save(1500); assert.strictEqual(q(D0).length, 1, "元の予定を保存");
    console.log("別の日にコピー OK"); }
  { // 送迎なしの理由に「その他」（送り・迎えそれぞれ。2026-11-12 依頼者）
    const D25 = "2026-11-27";
    await add("ride"); await A.pg.fill("#f-date", D25); await A.pg.fill("#f-enddate", D25); await pick("users", "森"); await A.pg.waitForTimeout(200);
    assert.ok(await A.pg.locator('input[name="w-meet"][value="other"]').count(), "迎えに「その他」");
    assert.strictEqual(await A.pg.locator('input[name="w-send"]').count(), 0, "迎え変更には送りの欄は出さない（2026-12-03）");
    await pickLabel(A.pg, "rsend"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator('input[name="w-send"][value="other"]').count(), "送り変更に「その他」");
    assert.strictEqual(await A.pg.locator('input[name="w-meet"]').count(), 0, "送り変更には迎えの欄は出さない");
    await A.pg.check('input[name="w-send"][value="other"]'); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator('[data-nro="send"]').isVisible(), "理由の欄"); assert.strictEqual(await A.pg.locator("#w-splace").count(), 0, "送り先の欄は出さない");
    await save(600); assert.match(await A.pg.locator("#f-err").textContent(), /理由を入れて/, "理由が要る");
    await A.pg.fill("#w-nrso", "祖母迎え"); await A.pg.fill("#w-nrst", "16:00"); await save(2500);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D25, to: D25 }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const ev = evs.find((e) => e.sg && (e.sg.users || []).includes("森") && e.sg.type === "user_time");
    assert.ok(ev && ev.sg.noSend === "祖母迎え16:00" && ev.title === "森 祖母迎え16:00", "その他の理由 " + JSON.stringify(ev && { t: ev.title, sg: ev.sg }));
    console.log("送迎なしの理由（その他）:", ev.title); }
  { // 「時間・場所変更」：いつもの時刻を薄い灰色で入れておく（2026-11-12 依頼者）。保存した予定を開いて送り先を消しても利用者の名前は消えない（2026-11-12 依頼者）
    const chipsOf = (k) => A.pg.$$eval(`.sgbox [data-sgrm="${k}"]`, (o) => o.map((x) => x.dataset.name));
    // いつもの時刻は利用者タブの時刻、無ければ週間パターンの便の時刻（月曜のパターンを入れて試す）
    const D26 = "2026-11-30", mm = api(t, "kv.get", ["v2:master"]).data.value, E2 = engFor("v2"), pat = E2.resolveSeedPattern(mm, E2.SEED_PATTERNS.mon);
    const r0 = pat.runs.filter((r) => r.kind === "send" && (r.userIds || []).length).find((r) => { const u = mm.users.find((x) => x.id === r.userIds[0]); return u && !u.sendTime && !(u.timeByDay || {})[1]; });
    const mu = mm.users.find((x) => x.id === r0.userIds[0]), un = mu.name;
    const dflt = pat.runs.filter((r) => r.kind === "send" && (r.userIds || []).includes(mu.id)).map((r) => r.time).sort((a, b) => a.padStart(5, "0").localeCompare(b.padStart(5, "0")))[0].replace(/^(\d):/, "0$1:");
    await add("rsend"); await A.pg.fill("#f-date", D26); await A.pg.fill("#f-enddate", D26); await pick("users", un); await A.pg.waitForTimeout(200);
    assert.ok(await A.pg.locator('label:has(input[name="w-send"][value="time"])').innerText().then((x) => x.includes("時間・場所変更")), "時間・場所変更");
    assert.strictEqual(await A.pg.locator("#w-splace").count(), 0, "いつもどおりのときは送り先の欄を出さない");
    await A.pg.check('input[name="w-send"][value="time"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.inputValue("#w-sendt"), dflt, "いつもの送りの時刻が入っている " + dflt);
    assert.ok(await A.pg.locator("#w-sendt.dflt").count(), "薄い灰色 " + await A.pg.locator("#w-sendt").evaluate((x) => x.outerHTML));
    await save(600); assert.match(await A.pg.locator("#f-err").textContent(), /いつもと同じ/, "いつものままでは保存しない");
    await A.pg.fill("#w-splace", "実家"); await save(2500);
    const evs = Object.values(api(t, "docs.query", [{ col: "days", from: D26, to: D26 }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const ev = evs.find((e) => e.sg && (e.sg.users || []).includes(un) && e.sg.type === "user_time");
    assert.ok(ev && ev.sg.sendPlace === "実家" && !ev.sg.send, "送り先だけ（時刻はいつものまま＝変えない） " + JSON.stringify(ev && ev.sg));
    await A.pg.click(`.cell[data-day="${D26}"]`); await A.pg.waitForTimeout(400); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    await A.pg.locator("#panel .ev-row", { hasText: un }).first().evaluate((b) => b.click()); await A.pg.waitForTimeout(500);
    assert.deepStrictEqual(await chipsOf("users"), [un], "開いた");
    assert.strictEqual(await A.pg.inputValue("#w-splace"), "実家", "送り先が出る");
    await A.pg.click("#w-splace"); await A.pg.keyboard.press("End"); for (let k = 0; k < 2; k++) await A.pg.keyboard.press("Backspace"); await A.pg.click("#w-mplace").catch(() => {}); await A.pg.waitForTimeout(900);
    assert.deepStrictEqual(await chipsOf("users"), [un], "送り先を消しても利用者の名前は消えない");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    console.log("時間・場所変更（いつもの時刻 " + dflt + "）OK"); }
  { const chipsOf = (k) => A.pg.$$eval(`.sgbox [data-sgrm="${k}"]`, (o) => o.map((x) => x.dataset.name));
    // 文字・画像から予定を入れる（2026-12-04 依頼者「画像やテキストから文言を読んで、カレンダーに予定を入れる」「AIに読み込ませるのは嫌」＝端末の中で読む）
    if (await A.pg.locator("#askOv").count()) { await A.pg.click('[data-ask-send="no"]'); await A.pg.waitForTimeout(200); }
    await A.pg.click("#importBtn"); await A.pg.waitForTimeout(400);
    assert.ok(await A.pg.locator("[data-imp-box]").isVisible(), "文字・画像から予定を入れる画面");
    await A.pg.fill("#imp-text", "12月14日(月)\n八壁 休み\n日野 10時出勤\n黒田 ヘルプ 8:00〜9:00\n馬場 迎え9:45\n中村 欠席\n白戸 ヘルプ\n12/15 白戸 AM休\n");
    await A.pg.click("[data-imp-parse]"); await A.pg.waitForTimeout(400);
    const rows = await A.pg.$$eval("[data-imp-row]", (r) => r.map((x) => ({ t: x.querySelector("[data-imp-title]").textContent, err: !!x.querySelector("[data-imp-err]"), chk: !!(x.querySelector("[data-imp-chk]") || {}).checked })));
    console.log("読み取り:", JSON.stringify(rows));
    assert.deepStrictEqual(rows.map((r) => r.t), ["八壁 休み", "日野 10:00出勤（遅刻）", "黒田 ヘルプ", "馬場 迎え09:45", "中村 欠席", "白戸", "白戸 AM休み"], "読み取った予定");
    assert.ok(rows[5].err && !rows[5].chk, "利用者の名前がないヘルプはエラーでチェックなし");
    assert.ok(rows.filter((r, i) => i !== 5).every((r) => r.chk && !r.err), "ほかはチェックあり");
    await A.pg.locator("[data-imp-box]").screenshot({ path: "g_import.png" });
    // 1件を外して、まとめて入れる
    await A.pg.click('[data-imp-chk="4"]'); await A.pg.waitForTimeout(200);
    assert.match(await A.pg.locator("[data-imp-save]").innerText(), /5件を入れる/);
    await A.pg.click("[data-imp-save]"); await A.pg.waitForTimeout(2500);
    assert.strictEqual(await A.pg.locator(".imp-row.done").count(), 5, "入れた5件に ✓");
    const got = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-12-14", to: "2026-12-15" }]).data.reduce((a, d) => Object.assign(a, d.events || {}), {})).filter((e) => !e.deleted);
    const by = (s) => got.find((e) => e.title === s);
    assert.ok(by("八壁 休み") && by("八壁 休み").sg.type === "staff_off" && by("八壁 休み").date === "2026-12-14", "職員休み " + JSON.stringify(got.map((e) => e.title)));
    assert.ok(by("日野 10:00出勤（遅刻）") && by("日野 10:00出勤（遅刻）").sg.wstart === "10:00", "遅刻");
    const h = by("黒田 ヘルプ"); assert.ok(h && h.sg.type === "help" && h.start === "08:00" && h.end === "09:00" && (h.sg.users || [])[0] === "黒田", "ヘルプ " + JSON.stringify(h));
    const m = got.find((e) => e.sg && e.sg.type === "user_time" && (e.sg.users || [])[0] === "馬場"); assert.ok(m && m.sg.meet === "09:45", "迎え変更 " + JSON.stringify(m && m.sg));
    assert.ok(!got.some((e) => e.sg && e.sg.type === "user_absent" && (e.sg.users || [])[0] === "中村"), "チェックを外したものは入れない");
    const am = by("白戸 AM休み"); assert.ok(am && am.date === "2026-12-15" && am.sg.half === "am", "白戸 AM休み " + JSON.stringify(am));
    // もう一度読むと、入れたものは「同じ予定がもう入っています」でチェックなし
    await A.pg.click("[data-imp-parse]"); await A.pg.waitForTimeout(400);
    assert.ok(await A.pg.locator('[data-imp-row="0"] [data-imp-dup]').count(), "同じ予定は知らせる");
    assert.ok(!(await A.pg.locator('[data-imp-chk="0"]').isChecked()), "同じ予定はチェックなし");
    // 「直す」：入力画面で開き、保存すると一覧に戻る
    await A.pg.click('[data-imp-edit="4"]'); await A.pg.waitForTimeout(400);
    assert.strictEqual(await A.pg.evaluate(() => document.querySelector('input[name="f-label"]:checked').value), "user", "直す→利用者休みの画面");
    assert.deepStrictEqual(await chipsOf("users"), ["中村"], "利用者が入っている");
    assert.strictEqual(await A.pg.inputValue("#f-date"), "2026-12-14");
    await save(1500);
    assert.ok(await A.pg.locator("[data-imp-box]").isVisible(), "保存すると読み取った一覧に戻る");
    assert.ok(await A.pg.locator('[data-imp-row="4"].done').count(), "直して入れた行に ✓");
    // 画像：端末の中で文字を読む（ここでは文字読みの部品を差し替えて試す）
    await A.pg.evaluate(() => { window.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: "１２ / １６ 日 野 休 み\n" } }), terminate: async () => {} }) }; });
    await A.pg.fill("#imp-text", "");
    await A.pg.setInputFiles("#imp-file", { name: "a.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") }); await A.pg.waitForTimeout(1500);
    assert.strictEqual((await A.pg.inputValue("#imp-text")).trim(), "12/16 日野休み", "画像の文字（全角・空白）をそろえて欄に入れる " + await A.pg.locator("#imp-busy").textContent());
    assert.deepStrictEqual(await A.pg.$$eval("[data-imp-title]", (r) => r.map((x) => x.textContent)), ["日野 休み"], "画像の文字も読み取る");
    await A.pg.click("[data-imp-close]"); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("[data-imp-box]").count(), 0, "閉じる");
    console.log("文字・画像から予定を入れる OK"); }
  { // 就業規則などのチャットボット（2026-12-10 依頼者。AIを使わない・中身は「就業規則Q&A」シート）
    const sh = g.sheets.get("就業規則Q&A") || (api(t, "faq.list", []), g.sheets.get("就業規則Q&A"));
    sh.data.push(["忌引休暇は何日もらえますか？", "親は5日です。\n届けを出してください。", "忌引、葬式、お葬式", "休み"]);
    await A.pg.click("#faqBtn"); await A.pg.waitForTimeout(600);
    assert.ok(await A.pg.locator("[data-faq-box]").isVisible(), "チャットの画面");
    assert.ok((await A.pg.locator("[data-faq-hello] [data-faq-pick]").count()) >= 3, "はじめに質問の一覧");
    await A.pg.fill("#faq-in", "お葬式で休みたい"); await A.pg.click("[data-faq-send]"); await A.pg.waitForTimeout(300);
    const ans = await A.pg.locator("[data-faq-ans]").last().textContent();
    assert.ok(ans.includes("忌引休暇は何日") && ans.includes("親は5日"), "答え " + ans);
    assert.strictEqual(await A.pg.inputValue("#faq-in"), "", "送ったら欄は空");
    await A.pg.fill("#faq-in", "駐車場はどこ"); await A.pg.press("#faq-in", "Enter"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("[data-faq-none]").isVisible(), "見つからないとき");
    await A.pg.locator("[data-faq-none] [data-faq-pick]").first().click(); await A.pg.waitForTimeout(200);
    assert.ok((await A.pg.locator("[data-faq-ans]").last().textContent()).includes("（例）有給休暇"), "一覧から押すと答え");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200);
    assert.strictEqual(await A.pg.locator("#faqOv").count(), 0, "Escで閉じる");
    console.log("就業規則のチャットボット OK"); }
  { // 会話で予定を入れる（お試し。2026-12-11 依頼者のツリー。面談＝モニタリングと同じ）
    const P = A.pg, W = (ms) => P.waitForTimeout(ms || 250);
    const node = async (n) => { await P.locator("[data-chat-node]", { hasText: new RegExp(`^${n}$`) }).click(); await W(); };
    const nm = async (q, n) => { await P.fill("#chat-in", q); await W(150); await P.click(`[data-chat-nm="${n}"]`); await W(); };
    const day = async (ds) => { await P.fill("[data-chat-din]", ds); await P.click("[data-chat-next]"); await W(); };
    const tm = async (v) => { await P.fill("[data-chat-tin]", v); await P.click("[data-chat-next]"); await W(); };
    const pk = async (v) => { await P.click(`[data-chat-pick="${v}"]`); await W(); };
    const skip = async () => { await P.click("[data-chat-skip]"); await W(); };
    const evs = () => Object.values(api(t, "docs.query", [{ col: "days", from: "2026-12-17", to: "2026-12-17" }]).data.reduce((a, d) => Object.assign(a, d.events || {}), {})).filter((e) => !e.deleted);
    await P.click("#addBtn"); await W(400);
    assert.ok(await P.locator("[data-chat-try]").isVisible(), "新しい予定の画面に「会話で入れる（お試し）」");
    await P.click("[data-chat-try]"); await W(400);
    assert.ok(await P.locator("[data-chat-box]").isVisible(), "会話の画面");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["職員", "利用者", "ﾓﾆﾀﾘﾝｸﾞ等", "その他"], "1つめの質問");
    // 利用者 → ヘルプ → 居宅
    await node("利用者");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["ヘルプ", "生活介護", "リベルタ", "その他"]);
    await node("ヘルプ");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["居宅", "移動支援", "定期ヘルプキャンセル", "いきいき利用"]);
    await node("居宅"); await nm("黒", "黒田"); await day("2026-12-17");
    assert.match(await P.locator("[data-chat-skip]").textContent(), /時間未定/, "時刻の質問の下に「時間未定」");
    await tm("08:00"); await pk("60");
    await skip();   // 行き先：家
    await skip();   // 担当：まだ決まっていない
    assert.match(await P.locator("[data-chat-title]").textContent(), /黒田 ヘルプ/, "確かめの画面");
    await P.click("[data-chat-back]"); await W();
    assert.ok(await P.locator("[data-chat-names]").isVisible(), "1つ戻ると担当職員の質問");
    await skip();
    await P.screenshot({ path: "g_chat.png" });
    await P.click("[data-chat-save]"); await W(1500);
    let got = evs(), h = got.find((e) => e.sg && e.sg.type === "help" && (e.sg.users || [])[0] === "黒田");
    assert.ok(h && h.start === "08:00" && h.end === "09:00" && h.label === "help", "ヘルプが入る " + JSON.stringify(h));
    // 続けて：ﾓﾆﾀﾘﾝｸﾞ等 → 面談
    await P.click("[data-chat-again]"); await W();
    await node("ﾓﾆﾀﾘﾝｸﾞ等");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["支援会議", "ﾓﾆﾀﾘﾝｸﾞ", "認定調査", "面談"]);
    await node("面談"); await nm("中", "中村"); await day("2026-12-17"); await tm("10:00"); await tm("11:00");
    await P.fill("#chat-in", "自宅"); await P.click("[data-chat-next]"); await W();
    await nm("八", "八壁");
    await P.click("[data-chat-save]"); await W(1500);
    got = evs(); const md = got.find((e) => e.label === "mendan");
    assert.ok(md && md.sg.type === "staff_plan" && md.title === "面談（中村）" && md.sg.staff[0] === "八壁" && md.place === "自宅" && md.start === "10:00", "面談 " + JSON.stringify(md));
    // 生活介護 → 迎え変更 → 保存のあと「送りも変更する」（利用者・日付は聞かない）
    await P.click("[data-chat-again]"); await W();
    // 利用者 → その他（2026-12-11 依頼者「会話で入れるに利用者のその他を入れて」「ヘルプ　生活介護　りべるた　その他で」）
    await node("利用者");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["ヘルプ", "生活介護", "リベルタ", "その他"]);
    await node("その他"); await nm("中", "中村"); await P.fill("#chat-in", "入浴"); await P.click("[data-chat-next]"); await W();
    await day("2026-12-17"); await pk("a"); await skip(); await pk("y");
    await P.click("[data-chat-save]"); await W(1500);
    const uo = evs().find((e) => e.label === "uother");
    assert.ok(uo && uo.title === "中村 入浴" && (uo.users || []).includes("中村") && uo.allDay && !uo.noKoma, "利用者その他 " + JSON.stringify(uo));
    await P.click("[data-chat-again]"); await W();
    await node("利用者"); await node("生活介護");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["休み", "迎え変更", "送り変更", "利用日外利用"]);
    await node("迎え変更"); await nm("馬", "馬場"); await day("2026-12-17"); await pk("time:time"); await tm("09:30"); await skip();
    await P.click("[data-chat-save]"); await W(1500);
    await P.click('[data-chat-send="yes"]'); await W();
    assert.ok(await P.locator('[data-chat-pick="r:家族迎え"]').count(), "送り変更：利用者・日付は聞かずに送りの質問 " + await P.locator("[data-chat-ctl]").innerText());
    await pk("r:家族迎え"); await tm("16:30");
    await P.click("[data-chat-save]"); await W(1500);
    got = evs(); const rm = got.find((e) => e.sg && e.sg.type === "user_time" && e.sg.meet === "09:30"), rs = got.find((e) => e.sg && e.sg.type === "user_time" && e.sg.noSend);
    assert.ok(rm && rm.sg.users[0] === "馬場", "迎え変更 " + JSON.stringify(rm && rm.sg));
    assert.ok(rs && rs.sg.users[0] === "馬場" && rs.sg.noSend === "家族迎え16:30", "送り変更 " + JSON.stringify(rs && rs.sg));
    // 職員 → ここにはない → 時間変更（早番）
    await P.click("[data-chat-again]"); await W();
    await node("職員");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["休み", "早退", "遅刻", "ここにはない"]);
    await node("ここにはない");
    assert.deepStrictEqual(await P.$$eval("[data-chat-node]", (b) => b.map((x) => x.textContent)), ["時間変更", "休日出勤", "ここにはない（その他）"]);
    await node("時間変更"); await nm("八", "八壁"); await day("2026-12-17"); await pk("早番");
    await P.click('[data-chat-date="2026-12-17"]'); await W();   // この日だけ
    // ほかに入れること（中抜け・部署・ﾘﾍﾞﾙﾀのみ・理由。いつもの入力画面と同じ。2026-12-16 依頼者「会話で予定入れるやつもこれらの入力の変更に対応して」）
    assert.deepStrictEqual(await P.$$eval("[data-chat-mt]", (b) => b.map((x) => x.dataset.chatMt)), ["away", "dept", "lib", "reason"], "ほかに入れること");
    assert.strictEqual((await P.textContent("[data-chat-mdone]")).trim(), "ない（次へ）");
    await P.click("[data-chat-mdone]"); await W();
    await P.click("[data-chat-save]"); await W(1500);
    got = evs(); const sf = got.find((e) => e.sg && e.sg.type === "shift" && e.sg.staff[0] === "八壁");
    assert.ok(sf && sf.sg.wstart === "06:00" && /早番/.test(sf.sg.reason), "時間変更 " + JSON.stringify(sf && sf.sg));
    // 時間変更：中抜け・理由も
    await P.click("[data-chat-again]"); await W();
    await node("職員"); await node("ここにはない"); await node("時間変更"); await nm("日", "日野"); await day("2026-12-17"); await pk("日勤");
    await P.click('[data-chat-date="2026-12-17"]'); await W();
    await P.click('[data-chat-mt="away"]'); await W(); await P.click('[data-chat-mt="reason"]'); await W();
    assert.strictEqual(await P.locator("[data-chat-mt].on").count(), 2, "押したものに印");
    await P.click("[data-chat-mdone]"); await W();
    await pk("time"); await tm("12:00"); await tm("14:00");
    await P.click('[data-chat-fill="残業"]'); await W();
    await P.click("[data-chat-save]"); await W(1500);
    const sf2 = evs().find((e) => e.sg && e.sg.type === "shift" && e.sg.staff[0] === "日野");
    assert.ok(sf2 && sf2.sg.afrom === "12:00" && sf2.sg.ato === "14:00" && sf2.sg.reason === "日勤・残業", "時間変更の中抜け・理由 " + JSON.stringify(sf2 && sf2.sg));
    // 休日出勤：宿直・部署
    await P.click("[data-chat-again]"); await W();
    await node("職員"); await node("ここにはない"); await node("休日出勤"); await nm("白", "白戸"); await day("2026-12-17");
    await pk("y");
    assert.strictEqual(await P.inputValue("[data-chat-tin]"), "17:00", "宿直は17:00から");
    await tm("17:00");
    assert.match(await P.locator("[data-chat-bot]").last().textContent(), /次の日/, "退勤は次の日の朝");
    await tm("09:00");
    assert.deepStrictEqual(await P.$$eval("[data-chat-mt]", (b) => b.map((x) => x.dataset.chatMt)), ["dept", "lib"], "宿直は中抜けを聞かない");
    await P.click('[data-chat-mt="dept"]'); await W(); await P.click("[data-chat-mdone]"); await W();
    const dpt = await P.$$eval("[data-chat-pick]", (b) => b.map((x) => x.dataset.chatPick).filter(Boolean));
    await pk(dpt[0]);
    await P.click("[data-chat-save]"); await W(1500);
    const hw = evs().find((e) => e.sg && e.sg.type === "hwork" && e.sg.staff[0] === "白戸");
    assert.ok(hw && hw.sg.shuku && hw.endDate === "2026-12-18" && hw.start === "17:00" && hw.end === "09:00" && hw.sg.dept === dpt[0], "休日出勤（宿直・部署） " + JSON.stringify(hw && { d: hw.endDate, s: hw.start, e: hw.end, sg: hw.sg }));
    // 利用日外利用：迎えはいつもの時刻・送りは家族迎え
    await P.click("[data-chat-again]"); await W();
    await node("利用者"); await node("生活介護"); await node("利用日外利用"); await nm("中", "中村"); await day("2026-12-17");
    await P.click('[data-chat-date="2026-12-17"]'); await W();
    await pk("same"); await pk("r:家族迎え"); await skip();
    await P.click("[data-chat-save]"); await W(1500);
    const ex = evs().find((e) => e.sg && e.sg.type === "user_extra" && e.sg.users[0] === "中村");
    assert.ok(ex && ex.sg.noSend === "家族迎え" && !ex.sg.meet && !ex.sg.noMeet, "利用日外利用の送り " + JSON.stringify(ex && ex.sg));
    // ヘルプキャンセル：いつものヘルプをいくつか選ぶ（月曜）
    await P.click("[data-chat-again]"); await W();
    await node("利用者"); await node("ヘルプ"); await node("定期ヘルプキャンセル"); await nm("黒", "黒田"); await day("2026-12-21");
    await pk("m");
    const mts = await P.$$eval("[data-chat-mt]", (b) => b.map((x) => x.dataset.chatMt));
    assert.ok(mts.length >= 2, "いつものヘルプが並ぶ " + JSON.stringify(mts));
    await P.click("[data-chat-mdone]"); await W();
    assert.match(await P.textContent("[data-chat-warn]"), /押して選んで/, "1つも押さないと進まない");
    await P.click(`[data-chat-mt="${mts[0]}"]`); await W(); await P.click(`[data-chat-mt="${mts[mts.length - 1]}"]`); await W();
    await P.click("[data-chat-mdone]"); await W();
    await P.click("[data-chat-save]"); await W(1500);
    const hcs = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-12-21", to: "2026-12-21" }]).data.reduce((a, d) => Object.assign(a, d.events || {}), {})).find((e) => !e.deleted && e.label === "hcancel" && e.sg.users[0] === "黒田");
    assert.ok(hcs && JSON.stringify(hcs.sg.ats) === JSON.stringify([mts[0], mts[mts.length - 1]]), "ヘルプキャンセルを2つ " + JSON.stringify(hcs && hcs.sg));
    // 移動支援はヘルプの一種：題名「ヘルプ（移動支援）中村」・日の一覧はヘルプの枠（2026-12-16 依頼者）
    await P.click("[data-chat-again]"); await W();
    await node("利用者"); await node("ヘルプ"); await node("移動支援"); await nm("中", "中村"); await day("2026-12-17"); await tm("13:00"); await tm("15:00"); await skip(); await skip();
    assert.strictEqual((await P.textContent("[data-chat-title]")).trim(), "ヘルプ（移動支援）中村", "移動支援の題名");
    await P.click("[data-chat-save]"); await W(1500);
    assert.ok(evs().some((e) => e.label === "idou" && e.title === "ヘルプ（移動支援）中村"), "移動支援が入る");
    await P.click("[data-chat-close]"); await W(300);
    await P.click('.cell[data-day="2026-12-17"]'); await W(500);
    const hb = await P.evaluate(() => [...document.querySelectorAll('[data-box="help"]')].filter((b) => b.offsetParent).map((b) => [...b.querySelectorAll("[data-ev]")].map((r) => r.textContent)));
    assert.ok(hb.length === 1 && hb[0].some((t) => /ヘルプ（移動支援）中村/.test(t)) && hb[0].some((t) => /黒田/.test(t)), "移動支援はヘルプと同じ枠 " + JSON.stringify(hb));
    assert.strictEqual(await P.locator('[data-box="move"]').count(), 0, "移動支援だけの枠は無い");
    if (await P.locator("[data-day-close]").count()) { await P.click("[data-day-close]"); await W(300); }
    await P.click("#addBtn"); await W(400);
    // 途中で「いつもの入力画面にする」：入れた内容のまま入力画面で開き、次から＋はいつもの入力画面
    assert.ok(await P.locator("[data-chat-tree]").isVisible(), "＋で会話の画面が開く");
    await node("職員"); await node("休み"); await nm("八", "八壁");
    await P.click("[data-chat-classic]"); await W(400);
    assert.strictEqual(await P.locator("#chatOv").count(), 0, "会話の画面は閉じる");
    assert.strictEqual(await P.evaluate(() => document.querySelector('input[name="f-label"]:checked').value), "leave", "入力画面で職員休み");
    assert.deepStrictEqual(await P.$$eval('.sgbox [data-sgrm="staff"]', (o) => o.map((x) => x.dataset.name)), ["八壁"], "選んだ職員のまま");
    await P.click(".sheet-foot [data-close]"); await W(300);
    await P.evaluate(() => { try { localStorage.removeItem("tc:draft"); } catch {} });
    await P.click("#addBtn"); await W(400);
    assert.ok(await P.locator("#evForm").isVisible() && !(await P.locator("#chatOv").count()), "＋はいつもの入力画面に戻る");
    await P.click(".sheet-foot [data-close]"); await W(300);
    console.log("会話で予定を入れる OK"); }
  { // ヘルプキャンセル（いつものヘルプをその日だけなし。2026-11-07 依頼者）
    const D25 = "2026-11-27";
    await add("hcancel"); await A.pg.fill("#f-date", D25); await A.pg.fill("#f-enddate", D25);
    assert.strictEqual(await A.pg.evaluate(() => document.querySelector('input[name="f-grp"]:checked').value), "user", "利用者の中");
    await pick("users", "中村"); await A.pg.check('input[name="w-hc"][value="pick"]'); await A.pg.waitForTimeout(300);
    await save(600); assert.match(await A.pg.locator("#f-err").textContent(), /なしにするヘルプを選んで/, "選ぶなら時刻が要る");
    await A.pg.fill("#w-hct", "16:00"); await save(2000);
    const ev = Object.values(api(t, "docs.query", [{ col: "days", from: D25, to: D25 }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "hcancel");
    assert.ok(ev && ev.title === "中村 16:00のヘルプキャンセル" && ev.sg.type === "help_cancel" && ev.sg.at === "16:00" && ev.allDay, "ヘルプキャンセルの予定 " + JSON.stringify(ev && { t: ev.title, sg: ev.sg }));
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    console.log("ヘルプキャンセル:", ev.title); }
  { // いつものヘルプが見えて、いくつか選んでまとめてなしにできる（2026-11-27 依頼者「1日に2回ヘルプがデフォルトで入っている人のヘルプキャンセルをまとめて」「デフォルトのヘルプが目視できるか選択できるように」）
    const D30 = "2026-11-30";   // 月曜（週間パターンが入っている曜日）
    await add("hcancel"); await A.pg.fill("#f-date", D30); await A.pg.fill("#f-enddate", D30); await A.pg.waitForTimeout(200);
    await pick("users", "黒田"); await A.pg.waitForTimeout(300);
    const defs = await A.pg.$$eval("[data-hc-def] .hc-def li", (l) => l.map((x) => x.textContent));
    assert.ok(defs.length >= 2 && defs.every((x) => /黒田/.test(x)) && /月曜日/.test(await A.pg.textContent("[data-hc-def]")), "いつものヘルプ（月曜日）が見える " + JSON.stringify(defs));
    assert.ok(new RegExp(`いつもは${defs.length}回`).test(await A.pg.textContent("#sgArea")), "全部の回数");
    await A.pg.check('input[name="w-hc"][value="pick"]'); await A.pg.waitForTimeout(300);
    const picks = await A.pg.$$eval("[data-hc-pick]", (l) => l.map((x) => x.getAttribute("data-hc-pick")));
    assert.strictEqual(picks.length, defs.length, "いつものヘルプを選べる");
    await A.pg.check(`[data-hc-pick="${picks[0]}"] input`); await A.pg.check(`[data-hc-pick="${picks[picks.length - 1]}"] input`); await save(2000);
    const ev2 = Object.values(api(t, "docs.query", [{ col: "days", from: D30, to: D30 }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "hcancel" && !e.deleted);
    const hm = (x) => x.replace(/^0/, "");
    assert.ok(ev2 && JSON.stringify(ev2.sg.ats) === JSON.stringify([picks[0], picks[picks.length - 1]]) && ev2.title === `黒田 ${hm(picks[0])}・${hm(picks[picks.length - 1])}のヘルプキャンセル`, "2つまとめて " + JSON.stringify(ev2 && { t: ev2.title, sg: ev2.sg }));
    await A.pg.locator(".ev-row, .ds-row", { hasText: ev2.title }).first().evaluate((x) => x.click()).catch(() => {}); await A.pg.waitForTimeout(500);
    if (await A.pg.locator("[data-hc-pick]").count()) { const ck = await A.pg.$$eval('[data-hc-pick] input:checked', (l) => l.map((x) => x.value)); assert.deepStrictEqual(ck, [picks[0], picks[picks.length - 1]], "開き直しても選んだまま"); await A.pg.click("[data-close]"); await A.pg.waitForTimeout(300); }
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    console.log("ヘルプキャンセル（いつものヘルプから選ぶ）:", ev2.title); }
  { // いきいき（泊まり。2026-11-27 依頼者「12/1 17時〜12/4 9:00 なら 12/1・2・3 はいきいきと出て 12/4 は出ない。〇日の何時から〇日の何時までの表記はのこす」）
    for (const d0 of ["2026-11-25", "2026-11-27"]) { const cur = api(t, "kv.get", ["v2:sheet:" + d0]).data; if (!cur || !cur.value) api(t, "kv.cas", [{ key: "v2:sheet:" + d0, rev: 0, value: engFor("v2").emptySheet() }]); }
    await add("ikiiki"); await A.pg.waitForTimeout(200);
    await A.pg.fill("#f-date", "2026-11-24"); await A.pg.fill("#f-enddate", "2026-11-27"); await A.pg.fill("#f-start", "17:00"); await A.pg.fill("#f-end", "09:00");
    assert.match(await A.pg.textContent('label[for="f-enddate"]'), /帰る日/, "帰る日の欄");
    await pick("users", "中村"); await save(2000);
    const ik = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-24", to: "2026-11-27" }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "ikiiki" && !e.deleted);
    assert.ok(ik && ik.title === "中村 いきいき（11/24 17:00〜11/27 9:00）" && ik.date === "2026-11-24" && ik.endDate === "2026-11-26" && ik.allDay && ik.stay && ik.stay.to === "2026-11-27" && ik.stay.toT === "09:00" && !ik.sg, "泊まる日だけ・本当の日時は残す " + JSON.stringify(ik));
    const shown = async (k) => { await A.pg.click(`.cell[data-day="${k}"]`); await A.pg.waitForTimeout(300); const n = await A.pg.locator("#panel .ev-row, #dayOv .ds-row", { hasText: "いきいき" }).count(); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(200); } return n; };
    assert.ok((await shown("2026-11-24")) > 0 && (await shown("2026-11-26")) > 0, "泊まる日（11/24〜26）は出る");
    assert.strictEqual(await shown("2026-11-27"), 0, "帰る日（11/27）は出ない");
    { // 送迎表：泊まる日は保留の欄の 18:00 にコマ・帰る日の朝はコマなし（2026-11-27 依頼者）
      const kb = (api(t, "kv.get", ["v2:sheet:2026-11-25"]).data.value.blocks || []).find((b) => b.id === `cal_${ik.id}_hold`);
      assert.ok(kb && kb.time === "18:00" && kb.staffId === "__hold__" && kb.label === "中村 いきいき", "11/25 の送迎表に 18:00 のコマ（日付・時刻なし） " + JSON.stringify(kb));
      assert.ok(!(api(t, "kv.get", ["v2:sheet:2026-11-27"]).data.value.blocks || []).some((b) => b.id === `cal_${ik.id}_hold`), "帰る日（11/27）はコマなし"); }
    await A.pg.click('.cell[data-day="2026-11-25"]'); await A.pg.waitForTimeout(300);
    await A.pg.locator(".ev-row, .ds-row", { hasText: "いきいき" }).first().evaluate((x) => x.click()); await A.pg.waitForTimeout(500);
    assert.deepStrictEqual(await A.pg.evaluate(() => [document.getElementById("f-date").value, document.getElementById("f-start").value, document.getElementById("f-enddate").value, document.getElementById("f-end").value]), ["2026-11-24", "17:00", "2026-11-27", "09:00"], "開き直すと入る日時〜帰る日時");
    await A.pg.click("[data-close]"); await A.pg.waitForTimeout(300);
    if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    console.log("いきいき:", ik.title, ik.date, "〜", ik.endDate); }
  { // 休日出勤の宿直（2026-11-27 依頼者「休日出勤に宿直のチェックボタン。泊まる日の送迎表には表示するけど翌日には表示しない」）
    await add("hwork"); await A.pg.waitForTimeout(200);
    await A.pg.fill("#f-date", "2026-11-25"); await A.pg.fill("#f-enddate", "2026-11-25"); await A.pg.fill("#f-start", "17:00"); await A.pg.fill("#f-end", "21:00");
    await pick("staff", "日野"); await A.pg.check("[data-shuku]"); await A.pg.waitForTimeout(300);
    assert.deepStrictEqual(await A.pg.evaluate(() => [document.getElementById("f-enddate").value, document.getElementById("f-end").value]), ["2026-11-26", "09:00"], "宿直にすると終了日は翌日・退勤は翌朝");
    await save(2000);
    const sk = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-25", to: "2026-11-26" }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "hwork" && e.sg && e.sg.shuku && !e.deleted);
    assert.ok(sk && sk.title === "日野 休日出勤（宿直）" && sk.date === "2026-11-25" && sk.endDate === "2026-11-26", "宿直の予定 " + JSON.stringify(sk && { t: sk.title, d: sk.date, e: sk.endDate }));
    const mv = api(t, "kv.get", ["v2:master"]).data.value, hino = mv.staff.find((x) => x.name === "日野");
    for (const d0 of ["2026-11-26"]) { const cur = api(t, "kv.get", ["v2:sheet:" + d0]).data; if (!cur || !cur.value) api(t, "kv.cas", [{ key: "v2:sheet:" + d0, rev: 0, value: engFor("v2").emptySheet() }]); }
    await A.pg.evaluate(() => SGHost.pollOnce()); await A.pg.waitForTimeout(500);
    api(t, "kv.merge", [{ key: "v2:sheet:2026-11-26", base: api(t, "kv.get", ["v2:sheet:2026-11-26"]).data.value, mine: Object.assign({}, api(t, "kv.get", ["v2:sheet:2026-11-26"]).data.value, { notes: "x" }), baseKnown: true }]);   // 保存のたびに反映し直す
    const o25 = (api(t, "kv.get", ["v2:sheet:2026-11-25"]).data.value.staffOv || {})[hino.id] || {}, o26 = (api(t, "kv.get", ["v2:sheet:2026-11-26"]).data.value.staffOv || {})[hino.id] || {};
    assert.ok(o25.workToday && o25.start === "17:00", "泊まる日（11/25）の送迎表に出勤 " + JSON.stringify(o25));
    assert.ok(!o26.workToday, "翌日（11/26）の送迎表には出さない " + JSON.stringify(o26));
    { // カレンダーの次の日（2026-11-27 依頼者「6:00までの場合は次の日に表示しない。6:00以降が終了なら次の日も表示、表記は宿直開け残業」）
      const rows = async (k) => { await A.pg.click(`.cell[data-day="${k}"]`); await A.pg.waitForTimeout(300); const r = await A.pg.locator("#panel .ev-row, #dayOv .ds-row").allInnerTexts(); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(200); } return r; };
      const r26 = await rows("2026-11-26");
      assert.ok(r26.some((x) => /日野 宿直開け残業/.test(x) && /〜09:00/.test(x)) && !r26.some((x) => /日野 休日出勤（宿直）/.test(x)), "9:00まで → 次の日は「宿直開け残業」 " + JSON.stringify(r26));
      api(t, "cal.apply", [{ kind: "upsert", opId: "op_shk00002", id: "ev_shk00002", baseRev: null, ev: { title: "白戸 休日出勤（宿直）", date: "2026-11-27", endDate: "2026-11-28", allDay: false, start: "22:00", end: "06:00", label: "hwork", place: "", memo: "", members: [], sg: { type: "hwork", staff: ["白戸"], shuku: true } } }]);
      await A.pg.evaluate(() => SGHost.refreshCalendar()); await A.pg.waitForTimeout(800);
      assert.ok((await rows("2026-11-27")).some((x) => /白戸 休日出勤（宿直）/.test(x)), "宿直の日は出る");
      const r28 = await rows("2026-11-28");
      assert.ok(!r28.some((x) => /白戸 (休日出勤|宿直開け残業)/.test(x)), "6:00まで → 次の日には出さない " + JSON.stringify(r28));
      // 宿直明けの日の夜にまた宿直（2026-11-27 依頼者「2重で登録できるように」）：「同じ予定がもう入っています」で止めない
      await add("hwork"); await A.pg.waitForTimeout(200);
      await A.pg.fill("#f-date", "2026-11-26"); await A.pg.fill("#f-enddate", "2026-11-26"); await A.pg.fill("#f-start", "17:00"); await A.pg.fill("#f-end", "21:00");
      await pick("staff", "日野"); await A.pg.check("[data-shuku]"); await A.pg.waitForTimeout(300); await save(2000);
      assert.strictEqual(await A.pg.locator("#evForm").count(), 0, "1回の保存で入る（同じ予定の確認は出ない）");
      const two = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-25", to: "2026-11-27" }]).data.reduce((a, d) => Object.assign(a, d.events), {})).filter((e) => e.label === "hwork" && e.sg && e.sg.shuku && e.sg.staff[0] === "日野" && !e.deleted);
      assert.deepStrictEqual(two.map((e) => e.date).sort(), ["2026-11-25", "2026-11-26"], "宿直が2つ（25日・26日）");
      const r26b = await rows("2026-11-26");
      assert.ok(r26b.some((x) => /日野 宿直開け残業/.test(x)) && r26b.some((x) => /日野 休日出勤（宿直）/.test(x)), "26日は宿直開け残業と宿直の両方 " + JSON.stringify(r26b));
      await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); } }
    console.log("宿直:", sk.title); }
  { // リベルタ利用（なし/あり・〇日の夜から〜〇日の朝。2026-11-07 依頼者）。名前の候補はリベルタの利用者だけ
    await add("liberta"); await A.pg.fill("#f-sgq-users", ""); await A.pg.focus("#f-sgq-users"); await A.pg.waitForTimeout(200);
    { const cands = await A.pg.$$eval('[data-sgpick="users"]', (o) => o.map((x) => x.dataset.name)), nl = api(t, "names.list", []).data.users;
      const lib = nl.filter((u) => u.lib).map((u) => u.name);
      assert.ok(cands.length > 0 && cands.every((n) => lib.includes(n)) && cands.length === lib.length, "候補はリベルタの利用者だけ " + cands.length + "/" + lib.length);
      const non = nl.find((u) => !u.lib).name; await A.pg.fill("#f-sgq-users", non); await A.pg.waitForTimeout(200);
      assert.strictEqual(await A.pg.locator(`[data-sgpick="users"][data-name="${non}"]`).count(), 0, "リベルタでない人は出ない"); }
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    await add("liberta"); await A.pg.fill("#f-date", "2026-11-12"); await A.pg.fill("#f-enddate", "2026-11-12"); await pick("users", "中村");
    await A.pg.check('input[name="w-lf"][value="pm"]'); await A.pg.check('input[name="w-lto"][value="am"]'); await A.pg.waitForTimeout(200);
    await save(600); assert.match(await A.pg.locator("#f-err").textContent(), /同じ日のときは/, "同じ日の夜から朝はエラー");
    await A.pg.fill("#f-enddate", "2026-11-14"); await save(2000);
    let evs = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-12", to: "2026-11-12" }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    const lv = evs.find((e) => e.label === "liberta");
    assert.ok(lv && lv.title === "中村 リベルタなし（12日夜〜14日朝）" && lv.sg.lib === "off" && lv.sg.lfrom === "pm" && lv.sg.lto === "am" && lv.endDate === "2026-11-14", "リベルタの予定 " + JSON.stringify(lv && { t: lv.title, sg: lv.sg }));
    await add("liberta"); await A.pg.fill("#f-date", "2026-11-16"); await A.pg.fill("#f-enddate", "2026-11-16"); await pick("users", "中村"); await save(2000);
    evs = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-16", to: "2026-11-16" }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
    assert.ok(evs.some((e) => e.title === "中村 リベルタ朝なし・夜なし"), "同じ日の朝・夜 " + evs.map((e) => e.title).join(","));
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); }
    { // 2026-11-30 依頼者「4日夕〜6日朝まで無しと、6日夕からありが併用できない」：14日朝まで「なし」のあと、14日夜から「あり」は1回の保存で入る
      await add("liberta"); await A.pg.fill("#f-date", "2026-11-14"); await A.pg.fill("#f-enddate", "2026-11-15"); await pick("users", "中村");
      await A.pg.check('input[name="w-lib"][value="on"]'); await A.pg.check('input[name="w-lf"][value="pm"]'); await A.pg.check('input[name="w-lto"][value="am"]'); await A.pg.waitForTimeout(200);
      await save(2000);
      evs = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-11-14", to: "2026-11-14" }]).data.reduce((a, d) => Object.assign(a, d.events), {}));
      const l2 = evs.filter((e) => e.label === "liberta" && !e.deleted && (e.sg.users || []).includes("中村"));
      assert.ok(l2.length === 2 && l2.some((e) => e.sg.lib === "on" && e.date === "2026-11-14") && l2.some((e) => e.sg.lib === "off"), "なし・ありの2つが入る " + JSON.stringify(l2.map((e) => e.title)));
      // 同じ朝・夜に重なるときは今までどおり聞く
      await add("liberta"); await A.pg.fill("#f-date", "2026-11-13"); await A.pg.fill("#f-enddate", "2026-11-13"); await pick("users", "中村");
      await A.pg.check('input[name="w-lib"][value="on"]'); await A.pg.waitForTimeout(200); await save(600);
      assert.match(await A.pg.locator("#f-err").textContent(), /同じ予定がもう入っています/, "重なるときは聞く");
      await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
      if (await A.pg.locator("[data-draft-drop]").count()) { await A.pg.click("[data-draft-drop]"); await A.pg.waitForTimeout(300); }
      await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); if (await A.pg.locator("[data-day-close]").count()) { await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300); } }   // 開いている日をもとに戻す（あとの試験はこの日に入れる）
    console.log("リベルタ利用:", lv.title); }
  // 送迎：迎えは「受診後送り」、送りは時間変更
  // 2026-12-03 依頼者「送迎変更を迎え変更と送り変更に。迎え変更の入力を終えるとき、送りも変更しますか？ はい・いいえ。はいなら送りの画面に、利用者はそのまま」
  await add("ride"); assert.strictEqual(await A.pg.locator("#f-title").count(), 0, "その他予定以外はタイトルの欄なし"); await pick("users", "森");
  const meetOpts = await A.pg.$$eval('input[name="w-meet"]', (o) => o.map((x) => x.parentElement.innerText));
  assert.deepStrictEqual(meetOpts, ["いつもどおり", "時間・場所変更", "家族送り", "受診後送り", "その他"]);
  assert.strictEqual(await A.pg.locator('input[name="w-send"]').count(), 0, "迎え変更には送りの欄なし");
  await A.pg.check('input[name="w-meet"][value="r:受診後送り"]'); await A.pg.waitForTimeout(200);
  const rideDate = await A.pg.inputValue("#f-date");
  await save();
  assert.ok(await A.pg.locator("[data-ask-send-box]").isVisible(), "迎え変更を保存すると「送りも変更しますか？」");
  assert.match(await A.pg.locator("[data-ask-send-box]").innerText(), /送りも変更しますか？/);
  await A.pg.locator("[data-ask-send-box]").screenshot({ path: "g_ask_send.png" });
  await A.pg.click('[data-ask-send="yes"]'); await A.pg.waitForTimeout(400);
  assert.strictEqual(await A.pg.evaluate(() => document.querySelector('input[name="f-label"]:checked').value), "rsend", "はい → 送り変更の画面");
  assert.deepStrictEqual(await A.pg.$$eval('.sgbox [data-sgrm="users"]', (o) => o.map((x) => x.dataset.name)), ["森"], "利用者はそのまま");
  assert.strictEqual(await A.pg.inputValue("#f-date"), rideDate, "日付もそのまま");
  assert.strictEqual(await A.pg.locator('input[name="w-meet"]').count(), 0, "送り変更には迎えの欄なし");
  const sendOpts = await A.pg.$$eval('input[name="w-send"]', (o) => o.map((x) => x.parentElement.innerText));
  assert.deepStrictEqual(sendOpts, ["いつもどおり", "時間・場所変更", "家族迎え", "その他"]);
  await A.pg.evaluate(() => { document.querySelector("#sheetRoot .sheet").scrollTop = 400; });
  const before = await A.pg.evaluate(() => document.querySelector("#sheetRoot .sheet").scrollTop);
  await A.pg.check('input[name="w-send"][value="time"]'); await A.pg.waitForTimeout(200);
  const after = await A.pg.evaluate(() => document.querySelector("#sheetRoot .sheet").scrollTop);
  assert.ok(before > 100 && Math.abs(after - before) < 5, `「時間変更」を押しても画面の位置はそのまま（${before}→${after}）`);
  await A.pg.fill("#w-sendt", "15:30");
  assert.strictEqual(await A.pg.locator("#w-mplace").count(), 0, "受診後送りのときは迎え先の欄を出さない");
  await A.pg.fill("#w-splace", "病院");
  await A.pg.locator(".sheet").screenshot({ path: "g_ride.png" }); await save();
  assert.strictEqual(await A.pg.locator("#askOv").count(), 0, "送り変更のあとは聞かない");
  // ヘルプ：担当・開始時刻・行き先（終了の時刻は出ない）
  await add("help"); assert.strictEqual(await A.pg.locator("#f-sgq-staff").count(), 1, "ヘルプに担当職員の欄がある（空けておけば保留。2026-11-30 依頼者）");
  await A.pg.fill("#f-sgq-users", "なか"); await A.pg.waitForTimeout(450);
  { const r = await A.pg.evaluate(() => { const h = document.querySelector("#sheetRoot .sheet-head").getBoundingClientRect(), i = document.getElementById("f-sgq-users").getBoundingClientRect(), l = document.getElementById("sghits-users").getBoundingClientRect(); return { gap: i.top - h.bottom, hits: l.bottom, vh: innerHeight }; });
    assert.ok(r.gap >= 0 && r.gap < 90 && r.hits <= r.vh, "スマホ：名前を打つと、その欄が上に来て候補が見える " + JSON.stringify(r)); console.log("スマホの名前入力:", JSON.stringify(r)); }
  const firstHit = await A.pg.locator('#sghits-users [data-sgpick]').first().getAttribute("data-name"); assert.strictEqual(firstHit, "中村", "「なか」で中村が先頭に");
  await A.pg.fill("#f-sgq-users", "ナカ"); await A.pg.waitForTimeout(150);
  assert.strictEqual(await A.pg.locator('#sghits-users [data-sgpick]').first().getAttribute("data-name"), "中村", "カタカナでも");
  await A.pg.click('[data-sgpick="users"][data-name="中村"]');
  console.log("予測:「なか」→", firstHit); await A.pg.fill("#w-dest", "○○病院"); await A.pg.fill("#f-start", "14:00"); await A.pg.check('input[name="w-hdur"][value="30"]'); await A.pg.waitForTimeout(200);   // ヘルプの時間：30分
  assert.ok(await A.pg.locator("#w-end").isHidden(), "ヘルプは開始時刻だけ");
  await A.pg.locator(".sheet").screenshot({ path: "g_help.png" }); await save();
  { // ヘルプ・モニタリングなどに担当職員（2026-11-30 依頼者「ヘルプやモニタリング、支援会議とかに担当職員選択も入れといて」）
    await add("help"); await pick("users", "中村"); await A.pg.fill("#f-start", "15:00"); await pick("staff", "八壁"); await A.pg.waitForTimeout(300);
    assert.match(await A.pg.locator("#sgArea").innerText(), /担当職員の欄へ/, "担当を選ぶと案内が変わる");
    await save(2000);
    const hv = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-01-01", to: "2027-12-31" }]).data.reduce((a, d) => Object.assign(a, d.events), {})).find((e) => e.label === "help" && e.start === "15:00" && (e.sg.staff || []).includes("八壁"));
    assert.ok(hv && hv.sg.users.includes("中村"), "ヘルプに担当職員が入る " + JSON.stringify(hv && hv.sg));
  }
  { // 2時間より長いヘルプ（2026-11-19 依頼者「2時間までしか入れられない。制限とって」）：3時間・4時間と「終わりの時刻で」
    await add("help"); await A.pg.click('[data-sgpick="users"][data-name="中村"]').catch(async () => { await A.pg.fill("#f-sgq-users", "中村"); await A.pg.waitForTimeout(300); await A.pg.click('[data-sgpick="users"][data-name="中村"]'); });
    await A.pg.fill("#f-start", "09:00");
    assert.ok(await A.pg.locator('input[name="w-hdur"][value="240"]').count(), "4時間を選べる");
    assert.strictEqual(await A.pg.locator("[data-help-end]").count(), 0, "終わりの時刻の欄はまだ出ない");
    await A.pg.check('input[name="w-hdur"][value="end"]'); await A.pg.waitForTimeout(300);
    await A.pg.click("[data-hsave]"); await A.pg.waitForTimeout(400);
    assert.ok(await A.pg.locator("text=ヘルプの終わりの時刻を入れてください").count(), "終わりの時刻が空なら保存しない");
    await A.pg.fill("[data-help-end]", "12:30"); await save();
    const ev = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-01-01", to: "2027-12-31" }]).data).flatMap((d) => Object.values(d.events || {})).find((e) => e.label === "help" && e.start === "09:00" && !e.deleted);   // 入る日は開いている日（テストの流れで変わる）
    assert.ok(ev && ev.end === "12:30", "9:00〜12:30のヘルプ " + JSON.stringify(ev && [ev.start, ev.end]));
    global.__longHelp = ev.id; console.log("長いヘルプ：カレンダーに 9:00〜12:30"); }
  { // 時間未定（2026-12-15 依頼者「時間未定ボタンを時間選ぶとこの下に」）：チェックで時刻・ヘルプの時間の欄が消え、時刻なし＋tbd で保存。外すと戻る
    await add("help"); await A.pg.click('[data-sgpick="users"][data-name="中村"]').catch(async () => { await A.pg.fill("#f-sgq-users", "中村"); await A.pg.waitForTimeout(300); await A.pg.click('[data-sgpick="users"][data-name="中村"]'); });
    assert.ok(await A.pg.locator("[data-tbd]").isVisible(), "時間未定のチェックが出る");
    const below = await A.pg.evaluate(() => document.querySelector("#w-start").getBoundingClientRect().bottom <= document.querySelector("[data-tbd]").getBoundingClientRect().top + 2);
    assert.ok(below, "時刻の欄の下にある");
    await A.pg.check("[data-tbd]"); await A.pg.waitForTimeout(300);
    assert.ok(!(await A.pg.locator("#w-start").isVisible()), "時刻の欄が消える");
    assert.strictEqual(await A.pg.locator('input[name="w-hdur"]').count(), 0, "ヘルプの時間も消える");
    await A.pg.locator(".sheet").screenshot({ path: "g_tbd.png" });
    await A.pg.uncheck("[data-tbd]"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#w-start").isVisible(), "外すと時刻の欄が戻る");
    await A.pg.check("[data-tbd]"); await A.pg.waitForTimeout(300); await A.pg.fill("#f-memo", "未定テスト"); await save();
    const ev = Object.values(api(t, "docs.query", [{ col: "days", from: "2026-01-01", to: "2027-12-31" }]).data).flatMap((d) => Object.values(d.events || {})).find((e) => e.label === "help" && e.memo === "未定テスト" && !e.deleted);
    assert.ok(ev && ev.tbd === true && ev.allDay && !ev.start, "時間未定で保存 " + JSON.stringify(ev && [ev.tbd, ev.allDay, ev.start]));
    assert.ok(await A.pg.locator("text=時間未定").count(), "一覧に「時間未定」");
    // その他予定でも（終日のチェックは隠れる）
    await add("other"); assert.ok(await A.pg.locator("[data-tbd]").isVisible(), "その他予定にも");
    await A.pg.check("[data-tbd]"); await A.pg.waitForTimeout(300);
    assert.ok(!(await A.pg.locator("#f-allday").isVisible()), "終日のチェックは隠れる");
    await A.pg.click("[data-close]"); await A.pg.waitForTimeout(300);
    if (await A.pg.locator("[data-draft-drop]").count()) { await A.pg.click("[data-draft-drop]"); await A.pg.waitForTimeout(300); }
    // 職員休み・休日出勤には出ない
    await add("hwork"); assert.strictEqual(await A.pg.locator("[data-tbd]").count(), 0, "休日出勤には出ない"); await A.pg.click("[data-close]"); await A.pg.waitForTimeout(300);
    console.log("時間未定 OK"); }
  // 利用者休み：欠席（理由つき）
  const absent = m.users.find((u) => !["森", "中村"].includes(u.name) && u.name.length >= 2).name;
  await add("user"); await pick("users", absent); await A.pg.click('[data-fill="w-reason"][data-v="体調不良"]'); await save();
  // 利用日外利用：その日だけ利用（送迎は未割当に出る）
  const exU = m.users.find((x) => !(x.days || []).includes(1) && !x.startDate && x.name !== absent);
  await add("extra"); await pick("users", exU.name); await A.pg.check('input[name="w-send"][value="time"]'); await A.pg.waitForTimeout(200); await A.pg.fill("#w-sendt", "15:00");
  await A.pg.locator(".sheet").screenshot({ path: "g_extra.png" }); await save();
  // 職員休みは理由の欄なし
  await add("leave"); assert.strictEqual(await A.pg.locator("#w-reason").count(), 0, "職員休みに理由の欄はない"); await A.pg.click("[data-close]"); await A.pg.waitForTimeout(300);
  // 勤務時間変更
  await add("shift"); await pick("staff", "八壁"); await A.pg.check('input[name="w-we"][value="time"]'); await A.pg.waitForTimeout(200);
  await A.pg.fill("#w-wet", "19:00"); await A.pg.click('[data-fill="w-reason"][data-v="残業"]');
  await A.pg.locator(".sheet").screenshot({ path: "g_shift.png" }); await save();
  // その他予定：時間・場所・担当
  await add("other"); assert.strictEqual(await A.pg.locator("#f-title").count(), 1, "その他予定はタイトルあり"); await A.pg.fill("#f-title", "会議"); await A.pg.fill("#f-start", "13:00"); await A.pg.fill("#f-end", "14:00"); await A.pg.fill("#f-place", "2階"); await pick("staff", "日野");
  await A.pg.locator(".sheet").screenshot({ path: "g_other.png" }); await save(2500);
  // モニタリング：利用者・時間・場所・対応者
  await add("monitor"); assert.match(await A.pg.locator("#sgArea").innerText(), /担当職員/, "モニタリングにも担当職員（2026-11-30）"); await pick("users", "森"); await pick("staff", "日野"); await A.pg.fill("#f-start", "13:30"); await A.pg.fill("#f-end", "14:30"); await A.pg.fill("#f-place", "自宅");
  await A.pg.locator(".sheet").screenshot({ path: "g_monitor.png" }); await save(2500);
  const s2 = api(t, "kv.get", ["sheet:" + date]).data.value; const S = (n) => m.staff.find((x) => x.name === n).id, U = (n) => m.users.find((x) => x.name === n).id;
  assert.strictEqual(s2.noRide[U("森")].meet, "受診後送り"); assert.strictEqual(s2.userTime[U("森")].send, "15:30");
  { const sr = s2.runs.find((r) => r.kind === "send" && r.userIds.includes(U("森"))); assert.ok(!sr || sr.places[U("森")] === "病院", "送り先（便に入っていれば）"); console.log("送り先:", sr ? sr.places[U("森")] : "（まだ便なし）"); }
  const hb = s2.blocks.find((x) => x.calId && x.kind === "help" && x.calId !== global.__longHelp); assert.ok(hb && hb.staffId === "__hold__" && hb.label === "中村" && hb.note === "○○病院" && hb.time === "14:00", JSON.stringify(hb));
  assert.strictEqual(hb.durMin, 30, "ヘルプの時間（30分）が送迎表に");
  { const lb = s2.blocks.find((x) => x.calId === global.__longHelp);   // 2時間より長いヘルプ（2026-11-19）
    assert.ok(lb && lb.durMin === 210 && /^0?9:00$/.test(lb.time), "3時間半のヘルプが送迎表に " + JSON.stringify(lb));
    const ev = Object.values(api(t, "docs.query", [{ col: "days", from: date, to: date }]).data).flatMap((d) => Object.values(d.events || {})).find((e) => e.id === global.__longHelp);
    { const r = api(t, "cal.apply", [{ kind: "delete", opId: "op_longhelp1", id: ev.id, date, baseRev: ev.rev }]); assert.ok(r && r.ok !== false && !r.error, "長いヘルプを消す " + JSON.stringify(r).slice(0, 200)); }
    assert.ok(!api(t, "kv.get", ["sheet:" + date]).data.value.blocks.some((x) => x.calId === global.__longHelp), "消すと送迎表からも消える");
    console.log("長いヘルプ（9:00〜12:30＝210分）が送迎表に OK"); }
  assert.strictEqual(s2.userAbsent[U(absent)], true, "欠席");
  assert.strictEqual(s2.userExtra[exU.id], true, "利用日外利用 → 今日だけ利用"); assert.strictEqual(s2.userTime[exU.id].send, "15:00");
  assert.strictEqual(s2.staffOv[S("八壁")].end, "19:00", "勤務時間変更");
  const evs = Object.values(api(t, "docs.query", [{ col: "days", from: date, to: date }]).data).flatMap((d) => Object.values(d.events || {}));
  const mt = evs.find((e) => e.title === "会議"); assert.ok(mt && mt.place === "2階" && mt.tanto[0] === "日野" && !mt.sg, "その他予定：場所・担当（送迎表には載せない）");
  assert.ok(s2.blocks.some((x) => x.calId && x.kind === "block" && x.staffId === S("日野") && x.label === "モニタリング（森）" && x.time === "13:30"), "モニタリング → 対応者の予定");
  const tl = await A.pg.locator(".ev-row .t").allInnerTexts();
  { // 並び：ラベルの順（2026-11-05〜 職員（休み→時間変更→休日出勤→その他）→利用者（ヘルプ→休み→送迎変更→…→その他）→その他予定）
    const order = ["leave", "late", "early", "shift", "hwork", "sother", "help", "hcancel", "user", "ride", "rsend", "extra", "monitor", "shien", "liberta", "ikiiki", "uother", "other"];
    const labs = await A.pg.$$eval("#panel .ev-row", (rows) => rows.map((r) => (r.getAttribute("style") || "").replace(/.*--l-([a-z]+).*/, "$1")));
    const idx = labs.map((l) => order.indexOf(l)); assert.deepStrictEqual(idx, [...idx].sort((x, y) => x - y), "ラベルの順に並ぶ: " + labs.join(","));
    console.log("並び:", labs.join(" → "));
  }
  for (const x of ["森 受診後送り", "森 送り15:30・送り先病院", "中村 ヘルプ（○○病院）", `${absent} 欠席（体調不良）`, "八壁 退勤19:00（残業）", "会議", "モニタリング（森）"]) assert.ok(tl.includes(x), x + " / " + tl.join(","));
  assert.ok((await A.pg.locator(".ev-row", { hasText: "会議" }).innerText()).includes("担当：日野"), "一覧に担当");
  console.log("管理者が入力 →", tl.join(" / "), "→ 送迎表: 迎え", s2.noRide[U("森")].meet, "・送り", s2.userTime[U("森")].send, "・ヘルプ(保留欄)", hb.time, "・欠席", absent, "・八壁の退勤", s2.staffOv[S("八壁")].end, "/ 画面エラー:", real(A.errs));
  { // スマホの月表示：スクロールしなくても1か月が見える（ブラウザの帯で画面が低いときも）。＋は右下の丸いボタン
    const fits = () => A.pg.evaluate(() => { scrollTo(0, 0); const g = document.getElementById("grid").getBoundingClientRect(); return { bottom: Math.round(g.bottom), vh: innerHeight }; });
    let f = await fits(); assert.ok(f.bottom <= f.vh, "1か月が画面に収まる " + JSON.stringify(f));
    await A.pg.setViewportSize({ width: 390, height: 640 }); await A.pg.waitForTimeout(600);
    f = await fits(); assert.ok(f.bottom <= f.vh, "画面が低くても収まる " + JSON.stringify(f)); await A.pg.screenshot({ path: "g_month_fit.png" });
    await A.pg.setViewportSize({ width: 390, height: 844 }); await A.pg.waitForTimeout(600);
    const fab = await A.pg.locator("#addBtn").boundingBox(); assert.ok(fab.x > 300 && fab.y > 700, "＋は右下 " + JSON.stringify(fab));
    console.log("スマホの月表示: 1画面に収まる"); }
  { // スマホの月表示：バーに題名。日付を押すとその日の一覧が下から出て、右上の＋で予定を入れる
    const chipTxt = await A.pg.locator(`.cell[data-day="${date}"] .ev-chip span`).first().innerText();
    assert.ok(chipTxt.length > 0 && await A.pg.locator(`.cell[data-day="${date}"] .ev-chip span`).first().isVisible(), "バーに題名が見える");
    await A.pg.locator(`.cell[data-day="${date}"]`).screenshot({ path: "g_cell.png" });
    await A.pg.click(`.cell[data-day="${date}"] .ev-chip >> nth=0`); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator(".daysheet").isVisible(), "日を押すとその日の一覧");
    const rows = await A.pg.locator(".daysheet .ds-row b").allInnerTexts(); assert.strictEqual(rows.length, await A.pg.locator("#panel .ev-row").count(), "その日の予定がぜんぶ並ぶ");
    // 背景は 職員／利用者／その他予定 で色分け（2026-11-10 依頼者。左の線はラベルの色のまま）
    { const gs = await A.pg.$$eval(".daysheet .ds-row", (l) => l.map((b) => ({ g: b.dataset.grp, bg: getComputedStyle(b).backgroundColor })));
      assert.ok(gs.length && gs.every((x) => ["staff", "user", "other"].includes(x.g)), "グループの印 " + JSON.stringify(gs));
      const by = {}; gs.forEach((x) => { by[x.g] = x.bg; });
      assert.ok(Object.values(by).every((c) => c && c !== "rgba(0, 0, 0, 0)"), "背景に色 " + JSON.stringify(by));
      if (Object.keys(by).length > 1) assert.strictEqual(new Set(Object.values(by)).size, Object.keys(by).length, "グループごとに違う色 " + JSON.stringify(by)); }
    await A.pg.screenshot({ path: "g_daysheet.png" });
    { const bgD = await A.pg.evaluate(() => getComputedStyle(document.querySelector(".daysheet")).backgroundColor), bgB = await A.pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.strictEqual(bgD, bgB, "日の一覧も月の背景と同じ色"); }
    await A.pg.click(".daysheet [data-add-day]"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#evForm").isVisible(), "＋で入力画面"); assert.strictEqual(await A.pg.inputValue("#f-date"), date, "その日の予定として");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator(".daysheet").isVisible(), "入力画面を閉じると一覧に戻る");
    await A.pg.click(".daysheet .ds-row >> nth=0"); await A.pg.waitForTimeout(300); assert.ok(await A.pg.locator("#evForm").isVisible(), "一覧の予定を押すと開く");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200); await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator(".daysheet").count(), 0, "×で閉じる");
    // 上の部分を下へ引くと閉じる。少しだけなら元に戻る。なぞっても裏の月の画面は動かない
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.evaluate(() => document.documentElement.classList.contains("dayopen")), "開いている間は裏を止める");
    const cdp = await A.pg.context().newCDPSession(A.pg); await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const swipe = async (sel, dys, hold) => { const g = await A.pg.locator(sel).boundingBox(); const x = g.x + g.width / 2, y = g.y + Math.min(g.height / 2, 20);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (const dy of dys) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + dy }] });
      if (hold) await A.pg.waitForTimeout(hold);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await A.pg.waitForTimeout(500); };
    const sy0 = await A.pg.evaluate(() => scrollY);
    await swipe(".ds-head h2", [-40, -120, -240]);
    assert.strictEqual(await A.pg.evaluate(() => scrollY), sy0, "上になぞっても裏の画面は動かない");
    await swipe(".ds-head h2", [20, 40], 400); assert.strictEqual(await A.pg.locator(".daysheet").count(), 1, "少しだけ引いたら戻る");
    await swipe(".ds-grip", [40, 100, 180, 260]);
    assert.strictEqual(await A.pg.locator(".daysheet").count(), 0, "下へ引くと閉じる");
    assert.ok(!(await A.pg.evaluate(() => document.documentElement.classList.contains("dayopen"))));
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false }); await cdp.detach();
    console.log("スマホの日の一覧:", rows.length, "件 / バー:", chipTxt); }
  { // 左右になぞると月が変わる。保存は月の読み直しを待たずに出る（遅れて届いた古い読み込みでも消えない）
    const cdp = await A.pg.context().newCDPSession(A.pg); await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const swipeX = async (dx, dy) => { await A.pg.waitForTimeout(400); /* 読み直しで表を描き直している間になぞらない */ const g = await A.pg.locator("#grid").boundingBox(); const x = g.x + g.width / 2, y = g.y + g.height / 2;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (const f of [0.3, 0.6, 1]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx * f, y: y + (dy || 0) * f }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await A.pg.waitForTimeout(400); };
    const lab = () => A.pg.locator("#monthLabel").innerText(), m0 = await lab();
    await swipeX(-160); const m1 = await lab(); assert.notStrictEqual(m1, m0, "左へなぞると次の月");
    await swipeX(160); assert.strictEqual(await lab(), m0, "右へなぞると前の月");
    await swipeX(40, 200); assert.strictEqual(await lab(), m0, "縦になぞっても月は変わらない");
    await swipeX(-160); assert.strictEqual(await lab(), m1);
    const day = await A.pg.locator("#grid .cell[data-day]:not(.out)").nth(14).getAttribute("data-day");
    await A.pg.evaluate(() => { window.__HOLDQ = 4000; window.__QN = 0; });
    A.pg.evaluate(() => window.SGHost.refreshCalendar());   // 保存の前に読み始めた分が、保存のあとに届く
    await A.pg.waitForTimeout(200);
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300); await pickLabel(A.pg, "other"); await A.pg.waitForTimeout(300);
    await A.pg.fill("#f-title", "速い保存の試し"); await A.pg.fill("#f-date", day); await A.pg.fill("#f-start", "10:00"); await A.pg.fill("#f-end", "11:00");
    const t0 = Date.now(); await A.pg.click("[data-hsave]");
    await A.pg.waitForFunction(() => document.getElementById("evForm") == null && !/送信中|未送信/.test(document.getElementById("syncText").textContent) && JSON.stringify(Object.keys(localStorage)).indexOf("tc:op:") < 0, null, { timeout: 3000 });
    const ms = Date.now() - t0;
    assert.ok(JSON.stringify(api(t, "docs.query", [{ col: "days", from: day, to: day }]).data).includes("速い保存の試し"), "サーバーに保存されている");
    assert.ok((await A.pg.locator("#grid").innerText()).includes("速い保存") || (await A.pg.locator(`#grid .cell[data-day="${day}"]`).textContent()).includes("速い保存"), "保存した予定が出ている");
    await A.pg.waitForTimeout(4500);
    assert.ok(await A.pg.evaluate(() => window.__QN) >= 1, "遅い読み込みが本当に届いた");
    assert.ok((await A.pg.locator(`#grid .cell[data-day="${day}"]`).textContent()).includes("速い保存"), "古い読み込みが後から届いても消えない");
    await A.pg.evaluate(() => { window.__HOLDQ = 0; });
    await swipeX(160); assert.strictEqual(await lab(), m0);
    await A.pg.click(`.cell[data-day="${date}"]`); await A.pg.waitForTimeout(300); await A.pg.click("[data-day-close]"); await A.pg.waitForTimeout(300);   // 選んでいる日を元に戻す
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false }); await cdp.detach();
    console.log("左右になぞって月:", m0, "→", m1, "/ 保存済みまで", ms, "ms（月の読み直しは4秒かかる設定）"); }
  { // 事業のタブ：全体／生活介護／放課後デイ。これまでの予定は生活介護
    assert.deepStrictEqual(await A.pg.$$eval("#bizTabs [data-biz]", (b) => b.map((x) => x.textContent)), ["全体", "生活介護", "放課後デイ", "マンション"]);
    const before = await A.pg.locator("#panel .ev-row").count();
    await A.pg.click('[data-biz="houkago"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.locator("#panel .ev-row").count(), 0, "放課後デイのタブでは生活介護の予定は出ない");
    const bgOf = async () => { await A.pg.waitForTimeout(300); return A.pg.evaluate(() => getComputedStyle(document.body).backgroundColor); };   // 色はなめらかに変わるので少し待つ
    assert.strictEqual(await bgOf(), "rgb(251, 236, 241)", "放課後デイは薄ピンク"); await A.pg.screenshot({ path: "g_bg_houkago.png" });
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#f-biz-houkago").isChecked(), "放課後デイのタブで作ると放課後デイ");
    // 放課後デイの予定：利用者の候補はりんく・ぷれいす版の利用者だけ。生活介護に変えると現体制版・新体制版の利用者
    await pickLabel(A.pg, "user"); await A.pg.waitForTimeout(300);
    await A.pg.fill("#f-sgq-users", ""); await A.pg.waitForTimeout(200);
    const kidHits = await A.pg.$$eval("#sghits-users [data-sgpick]", (b) => b.map((x) => x.dataset.name));
    assert.deepStrictEqual(kidHits, ["星野こども"], "放課後デイは放課後デイの利用者だけ: " + kidHits.join(","));
    await A.pg.check("#f-biz-seikatsu"); await A.pg.fill("#f-sgq-users", "なか"); await A.pg.waitForTimeout(200);
    const adHits = await A.pg.$$eval("#sghits-users [data-sgpick]", (b) => b.map((x) => x.dataset.name));
    assert.ok(adHits.includes("中村") && !adHits.includes("星野こども"), "生活介護は生活介護の利用者: " + adHits.join(","));
    await A.pg.check("#f-biz-houkago");
    await pickLabel(A.pg, "other"); await A.pg.waitForTimeout(300); if (await A.pg.isChecked("#f-allday")) { await A.pg.uncheck("#f-allday"); await A.pg.waitForTimeout(200); }
    await pickLabel(A.pg, "other"); await A.pg.waitForTimeout(300); await A.pg.fill("#f-title", "放デイ会議"); await A.pg.fill("#f-start", "15:00"); await A.pg.fill("#f-end", "16:00");
    await A.pg.locator(".sheet").screenshot({ path: "g_biz_editor.png" }); await save(2500);
    assert.deepStrictEqual(await A.pg.locator("#panel .ev-row .t").allInnerTexts(), ["放デイ会議"], "放課後デイのタブ");
    await A.pg.click('[data-biz="seikatsu"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await bgOf(), "rgb(232, 245, 236)", "生活介護は薄緑"); await A.pg.screenshot({ path: "g_bg_seikatsu.png" });
    assert.strictEqual(await A.pg.locator("#panel .ev-row").count(), before, "生活介護のタブ（これまでの予定）");
    await A.pg.click('[data-biz="all"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await bgOf(), "rgb(234, 242, 251)", "全体は薄い青");
    assert.strictEqual(await A.pg.locator("#panel .ev-row").count(), before + 1, "全体のタブ");
    assert.ok((await A.pg.locator(".ev-row", { hasText: "放デイ会議" }).innerHTML()).includes("tag-biz"), "全体では放デイの印");
    await A.pg.screenshot({ path: "g_biz_all.png" });
    const evs2 = Object.values(api(t, "docs.query", [{ col: "days", from: date, to: date }]).data).flatMap((d) => Object.values(d.events || {}));
    assert.strictEqual(evs2.find((e) => e.title === "放デイ会議").biz, "houkago"); assert.strictEqual(evs2.find((e) => e.title === "会議").biz || "seikatsu", "seikatsu");
    console.log("事業のタブ: 生活介護", before, "件 / 放課後デイ 1件 / 全体", before + 1, "件"); }
  { // 二重に入れない：同じ予定がもう入っていたら知らせる。もう一度「保存」でそのまま入れられる
    const n0 = await A.pg.locator("#panel .ev-row", { hasText: "会議" }).count();
    await add("other"); await A.pg.fill("#f-title", "会議"); await A.pg.fill("#f-start", "13:00"); await A.pg.fill("#f-end", "14:00");
    await A.pg.click("[data-hsave]"); await A.pg.waitForTimeout(300);
    const msg = await A.pg.locator("#f-err").innerText(); assert.ok(msg.includes("同じ予定がもう入っています"), msg);
    await A.pg.click("[data-hsave]"); await A.pg.waitForTimeout(1500);
    assert.ok(!(await A.pg.locator("#evForm").count()), "もう一度押すと入る");
    assert.strictEqual(await A.pg.locator("#panel .ev-row", { hasText: "会議" }).count(), n0 + 1);
    console.log("二重の確認:", msg); }
  { // 休日出勤・職員時間変更の「その日の部署」：最初からその職員のいつもの部署（嫁島など）。いつもと同じなら変更なしで保存
    const m0 = api(t, "kv.get", ["v2:master"]).data.value, hi = m0.staff.find((x) => x.name === "日野"), dn = (id) => (m0.departments.find((x) => x.id === id) || {}).name;
    const usual = dn((hi.deptByDay || {})["1"] || hi.deptId);   // 11/2は月曜
    await A.pg.click("#addBtn"); await A.pg.waitForTimeout(300); await pickLabel(A.pg, "shift"); await A.pg.waitForTimeout(300);
    assert.ok(!(await A.pg.locator("#w-dept").innerText()).includes("いつもの部署"), "「いつもの部署」とは出さない");
    await A.pg.fill("#f-sgq-staff", "日野"); await A.pg.click('[data-sgpick="staff"][data-name="日野"]'); await A.pg.waitForTimeout(300);
    assert.strictEqual(await A.pg.inputValue("#w-dept"), usual, "最初から日野のいつもの部署");
    assert.ok((await A.pg.locator("#w-dept option:checked").innerText()).includes("（いつも）"));
    await A.pg.locator(".sgbox").screenshot({ path: "g_dept_usual.png" });
    await A.pg.locator("[data-close]").first().click(); await A.pg.waitForTimeout(300);
    if (await A.pg.locator("#evForm").count()) { await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); }
    console.log("その日の部署: 日野 →", usual); }
  { // 1つの予定に1人：休み・送迎・ヘルプ・その他予定の担当は1人選ぶと検索の欄が消える（×で外すと戻る）。モニタリング・支援会議の対応者だけ何人でも
    await add("leave"); await pick("staff", "八壁");
    assert.strictEqual(await A.pg.locator("#f-sgq-staff").count(), 0, "1人選んだら検索の欄は出ない");
    assert.ok((await A.pg.locator(".sgbox").innerText()).includes("1つの予定に1人です"));
    await A.pg.locator(".sgbox").screenshot({ path: "g_oneonly.png" });
    await A.pg.click('[data-sgrm="staff"][data-name="八壁"]'); await A.pg.waitForTimeout(200);
    assert.strictEqual(await A.pg.locator("#f-sgq-staff").count(), 1, "×で外すと選び直せる");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200);
    await add("help"); await pick("users", "中村"); assert.strictEqual(await A.pg.locator("#f-sgq-users").count(), 0, "ヘルプも1人");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200);
    await add("other"); await pick("staff", "八壁");
    assert.strictEqual(await A.pg.locator("#f-sgq-staff").count(), 0, "その他予定の担当も1人（2026-10-31〜）");
    assert.strictEqual(await A.pg.locator('.sgbox [data-sgrm="staff"]').count(), 1);
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200);
    await add("monitor"); await pick("staff", "八壁"); await pick("staff", "日野");
    assert.strictEqual(await A.pg.locator('.sgbox [data-sgrm="staff"]').count(), 2, "モニタリングの対応者は何人でも");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(200);
    console.log("1つの予定に1人: 休み・ヘルプ・その他予定は1人 / モニタリングの対応者は複数"); }
  { // 事業の取り違え：放課後デイだけの職員の休みを生活介護に入れようとすると確認が出る。入れた予定には「⚠別の事業」の印
    await A.pg.click('[data-biz="seikatsu"]'); await A.pg.waitForTimeout(300);
    await add("leave"); await pick("staff", "放デイ太郎");
    await A.pg.click("[data-hsave]"); await A.pg.waitForTimeout(300);
    const msg = await A.pg.locator("#f-err").innerText(); assert.ok(msg.includes("「生活介護」の予定ですが、放デイ太郎さんは放課後デイの人です"), msg);
    await A.pg.click("[data-hsave]"); await A.pg.waitForTimeout(1500); assert.strictEqual(await A.pg.locator("#evForm").count(), 0, "もう一度押すと入る");
    const row = A.pg.locator("#panel .ev-row", { hasText: "放デイ太郎" }); assert.ok((await row.innerHTML()).includes("⚠別の事業"), "カレンダーに別の事業の印");
    await A.pg.click('[data-biz="all"]'); await A.pg.waitForTimeout(300);
    console.log("事業の取り違え:", msg.slice(0, 40)); }
  { // 放課後デイだけの職員がログインすると、最初は「放課後デイ」のタブ
    const r = rows().find((x) => x[1] === "放デイ太郎"); assert.ok(r, "職員IDに放デイ太郎");
    const H = await open("calendar.html", { width: 390, height: 844 }, boot, "calendar_hd.html");
    await H.pg.waitForTimeout(500); await H.pg.fill("#sghNo", String(r[0])); await H.pg.fill("#sghPin", String(r[3])); await H.pg.click("#sghGo"); await H.pg.waitForTimeout(800);
    await H.pg.fill("#sghOld", String(r[3])); await H.pg.fill("#sghNew", "4826"); await H.pg.fill("#sghNew2", "4826"); await H.pg.evaluate(() => document.getElementById("sghPinF").requestSubmit()); await H.pg.waitForTimeout(3000);
    assert.strictEqual(await H.pg.evaluate(() => document.documentElement.dataset.biz), "houkago", "放課後デイのタブから開く");
    await H.pg.click("#addBtn"); await H.pg.waitForTimeout(300); assert.ok(await H.pg.locator("#f-biz-houkago").isChecked(), "新しい予定も放課後デイ");
    assert.deepStrictEqual(real(H.errs), []); await H.pg.context().close(); console.log("放課後デイの職員: 最初は放課後デイのタブ"); }
  { // 予定の検索：上の🔍。ほかの月の予定も出る。押すと開いて、閉じると検索に戻る
    api(t, "cal.apply", [{ kind: "upsert", opId: "op_srch0001", id: "ev_srch0001", baseRev: null, ev: { title: "余村慎検診", date: "2026-12-23", endDate: "2026-12-23", allDay: true, start: "", end: "", label: "other", place: "", memo: "", members: [] } }]);
    await A.pg.click("#searchBtn"); await A.pg.waitForTimeout(300);
    assert.ok(await A.pg.locator("#sq").isVisible() && await A.pg.evaluate(() => document.activeElement && document.activeElement.id === "sq"), "検索の欄にすぐ打てる");
    await A.pg.fill("#sq", "余村"); await A.pg.waitForTimeout(1500);
    const dates = await A.pg.locator(".sr-date b").allInnerTexts(), titles = await A.pg.locator(".sr-row .sr-t").allInnerTexts();
    assert.ok(dates.includes("2026年12月23日(水)") && titles.some((x) => x.includes("余村慎検診")), "ほかの月も: " + dates.join(","));
    assert.ok((await A.pg.locator(".sr-row .sr-t b").first().innerText()) === "余村", "言葉を太字");
    await A.pg.screenshot({ path: "g_search.png" });
    await A.pg.click('.sr-row:has-text("余村慎検診")'); await A.pg.waitForTimeout(800);
    assert.ok(await A.pg.locator("#evForm").isVisible(), "押すと開く"); assert.strictEqual(await A.pg.inputValue("#f-date"), "2026-12-23");
    assert.ok(await A.pg.locator("#liveNote").isHidden(), "ほかの月の予定でも「変更されました」は出ない");
    await A.pg.keyboard.press("Escape"); await A.pg.waitForTimeout(300); assert.ok(await A.pg.locator("#sq").isVisible(), "閉じると検索に戻る");
    await A.pg.click("[data-sr-close]"); await A.pg.waitForTimeout(200); assert.strictEqual(await A.pg.locator("#sq").count(), 0);
    await A.pg.click("#todayBtn"); await A.pg.waitForTimeout(300); await A.pg.evaluate((d) => { }, date);
    console.log("検索「余村」:", dates.join(" / ")); }
  assert.deepStrictEqual(real(A.errs), []);
  // 送迎表を開き直す → カレンダーから入った便・ヘルプが表に出る（画面エラーなし）
  P.errs.length = 0; await P.pg.reload(); await P.pg.waitForTimeout(5000);   // ログインは端末に残っている
  await P.pg.screenshot({ path: "g_sougei_after.png", fullPage: true });
  const body = await P.pg.locator("#root").innerText(); assert.ok(body.includes("受診後送り") && body.includes("中村"), "送迎表に受診後送り・ヘルプが出る");
  console.log("送迎表を開き直す → 森(受診後送り)・ヘルプ（中村）が表に出る / 画面エラー:", real(P.errs));
  { const hb2 = api(t, "kv.get", ["sheet:" + date]).data.value.blocks.find((x) => x.calId && x.kind === "help");   // 送迎表でもヘルプの時間を選べる（カレンダーで選んだ30分が選ばれている）
    await P.pg.click(`[data-item-id="${hb2.id}"]`); await P.pg.waitForTimeout(400);
    assert.ok((await P.pg.locator("[data-help-dur] button.bg-sky-600").innerText()) === "30分", "送迎表のヘルプの時間");
    await P.pg.locator("[data-help-dur]").screenshot({ path: "g_help_dur.png" });
    assert.ok(await P.pg.locator('[data-dur="240"]').count(), "送迎表でも4時間（2026-11-19）");
    await P.pg.selectOption("[data-dur-more]", "300"); assert.strictEqual(await P.pg.inputValue("[data-dur-more]"), "300", "ほかの長さ（5時間）"); assert.strictEqual(await P.pg.locator("[data-help-dur] button.bg-sky-600").count(), 0);
    await P.pg.click('[data-dur="60"]'); await P.pg.click('button:text-is("保存")'); await P.pg.waitForTimeout(1500);
    let d2 = null; for (let i = 0; i < 20 && !(d2 && d2.durMin === 60); i++) { await P.pg.waitForTimeout(500); d2 = api(t, "kv.get", ["sheet:" + date]).data.value.blocks.find((x) => x.id === hb2.id); }
    assert.strictEqual(d2.durMin, 60, "送迎表で1時間に変えられる"); console.log("ヘルプの時間: カレンダー30分 → 送迎表で1時間に"); }
  assert.deepStrictEqual(real(P.errs), []);
  // 開いたときに公開URLが届かなくても（実機で起きた）、ログイン後にサーバーへ聞いて、メニューのリンクは公開URLになる
  {
    const N = await open("calendar.html", { width: 1200, height: 800 }, `window.__SG_EDITION="v1";window.__SG_BASE="";window.__SG_DATE="${date}";try{localStorage.setItem("sg:dGo",JSON.stringify({d:"${date}",at:Date.now()}))}catch(e){}`);
    await N.pg.waitForTimeout(500); await N.pg.fill("#sghNo", "000"); await N.pg.fill("#sghPin", "5829"); await N.pg.click("#sghGo"); await N.pg.waitForTimeout(2500);
    await N.pg.click(".sgh-chip"); await N.pg.waitForTimeout(300);
    const hrefs = await N.pg.$$eval(".sgh-menu a", (a) => a.map((x) => x.getAttribute("href")));
    assert.ok(hrefs.filter((h) => h.startsWith("https://script.google.com/macros/s/TEST/exec?page=sougei")).length >= 3 && hrefs.every((h) => /^https:\/\/script\.google\.com\/macros\/s\/TEST\/exec\?page=(sougei|shift|parking|blog)(&|$)/.test(h)) && ["shift", "parking", "blog"].every((p) => hrefs.some((h) => h.endsWith("?page=" + p))), "メニューのリンクが公開URL（送迎表3つ＋シフト表＋駐車場＋ブログ当番）: " + hrefs.join(" "));
    console.log("公開URLが届かないとき → ログイン後のリンク:", hrefs[0]);
  }
  // 動作の確認画面（?page=check）：全部 ✓ になる。普段の画面でエラーが出たら、画面の下に理由が出る
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const pg = await ctx.newPage();
    await pg.exposeFunction("__gasCall", (fn, a) => JSON.parse(JSON.stringify(fn === "api" ? g.ctx.api(...a) : g.ctx[fn](...a))));
    await pg.addInitScript(() => { window.google = { script: { run: (function mk(s, f) { const o = { withSuccessHandler: (x) => mk(x, f), withFailureHandler: (x) => mk(s, x) };
      for (const n of ["api", "checkServer"]) o[n] = (...a) => { setTimeout(() => window.__gasCall(n, a).then((r) => s && s(r), (e) => f && f(e)), 20); }; return o; })() } }; });
    await pg.route("https://**/*", async (r) => { const u = r.request().url(); for (const k in LOC) if (u.endsWith(k)) return r.fulfill({ path: LOC[k], contentType: "application/javascript" }); return r.abort(); });
    fs.writeFileSync(path.join(__dirname, "c_check.html"), g.ctx.doGet({ parameter: { page: "check" } }).getContent());
    await pg.goto("file://" + path.join(__dirname, "c_check.html")); await pg.waitForTimeout(1500);
    const items = await pg.locator("li").allInnerTexts(); await pg.screenshot({ path: "g_check.png", fullPage: true });
    const bad = items.filter((x) => x.startsWith("✗") || x.startsWith("…"));
    assert.deepStrictEqual(bad, [], "確認画面がすべて ✓"); assert.ok(items.some((x) => x.includes("sougei") && x.includes("文字")));
    console.log("確認画面:", items.map((x) => x.split("\n")[0]).join(" / "));
    await pg.goto("file://" + path.join(__dirname, "g_calendar.html")); await pg.waitForTimeout(800);
    await pg.evaluate(() => setTimeout(() => { throw new Error("テストのエラー"); }, 0)); await pg.waitForTimeout(300);
    const box = await pg.locator("text=画面でエラーが出ました").first().innerText(); assert.ok(box.includes("テストのエラー"), box);
    console.log("エラーの表示:", box.replace(/\n/g, " "));
    await ctx.close();
  }
  await b.close();
})();
