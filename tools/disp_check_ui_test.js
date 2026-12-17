// 配車表の「日」に、指図書との突き合わせ（合う便・合わない便）を出す画面のテスト（12/16 設計書 作る順番4「確認」）
const fs = require('fs');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  const today = new Date(); const p = (n) => String(n).padStart(2, '0'); const tk = today.getFullYear() + '-' + p(today.getMonth() + 1) + '-' + p(today.getDate());
  const g = data.getDispatchGridData;
  g.days[0].date = tk; g.days[1].date = tk;
  const T0 = g.trucks; T0[2].cells[2] = Object.assign({}, T0[2].cells[2], { check: { refs: ['30412'], s20: 50, s50: 30, dates: [tk], issues: [], list: { s20: 50, s50: 30 } } });
  T0[0].cells[2] = Object.assign({}, T0[0].cells[2] || { kind: '出荷', text: '茨城県土浦市' }, { q20: 0, q50: 96, check: { refs: ['11163'], s20: 0, s50: 100, dates: [tk], issues: [], list: null, partial: true } });
  T0[3].cells[2] = Object.assign({}, T0[3].cells[2] || { kind: '出荷', text: '↑61120' }, { q20: null, q50: null, check: { refs: ['61120'], s20: 17, s50: 30, dates: [tk], issues: [], list: null, noQty: true } });
  T0[4].cells[2] = Object.assign({}, T0[4].cells[2] || { kind: '出荷', text: '福岡県福岡市' }, { q20: 0, q50: 100, check: { refs: ['61179'], s20: 0, s50: 0, dates: [], issues: [], list: null, pending: ['61179'], pendingInfo: [{ no: '61179', plan: [{ 出荷先: '岩谷産業 福岡', サイズ: '50kg', 本数: 100, 希望日: '2026-12-18' }] }] } });
  T0[1].cells[3] = Object.assign({}, T0[1].cells[3] || { kind: '出荷', text: '岐阜県可児市' }, { check: { refs: ['30500'], s20: 80, s50: 0, dates: [tk], issues: ['20kg の本数：配車表 100本／指図書 80本', '指図書の出荷日は 12/18（配車表は 12/17）'] } });
  g.loose = { [tk]: { n: 3, q20: 5, q50: 239, items: [
    { no: '26-40488', eda: '0', size: '50kg', qty: 159, dest: 'ひかり工機株式会社', addr: '宮城県仙台市', url: 'https://drive/1' },
    { no: '26-50632', eda: '0', size: '50kg', qty: 80, dest: '(株)ホームエネルギー東北 青森センター', addr: '青森県青森市', url: 'https://drive/2' },
    { no: '26-61150', eda: '0', size: '20kg', qty: 5, dest: '有限会社田虎', addr: '', url: null }] } };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript((d) => { function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
    if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
    if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } }; }, data);
  fs.writeFileSync(SP + '/loose_page.html', fs.readFileSync(__dirname + '/../gas/noda_dashboard.html', 'utf8'));
  await page.goto('file://' + SP + '/loose_page.html'); await page.waitForTimeout(1500);
  await page.click('[data-tab="ship"]'); await page.waitForTimeout(300);
  await page.$eval('[data-sub="dispatch"]', (e) => e.click()).catch(() => {});
  await page.waitForTimeout(800);
  const sum = await page.evaluate(() => (document.querySelector('[data-dgrid-checksum]') || {}).innerText || '');
  chk('★まとめ：指図書・作業指示一覧表と合わない便 1台・一覧表とも比べた便の数・比べた便の数・合わない便と理由', /指図書・作業指示一覧表と合わない便 1台/.test(sum) && /依頼Noのある便 5台/.test(sum) && /1台は指図書がまだ/.test(sum) && /うち 1台はチェック済の作業指示一覧表とも/.test(sum) && /佐伯/.test(sum) && /・20kg の本数：配車表 100本／指図書 80本\n・指図書の出荷日は 12\/18（配車表は 12\/17）/.test(sum), sum);
  const ng = await page.evaluate(() => [...document.querySelectorAll('[data-dgrid-check="ng"]')].map((e) => e.innerText));
  const ok = await page.evaluate(() => [...document.querySelectorAll('[data-dgrid-check="ok"]')].map((e) => e.innerText));
  chk('★便の行に ⚠ 理由／✓ 指図書と合う（本数）', ng.length === 1 && /⚠ 20kg の本数：配車表 100本／指図書 80本\n⚠ 指図書の出荷日は/.test(ng[0]) && ok.length === 3 && ok.some((x) => /✓ 指図書・作業指示一覧表と合う（20k 50・50k 30）/.test(x)), { ng, ok });
  chk('★分納の便は「✓ 分納（配車表 50k 96／指図書 50k 100）」', ok.some((x) => /✓ 分納（配車表 50k 96／指図書 50k 100）/.test(x)) || (await page.evaluate(() => [...document.querySelectorAll('[data-dgrid-check="ok"]')].some((e) => /✓ 分納（配車表 50k 96／指図書 50k 100）/.test(e.innerText)))), ok);
  chk('★本数の無い便は「✓ 指図書あり（配車表に本数なし。…）」', await page.evaluate(() => [...document.querySelectorAll('[data-dgrid-check="ok"]')].some((e) => /✓ 指図書あり（配車表に本数なし。指図書 20k 17・50k 30）/.test(e.innerText))));
  const wait = await page.evaluate(() => [...document.querySelectorAll('[data-dgrid-check="wait"]')].map((e) => e.innerText));
  chk('★先の日で指図書がまだの便は「… 指図書まだ（61179）」（合わないに数えない）', wait.length === 1 && /… 指図書まだ（61179）/.test(wait[0]) && /合わない便 1台/.test(sum), { wait, sum });
  const wl = await page.evaluate(() => [...document.querySelectorAll('[data-dgrid-waiting]')].map((e) => e.innerText));
  chk('★まとめに指図書がまだの便と、その注文（受注の出荷先・本数・希望日）', wl.length === 1 && /・61179：受注 岩谷産業 福岡 50kg 100本・希望日 12\/18/.test(wl[0]) && /配車表 50k 100/.test(wl[0]) && /指図書がまだ来ていない便 1台/.test(sum), { wl, sum });
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  chk('横にはみ出さない', !over);
  await page.evaluate(() => document.querySelector('[data-dgrid-checksum]').scrollIntoView());
  await page.screenshot({ path: SP + '/check.png' });
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
