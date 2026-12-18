// 在庫推移に月末までの予測線（12/18 落合さん「在庫推移のグラフに月末にまでの予測線入れて」）のテスト
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_inventory_history.js', 'utf8'), sb);

console.log('■ 予測の計算');
const days = [{ 日付: '2026-12-16', '50kg': 1600, '20kg': 100 }, { 日付: '2026-12-17', '50kg': 1500, '20kg': 110 }];
const rows = (base, step) => { const r = []; for (let d = 18; d <= 31; d++) r.push({ 日付: '2026-12-' + d, 出荷可能: base + step * (d - 18) }); r.push({ 日付: '2027-01-01', 出荷可能: 0 }); return r; };
// 見通しの最初の日（今日 12/18）が起点。50kg は1日 +50、20kg は1日 −10
const sizes = [{ size: '50kg', rows: rows(3000, 50) }, { size: '20kg', rows: rows(800, -10) }];
const fc = sb.invhist_forecast_(days, sizes, '2026-12-18');
chk('★最後の実績（12/17）の次の日から月末（12/31）まで', fc && fc.days[0].日付 === '2026-12-18' && fc.days[fc.days.length - 1].日付 === '2026-12-31' && fc.until === '2026-12-31' && fc.base === '2026-12-17', fc);
chk('★見通しの「出荷可能」の増え減りを最後の実績に足す（水準は基幹のまま）', fc.days[0]['50kg'] === 1500 && fc.days[13]['50kg'] === 1500 + 50 * 13 && fc.days[13]['20kg'] === 110 - 130, fc.days[13]);
chk('来月の日は入れない', !fc.days.some((d) => d.日付 > '2026-12-31'));
const days2 = days.concat([{ 日付: '2026-12-18', '50kg': 1450, '20kg': 120 }]);
const fc2 = sb.invhist_forecast_(days2, sizes, '2026-12-18');
chk('最後の実績の日が見通しにあれば、その日を起点に次の日から', fc2.days[0].日付 === '2026-12-19' && fc2.days[0]['50kg'] === 1500, fc2.days[0]);
chk('見通しが無ければ null', sb.invhist_forecast_(days, [], '2026-12-18') === null && sb.invhist_forecast_([], sizes, '2026-12-18') === null);
chk('月末の日（12/31）は予測なし', sb.invhist_forecast_([{ 日付: '2026-12-31', '50kg': 1, '20kg': 1 }], sizes, '2026-12-31') === null);

