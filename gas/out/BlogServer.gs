/* ================= ブログ当番（?page=blog。2026-12-25 依頼者「出勤簿を見て、ブログを更新する人にLINE。更新がなければ毎晩19時に通知」） =================
   - 順番は blog/conf の order。担当の日に休みなら次の人へ移り、休んだ人は次に出勤した日に書く（そのあと元の順番に戻る）
   - 土日・祝日・特別休暇（年末年始・お盆など）はブログなし。開所日（特別出勤日）はブログあり。開所日は月ごとに入れ、無い月は「なし」を押す。入っていなければエラー
   - 出勤かどうかは送迎表＋カレンダー（attendance_）から。1日休み・公休は休み、AM休みなどは出勤
   - 毎晩19時台（blogNight）：その日の担当を決めて残し（blog/state の log）、ブログのページに今日の日付の記事が無ければ、担当の人のLINEへ送る
   - LINE：公式アカウント（Messaging API）。鍵はスクリプト プロパティ LINE_TOKEN（画面には出さない）。職員は画面に出る6けたの番号をLINEで送って登録（line:<職員番号>） */
var BLOG_URL = 'https://nanairo-yomeshima.jp/life-blog-post/';

/* ---------- 日付・休み ---------- */
function blogAdd_(d, n) { return new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10); }
function blogWd_(d) { return new Date(d + 'T00:00:00Z').getUTCDay(); }
function blogDl_(d) { return Number(d.slice(5, 7)) + '/' + Number(d.slice(8)) + '(' + '日月火水木金土'[blogWd_(d)] + ')'; }
// 日本の祝日（振替休日・国民の休日も。いまの法律のとおり）
function blogHolidays_(y) {
  var h = {}, z = function (n) { return (n < 10 ? '0' : '') + n; }, put = function (m, d, n) { h[y + '-' + z(m) + '-' + z(d)] = n; };
  var mon = function (m, k) { var w = blogWd_(y + '-' + z(m) + '-01'); return 1 + (8 - w) % 7 + (k - 1) * 7; };
  put(1, 1, '元日'); put(1, mon(1, 2), '成人の日'); put(2, 11, '建国記念の日'); put(2, 23, '天皇誕生日');
  put(3, Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)), '春分の日');
  put(4, 29, '昭和の日'); put(5, 3, '憲法記念日'); put(5, 4, 'みどりの日'); put(5, 5, 'こどもの日');
  put(7, mon(7, 3), '海の日'); put(8, 11, '山の日'); put(9, mon(9, 3), '敬老の日');
  put(9, Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)), '秋分の日');
  put(10, mon(10, 2), 'スポーツの日'); put(11, 3, '文化の日'); put(11, 23, '勤労感謝の日');
  Object.keys(h).sort().forEach(function (d) {
    if (blogWd_(d) === 0) { var n = blogAdd_(d, 1); while (h[n]) n = blogAdd_(n, 1); h[n] = '振替休日'; }
    var g = blogAdd_(d, 2), c = blogAdd_(d, 1); if (h[g] && h[g] !== '振替休日' && !h[c] && blogWd_(c) !== 0) h[c] = '国民の休日';
  });
  return h;
}
// その日にブログが無い理由（空ならブログの日）。開所日はいつでもブログの日
function blogOff_(conf, d, hol) {
  var o = (conf.open || {})[d.slice(0, 7)]; if (o && (o.days || []).indexOf(d) >= 0) return '';
  var s = (conf.special || []).filter(function (x) { return x.from <= d && d <= x.to; })[0]; if (s) return s.name || '特別休暇';
  var y = d.slice(0, 4); hol[y] = hol[y] || blogHolidays_(Number(y)); if (hol[y][d]) return hol[y][d];
  var w = blogWd_(d); return w === 0 ? '日曜' : w === 6 ? '土曜' : '';
}
function blogIsOpen_(conf, d) { var o = (conf.open || {})[d.slice(0, 7)]; return !!(o && (o.days || []).indexOf(d) >= 0); }

