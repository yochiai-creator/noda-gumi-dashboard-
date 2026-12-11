// 受注：受注残の推移（12/9 落合さん「受注残の推移入れて」）のテスト
// fixtures_order_backlog.json は 7/1〜12/8 の受注出荷計画表100日分から数えた、日ごとのサイズ別受注残（LP容器）
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt,
  Utilities: { formatDate: (d) => '2026-12-09 08:00' } };
vm.createContext(sb);
['noda_common_cache.js', 'noda_orderplan_engine.js', 'noda_order_history.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ サイズを品名から');
chk('★全角「（５０ｋｇ）」→ 50kg・「（２０ｋｇ）」→ 20kg', sb.ordhist_sizeOf_('新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器') === '50kg' && sb.ordhist_sizeOf_('４７Ｌ（２０ｋｇ）ＬＰガス容器（三部製・新プロテクター）') === '20kg');
chk('半角でも・サイズの無い品名は空', sb.ordhist_sizeOf_('新軽量(8kg)LPガス容器') === '8kg' && sb.ordhist_sizeOf_('７０００Ｌｉｔバルク貯槽') === '');

console.log('■ 1日1行にサイズ別の受注残を足す');
const O = (name, qty) => ({ orderNo: 'x', name, qty });
const cur = { dateStr: '2026-12-08', orders: [O('新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器', 200), O('新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器', 100), O('４７Ｌ（２０ｋｇ）ＬＰガス容器', 51), O('７１Ｌ（３０ｋｇ）ＬＰガス容器', 5), O('（２ｋｇ）ＬＰガス容器', 3)] };
const row = sb.ordhist_row_(cur, null, null);
chk('★見出しと同じ数の列', row.length === sb.ORD_HIST_CONFIG.HEADERS.length, row.length);
const H = sb.ORD_HIST_CONFIG.HEADERS;
chk('★受注残50kg 300・20kg 51・30kg 5（表に列の無い2kgは合計にだけ入る）', row[H.indexOf('受注残50kg')] === 300 && row[H.indexOf('受注残20kg')] === 51 && row[H.indexOf('受注残30kg')] === 5 && row[H.indexOf('受注残本数')] === 359, row);

console.log('■ シートから推移を作る');
const fx = JSON.parse(fs.readFileSync(__dirname + '/fixtures_order_backlog.json', 'utf8'));
const mkRow = (d, s50, s20, n, total) => { const r = H.map(() => ''); r[H.indexOf('日付')] = d; r[H.indexOf('受注残件数')] = n; r[H.indexOf('受注残本数')] = total;
  if (s50 != null) { r[H.indexOf('受注残50kg')] = s50; r[H.indexOf('受注残20kg')] = s20; ['30kg', '10kg', '8kg', '5kg'].forEach((z) => { r[H.indexOf('受注残' + z)] = 0; }); } return r; };
