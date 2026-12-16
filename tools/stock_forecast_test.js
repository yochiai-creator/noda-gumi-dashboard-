// 在庫の見通し（12/7 落合さん「出荷予定と生産予定を見て在庫推移と出荷可能本数がわかる様にしたい」
//   → 2回目「違う」：出荷は配車表、生産は容器班別日程計画の日別、日ごとの表）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, Infinity };
vm.createContext(sb);
['noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_prod_plan.js', 'noda_stock_recon.js', 'noda_stock_forecast.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 在庫照会CSV');
const H = ['倉庫', '拠点', 'O1', 'O2', '分類1', '分類', '刻印月', '開始', '終了', '出荷日', '実在庫数', '引当済数', '引当可能数', '仕様'];
const R = (kind, real, asg, free, spec) => ['本社', '', '', '', '', kind, '', 'HEP1', 'HEP100', '', String(real), String(asg), String(free), spec || '−−−'];
const st = sb.sfc_kikanStock_([H, R('５０Ｋ　ＬＰＧ容器（軽量型）', 1000, 300, 700), R('５０Ｋ　ＬＰＧ容器（軽量型）', 200, 0, 200, '底黒'), R('２０Ｋ　ＬＰＧ容器（三部軽量）', 500, 100, 400)]);
chk('★実在庫は仕様つきも全部', st['50kg'].実在庫 === 1200 && st['20kg'].実在庫 === 500, st);

chk('★始まりの在庫はアプリの置場（屋外・屋内＋入込場のそのほかの区画）', JSON.stringify(sb.sfc_yardStock_([{ a50: 1000, a20: 300 }, { a50: '200', a20: '' }, { a50: null }], { a50: 400, a20: 50 })) === '{"50kg":{"実在庫":1600},"20kg":{"実在庫":350}}');
console.log('■ 容器班別日程計画の日別（12月 Rev1 の本文）');
const PDF = '12月刻印← →1月刻印 1 2 3 ... 【50k加】 時間外 3.0 4.0 稼働時間 8.2 8.2 10.1 16,000 50kg=6台 ＋0 1300 1300 1600 1700 0 0 0 1700 1700 0 1700 0 0 1700 0 1700 0 1700 0 0 1700 0 0 0 0 0 0 1200 600 0 0 19,600 ' +
  '【50k品】 時間外 稼働時間 7.5 7.5 7.5 9.8 0.0 16,000 50kg ＋0 1300 1300 1300 1700 0 0 0 1700 1700 0 1700 0 0 1700 0 1700 0 1700 0 0 1700 300 0 0 0 0 0 1200 600 0 0 19,600 30k把 残50kg 600 600 600 900 ' +
  '【20k加】 時間外 2.0 9,200 20kg ＋0 0 0 0 0 1300 0 1300 0 0 1300 0 1300 0 0 1300 0 1300 0 1000 0 0 0 600 0 1200 0 0 0 0 0 0 10,600 その他 ' +
  '【20k品】 時間外 稼働時間 0.0 9,200 20kg ＋0 0 0 0 0 1300 0 1300 0 0 1300 0 1300 0 0 1300 0 1300 0 1000 0 0 0 600 0 1200 0 0 0 0 0 0 10,600 8k 3P 残20kg 600 600';
const pd = sb.sfc_planDays_(PDF, 31);
chk('★50kg は「品」の行（12/3 は 1300・12/22 は 300。加工の行は 1600・0）', pd['50kg'] && pd['50kg'].工程 === '品' && pd['50kg'].日別[2] === 1300 && pd['50kg'].日別[21] === 300 && pd['50kg'].月計 === 19600 && pd['50kg'].日別.length === 31, pd['50kg']);
chk('★20kg も「品」の行（12/5(土) 1300・12/19 1000）', pd['20kg'] && pd['20kg'].日別[4] === 1300 && pd['20kg'].日別[18] === 1000 && pd['20kg'].月計 === 10600, pd['20kg']);
chk('「品」の行が無ければ加工の行', sb.sfc_planDays_(PDF.replace('【50k品】', '').replace('16,000 50kg ＋0 1300 1300 1300', 'x'), 31)['50kg'].工程 === '加工');
chk('日別の合計が月計と合わなければ読まない', sb.sfc_planDays_('【50k品】 50kg ＋0 100 100 100 999,999', 31)['50kg'] === null && sb.sfc_planDays_('', 31)['20kg'] === null);

