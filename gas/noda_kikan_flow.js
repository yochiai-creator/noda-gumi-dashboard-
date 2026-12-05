/**
 * 野田組 業務ダッシュボード — 基幹の在庫の出入り と 月ごとの出荷の突き合わせ
 * ------------------------------------------------------------------
 * ★ 12/5 落合さん：出荷（受注・在庫・出荷システムにする順番の4番目）の「月ごとの出荷を基幹と合わせる」は
 *   B「在庫照会CSVの日ごとの差から見積もる」。基幹の出荷のデータは Drive に無い（在庫照会CSVだけ）。
 *
 * ★ どう見積もるか
 *   在庫照会CSVは引当可能な在庫だけを番号の範囲で持つ。前の日のCSVにあって次の日のCSVに無い番号は、
 *   基幹で「在庫から消えた」（指図書で引当された・保留にされた・廃却など）。
 *   ★ CSVは2週間ほどで消えていくので、毎晩「消えた番号」「増えた番号」をシート「基幹の在庫の出入り」に貯める。
 *   月ごとの突き合わせは、消えた番号を指図書（出荷実績シートの容器番号）と照らして、
 *     ・指図書の出荷月で数える（基幹は指図書が出た日＝出荷の1週間ほど前に消えるので、消えた月ではなく出荷月で）
 *     ・アプリの出荷（その月が出荷希望日の指図書の本数）と並べる
 *     ・指図書が無いのに基幹で消えた番号（消えた月で数える。保留のロットは分ける）
 *   貯め始める前に消えた番号は分からないので、貯め始めた月はアプリのほうが多く出る（画面に書く）。
 *
 * 名前の衝突に注意：内部関数はすべて kflow_ 接頭辞。
 */

var KFLOW_CONFIG = {
  SHEET: '基幹の在庫の出入り',
  HEADERS: ['日付', '前の日付', 'サイズ', '消えた本数', '消えた番号', '増えた本数', '増えた番号', 'ファイル名', '取込日時'],
  PROP_LAST: 'kflow.lastKey',     // 最後に比べたCSVの日（yyyyMMdd）
  SIZES: ['20kg', '30kg', '50kg'],
  MONTHS: 4,                      // 画面に出す月の数（今月から前へ）
  CELL_MAX: 45000
};

/* 在庫照会の行（recon_kikanRows_）→ サイズごとの番号の集合 { size: { 'HEP|84701': true } }（純関数） */
function kflow_numbers_(rows) {
  var out = {};
  KFLOW_CONFIG.SIZES.forEach(function (s) { out[s] = {}; });
  (rows || []).forEach(function (r) {
    var set = out[r.size]; if (!set) return;
    for (var n = r.a; n <= r.b; n++) set[r.pre + '|' + n] = true;
  });
  return out;
}

/* A にあって B に無い番号（純関数）。['HEP|84701', …] */
function kflow_minus_(A, B) {
  var out = [];
  Object.keys(A || {}).forEach(function (k) { if (!B[k]) out.push(k); });
  return out;
}

/* 番号の並び → 「HEP84701-84800,HEP84901」（純関数）。並べ替えて続きはまとめる */
function kflow_pack_(keys) {
  var by = {};
  (keys || []).forEach(function (k) {
    var p = k.split('|'); (by[p[0]] = by[p[0]] || []).push(Number(p[1]));
  });
  var out = [];
  Object.keys(by).sort().forEach(function (pre) {
    var ns = by[pre].sort(function (a, b) { return a - b; });
    var lo = ns[0], hi = ns[0];
    for (var i = 1; i <= ns.length; i++) {
      if (i < ns.length && ns[i] === hi + 1) { hi = ns[i]; continue; }
      if (i < ns.length && ns[i] === hi) continue;
      out.push(pre + lo + (hi === lo ? '' : '-' + hi));
      if (i < ns.length) { lo = ns[i]; hi = ns[i]; }
    }
  });
  return out.join(',');
}

/* 「HEP84701-84800,HEP84901」→ ['HEP|84701', …]（純関数） */
function kflow_unpack_(text) {
  var out = [];
  String(text || '').split(',').forEach(function (part) {
    var m = /^([A-Za-z]+)(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!m) return;
    var a = Number(m[2]), b = m[3] ? Number(m[3]) : a;
    for (var n = a; n <= b; n++) out.push(m[1].toUpperCase() + '|' + n);
  });
  return out;
}

