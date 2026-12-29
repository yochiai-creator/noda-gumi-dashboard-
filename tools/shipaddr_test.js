// 出荷先住所の貯め込み（shipact_fillDestAddresses_）と索引づくりのテスト。
// 出荷先コード1つにつきPDFを1回しか読まないこと、読めなかったコードを
// 毎晩読み直さないことを確かめる。
const fs = require('fs'), vm = require('vm');
const GAS = __dirname + '/../gas/';
let pass = 0, fail = 0;
const check = (l, c, e) => { if (c) { pass++; console.log('  OK   ' + l); } else { fail++; console.log('  FAIL ' + l + (e ? '  -> ' + e : '')); } };

function mkAct(a) {
  const r = new Array(25).fill('');
  r[0] = a.fileId; r[1] = '出荷作業指図書_x.pdf'; r[3] = a.no; r[4] = a.branch == null ? 0 : a.branch;
  r[5] = a.ver == null ? 0 : a.ver; r[6] = a.date; r[9] = a.size || '50kg'; r[10] = a.qty == null ? 0 : a.qty;
  r[18] = a.code;
  if (a.pre) { r[12] = '一致'; r[15] = a.pre; r[16] = a.a; r[17] = a.b; }
  if (a.at) r[21] = a.at;
  if (a.addr) { r[22] = a.addr; r[23] = a.pref; r[24] = a.city; }
  return r;
}

// texts: fileId → PDFの本文テキスト（null なら読めない）
function build(rows, texts, props0) {
  const store = rows.map((r) => r.slice());
  const reads = [];
  const sheet = {
    getLastRow: () => (store.length === 0 ? 1 : store.length + 1),
    getLastColumn: () => 25, getMaxColumns: () => 26, setFrozenRows: () => {},
    getParent: () => ss,
    getDataRange: () => { sb.__full++; return { getValues: () => [sb.SHIP_ACT_CONFIG.HEADERS].concat(store.map((x) => x.slice())) }; },
    getRange: (r, c, nr, nc) => ({
      getValue: () => store[r - 2][c - 1],
      setValue: (v) => { store[r - 2][c - 1] = v; },
      getValues: () => store.slice(r - 2, r - 2 + nr).map((x) => x.slice(c - 1, c - 1 + nc)),
      setValues: (v) => {
        v.forEach((row, i) => row.forEach((val, j) => { store[r - 2 + i][c - 1 + j] = val; }));
      },
      setFontWeight: () => {},
    }),
  };
  const ss = { getSheetByName: () => sheet, insertSheet: () => sheet, getSheets: () => [sheet],
               getUrl: () => 'u', getId: () => 'SS' };
  const props = Object.assign({ 'shipActuals.sheetId': 'SS' }, props0 || {});
  const sb = {
    Logger: { log: (m) => sb.__logs.push(String(m)) },
    Utilities: { formatDate: (d, tz, f) => {
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    } },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = v; },
      deleteProperty: (k) => { delete props[k]; },
    }) },
    SpreadsheetApp: { openById: () => ss, create: () => ss },
    DriveApp: { getFileById: (id) => ({ getId: () => id, getName: () => id + '.pdf',
                                        getBlob: () => ({ id: id }) }) },
    Drive: { Files: { create: (meta, blob) => { reads.push(blob.id); return { id: 'TMP_' + blob.id }; },
                      remove: () => {} } },
    DocumentApp: { openById: (tid) => {
      const fid = String(tid).replace(/^TMP_/, '');
      const t = texts[fid];
      if (t == null) throw new Error('読めない');
      return { getBody: () => ({ getText: () => t }) };
    } },
    ScriptApp: { getProjectTriggers: () => [] },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
    JSON, Object, Number, String, Math, Date, RegExp, Array, parseInt, isNaN, Boolean, Error,
  };
  sb.__logs = []; sb.__store = store; sb.__props = props; sb.__reads = reads; sb.__full = 0;
  vm.createContext(sb);
  for (const f of ['noda_common_cache.js', 'noda_ship_actuals_engine.js']) {
    vm.runInContext(fs.readFileSync(GAS + f, 'utf8'), sb);
  }
  return sb;
}

