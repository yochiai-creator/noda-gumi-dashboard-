// 生産タブ「推移・月別」の「廃却・欠番」（本社の書類を月ごと）の画面テスト（12/17 落合さん「50キロ2型廃却数」）。サーバは偽物。
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };
(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  data.getScrapStats = { error: null, at: '2026-12-17 10:00', notes: [], folderUrl: 'x',
    months: [{ 月: '2026-07', '50kg 2型': 0, '50kg 1型': 36, '50kg 不明': 0, '20kg': 0, ほか: 0 }, { 月: '2026-09', '50kg 2型': 0, '50kg 1型': 0, '50kg 不明': 0, '20kg': 120, ほか: 0 },
             { 月: '2026-10', '50kg 2型': 0, '50kg 1型': 37, '50kg 不明': 0, '20kg': 80, ほか: 0 }],
    list: [{ date: '2026-12-15', src: 'メール', label: '50kg 2型', count: 3, said: 3, why: '工場内廃却', url: 'https://mail/1', nums: ['HER10671', 'HER10811', 'HER10820'] },
           { date: '2026-10-14', src: '書類', label: '50kg 1型', count: 37, why: '塗装後外観検査不合格による欠番', url: 'https://drive/1', nums: ['HEP67565'] },
           { date: '2026-10-14', src: '書類', label: '20kg', count: 80, why: '焼鈍停止に伴う容器廃却', url: 'https://drive/2', nums: [] }] };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d }) => {
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data });
  fs.writeFileSync(SP + '/scrap_page.html', html);
  await page.goto('file://' + SP + '/scrap_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab="prod"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="actuals"]', (e) => e.click());
  await page.waitForTimeout(800);
  const opener = page.locator('button', { hasText: '廃却・欠番' }).first();
  if (await opener.count() && !(await page.locator('[data-scrap]').count())) { await opener.click(); await page.waitForTimeout(500); }
  console.log('■ 廃却・欠番');
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-scrap-month]')].map((e) => e.innerText.replace(/\s+/g, ' ')));
  chk('★月ごと（新しい月が上）：50kg 2型・50kg 1型・20kg', rows.length === 3 && /^26年10月 0 37 80$/.test(rows[0]) && /^26年7月 0 36 0$/.test(rows[2]), rows);
  const fl = await page.evaluate(() => [...document.querySelectorAll('[data-scrap-file]')].map((e) => e.innerText.replace(/\s+/g, ' ')));
  chk('★知らせの一覧（日・型・本数・理由・番号）', fl.length === 3 && /^12\/15 50kg 2型 3本 工場内廃却 メール HER10671、HER10811、HER10820$/.test(fl[0]) && /10\/14 50kg 1型 37本 塗装後外観検査不合格による欠番 書類 HEP67565 ほか/.test(fl[1]), fl);
  chk('メール・書類にリンク', await page.locator('[data-scrap-file] a[href="https://mail/1"]').count() === 1 && await page.locator('[data-scrap-file] a[href="https://drive/1"]').count() === 1);
  chk('画面のエラーなし', errs.length === 0, errs);
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  chk('横にはみ出さない', !over);
  await page.locator('[data-scrap]').scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: SP + '/scrap.png' });
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); process.exit(1); });