const values = fx.map((x) => mkRow(x[0], x[1], x[2], x[7], x[1] + x[2] + x[3] + x[4] + x[5] + x[6]));
values.splice(3, 0, mkRow('2026-07-02', null, null, 250, 5000));   // 同じ日の2行目（後の行を使う）
const tr = sb.ordhist_trendRows_(values);
chk('★日付順・同じ日は1行', tr.length === 100 && tr[0].日付 === '2026-07-01' && tr[99].日付 === '2026-12-08', tr.length);
chk('★サイズ列が空の行は null（0本と見分ける）', tr[1]['50kg'] === null && tr[1].合計 === 5000, tr[1]);
chk('★12/8：50kg 11,431・20kg 5,104・311件', tr[99]['50kg'] === 11431 && tr[99]['20kg'] === 5104 && tr[99].件数 === 311, tr[99]);

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify({ updated: '2026-12-09 08:00', error: null, days: tr, missing: 1 }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getOrderBacklogTrend: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/ob_page.html', html);
  await page.goto('file://' + SP + '/ob_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab="orders"]');
  await page.waitForTimeout(800);
  console.log('■ 画面');
  const box = () => page.evaluate(() => (document.querySelector('[data-order-backlog]') || {}).innerText || '');
  let t = await box();
  chk('★受注タブに「受注残の推移」（開いたら読む）', /受注残の推移/.test(t) && (await page.evaluate(() => window.__calls)).join() === 'false', t.slice(0, 200));
  chk('★50kg 11,431本・20kg 5,104本', /50kg の受注残\s*11,431\s*本/.test(t) && /20kg の受注残\s*5,104\s*本/.test(t), t.slice(0, 300));
  chk('★30日前（11/6）との差（増えたら増えたと分かる）', /11\/6より \+[\d,]+本/.test(t), t.slice(0, 400));
  chk('★線グラフ2段（50kg・20kg）', await page.locator('[data-order-backlog] svg polyline').count() === 2);
  chk('★さかのぼりの途中なら残りの日数を書く', /あと 1 日分/.test(t));
  // グラフを押すとその日の本数
  const svg = page.locator('[data-order-backlog] svg').first();
  await svg.scrollIntoViewIfNeeded();
  const bb = await svg.boundingBox();
  await page.mouse.click(bb.x + bb.width * (40 / 340) + 1, bb.y + bb.height / 2);   // 左はし（7/1）
  await page.waitForTimeout(150);
  t = await page.evaluate(() => document.querySelector('[data-backlog-pick]').innerText);
  chk('★押すとその日の本数（7/1）', /^7\/1：50kg 2,734本 \/ 20kg 2,765本/.test(t), t);
  await page.click('[data-order-backlog] button');
  await page.waitForTimeout(200);
  chk('読み直すは force', (await page.evaluate(() => window.__calls)).join() === 'false,true');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.locator('[data-order-backlog]').scrollIntoViewIfNeeded();
  await page.locator('[data-order-backlog]').screenshot({ path: SP + '/order_backlog.png' });
  chk('画面のエラーなし', errs.length === 0, errs);

  // ★ 12/11 落合さん「受注前日比が変わってない」：計画表が届いていない平日があれば、どの日の表かと「新しい表なし」を出す
  console.log('■ 計画表が届いていない');
  const planAt = async (iso, file) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tokyo' });
    const pg = await ctx.newPage();
    await pg.clock.setFixedTime(new Date(iso));
    const d2 = JSON.parse(JSON.stringify(data)); d2.getOrderPlanDashboardData = { ...d2.getOrderPlanDashboardData, file, yesterdayDiff: 1164 };
    await pg.addInitScript(({ d, reply }) => {
      const H = { getOrderBacklogTrend: () => reply };
      function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
        if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
        if (H[fn]) return () => { setTimeout(() => { if (ok) ok(JSON.parse(JSON.stringify(H[fn]()))); }, 20); return px; };
        if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
      window.google = { script: { get run() { return mk(); }, host: {} } };
    }, { d: d2, reply });
    await pg.goto('file://' + SP + '/ob_page.html');
    await pg.waitForTimeout(1500);
    await pg.click('[data-tab="orders"]');
    await pg.waitForTimeout(500);
    const t = await pg.evaluate(() => document.body.innerText);
    const banner = await pg.evaluate(() => (document.querySelector('[data-plan-stale]') || {}).innerText || '');
    await ctx.close();
    return { t, banner };
  };
  let r = await planAt('2026-12-11T11:50:00+09:00', '受注出荷計画表(26.12.8受注終了分).PDF');
  chk('★前日比にどの日の表かと「新しい表なし」（12/11 に 12/8 の表）', /受注計画 前日比（12\/8・新しい表なし）\s*\+1,164/.test(r.t), r.t.slice(0, 300));
  chk('★受注タブに「12/9・12/10 分なし」', /12\/8 分から届いていません（12\/9・12\/10 分なし）/.test(r.banner), r.banner);
  r = await planAt('2026-12-14T08:30:00+09:00', '受注出荷計画表(26.12.10受注終了分).PDF');
  chk('★月曜の朝（10時まで）は金曜分がまだでも出さない', /受注計画 前日比（12\/10）/.test(r.t) && r.banner === '', r.banner || r.t.slice(0, 200));
  r = await planAt('2026-12-09T11:00:00+09:00', '受注出荷計画表(26.12.8受注終了分).PDF');
  chk('届いていれば帯は出さない', r.banner === '' && /受注計画 前日比（12\/8）/.test(r.t), r.banner);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
