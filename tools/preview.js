// 実機に近い幅（iPhone 390px）で描画してスクリーンショットを撮る。
//
// ★ なぜ要るのか
//   このページのCSSはTailwindのビルド結果を貼り付けたもので、ビルドし直す
//   仕組みが無い。あとから書いたクラスは黙って効かない。実際 text-right が
//   18箇所で未定義のまま使われていて、数字が右揃えになっていなかった。
//   jsdomのテストは要素と座標は見られるがCSSの適用結果は見られないので、
//   最後は本物のブラウザで描いて目で見る必要がある。
//
// 使い方: npm i playwright したうえで
//   node tools/preview.js          … 受注データ無しの状態
//   node tools/preview.js orders   … 受注データ有りの状態
// 出力先はスクラッチのPNG。
const { chromium } = require('playwright');
const fs = require('fs');
const html = fs.readFileSync('/home/user/noda-gumi-dashboard-/gas/noda_dashboard.html', 'utf8');
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';

const MONTHS = [
  { 年月: '2026-04', 出荷: 16337, 在庫: null, 在庫日: null, 受注: null },
  { 年月: '2026-05', 出荷: 16354, 在庫: null, 在庫日: null, 受注: null },
  { 年月: '2026-06', 出荷: 17160, 在庫: null, 在庫日: null, 受注: 15100 },
  { 年月: '2026-07', 出荷: 12326, 在庫: null, 在庫日: null, 受注: 14700 },
  { 年月: '2026-08', 出荷: 15103, 在庫: 10014, 在庫日: '2026-08-31', 受注: 15600 },
  { 年月: '2026-09', 出荷: 4164, 出荷予定: 10076, 在庫: 7435, 在庫日: '2026-09-07', 受注: 4100 },
];
const E = { updated: '2026-09-07 16:00', error: null };
const REPLY = {
  getInventoryDashboardData: () => ({ ...E, sizes: {}, totals: { total: 7435, '50k': 3000, '20k': 4435 }, bySize: {}, byYear: {}, byMonth: {}, oldest: null }),
  getShippingDashboardData: () => ({ ...E, folder: '9月', total: 186, todayCount: 0, recent: [] }),
  getOrderPlanDashboardData: () => ({ ...E, file: 'x', totalOrders: 0, bySize: {}, recent: [], yesterdayDiff: 602 }),
  getDispatchTodayData: () => ({ ...E, file: null, dateLabel: '9/7', shipments: [], week: [] }),
  getYardMapUpdatesBothWithOrderText: () => JSON.stringify({ '50k': [], '20k': [] }),
  getYardBlockDetailWithPdf: () => ({ found: false, orders: [] }),
  getShippingActualsSummary: () => ({ ...E, sheetUrl: 'https://x.test', rowCount: 0, shipmentCount: 0, months: [], bySize: {}, topDests: [], mismatchCount: 0, needsCheckCount: 0, nonCylinderCount: 0 }),
  getInventoryTrendData: () => ({ ...E, sheetUrl: 'x', days: [], latest: null, change: null, bySizeLatest: {} }),
  getYardCapacitySummary: () => ({ updated: '2026-09-09 12:00', error: null, locations: 36,
    a20: 15880, m20: 20308, a30: 0, m30: 0, a50: 15800, m50: 19100,
    total: 31680, max: 39408, nearFull: 3, over: 1,
    sheetUrl: 'https://docs.google.com/spreadsheets/d/x/edit' }),
  getYardCapacityUrl: () => ({ url: 'https://script.google.com/a/x/exec?page=yard', error: null }),
  // アームの出荷予定（別プロジェクトのJSONを読んだ結果）
  getArmShipPlan: () => ({
    updated: '2026-09-13 07:00', error: null, total: 5,
    sourceName: '出荷予定　日程表変更A(26年9月10日).xlsm',
    snapshotAt: '2026-09-13 06:33', stale: false,
    pdfUrl: 'https://drive.google.com/file/d/armpdf/view',
    pdfName: 'アーム機種別出荷明細_2026-09-13.pdf',
    byKind: [{ 名: '13ton', 台数: 2 }, { 名: 'SK300', 台数: 2 }, { 名: 'SK400', 台数: 1 }],
    days: [
      { date: '2026-09-14', label: '9/14', weekday: '月', count: 3,
        byDest: [{ 名: '正和', 台数: 1 }, { 名: 'あゆみ', 台数: 1 }, { 名: '正和(13ton)', 台数: 1 }],
        rows: [
          { kiki: 'SK300', kishu: '10型', zu: 'LC12B10557F1', go: '325', spec: 'SK300　3.3m10型',
            dest: '正和', info: 'グレー', insp: '5/29', is13: false, key: 'LC12B10557F1||325' },
          { kiki: 'SK400', kishu: '', zu: 'LS12B10207F1', go: '10', spec: 'SK400　2.6m10型',
            dest: 'あゆみ', info: '', insp: '9/5', is13: false, key: 'LS12B10207F1||10' },
          { kiki: '13ton仕上げ', kishu: '', zu: 'YY12B00902F1G2', go: '1952', spec: '2.38m GD KCMC',
            dest: '正和(13ton)', info: '', insp: '', is13: true, key: 'YY12B00902F1G2||1952' },
        ] },
      { date: '2026-09-15', label: '9/15', weekday: '火', count: 2,
        byDest: [{ 名: '正和', 台数: 2 }],
        rows: [
          { kiki: 'SK300', kishu: '10型', zu: 'LC12B10556F1', go: '378', spec: 'SK300　3.3m10型',
            dest: '正和', info: '', insp: '8/29', is13: false, key: 'LC12B10556F1||378' },
          { kiki: 'SK200', kishu: 'SRHﾃｨｱ', zu: 'YB12B00240F1', go: '185', spec: 'SK200　SRHﾃｨｱ',
            dest: '正和', info: '', insp: '9/1', is13: false, key: 'YB12B00240F1||185' },
        ] },
    ] }),
  getArmMonthlyData: () => ({ updated: '2026-09-13 07:00', error: null,
    months: [
      { 年月: '2026-04', 台数: 180, 区分別: { SK200: 90, SK300: 40, '13ton': 50 } },
      { 年月: '2026-05', 台数: 165, 区分別: { SK200: 80, SK300: 45, '13ton': 40 } },
      { 年月: '2026-08', 台数: 210, 区分別: { SK200: 100, SK300: 60, '13ton': 50 } },
      { 年月: '2026-09', 台数: 95, 区分別: { SK200: 50, SK300: 20, '13ton': 25 }, 最終日: '2026-09-13' },
    ], kinds: ['SK200', 'SK300', '13ton'], total: 650, startMonth: '2026-04', today: '2026-09-13',
    currentAll: { 年月: '2026-09', 台数: 140, 区分別: { SK200: 70, SK300: 35, '13ton': 35 } },
    nextAll: { 年月: '2026-10', 台数: 439, 区分別: { SK200: 439 }, 最終日: '2026-10-30' },
    sourceName: '出荷予定　日程表変更A(26年9月10日).xlsm', harvestedAt: '2026-09-13 03:10' }),
  getDispatchGridData: () => ({ ...E, source: 'スプレッドシート', editable: true,
    sheetUrl: 'https://x.test', weekOffset: 0, weekLabel: '9/7〜9/11', hasPrev: true, hasNext: true,
    days: [
      { col: 2, date: '2026-09-07', label: '9/7', header: '9/7(月)出', arrive: '9/8(火)着' },
      { col: 3, date: '2026-09-08', label: '9/8', header: '9/8(火)出', arrive: '9/9(水)着' },
      { col: 4, date: '2026-09-09', label: '9/9', header: '9/9(水)出', arrive: '9/10(木)着' },
      { col: 5, date: '2026-09-10', label: '9/10', header: '9/10(木)出', arrive: '9/11(金)着' },
      // ★ 実データどおり、金曜だけ出発日が同じ2列に分かれている（土着・月着）
      { col: 6, date: '2026-09-11', label: '9/11', header: '9/11(金)出', arrive: '9/12(土)着' },
      { col: 7, date: '2026-09-11', label: '9/11', header: '9/11(金)出', arrive: '9/14(月)着' },
    ],
    trucks: [
      { row: 3, company: '', truck: '10ｔ箱', cells: { 2: { kind: '運休', text: '×', q20: null, q50: null } } },
      // ★ 金曜の2列（6=土着 / 7=月着）にも予定を入れて、まとまるかを見る
      { row: 4, company: '', truck: '10ｔ箱 佐伯', cells: {
        3: { kind: '出荷', text: '岐阜県可児市', q20: 100, q50: null },
        5: { kind: '引取', text: '←70253, 70255,70256', q20: null, q50: null,
             orders: [{ no: '70253', url: 'https://drive.google.com/file/d/d/view', date: '9/9' }] },
        7: { kind: '出荷', text: '北海道苫小牧市', q20: null, q50: 60 } } },
      { row: 7, company: '浅津運送 自社便', truck: '10ｔ平 野村',
        // ★ 行き先の住所と出荷希望日から拾ったもの（推定）
        cells: { 2: { kind: '出荷', text: '熊本県山鹿市', q20: 50, q50: 30,
                      orders: [{ no: '30412', url: 'https://drive.google.com/file/d/e/view',
                                 date: '9/7', guess: true }] },
                 3: { kind: '引取', text: '←60665', q20: 0, q50: 20 },
                 4: { kind: '出荷', text: '広島県東広島市 (4600L×1)', q20: null, q50: 46 },
                 // ★ 実データにあった形：行き先の欄が依頼ナンバー
                 5: { kind: '出荷', text: '30412,30458→ 30413', q20: null, q50: null,
                      orders: [{ no: '30412', url: 'https://drive.google.com/file/d/a/view', date: '9/10' },
                               { no: '30458', url: null, date: null },
                               { no: '30413', url: 'https://drive.google.com/file/d/c/view', date: '9/10' }] },
                 6: { kind: '出荷', text: '鳥取県米子市', q20: 180, q50: 30 } } },
      { row: 10, company: '', truck: '4ｔ平標準 福安',
        // ★ 1つのマスに行き先が2か所 → 推定でも2件とも出す
        cells: { 2: { kind: '出荷', text: '東京都西多摩郡瑞穂町 東京都羽村市', q20: 40, q50: 0,
                      orders: [{ no: '30414', url: 'https://drive.google.com/file/d/f/view', date: '9/7', guess: true },
                               { no: '30415', url: 'https://drive.google.com/file/d/g/view', date: '9/7', guess: true }] },
                 4: { kind: '休み', text: 'お休み', q20: null, q50: null } } },
      // ★ 週まるごと予定が入っていないトラック（空き台数の確認用）
      { row: 16, company: '', truck: '4ｔ平標準 ③', cells: {} },
      // ★ 自社便で週まるごと空き → これだけが空き台数に数えられる
      { row: 17, company: '倉吉運送 自社便', truck: '4ｔ平ﾜｲﾄﾞ ③', cells: {} },
      // ★ 傭車（スポット）。空きでも台数に数えない
      { row: 25, company: '浅津運送 庸車便', truck: '10ｔ平 傭車1', cells: {} },
      { row: 26, company: '浅津運送 庸車便', truck: '10ｔ平 傭車2', cells: {} },
      // ★ 実データにあった形：行き先が空で本数の列だけ入っている
      { row: 19, company: '浅津運送 庸車便', truck: '10ｔ平 ⑤', cells: {
        2: { kind: '', text: '', q20: 220, q50: null } } },
      { row: 18, company: '倉吉運送 自社便', truck: '10ｔ平 ②',
        cells: { 2: { kind: '出荷', text: '南港：底黒' } } },
      { row: 27, company: '', truck: '4ｔ平ﾜｲﾄﾞ ②', cells: { 2: { kind: '出荷', text: '70246→' } } },
    ],
    totals: {
      2: { 合計20k: 235, 合計50k: 292, 小口: 15, コンテナ: 30 },
      3: { 合計20k: 100, 合計50k: 150, 小口: 0, コンテナ: 0 },
      4: { 合計20k: null, 合計50k: null, 小口: 0, コンテナ: 0 },
      5: { 合計20k: null, 合計50k: null, 小口: 0, コンテナ: 0 },
      6: { 合計20k: 180, 合計50k: 90, 小口: 5, コンテナ: 0 },
      7: { 合計20k: null, 合計50k: null, 小口: 0, コンテナ: 0 },
    } }),
  getMonthlyCombinedData: () => ({ ...E, sheetUrl: 'https://x.test', months: MONTHS,
    hasOrders: process.argv[2] === 'orders', hasPlan: true, partialMonth: '2026-09',
    出荷の出所: '配車表', asOf: '2026-09-07', startMonth: '2026-04' }),
};
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  // 応答をそのまま埋め込む（非同期の橋渡しをすると取りこぼすため）
  const data = {};
  Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  await page.addInitScript((d) => {
    function mk() {
      let ok = null;
      const o = { withSuccessHandler(f) { ok = f; return o; }, withFailureHandler() { return o; } };
      Object.keys(d).forEach((fn) => {
        o[fn] = () => { setTimeout(() => { if (ok) { try { ok(d[fn]); } catch (e) { console.log('ERR ' + fn + ' ' + e); } } }, 0); return o; };
      });
      return o;
    }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, data);
  page.on('console', (m) => { const t = m.text(); if (/ERR|Error|error/.test(t)) console.log('[browser]', t.slice(0, 160)); });
  // ★ setContent だと addInitScript が走らない（ナビゲーションが起きないため）。
  //   一時ファイルに書いて file:// で開く。
  const tmp = SP + '/preview.html';
  fs.writeFileSync(tmp, html);
  await page.goto('file://' + tmp, { waitUntil: 'networkidle' });
  console.log('window.google あり?', await page.evaluate(() => typeof window.google));
  await page.waitForTimeout(2500);
  const tabName = process.argv[3] === 'dispatch' ? '配車・当日出荷'
    : process.argv[3] === 'yard' ? 'ヤード・現場' : '実績・推移';
  const tab = page.locator('button', { hasText: tabName }).first();
  await tab.click();
  await page.waitForTimeout(800);
  const name = process.argv[3] === 'yard' ? 'yard_tab'
    : process.argv[3] === 'dispatch' ? 'dispatch_grid'
    : (process.argv[2] === 'orders' ? 'actuals_orders' : 'actuals');
  await page.screenshot({ path: SP + '/' + name + '.png', fullPage: true });
  // 表の実測幅を出す
  const info = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('div').forEach((d) => {
      if (/月末在庫/.test(d.textContent || '') && d.className.includes('flex') && d.children.length >= 3 && d.children.length <= 5) {
        out.push([...d.children].map((c) => ({ t: c.textContent.trim().slice(0, 12), w: Math.round(c.getBoundingClientRect().width), fs: getComputedStyle(c).fontSize })));
      }
    });
    return out.slice(0, 1);
  });
  console.log('表ヘッダの実測:', JSON.stringify(info, null, 1));
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  console.log('横スクロール発生:', over);
  await b.close();
})();
