/**
 * 野田組 業務ダッシュボード — 受注 → 引当 → 指図書 を一続きにする（試作）
 * ------------------------------------------------------------------
 * ★ 12/30 落合さん「提案書の前に受注、引き当て、指図書制作など一連で出来る様にしたい」→「今は構想段階だけ　作るだけだよ」。
 *   ダッシュボードとは別の入口（URL の末尾に ?page=flow）。今の画面・今の仕事には影響しない。
 *
 * ★ 書く所はこの試作専用のスプレッドシート「受注〜指図書（試作）の記録」と、フォルダ「指図書の下書き（試作）」だけ
 *   （どちらも最初に書くときに作る。番号はスクリプトの設定に覚える）。
 *   基幹のCSV・計画表・入込場マスタ・生産ロット・実績には書かない。
 *
 * ★ 引き当てられる番号の元は 基幹の容器在庫照会CSV（引当可能数がある行。O.No.・仕様・刻印月つき）。
 *   そこから、CSVの日より後に出た指図書の番号と、この試作で引き当てた番号を除く。
 *   （前の「引当の案」noda_alloc_plan.js は生産ロットの表の若い番号から。実際の指図書と1本も合っていなかった）
 * ★ 計画表は PDF.js で画面側が読む（文字の位置で列が分かるので、2行目のマーク板No・時間指定・整理Noまで正確に取れる）。
 * ★ マークの図は、同じマーク板Noの前の指図書（Drive の全文検索）から写す。
 *
 * 名前の衝突に注意：内部関数はすべて flow_ 接頭辞。画面は flow_page.html。
 */
var FLOW_CONFIG = {
  SS_NAME: '受注〜指図書（試作）の記録', SS_PROP: 'FLOW_SS_ID', SHEET: '引当',
  DIR_NAME: '指図書の下書き（試作）', DIR_PROP: 'FLOW_DIR_ID',
  HEADERS: ['記録ID', '日時', '記録した人', '依頼No', '枝番', '品目', '出荷先', '注文の本数', '出荷希望日', '容器番号', '引当の本数',
            '取消', '取消日時', '取消した人', '指図書', '指図書の日時', '入力した内容'],
  // ★ 12/31 落合さんの「容器マーク注文書」（claude.ai のページ）を写して、番号を付けて残す（?page=mark。gas/mark_page.html は tools/mark_import.js で作る）
  MARK_SHEET: 'マーク注文',
  MARK_HEADERS: ['注文番号', '版', '日時', '記録した人', '区分', '名称', '得意先', '容器', '本数', 'マーク板No', '整理番号', '保有枚数', '依頼No', '内容', '図のファイル', 'データのファイル'],
  // 入口のURL。ScriptApp.getService().getUrl() は、配備がいくつもあると別の（古い）配備を返すことがあるので決めておく
  URL: 'https://script.google.com/a/macros/nodagumi40.com/s/AKfycbwxqaHutswueMr_P_FEKqcIl9i0ffPGv_AMxTFRIMFFuLJKgYeawNDa-GNsfDns1kM9/exec',
  MAX_PDF: 20 * 1024 * 1024, MAX_QTY: 2000, MARK_SHOW: 4
};