{
  // ★ 12/7 アプリがPDFから起こした本文（1つずつ改行・月計が「16,000」「19,600」と2つ続く）
  const days50 = '1300 1300 1300 1700 0 0 0 1700 1700 0 1700 0 0 1700 0 1700 0 1700 0 0 1700 300 0 0 0 0 0 1200 600 0 0'.split(' ');
  const add50 = '1300 1300 1600 1700 0 0 0 1700 1700 0 1700 0 0 1700 0 1700 0 1700 0 0 1700 0 0 0 0 0 0 1200 600 0 0'.split(' ');
  const days20 = '0 0 0 0 1300 0 1300 0 0 1300 0 1300 0 0 1300 0 1300 0 1000 0 0 0 600 0 1200 0 0 0 0 0 0'.split(' ');
  const GAS = '【50k加】 \n時間外 \n3.0 \n稼働時間 \n8.2 \n50kg=6台 \n＋0 \n' + add50.join(' \n') + ' \n16,000\n19,600\n【50k品】 \n時間外\n\n稼働時間 \n7.5 \n0.0\n\n50kg \n＋0 \n' + days50.join(' \n') +
    ' \n16,000\n19,600\nＬＰＧ・他 \n残50kg \n600 \n600\n【20k加】 \n時間外 \n2.0 \n稼働時間 \n0.0\n\n\n＋0 \n' + days20.join(' \n') + ' \n9,200\n10,600\n20kg \nその他\n【20k品】 \n時間外\n稼働時間 \n0.0\n\n20kg \n＋0 \n' + days20.join(' \n') + ' \n9,200\n10,600\n他 \n底黒';
  const g = sb.sfc_planDays_(GAS, 31);
  chk('★アプリの本文でも日別が読める（月計が2つ続くときは日別と合うほう＝19,600・10,600）', g['50kg'] && g['50kg'].月計 === 19600 && g['50kg'].工程 === '品' && g['50kg'].日別[21] === 300 && g['20kg'] && g['20kg'].月計 === 10600 && g['20kg'].日別[4] === 1300, [g['50kg'], g['20kg']]);
  chk('★月計（生産計画のカード）も変えたあとの計画（19,600）', sb.pplan_parseMonthly_(GAS, 31).行.find((r) => r.サイズ === '50kg').月計 === 19600, sb.pplan_parseMonthly_(GAS, 31).行);
}

console.log('■ 配車表の出荷');
const vals = []; vals[sb.DISPATCH_CONFIG.ROW_GOUKEI] = []; const G = vals[sb.DISPATCH_CONFIG.ROW_GOUKEI];
G[3] = 200; G[4] = 300; G[6] = '50'; G[7] = ''; G[9] = 999; G[10] = 999;
const blocks = [{ days: [{ date: '2026-12-04', q20col: 9, q50col: 10 }, { date: '2026-12-07', q20col: 3, q50col: 4 }, { date: '2026-12-08', q20col: 6, q50col: 7 }, { date: '2026-12-09', q20col: null }] }];
const ship = sb.sfc_dispatch_(vals, blocks, '2026-12-07', '2027-01-05');
chk('★合計の行の20k・50kの列（今日より前は入れない）', JSON.stringify(ship) === '{"2026-12-07":{"20kg":200,"50kg":300},"2026-12-08":{"20kg":50,"50kg":0}}', ship);

console.log('■ 日ごとの表');
const T = sb.sfc_table_('2026-12-07', '2026-12-10', { '50kg': { 実在庫: 1000 }, '20kg': { 実在庫: 500 } },
  { '2026-12-07': { '50kg': 300, '20kg': 0 }, '2026-12-08': { '50kg': 2500, '20kg': 0 }, '2026-12-10': { '50kg': 100, '20kg': 0 } },
  { '2026-12': pd });
