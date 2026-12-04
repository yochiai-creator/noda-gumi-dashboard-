// 出荷前の準備（12/4 落合さん：出荷で「出荷前に在庫が足りるか」）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error };
vm.createContext(sb);
['noda_ship_ready.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 読み方');
chk('品名 → サイズ（全角も）', sb.srdy_size_('新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器') === '50kg' && sb.srdy_size_('８７Ｌ（２０ｋｇ）ＬＰガス容器（直付）') === '20kg' && sb.srdy_size_('７１Ｌ（３０ｋｇ）　ＬＰガス容器') === '30kg' && sb.srdy_size_('新軽量47L (20kg) LPガス容器') === '20kg');
chk('20/30/50kg 以外は数えない', sb.srdy_size_('２４Ｌ（１０ｋｇ）ＬＰガス容器') === '' && sb.srdy_size_('バルク貯槽') === '');
chk('日付', sb.srdy_date_('26/12/10') === '2026-12-10' && sb.srdy_date_('') === '' && sb.srdy_addDays_('2026-12-25', 14) === '2027-01-08');

console.log('■ 在庫が足りるか');
const O = (date, no, size, qty, asg, dest) => ({ date, orderNo: no, name: '新軽量（' + size + 'ｋｇ）ＬＰガス容器', qty, assigned: asg || 0, dest: dest || '商店' + no });
const orders = [O('26/12/03', '26-1', '５０', 100, 0, '過ぎた商店'), O('26/12/08', '26-2', '５０', 300, 100), O('26/12/12', '26-3', '５０', 500), O('26/12/30', '26-4', '５０', 9999),
  O('26/12/09', '26-5', '２０', 80, 80), O('26/12/10', '26-6', '２０', 50)];
const kikan = [{ size: '50kg', 本数: 500, 仕様: '' }, { size: '50kg', 本数: 200, 仕様: '底黒' }, { size: '20kg', 本数: 300, 仕様: '' }, { size: '20kg', 本数: 40, 仕様: '小口用' }];
let S = sb.srdy_stockCheck_(orders, kikan, { '50kg': { 月計: 8000, 実績: 7500 } }, '2026-12-04', '2026-12-18');
const s50 = S.find((x) => x.size === '50kg'), s20 = S.find((x) => x.size === '20kg');
chk('★未引当＝数量−引当数、2週間より先は入れない、過ぎた注文は入れる', s50.未引当 === 800 && s50.注文の数 === 3 && s50.注文[0].過ぎた === true && s50.注文[1].本数 === 200, s50);
chk('★基幹の在庫は仕様が空のものだけ（底黒は別）', s50.在庫 === 500 && s50.特殊.底黒 === 200 && s20.特殊.小口用 === 40);
chk('★足りなくなる日と本数（12/12 から 300本）', s50.不足の日 === '2026-12-12' && s50.不足 === 300 && s50.注文[2].累計 === 800, s50);
chk('★生産の残り 500本で間に合う見込み', s50.生産の残り === 500 && s50.判定 === '生産で間に合う見込み', s50);
chk('全部引当済の注文は入れない・足りる', s20.未引当 === 50 && s20.注文の数 === 1 && s20.判定 === '足りる' && s20.不足 === 0);
S = sb.srdy_stockCheck_(orders, kikan, {}, '2026-12-04', '2026-12-18');
chk('生産計画が無ければ「足りない」', S.find((x) => x.size === '50kg').判定 === '足りない' && S.find((x) => x.size === '50kg').生産の残り === null);

console.log('■ 指図書の容器は出せるか');
const R = (no, pre, a, b, date, eda) => ({ no, prefix: pre, a, b, date, size: '50kg', eda: eda || '1', name: '出荷先' + no });
const L = (id, pre, a, b, st, hold) => ({ ロットID: id, 容器接頭辞: pre, 容器No開始: String(a), 容器No終了: String(b), 状態: st, 保留: hold || '' });
const lots = [L('L1', 'HEP', 84701, 84800, '受検済', '品質不良'), L('L2', 'HEP', 88001, 88100, '未受検'), L('L3', 'HEP', 88101, 88200, '入庫済'), L('L4', 'HEP', 90001, 90100, '取消')];
const ranges = [R('26-10', 'HEP', 88101, 88200, '2026-12-08'), R('26-11', 'HEP', 88051, 88150, '2026-12-09'), R('26-12', 'HEP', 84751, 84800, '2026-12-15'),
  R('26-13', 'HEP', 90001, 90050, '2026-12-05'), R('26-14', 'HEP', 88101, 88200, '2026-12-01'), R('26-15', 'HEP', 88101, 88200, '2026-12-20'), R('26-10', 'HEP', 88101, 88200, '2026-12-08')];
