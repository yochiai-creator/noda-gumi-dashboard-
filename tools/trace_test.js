// 番号で調べる（12/4 落合さん：出荷で「番号で出荷先を調べる」）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error,
  Utilities: { formatDate: () => '2026-12-04' } };
vm.createContext(sb);
['noda_hold.js', 'noda_trace.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));
sb.shipact_fileUrl_ = (id) => 'https://drive.google.com/file/d/' + id + '/view';

console.log('■ 番号の読み方');
const P = (t) => JSON.stringify(sb.trace_parse_(t));
chk('HEP85123・小文字・空白・全角・ハイフン', P('HEP85123') === '{"pre":"HEP","n":85123,"text":"HEP85123"}' && P(' hep 85123 ') === P('HEP85123') && P('ＨＥＰ８５１２３') === P('HEP85123') && P('HEP-85123') === P('HEP85123'));
chk('数字だけもよい（接頭辞なし）', sb.trace_parse_('07701').pre === '' && sb.trace_parse_('07701').n === 7701);
chk('読めないものは null', sb.trace_parse_('') === null && sb.trace_parse_('ABC') === null && sb.trace_parse_('85-1x') === null);

const L = (id, pre, a, b, st, extra) => Object.assign({ ロットID: id, 生産日: '2026-11-19', 機種名: '新軽量118L', サイズ: '50kg', 容器接頭辞: pre,
  容器No開始: String(a), 容器No終了: String(b), 状態: st, 受検日: '2026-11-20', 入庫日: '', 置場番号: '15', 置場名: '風呂場跡', 残りの番号: '', 引当の番号: '', 引当の依頼: '', 保留: '', 保留日: '' }, extra || {});
const R = (no, pre, a, b, date, name) => ({ no, prefix: pre, a, b, date, size: '50kg', qty: b - a + 1, check: '一致', eda: '1', ver: 0, code: '3166', name, addr: '山梨県甲府市', item: '新軽量118L', fileId: 'F' + no });
const lots = [
  L('L1', 'HEP', 85001, 85100, '受検済', { 保留: '品質不良', 保留日: '2026-12-04' }),
  L('L2', 'HEP', 37001, 37200, '出荷済', { 残りの番号: '-' }),
  L('L3', 'HEP', 88001, 88100, '入庫済', { 残りの番号: '88001-88050', 引当の番号: '88001-88050', 引当の依頼: '26-30797（12/10）' }),
  L('L4', 'HXR', 85001, 85100, '入庫済', { サイズ: '20kg' })
];
const ranges = [R('26-30272', 'HEP', 37001, 37200, '2026-07-13', '東ガス管興株式会社'), R('26-30797', 'HEP', 88001, 88050, '2026-12-10', 'イワタニ四国 (株)徳島支店')];
const kikan = [{ size: '50kg', pre: 'HEP', a: 85001, b: 85100, 本数: 100, 仕様: '', 刻印月: '26/11' }, { size: '20kg', pre: 'HXR', a: 90001, b: 90100, 本数: 100, 仕様: '底黒', 刻印月: '26/12' }];

console.log('■ 調べる');
let r = sb.trace_find_(sb.trace_parse_('HEP37123'), lots, ranges, kikan, '2026-12-04');
chk('★出荷済：出荷日・出荷先・依頼No', r.状態 === '出荷済' && r.説明 === '2026-07-13　東ガス管興株式会社（26-30272）' && r.ships.length === 1 && r.ships[0].出た && r.ships[0].住所 === '山梨県甲府市' && /FG?26-30272/.test(r.ships[0].url), r);
chk('ロットも出す（もう置場に無い）', r.lots.length === 1 && r.lots[0].ロットID === 'L2' && r.lots[0].置場にある === false);
r = sb.trace_find_(sb.trace_parse_('HEP88010'), lots, ranges, kikan, '2026-12-04');
chk('★出荷予定（指図書が出て出荷日前）：引当も出す', r.状態 === '出荷予定' && /2026-12-10　イワタニ四国/.test(r.説明) && !r.ships[0].出た && r.lots[0].引当 === '26-30797（12/10）', r);
r = sb.trace_find_(sb.trace_parse_('HEP88090'), lots, ranges, kikan, '2026-12-04');
chk('残りの番号に無い番号は「置場に無い」', r.lots[0].置場にある === false && r.ships.length === 0, r.lots);
r = sb.trace_find_(sb.trace_parse_('HEP85050'), lots, ranges, kikan, '2026-12-04');
chk('★保留：理由と置場', r.状態 === '保留' && r.説明 === '品質不良　置場 15 風呂場跡' && r.kikan.length === 1 && r.kikan[0].番号 === 'HEP85001〜85100', r);
r = sb.trace_find_(sb.trace_parse_('85050'), lots, ranges, kikan, '2026-12-04');
chk('★数字だけなら接頭辞ちがいも全部（HEP と HXR）', r.lots.map((x) => x.接頭辞).join() === 'HEP,HXR', r.lots);
r = sb.trace_find_(sb.trace_parse_('HXR85050'), lots, ranges, kikan, '2026-12-04');
chk('在庫：状態と置場', r.状態 === '在庫' && r.説明 === '入庫済　置場 15 風呂場跡', r);
r = sb.trace_find_(sb.trace_parse_('HXR90050'), lots, ranges, kikan, '2026-12-04');
chk('ロットが無くても基幹にあれば在庫（底黒・刻印）', r.状態 === '在庫' && /基幹の在庫/.test(r.説明) && r.kikan[0].仕様 === '底黒', r);
r = sb.trace_find_(sb.trace_parse_('HEP10'), lots, ranges, kikan, '2026-12-04');
chk('どこにも無い番号', r.状態 === '見つかりません' && r.lots.length === 0 && r.ships.length === 0, r);
r = sb.trace_find_(sb.trace_parse_('HEP37123'), lots, ranges, null, '2026-12-04');
chk('CSVが読めなくても調べる', r.状態 === '出荷済' && r.kikanRead === false);
chk('出荷希望日の当日は出荷済', sb.trace_find_(sb.trace_parse_('HEP88010'), lots, ranges, kikan, '2026-12-10').状態 === '出荷済');

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify(Object.assign(sb.trace_find_(sb.trace_parse_('HEP37123'), lots, ranges, kikan, '2026-12-04'), { file: '容器在庫照会(26.12.4E)分.csv', notes: [], error: null })));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { traceContainer: (t) => { window.__calls.push(t); return /^x/.test(t) ? { error: '番号が読めません（例：HEP85123）' } : reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/trace_page.html', html);
  await page.goto('file://' + SP + '/trace_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"home"]');
  await page.waitForTimeout(800);
  console.log('■ 画面');
  chk('★今日に「番号で調べる」（12/8 タブ整理で出荷からは外した）', await page.locator('[data-trace]').count() === 1);
  await page.fill('[data-trace-input]', 'hep37123');
  await page.press('[data-trace-input]', 'Enter');
  await page.waitForTimeout(300);
  chk('入れた番号を送る', JSON.stringify(await page.evaluate(() => window.__calls)) === '["hep37123"]');
  const t = await page.evaluate(() => document.querySelector('[data-trace-result]').innerText);
  chk('★出荷済・出荷日・出荷先・住所・依頼No', /HEP37123\s+出荷済/.test(t) && /出荷先\s+東ガス管興株式会社　山梨県甲府市/.test(t) && /依頼No\s+26-30272-1　HEP37001〜37200（200本）/.test(t) && /出荷日\s+2026-07-13/.test(t), t);
  chk('ロットと基幹の在庫', /ロット\s+L2　HEP37001〜37200/.test(t) && /この番号はもう置場に無い/.test(t) && /基幹の在庫（引当可能）\s+載っていない（容器在庫照会/.test(t), t);
  chk('依頼Noは指図書PDFへのリンク', await page.$eval('[data-trace-ships] a', (a) => a.href) === 'https://drive.google.com/file/d/F26-30272/view');
  await page.fill('[data-trace-input]', 'xx');
  await page.click('[data-trace-go]');
  await page.waitForTimeout(300);
  chk('読めない番号は知らせる', /番号が読めません/.test(await page.evaluate(() => (document.querySelector('[data-trace-err]') || {}).innerText || '')) && await page.locator('[data-trace-result]').count() === 0);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.fill('[data-trace-input]', 'HEP37123'); await page.click('[data-trace-go]'); await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('[data-trace]').scrollIntoView());
  await page.screenshot({ path: SP + '/trace.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