const t50 = T.find((x) => x.size === '50kg'), r = t50.rows;
chk('★在庫は未受検を引く＝受検が済んだ容器だけ（12/8 落合さん「在庫は未受検引いて」。生産では増えず、翌々日／受検の日に増える）', r.map((x) => x.在庫).join() === '700,-1800,-1800,-200', r.map((x) => x.在庫));
// ★ 出せる在庫は作った日の翌々日に増える（12/8 の 1700 は 12/10 から）。出荷可能はその日の出せる在庫（12/8 から）
chk('★出せる在庫（翌々日から）', r.map((x) => x.出せる在庫).join() === '700,-1800,-1800,-200', r.map((x) => x.出せる在庫));
chk('★出荷可能＝その日の出せる在庫（先の出荷は引かない）', r.map((x) => x.出荷可能).join() === r.map((x) => x.出せる在庫).join() && t50.今日の出荷可能 === r[0].出せる在庫, r.map((x) => x.出荷可能));
{
  // 12/6 から：昨日（12/5(土)）つくった 20kg 1300本は受検待ち。在庫にも出せる在庫にも明日（12/7）から入る
  const T2 = sb.sfc_table_('2026-12-06', '2026-12-09', { '50kg': { 実在庫: 0 }, '20kg': { 実在庫: 2000 } }, {}, { '2026-12': pd }).find((x) => x.size === '20kg');
  chk('★昨日つくった分は受検待ち（明日から出せる）', T2.受検待ち === 1300 && T2.rows.map((x) => x.出せる在庫).join() === '700,2000,2000,3300' && T2.rows.map((x) => x.在庫).join() === '700,2000,2000,3300', [T2.受検待ち, T2.rows.map((x) => x.出せる在庫), T2.rows.map((x) => x.在庫)]);
  chk('今日出せる本数は受検待ちを除く', T2.今日の出荷可能 === 700);
}
chk('★足りなくなる日・いちばん少ない日・配車表に無い日の出荷は null', t50.足りなくなる日 === '2026-12-08' && t50.最少の日 === '2026-12-08' && r[2].出荷 === null && r[1].出荷 === 2500, t50);
chk('日程計画が無い月は「計画なし」（null）', sb.sfc_table_('2026-12-31', '2027-01-01', { '50kg': { 実在庫: 10 } }, {}, { '2026-12': pd, '2027-01': null })[0].rows[1].生産 === null);

