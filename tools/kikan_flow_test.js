// 月ごとの出荷を基幹と合わせる（12/5 落合さん：B「在庫照会CSVの日ごとの差から見積もる」）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error };
vm.createContext(sb);
['noda_kikan_flow.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

const K = (size, pre, a, b) => ({ size, pre, a, b, 本数: b - a + 1, 仕様: '' });
console.log('■ 番号のまとめ方');
chk('まとめる：続きは1つ・接頭辞ごと', sb.kflow_pack_(['HEP|3', 'HEP|1', 'HEP|2', 'HEP|5', 'HXR|9']) === 'HEP1-3,HEP5,HXR9');
chk('ほどく', JSON.stringify(sb.kflow_unpack_('HEP1-3,HXR9')) === '["HEP|1","HEP|2","HEP|3","HXR|9"]');
chk('★まとめてほどくと元どおり', sb.kflow_unpack_(sb.kflow_pack_(sb.kflow_unpack_('HEP84701-84800,HEP84901'))).length === 101);

console.log('■ 前の日と比べる');
const prev = [K('50kg', 'HEP', 84701, 84800), K('20kg', 'HXR', 16401, 16500)];
const cur = [K('50kg', 'HEP', 84751, 84800), K('50kg', 'HEP', 90001, 90010), K('20kg', 'HXR', 16401, 16500)];
const rows = sb.kflow_diffRows_(prev, cur, '2026-12-05', '2026-12-04', 'x.csv', 'now');
chk('★消えた番号・増えた番号（50kg だけ。変わらない 20kg は行を作らない）', rows.length === 1 && rows[0][2] === '50kg' && rows[0][3] === 50 && rows[0][4] === 'HEP84701-84750' && rows[0][5] === 10 && rows[0][6] === 'HEP90001-90010', rows);
chk('★どこから比べるか：初めては一番古いCSVを起点', JSON.stringify(sb.kflow_plan_([20261120, 20261121, 20261122], 0)) === '{"base":0,"first":1}');
chk('比べ済みの続きから（起点は比べ済みの最後）', JSON.stringify(sb.kflow_plan_([20261120, 20261121, 20261122], 20261121)) === '{"base":1,"first":2}');
chk('新しいものが無ければ何もしない', sb.kflow_plan_([20261120, 20261121], 20261121) === null && sb.kflow_plan_([20261120], 0) === null);

console.log('■ 月ごとの突き合わせ');
const R = (no, pre, a, b, date, size) => ({ no, prefix: pre, a, b, date, size: size || '50kg' });
const ranges = [R('26-1', 'HEP', 84701, 84750, '2026-12-03'), R('26-2', 'HEP', 84751, 84760, '2026-12-04'),
  R('26-3', 'HEP', 84761, 84770, '2026-12-10'), R('26-4', 'HEP', 70001, 70020, '2026-11-28'), R('26-1', 'HEP', 84701, 84750, '2026-12-05')];
const flows = [{ 日付: '2026-11-26', サイズ: '50kg', 消えた番号: 'HEP84701-84720' },
  { 日付: '2026-12-01', サイズ: '50kg', 消えた番号: 'HEP84721-84770,HEP99001-99003,HEP85001-85002' }];
const holds = { 'HEP|85001': true, 'HEP|85002': true };
const M = sb.kflow_monthly_(flows, ranges, holds, ['2026-12', '2026-11'], '2026-12-05');
const dec = M.rows.find((r) => r.月 === '2026-12' && r.サイズ === '50kg'), nov = M.rows.find((r) => r.月 === '2026-11' && r.サイズ === '50kg');
chk('★アプリの出荷は出荷希望日が今日までの指図書（同じ番号の版違いは1回）', dec.アプリの出荷 === 60 && nov.アプリの出荷 === 20, [dec, nov]);
chk('★基幹で消えた番号は指図書の出荷月で数える（11/26 に消えた分も 12月）', dec.基幹でも出た === 60 && nov.基幹でも出た === 0, dec);
chk('★先の指図書は「これから出荷」', dec.これから出荷 === 10);
chk('★記録前に消えた 11月の指図書は「基幹で見ていない」', nov.基幹で見ていない === 20);
chk('★指図書が無いのに消えた番号（消えた月）。保留は分ける', dec.指図書なし === 3 && dec.保留 === 2 && dec.指図書なしの番号 === 'HEP99001-99003', dec);
chk('基幹の記録の期間', M.from === '2026-11-26' && M.to === '2026-12-01');

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify({ error: null, at: '2026-12-05 10:00', notes: [], from: M.from, to: M.to, rows: M.rows }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getKikanShipCheck: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/kship_page.html', html);
  await page.goto('file://' + SP + '/kship_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"prod"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="actuals"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.waitForTimeout(800);
  console.log('■ 画面');
  chk('★実績・推移に「月ごとの出荷（基幹と突き合わせ）」（開くまで読まない）', await page.locator('[data-kikan-ship]').count() === 1 && (await page.evaluate(() => window.__calls.length)) === 0);
  await page.locator('[data-kikan-ship] button').first().click();
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('[data-kikan-ship]').innerText);
  chk('★月ごと：アプリの出荷・基幹でも出た・これから出荷・指図書なし', /12月\s+50kg\s+アプリの出荷 60本・基幹でも出た 60本/.test(t) && /引当済でこれから出荷 10本/.test(t) && /指図書が無いのに基幹の在庫から消えた 5本（うち保留 2本）/.test(t) && /11月\s+50kg\s+アプリの出荷 20本・基幹でも出た 0本/.test(t) && /基幹で消えたのを見ていない 20本/.test(t) && /基幹の記録 11\/26〜12\/01/.test(t), t);
  await page.click('[data-kship-toggle="2026-12|50kg"]'); await page.waitForTimeout(150);
  chk('番号を見る', /HEP99001-99003/.test(await page.evaluate(() => document.querySelector('[data-kship-nos="2026-12|50kg"]').innerText)));
  await page.click('[data-kship-reload]'); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.evaluate(() => document.querySelector('[data-kikan-ship]').scrollIntoView());
  await page.screenshot({ path: SP + '/kikan_ship.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
