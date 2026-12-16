/**
 * 野田組 業務ダッシュボード — 棚卸（月末に置場ごとの本数を数える）
 * ------------------------------------------------------------------
 * ★ 12/4 落合さん：棚卸は「置場ごとに本数を数える」「月末」。
 *   受注・在庫・出荷システムにする順番の3番目（1 突き合わせ → 2 使う人と権限 → 3 棚卸）。
 *
 * ★ 流れ
 *   1. 置場ごと・サイズごとに、数えた本数を入れる（そのときのアプリの本数も一緒に残す）。
 *   2. 差があれば「合わせる」で、置場容量シートの実績を数えた本数に直す。
 *      直した分は作業記録に「棚卸」として残す（誰が・いつ・何本・どの置場）。
 *   ★ 数えたあとに置場の本数が動いていたら（入庫・移動）、合わせない。
 *     数えた本数で上書きすると、あとから入った分が消えてしまうため。数え直してもらう。
 *
 * ★ 記録は置場容量スプレッドシートの「棚卸」シート（月・置場・サイズで1行）。
 *   置場の本数を動かすのは lot_yardMove_()（→ yardUpdateLocation()）だけなので、
 *   置場容量の「変更履歴」にも残る。
 *
 * 名前の衝突に注意：内部関数はすべて stk_ 接頭辞。
 */

var STK_CONFIG = {
  SHEET: '棚卸',
  HEADERS: ['月', '置場番号', '置場名', 'サイズ', 'アプリの本数', '数えた本数', '差',
            '数えた人', '数えた日時', '合わせた', '合わせた日時', '合わせた人'],
  SIZES: ['20kg', '30kg', '50kg'],
  KEY: { '20kg': ['a20', 'm20'], '30kg': ['a30', 'm30'], '50kg': ['a50', 'm50'] },
  MAX_QTY: 20000
};

/* 月（yyyy-MM）。空なら今月（純関数：today は 'yyyy-MM-dd'） */
function stk_month_(m, today) {
  var s = String(m == null ? '' : m).trim();
  if (!s) return String(today || '').slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw new Error('月が不明です: ' + s);
  return s;
}

/* 数えた本数を確かめる（純関数）。数か { error } */
function stk_qty_(v) {
  var s = String(v == null ? '' : v).replace(/[,，\s　]/g, '').replace(/[０-９]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  });
  if (!/^\d+$/.test(s)) return { error: '数えた本数を数字で入れてください' };
  var n = Number(s);
  if (n > STK_CONFIG.MAX_QTY) return { error: '本数が多すぎます（' + n + '本）。桁を確かめてください' };
  return n;
}

/* 棚卸シートの行を「置場番号|サイズ」で引けるようにする（純関数）。その月の行だけ */
function stk_index_(rows, month) {
  var m = {};
  (rows || []).forEach(function (r) {
    if (String(r.月 || '').slice(0, 7) !== month) return;
    m[String(r.置場番号).trim() + '|' + r.サイズ] = r;
  });
  return m;
}

/* 画面用の形（純関数）。
   recs: 置場容量の行（no, name, a20, m20 …）、rows: 棚卸シートの行。
   ★ 出すサイズは、置ける（MAXがある）か、今アプリに本数があるか、もう数えたもの。 */
function stk_view_(recs, rows, month) {
  var idx = stk_index_(rows, month);
  var places = [], total = 0, done = 0, diff = 0, open = 0;
  (recs || []).forEach(function (loc) {
    var no = String(loc.no == null ? '' : loc.no).trim();
    if (!no) return;
    var sizes = [];
    STK_CONFIG.SIZES.forEach(function (size) {
      var k = STK_CONFIG.KEY[size];
      var app = Number(loc[k[0]]) || 0, max = Number(loc[k[1]]) || 0;
      var r = idx[no + '|' + size];
      if (!max && !app && !r) return;
      var x = { size: size, app: app };
      if (r) {
        x.counted = Number(r.数えた本数) || 0;
        x.appAt = Number(r.アプリの本数) || 0;
        x.diff = x.counted - x.appAt;
        x.by = r.数えた人 || '';
        x.at = r.数えた日時 || '';
        x.applied = r.合わせた === '1';
        x.appliedAt = r.合わせた日時 || '';
        x.moved = !x.applied && x.app !== x.appAt;   // 数えたあとに本数が動いた
        done++;
        if (x.diff) diff++;
        if (x.diff && !x.applied) open++;
      }
      total++;
      sizes.push(x);
    });
    if (sizes.length) places.push({ no: no, name: loc.name || '', sizes: sizes });
  });
  return { month: month, places: places, total: total, done: done, diff: diff, open: open };
}

function stk_today_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'); }

function stk_sheet_() { return work_sheet_(STK_CONFIG.SHEET, STK_CONFIG.HEADERS); }

function stk_rows_() { return work_table_(stk_sheet_().getDataRange().getValues()); }

/* 画面から：その月の棚卸 */
function getStocktake(month) {
  var data = { month: '', places: [], total: 0, done: 0, diff: 0, open: 0, staff: [], error: null };
  try {
    var m = stk_month_(month, stk_today_());
    data = stk_view_(yardReadAllRecords_(), stk_rows_(), m);
    data.staff = work_staffList_(work_readTable_(WORK_CONFIG.STAFF_SHEET, WORK_CONFIG.STAFF_HEADERS)).map(function (s) { return s.名前; });
    data.error = null;
  } catch (e) {
    data.error = String(e && e.message || e);
  }
  return data;
}

