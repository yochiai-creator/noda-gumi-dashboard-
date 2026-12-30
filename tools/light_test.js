// 「処理をもっと軽く」（12/23）のテスト：何度も取りに行っていたものを1回にしても、答えが同じこと。
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e) : '')); } };
function sb(files, extra) {
  const store = {};
  const s = Object.assign({ console, Logger: { log() {} },
    CacheService: { getScriptCache: () => ({ get: (k) => (k in store ? store[k] : null), put: (k, v) => { store[k] = v; }, remove: (k) => { delete store[k]; },
      getAll: (ks) => { const r = {}; ks.forEach((k) => { if (k in store) r[k] = store[k]; }); return r; }, putAll: (m) => Object.assign(store, m), removeAll() {} }) },
    Utilities: { formatDate: (d, t, f) => (f === 'yyyy' ? '2026' : f === 'M' ? '12' : '2026-12-23') } }, extra || {});
  s.__store = store;
  vm.createContext(s);
  files.forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), s));
  return s;
}

console.log('■ 写しの一覧は、1回の実行でサイズごとに1度だけ');
{
  let calls = 0;
  const s = sb(['noda_common_cache.js', 'noda_yard_check.js']);
  s.ychk_list_ = (q) => { calls++;
    if (/folder' and/.test(q)) return ['50Ｋ', '20K', '30K', '2026年', '2027年', '11月', '12月', '1月'].map((n) => ({ id: q.split("'")[1] + '/' + n, name: n }));
    return [{ id: 'P', name: '26.12.24_26-11108-0(1)_粉河ガス.pdf', description: '', webViewLink: 'u' }]; };
  const a = s.ychk_collect_('50k'), n1 = calls;
  const b = s.ychk_collect_('50k'); s.ychk_entries_('50k'); s.ychk_entriesUsed_('50k');
  chk('★2度目からは取りに行かない', calls === n1 && n1 > 5, [n1, calls]);
  chk('答えは同じ', JSON.stringify(a) === JSON.stringify(b) && a.entries.length === 1 && a.used === true, a);
  a.entries.push('x'); chk('受け取った側が配列をいじっても、次に響かない', s.ychk_collect_('50k').entries.length === 1);
  s.YCHK_MEMO_ = {}; calls = 0; s.ychk_collect_('50k');
  chk('★別の実行ではフォルダを探し直さない（中のPDFの一覧4回だけ）', calls === 4, calls);
}

console.log('■ 計画表PDFは、変わらないかぎり1度だけ変換する');
{
  let conv = 0, lines = ['出荷希望日： 26/12/24', '26- 11108- 0  ＬＰガス容器50K  80  80  粉河ガス 和歌山県', '26- 99999- 0  バルク  1  0  ほか 東京都'];
  const s = sb(['noda_common_cache.js', 'noda_keep.js', 'noda_orderplan_engine.js'], {
    DocumentApp: { openById: () => ({ getBody: () => ({ getParagraphs: () => lines.map((t) => ({ getText: () => t })) }) }) },
    Drive: { Files: { create: () => { conv++; return { id: 'T' }; }, remove() {} } } });
  const file = (id, t) => ({ getId: () => id, getName: () => id, getBlob: () => ({}), getLastUpdated: () => new Date(t) });
  const o1 = s.ord_getLpOrdersForFile_(file('A', 1)), o2 = s.ord_getLpOrdersForFile_(file('A', 1));
  chk('★同じファイルは1回', conv === 1 && JSON.stringify(o1) === JSON.stringify(o2) && o1.length === 1 && o1[0].orderNo === '26-11108', [conv, o1, o2]);
  s.ord_getLpOrdersForFile_(file('A', 2)); chk('更新されたら読み直す', conv === 2);
  lines = []; s.ord_getLpOrdersForFile_(file('B', 1)); s.ord_getLpOrdersForFile_(file('B', 1));
  chk('★1件も読めなかった答えは覚えない', conv === 4, conv);
}

console.log('■ 指図書はまとめて探す');
{
  const qs = [];
  const s = sb(['noda_common_cache.js', 'noda_yard_edit_engine.js']);
  s.yard_getCurrentMonthPdfFolderId_ = () => 'DEC';
  const F = (name, t, p) => ({ name, modifiedTime: t, parents: [p], webViewLink: 'u:' + name });
  const all = [F('出荷作業指図書_26.12.24_26-11111-0(1).pdf', '2026-12-01', 'DEC'), F('出荷作業指図書_26.12.25_26-11111-0(2).pdf', '2026-12-02', 'DEC'),
    F('出荷作業指図書_26.11.25_26-11111-0(3).pdf', '2026-12-09', 'NOV'), F('26.12.24_26-22222-0(1)_写し.pdf', '2026-12-03', 'X'), F('出荷作業指図書_26.11.25_26-22222-0(1).pdf', '2026-11-01', 'NOV')];
  s.ychk_list_ = (q) => { qs.push(q); return all; };
  s.DriveApp = { searchFiles: () => { throw new Error('1つずつ探しに行った'); } };
  s.yard_prefetchOrderPdfs_(['11111', '22222', '33333', '11111']);
  chk('★1回の検索で3つ', qs.length === 1 && /11111.* or .*22222.* or .*33333/.test(qs[0]), qs);
  chk('★今月フォルダの指図書のうち、いちばん新しいもの', JSON.stringify(s.yard_findOrderPdf_('11111')) === JSON.stringify({ url: 'u:出荷作業指図書_26.12.25_26-11111-0(2).pdf', date: '12/25' }), s.yard_findOrderPdf_('11111'));
  chk('今月に無ければ、写しより指図書', /出荷作業指図書_26.11.25_26-22222/.test(s.yard_findOrderPdf_('22222').url));
  chk('★無かったことも覚える（探しに行かない）', s.yard_findOrderPdf_('33333').url === null);
  chk('★【取消】の付いた版は、ほかにあれば開かない', s.yard_pickOrderPdf_([F('出荷作業指図書_26.12.23_26-61189-0(1)【取消】.pdf', '2026-12-17', 'DEC'), F('出荷作業指図書_26.12.23_26-61189-0(2).pdf', '2026-12-16', 'DEC')], '61189', 'DEC').name.indexOf('(2)') > 0);
  s.yard_prefetchOrderPdfs_(['11111', '33333']); chk('覚えていれば検索しない', qs.length === 1);
  s.yard_prefetchOrderPdfs_(Array.from({ length: 60 }, (_, i) => String(40000 + i))); chk('25個ずつ', qs.length === 4, qs.length);
  let tries = 0; s.ychk_list_ = () => { tries++; throw new Error('x'); }; s.yard_prefetchOrderPdfs_(['55555', '66666']);
  chk('★まとめ検索が2度失敗したら、1つずつ探しに行かない（12/30 300秒を超えた）', tries === 2 && s.yard_findOrderPdf_('55555').url === null && s.yard_findOrderPdf_('66666').url === null, tries);
}

console.log('■ 廃却・欠番：読んだメールと書類は開き直さない（12/30）');
{
  const opened = [], conv = [];
  let list = 0, batch = 0, boom = false;
  const s = sb(['noda_common_cache.js', 'noda_keep.js', 'noda_yard_check.js', 'noda_scrap.js']);
  const M = (id, day, subj, body) => ({ getId: () => id, getSubject: () => subj, getDate: () => new Date(day + 'T01:00:00Z'), getPlainBody: () => { opened.push(id); return body; } });
  const sj = '永久欠番処理のお願い(50k 工場内廃却)', B = (n) => 'Ｏ．Ｎｏ．－１６８ ５０ｋｇＬＰＧ ' + n.length + '本\nHEP ' + n.join('、');
  const threads = [[M('a', '2026-11-28', sj, B([87433, 87700])), M('r', '2026-11-29', 'RE: ' + sj, B([87433]))], [M('b', '2026-11-30', sj + '【訂正】', '誤：８７７００\n正：８８７００')], [M('z', '2026-11-30', '別の話', B([11111]))]];
  const qs = []; let recent = null;
  s.GmailApp = { search: (q) => { qs.push(q); return recent && /newer_than:7d/.test(q) ? recent : threads; }, getMessagesForThreads: (t) => { batch++; return t; } };
  s.ychk_list_ = () => { list++; return [{ id: 'D', name: '261214_50k 欠番.pdf', webViewLink: 'u', modifiedTime: '2026-12-14T00:00:00.123Z', mimeType: 'application/pdf' }, { id: 'N', name: 'メモ.txt', modifiedTime: '2026-12-14T00:00:00Z' }]; };
  s.DriveApp = { getFileById: (id) => ({ id }) };
  s.ord_convertToDoc_ = (f) => { conv.push(f.id); return { id: 'T' }; };
  s.DocumentApp = { openById: () => ({ getBody: () => ({ getText: () => '1 HER 9300 傷 2 HEP 87433 傷' }) }) }; s.Drive = { Files: { remove() {} } };
  s.shipact_index_ = () => ({ ranges: [{ prefix: 'HER', a: 9101, b: 9253, item: '新軽量2型' }] });
  s.shipact_getSheet_ = () => { throw new Error('シート無し'); };
  const view = (r) => JSON.stringify([r.months, r.list, r.notes, r.mails, r.docs, r.error]);
  const r1 = s.getScrapStats(true);
  chk('★返信とほかの件名は本文を開かない', opened.join() === 'a,b' && batch === 1, opened);
  chk('訂正は前の番号を直す・書類と同じ番号は1本', r1.list.find((x) => x.src === 'メール').nums.join() === 'HEP87433,HEP88700' && r1.list.find((x) => x.src === '書類').nums.join() === 'HER9300' && r1.mails === 3 && r1.docs === 1 && r1.error === null, r1);
  recent = []; s.KEEP_MEMO_ = {}; const r2 = s.getScrapStats(true);
  chk('★2回目は1通も開かず・書類も変換しない・答えは同じ', opened.length === 2 && conv.length === 1 && view(r1) === view(r2), [opened, conv]);
  chk('★全部を探すのは1日1回・あとは直近1週間だけ', /400d/.test(qs[0]) && /7d/.test(qs[1]) && qs.length === 2, qs);
  recent = [[M('c', '2026-12-20', sj, B([90001]))]]; threads.unshift(recent[0]); const r3 = s.getScrapStats(true);
  chk('★新しく届いた1通だけ開く', opened.join() === 'a,b,c' && r3.months.find((x) => x.月 === '2026-12')['50kg 2型'] === 2, [opened, r3.months]);
  const k = JSON.parse(JSON.stringify(s.keep_get_('廃却', 'scrapM1'))); k._full = '2026-01-01'; s.keep_put_('廃却', 'scrapM1', k);
  const r4 = s.getScrapStats(true);
  chk('★次の日は全部を見直す・開き直さない・答えも並びも同じ', /400d/.test(qs[3]) && opened.length === 3 && view(r3) === view(r4), [qs, opened]);
  k._full = '2026-01-01'; s.keep_put_('廃却', 'scrapM1', k); threads.shift();
  chk('消したメールは見直しで外れる', s.getScrapStats(true).mails === r3.mails - 1);
  chk('本文は控えに残さない', !Object.values(s.__store).some((v) => /Ｏ．Ｎｏ/.test(v)));
}

console.log('■ 日付を文字にするのに Google の機能を呼ばない（12/30）');
{
  let n = 0;
  const s = sb(['noda_common_cache.js'], { Utilities: { formatDate: () => { n++; return 'G'; } } });
  const f = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', dateStyle: 'short', timeStyle: 'medium' });
  const ds = Array.from({ length: 2000 }, (_, i) => new Date(Date.UTC(2023, 0, 1) + i * 17 * 3600e3 + i * 61e3));
  chk('★日本時間が正しい（2023〜2026年の2,000通り・月末も年末も）', ds.every((d) => s.nc_dateText_(d, 'yyyy-MM-dd HH:mm:ss') === f.format(d)) && n === 0, n);
  chk('年をまたぐ', s.nc_jst_(new Date('2026-12-31T15:00:00Z'), 'yyyy-MM-dd') === '2027-01-01' && s.nc_jst_(new Date('2026-12-31T14:59:59Z'), 'yyyy-MM') === '2026-12');
  chk('ほかの形は今までどおり', s.nc_jst_(new Date(), 'M/d') === 'G' && n === 1);
}

console.log('■ 配車表は1回の実行で1度だけ・合計の行まで（12/30）');
{
  let reads = 0, rows = 0, lists = [];
  const s = sb(['noda_common_cache.js', 'noda_yard_edit_engine.js', 'noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_dispatch_monthly.js', 'noda_order_watch.js']);
  const sheet = { getLastRow: () => 145, getLastColumn: () => 3, getRange: (r, c, n, w) => { reads++; rows = n; return { getValues: () => Array.from({ length: n }, () => Array(w).fill('')) }; } };
  s.dgrid_getSourceSheet_ = () => ({ sheet, source: 'x', editable: true });
  s.getDispatchTodayData_uncached_(); s.dgrid_read_();
  try { s.ordw_readDispatch_(); } catch (e) { /* 週が無いだけ */ }
  chk('★何度使っても読むのは1度・37行だけ', reads === 1 && rows === 37, [reads, rows]);
  s.dgrid_getSourceSheet_ = () => ({ sheet: null }); s.DGRID_READ_MEMO_ = null;
  let msg = ''; try { s.ordw_readDispatch_(); } catch (e) { msg = e.message; } chk('シートが無ければ、わけを言って止まる', msg === '配車表のシートが読めません', msg);
  s.ychk_subFolder_ = (p, n) => p + '/' + n;
  s.ychk_list_ = (q) => { lists.push(q); return [{ name: '出荷作業指図書_27.01.05_26-11111-0(1).pdf', webViewLink: 'u1', modifiedTime: '2', parents: [] }]; };
  s.DriveApp = { searchFiles: () => { throw new Error('1つずつ探しに行った'); } };
  const cache = {}; s.dgrid_newPdfs_(['11111', '22222'], cache); s.dgrid_newPdfs_(['33333', '11111'], cache);
  chk('★届いたばかりの指図書は一覧1回で引く', lists.length === 1 && /modifiedTime > /.test(lists[0]) && cache['11111'].url === 'u1' && cache['11111'].date === '1/5', [lists, cache]);
  chk('無かった番号も入れる（1つずつ探しに行かない）', cache['22222'].url === null && s.dgrid_cellOrders_('33333', cache, {})[0].url === null);
  s.DGRID_NEW_MEMO_ = null; s.ychk_list_ = () => { throw new Error('x'); }; const c2 = {}; s.dgrid_newPdfs_(['44444'], c2);
  chk('一覧が読めなくても止まらない', c2['44444'].url === null);
}

console.log('■ 読んだPDFの中身はシートにも残す（12/30）');
{
  let grid = [], hidden = 0, reads = 0;
  const mk = () => ({ getLastRow: () => grid.length, getMaxRows: () => 1000, hideSheet() { hidden++; }, setFrozenRows() {}, insertRowsAfter() {},
    getRange: (r, c, n, w) => ({ setNumberFormat() { return this; }, getValues: () => { reads++; return Array.from({ length: n }, (_, i) => Array.from({ length: w }, (_, j) => (grid[r - 1 + i] || [])[c - 1 + j] || '')); },
      setValues(v) { v.forEach((row, i) => { grid[r - 1 + i] = row.slice(); }); }, clearContent() { grid.splice(r - 1, n); } }) });
  let sheet = null;
  const ss = { getSheetByName: () => sheet, insertSheet: () => (sheet = mk()), getSheets: () => [1] };
  const s = sb(['noda_common_cache.js', 'noda_keep.js'], { LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) } });
  s.shipact_getSheet_ = () => ({ getParent: () => ss });
  const next = () => { s.KEEP_MEMO_ = {}; s.KEEP_QUEUE_ = {}; Object.keys(s.__store).forEach((k) => delete s.__store[k]); };   // 6時間後の別の実行
  chk('まだ無ければ null（タブも作らない）', s.keep_get_('一覧表', 'k1') === null && !sheet);
  const big = { rows: Array.from({ length: 4000 }, (_, i) => ({ no: '26-' + i, 名: 'あ"\n' + i })) };
  s.keep_put_('一覧表', 'k1', { rows: [1] }); s.keep_put_('一覧表', 'k2', big); chk('まとめて書く・タブは隠す', s.keep_flush_('一覧表') === 2 && hidden === 1 && s.keep_flush_('一覧表') === 0);
  next(); chk('★キャッシュが消えてもシートから戻る・長い中身も元どおり', JSON.stringify(s.keep_get_('一覧表', 'k2')) === JSON.stringify(big) && s.keep_get_('一覧表', 'k1').rows[0] === 1);
  chk('タブを読むのは1回の実行で1度', reads === 1, reads);
  s.keep_put_('一覧表', 'k1', { rows: [2] }); s.keep_flush_('一覧表'); next(); chk('同じ鍵は新しいほう', s.keep_get_('一覧表', 'k1').rows[0] === 2);
  for (let i = 0; i < 13; i++) { s.keep_put_('計画表', 'p' + i, { orders: [i] }); s.keep_flush_('計画表'); }
  next(); chk('★増えすぎたら古いものから捨てる', grid.length <= 13 && s.keep_get_('計画表', 'p12').orders[0] === 12 && s.keep_get_('計画表', 'p0') === null, grid.length);
  chk('切れ目が = や \' で始まっても字が落ちない', s.keep_cells_("'=a")[0] === "|'=a" && s.keep_index_([['k', 't'].concat(s.keep_cells_("'=a"))]).k === "'=a");
  chk('大きすぎるものはシートに残さない（キャッシュだけ）', s.keep_put_('廃却', 'x', { t: 'a'.repeat(500000) }) === false);
  s.shipact_getSheet_ = () => { throw new Error('x'); }; next(); s.keep_put_('一覧表', 'k9', { rows: [9] });
  chk('シートが使えなくても止まらない', s.keep_flush_('一覧表') === 0 && s.keep_get_('一覧表', 'k9').rows[0] === 9);
}

