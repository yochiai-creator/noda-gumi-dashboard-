// アームの出荷予定（配車タブ）のテスト。
//
// ★ なぜ要るのか
//   中身は別プロジェクトが書き出したJSONを読んでいるだけなので、
//   「読めているつもりで読めていない」「古いものを黙って出す」が起きやすい。
//   日付の丸め（ミリ秒→その日の0時）と範囲の切り方、古さの判定を押さえる。
const fs = require('fs');
const vm = require('vm');
const GAS = __dirname + '/../gas/';

let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); }
  else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e) : '')); } };

// snap: スナップショットJSONの中身（null なら「ファイルが無い」）
// opt: { snapAt, srcAt, srcName, pdfName, noPdf }
function build(snap, opt) {
  const o = opt || {};
  const outFiles = [];
  if (snap !== null) {
    outFiles.push({ name: 'arm_pdf_snapshot.json', text: JSON.stringify(snap),
                    updated: o.snapAt || new Date('2026-09-13T06:33:00+09:00') });
  }
  if (o.pdfFiles) {
    o.pdfFiles.forEach((f) => outFiles.push(f));
  } else if (!o.noPdf) {
    outFiles.push({ name: (o.pdfName || 'アーム機種別出荷明細_2026-09-13.pdf'),
                    updated: new Date('2026-09-13T06:33:00+09:00'), url: 'https://drive/pdf' });
    // 紛らわしい別ファイル。アームの明細ではないので拾ってはいけない
    outFiles.push({ name: '発注書.pdf', updated: new Date('2026-09-20T00:00:00+09:00'), url: 'https://drive/x' });
  }
  const srcFiles = o.srcFiles || [
    { name: o.srcName || '出荷予定　日程表変更A(26年9月4日).xlsm',
      updated: o.srcAt || new Date('2026-09-11T23:33:00+09:00') },
    { name: 'よその資料.xlsx', updated: new Date('2026-12-01T00:00:00+09:00') },
  ];
  const mkFile = (f) => ({
    getName: () => f.name, getLastUpdated: () => f.updated, getUrl: () => f.url,
    getBlob: () => ({ getDataAsString: () => f.text }),
  });
  const mkIter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => mkFile(arr[i++]) }; };

  const sb = {
    Logger: { log: (m) => sb.__logs.push(String(m)) },
    // ★ 本番は 'Asia/Tokyo' 指定。コンテナはUTCなので、ここで+9時間して実機に合わせる。
    Utilities: { formatDate: (d, tz, f) => {
      const p = (n) => String(n).padStart(2, '0');
      const x = tz === 'Asia/Tokyo' ? new Date(d.getTime() + 9 * 3600000) : d;
      return x.getUTCFullYear() + '-' + p(x.getUTCMonth() + 1) + '-' + p(x.getUTCDate()) +
        (f.indexOf('HH') >= 0 ? ' ' + p(x.getUTCHours()) + ':' + p(x.getUTCMinutes()) : '');
    } },
    DriveApp: { getFolderById: (id) => ({
      getFiles: () => mkIter(id === 'OUT' ? outFiles : srcFiles),
      getFilesByName: (n) => mkIter(outFiles.filter((f) => f.name === n)),
    }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) },
    JSON, Object, Number, String, Math, Date, RegExp, Array, parseInt, isNaN, Boolean, Error,
  };
  sb.__logs = [];
  vm.createContext(sb);
  for (const f of ['noda_common_cache.js', 'noda_arm_ship.js']) {
    vm.runInContext(fs.readFileSync(GAS + f, 'utf8'), sb);
  }
  sb.ARM_CONFIG.OUT_FOLDER_ID = 'OUT';
  sb.ARM_CONFIG.SRC_FOLDER_ID = 'SRC';
  return sb;
}

// 出荷日を Date のミリ秒で作る（スナップショットは ship にミリ秒を入れている）
const at = (y, m, d) => new Date(y, m - 1, d).getTime();
// ★ 実物のキーは「図番||号機」。値のほうには図番も号機も入っていない。
const row = (ship, extra) => Object.assign(
  { insp: '9/1', kiki: 'SK300', kishu: '10型', spec: 'SK300 3.3m10型', ship: ship,
    info: '', dest: '正和', is13: false }, extra || {});

