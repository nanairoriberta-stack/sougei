/* かんたんデータベース（Google Apps Script 版）
   ・データはこのスプレッドシートの隠しシート「_records」に 1件1行で保存する（ファイルまるごとの上書きはしない）
   ・画面からは「この項目をこう変えた」という差分だけが届く。サーバーでロックを取り、今の内容に重ねて保存する
     → 2つの画面で別々の項目を直しても、どちらも残る
   ・同じ操作が二度届いても二重にならない（操作ID opId を覚える）
   ・削除はゴミ箱へ（行は消さない）。No. は作ったときに決めて二度と変えない・使い回さない
   ・すべての変更を「変更履歴」シートに、前の値つきで残す
   ・「一覧」シートは人が見る用（アプリの内容を自動で書き出す。ここを直してもアプリには戻らない） */

var KDB = {
  VERSION: '2026.12.16b',
  REC: '_records', META: '_meta', LOG: '変更履歴', VIEW: '一覧',
  MAX_JSON: 45000,      // 1セルの上限(5万字)より少なめ
  KEEP_OPS: 40,         // 1件ごとに覚えておく操作IDの数
  VIEW_MAX: 5000        // これより多いと「一覧」シートは保存のたびには作り直さない（メニューから）
};
var REC_HEAD = ['id', 'No.', '版', '作成(ms)', '更新(ms)', '削除', '中身(JSON)'];
var ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('かんたんデータベース')
    .addMetaTag('viewport', 'width=device-width,initial-scale=1');
}

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('かんたんデータベース')
      .addItem('「一覧」シートを作り直す', 'rebuildView')
      .addToUi();
  } catch (e) {}
}

/* 初回にエディタで実行（実行しなくても、最初の保存のときに自動でシートができる） */
function setup() { recSheet_(); metaSheet_(); logSheet_(); rebuildView(); }

/* 画面からの入口。返事は JSON 文字列（google.script.run で日付などが崩れないように） */
function api(method, args) {
  var fn = API_[method];
  if (!fn) return JSON.stringify({ ok: false, error: 'unknown method' });
  try {
    return JSON.stringify({ ok: true, data: fn.apply(null, args || []) });
  } catch (e) {
    var msg = String((e && e.message) || e);
    try { log_([[new Date(), user_(), 'エラー', '', method + ': ' + msg]]); } catch (e2) {}
    return JSON.stringify({ ok: false, error: msg });
  }
}

var API_ = {
  load: function () {
    var all = readAll_(), m = metaAll_();
    return { schema: m.schema || null, schemaRev: m.schemaRev || 0, records: all.rows.map(function (x) { return pub_(x.rec); }), sv: Date.now(), ver: KDB.VERSION };
  },
  /* since（サーバーの時刻）より後に変わったものだけ。少し重ねて返す（画面は版 rev で見比べるので重なっても平気） */
  changes: function (since, schemaRev) {
    var all = readAll_(), m = metaAll_(), t = Number(since) - 5000, out = [];
    all.rows.forEach(function (x) { if ((x.rec.u || 0) > t) out.push(pub_(x.rec)); });
    var r = { records: out, schemaRev: m.schemaRev || 0, sv: Date.now() };
    if ((m.schemaRev || 0) !== Number(schemaRev)) r.schema = m.schema || null;
    return r;
  },
  apply: function (ops) { return withLock_(function () { return apply_(ops); }); },
  saveSchema: function (schema, baseRev, opId) { return withLock_(function () { return saveSchema_(schema, baseRev, opId); }); },
  restore: function (data) { return withLock_(function () { return restore_(data); }); },
  /* 過去のデータ（会計ソフトの仕訳）：購入物から科目を探す候補。入力したデータとは別のシート「_過去のデータ」 */
  pastList: function () { return pastRead_().rows; },
  /* 画面に渡すのはまとめた形（同じ購入物＋科目は1つに・回数つき）＝何年分でも軽い */
  pastSummary: function () { return pastSum_(pastRead_().rows); },
  pastAdd: function (rows, file) { return withLock_(function () { return pastAdd_(rows, file); }); },
  pastClear: function () { return withLock_(function () { return pastClear_(); }); }
};