const G = sb.srdy_orderCheck_(ranges, lots, '2026-12-04', '2026-12-18');
chk('★今日〜2週間先だけ・保留 → 未受検 → 出せる の順', G.map((g) => g.依頼No).join() === '26-12,26-11,26-13,26-10', G.map((g) => g.依頼No));
const g12 = G[0], g11 = G[1], g13 = G[2], g10 = G[3];
chk('★保留が混ざる指図書（50本・ロットと理由）', g12.保留 === 50 && g12.出せる === 0 && /L1（84751〜84800） 品質不良/.test(g12.保留のロット[0]), g12);
chk('★未受検 50本・出せる 50本', g11.未受検 === 50 && g11.出せる === 50 && g11.本数 === 100 && /L2（88051〜88100）/.test(g11.未受検のロット[0]), g11);
chk('取消のロットはロット無し', g13.ロット無し === 50 && g13.出せる === 0, g13);
chk('同じ範囲の版違いは1回だけ数える', g10.本数 === 100 && g10.出せる === 100 && g10.番号.length === 1, g10);

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify({ error: null, today: '2026-12-04', until: '2026-12-18', at: '2026-12-04 10:00', csv: 'x.csv', planFile: 'y', notes: [],
    sizes: sb.srdy_stockCheck_(orders, kikan, { '50kg': { 月計: 8000, 実績: 7500 } }, '2026-12-04', '2026-12-18'), orders: G }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getShipReady: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/ready_page.html', html);
  await page.goto('file://' + SP + '/ready_page.html');
  await page.waitForTimeout(1500);
  await page.locator('button', { hasText: '出荷の進捗' }).first().click();
  await page.waitForTimeout(800);
  console.log('■ 画面');
  chk('★出荷の進捗に「出荷前の準備」（開くまで読まない）', await page.locator('[data-ship-ready]').count() === 1 && (await page.evaluate(() => window.__calls.length)) === 0);
  await page.locator('[data-ship-ready] button').first().click();
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('[data-ship-ready]').innerText);
  chk('★サイズごと：判定・足りなくなる日・本数', /50kg\s+生産で間に合う見込み\s+12\/12から 300本 足りない/.test(t) && /まだ引当していない注文 800本（3件）・基幹の引当可能 500本/.test(t) && /ほかに 底黒 200/.test(t) && /今月の生産：計画 8,000本・実績 7,500本・残り 500本/.test(t) && /20kg\s+足りる/.test(t), t);
  chk('★指図書：要確認 2件、保留・未受検・出せる', /指図書の容器は出せるか（要確認 2件）/.test(t) && /26-12\s+50kg 50本\s+保留 50/.test(t) && /26-11\s+50kg 100本\s+未受検 50/.test(t) && /26-10\s+50kg 100本\s+出せる/.test(t) && /26-13\s+50kg 50本\s+ロット無し/.test(t), t);
  await page.click('[data-ready-toggle="s|50kg"]'); await page.waitForTimeout(150);
  const t2 = await page.evaluate(() => document.querySelector('[data-ready-list="s|50kg"]').innerText);
  chk('注文を見る：日・本数・出荷先・累計', /12\/03\s+100本\s+過ぎた商店\s+計 100/.test(t2) && /12\/12\s+500本\s+商店26-3\s+計 800/.test(t2), t2);
  await page.click('[data-ready-order="26-12"] button'); await page.waitForTimeout(150);
  const t3 = await page.evaluate(() => document.querySelector('[data-ready-detail="26-12"]').innerText);
  chk('指図書を開くと番号と保留のロット', /番号：HEP84751〜84800/.test(t3) && /保留：L1（84751〜84800） 品質不良/.test(t3), t3);
  await page.click('[data-ready-reload]'); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.evaluate(() => document.querySelector('[data-ship-ready]').scrollIntoView());
  await page.screenshot({ path: SP + '/ship_ready.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
