// 在庫の見通し（12/7 落合さん「出荷予定と生産予定を見て在庫推移と出荷可能本数がわかる様にしたい」
//   → 2回目「違う」：出荷は配車表、生産は容器班別日程計画の日別、日ごとの表）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, Infinity };
vm.createContext(sb);
['noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_prod_plan.js', 'noda_stock_recon.js', 'noda_stock_forecast.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 在庫照会CSV');
const H = ['倉庫', '拠点', 'O1', 'O2', '分類1', '分類', '刻印月', '開始', '終了', '出荷日', '実在庫数', '引当済数', '引当可能数', '仕様'];
const R = (kind, real, asg, free, spec) => ['本社', '', '', '', '', kind, '', 'HEP1', 'HEP100', '', String(real), String(asg), String(free), spec || '−−−'];
const st = sb.sfc_kikanStock_([H, R('５０Ｋ　ＬＰＧ容器（軽量型）', 1000, 300, 700), R('５０Ｋ　ＬＰＧ容器（軽量型）', 200, 0, 200, '底黒'), R('２０Ｋ　ＬＰＧ容器（三部軽量）', 500, 100, 400)]);
chk('★実在庫は仕様つきも全部', st['50kg'].実在庫 === 1200 && st['20kg'].実在庫 === 500, st);

console.log('■ 容器班別日程計画の日別（12月 Rev1 の本文）');
const PDF = '12月刻印← →1月刻印 1 2 3 ... 【50k加】 時間外 3.0 4.0 稼働時間 8.2 8.2 10.1 16,000 50kg=6台 ＋0 1300 1300 1600 1700 0 0 0 1700 1700 0 1700 0 0 1700 0 1700 0 1700 0 0 1700 0 0 0 0 0 0 1200 600 0 0 19,600 ' +
  '【50k品】 時間外 稼働時間 7.5 7.5 7.5 9.8 0.0 16,000 50kg ＋0 1300 1300 1300 1700 0 0 0 1700 1700 0 1700 0 0 1700 0 1700 0 1700 0 0 1700 300 0 0 0 0 0 1200 600 0 0 19,600 30k把 残50kg 600 600 600 900 ' +
  '【20k加】 時間外 2.0 9,200 20kg ＋0 0 0 0 0 1300 0 1300 0 0 1300 0 1300 0 0 1300 0 1300 0 1000 0 0 0 600 0 1200 0 0 0 0 0 0 10,600 その他 ' +
  '【20k品】 時間外 稼働時間 0.0 9,200 20kg ＋0 0 0 0 0 1300 0 1300 0 0 1300 0 1300 0 0 1300 0 1300 0 1000 0 0 0 600 0 1200 0 0 0 0 0 0 10,600 8k 3P 残20kg 600 600';
const pd = sb.sfc_planDays_(PDF, 31);
chk('★50kg は「品」の行（12/3 は 1300・12/22 は 300。加工の行は 1600・0）', pd['50kg'] && pd['50kg'].工程 === '品' && pd['50kg'].日別[2] === 1300 && pd['50kg'].日別[21] === 300 && pd['50kg'].月計 === 19600 && pd['50kg'].日別.length === 31, pd['50kg']);
chk('★20kg も「品」の行（12/5(土) 1300・12/19 1000）', pd['20kg'] && pd['20kg'].日別[4] === 1300 && pd['20kg'].日別[18] === 1000 && pd['20kg'].月計 === 10600, pd['20kg']);
chk('「品」の行が無ければ加工の行', sb.sfc_planDays_(PDF.replace('【50k品】', '').replace('16,000 50kg ＋0 1300 1300 1300', 'x'), 31)['50kg'].工程 === '加工');
chk('日別の合計が月計と合わなければ読まない', sb.sfc_planDays_('【50k品】 50kg ＋0 100 100 100 999,999', 31)['50kg'] === null && sb.sfc_planDays_('', 31)['20kg'] === null);

console.log('■ 配車表の出荷');
const vals = []; vals[sb.DISPATCH_CONFIG.ROW_GOUKEI] = []; const G = vals[sb.DISPATCH_CONFIG.ROW_GOUKEI];
G[3] = 200; G[4] = 300; G[6] = '50'; G[7] = ''; G[9] = 999; G[10] = 999;
const blocks = [{ days: [{ date: '2026-12-04', q20col: 9, q50col: 10 }, { date: '2026-12-07', q20col: 3, q50col: 4 }, { date: '2026-12-08', q20col: 6, q50col: 7 }, { date: '2026-12-09', q20col: null }] }];
const ship = sb.sfc_dispatch_(vals, blocks, '2026-12-07', '2027-01-05');
chk('★合計の行の20k・50kの列（今日より前は入れない）', JSON.stringify(ship) === '{"2026-12-07":{"20kg":200,"50kg":300},"2026-12-08":{"20kg":50,"50kg":0}}', ship);

console.log('■ 日ごとの表');
const T = sb.sfc_table_('2026-12-07', '2026-12-10', { '50kg': { 実在庫: 1000 }, '20kg': { 実在庫: 500 } },
  { '2026-12-07': { '50kg': 300, '20kg': 0 }, '2026-12-08': { '50kg': 2500, '20kg': 0 }, '2026-12-10': { '50kg': 100, '20kg': 0 } },
  { '2026-12': pd });