console.log('■ 予算達成の理論値（配車表が空いた平日に日割り）');
{
  // 12/8 から。50kg：12/14・12/21・12/23・12/24 に配車。20kg：12/15 だけ
  const ship = { '2026-12-08': { '50kg': 300, '20kg': 200 }, '2026-12-09': { '50kg': 0, '20kg': 0 }, '2026-12-14': { '50kg': 1000, '20kg': 0 }, '2026-12-15': { '50kg': 0, '20kg': 50 },
    '2026-12-21': { '50kg': 1363, '20kg': 0 }, '2026-12-23': { '50kg': 100, '20kg': 0 }, '2026-12-24': { '50kg': 124, '20kg': 0 }, '2027-01-05': { '50kg': 100, '20kg': 0 } };
  const done = { '2026-12': { '50kg': 4000, '20kg': 3000 } };
  const c = sb.sfc_budgetCalc_(ship, '2026-12-08', '2027-01-06', sb.SFC_CONFIG.BUDGET, done);
  // 50kg の空いた平日（12/9〜12/28。12/14・21・23・24 は配車あり。12/29〜31 は休み）
  const e50 = ['09', '10', '11', '15', '16', '17', '18', '22', '25', '28'].map((d) => '2026-12-' + d);
  chk('★空いた日＝そのサイズの配車が0か無い平日（明日から。サイズごと）', JSON.stringify(c['2026-12']['50kg'].日) === JSON.stringify(e50) && c['2026-12']['20kg'].日.length === 13 && c['2026-12']['20kg'].日.indexOf('2026-12-15') < 0, [c['2026-12']['50kg'].日, c['2026-12']['20kg'].日]);
  chk('★残り＝予算−出荷済−配車表 を空いた日で割る', c['2026-12']['50kg'].配車表 === 300 + 1000 + 1363 + 100 + 124 && c['2026-12']['50kg'].残り === 19031 - 4000 - 2887 && c['2026-12']['50kg'].一日 === Math.round(12144 / 10) &&
    c['2026-12']['20kg'].残り === 15457 - 3000 - 250 && c['2026-12']['20kg'].一日 === Math.round(12207 / 13), [c['2026-12']['50kg'], c['2026-12']['20kg'].一日]);
  chk('★1月：1/5 の配車を引いて、残りの空いた平日（17日）で割る', c['2027-01']['50kg'].日数 === 17 && c['2027-01']['50kg'].一日 === Math.round((13923 - 100) / 17) && c['2027-01']['20kg'].日数 === 18, c['2027-01']);
  chk('予算を超えていれば残り0', sb.sfc_budgetCalc_(ship, '2026-12-08', '2026-12-31', sb.SFC_CONFIG.BUDGET, { '2026-12': { '50kg': 30000 } })['2026-12']['50kg'].一日 === 0);
  const f = sb.sfc_fillBudget_(ship, '2026-12-08', '2027-01-06', sb.SFC_CONFIG.BUDGET, done);
  const d50 = Math.round(12144 / 10), d20 = Math.round(12207 / 13);
  const b = (d) => f[d] ? f[d]['50kg'] + (f[d].予算 && f[d].予算['50kg'] ? '予' : '') + '/' + f[d]['20kg'] + (f[d].予算 && f[d].予算['20kg'] ? '予' : '') : '-';
  chk('★配車のある日・今日はそのまま（サイズごと）', b('2026-12-08') === '300/200' && b('2026-12-14') === '1000/' + d20 + '予' && b('2026-12-15') === d50 + '予/50' && b('2026-12-21') === '1363/' + d20 + '予', [b('2026-12-08'), b('2026-12-14'), b('2026-12-15')]);
  chk('★28日に全部入らない（空いた日に日割り）', b('2026-12-28') === d50 + '予/' + d20 + '予' && b('2026-12-22') === d50 + '予/' + d20 + '予' && b('2026-12-09') === d50 + '予/' + d20 + '予', [b('2026-12-28'), b('2026-12-22')]);
  chk('土日・年末年始は入れない', b('2026-12-26') === '-' && b('2026-12-29') === '-' && b('2027-01-01') === '-' && b('2027-01-04') === '-', [b('2026-12-26'), b('2026-12-29')]);
  chk('1月は1月の理論値（until まで）', b('2027-01-05') === '100/523予' && b('2027-01-06') === Math.round(13823 / 17) + '予/523予' && b('2027-01-07') === '-', [b('2027-01-05'), b('2027-01-06')]);
  chk('元の ship は書き換えない・予算の無い月は入れない', ship['2026-12-15']['50kg'] === 0 && !ship['2026-12-22'] && !sb.sfc_fillBudget_({}, '2027-04-05', '2027-04-09', sb.SFC_CONFIG.BUDGET)['2027-04-06']);
  const T6 = sb.sfc_table_('2026-12-14', '2026-12-15', { '50kg': { 実在庫: 10000 }, '20kg': { 実在庫: 0 } }, f, {}, {}, { '50kg': 0 }, {}).find((x) => x.size === '50kg');
  chk('★表：理論値の出荷も在庫から引く（そのサイズだけ 予算: true）', T6.rows.map((x) => x.在庫).join() === [9000, 9000 - d50].join() && T6.rows[0].予算 === false && T6.rows[1].予算 === true && T6.予算の出荷計 === d50, T6.rows);
  const sh = sb.sfc_shipped_({ '2026-12-01': [{ size: '50kg', qty: 100 }, { size: '20kg', qty: 30 }, { size: '10kg', qty: 5 }], '2026-12-07': [{ size: '50kg', qty: 50 }], '2026-12-08': [{ size: '50kg', qty: 999 }], '2026-11-30': [{ size: '50kg', qty: 7 }] }, '2026-12-08');
  chk('出荷済：指図書の今日より前（月ごと）', JSON.stringify(sh) === '{"2026-12":{"50kg":150,"20kg":30},"2026-11":{"50kg":7}}', sh);
}