/* ---------- 保存 ---------- */

function apply_(ops) {
  if (!Array.isArray(ops)) throw new Error('ops');
  var all = readAll_(), byId = {}, maxNo = Number(metaAll_().maxNo || 0);
  all.rows.forEach(function (x) { byId[x.rec.id] = x; if ((x.rec.no || 0) > maxNo) maxNo = x.rec.no; });
  var schema = metaAll_().schema, names = {};
  ((schema && schema.fields) || []).forEach(function (f) { names[f.id] = f.n; });
  var now = Date.now(), who = user_(), results = [], logs = [], newRows = [], changed = [];
  ops.forEach(function (op) {
    var opId = op && String(op.opId || '');
    try {
      if (!op || !ID_RE.test(String(op.id || '')) || !ID_RE.test(opId)) throw new Error('形が正しくありません');
      var x = byId[op.id], rec, isNew = !x;
      if (x && (x.rec.ops || []).indexOf(opId) >= 0) { results.push({ opId: opId, rec: pub_(x.rec), dup: true }); return; }
      if (isNew) {
        if (!op.create) throw new Error('元のデータが見つかりません（先の保存が届いていない可能性があります）');
        rec = { id: op.id, no: maxNo + 1, v: {}, t: Number(op.t) || now, rev: 0, ops: [] };
      } else rec = clone_(x.rec);
      var before = clone_(rec);
      patch_(rec, op.patch || {});
      rec.rev = (rec.rev || 0) + 1; rec.u = now;
      rec.ops = (rec.ops || []).concat([opId]).slice(-KDB.KEEP_OPS);
      var json = JSON.stringify(rec);
      if (json.length > KDB.MAX_JSON) throw new Error('1件の文字数が多すぎます（約4万字まで）');
      if (isNew) { maxNo = rec.no; x = { row: 0, rec: rec }; byId[rec.id] = x; newRows.push(x); }
      else { x.rec = rec; if (changed.indexOf(x) < 0 && x.row) changed.push(x); }
      results.push({ opId: opId, rec: pub_(rec) });
      logs.push([new Date(now), who, actionOf_(before, op.patch || {}, isNew), rec.no, diffText_(before, rec, names, isNew)]);
    } catch (e) {
      results.push({ opId: opId, error: String((e && e.message) || e) });
    }
  });
  var s = all.s;
  changed.forEach(function (x) { s.getRange(x.row, 1, 1, 7).setValues([rowOf_(x.rec)]); });
  if (newRows.length) {
    var start = s.getLastRow() + 1;
    s.getRange(start, 1, newRows.length, 7).setValues(newRows.map(function (x) { return rowOf_(x.rec); }));
    newRows.forEach(function (x, i) { x.row = start + i; });
    metaSet_('maxNo', maxNo);
  }
  if (logs.length) log_(logs);
  if (changed.length || newRows.length) viewAfter_(Object.keys(byId).map(function (k) { return byId[k].rec; }));
  return { results: results, sv: Date.now() };
}

/* 画面と同じ決まりで差分を重ねる（null や '' はその項目を消す） */
function patch_(rec, p) {
  if (p.v && typeof p.v === 'object') {
    rec.v = rec.v || {};
    for (var k in p.v) {
      if (!ID_RE.test(k)) continue;
      var val = p.v[k];
      if (val === null || val === undefined) delete rec.v[k];
      else rec.v[k] = (typeof val === 'boolean' || typeof val === 'number') ? val : String(val);
    }
  }
  if ('ck' in p) { if (p.ck === 'ok' || p.ck === 'ng') rec.ck = p.ck; else delete rec.ck; }
  if ('ckt' in p) { if (p.ckt) rec.ckt = Number(p.ckt); else delete rec.ckt; }
  if ('ckm' in p) { if (p.ckm) rec.ckm = String(p.ckm).slice(0, 1000); else delete rec.ckm; }
  if ('del' in p) { if (p.del) { rec.del = 1; rec.dt = Number(p.dt) || Date.now(); } else { delete rec.del; delete rec.dt; } }
}