/* ---------- 順番 ----------
   state＝{upto 決まった最後の日, next 次の人, ni その番号, owed 休んだので次に出勤したら書く人, credit 交代でもう書いたので次の番をとばす人, log {日:{n,st,…}}} */
function blogPick_(order, st, here, swap) {
  var s = { next: st.next, ni: st.ni || 0, owed: (st.owed || []).filter(function (n) { return order.indexOf(n) >= 0; }), credit: (st.credit || []).filter(function (n) { return order.indexOf(n) >= 0; }) }, skip = [], who = null, N = order.length;
  if (!N) return { who: null, skip: [], st: s };
  for (var j = 0; j < s.owed.length && !who; j++) { if (here(s.owed[j])) { who = s.owed[j]; s.owed.splice(j, 1); break; } skip.push(s.owed[j]); }
  if (!who) {
    var i = order.indexOf(s.next); if (i < 0) i = (s.ni || 0) % N;   // 次の人を順番から外したときは、その場所にいる人から
    for (var k = 0; k < 2 * N && !who; k++, i = (i + 1) % N) {
      var n = order[i], c = s.credit.indexOf(n);
      if (c >= 0) { s.credit.splice(c, 1); continue; }
      if (s.owed.indexOf(n) >= 0) continue;
      if (here(n)) who = n; else { s.owed.push(n); skip.push(n); }
    }
    s.next = order[i]; s.ni = i;
  }
  if (!who) return { who: null, skip: skip, st: { next: st.next, ni: st.ni || 0, owed: st.owed || [], credit: st.credit || [] } };   // だれも出勤していない日は順番を進めない
  var plan = who;
  if (swap && swap !== who) {   // 交代：代わりに書いた人は次の番を1回とばし、もとの人は次の出勤日に書く
    var a = s.owed.indexOf(swap); if (a >= 0) s.owed.splice(a, 1); else s.credit.push(swap);
    s.owed.unshift(who); who = swap;
  }
  return { who: who, plan: plan, skip: skip, st: s };
}
/* 出勤しているか。here(日付, 名前)。生活介護の送迎表に無い名前があるときだけ、りんく・ぷれいす版も見る */
function blogHere_(conf, dates) {
  if (!dates.length) return function () { return false; };
  var sys = { role: '管理者' }, by = {}, hw = {}, seen = {};
  var add = function (biz) { var r = attendance_(sys, { biz: biz, dates: dates }); r.staff.forEach(function (s) { seen[s.name] = 1; Object.keys(s.cells).forEach(function (d) { if (s.cells[d].charAt(0) === '○') (by[d] = by[d] || {})[s.name] = 1; }); }); Object.keys(r.hwork).forEach(function (d) { hw[d] = (hw[d] || []).concat(r.hwork[d]); }); };
  add('seikatsu'); if ((conf.order || []).some(function (n) { return !seen[n]; })) add('houkago');
  return function (d, n) {
    // 平日の祝日などの開所日は、カレンダーに「休日出勤」が入っていればその人だけが出勤（土日はもともと公休の人が外れる）
    if (blogIsOpen_(conf, d) && blogWd_(d) % 6 !== 0 && (hw[d] || []).length) return hw[d].indexOf(n) >= 0;
    return !!(by[d] || {})[n];
  };
}
function blogRows_(conf, st, from, to) {
  var hol = {}, days = [], d; for (d = from; d <= to; d = blogAdd_(d, 1)) if (!blogOff_(conf, d, hol)) days.push(d);
  var here = (conf.order || []).length ? blogHere_(conf, days) : function () { return false; }, cur = st;
  var rows = days.map(function (x) { var r = blogPick_(conf.order || [], cur, function (n) { return here(x, n); }, (conf.swap || {})[x]); cur = r.st; return { d: x, n: r.who || '', plan: r.plan || '', skip: r.skip, open: blogIsOpen_(conf, x) }; });
  return { rows: rows, st: cur };
}