/* 1行を書く（あれば上書き・無ければ足す）。ロックの中で呼ぶ */
function stk_put_(sh, rows, rec) {
  var hit = rows.filter(function (r) {
    return String(r.月).slice(0, 7) === rec.月 && String(r.置場番号).trim() === rec.置場番号 && r.サイズ === rec.サイズ;
  })[0];
  var row = STK_CONFIG.HEADERS.map(function (h) {
    var v = rec[h];
    if (v == null) v = hit ? hit[h] : '';
    return v == null ? '' : v;
  });
  var at = hit ? hit.__row : sh.getLastRow() + 1;
  var rg = sh.getRange(at, 1, 1, row.length);
  rg.setNumberFormat('@');
  rg.setValues([row.map(String)]);
}

/* 画面から：数えた本数を入れる（数え直しは上書き。合わせた印は消す） */
function saveStocktakeCount(req) {
  req = req || {};
  var month = stk_month_(req.month, stk_today_());
  var size = String(req.size || '').trim();
  if (STK_CONFIG.SIZES.indexOf(size) < 0) throw new Error('サイズが不明です: ' + size);
  var qty = stk_qty_(req.qty);
  if (qty && qty.error) throw new Error(qty.error);
  var name = work_requireStaff_(req.name);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var loc = lot_findLocation_(req.no);
    if (!loc) throw new Error('置場「' + req.no + '」が見つかりません');
    var app = Number(loc[STK_CONFIG.KEY[size][0]]) || 0;
    var sh = stk_sheet_();
    stk_put_(sh, work_table_(sh.getDataRange().getValues()), {
      月: month, 置場番号: String(loc.no).trim(), 置場名: loc.name || '', サイズ: size,
      アプリの本数: app, 数えた本数: qty, 差: qty - app, 数えた人: name, 数えた日時: work_now_(),
      合わせた: '', 合わせた日時: '', 合わせた人: ''
    });
  } finally { lock.releaseLock(); }
  return getStocktake(month);
}

/* 1か所を合わせる（ロックの中で呼ぶ）。合わせたら true、差が無ければ false。だめなら投げる */
function stk_applyOne_(sh, r, name) {
  var no = String(r.置場番号).trim(), size = r.サイズ;
  var loc = lot_findLocation_(no);
  if (!loc) throw new Error('置場「' + no + '」が見つかりません');
  var now = Number(loc[STK_CONFIG.KEY[size][0]]) || 0;
  var appAt = Number(r.アプリの本数) || 0, counted = Number(r.数えた本数) || 0;
  if (now !== appAt) {
    throw new Error('置場「' + no + ' ' + (loc.name || '') + '」の' + size + 'は、数えたあとに ' + appAt + '本 → ' + now +
                    '本に動きました。数え直してから合わせてください');
  }
  var delta = counted - now;
  if (delta) {
    var out = lot_yardMove_(no, size, delta);
    if (out.error) throw new Error(out.error);
    work_append_({ 名前: name, 種類: '棚卸', 対象: size, 本数: Math.abs(delta),
                   元: delta < 0 ? wstock_place_(loc) : '', 先: delta > 0 ? wstock_place_(loc) : '',
                   メモ: '棚卸 ' + String(r.月).slice(0, 7) + '：アプリ ' + now + '本 → 数えた ' + counted + '本（' + (delta > 0 ? '+' + delta : delta < 0 ? '−' + (-delta) : '±0') + '）' });
  }
  var c = STK_CONFIG.HEADERS.indexOf('合わせた') + 1;
  var rg = sh.getRange(r.__row, c, 1, 3);
  rg.setNumberFormat('@');
  rg.setValues([['1', work_now_(), name]]);
  return !!delta;
}

/* 画面から：差を置場の本数に合わせる。no と size を渡せば1か所、all なら差のある所を全部 */
function applyStocktake(req) {
  req = req || {};
  var month = stk_month_(req.month, stk_today_());
  var name = work_requireStaff_(req.name);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  var skipped = [];
  try {
    var sh = stk_sheet_();
    var rows = work_table_(sh.getDataRange().getValues()).filter(function (r) {
      return String(r.月).slice(0, 7) === month && r.合わせた !== '1';
    });
    if (req.all) {
      rows = rows.filter(function (r) { return (Number(r.数えた本数) || 0) !== (Number(r.アプリの本数) || 0); });
      rows.forEach(function (r) {
        try { stk_applyOne_(sh, r, name); } catch (e) { skipped.push(String(e && e.message || e)); }
      });
    } else {
      var no = String(req.no == null ? '' : req.no).trim(), size = String(req.size || '').trim();
      var r = rows.filter(function (x) { return String(x.置場番号).trim() === no && x.サイズ === size; })[0];
      if (!r) throw new Error('まだ数えていないか、もう合わせてあります（' + no + ' ' + size + '）');
      stk_applyOne_(sh, r, name);
    }
  } finally { lock.releaseLock(); }
  var data = getStocktake(month);
  data.skipped = skipped;
  return data;
}
