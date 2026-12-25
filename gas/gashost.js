/* Google版の土台：ログイン（職員番号＋暗証番号）、サーバー呼び出し、変更の確認、画面部品の橋渡し */
(function (G) {
"use strict";
// 画面どうしのリンクに使う公開URL（…/exec）。サーバーの知らせるURLがテスト用（…/dev、作った人しか開けない）のときは、
// 開いたときのURL（document.referrer）が公開URLならそちらを使う
const REF = (() => { try { const m = /^(https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/[A-Za-z0-9_-]+\/exec)/.exec(document.referrer || ""); return m ? m[1] : ""; } catch (e) { return ""; } })();
const ED = G.__SG_EDITION || "v1";
let BASE = /\/exec$/.test(G.__SG_BASE || "") ? G.__SG_BASE : (REF || G.__SG_BASE || "");
let ls = null; try { ls = G.localStorage; } catch (e) {}
const store = G.TCCore.makeStore(ls || { getItem() { throw 0; }, setItem() { throw 0; }, removeItem() {}, key() { return null; }, length: 0 });
const TK = "sg:token", MK = "sg:me", DK = "sg:dir";
// ログインしたままのアドレス（…&k=鍵）で開いたら、その鍵でログインする（iPhoneのSafariは閉じるとログインの記録が消えることがある。2026-11-10）
const KEY = /^[0-9a-f]{40,80}$/.test(G.__SG_KEY || "") ? G.__SG_KEY : "";
// アドレスに鍵があればそれを先に使う（端末に古いログインが残っていても、鍵のアドレスで開いたら鍵でログイン。2026-11-21 依頼者「毎回ログインを求められる」）
const OLD_TK = store.get(TK) || "";
let token = KEY || OLD_TK || "";
if (KEY && OLD_TK !== KEY) { try { store.del(MK); } catch (e) {} }   // 別のログインの名前を見せない（鍵で聞き直す）
let me = null; try { me = JSON.parse(store.get(MK) || "null"); } catch (e) {}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- サーバー呼び出し（30秒で打ち切り） ---------- */
function rawCall(method, args) {
  return new Promise((res, rej) => {
    const run = G.google && G.google.script && G.google.script.run;
    if (!run) { rej({ code: "unavailable", message: "サーバーに接続できません" }); return; }
    run.withSuccessHandler((r) => { if (!r) { netTrouble("サーバーの返事が空でした（" + method + "）"); return rej({ code: "unavailable", message: "サーバーの返事が空でした" }); } if (r.ok) res(r.data); else rej({ code: r.code, message: r.message }); })
       .withFailureHandler((e) => { const m = String((e && e.message) || e); netTrouble(m + "［" + method + "］"); rej({ code: "unavailable", message: m }); })   // どの操作で失敗したかも出す（2026-11-09 送迎表の読み込みで出た）
       .api(token, method, args);
  });
}
/* サーバーに届かないときは、理由を画面に出す（ずっと「接続中」のままにしない）。同じ内容は1分に1回まで */
let lastTrouble = "", lastTroubleAt = 0;
function netTrouble(m) {
  const now = Date.now(); if (m === lastTrouble && now - lastTroubleAt < 60000) return;
  lastTrouble = m; lastTroubleAt = now;
  const many = /authoriz|承認|権限|PERMISSION|ログイン/i.test(m);
  try { toastHost("サーバーとの通信に失敗しました：" + m + (many ? "（複数のGoogleアカウントでログインしているブラウザでは動かないことがあります。シークレットウィンドウで開いてみてください）" : "")); } catch (e) {}
}
const listeners = new Set();
async function call(method, ...args) {
  const tk0 = token;   // 頼んだときのログイン。返事が来たときにもう別のログインになっていたら、「期限が切れました」は出さない（ログインし直したあとに前の返事が遅れて届くことがある）
  try {
    const limit = method === "ai.messages" ? 180000 : 45000;   // AIは返事に時間がかかる
    return await Promise.race([rawCall(method, args), new Promise((_, rej) => setTimeout(() => rej({ code: "timeout", message: method === "ai.messages" ? "AIの返事が時間内に届きませんでした。もう一度送ってください" : "" }), limit))]);
  } catch (e) {
    if (e && e.code === "auth" && method !== "auth.login" && tk0 === token) { needLogin("ログインの有効期限が切れました。もう一度ログインしてください"); }
    throw e;
  }
}

/* ---------- ログイン画面 ---------- */
const css = `
.sgh-ov{position:fixed;inset:0;z-index:5000;background:#eef3f1;display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Zen Kaku Gothic New","Hiragino Kaku Gothic ProN","Yu Gothic",system-ui,sans-serif;color:#18201d}
.sgh-card{background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.12);width:min(380px,100%);padding:24px;display:flex;flex-direction:column;gap:14px}
.sgh-card h1{margin:0;font-size:20px} .sgh-card p{margin:0;font-size:13px;color:#5f6b66;line-height:1.6}
.sgh-card label{font-size:12px;color:#5f6b66;display:flex;flex-direction:column;gap:6px}
.sgh-card[data-att] input,.sgh-card[data-att] select{height:42px;font-size:16px;letter-spacing:normal;font-family:inherit;border:1px solid #cfd8d4;border-radius:10px;padding:0 10px}
.sgh-card input{height:48px;border:1px solid #cfd8d4;border-radius:10px;padding:0 14px;font-size:22px;letter-spacing:.2em;font-family:ui-monospace,Menlo,monospace}
.sgh-warn{background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:8px;font-size:13px}.sgh-steps{font-size:13px;margin:6px 0 0 18px;padding:0}.sgh-card a.go{display:flex;align-items:center;justify-content:center;height:48px;border-radius:10px;background:#1d4ed8;color:#fff;font-weight:700;text-decoration:none;margin:6px 0}.sgh-card button.go{height:48px;border:0;border-radius:10px;background:#13795b;color:#fff;font-size:16px;font-weight:700}
.sgh-card button.go:disabled{opacity:.5}
.sgh-card[data-remind]{width:min(640px,100%);max-height:calc(100vh - 32px);overflow:auto}
.sgh-card[data-remind] input:not([type=file]):not([type=checkbox]),.sgh-card[data-remind] select{height:40px;font-size:15px;letter-spacing:normal;font-family:inherit;border:1px solid #cfd8d4;border-radius:10px;padding:0 10px}
.sgh-card[data-remind] input[type=file]{height:auto;font-size:14px;letter-spacing:normal;border:0;padding:0}
.sgh-rm-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}.sgh-rm-sheet{border:1px solid #e2e8e5;border-radius:10px;padding:8px 10px;margin:6px 0}.sgh-rm-sheet.off{background:#f8faf9;color:#64748b}.sgh-rm-sh{display:flex!important;gap:6px;align-items:center;font-size:14px}.sgh-rm-sh input{height:auto!important;width:auto!important}.sgh-rm-list{border:1px solid #e2e8e5;border-radius:10px;font-size:13px;max-height:42vh;overflow:auto}
.sgh-rm-p{display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-bottom:1px solid #eef2f0}.sgh-rm-p:last-child{border-bottom:0}.sgh-rm-p input{height:auto!important;margin-top:3px}
.sgh-rm-p small{color:#64748b}.sgh-rm-nodev{color:#b45309;font-size:12px}.sgh-rm-miss{background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px;font-size:12px;color:#991b1b}
.sgh-err{color:#c23a32;font-size:13px;min-height:1em}
.sgh-chip{position:fixed;right:max(10px,env(safe-area-inset-right,0px));bottom:max(10px,env(safe-area-inset-bottom,0px));z-index:4000;background:#18201d;color:#fff;border:0;border-radius:999px;padding:7px 14px;font:12px system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.2)}
.sgh-chip{transition:opacity .2s} body:has(.fixed.inset-0) .sgh-chip,body:has(.fixed.inset-0) .sgh-chipbox{display:none}
.sgh-chipbox{position:fixed;right:calc(max(10px,env(safe-area-inset-right,0px)) + var(--sg-calside,0px));bottom:max(10px,env(safe-area-inset-bottom,0px));z-index:4000;display:flex;align-items:center;gap:6px}
.sgh-chipbox .sgh-chip{position:static}
.sgh-chipbox.in-slot{position:static;display:inline-flex;z-index:auto}
.sgh-chipbox.in-slot .sgh-chip{z-index:auto}   /* 箱の中（flex）では z-index が効くので、入力画面の上に出ないように */
.sgh-pp{display:flex;align-items:center;gap:8px;padding:8px 2px;font-size:15px;border-bottom:1px solid #eef3f1}.sgh-pp input{width:20px;height:20px}.sgh-pp-msg{font-size:13px;color:#4b5f58;min-height:1.4em;margin-top:6px}
.sgh-who{font:12px system-ui,sans-serif;color:#18201d;background:rgba(255,255,255,.85);border:1px solid #d6dedb;border-radius:999px;padding:3px 9px;white-space:nowrap;max-width:7em;overflow:hidden;text-overflow:ellipsis}
.sgh-blog{position:fixed;left:max(10px,env(safe-area-inset-left,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:3500;max-width:min(360px,calc(100vw - 90px));background:#fff1f0;color:#8f1512;border:2px solid #c4201d;border-radius:12px;padding:10px 44px 10px 14px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.2)}.sgh-blog ul{margin:4px 0;padding-left:18px}.sgh-blog a{color:#8f1512;font-weight:700}.sgh-blog button{position:absolute;top:2px;right:2px;width:40px;height:40px;border:0;background:none;font-size:20px;color:inherit;cursor:pointer}
.sgh-menu{position:fixed;right:max(10px,env(safe-area-inset-right,0px));bottom:calc(50px + env(safe-area-inset-bottom,0px));z-index:4001;background:#fff;color:#18201d;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.2);padding:6px;display:flex;flex-direction:column;min-width:220px;font:14px system-ui,sans-serif}
.sgh-menu button,.sgh-menu a{border:0;background:none;text-align:left;padding:10px 12px;border-radius:8px;color:inherit;text-decoration:none;font:inherit;cursor:pointer}
.sgh-menu button:hover,.sgh-menu a:hover{background:#eef3f1}
.sgh-menu small{display:block;padding:8px 12px 4px;color:#5f6b66}
.sgh-chip.in-slot{position:static;box-shadow:none;padding:0 12px;height:30px;font-size:12px;white-space:nowrap;max-width:9em;overflow:hidden;text-overflow:ellipsis}
.sgh-menu.top{bottom:auto;top:calc(56px + env(safe-area-inset-top,0px));max-width:calc(100vw - 20px)}
.sgh-log{max-height:70vh;overflow:auto;font-size:12px}
.sgh-log table{border-collapse:collapse;width:100%} .sgh-log td{border-bottom:1px solid #e5ebe8;padding:6px;vertical-align:top}
`;
const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
let readyResolve; const ready = new Promise((r) => (readyResolve = r));
let ov = null;
function showOverlay(html) { if (!ov) { ov = document.createElement("div"); ov.className = "sgh-ov"; document.body.appendChild(ov); } ov.innerHTML = html; ov.hidden = false; }
/* ログイン・暗証番号の画面のお知らせ。画面がもう閉じていたら何もしない（2回押しで遅れて届いた返事など） */
function setErr(m) { const e = document.getElementById("sghErr"); if (e) e.textContent = m; }
function hideOverlay() { if (ov) ov.remove(); ov = null; }
function needLogin(msg) {
  try { if (WRAP) G.top.postMessage({ sg: "app-ready" }, WRAP); } catch (e) {}   // ログインの画面を出す＝入口の「前に見た予定」は消す（2026-12-15）
  // もうログインの画面が出ているなら作り直さない（番号を入れている途中に、裏の読み込みの返事が届いて入れた番号が消えていた。2026-12-24）
  if (ov && !ov.hidden && document.getElementById("sghLogin")) { const p = document.querySelector("#sghLogin p"); if (p && msg) p.textContent = msg; return; }
  showOverlay(`<form class="sgh-card" id="sghLogin" autocomplete="off">
    <h1>ログイン</h1><p>${esc(msg || "職員番号と暗証番号を入力してください。番号が分からない場合は管理者に確認してください。")}</p>
    <label>職員番号<input id="sghNo" inputmode="numeric" maxlength="3" placeholder="001" autocomplete="username"></label>
    <label>暗証番号（4桁）<input id="sghPin" type="password" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="current-password"></label>
    <div class="sgh-err" id="sghErr"></div><button class="go" id="sghGo">ログイン</button></form>`);
  const f = document.getElementById("sghLogin");
  setTimeout(() => document.getElementById("sghNo").focus(), 50);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = document.getElementById("sghGo"); if (b.disabled) return; b.disabled = true; setErr("");
    try {
      const r = await rawCall("auth.login", [document.getElementById("sghNo").value, document.getElementById("sghPin").value, (navigator.userAgent || "").slice(0, 60)]);
      token = r.token; store.set(TK, token); setMe(r.me);
      if (r.me.mustChange) return askNewPin(true);
      done();
    } catch (err) { setErr((err && err.message) || "ログインできませんでした。通信を確認してください"); b.disabled = false; }
  };
}
function askNewPin(first, oldPin) {
  showOverlay(`<form class="sgh-card" id="sghPinF" autocomplete="off">
    <h1>${first ? "暗証番号を決めてください" : "暗証番号の変更"}</h1>
    <p>${first ? "初期の暗証番号から、自分だけが知る4桁の番号に変えてください。" : ""}同じ数字の並びや1234は使えません。</p>
    <label>今の暗証番号<input id="sghOld" type="password" inputmode="numeric" maxlength="4"></label>
    <label>新しい暗証番号（4桁）<input id="sghNew" type="password" inputmode="numeric" maxlength="4"></label>
    <label>もう一度<input id="sghNew2" type="password" inputmode="numeric" maxlength="4"></label>
    <div class="sgh-err" id="sghErr"></div><button class="go">決定</button>${first ? "" : `<button type="button" id="sghCancel" style="border:0;background:none;color:#5f6b66">やめる</button>`}</form>`);
  const c = document.getElementById("sghCancel"); if (c) c.onclick = () => hideOverlay();
  document.getElementById("sghPinF").onsubmit = async (e) => {
    e.preventDefault();
    const go = document.querySelector("#sghPinF .go"); if (go.disabled) return;   // 2回押し（Enterとクリック）で2回送らない
    const n1 = document.getElementById("sghNew").value, n2 = document.getElementById("sghNew2").value;
    if (n1 !== n2) { setErr("新しい暗証番号が一致しません"); return; }
    go.disabled = true;
    try { await call("auth.changePin", document.getElementById("sghOld").value, n1); setMe(Object.assign({}, me, { mustChange: false })); if (first) done(); else { hideOverlay(); toastHost("暗証番号を変更しました"); } }
    catch (err) { setErr((err && err.message) || "変更できませんでした"); go.disabled = false; }
  };
}
function setMe(m) { me = m; store.set(MK, JSON.stringify(m)); renderChip(); }
function done() { tokOk(); keepTok(); hideOverlay(); renderChip(); readyResolve(me); for (const f of listeners) { try { f(me); } catch (e) {} } loadDirectory(); learnBase(); pushAsk(false); setTimeout(blogAlert, 6000); }
/* ブログ当番のエラー（来月の開所日がまだ入っていないなど）を、管理者・送迎表の担当者のカレンダー・送迎表の左下に出す（2026-12-25 依頼者「入って無い時はエラーどこかに出してほしい」）。×でその日は出さない */
async function blogAlert() {
  const pg = G.__SG_PAGE || "calendar", day = ymdL(new Date());
  if (!me || !(me.canSougei || me.admin) || G.__SG_EMBED || (pg !== "calendar" && pg !== "sougei") || document.querySelector("[data-blog-alert]") || store.get("sg:blDis") === day) return;
  let l = []; try { l = await call("blog.alert"); } catch (e) { return; }
  if (!l || !l.length || document.querySelector("[data-blog-alert]")) return;
  const b = document.createElement("div"); b.className = "sgh-blog"; b.setAttribute("role", "alert"); b.setAttribute("data-blog-alert", "");
  b.innerHTML = `<b>⚠ ブログ当番</b><ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${isExec(BASE) ? `<a href="${esc(url("?page=blog"))}" target="_top">ブログ当番を開く</a>` : ""}<button type="button" aria-label="閉じる">×</button>`;
  b.querySelector("button").onclick = () => { store.set("sg:blDis", day); b.remove(); };
  document.body.appendChild(b);
}
// ---- スマホの通知（入口のページの中で開いているときだけ。2026-11-16 依頼者「通知機能・全員・予定が入った時と今日の予定」） ----
// 入口のページに「通知を受け取りますか」と頼み、登録できたら（push-sub）サーバーに覚えてもらう。止めたら（push-unsub）消してもらう
let pushKey = "";
const WRAP = /^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(G.__SG_WRAP || "") ? G.__SG_WRAP : "";
// 入口のページ（なないろのアイコン）にもログインを覚えてもらう（2026-11-22 依頼者「ログイン維持したままにならない」）。
// iPhoneのホーム画面から開くと、この画面（Googleの別のアドレス）の端末の保存は開くたびに消えることがあるが、入口のページの保存は残る
function keepTok() { if (WRAP && token) try { G.top.postMessage({ sg: "keep-token", t: token }, WRAP); } catch (e) {} }
let tokWait = null;   // 入口のページに覚えたログインを聞いている間の返事待ち
async function pushAsk(force) {
  if (!WRAP || !me || !token || G.__SG_EMBED) return;   // 送迎表の右のカレンダーでは聞かない
  try { if (!pushKey) { const r = await call("push.key"); pushKey = (r && r.key) || ""; } } catch (e) { return; }
  if (!pushKey) { if (force) toastHost("通知はまだ使えません（管理者が「設定」シートの B7 に入口のページのアドレスを入れると使えます）"); return; }
  try { G.top.postMessage({ sg: "push-ask", key: pushKey, force: !!force }, WRAP); } catch (e) {}
}
if (WRAP) G.addEventListener("message", (e) => {
  const d = e.data; if (e.origin !== WRAP || !d || typeof d !== "object") return;
  if (d.sg === "token") { if (tokWait) { const f = tokWait; tokWait = null; f(/^[0-9a-f-]{40,90}$/.test(d.t || "") ? d.t : ""); } return; }
  if (d.sg === "push-sub" && d.sub && d.sub.endpoint) call("push.subscribe", d.sub).then(() => {}, () => {});
  else if (d.sg === "push-unsub" && d.endpoint) call("push.unsubscribe", d.endpoint).then(() => toastHost("このスマホへの通知を止めました"), () => {});
});
// 通知の種類ごとに受け取る・受け取らないを選ぶ（2026-11-21 依頼者「いままで設定した通知をそれぞれ選択できるように」）。人ごとに覚える（どのスマホでも同じ）
const PUSH_OPTS = [["new", "📅 予定が入ったとき"], ["chg", "✏️ 予定が変わったとき"], ["del", "🗑 予定が消されたとき"], ["daily", "☀️ 毎朝7時ごろ「今日の予定」"], ["tomorrow", "🌙 毎夕18時ごろ「明日の予定」"], ["self", "🙋 自分で入れた・直した予定も知らせる"]];
function showPushMenu() {
  showOverlay(`<div class="sgh-card" data-push><h1>🔔 通知</h1>
    <p>受け取る通知を選んでください（チェックを外した通知は届きません）。</p>
    <div id="sghPushPrefs" data-push-prefs>読み込み中…</div>
    <button class="go" style="background:#eef3f1;color:#18201d" id="sghPushTest" data-push-test>📅 今日の予定の通知を、いま自分に送ってみる</button><div class="sgh-pp-msg" id="sghPushTestMsg" data-push-test-msg></div>
    <p class="sgh-warn">iPhoneは、ホーム画面に追加した「なないろ」のアイコンから開いたときだけ通知を受け取れます（iOS 16.4 以上）。</p>
    ${WRAP ? `<button class="go" id="sghPushOn">このスマホで通知を受け取る</button><button class="go" style="background:#eef3f1;color:#18201d" id="sghPushOff">このスマホへの通知を止める</button>` : ""}<button class="go" style="background:#eef3f1;color:#18201d" id="sghClose">閉じる</button></div>`);
  document.getElementById("sghClose").onclick = hideOverlay;
  // 毎朝の「今日の予定」が届くか試す（2026-11-30 依頼者「当日の通知が来ない」）
  document.getElementById("sghPushTest").onclick = async () => {
    const m = document.getElementById("sghPushTestMsg"); m.textContent = "送っています…";
    try {
      const r = await call("push.testDaily");
      m.textContent = r.noEntry ? "通知の準備ができていません（「設定」シートのB7に入口のページのアドレスが要ります）。"
        : !r.devices ? "この職員番号で通知を受け取る登録がありません。なないろのアイコンから開いて「このスマホで通知を受け取る」を押してください。"
        : r.sent ? `${r.sent}台に送りました。届かないときは、そのスマホで「このスマホで通知を受け取る」を押し直してください。` + (r.daily ? "毎朝7時台にも届きます。" : "")
        : `登録は${r.devices}台ありますが、送れませんでした。そのスマホで「このスマホで通知を受け取る」を押し直してください。`;
    } catch (e) { m.textContent = "送れませんでした：" + ((e && e.message) || "通信を確認してください"); }
  };
  const on = document.getElementById("sghPushOn"), off = document.getElementById("sghPushOff");
  if (on) on.onclick = () => { hideOverlay(); pushAsk(true); };
  if (off) off.onclick = () => { hideOverlay(); try { G.top.postMessage({ sg: "push-off" }, WRAP); } catch (e) {} };
  const box = document.getElementById("sghPushPrefs");
  call("push.prefs").then((p) => {
    if (!box.isConnected) return;
    box.innerHTML = PUSH_OPTS.map(([k, l]) => `<label class="sgh-pp"><input type="checkbox" data-pp="${k}" ${p[k] !== false ? "checked" : ""}> ${esc(l)}</label>`).join("") + `<div class="sgh-pp-msg" id="sghPpMsg"></div>`;
    box.onchange = async () => {
      const prefs = {}; box.querySelectorAll("[data-pp]").forEach((c) => { prefs[c.dataset.pp] = c.checked; });
      const m = document.getElementById("sghPpMsg"); m.textContent = "保存しています…";
      try { await call("push.setPrefs", prefs); m.textContent = "保存しました ✓"; } catch (e) { m.textContent = "保存できませんでした：" + ((e && e.message) || "通信を確認してください"); }
    };
  }).catch((e) => { box.textContent = "読み込めませんでした：" + ((e && e.message) || "通信を確認してください"); });
}
function logout() { const t = token; token = ""; store.del(TK); store.del(MK); me = null; try { if (WRAP) { G.top.postMessage({ sg: "cal-snap-clear" }, WRAP); G.top.postMessage({ sg: "keep-token-clear" }, WRAP); } } catch (e) {} rawCall("auth.logout", [t]).catch(() => {}); location.reload(); }   // 入口のページに覚えた「電波がないときの予定」も消す

/* ---------- 右下の「ログイン中」 ---------- */
let chip = null, menu = null;
// 公開URLが分からないとき（BASEが空・テスト用）は、リンクを作らない。中身用のアドレス（googleusercontent）へ飛んで真っ白になるため
const isExec = (u) => /^https:\/\/script\.google\.com\/.*\/exec$/.test(String(u || ""));
// 開いたときに公開URLが届かなかったら（実機で起きた）、前に教わったURL → ログイン後にサーバーへ聞いたURL の順で使う
if (!isExec(BASE)) { const b = store.get("sg:base"); if (isExec(b)) BASE = b; }
function learnBase() { call("app.base").then((b) => { if (isExec(b)) { BASE = b; store.set("sg:base", b); } }).catch(() => {}); }
// 入口のページ（Cloudflare）の中で開いているときは、画面どうしのリンクも入口のページを通す（なないろのアイコン・Googleの上の帯を出さないまま）。
// 送迎表の右に出すカレンダー（embed=1）も入口のページを通す（2026-11-17 依頼者「開かなくなってる？」＝入口のページの中の送迎表から Google を直接はめこむと右が真っ白だった）。
// 入口のページは embed=1 のときだけ Google の画面の中にはめこめる（mcp/entry-worker.mjs）
function url(q) { const kq = KEY && token === KEY && q ? (q.includes("?") ? "&" : "?") + "k=" + KEY : "";
  if (WRAP && q) return WRAP + "/" + q + kq;
  return isExec(BASE) ? BASE + q + kq : ""; }   // 鍵で開いた画面から移るときも鍵を付ける
// 右下（カレンダーは上の帯）のボタンは「メニュー」。番号は出さず、名字だけ別にとなりへ（2026-11-21 依頼者「メニューというタイトルに。番号はいらんから、名字だけ別でどこかに」）
const surname = (n) => String(n || "").trim().split(/[\s　]+/)[0];
let chipBox = null, who = null;
function renderChip() {
  if (!me) { if (chipBox) chipBox.remove(); chipBox = null; chip = null; who = null; return; }
  if (!chip) {
    chipBox = document.createElement("div"); chipBox.className = "sgh-chipbox";
    who = document.createElement("span"); who.className = "sgh-who"; who.setAttribute("data-me-name", "");
    chip = document.createElement("button"); chip.className = "sgh-chip"; chip.onclick = toggleMenu; chip.setAttribute("data-menu-btn", "");
    chipBox.append(who, chip);
    const slot = document.getElementById("sghChipSlot");   // カレンダーは上の帯の中に置く
    if (slot) { chip.classList.add("in-slot"); chipBox.classList.add("in-slot"); slot.appendChild(chipBox); } else document.body.appendChild(chipBox);
  }
  chip.textContent = "☰ メニュー";
  who.textContent = surname(me.name); who.title = me.name + "（" + me.role + "）でログイン中";
}
function toggleMenu() {
  if (menu) { menu.remove(); menu = null; return; }
  menu = document.createElement("div"); menu.className = "sgh-menu" + (chip && chip.classList.contains("in-slot") ? " top" : "");
  const page = G.__SG_PAGE || "calendar";
  const links = [];
  // 送迎表から開くときは、見ている日付のまま（2026-10-31 依頼者）
  const dq = page === "sougei" && /^\d{4}-\d{2}-\d{2}$/.test(G.__sgCurDate || "") ? "&d=" + G.__sgCurDate : "";
  // 送迎表は、アプリの中で移ったときだけアドレスの日付を使う（sougei.jsx の takeDateGo。2026-11-27 依頼者「毎回11/13になっている」）
  if (dq) try { localStorage.setItem("sg:dGo", JSON.stringify({ d: G.__sgCurDate, at: Date.now() })); } catch (e) {}
  if (!isExec(BASE)) links.push(`<small style="color:#9a6a00">送迎表・カレンダーをメニューから開くには、スプレッドシートの「設定」シートのB2に公開URL（最後が /exec）を貼ってください</small>`);
  else if (page !== "calendar") links.push(`<a href="${esc(url("?page=calendar" + dq))}" target="_top">📅 カレンダー</a>`);
  if (isExec(BASE) && page !== "shift") links.push(`<a href="${esc(url("?page=shift"))}" target="_top">🗓 シフト表（希望休）</a>`);   // マンション職員の早番・遅番（2026-11-02）
  if (isExec(BASE) && page !== "parking") links.push(`<a href="${esc(url("?page=parking" + dq))}" target="_top">🅿 駐車場</a>`);
  if (isExec(BASE) && page !== "blog") links.push(`<a href="${esc(url("?page=blog"))}" target="_top">📝 ブログ当番</a>`);   // 駐車場わりあて（2026-12-24）
  if (isExec(BASE) && (me.canSougei || me.admin)) [["v1", "現体制版"], ["v2", "新体制版"], ["v3", "りんく・ぷれいす版"]].forEach(([e, l]) => { if (!(page === "sougei" && e === ED)) links.push(`<a href="${esc(url("?page=sougei&e=" + e + dq))}" target="_top">🚌 送迎表（${l}）</a>`); });
  menu.innerHTML = `<small>${esc(me.no)} ${esc(me.name)}（${esc(me.role)}）</small>${links.join("")}<button data-a="keep">📱 ログインしたままにする（iPhone）</button><button data-a="push">🔔 通知の設定</button>${me.canSougei || me.admin ? `<button data-a="att">📋 期間の出欠（Excel）</button><button data-a="remind">📝 申請もれのお知らせ</button>` : ""}${me.admin ? `<button data-a="log">📝 変更履歴</button>` : ""}<button data-a="pin">🔑 暗証番号を変更</button><button data-a="out">ログアウト</button><small>版 ${esc(me.version || "")}</small>`;
  menu.onclick = (e) => {
    const a = e.target.closest("[data-a]"); if (!a) return;
    menu.remove(); menu = null;
    if (a.dataset.a === "out") logout(); else if (a.dataset.a === "pin") askNewPin(false); else if (a.dataset.a === "log") showLog(); else if (a.dataset.a === "att") showAttendance(); else if (a.dataset.a === "remind") showRemind(); else if (a.dataset.a === "keep") showKeepLink(); else if (a.dataset.a === "push") showPushMenu();
  };
  document.body.appendChild(menu);
}
/* 期間の出欠（長期休暇などに、誰が来て誰が休みか）を期間を選んでExcelに（2026-11-07 依頼者）。中身はサーバーの sg.attendance */
const ymdL = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let excelJsP = null;
function loadExcelJs() {
  if (G.ExcelJS) return Promise.resolve(G.ExcelJS);
  return excelJsP || (excelJsP = new Promise((ok, ng) => { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"; sc.onload = () => ok(G.ExcelJS); sc.onerror = () => { excelJsP = null; ng(new Error("Excelの部品を読み込めませんでした（通信を確かめてください）")); }; document.head.appendChild(sc); }));
}
/* 📱 ログインしたままにする：その人専用のアドレス（鍵つき）を作り、ホーム画面に追加してもらう */
/* iPhone では「x-safari-https://…」で開くと、ホーム画面のアイコンの中・ほかのアプリの中からでも Safari そのものが開く（iOS 17 から）＝共有ボタン（□に↑）と「ホーム画面に追加」が出る
   （2026-12-16 依頼者「サファリで開いた状態にならずに、下から共有のマークがだせない」：ふつうの新しいページはアイコンの中の小さなブラウザで開き、共有ボタンが無かった） */
function isIOS() { const u = navigator.userAgent || ""; return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && (navigator.maxTouchPoints || 0) > 1); }
function safariLink(link) { return /^https:\/\//.test(link) ? "x-safari-" + link : link; }
function showKeepLink() {
  showOverlay(`<div class="sgh-card" data-keep><h1>📱 ログインしたままにする</h1>
    <p>iPhoneのSafariでは、閉じるたびにログインが消えることがあります。下の「アドレスを作る」で、あなた専用のアドレスを作り、ホーム画面に追加してください。次からはそこから開くと、ログインしたまま使えます。</p>
    <p class="sgh-warn">⚠ このアドレスは鍵の代わりです。ほかの人に送ったり、LINEに貼ったりしないでください（その人があなたとしてログインできてしまいます）。<br>ログアウトするか暗証番号を変えると、このアドレスは使えなくなります。</p>
    <div id="sghKeepOut"></div>
    <button class="go" id="sghKeepGo">アドレスを作る</button><button class="go" style="background:#eef3f1;color:#18201d" id="sghClose">閉じる</button></div>`);
  document.getElementById("sghClose").onclick = hideOverlay;
  document.getElementById("sghKeepGo").onclick = async () => {
    const out = document.getElementById("sghKeepOut"), b = document.getElementById("sghKeepGo"); b.disabled = true; out.textContent = "作っています…";
    try {
      const r = await call("auth.deviceLink"), link = url("?page=calendar").replace(/[?&]k=[0-9a-f]+/, "") + "&k=" + r.key;
      if (!isExec(BASE) && !WRAP) throw { message: "公開URLが分かりません（設定シートのB2）" };
      out.innerHTML = `<label>あなた専用のアドレス<textarea id="sghKeepUrl" readonly rows="3" style="width:100%;font-size:12px">${esc(link)}</textarea></label>
        <button class="go" id="sghKeepCopy">コピーする</button><a class="go" id="sghKeepOpen" data-keep-open href="${esc(isIOS() ? safariLink(link) : link)}" target="_blank" rel="noopener">ブラウザ（Safari）で開く</a>
        <ol class="sgh-steps"><li>「ブラウザ（Safari）で開く」を押す（Safari が開きます。「開きますか？」と出たら「開く」）</li><li>画面の下の共有ボタン（□に↑）を押す</li><li>「ホーム画面に追加」を押す</li><li>次からは、ホーム画面のアイコンから開く</li></ol>
        <p class="sgh-warn" style="background:#f4f6f5;border-color:#cfd8d4;color:#18201d">共有ボタン（□に↑）が出ないとき：「コピーする」を押して、iPhoneの<b>Safari</b>を開き、上のアドレスの欄に貼り付けて開いてください。</p>`;   // 2026-12-15 依頼者「ブラウザで開くにしてほしい。そうしないとホーム画面に追加のボタンが出ない」（以前は target=_top で、今の画面の中で開いていた）
      document.getElementById("sghKeepCopy").onclick = () => { const t = document.getElementById("sghKeepUrl"); t.select(); try { document.execCommand("copy"); } catch (e) {} if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {}); toastHost("コピーしました"); };
      b.hidden = true;
    } catch (e) { b.disabled = false; out.textContent = "作れませんでした：" + ((e && e.message) || e); }
  };
}
function showAttendance() {
  const t = new Date(), t2 = new Date(t.getTime() + 6 * 864e5);
  showOverlay(`<div class="sgh-card" style="width:min(460px,100%)" data-att><h1>期間の出欠（Excel）</h1>
    <p>長期休暇などに、期間を選ぶと、日ごとに<b>利用者が来るか・休みか</b>、<b>職員が出勤か・休みか</b>の一覧をExcelで出します。カレンダーの休み・欠席なども入ります。</p>
    <label>はじめの日<input type="date" id="sghAttFrom" value="${ymdL(t)}"></label>
    <label>おわりの日<input type="date" id="sghAttTo" value="${ymdL(t2)}"></label>
    <label>事業<select id="sghAttBiz"><option value="seikatsu">生活介護</option><option value="houkago">放課後デイ（りんく・ぷれいす）</option></select></label>
    <p class="err" id="sghAttMsg"></p>
    <button class="go" id="sghAttGo" data-att-go>Excelで出す</button><button class="go" style="background:#eef3f1;color:#18201d" id="sghAttClose">閉じる</button></div>`);
  document.getElementById("sghAttClose").onclick = hideOverlay;
  document.getElementById("sghAttGo").onclick = async () => {
    const msg = document.getElementById("sghAttMsg"), go = document.getElementById("sghAttGo");
    const from = document.getElementById("sghAttFrom").value, to = document.getElementById("sghAttTo").value, biz = document.getElementById("sghAttBiz").value;
    if (!from || !to || to < from) { msg.textContent = "はじめの日・おわりの日を選んでください（おわりの日は、はじめの日より後）"; return; }
    go.disabled = true; msg.textContent = "集めています…（長い期間だと少し時間がかかります）";
    try {
      const [r, X] = await Promise.all([call("sg.attendance", { from, to, biz }), loadExcelJs()]);
      const wb = buildAttendanceWb(X, r), buf = await wb.xlsx.writeBuffer();
      await downloadsShim.save({ filename: `出欠一覧_${biz === "houkago" ? "放課後デイ" : "生活介護"}_${from}〜${to}.xlsx`, data: new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) });
      msg.textContent = "出しました。";
    } catch (e) { msg.textContent = (e && e.message) || "出せませんでした"; }
    go.disabled = false;
  };
}
/* 📝 申請もれのお知らせ（2026-12-09 依頼者「残業や有給申請がある場合、別から持ってきたデータ読み込ませて、個人ごとに通知」「ほかのシステムから出したExcel・CSV」「有給申請されていません・残業申請されていませんを本人に」）
   ファイルはこの端末の中で読む（外へは送らない）→ 名前の列・日付の列・内容の列を選ぶ → 文の形「{日付} {内容}の申請がされていません」→ サーバーで名前を職員に合わせて確かめる（dry）→ 送る */
const RM_WD = ["日", "月", "火", "水", "木", "金", "土"];
function rmCellText(v) {
  if (v == null) return "";
  if (v instanceof Date) { const d = new Date(v.getTime() + v.getTimezoneOffset() * 6e4); return `${d.getMonth() + 1}/${d.getDate()}(${RM_WD[d.getDay()]})`; }   // Excelの日付（世界時で入っている）
  if (typeof v === "object") { if (v.richText) return v.richText.map((x) => x.text).join(""); if ("result" in v) return rmCellText(v.result); if (v.text) return String(v.text); return ""; }
  return String(v).trim();
}
function rmDate(t) {   // 「2026/12/05」「2026-12-05」「12/5」→「12/5(金)」（年が分かれば曜日も）
  const m = /^(?:(\d{4})[\/\-.年])?(\d{1,2})[\/\-.月](\d{1,2})日?/.exec(String(t || "").normalize("NFKC").trim());
  if (!m) return String(t || "").trim();
  const y = m[1] ? Number(m[1]) : null, mo = Number(m[2]), d = Number(m[3]);
  const w = /[（(]([日月火水木金土])[)）]/.exec(String(t));   // 曜日が付いていればそのまま（Excelの日付のセルは「12/10(木)」で来る）
  return y ? `${mo}/${d}(${RM_WD[new Date(y, mo - 1, d).getDay()]})` : w ? `${mo}/${d}(${w[1]})` : `${mo}/${d}`;
}
function rmCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  const t = String(text).replace(/^﻿/, "");
  const sep = (t.split("\n")[0].match(/\t/g) || []).length > (t.split("\n")[0].match(/,/g) || []).length ? "\t" : ",";
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true; else if (c === sep) { row.push(cur.trim()); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur.trim()); rows.push(row); row = []; cur = ""; } else cur += c;
  }
  if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
  return rows;
}
async function rmReadFile(f) {   // → [{name:シートの名前, rows}]（Excelはシートごと。2026-12-11 依頼者の「突合結果」は1枚目がサマリで、中身は②〜⑤のシート）
  const buf = await f.arrayBuffer();
  const clean = (rows) => rows.filter((r) => r.some((x) => String(x || "").trim()));
  if (/\.(xlsx|xlsm)$/i.test(f.name)) {
    const X = await loadExcelJs(), wb = new X.Workbook(); await wb.xlsx.load(buf);
    return wb.worksheets.map((ws) => { const rows = []; ws.eachRow({ includeEmpty: false }, (r) => { const a = []; for (let c = 1; c <= r.cellCount; c++) a.push(rmCellText(r.getCell(c).value)); rows.push(a); }); return { name: ws.name, rows: clean(rows) }; }).filter((x) => x.rows.length);
  }
  if (/\.xls$/i.test(f.name)) throw new Error("古い形のExcel（.xls）は読めません。Excelで開いて「名前を付けて保存」で .xlsx か CSV にしてください");
  let text; try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder("shift_jis").decode(buf); }   // 日本のシステムのCSVはShift_JISが多い
  return [{ name: f.name, rows: clean(rmCsv(text)) }];
}
const RM_NAME = /氏名|名前|職員名|担当者名|社員名|従業員|スタッフ/;
const RM_TPL_ASK = "{日付} {内容}の申請がされていません（{詳細}）", RM_TPL_SAY = "{日付} {内容}（{詳細}）";
const RM_ERRWORD = /なし|漏れ|打刻|空欄|エラー|の外|時間外|不能|連続|入れ違い|記入|判定/;
function rmHeadOf(rows) { return Math.max(0, rows.slice(0, 10).findIndex((r) => r.some((h) => RM_NAME.test(String(h || "")) || /職員|社員|従業員/.test(String(h || ""))))); }
function rmAuto(sh, head) {   // 見出しから 名前・日付・内容・詳細の列とお知らせの文を選ぶ
  const hd = (sh.rows[head] || []).map((h) => String(h || "").trim());
  const find = (res, not) => { for (const re of res) { const i = hd.findIndex((h, j) => re.test(h) && !(not || []).includes(j)); if (i >= 0) return i; } return -1; };
  const ni = find([RM_NAME]), di = find([/日付|年月日|^日$|対象日|勤務日/], [ni]);
  const ki = find([/不足.*申請/, /エラー種別/, /^種別$/, /状況/, /区分$/, /種別|種類/, /^内容$/, /申請|項目|勤怠|内容/], [ni, di]);
  const xi = find([/不足時間/, /^内容$/, /詳細|備考/], [ni, di, ki]);
  const vals = sh.rows.slice(head + 1).map((r) => String(r[ki] || "")).filter(Boolean);
  const say = ki >= 0 && vals.length && vals.filter((v) => RM_ERRWORD.test(v) || v.length > 12).length * 2 > vals.length;   // 中身が「打刻なし」などの文ならそのまま、「有給」「残業」なら「…の申請がされていません」
  return { head, ni: Math.max(0, ni), di, ki, xi, tpl: say ? RM_TPL_SAY : RM_TPL_ASK, hasName: ni >= 0 };
}
function rmText(tpl, date, kind, det) {
  return tpl.replace(/\{日付\}/g, date).replace(/\{内容\}/g, kind).replace(/\{詳細\}/g, det).replace(/[（(]\s*[）)]/g, "").replace(/\s+/g, " ").trim();
}
function showRemind() {
  const st = { sheets: [], file: "" };
  showOverlay(`<div class="sgh-card" data-remind><h1>📝 申請もれのお知らせ</h1>
    <p>ほかのシステムから出したExcel・CSV（勤務のエラー表など）を読み込んで、<b>「残業の申請がされていません」「打刻なし」</b>などのお知らせを、<b>その職員のスマホにだけ</b>送ります。ファイルはこの端末の中で読みます（外へは送りません）。</p>
    <label>ファイル（Excel .xlsx・CSV）<input type="file" id="sghRmFile" accept=".xlsx,.xlsm,.csv,.txt,.tsv" data-rm-file></label>
    <div id="sghRmCols"></div><div id="sghRmOut"></div><p class="err" id="sghRmMsg"></p>
    <button class="go" style="background:#eef3f1;color:#18201d" id="sghRmClose">閉じる</button></div>`);
  const $ = (id) => document.getElementById(id), msg = (t) => { $("sghRmMsg").textContent = t || ""; };
  $("sghRmClose").onclick = hideOverlay;
  const rowsOf = (sh) => sh.rows.slice(sh.head + 1);
  const items = () => {
    const out = [], seen = new Set();
    st.sheets.filter((sh) => sh.on).forEach((sh) => rowsOf(sh).forEach((r) => {
      const name = String(r[sh.ni] || "").trim(); if (!name) return;
      const text = rmText(sh.tpl || RM_TPL_ASK, sh.di >= 0 ? rmDate(r[sh.di]) : "", sh.ki >= 0 ? String(r[sh.ki] || "").trim() : "", sh.xi >= 0 ? String(r[sh.xi] || "").trim() : "");
      const k = name + "\u0001" + text; if (!text || seen.has(k)) return; seen.add(k); out.push({ name, text });   // 同じ行が何度も出る表（③など）は1つに
    }));
    return out;
  };
  const cols = () => {
    const multi = st.sheets.length > 1;
    const block = (sh, si) => {
      const hd = (sh.rows[sh.head] || []).map((h, i) => String(h || "").trim() || `${i + 1}列目`);
      const opt = (sel, none) => (none ? `<option value="-1">（使わない）</option>` : "") + hd.map((h, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${esc(h)}</option>`).join("");
      const n = rowsOf(sh).length, named = rowsOf(sh).filter((r) => String(r[sh.ni] || "").trim()).length;
      return `<div class="sgh-rm-sheet${sh.on ? "" : " off"}" data-rm-sheetbox="${esc(sh.name)}">
        ${multi ? `<label class="sgh-rm-sh"><input type="checkbox" data-rm-sheet="${si}"${sh.on ? " checked" : ""}> <b>${esc(sh.name)}</b> <small>${n}行${sh.hasName ? "" : "・名前の列が見つかりません"}</small></label>` : ""}
        ${sh.on ? `<label>見出しの行<select data-rm-head="${si}">${sh.rows.slice(0, 10).map((r, i) => `<option value="${i}"${i === sh.head ? " selected" : ""}>${i + 1}行目：${esc(r.filter(Boolean).slice(0, 4).join("｜").slice(0, 40))}</option>`).join("")}</select></label>
        <div class="sgh-rm-row"><label>名前の列<select data-rm-name data-rm-c="ni:${si}">${opt(sh.ni)}</select></label><label>日付の列<select data-rm-date data-rm-c="di:${si}">${opt(sh.di, true)}</select></label><label>内容の列（有給・残業・エラーの種類など）<select data-rm-kind data-rm-c="ki:${si}">${opt(sh.ki, true)}</select></label><label>くわしく（{詳細}）<select data-rm-det data-rm-c="xi:${si}">${opt(sh.xi, true)}</select></label></div>
        <label>お知らせの文（{日付}・{内容}・{詳細} に列の中身が入ります）<input data-rm-tpl="${si}" value="${esc(sh.tpl)}"></label>
        ${n && !named ? `<p class="sgh-warn" data-rm-noname>⚠ 「${esc(hd[sh.ni] || "")}」の列に名前が入っていません。名前の入ったファイルを読み込んでください（名前の無い行は送りません）。</p>` : ""}` : ""}</div>`;
    };
    $("sghRmCols").innerHTML = `<p>「${esc(st.file)}」${multi ? `：シートが${st.sheets.length}枚あります。送るシートにチェックを付けてください（名前の列があるシートは最初から付いています）。1人1つのお知らせにまとめて送ります。` : `：${rowsOf(st.sheets[0]).length}行。見出しの行と、使う列を選んでください。`}</p>
      ${st.sheets.map(block).join("")}
      <p id="sghRmEx" data-rm-ex></p>
      <button class="go" id="sghRmCheck" data-rm-check>名前を確かめる</button>`;
    const ex = () => { const it = items(); $("sghRmEx").innerHTML = it.length ? `例：<b>${esc(it[0].name)}</b> さんに「${esc(it[0].text)}」（全部で ${it.length}件）` : "送る行がありません（シートのチェック・名前の列を確かめてください）"; $("sghRmOut").innerHTML = ""; };
    $("sghRmCols").querySelectorAll("[data-rm-c]").forEach((el) => { el.onchange = () => { const [k, si] = el.dataset.rmC.split(":"); st.sheets[Number(si)][k] = Number(el.value); ex(); }; });
    $("sghRmCols").querySelectorAll("[data-rm-tpl]").forEach((el) => { el.oninput = () => { st.sheets[Number(el.dataset.rmTpl)].tpl = el.value; ex(); }; });
    $("sghRmCols").querySelectorAll("[data-rm-head]").forEach((el) => { el.onchange = () => { const sh = st.sheets[Number(el.dataset.rmHead)]; Object.assign(sh, rmAuto(sh, Number(el.value)), { on: true }); cols(); }; });
    $("sghRmCols").querySelectorAll("[data-rm-sheet]").forEach((el) => { el.onchange = () => { st.sheets[Number(el.dataset.rmSheet)].on = el.checked; cols(); }; });
    $("sghRmCheck").onclick = check; ex();
  };
  const check = async () => {
    const it = items(); if (!it.length) { msg("送る行がありません"); return; }
    msg("名前を確かめています…"); $("sghRmCheck").disabled = true;
    try {
      const r = await call("push.remind", { items: it, dry: true }); msg("");
      const ps = r.people || [];
      $("sghRmOut").innerHTML = `${r.entry ? "" : `<p class="sgh-warn">⚠ スマホへの通知が使えるようになっていません（「設定」シートB7の入口のページ）。</p>`}
        <p><b>${ps.length}人</b>に送ります。送らない人はチェックを外してください。</p>
        <div class="sgh-rm-list" data-rm-list>${ps.map((p, i) => `<label class="sgh-rm-p" data-rm-person="${esc(p.name)}"><input type="checkbox" checked data-rm-i="${i}"><span><b>${esc(p.name)}</b> <small>${p.texts.length}件</small>${p.devices ? "" : ` <span class="sgh-rm-nodev" data-rm-nodev>※通知を受け取る設定をしていないので届きません（直接伝えてください）</span>`}<br><small>${p.texts.map(esc).join("<br>")}</small></span></label>`).join("")}</div>
        ${(r.miss || []).length ? `<div class="sgh-rm-miss" data-rm-miss>名前が合わず送れない行 ${r.miss.length}件：<br>${r.miss.slice(0, 30).map((m) => `${esc(m.name)}「${esc(m.text)}」— ${esc(m.why)}`).join("<br>")}${r.miss.length > 30 ? "<br>…" : ""}</div>` : ""}
        <button class="go" id="sghRmSend" data-rm-send>チェックした人に送る</button>`;
      $("sghRmSend").onclick = async () => {
        const pick = [...document.querySelectorAll("[data-rm-i]")].filter((c) => c.checked).map((c) => ps[Number(c.dataset.rmI)]);
        if (!pick.length) { msg("送る人がいません"); return; }
        $("sghRmSend").disabled = true; msg("送っています…");
        try {
          const s2 = await call("push.remind", { items: pick.flatMap((p) => (p.idx || []).map((j) => it[j])) });
          const no = (s2.people || []).filter((p) => !p.sent).map((p) => p.name);
          msg(""); $("sghRmOut").insertAdjacentHTML("beforeend", `<p data-rm-done><b>送りました：${s2.got || 0}人</b>（端末 ${s2.sent || 0}台）${no.length ? `<br>届かなかった人（通知を受け取る設定がない）：${no.map(esc).join("・")}` : ""}</p>`);
        } catch (e) { msg((e && e.message) || "送れませんでした"); $("sghRmSend").disabled = false; }
      };
    } catch (e) { msg((e && e.message) || "確かめられませんでした"); }
    $("sghRmCheck").disabled = false;
  };
  $("sghRmFile").onchange = async () => {
    const f = $("sghRmFile").files[0]; if (!f) return;
    msg("読んでいます…"); $("sghRmCols").innerHTML = ""; $("sghRmOut").innerHTML = "";
    try {
      const sheets = (await rmReadFile(f)).filter((x) => x.rows.length >= 2);
      if (!sheets.length) throw new Error("中身の行が見つかりません");
      st.sheets = sheets.map((sh) => { const a = rmAuto(sh, rmHeadOf(sh.rows)); return Object.assign(sh, a, { on: sheets.length === 1 || a.hasName }); });
      st.file = f.name; msg(""); cols();
    } catch (e) { msg((e && e.message) || "読めませんでした"); }
  };
}
const DEPT_ORD = ["嫁島", "津田", "川津", "あいのて", "リベ", "ぷれいす"];
const deptRank = (d) => { const i = DEPT_ORD.findIndex((x) => String(d || "").startsWith(x)); return i < 0 ? 99 : i; };
function buildAttendanceWb(ExcelJS, r) {
  const WDN = ["日", "月", "火", "水", "木", "金", "土"], wb = new ExcelJS.Workbook();
  const thin = { style: "thin", color: { argb: "FF9CA3AF" } }, bd = { top: thin, bottom: thin, left: thin, right: thin };
  const lab = (d) => { const x = new Date(d + "T00:00:00"); return `${x.getMonth() + 1}/${x.getDate()}(${WDN[x.getDay()]})`; };
  const sheet = (title, rows, isStaff) => {
    const ws = wb.addWorksheet(title, { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 }, views: [{ state: "frozen", xSplit: 2, ySplit: 2 }] });
    const n = r.dates.length;
    ws.getCell(1, 1).value = `${title}の出欠　${lab(r.from)}〜${lab(r.to)}（${r.biz === "houkago" ? "放課後デイ" : "生活介護"}）　○＝${isStaff ? "出勤" : "来る"}　休＝休み${isStaff ? "　公休＝固定休" : "　空き＝利用日でない"}`;
    ws.getCell(1, 1).font = { bold: true, size: 13 }; ws.mergeCells(1, 1, 1, Math.max(2, n + 2));
    const head = ["名前", "部署", ...r.dates.map(lab)];
    head.forEach((h, i) => { const c = ws.getCell(2, i + 1); c.value = h; c.font = { bold: true }; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; c.border = bd;
      const wd = i >= 2 ? new Date(r.dates[i - 2] + "T00:00:00").getDay() : -1; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: wd === 0 ? "FFFEE2E2" : wd === 6 ? "FFDBEAFE" : "FFF1F5F9" } }; });
    ws.getColumn(1).width = 12; ws.getColumn(2).width = 10; for (let i = 0; i < n; i++) ws.getColumn(i + 3).width = isStaff ? 9 : 6.5;
    const list = rows.slice().sort((a, b) => deptRank(a.dept) - deptRank(b.dept) || (isStaff ? (a.part ? 1 : 0) - (b.part ? 1 : 0) : 0));
    list.forEach((x, ri) => {
      const row = ri + 3; ws.getCell(row, 1).value = x.name; ws.getCell(row, 2).value = x.dept + (x.part ? "(パート)" : "");
      [1, 2].forEach((c) => { ws.getCell(row, c).border = bd; });
      r.dates.forEach((d, i) => { const v = (x.cells || {})[d] || "", c = ws.getCell(row, i + 3); c.value = v; c.border = bd; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; c.font = { size: v.length > 2 ? 8 : 11, bold: v === "休", color: { argb: v === "休" ? "FFB91C1C" : "FF18201D" } };
        if (v === "休") c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } }; else if (!v || v === "公休") c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } }; });
    });
    const sr = list.length + 3; ws.getCell(sr, 1).value = isStaff ? "出勤の人数" : "来る人数"; ws.getCell(sr, 1).font = { bold: true }; ws.mergeCells(sr, 1, sr, 2);
    r.dates.forEach((d, i) => { const c = ws.getCell(sr, i + 3); c.value = list.filter((x) => /^○/.test((x.cells || {})[d] || "")).length; c.font = { bold: true }; c.alignment = { horizontal: "center" }; c.border = bd; });
    const sr2 = sr + 1; ws.getCell(sr2, 1).value = "休みの人数"; ws.getCell(sr2, 1).font = { bold: true }; ws.mergeCells(sr2, 1, sr2, 2);
    r.dates.forEach((d, i) => { const c = ws.getCell(sr2, i + 3); c.value = list.filter((x) => ((x.cells || {})[d] || "") === "休").length; c.alignment = { horizontal: "center" }; c.border = bd; });
    ws.pageSetup.printTitlesRow = "1:2";
  };
  sheet("利用者", r.users || [], false); sheet("職員", r.staff || [], true);
  return wb;
}
async function showLog() {
  showOverlay(`<div class="sgh-card" style="width:min(900px,100%)"><h1>変更履歴</h1><div class="sgh-log" id="sghLog">読み込み中…</div><button class="go" id="sghClose">閉じる</button></div>`);
  document.getElementById("sghClose").onclick = hideOverlay;
  try {
    const rows = await call("log.list", 300);
    document.getElementById("sghLog").innerHTML = `<table>${rows.map((r) => `<tr><td>${esc(new Date(r.at).toLocaleString("ja-JP"))}</td><td>${esc(r.no)} ${esc(r.name)}</td><td>${esc(r.kind)}</td><td>${esc(r.target)}</td><td>${esc(r.detail)}</td></tr>`).join("")}</table><p>全件はスプレッドシートの「変更履歴」シートで見られます。</p>`;
  } catch (e) { document.getElementById("sghLog").textContent = (e && e.message) || "読み込めませんでした"; }
}
let tt; function toastHost(m) { let t = document.getElementById("sghToast"); if (!t) { t = document.createElement("div"); t.id = "sghToast"; t.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:70px;background:#18201d;color:#fff;padding:10px 16px;border-radius:8px;font:13px system-ui;z-index:6000"; document.body.appendChild(t); } t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 3000); }

/* ---------- 職員名簿（参加者の選択・名前の表示に使う） ---------- */
let directory = []; try { directory = JSON.parse(store.get(DK) || "[]"); } catch (e) {}
async function loadDirectory() { try { directory = await call("staff.list"); store.set(DK, JSON.stringify(directory)); } catch (e) {} }
function avatar(name, no) {
  const colors = ["#3f63cf", "#11897a", "#d0443a", "#b8901a", "#8352c9", "#c2410c", "#0e7490", "#4d7c0f"];
  let h = 0; for (const ch of String(no)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = colors[h % colors.length], ini = esc(String(name || "?").slice(0, 2));
  return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="20" fill="${c}"/><text x="20" y="25" font-size="14" text-anchor="middle" fill="#fff" font-family="sans-serif">${ini}</text></svg>`);
}
const prof = (no) => { const d = directory.find((x) => x.no === no); const name = d ? d.name : ""; return { id: no, name, avatarUrl: avatar(name || no, no), color: "#555", email: null, isMe: !!(me && me.no === no), guest: false }; };
const userShim = {
  id: async () => (me ? me.no : null), me: async () => Object.assign(prof(me && me.no), { canEdit: !!(me && me.admin), isOwner: false }),
  isOwner: async () => false, canEdit: async () => !!(me && me.admin), can: async () => true,
  profiles: async (ids) => Object.fromEntries([].concat(ids || []).map((id) => [id, prof(id)])),
  search: async (q) => { const s = String(q || "").trim(); return directory.filter((d) => !s || d.name.includes(s) || d.no.includes(s)).slice(0, 8).map((d) => prof(d.no)); },
};

/* ---------- 変更の確認（見ている間だけ。スマホは60秒、送迎表は20秒ごと） ---------- */
let calTok = null; const calSubs = new Set();
async function pollOnce() {
  if (!me || document.visibilityState === "hidden") return;
  let r = null;
  try { r = G.__sgkv && G.__sgkv.poll ? await G.__sgkv.poll() : await call("sync.poll", { keys: [] }); } catch (e) {}
  if (!r) return;
  if (r.cal !== calTok) for (const f of calSubs) { try { f(); } catch (e) {} }   // 最初の確認でも読み直す
  calTok = r.cal;
}
function startPolling(ms) { setInterval(pollOnce, ms); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pollOnce(); }); G.addEventListener("focus", pollOnce); G.addEventListener("online", pollOnce); }

/* ---------- 先読み（2026-11-27 依頼者「スマホでの表示時間を早くしてほしい」） ----------
   ログインの確認（auth.me）が終わるのを待たずに、ログインの鍵が分かった時点で最初の月の予定を読み始める（iPhoneのホーム画面から開くと毎回 確認→読む の順に待っていた）。
   先に読んだ分は最初の1回だけ使う（fetchDocs）。失敗したらふつうに読み直す */
let tokOk, tokenReady = new Promise((r) => { tokOk = r; });
const EARLY = new Map();
function prefetchDocs(q) {
  const k = q.col + "|" + q.from + "|" + q.to;
  // 失敗（ログインが使えないなど）は黙って捨て、あとでふつうに読む
  return tokenReady.then(() => { if (!EARLY.has(k)) EARLY.set(k, { at: Date.now(), p: rawCall("docs.query", [q]).catch(() => null) }); });
}
/* ---------- カレンダー用のデータ窓口（読み取りはサーバー、書込は操作単位でサーバーへ） ---------- */
function makeQuery(col, filters) {
  const range = () => { let from = "", to = ""; for (const [f, op, v] of filters) { if (op === ">=") from = from && from > v ? from : v; if (op === "<=") to = to < v ? to : v; } return { col, from, to }; };
  const local = (docs) => docs.filter((d) => filters.every(([f, op, v]) => op === ">=" ? d[f] >= v : op === "<=" ? d[f] <= v : op === "<" ? d[f] < v : op === "==" ? d[f] === v : true));
  const fetchDocs = async () => {
    const q = range(), k = q.col + "|" + q.from + "|" + q.to, e = EARLY.get(k); let raw = null;
    if (e) { EARLY.delete(k); if (Date.now() - e.at < 60000) { try { raw = await e.p; } catch (x) { raw = null; } } }   // 先に読んだ分（1分以内）
    if (!raw) raw = await call("docs.query", q);
    return local(raw).map((d, i) => ({ id: String(i), exists: true, data: () => d, metadata: {} }));
  };
  return {
    where: (f, op, v) => makeQuery(col, filters.concat([[f, op, v]])), orderBy() { return this; }, limit() { return this; },
    get: async () => { const docs = await fetchDocs(); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: {} }; },
    onSnapshot(next, error) {
      let alive = true;
      const run = async () => { try { const docs = await fetchDocs(); if (alive) next({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }); } catch (e) { if (alive && e && e.code === "auth") return; } };
      run(); calSubs.add(run);
      return () => { alive = false; calSubs.delete(run); };
    },
  };
}
const dbShim = {
  collection: (c) => makeQuery(c, []),
  doc: (path) => ({
    get: async () => { const r = await call("docs.get", path); return { exists: r.exists, data: () => r.data, metadata: {} }; },
    onSnapshot(next) { let alive = true; const run = async () => { try { const r = await call("docs.get", path); if (alive) next({ exists: r.exists, data: () => r.data, metadata: {} }); } catch (e) {} }; run(); calSubs.add(run); return () => { alive = false; calSubs.delete(run); }; },
    collection: () => makeQuery("none", []),
  }),
};
const downloadsShim = {
  save: async ({ filename, data }) => {
    const blob = data instanceof Blob ? data : new Blob([data]);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000); return { status: "saved" };
  },
};
const sampleShim = Object.assign(async (input, opts) => {
  const msgs = typeof input === "string" ? [{ role: "user", content: input }] : input;
  return call("ai.messages", { messages: msgs, system: (opts && opts.system) || "", maxTokens: (opts && opts.maxTokens) || 4000 });
}, { limits: async () => ({ images: false }) });
G.claude = { use: async (n) => { await ready; return { db: dbShim, user: userShim, downloads: downloadsShim, sample: sampleShim }[n] || null; } };