const t50 = T.find((x) => x.size === '50kg'), r = t50.rows;
chk('★在庫＝実在庫＋生産−出荷（12/7 生産0・出荷300 → 700、12/10 は生産0・出荷100 → 1500）', r.map((x) => x.在庫).join() === '700,-100,1600,1500', r.map((x) => x.在庫));
// ★ 出せる在庫は作った日の翌々日に増える（12/8 の 1700 は 12/10 から）。出荷可能はその日から先でいちばん少ない出せる在庫
chk('★出せる在庫（翌々日から）', r.map((x) => x.出せる在庫).join() === '700,-1800,-1800,-200', r.map((x) => x.出せる在庫));
chk('★出荷可能＝その日から先でいちばん少ない出せる在庫', r.map((x) => x.出荷可能).join() === '-1800,-1800,-1800,-200' && t50.今日の出荷可能 === -1800, r.map((x) => x.出荷可能));
{
  // 12/6 から：昨日（12/5(土)）つくった 20kg 1300本は在庫には入っているが、出せるのは明日（12/7）から
  const T2 = sb.sfc_table_('2026-12-06', '2026-12-09', { '50kg': { 実在庫: 0 }, '20kg': { 実在庫: 2000 } }, {}, { '2026-12': pd }).find((x) => x.size === '20kg');
  chk('★昨日つくった分は受検待ち（明日から出せる）', T2.受検待ち === 1300 && T2.rows.map((x) => x.出せる在庫).join() === '700,2000,2000,3300' && T2.rows.map((x) => x.在庫).join() === '2000,3300,3300,3300', [T2.受検待ち, T2.rows.map((x) => x.出せる在庫), T2.rows.map((x) => x.在庫)]);
  chk('今日出せる本数は受検待ちを除く', T2.今日の出荷可能 === 700);
}
chk('★足りなくなる日・いちばん少ない日・配車表に無い日の出荷は null', t50.足りなくなる日 === '2026-12-08' && t50.最少の日 === '2026-12-08' && r[2].出荷 === null && r[1].出荷 === 2500, t50);
chk('日程計画が無い月は「計画なし」（null）', sb.sfc_table_('2026-12-31', '2027-01-01', { '50kg': { 実在庫: 10 } }, {}, { '2026-12': pd, '2027-01': null })[0].rows[1].生産 === null);

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const big = sb.sfc_table_('2026-12-07', '2026-12-20', { '50kg': { 実在庫: 5000 }, '20kg': { 実在庫: 2000 } },
    { '2026-12-07': { '50kg': 300, '20kg': 100 }, '2026-12-08': { '50kg': 900, '20kg': 0 }, '2026-12-15': { '50kg': 2500, '20kg': 400 } }, { '2026-12': pd });
  const reply = JSON.parse(JSON.stringify({ error: null, today: '2026-12-07', until: '2026-12-20', at: '', csv: '容器在庫照会(26.12.7E)分.csv', csvDay: '2026-12-07',
    plans: [{ 月: '2026-12', ファイル: '２６年１２月容器班別日程計画 Rev1.pdf', 読めた: ['50kg', '20kg'] }], sizes: big, notes: [] }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getStockForecast: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/fc_page.html', html);
  await page.goto('file://' + SP + '/fc_page.html#ship');
  await page.waitForTimeout(1500);
  console.log('■ 画面');
  chk('★出荷の進捗に「在庫の見通し」（開くまで読まない）', await page.locator('[data-stock-forecast]').count() === 1 && (await page.evaluate(() => window.__calls.length)) === 0);
  await page.$eval('[data-stock-forecast] button', (e) => e.click());
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('[data-stock-forecast]').innerText);
  const b50 = big.find((x) => x.size === '50kg');
  chk('★今日出せる本数・いちばん少ない日・最後の日の在庫', new RegExp('今日 出せる本数\\s+' + Math.max(0, b50.今日の出荷可能).toLocaleString() + '本').test(t) && /いちばん少ない日/.test(t) && new RegExp('12/20\\(日\\)の在庫\\s+' + b50.終わりの在庫.toLocaleString() + '本').test(t), t.slice(0, 400));
  const tb = await page.evaluate(() => document.querySelector('[data-forecast-table]').innerText);
  chk('★日ごとの表がはじめから出る（生産＋・出荷−・在庫・出荷可能）', /12\/7\(月\)\s+—\s+−300\s+4,700/.test(tb) && /12\/8\(火\)\s+\+1,700\s+−900\s+5,500/.test(tb) && /12\/12\(土\)\s+—\s+—/.test(tb), tb.slice(0, 300));
  chk('グラフははじめはたたむ', await page.locator('[data-forecast-chart]').count() === 0);
  await page.$eval('[data-forecast-chart-toggle]', (e) => e.click()); await page.waitForTimeout(100);
  chk('グラフで見る（線2本）', await page.locator('[data-forecast-chart] polyline').count() === 2);
  chk('出し方の説明（配車表）', /この表の出し方/.test(t));
  await page.$eval('[data-forecast-size="20kg"]', (e) => e.click()); await page.waitForTimeout(100);
  chk('サイズを切り替える', await page.locator('[data-forecast-body="20kg"]').count() === 1);
  await page.$eval('[data-forecast-reload]', (e) => e.click()); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  await page.$eval('[data-forecast-size="50kg"]', (e) => e.click()); await page.waitForTimeout(100);
  await page.evaluate(() => document.querySelector('[data-stock-forecast]').scrollIntoView());
  await page.screenshot({ path: SP + '/stock_forecast.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
