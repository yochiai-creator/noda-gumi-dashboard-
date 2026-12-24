// コンテナ予定表（委託品出荷計画配布分）を読む（12/15 落合さん「コンテナ予定表を出荷の所で見れるよぉにして」）のテスト
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 800) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_container_plan.js', 'utf8'), sb);

// 実物（26年度委託品出荷計画配布分(12月分).xlsx）と同じ形。列 0..15：1 月・3 火・5 水・7 木・9 金（ラベルと本数の2列）、11 土・12 日、13〜 出荷明細
const R = (cells) => { const r = new Array(16).fill(''); Object.keys(cells).forEach((c) => { r[c] = cells[c]; }); return r; };
const V = [
  R({ 0: '26年12月分', 4: '２６年１２月　コンテナ・トラック　予定表' }),
  R({ 11: '26.12.10' }), R({ 11: '神鋼機器 田中' }),
  R({ 1: '月', 3: '火', 5: '水', 7: '木', 9: '金', 11: '土', 12: '日' }),
  R({ 1: '11/30', 3: '12/1', 5: '12/2', 7: '12/3', 9: '12/4', 11: '12/5', 12: '12/6', 13: '出荷明細' }),
  R({ 13: '北海道', 14: '20k', 15: '50k' }), R({ 13: '11月刻印', 14: '0', 15: '0' }), R({ 13: '12月刻印', 14: '120', 15: '240' }),
  R({ 1: '12/7', 3: '12/8', 5: '12/9', 7: '12/10', 9: '12/11', 11: '12/12', 12: '12/13', 13: '12月刻印', 14: '1,080', 15: '640' }),
  R({ 3: '東北コンテナ２', 13: '' }),
  R({ 3: '12月刻印', 4: '50k 160' }),
  R({ 13: '　＋北海道　20k3P　60本' }),
  R({ 1: '12/14', 3: '12/15', 5: '12/16', 7: '12/17', 9: '12/18', 11: '12/19', 12: '12/20' }),
  R({ 3: '東北コンテナ２', 5: '東北コンテナ２', 7: '東北コンテナ２' }),
  R({ 3: '12月刻印', 4: '50k 160', 5: '12月刻印', 6: '50k 160', 7: '12月刻印', 8: '20k360' }),
  R({ 9: '北海道コンテナ２' }),
  R({ 1: '北海道コンテナ２', 9: '12月刻印', 10: '20k 　120' }),
  R({ 1: '12月刻印', 2: '50k 160', 9: '12月刻印', 10: '20k3P 60' }),
  R({ 9: '12月刻印', 10: '50k 80' }),
  R({ 1: '12/21', 3: '12/22', 5: '12/23', 7: '12/24', 9: '12/25', 11: '12/26', 12: '12/27' }),
  R({ 3: '東北コンテナ２', 7: '東北コンテナ２', 9: '東北コンテナ２' }),
  R({ 3: '12月刻印', 4: '20k 360', 7: '12月刻印', 8: '50k 160', 9: '12月刻印', 10: '20k360' }),
  R({ 1: '12/28', 3: '12/29', 5: '12/30', 7: '12/31', 9: '1/1', 11: '1/2', 12: '1/3' }),
];
const p = sb.ctnr_parse_(V);
const line = (d) => { const x = p.days.find((y) => y.date === d); return x ? x.items.map((it) => it.name + ':' + it.lines.map((l) => l.刻印 + ' ' + l.size + ' ' + l.qty).join('+')).join(' / ') : ''; };
console.log('■ 読み方');
chk('★年月（26年12月分 → 2026年12月）', p.year === 2026 && p.month === 12);
chk('★コンテナのある日だけ・日付の順（12/8・12/14〜12/18・12/22・12/24・12/25）', p.days.map((d) => d.date.slice(5)).join() === '12-08,12-14,12-15,12-16,12-17,12-18,12-22,12-24,12-25', p.days.map((d) => d.date));
chk('★12/8 東北コンテナ２ 12月刻印 50k 160（右の出荷明細「＋北海道 20k3P 60本」は日に入れない）', line('2026-12-08') === '東北コンテナ2:12月刻印 50kg 160', line('2026-12-08'));
chk('★12/14 は北海道（行き先の行が刻印の行の上）', line('2026-12-14') === '北海道コンテナ2:12月刻印 50kg 160', line('2026-12-14'));
chk('★12/17 20k360（空白なし）', line('2026-12-17') === '東北コンテナ2:12月刻印 20kg 360', line('2026-12-17'));
chk('★12/18 北海道：20k 120・20k 3P 60・50k 80（全角空白も読む）', line('2026-12-18') === '北海道コンテナ2:12月刻印 20kg 120+12月刻印 20kg 3P 60+12月刻印 50kg 80', line('2026-12-18'));
const d18 = p.days.find((d) => d.date === '2026-12-18');
chk('★サイズ別の本数（3P は 20kg に入れる）', d18.items[0].q['20kg'] === 180 && d18.items[0].q['50kg'] === 80, d18.items[0].q);
const t = sb.ctnr_totals_(p.days);
chk('★行き先ごとの合計（東北 50k 640・20k 1,080／北海道 20k 180・50k 240 ＝表の出荷明細と同じ）', JSON.stringify(t.map((x) => [x.行き先, x['20kg'], x['50kg']])) === JSON.stringify([['東北', 1080, 640], ['北海道', 180, 240]]), t);
chk('台数はコンテナの名前の数字（東北 ２×7日）', t[0].台 === 14, t[0]);
console.log('■ 年の変わり目');
const j = sb.ctnr_parse_([R({ 0: '27年1月分' }), R({ 1: '12/28', 3: '12/29', 5: '12/30', 7: '12/31', 9: '1/1' }), R({ 9: '東北コンテナ２' }), R({ 9: '1月刻印', 10: '50k 160' })]);
chk('1月の表の 12/28 の週は前の年・1/1 は 2027', j.days.map((d) => d.date).join() === '2027-01-01', j.days);
chk('数の読み方', JSON.stringify(sb.ctnr_qty_('20k 　120')) === '{"size":"20kg","qty":120}' && sb.ctnr_qty_('12月刻印') === null && JSON.stringify(sb.ctnr_qty_('５０ｋ　１６０')) === '{"size":"50kg","qty":160}');

