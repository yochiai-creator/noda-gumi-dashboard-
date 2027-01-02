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
['noda_orderplan_engine.js', 'noda_hold.js', 'noda_ship_ready.js', 'noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_order_watch.js', 'noda_ship_done.js', 'noda_stock_recon.js', 'noda_alloc_plan.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 計画表の行を読む（枝番も）');
const P = (t) => ({ getText: () => t });
const parsed = sb.ord_parseOrdersFromParagraphs_([P('出荷希望日： 07:17 3 ページ 26/12/03'),
  P('新 26- 61483- 1  新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器  200  100  イワタニ四国 徳島県板野郡'), P('26- 61484- 0  新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器  50  0  東ガス 山梨県')]);
chk('★依頼No・枝番・品名・数量・引当数・出荷先・希望日', parsed.length === 2 && parsed[0].orderNo === '26-61483' && parsed[0].eda === '1' && parsed[0].qty === 200 && parsed[0].assigned === 100 && parsed[0].dest === 'イワタニ四国' && parsed[0].date === '26/12/03' && parsed[1].eda === '0', parsed);

const O = (no, eda, size, qty, asg, date, dest) => ({ orderNo: no, eda, name: '新軽量（' + size + 'ｋｇ）ＬＰガス容器', qty, assigned: asg, date, dest: dest || '商店' + no });
console.log('■ 出荷先の名前と住所');
const pl = sb.ordw_place_('ガスワン   柏崎充填所        新潟県柏崎市東長浜町      有     ﾊﾞｰｺｰﾄﾞ：自社製   26/09/09', 'ガスワン');
chk('★名前（空白入り）と住所を分ける', pl.name === 'ガスワン 柏崎充填所' && pl.addr === '新潟県柏崎市東長浜町', pl);
const pl2 = sb.ordw_place_('横山石油 岡山市南区海岸通 有 26/12/01', '横山石油');
chk('★県の無い住所（岡山市…）も', pl2.name === '横山石油' && pl2.addr === '岡山市南区海岸通', pl2);
chk('住所が無ければ今までの名前', sb.ordw_place_('', 'イワタニ').name === 'イワタニ' && sb.ordw_place_(undefined, 'X').addr === '');

console.log('■ 配車表の依頼No');
// 12/14週の実物の形：行き先の次の日に「←依頼No」、行き先の前の日に「依頼No→」
const hdr = (a, b) => a + '(月)出\n ' + b + '(火)着';
const V = [
  ['2026年', '2026年', '2026年', '2026年', '2026年', '2026年', '2026年', '2026年'],
  ['', '', '', '', '', '', '', ''],
  ['貸切便', '', '12/14(月)出\n 12/15(火)着', '12/15(火)出\n 12/16(水)着', '12/16(水)出\n 12/17(木)着', '12/17(木)出\n 12/18(金)着', '12/18(金)出\n 12/19(土)着', '12/18(金)出\n 12/21(月)着'],
  ['浅津運送\n 自社便', '10ｔ平\n 金田', '熊本市中央区萩原町', '←61028,\n 61093', '栃木県小山市', '←30828', '', ''],
  ['', '10ｔ平\n ①', '70472→', '静岡県浜松市', '61027→', '熊本市中央区萩原町', '30745→', '千葉県八街市'],
  ['', '4ｔ平ﾜｲﾄﾞ\n 井上', '富山県富山市', '←11163(1)', '兵庫県たつの市\n (7000L竪×1)', '', '', ''],
];
const blocks = sb.dgrid_findBlocks_(V);
const dn = sb.ordw_dispatchNos_(V, blocks, sb.dgrid_readTrucks_);
chk('★← は左の日（出した日）', JSON.stringify(dn['30828']) === JSON.stringify([{ 日: '2026-12-16', 車: '10ｔ平 金田' }]) && dn['61093'][0].日 === '2026-12-14', dn);
chk('★→ は右の日', dn['70472'][0].日 === '2026-12-15' && dn['61027'][0].日 === '2026-12-17' && dn['70472'][0].車 === '10ｔ平 ①', dn);
chk('★(1) は依頼Noにしない・住所のマスの数字（7000L）は拾わない', dn['11163'][0].日 === '2026-12-14' && !dn['7000'] && !Object.keys(dn).some((k) => k.length !== 5), Object.keys(dn));