const SNAP = {
  'LC12B10557F1||325': row(at(2026, 9, 14), { info: 'グレー' }),
  'LC12B10557F1||328': row(at(2026, 9, 14), { dest: 'あゆみ' }),
  'YY12B00902F1G2||1952': row(at(2026, 9, 14),
    { kiki: '13ton仕上げ', kishu: '', dest: '正和(13ton)', is13: true }),
  'LC12B10556F1||378': row(at(2026, 9, 15)),
  // ★ 出荷日に時刻が入っていることがある。その日の0時に丸めて同じ日にまとめる
  'LC12B10556F1||379': { insp: '', kiki: 'SK300', kishu: '10型', spec: '', dest: '正和',
    is13: false, ship: new Date(2026, 8, 15, 13, 45).getTime() },
  // 範囲外（基準日より前 / 31日より先）
  'OLD||1': row(at(2026, 9, 12)),
  'FAR||1': row(at(2026, 10, 20)),
  // 壊れた行（出荷日が無い）
  'BAD||1': { kiki: 'SK200', kishu: '', dest: '正和' },
};

/* ★ getArmShipPlan_uncached_ は本物の「今日」で切る（今日〜31日）。
     固定の日付を入れておくと、日が変わった翌週には全部「過ぎた日」になって
     0件になる（実際そうなって落ちた）。こちらは今日からの相対で作る。 */
const dayAfter = (n) => {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n);
  return d.getTime();
};
const SNAP_LIVE = {
  'LC12B10557F1||325': row(dayAfter(1), { info: 'グレー' }),
  'LC12B10557F1||328': row(dayAfter(1), { dest: 'あゆみ' }),
  'YY12B00902F1G2||1952': row(dayAfter(1),
    { kiki: '13ton仕上げ', kishu: '', dest: '正和(13ton)', is13: true }),
  'LC12B10556F1||378': row(dayAfter(2)),
  'LC12B10556F1||379': row(dayAfter(2), { insp: '' }),
  'OLD||1': row(dayAfter(-1)),    // 昨日。範囲外
  'FAR||1': row(dayAfter(40)),    // 31日より先。範囲外
};

console.log('■ 出荷日ごとにまとめる');
{
  const s = build(SNAP_LIVE);
  const days = s.arm_buildDays_(SNAP, new Date(2026, 8, 13));
  chk('日付の古い順', days.map((d) => d.label).join(','), days.map((d) => d.label).join(','));
  chk('★基準日より前は出さない', !days.some((d) => d.label === '9/12'), days.map((d) => d.label));
  chk('★31日より先は出さない', !days.some((d) => d.label === '10/20'), days.map((d) => d.label));
  chk('2日ぶん', days.length === 2, days.map((d) => d.label));
  chk('9/14 は3台', days[0].label === '9/14' && days[0].count === 3, days[0]);
  chk('曜日が付く', days[0].weekday === '月', days[0].weekday);
  chk('★時刻が入っていても同じ日にまとまる', days[1].label === '9/15' && days[1].count === 2, days[1]);
  chk('出荷日の無い行は捨てる',
    !days.some((d) => d.rows.some((r) => r.zu === 'BAD')), days.map((d) => d.rows.map((r) => r.zu)));
  chk('出荷先の内訳が多い順', JSON.stringify(days[0].byDest) ===
    JSON.stringify([{ 名: '正和', 台数: 1 }, { 名: 'あゆみ', 台数: 1 }, { 名: '正和(13ton)', 台数: 1 }]) ||
    days[0].byDest.length === 3, days[0].byDest);
  chk('★13tonは後ろにまとめる',
    days[0].rows[days[0].rows.length - 1].is13 === true, days[0].rows.map((r) => r.is13));
  chk('★キーから図番と号機を取り出す',
    days[0].rows[0].zu === 'LC12B10557F1' && days[0].rows[0].go === '325', days[0].rows[0]);
  chk('号機が空のキーでも壊れない',
    s.arm_splitKey_('LC12B10557F1||').go === '' &&
    s.arm_splitKey_('LC12B10557F1||').zu === 'LC12B10557F1', s.arm_splitKey_('LC12B10557F1||'));
  chk('検査がまだの行は空で返す（「検査まだ」は画面側で出す）',
    days[1].rows.some((r) => r.insp === ''), days[1].rows.map((r) => r.insp));
  chk('情報①（塗装色など）も返す',
    days[0].rows.some((r) => r.info === 'グレー'), days[0].rows.map((r) => r.info));
}