/* ---------- 保存されているもの ---------- */
function blogConf_(idx) { var x = docGet_('blog/conf', idx); return Object.assign({ order: [], special: [], open: {}, swap: {}, friend: '' }, x && x.value || {}); }
function blogState_(idx, conf) {
  var x = docGet_('blog/state', idx), s = x && x.value ? x.value : { upto: blogAdd_(today_(), -1), next: '', ni: 0, owed: [], credit: [], log: {} };
  if (!s.set && !Object.keys(s.log || {}).length) { s = Object.assign({}, s, { next: conf.order[0] || '', ni: 0, owed: [], credit: [], upto: blogAdd_(today_(), -1) }); }   // まだ始まっていない間は、いつもいちばん上の人から
  return s;
}
function blogPut_(path, v, idx) { var c = docGet_(path, idx); docSet_(path, v, (c ? c.rev : 0) + 1, { k: path }, idx); }
function blogClean_(c) {
  var D = /^\d{4}-\d{2}-\d{2}$/, out = { order: [], special: [], open: {}, swap: {}, friend: /^https:\/\/[^\s<>"']{3,200}$/.test(String(c.friend || '')) ? String(c.friend) : '' };
  (c.order || []).forEach(function (n) { n = String(n || '').trim().slice(0, 40); if (n && out.order.indexOf(n) < 0 && out.order.length < 200) out.order.push(n); });
  (c.special || []).slice(0, 200).forEach(function (s) { if (s && D.test(s.from) && D.test(s.to) && s.from <= s.to) out.special.push({ id: String(s.id || s.from).slice(0, 30), from: s.from, to: s.to, name: String(s.name || '').slice(0, 30) }); });
  Object.keys(c.open || {}).forEach(function (m) { var o = c.open[m]; if (/^\d{4}-\d{2}$/.test(m) && o) { var l = (o.days || []).filter(function (d, i, a) { return D.test(d) && d.slice(0, 7) === m && a.indexOf(d) === i; }).sort(); if (l.length || o.none) out.open[m] = l.length ? { days: l } : { days: [], none: true }; } });
  if (c.noRedo) out.noRedo = true;
  Object.keys(c.swap || {}).forEach(function (d) { if (D.test(d) && c.swap[d]) out.swap[d] = String(c.swap[d]).slice(0, 40); });
  return out;
}
function blogStaff_(idx) {   // 選べる職員（生活介護→りんく・ぷれいす版）
  var out = [], t = today_(); [linkTargetNs_(t), 'v3:'].forEach(function (ns) { var m = docGet_(kvPath_(ns + 'master'), idx); if (m && m.value && m.value.v) (SGCal.peopleAt(m.value.v, t).staff || []).forEach(function (s) { if (s && s.name && !(s.retireDate && s.retireDate <= t) && out.indexOf(s.name) < 0) out.push(s.name); }); });
  return out;
}
function blogNoOf_(name, list) { list = list || staffList_().map(function (s) { return { no: s.no, name: s.name, key: String(s.name).normalize('NFKC').replace(/[\s　・]/g, '') }; }); var r = remindMatch_(name, list); return r.st === 'ok' ? r.s.no : ''; }

/* エラー（開所日が入っていない・前の晩の確かめができなかった）。順番を入れるまでは出さない */
function blogAlerts_(conf, st, staff) {
  if (!(conf.order || []).length) return [];
  var t = today_(), out = [], ym = t.slice(0, 7), nx = blogAdd_(ym + '-28', 5).slice(0, 7), mm = function (m) { return Number(m.slice(5)) + '月'; };
  if (!(conf.open || {})[ym]) out.push(mm(ym) + 'の開所日がまだ入っていません（無い月は「開所日なし」を押してください）');
  if (!(conf.open || {})[nx] && Number(t.slice(8)) >= 20) out.push(mm(nx) + 'の開所日がまだ入っていません（無い月は「開所日なし」を押してください）');
  var last = Object.keys(st.log || {}).sort().pop(), l = last && st.log[last];
  if (l && last >= blogAdd_(t, -4) && l.err) out.push(blogDl_(last) + '：' + l.err);
  if (staff) { var miss = conf.order.filter(function (n) { return staff.indexOf(n) < 0; }); if (miss.length) out.push('送迎表の職員の一覧にいない人が順番に入っています：' + miss.join('、') + '（いつも休みとして次の人に移ります）'); }
  return out;
}
function blogAlert_(me) { if (!parkCanEdit_(me)) return []; var idx = docIndex_(); if (!idx['blog/conf']) return []; try { ensureBlogTrigger_(); } catch (e) {} var c = blogConf_(idx); return blogAlerts_(c, blogState_(idx, c)); }

function blogGet_(me) {
  var idx = docIndex_(), conf = blogConf_(idx), st = blogState_(idx, conf), staff = blogStaff_(idx), t = today_(), props = PropertiesService.getScriptProperties().getProperties();
  try { if (conf.order.length) ensureBlogTrigger_(); } catch (e) {}
  var from = blogAdd_(st.upto, 1), r = conf.order.length ? blogRows_(conf, st, from, blogAdd_(t, 35)) : { rows: [] };
  var list = staffList_().map(function (s) { return { no: s.no, name: s.name, key: String(s.name).normalize('NFKC').replace(/[\s　・]/g, '') }; }), line = {};
  conf.order.forEach(function (n) { var no = blogNoOf_(n, list); line[n] = !no ? 'none' : props['line:' + no] ? 'ok' : 'no'; });
  var hol = {}, y = Number(t.slice(0, 4)); [y, y + 1].forEach(function (k) { Object.assign(hol, blogHolidays_(k)); });
  var log = Object.keys(st.log || {}).sort().reverse().slice(0, 15).map(function (d) { return Object.assign({ d: d }, st.log[d]); });
  var edit = parkCanEdit_(me), admin = me.role === '管理者', no = normNo_(me.no);
  return { today: t, conf: conf, rows: r.rows.filter(function (x) { return x.d >= t; }), next: st.next, owed: st.owed || [], log: log, staff: staff, line: line, hol: hol, alerts: blogAlerts_(conf, st, staff),
    canEdit: edit, admin: admin, url: BLOG_URL, hasToken: !!props.LINE_TOKEN, mine: !!props['line:' + no], hook: admin && appUrl_() ? appUrl_() + '?line=1&k=' + blogHookKey_() : '' };
}
function blogNeed_(me) { if (!parkCanEdit_(me)) throw { code: 'permission_denied', message: 'ブログ当番を変えられるのは、管理者と送迎表の担当者だけです' }; }
function blogSave_(me, a) {
  blogNeed_(me);
  withLock_(function () {
    var idx = docIndex_(), cur = docGet_('blog/conf', idx), theirs = blogConf_(idx), mine = blogClean_(a.mine || {}), base = a.base ? blogClean_(a.base) : null;
    var v = blogClean_(SGKV.eq(base, theirs) ? mine : SGKV.merge3(base, mine, theirs).value || theirs);
    if (!SGKV.eq(v, cur && cur.value)) { blogPut_('blog/conf', v, idx); log_(me, 'ブログ当番', String(a.what || '変更').slice(0, 100), ''); }
  });
  return blogGet_(me);
}
/* 会社の休み（年末年始・お盆など）と開所日を職場カレンダーで見る・設定する（2026-12-25 依頼者「みんなにわかりやすく見えるように」）。中身はブログ当番と同じ blog/conf の special・open（二度入れなくてよい）。
   見るのは全員、変えるのは管理者と送迎表の担当者。操作は1つずつ（同じ操作が二度届いても同じ） */
function coGet_(me) { var c = blogConf_(docIndex_()); return { special: c.special, open: c.open, can: parkCanEdit_(me) }; }
function coSet_(me, a) {
  if (!parkCanEdit_(me)) throw { code: 'permission_denied', message: '会社の休み・開所日を変えられるのは、管理者と送迎表の担当者だけです' };
  var D = /^\d{4}-\d{2}-\d{2}$/, k = a.k, s = a.s || {};
  if (k === 'open' ? !D.test(a.d) : k === 'none' ? !/^\d{4}-\d{2}$/.test(a.m) : k === 'add' ? !(D.test(s.from) && D.test(s.to) && s.from <= s.to && s.id) : k !== 'del') throw { code: 'invalid_argument', message: '日付を正しく入れてください' };
  withLock_(function () {
    var idx = docIndex_(), old = blogConf_(idx), c = JSON.parse(JSON.stringify(old)), what = '';
    if (k === 'open') { var m = a.d.slice(0, 7), l = ((c.open[m] || {}).days || []).filter(function (d) { return d !== a.d; }); if (a.on) c.open[m] = { days: l.concat([a.d]).sort() }; else if (l.length) c.open[m] = { days: l }; else if (!(c.open[m] || {}).none) delete c.open[m]; what = a.d + (a.on ? ' を開所日に' : ' の開所日をやめた'); }
    else if (k === 'none') { c.open[a.m] = { days: [], none: true }; what = a.m + ' は開所日なし'; }
    else if (k === 'add') { c.special = c.special.filter(function (x) { return x.id !== s.id; }).concat([{ id: s.id, from: s.from, to: s.to, name: s.name }]); what = (s.name || '会社の休み') + ' ' + s.from + '〜' + s.to; }
    else { var g = c.special.filter(function (x) { return x.id === a.id; })[0]; c.special = c.special.filter(function (x) { return x.id !== a.id; }); what = g ? g.name + ' ' + g.from + '〜' + g.to + ' を消した' : ''; }
    c = blogClean_(c); if (!SGKV.eq(c, blogClean_(old))) { blogPut_('blog/conf', c, idx); log_(me, '会社の休み・開所日', what, ''); }
  });
  return coGet_(me);
}
// 「次はこの人から」
function blogStart_(me, name) {
  blogNeed_(me);
  withLock_(function () { var idx = docIndex_(), c = blogConf_(idx), i = c.order.indexOf(name); if (i < 0) throw { code: 'invalid_argument', message: '順番にいない人です' }; var s = blogState_(idx, c); blogPut_('blog/state', Object.assign({}, s, { next: name, ni: i, owed: [], credit: [], set: true }), idx); log_(me, 'ブログ当番', '次は' + name + 'から', ''); });
  return blogGet_(me);
}

/* ---------- ブログのページを見る ---------- */
// ページに出ている記事の日付。本物のページは <time itemprop="datepublished">2026/12/24</time>（2026-12-25 に確かめた）。<time> があればその中だけを見る（写真のアドレス「…/2026/12/25-….jpg」や題名の日付とまちがえない）。無ければ文字の中の日付
function blogDates_(html) {
  var s = String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' '), tm = s.match(/<time[\s\S]*?<\/time>/gi), out = {}, re = /(20\d\d)\s*(?:年|[.\/\-．／])\s*(\d{1,2})\s*(?:月|[.\/\-．／])\s*(\d{1,2})(?!\d)/g, m;
  s = (tm ? tm.join(' ') : s).replace(/<[^>]*>/g, ' ');
  while ((m = re.exec(s))) { var a = Number(m[2]), b = Number(m[3]); if (a >= 1 && a <= 12 && b >= 1 && b <= 31) out[m[1] + '-' + (a < 10 ? '0' : '') + a + '-' + (b < 10 ? '0' : '') + b] = 1; }
  return Object.keys(out).sort();
}
function blogLook_(day) {   // {ok:true, updated, last} か {ok:false, why}
  var why = '';
  for (var i = 0; i < 3; i++) {
    try {
      if (i) Utilities.sleep(3000);
      var r = UrlFetchApp.fetch(BLOG_URL + '?t=' + Date.now(), { muteHttpExceptions: true, followRedirects: true, headers: { 'Cache-Control': 'no-cache' } }), c = r.getResponseCode();   // ?t＝古い控えのページを読まない
      if (c !== 200) { why = 'ブログのページが開けませんでした（' + c + '）'; continue; }
      var l = blogDates_(r.getContentText()).filter(function (d) { return d <= day; }); if (!l.length) { why = 'ブログのページから日付を読み取れませんでした'; continue; }
      return { ok: true, updated: l.indexOf(day) >= 0, last: l[l.length - 1], days: l };
    } catch (e) { why = 'ブログのページが開けませんでした（' + String(e && e.message || e).slice(0, 80) + '）'; }
  }
  return { ok: false, why: why };
}

/* ---------- LINE ---------- */
function blogHookKey_() { var P = PropertiesService.getScriptProperties(), k = P.getProperty('LINE_HOOK'); if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); P.setProperty('LINE_HOOK', k); } return k; }
function lineCall_(path, body) {
  var tk = PropertiesService.getScriptProperties().getProperty('LINE_TOKEN'); if (!tk) return { ok: false, why: 'LINEの鍵がまだ入っていません' };
  try { var r = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/' + path, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tk }, payload: JSON.stringify(body) }), c = r.getResponseCode();
    return c === 200 ? { ok: true } : { ok: false, why: c === 401 ? 'LINEの鍵が違います' : c === 429 ? 'LINEの今月の無料の通数を使い切りました' : 'LINEに送れませんでした（' + c + '）' }; }
  catch (e) { return { ok: false, why: 'LINEにつながりませんでした' }; }
}
function lineTo_(no, text) { var u = no && PropertiesService.getScriptProperties().getProperty('line:' + no); return u ? lineCall_('push', { to: u, messages: [{ type: 'text', text: text }] }) : { ok: false, why: 'LINEの登録がまだです' }; }
function blogToken_(me, t) {
  if (me.role !== '管理者') throw { code: 'permission_denied', message: 'LINEの鍵を入れられるのは管理者だけです' };
  t = String(t || '').replace(/\s/g, ''); if (t.length < 50 || t.length > 400 || !/^[A-Za-z0-9+\/=._-]+$/.test(t)) throw { code: 'invalid_argument', message: '鍵の形が違います。「チャネルアクセストークン（長期）」をそのまま貼ってください' };
  PropertiesService.getScriptProperties().setProperty('LINE_TOKEN', t); log_(me, 'ブログ当番', 'LINEの鍵を入れた', ''); return blogGet_(me);
}
function blogCode_(me) {   // 自分のLINEを登録する番号（1時間）
  var C = CacheService.getScriptCache(), c; do { c = String(Math.floor(100000 + Math.random() * 900000)); } while (C.get('lnc:' + c));
  C.put('lnc:' + c, normNo_(me.no), 3600); return c;
}
function blogUnlink_(me) { PropertiesService.getScriptProperties().deleteProperty('line:' + normNo_(me.no)); log_(me, 'ブログ当番', '自分のLINEの登録を外した', ''); return blogGet_(me); }
function blogTestLine_(me) { var r = lineTo_(normNo_(me.no), '📝 なないろのブログ当番からのお試しです。届いていれば、このまま使えます。'); if (!r.ok) throw { code: 'invalid_argument', message: r.why }; return true; }
// LINEからの知らせ（doPost の ?line=1）。登録の番号だけを読む。鍵が違うものは何もしない
function lineHook_(e) {
  var p = (e && e.parameter) || {}, ok = ContentService.createTextOutput('{}').setMimeType(ContentService.MimeType.JSON);
  if (!p.k || String(p.k) !== blogHookKey_()) return ok;
  var b; try { b = JSON.parse(e.postData.contents); } catch (x) { return ok; }
  (b && b.events || []).slice(0, 20).forEach(function (ev) {
    var u = ev && ev.source && ev.source.type === 'user' && String(ev.source.userId || ''); if (!u || !/^U[0-9a-f]{32}$/.test(u)) return;
    var say = function (t) { if (ev.replyToken) lineCall_('reply', { replyToken: ev.replyToken, messages: [{ type: 'text', text: t }] }); };
    if (ev.type === 'follow') return say('友だち追加ありがとうございます。\nなないろカレンダーのメニュー「📝 ブログ当番」→「LINEの登録」に出る6けたの番号を、ここに送ってください。');
    if (ev.type !== 'message' || !ev.message || ev.message.type !== 'text') return;
    var t = String(ev.message.text || '').normalize('NFKC').replace(/\s/g, ''), C = CacheService.getScriptCache(), tk = 'lnt:' + u, n = Number(C.get(tk)) || 0; if (!/^\d{6}$/.test(t)) return;
    if (n >= 10) return say('番号の間違いが続いたので、1時間あけてからもう一度送ってください。');
    var no = C.get('lnc:' + t); if (!no) { C.put(tk, String(n + 1), 3600); return say('番号が違うか、時間（1時間）が過ぎています。画面でもう一度番号を出してください。'); }
    var s = staffList_().filter(function (x) { return x.no === no; })[0]; if (!s) return;
    C.remove('lnc:' + t); PropertiesService.getScriptProperties().setProperty('line:' + no, u); log_(s, 'ブログ当番', '自分のLINEを登録した', ''); say(s.name + 'さんのLINEを登録しました。ブログ当番の日に、夜7時をすぎても更新がなければお知らせします。');
  });
  return ok;
}