/* 2つのCSVの差 → シートの行（純関数）。day・prevDay は 'yyyy-MM-dd' */
function kflow_diffRows_(prevRows, curRows, day, prevDay, fileName, now) {
  var A = kflow_numbers_(prevRows), B = kflow_numbers_(curRows);
  return KFLOW_CONFIG.SIZES.map(function (s) {
    var gone = kflow_minus_(A[s], B[s]), added = kflow_minus_(B[s], A[s]);
    var gp = kflow_pack_(gone), ap = kflow_pack_(added);
    return [day, prevDay, s, gone.length, gp.slice(0, KFLOW_CONFIG.CELL_MAX), added.length, ap.slice(0, KFLOW_CONFIG.CELL_MAX), fileName || '', now || ''];
  }).filter(function (r) { return r[3] || r[5]; });
}

/* どのCSVから比べるか（純関数）。keys は古い順の日（yyyyMMdd）、last は比べ済みの最後の日。
   { base: 起点の位置, first: 最初に比べる位置 } か null（新しいものが無い）。
   初めて（last が 0）は一番古いCSVを起点にする。 */
function kflow_plan_(keys, last) {
  var first = -1;
  for (var i = 0; i < keys.length; i++) if (keys[i] > last) { first = i; break; }
  if (first < 0) return null;
  if (first === 0) first = 1;          // 起点が要る
  if (first >= keys.length) return null;
  return { base: first - 1, first: first };
}

function kflow_dayOf_(key) { var s = String(key); return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8); }

