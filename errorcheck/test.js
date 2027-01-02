const S = require('./core.js'), D = require('./testdata.js'), X = require('../pw/node_modules/exceljs');
let ng = 0; const t = (n, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) console.log('✔ ' + n); else { ng++; console.log('✘ ' + n + '\n  いま ' + x + '\n  正しい ' + y); } };
const rows = c => S.readRows(c).rows, set = a => Object.fromEntries(a.map(d => ['2026-11-' + d, 1]));
const cnt = R => S.KEYS.map(k => R[k].length);
const OPEN = set(['03', '21', '23']), NO = D.OK.map(x => [...x]);
const W = (i, b) => NO.map((x, j) => j === i ? [x[0], b] : x);
(async () => {
  const c = D.config(), y = c.offices.yome, k = c.offices.kawa;
  // ---- いまの判定
  const Z = D.config().offices, ch = (L, o, op = OPEN, cl = {}) => S.check(rows(D.csv(L)), o, op, cl).facs;
  const KM = [['春田 一', [1, 2, 3, 4, 5]], ['夏木 二', [2, 4]], ['秋本 三', [1, 3, 4]]];
  let N = ch(D.month(KM, ['春田 一3', '夏木 二5', '秋本 三23']).concat([['夏木 二', '2026/11/09'], ['秋本 三', '2026/11/10', [['活動', 'あ']]], ['冬野 四', '2026/11/09', [['活動', 'あ']]]]), Z.kawa);
  t('②はいちばん多い施設に1回だけ・開所日は③に入れず⑥だけ・除外と対象外は出さない', [cnt(N['かわつ']), cnt(N['あいのて'])], [[0, 0, 1, 0, 0, 4], [0, 1, 0, 0, 0, 2]]);
  t('⑥の人と日', [N['かわつ'].ek, N['あいのて'].ek].map(a => a.map(e => e.n + e.d.slice(8))), [['春田 一03', '春田 一21', '秋本 三21', '秋本 三23'], ['夏木 二21', '夏木 二23']]);
  t('閉所の日は③に出さない', [set(['04']), {}].map(c => ch(D.month(KM, ['春田 一4', '秋本 三4']), Z.kawa, {}, c)['かわつ'].em.length), [0, 2]);
  t('月に1行も記録がない人も③に出る', ch(D.month(KM.slice(0, 2)), Z.kawa, {})['かわつ'].em.filter(e => e.n === '秋本 三').length, 13);
  const o1 = ks => cnt(ch([['青空 一', '2026/11/02', ks]], Z.yome, {})['嫁島']).slice(0, 1)[0];
  t('欠席だけの日は①に出さない・欠席と途中の記録は出す・種別が空の行は数えない', [o1([['欠席', '']]), o1([NO[0], ['欠席', '']]), o1([...NO, ['', 'メモ']])], [0, 1, 0]);
  t('土曜（開所でない）・予定外の曜日の記録も①④を見る', ['2026/11/07', '2026/11/05'].map(d => cnt(ch(D.month(KM).concat([['白雲 二', d, [['活動', 'あ']]]]), Z.yome, {})['嫁島']).filter((x, i) => i === 0 || i === 1 || i === 3)), [[1, 0, 1], [1, 1, 1]]);
  t('期間の外の開所日（月の最後の土曜など）も⑥に', ch([['春田 一', '2026/11/02']], Z.kawa, set(['28']))['かわつ'].ek.map(e => e.n + e.d.slice(8)), ['春田 一28', '秋本 三28']);
  t('④⑤の境目', [[1, D.L], [1, D.L.slice(1)], [0, '09:00～16:30'], [0, '9:00~16:30'], [0, '9：00～16:30']].map(([i, b]) => cnt(ch([['春田 一', '2026/11/02', W(i, b)]], Z.kawa, {})['かわつ']).slice(3, 5).join('')), ['00', '10', '00', '01', '01']);
  t('利用開始日の前・終了日のあとは③⑥に出さない', [{}, { from: '2026-11-22' }, { to: '2026-11-02' }].map(x => { const r = ch(D.month(KM, ['春田 一4']), { ...Z.kawa, users: Z.kawa.users.map(a => a.n === '春田 一' ? { ...a, ...x } : a) }, set(['21']))['かわつ']; return r.em.length + r.ek.filter(e => e.n === '春田 一').length; }), [2, 0, 0]);
  // ---- 前のやり方：嫁島・シエル
  const ym = [['青空 一', [1, 2, 3, 4, 5]], ['白雲 二', [1, 2]], ['虹野 三', [1, 2, 3, 4, 5]], ['星川 四', [2, 5]]];
  let L = D.month(ym); let r = S.checkOld('yome', rows(D.csv(L)), y, OPEN, {});
  t('前・嫁島：正しい記録なら ⑥の11/21だけ', cnt(r.facs['嫁島']), [0, 0, 0, 0, 0, 2]);
  t('前・⑥：土曜の開所日は除外(x)の人を出さない・虹野さんは多い方の施設', [r.facs['嫁島'].ek.map(e => e.n), r.facs['シエル'].ek.map(e => e.n)], [['白雲 二', '青空 一'], ['虹野 三']]);
  L = D.month(ym, ['青空 一4', '白雲 二3', '虹野 三4', '虹野 三5']).concat([
    ['白雲 二', '2026/11/05'], ['星川 四', '2026/11/09', [['活動', 'あ']]], ['月山 五', '2026/11/09', [['活動', 'あ']]]]);
  r = S.checkOld('yome', rows(D.csv(L)), y, OPEN, {});
  t('前・②予定外・③記録なし・⑥開所日（③には入れない）、除外と対象外は出さない', [cnt(r.facs['嫁島']), cnt(r.facs['シエル'])], [[0, 1, 2, 0, 0, 3], [0, 0, 1, 0, 0, 1]]);
  t('前・③の人と日', r.facs['嫁島'].em.map(e => e.n + e.d), ['虹野 三2026-11-04', '青空 一2026-11-04']);
  r = S.checkOld('yome', rows(D.csv(D.month(ym, ['青空 一4', '虹野 三4']))), y, OPEN, set(['04']));
  t('前・閉所の日は③に出さない', r.facs['嫁島'].em.length, 0);
  // ①④⑤
  const one = (o, kind, ks) => cnt(S.checkOld(kind, rows(D.csv([[kind === 'yome' ? '青空 一' : '春田 一', '2026/11/02', ks]])), o, {}, {}).facs[o.facs[0]]);
  for (const [o, kind] of [[y, 'yome'], [k, 'kawa']]) {
    t('前・' + kind + '：60文字は可・59文字はエラー・空は見ない', [D.L, D.L.slice(1), '　 \n'].map(b => one(o, kind, W(1, b))[3]), [0, 1, 0]);
    t('前・' + kind + '：文字数は前後の空白を除く・中の改行とカンマと"も数える', one(o, kind, W(1, ' ' + 'い'.repeat(56) + ',"\n改 '))[3], 0);
    t('前・' + kind + '：時刻 ～：は可・~ と ： はエラー', ['9:00～16:30', '09:00～16:30', '9:00~16:30', '9：00～16：30'].map(b => one(o, kind, W(0, b))[4]), [0, 0, 1, 1]);
    t('前・' + kind + '：順序異常・行数異常', [one(o, kind, [NO[1], NO[0], NO[2], NO[3]])[0], one(o, kind, NO.slice(0, 3))[0], one(o, kind, [...NO, ['排泄', '']])[0]], [1, 1, 1]);
  }
  t('前・欠席のある日：嫁島は欠席の行だけ除いて見る、かわつは見ない', [one(y, 'yome', [NO[0], ['欠席', '']])[0], one(k, 'kawa', [NO[0], ['欠席', '']])[0]], [1, 0]);
  t('前・種別が空の行：嫁島は数える、かわつは除く', [one(y, 'yome', [...NO, ['', '']])[0], one(k, 'kawa', [...NO, ['', '']])[0]], [1, 0]);
  // ---- かわつ・あいのて
  const km = [['春田 一', [1, 2, 3, 4, 5]], ['夏木 二', [2, 4]], ['秋本 三', [1, 3, 4]]];
  L = D.month(km, ['春田 一3', '夏木 二5', '秋本 三23']).concat([['夏木 二', '2026/11/09'], ['秋本 三', '2026/11/10', [['活動', 'あ']]], ['春田 一', '2026/11/14', [['活動', 'あ']]]]);
  const go = () => S.checkOld('kawa', rows(D.csv(L)), k, OPEN, {}).facs;
  r = go();
  t('前・かわつ：②は両方に・開所日がいつもの曜日なら③・ちがえば⑥・土曜（開所でない）と除外は見ない', [cnt(r['かわつ']), cnt(r['あいのて'])], [[0, 1, 3, 0, 0, 2], [0, 1, 0, 0, 0, 2]]);
  const F = (o, f, n, x) => ({ ...o, users: o.users.map(a => a.n === n ? { ...a, ...x } : a) });
  t('前・利用開始日の前・終了日のあとは③に出さない', [{ from: '2026-11-09' }, { to: '2026-11-02' }, {}].map(x => S.checkOld('kawa', rows(D.csv(D.month(km, ['春田 一4']))), F(k, '', '春田 一', x), {}, {}).facs['かわつ'].em.length), [0, 0, 1]);
  // ---- 読み取り
  t('未登録の人・全角の空白はそろえる', S.unknown(rows(D.csv([['青空　一', '2026/11/02'], ['新入 六', '2026/11/02']])), y.users), ['新入 六']);
  t('曜日を1つも選んでいない人は未登録あつかい', S.unknown(rows(D.csv([['新入 六', '2026/11/02']])), [{ n: '新入 六', d: ['', '', '', '', ''] }]), ['新入 六']);
  let e = ''; try { S.readRows('a,b\n1,2'); } catch (x) { e = x.message; } t('ちがうCSVは列の名前で知らせる', /「利用者名」.*列がありません/.test(e), true);
  t('Shift-JIS の ～ と ~ を見分ける', S.decode(Uint8Array.from([0x81, 0x60, 0x7e]).buffer), '～~');
  const h = { ...S.holidays(2026), ...S.holidays(2027) };
  t('祝日', ['2026-05-06', '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-23', '2027-01-11', '2027-03-21', '2027-03-22', '2027-07-19'].map(d => h[d] || ''), ['振替休日', '敬老の日', '国民の休日', '秋分の日', 'スポーツの日', '勤労感謝の日', '成人の日', '春分の日', '振替休日', '海の日']);
  // ---- Excel
  const yr = S.check(rows(D.csv(D.month(ym))), y, OPEN, {}), b = new X.Workbook();
  await b.xlsx.load(await S.workbook(X, 'yome', '嫁島', yr.facs['嫁島'], yr.range, ['2026-11-03', '2026-11-21']).xlsx.writeBuffer());
  t('嫁島のシート', b.worksheets.map(w => w.name), ['サマリー', 'パターンエラー', '利用予定外曜日', '記録なし', '60文字未満記録', '時間フォーマットエラー', '開所日記録なし']);
  t('開所日がない月は⑥のシートを出さない（嫁島）', S.workbook(X, 'yome', '嫁島', yr.facs['嫁島'], yr.range, []).worksheets.length, 6);
  t('A4横・1ページ幅・見出しのくり返し', (p => [p.paperSize, p.orientation, p.fitToWidth, p.printTitlesRow])(b.getWorksheet('記録なし').pageSetup), [9, 'landscape', 1, '1:1']);
  if (ng) { console.log('✘ ' + ng + '件 失敗'); process.exit(1); } console.log('エラーチェックのテスト：全部OK');
})();