function actionOf_(b, p, isNew) {
  if (isNew) return '追加';
  if ('del' in p && p.del && !b.del) return '削除（ゴミ箱へ）';
  if ('del' in p && !p.del && b.del) return '元に戻す';
  if (!p.v && ('ck' in p || 'ckm' in p)) return '照合';
  return '更新';
}
function short_(x) { var s = x === true ? '○' : x === false ? '' : String(x == null ? '' : x); return s.length > 60 ? s.slice(0, 60) + '…' : s; }
function diffText_(b, a, names, isNew) {
  var out = [], keys = {}, k;
  for (k in (b.v || {})) keys[k] = 1;
  for (k in (a.v || {})) keys[k] = 1;
  for (k in keys) {
    var x = (b.v || {})[k], y = (a.v || {})[k];
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    var n = names[k] || k;
    out.push(isNew ? n + ': ' + short_(y) : n + ': ' + short_(x) + ' → ' + short_(y));
  }
  var CK = { ok: '確認完了', ng: '要確認' };
  if ((b.ck || '') !== (a.ck || '')) out.push('照合: ' + (CK[b.ck] || '未確認') + ' → ' + (CK[a.ck] || '未確認'));
  if ((b.ckm || '') !== (a.ckm || '')) out.push('照合メモ: ' + short_(b.ckm) + ' → ' + short_(a.ckm));
  return txt_(out.join(' ／ ').slice(0, 2000));
}

function saveSchema_(schema, baseRev, opId) {
  var m = metaAll_(), rev = m.schemaRev || 0;
  if (opId && m.schemaOp === opId) return { schema: m.schema, rev: rev, dup: true };
  if (Number(baseRev) !== rev) return { conflict: true, schema: m.schema || null, rev: rev };
  var s = cleanSchema_(schema);
  metaSet_('schema', s); metaSet_('schemaRev', rev + 1); if (opId) metaSet_('schemaOp', String(opId));
  log_([[new Date(), user_(), '項目設計', '', txt_('テーブル名: ' + s.name + ' ／ 項目: ' + s.fields.map(function (f) { return f.n; }).join('、'))]]);
  try { viewAfter_(readAll_().rows.map(function (x) { return x.rec; })); } catch (e) {}
  return { schema: s, rev: rev + 1 };
}

var TYPES_ = ['text', 'textarea', 'number', 'date', 'select', 'seg', 'combo', 'check', 'email', 'tel'];
function cleanSchema_(s) {
  if (!s || !Array.isArray(s.fields) || !s.fields.length) throw new Error('項目がありません');
  var seen = {};
  var out = {
    name: String(s.name || 'データ').slice(0, 40),
    fields: s.fields.slice(0, 100).map(function (f) {
      if (!ID_RE.test(String(f.id || '')) || seen[f.id]) throw new Error('項目のIDが正しくありません');
      seen[f.id] = 1;
      var o = { id: f.id, n: String(f.n || '').slice(0, 60), t: TYPES_.indexOf(f.t) >= 0 ? f.t : 'text', req: !!f.req, o: String(f.o || '').slice(0, 20000) };
      if (/^[a-z]{1,10}$/.test(String(f.r || ''))) o.r = f.r;   // 仕訳の書き出しで使う役目（dacc など）
      if (f.d != null && String(f.d) !== '') o.d = String(f.d).slice(0, 200);   // 新しく入れるときにはじめから選んでおく値
      return o;
    })
  };
  if (/^[a-z]{1,20}$/.test(String(s.kind || ''))) out.kind = s.kind;   // shiwake＝会計ソフト用の仕訳（借方・貸方）／ukagai＝購入伺・執行伺の用紙の形
  return out;
}

