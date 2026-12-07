// 在庫の見通し（12/7 落合さん「出荷予定と生産予定を見て在庫推移と出荷可能本数がわかる様にしたい」）のテスト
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
['noda_stock_recon.js', 'noda_ship_ready.js', 'noda_stock_forecast.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 在庫照会CSV');
const H = ['倉庫', '拠点', 'O1', 'O2', '分類1', '分類', '刻印月', '開始', '終了', '出荷日', '実在庫数', '引当済数', '引当可能数', '仕様'];
const R = (kind, real, asg, free, spec) => ['本社', '', '', '', '', kind, '', 'HEP1', 'HEP100', '', String(real), String(asg), String(free), spec || '−−−'];
const st = sb.sfc_kikanStock_([H, R('５０Ｋ　ＬＰＧ容器（軽量型）', 1000, 300, 700), R('５０Ｋ　ＬＰＧ容器（軽量型）', 200, 0, 200, '底黒'), R('２０Ｋ　ＬＰＧ容器（三部軽量）', 500, 100, 400)]);
chk('★実在庫は全部・引当可能は仕様が空のものだけ', st['50kg'].実在庫 === 1200 && st['50kg'].引当可能 === 700 && st['50kg'].仕様つき === 200 && st['20kg'].実在庫 === 500 && st['20kg'].引当可能 === 400, st);

console.log('■ 生産予定');
chk('直近の速さ（作った日の平均・今日は入れない）', JSON.stringify(sb.sfc_rate_([{ 日付: '2026-12-03', '50kg': 400, '20kg': 0 }, { 日付: '2026-12-04', '50kg': 600, '20kg': 300 }, { 日付: '2026-12-07', '50kg': 9999 }], '2026-12-07')) === '{"50kg":500,"20kg":300,"30kg":0}');
// 12/7（月）から。12月の平日は 7〜11, 14〜18, 21〜25, 28〜31 の 19日
const prod = sb.sfc_production_('2026-12-07', 30, { '50kg': { 月計: 8000, 実績: 2000, 今日: 400 } }, { '50kg': 500, '20kg': 300, '30kg': 0 });
const sum = (s, from, to) => Object.keys(prod).filter((d) => d >= from && d <= to).reduce((a, d) => a + (prod[d][s] || 0), 0);
chk('★今日は当日計画（400本）', prod['2026-12-07']['50kg'] === 400);
chk('★今月の残り（8000−2000−400＝5600）を残りの平日18日に割る', sum('50kg', '2026-12-08', '2026-12-31') === 5600 && prod['2026-12-08']['50kg'] === 312 && prod['2026-12-31']['50kg'] === 311, [prod['2026-12-08'], prod['2026-12-31']]);
chk('土日は作らない', !prod['2026-12-12']['50kg'] && !prod['2026-12-13']['50kg']);
chk('★来月からは直近の平均（50kg 500）', prod['2027-01-04']['50kg'] === 500 && !prod['2027-01-02']['50kg']);
chk('月の計画が無いサイズ（20kg）は今月も平均', prod['2026-12-08']['20kg'] === 300 && prod['2026-12-07']['20kg'] === 300);