function flow_page_() {
  return HtmlService.createHtmlOutputFromFile('flow_page').setTitle('受注〜指図書（試作）')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function flow_markPage_() {
  return HtmlService.createHtmlOutputFromFile('mark_page').setTitle('容器マーク注文書（試作）')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* 'HER15721〜15740,HER15801' ⇔ [{ p, a, b, w }]（純関数）。w＝番号のけた数 */
function flow_spanText_(spans) {
  var pad = function (n, w) { var t = String(n); while (t.length < (w || 0)) t = '0' + t; return t; };
  return (spans || []).map(function (s) { return s.p + pad(s.a, s.w) + (s.b > s.a ? '〜' + pad(s.b, s.w) : ''); }).join(',');
}
function flow_parseSpans_(text) {
  return String(text || '').split(',').map(function (x) {
    var m = /^([A-Z]{2,4})(\d{3,6})(?:〜(\d{3,6}))?$/.exec(x.trim());
    return m ? { p: m[1], a: Number(m[2]), b: Number(m[3] || m[2]), w: m[2].length } : null;
  }).filter(function (s) { return s && s.b >= s.a; });
}
function flow_count_(spans) { return (spans || []).reduce(function (t, s) { return t + s.b - s.a + 1; }, 0); }

/* 在庫CSVの値 → 引き当てられる番号の範囲 [O.No., 接頭辞, 始め, 終わり, 仕様, 刻印月, けた数, バルブ]（純関数）。1行目は見出し */
function flow_stockRows_(values) {
  var out = [];
  (values || []).forEach(function (r, i) {
    if (i === 0) return;
    var a = recon_splitNo_(r[7]), b = recon_splitNo_(r[8] || r[7]);
    if (!a || !b || a.pre !== b.pre || b.n < a.n || !(Number(String(r[12] || '').replace(/,/g, '')) > 0)) return;
    out.push([String(r[2] || '').trim(), a.pre, a.n, b.n, String(r[13] || '').replace(/["\s]/g, '').replace(/^[−－-]+$/, ''),
              String(r[6] || '').replace(/^'/, '').trim(), a.w, String(r[14] || '').trim()]);
  });
  return out;
}

/* 記録の表 → 画面で使う形（純関数）。取り消したものは外す */
function flow_recs_(rows) {
  return (rows || []).filter(function (r) { return r.記録ID && !r.取消; }).map(function (r) {
    return { id: r.記録ID, at: r.日時, by: r.記録した人, no: r.依頼No, eda: r.枝番, type: r.品目, dest: r.出荷先, qty: Number(r.注文の本数) || 0,
             date: r.出荷希望日, spans: flow_parseSpans_(r.容器番号), n: Number(r.引当の本数) || 0, pdf: r.指図書 || '', pdfAt: r.指図書の日時 || '',
             input: r.入力した内容 || '', row: r.__row };
  });
}

/* 引き当ててよいか（純関数）。だめなら理由。stock: flow_stockRows_、issued: [[接頭辞,始,終,依頼No]]、recs: flow_recs_ */
function flow_check_(v, stock, issued, recs) {
  var spans = v.spans || [], n = flow_count_(spans);
  if (!/^\d{2}-\d{3,6}$/.test(v.no || '')) return '依頼Noが読めません';
  if (!n) return '容器番号がありません';
  if (n > FLOW_CONFIG.MAX_QTY) return '本数が多すぎます';
  if (n > Number(v.qty)) return '注文の本数（' + v.qty + '本）より多く取っています';
  if (recs.some(function (r) { return r.no === v.no && Number(r.eda) === Number(v.eda); })) return 'この注文はもう引き当ててあります。やり直すときは先に取り消してください';
  var ok = {}, used = {}, why = '';
  stock.forEach(function (s) { if (s[0] === v.type) for (var i = s[2]; i <= s[3]; i++) ok[s[1] + i] = true; });
  issued.forEach(function (s) { if (s[2] - s[1] < 5000) for (var i = s[1]; i <= s[2]; i++) used[s[0] + i] = '指図書が出ています（' + s[3] + '）'; });
  recs.forEach(function (r) { r.spans.forEach(function (s) { for (var i = s.a; i <= s.b; i++) used[s.p + i] = 'ほかの注文（' + r.no + '）に引き当ててあります'; }); });
  var seen = {};
  spans.forEach(function (s) {
    for (var i = s.a; i <= s.b && !why; i++) {
      var k = s.p + i;
      if (seen[k]) why = k + ' が2回入っています';
      else if (used[k]) why = k + ' は' + used[k];
      else if (!ok[k]) why = k + ' は基幹の在庫で引き当てできる番号にありません';
      seen[k] = true;
    }
  });
  return why;
}

// ===== 試作専用の記録 =====
function flow_tab_(name, headers, make) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty(FLOW_CONFIG.SS_PROP), ss = null;
  if (id) ss = SpreadsheetApp.openById(id);
  else if (!make) return null;
  else { ss = SpreadsheetApp.create(FLOW_CONFIG.SS_NAME); props.setProperty(FLOW_CONFIG.SS_PROP, ss.getId()); }
  var sh = ss.getSheetByName(name);
  if (!sh && make) {
    var first = ss.getSheets()[0];
    sh = first.getLastRow() === 0 ? first.setName(name) : ss.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function flow_sheet_(make) { return flow_tab_(FLOW_CONFIG.SHEET, FLOW_CONFIG.HEADERS, make); }
function flow_dir_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty(FLOW_CONFIG.DIR_PROP);
  if (id) return DriveApp.getFolderById(id);
  var dir = DriveApp.createFolder(FLOW_CONFIG.DIR_NAME); props.setProperty(FLOW_CONFIG.DIR_PROP, dir.getId()); return dir;
}
function flow_readRecs_() {
  var sh = flow_sheet_(false);
  return sh ? flow_recs_(work_table_(sh.getDataRange().getValues())) : [];
}
function flow_who_() { try { return Session.getActiveUser().getEmail() || ''; } catch (e) { return ''; } }
function flow_locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'ほかの人が書いています。少し待ってもう一度押してください' };
  try { return fn(); } catch (e) { return { ok: false, error: String(e && e.message || e) }; } finally { lock.releaseLock(); }
}

/* 指図書の番号の終わりを、処理した順の新しいほうから [{ p, b, no }]（純関数）。
   紙の束は後ろから取り込まれるので、まとめて取り込まれた中（間が10分以内）では先に入ったものほどあとに処理したもの */
function flow_lasts_(ranges, max) {
  var ms = function (t) { var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : 0; };
  var xs = (ranges || []).filter(function (r) { return r && r.prefix && r.b >= r.a && ms(r.at); }).map(function (r) { return { t: ms(r.at), p: String(r.prefix).toUpperCase(), b: Number(r.b), no: r.no }; })
    .sort(function (a, b) { return a.t - b.t; });
  var batches = [], prev = -1e15;
  xs.forEach(function (x) { if (x.t - prev > 600000) batches.push([]); batches[batches.length - 1].push(x); prev = x.t; });
  var out = [], seen = {};
  batches.reverse().forEach(function (g) { g.forEach(function (x) { var k = x.p + x.no; if (!seen[k] && out.length < max) { seen[k] = true; out.push({ p: x.p, b: x.b, no: x.no }); } }); });
  return out;
}

/* 引き当てられる在庫（CSV）と、そのあとに出た指図書 */
function flow_stock_() {
  var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID), key = inv_fileDateKey_(f.getName()), t = String(key || '');
  var day = t.length === 8 ? t.slice(0, 4) + '-' + t.slice(4, 6) + '-' + t.slice(6) : '';
  var ranges = shipact_index_().ranges || [];
  var issued = ranges.filter(function (r) {
    return r && r.prefix && r.b >= r.a && String(r.proc || r.at || '').slice(0, 10) > day;
  }).map(function (r) { return [String(r.prefix).toUpperCase(), Number(r.a), Number(r.b), r.no]; });
  return { name: f.getName(), day: day, rows: flow_stockRows_(inv_readCsv_(f)), issued: issued, lasts: flow_lasts_(ranges, 80) };
}

// ===== 画面から =====

/* 開いたとき：在庫・記録・配車など（計画表のPDFは getFlowPlanPdf） */
function getFlowBase() {
  var out = { error: null, me: flow_who_(), today: nc_jst_(new Date(), 'yyyy-MM-dd'), at: nc_jst_(new Date(), 'yyyy-MM-dd HH:mm'),
              stock: null, recs: [], marks: [], places: [], extra: {}, notes: [], url: FLOW_CONFIG.URL };
  try {
    out.stock = flow_stock_();
    out.recs = flow_readRecs_();
    try { out.marks = flow_marks_(flow_markRows_()); } catch (eM) { out.notes.push('マーク注文が読めませんでした'); }
    try {
      lot_readAll_().forEach(function (l) {
        if ((l.状態 === '受検済' || l.状態 === '入庫済') && l.置場名) out.places.push([String(l.容器接頭辞).toUpperCase(), Number(l.容器No開始), Number(l.容器No終了), l.置場名]);
      });
    } catch (e1) { out.notes.push('置場が読めませんでした'); }
    // 配車・新しい・遅れ は、受注の画面の作り置きがあるときだけ（作り直すと重いので、無ければ出さない）
    var ow = nc_peek_(ORDW_CACHE_KEY);
    ((ow && ow.all) || []).forEach(function (o) {
      if (o.配車 || o.新しい || o.指図書 || (o.出荷 && o.出荷.済)) out.extra[o.依頼No + '-' + (Number(o.枝番) || 0)] =
        { 配車: o.配車 ? o.配車[0] : null, 新しい: !!o.新しい, 済: !!(o.指図書 || (o.出荷 && o.出荷.済)) };
    });
  } catch (e) { out.error = String(e && e.message || e); }
  return out;
}

/* いちばん新しい受注出荷計画表のPDF */
function getFlowPlanPdf() {
  try {
    var f = ord_getLatestFile_(ORDER_CONFIG.FOLDER_ID);
    return { ok: true, name: f.getName(), b64: Utilities.base64Encode(f.getBlob().getBytes()) };
  } catch (e) { return { ok: false, error: '受注出荷計画表を読めませんでした：' + String(e && e.message || e) }; }
}

/* 同じマーク板No（または同じ依頼No）の前の指図書。注文ごとに1枚。同じ依頼No → 新しい順、取消は最後（純関数） */
function flow_pickMarks_(files, max, no) {
  var by = {};
  (files || []).forEach(function (f) {
    var m = /(\d{2}-\d{5})-(\d+)/.exec(f.name);
    if (!m) return;
    var cancel = /取消/.test(f.name), old = by[m[1]];
    if (!old || (old.取消 && !cancel) || (old.取消 === cancel && f.modifiedTime > old.t)) by[m[1]] = { id: f.id, name: f.name, no: m[1], t: f.modifiedTime, 取消: cancel };
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (a.no === no) !== (b.no === no) ? (a.no === no ? -1 : 1) : a.取消 !== b.取消 ? (a.取消 ? 1 : -1) : a.t < b.t ? 1 : -1; }).slice(0, max);
}
function getFlowMarks(v) {
  try {
    var mark = String((v && v.mark) || ''), no = String((v && v.no) || ''), qs = [];
    if (/^\d{4,6}$/.test(mark)) qs.push("fullText contains '" + mark + "'");
    if (/^\d{2}-\d{5}$/.test(no)) qs.push("name contains '" + no + "'");
    if (!qs.length) return { ok: true, list: [] };
    var files = ychk_list_("name contains '出荷作業指図書' and mimeType = 'application/pdf' and trashed = false and (" + qs.join(' or ') + ')', 'id, name, modifiedTime', 'allDrives');
    return { ok: true, list: flow_pickMarks_(files, FLOW_CONFIG.MARK_SHOW, no) };
  } catch (e) { return { ok: false, error: '前の指図書を探せませんでした：' + String(e && e.message || e) }; }
}

/* 引き当てる */
function saveFlowAlloc(v) {
  return flow_locked_(function () {
    var spans = flow_parseSpans_(v && v.spans), recs = flow_readRecs_(), st = flow_stock_();
    var w = { no: String(v.no || ''), eda: Number(v.eda) || 0, type: String(v.type || ''), qty: Number(v.qty) || 0, spans: spans };
    var why = flow_check_(w, st.rows, st.issued, recs);
    if (why) return { ok: false, error: why, recs: recs };
    var cut = function (s) { return String(s == null ? '' : s).slice(0, 200); };
    var sh = flow_sheet_(true), now = nc_jst_(new Date(), 'yyyy-MM-dd HH:mm'), id = 'F' + now.replace(/\D/g, '') + '-' + Math.floor(Math.random() * 9000 + 1000);
    sh.appendRow([id, now, flow_who_(), w.no, String(w.eda), w.type, cut(v.dest), String(w.qty), cut(v.date), flow_spanText_(spans), String(flow_count_(spans)), '', '', '', '', '', '']);
    SpreadsheetApp.flush();
    return { ok: true, id: id, recs: flow_readRecs_() };
  });
}

/* 取り消す（行は消さずに印を付ける） */
function cancelFlowAlloc(id) {
  return flow_locked_(function () {
    var r = flow_readRecs_().filter(function (x) { return x.id === String(id); })[0];
    if (!r) return { ok: false, error: 'この引当は見つかりません（もう取り消されているかもしれません）', recs: flow_readRecs_() };
    flow_sheet_(true).getRange(r.row, FLOW_CONFIG.HEADERS.indexOf('取消') + 1, 1, 3).setValues([['取消', nc_jst_(new Date(), 'yyyy-MM-dd HH:mm'), flow_who_()]]);
    SpreadsheetApp.flush();
    return { ok: true, recs: flow_readRecs_() };
  });
}

/* 指図書の下書き（画面で作ったPDF）をしまう。v: { id, b64, input } */
function saveFlowSheetPdf(v) {
  return flow_locked_(function () {
    var r = flow_readRecs_().filter(function (x) { return x.id === String(v && v.id); })[0];
    if (!r) return { ok: false, error: 'この引当は見つかりません' };
    var b64 = String(v.b64 || '');
    if (b64.slice(0, 5) !== 'JVBER' || b64.length > FLOW_CONFIG.MAX_PDF * 1.34) return { ok: false, error: 'PDFを受け取れませんでした' };
    var name = '【下書き】出荷作業指図書_' + r.date.slice(2).replace(/-/g, '.') + '_' + r.no + '-' + r.eda + '.pdf';
    var f = flow_dir_().createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'application/pdf', name));
    flow_sheet_(true).getRange(r.row, FLOW_CONFIG.HEADERS.indexOf('指図書') + 1, 1, 3)
      .setValues([[f.getUrl(), nc_jst_(new Date(), 'yyyy-MM-dd HH:mm'), String(v.input || '').slice(0, 5000)]]);
    SpreadsheetApp.flush();
    return { ok: true, url: f.getUrl(), name: name, recs: flow_readRecs_() };
  });
}

// ===== マーク注文（容器マーク注文書） =====
function flow_markRows_() {
  var sh = flow_tab_(FLOW_CONFIG.MARK_SHEET, FLOW_CONFIG.MARK_HEADERS, false);
  return sh ? work_table_(sh.getDataRange().getValues()) : [];
}
/* 注文番号ごとに一番新しい版だけ・新しい順（純関数） */
function flow_marks_(rows) {
  var by = {};
  (rows || []).forEach(function (r) { if (r.注文番号 && (!by[r.注文番号] || Number(by[r.注文番号].版) <= Number(r.版))) by[r.注文番号] = r; });
  return Object.keys(by).map(function (k) { var r = by[k]; return { id: k, ver: Number(r.版) || 1, at: r.日時, kind: r.区分, name: r.名称, co: r.得意先, size: r.容器, qty: r.本数, plate: r.マーク板No, seiri: r.整理番号, count: r.保有枚数, no: r.依頼No }; })
    .sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1; });
}
function flow_markRow_(id) {
  return flow_markRows_().filter(function (r) { return r.注文番号 === String(id); }).sort(function (a, b) { return Number(b.版) - Number(a.版); })[0] || null;
}

