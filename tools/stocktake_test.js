// 棚卸（12/4 落合さん：置場ごとに本数を数える・月末）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, Boolean, Error,
  Utilities: { formatDate: (d, tz, f) => (f === 'yyyy-MM-dd' ? '2026-12-04' : '2026-12-04 10:00'), getUuid: () => 'abcdef1234' },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
vm.createContext(sb);
['noda_work.js', 'noda_work_stock.js', 'noda_stocktake.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 入力');
chk('月：空なら今月、形が違えば断る', sb.stk_month_('', '2026-12-04') === '2026-12' && sb.stk_month_('2026-11', 'x') === '2026-11' && (() => { try { sb.stk_month_('2026-13'); return false; } catch (e) { return true; } })());
chk('本数：全角・カンマもよい、0もよい', sb.stk_qty_('１,２０５') === 1205 && sb.stk_qty_('0') === 0 && sb.stk_qty_(' 12 ') === 12);
chk('本数：空・文字・多すぎは断る', !!sb.stk_qty_('').error && !!sb.stk_qty_('abc').error && !!sb.stk_qty_('-3').error && !!sb.stk_qty_('99999').error);

/* ---- にせの置場とシート ---- */
let LOCS, SHEETS, LOG;
const reset = () => {
  LOCS = [
    { no: '15', name: '風呂場跡', a20: 320, m20: 600, a30: 0, m30: 0, a50: 0, m50: 0 },
    { no: '12', name: '事務所 東', a20: 0, m20: 0, a30: 0, m30: 0, a50: 400, m50: 800 },
    { no: '2', name: '水処理', a20: 0, m20: 0, a30: 0, m30: 0, a50: 0, m50: 0 },
    { no: '22', name: '屋内', a20: 10, m20: 0, a30: 5, m30: 100, a50: 0, m50: 0 }
  ];
  SHEETS = {}; LOG = [];
};
const fakeSheet = (headers) => {
  const v = [headers.slice()];
  return {
    v,
    getDataRange: () => ({ getValues: () => v.map((r) => r.slice()) }),
    getLastRow: () => v.length,
    getRange: (r, c, nr, nc) => ({ setNumberFormat() { return this; }, setFontWeight() { return this; },
      setValues: (vals) => { for (let i = 0; i < nr; i++) { v[r - 1 + i] = v[r - 1 + i] || headers.map(() => ''); for (let j = 0; j < nc; j++) v[r - 1 + i][c - 1 + j] = vals[i][j]; } } })
  };
};
sb.work_sheet_ = (name, headers) => (SHEETS[name] = SHEETS[name] || fakeSheet(headers));
sb.work_requireStaff_ = (n) => { if (n !== '落合') throw new Error('「記録する人」を選んでください'); return n; };
sb.work_readTable_ = () => [{ 名前: '落合', 役割: '事務', 有効: '1' }];
sb.work_append_ = (rec) => { LOG.push(rec); return 'id'; };
sb.yardReadAllRecords_ = () => LOCS.map((l) => Object.assign({}, l));
sb.lot_findLocation_ = (no) => { const l = LOCS.find((x) => x.no === String(no).trim()); return l ? Object.assign({}, l) : null; };
sb.lot_yardMove_ = (no, size, d) => {
  const k = { '20kg': 'a20', '30kg': 'a30', '50kg': 'a50' }[size], l = LOCS.find((x) => x.no === no);
  if (l[k] + d < 0) return { error: 'マイナス' };
  l[k] += d; return { error: null };
};

console.log('■ 一覧');
reset();
let v = sb.getStocktake('');
chk('★置ける・本数があるサイズだけ（水処理は出さない、屋内22は20kgと30kg）',
  v.month === '2026-12' && v.places.map((p) => p.no + ':' + p.sizes.map((x) => x.size).join('/')).join() === '15:20kg,12:50kg,22:20kg/30kg' && v.total === 4 && v.done === 0, v);
chk('記録する人の名前', JSON.stringify(v.staff) === '["落合"]');