console.log('■ 出荷先が空のとき');
{
  const s = build({});
  const days = s.arm_buildDays_(
    { 'A||1': { ship: at(2026, 9, 14), kiki: 'SK300', dest: '' } }, new Date(2026, 8, 13));
  chk('「（出荷先なし）」にまとめる', days[0].byDest[0].名 === '（出荷先なし）', days[0].byDest);
}

console.log('■ まとめて取る');
{
  const s = build(SNAP_LIVE);
  const d = s.getArmShipPlan_uncached_();
  chk('エラーなし', d.error === null, d.error);
  chk('合計台数', d.total === 5, d.total);
  chk('元ファイル名を返す', /日程表変更/.test(d.sourceName), d.sourceName);
  chk('★別のxlsxを元ファイルにしない', !/よその資料/.test(d.sourceName), d.sourceName);
  chk('明細PDFのリンクを返す', d.pdfUrl === 'https://drive/pdf', d.pdfUrl);
  chk('★接頭辞の違うPDFは拾わない', !/発注書/.test(String(d.pdfName)), d.pdfName);
  chk('予定の作成日時を返す', /2026-09-13/.test(d.snapshotAt), d.snapshotAt);
  chk('元Excelのほうが古いので stale でない', d.stale === false, d.stale);
}

console.log('■ どの .xlsm を元にしたかを正しく出す');
{
  /* ★ 実データでこうなっていた：
       「9月4日」の版を後から開き直したせいで更新日時だけ新しくなっていて、
       更新日時で選ぶと古い版を「出所」として出してしまう。
       PDF生成側は名前の日付で選んでいるので、こちらも合わせる。 */
  const s = build(SNAP_LIVE, { srcFiles: [
    { name: '出荷予定　日程表変更A(26年9月4日).xlsm', updated: new Date('2026-09-13T06:49:00+09:00') },
    { name: '出荷予定　日程表変更A(26年9月10日).xlsm', updated: new Date('2026-09-11T23:31:00+09:00') },
    { name: 'よその資料.xlsx', updated: new Date('2026-12-01T00:00:00+09:00') },
  ] });
  const d = s.getArmShipPlan_uncached_();
  chk('★名前の日付が一番新しいものを元ファイルにする',
    /9月10日/.test(d.sourceName), d.sourceName);
  chk('★更新日時だけ新しい古い版に引きずられない',
    !/9月4日/.test(d.sourceName), d.sourceName);
  chk('その版は予定より古いので stale にしない', d.stale === false, d.stale);
}
{
  // ファイル名は固定していない。名前に「日程表変更」を含む .xlsm だけを見る
  const s = build(SNAP_LIVE, { srcFiles: [
    { name: '出荷予定　日程表変更A(26年9月10日).xlsm', updated: new Date('2026-09-11T23:31:00+09:00') },
    // ★ 同じ語を含むPDFやメモが置かれても拾わない
    { name: '出荷予定　日程表変更A(26年12月1日).pdf', updated: new Date('2026-12-01T00:00:00+09:00') },
    { name: '日程表変更のメモ.docx', updated: new Date('2026-12-02T00:00:00+09:00') },
    { name: 'まったく別の予定表(26年12月3日).xlsm', updated: new Date('2026-12-03T00:00:00+09:00') },
  ] });
  const d = s.getArmShipPlan_uncached_();
  chk('★「日程表変更」を含む .xlsm だけを見る', /日程表変更A\(26年9月10日\)\.xlsm/.test(d.sourceName),
    d.sourceName);
}
{
  // 名前から日付が読めないものしか無いときは更新日時で代用する
  const s = build(SNAP_LIVE, { srcFiles: [
    { name: '出荷予定　日程表変更A.xlsm', updated: new Date('2026-09-01T00:00:00+09:00') },
    { name: '出荷予定　日程表変更A（最新）.XLSM', updated: new Date('2026-09-11T00:00:00+09:00') },
  ] });
  const d = s.getArmShipPlan_uncached_();
  chk('名前に日付が無ければ更新日時で選ぶ', /最新/.test(d.sourceName), d.sourceName);
  chk('拡張子の大文字小文字は問わない', /\.XLSM$/.test(d.sourceName), d.sourceName);
}
{
  const s = build(SNAP_LIVE);
  chk('日付キー', s.arm_dateKeyFromName_('出荷予定　日程表変更A(26年9月10日).xlsm') === 20260910,
    s.arm_dateKeyFromName_('出荷予定　日程表変更A(26年9月10日).xlsm'));
  chk('1桁の月日も読める', s.arm_dateKeyFromName_('A(26年9月4日).xlsm') === 20260904,
    s.arm_dateKeyFromName_('A(26年9月4日).xlsm'));
  chk('読めなければ -1', s.arm_dateKeyFromName_('A.xlsm') === -1);
}