/* ---------- 毎晩19時 ---------- */
function ensureBlogTrigger_() {
  var c = CacheService.getScriptCache(); if (c.get('btrig1')) return;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(3000)) return;
  try {
    // Google は決めた時刻の前後15分くらいで動く → 19:15 にすると 19:00〜19:30（19時より前に「まだです」と送らない）。朝は 6:15〜6:45
    [['blogNight', 19, 15, '毎晩19時の確かめ'], ['blogMorning', 6, 30, '毎朝の確かめ']].forEach(function (x) {
      var ts = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === x[0]; }); for (var i = 1; i < ts.length; i++) ScriptApp.deleteTrigger(ts[i]);
      if (!ts.length) { ScriptApp.newTrigger(x[0]).timeBased().atHour(x[1]).nearMinute(x[2]).everyDays(1).inTimezone('Asia/Tokyo').create(); log_({ name: '自動' }, 'ブログ当番', x[3], '入れました'); }
    });
    c.put('btrig1', '1', 21600);
  } finally { lock.releaseLock(); }
}
/* 過ぎた日の結果を決める。7時をすぎてから更新した日は「あとから更新あり」（2026-12-25 に見た本物のブログは、10件中7件が19時よりあとの更新だった）。
   その日の日付の記事が最後まで無ければ「更新なし」にして、次のブログの日も同じ人にする（2026-12-25 依頼者「通知しても忘れる場合があるので、その時はまた同じ人に。調整できるように」）。
   止めるときは conf.noRedo。1日ずつは画面のボタン（blogRedo_）。l.redo が入っている日（もう決めた・手で直した）は二度と動かさない */