const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
(async () => {
  console.log('■ 画面');
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  data.getInventoryTrendData = { updated: 'x', error: null, sheetUrl: 'x', latest: { 日付: '2026-12-17', 総本数: 2000 }, change: { 前回日付: '2026-12-16', 総本数: -90 },
    days, bySizeLatest: {}, forecast: fc };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript((d) => { function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
    if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
    if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } }; }, data);
  fs.writeFileSync(SP + '/trend_fc_page.html', fs.readFileSync(__dirname + '/../gas/noda_dashboard.html', 'utf8'));
  await page.goto('file://' + SP + '/trend_fc_page.html'); await page.waitForTimeout(1500);
  await page.click('[data-tab="prod"]'); await page.waitForTimeout(300);
  await page.$eval('[data-sub="actuals"]', (e) => e.click()); await page.waitForTimeout(800);
  chk('★50kg・20kg に点線の予測', await page.locator('[data-trend-fc="50kg"] polyline[stroke-dasharray]').count() === 1 && await page.locator('[data-trend-fc="20kg"] polyline[stroke-dasharray]').count() === 1);
  const ro = await page.evaluate(() => (document.querySelector('[data-trend-readout]') || {}).innerText || '');
  chk('★上に月末の予測の本数', /月末（12\/31）の予測：50kg 2,150 \/ 20kg −20|月末（12\/31）の予測：50kg 2,150 \/ 20kg -20/.test(ro), ro);
  chk('説明に点線は予測', await page.evaluate(() => /点線は月末までの予測/.test(document.body.innerText)));
  chk('画面のエラーなし', errs.length === 0, errs);
  const el = await page.$('[data-trend-fc="50kg"]'); if (el) await el.scrollIntoViewIfNeeded();
  await page.screenshot({ path: SP + '/trend_fc.png' });
  await b.close();

  console.log('■ 作り置きが無いとき・置場の推移（12/18 2枚目のスクショ）');
  const FC = { error: null, today: '2026-12-18', until: '2026-12-31', sizes: [
    { size: '50kg', rows: rows(3000, 50).filter((r) => r.日付 <= '2026-12-31').map((r) => ({ 日付: r.日付, 出荷可能: r.出荷可能, 在庫: r.出荷可能 + 1000 + 20 * (Number(r.日付.slice(8)) - 18) })) },
    { size: '20kg', rows: rows(800, -10).filter((r) => r.日付 <= '2026-12-31').map((r) => ({ 日付: r.日付, 出荷可能: r.出荷可能, 在庫: r.出荷可能 + 500 })) }] };
  const data2 = {}; Object.keys(REPLY).forEach((k) => { data2[k] = REPLY[k](); });
  data2.getInventoryTrendData = { updated: 'x', error: null, sheetUrl: 'x', latest: { 日付: '2026-12-17', 総本数: 2000 }, change: null, days, bySizeLatest: {} };
  data2.getInventoryForecast = FC;
  data2.getYardDailyTotals = { days: [{ 日付: '2026-12-16', 合計: 6772, '50kg': 6373, '20kg': 228 }, { 日付: '2026-12-17', 合計: 4854, '50kg': 4306, '20kg': 387 }] };
  const b2 = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p2 = await (await b2.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const errs2 = []; p2.on('pageerror', (e) => errs2.push(String(e)));
  await p2.addInitScript((d) => { function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
    if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
    if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } }; }, data2);
  await p2.goto('file://' + SP + '/trend_fc_page.html'); await p2.waitForTimeout(1500);
  await p2.click('[data-tab="prod"]'); await p2.waitForTimeout(300);
  await p2.$eval('[data-sub="actuals"]', (e) => e.click()); await p2.waitForTimeout(800);
  chk('★作り置きが無くても、見通しを取りに行って点線を出す', await p2.locator('[data-trend-fc="50kg"] polyline[stroke-dasharray]').count() === 1);
  const ro2 = await p2.evaluate(() => (document.querySelector('[data-trend-readout]') || {}).innerText || '');
  chk('月末の予測は「出荷可能」の増え減り（50kg 1500＋650）', /50kg 2,150/.test(ro2), ro2);
  await p2.$eval('[data-sub="trend"]', (e) => e.click()); await p2.waitForTimeout(500);
  const op = p2.locator('button:visible', { hasText: '在庫の推移（置場・日ごと）' }).first();
  if (await op.count() && !(await p2.locator('[data-yard-trend-diff]:visible').count())) { await op.click(); await p2.waitForTimeout(400); }
  chk('開いた置場の推移が画面に出ている', await p2.locator('[data-yard-trend-diff]:visible').count() === 1);
  chk('★置場の推移（合計・50kg・20kg）にも点線', await p2.locator('[data-trend-fc="合計"] polyline[stroke-dasharray]').count() === 1 && await p2.locator('[data-trend-fc="20kg"] polyline[stroke-dasharray]').count() >= 1);
  const yd = await p2.locator('[data-yard-trend-diff]:visible').first().innerText().catch(() => '');
  // 置場は「在庫」の増え減り：50kg は 1日 +70（出荷可能 +50 と 在庫の差 +20）、20kg は −10 → 合計 4854 ＋ 13×60 ＝ 5634
  chk('★置場は見通しの「在庫」の増え減り（月末の合計 5,634）', /月末（12\/31）の予測 合計 5,634/.test(yd), yd);
  chk('画面のエラーなし', errs2.length === 0, errs2);
  await p2.evaluate(() => { const e = [...document.querySelectorAll('[data-yard-trend-diff]')].find((x) => x.offsetParent); if (e) e.scrollIntoView(); });
  await p2.screenshot({ path: SP + '/trend_fc_yard.png' });
  await b2.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); process.exit(1); });