console.log('■ 引当済み（12/18 落合さん「引き当て済みは色変えて」）');
{
  // 12/18 の実物：北海道コンテナ2（20kg 120・20kg 3P 60・50kg 80）と、北海道あての指図書
  const days = [{ date: '2026-12-18', items: [{ name: '北海道コンテナ2', lines: [{ 刻印: '12月刻印', size: '20kg', qty: 120 }, { 刻印: '12月刻印', size: '20kg 3P', qty: 60 }, { 刻印: '12月刻印', size: '50kg', qty: 80 }], q: {} }] },
    { date: '2026-12-22', items: [{ name: '東北コンテナ2', lines: [{ 刻印: '12月刻印', size: '20kg', qty: 360 }], q: {} }] },
    { date: '2026-12-24', items: [{ name: '東北コンテナ2', lines: [{ 刻印: '12月刻印', size: '50kg', qty: 160 }], q: {} }] }];
  const O = (no, date, size, qty, pref, dest) => ({ no, date, size, qty, pref, dest });
  const orders = [O('26-40532', '2026-12-18', '20kg', 120, '北海道', 'エア・ウォーター物流'), O('26-40500', '2026-12-18', '20kg', 30, '北海道', '伊藤忠エネクス'),
    O('26-40518', '2026-12-18', '20kg', 30, '北海道', '伊藤忠エネクス'), O('26-40489', '2026-12-18', '50kg', 70, '北海道', 'エア・ウォーター物流'),
    O('26-40417', '2026-12-18', '50kg', 10, '北海道', '東邦北海道'), O('26-99999', '2026-12-18', '50kg', 100, '兵庫県', 'ちがう行き先')];
  const plan = [O('26-50700', '2026-12-22', '20kg', 200, '宮城県', 'ひかり工機')];
  sb.ctnr_alloc_(days, orders, plan);
  const L = (di, li) => days[di].items[0].lines[li].引当;
  chk('★12/18 北海道：20kg 120・3P 60・50kg 80 が全部引当済み（指図書）', L(0, 0) === 120 && L(0, 1) === 60 && L(0, 2) === 80, days[0].items[0].lines);
  chk('★ほかの行き先（兵庫県）の指図書は当てない', !days[0].items[0].orders.some((o) => o.no === '26-99999'), days[0].items[0].orders);
  chk('当てた注文の一覧', days[0].items[0].orders.length === 5 && days[0].items[0].orders.every((o) => o.src === '指図書'));
  const d2 = [{ date: '2026-12-18', items: [{ name: '北海道コンテナ2', lines: [{ size: '20kg', qty: 120 }], q: {} }] }];
  sb.ctnr_alloc_(d2, [O('26-40532', '2026-12-18', '20kg', 20, '北海道', 'エア・ウォーター物流'), O('26-40532', '2026-12-18', '20kg', 100, '北海道', 'エア・ウォーター物流')], []);
  chk('★同じ依頼Noの版（20本と100本）は1つにまとめて 120本', d2[0].items[0].orders.length === 1 && d2[0].items[0].orders[0].qty === 120, d2[0].items[0].orders);
  chk('★指図書がまだなら計画表の引当数（12/22 東北 20kg 360 のうち 200）', L(1, 0) === 200 && days[1].items[0].orders[0].src === '計画表', days[1].items[0]);
  chk('何も無ければ 0', L(2, 0) === 0);
  // ★ 12/21 落合さん「25日おかしくない？」：26-30817（佐藤鉄工産業 50本）が指図書と計画表の引当の両方で数えられ、引当 100 になっていた
  const d25 = [{ date: '2026-12-25', items: [{ name: '東北コンテナ2', lines: [{ size: '20kg', qty: 360 }], q: {} }] }];
  sb.ctnr_alloc_(d25, [O('26-30817', '2026-12-25', '20kg', 50, '宮城県', '佐藤鉄工産業 月見')], [O('26-30817', '2026-12-25', '20kg', 50, '宮城県', '佐藤鉄工産業 月見')]);
  chk('★指図書が出た注文は計画表の引当で二重に数えない（引当 50・注文1件）', d25[0].items[0].lines[0].引当 === 50 && d25[0].items[0].orders.length === 1 && d25[0].items[0].orders[0].src === '指図書', d25[0].items[0]);
  const d25b = [{ date: '2026-12-25', items: [{ name: '東北コンテナ2', lines: [{ size: '20kg', qty: 360 }], q: {} }] }];
  sb.ctnr_alloc_(d25b, [O('26-30817', '2026-12-25', '20kg', 50, '宮城県', '佐藤鉄工産業 月見')], [O('26-30817', '2026-12-25', '20kg', 80, '宮城県', '佐藤鉄工産業 月見')]);
  chk('★計画表の引当が指図書より多ければ、残りだけ計画表で（50＋30＝80）', d25b[0].items[0].lines[0].引当 === 80 && d25b[0].items[0].orders.length === 2, d25b[0].items[0].orders);
  // ★ 12/24 予定を 360→180 に減らしても「引当済」とだけ出て、入りきらない注文が見えなかった
  const cut = (it, od, pl) => { const d = [{ date: '2026-12-25', items: [].concat(it) }]; sb.ctnr_alloc_(d, od, pl || []); return d[0].items; };
  const T = (o, qty, z) => Object.assign({ name: '東北コンテナ2', lines: qty ? [{ size: z || '20kg', qty }] : [], q: {} }, o);
  const A = O('26-30817', '2026-12-25', '20kg', 50, '宮城県', '佐藤鉄工'), B = O('26-50688', '2026-12-25', '20kg', 310, '宮城県', 'ひかり工機'), Z = O('26-60000', '2026-12-25', '20kg', 90, '岩手県', '別便かも');
  let c = cut(T({}, 180), [A, B]);
  chk('★入りきらない注文の残りを出す（50＋310 のうち 180 → 26-50688 あと180本）', JSON.stringify(c[0].残り.map((x) => [x.no, x.qty])) === '[["26-50688",180]]', c);
  chk('★足りていれば何も出さない', !cut(T({ 変更: true }, 360), [A, B])[0].残り);
  chk('★直していない便では、丸ごと余った注文は出さない（別のトラックかもしれない）', !cut(T({}, 360), [A, B, Z])[0].残り);
  c = cut(T({ 変更: true }, 360), [A, B, Z]);
  chk('★直した便なら、丸ごと余った注文も出す', c[0].残り.length === 1 && c[0].残り[0].no === '26-60000' && c[0].残り[0].qty === 90, c);
  c = cut([T({}, 180), T({}, 180)], [A, B]);
  chk('★同じ日に2便あって次の便に入るなら出さない', !c[0].残り && !c[1].残り && c[1].orders[0].qty === 180, c);
  c = cut(T({ 変更: true, 前: '（前：20k 360）' }, 160, '50kg'), [A, B]);
  chk('★サイズごと入れ替えたら、前のサイズの注文を出す・関係ないサイズは出さない', c[0].残り.length === 2 && !cut(T({ 変更: true }, 160, '50kg'), [A, B])[0].残り, c);
  sb.nc_dateText_ = (v) => String(v == null ? '' : v);
  const vr = sb.ctnr_sheetRows_([['日付', '行き先', '20kg', '更新', '変更前（自動）'], ['2026-12-25', '東北', 180, new Date(1000), '（前：20k 360）']]);
  chk('★予定表の「変更前（自動）」を便に付ける（3日以内だけ）', sb.ctnr_sheetDays_(vr, 2000)[0].items[0].前 === '（前：20k 360）' && !sb.ctnr_sheetDays_(vr, 1000 + 4 * 864e5)[0].items[0].前, vr);
  chk('行き先の読み方', sb.ctnr_region_('北海道コンテナ2') === '北海道' && sb.ctnr_region_('東北コンテナ２') === '東北' && sb.ctnr_region_('トラック') === '');
}