console.log('■ 数える');
v = sb.saveStocktakeCount({ month: '2026-12', no: '15', size: '20kg', qty: '318', name: '落合' });
let x = v.places[0].sizes[0];
chk('★数えた本数と差（アプリ 320 → 数えた 318、差 -2）', x.counted === 318 && x.appAt === 320 && x.diff === -2 && !x.applied && x.by === '落合' && v.done === 1 && v.diff === 1 && v.open === 1, x);
chk('置場の本数はまだ変えない', LOCS[0].a20 === 320);
v = sb.saveStocktakeCount({ month: '2026-12', no: '12', size: '50kg', qty: '400', name: '落合' });
chk('合っている所は差 0（合わせる物に数えない）', v.places[1].sizes[0].diff === 0 && v.diff === 1 && v.open === 1);
v = sb.saveStocktakeCount({ month: '2026-12', no: '15', size: '20kg', qty: '321', name: '落合' });
chk('数え直しは上書き（行は増えない）', v.places[0].sizes[0].counted === 321 && SHEETS['棚卸'].v.length === 3, SHEETS['棚卸'].v.length);
chk('名前が無ければ断る', (() => { try { sb.saveStocktakeCount({ no: '15', size: '20kg', qty: '1', name: '' }); return false; } catch (e) { return /記録する人/.test(e.message); } })());
chk('ちがう月は別', sb.getStocktake('2026-11').done === 0);

console.log('■ 合わせる');
v = sb.applyStocktake({ month: '2026-12', no: '15', size: '20kg', name: '落合' });
x = v.places[0].sizes[0];
chk('★置場の本数を数えた本数に（320 → 321）', LOCS[0].a20 === 321 && x.applied && x.app === 321 && v.open === 0, x);
chk('★作業記録に「棚卸」+1（先は置場）', LOG.length === 1 && LOG[0].種類 === '棚卸' && LOG[0].本数 === 1 && LOG[0].先 === '15 風呂場跡' && LOG[0].元 === '' && /アプリ 320本 → 数えた 321本（\+1）/.test(LOG[0].メモ), LOG);
chk('二度は合わせない', (() => { try { sb.applyStocktake({ month: '2026-12', no: '15', size: '20kg', name: '落合' }); return false; } catch (e) { return /もう合わせて/.test(e.message); } })());

reset();
sb.saveStocktakeCount({ month: '2026-12', no: '15', size: '20kg', qty: '300', name: '落合' });
sb.saveStocktakeCount({ month: '2026-12', no: '12', size: '50kg', qty: '410', name: '落合' });
sb.saveStocktakeCount({ month: '2026-12', no: '22', size: '30kg', qty: '5', name: '落合' });
LOCS[1].a50 = 450;   // 数えたあとに入庫があった
v = sb.getStocktake('2026-12');
chk('★数えたあとに本数が動いた所は「動いた」', v.places[1].sizes[0].moved === true && v.places[0].sizes[0].moved === false, v.places[1]);
v = sb.applyStocktake({ month: '2026-12', all: true, name: '落合' });
chk('★全部合わせる：動いた所は飛ばして知らせる、ほかは合わせる', LOCS[0].a20 === 300 && LOCS[1].a50 === 450 && v.skipped.length === 1 && /数えたあとに 400本 → 450本/.test(v.skipped[0]) && v.places[0].sizes[0].applied && !v.places[1].sizes[0].applied, v.skipped);
chk('差 0 の所は記録を足さない（引いた20本の1件だけ）', LOG.length === 1 && LOG[0].本数 === 20 && LOG[0].元 === '15 風呂場跡' && LOG[0].先 === '', LOG);
chk('棚卸は在庫の動きの一覧に出る', sb.WSTOCK_CONFIG.LOG_KINDS.indexOf('棚卸') >= 0);