const V2 = V.map((row) => row.slice());
// 次の週のブロックを右に足して、その最初の列（月曜）に「←」を置く → 前の週の最後の日（金曜・月着の列）
const nb = ['2026年', '2026年', '2026年', '2026年', '2026年', '2026年', '2026年', '2026年'];
V2[0] = V2[0].concat(nb); V2[1] = V2[1].concat(['', '', '', '', '', '', '', '']);
V2[2] = V2[2].concat(['貸切便', '', '12/21(月)出\n 12/22(火)着', '12/22(火)出\n 12/23(水)着', '', '', '', '']);
V2[3] = V2[3].concat(['', '10ｔ平\n 金田', '←30999', '', '', '', '', '']);
for (let r = 4; r < V2.length; r++) V2[r] = V2[r].concat(['', '', '', '', '', '', '', '']);
const dn2 = sb.ordw_dispatchNos_(V2, sb.dgrid_findBlocks_(V2), sb.dgrid_readTrucks_);
chk('★週の最初の列の「←」は前の週の最後の日', dn2['30999'] && dn2['30999'][0].日 === '2026-12-18', dn2['30999']);

console.log('■ 全部の注文');
const allCur = [Object.assign(O('26-30828', '0', '２０', 400, 0, '26/12/16'), { full: '㈱セントラルガス小山 栃木県小山市花垣町２ 有' }),
  Object.assign(O('26-70472', '0', '５０', 200, 200, '26/12/15'), { full: '花川エネルギーセンタ 静岡県浜松市中央区桜 有' }),
  Object.assign(O('26-30900', '0', '５０', 100, 40, '26/12/15'), { full: 'トーエル 土浦 茨城県土浦市上高津３ 有' })];
const ao = sb.ordw_all_(allCur, dn, [Object.assign(O('26-30828', '0', '２０', 400, 0, '26/12/16'), {})]);
chk('★前の計画表に無かった注文に「新しい」', ao.filter((o) => o.新しい).map((o) => o.依頼No).join() === '26-30900,26-70472', ao.map((o) => o.依頼No + ':' + !!o.新しい));
chk('前の計画表が無ければ「新しい」は付けない', sb.ordw_all_(allCur, dn, null).every((o) => !o.新しい));
chk('★希望日の順・配車（日・車）・名前と住所', ao.map((o) => o.依頼No).join() === '26-30900,26-70472,26-30828' && ao[1].配車[0].日 === '2026-12-15' && ao[2].配車[0].車 === '10ｔ平 金田' && !ao[0].配車 && ao[0].出荷先 === 'トーエル 土浦' && ao[0].住所 === '茨城県土浦市上高津３', ao);
chk('配車表が読めないときは配車を付けない', sb.ordw_all_(allCur, null).every((o) => !o.配車));

console.log('■ 同じ注文は品名の読み方が日でちがっても「新しい」にしない（12/12 26-61117）');
const a1 = [{ orderNo: '26-61117', eda: '0', name: '26-123-0G 新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器', qty: 100, assigned: 0, date: '26/12/16', dest: 'りゅうせき' }];
const a2 = [{ orderNo: '26-61117', eda: '0', name: '新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器', qty: 100, assigned: 0, date: '26/12/16', dest: 'りゅうせき' },
  { orderNo: '26-61117', eda: '0', name: '新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器', qty: 10, assigned: 0, date: '26/12/16', dest: 'りゅうせき' }];
const nn = sb.ordw_all_(a2, null, a1);
chk('★O.No.が品名にくっついた日があっても同じ注文・サイズちがいは別の注文', !nn[0].新しい !== !nn[1].新しい && nn.filter((o) => o.新しい).map((o) => o.サイズ).join() === '20kg', nn);

console.log('■ 希望日を過ぎた注文');
const late = [O('26-7', '0', '５０', 100, 40, '26/12/01'), O('26-8', '0', '２０', 50, 50, '26/12/02'), O('26-9', '0', '５０', 80, 80, '26/11/28'),
  O('26-10', '0', '５０', 60, 60, '26/12/03'), O('26-11', '0', '５０', 10, 0, '26/12/05'), O('26-12', '0', '５０', 500, 0, '26/12/04')];