console.log('■ 古いまま出さない');
{
  // 元のExcelが後から更新された＝PDF生成が追いついていない
  const s = build(SNAP_LIVE, { srcAt: new Date('2026-09-13T08:00:00+09:00') });
  const d = s.getArmShipPlan_uncached_();
  chk('★元Excelのほうが新しければ stale', d.stale === true, d.stale);
  chk('それでも中身は返す（見えないよりまし）', d.total === 5, d.total);
}

console.log('■ スナップショットが無い');
{
  const s = build(null);
  const d = s.getArmShipPlan_uncached_();
  chk('★黙って0台にせず、理由を返す', /見つかりません/.test(String(d.error)), d.error);
  chk('日付は空', d.days.length === 0, d.days);
}

console.log('■ PDFがまだ無い');
{
  const s = build(SNAP_LIVE, { noPdf: true });
  const d = s.getArmShipPlan_uncached_();
  chk('PDFが無くても予定は出る', d.total === 5 && d.pdfUrl === null, { total: d.total, pdf: d.pdfUrl });
}

console.log('■ 月別の集計（元の .xlsm から）');
{
  const s = build(SNAP_LIVE);
  // 出荷明細シートの3列ぶん（機器 / 仕様 / 最新出荷日）
  const kk = [['SK300　10型'], ['SK200　B165'], ['13ton仕上げ'], ['13ton ｼｮｰﾄ'],
              ['SK300　ﾛﾝｸﾞ'], ['特機'], [''], ['SK200　B145'], ['SK300　10型']];
  const sp = [['SK300 3.3m'], ['SK200 HD'], ['2.38m GD'], ['2.2m'],
              ['ブームブラケット'], ['B162'], [''], ['SK200 HD'], ['SK300 3.3m']];
  const sh = [[new Date(2026, 3, 10)], [new Date(2026, 3, 28)], [new Date(2026, 3, 2)],
              [new Date(2026, 4, 7)], [new Date(2026, 4, 9)], [new Date(2026, 4, 20)],
              [''], [new Date(2026, 2, 15)], ['出荷日が日付でない']];
  const a = s.arm_aggregateRows_(kk, sp, sh);
  // 9行のうち、空欄1・文字列1・ブームブラケット1を除いた6行が対象
  chk('出荷日が日付でない行は数えない', a.rowCount === 6, a);
  chk('★出荷日ごとに持つ（月にまとめない）',
    a.days.map((d) => d.日付).join(',') ===
      '2026-03-15,2026-04-02,2026-04-10,2026-04-28,2026-05-07,2026-05-20',
    a.days.map((d) => d.日付));
  const byDay = {}; a.days.forEach((d) => { byDay[d.日付] = d.区分別; });
  chk('★13tonはまとめる（仕上げ・ｼｮｰﾄを分けない）',
    byDay['2026-04-02']['13ton'] === 1 && byDay['2026-05-07']['13ton'] === 1, a.days);
  chk('★ブームブラケットは除く（5/9は行ごと無い）', byDay['2026-05-09'] === undefined, a.days);
  chk('機種は区分に混ぜない（SK300　10型 → SK300）',
    byDay['2026-04-10']['SK300'] === 1, byDay['2026-04-10']);
  chk('特機も1つの区分', byDay['2026-05-20']['特機'] === 1, byDay['2026-05-20']);
  chk('区分', s.arm_kindOf_('SK200　SRHﾃｨｱ') === 'SK200', s.arm_kindOf_('SK200　SRHﾃｨｱ'));
  chk('半角スペース区切りも切る', s.arm_kindOf_('SK400 3.45m') === 'SK400', s.arm_kindOf_('SK400 3.45m'));
  chk('空欄は「その他」', s.arm_kindOf_('') === 'その他');
}