console.log('■ 引当済');
{
  const R = (no, pre, a, b, date, size) => ({ no, prefix: pre, a, b, date, size: size || '50kg' });
  const al = sb.sfc_alloc_([R('1', 'HEP', 1, 100, '2026-12-09'), R('2', 'HEP', 51, 150, '2026-12-12'), R('3', 'HEP', 500, 509, '2026-12-07'), R('4', 'HXR', 1, 20, '2026-12-10', '20kg'), R('5', 'HBB', 1, 5, '2026-12-10', '30kg')], '2026-12-07');
  chk('★今日より後の指図書だけ・同じ番号は早い日に1回', JSON.stringify(al) === '{"2026-12-09":{"50kg":100},"2026-12-12":{"50kg":50},"2026-12-10":{"20kg":20}}', al);
  const bad = sb.sfc_alloc_([{ no: '26-61012', prefix: 'HXR', a: 391, b: 9400, qty: 10, date: '2026-12-09', size: '20kg' }, { no: '26-61012', prefix: 'HXR', a: 14681, b: 14700, qty: 20, date: '2026-12-09', size: '20kg' }], '2026-12-08');
  chk('★番号の範囲が本数より大きい指図書は本数で数える（26-61012 HXR 391〜9400 は10本）', JSON.stringify(bad) === '{"2026-12-09":{"20kg":30}}', bad);
  // 12/9 落合さん「グラフが意味わからん」：26-61173 は数量が読めず HEP 76757〜84618（7,862本・両方異常）
  const sk = [];
  const bad2 = sb.sfc_alloc_([{ no: '26-61173', prefix: 'HEP', a: 76757, b: 84618, qty: 0, check: '両方異常', date: '2026-12-10', size: '50kg' },
    { no: '26-1', prefix: 'HEP', a: 1, b: 900, qty: 0, check: '', date: '2026-12-10', size: '50kg' },
    { no: '26-2', prefix: 'HEP', a: 1001, b: 1200, qty: 0, check: '', date: '2026-12-10', size: '50kg' }], '2026-12-09', sk);
  chk('★本数が読めず範囲が大きすぎる・両方異常の指図書は引当に入れない（数量なしでも200本の範囲は使う）', JSON.stringify(bad2) === '{"2026-12-10":{"50kg":200}}' && sk.map((x) => x.no + ':' + x.n).join() === '26-61173:7862,26-1:900', [bad2, sk]);
  const T5 = sb.sfc_table_('2026-12-07', '2026-12-12', { '50kg': { 実在庫: 1000 }, '20kg': { 実在庫: 0 } }, {}, {}, {}, { '50kg': 0 }, al).find((x) => x.size === '50kg');
  chk('★出荷可能＝出せる在庫 − その日より後に出荷する引当済（その日のぶんは引かない）', T5.rows.map((x) => x.引当済).join() === '150,150,50,50,50,0' && T5.rows.map((x) => x.出荷可能).join() === '850,850,950,950,950,1000' && T5.引当済 === 150, T5.rows.map((x) => [x.引当済, x.出荷可能]));
}

console.log('■ 受注出荷計画表の引当数（指図書がまだの分）（12/16 落合さん「出荷可能が多く見える」）');
{
  const all = [
    { 依頼No: '26-30900', 枝番: '0', サイズ: '20kg', 本数: 200, 引当数: 200, 希望日: '2026-12-22' },          // 指図書まだ → 12/22 に引く
    { 依頼No: '26-30901', 枝番: '0', サイズ: '50kg', 本数: 100, 引当数: 60, 希望日: '2026-12-10' },           // 希望日が過ぎた → 明日の分（今日から引く）
    { 依頼No: '26-30811', 枝番: '0', サイズ: '20kg', 本数: 200, 引当数: 200, 希望日: '2026-12-16' },          // 指図書がある → 数えない
    { 依頼No: '26-30902', 枝番: '0', サイズ: '20kg', 本数: 100, 引当数: 100, 希望日: '2026-12-18', 出荷: { 済: false, 本数: 40 } },   // 一部出荷 → 残り60
    { 依頼No: '26-30903', 枝番: '0', サイズ: '50kg', 本数: 50, 引当数: 50, 希望日: '2026-12-18', 出荷: { 済: true, 本数: 50 } },      // 出荷済み
    { 依頼No: '26-30904', 枝番: '0', サイズ: '50kg', 本数: 50, 引当数: 0, 希望日: '2026-12-18' },            // 引当なし
    { 依頼No: '26-30905', 枝番: '0', サイズ: '30kg', 本数: 50, 引当数: 50, 希望日: '2026-12-18' },           // 表に無いサイズ
    { 依頼No: '26-61154', 枝番: '0', サイズ: '50kg', 本数: 200, 引当数: 200, 希望日: '2026-12-23', 指図書: true },   // 計画表から消えた指図書の行
  ];
  const pa = sb.sfc_planAlloc_(all, [{ no: '26-30811', eda: '0', prefix: 'HXR', a: 19101, b: 19300 }], '2026-12-16');
  chk('★指図書がまだの計画表の引当数を希望日に（過ぎたものは明日・一部出荷は残り）', JSON.stringify(pa.byDate) === '{"2026-12-22":{"20kg":200},"2026-12-17":{"50kg":60},"2026-12-18":{"20kg":60}}', pa.byDate);
  chk('合計（サイズごと）', pa.totals['20kg'] === 260 && pa.totals['50kg'] === 60, pa.totals);
  const T = sb.sfc_table_('2026-12-16', '2026-12-18', { '50kg': { 実在庫: 1000 }, '20kg': { 実在庫: 500 } }, {}, {}, {}, { '50kg': 0, '20kg': 0 }, pa.byDate);
  chk('★今日の出荷可能から引く（50kg 1000−60・20kg 500−260）', T.find((x) => x.size === '50kg').今日の出荷可能 === 940 && T.find((x) => x.size === '20kg').今日の出荷可能 === 240, T.map((x) => [x.size, x.今日の出荷可能]));
}

