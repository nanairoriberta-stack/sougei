// 画面を本当に開いて、CSVを置く→未登録を登録→開所日→Excelを保存 まで
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const D = require('./testdata.js'), X = require('../pw/node_modules/exceljs');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('../pw/node_modules/playwright')); }
let ng = 0; const t = (n, ok) => { console.log((ok ? '✔ ' : '✘ ') + n); if (!ok) ng++; };
(async () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ec-')), html = path.join(T, 'e.html'), csv = path.join(T, 'SSGCSV047.CSV');
  fs.writeFileSync(path.join(T, 'c.json'), JSON.stringify(D.config())); execFileSync('node', [path.join(__dirname, 'build.js'), path.join(T, 'c.json'), html]);
  const L = D.month([['青空 一', [1, 2, 3, 4, 5]], ['白雲 二', [1, 2]], ['新入 六', [1]]], ['青空 一4']).concat([['青空 一', '2026/11/21', [['活動', '<b>短い</b>']]]]);
  fs.writeFileSync(csv, D.csv(L));
  const b = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' }, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) }), cx = await b.newContext({ acceptDownloads: true }), p = await cx.newPage(), errs = [], net = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('request', r => /^http/.test(r.url()) && net.push(r.url())); p.on('dialog', d => d.accept());
  const txt = () => p.textContent('#app'), run = p.locator('[data-a=run]');
  await p.goto('file://' + html); await p.setInputFiles('#file', csv); await p.waitForSelector('#unknown');
  t('事業所を自動で選ぶ', await p.getAttribute('[data-a=off][data-k=yome]', 'aria-pressed') === 'true');
  t('未登録の人が出て、決めるまで押せない', /未登録の利用者が 1 人/.test(await txt()) && await run.isDisabled());
  await p.click('[data-a=reg]'); t('曜日を選ばずに登録はできない', /施設を選んでください/.test(await txt()));
  await p.selectOption('[data-new="新入 六"][data-f="0"]', '嫁島'); await p.click('[data-a=reg]');
  t('祝日を決めるまで押せない・土曜の記録を知らせる', await run.isDisabled() && /11\/3\(火\)・11\/23\(月\) は開所でしたか/.test(await txt()) && /11\/21\(土\) は休みになっていますが、記録があります/.test(await txt()));
  for (const d of ['03', '21', '23']) await p.click(`[data-day="2026-11-${d}"]`);
  await run.click(); await p.waitForSelector('#result');
  const num = await p.$$eval('#result table tr', a => a.map(r => r.children[1].textContent));
  t('件数 ' + num.slice(1), num.slice(1).join() === '1,0,12,1,0,4,18');
  await p.click('[data-a=show][data-i="3"]'); t('中身が見られる（記録の < はそのままの字）', /<b>短い<\/b>/.test(await txt()));
  const dl = []; p.on('download', d => dl.push(d)); await p.locator('[data-a=xl]').first().click(); for (let i = 0; i < 100 && dl.length < 2; i++) await p.waitForTimeout(100);
  t('Excelが2つ ' + dl.map(d => d.suggestedFilename()), dl.map(d => d.suggestedFilename()).join() === 'エラーチェック_嫁島_11月.xlsx,エラーチェック_シエル_11月.xlsx');
  const w = new X.Workbook(); await w.xlsx.readFile(await dl[0].path()); t('Excelの中身', w.getWorksheet('60文字未満記録').getCell('F2').value === '<b>短い</b>' && w.getWorksheet('サマリー').getCell('B12').result === 18 || w.getWorksheet('サマリー').getCell('B12').value === 18);
  await p.reload(); await p.setInputFiles('#file', csv); await p.waitForSelector('[data-a=run]');
  t('開き直しても登録・開所日が残る', !(await p.$('#unknown')) && await run.isEnabled());
  await p.click('[data-tab=set]'); await p.fill('[data-u="0"][data-f="from"]', '2026-11-05'); await p.press('[data-u="0"][data-f="from"]', 'Tab'); await p.waitForTimeout(50);
  await p.click('[data-tab=run]'); await run.click(); t('利用開始日を入れると③が1件へる', (await p.locator('#result table tr').nth(3).locator('td').nth(1).textContent()) === '11');
  await p.click('[data-tab=set]'); const [ex] = await Promise.all([p.waitForEvent('download'), p.click('[data-a=exp]')]), cf = await ex.path();
  await p.click('[data-a=reset]'); t('最初の設定に戻す', await p.locator('[data-f=n]').count() === 5);
  await p.setInputFiles('#cfile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"offices":{}}') }); await p.waitForSelector('.msg.ng'); t('ちがうファイルは読まない', await p.locator('[data-f=n]').count() === 5);
  await p.setInputFiles('#cfile', { name: 'x.json', mimeType: 'application/json', buffer: fs.readFileSync(cf) }); await p.waitForTimeout(200); t('保存した設定を読み込む', await p.locator('[data-f=n]').count() === 6);
  t('外へ通信しない・画面のエラーなし ' + errs.concat(net).join(), !errs.length && !net.length);
  await b.close(); fs.rmSync(T, { recursive: true }); if (ng) process.exit(1); console.log('エラーチェックの画面：全部OK');
})().catch(e => { console.log('✘ ' + e.stack); process.exit(1); });