console.log('■ ヤードマップは一覧もマスタも1度だけ読む');
{
  let refReads = 0, gridReads = 0;
  const s = sb(['noda_common_cache.js', 'noda_yard_edit_engine.js']);
  const grid = [['a', 'b', 'c'], ['d', '11111, 22222', 'f'], ['g', 'h', '33333']];
  s.getYardMapUpdatesBoth = () => JSON.stringify({ '50k': [{ pos: '1', found: true, groupNo: 5 }, { pos: '2', found: true, groupNo: '' }, { pos: '3', found: true, groupNo: 7 }, { found: false }], '20k': [] });
  s.yard_readRefRows_ = (k) => { refReads++; return k === '50k' ? [{ pos: 1, orderNoCellA1: 'B2' }, { pos: 2, orderNoCellA1: ' C3 ' }, { pos: 3, orderNoCellA1: null }] : []; };
  s.SpreadsheetApp = { openById: () => ({ getSheets: () => [{ getDataRange: () => { gridReads++; return { getValues: () => grid }; }, getRange: () => { throw new Error('1マスずつ読んだ'); } }] }) };
  s.yard_prefetchOrderPdfs_ = () => 0;
  s.yard_findOrderPdf_ = (n) => ({ url: 'u' + n, date: '12/24' });
  s.ycno_attachToBlocks_ = (b) => b; s.shipact_index_ = () => ({}); s.ychk_attachToBlocks_ = (b) => b; s.ychk_entries_ = () => []; s.ychk_entriesUsed_ = () => [];
  const r = JSON.parse(s.getYardMapUpdatesBothWithOrderText_uncached_([], []))['50k'];
  chk('★B2・C3 のマスを正しく読む（隣のマスではない）', r[0].orderNoText === '11111, 22222' && r[1].orderNoText === '33333', r);
  chk('依頼Noごとの指図書', r[0].orders.map((o) => o.no + o.url).join() === '11111u11111,22222u22222', r[0].orders);
  chk('依頼Noのセルが無い区画は空', r[2].orderNoText === '' && r[2].orders.length === 0);
  chk('★一覧はサイズごとに1回・マスタは1回', refReads === 2 && gridReads === 1, [refReads, gridReads]);
}

