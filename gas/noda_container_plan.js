/**
 * 野田組 業務ダッシュボード — コンテナ予定表（神鋼機器の「委託品出荷計画配布分」）
 * ------------------------------------------------------------------
 * ★ 12/15 落合さん「コンテナ予定表を出荷の所で見れるよぉにして」
 *   共有ドライブの '010_コンテナ予定表 に、月ごとの Excel（例「26年度委託品出荷計画配布分(12月分).xlsx」）が来る。
 *   中身はカレンダーの形：週ごとに日付の行（月〜金は2列ずつ・土日は1列）、その下に
 *   「東北コンテナ２」「北海道コンテナ２」（行き先と台数）と「12月刻印 | 50k 160」（刻印月・サイズと本数）。
 *   配車表の「ｺﾝﾃﾅ」の行の本数は、これと同じ（12/14 50k 160・12/17 20k 360 など）。
 *   読むだけ（Excel は一時的にスプレッドシートにして読み、すぐ消す）。
 *
 * 名前の衝突に注意：内部関数はすべて ctnr_ 接頭辞。
 */

var CTNR_CONFIG = {
  /* ★ 12/24 落合さん「コンテナのスプレッドシート完成させよう」：みんなで直す予定表（Google スプレッドシート）。
       この表にある月はこちらを正とし、無い月だけ神鋼機器の Excel から出す */
  SHEET_ID: '16i2B9yA1-hzUgaxU9PO0XWpPyB0FU8pbpxih842T_j0',
  SHEET_PLAN: '予定', SHEET_LOG: '変更履歴', SHEET_LIST: 'リスト',
  PROP_IMPORTED: 'ctnr.imported',   // 月 → 取り込んだ Excel（{ '2026-12': 'fileId' }）
  PROP_SNAP: 'ctnr.snap',           // 前に見たときの予定（履歴の抜けを見つける）
  /* 12月分はこの Excel から作った（12/18） */
  IMPORTED0: { '2026-12': '1AXz-_du_wOhp47JLGck45jzWQO0LILcY' },
  FOLDER_ID: '1LIoFjRBw4E7U_GkBm_S_SGMCI_9p0VG1',   // '010_コンテナ予定表
  CACHE: 'containerPlan6',   // 12/24 スプレッドシートから読む・変更前・入らない注文
  TTL: 3600   // 12/16 先読み（30分おき）でも作る
};