function kflow_sheet_() {
  var ss = shipact_getSheet_().getParent();   // 出荷実績のスプレッドシートに間借り（在庫推移と同じ）
  var sh = ss.getSheetByName(KFLOW_CONFIG.SHEET);
  if (!sh) {
    sh = ss.insertSheet(KFLOW_CONFIG.SHEET);
    sh.getRange(1, 1, 1, KFLOW_CONFIG.HEADERS.length).setValues([KFLOW_CONFIG.HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* 毎晩：まだ比べていないCSVを、1つ前のCSVと比べて貯める。何度呼んでも安全 */
function harvestKikanFlow(budgetMs) {
  var started = Date.now(), budget = budgetMs || 90 * 1000;
  var out = { added: 0, pairs: 0, timeUp: false, error: null };
  try {
    var files = [], it = DriveApp.getFolderById(INV_CONFIG.FOLDER_ID).getFiles();
    while (it.hasNext()) {
      var f = it.next();
      if (f.getName().slice(-4).toLowerCase() !== '.csv') continue;
      var k = inv_fileDateKey_(f.getName());
      if (k != null) files.push({ key: k, file: f });
    }
    files.sort(function (a, b) { return a.key - b.key; });
    // 同じ日のCSVが2つあれば新しいほう
    var uniq = [];
    files.forEach(function (x) { if (uniq.length && uniq[uniq.length - 1].key === x.key) uniq[uniq.length - 1] = x; else uniq.push(x); });
    var props = PropertiesService.getScriptProperties();
    var last = Number(props.getProperty(KFLOW_CONFIG.PROP_LAST)) || 0;
    var plan = kflow_plan_(uniq.map(function (x) { return x.key; }), last);
    if (!plan) return out;   // 新しいCSVが無い
    var sh = kflow_sheet_();
    var prevRows = recon_kikanRows_(inv_readCsv_(uniq[plan.base].file)), prevKey = uniq[plan.base].key;
    for (var i = plan.first; i < uniq.length; i++) {
      if (Date.now() - started > budget) { out.timeUp = true; break; }
      var rows = recon_kikanRows_(inv_readCsv_(uniq[i].file));
      var add = kflow_diffRows_(prevRows, rows, kflow_dayOf_(uniq[i].key), kflow_dayOf_(prevKey), uniq[i].file.getName(),
                                Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'));
      if (add.length) {
        var rg = sh.getRange(sh.getLastRow() + 1, 1, add.length, KFLOW_CONFIG.HEADERS.length);
        rg.setNumberFormat('@');
        rg.setValues(add.map(function (r) { return r.map(String); }));
        out.added += add.length;
      }
      out.pairs++;
      props.setProperty(KFLOW_CONFIG.PROP_LAST, String(uniq[i].key));
      prevRows = rows; prevKey = uniq[i].key;
    }
  } catch (e) {
    out.error = String(e && e.message || e);
    Logger.log('基幹の在庫の出入りでエラー: ' + out.error);
  }
  return out;
}

/* 月ごとの突き合わせ（純関数）。
   flows: シートの行 [{日付, サイズ, 消えた番号}]、ranges: 指図書の容器番号（shipact_index_().ranges）、
   holds: 保留のロットの番号の集合 { 'HEP|84701': true }、months: ['2026-12', …] */
function kflow_monthly_(flows, ranges, holds, months, today) {
  // 指図書の番号 → 出荷希望日（同じ番号が何枚にも載っていたら一番早い日）
  var shipOf = {}, appBy = {};
  (ranges || []).forEach(function (r) {
    if (!r || !r.prefix || r.a == null || r.b == null || !r.date) return;
    var size = String(r.size || '');
    for (var n = r.a; n <= r.b; n++) {
      var k = String(r.prefix).toUpperCase() + '|' + n;
      if (shipOf[k] && shipOf[k].date <= r.date) continue;
      shipOf[k] = { date: r.date, size: size };
    }
  });
  Object.keys(shipOf).forEach(function (k) {
    var e = shipOf[k], m = e.date.slice(0, 7);
    if (e.date > today) return;   // まだ出ていない
    var key = m + '|' + e.size;
    appBy[key] = (appBy[key] || 0) + 1;
  });
  var bothBy = {}, aheadBy = {}, onlyBy = {}, holdBy = {}, goneBy = {}, firstDay = '', lastDay = '', onlyList = {};
  (flows || []).forEach(function (f) {
    var day = String(f.日付 || '').slice(0, 10);
    if (!day) return;
    if (!firstDay || day < firstDay) firstDay = day;
    if (!lastDay || day > lastDay) lastDay = day;
    kflow_unpack_(f.消えた番号).forEach(function (k) {
      var gm = day.slice(0, 7) + '|' + f.サイズ;
      goneBy[gm] = (goneBy[gm] || 0) + 1;
      var e = shipOf[k];
      if (e) {
        var key = e.date.slice(0, 7) + '|' + f.サイズ;
        if (e.date > today) aheadBy[key] = (aheadBy[key] || 0) + 1;   // 引当済・これから出荷
        else bothBy[key] = (bothBy[key] || 0) + 1;
      } else if (holds && holds[k]) {
        holdBy[gm] = (holdBy[gm] || 0) + 1;
      } else {
        onlyBy[gm] = (onlyBy[gm] || 0) + 1;
        (onlyList[gm] = onlyList[gm] || []).push(k);
      }
    });
  });
  var rows = [];
  (months || []).forEach(function (m) {
    KFLOW_CONFIG.SIZES.forEach(function (s) {
      var k = m + '|' + s;
      var r = { 月: m, サイズ: s, アプリの出荷: appBy[k] || 0, 基幹でも出た: bothBy[k] || 0, これから出荷: aheadBy[k] || 0,
                基幹で消えた: goneBy[k] || 0, 指図書なし: onlyBy[k] || 0, 保留: holdBy[k] || 0,
                指図書なしの番号: kflow_pack_((onlyList[k] || []).slice(0, 2000)) };
      r.基幹で見ていない = Math.max(0, r.アプリの出荷 - r.基幹でも出た);
      if (r.アプリの出荷 || r.基幹で消えた || r.これから出荷) rows.push(r);
    });
  });
  return { rows: rows, from: firstDay, to: lastDay };
}

/* 画面から：月ごとの出荷の突き合わせ */
function getKikanShipCheck(force) {
  return nc_cached_('kikanShipCheck', force, 1800, function () {
    var out = { error: null, rows: [], from: '', to: '', at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), notes: [] };
    try {
      var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
      var months = [];
      var y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7));
      for (var i = 0; i < KFLOW_CONFIG.MONTHS; i++) {
        var mm = mo - i, yy = y;
        while (mm < 1) { mm += 12; yy--; }
        months.push(yy + '-' + ('0' + mm).slice(-2));
      }
      var flows = work_table_(kflow_sheet_().getDataRange().getValues());
      if (!flows.length) out.notes.push('まだ貯まっていません（毎晩、在庫照会CSVを前の日と比べて貯めます）');
      var holds = {};
      lot_readAll_().forEach(function (l) {
        if (!l.保留) return;
        for (var n = Number(l.容器No開始); n <= Number(l.容器No終了); n++) holds[String(l.容器接頭辞).toUpperCase() + '|' + n] = true;
      });
      var r = kflow_monthly_(flows, shipact_index_().ranges || [], holds, months, today);
      out.rows = r.rows; out.from = r.from; out.to = r.to;
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}

/* エディタから：今すぐ貯める（初回など） */
function 基幹の在庫の出入りを貯める() {
  var r = harvestKikanFlow(5 * 60 * 1000);
  Logger.log(JSON.stringify(r));
  return r;
}