console.log('■ 受検予定表（12月 Rev1 と同じ並び）');
{
  const W = 27, row = (cells) => { const r = new Array(W).fill(''); Object.keys(cells).forEach((k) => { r[k] = cells[k]; }); return r; };
  const days = [1, 2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 28];
  const hd = { 1: '器          種', 2: 'O.No.', 26: ' 合  計' }; days.forEach((d, i) => { hd[3 + i] = d + '日'; });
  const line = (name, no, arr, total) => { const c = { 1: name, 2: no, 26: total }; arr.forEach((v, i) => { if (v != null) c[3 + i] = v; }); return row(c); };
  const v50 = ['1,900', '900', '1,300', '1,300', '1,300', '1,700', '0', '1,700', '1,700', '0', '1,700', '1,700', '0', '1,700', '0', '1,700', '1,700', '300', '0', '0'];
  const v20 = ['0', '0', '0', '0', '0', '1,300', '1,300', '0', '0', '1,300', '1,300', '0', '1,300', '0', '1,300', '1,000', '0', '0', '600', '0'];
  const vals = [row({ 1: '品質保証部　松田　様', 23: 'Rev.1' }), row({ 9: "'26年12月  受検予定表" }), row({}), row(hd), row({}),
    line('　5kgLPG', '26-110', [], '0'), row({ 9: '200', 26: '200' }),
    line('　20kgLPG・直付', '26-165', v20, '9,400'), row({ 13: '200', 26: '200' }),
    line('　20kgLPG・3部式', '26-166', [], '0'), row({ 11: '100', 20: '0' }),
    line('　30kgLPG・把手', '26-163', [], '300'), row({ 8: '1,300', 26: '17,000' }),
    line('　50kgLPG　軽量', '26-168', v50, '20,600'), row({}), line('　50kgLPG・S付　軽量', '26-169', [], '0'),
    line('　100L液化アンモニア', '', [], '0'), line('合　計', '', [], '30,400')];
  const jp = sb.sfc_inspParse_(vals);
  chk('★器種の名前がある行だけ（50kg 軽量・S付、20kg 直付・3部式）。名前の無い行は使わない', jp && jp['50kg'][1] === 1900 && jp['50kg'][24] === 300 && jp['50kg'][9] === undefined && jp['20kg'][8] === 1300 && jp['20kg'][22] === 1000 && jp['20kg'][15] === 1300, jp);
  const sumv = (o) => Object.keys(o).reduce((a, k) => a + o[k], 0);
  chk('★合計が合う（50kg 20,600・20kg 9,400）', sumv(jp['50kg']) === 20600 && sumv(jp['20kg']) === 9400 && jp.行.every((r) => r.合う), jp.行);
  const bad = vals.map((r) => r.slice()); bad[13][26] = '20,000';
  chk('合計が合わない行は使わない', sumv(sb.sfc_inspParse_(bad)['50kg']) === 0 && sb.sfc_inspParse_(bad).行.find((r) => r.サイズ === '50kg' && !r.合う));
  chk('見出しが無ければ null', sb.sfc_inspParse_([['a', 'b']]) === null);
  // 受検の日に出せる在庫が増える。今日の出せる在庫は 実在庫 − 未受検
  const T3 = sb.sfc_table_('2026-12-07', '2026-12-10', { '50kg': { 実在庫: 5000 }, '20kg': { 実在庫: 1000 } }, { '2026-12-08': { '50kg': 2000, '20kg': 0 } },
    { '2026-12': pd }, { '2026-12': jp }, { '50kg': 3000, '20kg': 0 }).find((x) => x.size === '50kg');
  chk('★受検予定表があれば受検の日に増える（12/7 1300・12/8 1700・12/9 0・12/10 1700）', T3.受検予定表 && T3.受検待ち === 3000 &&
    T3.rows.map((x) => x.出せる在庫).join() === '3300,3000,3000,4700' && T3.rows.map((x) => x.受検).join() === '1300,1700,0,1700', T3.rows.map((x) => [x.出せる在庫, x.受検]));
  chk('★在庫の列も未受検を引く（受検の日に増える）', T3.rows.map((x) => x.在庫).join() === '3300,3000,3000,4700', T3.rows.map((x) => x.在庫));
  const T4 = sb.sfc_table_('2026-12-30', '2027-01-02', { '50kg': { 実在庫: 100 }, '20kg': { 実在庫: 0 } }, {}, { '2026-12': pd }, { '2026-12': jp, '2027-01': null }, { '50kg': 50 }).find((x) => x.size === '50kg');
  chk('受検予定表が無い月の日は受検「なし」', T4.rows[2].受検 === null && T4.rows[0].受検 === 0, T4.rows);
}

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const big = sb.sfc_table_('2026-12-07', '2026-12-22', { '50kg': { 実在庫: 5000 }, '20kg': { 実在庫: 2000 } },
    sb.sfc_fillBudget_({ '2026-12-07': { '50kg': 300, '20kg': 100 }, '2026-12-08': { '50kg': 900, '20kg': 0 }, '2026-12-15': { '50kg': 2500, '20kg': 400 } }, '2026-12-07', '2026-12-22', sb.SFC_CONFIG.BUDGET), { '2026-12': pd });
  const reply = JSON.parse(JSON.stringify({ error: null, today: '2026-12-07', until: '2026-12-22', at: '', 予算の元: '下期予算（8/12）', 配車表まで: '2026-12-15', 予算の計算: sb.sfc_budgetCalc_({ '2026-12-07': { '50kg': 300, '20kg': 100 }, '2026-12-08': { '50kg': 900, '20kg': 0 }, '2026-12-15': { '50kg': 2500, '20kg': 400 } }, '2026-12-07', '2026-12-22', sb.SFC_CONFIG.BUDGET, {}), csv: '容器在庫照会(26.12.7E)分.csv', csvDay: '2026-12-07',
    plans: [{ 月: '2026-12', ファイル: '２６年１２月容器班別日程計画 Rev1.pdf', 読めた: ['50kg', '20kg'], 月計: { '50kg': 19600, '20kg': 10600 } }], sizes: big, notes: [] }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getStockForecast: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/fc_page.html', html);
  await page.goto('file://' + SP + '/fc_page.html#stock');
  await page.waitForTimeout(1500);
  console.log('■ 画面');
  // 12/9 落合さん「構内→野外→在庫の順にして」。最初は構内・基幹、見通しは押すまで読まない
  chk('★在庫の切り替えは 構内・基幹 → 野外置場 → 在庫の見通し（最初は構内・基幹）',
    JSON.stringify(await page.locator('[data-subtabs="stock"] [data-sub]').evaluateAll((es) => es.map((e) => e.getAttribute('data-sub')))) === '["kikan","yard","forecast"]'
    && await page.locator('[data-sub="kikan"][aria-pressed="true"]').count() === 1 && (await page.evaluate(() => window.__calls.length)) === 0);
  await page.$eval('[data-sub="forecast"]', (e) => e.click()); await page.waitForTimeout(300);
  chk('★「在庫の見通し」を押すと開いて読む', await page.locator('[data-stock-forecast]').count() === 1 && (await page.evaluate(() => window.__calls.length)) > 0);
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('[data-stock-forecast]').innerText);
  const b50 = big.find((x) => x.size === '50kg');
  chk('★今日出せる本数・いちばん少ない日・最後の日の在庫', new RegExp('今日 出せる本数\\s+' + Math.max(0, b50.今日の出荷可能).toLocaleString() + '本').test(t) && /いちばん少ない日/.test(t) && new RegExp('12/22\\(火\\)の在庫\\s+' + b50.終わりの在庫.toLocaleString() + '本').test(t), t.slice(0, 400));
  const tb = await page.evaluate(() => document.querySelector('[data-forecast-table]').innerText);
  chk('★配車表が書けていない週は予算達成の理論値（「予」と計算の内訳）', /12\/21\(月\)\s+\+1,700\s+−1,179予\s/.test(t) && /12\/7\(月\)\s+—\s+−300\s/.test(t) && /紫の「予」の出荷は予定です。配車表が空いた平日に、予算達成の理論値を日割りで入れています（下期予算（8\/12）。配車表は 12\/15\(火\) まで）/.test(t) &&
    /12月：予算 19,031 − 出荷済 0 − 配車表 3,700 ＝ 残り 15,331 → 空いた13日で 1日 1,179本/.test(t), t.slice(0, 900));
  const bc = await page.evaluate(() => [...document.querySelectorAll('[data-forecast-row] [data-forecast-budget]')].map((e) => getComputedStyle(e).color));
  const nc = await page.evaluate(() => getComputedStyle(document.querySelector('[data-forecast-row="2026-12-07"] span:nth-child(3)')).color);
  chk('★予定（理論値）は字の色を変える（紫）・配車表の出荷はそのまま', bc.length > 0 && bc.every((c) => c === 'rgb(124, 58, 237)') && nc !== 'rgb(124, 58, 237)', [bc, nc]);
  chk('★月の生産（日程計画）も出す（50キロ生産2万）', /12月の生産 19,600本（日程計画・50kg）/.test(t) && /今日から 生産/.test(t), t.slice(0, 500));
  chk('★日ごとの表がはじめから出る（生産＋・出荷−・在庫・出荷可能）', /12\/7\(月\)\s+—\s+−300\s+4,700/.test(tb) && /12\/8\(火\)\s+\+1,700\s+−900\s+3,800/.test(tb) && /12\/12\(土\)\s+—\s+—/.test(tb), tb.slice(0, 300));
  chk('グラフははじめはたたむ', await page.locator('[data-forecast-chart]').count() === 0);
  await page.$eval('[data-forecast-chart-toggle]', (e) => e.click()); await page.waitForTimeout(100);
  chk('グラフで見る（線2本）', await page.locator('[data-forecast-chart] polyline').count() === 2);
  chk('出し方の説明（配車表）', /この表の出し方/.test(t));
  await page.$eval('[data-forecast-size="20kg"]', (e) => e.click()); await page.waitForTimeout(100);
  chk('サイズを切り替える', await page.locator('[data-forecast-body="20kg"]').count() === 1);
  await page.$eval('[data-forecast-reload]', (e) => e.click()); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  await page.$eval('[data-forecast-size="50kg"]', (e) => e.click()); await page.waitForTimeout(100);
  await page.evaluate(() => document.querySelector('[data-stock-forecast]').scrollIntoView());
  await page.screenshot({ path: SP + '/stock_forecast.png' });
  // 12/9 落合さん「毎回読み込みなんとかならん？」：切り替えを行き来しても読み直さず、前の結果をすぐ出す
  const nCalls = (await page.evaluate(() => window.__calls)).length;
  await page.$eval('[data-sub="yard"]', (e) => e.click()); await page.waitForTimeout(200);
  await page.$eval('[data-sub="forecast"]', (e) => e.click()); await page.waitForTimeout(50);
  chk('★見通し → 野外置場 → 見通し と戻っても読み直さない・表はすぐ出る', (await page.evaluate(() => window.__calls)).length === nCalls && await page.locator('[data-forecast-table]').count() === 1);
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
