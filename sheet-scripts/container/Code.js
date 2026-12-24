/**
 * コンテナ・トラック予定表：自動入力と変更履歴
 * ・「積み方」を選ぶと、台数と本数を「リスト」タブの表から入れる。一覧に無いものは「20k 200＋50k 40」と打てば本数に分ける
 * ・日付か行き先を選ぶと、空いている刻印月（日付の月）と状態（予定）を入れる
 * ・「予定」タブを手で直すたびに「変更履歴」へ1行ずつ残し、「更新」に日時を入れる（カレンダーの★）
 * ・カレンダーの月を選ぶと、タブの名前を「2026年12月分カレンダー」に変える（印刷の PDF の名前が「ファイル名 - タブ名.pdf」なので、月が入る）
 * 列は見出しの名前で探す（列を足したり並べ替えたりしても動く）
 */
var CTL_MAIN = '予定';
var CTL_LOG = '変更履歴';
var CTL_LIST = 'リスト';
var CTL_PACK = '積み方';
var CTL_UPD = '更新';
var CTL_AUTO = { '曜日': true, '合計本数': true, '更新': true, '変更前（自動）': true };
var CTL_SIZES = ['20kg', '20kg 3P', '50kg', '30kg'];

function onEdit(e) {
  try {
    ctl_calName_(e);
  } catch (err) {
    console.error(err && err.stack || err);
  }
  try {
    ctl_record_(e);
  } catch (err) {
    console.error(err && err.stack || err);
  }
}

/** カレンダーの月（B1）を選んだら、タブの名前に月を入れる */
function ctl_calName_(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (!/カレンダー$/.test(sh.getName()) || e.range.getRow() !== 1 || e.range.getColumn() > 2) return;
  var m = String(sh.getRange(1, 2).getDisplayValue()).trim();
  if (!/^\d{4}年\d{1,2}月$/.test(m)) return;
  var name = m + '分カレンダー';
  if (sh.getName() !== name) sh.setName(name);
}

function ctl_record_(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (sh.getName() !== CTL_MAIN) return;
  var r0 = e.range.getRow(), c0 = e.range.getColumn();
  var nr = e.range.getNumRows(), nc = e.range.getNumColumns();
  if (r0 + nr - 1 < 2) return;
  var names = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
  var col = {};
  names.forEach(function (h, i) { if (h && !col[h]) col[h] = i + 1; });
  var single = nr === 1 && nc === 1;
  var now = new Date();
  var tz = sh.getParent().getSpreadsheetTimeZone();
  var who = ctl_who_(e);
  var newVals = e.range.getDisplayValues();
  var out = [];
  for (var i = 0; i < nr; i++) {
    var r = r0 + i;
    if (r < 2) continue;
    var row = ctl_row_(sh, r, names);
    var edited = {}, changed = false;
    for (var j = 0; j < nc; j++) {
      var name = names[c0 + j - 1];
      if (!name || CTL_AUTO[name]) continue;
      var nv = String(newVals[i][j] == null ? '' : newVals[i][j]);
      if (name === CTL_PACK) nv = ctl_packNorm_(nv);
      if (name === '日付') nv = nv.replace(/\s.*$/, '');   // 「2027/01/08 金」と出ることがある
      var ov = single ? ctl_old_(e.oldValue, name, tz) : null;
      if (ov !== null && ov === nv) continue;
      changed = true;
      edited[name] = true;
      // 積み方が空だった便は、前に入っていた本数を「前」に出す
      if (name === CTL_PACK && ov === '') ov = ctl_packText_(row);
      out.push([now, who, ctl_trip_(row, name, ov), name, ov === null ? '（まとめて変更）' : ov, nv, ctl_kind_(name, ov, nv)]);
    }
    if (!changed) continue;
    ctl_fill_(sh, r, row, col, edited);
    if (col[CTL_UPD]) sh.getRange(r, col[CTL_UPD]).setValue(now);
  }
  if (!out.length) return;
  var log = ctl_logSheet_(sh.getParent());
  // 1回の編集の中は左から順、編集ごとに新しいものが上
  log.insertRowsBefore(2, out.length);
  log.getRange(2, 1, out.length, 7).setValues(out);
}

/** 1行を { 見出し: 表示の値 } に */
function ctl_row_(sh, r, names) {
  var v = sh.getRange(r, 1, 1, names.length).getDisplayValues()[0], o = {};
  names.forEach(function (h, i) { if (h && o[h] === undefined) o[h] = String(v[i] == null ? '' : v[i]).trim(); });
  return o;
}

