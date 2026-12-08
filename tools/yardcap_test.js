// 20kマップの右端（位置63〜70＝小容器ボビン）が見える範囲にあるかを実測する。
const { chromium } = require('playwright');
const fs = require('fs');
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
const html = fs.readFileSync('/home/user/noda-gumi-dashboard-/gas/noda_dashboard.html', 'utf8');
const E = { updated: '2026-09-09 12:00', error: null };
const REPLY = {
  getInventoryDashboardData: () => ({ ...E, sizes: {}, totals: { total: 7435, '50k': 1429, '20k': 4682 }, bySize: {}, byYear: {}, byMonth: {}, oldest: null }),
  getShippingDashboardData: () => ({ ...E, folder: '9月', total: 186, todayCount: 0, recent: [] }),
  getOrderPlanDashboardData: () => ({ ...E, file: 'x', totalOrders: 0, bySize: {}, recent: [], yesterdayDiff: 602 }),
  getDispatchTodayData: () => ({ ...E, file: null, dateLabel: '9/9', shipments: [], week: [] }),
  getYardMapUpdatesBothWithOrderText: () => JSON.stringify({ '50k': [], '20k': [] }),
  getYardBlockDetailWithPdf: () => ({ found: false, orders: [] }),
  getShippingActualsSummary: () => ({ ...E, sheetUrl: 'x', rowCount: 0, shipmentCount: 0, months: [], bySize: {}, topDests: [], mismatchCount: 0, needsCheckCount: 0, nonCylinderCount: 0 }),
  getInventoryTrendData: () => ({ ...E, sheetUrl: 'x', days: [], latest: null, change: null, bySizeLatest: {} }),
  getMonthlyCombinedData: () => ({ ...E, sheetUrl: 'x', months: [], hasOrders: false, hasPlan: false, partialMonth: null, startMonth: null }),
  getYardCapacitySummary: () => ({ updated: '2026-09-09 12:00', error: null, locations: 36,
    a20: 15880, m20: 20308, a30: 0, m30: 0, a50: 15800, m50: 19100,
    total: 31680, max: 39408, nearFull: 3, over: 1,
    sheetUrl: 'https://docs.google.com/spreadsheets/d/x/edit' }),
  getYardCapacityUrl: () => ({ url: 'https://script.google.com/a/x/exec?page=yard', error: null }),
  // 野外置場タブ（アプリの中で一覧・編集・履歴・推移をする）
  getYardTabData: () => ({ updated: '2026-09-17 08:00', error: null,
    sheetUrl: 'https://docs.google.com/spreadsheets/d/x/edit',
    totals: { a20: 15880, m20: 20000, a30: 0, m30: 0, a50: 15800, m50: 16000,
      合計: 31680, max: 36000, 置場数: 4, 満杯に近い: 1, 超過: 1, 収容数なし: 1 },
    locations: [
      { no: 7, name: '大型製缶', position: '北・北', note: '', a20: 0, m20: 0, a30: 0, m30: 0,
        a50: 2400, m50: 2400, 率: 1, 状態: '超過', updatedAt: '2026-09-16 10:00', updatedBy: 'y@x',
        sizes: [{ key: '50', label: '50kg', 実績: 2400, max: 2400, 率: 1 }] },
      { no: 8, name: '大型製缶', position: '北・南', note: '雪置場（▲300）',
        a20: 0, m20: 0, a30: 0, m30: 0, a50: 1500, m50: 1800, 率: 0.833, 状態: '満杯に近い',
        updatedAt: '', updatedBy: '',
        sizes: [{ key: '50', label: '50kg', 実績: 1500, max: 1800, 率: 0.833 }] },
      { no: 11, name: 'コンテナ', position: '西', note: '', a20: 1568, m20: 1988, a30: 0, m30: 0,
        a50: 0, m50: 0, 率: 0.789, 状態: '', 収容数なし: false, updatedAt: '', updatedBy: '',
        sizes: [{ key: '20', label: '20kg', 実績: 1568, max: 1988, 率: 0.789 }] },
      // ★ 本数は入っているのに収容数が0（実際に置場14で起きた）
      { no: 14, name: '資材倉庫', position: '北', note: '', a20: 600, m20: 0, a30: 0, m30: 0,
        a50: 0, m50: 0, 率: 0, 状態: '収容数なし', 収容数なし: true, updatedAt: '', updatedBy: '',
        sizes: [{ key: '20', label: '20kg', 実績: 600, max: 0, 率: null }] },
    ] }),
  getYardDailyTotals: () => ({ error: null, days: [
    { 日付: '2026-09-14', '20kg': 1500, '30kg': 0, '50kg': 3800, 合計: 5300 },
    { 日付: '2026-09-15', '20kg': 1540, '30kg': 0, '50kg': 3900, 合計: 5440 },
    { 日付: '2026-09-16', '20kg': 1568, '30kg': 0, '50kg': 3900, 合計: 5468 },
  ] }),
  getYardChangeLog: () => ({ error: null, rows: [
    { 日時: '2026-09-16 10:00', 操作者: 'y.ochiai@x', no: '7', 置場名: '大型製缶',
      内容: '50kg_実績: 2300 → 2400' },
    { 日時: '2026-09-15 09:00', 操作者: 'y.ochiai@x', no: '11', 置場名: 'コンテナ',
      内容: '20kg_実績: 1500 → 1568' },
  ] }),
  saveYardLocation: () => ({ ok: true, error: null }),
  // 生産の流れ（未受検 → 受検済 → 入庫済 → 出荷済）
  getProdLots: () => ({ updated: '2026-09-17 08:00', error: null,
    totals: { 未受検: 100, 受検済: 50, 入庫済: 80, 出荷済今月: 240, 件数: 4 },
    lots: [
      { ロットID: 'L20260917-001', 生産日: '2026-09-17', サイズ: '50kg', 容器接頭辞: 'HEP',
        容器No開始: '54401', 容器No終了: '54500', 本数: 100, 状態: '未受検', 出荷済本数: 0,
        置場番号: '', 置場名: '', 依頼No: '', 出荷日: '', 備考: '' },
      { ロットID: 'L20260916-002', 生産日: '2026-09-16', サイズ: '50kg', 容器接頭辞: 'HEP',
        容器No開始: '54301', 容器No終了: '54350', 本数: 50, 状態: '受検済', 出荷済本数: 0,
        置場番号: '', 置場名: '', 依頼No: '', 出荷日: '', 備考: '' },
      // 登録のときに置場を決めてあるロット（入庫は押すだけで済む）
      { ロットID: 'L20260916-005', 生産日: '2026-09-16', サイズ: '50kg', 容器接頭辞: 'HEP',
        容器No開始: '54351', 容器No終了: '54400', 本数: 50, 状態: '受検済', 出荷済本数: 0,
        置場番号: '8', 置場名: '大型製缶', 依頼No: '', 出荷日: '', 備考: '' },
      { ロットID: 'L20260915-003', 生産日: '2026-09-15', サイズ: '50kg', 容器接頭辞: 'HEP',
        容器No開始: '54201', 容器No終了: '54280', 本数: 80, 状態: '入庫済', 出荷済本数: 0,
        置場番号: '7', 置場名: '大型製缶', 依頼No: '', 出荷日: '', 備考: '' },
      { ロットID: 'L20260914-004', 生産日: '2026-09-14', サイズ: '50kg', 容器接頭辞: 'HEP',
        容器No開始: '54101', 容器No終了: '54180', 本数: 80, 状態: '出荷済', 出荷済本数: 80,
        置場番号: '7', 置場名: '大型製缶', 依頼No: '26-10660', 出荷日: '2026-09-14', 備考: '' },
    ] }),
  addProdLot: () => ({ ok: true, error: null, id: 'L20260917-005', 本数: 80 }),
  // 在庫照会CSVから取り込んだ機種マスタ
  getContainerTypes: () => ({ updated: '2026-09-17 03:00', error: null, types: [
    { コード: '123', 品名: '新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器', 分類コード: '012',
      分類: '５０Ｋ ＬＰＧ容器', サイズ: '50kg', 在庫本数: 1352, 倉庫数: 1 },
    { コード: '165', 品名: '８７Ｌ（２０ｋｇ）ＬＰガス容器（直付）', 分類コード: '009',
      分類: '２０Ｋ ＬＰＧ容器（直付）', サイズ: '20kg', 在庫本数: 4000, 倉庫数: 2 },
    { コード: '113', 品名: '２４Ｌ（１０ｋｇ）ＬＰガス容器（ＰＴ直付）', 分類コード: '004',
      分類: '１０Ｋ ＬＰＧ容器', サイズ: '', 在庫本数: 141, 倉庫数: 1 },
  ] }),
  markLotInspected: () => ({ ok: true, error: null }),
  stockInLot: () => ({ ok: true, error: null }),
  cancelProdLot: () => ({ ok: true, error: null }),
  // 生産計画（当日ぶん・当月ぶん）
  getProdPlanData: () => ({ updated: '2026-09-18 08:00', error: null,
    daily: { error: null, 日付ラベル: '9月18日', fileName: '工場別当日計画(26.9.18).xlsx',
      fileDate: '2026-09-18', fileUrl: 'https://drive.google.com/file/d/x/view', 今日: true,
      合計: 1900, 人員: 24,
      rows: [], 工場: [
        { 工場: '50k', 計画数: 1000, 基準: '処理', 社員: 18, 協力: 8,
          工程: [{ 工程: '加工', 計画数: 1000 }, { 工程: '品質', 計画数: 1000 },
                 { 工程: '処理', 計画数: 1000 }] },
        // ★ 処理の欄に数が並んでいた日（実物 10/8「200　　　1100」と同じ形）
        { 工場: '20k', 計画数: 900, 基準: '処理', 社員: 3, 協力: 1, 内訳: [200, 700],
          工程: [{ 工程: 'コイル', 計画数: 2600 }, { 工程: '加工', 計画数: 1200 },
                 { 工程: '処理', 計画数: 900, 内訳: [200, 700] }] },
        { 工場: '特殊', 計画数: 0, 基準: '加工', 社員: 1, 協力: 1,
          工程: [{ 工程: '加工', 計画数: 0 }] },
      ] },
    monthly: { error: null, 月: '2026-09', 仮: false, 合計: 21400,
      fileName: '２６年９月容器班別日程計画 Rev0.pdf',
      fileUrl: 'https://drive.google.com/file/d/y/view',
      行: [{ サイズ: '50kg', 月計: 12600, 日別が読めた: true, 日別: [] },
           { サイズ: '20kg', 月計: 8800, 日別が読めた: true, 日別: [] }] } }),
  getArmShipPlan: () => ({ updated: 'x', error: null, total: 0, days: [], byKind: [],
    sourceName: null, snapshotAt: null, stale: false, pdfUrl: null, pdfName: null }),
  getArmMonthlyData: () => ({ updated: 'x', error: null, months: [], kinds: [], total: 0,
    startMonth: null, today: null, currentAll: null, sourceName: null, harvestedAt: null }),
  getDispatchGridData: () => ({ ...E, source: 'Excel', editable: false, weekOffset: 0, weekLabel: null, hasPrev: false, hasNext: false, days: [], trucks: [], totals: {} }),
};
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  await page.addInitScript((d) => {
    function mk() { let ok = null;
      const o = { withSuccessHandler(f) { ok = f; return o; }, withFailureHandler() { return o; } };
      Object.keys(d).forEach((fn) => { o[fn] = () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return o; }; });
      return o; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, data);
  const tmp = SP + '/yardcap_page.html';
  fs.writeFileSync(tmp, html);
  await page.goto('file://' + tmp, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  let pass = 0, fail = 0;
  const chk = (name, cond, extra) => { if (cond) { pass++; console.log('  OK  ', name); }
    else { fail++; console.log('  ★NG ', name, extra === undefined ? '' : JSON.stringify(extra)); } };

  const tab = page.locator('[data-tab="stock"]');
  chk('「在庫」タブがある（12/8 野外置場とヤード・現場をまとめた）', await tab.count() > 0 && (await tab.innerText()) === '在庫');
  chk('★タブの並びは 今日・受注・出荷・在庫・生産', (await page.locator('[data-tab]').allInnerTexts()).join('・') === '今日・受注・出荷・在庫・生産', await page.locator('[data-tab]').allInnerTexts());
  await tab.click();
  await page.waitForTimeout(300); await page.$eval('[data-sub="yard"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.$eval('[data-jump="list"]', (e) => e.click()); await page.waitForTimeout(300); // 12/8 野外置場の切り替え
  await page.waitForTimeout(1200);

  const kpi = await page.evaluate(() => [...document.querySelectorAll('main > div.nd-kpis > div')]
    .map((c) => c.innerText.replace(/\n+/g, ' / ')).slice(0, 4));
  console.log('   KPI:', JSON.stringify(kpi, null, 0));
  chk('KPIに合計本数が出る', kpi.some((t) => t.includes('31,680')), kpi);
  chk('KPIに20kg実績が出る', kpi.some((t) => t.includes('15,880')), kpi);
  chk('KPIに50kg実績が出る', kpi.some((t) => t.includes('15,800')), kpi);
  chk('満杯が1か所として出る', kpi.some((t) => t.includes('満杯の置場') && t.includes('1')), kpi);

  /* ★ もとは元アプリを iframe で埋め込んでいた。入れ子のスクロールで
        iPhoneでは扱えなかったので、一覧・編集・履歴・推移はアプリ側で作り直した。
        敷地レイアウト図だけは元のアプリに任せる（リンクで開く）。 */
  chk('★iframeの埋め込みをやめた',
    await page.evaluate(() => document.querySelector('main iframe') === null));

  const body = await page.evaluate(() => document.body.innerText.replace(/\n/g, ' | '));
  chk('置場の一覧が出る', /置場の一覧/.test(body), body.slice(0, 200));
  chk('★本数はあるのに収容数が0の置場を名指しする',
    /収容数が入っていない置場が 1 か所あります/.test(body) && /14 資材倉庫/.test(body),
    body.slice(body.indexOf('置場の一覧'), body.indexOf('置場の一覧') + 400));
  chk('どうすればよいか書く', /「収容数も直す」から入れてください/.test(body), body);
  chk('置場名と位置が出る', /大型製缶/.test(body) && /北・北/.test(body), body.slice(0, 400));
  chk('サイズごとに実績とMAXが出る', /2,400 \| \/ 2,400/.test(body), body.slice(0, 600));
  chk('★詰まっている置場に印が付く', /超過/.test(body) && /満杯に近い/.test(body), body.slice(0, 600));

  // 行をタップすると本数を直す欄が開く
  await page.locator('button', { hasText: 'コンテナ' }).first().click();
  await page.waitForTimeout(400);
  const edit = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('main input')]
      .map((i) => ({ v: i.value, w: Math.round(i.getBoundingClientRect().width) }));
    return { inputs, 保存: [...document.querySelectorAll('main button')]
      .some((b) => b.textContent.trim() === '保存') };
  });
  console.log('   編集欄:', JSON.stringify(edit));
  chk('★タップすると今の本数が入った欄が開く',
    edit.inputs.some((i) => i.v === '1568'), edit.inputs);
  chk('保存ボタンが出る', edit.保存, edit);

  const links = await page.evaluate(() => [...document.querySelectorAll('main a')].map((a) => a.textContent.trim()));
  chk('敷地レイアウト図は元のアプリで開ける', links.includes('敷地レイアウト図を開く'), links);
  chk('「元のシートを開く」がある', links.includes('元のシートを開く'), links);

  /* ---- 収容数（MAX）を直す ---- */
  // ★ 置場の使い方が変わったとき（20kg用だった所を50kg用にするなど）に
  //   ここで直せないと、iPhoneからはスプレッドシートを開くしかなくなる。
  {
    // 置場11「コンテナ」の編集欄は上で開いたまま。20kgだけ設定があり、50kgは隠れている
    const t = await page.evaluate(() => document.body.innerText);
    chk('★既定では本数だけ直す（収容数は出さない）', /今ある本数を直す/.test(t));
    const toggle = page.locator('main button', { hasText: '収容数も直す' }).first();
    chk('★「収容数も直す」がある', await toggle.count() > 0);
    await toggle.click();
    await page.waitForTimeout(300);
    const box = await page.evaluate(() => {
      const panel = [...document.querySelectorAll('main div')]
        .filter((d) => /今ある本数と収容数を直す/.test(d.innerText)).pop();
      if (!panel) return null;
      return { 入力欄: panel.querySelectorAll('input[inputmode="numeric"]').length,
               本文: panel.innerText.replace(/\n/g, ' | ') };
    });
    console.log('   収容数の編集:', JSON.stringify(box));
    chk('★3サイズとも出す（今0のサイズも直せないと使い方を変えられない）',
      box && box.入力欄 === 6, box);
    chk('収容数だと分かるように書く', box && /収容数/.test(box.本文), box);
    await page.locator('main button', { hasText: '本数だけにする' }).first().click();
    await page.waitForTimeout(300);
    chk('元に戻せる',
      await page.evaluate(() => /今ある本数を直す/.test(document.body.innerText)));
    // ★ 編集欄は開いたままにしておく（このあとの履歴のテストが見ている）
  }

  await page.$eval('[data-jump="lots"]', (e) => e.click()); await page.waitForTimeout(300); // 12/8 野外置場の切り替え
  /* ---- 生産の流れ ---- */
  // ★ 11/4〜 入庫済・出荷済は1行にまとめる（「このログ長くて見にくい」）。1行で出ることを確かめてから、開いて中を見る
  {
    const lines = await page.evaluate(() => [...document.querySelectorAll('[data-card="lots"] [data-lot-line]')].map((b) => b.innerText.replace(/\n/g, ' ')));
    chk('★入庫済・出荷済のロットは1行にまとまる（打ち間違いのボタンは出さない）', lines.length === 2 && lines.some((x) => /入庫済/.test(x) && /80本/.test(x)) &&
      !(await page.evaluate(() => [...document.querySelectorAll('[data-lot-line]')].some((b) => /打ち間違い/.test(b.innerText)))), lines);
    const n = await page.locator('[data-card="lots"] [data-lot-line]').count();
    for (let i = 0; i < n; i++) { await page.locator('[data-card="lots"] [data-lot-line]').first().click(); await page.waitForTimeout(150); }
    chk('★1行をタップするとカードが開く', await page.locator('[data-card="lots"] [data-lot-line-open]').count() === 2);
  }
  const flow = await page.evaluate(() => {
    const t = document.body.innerText.replace(/\n/g, ' | ');
    // 生産の流れのカードの中だけ（2026/11/01〜 上に敷地図・在庫の動きが来たので、ページ全体だと混ざる）
    const btns = [...document.querySelectorAll('[data-card="lots"] button')].map((b) => b.textContent.trim()).filter((b) => b !== '▴ たたむ');
    return { t, btns };
  });
  console.log('   生産の流れ:', JSON.stringify(flow.t.slice(flow.t.indexOf('生産の流れ'),
    flow.t.indexOf('生産の流れ') + 400)));
  chk('★生産の流れが出る', /生産の流れ/.test(flow.t), flow.t.slice(0, 200));
  chk('★状態ごとの本数が出る',
    /生産・未受検 \| 100/.test(flow.t) && /受検済・未入庫 \| 50/.test(flow.t) &&
    /入庫済 \| 80/.test(flow.t) && /今月 出荷済 \| 240/.test(flow.t), flow.t.slice(0, 600));
  chk('容器番号の範囲が出る', /HEP54401〜HEP54500/.test(flow.t), flow.t.slice(0, 800));
  chk('★未受検には「受検OK」が出る', flow.btns.includes('受検OK'), flow.btns);
  chk('★受検済には「入庫する」が出る', flow.btns.includes('入庫する'), flow.btns);
  chk('★入庫済には出荷のボタンを出さない（指図書で自動）',
    !flow.btns.some((b) => /出した|出荷する/.test(b)) &&
    /指図書が出たら自動で引かれます/.test(flow.t), flow.btns);
  chk('出荷済には依頼Noが出る', /26-10660/.test(flow.t), flow.t.slice(0, 900));

  // 置場は作った時点で決める。決めてあれば入庫は押すだけ
  chk('★置場が決まっていれば「◯◯ に入庫」で押すだけ',
    flow.btns.includes('大型製缶 に入庫'), flow.btns);
  chk('★入庫前でも置場の本数に入っていると書く',
    /大型製缶 の本数には入っています/.test(flow.t), flow.t.slice(0, 1200));
  chk('置き場所を変える道も残す', flow.btns.includes('別の置場へ'), flow.btns);
  chk('★置場が決まっていないロットは今までどおり選ばせる',
    flow.btns.includes('入庫する'), flow.btns);

  // 打ち間違いを直せる。出て行った容器には出さない
  chk('★打ち間違いの取消ボタンが出る', flow.btns.includes('打ち間違い'), flow.btns);
  chk('★取消ボタンは出荷済ぶんのないロットだけ（4件）',
    flow.btns.filter((b) => b === '打ち間違い').length === 4, flow.btns);
  {
    // 入庫済のロットで押すと、置場から何本戻すのかを先に見せる
    const cancels = page.locator('main button', { hasText: '打ち間違い' });
    await cancels.nth(3).click();     // 4件目＝入庫済 L20260915-003（80本）
    await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => document.body.innerText.replace(/\n/g, ' | '));
    chk('★押す前に置場から引き戻す本数を見せる', /置場から 80 本 引き戻します/.test(t2),
      t2.slice(t2.indexOf('生産の流れ'), t2.indexOf('生産の流れ') + 700));
    const b2 = await page.evaluate(() => [...document.querySelectorAll('main button')]
      .map((x) => x.textContent.trim()));
    chk('確かめてから消す（取り消す／やめる）',
      b2.includes('取り消す') && b2.includes('やめる'), b2);
    // iPhoneの幅（390px）からはみ出さないこと
    const w = await page.evaluate(() => ({
      doc: document.documentElement.scrollWidth, win: window.innerWidth }));
    chk('★390pxからはみ出さない', w.doc <= w.win, w);
    await page.locator('main button', { hasText: 'やめる' }).first().click();
    await page.waitForTimeout(300);
    chk('やめれば何も起きない',
      !(await page.evaluate(() => /引き戻します/.test(document.body.innerText))));
  }

  // 「入庫する」を押すと置場を選ぶ欄が出る
  await page.locator('button', { hasText: '入庫する' }).first().click();
  await page.waitForTimeout(300);
  const picks = await page.evaluate(() => [...document.querySelectorAll('main button')]
    .map((b) => b.textContent.trim()).filter((t) => /^\d+\s/.test(t)));
  chk('★置場を選べる', picks.length >= 3 && picks.some((p) => /大型製缶/.test(p)), picks);

  // 登録フォーム：番号を入れると本数が出る
  await page.locator('button', { hasText: '＋ 手で登録' }).first().click();
  await page.waitForTimeout(300);
  // ★ 機種はマスタから選ぶ（手打ちさせない）
  const sel = await page.evaluate(() => {
    const s2 = document.querySelector('[data-card="lots"] select');
    if (!s2) return null;
    return { 件数: s2.options.length, 先頭: s2.options[0].textContent,
      値: [...s2.options].map((o) => o.value) };
  });
  console.log('   機種の選択:', JSON.stringify(sel));
  {
    const f = await page.evaluate(() => {
      const t = document.body.innerText.replace(/\n/g, ' | ');
      return { 置場を聞く: /どこに置きますか/.test(t),
        置場ボタン: [...document.querySelectorAll('main button')]
          .map((b) => b.textContent.trim()).filter((x) => /^\d+\s+(大型製缶|コンテナ)$/.test(x)) };
    });
    console.log('   登録時の置場:', JSON.stringify(f));
    chk('★登録のときに置場を聞く（受検まで待たない）', f.置場を聞く, f);
    chk('★置いた時点で本数に足すと書いてある（数字の意味が変わるので黙って変えない）',
      await page.evaluate(() => /その置場の本数にすぐ足されます/.test(document.body.innerText)));
    chk('置場を選べる', f.置場ボタン.length >= 3, f.置場ボタン);
  }
  chk('★機種はマスタから選ぶ', sel && sel.件数 === 3, sel);
  chk('分類と品名が出る', sel && /５０Ｋ ＬＰＧ容器｜新軽量/.test(sel.先頭), sel);

  // ★ 置場の列が無い機種を選ぶと、その場で伝える（入庫してから気づくのは遅い）
  await page.selectOption('[data-card="lots"] select', '113');
  await page.waitForTimeout(300);
  chk('★置場に足せない機種はその場で伝える',
    await page.evaluate(() => /置場の在庫数には足しません/.test(document.body.innerText)),
    await page.evaluate(() => document.body.innerText.slice(0, 300)));
  await page.selectOption('[data-card="lots"] select', '123');
  await page.waitForTimeout(200);

  // 欄はプレースホルダで選ぶ（並び順で選ぶと、置場を選ぶ欄が開いた分だけずれる）
  await page.locator('main input[placeholder="HEP"]').fill('HEP');
  await page.locator('main input[placeholder="54401"]').fill('54401');
  await page.locator('main input[placeholder="54480"]').fill('54480');
  await page.waitForTimeout(300);
  chk('★番号を入れると本数が出る（人に数えさせない）',
    await page.evaluate(() => /本数 80 本/.test(document.body.innerText)),
    await page.evaluate(() => document.body.innerText.slice(0, 200)));
  await page.$eval('[data-jump="list"]', (e) => e.click()); await page.waitForTimeout(300); // 12/8 野外置場の切り替え
  // 開いた行には、その置場だけの履歴が出る
  chk('★開いた置場の履歴がその場で出る',
    await page.evaluate(() => /20kg_実績: 1500 → 1568/.test(document.body.innerText)));

  // 全体の変更履歴は畳んである。開いたら出る
  await page.locator('button', { hasText: '変更履歴' }).first().click();
  await page.waitForTimeout(300);
  const body2 = await page.evaluate(() => document.body.innerText.replace(/\n/g, ' | '));
  chk('変更履歴が出る', /50kg_実績: 2300 → 2400/.test(body2), body2.slice(-500));
  chk('誰が直したかも出る', /y\.ochiai@x/.test(body2), body2.slice(-500));

  const over = await page.evaluate(() => ({
    bodyScrollW: document.body.scrollWidth, clientW: document.documentElement.clientWidth }));
  if (over.bodyScrollW > over.clientW + 1) {
    console.log('   はみ出している要素:', JSON.stringify(await page.evaluate((w) => {
      const out = [];
      document.querySelectorAll('main *').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.right > w + 1 && r.width > 0) {
          out.push({ tag: el.tagName, cls: String(el.className).slice(0, 60),
            right: Math.round(r.right), w: Math.round(r.width),
            t: (el.textContent || '').trim().slice(0, 30) });
        }
      });
      return out.slice(0, 6);
    }, over.clientW)));
  }
  chk('横にはみ出していない', over.bodyScrollW <= over.clientW + 1, over);

  // 「生産の流れ」が見える位置で撮る（一番上）
  await page.$eval('[data-jump="lots"]', (e) => e.click()); await page.waitForTimeout(300); // 12/8 野外置場の切り替え
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: SP + '/yardcap_flow.png', fullPage: false });
  await page.screenshot({ path: SP + '/yardcap_tab.png', fullPage: true });
  // ★ 12/8 タブ整理：生産計画と在庫の推移（置場・日ごと）は「生産・実績」タブ
  await page.click('[data-tab="prod"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="trend"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.waitForTimeout(1200);
  const bodyP = await page.evaluate(() => document.body.innerText);
  chk('在庫の推移が出る（生産・実績）', /在庫の推移（置場・日ごと）/.test(bodyP), bodyP.slice(0, 900));


  /* ---- 生産計画 ---- */
  await page.$eval('[data-sub="plan"]', (e) => e.click()); await page.waitForTimeout(500); // 12/8 タブの中の切り替え
  {

  // ★ 12/5 から生産計画はたたんで始まり、長い説明は「使い方」の中。見るために開く
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].filter((b) => /^生産計画/.test(b.innerText) && /ひらく/.test(b.innerText)).forEach((b) => b.click());
    [...document.querySelectorAll('[data-help] button')].forEach((b) => b.click());
  });
  await page.waitForTimeout(200);
    const t = await page.evaluate(() => document.body.innerText.replace(/\n/g, ' | '));
    console.log('   生産計画:', JSON.stringify(t.slice(t.indexOf('生産計画'), t.indexOf('生産計画') + 320)));
    chk('★生産計画が生産・実績タブに出る', /生産計画/.test(t), t.slice(0, 200));
    chk('当日の日付が出る', /9月18日/.test(t), t);
    chk('★当日は処理の本数を出す（コイル2,600でも加工1,200でもなく900）',
      /20k　処理 \| 900 本/.test(t), t);
    chk('50kも処理の1,000', /50k　処理 \| 1,000 本/.test(t), t);
    chk('★欄に数が並んでいた日は並びを添える（200＋700）', /900 本 \| 200＋700/.test(t), t);
    chk('★工程の内訳にも並びと合計', /処理 200＋700＝900/.test(t), t);
    chk('★処理が無い工場はどの工程かを添える（特殊＝加工）',
      /特殊　加工 \| 0 本/.test(t), t);
    chk('★工程ごとの内訳も出す（どこから来た数字か分かるように）',
      /コイル 2,600・加工 1,200・処理 200＋700＝900/.test(t), t);
    chk('★当月計画の月計が出る（50kg 12,600 / 20kg 8,800）',
      /12,600/.test(t) && /8,800/.test(t), t);
    chk('当月の合計が出る', /21,400/.test(t), t);
    const links = await page.evaluate(() => [...document.querySelectorAll('main a')]
      .map((a) => a.textContent.trim()));
    chk('元のファイルを開ける',
      links.includes('当日計画を開く') && links.includes('当月計画を開く'), links);
  }

  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
