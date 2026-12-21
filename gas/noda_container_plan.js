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
  FOLDER_ID: '1LIoFjRBw4E7U_GkBm_S_SGMCI_9p0VG1',   // '010_コンテナ予定表
  CACHE: 'containerPlan4',   // 12/21 指図書と計画表の二重数えを直した
  TTL: 3600,   // 12/16 先読み（30分おき）でも作る
  MONTHS: 2                                          // 新しい月から何か月ぶん出すか（月末は翌月の表が来るので2つ）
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
      t.台 += n ? Number(n[1]) : 1;
      Object.keys(it.q).forEach(function (z) { t[z] = (t[z] || 0) + it.q[z]; });
    });
  });
  return Object.keys(by).map(function (k) { return by[k]; });
}

/* フォルダの予定表（新しい月から）。Excel・スプレッドシートだけ（古い PDF は読まない） */
function ctnr_files_() {
  var files = ychk_list_("'" + CTNR_CONFIG.FOLDER_ID + "' in parents and trashed = false and (mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'application/vnd.ms-excel' or mimeType = 'application/vnd.google-apps.spreadsheet')",
                          'id, name, modifiedTime, mimeType');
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

/* 画面用：コンテナ予定（新しい月から CTNR_CONFIG.MONTHS ぶん、日付の順） */
function getContainerPlan(force) {
  return nc_cached_(CTNR_CONFIG.CACHE, force === true, CTNR_CONFIG.TTL, function () {
    var out = { error: null, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), months: [], days: [], totals: [],
                today: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd') };
    try {
      var seen = {};
      ctnr_files_().forEach(function (f) {
        if (out.months.length >= CTNR_CONFIG.MONTHS) return;
        var r;
        try { r = ctnr_readFile_(f); } catch (e1) { out.notes = (out.notes || []).concat(f.name + ' が読めませんでした'); return; }
        if (!r.year || !r.month) return;
        var mk = r.year + '-' + (r.month < 10 ? '0' : '') + r.month;
        if (seen[mk]) return;                                   // 同じ月は新しい版だけ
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
          var wo = work_orders_(shipact_getSheet_().getDataRange().getValues(), from, ds[ds.length - 1].date);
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
