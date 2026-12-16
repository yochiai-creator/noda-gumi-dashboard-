// 在庫の推移の増減を ＋／− で出す（12/16 落合さん「在庫推移の表示プラスマイナスにして」）のテスト
const fs = require('fs');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  data.getInventoryTrendData = { updated: 'x', error: null, sheetUrl: 'x', latest: { 日付: '2026-12-15', 総本数: 12345 }, change: { 前回日付: '2026-12-14', 総本数: -120 },
    days: [{ 日付: '2026-12-13', '50kg': 6000, '20kg': 6400 }, { 日付: '2026-12-14', '50kg': 6100, '20kg': 6365 }, { 日付: '2026-12-15', '50kg': 5980, '20kg': 6365 }], bySizeLatest: {} };
  data.getYardDailyTotals = { days: [{ 日付: '2026-12-13', 合計: 9000, '50kg': 4000, '20kg': 5000 }, { 日付: '2026-12-14', 合計: 9150, '50kg': 4100, '20kg': 5050 }, { 日付: '2026-12-15', 合計: 9080, '50kg': 4100, '20kg': 4980 }] };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript((d) => { function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
    if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
    if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } }; }, data);
  fs.writeFileSync(SP + '/trend_page.html', fs.readFileSync(__dirname + '/../gas/noda_dashboard.html', 'utf8'));
  await page.goto('file://' + SP + '/trend_page.html'); await page.waitForTimeout(1500);
  await page.click('[data-tab="prod"]'); await page.waitForTimeout(300);
  await page.$eval('[data-sub="actuals"]', (e) => e.click()); await page.waitForTimeout(800);
  chk('★在庫推移の前回比は ▲▼ でなく −120', (await page.evaluate(() => (document.querySelector('[data-inv-change]') || {}).innerText)) === '−120');
  await page.evaluate(() => { const s = document.querySelectorAll('svg rect[fill="transparent"]'); });
  const el = await page.$('[data-inv-change]'); if (el) await el.scrollIntoViewIfNeeded();
  await page.screenshot({ path: SP + '/trend1.png' });
  await page.$eval('[data-sub="trend"]', (e) => e.click()); await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('button')].filter((x) => /在庫の推移（置場/.test(x.innerText) && /ひらく/.test(x.innerText)).forEach((x) => x.click()));
  await page.waitForTimeout(300);
  const y = await page.evaluate(() => (document.querySelector('[data-yard-trend-diff]') || {}).innerText || '');
  chk('★在庫の推移（置場）：一番新しい日の本数と前の日からの ＋／−（合計 −70・50kg ±0・20kg −70）', /12\/15（12\/14 から）/.test(y) && /合計\s+9,080\s+−70/.test(y) && /50kg\s+4,100\s+±0/.test(y) && /20kg\s+4,980\s+−70/.test(y), y);
  await page.screenshot({ path: SP + '/trend2.png' });
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
