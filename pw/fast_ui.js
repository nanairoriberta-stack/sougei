// 2026-11-27 依頼者「スマホでの表示時間を早くしてほしい」：ログインの確認（auth.me）を待たずに、最初の月の予定を読み始める（SGHost.prefetchDocs）
// ブラウザでGoogle版の画面を動かす：google.script.run を Node 側の模擬サーバーにつなぐ
const { chromium } = require("playwright");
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
  const b = await chromium.launch(); const CALLS = []; let DELAY = null;
  async function open(file, vp, boot, outName, extraInit) {
    const ctx = await b.newContext({ viewport: vp, colorScheme: "light" }); const pg = await ctx.newPage();
    const errs = []; pg.on("pageerror", (e) => errs.push(String(e))); pg.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text().slice(0, 200)); });
    await pg.exposeFunction("__gasApi", async (tk, m, a) => { CALLS.push([m, Date.now()]); if (m === "auth.me") await new Promise((r) => setTimeout(r, 1500)); if (DELAY) await DELAY(m, a); return api(tk, m, a); });
    await pg.addInitScript(() => { window.google = { script: { run: (function mk(s, f) { return { withSuccessHandler: (x) => mk(x, f), withFailureHandler: (x) => mk(s, x), api: (tk, m, a) => { if (m === "names.list" && window.__failNames) { setTimeout(() => f && f(new Error("テストの失敗")), 30); return; } const h = m === "docs.query" && window.__HOLDQ; if (h) window.__QN = (window.__QN || 0) + 1; setTimeout(() => window.__gasApi(tk, m, a).then((r) => setTimeout(() => s && s(r), h || 0), (e) => f && f(e)), 30); } }; })() } }; });
    if (extraInit) await pg.addInitScript(extraInit);
    await pg.route("https://**/*", async (r) => { const u = r.request().url(); for (const k in LOC) if (u.endsWith(k)) return r.fulfill({ path: LOC[k], contentType: "application/javascript" }); return r.abort(); });
    const html = fs.readFileSync(path.join(D, file), "utf8").replace("/*__BOOT__*/", boot);
    const out = "g_" + (outName || file);   // 同じ画面を別の版で開くときは別の名前（開き直したときに混ざらない）
    fs.writeFileSync(path.join(__dirname, out), html);
    await pg.goto("file://" + path.join(__dirname, out)); return { pg, errs };
  }

  const key = api(t, "auth.deviceLink", []).data.key;
  api(t, "cal.apply", [{ kind: "upsert", opId: "op_fast0001", id: "ev_fast0001", baseRev: null, ev: { title: "はやさの試し", date: "2026-11-03", endDate: "2026-11-03", allDay: true, start: "", end: "", label: "other", place: "", memo: "", members: [] } }]);
  // ホーム画面のアドレス（鍵つき）で、端末にログインの記録が無いとき＝iPhoneと同じ：確認の返事が遅くても、予定は先に読み始める
  const A = await open("calendar.html", { width: 390, height: 844 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_KEY="${key}";window.__SG_DATE="2026-11-03";`, "cal_fast.html");
  await A.pg.waitForFunction(() => document.body.innerText.includes("はやさの試し"), null, { timeout: 20000 });
  const me = CALLS.find((c) => c[0] === "auth.me"), dq = CALLS.find((c) => c[0] === "docs.query");
  assert.ok(me && dq && dq[1] < me[1] + 1500, "予定の読み込みはログインの確認の返事より前に始まる " + JSON.stringify(CALLS.slice(0, 6).map((c) => [c[0], c[1] - CALLS[0][1]])));
  assert.strictEqual(CALLS.filter((c) => c[0] === "docs.query").length >= 1, true);
  assert.deepStrictEqual(A.errs.filter((x) => !/Failed to load resource/.test(x)), [], "画面エラーなし");
  console.log("先読み OK", JSON.stringify(CALLS.slice(0, 5).map((c) => [c[0], c[1] - CALLS[0][1]])));
  { // シフト表：月を切り替えた直後に前の月の読み込みが遅れて届いても、その月の希望を今の月に入れない（2026-12-13 依頼者「1月の希望のところの日付がおかしい」）
    api(t, "shift.save", [{ group: "m", ym: "2026-12", kind: "month", base: null, baseKnown: false, mine: { wish: { 横田: { "2026-12-12": "休" } } } }]);
    const S = await open("shift.html", { width: 1400, height: 1000 }, `window.__SG_EDITION="v1";window.__SG_BASE="https://script.google.com/macros/s/TEST/exec";window.__SG_KEY="${key}";window.__SG_DATE="2026-11-02";`, "shift_race.html");
    await S.pg.waitForSelector(".sh-title", { timeout: 20000 }); await S.pg.waitForTimeout(1500);
    DELAY = async (m, a) => { if (m === "shift.get" && a && a[0] && a[0].ym === "2026-12") await new Promise((r) => setTimeout(r, 2500)); };
    await S.pg.click('[data-mon="1"]'); await S.pg.waitForTimeout(150); await S.pg.click('[data-mon="1"]');   // 12月（遅い）→ すぐ1月
    await S.pg.waitForTimeout(4500); DELAY = null;
    const txt = await S.pg.locator(".sh-pat").innerText();
    assert.ok(/2027年\s*1月|2027-01|1月/.test(await S.pg.locator(".sh-month").innerText()), "1月を見ている " + await S.pg.locator(".sh-month").innerText());
    assert.ok(!/12\(土\)/.test(txt), "1月の表に12月の希望を出さない：" + txt.slice(0, 300));
    const raw = g.ctx.docGet_("shift/m/2027-01", g.ctx.docIndex_());
    assert.ok(!raw || !JSON.stringify(raw.value).includes("2026-12-12"), "1月の表に12月の日付を保存しない " + JSON.stringify(raw && raw.value));
    assert.deepStrictEqual(S.errs.filter((x) => !/Failed to load resource/.test(x)), [], "画面エラーなし");
    console.log("シフト表：月の切り替えの行き違い OK"); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