console.log('■ 見通し');
const O = (date, size, qty, asg) => ({ date, name: '新軽量（' + size + 'ｋｇ）ＬＰガス容器', qty, assigned: asg || 0 });
const orders = [O('26/12/04', '５０', 100, 0), O('26/12/07', '５０', 300, 300), O('26/12/08', '５０', 900, 0), O('26/12/10', '５０', 500, 0), O('27/02/01', '５０', 999, 0)];
const P = { '2026-12-07': { '50kg': 400 }, '2026-12-08': { '50kg': 400 }, '2026-12-09': { '50kg': 400 }, '2026-12-10': { '50kg': 400 } };
const F = sb.sfc_forecast_('2026-12-07', 5, { '50kg': { 実在庫: 1000, 引当可能: 700, 仕様つき: 0 } }, orders, P);
const f50 = F.find((x) => x.size === '50kg'), r = f50.rows;
chk('★在庫：実在庫＋生産−出荷（過ぎた注文は今日・引当済も出る）', r[0].在庫 === 1000 + 400 - 400 && r[1].在庫 === 1000 + 400 - 900 && r[3].在庫 === 500 + 400 + 400 - 500, r.map((x) => x.在庫));
chk('★出荷可能：引当可能＋生産（次の平日から）−未引当', r[0].引当可能 === 700 - 100 && r[1].引当可能 === 600 + 400 - 900 && r[2].引当可能 === 100 + 400 && r[3].引当可能 === 500 + 400 - 500, r.map((x) => x.引当可能));
chk('★その日に新しく出せる本数＝その日から先でいちばん少ない数', r[0].出荷可能 === 100 && r[1].出荷可能 === 100 && r[2].出荷可能 === 400 && f50.今日の出荷可能 === 100, r.map((x) => x.出荷可能));
chk('期間より先の注文は入れない・いちばん少ない日', f50.出荷計 === 1800 && f50.最少の日 === '2026-12-08' && f50.最少の在庫 === 500 && f50.足りなくなる日 === '', f50);
const F2 = sb.sfc_forecast_('2026-12-07', 5, { '50kg': { 実在庫: 300, 引当可能: 100, 仕様つき: 0 } }, [O('26/12/08', '５０', 900, 0)], P);
chk('★出荷可能がマイナスになる日', F2[0].足りなくなる日 === '2026-12-08' && F2[0].今日の出荷可能 < 0, F2[0]);
chk('在庫も注文も生産も無いサイズは出さない', F.map((x) => x.size).join() === '50kg');

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const big = sb.sfc_forecast_('2026-12-07', 30, { '50kg': { 実在庫: 5000, 引当可能: 3000, 仕様つき: 0 }, '20kg': { 実在庫: 2000, 引当可能: 1500, 仕様つき: 0 } },
    [O('26/12/08', '５０', 900, 0), O('26/12/15', '５０', 2500, 0), O('26/12/10', '２０', 400, 100)], prod);
  const reply = JSON.parse(JSON.stringify({ error: null, today: '2026-12-07', at: '', csv: 'x', planFile: 'y', rate: { '50kg': 500, '20kg': 300, '30kg': 0 }, plan: {}, sizes: big, notes: [] }));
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
  await page.locator('[data-stock-forecast] button').first().click();
  await page.waitForTimeout(400);
  let t = await page.evaluate(() => document.querySelector('[data-stock-forecast]').innerText);
  const b50 = big.find((x) => x.size === '50kg');
  chk('★今日新しく出せる・いちばん少ない日・30日後の在庫', new RegExp('今日 新しく出せる\\s+' + Math.max(0, b50.今日の出荷可能).toLocaleString() + '本').test(t) && /いちばん少ない日/.test(t) && new RegExp('30日後の在庫\\s+' + b50.終わりの在庫.toLocaleString() + '本').test(t), t.slice(0, 400));
  chk('グラフ（線2本・凡例）', await page.locator('[data-forecast-chart] polyline').count() === 2 && /在庫の見通し/.test(t) && /出荷可能本数/.test(t));
  await page.click('[data-forecast-hit="1"]'); await page.waitForTimeout(100);
  chk('★タップでその日の数', /12\/8：在庫 [\d,]+・出荷可能 [\d,-]+/.test(await page.evaluate(() => document.querySelector('[data-forecast-pick]').innerText)), await page.evaluate(() => document.querySelector('[data-forecast-pick]').innerText));
  // ★ 見本のサーバには出荷の進捗が無く、長いエラー文で画面が広がって重なりの判定が狂うので、直接押す
  await page.$eval('[data-forecast-table-toggle]', (e) => e.click()); await page.waitForTimeout(100);
  const tb = await page.evaluate(() => document.querySelector('[data-forecast-table]').innerText);
  chk('★日ごとの表（生産＋・出荷−・在庫・出荷可能）', /12\/7\(月\)\s+\+400\s+—\s+5,400/.test(tb) && /12\/8\(火\)\s+\+312\s+−900/.test(tb) && /12\/12\(土\)\s+—\s+—/.test(tb), tb.slice(0, 200));
  await page.$eval('[data-forecast-size="20kg"]', (e) => e.click()); await page.waitForTimeout(100);
  chk('サイズを切り替える', await page.locator('[data-forecast-body="20kg"]').count() === 1);
  await page.$eval('[data-forecast-reload]', (e) => e.click()); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.$eval('[data-forecast-size="50kg"]', (e) => e.click()); await page.waitForTimeout(100);
  await page.evaluate(() => document.querySelector('[data-stock-forecast]').scrollIntoView());
  await page.screenshot({ path: SP + '/stock_forecast.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