/* 保存する。v: { id（直すとき）, forNo, kind, name, co, size, qty, plate, seiri, count, text, data（JSON）, fig（JPEG の base64） }。直しても前の版は残る */
function saveFlowMark(v) {
  return flow_locked_(function () {
    v = v || {};
    var fig = String(v.fig || ''), data = String(v.data || '');
    if (fig.slice(0, 4) !== '/9j/' || fig.length > 8e6) return { ok: false, error: '図を受け取れませんでした' };
    if (data.length > 2e7) return { ok: false, error: 'ロゴの画像が大きすぎます。小さい画像にしてください' };
    try { if (!JSON.parse(data).st) throw 0; } catch (e) { return { ok: false, error: '注文の内容を受け取れませんでした' }; }
    var rows = flow_markRows_(), id = String(v.id || ''), ver = 1, old = null;
    if (id) {
      old = flow_markRow_(id); if (!old) return { ok: false, error: id + ' は見つかりません' }; ver = Number(old.版) + 1;
    } else id = 'M-' + ('000' + (rows.reduce(function (m, r) { return Math.max(m, Number(String(r.注文番号).slice(2)) || 0); }, 0) + 1)).slice(-4);
    var dir = flow_dir_(), cut = function (x, n) { return String(x == null ? '' : x).slice(0, n || 100); };
    var f1 = dir.createFile(Utilities.newBlob(Utilities.base64Decode(fig), 'image/jpeg', id + '_' + ver + '版_図.jpg'));
    var f2 = dir.createFile(Utilities.newBlob(data, 'application/json', id + '_' + ver + '版.json'));
    flow_tab_(FLOW_CONFIG.MARK_SHEET, FLOW_CONFIG.MARK_HEADERS, true).appendRow([id, String(ver), nc_jst_(new Date(), 'yyyy-MM-dd HH:mm'), flow_who_(), cut(v.kind), cut(v.name), cut(v.co), cut(v.size), cut(v.qty), cut(v.plate), cut(v.seiri), cut(v.count),
      old ? old.依頼No : cut(v.forNo, 20), cut(v.text, 8000), f1.getId(), f2.getId()].map(function (x) { return /^[=+@-]/.test(x) ? "'" + x : x; }));   // 「=」などで始まる名前を式にしない
    SpreadsheetApp.flush();
    return { ok: true, id: id, ver: ver };
  });
}
/* 注文書を開き直すための中身 */
function getFlowMark(id) {
  try {
    var r = flow_markRow_(id); if (!r) return { ok: false, error: id + ' は見つかりません' };
    return { ok: true, id: r.注文番号, ver: Number(r.版), forNo: r.依頼No, data: DriveApp.getFileById(r.データのファイル).getBlob().getDataAsString('UTF-8') };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}
/* 指図書に入れる図 */
function getFlowMarkFig(id) {
  try {
    var r = flow_markRow_(id); if (!r) return { ok: false, error: id + ' は見つかりません' };
    return { ok: true, id: r.注文番号, ver: Number(r.版), text: r.内容, b64: Utilities.base64Encode(DriveApp.getFileById(r.図のファイル).getBlob().getBytes()) };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
}
function getFlowMarkList() { try { return { ok: true, marks: flow_marks_(flow_markRows_()) }; } catch (e) { return { ok: false, error: String(e && e.message || e) }; } }
