// アームの「今月 予定こみ 合計」（12/5 落合さん「12月の合計が少ない」）の画面テスト
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const day = (date, count) => ({ date, label: date.slice(5).replace('-', '/').replace(/^0/, ''), weekday: '月', count, byDest: [], rows: [] });
async function run(planDays, srvAll, planError) {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  data.getArmShipPlan = Object.assign({}, data.getArmShipPlan, { days: planDays, error: planError || null });
  data.getArmMonthlyData = { updated: '2026-12-05 07:00', error: null, today: '2026-12-05', startMonth: '2026-04', kinds: ['13ton'], total: 61,
    months: [{ 年月: '2026-12', 台数: 61, 区分別: { '13ton': 61 } }], currentAll: { 年月: '2026-12', 台数: srvAll, 区分別: {} } };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript((d) => {
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, data);
  fs.writeFileSync(SP + '/arm_kpi_page.html', html);
  await page.goto('file://' + SP + '/arm_kpi_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"ship"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="arm"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.waitForTimeout(500);
  const t = await page.evaluate(() => (document.querySelector('[data-mini-kpi="arm"]') || document.body).innerText.replace(/\n/g, ' | '));
  await b.close();
  return { t, errs };
}

(async () => {
  console.log('■ 今月 予定こみ 合計');
  // 実績 61（12/5まで）。一覧は 12/7 21台・12/8 20台・12/24 15台・1/5 10台（来月は数えない）。サーバ（出荷明細）は 12/7 まで＝82
  let r = await run([day('2026-12-07', 21), day('2026-12-08', 20), day('2026-12-24', 15), day('2027-01-05', 10)], 82);
  chk('★実績 61 ＋ 一覧の明日から月末 56 ＝ 117（来月は入れない）', /12月 予定こみ 合計 \| 117 \| 台/.test(r.t), r.t);
  chk('実績はそのまま 61', /12月 出荷（5日まで） \| 61 \| 台/.test(r.t), r.t);
  r = await run([day('2026-12-07', 21)], 140);
  chk('サーバの数のほうが多ければそちら（140）', /12月 予定こみ 合計 \| 140 \| 台/.test(r.t), r.t);
  r = await run([], 82, '読めません');
  chk('一覧が読めなければサーバの数（82）', /12月 予定こみ 合計 \| 82 \| 台/.test(r.t), r.t);
  chk('画面のエラーなし', r.errs.length === 0, r.errs);
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
