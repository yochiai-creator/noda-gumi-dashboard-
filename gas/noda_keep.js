/**
 * 読み取りの控え：文書に変えて読んだPDFの中身を、シートに残して忘れないようにする（12/30）。
 *
 * ★ 12/30 落合さん「調べて軽くして」：キャッシュ（CacheService）は6時間で消えるので、作業指示一覧表 約50枚と計画表を
 *   6時間おき（朝いちばん・昼ごろ）にまとめて読み直していた（受注の作り直しが 13秒 → 118秒）。
 *   PDFの中身は変わらない（鍵にファイルの更新日時を入れてある）ので、実績スプレッドシートの「控え_…」タブ（隠してある）に残す。
 * ・読む順は キャッシュ → 控えのタブ（1回の実行で1度だけ読む）→ 無ければ呼んだ側が読む。
 * ・控えが読めない・書けないときも、今までどおり読み直すだけで動く。タブは消してもよい（読み直して作り直す）。
 * ・読み取り方（parse）を直したら、鍵の頭（shpdF3_ など）を変えること。変えないと前の読み取りが残り続ける。
 *
 * 名前の衝突に注意：内部関数はすべて keep_ 接頭辞。
 */
var KEEP_CONFIG = {
  PREFIX: '控え_',
  CELL: 40000,      // 1マスに入れる文字数（シートの上限は5万字）
  CELLS: 10,        // 1つの控えに使うマスの数（これを超えるものは残さない）
  MAX: { 一覧表: 250, 計画表: 8, 廃却: 300 }   // 種類ごとに残す数（新しいほうから）
};
var KEEP_MEMO_ = {};    // 種類 → { 鍵: 中身の文字 }（1回の実行の中だけ）
var KEEP_QUEUE_ = {};   // 種類 → [[鍵, 日時, 中身…]]（keep_flush_ でまとめて書く）

/* 中身の文字 → マスの配列（純関数）。長すぎたら null。
   頭に「|」を付ける（切れ目が ' や = で始まると、シートが字を落としたり式にしたりするため） */
function keep_cells_(s) {
  var out = [];
  for (var i = 0; i < s.length; i += KEEP_CONFIG.CELL) out.push('|' + s.slice(i, i + KEEP_CONFIG.CELL));
  if (!out.length || out.length > KEEP_CONFIG.CELLS) return null;
  while (out.length < KEEP_CONFIG.CELLS) out.push('');
  return out;
}
/* 行 → { 鍵: 中身の文字 }（純関数）。同じ鍵は下（新しい）ほう */
function keep_index_(rows) {
  var m = {};
  (rows || []).forEach(function (r) { if (r && r[0]) m[String(r[0])] = r.slice(2).map(function (x) { return String(x == null ? '' : x).slice(1); }).join(''); });
  return m;
}
/* 残す行（純関数）：同じ鍵は新しいほうだけ、多すぎたら古い（上の）ものから捨てる */
function keep_prune_(rows, max) {
  var seen = {}, out = [];
  for (var i = (rows || []).length - 1; i >= 0 && out.length < max; i--) {
    var k = String(rows[i][0] || '');
    if (!k || seen[k]) continue;
    seen[k] = true;
    out.unshift(rows[i]);
  }
  return out;
}

function keep_sheet_(kind, make) {
  var ss = shipact_getSheet_().getParent(), name = KEEP_CONFIG.PREFIX + kind, sh = ss.getSheetByName(name);
  if (sh || !make) return sh;
  sh = ss.insertSheet(name, ss.getSheets().length);
  var W = KEEP_CONFIG.CELLS + 2;
  sh.getRange(1, 1, sh.getMaxRows(), W).setNumberFormat('@');
  sh.getRange(1, 1, 1, 3).setValues([['鍵（アプリが使う控え。消しても作り直されます）', '残した日時', '中身']]);
  sh.setFrozenRows(1);
  try { sh.hideSheet(); } catch (e) { /* 隠せなくても使える */ }
  return sh;
}
function keep_load_(kind) {
  if (KEEP_MEMO_[kind]) return KEEP_MEMO_[kind];
  var m = {};
  try {
    var sh = keep_sheet_(kind, false), last = sh ? sh.getLastRow() : 0;
    if (last > 1) m = keep_index_(sh.getRange(2, 1, last - 1, KEEP_CONFIG.CELLS + 2).getValues());
  } catch (e) { Logger.log('控えが読めない(' + kind + '): ' + String(e)); }
  KEEP_MEMO_[kind] = m;
  return m;
}

/* 控えを引く。キャッシュに無ければタブから（見つけたらキャッシュにも戻す）。無ければ null */
function keep_get_(kind, key) {
  var hit = nc_peek_(key);
  if (hit) return hit;
  var s = keep_load_(kind)[key];
  if (!s) return null;
  try {
    var v = JSON.parse(s);
    nc_put_(key, v, 21600);
    return v;
  } catch (e) { return null; }
}
/* 控えに入れる（キャッシュにはすぐ、タブには keep_flush_ で） */
function keep_put_(kind, key, obj) {
  nc_put_(key, obj, 21600);
  var s = JSON.stringify(obj), cells = keep_cells_(s);
  if (!cells) return false;
  keep_load_(kind)[key] = s;
  (KEEP_QUEUE_[kind] = KEEP_QUEUE_[kind] || []).push([key, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm')].concat(cells));
  return true;
}
/* たまった控えをタブに書く。→ 書いた数 */
function keep_flush_(kind) {
  var add = KEEP_QUEUE_[kind] || [];
  if (!add.length) return 0;
  KEEP_QUEUE_[kind] = [];
  try {
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return 0;   // ほかが書いている：次に読み直したときに残る
    try {
      var sh = keep_sheet_(kind, true), W = KEEP_CONFIG.CELLS + 2, last = sh.getLastRow(), max = KEEP_CONFIG.MAX[kind] || 100;
      if (last - 1 + add.length <= max * 1.5) {
        if (last + add.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), last + add.length - sh.getMaxRows());
        sh.getRange(last + 1, 1, add.length, W).setNumberFormat('@').setValues(add);
      } else {
        var rows = keep_prune_(sh.getRange(2, 1, last - 1, W).getValues().concat(add), max);
        sh.getRange(2, 1, rows.length, W).setNumberFormat('@').setValues(rows);
        if (last - 1 > rows.length) sh.getRange(2 + rows.length, 1, last - 1 - rows.length, W).clearContent();
      }
    } finally { lock.releaseLock(); }
    return add.length;
  } catch (e) { Logger.log('控えが書けない(' + kind + '): ' + String(e)); return 0; }
}