const YAMAGA = '出荷先:100 ○○商事\n熊本県山鹿市鹿央町1-2\n数量: 50 本\n熊本県山鹿市鹿央町1-2';
const HAMURA = '出荷先:200 △△ガス\n東京都羽村市神明台4-5\n数量: 20 本\n東京都羽村市神明台4-5';

console.log('■ 出荷先コードごとに1回だけPDFを読む');
{
  const s = build([
    mkAct({ fileId: 'F1', no: '26-1', date: '2026-09-10', code: '100' }),
    mkAct({ fileId: 'F2', no: '26-2', date: '2026-09-11', code: '100' }),   // 同じ出荷先
    mkAct({ fileId: 'F3', no: '26-3', date: '2026-09-11', code: '200' }),
  ], { F1: YAMAGA, F2: YAMAGA, F3: HAMURA });
  const r = s.shipact_fillDestAddresses_(60 * 1000);
  check('2件入る', r.filled === 2, JSON.stringify(r));
  check('★同じ出荷先コードのPDFは1回しか読まない', s.__reads.length === 2, JSON.stringify(s.__reads));
  check('住所が書き込まれる', s.__store[0][24] === '山鹿市', JSON.stringify(s.__store[0].slice(22)));
  check('都道府県も入る', s.__store[0][23] === '熊本県', s.__store[0][23]);
  check('2件目の出荷先も入る', s.__store[2][24] === '羽村市', s.__store[2][24]);
  check('同じコードの2行目は空のまま（索引には要らない）', s.__store[1][24] === '', s.__store[1][24]);
}

console.log('■ すでに住所が入っている出荷先は読まない');
{
  const s = build([
    mkAct({ fileId: 'F1', no: '26-1', date: '2026-09-10', code: '100',
            addr: '熊本県山鹿市鹿央町', pref: '熊本県', city: '山鹿市' }),
    mkAct({ fileId: 'F2', no: '26-2', date: '2026-09-11', code: '100' }),
  ], { F1: YAMAGA, F2: YAMAGA });
  const r = s.shipact_fillDestAddresses_(60 * 1000);
  check('読みに行かない', s.__reads.length === 0, JSON.stringify(s.__reads));
  check('残りは0件', r.remaining === 0 && r.done === true, JSON.stringify(r));
}

console.log('■ 読めなかった出荷先は二度と読み直さない');
{
  const s = build([
    mkAct({ fileId: 'F1', no: '26-1', date: '2026-09-10', code: '100' }),
    mkAct({ fileId: 'F2', no: '26-2', date: '2026-09-11', code: '200' }),
  ], { F1: null, F2: HAMURA });   // F1 は読めない
  const r1 = s.shipact_fillDestAddresses_(60 * 1000);
  check('読めた1件だけ入る', r1.filled === 1 && r1.failed === 1, JSON.stringify(r1));
  const before = s.__reads.length;
  const r2 = s.shipact_fillDestAddresses_(60 * 1000);
  check('★2回目は読めなかったPDFを読み直さない', s.__reads.length === before, JSON.stringify(s.__reads));
  check('2回目は何も増えない', r2.filled === 0 && r2.remaining === 0, JSON.stringify(r2));
}

