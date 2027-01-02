// 出荷タブの「コンテナ」（コンテナ予定表）の画面のテスト（12/15 落合さん「コンテナ予定表を出荷の所で見れるよぉにして」）
const fs = require('fs');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 600) : '')); } };
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  const t = new Date(); const p = (n) => String(n).padStart(2, '0'); const ymd = (d) => d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  const add = (n) => { const d = new Date(t); d.setDate(d.getDate() + n); return ymd(d); };
  const L = (k, z, q) => ({ 刻印: k, size: z, qty: q });
  data.getContainerPlan = { error: null, sheetUrl: 'https://sheet/x', notes: ['神鋼機器の新しい表と予定表がちがいます'], today: ymd(t), months: [{ month: ymd(t).slice(0, 7), file: '26年度委託品出荷計画配布分(12月分).xlsx', url: 'https://drive/x', totals: [{ 行き先: '東北', 台: 14, '20kg': 1080, '50kg': 640 }, { 行き先: '北海道', 台: 4, '20kg': 180, '50kg': 240 }] }],
    days: [{ date: add(-3), items: [{ name: '東北コンテナ2', lines: [L('12月刻印', '50kg', 160)] }] },
      { date: add(0), items: [{ name: '東北コンテナ2', lines: [L('12月刻印', '50kg', 160)] }] },
      { date: add(2), items: [{ name: '北海道コンテナ2', lines: [Object.assign(L('12月刻印', '20kg', 120), { 引当: 120 }), Object.assign(L('12月刻印', '20kg 3P', 60), { 引当: 60 }), Object.assign(L('12月刻印', '50kg', 80), { 引当: 70 })],
        orders: [{ no: '26-40532', size: '20kg', qty: 120, dest: 'エア・ウォーター物流', src: '指図書' }, { no: '26-40489', size: '50kg', qty: 70, dest: 'エア・ウォーター物流', src: '指図書' }] }] },
      { date: add(6), items: [{ name: '東北コンテナ2', 状態: '確定', 変更: true, メモ: '朝8時着', 前: '（前：20k 360）', 残り: [{ no: '26-50688', size: '20kg', qty: 180, dest: 'ひかり工機株式会社', src: '指図書' }], lines: [L('12月刻印', '20kg', 180)] }] }] };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
  await page.addInitScript((d) => { function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
    if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
    if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } }; }, data);
  fs.writeFileSync(SP + '/ctnr_page.html', fs.readFileSync(__dirname + '/../gas/noda_dashboard.html', 'utf8'));
  await page.goto('file://' + SP + '/ctnr_page.html'); await page.waitForTimeout(1500);
  await page.click('[data-tab="ship"]'); await page.waitForTimeout(300);
  await page.$eval('[data-sub="container"]', (e) => e.click()); await page.waitForTimeout(800);
  const txt = await page.evaluate(() => (document.querySelector('[data-ctnr]') || {}).innerText || 'NONE');
  chk('★出荷タブに「コンテナ」の切り替え・月ごとの行き先の合計（台数・20k・50k）とファイル', /委託品出荷計画配布分[\s\S]*東北\s+14台\s+20k 1,080・50k 640本[\s\S]*北海道\s+4台/.test(txt) && txt.split('\n').includes((t.getMonth() + 1) + '月'), txt);
  chk('★12/28 名前は「委託品出荷計画」（切り替えは「委託品」）', /^委託品出荷計画/.test(txt.trim()) && (await page.$eval('[data-sub="container"]', (e) => e.innerText.trim())) === '委託品' && !/コンテナ予定/.test(txt), txt);
  chk('★今日から先の日だけ（過ぎた日はたたむ）・今日の印', /過ぎた日 1日/.test(txt) && /今日/.test(txt) && (await page.$$('[data-ctnr-day]')).length === 3, txt);
  chk('★日ごとに コンテナ名・刻印・サイズ・本数（3Pも）', /北海道コンテナ2[\s\S]*20kg\s+(引当済\s+)?120本[\s\S]*20kg 3P\s+(引当済\s+)?60本[\s\S]*50kg\s+(引当 70\s+)?80本/.test(txt), txt);
  const ln = await page.evaluate(() => [...document.querySelectorAll('[data-ctnr-line]')].map((e) => e.getAttribute('data-ctnr-line') + ':' + e.innerText.replace(/\s+/g, ' ')));
  chk('★引当済みは色を変える（全部＝緑の地「引当済」、一部＝黄「引当 70」、無し＝そのまま）', ln.filter((x) => /^full:/.test(x)).length === 2 && ln.some((x) => /^part:.*引当 70.*80本/.test(x)) && ln.some((x) => /^none:/.test(x)), ln);
  chk('当てた注文を出す（見出しと1件ずつ）', /このコンテナに当てた注文[\s\S]*・26-40532\s+エア・ウォーター物流\s+20kg 120本/.test(await page.evaluate(() => (document.querySelector('[data-ctnr-orders]') || {}).innerText || '')));
  const st = await page.evaluate((d) => (document.querySelector('[data-ctnr-day="' + d + '"]') || {}).innerText || '', add(6));
  chk('★予定表の状態（確定）・最近変更の印・メモを便に出す', /確定[\s\S]*★最近変更[\s\S]*朝8時着/.test(st), st);
  const red = await page.evaluate((d) => { const c = [...document.querySelectorAll('[data-ctnr-day="' + d + '"] span')].find((e) => e.textContent === '180本'); return c && getComputedStyle(c).color; }, add(6));
  chk('★直した便は赤い字・前の内容・入りきらない注文（ほかの便には出さない）', /（前：20k 360）[\s\S]*この便に入りきらない注文[\s\S]*26-50688\s+ひかり工機株式会社\s+20kg あと180本/.test(st)
    && (await page.$$('[data-ctnr-before]')).length === 1 && (await page.$$('[data-ctnr-rest]')).length === 1 && red === 'rgb(204, 0, 0)', [st, red]);
  chk('★「予定表を開いて直す」とお知らせ', (await page.$eval('[data-ctnr-sheet]', (e) => e.href)) === 'https://sheet/x' && /ちがいます/.test(await page.$eval('[data-ctnr-note]', (e) => e.innerText)));
  await page.$eval('[data-ctnr-past]', (e) => e.click()); await page.waitForTimeout(100);
  chk('過ぎた日を開ける', (await page.$$('[data-ctnr-day]')).length === 4);
  chk('★読んだ予定を端末に覚える（次に開いたときすぐ出す・少しのあいだは取り直さない）', await page.evaluate(() => /東北コンテナ2/.test(localStorage.getItem('nodaMemo:containerPlan') || '')));
  chk('★取り直しのあいだも「読み込み中」の文字にしない（読み直すボタン）', /読み直す/.test(await page.evaluate(() => document.querySelector('[data-ctnr-reload]').innerText)));
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  chk('横にはみ出さない', !over);
  await (await page.$('[data-ctnr]')).scrollIntoViewIfNeeded();
  await page.screenshot({ path: SP + '/ctnr.png' });
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
