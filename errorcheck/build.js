// エラーチェックの画面を1つのファイルにする： node errorcheck/build.js → out_zip/エラーチェック.html
// 設定は errorcheck/config.json（利用者の名前が入るのでコミットしない。画面の「設定をファイルに保存」で出したものと同じ形）
const fs = require('fs'), path = require('path'), R = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const conf = process.argv[2] || path.join(__dirname, 'config.json'), out = process.argv[3] || path.join(__dirname, '../out_zip/エラーチェック.html');
if (!fs.existsSync(conf)) { console.error('設定のファイルがありません：' + conf); process.exit(1); }
const put = (h, k, v) => { if (!h.includes(k)) throw new Error(k); return h.replace(k, () => v); };
let h = R('page.html');
h = put(h, '/*CONFIG*/null', JSON.stringify(JSON.parse(fs.readFileSync(conf, 'utf8'))).replace(/</g, '\\u003c'));
h = put(h, '/*CORE*/', safe(R('core.js')));
h = put(h, '/*EXCELJS*/', safe(fs.readFileSync(path.join(__dirname, '../pw/node_modules/exceljs/dist/exceljs.min.js'), 'utf8')));
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, h); console.log(out, Math.round(h.length / 1024) + 'KB');
