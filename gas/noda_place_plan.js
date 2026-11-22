/**
 * 野田組 業務ダッシュボード — 置場の予定（前もって置場を決めておく）
 * ------------------------------------------------------------------
 * ★ 2026/11/19 落合さん「前もって置場の番号を指定できるようにしたい」（両方）：
 *   ・いつもの置場：サイズ・区分ごと（20kg満タン・20kgバラ・50kg・30kg）
 *   ・成績表ごと：重量転記アプリの成績表（100本。例 HXR10001）ごと。20kgは満タン・バラ別。いつもの置場より優先
 *   ・番号で決める（11/22 落合さんのボードの書き方「822.823.824.825 → 大型工北ス」）：容器番号の上3桁（100本の組）の範囲。
 *     まだ入力していない先の番号も決められる。成績表ごと → 番号 → いつもの置場 の順
 *   成績表の入力が終わってロットができたとき（syncWeightLog）、決めてある置場に自動で「置場に置く」（placeProdLot）。
 *   状態は生産・未受検のまま（受検済は2営業日、入庫済は「◯◯ に入庫」）。
 *   置場容量のスプレッドシートのシート「置場の予定」：キー・置場番号・更新日時・更新者。
 *     キー：「いつも|20kg|満タン」「いつも|20kg|バラ」「いつも|50kg|」「いつも|30kg|」／「HXR10001|満タン」「HEP86001|」
 *
 * 名前の衝突に注意：内部関数はすべて plplan_ 接頭辞。
 */

var PLPLAN_CONFIG = {
  SHEET: '置場の予定',
  HEADERS: ['キー', '置場番号', '更新日時', '更新者'],
  // いつもの置場の並び（画面の順）
  DEFAULTS: [['20kg', '満タン'], ['20kg', 'バラ'], ['50kg', ''], ['30kg', '']],
  // 最初に入れておくいつもの置場（11/2 落合さん「マンタンは15に置いて」）
  SEED: { 'いつも|20kg|満タン': '15' }
};

/* キー（純関数） */
function plplan_key_(owner, size, part) {
  return owner === 'いつも' ? 'いつも|' + size + '|' + (part || '') : String(owner).toUpperCase() + '|' + (part || '');
}

/* 置場を選ぶ（純関数）。成績表ごと → 番号で決めた置場 → いつもの置場 の順。決めていなければ ''
 * startNo：ロットの最初の容器番号（番号で決めた置場を見るのに使う） */
function plplan_pick_(map, wlotId, size, part, startNo) {
  map = map || {};
  var w = wlotId ? map[plplan_key_(wlotId, size, part)] : '';
  if (w) return String(w);
  var r = plplan_pickRange_(map, size, part, startNo);
  if (r) return r.no;
  var d = map[plplan_key_('いつも', size, part)];
  return d ? String(d) : '';
}

/* ★ 11/22 落合さんのボード（「822.823.824.825 → 大型工北ス」）と同じ書き方：番号（容器番号の上3桁＝100本の組）の範囲で置場を決める。
 * キー「番号|50kg|822-830|」（20kg は「番号|20kg|81-85|満タン」。区分が空なら満タン・バラ両方）。
 * 組の番号 = floor((容器番号-1)/100) を 1000 で割った余り（82201〜82300 → 822、07701〜07800 → 77） */
function plplan_group_(no) {
  var n = Number(no);
  if (!isFinite(n) || n < 1) return -1;
  return Math.floor((n - 1) / 100) % 1000;
}
function plplan_rangeKey_(size, lo, hi, part) {
  return '番号|' + size + '|' + Number(lo) + '-' + Number(hi) + '|' + (part || '');
}
/* キー → { size, lo, hi, part }（番号のキーでなければ null） */
function plplan_parseRange_(key) {
  var m = /^番号\|(\d+kg)\|(\d{1,3})-(\d{1,3})\|(満タン|バラ)?$/.exec(String(key || ''));
  if (!m) return null;
  var lo = Number(m[2]), hi = Number(m[3]);
  if (lo > hi) return null;
  return { size: m[1], lo: lo, hi: hi, part: m[4] || '' };
}
/* 番号で決めた置場の一覧（純関数）。サイズ・番号の順 */
function plplan_ranges_(map) {
  var out = [];
  Object.keys(map || {}).forEach(function (k) {
    var r = plplan_parseRange_(k);
    if (r) out.push({ key: k, size: r.size, lo: r.lo, hi: r.hi, part: r.part, no: String(map[k]) });
  });
  return out.sort(function (a, b) { return a.size < b.size ? -1 : a.size > b.size ? 1 : a.lo - b.lo || a.hi - b.hi; });
}
/* 番号の範囲に入るもの（純関数）。区分が合うもの → 範囲のせまいもの が先 */
function plplan_pickRange_(map, size, part, startNo) {
  var g = plplan_group_(startNo);
  if (g < 0) return null;
  var hit = plplan_ranges_(map).filter(function (r) {
    return r.size === size && r.lo <= g && g <= r.hi && (!r.part || r.part === (part || ''));
  }).sort(function (a, b) { return (a.part ? 0 : 1) - (b.part ? 0 : 1) || (a.hi - a.lo) - (b.hi - b.lo); });
  return hit[0] || null;
}