function blogSettle_(s, k, conf, t) {
  if (!k.ok) return false; var log = s.log || {}, ch = false;
  Object.keys(log).sort().reverse().forEach(function (d) {
    var l = log[d]; if (d >= t || l.st === 'ok' || l.st === 'after') return;
    if (k.days.indexOf(d) >= 0) { l.st = 'after'; delete l.err; if (l.redo) s.owed = (s.owed || []).filter(function (n) { return n !== l.n; }); l.redo = 0; ch = true; return; }
    if (d < blogAdd_(t, -14) || d < k.days[0] || l.redo !== undefined || !l.n) return;
    l.st = 'none'; delete l.err; l.redo = conf.noRedo ? 0 : 1; ch = true;
    if (l.redo) s.owed = [l.n].concat((s.owed || []).filter(function (n) { return n !== l.n; }));
  });
  return ch;
}
function blogSettleNow_(k) {
  if (k.ok) withLock_(function () { var idx = docIndex_(); if (!idx['blog/state'] || !idx['blog/conf']) return; var s = docGet_('blog/state', idx).value; if (blogSettle_(s, k, blogConf_(idx), today_())) blogPut_('blog/state', s, idx); });
}
function blogLookNow_(me) { blogNeed_(me); var k = blogLook_(today_()); blogSettleNow_(k); return k; }
// 毎朝6時台：前の日のブログが最後まで更新されなかったかを見て、今日の当番を決め直す（LINEは送らない）
function blogMorning() {
  var idx = docIndex_(); if (!idx['blog/conf'] || !idx['blog/state']) return;
  var t = today_(), log = docGet_('blog/state', idx).value.log || {}; if (!Object.keys(log).some(function (d) { return d < t && ['ok', 'after', 'none', 'nobody'].indexOf(log[d].st) < 0; })) return;
  blogSettleNow_(blogLook_(t));
}
// 手で：もう一度この人に（on）／次の人へ進める
function blogRedo_(me, a) {
  blogNeed_(me);
  withLock_(function () {
    var idx = docIndex_(), x = docGet_('blog/state', idx), s = x && x.value, l = s && s.log && s.log[a.d]; if (!l || !l.n) throw { code: 'invalid_argument', message: 'その日の当番がありません' };
    var on = !!a.on; l.redo = on ? 1 : 0; s.owed = (s.owed || []).filter(function (n) { return n !== l.n; }); if (on) s.owed.unshift(l.n);
    blogPut_('blog/state', s, idx); log_(me, 'ブログ当番', blogDl_(a.d) + ' ' + l.n + (on ? 'さんをもう一度当番に' : 'さんの分は次の人へ進めた'), '');
  });
  return blogGet_(me);
}
function blogNight() {
  var t = today_(), idx0 = docIndex_(); if (!idx0['blog/conf']) return null;
  { var c0 = blogConf_(idx0); if (!c0.order.length || blogState_(idx0, c0).upto >= t) return null; }
  var k = blogLook_(t);
  // ① 今日までの担当を決めて残す（動かなかった日があれば、その日の分も）。同じ日を2回しない
  var row = withLock_(function () {
    var idx = docIndex_(), c = blogConf_(idx), s = blogState_(idx, c); if (!c.order.length || s.upto >= t) return null;
    if (s.log) blogSettle_(s, k, c, t);   // 朝の確かめができていなければ、ここで前の日の分を決める
    var r = blogRows_(c, s, blogAdd_(s.upto, 1), t), log = Object.assign({}, s.log || {});
    r.rows.forEach(function (x) { log[x.d] = { n: x.n, skip: x.skip, st: x.d === t ? 'check' : 'late' }; });
    Object.keys(log).sort().reverse().slice(400).forEach(function (d) { delete log[d]; });
    blogPut_('blog/state', Object.assign({}, r.st, { upto: t, set: true, log: log }), idx);
    return r.rows.filter(function (x) { return x.d === t; })[0] || null;
  });
  if (!row) return null;
  // ② ブログを見て、今日の記事が無ければ担当の人へ
  var o = { st: k.ok ? (k.updated ? 'ok' : 'sent') : 'unknown', err: k.ok ? '' : k.why };
  if (!(k.ok && k.updated)) {
    if (!row.n) o = { st: 'nobody', err: 'ブログの更新がなく、順番の中に出勤している人がいませんでした' };
    else { var r2 = lineTo_(blogNoOf_(row.n), k.ok ? '📝 今日のブログの更新がまだです。\n' + blogDl_(t) + ' の当番は ' + row.n + ' さんです。更新をお願いします。\n' + BLOG_URL : '📝 今日のブログが更新されたか、確かめられませんでした。\n' + blogDl_(t) + ' の当番は ' + row.n + ' さんです。まだでしたら更新をお願いします。\n' + BLOG_URL);
      if (!r2.ok) { o.st = 'fail'; o.err = row.n + 'さんにお知らせを送れませんでした：' + r2.why + (o.err ? '／' + o.err : ''); } }
  }
  withLock_(function () { var idx = docIndex_(), s = docGet_('blog/state', idx).value; s.log[t] = Object.assign({}, s.log[t], o); if (!o.err) delete s.log[t].err; blogPut_('blog/state', s, idx); });
  log_({ name: '自動' }, 'ブログ当番', blogDl_(t) + ' ' + (row.n || '当番なし'), { ok: '更新あり', sent: '更新なし・LINEを送った' }[o.st] || o.err);
  return o;
}
