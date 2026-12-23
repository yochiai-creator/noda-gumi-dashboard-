// サーバへの問い合わせが失敗しても、画面に undefined・NaN を出さないこと（12/23 在庫の「undefined か所」）
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e) : '')); } };
const CAP = { updated: 'x', error: null, locations: 36, a20: 15880, m20: 20308, a30: 0, m30: 0, a50: 15800, m50: 19100, total: 31680, max: 39408, nearFull: 3, over: 0, sheetUrl: 'x' };
// mode: 'fail'＝呼び出しごと失敗、'error'＝サーバが { error } を返す。capOkFrom：野外置場の合計が何回目から成功するか
async function open(b, mode, capOkFrom) {
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ mode, capOkFrom, CAP }) => {
    window.__cap = 0;
    const mk = () => { let ok = null, ng = null;
      const o = new Proxy({}, { get(_, k) {
        if (k === 'withSuccessHandler') return (f) => { ok = f; return o; };
        if (k === 'withFailureHandler') return (f) => { ng = f; return o; };
        return () => { setTimeout(() => {
          if (k === 'getYardCapacitySummary' && ++window.__cap >= capOkFrom) { ok && ok(CAP); return; }
          if (mode === 'fail') ng && ng(new Error('NetworkError')); else ok && ok({ error: 'だめでした' });
        }, 5); return o; }; } });
      return o; };
    window.google = { script: { get run() { return mk(); }, host: {}, url: { getLocation() {} } } };
  }, { mode, capOkFrom, CAP });
  await page.goto('file://' + __dirname + '/../gas/noda_dashboard.html');
  await page.waitForTimeout(1200);
  return { page, errs };
}
const cards = (page) => page.evaluate(() => { const i = document.body.innerText.indexOf('野外置場 合計本数'); return document.body.innerText.slice(i, i + 140).replace(/\s+/g, ' '); });
(async () => {
  const b = await chromium.launch();
  await Promise.all(['fail', 'error'].map(async (mode) => {
    const { page, errs } = await open(b, mode, 999);
    const bad = [];
    const look = async (at) => { const t = await page.evaluate(() => document.body.innerText); const m = /.{0,20}(undefined|NaN|\[object).{0,20}/.exec(t); if (m) bad.push(at + ': ' + m[0]); };
    const tabs = await page.$$eval('[data-tab]', (l) => l.map((x) => x.getAttribute('data-tab')));
    for (const t of tabs) {
      await page.$eval('[data-tab="' + t + '"]', (e) => e.click()); await page.waitForTimeout(150); await look(t);
      for (const u of await page.$$eval('[data-sub]', (l) => l.map((x) => x.getAttribute('data-sub')))) {
        const el = await page.$('[data-sub="' + u + '"]'); if (!el) continue;
        await el.evaluate((e) => e.click()); await page.waitForTimeout(150); await look(t + '/' + u);
      }
    }
    chk('★全部失敗（' + mode + '）でも、どのタブにも undefined・NaN が出ない（' + tabs.length + 'タブ）', tabs.length >= 5 && bad.length === 0, bad);
    chk('画面が落ちない（' + mode + '）', errs.length === 0, errs);
    await page.close();
  }).concat((async () => {
    const { page } = await open(b, 'fail', 2);
    await page.$eval('[data-tab="stock"]', (e) => e.click()); await page.waitForTimeout(200);
    const c1 = await cards(page); await page.waitForTimeout(3200); const c2 = await cards(page);
    chk('1回目が失敗したら「—」', /— 本/.test(c1) && !/undefined/.test(c1), c1);
    chk('★3秒後に自分で取り直して数字が出る', /31,680/.test(c2) && /3 か所/.test(c2), c2);
    // 数字が出たあとで失敗しても消えない
    await page.evaluate(() => { window.__cap = -999; });
    const btn = await page.$('button[aria-label*="更新"], button[title*="更新"]') || await page.evaluateHandle(() => [...document.querySelectorAll('button')].find((x) => /更新/.test(x.innerText)));
    await btn.evaluate((e) => e.click()); await page.waitForTimeout(600);
    const calls = await page.evaluate(() => window.__cap);
    const c3 = await cards(page);
    chk('★更新で失敗しても、前の数字を消さない', calls > -999 && /31,680/.test(c3), [calls, c3]);
    await page.close();
  })()));
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL ====='); process.exit(fail ? 1 : 0);
})();