/* バックアップから戻す：ここに無い（IDがちがう）データだけ足す。今あるデータは上書きしない */
function restore_(data) {
  if (!data || !Array.isArray(data.records)) throw new Error('バックアップの形ではありません');
  var all = readAll_(), byId = {}, usedNo = {}, maxNo = Number(metaAll_().maxNo || 0);
  all.rows.forEach(function (x) { byId[x.rec.id] = 1; usedNo[x.rec.no] = 1; if (x.rec.no > maxNo) maxNo = x.rec.no; });
  var now = Date.now(), add = [], skip = 0;
  data.records.forEach(function (r) {
    if (!r || !ID_RE.test(String(r.id || '')) || byId[r.id]) { skip++; return; }
    var rec = { id: r.id, v: {}, t: Number(r.t) || now, rev: 1, u: now, ops: [] };
    patch_(rec, { v: r.v || {}, ck: r.ck, ckt: r.ckt, ckm: r.ckm, del: r.del, dt: r.dt });
    var no = Number(r.no);
    if (no > 0 && Math.floor(no) === no && !usedNo[no]) rec.no = no; else rec.no = ++maxNo;
    if (rec.no > maxNo) maxNo = rec.no;
    usedNo[rec.no] = 1; byId[rec.id] = 1;
    if (JSON.stringify(rec).length > KDB.MAX_JSON) { skip++; return; }
    add.push(rec);
  });
  // 項目設計：まだ無ければバックアップのもの。あれば、今の設計に無い項目だけ後ろに足す（データが見えるように）
  var m = metaAll_(), schemaAdded = 0;
  if (data.schema && data.schema.fields) {
    var bs = cleanSchema_(data.schema);
    if (!m.schema) { metaSet_('schema', bs); metaSet_('schemaRev', (m.schemaRev || 0) + 1); schemaAdded = bs.fields.length; }
    else {
      var have = {}; m.schema.fields.forEach(function (f) { have[f.id] = 1; });
      var extra = bs.fields.filter(function (f) { return !have[f.id]; });
      if (extra.length) { metaSet_('schema', { name: m.schema.name, fields: m.schema.fields.concat(extra) }); metaSet_('schemaRev', (m.schemaRev || 0) + 1); schemaAdded = extra.length; }
    }
  }
  if (add.length) {
    var s = all.s, start = s.getLastRow() + 1;
    s.getRange(start, 1, add.length, 7).setValues(add.map(rowOf_));
    metaSet_('maxNo', maxNo);
  }
  log_([[new Date(), user_(), 'バックアップから戻す', '', '足した: ' + add.length + '件 ／ すでにある・読めない: ' + skip + '件']]);
  if (add.length || schemaAdded) viewAfter_(readAll_().rows.map(function (x) { return x.rec; }));
  return { added: add.length, skipped: skip, schemaAdded: schemaAdded };
}

/* ---------- シート ---------- */

/* ---------- 過去のデータ（科目の候補） ----------
   1行＝仕訳1行：A=キー（同じ行を二度入れない）、B=[日付,支出収入,購入物,科目,取引先,事業,適用,金額] の JSON */
