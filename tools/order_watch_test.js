// 受注：注文の変化・希望日を過ぎた注文（12/5 落合さん）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
['noda_orderplan_engine.js', 'noda_ship_ready.js', 'noda_order_watch.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 計画表の行を読む（枝番も）');
const P = (t) => ({ getText: () => t });
const parsed = sb.ord_parseOrdersFromParagraphs_([P('出荷希望日： 07:17 3 ページ 26/12/03'),
  P('新 26- 61483- 1  新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器  200  100  イワタニ四国 徳島県板野郡'), P('26- 61484- 0  新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器  50  0  東ガス 山梨県')]);
chk('★依頼No・枝番・品名・数量・引当数・出荷先・希望日', parsed.length === 2 && parsed[0].orderNo === '26-61483' && parsed[0].eda === '1' && parsed[0].qty === 200 && parsed[0].assigned === 100 && parsed[0].dest === 'イワタニ四国' && parsed[0].date === '26/12/03' && parsed[1].eda === '0', parsed);

const O = (no, eda, size, qty, asg, date, dest) => ({ orderNo: no, eda, name: '新軽量（' + size + 'ｋｇ）ＬＰガス容器', qty, assigned: asg, date, dest: dest || '商店' + no });
console.log('■ 注文の変化');
const prev = [O('26-1', '0', '５０', 100, 0, '26/12/10'), O('26-2', '0', '５０', 200, 0, '26/12/12'), O('26-3', '0', '２０', 50, 50, '26/12/04'), O('26-4', '0', '２０', 30, 0, '26/12/20'), O('26-5', '1', '５０', 10, 0, '26/12/15')];
const cur = [O('26-1', '0', '５０', 120, 0, '26/12/10'), O('26-2', '0', '５０', 200, 50, '26/12/18'), O('26-6', '0', '５０', 300, 0, '26/12/22'), O('26-5', '1', '５０', 10, 0, '26/12/15'), O('26-5', '2', '５０', 5, 0, '26/12/16')];
const ch = sb.ordw_changes_(prev, cur, { '26-3': '2026-12-04' });
chk('★新しい注文（枝番ちがいも別の注文）', ch.新しい.map((o) => o.依頼No + '-' + o.枝番).join() === '26-5-2,26-6-0' && ch.新しい[1].サイズ === '50kg' && ch.新しい[1].希望日 === '2026-12-22', ch.新しい);
chk('★本数・希望日・引当の変更', ch.変わった.length === 2 && ch.変わった[0].変わった === '本数 100→120' && ch.変わった[1].変わった === '希望日 12/12→12/18・引当 0→50', ch.変わった);
chk('★消えた：指図書があれば出荷、無ければ取消か（取消かを先に）', ch.消えた.map((o) => o.依頼No + ':' + o.なぜ).join() === '26-4:取消か（指図書なし）,26-3:出荷（指図書 12/4）', ch.消えた);

console.log('■ 引当済みの注文');
const as = sb.ordw_assigned_(cur);
chk('★引当数が1本以上の注文だけ・希望日の早い順', as.length === 1 && as[0].依頼No === '26-2' && as[0].引当数 === 50 && as[0].本数 === 200 && as[0].希望日 === '2026-12-18', as);
const as2 = sb.ordw_assigned_([O('26-20', '0', '２０', 30, 30, '26/12/09'), O('26-21', '0', '５０', 100, 40, '26/12/08'), O('26-22', '0', '５０', 10, 0, '26/12/01')]);
chk('★全部引当・一部引当どちらも入る', as2.map((o) => o.依頼No).join() === '26-21,26-20' && as2[1].サイズ === '20kg', as2);

console.log('■ 希望日を過ぎた注文');
const late = [O('26-7', '0', '５０', 100, 40, '26/12/01'), O('26-8', '0', '２０', 50, 50, '26/12/02'), O('26-9', '0', '５０', 80, 80, '26/11/28'),
  O('26-10', '0', '５０', 60, 60, '26/12/03'), O('26-11', '0', '５０', 10, 0, '26/12/05'), O('26-12', '0', '５０', 500, 0, '26/12/04')];