function ctnr_norm_(s) {
  return String(s == null ? '' : s).replace(/[Ａ-Ｚａ-ｚ０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[\s　]+/g, ' ').trim();
}

/* 「50k 160」「20k 　120」「20k360」「20k3P 60」→ { size: '50kg' | '20kg' | '20kg 3P', qty }（純関数）。読めなければ null */
function ctnr_qty_(s) {
  var m = /^(\d{1,2})k\s*(3P)?\s*([\d,]+)\s*本?$/i.exec(ctnr_norm_(s));
  if (!m) return null;
  return { size: m[1] + 'kg' + (m[2] ? ' 3P' : ''), qty: Number(m[3].replace(/,/g, '')) };
}

/* 表の値（2次元・表示どおりの文字）→ 日ごとのコンテナ（純関数）。
   → { year, month, days: [{ date, items: [{ name, lines: [{ 刻印, size, qty }], q: { '20kg': n, '50kg': n } }] }] }
   ★ 出荷明細（右の合計の欄）は読まない：日付の列（と本数の列）だけを見る */
function ctnr_parse_(values) {
  var rows = (values || []).map(function (r) { return (r || []).map(ctnr_norm_); });
  var title = rows.map(function (r) { return r.join(' '); }).join(' ');
  var ym = /(\d{2})年\s*(\d{1,2})月/.exec(title);
  var year = ym ? 2000 + Number(ym[1]) : null, month = ym ? Number(ym[2]) : null;
  var isDate = function (s) { return /^\d{1,2}\/\d{1,2}$/.test(s); };
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var dateKey = function (s) {
    var m = s.split('/'), mo = Number(m[0]), y = year;
    if (month && mo < month - 6) y = year + 1;          // 12月の表の 1/1・1/2 は翌年
    if (month && mo > month + 6) y = year - 1;          // 1月の表の 12/28 は前の年
    return y + '-' + p2(mo) + '-' + p2(Number(m[1]));
  };
  var days = {}, order = [], cols = null;
  rows.forEach(function (r) {
    var dcols = [];
    r.forEach(function (v, c) { if (isDate(v)) dcols.push(c); });
    if (dcols.length >= 3) {                              // 日付の行：この週の列 → 日
      cols = {};
      dcols.forEach(function (c) { cols[c] = dateKey(r[c]); });
      return;
    }
    if (!cols || !year) return;
    Object.keys(cols).forEach(function (cs) {
      var c = Number(cs), text = r[c] || '';
      if (!text) return;
      var date = cols[c];
      var day = days[date];
      if (!day) { day = days[date] = { date: date, items: [] }; order.push(date); }
      var nextIsDate = cols[c + 1] != null;
      var q = ctnr_qty_(text) || (!nextIsDate ? ctnr_qty_(r[c + 1]) : null);
      var last = day.items[day.items.length - 1];
      if (/コンテナ|トラック|便|チャーター/.test(text) && !ctnr_qty_(text)) {
        day.items.push({ name: text, lines: [], q: {} });
        return;
      }
      if (!q) return;
      if (!last) { last = { name: 'コンテナ', lines: [], q: {} }; day.items.push(last); }
      var line = { 刻印: ctnr_qty_(text) ? '' : text, size: q.size, qty: q.qty };
      last.lines.push(line);
      var base = q.size.replace(' 3P', '');
      last.q[base] = (last.q[base] || 0) + q.qty;
    });
  });
  var list = order.map(function (d) { return days[d]; })
    .filter(function (d) { return d.items.some(function (it) { return it.lines.length; }); })
    .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  return { year: year, month: month, days: list };
}


/* ★ 12/18 落合さん「引き当て済みは色変えて」：コンテナの行き先（北海道・東北…）・日・サイズごとに、引当済みの本数を当てる（純関数）。
   orders：指図書 [{ no, date, size, qty, pref, dest }]（指図書が出ている＝容器番号まで引当済み）、
   plan：受注出荷計画表のうち指図書がまだの注文 [{ no, date, size, qty（引当数）, pref, dest }]（基幹で引当済み）。
   同じ日・同じ行き先の注文を、表の行の上から順に割り当てる（20kg 3P は 20kg として）。→ line.引当・item.orders */
var CTNR_REGION = { '北海道': ['北海道'], '東北': ['青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県'],
                    '九州': ['福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県'], '沖縄': ['沖縄県'] };
function ctnr_region_(name) {
  var n = String(name || '');
  for (var k in CTNR_REGION) if (n.indexOf(k) === 0) return k;
  return '';
}
function ctnr_alloc_(days, orders, plan) {
  var base = function (z) { return String(z || '').replace(/\s*3P$/i, ''); };
  /* ★ 12/21 落合さん「25日おかしくない？」：指図書が出た注文（26-30817 50本）を計画表の引当でも数えて 100 になっていた。
     計画表の引当数からは、同じ依頼No・サイズで指図書に出た本数を引く（残りがあれば分納のぶんとして計画表で当てる） */
  var done = {};
  (orders || []).forEach(function (o) { if (o && o.qty > 0) { var k = o.no + '|' + base(o.size); done[k] = (done[k] || 0) + o.qty; } });
  plan = (plan || []).map(function (o) {
    if (!o) return o;
    var k = o.no + '|' + base(o.size), q = (o.qty || 0) - (done[k] || 0);
    if (done[k]) done[k] = Math.max(0, done[k] - (o.qty || 0));
    return q > 0 ? Object.assign({}, o, { qty: q }) : null;
  });
  (days || []).forEach(function (d) {
    var pool = {};   // 行き先 → [{ no, size, qty, dest, src }]
    var add = function (o, src) {
      if (!o || o.date !== d.date || !(o.qty > 0)) return;
      var reg = '';
      Object.keys(CTNR_REGION).forEach(function (k) { if (CTNR_REGION[k].indexOf(o.pref) >= 0) reg = k; });
      if (!reg) return;
      (pool[reg] = pool[reg] || []).push({ no: o.no, size: base(o.size), qty: o.qty, left: o.qty, dest: o.dest || '', src: src });
    };
    (orders || []).forEach(function (o) { add(o, '指図書'); });
    (plan || []).forEach(function (o) { add(o, '計画表'); });
    d.items.forEach(function (it) {
      var reg = ctnr_region_(it.name), ps = pool[reg] || [];
      var used = {};
      it.lines.forEach(function (l) {
        var need = l.qty, got = 0, z = base(l.size);
        ps.forEach(function (o) {
          if (o.size !== z || o.left <= 0 || got >= need) return;
          var t = Math.min(o.left, need - got);
          o.left -= t; got += t;
          // ★ 12/18 同じ依頼Noの版（26-40532 の 20本と100本）は1つにまとめ、当てた本数を足す
          var k = o.no + '|' + o.size + '|' + o.src, u = used[k] = used[k] || { no: o.no, size: o.size, qty: 0, dest: o.dest, src: o.src };
          u.qty += t;
          if (!u.dest && o.dest) u.dest = o.dest;
        });
        l.引当 = got;
      });
      it.orders = Object.keys(used).map(function (k) { return used[k]; });
    });
    /* ★ 12/24 予定の本数を減らすと、入りきらない注文が画面に出なかった（12/25 が 360→180 でも「引当済」）。
       途中まで当たった注文の残り（＝便に入りきらない）と、最近直した便なら同じ行き先・サイズの丸ごと余った注文も出す。
       直していない便の丸ごとの余りは、別のトラックで出る注文かもしれないので出さない。同じ注文は1つの便にだけ */
    Object.keys(pool).forEach(function (reg) {
      var its = d.items.filter(function (it) { return ctnr_region_(it.name) === reg; });
      if (!its.length) return;
      var fixed = its.filter(function (it) { return it.変更; }).pop();
      pool[reg].forEach(function (o) {
        if (o.left <= 0) return;
        var it = null;
        if (o.left < o.qty || fixed) it = its.filter(function (x) { return x.orders.some(function (u) { return u.no === o.no && u.size === o.size; }); }).pop();
        if (!it && fixed && (fixed.lines.some(function (l) { return base(l.size) === o.size; }) || String(fixed.前 || '').indexOf(o.size.replace('kg', 'k')) >= 0)) it = fixed;
        if (!it) return;
        var ls = it.残り = it.残り || [], u = ls.filter(function (x) { return x.no === o.no && x.size === o.size; })[0];
        if (u) u.qty += o.left; else ls.push({ no: o.no, size: o.size, qty: o.left, dest: o.dest, src: o.src });
      });
    });
  });
  return days;
}

/* 行き先ごと・サイズごとの合計（純関数） */
function ctnr_totals_(days) {
  var by = {};
  (days || []).forEach(function (d) {
    d.items.forEach(function (it) {
      var k = it.name.replace(/コンテナ.*$/, '') || 'コンテナ';
      var t = by[k] = by[k] || { 行き先: k, 台: 0, '20kg': 0, '50kg': 0 };
      var n = /(\d+)\s*$/.exec(it.name);
      t.台 += it.台 != null ? it.台 : n ? Number(n[1]) : 1;
      Object.keys(it.q).forEach(function (z) { t[z] = (t[z] || 0) + it.q[z]; });
    });
  });
  return Object.keys(by).map(function (k) { return by[k]; });
}

/* フォルダの予定表（新しい月から）。Excel・スプレッドシートだけ（古い PDF は読まない） */
function ctnr_files_() {
  var files = ychk_list_("'" + CTNR_CONFIG.FOLDER_ID + "' in parents and trashed = false and (mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'application/vnd.ms-excel' or mimeType = 'application/vnd.google-apps.spreadsheet')",
                          'id, name, modifiedTime, mimeType');
  files = files.filter(function (f) { return f.id !== CTNR_CONFIG.SHEET_ID; });   // みんなで直す予定表を同じフォルダに置いても、Excel として読まない
  // 同じ月の rev は新しいほう（更新日時の新しい順に並べて、月で1つ）
  files.sort(function (a, b) { return String(a.modifiedTime) < String(b.modifiedTime) ? 1 : -1; });
  return files;
}

/* 1ファイルを読む（ファイルごとにキャッシュ） */
function ctnr_readFile_(f) {
  var mt = String(f.modifiedTime || '').replace(/\D/g, '');
  var key = 'ctnrF1_' + f.id + '_' + mt;
  var hit = nc_peek_(key);
  if (hit) return hit;
  /* ★ 12/16 落合さん「コンテナ予定表毎回読み込みダルい」：Excel をスプレッドシートにする（数秒）のは、ファイルが変わったときだけ。
       読んだ結果はスクリプトの設定にも残す（キャッシュは6時間で消えるが、こちらは消えない）。ファイルごとに1つ（新しい版で上書き） */
  var props = PropertiesService.getScriptProperties(), pkey = 'ctnrP_' + f.id;
  try {
    var saved = JSON.parse(props.getProperty(pkey) || 'null');
    if (saved && saved.mt === mt && saved.data) { nc_put_(key, saved.data, 21600); return saved.data; }
  } catch (eP) { /* 読めなければ読み直す */ }
  var values, tmp = null;
  try {
    var id = f.id;
    if (f.mimeType !== 'application/vnd.google-apps.spreadsheet') {
      tmp = Drive.Files.create({ name: 'tmp_container_plan', mimeType: MimeType.GOOGLE_SHEETS },
        DriveApp.getFileById(f.id).getBlob(), { supportsAllDrives: true });
      id = tmp.id;
    }
    values = SpreadsheetApp.openById(id).getSheets()[0].getDataRange().getDisplayValues();
  } finally {
    if (tmp) { try { Drive.Files.remove(tmp.id); } catch (e) { /* 消せなくても読めている */ } }
  }
  var out = ctnr_parse_(values);
  out.file = f.name;
  out.url = 'https://drive.google.com/file/d/' + f.id + '/view';
  nc_put_(key, out, 21600);
  try { props.setProperty(pkey, JSON.stringify({ mt: mt, data: out })); } catch (eS) { /* 大きすぎて残せなくても動く */ }
  return out;
}

// ===== みんなで直す予定表（Google スプレッドシート） =====
var CTNR_SIZES = ['20kg', '20kg 3P', '50kg', '30kg'];

/* 「予定」タブの値 → 便（純関数）。1行＝1便。日付か行き先の無い行は飛ばす */
function ctnr_sheetRows_(values) {
  var hdr = ((values || [])[0] || []).map(function (h) { return String(h).trim(); });
  var at = function (r, h) { var i = hdr.indexOf(h); return i < 0 || r[i] == null ? '' : r[i]; };
  var out = [];
  (values || []).slice(1).forEach(function (r) {
    var d = nc_dateText_(at(r, '日付'), 'yyyy-MM-dd').replace(/\//g, '-').slice(0, 10), dest = ctnr_norm_(at(r, '行き先'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !dest) return;
    var q = {};
    CTNR_SIZES.forEach(function (z) { var n = Number(String(at(r, z)).replace(/,/g, '')) || 0; if (n > 0) q[z] = n; });
    var up = at(r, '更新');
    out.push({ 日付: d, 行き先: dest, 台数: at(r, '台数') === '' ? '' : Number(at(r, '台数')) || 0, 刻印月: ctnr_norm_(at(r, '刻印月')), q: q,
               状態: ctnr_norm_(at(r, '状態')) || '予定', メモ: ctnr_norm_(at(r, 'メモ')), 更新: up && typeof up.getTime === 'function' ? up.getTime() : 0,
               前: ctnr_norm_(at(r, '変更前（自動）')) });
  });
  return out;
}

/* 便 → 日ごとの形（ctnr_parse_ の days と同じ形）（純関数）。取消は出さない */
function ctnr_sheetDays_(rows, nowMs) {
  var by = {};
  (rows || []).forEach(function (r) {
    if (r.状態 === '取消') return;
    var day = by[r.日付] = by[r.日付] || { date: r.日付, items: [] };
    var it = { name: r.行き先 + 'コンテナ' + (r.台数 || ''), 台: r.台数 === '' ? 1 : r.台数, 状態: r.状態, メモ: r.メモ, 変更: !!(r.更新 && nowMs && nowMs - r.更新 < 3 * 864e5), lines: [], q: {} };
    if (it.変更 && r.前) it.前 = r.前;   // シートの式が作った「（前：20k 360）」
    CTNR_SIZES.forEach(function (z) {
      if (!r.q[z]) return;
      it.lines.push({ 刻印: r.刻印月, size: z, qty: r.q[z] });
      var b = z.replace(' 3P', '');
      it.q[b] = (it.q[b] || 0) + r.q[z];
    });
    day.items.push(it);
  });
  return Object.keys(by).sort().map(function (k) { return by[k]; });
}

/* Excel の1か月ぶん → 「予定」に足す便（純関数）。1つの便に刻印月が2つあれば行を分け、台数は最初の行だけ */
function ctnr_excelRows_(days, month) {
  var out = [];
  (days || []).forEach(function (d) {
    if (d.date.slice(0, 7) !== month) return;
    d.items.forEach(function (it) {
      var nm = ctnr_norm_(it.name), m = /(\d+)\s*$/.exec(nm), by = {}, order = [];
      it.lines.forEach(function (l) { var k = l.刻印 || ''; if (!by[k]) { by[k] = {}; order.push(k); } by[k][l.size] = (by[k][l.size] || 0) + l.qty; });
      order.forEach(function (k, i) {
        out.push({ 日付: d.date, 行き先: nm.replace(/\s*(コンテナ|トラック|便|チャーター).*$/, '') || nm, 台数: i ? 0 : m ? Number(m[1]) : 1, 刻印月: k, q: by[k], 状態: '予定', メモ: i ? '上の行と同じ便' : '' });
      });
    });
  });
  return out;
}

/* 便を短い文に（「東北 2台 20kg 360」） */
function ctnr_rowText_(r) {
  return r.行き先 + ' ' + (r.台数 === '' ? '' : r.台数 + '台 ') + CTNR_SIZES.filter(function (z) { return r.q[z]; }).map(function (z) { return z + ' ' + r.q[z]; }).join('・');
}
function ctnr_md_(d) { return Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)); }

