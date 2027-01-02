// テスト用の架空の設定とCSV（本物の利用者の名前は入れない）
const u = (n, d, o) => ({ n, d: d.split(',').map(x => ({ A: 'F1', B: 'F2', '-': '', x: 'x' })[x]), w: '', off: false, from: '', to: '', ...o });
const fix = (us, f) => us.map(a => ({ ...a, d: a.d.map(x => x === 'F1' ? f[0] : x === 'F2' ? f[1] : x) }));
const Y = ['嫁島', 'シエル'], K = ['かわつ', 'あいのて'];
exports.config = () => ({
  offices: {
    yome: { name: '嫁島・シエル', facs: Y, users: fix([u('青空 一', 'A,A,A,A,A'), u('白雲 二', 'A,A,-,-,-'), u('虹野 三', 'B,B,A,B,B'), u('星川 四', 'x,A,x,x,A', { w: 'x' }), u('月山 五', '-,-,-,-,-', { off: true })], Y) },
    kawa: { name: 'かわつ・あいのて', facs: K, users: fix([u('春田 一', 'A,A,A,A,A'), u('夏木 二', '-,B,-,A,-'), u('秋本 三', 'A,x,A,A,x'), u('冬野 四', '-,-,-,-,-', { off: true })], K) }
  }, days: { yome: {}, kawa: {} }
});
const L = 'あ'.repeat(60), OK = [['サービス提供時間', '9:00～16:30'], ['活動', L], ['食事', ''], ['作業', L]];
exports.OK = OK; exports.L = L;
const q = s => '"' + String(s).replace(/"/g, '""') + '"';
exports.csv = list => ['番号,利用者名,グループ1,年月日,種別,備考（ケース収集対象）'].concat(list.flatMap(([n, d, k]) => (k || OK).map(([t, b]) => ['1', n, 'g', d, t, b].map(q).join(',')))).join('\r\n') + '\r\n';
// 2026年11月（11/2〜11/30）の平日すべてに正しい記録
exports.month = (names, skip = []) => { const o = []; for (let i = 2; i <= 30; i++) { const d = '2026/11/' + String(i).padStart(2, '0'), w = new Date(Date.UTC(2026, 10, i)).getUTCDay(); if (w % 6) names.forEach(([n, ws]) => { if (ws.includes(w) && !skip.includes(n + i)) o.push([n, d]); }); } return o; };