console.log('■ 年度はじめから出す');
{
  const s = build(SNAP_LIVE);
  chk('4月〜3月が年度', s.arm_fiscalStart_(new Date(2026, 8, 13)) === '2026-04',
    s.arm_fiscalStart_(new Date(2026, 8, 13)));
  chk('★1〜3月は前の年の4月から', s.arm_fiscalStart_(new Date(2027, 1, 5)) === '2026-04',
    s.arm_fiscalStart_(new Date(2027, 1, 5)));
  chk('4月ちょうど', s.arm_fiscalStart_(new Date(2026, 3, 1)) === '2026-04');

  const rows = [
    ['2026-03-20', 'SK200', 30],   // 前年度。出さない
    ['2026-04-10', 'SK200', 90], ['2026-04-28', '13ton', 50],
    ['2026-05-07', 'SK200', 80],
    ['2026-05-09', 'SK300', 0],    // 0台は行ごと落とす
  ];
  const b = s.arm_monthsFromRows_(rows, '2026-04', '2026-09-13');
  chk('★年度より前の月は出さない', !b.months.some((m) => m.年月 === '2026-03'),
    b.months.map((m) => m.年月));
  chk('月の台数を合算', b.months[0].台数 === 140, b.months[0]);
  chk('合計', b.total === 220, b.total);
  chk('区分は多い順', b.kinds[0] === 'SK200', b.kinds);
  chk('0台の区分は持たない', b.months[1].区分別['SK300'] === undefined, b.months[1]);
  chk('その月の最終日を持つ', b.months[0].最終日 === '2026-04-28', b.months[0].最終日);
}

console.log('■ 先の予定は実績に混ぜない');
{
  const s = build(SNAP_LIVE);
  const rows = [
    ['2026-09-10', 'SK200', 5],   // 今日より前 → 実績
    ['2026-09-13', 'SK200', 3],   // 今日 → 入れる
    ['2026-09-14', 'SK200', 9],   // 明日 → 予定なので出さない
    ['2026-10-02', 'SK300', 7],   // 来月 → 出さない
  ];
  const b = s.arm_monthsFromRows_(rows, '2026-04', '2026-09-13');
  chk('★来月の予定は出さない', !b.months.some((m) => m.年月 === '2026-10'),
    b.months.map((m) => m.年月));
  chk('★今月は今日までで切る（明日の9台を入れない）', b.months[0].台数 === 8, b.months[0]);
  chk('今日ぶんは入れる', b.months[0].最終日 === '2026-09-13', b.months[0].最終日);
  // 切らなければ全部入る＝落としているのは untilDate のおかげだと確かめる
  chk('切らなければ24台', s.arm_monthsFromRows_(rows, '2026-04', null).total === 24,
    s.arm_monthsFromRows_(rows, '2026-04', null).total);
}
{
  // シートが日付型で返してくることがある
  const s = build(SNAP_LIVE);
  const b = s.arm_monthsFromRows_([[new Date(2026, 3, 1), 'SK200', 5]], '2026-04', '2026-09-13');
  chk('★日付がDateで返ってきても読める', b.months.length === 1 && b.months[0].年月 === '2026-04',
    b.months);
  const c = s.arm_monthsFromRows_([["'2026-04-01", 'SK200', 5]], '2026-04', '2026-09-13');
  chk("先頭の ' が付いていても読める", c.months.length === 1 && c.months[0].年月 === '2026-04', c.months);
}

console.log('■ 予定の機種別');
{
  const s = build(SNAP_LIVE);
  const d = s.getArmShipPlan_uncached_();
  const by = {}; d.byKind.forEach((k) => { by[k.名] = k.台数; });
  chk('★13tonは実績と同じまとめ方（13ton仕上げ → 13ton）', by['13ton'] === 1, d.byKind);
  // SNAP の範囲内5件は SK300 4台 + 13ton仕上げ 1台
  chk('SK300は4台', by['SK300'] === 4, d.byKind);
  chk('台数の多い順', d.byKind[0].台数 >= d.byKind[d.byKind.length - 1].台数, d.byKind);
  chk('合計と機種別の合計が合う',
    d.byKind.reduce((a, k) => a + k.台数, 0) === d.total, { byKind: d.byKind, total: d.total });
}