/* 直した版の Excel と予定表のちがい（純関数）→ ['12/22 Excel：東北 2台 20kg 320／予定表：東北 2台 20kg 360', …] */
function ctnr_diff_(excel, sheet) {
  var g = function (rows) { var m = {}; rows.forEach(function (r) { if (r.状態 !== '取消') (m[r.日付] = m[r.日付] || []).push(ctnr_rowText_(r)); }); return m; };
  var a = g(excel), b = g(sheet), out = [];
  Object.keys(Object.assign({}, a, b)).sort().forEach(function (d) {
    var x = (a[d] || []).sort().join('、'), y = (b[d] || []).sort().join('、');
    if (x !== y) out.push(ctnr_md_(d) + ' Excel：' + (x || 'なし') + '／予定表：' + (y || 'なし'));
  });
  return out;
}

/* ★ 前に見たときと比べて、「変更履歴」に残っていない変更を見つける（純関数）。
     シートに付けたスクリプト（onEdit）は、行ごと消したとき・スマホ以外の道具で書いたときには動かない。
     直した行は「更新」が前に見た時刻より新しければ onEdit が残しているので、ここでは数えない。
     old・now は ctnr_sheetRows_ の形、t は前に見た時刻（ms）。→ [[便, 項目, 前, 後, 種類]] */