var PAST = '_過去のデータ', PAST_MAX = 100000;
function pastSheet_() { return sheetOf_(PAST, ['キー', '中身(JSON)'], true); }
function pastRead_() {
  var s = pastSheet_(), n = s.getLastRow() - 1, rows = [], keys = {};
  if (n > 0) s.getRange(2, 1, n, 2).getValues().forEach(function (r) {
    var k = String(r[0] || ''); if (!k) return;
    try { var a = JSON.parse(String(r[1] || '')); if (Array.isArray(a)) { rows.push(a); keys[k] = 1; } } catch (e) {}
  });
  return { s: s, rows: rows, keys: keys };
}
function pastAdd_(rows, file) {
  if (!Array.isArray(rows)) throw new Error('rows');
  var p = pastRead_(), add = [], skip = 0;
  rows.forEach(function (a) {
    if (!Array.isArray(a) || a.length < 8) { skip++; return; }
    var v = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return String(a[i] == null ? '' : a[i]).slice(0, 200); });
    var amt = Number(a[7]); v.push(isFinite(amt) && a[7] !== '' && a[7] != null ? amt : null);
    if (!v[2] || !v[3]) { skip++; return; }
    var k = 'k' + [v[0], v[2], v[3], v[4], v[7], String(a[8] == null ? '' : a[8])].join('|').slice(0, 400);
    if (p.keys[k]) { skip++; return; }
    p.keys[k] = 1; add.push([k, JSON.stringify(v)]);
  });
  if (p.rows.length + add.length > PAST_MAX) throw new Error('過去のデータは' + PAST_MAX + '行までです（今' + p.rows.length + '行）');
  if (add.length) {
    p.s.getRange(p.s.getLastRow() + 1, 1, add.length, 2).setValues(add);
    log_([[new Date(), user_(), '過去のデータ', '', txt_('読み込み ' + add.length + '行' + (skip ? '（同じ行・購入物か科目のない行 ' + skip + '行は入れず）' : '') + (file ? '：' + String(file).slice(0, 200) : ''))]]);
  }
  return { added: add.length, skipped: skip, total: p.rows.length + add.length };
}
function pastSum_(rows) {
  var m = {}, keys = [], months = {};
  rows.forEach(function (a) {
    var ym = String(a[0] || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) months[ym] = (months[ym] || 0) + 1;
    var k = a[2] + '\u0001' + a[3], e = m[k];
    if (!e) { e = m[k] = [a[2], a[3], 0, '', '', null]; keys.push(k); }
    e[2]++;
    if (!e[3] || String(a[0] || '') >= e[3]) { e[3] = String(a[0] || ''); e[4] = a[4] || ''; e[5] = a[7] == null ? null : a[7]; }
  });
  return { agg: keys.map(function (k) { return m[k]; }), months: months, total: rows.length };
}
function pastClear_() {
  var s = pastSheet_(), n = s.getLastRow() - 1;
  if (n > 0) s.getRange(2, 1, n, 2).setValues(Array.apply(null, Array(n)).map(function () { return ['', '']; }));
  log_([[new Date(), user_(), '過去のデータ', '', txt_('すべて消しました（' + Math.max(0, n) + '行）')]]);
  return { total: 0 };
}

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheetOf_(name, head, hide) {
  var ss = ss_(), s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    if (head) { s.getRange(1, 1, 1, head.length).setValues([head]); s.setFrozenRows(1); }
    if (hide) try { s.hideSheet(); } catch (e) {}
  }
  return s;
}
function recSheet_() { return sheetOf_(KDB.REC, REC_HEAD, true); }
function metaSheet_() { return sheetOf_(KDB.META, ['名前', '値'], true); }
function logSheet_() { return sheetOf_(KDB.LOG, ['日時', 'だれ', '操作', 'No.', '内容（→ の左が前の値）']); }

function readAll_() {
  var s = recSheet_(), n = s.getLastRow() - 1, rows = [];
  if (n < 1) return { s: s, rows: rows };
  var vals = s.getRange(2, 1, n, 7).getValues();
  for (var i = 0; i < n; i++) {
    var j = String(vals[i][6] || '');
    if (!j) continue;
    try { var r = JSON.parse(j); if (r && r.id) rows.push({ row: i + 2, rec: r }); }
    catch (e) {}   // 読めない行はさわらない（上書きもしない）
  }
  return { s: s, rows: rows };
}
function rowOf_(r) { return ["'" + r.id, r.no, r.rev, r.t, r.u, r.del ? 1 : 0, JSON.stringify(r)]; }
function pub_(r) { var o = clone_(r); delete o.ops; return o; }
function clone_(o) { return JSON.parse(JSON.stringify(o)); }