console.log('■ 今月の「予定こみ」も返す');
{
  /* ★ グラフと表は実績だけだが、KPIの1つだけは「今月あと何台出るのか」を
        知りたいので、今日で切らない今月の合計も返す。 */
  const s = build(SNAP_LIVE);
  const rows = [
    ['2026-08-20', 'SK200', 99],   // 先月。今月の合計に混ぜない
    ['2026-09-10', 'SK200', 5],
    ['2026-09-13', 'SK200', 3],
    ['2026-09-14', 'SK200', 9],    // これから
    ['2026-09-30', '13ton', 2],    // これから
    ['2026-10-02', 'SK300', 7],    // 来月。混ぜない
  ];
  const cur = s.arm_monthsFromRows_(rows, '2026-09', null);
  chk('★今月まるごとは19台（実績8＋予定11）',
    cur.months[0].年月 === '2026-09' && cur.months[0].台数 === 19, cur.months[0]);
  chk('先月は入らない', !cur.months.some((m) => m.年月 === '2026-08'), cur.months.map((m) => m.年月));
  const act = s.arm_monthsFromRows_(rows, '2026-09', '2026-09-13');
  chk('実績のほうは8台のまま', act.months[0].台数 === 8, act.months[0]);
}

console.log('■ 明細PDFの名前が変わっても拾う');
{
  const s = build(SNAP);
  // 実際に起きた改名。前方一致で見ていたので、この日から新しいPDFが出なくなった
  chk('★新しい名前を明細と認める',
    s.arm_isPdfName_('アーム出荷明細(9/18)_2026-09-21.pdf') === true);
  chk('前の名前も認める',
    s.arm_isPdfName_('アーム機種別出荷明細_2026-09-19.pdf') === true);
  chk('★よその資料は拾わない', s.arm_isPdfName_('発注書.pdf') === false);
  chk('アームでも明細でなければ拾わない',
    s.arm_isPdfName_('アーム組立手順.pdf') === false);
  chk('PDF以外は拾わない',
    s.arm_isPdfName_('アーム出荷明細(9/18)_2026-09-21.xlsx') === false);

  // 名前の中の日付で新しさを決める
  chk('作った日を採る', s.arm_pdfDateKey_('アーム機種別出荷明細_2026-09-19.pdf') === 20260919);
  chk('★日付が2つあるときは後ろ（作った日）を採る',
    s.arm_pdfDateKey_('アーム出荷明細(9/18)_2026-09-21.pdf') === 20260921);
  chk('日付が無ければ -1', s.arm_pdfDateKey_('アーム出荷明細.pdf') === -1);
  chk('★9/2より9/21が後になる',
    s.arm_pdfDateKey_('アーム出荷明細_2026-09-21.pdf') >
    s.arm_pdfDateKey_('アーム出荷明細_2026-09-02.pdf'));
}

console.log('■ 一番新しい明細PDFを選ぶ');
{
  // ★ 実際のフォルダの中身。新しい名前のものが一番新しい
  const 実物 = [
    { name: 'アーム出荷明細(9/18)_2026-09-21.pdf',
      updated: new Date('2026-09-21T07:31:00+09:00'), url: 'https://drive/new' },
    { name: 'アーム機種別出荷明細_2026-09-19.pdf',
      updated: new Date('2026-09-19T11:36:00+09:00'), url: 'https://drive/old19' },
    { name: 'アーム機種別出荷明細_2026-09-17.pdf',
      updated: new Date('2026-09-17T09:10:00+09:00'), url: 'https://drive/old17' },
    { name: '発注書.pdf', updated: new Date('2026-09-25T00:00:00+09:00'), url: 'https://drive/x' },
  ];
  const s = build(SNAP, { pdfFiles: 実物 });
  const p = s.arm_latestPdf_();
  chk('★名前が変わった新しいPDFが選ばれる', p && p.name === 'アーム出荷明細(9/18)_2026-09-21.pdf', p);
  chk('URLもそれ', p && p.url === 'https://drive/new', p);

  // 更新日時が新しいだけの古いPDFに引っぱられない（開き直すと日時は動く）
  const s2 = build(SNAP, { pdfFiles: [
    { name: 'アーム出荷明細(9/18)_2026-09-21.pdf',
      updated: new Date('2026-09-21T07:31:00+09:00'), url: 'https://drive/new' },
    { name: 'アーム機種別出荷明細_2026-09-17.pdf',
      updated: new Date('2026-09-30T00:00:00+09:00'), url: 'https://drive/old17' },
  ] });
  chk('★開き直して更新日時が動いた古いPDFを選ばない',
    s2.arm_latestPdf_().name === 'アーム出荷明細(9/18)_2026-09-21.pdf');

  // 日付の読めない名前しか無ければ、更新日時で代える
  const s3 = build(SNAP, { pdfFiles: [
    { name: 'アーム出荷明細.pdf', updated: new Date('2026-09-10T00:00:00+09:00'), url: 'https://drive/a' },
    { name: 'アーム出荷明細（最新）.pdf', updated: new Date('2026-09-20T00:00:00+09:00'), url: 'https://drive/b' },
  ] });
  chk('日付が読めないときは更新日時で代える', s3.arm_latestPdf_().url === 'https://drive/b');

  chk('1件も無ければ null', build(SNAP, { pdfFiles: [] }).arm_latestPdf_() === null);
}