G.SGHost = { ready, call, store, loadExcelJs, get me() { return me; }, edition: ED, wrap: WRAP, get base() { return BASE; }, url, onLogin: (f) => listeners.add(f), startPolling, pollOnce, prefetchDocs, refreshCalendar: () => Promise.all([...calSubs].map((f) => f())), runOp: async (op) => { const r = await call("cal.apply", op); if (r && r.status === "ok") { let done = false; try { done = !!(r.docs && r.docs.length && G.__calPatch && G.__calPatch(r.docs)); } catch (e) {} if (!done) { try { await Promise.all([...calSubs].map((f) => f())); } catch (e) {} } } return r; }, toast: toastHost, directory: () => directory, loadDirectory };

/* ---------- 起動：保存済みのログインがあれば、通信できなくてもそのまま使える（未送信は端末に保存） ---------- */
function boot() {
  if (token) tokOk();   // 端末・鍵のアドレスにログインがあれば、確認を待たずに先読みを始める
  if (token && me && !me.mustChange) { done(); call("auth.me").then((m) => setMe(Object.assign({}, m))).catch(() => {}); }
  else if (token && !me && token === KEY) {   // 鍵のアドレスで開いた（端末にログインの記録が無い）：鍵でログインできるか聞く
    call("auth.me").then((m) => { store.set(TK, token); setMe(Object.assign({}, m)); if (m.mustChange) askNewPin(true); else done(); })
      .catch(() => {
        const msg = "このアドレスのログインは使えなくなっています（ログアウト・暗証番号の変更など）。職員番号と暗証番号でログインしてください。";
        if (OLD_TK && OLD_TK !== KEY) { token = OLD_TK; call("auth.me").then((m) => { setMe(Object.assign({}, m)); if (m.mustChange) askNewPin(true); else done(); }).catch(() => { token = ""; needLogin(msg); }); }   // 端末に前のログインがあればそれで
        else { token = ""; needLogin(msg); }
      });
  }
  else if (token && me && me.mustChange) askNewPin(true);
  else if (!token && WRAP) {   // 入口のページに覚えたログインがあれば、それで（1.5秒待って返事が無ければふつうのログイン）
    new Promise((res) => { tokWait = res; try { G.top.postMessage({ sg: "need-token" }, WRAP); } catch (e) { res(""); } setTimeout(() => { if (tokWait === res) { tokWait = null; res(""); } }, 1500); })
      .then((t) => {
        if (!t) return needLogin();
        token = t; tokOk();   // 入口のページに覚えたログイン：確認（auth.me）と同時に先読み
        call("auth.me").then((m) => { store.set(TK, token); setMe(Object.assign({}, m)); if (m.mustChange) askNewPin(true); else done(); })
          .catch(() => { token = ""; try { G.top.postMessage({ sg: "keep-token-clear" }, WRAP); } catch (e) {} needLogin(); });
      });
  }
  else needLogin();
}
/* 時刻の欄は全角で打っても半角の「9:00」に直す（2026-11-27 依頼者「時刻の入力を送迎表の職員の時間変更などもすべて9:00みたいに打てるように。毎回全角で打って、半角に直して打ち直すのがめんどくさい」）。
   打ち終わったとき（欄を出る・Enter）に直す（変換の途中では直さない）。どの画面（送迎表・カレンダー・シフト表）の文字の欄でも。
   時刻の欄（見本が「8:30」のような欄・data-time）では「900」「0900」「9時」「9時30分」「9」「9.30」も 9:00・9:30 に。ほかの欄は全角の「９：００」だけ直す */