function metaAll_() {
  var s = metaSheet_(), n = s.getLastRow() - 1, out = {};
  if (n < 1) return out;
  s.getRange(2, 1, n, 2).getValues().forEach(function (r) {
    var v = String(r[1] || ''); if (!r[0] || !v) return;
    try { out[r[0]] = JSON.parse(v); } catch (e) {}
  });
  return out;
}
function metaSet_(key, val) {
  var s = metaSheet_(), n = s.getLastRow() - 1, row = 0;
  if (n > 0) s.getRange(2, 1, n, 1).getValues().forEach(function (r, i) { if (r[0] === key) row = i + 2; });
  var v = "'" + JSON.stringify(val);
  if (row) s.getRange(row, 2).setValue(v); else s.getRange(s.getLastRow() + 1, 1, 1, 2).setValues([[key, v]]);
}

function log_(rows) {
  var s = logSheet_();
  s.getRange(s.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
}
function txt_(s) { s = String(s == null ? '' : s); return /^[=+\-@']/.test(s) ? "'" + s : s; }
function user_() { try { return Session.getActiveUser().getEmail() || ''; } catch (e) { return ''; } }

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('混み合っています。自動でもう一度送ります');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- 「一覧」シート（見る用） ---------- */

function rebuildView() {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { writeView_(readAll_().rows.map(function (x) { return x.rec; })); } finally { lock.releaseLock(); }
}
function viewAfter_(recs) {
  if (recs.length > KDB.VIEW_MAX) return;
  try { writeView_(recs); } catch (e) { try { log_([[new Date(), user_(), 'エラー', '', '一覧シート: ' + e.message]]); } catch (e2) {} }
}
function writeView_(recs) {
  var schema = metaAll_().schema || { name: 'データ', fields: [] }, fs = schema.fields;
  var CK = { ok: '確認完了', ng: '要確認' };
  var head = ['No.'].concat(fs.map(function (f) { return f.n; }), ['登録日時', '更新日時', '照合', '照合メモ']);
  var rows = recs.filter(function (r) { return !r.del; }).sort(function (a, b) { return a.no - b.no; }).map(function (r) {
    return [r.no].concat(fs.map(function (f) {
      var x = (r.v || {})[f.id];
      if (f.t === 'check') return x ? '○' : '';
      if (f.t === 'number' && x !== '' && x != null && !isNaN(Number(x))) return Number(x);
      return x == null || x === '' ? '' : "'" + String(x);
    }), [fmt_(r.t), r.u ? fmt_(r.u) : '', CK[r.ck] || '', r.ckm ? "'" + r.ckm : '']);
  });
  var note = ['※ 見る用の表です（アプリで入力した内容が自動で入ります）。ここを直してもアプリには反映されません。本当のデータは隠しシート「_records」にあります。'];
  var grid = [note].concat([head], rows);
  var s = ss_().getSheetByName(KDB.VIEW) || ss_().insertSheet(KDB.VIEW);
  var w = head.length, oldR = s.getLastRow(), oldC = s.getLastColumn();
  var W = Math.max(w, oldC, 1), H = Math.max(grid.length, oldR);
  if (s.getMaxColumns() < W) s.insertColumnsAfter(s.getMaxColumns(), W - s.getMaxColumns());
  var out = [];
  for (var i = 0; i < H; i++) { var r = grid[i] || [], o = []; for (var j = 0; j < W; j++) o.push(r[j] === undefined ? '' : r[j]); out.push(o); }
  s.getRange(1, 1, H, W).setValues(out);
  try { s.setFrozenRows(2); } catch (e) {}
}
function fmt_(t) {
  var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; };
  return "'" + d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