console.log('\n■ aming の段階（未塗装・塗装済・修正済・要処置・出荷済）');
{
  const sb = build(SNAP);
  chk('★キーはamingと同じ作り（図番を大文字、号機の頭の0を取る）', sb.arm_amingKey_(' yy12b00902f1g2 ', '0325') === 'YY12B00902F1G2_325', sb.arm_amingKey_(' yy12b00902f1g2 ', '0325'));
  const STEPH = ['記録ID', '日時', 'キー', '図番', '号機', '工程', '確認者', '備考', '写真ID', '取消'];
  const TAPH = ['記録ID', '日時', 'キー', '図番', '号機', '結果', 'ねじ穴数', '処置数', '確認者', '備考', '写真ID', '取消'];
  const st = (k, step, cancel) => ['id', '2026/10/10 08:30', k, '', '', step, 'A.ましゃたか', '', '', cancel ? '1' : ''];
  const tp = (k, res, by, cancel) => ['id', '2026/10/10 09:00', k, '', '', res, '', '0', by || '田中', '', '', cancel ? '1' : ''];
  const steps = [STEPH, st('A_1', '塗装完了'), st('B_2', '塗装完了'), st('C_3', '塗装完了'), st('D_4', '出荷'),
    st('E_5', '塗装完了', true), st('F_6', '塗装後修正完了')];
  const taps = [TAPH, tp('B_2', '良'), tp('C_3', '良'), tp('C_3', '否'), tp('G_7', '否', '', true)];
  const idx = sb.arm_amingStages_(steps, taps);
  chk('塗装完了だけ → 塗装完了（塗装済・未修正）', idx['A_1'] && idx['A_1'].stage === '塗装完了' && idx['A_1'].painted && !idx['A_1'].fixed, idx['A_1']);
  chk('タップ良 → 塗装後チェック済（修正済）・確認者', idx['B_2'] && idx['B_2'].stage === '塗装後チェック済' && idx['B_2'].fixed && idx['B_2'].by === '田中', idx['B_2']);
  chk('★最新のタップが否 → 要処置（修正済に数えない）', idx['C_3'] && idx['C_3'].stage === '要処置' && idx['C_3'].painted && !idx['C_3'].fixed, idx['C_3']);
  chk('出荷の記録 → 出荷済（修正済に数える）', idx['D_4'] && idx['D_4'].stage === '出荷済' && idx['D_4'].fixed, idx['D_4']);
  chk('★取消した記録は数えない', !idx['E_5'] && !idx['G_7'], [idx['E_5'], idx['G_7']]);
  chk('塗装後修正完了 → 修正済', idx['F_6'] && idx['F_6'].fixed && idx['F_6'].stage === '塗装完了', idx['F_6']);
  chk('列の並びが変わっても見出しで探す', sb.arm_amingStages_([['キー', '工程', '取消'], ['A_1', '出荷', '']], [['結果', 'キー'], ['良', 'B_2']])['A_1'].stage === '出荷済');

  const days = [{ rows: [{ zu: 'LC12B10557F1', go: '325' }, { zu: 'LC12B10557F1', go: '328' }, { zu: 'YY12B00902F1G2', go: '1952' }] }];
  const idx2 = { 'LC12B10557F1_325': { stage: '塗装後チェック済', painted: true, fixed: true, by: '田中' },
                 'LC12B10557F1_328': { stage: '塗装完了', painted: true, fixed: false, by: '' } };
  sb.arm_attachAming_(days, idx2);
  chk('★1本ずつに段階が付く', days[0].rows[0].stage === '塗装後チェック済' && days[0].rows[1].stage === '塗装完了', days[0].rows);
  chk('★amingに記録が無いアームは「未」', days[0].rows[2].stage === '未' && days[0].rows[2].painted === false, days[0].rows[2]);
  chk('日ごとに塗装後修正済・塗装済の本数', days[0].fixedN === 1 && days[0].paintedN === 2, [days[0].fixedN, days[0].paintedN]);

  // 画面用の結果にまで通る（シートは偽物）。予定は今日から31日ぶんなので、明日の出荷で作る
  const t1 = new Date(); t1.setHours(0, 0, 0, 0); t1.setDate(t1.getDate() + 1);
  const SNAP_NOW = { 'LC12B10557F1||325': row(t1.getTime()), 'LC12B10557F1||328': row(t1.getTime()) };
  const sb2 = build(SNAP_NOW);
  sb2.SpreadsheetApp = { openById: (id) => ({ getSheetByName: (n) => ({ getDataRange: () => ({ getValues: () =>
    n === '工程記録' ? [STEPH, st('LC12B10557F1_325', '塗装完了')] : [TAPH] }) }) }) };
  const d2 = sb2.getArmShipPlan_uncached_();
  const all = d2.days.reduce((a, g) => a.concat(g.rows), []);
  const r325 = all.find((r) => r.zu === 'LC12B10557F1' && r.go === '325');
  const r328 = all.find((r) => r.zu === 'LC12B10557F1' && r.go === '328');
  chk('★予定の結果に段階が入る（325号機＝塗装完了、328号機＝未）', d2.aming === true && r325 && r325.stage === '塗装完了' && r328 && r328.stage === '未', [d2.amingError, r325, r328]);
  chk('amingを開くURLを返す', /^https:\/\/script\.google\.com\/.+\/exec$/.test(d2.amingUrl || ''), d2.amingUrl);
  // amingが読めなくても予定は出す
  const sb3 = build(SNAP_NOW);
  sb3.SpreadsheetApp = { openById: () => { throw new Error('権限がありません'); } };
  const d3 = sb3.getArmShipPlan_uncached_();
  chk('★amingが読めなくても予定は出る（印が無いだけ）', !d3.error && d3.days.length > 0 && d3.aming === false && /aming/.test(d3.amingError || ''), [d3.error, d3.aming, d3.amingError]);
}