/* シートの行 → { キー: 置場番号 }（純関数） */
function plplan_mapFrom_(values) {
  var out = {};
  (values || []).forEach(function (r) {
    var k = String(r[0] == null ? '' : r[0]).trim(), no = String(r[1] == null ? '' : r[1]).trim().replace(/^'/, '');
    if (k && no) out[k] = no;
  });
  return out;
}

function plplan_sheet_() {
  var ss = yardGetSpreadsheet_();
  var sh = ss.getSheetByName(PLPLAN_CONFIG.SHEET);
  if (!sh) {
    sh = ss.insertSheet(PLPLAN_CONFIG.SHEET);
    sh.getRange(1, 1, 1, PLPLAN_CONFIG.HEADERS.length).setValues([PLPLAN_CONFIG.HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    var seed = Object.keys(PLPLAN_CONFIG.SEED).map(function (k) { return [k, "'" + PLPLAN_CONFIG.SEED[k], now, '（最初の設定）']; });
    if (seed.length) sh.getRange(2, 1, seed.length, PLPLAN_CONFIG.HEADERS.length).setValues(seed);
  }
  return sh;
}

function plplan_read_() {
  var sh = plplan_sheet_();
  if (sh.getLastRow() < 2) return {};
  return plplan_mapFrom_(sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues());
}

/* 画面用：いつもの置場・入力中の成績表とその予定 */
function getPlacePlan() {
  var out = { error: null, defaults: [], ranges: [], wlots: [], map: {} };
  try {
    var map = plplan_read_();
    out.map = map;
    out.ranges = plplan_ranges_(map);
    out.defaults = PLPLAN_CONFIG.DEFAULTS.map(function (d) { return { size: d[0], part: d[1], key: plplan_key_('いつも', d[0], d[1]), no: map[plplan_key_('いつも', d[0], d[1])] || '' }; });
    // 入力中の成績表（まだロットになっていないもの）。底黒・置場容量に列の無いサイズは出さない
    var wl = [];
    try { wl = wlog_wlots_(wlog_ss_()); } catch (e) { out.error = '重量転記アプリのロットが読めません：' + String(e && e.message || e); }
    out.wlots = plplan_pendingWlots_(wl, map);
  } catch (err) {
    out.error = String(err && err.message || err);
  }
  return out;
}

/* 入力中の成績表 → 画面の行（純関数）。新しい番号が上 */
function plplan_pendingWlots_(wlots, map) {
  return (wlots || []).filter(function (w) {
    return w.state === '入力中' && w.spec !== WLOG_CONFIG.SOKO && wlog_size_(w.kind);
  }).map(function (w) {
    var size = wlog_size_(w.kind), parts = size === '20kg' ? ['満タン', 'バラ'] : [''];
    return { id: w.id, pre: w.pre, a: w.a, b: w.b, width: w.width, kind: w.kind, size: size,
             parts: parts.map(function (p) { return { part: p, key: plplan_key_(w.id, size, p), no: (map || {})[plplan_key_(w.id, size, p)] || '',
                                                       def: plplan_pick_(map, '', size, p, w.a),
                                                       defFrom: plplan_pickRange_(map, size, p, w.a) ? '番号' : 'いつも' }; }) };
  }).sort(function (x, y) { return x.pre < y.pre ? -1 : x.pre > y.pre ? 1 : y.a - x.a; });
}

/* 画面から：予定を決める・消す。req = { key, no }（no が空なら消す） */
function setPlacePlan(req) {
  var key = String((req && req.key) || '').trim(), no = String((req && req.no) == null ? '' : req.no).trim();
  if (!key || !/^(いつも\|\d+kg\|(満タン|バラ)?|番号\|\d+kg\|\d{1,3}-\d{1,3}\|(満タン|バラ)?|[A-Z]{2,5}\d{3,6}(-底黒)?\|(満タン|バラ)?)$/.test(key)) return { error: '予定のキーがおかしいです', plan: null };
  if (/^番号/.test(key) && !plplan_parseRange_(key)) return { error: '番号の範囲がおかしいです（はじめ ≦ おわり、3けたまで）', plan: null };
  if (no && !lot_findLocation_(no)) return { error: '置場「' + no + '」が見つかりません', plan: null };
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sh = plplan_sheet_();
    var last = sh.getLastRow();
    var keys = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); }) : [];
    var i = keys.indexOf(key);
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    var who = (typeof lot_user_ === 'function' ? lot_user_() : '') || '';
    if (!no) {
      if (i >= 0) sh.deleteRow(i + 2);
    } else if (i >= 0) {
      sh.getRange(i + 2, 2, 1, 3).setValues([["'" + no, now, who]]);
    } else {
      sh.getRange(last + 1, 1, 1, 4).setValues([[key, "'" + no, now, who]]);
    }
  } finally {
    lock.releaseLock();
  }
  return getPlacePlan();
}