const Z2H = (s) => String(s).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[：︰﹕]/g, ":").replace(/[．。]/g, ".").replace(/[\s　]/g, "");
function timeFix(raw, timeish) {
  raw = String(raw == null ? "" : raw); if (!raw || /^\d{1,2}:\d{2}$/.test(raw)) return null;
  const s = Z2H(raw); let m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m && timeish) m = /^(\d{1,2})[.;](\d{2})$/.exec(s) || /^(\d{1,2})時(\d{1,2})分?$/.exec(s) || /^(\d{1,2})(\d{2})$/.exec(s) || ((m = /^(\d{1,2})時?$/.exec(s)) ? [m[0], m[1], "0"] : null);
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]); if (h > 24 || mi > 59) return null;
  const out = h + ":" + String(mi).padStart(2, "0"); return out === raw ? null : out;
}
const isTimeish = (el) => el.hasAttribute("data-time") || /\d{1,2}[:：]\d{2}/.test(el.getAttribute("placeholder") || "");
function fixTimeInput(el) {
  if (!el || el.tagName !== "INPUT" || (el.type && el.type !== "text" && el.type !== "search") || el.readOnly || el.disabled) return;
  const v = timeFix(el.value, isTimeish(el)); if (v == null) return;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, v);   // React の欄にも届くように
  el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
}
document.addEventListener("focusout", (e) => fixTimeInput(e.target), true);
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) fixTimeInput(e.target); }, true);
G.SGTime = { fix: timeFix };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})(typeof globalThis !== "undefined" ? globalThis : this);