const od = sb.ordw_overdue_(late, '2026-12-05', { '26-9': '2026-12-08', '26-10': '2026-12-03' }, { '26-9': { 保留: 20, 未受検: 0 } }, { '50kg': 300, '20kg': 0 });
chk('★今日の希望日は入れない・引当が足りない → 指図書待ち → 日がずれた → 出荷済のはず の順', od.map((o) => o.依頼No + ':' + o.種類).join() === '26-7:引当が足りない,26-12:引当が足りない,26-8:指図書待ち,26-9:指図書で日がずれた,26-10:出荷済のはず', od.map((o) => o.依頼No + ':' + o.種類));
chk('★未引当と基幹の在庫（足りる・足りない）', od[0].理由[0] === '未引当 60本（基幹の50kg引当可能 300本）' && od[1].理由[0] === '未引当 500本（基幹の50kg引当可能 300本・足りない）', od.map((o) => o.理由));
chk('★指図書の日と容器の保留', od[3].理由.join('・') === '指図書の出荷希望日 12/8・容器に保留 20本' && od[3].遅れ === 7, od[3]);

console.log('■ 希望日を過ぎて、まだ出ていない注文（12/29：出荷済みを数えない・受注と「今日」で同じ数）');
const LA = () => [
  { 依頼No: '26-7', 枝番: '0', サイズ: '50kg', 本数: 100, 引当数: 40, 希望日: '2026-12-01' },
  { 依頼No: '26-8', 枝番: '0', サイズ: '20kg', 本数: 50, 引当数: 50, 希望日: '2026-12-02', 出荷: { 済: true, 本数: 50, 日: '2026-12-02' } },
  { 依頼No: '26-9', 枝番: '0', サイズ: '50kg', 本数: 80, 引当数: 80, 希望日: '2026-11-28', 出荷: { 済: false, 本数: 30, 日: '2026-11-28' } },
  { 依頼No: '26-20', 枝番: '0', サイズ: '50kg', 本数: 60, 引当数: 60, 希望日: '2026-12-03', 指図書: true },
  { 依頼No: '26-21', 枝番: '0', サイズ: '50kg', 本数: 10, 引当数: 0, 希望日: '2026-12-05' }];
let la = LA(), lc = sb.ordw_late_(la, od, '2026-12-05', true);
chk('★出荷済みと今日の分は数えない・一部出荷は残りの本数', lc.過ぎた === 3 && lc.過ぎた本数 === 100 + 50 + 60 && lc.過ぎた不足 === 1 && !la[1].遅れ && !la[4].遅れ, { lc, la });
chk('★理由が付く（引当が足りない・日がずれた・計画表から消えて出荷の記録がない）', la[0].遅れ.種類 === '引当が足りない' && la[0].遅れ.日数 === 4 && /未引当 60本/.test(la[0].遅れ.理由) && /指図書の出荷希望日 12\/8/.test(la[2].遅れ.理由) && /出荷の記録がない/.test(la[3].遅れ.理由), la);
la = LA(); lc = sb.ordw_late_(la, od, '2026-12-05', false);
chk('★出荷の記録が読めていないときは、計画表から消えた注文を「過ぎた」に入れない', lc.過ぎた === 2 && !la[3].遅れ, lc);