function ctnr_missed_(old, now, t) {
  var F = ['日付', '行き先', '台数', '刻印月'].concat(CTNR_SIZES, ['状態', 'メモ']);
  var v = function (r, f) { var x = CTNR_SIZES.indexOf(f) >= 0 ? r.q[f] : r[f]; return x == null ? '' : String(x); };
  var sig = function (r) { return F.map(function (f) { return v(r, f); }).join('|'); };
  var a = (old || []).slice(), b = (now || []).slice();
  var take = function (same) {   // 組にできたものを両方から抜く
    var pairs = [];
    a = a.filter(function (x) {
      for (var i = 0; i < b.length; i++) if (same(x, b[i])) { pairs.push([x, b[i]]); b.splice(i, 1); return false; }
      return true;
    });
    return pairs;
  };
  take(function (x, y) { return sig(x) === sig(y); });
  var pairs = take(function (x, y) { return x.日付 === y.日付 && x.行き先 === y.行き先; })
    .concat(take(function (x, y) { return x.行き先 === y.行き先 && JSON.stringify(x.q) === JSON.stringify(y.q); }));
  // 日付も行き先も直した行：onEdit が残している（更新が新しい）ものがあれば、消えたとは見ない
  pairs = pairs.concat(take(function (x, y) { return y.更新 > t; }));
  var out = [], nm = function (r) { return ctnr_md_(r.日付) + ' ' + r.行き先; };
  pairs.forEach(function (p) {
    if (p[1].更新 > t) return;
    F.forEach(function (f) { if (v(p[0], f) !== v(p[1], f)) out.push([nm(p[1]), f, v(p[0], f), v(p[1], f), f === '状態' && p[1].状態 === '取消' ? '取消' : '変更']); });
  });
  a.forEach(function (r) { out.push([nm(r), '行ごと', ctnr_rowText_(r), '', '行を消した']); });
  b.forEach(function (r) { if (!(r.更新 > t)) out.push([nm(r), '行ごと', '', ctnr_rowText_(r), '新しい便']); });
  return out;
}