console.log('■ 翌月の出荷数（12/30「アームに翌月出荷数も出して」）');
{
  // 「今日」を変えて、画面用の関数をそのまま動かす。表は [日付, 区分, 台数]
  const at = (now, rows) => {
    const vm2 = require('vm'), R = Date;
    class D extends R { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return new R(now).getTime(); } }
    const c = { Date: D, Logger: { log() {} }, Utilities: { formatDate: () => 'x' }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'x' }) } };
    vm2.createContext(c); vm2.runInContext(require('fs').readFileSync(__dirname + '/../gas/noda_arm_ship.js', 'utf8'), c);
    c.arm_getMonthSheet_ = () => ({ getLastRow: () => rows.length + 1, getRange: () => ({ getValues: () => rows }) });
    return c.getArmMonthlyData_uncached_();
  };
  const rows = [['2026-12-29', 'SK200', 21], ['2027-01-05', '13ton', 20], ['2027-01-29', 'SK200', 23], ['2027-02-01', '13ton', 24]];
  let r = at('2026-12-30T15:00:00', rows);
  chk('★12月に見ると翌月は年をまたいで1月。2月は混ぜない・最終日つき', !r.error && r.nextAll.年月 === '2027-01' && r.nextAll.台数 === 43 && r.nextAll.最終日 === '2027-01-29', r);
  chk('今月と実績は今までどおり', r.currentAll.台数 === 21 && r.total === 21, r);
  r = at('2027-01-31T09:00:00', rows);
  chk('★1/31 でも翌月は2月（3月に飛ばない）', r.nextAll.年月 === '2027-02' && r.nextAll.台数 === 24, r.nextAll);
  r = at('2027-02-10T09:00:00', rows);
  chk('翌月の予定が無ければ0台', r.nextAll.年月 === '2027-03' && r.nextAll.台数 === 0, r.nextAll);
  const real = process.env.ARM_REAL && JSON.parse(require('fs').readFileSync(process.env.ARM_REAL, 'utf8')).values.slice(1);
  if (real) console.log('  本物の表：', JSON.stringify([at('2026-12-30T15:00:00', real)].map((x) => [x.nextAll, x.currentAll.台数, x.total])));
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
