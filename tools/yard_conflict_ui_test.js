// 入込場の区画に「同じ容器番号に指図書が2つ」を出す画面テスト（12/16 20k入込場 <38> GNo409）。サーバは偽物。
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  const cf = { prefix: 'HXR', size: '20kg', a: 20401, b: 20500, 本数: 100,
    orders: [{ no: '26-11245', eda: '0', date: '2026-12-18', name: 'サカキ産業(株)', qty: 100, a: 20401, b: 20500 },
             { no: '26-70523', eda: '0', date: '2026-12-21', name: 'JA全農みえ', qty: 100, a: 20401, b: 20500 }] };
  data.getYardMapUpdatesBothWithOrderText = JSON.stringify({ '50k': [],
    '20k': [{ found: true, pos: 38, groupNo: 409, rangeStart: 20401, rangeEnd: 20450, count: 50,
              orders: [{ no: '26-11245', src: '番号', url: null, date: '12-18' }, { no: '26-70523', src: '番号', url: null, date: '12-21' }], conflicts: [cf] },
            { found: true, pos: 39, groupNo: 410, rangeStart: 30001, rangeEnd: 30050, count: 50, orders: [] }] });
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  page.on('popup', (p) => p.close());
  await page.addInitScript(({ d }) => {
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data });
  fs.writeFileSync(SP + '/yard_conflict_page.html', html);
  await page.goto('file://' + SP + '/yard_conflict_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab="stock"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="kikan"]', (e) => e.click());
  await page.waitForTimeout(500);
  console.log('■ 構内・基幹の数字の高さ（12/16「段違い直して」）');
  const tops = await page.evaluate(() => [...document.querySelectorAll('[data-mini-kpi="yard"] [data-mini-tile]')].slice(0, 4).map((t) => ({
    label: t.firstChild.getBoundingClientRect().height, val: Math.round(t.lastChild.getBoundingClientRect().bottom) })));
  chk('見出しが2行のタイルがある（試す意味がある）', tops.some((t) => t.label > 20) && tops.some((t) => t.label < 20), tops);
  chk('★1段目の4つの数字の下の位置がそろう', tops.length === 4 && new Set(tops.map((t) => t.val)).size === 1, tops);
  const lay = page.locator('button', { hasText: '構内レイアウト' }).first();
  if (!(await page.locator('button', { hasText: '20k 入込場' }).count())) await lay.click();
  await page.waitForTimeout(300);
  await page.locator('button', { hasText: '20k 入込場' }).first().click();
  await page.locator('button', { hasText: /^一覧$/ }).first().click();
  await page.waitForTimeout(300);

  console.log('■ 区画の明細');
  await page.locator('button', { hasText: '<38>' }).first().click();
  await page.waitForTimeout(400);
  const w = page.locator('[data-yard-conflict]');
  chk('★<38> に赤い注意が出る', await w.count() === 1);
  const t = (await w.count()) ? await w.innerText() : '';
  chk('★番号と2つの依頼No・出荷日・出荷先', /同じ容器番号に指図書が2つあります/.test(t) && /HXR20401〜20500（100本）/.test(t) && /26-11245（12\/18・サカキ産業\(株\)） と 26-70523（12\/21・JA全農みえ）/.test(t), t);
  if (await w.count()) { await w.scrollIntoViewIfNeeded(); await page.screenshot({ path: SP + '/yard_conflict.png' }); }
  chk('何をすればよいかを書く', /神鋼機器に確かめてください/.test(t), t);
  await page.locator('button', { hasText: '<39>' }).first().click();
  await page.waitForTimeout(300);
  chk('重なりの無い区画には出ない', await page.locator('[data-yard-conflict]').count() === 0);
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); process.exit(1); });