/* 「変更履歴」に足す（新しいものを上に） */
function ctnr_log_(ss, lines, who) {
  var sh = ss.getSheetByName(CTNR_CONFIG.SHEET_LOG);
  if (!sh || !lines.length) return;
  var now = new Date();
  sh.insertRowsBefore(2, lines.length);
  sh.getRange(2, 1, lines.length, 7).setValues(lines.map(function (l) { return [now, who].concat(l); }));
}

/* 本数 → 「積み方」の名前（「20k 180＋50k 80」）（純関数） */
function ctnr_packName_(q) {
  var L = { '20kg': '20k', '20kg 3P': '3P', '50kg': '50k', '30kg': '30k' };
  return CTNR_SIZES.filter(function (z) { return q[z]; }).map(function (z) { return L[z] + ' ' + q[z]; }).join('＋');
}

/* Excel の便を「予定」のいちばん下に足す。列は見出しの名前で探す（曜日・合計本数は式なので書かない）。
   積み方は「リスト」にある名前のときだけ入れる */
function ctnr_append_(ss, sheet, rows) {
  var col = sheet.getRange(1, 1, sheet.getMaxRows(), 1).getValues(), last = 1;
  col.forEach(function (c, i) { if (c[0] !== '' && c[0] != null) last = i + 1; });
  if (last + rows.length > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 200);
  var hdr = sheet.getDataRange().getValues()[0].map(function (h) { return String(h).trim(); }), now = new Date(), packs = {};
  var li = ss.getSheetByName(CTNR_CONFIG.SHEET_LIST), lv = li ? li.getDataRange().getValues() : [[]];
  var pc = lv[0].map(function (h) { return String(h).trim(); }).indexOf('積み方');
  if (pc >= 0) lv.slice(1).forEach(function (r) { if (r[pc]) packs[String(r[pc]).trim() + '|' + r[pc + 1]] = true; });
  var val = { 日付: function (r) { return r.日付.replace(/-/g, '/'); }, 行き先: function (r) { return r.行き先; }, 台数: function (r) { return r.台数; },
              積み方: function (r) { var n = ctnr_packName_(r.q); return packs[n + '|' + r.台数] ? n : ''; }, 刻印月: function (r) { return r.刻印月; },
              状態: function (r) { return r.状態; }, メモ: function (r) { return r.メモ; }, 更新: function () { return now; } };
  CTNR_SIZES.forEach(function (z) { val[z] = function (r) { return r.q[z] || ''; }; });
  hdr.forEach(function (h, i) {
    if (val[h]) sheet.getRange(last + 1, i + 1, rows.length, 1).setValues(rows.map(function (r) { return [val[h](r)]; }));
  });
}

