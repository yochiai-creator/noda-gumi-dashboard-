// 受注タブの「大口の注文」（11/14 落合さん「受注のとこで大口の注文が何がいつ入っているか見たい」）のテスト
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

// 画面のコードから純関数を取り出す
const jsx = fs.readFileSync(__dirname + '/../noda-gumi-dashboard.jsx', 'utf8');
const grab = (n) => { const a = jsx.indexOf('function ' + n + '('); return jsx.slice(a, jsx.indexOf('\n}\n', a) + 2); };
const f = new Function(grab('orderSizeLabel_') + grab('bigOrderGroups_') + grab('bigOrderMonths_') + '; return { orderSizeLabel_, bigOrderGroups_, bigOrderMonths_ };')();
console.log('■ サイズの読み方・まとめ方');
chk('★全角の「（２０ｋｇ）」を 20kg と読む', f.orderSizeLabel_('新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器') === '20kg' && f.orderSizeLabel_('７１Ｌ（３０ｋｇ）　ＬＰガス容器') === '30kg' && f.orderSizeLabel_('新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器') === '50kg');
const O = (date, no, size, qty, dest, asg) => ({ date, orderNo: no, name: '新軽量（' + size + 'ｋｇ）ＬＰガス容器'.replace('（', '（'), qty, assigned: asg || 0, dest });
const LIST = [
  O('26/11/02', '26-60864', '３０', 20, '沖縄石油ガス'),
  O('26/11/14', '26-60939', '２０', 100, '沖縄ガス'), O('26/11/14', '26-60940', '２０', 100, '沖縄ガス'), O('26/11/14', '26-60978', '５０', 70, '㈱白石'),
  O('26/11/14', '26-60944', '５０', 300, 'りゅうせき', 100),
  O('26/11/10', '26-30001', '５０', 150, '東部液化石油'),
  O('26/11/20', '26-10001', '２０', 400, 'イワタニ'),
];
let g = f.bigOrderGroups_(LIST, 100, '2026-11-14');
chk('★100本以上だけ、出荷希望日の順', g.map((x) => x.date).join() === '26/11/10,26/11/14,26/11/20', g.map((x) => x.date));
chk('★日ごとの合計と、多い順', g[1].qty === 500 && g[1].items[0].qty === 300 && g[1].items.length === 3, g[1]);
chk('★今日より前の希望日は「過ぎている」', g[0].past === true && g[1].past === false, g.map((x) => x.past));
chk('曜日も出す', g[1].label === '11/14（土）', g[1].label);
g = f.bigOrderGroups_(LIST, 50, '2026-11-14');
chk('50本以上なら70本も入る', g.find((x) => x.date === '26/11/14').items.length === 4);
chk('空でも落ちない', f.bigOrderGroups_(null, 100, '2026-11-14').length === 0);
{
  // ★ 11/14「月内合計見たい」
  const ms = f.bigOrderMonths_(LIST.concat([O('26/12/01', '26-99999', '２０', 200, '翌月')]), 100);
  const nov = ms.find((x) => x.month === '26/11');
  chk('★月ごとの合計（100本以上 5件・1,050本、サイズ別 20kg 600・50kg 450）', nov && nov.count === 5 && nov.qty === 1050 && nov.by['20kg'] === 600 && nov.by['50kg'] === 450, nov);
  chk('★その月の注文ぜんぶの合計も（7件・1,140本）', nov.allCount === 7 && nov.allQty === 1140, nov);
  chk('月が変われば別（12月 200本）', ms.length === 2 && ms[1].month === '26/12' && ms[1].qty === 200 && ms[1].label === '2026年12月', ms);
}

(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  data.getOrderPlanDashboardData = Object.assign({}, data.getOrderPlanDashboardData, { orders: LIST, recent: LIST.slice(0, 3) });
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d }) => {
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data });
  fs.writeFileSync(SP + '/big_page.html', html);
  await page.clock.setFixedTime(new Date('2026-11-14T09:00:00+09:00'));   // テストの日を 11/14 に止める（日が過ぎても同じ結果）
  await page.goto('file://' + SP + '/big_page.html');
  await page.waitForTimeout(1500);
  await page.locator('button', { hasText: '受注・指図書' }).first().click();
  await page.waitForTimeout(800);
  console.log('■ 画面');
  // ★ 11/14「日にち毎にたためる様にして」：最初はたたんで、日・件数・サイズ別の本数だけ
  const t0 = await page.evaluate(() => (document.querySelector('[data-big-orders]') || {}).innerText || '');
  chk('★月の見出しに合計（2026年11月 100本以上 5件 1,050本・サイズ別・ぜんぶ）', /2026年11月\s*100本以上 5件\s*1,050本\s*20kg 600本・50kg 450本\s*この月の注文ぜんぶ 7件・1,140本/.test(t0), t0);
  chk('★最初は日ごとにたたんである（日・件数・サイズ別の本数）', await page.locator('[data-big-row]').count() === 0 && /11\/14（土）\s*3件\s*500本[\s\S]*20kg 200本・50kg 300本/.test(t0), t0);
  await page.locator('[data-big-day="26/11/14"]').click(); await page.waitForTimeout(200);
  chk('★日を押すとその日だけひらく', await page.locator('[data-big-row]').count() === 3);
  await page.locator('[data-big-day="26/11/14"]').click(); await page.waitForTimeout(200);
  chk('もう一度押すとたたむ', await page.locator('[data-big-row]').count() === 0);
  await page.locator('[data-big-all]').click(); await page.waitForTimeout(200);
  chk('★「全部ひらく」で全部', await page.locator('[data-big-row]').count() === 5);
  const t = await page.evaluate(() => (document.querySelector('[data-big-orders]') || {}).innerText || '');
  chk('★受注タブの一番上に「大口の注文」', /大口の注文/.test(await page.evaluate(() => document.body.innerText)) && !!t, t.slice(0, 200));
  chk('★日ごと（11/10・11/14・11/20）に、サイズ・出荷先・本数', /11\/10（火）[\s\S]*150本[\s\S]*11\/14（土）[\s\S]*500本[\s\S]*50kg[\s\S]*りゅうせき[\s\S]*300[\s\S]*11\/20（金）/.test(t), t);
  chk('★引当があれば出す', /引当 100本/.test(t), t);
  await page.locator('[data-big-min="200"]').click(); await page.waitForTimeout(200);
  chk('★「200本以上」で絞れる（ひらいたまま）', await page.locator('[data-big-row]').count() === 2);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.locator('[data-big-min="100"]').click(); await page.waitForTimeout(200);
  await page.locator('[data-big-all]').click(); await page.locator('[data-big-day="26/11/14"]').click(); await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('[data-big-orders]').scrollIntoView());
  await page.screenshot({ path: SP + '/big_orders.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