console.log('■ 索引を作る');
{
  const s = build([
    mkAct({ fileId: 'F1', no: '26-10660', branch: 0, ver: 0, date: '2026-09-14', code: '100',
            addr: '熊本県山鹿市鹿央町', pref: '熊本県', city: '山鹿市' }),
    // 同じ依頼No・枝番のバージョン違い → 大きいほうが正
    mkAct({ fileId: 'F2', no: '26-10660', branch: 0, ver: 2, date: '2026-09-14', code: '100' }),
    mkAct({ fileId: 'F3', no: '26-10661', branch: 0, ver: 0, date: '2026-09-14', code: '200',
            addr: '東京都羽村市神明台', pref: '東京都', city: '羽村市' }),
  ], {});
  const idx = s.shipact_index_();
  check('★バージョンの大きいほうを採る', idx.byOrder['26-10660'].fileId === 'F2',
    JSON.stringify(idx.byOrder['26-10660']));
  check('年度を外した番号でも引ける', idx.byOrder['10660'].fileId === 'F2',
    JSON.stringify(idx.byOrder['10660']));
  check('出荷希望日ごとに並ぶ', idx.byDate['2026-09-14'].length === 2,
    JSON.stringify(idx.byDate['2026-09-14'] && idx.byDate['2026-09-14'].map((e) => e.no)));
  check('出荷先コードから住所が引ける', idx.addrByCode['100'].city === '山鹿市',
    JSON.stringify(idx.addrByCode));
  check('2回呼んでも作り直さない', s.shipact_index_() === idx);
  check('リンクの形', s.shipact_fileUrl_('F2') === 'https://drive.google.com/file/d/F2/view');
  check('日付は M/D にする', s.shipact_shortDate_('2026-09-14') === '9/14', s.shipact_shortDate_('2026-09-14'));
  check('日付が無ければnull', s.shipact_shortDate_('') === null);
}

console.log('■ シートの丸読みは1回の実行で1度だけ（12/22「軽く」）');
{
  const s = build([mkAct({ fileId: 'F1', no: '26-1', date: '2026-12-10', qty: 2, code: '1', pre: 'HEP', a: 1, b: 2 })], {});
  s.shipact_index_(); s.shipact_values_(); s.shipact_values_(); s.getShippingActualsSummary_uncached_();
  check('★索引・月次・ほかで1回', s.__full === 1, String(s.__full));
  s.shipact_appendRows_(s.shipact_getSheet_(), []);
  check('書くものが無ければ捨てない', (s.shipact_values_(), s.__full === 1));
  s.shipact_forgetMemo_(); s.shipact_values_();
  check('書いたあとは読み直す', s.__full === 2, String(s.__full));
}

console.log('■ 検算が合わない指図書を少しずつ読み直す（12/22「精度あげて」）');
{
  const T = (q, a, b) => '数量:\n\n' + q + '\n\n(ゴムリング1本用)\n\n容器No:\n\nHER' + a + '\n\n\\~ HER' + b + '\n\n' + q + ' 本\n\n容器No\n\nHER' + a + ' \\~ HER' + b;
  const bad = (id, no, date, qty, a, b, chk) => { const r = mkAct({ fileId: id, no, ver: 1, date, qty, code: '1', pre: 'HER', a, b }); r[11] = b - a + 1; r[12] = chk || '不一致'; return r; };
  const s = build([bad('F1', '26-1', '2026-12-10', 1, 10001, 10003), bad('F2', '26-11108', '2026-12-24', 1, 10201, 10280), bad('F3', '26-3', '2026-12-20', 5, 30001, 30005, '一致'),
    bad('F4', '26-60612', '2026-12-30', 1, 27253, 27263), bad('F5', '26-5', '2026-12-01', 9, 50001, 50003)],
    { F1: T(3, 10001, 10003), F2: T(80, 10201, 10280), F3: T(9, 30001, 30009), F4: T(11, 27253, 27263), F5: '数量:\n\n9\n\nHER50001 ~ HER50003' });
  const r = s.shipact_autoReread_(60000);
  check('★範囲は合っていて数量だけ違う行も直す（26-11108 1→80・一致）', s.__store[1][10] === 80 && s.__store[1][12] === '一致', JSON.stringify(s.__store[1].slice(10, 18)));
  check('★新しい出荷希望日から', s.__reads[0] === 'F2', JSON.stringify(s.__reads));
  check('一致の行・人が確かめた行は読まない', !s.__reads.includes('F3') && !s.__reads.includes('F4'));
  check('良くならない行は書かない（数量 9・範囲 3本）', s.__store[4][10] === 9 && s.__store[4][12] === '不一致');
  check('直した行は2回読んで確かめている', s.__reads.filter((x) => x === 'F2').length === 2);
  check('数えた結果', r.見た === 3 && r.直した === 2, JSON.stringify(r));
  const n = s.__reads.length; s.shipact_autoReread_(60000); const n2 = s.__reads.length; s.shipact_autoReread_(60000);
  check('★直らないPDFは2回でやめる', n2 === n + 1 && s.__reads.length === n2, [n, n2, s.__reads.length].join());
  // 出荷希望日が読めなかった行は、日だけ直す
  const nd = mkAct({ fileId: 'G1', no: '26-11232', ver: 1, date: '', qty: 50, code: '1', pre: 'HXR', a: 19643, b: 19692 });
  nd[1] = '出荷作業指図書_26.12.22_26-11232-0(1).pdf'; nd[7] = '2026-12'; nd[12] = '一致'; nd[21] = '2099-12-22 21:49:00';
  const s2 = build([nd], { G1: '処理日 26/12/22 14:38\n出荷希望日: 板\n2026/12/25\n出荷希望日\n\n2026/12/25' });
  s2.shipact_autoReread_(60000);
  check('★出荷希望日 空 → 2026-12-25（本数・番号はさわらない）', s2.__store[0][6] === '2026-12-25' && s2.__store[0][7] === '2026-12' && s2.__store[0][10] === 50 && s2.__store[0][16] === 19643, JSON.stringify(s2.__store[0].slice(0, 18)));
}