/* 予定表を読む。excels：[{ month, id, name, days }]（月ごとにいちばん新しい Excel。今月から先）。
   ・予定表に1便も無い月の Excel は取り込む（1つの月につき1度だけ。人が消した月を入れ直さないように覚える）
   ・取り込んだあとで直した版（別のファイル）が来たら、書き換えずにちがいを知らせる
   → { rows, url, notes } */
function ctnr_syncSheet_(excels) {
  var ss = SpreadsheetApp.openById(CTNR_CONFIG.SHEET_ID), sh = ss.getSheetByName(CTNR_CONFIG.SHEET_PLAN), notes = [];
  var t = 0, read = function () { t = Date.now(); return ctnr_sheetRows_(sh.getDataRange().getValues()); };   // t：読む直前の時刻（読んだあとの手直しを取りこぼさない）
  var rows = read(), url = ss.getUrl();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return { rows: rows, url: url, notes: notes };   // ほかが書いている：読むだけ
  try {
    var props = PropertiesService.getScriptProperties(), done = {}, snap = null;
    try { done = JSON.parse(props.getProperty(CTNR_CONFIG.PROP_IMPORTED) || 'null') || Object.assign({}, CTNR_CONFIG.IMPORTED0); } catch (e1) { done = Object.assign({}, CTNR_CONFIG.IMPORTED0); }
    try { snap = JSON.parse(props.getProperty(CTNR_CONFIG.PROP_SNAP) || 'null'); } catch (e2) { snap = null; }
    if (snap && snap.rows) {
      try { ctnr_log_(ss, ctnr_missed_(snap.rows, rows.filter(function (r) { return r.日付 >= snap.from; }), snap.t), '（自動で検出）'); }
      catch (eL) { Logger.log('コンテナ予定：変更履歴: ' + String(eL)); }
    }
    var added = false, saved = false;
    (excels || []).forEach(function (x) {
      var mine = rows.filter(function (r) { return r.日付.slice(0, 7) === x.month; }), ex = ctnr_excelRows_(x.days, x.month);
      if (!ex.length || done[x.month] === x.id) return;
      if (!mine.length && !done[x.month]) {
        ctnr_append_(ss, sh, ex);
        ctnr_log_(ss, [[Number(x.month.slice(5)) + '月分', '取り込み', '', ex.length + '便（' + x.name + '）', '取り込み']], '（自動）');
        done[x.month] = x.id; added = true;
        return;
      }
      var df = ctnr_diff_(ex, mine);
      if (!df.length) { done[x.month] = x.id; saved = true; return; }   // 同じになった：この版はもう比べない
      notes.push('神鋼機器の新しい表（' + x.name + '）と予定表がちがいます。' + df.slice(0, 6).join('　') + (df.length > 6 ? '　ほか' + (df.length - 6) + '日' : ''));
    });
    if (added || saved) props.setProperty(CTNR_CONFIG.PROP_IMPORTED, JSON.stringify(done));
    if (added) { SpreadsheetApp.flush(); rows = read(); }
    // 次に比べるぶん（40日前から。設定に入る大きさに）
    var from = Utilities.formatDate(new Date(t - 40 * 864e5), 'Asia/Tokyo', 'yyyy-MM-dd');
    try {
      props.setProperty(CTNR_CONFIG.PROP_SNAP, JSON.stringify({ t: t, from: from, rows: rows.filter(function (r) { return r.日付 >= from; }).map(function (r) { var c = Object.assign({}, r); delete c.更新; return c; }) }));
    } catch (e3) { props.deleteProperty(CTNR_CONFIG.PROP_SNAP); Logger.log('コンテナ予定：控えが大きすぎます: ' + String(e3)); }
  } finally { lock.releaseLock(); }
  return { rows: rows, url: url, notes: notes };
}