console.log('■ 「読み直す」は出荷済みも読み直す（12/29）');
{
  const at = (min) => { const d = new Date(Date.now() - min * 60000 + 9 * 3600000); return d.toISOString().slice(0, 16).replace('T', ' '); };
  let hit = null;
  sb.nc_peek_ = () => hit;
  sb.Utilities = { formatDate: (d) => new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ') };
  const r = [null, { at: at(0) }, { at: at(10) }, { at: at(0), partial: true }].map((h) => { hit = h; return sb.shpd_isNew_(); });
  chk('★作ったばかりの控えだけ使い回す（無い・10分前・読み途中なら読み直す）', r.join() === 'false,true,false,false', r);
}

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify({ error: null, form: 17, today: '2026-12-05', at: '2026-12-12 08:12', file: '受注出荷計画表(26.12.4受注終了分).pdf', prevFile: '受注出荷計画表(26.12.3受注終了分).pdf',
    all: ao.map((o) => o.依頼No === '26-70472' ? Object.assign({}, o, { 出荷: { 済: true, 本数: 200, 日: '2026-12-08' } }) : o.依頼No === '26-30828' ? Object.assign({}, o, { 出荷: { 済: false, 本数: 150, 日: '2026-12-08' }, 引当案: { 番号: ['HXR06001〜06200', 'HXR06301〜06350', 'HXR07001〜07050'], 本数: 300, 不足: 100, 置場: ['風呂場跡'] } }) : o).concat([{ 依頼No: '26-30700', 枝番: '0', サイズ: '20kg', 出荷先: '過ぎた商店', 住所: '千葉県八街市', 本数: 70, 引当数: 0, 希望日: '2026-12-10', 遅れ: { 日数: 2, 種類: '引当が足りない', 理由: '未引当 70本' } }, { 依頼No: '26-11500', 枝番: '0', サイズ: '50kg', 出荷先: '一月商店', 住所: '富山県富山市', 本数: 120, 引当数: 120, 希望日: '2027-01-12', 配車: [{ 日: '2027-01-11', 車: '10ｔ平 ②' }] }, { 依頼No: '26-30792', 枝番: '0', サイズ: '50kg', 出荷先: 'ＨＥ関東 小山', 住所: '栃木県小山市', 本数: 100, 引当数: 100, 希望日: '2027-01-12', 指図書: true, 配車: [{ 日: '2027-01-11', 車: '10ｔ平 ③' }], 出荷: { 済: true, 本数: 100, 日: '2027-01-12' } }]), allNew: true, dispatchOk: true, shipDoneOk: true, shipDoneLast: '2026-12-08', sashizuFrom: '2026-11-28', 引当案: { 注文: 1, 本数: 400, 不足: 100, 当たり: { 件数: 2, 本数: 150, 一致本数: 130, 全部: 1, 一部: 1, 外れ: 0, 待ち: 3, list: [{ 依頼No: '26-61001', 枝番: '0', サイズ: '50kg', 配車日: '2026-12-10', 出荷日: '2026-12-11', 案: ['HEP90101〜90130'], 指図書: ['HEP90101〜90150'], 本数: 50, 一致: 30 }, { 依頼No: '26-61002', 枝番: '0', サイズ: '50kg', 配車日: '2026-12-09', 出荷日: '2026-12-10', 案: ['HEP90001〜90100'], 指図書: ['HEP90001〜90100'], 本数: 100, 一致: 100 }] } }, notes: ['集計業務の入力シートが読めませんでした'], counts: { 過ぎた: 1 } }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  // ★ 12/16 見本の日付（12/15〜）に合わせて画面の「今日」を 12/12 に固定する（日が進むと過ぎた日がたたまれてテストが落ちていた）
  await page.clock.setFixedTime(new Date('2026-12-12T09:00:00+09:00'));
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = []; window.__reply = reply;
    const H = { getHomeSummary: () => ({ error: null, at: '2026-12-12 09:00', ship: {}, alerts: [{ level: 'red', go: 'orders', key: 'late', text: '希望日を過ぎて、まだ出ていない注文 1件（70本）' }], notes: [] }), getOrderWatch: (f) => { window.__calls.push(f); return reply; } };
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
  chk('★注文の動きは無い・全部の注文が一番上', !/注文の動き/.test(await page.evaluate(() => document.body.innerText)) && !(await page.$('[data-order-watch]'))
    && await page.evaluate(() => { const a = document.querySelector('[data-all-orders]'), b = document.querySelector('[data-order-backlog]'); return !!(a && b && (a.compareDocumentPosition(b) & 4)); }));
  console.log('■ 全部の注文（大口の注文の代わり）');
  let rows;
  let t = await page.evaluate(() => (document.querySelector('[data-all-orders]') || {}).innerText || '');
  chk('★大口の注文は無い', !/大口の注文/.test(await page.evaluate(() => document.body.innerText)) && !(await page.$('[data-big-orders]')));
  const T = () => page.evaluate(() => document.querySelector('[data-all-orders]').innerText);
  const ROWS = () => page.evaluate(() => [...document.querySelectorAll('[data-ao-row]')].map((e) => e.dataset.aoRow).join());
  const press = async (sel) => { await page.$eval(sel, (e) => e.click()); await page.waitForTimeout(100); };
  chk('★切り替えは3つ：件数と本数（未出荷は残りの本数・出荷済みは出した本数）', /未出荷\s+4件\s+540本/.test(t) && /出荷済み\s+3件\s+450本/.test(t) && /新しい注文\s+1件\s+100本/.test(t) && !/花川エネルギーセンタ/.test(t), t);
  chk('★並びは 新しい注文・未出荷・出荷済み。開いたときは新しい注文（12/30）', await page.evaluate(() => [...document.querySelectorAll('[data-ao-view]')].map((e) => e.dataset.aoView + ':' + e.getAttribute('aria-pressed')).join()) === 'new:true,open:false,shipped:false');
  chk('月が1つだけなら、たたまずに出す', await ROWS() === '26-30900' && !(await page.$('[data-ao-month-btn]')), await ROWS());
  await press('[data-ao-view="open"]');
  chk('★読めない資料があれば画面に出す（12/29。前は出ていなかった）', /入力シートが読めませんでした/.test(await page.evaluate(() => (document.querySelector('[data-ao-notes]') || {}).innerText || '')));
  t = await page.evaluate(() => (document.querySelector('[data-ao-late]') || {}).innerText || '');
  chk('★希望日を過ぎた注文は上の枠に、理由つきで', /希望日を過ぎて、まだ出ていない\s+1件・70本/.test(t) && /過ぎた商店[\s\S]*希望日 12\/10[\s\S]*未引当 70本/.test(t), t);
  chk('★枠に出した注文は、下の日ごとに重ねない', !(await page.$('[data-ao-day="2026-12-10"]')) && (await ROWS()).split(',').filter((x) => x === '26-30700').length === 1);
  t = await T();
  chk('★日の見出しは足りないものだけ・一部出荷は残りの本数', /12\/15（火）\s+1件・100本\s+未配車 1・未引当 1/.test(t) && /12\/16（水）\s+1件・250本\s+未引当 1/.test(t), t);
  chk('★行：配車・引当・一部出荷・在庫の不足', /トーエル 土浦[\s\S]*未配車[\s\S]*引当 40\/100/.test(t) && /セントラルガス小山[\s\S]*一部出荷 150\/400[\s\S]*配車 12\/16 10ｔ平 金田[\s\S]*未引当[\s\S]*在庫が 100本 足りない/.test(t), t);
  chk('★ふだんは引当案の番号と説明を出さない', !/HXR06001/.test(t) && !/案の当たり/.test(t) && !(await page.$('[data-ao-legend]')), t);
  await press('[data-ao-day="2026-12-16"] [data-ao-row]');
  t = await page.evaluate(() => (document.querySelector('[data-ao-more="26-30828"]') || {}).innerText || '');
  chk('★注文を押すと、住所・希望日・配車・引当案（全部の番号・置場・不足）', /栃木県小山市花垣町/.test(t) && /12\/16（水）/.test(t) && /400本（出荷 150本・12\/8）/.test(t) && /HXR06001〜06200・HXR06301〜06350・HXR07001〜07050（風呂場跡） 不足 100本/.test(t), t);
  await press('[data-ao-day="2026-12-16"] [data-ao-row]');
  chk('もう一度押すとたたむ', !(await page.$('[data-ao-more]')));
  t = await T();
  chk('★月ごとの見出し。今日から先の3日を開く', /2026年12月\s+2件・350本 ▲/.test(t) && /2027年1月\s+1件・120本 ▲/.test(t) && /一月商店/.test(t) && /1\/12（火）\s+1件・120本\s+✓ 準備できた/.test(t), t);
  await press('[data-ao-month-btn="2026-12"]');
  t = await T();
  chk('★月を押すとたためる', !/トーエル/.test(t) && !(await page.$('[data-ao-day="2026-12-15"]')) && /一月商店/.test(t), t);
  await press('[data-ao-all]');
  t = await T();
  chk('★全部ひらく は月も日も開く', /一月商店/.test(t) && /トーエル/.test(t) && /全部たたむ/.test(t), t);
  await page.screenshot({ path: SP + '/all_orders.png' });
  await press('[data-ao-chip="disp"]');
  chk('★「未配車」だけにできる（過ぎた枠にもかかる）', await ROWS() === '26-30700,26-30900', await ROWS());
  await press('[data-ao-chip="20kg"]');
  chk('★サイズと組み合わせられる', await ROWS() === '26-30700', await ROWS());
  t = await T();
  chk('★サイズで絞ったら、切り替えの件数・本数もそのサイズに（12/29）', /未出荷\s+2件\s+320本/.test(t) && /出荷済み\s+1件\s+150本/.test(t), t);
  await press('[data-ao-chip="asg"]');
  chk('★「未引当」（一部も入る）', await ROWS() === '26-30700,26-30828', await ROWS());
  await press('[data-ao-chip="asg"]'); await press('[data-ao-chip="20kg"]');
  await press('[data-ao-view="new"]');
  t = await T();
  chk('★新しい注文（前の計画表に無かった注文）', await ROWS() === '26-30900' && /前の計画表（26\.12\.3受注終了分）に無かった注文/.test(t), t);
  await press('[data-ao-view="shipped"]');
  t = await T();
  chk('★出荷済み：出荷した日ごとに新しい順・出した本数・希望日がちがえば出す', await ROWS() === '26-30792,26-70472,26-30828' || await ROWS() === '26-30792,26-30828,26-70472', await ROWS());
  chk('★出荷済み：一部だけの注文は残りの本数・未配車や引当は出さない', /12\/8（火）\s+2件・350本/.test(t) && /一部だけ出荷・残り 250本/.test(t) && /希望日 12\/15/.test(t) && !/未配車|未引当|引当済み/.test(t) && !(await page.$('[data-ao-late]')), t);
  await press('[data-ao-view="open"]');
  await press('[data-ao-help]');
  t = await T();
  chk('★引当案のまとめと言葉の説明は一番下のたたみ', /引当案（若い番号から・まだ書いていない）：配車済み 1件・400本\s+不足 100本/.test(t) && /最後は 12\/8/.test(t) && /案の当たり：指図書が出た 2件で 容器番号 87% 一致（全部同じ 1件・一部 1件・違う 0件）・待ち 3件/.test(t), t);
  await press('[data-ao-hit] button');
  t = await page.evaluate(() => document.querySelector('[data-ao-hit]').innerText);
  chk('★押すと注文ごとの 案・指図書・一致本数', /26-61001[\s\S]*出荷 12\/11[\s\S]*30\/50本[\s\S]*案 HEP90101〜90130[\s\S]*指図書 HEP90101〜90150/.test(t) && /26-61002[\s\S]*100\/100本/.test(t), t);
  chk('★開いたら1回読む', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false]', await page.evaluate(() => window.__calls));
  await page.click('[data-ao-reload]'); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);

  console.log('■ 開いたときの形（12/30「開いたらこの形をデフォルトにして」）');
  const PRESSED = () => page.evaluate(() => (document.querySelector('[data-ao-view][aria-pressed="true"]') || { dataset: {} }).dataset.aoView);
  const reopen = async () => { await page.click('[data-tab="orders"]'); await page.waitForTimeout(150); };
  await page.evaluate(() => { const o = window.__reply.all.find((x) => x.依頼No === '26-30900'); window.__reply.all.push(Object.assign({}, o, { 依頼No: '26-30999', 希望日: '2027-02-03' })); });
  await page.click('[data-ao-reload]'); await page.waitForTimeout(200);
  await page.click('[data-tab="home"]'); await page.waitForTimeout(150); await reopen();
  t = await T();
  chk('★新しい注文が選ばれ、月は全部たたんである', await PRESSED() === 'new' && await ROWS() === '' && /2027年2月\s+1件・\d+本 ▼/.test(t) && /全部ひらく/.test(t), t);
  await page.screenshot({ path: SP + '/all_orders_first.png' });
  await press('[data-ao-month-btn="2027-02"]');
  chk('★月を押すと、中の注文まで見える', await ROWS() === '26-30999', await ROWS());
  await page.click('[data-tab="home"]'); await page.waitForTimeout(150);
  const late = await page.$('[data-home-go="orders"]');
  if (late) {
    await late.click(); await page.waitForTimeout(200);
    chk('★「今日」の過ぎた注文から来たら、赤い枠のある未出荷', await PRESSED() === 'open' && !!(await page.$('[data-ao-late]')), await PRESSED());
    await page.click('[data-tab="home"]'); await page.waitForTimeout(150); await reopen();
    chk('そのあとタブから開けば新しい注文に戻る', await PRESSED() === 'new', await PRESSED());
  } else chk('「今日」に過ぎた注文の行がある（見本）', false);
  await reopen(); await page.evaluate(() => { window.__reply.allNew = false; });
  await page.click('[data-ao-reload]'); await page.waitForTimeout(200);
  chk('前の計画表が無ければ未出荷で開く', await PRESSED() === 'open', await PRESSED());

  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