console.log('■ 指図書の月フォルダは年からたどる');
{
  const D = (name, subs) => ({ getName: () => name, getId: () => name, subs: subs || [], getFoldersByName(n) { const l = this.subs.filter((x) => x.getName() === n); return { hasNext: () => l.length > 0, next: () => l.shift() }; } });
  const run = (ym, root) => { class FD extends Date { constructor(...a) { if (a.length) super(...a); else super(ym[0], ym[1] - 1, 5); } }
    const s = sb(['noda_common_cache.js', 'noda_shipping_engine.js'], { DriveApp: { getFolderById: () => root }, Date: FD }); try { return s.ship_getCurrentMonthFolder_().getId(); } catch (e) { return 'なし'; } };
  const mk = (y, ms) => D(y + '年', ms.map((m) => { const d = D(m + '月'); d.getId = () => y + '-' + m; return d; }));
  const root = D('root', [mk(2026, [1, 11, 12]), mk(2027, [1])]);
  chk('12月は 2026年12月', run([2026, 12], root) === '2026-12');
  chk('★2027年1月は、2026年の「1月」ではなく 2027年1月', run([2027, 1], root) === '2027-1', run([2027, 1], root));
  chk('★2027年のフォルダがまだ無ければ 2026年12月', run([2027, 1], D('root', [mk(2026, [1, 12])])) === '2026-12');
}
console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL ====='); process.exit(fail ? 1 : 0);