(async () => {
  reset();
  const base = JSON.parse(JSON.stringify(sb.getStocktake('2026-12')));
  sb.saveStocktakeCount({ month: '2026-12', no: '15', size: '20kg', qty: '318', name: '落合' });
  const counted = JSON.parse(JSON.stringify(sb.getStocktake('2026-12')));
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  page.on('dialog', (d) => { window_dialogs.push(d.message()); d.accept(); });
  const window_dialogs = [];
  await page.addInitScript(({ d, base, counted }) => {
    window.__calls = [];
    try { localStorage.setItem('nodaWorker', '落合'); } catch (e) { /* */ }
    const H = {
      getStocktake: (m) => { window.__calls.push(['get', m]); return window.__counted ? counted : base; },
      saveStocktakeCount: (req) => { window.__calls.push(['save', req]); window.__counted = true; return counted; },
      applyStocktake: (req) => { window.__calls.push(['apply', req]); return counted; }
    };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, base, counted });
  fs.writeFileSync(SP + '/stocktake_page.html', html);
  await page.goto('file://' + SP + '/stocktake_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"stock"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="kikan"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.waitForTimeout(800);
  console.log('■ 画面');
  chk('★ヤード・現場に「棚卸」（開くまで読まない）', await page.locator('[data-stocktake]').count() === 1 && (await page.evaluate(() => window.__calls.length)) === 0);
  await page.locator('[data-stocktake] button').first().click();
  await page.waitForTimeout(400);
  let t = await page.evaluate(() => document.querySelector('[data-stocktake]').innerText);
  chk('★置場ごと・サイズごとにアプリの本数、数えた 0/4 か所', /15 風呂場跡/.test(t) && /20kg\s+アプリ 320本/.test(t) && /数えた 0\/4 か所/.test(t) && !/水処理/.test(t), t);
  chk('記録する人は覚えた名前', await page.$eval('[data-stk-who]', (e) => e.value) === '落合');
  await page.fill('[data-stk-input="15|20kg"]', '318');
  await page.click('[data-stk-save="15|20kg"]');
  await page.waitForTimeout(300);
  const call = await page.evaluate(() => window.__calls.filter((c) => c[0] === 'save')[0]);
  chk('★入れる：月・置場・サイズ・本数・名前を送る', call && call[1].no === '15' && call[1].size === '20kg' && call[1].qty === '318' && call[1].name === '落合' && /^\d{4}-\d{2}$/.test(call[1].month), call);
  t = await page.evaluate(() => document.querySelector('[data-stk-row="15|20kg"]').innerText);
  chk('★数えた 318本・差 −2（12/16 増減は ＋／−）・「合わせる」', /数えた 318本/.test(t) && /差 −2/.test(t) && await page.locator('[data-stk-apply="15|20kg"]').count() === 1, t);
  chk('差を全部合わせる（1）', /差を全部合わせる（1）/.test(await page.evaluate(() => document.querySelector('[data-stocktake]').innerText)));
  await page.click('[data-stk-apply="15|20kg"]');
  await page.waitForTimeout(300);
  const ap = await page.evaluate(() => window.__calls.filter((c) => c[0] === 'apply')[0]);
  chk('★合わせる：確かめてから送る', window_dialogs.some((m) => /アプリ 320本 → 数えた 318本/.test(m)) && ap && ap[1].no === '15' && ap[1].size === '20kg' && !ap[1].all, [window_dialogs, ap]);
  await page.click('[data-stk-filter="diff"]'); await page.waitForTimeout(150);
  t = await page.evaluate(() => document.querySelector('[data-stocktake]').innerText);
  chk('「差がある」だけにしぼれる', /15 風呂場跡/.test(t) && !/事務所 東/.test(t), t);
  await page.click('[data-stk-filter="todo"]'); await page.waitForTimeout(150);
  t = await page.evaluate(() => document.querySelector('[data-stocktake]').innerText);
  chk('「まだ数えていない」だけにしぼれる', !/風呂場跡/.test(t) && /事務所 東/.test(t), t);
  await page.click('[data-stk-filter="all"]'); await page.waitForTimeout(150);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.evaluate(() => document.querySelector('[data-stocktake]').scrollIntoView());
  await page.screenshot({ path: SP + '/stocktake.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
