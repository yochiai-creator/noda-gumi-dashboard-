// 配車：次の週を読み込み中は KPI を「—」にする（12/5 落合さん「次の週を読み込み中に違う数字が出る」）
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript((d) => {
    window.__release = null;
    const H = { getDispatchGridData: (force, week) => {
      const g = Object.assign({}, d.getDispatchGridData, { weekOffset: week || 0, hasPrev: true, hasNext: true });
      return { value: g, wait: (week || 0) !== 0 };   // 次の週は返すのを止めておく
    } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const r = H[fn](...a); const send = () => ok && ok(JSON.parse(JSON.stringify(r.value)));
        if (r.wait) window.__release = send; else setTimeout(send, 0); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, data);
  fs.writeFileSync(SP + '/dwk_page.html', html);
  await page.goto('file://' + SP + '/dwk_page.html');
  await page.waitForTimeout(1500);
  await page.locator('button', { hasText: '配車・当日出荷' }).first().click();
  await page.waitForTimeout(800);
  const kpi = () => page.evaluate(() => document.body.innerText.slice(0, 300).replace(/\n/g, ' | '));
  const before = await kpi();
  chk('今の週は表の数字', /出荷台数 \| \d+ \| 台/.test(before) && !/出荷台数 \| — \|/.test(before), before);
  await page.locator('button', { hasText: '次の週' }).first().click();
  await page.waitForTimeout(300);
  const mid = await kpi();
  chk('★次の週を読み込み中は「—」（別の集計の数字を出さない）', /週を読み込み中/.test(mid) && /出荷台数 \| — \| 台/.test(mid) && /総計 \| — \| 本/.test(mid), mid);
  await page.evaluate(() => window.__release && window.__release());
  await page.waitForTimeout(300);
  const after = await kpi();
  chk('読み込んだら表の数字', /出荷台数 \| \d+ \| 台/.test(after), after);
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
