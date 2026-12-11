/* 文字から予定を読む（2026-12-04 依頼者「画像やテキストから文言を読んで、カレンダーに予定を入れる機能」「名前とかも入るからAIに読み込ませるのは嫌」）
   画面（gas/calendar_app.js の「📝 文字・画像から予定を入れる」）とテスト（test-import.js）で同じコード。外へは何も送らない（端末の中だけで読む）。
   parse(text, {base:"YYYY-MM-DD", staff:[名前], users:[名前], kids:[名前], noRide:{meet:[理由],send:[理由]}})
   → [{line, label, date, endDate, start, end, staff:[], users:[], w:{入力欄の値}, title, err, guessDate}]
   1行に1つの予定（「12/5」だけの行はそのあとの行の日付）。名前が2人以上なら1人ずつの予定。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.SGImport = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const valid = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d; };
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); const x = new Date(y, m - 1, d + n); return ymd(x.getFullYear(), x.getMonth() + 1, x.getDate()); };
  const diffDays = (a, b) => { const p = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(a) - p(b)) / 864e5); };

  /* 全角→半角・区切りをそろえる。画像から読んだ文字（日本語の字のあいだに空白が入る）は ocr=true で空白を詰める */
  function norm(s, ocr) {
    let t = String(s || "").replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, " ");
    t = t.replace(/[～〜~―−‐–—]/g, "〜").replace(/：/g, ":");
    if (ocr) {
      const J = "[\\u3040-\\u30FF\\u3400-\\u9FFF々〜・()（）]";
      for (let i = 0; i < 3; i++) t = t.replace(new RegExp(`(${J}) +(?=${J})`, "g"), "$1").replace(new RegExp(`(\\d) +(?=[:/月時分])`, "g"), "$1").replace(new RegExp(`([:/月]) +(?=\\d)`, "g"), "$1").replace(/(\d) +(?=日(?![\u3040-\u30FF\u3400-\u9FFF]))/g, "$1");
      t = t.replace(/(\d)\s*[.,]\s*(\d{2})(?!\d)/g, "$1:$2").replace(/\b([AaPp])\s+([Mm])\b/g, "$1$2").replace(/(\d)\s+(\d)(?=\s*[:時])/g, "$1$2");   // 9.00 → 9:00（読み違い）
    }
    return t;
  }
  const hm = (h, m) => { h = Number(h); m = Number(m || 0); return h >= 0 && h <= 24 && m >= 0 && m < 60 ? `${pad(h)}:${pad(m)}` : ""; };

  /* 日付：2026/12/5・2026年12月5日・12/5・12月5日・5日。範囲「12/5〜12/7」「12/5〜7日」「12/5〜7」 */
  const DATE_RE = /(?:(\d{4})\s*[\/年.-]\s*)?(\d{1,2})\s*[\/月]\s*(\d{1,2})(?:日|(?=\s*日(?![぀-ヿ㐀-鿿]))\s*日)?|(?<![\d:\/])(\d{1,2})\s*日(?![本曜])/g;
  function yearFor(m, d, base) {
    const by = Number(base.slice(0, 4));
    for (const y of [by, by + 1, by - 1]) if (valid(y, m, d)) { const s = ymd(y, m, d), k = diffDays(s, base); if (k >= -120 && k <= 245) return y; }
    return valid(by, m, d) ? by : 0;
  }
  function findDates(t, ctx) {
    const out = [];
    DATE_RE.lastIndex = 0; let m;
    while ((m = DATE_RE.exec(t))) {
      let y, mo, d;
      if (m[4]) { const b = ctx.cur || ctx.base; y = Number(b.slice(0, 4)); mo = Number(b.slice(5, 7)); d = Number(m[4]); if (!valid(y, mo, d)) continue; if (!ctx.cur && diffDays(ymd(y, mo, d), b) < -120) { const n = new Date(y, mo, d); y = n.getFullYear(); mo = n.getMonth() + 1; } }
      else { mo = Number(m[2]); d = Number(m[3]); y = m[1] ? Number(m[1]) : yearFor(mo, d, ctx.base); if (!(mo >= 1 && mo <= 12) || !y || !valid(y, mo, d)) continue; }
      // 「9/30」のような時刻とまぎらわしいもの（12/5 の 5 が 30 を超えないなど）はそのまま
      out.push({ s: ymd(y, mo, d), i: m.index, n: m[0].length });
    }
    return out;
  }
  // 日付のすぐあとの「〜7」「〜7日」（月を書かない終わりの日）
  function tailDay(t, after, start) {
    const m = /^\s*(?:\([^)]{0,3}\)|（[^）]{0,3}）)?\s*〜\s*(\d{1,2})\s*日?(?![:\d\/月時])/.exec(t.slice(after));
    if (!m) return null;
    const [y, mo] = start.split("-").map(Number); let d = Number(m[1]), yy = y, mm = mo;
    if (d < Number(start.slice(8))) { mm++; if (mm > 12) { mm = 1; yy++; } }
    return valid(yy, mm, d) ? { s: ymd(yy, mm, d), n: m[0].length } : null;
  }

  /* 時刻：9:00・9時・9時半・9時30分・午後3時。範囲「9:00〜12:00」 */
  const TIME_RE = /(午前|午後|AM|PM|am|pm)?\s*(\d{1,2})\s*(?::\s*(\d{2})|時\s*(?:(半)|(\d{1,2})\s*分)?)/g;
  function findTimes(t) {
    const out = []; TIME_RE.lastIndex = 0; let m;
    while ((m = TIME_RE.exec(t))) {
      let h = Number(m[2]); const mi = m[4] ? 30 : Number(m[3] || m[5] || 0);
      if (/午後|PM|pm/.test(m[1] || "") && h < 12) h += 12;
      const v = hm(h, mi); if (!v) continue;
      out.push({ v, i: m.index, n: m[0].length, ampm: !!m[1] });
    }
    return out;
  }

  /* 名前：長い名前から。名字だけで1人に決まるときは名字でも（「橋本」→「橋本 太郎」）。「さん」は外す */
  function nameIndex(list) {
    const full = [...new Set((list || []).map((x) => String(x || "").trim()).filter(Boolean))];
    const keys = new Map();
    for (const n of full) { keys.set(n, n); const sp = n.replace(/\s+/g, ""); if (sp !== n) keys.set(sp, n); }
    const sur = new Map();
    for (const n of full) { const s = n.split(/\s+/)[0]; if (s !== n && s.length >= 1) sur.set(s, sur.has(s) && sur.get(s) !== n ? null : n); }
    for (const [s, n] of sur) if (n && !keys.has(s)) keys.set(s, n);
    return [...keys.entries()].sort((a, b) => b[0].length - a[0].length);
  }
  function findNames(t, idx, used) {
    const out = [];
    for (const [k, n] of idx) {
      if (k.length < 1) continue;
      let from = 0, p;
      while ((p = t.indexOf(k, from)) >= 0) {
        from = p + k.length;
        let clash = false; for (let i = p; i < p + k.length; i++) if (used[i]) { clash = true; break; }
        if (clash) continue;
        // 1文字の名前は、前後が漢字のときは言葉の一部とみなす（「森」→「森林」など）
        if (k.length === 1 && (/[\u3400-\u9FFF]/.test(t[p - 1] || "") || /[\u3400-\u9FFF]/.test(t[p + 1] || ""))) continue;
        for (let i = p; i < p + k.length; i++) used[i] = 1;
        if (!out.some((o) => o.name === n)) out.push({ name: n, i: p });
      }
    }
    return out.sort((a, b) => a.i - b.i).map((o) => o.name);
  }

  const has = (t, re) => re.test(t);
  function parse(text, opt) {
    opt = opt || {};
    const base = /^\d{4}-\d{2}-\d{2}$/.test(opt.base || "") ? opt.base : (() => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); })();
    const SI = nameIndex(opt.staff), UI = nameIndex([...(opt.users || []), ...(opt.kids || [])]);
    const nrM = (opt.noRide && opt.noRide.meet) || ["家族送り", "受診後送り"], nrS = (opt.noRide && opt.noRide.send) || ["家族迎え"];
    const ctx = { base, cur: "" };
    const out = [];
    const lines = norm(text, opt.ocr).split(/\r?\n|。/);
    for (const raw of lines) {
      let t = raw.replace(/^[\s・●○◆■□▼▽★☆*\-–>]+/, "").replace(/\s+$/, "");
      if (!t.trim()) continue;
      // 日付
      const ds = findDates(t, ctx);
      let date = "", endDate = "";
      const cut = [];
      if (ds.length) {
        date = ds[0].s; cut.push([ds[0].i, ds[0].n]);
        const tail = tailDay(t, ds[0].i + ds[0].n, date);
        if (tail) { endDate = tail.s; cut.push([ds[0].i + ds[0].n, tail.n]); }
        else if (ds[1] && /^\s*(?:\([^)]{0,3}\)|（[^）]{0,3}）)?\s*〜\s*$/.test(t.slice(ds[0].i + ds[0].n, ds[1].i))) { endDate = ds[1].s; cut.push([ds[0].i + ds[0].n, ds[1].i - ds[0].i - ds[0].n + ds[1].n]); }
      }
      let rest = t;
      for (const [i, n] of cut.sort((a, b) => b[0] - a[0])) rest = rest.slice(0, i) + " ".repeat(n) + rest.slice(i + n);
      rest = rest.replace(/[(（]\s*[月火水木金土日祝]\s*(?:・\s*祝)?\s*[)）]|[月火水木金土日]曜日?/g, (s) => " ".repeat(s.length));
      if (date) ctx.cur = date;
      // 日付だけの行（見出し）は、そのあとの行の日付
      if (date && !rest.replace(/[\s:、,.\-〜]/g, "")) continue;
      const guessDate = !date && !ctx.cur;
      if (!date) date = ctx.cur || base;
      if (!endDate || endDate < date) endDate = date;
      // 時刻
      const ts = findTimes(rest);
      let body = rest;
      for (const x of ts.slice().reverse()) body = body.slice(0, x.i) + " ".repeat(x.n) + body.slice(x.i + x.n);
      const t1 = ts[0] ? ts[0].v : "", t2 = ts[1] ? ts[1].v : "";
      // 名前（職員と利用者で同じ名前の人がいれば、欠席・送迎・ヘルプなら利用者、ほかは職員）
      const used = [];
      const userKw = /欠席|ヘルプ|迎え|送り|迎|送|利用日外|モニタリング|支援会議|認定調査|移動支援|面談|リベルタ|いきいき|来所|入浴/.test(body);
      let staff, users;
      if (userKw && !/休日出勤|休出|遅刻|早退|出勤/.test(body)) { users = findNames(body, UI, used); staff = findNames(body, SI, used); }
      else { staff = findNames(body, SI, used); users = findNames(body, UI, used); }
      // 名前の部分を外した残り（その他の予定の題名に使う）
      let words = body; for (let i = 0; i < words.length; i++) if (used[i]) words = words.slice(0, i) + " " + words.slice(i + 1);
      words = words.replace(/さん|様|君|くん|ちゃん/g, " ").replace(/[、,・\s]+/g, " ").replace(/〜/g, " ").replace(/\s+/g, " ").trim();
      const item = (o) => Object.assign({ line: raw.trim(), date, endDate, start: "", end: "", staff: [], users: [], w: {}, title: "", err: "", warn: "", guessDate }, o);
      const per = (list, f) => { if (!list.length) return; for (const n of list) out.push(f(n)); };
      const am = /AM|午前|ＡＭ/.test(body) && !(ts[0] && ts[0].ampm), pm = /PM|午後|ＰＭ/.test(body) && !(ts[0] && ts[0].ampm);
      const nrHit = (list) => list.slice().sort((a, b) => b.length - a.length).find((r) => body.replace(/\s/g, "").includes(r));

      if (/ヘルプ\s*(キャンセル|取消|取り消し|なし|無し|中止)/.test(body)) {
        if (!users.length) { out.push(item({ label: "hcancel", err: "利用者の名前が見つかりません" })); continue; }
        per(users, (n) => item({ label: "hcancel", users: [n], w: ts.length ? { hcM: "pick", hcSel: ts.map((x) => x.v) } : { hcM: "all" } }));
        continue;
      }
      if (/ヘルプ/.test(body)) {
        if (!users.length) { out.push(item({ label: "help", err: "利用者の名前が見つかりません", staff })); continue; }
        per(users, (n) => item({ label: "help", users: [n], staff, start: t1, end: t2, w: t2 ? { hdur: "end", hend: t2 } : { hdur: "60" }, err: t1 ? "" : "ヘルプの時刻が見つかりません" }));
        continue;
      }
      if (/休日出勤|休出/.test(body)) {
        if (!staff.length) { out.push(item({ label: "hwork", err: "職員の名前が見つかりません" })); continue; }
        per(staff, (n) => item({ label: "hwork", staff: [n], start: t1, end: t2, w: { shuku: /宿直/.test(body) }, err: t1 && t2 ? "" : "出勤・退勤の時刻が見つかりません（9:00〜18:00 のように書いてください）" }));
        continue;
      }
      if (/遅刻|(?:\d|時|分)\s*出勤|出社/.test(rest) && staff.length && !/時間変更/.test(body)) {
        per(staff, (n) => item({ label: "late", staff: [n], w: t1 ? { lt: t1, ltm: "time" } : { ltm: "tbd", ltr: words.replace(/遅刻|出勤|出社|後/g, "").trim() } }));
        continue;
      }
      if (/早退|早上がり/.test(body) && staff.length) {
        per(staff, (n) => item({ label: "early", staff: [n], w: { et: t1 }, err: t1 ? "" : "早退の時刻が見つかりません" }));
        continue;
      }
      const PLAN = [["monitor", /モニタリング|ﾓﾆﾀﾘﾝｸﾞ|モニタ/], ["shien", /支援会議|担当者会議/], ["nintei", /認定調査/], ["idou", /移動支援/], ["mendan", /面談/]].find(([, re]) => re.test(body));
      if (PLAN) {
        if (!users.length) { out.push(item({ label: PLAN[0], err: "利用者の名前が見つかりません", staff })); continue; }
        per(users, (n) => item({ label: PLAN[0], users: [n], staff, start: t1 || "10:00", end: t2 || "", warn: t1 ? "" : "時刻が書いていないので 10:00 にしました" }));
        continue;
      }
      if (/利用日外|臨時利用|追加利用/.test(body) && users.length) { per(users, (n) => item({ label: "extra", users: [n] })); continue; }
      // 送迎：家族送り・受診後送り（迎えなし）／家族迎え（送りなし）／迎え 9:30・送り 16:00
      const nm = nrHit(nrM), ns = nrHit(nrS);
      const strip = (r) => (r ? body.split(r).join(" ") : body);
      const hasMeet = /迎/.test(strip(ns)), hasSend = /送/.test(strip(nm));
      if ((nm || ns || /迎え|送り|来所/.test(body)) && users.length && !/欠席/.test(body)) {
        // 迎えと送りの時刻：「迎え9:00 送り16:00」の順番どおり
        const iM = strip(ns).search(/迎/), iS = strip(nm).search(/送/);
        const tAfter = (i) => { if (i < 0) return ""; const x = ts.find((z) => z.i >= i) || ts.slice().reverse().find((z) => z.i < i); return x ? x.v : ""; };
        const w = { meetM: "same", sendM: "same" };
        if (nm) { w.meetM = "r:" + nm; const x = ts.find((z) => z.i > body.indexOf(nm.slice(0, 2))); if (x) w.nrmt = x.v; }
        else if (/受診後来所|受診後に来所|受診後/.test(body)) { w.meetM = "r:" + (nrM.find((r) => /受診/.test(r)) || "受診後送り"); }
        else if (hasMeet && iM >= 0) { const v = ts.length === 1 && iS >= 0 && !ns ? (iM < iS ? ts[0].v : "") : tAfter(iM); if (v) { w.meetM = "time"; w.meet = v; } }
        if (ns) { w.sendM = "r:" + ns; const x = ts.find((z) => z.i > body.indexOf(ns.slice(0, 2))); if (x) w.nrst = x.v; }
        else if (hasSend && iS >= 0) { const v = ts.length === 1 && iM >= 0 && !nm ? (iS < iM ? ts[0].v : "") : (ts.length >= 2 && iM >= 0 && !nm ? ts[iS > iM ? 1 : 0].v : tAfter(iS)); if (v) { w.sendM = "time"; w.send = v; } }
        const m = w.meetM !== "same", s = w.sendM !== "same";
        if (m || s) { per(users, (n) => item({ label: m ? "ride" : "rsend", users: [n], w: Object.assign({}, w, { rideBoth: m && s }) })); continue; }
      }
      // 休み
      if (/休み|休暇|有休|有給|欠席|お休|公休|休$|休\s|年休|半休|AM休|PM休/.test(body.replace(/休日出勤|休出/g, ""))) {
        const absentUser = /欠席/.test(body) || (!staff.length && users.length);
        if (absentUser && users.length) {
          const reason = (/体調不良|発熱|熱|風邪/.test(body) ? "体調不良" : /受診|通院|病院/.test(body) ? "受診" : /ショート/.test(body) ? "ショートステイ" : /家族|用事/.test(body) ? "家族の用事" : "");
          per(users, (n) => item({ label: "user", users: [n], w: { reason } })); continue;
        }
        if (staff.length) {
          const leave = am ? "am" : pm ? "pm" : /中抜け/.test(body) && t1 && t2 ? "naka" : /時間休/.test(body) && t1 && t2 ? "hours" : "day";
          per(staff, (n) => item({ label: "leave", staff: [n], start: leave === "naka" || leave === "hours" ? t1 : "", end: leave === "naka" || leave === "hours" ? t2 : "", w: { leave, toku: /忌引|特別休暇|育休|産休/.test(body), tokuK: (body.match(/忌引|育休|産休/) || [""])[0] } }));
          continue;
        }
        out.push(item({ label: "leave", err: "職員・利用者の名前が見つかりません" })); continue;
      }
      if (/時間変更|勤務変更|出勤|退勤/.test(body) && staff.length && (t1 || t2)) {
        per(staff, (n) => item({ label: "shift", staff: [n], w: Object.assign({ wsM: "same", weM: "same" }, /退勤/.test(body) && !/出勤/.test(body) ? { weM: "time", wend: t1 } : { wsM: t1 ? "time" : "same", wstart: t1, weM: t2 ? "time" : "same", wend: t2 }) }));
        continue;
      }
      // そのほか：職員がいれば職員その他、利用者がいれば利用者その他、だれもいなければその他予定
      const title = words || "予定";
      if (staff.length && !users.length) { per(staff, (n) => item({ label: "sother", staff: [n], title, start: t1, end: t2 })); continue; }
      if (users.length) { per(users, (n) => item({ label: "uother", users: [n], staff, title, start: t1, end: t2 })); continue; }
      if (!words.replace(/[\s\d:]/g, "")) { out.push(item({ label: "other", err: "読み取れませんでした" })); continue; }
      out.push(item({ label: "other", title, start: t1, end: t2 }));
    }
    return out;
  }
  return { parse, norm, findDates, findTimes };
});