/** 選んだものから、残りの欄を入れる */
function ctl_fill_(sh, r, row, col, edited) {
  var put = function (name, v) {
    if (!col[name] || String(row[name] || '').replace(/,/g, '') === String(v)) return;
    sh.getRange(r, col[name]).setValue(v);
    row[name] = String(v);
  };
  if (col[CTL_PACK]) {
    var packs = null;
    if (edited[CTL_PACK] && row[CTL_PACK]) {
      packs = ctl_packs_(sh.getParent());
      var p = packs.filter(function (x) { return x.name === row[CTL_PACK]; })[0];
      if (p) {
        put('台数', p['台数']);
        CTL_SIZES.forEach(function (z) { put(z, p[z]); });
      } else {
        // 一覧に無い：打った文から本数を読む。読めない文なら本数には触らない
        var q = ctl_packParse_(row[CTL_PACK]);
        if (q) {
          put(CTL_PACK, ctl_packNorm_(row[CTL_PACK]));
          CTL_SIZES.forEach(function (z) { put(z, q[z] || ''); });
          if (!row['台数']) put('台数', 2);
        }
      }
    } else if (CTL_SIZES.concat('台数').some(function (z) { return edited[z]; })) {
      // 本数を直接直した：合う積み方があればその名前、無ければ本数を並べた文
      packs = ctl_packs_(sh.getParent());
      var n = function (v) { return Number(String(v || '').replace(/,/g, '')) || 0; };
      var m = packs.filter(function (x) { return n(x['台数']) === n(row['台数']) && CTL_SIZES.every(function (z) { return n(x[z]) === n(row[z]); }); })[0];
      put(CTL_PACK, m ? m.name : ctl_packText_(row));
    }
  }
  var d = /^(\d{4})\/(\d{1,2})\/(\d{1,2})/.exec(row['日付'] || '');
  if (d && (edited['日付'] || edited['行き先'] || edited[CTL_PACK])) {
    if (!row['刻印月']) put('刻印月', Number(d[2]) + '月刻印');
    if (!row['状態']) put('状態', '予定');
  }
}

/** 「リスト」タブの積み方の表 → [{ name, 台数, 20kg, 20kg 3P, 50kg, 30kg }] */
function ctl_packs_(ss) {
  var sh = ss.getSheetByName(CTL_LIST);
  if (!sh) return [];
  var v = sh.getRange(1, 1, 40, sh.getLastColumn()).getValues();
  var c = v[0].map(function (h) { return String(h).trim(); }).indexOf(CTL_PACK);
  if (c < 0) return [];
  var out = [];
  for (var i = 1; i < v.length; i++) {
    var name = String(v[i][c] == null ? '' : v[i][c]).trim();
    if (!name) continue;
    var o = { name: name };
    ['台数'].concat(CTL_SIZES).forEach(function (h, k) { o[h] = v[i][c + 1 + k] == null ? '' : v[i][c + 1 + k]; });
    out.push(o);
  }
  return out;
}

/** 打った積み方 → 本数（「20k 200＋50k 40」「20kg200 50kg40」「２０ｋ　２００」）。1つも読めなければ null */
function ctl_packParse_(text) {
  var s = String(text || '').normalize('NFKC').toUpperCase().replace(/,/g, ''), o = {}, n = 0;
  s.replace(/(20\s*KG?\s*3P|3P|20\s*KG?|50\s*KG?|30\s*KG?)\s*(\d+)/g, function (_, z, q) {
    var k = /3P/.test(z) ? '20kg 3P' : z.slice(0, 2) + 'kg';
    if (Number(q) > 0) { o[k] = (o[k] || 0) + Number(q); n++; }
  });
  return n ? o : null;
}
/** 同じ書き方にそろえる。本数が読めない文はそのまま */
function ctl_packNorm_(text) {
  var q = ctl_packParse_(text);
  return q ? ctl_packText_(q) : String(text || '');
}

/** 本数を短い文に（「20k 180＋50k 80」） */
function ctl_packText_(row) {
  var L = { '20kg': '20k', '20kg 3P': '3P', '50kg': '50k', '30kg': '30k' };
  return CTL_SIZES.filter(function (z) { return row[z] && row[z] !== '0'; }).map(function (z) { return L[z] + ' ' + row[z]; }).join('＋');
}

/** 便の名前（例「12/18(金) 北海道」）。日付や行き先そのものを直した時は前の値も添える */
function ctl_trip_(row, name, ov) {
  var d = row['日付'], w = row['曜日'], dest = row['行き先'];
  var dd = d ? String(d).replace(/\s.*$/, '').replace(/^\d{4}\//, '').replace(/^0/, '').replace(/\/0/, '/') : '';
  var s = (dd ? dd + (w ? '(' + w + ')' : '') : '（日付なし）') + ' ' + (dest || '');
  return s.trim();
}

function ctl_kind_(name, ov, nv) {
  if (name === '状態') {
    if (nv === '取消') return '取消';
    if (nv === '出荷済') return '出荷済';
    if (ov === '取消') return '取消をやめた';
  }
  if (name === '日付' && ov === '' && nv !== '') return '新しい便';
  if (ov === null) return '変更';
  if (ov === '' && nv !== '') return '追加';
  if (ov !== '' && nv === '') return '消した';
  return '変更';
}

/** e.oldValue を画面の表示に近い形にする（日付はシリアル値で来ることがある） */
function ctl_old_(v, name, tz) {
  if (v === undefined || v === null) return '';
  var s = String(v);
  if (name === '日付' && /^\d+(\.\d+)?$/.test(s)) {
    var ms = Date.UTC(1899, 11, 30) + Number(s) * 86400000;
    return Utilities.formatDate(new Date(ms), 'UTC', 'yyyy/MM/dd');
  }
  if (/^\d+$/.test(s) && s.length > 3) return Number(s).toLocaleString('ja-JP');
  return s;
}

function ctl_who_(e) {
  var m = '';
  try { m = (e.user && e.user.getEmail && e.user.getEmail()) || ''; } catch (x) {}
  if (!m) { try { m = Session.getActiveUser().getEmail() || ''; } catch (x) {} }
  return m ? m.split('@')[0] : '（不明）';
}

function ctl_logSheet_(ss) {
  var log = ss.getSheetByName(CTL_LOG);
  if (log) return log;
  log = ss.insertSheet(CTL_LOG);
  log.getRange(1, 1, 1, 7).setValues([['日時', '誰', '便', '項目', '前', '後', '種類']]);
  return log;
}