/* 予定表が最後に直された時刻（ms）。分からなければ 0 */
function ctnr_sheetTime_() {
  try { return DriveApp.getFileById(CTNR_CONFIG.SHEET_ID).getLastUpdated().getTime(); } catch (e) { return 0; }
}

/* 画面用：コンテナ予定（先月から先、日付の順）。
   ★ 予定表が直されていたら、控えがあっても作り直す（直してすぐアプリに出る） */
function getContainerPlan(force) {
  var stamp = ctnr_sheetTime_();
  if (force !== true) { var hit = nc_peek_(CTNR_CONFIG.CACHE); if (hit && stamp > (hit.sheetAt || 0)) force = true; }
  return nc_cached_(CTNR_CONFIG.CACHE, force === true, CTNR_CONFIG.TTL, function () {
    var out = { error: null, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), sheetAt: stamp, months: [], days: [], totals: [],
                today: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd') };
    try {
      /* ★ 12/24 予定表（スプレッドシート）を先に。先月から先の月を出す。予定表に無い月だけ Excel から */
      var seen = {}, thisM = out.today.slice(0, 7);
      var prevM = (function (y, m) { return m === 1 ? (y - 1) + '-12' : y + '-' + ('0' + (m - 1)).slice(-2); })(Number(thisM.slice(0, 4)), Number(thisM.slice(5, 7)));
      var books = [], got = {}, bad = false;
      ctnr_files_().slice(0, 6).forEach(function (f) {
        try {
          var x = ctnr_readFile_(f), mk = x.year && x.month ? x.year + '-' + ('0' + x.month).slice(-2) : '';
          if (!mk || mk < prevM || got[mk]) return;            // 同じ月は新しい版だけ
          got[mk] = true;
          books.push({ month: mk, id: f.id, name: f.name, r: x });
        } catch (e1) { bad = true; out.notes = (out.notes || []).concat(f.name + ' が読めませんでした'); }
      });
      try {
        var sy = ctnr_syncSheet_(bad ? [] : books.filter(function (b) { return b.month >= thisM; }).map(function (b) { return { month: b.month, id: b.id, name: b.name, days: b.r.days }; }));
        out.sheetUrl = sy.url;
        if (sy.notes.length) out.notes = (out.notes || []).concat(sy.notes);
        var sd = {};
        ctnr_sheetDays_(sy.rows, Date.now()).forEach(function (d) { var m = d.date.slice(0, 7); if (m >= prevM) (sd[m] = sd[m] || []).push(d); });
        sy.rows.forEach(function (r) { var m = r.日付.slice(0, 7); if (m >= prevM && !sd[m]) sd[m] = []; });   // 全部取消の月も予定表が正
        Object.keys(sd).forEach(function (m) {
          seen[m] = true;
          out.months.push({ month: m, file: 'コンテナ・トラック予定表', url: sy.url, sheet: true, totals: ctnr_totals_(sd[m]) });
          sd[m].forEach(function (d) { out.days.push(Object.assign({ src: m }, d)); });
        });
      } catch (eS) { out.notes = (out.notes || []).concat('予定表（スプレッドシート）が読めないので、神鋼機器の Excel から出しています'); Logger.log('コンテナ予定：予定表: ' + String(eS)); }
      books.forEach(function (f) {
        var r = f.r;
        var mk = f.month;
        if (seen[mk]) return;                                   // 予定表にある月
        seen[mk] = true;
        out.months.push({ month: mk, file: r.file, url: r.url, totals: ctnr_totals_(r.days) });
        r.days.forEach(function (d) { out.days.push(Object.assign({ src: mk }, d)); });
      });
      out.months.sort(function (a, b) { return a.month < b.month ? -1 : 1; });
      // 同じ日が2つの月の表にあれば（月の変わり目）、その月の表のほうを採る
      var byDate = {};
      out.days.forEach(function (d) { if (!byDate[d.date] || d.src === d.date.slice(0, 7)) byDate[d.date] = d; });
      out.days = Object.keys(byDate).sort().map(function (k) { var d = byDate[k]; delete d.src; return d; });
      if (!out.months.length) out.error = 'コンテナ予定表（Excel）が見つかりません';
      // ★ 12/18 引当済みの本数（指図書＝容器番号まで、計画表の引当数＝基幹で）。今日の2週間前から
      try {
        var from = Utilities.formatDate(new Date(Date.now() - 14 * 864e5), 'Asia/Tokyo', 'yyyy-MM-dd');
        var ds = out.days.filter(function (d) { return d.date >= from; });
        if (ds.length) {
          var pref = function (a) { return typeof work_pref_ === 'function' ? work_pref_(a) : ''; };
          var wo = work_orders_(shipact_values_(), from, ds[ds.length - 1].date);
          // ★ 12/18 「下の字なに？」：崩れた出荷先名は写しの名前、それも無ければ「（名前が読めません）」
          try { work_applyCopyNames_(wo, work_copyEntriesAll_()); } catch (eN) { /* 名前は元のまま */ }
          work_hideGarbled_(wo);
          var sz = wo.map(function (o) { return { no: o.no, date: o.date, size: shpd_size_(o.size) || o.size, qty: o.qty, pref: pref(o.addr), dest: o.dest }; });
          var ow = nc_peek_(ORDW_CACHE_KEY), pl = [];
          (ow && ow.all || []).forEach(function (v) {
            if (!v || v.指図書 || !(Number(v.引当数) > 0)) return;
            pl.push({ no: v.依頼No, date: v.希望日, size: v.サイズ, qty: Number(v.引当数), pref: pref(v.住所), dest: v.出荷先 });
          });
          ctnr_alloc_(ds, sz, pl);
          out.allocAt = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'HH:mm');
        }
      } catch (eA) { out.notes = (out.notes || []).concat('引当済みを調べられませんでした'); }
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