console.log('■ 取り込んだあとで名前が変わった指図書（12/23「指図書が無い：70497(2)」）');
{
  const N = (d, no, v, c) => '出荷作業指図書_26.' + d + '_' + no + '-0(' + v + ')' + (c ? '【取消】' : '') + '.pdf';
  const mk = (id, name, no, ver, date, qty) => { const r = mkAct({ fileId: id, no, ver, date, qty, code: '1', pre: 'HEP', a: 92651 + ver * 100, b: 92650 + ver * 100 + qty }); r[1] = name; r[7] = date.slice(0, 7); return r; };
  const s = build([mk('F1', N('12.15', '26-70497', 2), '26-70497', 2, '2026-12-15', 42), mk('F2', N('12.16', '26-70497', 4), '26-70497', 4, '2026-12-15', 50),
    mk('F3', N('12.23', '26-61189', 1), '26-61189', 1, '2026-12-23', 200), mk('F4', N('12.23', '26-61189', 2), '26-61189', 2, '2026-12-23', 200)], {});
  const now = { F1: N('12.15', '26-70497', 2), F2: N('12.23', '26-70497', 4), F3: N('12.23', '26-61189', 1, true), F4: N('12.23', '26-61189', 2) };
  s.shipact_listMonthFolders_ = () => [{ key: '2099-12', folder: { getFiles: () => { const l = Object.keys(now).map((id) => ({ getId: () => id, getName: () => now[id] })); return { hasNext: () => l.length > 0, next: () => l.shift() }; } } }];
  check('変わる前は 61189 が2枚', s.shipact_index_().ranges.filter((r) => r.no === '26-61189').length === 2);
  const r = s.harvestShippingActuals();
  check('★名前の日付が変わったら、出荷希望日も直す（12/15 → 12/23）', s.__store[1][6] === '2026-12-23' && s.__store[1][7] === '2026-12' && s.__store[1][1] === now.F2, JSON.stringify(s.__store[1].slice(0, 9)));
  check('変わっていない指図書はそのまま（12/15）', s.__store[0][6] === '2026-12-15');
  check('★【取消】は名前だけ写し、日は変えない', s.__store[2][1] === now.F3 && s.__store[2][6] === '2026-12-23');
  check('2件だけ・エラーなし', r.renamed.length === 2 && !r.error, JSON.stringify(r));
  const rs = s.shipact_index_().ranges;
  check('★【取消】は数えない（61189 は版2 だけ）', rs.filter((x) => x.no === '26-61189').map((x) => x.fileId).join() === 'F4', JSON.stringify(rs));
  check('行番号に使うほうには残っている（行がずれない）', s.shipact_allValues_().length === 5 && s.shipact_values_().length === 4);
  check('★70497(4) は 12/23 の指図書として引ける', (s.shipact_index_().byDate['2026-12-23'] || []).some((e) => e.no === '26-70497'), JSON.stringify(s.shipact_index_().byDate));
  const r2 = s.harvestShippingActuals(); check('2度目は何もしない', r2.renamed.length === 0);
}