console.log('■ みんなで直す予定表（12/24 落合さん「コンテナのスプレッドシート完成させよう」）');
{
  const NOW = new Date('2026-12-24T10:00:00+09:00').getTime();
  class FDate extends Date { constructor(...a) { if (a.length) super(...a); else super(FDate.now_); } static now() { return FDate.now_; } }
  FDate.now_ = NOW;
  const jst = (d, fmt) => { const x = new Date(d.getTime() + 9 * 36e5).toISOString(); return fmt.replace('yyyy', x.slice(0, 4)).replace('MM', x.slice(5, 7)).replace('dd', x.slice(8, 10)).replace('HH', x.slice(11, 13)).replace('mm', x.slice(14, 16)); };
  const H = ['日付', '曜日', '行き先', '積み方', '台数', '刻印月', '20kg', '20kg 3P', '50kg', '30kg', '合計本数', '状態', 'メモ', '更新'];
  const D = (s) => new Date(s + 'T00:00:00+09:00');
  const row = (d, dest, n, k, a, p3, b, st, memo, up) => [D(d), '', dest, '', n, k, a, p3, b, '', '', st, memo || '', up || ''];
  // 書けるシートの代わり
  const mkSheet = (name, vals) => { const g = vals.map((r) => r.slice()); return { g, getName: () => name,
    getDataRange: () => ({ getValues: () => g.map((r) => r.slice()) }), getMaxRows: () => 1000,
    insertRowsBefore: (r, n) => { for (let i = 0; i < n; i++) g.splice(r - 1, 0, []); }, insertRowsAfter() {},
    getRange: (r, c, nr, nc) => ({
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc || 1 }, (_, j) => (g[r - 1 + i] || [])[c - 1 + j] ?? '')),
      setValues: (v) => v.forEach((q, i) => { const t = g[r - 1 + i] = g[r - 1 + i] || new Array(14).fill(''); q.forEach((x, j) => { t[c - 1 + j] = /^\d{4}\/\d\d\/\d\d$/.test(x) ? D(String(x).replace(/\//g, '-')) : x; }); }) }) }; };
  const boot = (rows) => {
    const plan = mkSheet('予定', [H].concat(rows)), log = mkSheet('変更履歴', [['日時', '誰', '便', '項目', '前', '後', '種類']]), P = {}, C = {};
    const list = mkSheet('リスト', [['行き先', '積み方', '台数'], ['東北', '50k 160', 2], ['', '20k 360', 2]]);
    const w = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date: FDate, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt, plan, log, P, C, files: [], books: {}, mt: 1, broken: false,
      Utilities: { formatDate: (d, tz, x) => jst(d, x) },
      nc_dateText_: (v, x) => (v && typeof v.getTime === 'function' ? jst(v, x) : String(v == null ? '' : v)),
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => P[k] || null, setProperty: (k, v) => { P[k] = v; }, deleteProperty: (k) => { delete P[k]; } }) },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
      DriveApp: { getFileById: () => ({ getLastUpdated: () => new Date(w.mt) }) },
      SpreadsheetApp: { flush() {}, openById: () => { if (w.broken) throw new Error('x'); return { getUrl: () => 'https://sheet', getSheetByName: (n) => (n === '予定' ? plan : n === 'リスト' ? list : log) }; } },
      nc_peek_: (k) => C[k] || null, nc_cached_: (k, force, ttl, fn) => { if (!force && C[k]) return C[k]; w.made = (w.made || 0) + 1; return (C[k] = fn()); },
      shipact_values_: () => [], work_orders_: () => [], work_hideGarbled_() {}, ORDW_CACHE_KEY: 'o' };
    vm.createContext(w); vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_container_plan.js', 'utf8'), w);
    w.ctnr_files_ = () => w.files; w.ctnr_readFile_ = (f) => { if (f.bad) throw new Error('bad'); return w.books[f.id]; };
    return w;
  };
  const DEC = [row('2026-12-18', '北海道', 2, '12月刻印', 120, 60, 80, '出荷済'), row('2026-12-22', '東北', 2, '12月刻印', 360, '', '', '取消'),
    row('2026-12-24', '東北', 2, '12月刻印', '', '', 160, '確定', '朝8時着', new Date(NOW - 36e5)), row('2026-12-25', '東北', 1, '12月刻印', 300, '', '', '予定')];
  const bk = (y, m, days) => ({ year: y, month: m, file: m + '月分.xlsx', url: 'https://x/' + m, days });
  const item = (name, k, size, qty) => ({ name, lines: [{ 刻印: k, size, qty }], q: { [size]: qty } });
  const DECX = bk(2026, 12, [{ date: '2026-12-25', items: [item('東北コンテナ2', '12月刻印', '20kg', 360)] }]);

  let w = boot(DEC);
  w.files = [{ id: '1AXz-_du_wOhp47JLGck45jzWQO0LILcY', name: '12月分.xlsx' }, { id: 'nov', name: '11月分.xlsx' }];
  w.books = { '1AXz-_du_wOhp47JLGck45jzWQO0LILcY': DECX, nov: bk(2026, 11, [{ date: '2026-11-20', items: [item('東北コンテナ2', '11月刻印', '50kg', 160)] }]) };
  let r = w.getContainerPlan(false);
  const day = (x) => r.days.find((d) => d.date === x);
  chk('★予定表の本数を出す（12/25 は Excel の 360 でなく直した 300・1台）', day('2026-12-25').items[0].name === '東北コンテナ1' && day('2026-12-25').items[0].lines[0].qty === 300, r);
  chk('★取消の便は出さない（12/22）・合計にも入れない', !day('2026-12-22') && r.months.find((m) => m.month === '2026-12').totals.find((t) => t.行き先 === '東北')['20kg'] === 300, r.months);
  chk('状態・メモ・最近変更の印', day('2026-12-24').items[0].状態 === '確定' && day('2026-12-24').items[0].メモ === '朝8時着' && day('2026-12-24').items[0].変更 === true && !day('2026-12-25').items[0].変更);
  chk('3P は 20kg に足す', day('2026-12-18').items[0].q['20kg'] === 180 && day('2026-12-18').items[0].lines.length === 3);
  chk('★予定表に無い月（11月）は Excel から', !!day('2026-11-20') && r.months.map((m) => m.month).join() === '2026-11,2026-12' && !r.error, r.months);
  chk('12月分の Excel は取り込み済み（ちがっていても知らせない・足さない）', !(r.notes || []).length && w.plan.g.length === 5 && w.log.g.length === 1, r.notes);
  // 直されたら控えを使わない
  w.getContainerPlan(false); const m0 = w.made; w.mt = NOW + 5; w.plan.g[4][6] = 320; w.plan.g[4][13] = new Date(NOW + 5); FDate.now_ = NOW + 10;
  r = w.getContainerPlan(false);
  chk('★予定表が直されていれば控えがあっても作り直す（直されていなければ控え）', m0 === 1 && w.made === 2 && day('2026-12-25').items[0].lines[0].qty === 320);
  chk('onEdit が残した変更（更新が新しい）は二重に残さない', w.log.g.length === 1, w.log.g);
  // 行を消した → 履歴に
  FDate.now_ = NOW + 1000; w.plan.g.splice(4, 1); r = w.getContainerPlan(true);
  chk('★行ごと消したのも変更履歴に残す', w.log.g.length === 2 && w.log.g[1][1] === '（自動で検出）' && w.log.g[1][2] === '12/25 東北' && w.log.g[1][6] === '行を消した', w.log.g);
  FDate.now_ = NOW + 2000; w.getContainerPlan(true);
  chk('同じことを2度残さない', w.log.g.length === 2);
  // 1月の表が届いた → 取り込む
  w.files.unshift({ id: 'jan', name: '1月分.xlsx' });
  w.books.jan = bk(2027, 1, [{ date: '2027-01-08', items: [item('東北コンテナ2', '1月刻印', '50kg', 160)] }, { date: '2027-01-12', items: [{ name: '北海道コンテナ2', lines: [{ 刻印: '12月刻印', size: '20kg', qty: 60 }, { 刻印: '1月刻印', size: '20kg', qty: 120 }], q: { '20kg': 180 } }] }]);
  FDate.now_ = NOW + 3000; r = w.getContainerPlan(true);
  chk('★新しい月の Excel は予定表に取り込む（刻印月が2つなら2行・台数は1行目だけ）', w.plan.g.length === 7 && r.months.find((m) => m.month === '2027-01').sheet === true && r.months.find((m) => m.month === '2027-01').totals.find((t) => t.行き先 === '北海道').台 === 2, w.plan.g.slice(4));
  chk('★取り込みで「積み方」も入れる（一覧に無い型は本数を並べた文）', w.plan.g[4][3] === '50k 160' && w.plan.g[4][8] === 160 && w.plan.g[5][3] === '20k 60', w.plan.g.slice(4));
  chk('取り込みを履歴に1行・自動検出では数えない', w.log.g.length === 3 && w.log.g[1][6] === '取り込み', w.log.g);
  FDate.now_ = NOW + 4000; w.getContainerPlan(true);
  chk('★2回取り込まない', w.plan.g.length === 7 && w.log.g.length === 3);
  // 直した版
  w.files.unshift({ id: 'jan2', name: '1月分rev2.xlsx' });
  w.books.jan2 = bk(2027, 1, [{ date: '2027-01-08', items: [item('東北コンテナ2', '1月刻印', '50kg', 80)] }, w.books.jan.days[1]]);
  FDate.now_ = NOW + 5000; r = w.getContainerPlan(true);
  chk('★直した版が来たら書き換えずに、ちがう日を知らせる', w.plan.g.length === 7 && r.notes.length === 1 && /rev2[\s\S]*1\/8 Excel：東北 2台 50kg 80／予定表：東北 2台 50kg 160/.test(r.notes[0]) && !/1\/12/.test(r.notes[0]), r.notes);
  w.plan.g[5 - 1][8] = 80; w.plan.g[5 - 1][13] = new Date(NOW + 5500); FDate.now_ = NOW + 6000; r = w.getContainerPlan(true);
  chk('予定表を合わせたら知らせは消える', !(r.notes || []).length, r.notes);
  // 読めないファイルがあるとき・表が読めないとき
  w = boot(DEC); w.files = [{ id: 'jr', name: '1月分rev.xlsx', bad: true }, { id: 'jan', name: '1月分.xlsx' }]; w.books = { jan: bk(2027, 1, [{ date: '2027-01-08', items: [item('東北コンテナ2', '1月刻印', '50kg', 160)] }]) };
  r = w.getContainerPlan(true);
  chk('読めない Excel があるときは取り込まない（古い版を入れない）', w.plan.g.length === 5 && !!day('2027-01-08'));
  w.broken = true; w.files = [{ id: 'd', name: '12月分.xlsx' }]; w.books = { d: DECX }; r = w.getContainerPlan(true);
  chk('★予定表が読めなければ Excel から出して知らせる', day('2026-12-25').items[0].lines[0].qty === 360 && /Excel から出しています/.test(r.notes.join()), r);
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
