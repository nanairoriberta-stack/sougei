// 活動記録CSV（SSGCSV047）のエラーチェックの中身。画面（page.html）とテスト（test.js）で同じものを使う。
// 2027-01-02 依頼者「より正確な方法を考えてもいい・どちらかに寄せていい」→ 2つの事業所の判定を1つにした（judge）：
//  ・種別が空の行は見ない（かわつ側）  ・欠席の日は、欠席の行だけ除いて残りを見る（嫁島側。欠席なのに途中の記録があると①）
//  ・③⑥は登録した全員（かわつ側。月に1行も記録がない人も出る）  ・閉所の日は③に出さない（嫁島側）
//  ・開所日の記録なしは、いつもの利用曜日でも⑥だけ（両方の引き継ぎ書の文のとおり）
//  ・②はその人のいちばん多い施設に1回だけ  ・予定外の曜日・土日の記録も①④⑤を見る（嫁島側）
// 前のやり方（oldYome＝error_check.py、oldKawa＝check.py / make_excel.py）は、昔の件数と合うか確かめるためだけに残す（直さない）。
(function (G) {
  'use strict';
  var DOW = ['月', '火', '水', '木', '金', '土', '日'];
  var z = function (n) { return (n < 10 ? '0' : '') + n; };
  var ms = function (d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); };
  var add = function (d, n) { return new Date(ms(d) + n * 864e5).toISOString().slice(0, 10); };
  var wd = function (d) { return (new Date(ms(d)).getUTCDay() + 6) % 7; };   // 月=0 … 日=6
  var fd = function (d) { return d.replace(/-/g, '/'); };
  var md = function (d) { return +d.slice(5, 7) + '/' + +d.slice(8, 10); };
  var nameKey = function (s) { return String(s).replace(/[\s\u3000]+/g, ' ').trim(); };
  var clen = function (s) { return Array.from(s).length; };

  // ---- CSV ----
  function parseCsv(t) {
    var rows = [], row = [], s = '', q = false, i = 0, n = t.length, c;
    if (t.charCodeAt(0) === 0xFEFF) i = 1;
    for (; i < n; i++) {
      c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { s += '"'; i++; } else q = false; } else s += c; }
      else if (c === '"' && s === '') q = true;
      else if (c === ',') { row.push(s); s = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        row.push(s); s = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = [];
      } else s += c;
    }
    if (s !== '' || row.length) { row.push(s); rows.push(row); }
    return rows;
  }
  function decode(buf) {
    try { var u = new TextDecoder('utf-8', { fatal: true }).decode(buf); if (u.indexOf('利用者名') >= 0) return u; } catch (e) { /* Shift-JIS */ }
    return new TextDecoder('shift_jis').decode(buf);
  }
  // 空欄とみなす文字（元のプログラムの読み方に合わせる）
  var NA = {}; ['', '#N/A', 'N/A', 'NA', 'NaN', 'nan', 'null', 'NULL', 'None', '<NA>', 'n/a'].forEach(function (k) { NA[k] = 1; });
  var val = function (v) { return v == null || NA[v] === 1 ? '' : v; };

  function readRows(text) {
    var t = parseCsv(text), h = (t[0] || []).map(function (x) { return x.trim(); });
    var col = { n: h.indexOf('利用者名'), d: h.indexOf('年月日'), t: h.indexOf('種別'), b: h.indexOf('備考（ケース収集対象）') };
    if (col.b < 0) col.b = h.findIndex(function (x) { return x.indexOf('備考') >= 0; });
    var miss = [['n', '利用者名'], ['d', '年月日'], ['t', '種別'], ['b', '備考（ケース収集対象）']].filter(function (k) { return col[k[0]] < 0; }).map(function (k) { return '「' + k[1] + '」'; });
    if (miss.length) throw new Error('このファイルには ' + miss.join('・') + ' の列がありません。活動記録のCSV（SSGCSV047）か確かめてください。');
    var bad = 0, out = [];
    t.slice(1).forEach(function (r) {
      var n = nameKey(val(r[col.n])), m = /^\s*(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?!\d)/.exec(val(r[col.d])), d = '';
      if (m) { d = m[1] + '-' + z(+m[2]) + '-' + z(+m[3]); if (isNaN(ms(d)) || add(d, 0) !== d) d = ''; }
      if (!n || !d) { bad++; return; }
      out.push({ n: n, d: d, t: val(r[col.t]).trim(), b: val(r[col.b]).trim() });
    });
    if (!out.length) throw new Error('記録が1件も読めませんでした。');
    return { rows: out, bad: bad };
  }

  // ---- 祝日（計算。2027年ごろの決まり） ----
  function holidays(y) {
    var h = {}, put = function (m, d, n) { h[y + '-' + z(m) + '-' + z(d)] = n; };
    var mon = function (m, k) { return 1 + (7 - wd(y + '-' + z(m) + '-01')) % 7 + (k - 1) * 7; };
    var eq = function (b) { return Math.floor(b + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4)); };
    put(1, 1, '元日'); put(1, mon(1, 2), '成人の日'); put(2, 11, '建国記念の日'); put(2, 23, '天皇誕生日'); put(3, eq(20.8431), '春分の日');
    put(4, 29, '昭和の日'); put(5, 3, '憲法記念日'); put(5, 4, 'みどりの日'); put(5, 5, 'こどもの日'); put(7, mon(7, 3), '海の日');
    put(8, 11, '山の日'); put(9, mon(9, 3), '敬老の日'); put(9, eq(23.2488), '秋分の日'); put(10, mon(10, 2), 'スポーツの日');
    put(11, 3, '文化の日'); put(11, 23, '勤労感謝の日');
    Object.keys(h).sort().forEach(function (d) {
      if (wd(d) === 6) { var n = add(d, 1); while (h[n]) n = add(n, 1); h[n] = '振替休日'; }
      var c = add(d, 1), g = add(d, 2); if (h[g] && h[g] !== '振替休日' && !h[c] && wd(c) !== 6) h[c] = '国民の休日';
    });
    return h;
  }

  // ---- 利用者の設定 ----
  // u = {n:名前, d:[月〜金の施設|''(利用なし)|'x'(除外)], w:土日の開所日(''=いちばん多い施設|施設|'x'), off:対象外, from, to}
  function mainFac(u) {
    var c = {}, best = null;
    u.d.forEach(function (f) { if (f && f !== 'x') c[f] = (c[f] || 0) + 1; });
    u.d.forEach(function (f) { if (c[f] && (best === null || c[f] > c[best])) best = f; });   // 同数なら先の曜日の施設
    return best;
  }
  var cell = function (u, w) { return w < 5 ? u.d[w] : (u.w || ''); };
  var ready = function (u) { return u.off || !!mainFac(u); };
  var inUse = function (u, d) { return !(u.from && d < u.from) && !(u.to && d > u.to); };
  function unknown(rows, users) {
    var ok = {}, seen = {};
    users.forEach(function (u) { if (ready(u)) ok[nameKey(u.n)] = 1; });
    rows.forEach(function (r) { if (!ok[r.n]) seen[r.n] = 1; });
    return Object.keys(seen).sort();
  }
  function range(rows) {
    var a = rows[0].d, b = a;
    rows.forEach(function (r) { if (r.d < a) a = r.d; if (r.d > b) b = r.d; });
    return [a, b];
  }
  function groupDays(rows) {
    var m = new Map();
    rows.forEach(function (r) { var k = r.n + '\t' + r.d; if (!m.has(k)) m.set(k, { n: r.n, d: r.d, k: [] }); m.get(k).k.push(r.t); });
    return Array.from(m.values());
  }
  var isAct = function (t) { return t === '活動' || t === '作業'; };
  var okOrder = function (k) { return k[0] === 'サービス提供時間' && isAct(k[1]) && k[2] === '食事' && isAct(k[3]); };
  var show = function (t) { return t || '（空欄）'; };
  function timeMsg(v) {
    var m = [];
    if (v.indexOf('\u007E') >= 0) m.push('半角チルダ「~」使用');
    if (v.indexOf('\uFF1A') >= 0) m.push('全角コロン「：」使用');
    return m.join(' / ');
  }
  var byName = function (a, b) { return a.n < b.n ? -1 : a.n > b.n ? 1 : a.d < b.d ? -1 : a.d > b.d ? 1 : 0; };
  var blank = function () { return { ep: [], ew: [], em: [], es: [], ef: [], ek: [] }; };

  // open / closed = {日付:1}。返り値 {range, facs:{施設:{ep,ew,em,es,ef,ek}}}（①〜⑥）
  function run(fn, rows, office, open, closed) {
    var U = {}, res = {};
    office.users.forEach(function (u) { U[nameKey(u.n)] = u; });
    office.facs.forEach(function (f) { res[f] = blank(); });
    var rg = fn(rows, office, U, open, closed, res);
    office.facs.forEach(function (f) { Object.keys(res[f]).forEach(function (k) { res[f][k].sort(byName); }); });
    return { range: rg, facs: res };
  }
  var check = function (rows, office, open, closed) { return run(judge, rows, office, open, closed); };
  var checkOld = function (kind, rows, office, open, closed) { return run(kind === 'yome' ? oldYome : oldKawa, rows, office, open, closed); };

  // いまの判定（どちらの事業所も同じ）
  function judge(all, office, U, open, closed, res) {
    var rg = range(all), have = {};
    var fac = function (n, d) {       // 出す施設。null＝出さない（除外・対象外）
      var u = U[n]; if (!u || u.off) return null;
      var c = cell(u, wd(d)); return c === 'x' ? null : c || mainFac(u);
    };
    var rows = all.filter(function (r) { return r.t && fac(r.n, r.d); });
    rows.forEach(function (r) { have[r.n + '\t' + r.d] = 1; });
    groupDays(rows.filter(function (r) { return r.t !== '欠席'; })).forEach(function (x) {      // ①
      var e = x.k.length !== 4 ? '行数異常（' + x.k.length + '行）' : okOrder(x.k) ? '' : '順序異常';
      if (e) res[fac(x.n, x.d)].ep.push({ n: x.n, d: x.d, kind: e, order: x.k.join(' → ') });
    });
    groupDays(rows).forEach(function (x) {                                                     // ②
      var w = wd(x.d); if (w > 4 || open[x.d] || closed[x.d] || U[x.n].d[w]) return;
      res[fac(x.n, x.d)].ew.push({ n: x.n, d: x.d, type: x.k.join(' / '), msg: DOW[w] + '曜日はスケジュール外の利用日' });
    });
    office.users.forEach(function (u) {                                                        // ③⑥
      var n = nameKey(u.n);
      for (var d = rg[0]; d <= rg[1]; d = add(d, 1)) {
        var f = fac(n, d), w = wd(d); if (!f || have[n + '\t' + d] || !inUse(u, d)) continue;
        if (open[d]) res[f].ek.push({ n: n, d: d, msg: '開所日に記録なし' });
        else if (w < 5 && u.d[w] && !closed[d]) res[f].em.push({ n: n, d: d, msg: '記録なし（利用予定日）' });
      }
      Object.keys(open).forEach(function (d) {      // 記録の期間の外にある開所日（月の最後の土曜など）
        var f = fac(n, d); if (f && (d < rg[0] || d > rg[1]) && inUse(u, d)) res[f].ek.push({ n: n, d: d, msg: '開所日に記録なし' });
      });
    });
    rows.forEach(function (r) {
      var f = fac(r.n, r.d), l = clen(r.b);
      if (isAct(r.t) && l > 0 && l < 60) res[f].es.push({ n: r.n, d: r.d, type: r.t, len: l, text: r.b });      // ④
      var m = r.t === 'サービス提供時間' ? timeMsg(r.b) : ''; if (m) res[f].ef.push({ n: r.n, d: r.d, msg: m, text: r.b });   // ⑤
    });
    return rg;
  }

  // 前のやり方：嫁島・シエル（error_check.py）
  function oldYome(rows, office, U, open, closed, res) {
    var rg = range(rows), skip = function (d) { return open[d] || closed[d]; };
    var groupOf = function (n, d) {
      var u = U[n]; if (!u || u.off) return null;
      var c = cell(u, wd(d)); return c === 'x' ? null : c || mainFac(u);
    };
    office.facs.forEach(function (g) {
      var R = res[g], gd = rows.filter(function (r) { return groupOf(r.n, r.d) === g; }), have = {};
      gd.forEach(function (r) { (have[r.n] = have[r.n] || {})[r.d] = 1; });
      // ① 欠席の行は除く
      groupDays(gd.filter(function (r) { return r.t !== '欠席'; })).forEach(function (x) {
        var e = x.k.length !== 4 ? '行数異常（' + x.k.length + '行）' : okOrder(x.k) ? '' : '順序異常';
        if (e) R.ep.push({ n: x.n, d: x.d, kind: e, order: x.k.map(show).join(' → ') });
      });
      // ② 開所日・閉所の日・土日は見ない
      groupDays(gd.filter(function (r) { var w = wd(r.d); return !skip(r.d) && w < 5 && !U[r.n].d[w]; })).forEach(function (x) {
        R.ew.push({ n: x.n, d: x.d, type: x.k.map(show).join(' / '), msg: DOW[wd(x.d)] + '曜日はスケジュール外の利用日' });
      });
      // ③⑥ その月にこの施設の記録が1件でもある人だけ
      Object.keys(have).forEach(function (n) {
        var u = U[n], all = u.d.every(function (c) { return c && c !== 'x'; });
        for (var d = rg[0]; d <= rg[1]; d = add(d, 1)) {
          var w = wd(d);
          if (w > 4 || skip(d) || !u.d[w] || groupOf(n, d) !== g || have[n][d] || !inUse(u, d)) continue;
          R.em.push({ n: n, d: d, msg: all ? '記録なし（平日）' : '記録なし（利用予定日）' });
        }
        Object.keys(open).forEach(function (d) {
          if (groupOf(n, d) === g && !have[n][d] && inUse(u, d)) R.ek.push({ n: n, d: d, msg: '開所日に記録なし' });
        });
      });
      gd.forEach(function (r) {
        var l = clen(r.b);
        if (isAct(r.t) && l > 0 && l < 60) R.es.push({ n: r.n, d: r.d, type: r.t, len: l, text: r.b });          // ④
        var m = r.t === 'サービス提供時間' ? timeMsg(r.b) : ''; if (m) R.ef.push({ n: r.n, d: r.d, msg: m, text: r.b });   // ⑤
      });
    });
    return rg;
  }

  // 前のやり方：かわつ・あいのて（check.py / make_excel.py）
  function oldKawa(all, office, U, open, closed, res) {
    var rows = all.filter(function (r) { var u = U[r.n]; return r.t && u && !u.off && cell(u, wd(r.d)) !== 'x'; });
    if (!rows.length) return range(all);
    var rg = range(rows), have = {};
    rows.forEach(function (r) { have[r.n + r.d] = 1; });
    var target = function (n, d) {      // 出す施設。null＝見ない（土日・予定外の曜日）
      var w = wd(d), c = cell(U[n], w);
      if (w > 4 && !open[d]) return null;
      return c || (open[d] ? mainFac(U[n]) : null);
    };
    groupDays(rows).forEach(function (x) {
      var w = wd(x.d), f = target(x.n, x.d);
      if (w > 4 && !open[x.d]) return;
      if (!f) {                          // ② 両方の施設に同じものを出す
        office.facs.forEach(function (g) { res[g].ew.push({ n: x.n, d: x.d, type: x.k.join(' / '), msg: DOW[w] + '曜日はスケジュール外の利用日' }); });
        return;
      }
      if (x.k.indexOf('欠席') >= 0) return;
      var e = x.k.length !== 4 ? '行数異常(' + x.k.length + '行)' : okOrder(x.k) ? '' : '順序異常';   // ①
      if (e) res[f].ep.push({ n: x.n, d: x.d, kind: e + (open[x.d] && !cell(U[x.n], w) ? '(開所日)' : ''), order: x.k.join(' → ') });
    });
    for (var d = rg[0]; d <= rg[1]; d = add(d, 1)) {
      var w = wd(d);
      if (w > 4 && !open[d]) continue;
      office.users.forEach(function (u) {
        var n = nameKey(u.n), c = cell(u, w);
        if (u.off || c === 'x' || (!c && !open[d]) || have[n + d] || !inUse(u, d)) return;
        var f = c || mainFac(u); if (!f) return;
        // いつもの利用曜日が開所日に当たった人は③になる
        var k6 = open[d] && (w > 4 || !c);
        res[f][k6 ? 'ek' : 'em'].push({ n: n, d: d, msg: k6 ? '開所日に記録なし' : '記録なし(利用予定日)' });
      });
    }
    rows.forEach(function (r) {
      var f = target(r.n, r.d), l = clen(r.b); if (!f) return;
      if (isAct(r.t) && l > 0 && l < 60) res[f].es.push({ n: r.n, d: r.d, type: r.t, len: l, text: r.b });
      var m = r.t === 'サービス提供時間' ? timeMsg(r.b) : ''; if (m) res[f].ef.push({ n: r.n, d: r.d, msg: m, text: r.b });
    });
    return rg;
  }

  // ---- 出す表（画面とExcelで同じ） ----
  var KEYS = ['ep', 'ew', 'em', 'es', 'ef', 'ek'];
  function tables(kind, R) {
    var y = kind === 'yome', H = ['利用者名', '日付', '曜日'];
    var b = function (r) { return [r.n, fd(r.d), DOW[wd(r.d)]]; };
    var T = function (key, title, label, note, heads, f, widths, fill, long) {
      return { key: key, title: title, label: label, note: note, heads: H.concat(heads), rows: R[key].map(function (r) { return b(r).concat(f(r)); }), widths: widths, fill: fill || '595959', long: long || [] };
    };
    return [
      T('ep', 'パターンエラー', '① パターンエラー', y ? '種別の順序・行数異常（開所日含む）' : '種別の順序・行数異常', ['エラー種別', '実際の種別順'], function (r) { return [r.kind, r.order]; }, y ? [16, 13, 7, 20, 45] : [16, 14, 8, 25, 50], '', [5]),
      T('ew', '利用予定外曜日', '② 利用予定外曜日', 'スケジュール外曜日への記録', ['種別', 'エラー内容'], function (r) { return [r.type, r.msg]; }, y ? [16, 13, 7, 35, 35] : [16, 14, 8, 35, 30], '', [4, 5]),
      T('em', '記録なし', y ? '③ 記録なし（平日）' : '③ 記録なし', '利用予定日に記録がない', ['エラー内容'], function (r) { return [r.msg]; }, y ? [16, 13, 7, 28] : [16, 14, 8, 28]),
      T('es', '60文字未満記録', '④ 60文字未満記録', '活動・作業の備考が60文字未満' + (y ? '（開所日含む）' : ''), ['種別', '文字数', '記録内容'], function (r) { return [r.type, r.len, r.text]; }, y ? [16, 13, 7, 9, 8, 55] : [16, 14, 8, 10, 10, 65], '', [6]),
      y ? T('ef', '時間フォーマットエラー', '⑤ 時間フォーマットエラー', '半角チルダ・全角コロンの使用（開所日含む）', ['記録内容', 'エラー内容'], function (r) { return [r.text, r.msg]; }, [16, 13, 7, 25, 35], '8B0000')
        : T('ef', '時間表記エラー', '⑤ 時間表記エラー', 'サービス提供時間に半角「~」・全角「：」を使用', ['エラー内容', '記録内容'], function (r) { return [r.msg, r.text]; }, [16, 14, 8, 35, 25], '', [4]),
      T('ek', '開所日記録なし', y ? '⑥ 開所日の記録なし' : '⑥ 開所日記録なし', '開所日に記録がない', ['エラー内容'], function (r) { return [r.msg]; }, y ? [16, 13, 7, 28] : [16, 14, 8, 25], y ? '1F5C2E' : '')
    ];
  }

  // ---- Excel ----
  function workbook(ExcelJS, kind, fac, R, rg, openList) {
    var y = kind === 'yome', FN = y ? 'Arial' : 'Yu Gothic', wb = new ExcelJS.Workbook();
    var line = function (s) { var e = { style: s, color: { argb: 'FF000000' } }; return { left: e, right: e, top: e, bottom: e }; };
    var fill = function (c) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } }; };
    var font = function (s, bold, c) { return { name: FN, size: s, bold: !!bold, color: { argb: 'FF' + (c || '000000') } }; };
    var C = { horizontal: 'center', vertical: 'middle', wrapText: true }, L = { horizontal: 'left', vertical: 'middle', wrapText: true }, V = { vertical: 'middle', wrapText: true };
    var sz = y ? 9 : 10, hb = line(y ? 'thin' : 'medium'), tb = line('thin');
    var put = function (ws, r, c, v, s) { var x = ws.getCell(r, c); x.value = v; Object.assign(x, s); return x; };
    var head = function (ws, r, hs, f) { hs.forEach(function (h, i) { put(ws, r, i + 1, h, { font: font(y ? 9 : 11, true, 'FFFFFF'), fill: fill(f), border: hb, alignment: C }); }); };
    var sheet = function (t, o) {
      var ws = wb.addWorksheet(t);
      Object.assign(ws.pageSetup, { paperSize: 9, orientation: o, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1', blackAndWhite: !y, margins: { left: 0.5, right: 0.5, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } });
      return ws;
    };
    var T = tables(kind, R).filter(function (t) { return !y || t.key !== 'ek' || openList.length; });
    var s = sheet('サマリー', 'portrait');
    put(s, 1, 1, 'エラーチェック サマリー' + (y ? '（' + fac + '）' : '(' + fac + ')'), { font: font(y ? 13 : 14, true) });
    if (!y) { s.mergeCells('A1:C1'); s.getCell('A1').alignment = C; }
    put(s, 3, 1, '対象期間', { font: font(y ? 9 : 11, true) });
    put(s, 3, 2, fd(rg[0]) + ' ～ ' + fd(rg[1]), { font: font(sz) });
    head(s, 5, ['エラー種別', '件数', '備考'], '595959');
    T.forEach(function (t, i) {
      var note = y && t.key === 'ek' ? '開所日（' + openList.map(md).join('・') + '）に記録がない' : t.note;
      [t.label, t.rows.length, note].forEach(function (v, c) {
        var st = { font: font(sz), border: tb, alignment: y ? { vertical: 'middle' } : c === 1 ? C : L };
        if (y) st.fill = fill(i % 2 ? 'FFFFFF' : 'E7E6E6');
        put(s, 6 + i, c + 1, v, st);
      });
    });
    var e = 6 + T.length, sum = T.reduce(function (a, t) { return a + t.rows.length; }, 0);
    ['合計', y ? sum : { formula: 'SUM(B6:B' + (e - 1) + ')', result: sum }, null].forEach(function (v, c) {
      var st = { font: font(y ? 9 : 11, true), border: y ? tb : hb };
      if (!y) { st.fill = fill('E7E6E6'); st.alignment = c ? C : L; }
      put(s, e, c + 1, v, st);
    });
    (y ? [38, 8, 38] : [22, 12, 40]).forEach(function (w, i) { s.getColumn(i + 1).width = w; });
    T.forEach(function (t) {
      var ws = sheet(t.title, 'landscape'), k = 0, prev = null;
      head(ws, 1, t.heads, t.fill); ws.getRow(1).height = y ? 20 : 22;
      t.rows.forEach(function (r, i) {
        if (r[0] !== prev) { k++; prev = r[0]; }                 // 利用者ごとに縞
        r.forEach(function (v, c) {
          var long = t.long.indexOf(c + 1) >= 0 && typeof v === 'string' && v.length > 20;
          put(ws, i + 2, c + 1, v, { font: font(sz), fill: fill(k % 2 ? 'FFFFFF' : 'E7E6E6'), border: tb, alignment: y ? V : long ? L : C });
        });
        if (y) ws.getRow(i + 2).height = 28; else if (t.key === 'es' && r[5].length > 40) ws.getRow(i + 2).height = 30;
      });
      t.widths.forEach(function (w, i) { ws.getColumn(i + 1).width = w; });
    });
    return wb;
  }

  G.SSG = { DOW: DOW, KEYS: KEYS, add: add, wd: wd, fd: fd, md: md, nameKey: nameKey, decode: decode, readRows: readRows, holidays: holidays, mainFac: mainFac, ready: ready, unknown: unknown, range: range, check: check, checkOld: checkOld, tables: tables, workbook: workbook };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.SSG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