console.log('■ 依頼Noを読み違えて保存された写しは数えない（12/29 受注の赤い枠の 26-70496）');
{
  const s = build([], {}), HD = s.SHIP_ACT_CONFIG.HEADERS;
  const row = (o) => HD.map((h) => (o[h] == null ? '' : o[h]));
  const R = (no, a, b, o) => row(Object.assign({ 依頼No: no, 出荷希望日: '2026-12-16', 容器接頭辞: 'HEP', 容器No開始: a, 容器No終了: b, 数量: b - a + 1 }, o || {}));
  const real = R('26-70495', 93293, 93294, { 品名: '新軽量2型', 出荷先名: 'TOKAI' });
  const out = (rows) => s.shipact_dropMisread_([HD].concat(rows)).slice(1).map((r) => r[HD.indexOf('依頼No')]).join();
  check('★品名も出荷先も無く、同じ日・同じ容器番号の指図書がほかにあれば除く', out([R('26-70496', 93293, 93294), real]) === '26-70495', out([R('26-70496', 93293, 93294), real]));
  check('★日・容器番号がちがえば残す（読めなかっただけの本物）', out([R('26-1', 93293, 93295), R('26-2', 93293, 93294, { 出荷希望日: '2026-12-17' }), real]) === '26-1,26-2,26-70495');
  check('品名か出荷先があれば、重なっていても残す（二重の引当は知らせで見る）', out([R('26-3', 93293, 93294, { 出荷先名: '甲' }), real]) === '26-3,26-70495');
  check('容器番号が読めない指図書・品名の無いものどうしは残す', out([R('26-4', '', ''), R('26-5', 1, 2), R('26-6', 1, 2)]) === '26-4,26-5,26-6');
}

console.log('■ 容器番号の範囲に取込日時を持つ（12/16 出し直しを見分ける）');
{
  const s = build([
    mkAct({ fileId: 'F1', no: '26-70495', ver: 2, date: '2026-12-16', qty: 2, code: '1', pre: 'HEP', a: 93293, b: 93294, at: '2026-12-09 19:50:36' }),
    mkAct({ fileId: 'F2', no: '26-70523', ver: 1, date: '2026-12-21', qty: 100, code: '2', pre: 'HXR', a: 20401, b: 20500, at: '2026-12-14 17:49:33' }),
    // 同じ範囲の出し直し（出荷希望日が 12/17 に変わった）
    mkAct({ fileId: 'F3', no: '26-70495', ver: 2, date: '2026-12-17', qty: 2, code: '1', pre: 'HEP', a: 93293, b: 93294, at: '2026-12-15 19:48:52' }),
    // 別の番号で出し直し
    mkAct({ fileId: 'F4', no: '26-70523', ver: 2, date: '2026-12-21', qty: 100, code: '2', pre: 'HXR', a: 20901, b: 21000, at: '2026-12-16 10:48:51' }),
  ], {});
  check('★出荷希望日の年の読み違いはファイル名の日（26-11113 2016-12-18 → 2026-12-18）', s.shipact_fixDate_('2016-12-18', '出荷作業指図書_26.12.18_26-11113-0(1).pdf') === '2026-12-18' && s.shipact_fixDate_('2026-12-15', '出荷作業指図書_26.12.16_26-70497-0(4).pdf') === '2026-12-15');
  const rs = s.shipact_index_().ranges;
  const r495 = rs.filter((r) => r.no === '26-70495');
  check('同じ範囲は1つ', r495.length === 1, JSON.stringify(r495));
  check('★同じ範囲の出し直しは新しい取込日時・出荷希望日・PDFにする',
    r495[0].at === '2026-12-15 19:48:52' && r495[0].date === '2026-12-17' && r495[0].fileId === 'F3', JSON.stringify(r495[0]));
  check('別の番号の出し直しは2つとも持つ（古いほうは ycno_latest_ で外す）',
    rs.filter((r) => r.no === '26-70523').map((r) => r.a + ':' + r.at).join(',') === '20401:2026-12-14 17:49:33,20901:2026-12-16 10:48:51',
    JSON.stringify(rs.filter((r) => r.no === '26-70523')));
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