const od = sb.ordw_overdue_(late, '2026-12-05', { '26-9': '2026-12-08', '26-10': '2026-12-03' }, { '26-9': { 保留: 20, 未受検: 0 } }, { '50kg': 300, '20kg': 0 });
chk('★今日の希望日は入れない・引当が足りない → 指図書待ち → 日がずれた → 出荷済のはず の順', od.map((o) => o.依頼No + ':' + o.種類).join() === '26-7:引当が足りない,26-12:引当が足りない,26-8:指図書待ち,26-9:指図書で日がずれた,26-10:出荷済のはず', od.map((o) => o.依頼No + ':' + o.種類));
chk('★未引当と基幹の在庫（足りる・足りない）', od[0].理由[0] === '未引当 60本（基幹の50kg引当可能 300本）' && od[1].理由[0] === '未引当 500本（基幹の50kg引当可能 300本・足りない）', od.map((o) => o.理由));
chk('★指図書の日と容器の保留', od[3].理由.join('・') === '指図書の出荷希望日 12/8・容器に保留 20本' && od[3].遅れ === 7, od[3]);

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify({ error: null, today: '2026-12-05', at: '', file: '受注出荷計画表(26.12.4受注終了分).pdf', prevFile: '受注出荷計画表(26.12.3受注終了分).pdf',
    changes: { 新しい: ch.新しい }, assigned: as2, overdue: od, notes: [],
    counts: { 新しい: 2, 新しい本数: 305, 変わった: 2, 消えた: 2, 過ぎた: od.length, 過ぎた本数: 800, 引当済: 2, 引当済本数: 70, 引当済サイズ: { '50kg': 40, '20kg': 30 } } }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getOrderWatch: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/ow_page.html', html);
  await page.goto('file://' + SP + '/ow_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"orders"]');
  await page.waitForTimeout(800);
  console.log('■ 画面');
  let t = await page.evaluate(() => (document.querySelector('[data-order-watch]') || {}).innerText || '');
  chk('★受注タブの一番上に「注文の動き」（開いたら読む）', /注文の動き/.test(t) && JSON.stringify(await page.evaluate(() => window.__calls)) === '[false]', t.slice(0, 100));
  chk('★タブは 新しい注文・引当済みの注文・希望日を過ぎた（変わった・消えたは出さない）', /新しい注文（2）/.test(t) && /引当済みの注文（2）/.test(t) && /希望日を過ぎた（5）/.test(t) && !/変わった|消えた|取消か|前の日からの変化/.test(t), t);
  chk('★新しい注文：件数・本数と一覧', /2件・305本/.test(t) && /12\/22\s+26-6\s+50kg 300本\s+商店26-6/.test(t) && /\(26\.12\.3受注終了分\)/.test(t), t);
  await page.click('[data-ow-tab="引当"]'); await page.waitForTimeout(150);
  t = await page.evaluate(() => document.querySelector('[data-order-watch]').innerText);
  chk('★引当済みの注文：件数・本数・サイズ別と、全部引当／一部引当', /2件・引当 70本/.test(t) && /50kg 40本・20kg 30本/.test(t) && /26-21\s+50kg 100本[\s\S]*引当 40\/100/.test(t) && /26-20\s+20kg 30本[\s\S]*引当済/.test(t), t);
  await page.evaluate(() => document.querySelector('[data-order-watch]').scrollIntoView());
  await page.screenshot({ path: SP + '/order_watch_assigned.png' });
  await page.click('[data-ow-tab="過ぎた"]'); await page.waitForTimeout(150);
  t = await page.evaluate(() => document.querySelector('[data-order-watch]').innerText);
  chk('★希望日を過ぎた：種類・何日過ぎ・理由', /希望日を過ぎた（5）/.test(t) && /引当が足りない\s+4日過ぎ\s+希望日 12\/1/.test(t) && /未引当 500本（基幹の50kg引当可能 300本・足りない）/.test(t) && /指図書で日がずれた\s+7日過ぎ/.test(t) && /指図書の出荷希望日 12\/8・容器に保留 20本/.test(t), t);
  await page.click('[data-ow-reload]'); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.evaluate(() => document.querySelector('[data-order-watch]').scrollIntoView());
  await page.screenshot({ path: SP + '/order_watch.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
