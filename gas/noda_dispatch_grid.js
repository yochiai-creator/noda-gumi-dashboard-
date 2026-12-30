/**
 * 野田組 業務ダッシュボード — 配車表（トラック運行スケジュール）の詳細グリッド
 * ------------------------------------------------------------------
 * 役割：配車表を「トラック × 日付」の表として画面に出し、アプリから編集できるようにする。
 *
 * ★ なぜGoogleスプレッドシートに移すのか
 *   元の配車表は .xlsx で、しかも毎日新しいファイルとして保存されている
 *   （ﾄﾗｯｸ運行ｽｹｼﾞｭｰﾙ...26.9.3.xlsx / ...26.9.4.xlsx …）。
 *   ・GASは .xlsx を読めるが書き込めない
 *   ・書けたとしても翌日また新しいファイルが来るので、編集が消える
 *   落合さんの判断で「アプリ側を正にする」ことにしたので、最新の .xlsx を
 *   一度だけGoogleスプレッドシートに変換し、以後はそれを読み書きする。
 *   変換後は基幹システムからのExcel出力を止めてもらう運用になる。
 *
 * ★ シートの構造（実物を解析して確定した）
 *   129行 × 2226列。21列で1週間のブロックが横に並ぶ。
 *   ブロックの先頭は「行2が『貸切便』の列」で見分けられる。
 *     +0            運送会社（グループの先頭行だけに入っている）
 *     +1            トラック名（車種＋運転手）
 *     +2 〜 +7      行き先6日分  ← ここを編集する
 *     +8            ｺﾝﾃﾅ／小口／合計／すべり止め のラベル
 *     +9 〜 +20     本数（20k/50k × 6日）
 *   行3〜33がトラック31台。行34〜37が集計行。
 *   行1に '20k'/'50k' が入っているのが本数の列、空なのが行き先の列。
 *   この違いで両者を確実に区別する（見出しの日付は両方に同じものが入る）。
 *
 * ★ セルの中身は4種類
 *   行き先（県名など）／ ←依頼No（引取）／ × （運休）／ お休み
 *
 * 名前の衝突に注意：内部関数はすべて dgrid_ 接頭辞にしてある。
 */

var DISP_GRID_CONFIG = {
  SHEET_NAME: '22年度',
  BLOCK_MARK: '貸切便',      // 行2にこれが入っている列がブロックの先頭
  BLOCK_WIDTH: 21,
  COL_COMPANY: 0,           // ブロック先頭からの相対列
  COL_TRUCK: 1,
  COL_DAY_FIRST: 2,
  COL_DAY_LAST: 7,
  ROW_YEAR: 0,              // 0始まり
  ROW_SUB: 1,               // '20k'/'50k' が入る行
  ROW_HEADER: 2,            // 「9/7(月)出 9/8(火)着」
  ROW_TRUCK_FIRST: 3,
  ROW_TRUCK_LAST: 33,

  PROP_SHEET_ID: 'dispatchGrid.sheetId',
  PROP_BACKUP_ID: 'dispatchGrid.backupId',
  SPREADSHEET_TITLE: 'トラック運行スケジュール（アプリ編集用）',
  EDIT_LOG_SHEET: '編集ログ'
};

// ===== 公開関数：最新のExcelをGoogleスプレッドシートに変換する（一度だけ） =====
// ★ 変換前のExcelはそのまま残る。変換したスプレッドシートのバックアップも
//   1つ作っておく（アプリから書き込む前の状態に戻せるようにするため）。
function 配車表をスプレッドシートに移す() {
  var props = PropertiesService.getScriptProperties();
  var existing = props.getProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
  if (existing) {
    var url = 'https://docs.google.com/spreadsheets/d/' + existing + '/edit';
    Logger.log('すでに移してあります: ' + url);
    Logger.log('作り直したい場合は 配車表の移行をやめる を実行してから、もう一度実行してください。');
    return { ok: true, created: false, sheetId: existing, url: url };
  }

  var src = disp_getLatestFile_(DISPATCH_CONFIG.FOLDER_ID);
  Logger.log('元にするExcel: ' + src.getName());

  // Drive APIでMIMEタイプを変えてコピー＝Googleスプレッドシートに変換
  // ★ supportsAllDrives が必須。配車表は共有ドライブにあるので、これを付けないと
  //   ファイルは存在するのに「File not found」で失敗する（実際にそれで1回失敗した）。
  var converted = Drive.Files.copy(
    { name: DISP_GRID_CONFIG.SPREADSHEET_TITLE, mimeType: MimeType.GOOGLE_SHEETS },
    src.getId(),
    { supportsAllDrives: true }
  );
  var ss = SpreadsheetApp.openById(converted.id);

  // 構造が読めるか確認してから採用する（読めないものを本物にしてはいけない）
  var check = dgrid_validate_(ss);
  if (!check.ok) {
    try { Drive.Files.remove(converted.id, { supportsAllDrives: true }); } catch (e) {}
    Logger.log('★ 変換したシートの構造が読めませんでした: ' + check.reason);
    Logger.log('  移行を中止しました（作ったシートは削除しました）。');
    return { ok: false, error: check.reason };
  }

  // アプリから書き込む前の状態を1つ残す
  var backup = Drive.Files.copy(
    { name: DISP_GRID_CONFIG.SPREADSHEET_TITLE + '（移行時のバックアップ）' },
    converted.id,
    { supportsAllDrives: true }
  );

  props.setProperty(DISP_GRID_CONFIG.PROP_SHEET_ID, converted.id);
  props.setProperty(DISP_GRID_CONFIG.PROP_BACKUP_ID, backup.id);
  nc_forget_('dispatch');
  nc_forget_('dispatchMonthly');
  nc_forget_('dispatchGrid');

  var url2 = ss.getUrl();
  Logger.log('移しました。これから先はこのスプレッドシートが本物です:');
  Logger.log('  ' + url2);
  Logger.log('  トラック' + check.trucks + '台 / 週ブロック' + check.blocks + '個 / 日付' + check.days + '日ぶん');
  Logger.log('バックアップ: https://docs.google.com/spreadsheets/d/' + backup.id + '/edit');
  Logger.log('');
  Logger.log('基幹システムからのExcel出力を止めてください（止めなくても壊れませんが、');
  Logger.log('Excel側の変更はアプリに反映されなくなります）。');
  return { ok: true, created: true, sheetId: converted.id, url: url2,
           backupId: backup.id, 構造: check };
}

// ===== 公開関数：移行をやめて元のExcelを読む状態に戻す =====
// ★ 作ったスプレッドシートは消さない（編集内容が消えると困るため）。
//   参照をやめるだけ。
function 配車表の移行をやめる() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
  props.deleteProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
  nc_forget_('dispatch');
  nc_forget_('dispatchMonthly');
  nc_forget_('dispatchGrid');
  Logger.log('元のExcelを読む状態に戻しました。');
  if (id) {
    Logger.log('作ったスプレッドシートは残してあります（編集内容を消さないため）:');
    Logger.log('  https://docs.google.com/spreadsheets/d/' + id + '/edit');
  }
  return { ok: true, 参照をやめたシート: id || null };
}

// ===== 内部：アプリが本物として読むシートを返す =====
// 移行済みならGoogleスプレッドシート、まだなら最新のExcel。
// ★ 既存の日次集計・月次集計もこれを通すので、移行しても画面はそのまま動く。
function dgrid_getSourceSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
  if (id) {
    var sheet = SpreadsheetApp.openById(id).getSheetByName(DISP_GRID_CONFIG.SHEET_NAME);
    if (sheet) return { sheet: sheet, source: 'スプレッドシート', editable: true, id: id };
    // シート名が変わっていたら気づけるようにする
    Logger.log('★ 移行先に「' + DISP_GRID_CONFIG.SHEET_NAME + '」シートがありません。Excelを読みます。');
  }
  var file = disp_getLatestFile_(DISPATCH_CONFIG.FOLDER_ID);
  return { sheet: SpreadsheetApp.open(file).getSheetByName(DISP_GRID_CONFIG.SHEET_NAME),
           source: 'Excel', editable: false, name: file.getName() };
}

/* ★ 12/30 落合さん「調べて軽くして」：配車表（145行×約2,200列）を、先読み1回の中で当日の配車・配車表・注文の動き・月次・在庫の見通しが
     それぞれ丸ごと読んでいた（1回10秒ほど×5）。1回の実行の中では1度だけ読んで使い回す。
     使うのは合計の行（37行目）まで（その下は計算用の表。12/30 の実物で、145行でも37行でも答えが同じことを確かめた）。
     ★ 中の values は共有なので書き換えないこと。書き込むとき（setDispatchCell）は使わず、自分で読む。 */
var DGRID_READ_MEMO_ = null;
function dgrid_read_() {
  if (DGRID_READ_MEMO_) return DGRID_READ_MEMO_;
  return nc_lap_('配車表を読む', function () {
    var src = dgrid_getSourceSheet_();
    if (!src.sheet) return { src: src, values: null };
    DGRID_READ_MEMO_ = { src: src, values: dgrid_top_(src.sheet) };
    return DGRID_READ_MEMO_;
  });
}
function dgrid_top_(sheet) {
  var rows = Math.min(sheet.getLastRow(), DISPATCH_CONFIG.ROW_GOUKEI + 1), cols = sheet.getLastColumn();
  return rows > 0 && cols > 0 ? sheet.getRange(1, 1, rows, cols).getValues() : [];
}

// ===== 内部：構造が読めるかを確かめる =====
function dgrid_validate_(ss) {
  try {
    var sheet = ss.getSheetByName(DISP_GRID_CONFIG.SHEET_NAME);
    if (!sheet) return { ok: false, reason: 'シート「' + DISP_GRID_CONFIG.SHEET_NAME + '」がありません' };
    var values = sheet.getDataRange().getValues();
    var blocks = dgrid_findBlocks_(values);
    if (blocks.length === 0) return { ok: false, reason: 'ブロック（行2の「貸切便」）が見つかりません' };
    var trucks = dgrid_readTrucks_(values, blocks[0]);
    if (trucks.length === 0) return { ok: false, reason: 'トラックの行が読めません' };
    var days = blocks.reduce(function (a, b) { return a + b.days.length; }, 0);
    if (days === 0) return { ok: false, reason: '日付の見出しが読めません' };
    return { ok: true, blocks: blocks.length, trucks: trucks.length, days: days };
  } catch (err) {
    return { ok: false, reason: String(err) };
  }
}

// ===== 内部：週ブロックを見つける =====
// 行2が「貸切便」の列がブロックの先頭。そこから相対位置で各列が決まる。
function dgrid_findBlocks_(values) {
  var C = DISP_GRID_CONFIG;
  var header = values[C.ROW_HEADER] || [];
  var sub = values[C.ROW_SUB] || [];
  var yearRow = values[C.ROW_YEAR] || [];
  var out = [];

  for (var c = 0; c < header.length; c++) {
    if (String(header[c] || '').trim() !== C.BLOCK_MARK) continue;
    var block = { base: c, companyCol: c + C.COL_COMPANY, truckCol: c + C.COL_TRUCK, days: [] };
    for (var d = C.COL_DAY_FIRST; d <= C.COL_DAY_LAST; d++) {
      var col = c + d;
      var h = String(header[col] || '');
      // ★ 本数の列は行1に '20k'/'50k' が入っている。行き先の列は空。
      //   見出しの日付は両方に同じものが入るので、ここで区別しないと
      //   本数の列を行き先として編集してしまう。
      if (String(sub[col] || '').trim() !== '') continue;
      var m = h.match(/^(\d{1,2})\/(\d{1,2})\s*[(（]/);
      if (!m || h.indexOf('出') === -1) continue;
      var ym = String(yearRow[col] || '').match(/(20\d{2})/);
      if (!ym) continue;
      var y = Number(ym[1]), mo = Number(m[1]), da = Number(m[2]);
      if (mo < 1 || mo > 12 || da < 1 || da > 31) continue;
      var p = function (n) { return n < 10 ? '0' + n : String(n); };
      /* ★ 金曜だけ「9/11(金)出 ⏎ 9/12(土)着」と「9/11(金)出 ⏎ 9/14(月)着」の
           2列に分かれている（土着・土積）。出発日は同じなので、見出しの
           1行目だけでは2列を見分けられない。着日も持たせる。 */
      var parts = h.split('\n');
      block.days.push({
        col: col,
        date: y + '-' + p(mo) + '-' + p(da),
        label: mo + '/' + da,
        header: parts[0].trim(),
        arrive: (parts[1] || '').trim()
      });
    }
    if (block.days.length > 0) {
      // ★ 本数の列を1か所で決めておく。行1が '20k' で、行2の見出しが
      //   行き先の列と同じ列が20kの本数列。その右隣が50k。
      //   （位置の計算に頼らず見出しで突き合わせる。列の並びは年度で変わる）
      block.days.forEach(function (d) {
        var want = String(header[d.col] || '');
        d.q20col = null; d.q50col = null;
        for (var q = block.base; q < block.base + C.BLOCK_WIDTH; q++) {
          if (String(sub[q] || '').trim() !== '20k') continue;
          if (String(header[q] || '') !== want) continue;
          d.q20col = q; d.q50col = q + 1;
          break;
        }
      });
      out.push(block);
    }
  }
  return out;
}

// ===== 内部：本数として使える値か（日付シリアル値や桁違いを弾く） =====
function dgrid_qty_(v) {
  if (v === '' || v == null) return null;
  var n = Number(v);
  if (isNaN(n) || n < 0 || n > DISPATCH_CONFIG.MAX_PLAUSIBLE_QTY) return null;
  return n;
}

// ===== 内部：トラックの一覧を読む（ブロックごとにラベルが繰り返される） =====
function dgrid_readTrucks_(values, block) {
  var C = DISP_GRID_CONFIG;
  var out = [];
  var company = '';
  for (var r = C.ROW_TRUCK_FIRST; r <= C.ROW_TRUCK_LAST; r++) {
    var row = values[r] || [];
    // ★ 会社名は「浅津運送⏎庸車便」のように改行が入っている。そのまま渡すと
    //   画面での折り返しが読めなくなるので、空白1つに正規化する。
    var co = String(row[block.companyCol] || '').replace(/\s*\n\s*/g, ' ').trim();
    // 運送会社はグループの先頭行にだけ入っていて、以降の行に適用される
    if (co) company = co;
    var name = String(row[block.truckCol] || '').replace(/\n/g, ' ').trim();
    if (!name) continue;
    out.push({ row: r, company: company, truck: name });
  }
  return out;
}

/* この3日に月フォルダ（先月・今月・来月）へ入った指図書PDFの一覧。1回の実行で1度だけ */
var DGRID_NEW_MEMO_ = null;
function dgrid_newPdfList_() {
  if (DGRID_NEW_MEMO_) return DGRID_NEW_MEMO_;
  var out = [];
  try {
    nc_lap_('届いた指図書の一覧', function () {
      var now = new Date(), y = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy')), m = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'M'));
      var parents = [];
      [-1, 0, 1].forEach(function (d) {
        var mm = m + d, yy = y;
        if (mm < 1) { mm += 12; yy -= 1; }
        if (mm > 12) { mm -= 12; yy += 1; }
        var yf = ychk_subFolder_(YARD_PDF_ROOT_FOLDER_ID, yy + '年'), mf = yf ? ychk_subFolder_(yf, mm + '月') : null;
        if (mf) parents.push("'" + mf + "' in parents");
      });
      if (!parents.length) return;
      out = ychk_list_('(' + parents.join(' or ') + ") and mimeType = 'application/pdf' and trashed = false and modifiedTime > '" +
        new Date(now.getTime() - 3 * 864e5).toISOString().slice(0, 19) + "'", 'id, name, webViewLink, modifiedTime, parents');
    });
  } catch (e) { Logger.log('配車表：届いた指図書の一覧: ' + String(e)); }
  DGRID_NEW_MEMO_ = out;
  return out;
}
/* 索引に無い依頼Noの答えを cache に入れる（無かったことも）。ここで入れた番号は1つずつ探しに行かない */
function dgrid_newPdfs_(nos, cache) {
  var need = (nos || []).filter(function (n) { return !(n in cache); });
  if (!need.length) return;
  var files = dgrid_newPdfList_();
  need.forEach(function (n) {
    var f = yard_pickOrderPdf_(files, n, null);
    cache[n] = f ? { url: f.webViewLink, date: yard_pdfDateFromName_(f.name) } : { url: null, date: null };
  });
}

/* マスの中身が依頼ナンバーだけかどうか。
   ★ 地名の入ったマスから数字を拾ってはいけない。「広島県東広島市 (4600L×1)」の
     4600 を依頼Noと間違える。数字と矢印・記号だけのマスに限る。
   例: 「↓60688」「10428→」「30412,30458→ 30413」「←70253, 70255,70256」 */
function dgrid_isOrderNoOnly_(text) {
  var t = String(text || '').trim();
  if (t === '' || !/\d{4,6}/.test(t)) return false;
  return /^[\s0-9,，、.()（）\-ー–—→←↓↑↖↗↙↘]+$/.test(t);   // ★ 12/16 斜めの矢印（↖61044）も
}

/* マスから依頼Noを拾って、指図書PDFのリンクまで解決する。
   ★ 依頼No→PDFの検索はヤードマップと同じ関数を使う（6時間キャッシュ付き）。
     同じプロジェクトなので、そのまま呼べる。
   ★ cache は1週ぶんの呼び出しで使い回す入れもの（同じ番号を何度も引かない）。 */
function dgrid_cellOrders_(text, cache, index) {
  if (!dgrid_isOrderNoOnly_(text)) return null;
  var nos = yard_extractOrderNumbers_(text);
  if (!nos || nos.length === 0) return null;
  var out = [];
  for (var i = 0; i < nos.length; i++) {
    var no = nos[i];
    if (!(no in cache)) {
      // ★ まず出荷実績の索引を引く。シートを読むだけなので一瞬で済む。
      //   まだ取り込まれていない指図書だけ Drive を検索する（数秒かかる）。
      var e = index && index.byOrder ? index.byOrder[no] : null;
      cache[no] = e
        ? { url: shipact_fileUrl_(e.fileId), date: shipact_shortDate_(e.date) }
        : yard_findOrderPdf_(no);
    }
    out.push({ no: no, url: cache[no].url, date: cache[no].date });
  }
  return out;
}

/* 行き先の住所だけが書いてあるマスを、出荷実績の指図書と突き合わせる。
   ★ 配車表には依頼ナンバーが書いていない便のほうが多い（「熊本県山鹿市」など）。
     指図書の側は住所と出荷希望日を持っているので、
     「出荷希望日が同じ」＋「市区町村が一致」で拾える。
   ★ あくまで推定なので、画面では依頼ナンバー入りのマスと見分けが付くようにする。 */
function dgrid_destOrders_(text, dateKey, index) {
  if (!index || !index.byDate || !dateKey) return null;
  var t = String(text || '').trim();
  // 住所らしくないマス（「お休み」「×」など）は相手にしない
  if (!t || !/[都道府県市区町村]/.test(t)) return null;

  var hits = dgrid_matchOnDates_([dateKey], t, index);
  if (hits.length === 0) {
    // 出荷希望日が1日ずれて入っていることがあるので前後1日も見る
    hits = dgrid_matchOnDates_([dgrid_shiftDate_(dateKey, -1), dgrid_shiftDate_(dateKey, 1)], t, index);
  }
  if (hits.length === 0) return null;

  var seen = {}, out = [];
  for (var i = 0; i < hits.length && out.length < 8; i++) {
    var e = hits[i];
    var no = e.no.replace(/^\d{2}-/, '');
    if (seen[no]) continue;
    seen[no] = true;
    out.push({ no: no, url: shipact_fileUrl_(e.fileId), date: shipact_shortDate_(e.date), guess: true });
  }
  return out.length > 0 ? out : null;
}

function dgrid_matchOnDates_(dates, text, index) {
  var out = [];
  for (var i = 0; i < dates.length; i++) {
    var list = index.byDate[dates[i]];
    if (!list) continue;
    for (var j = 0; j < list.length; j++) {
      var a = index.addrByCode[list[j].code];
      if (a && dgrid_addrMatches_(text, a.pref, a.city)) out.push(list[j]);
    }
  }
  return out;
}

/* 配車表の行き先の文字列が、指図書の住所と同じ市区町村を指しているか。
   ★ 「東京都西多摩郡瑞穂町 東京都羽村市」のように2か所書いてあることがある。
   ★ 郡を省いて「瑞穂町」とだけ書いてあることもある。
   ★ 「府中市」のように同じ市名が別の県にもあるので、
     マスに都道府県が書いてあるときは一致を必須にする。 */
function dgrid_addrMatches_(cellText, pref, city) {
  var t = String(cellText || '').replace(/[\s\u3000]/g, '');
  if (!t || !city) return false;

  var ok = t.indexOf(city) !== -1;
  if (!ok) {
    var g = city.indexOf('郡');
    var town = g >= 0 ? city.substring(g + 1) : '';
    // 「瑞穂町」のような短すぎる手がかりで拾いすぎないよう2文字以上を要求する
    ok = town.length >= 2 && t.indexOf(town) !== -1;
  }
  if (!ok) return false;

  if (pref) {
    var found = t.match(new RegExp(SHIPACT_PREFS, 'g'));
    if (found && found.indexOf(pref) === -1) return false;
  }
  return true;
}

// 'yyyy-MM-dd' を n 日ずらす
function dgrid_shiftDate_(key, n) {
  var m = String(key || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  var d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + n);
  var p = function (x) { return x < 10 ? '0' + x : String(x); };
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

// ===== 内部：セルの中身を種類に分ける =====
function dgrid_cellKind_(text) {
  var t = String(text || '').trim();
  if (!t) return { kind: '', text: '' };
  if (t === '×' || t === 'x' || t === 'X') return { kind: '運休', text: t };
  if (/^お休み/.test(t)) return { kind: '休み', text: t };
  if (t.charAt(0) === '←') return { kind: '引取', text: t };
  return { kind: '出荷', text: t };
}

// ===== 公開関数：トラック×日付のグリッドを返す（キャッシュ付き） =====
// weekOffset: 0=今週を含むブロック、-1=前の週、+1=次の週
/**
 * ★ 週を変えたときが遅かった理由
 *   週ごとに別キャッシュなので、切り替えるたびにキャッシュ外れになり、
 *   そのたびに「シート全体の読み取り」と「出荷実績シートの索引作り」を
 *   まるごとやり直していた。重いのはこの2つで、どちらも週によらず同じ。
 * ★ 直し方
 *   1回の読み取りで前後の週まで作ってキャッシュに置く。次に矢印を押した
 *   ときはキャッシュに当たるので、読み直しが起きない。
 */
var DGRID_PREFETCH = 2;    // 要求された週の前後いくつを一緒に作るか
var DGRID_TTL = 1500;   // 先読み（10分おき）より長く
/* 書き換えたときに消す週の幅。作り置きが前後に伸びるので、
   矢印で行ける範囲より広めに取る。消し漏れた週が古い数字を出すのが一番まずい。 */
var DGRID_FORGET_SPAN = 30;

/* 配車グリッドの作り置きを全部捨てる（セルを書き換えた直後に呼ぶ）。 */
function dgrid_forgetAll_() {
  var names = [];
  for (var w = -DGRID_FORGET_SPAN; w <= DGRID_FORGET_SPAN; w++) names.push('dispatchGrid_' + w);
  nc_forgetMany_(names);
}

/* ★ 12/22 その週の突き合わせで分かった指図書の本数を覚える（work_saveLearned_） */
function dgrid_saveLearn_(week) {
  var items = [];
  ((week && week.trucks) || []).forEach(function (t) {
    Object.keys(t.cells || {}).forEach(function (k) { var ck = t.cells[k].check; if (ck && ck.learn) items = items.concat(ck.learn); });
  });
  return items.length ? work_saveLearned_(items) : 0;
}

function getDispatchGridData(force, weekOffset) {
  var off = Number(weekOffset) || 0;
  if (!force) {
    var hit = nc_peek_('dispatchGrid_' + off);
    if (hit) return hit;
  }

  var ctx;
  try {
    ctx = dgrid_context_();
  } catch (err) {
    Logger.log('配車グリッドの取得でエラー: ' + String(err));
    return dgrid_emptyData_(off, String(err));
  }

  var out = null;
  for (var d = -DGRID_PREFETCH; d <= DGRID_PREFETCH; d++) {
    var w = off + d;
    // 要求された週だけは force を効かせる。ほかは既に有るなら作り直さない
    if (d !== 0 && nc_peek_('dispatchGrid_' + w)) continue;
    var one;
    try {
      one = dgrid_buildWeek_(ctx, w);
    } catch (err2) {
      Logger.log('配車グリッド（' + w + '週）でエラー: ' + String(err2));
      one = dgrid_emptyData_(w, String(err2));
    }
    try { dgrid_saveLearn_(one); } catch (errL) { Logger.log('配車表：本数の覚え: ' + String(errL)); }
    nc_put_('dispatchGrid_' + w, one, DGRID_TTL);
    if (d === 0) { one.cached = false; out = one; }
  }
  return out;
}

/* 中身のない返し方をそろえる。画面はこの形だけを見ている。 */
function dgrid_emptyData_(weekOffset, error) {
  return {
    updated: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
    source: null, editable: false, sheetUrl: null,
    weekOffset: Number(weekOffset) || 0, weekLabel: null,
    hasPrev: false, hasNext: false,
    days: [], trucks: [], totals: {},
    error: error || null
  };
}

/* 週によらず同じ「重い読み取り」を1回だけやる。 */
function dgrid_context_() {
  var read = dgrid_read_(), src = read.src, values = read.values;
  if (!src.sheet) throw new Error('シート「' + DISP_GRID_CONFIG.SHEET_NAME + '」が読めません');
  var blocks = dgrid_findBlocks_(values);
  if (blocks.length === 0) throw new Error('週ブロックが見つかりません');
  // 50kの指図書のコピー（◆容器種類別＝チェック前／◆チェック完了＝チェック済）。読めなくても表は出す
  var checkEntries = [];
  try { checkEntries = ychk_entries_('50k'); } catch (err) { Logger.log('配車表：チェック状態を読めず: ' + String(err)); }
  // ★ 12/14 落合さん「コンテナ構成がわからない」：トラックに載っていない指図書（コンテナ・小口の中身）を出すため、
  //   指図書を版ごとに（出し直し前の版は外して）読む。読めなくても表は出す
  var sz = null;
  try {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    sz = work_orders_(shipact_values_(), dgrid_shiftDate_(today, -21), dgrid_shiftDate_(today, 42));
    work_applyCopyNames_(sz, work_copyEntriesAll_());   // ★ 12/16 崩れた・無い出荷先名は写しのファイル名から
    work_hideGarbled_(sz);   // ★ 12/17 それでも崩れた名前は出さない
  } catch (errS) { Logger.log('配車表：指図書を読めず: ' + String(errS)); }
  /* ★ 12/16 作業指示一覧表（チェック済・出荷日超過）。先読みが作った答えだけを使う（ここで PDF は読まない：重い） */
  var list = null;
  try {
    var sd = nc_peek_(SHPD_CONFIG.CACHE);
    // 読み終わっていない答え（partial）は使わない：同じ日の一覧表の片方だけ読めていると、足りないように見える
    if (sd && !sd.error && !sd.partial && sd.index) {
      var ld = {};
      (sd.files || []).forEach(function (f) { if (f && f.date) ld[f.date] = true; });
      list = { idx: sd.index, dates: ld, today: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd') };
    }
  } catch (errD) { Logger.log('配車表：作業指示一覧表を読めず: ' + String(errD)); }
  /* ★ 12/17 受注出荷計画表の注文（指図書がまだの便に出荷先・本数を出す）。「注文の動き」の作り置きだけを使う */
  var plan = null;
  try {
    var ow = nc_peek_(ORDW_CACHE_KEY);
    if (ow && ow.all) {
      plan = {};
      ow.all.forEach(function (v) {
        if (!v || v.指図書) return;
        var n5 = String(v.依頼No || '').replace(/^\d{2}-/, '');
        (plan[n5] = plan[n5] || []).push({ 出荷先: v.出荷先 || '', サイズ: v.サイズ || '', 本数: v.本数 || 0, 引当数: v.引当数 || 0, 希望日: v.希望日 || '' });
      });
    }
  } catch (errP) { Logger.log('配車表：受注出荷計画表を読めず: ' + String(errP)); }
  return { src: src, values: values, blocks: blocks, list: list, plan: plan,
           baseIdx: dgrid_todayBlockIndex_(blocks),
           shipIndex: shipact_index_(),   // 出荷実績シートの索引（全週で使い回す）
           checkEntries: checkEntries, sz: sz };
}

/* マスの依頼Noと版（「←11163(1)」→ [{ no: '11163', ver: 1 }]）（純関数） */
function dgrid_refs_(text) {
  var out = [], re = /(\d{5})(?:\s*\((\d+)\))?/g, m;
  var t = String(text || '');
  while ((m = re.exec(t))) out.push({ no: m[1], ver: m[2] ? Number(m[2]) : null });
  return out;
}

/* 便ごとの突き合わせ（純関数。trucks の行き先のマスに check を付ける）。★ 12/16 落合さん「開発進めて」：設計書の作る順番4「確認」。
   配車表の書き方：行き先のマスの本数（20k・50k の列）に対して、依頼Noは
     ・次の日のマスに「←n」（前の日の行き先の注文）　・前の日のマスに「n→」（次の日の行き先の注文）
     ・行き先のマスそのものが「↑n」など番号だけ　のどれか。「(1)」は版（その版の本数だけ）。
   その行き先の日の前後7日の指図書を引き、
     ・指図書が無い依頼No　・指図書の出荷希望日がその便の日とちがう　・本数（20kg・50kg）が配車表とちがう
   を issues に入れる。依頼Noが無い（住所だけの）便は突き合わせない。
   → cell.check = { refs: ['11163'], s20, s50, dates: ['2026-12-15'], issues: ['本数 50k 配車表 96・指図書 100', …] }
   ★ 12/16 「開発進めて」（作る順番4の残り）：list = { idx: getShipDone の index, dates: { 'yyyy-MM-dd': true }（一覧表が読めた日）, today }
     があれば、今日までの便は作業指示一覧表（チェック済・出荷日超過）のその日の本数とも比べる（cell.check.list = { s20, s50 }）。
     一覧表がまだ無い日（今日のチェック前など）は比べない。 */
/* ★ 12/16 落合さん「指示書と合わないが出まくってる」：先の日の便は指図書がまだ来ていないのが当たり前。today より先の日は
     「指図書なし」を issues に入れず pending（指図書まだ）にする。
   指図書の数量の読み違い（26-61154 の版1：数量 400・容器番号 1本、検算 不一致）は、検算が不一致で容器番号の本数のほうが少なければそちらを使う。
   30kg は配車表の 50k の欄に入っている（26-70502 50kg 153＋26-70503 30kg 29＝配車表 50k 182）。 */
function dgrid_qtyOf_(o) { return dgrid_qtyPair_(o).lo; }
/* ★ 12/22 落合さん（紀の川市 50kg「配車表 80本／指図書 1本」）：26-11108 は数量を「1」と読み違え、容器番号 10201〜10280（80本）は正しかった。
   検算が不一致のときは数量と容器番号の本数のどちらかが読み違い。どちらが正しいかは分からないので、少ないほう lo と多いほう hi を返し、
   配車表の本数がどちらかと合えば合っているとする */
function dgrid_qtyPair_(o) {
  var q = Number(o.qty) || 0, w = null;
  if (o.検算 === '不一致') {
    if (o.範囲 && o.範囲.b >= o.範囲.a) w = o.範囲.b - o.範囲.a + 1;
    else if (Number(o.番号本数) > 0) w = Number(o.番号本数);
  }
  return w == null ? { lo: q, hi: q, w: null } : { lo: Math.min(q, w), hi: Math.max(q, w), w: w };
}
function dgrid_check_(trucks, days, sz, list, today, plan) {
  today = today || (list && list.today) || null;
  var byNo = {};
  (sz || []).forEach(function (o) { var n5 = String(o.no).replace(/^\d{2}-/, ''); (byNo[n5] = byNo[n5] || []).push(o); });
  var ds = (days || []).slice().sort(function (a, b) { return a.col - b.col; });
  var md = function (d) { return Number(String(d).slice(5, 7)) + '/' + Number(String(d).slice(8, 10)); };
  /* ★ 12/17 落合さん（12/14 10ｔ平④「20k 配車表 0・指図書 50」）：斜めの矢印は斜めのマスを指す。④ の 12/15「↖61044, 61045」は
       1つ上の行（10ｔ平③）の 12/14「福岡県福岡市」（20k 50・50k 100）の注文だった。← は同じ行の前の日、→ は次の日、
       ↖ 上の行の前の日、↗ 上の行の次の日、↙ 下の行の前の日、↘ 下の行の次の日。行ごとに矢印がちがうマスは行ごとに分ける */
  var DIR = { '←': [0, -1], '→': [0, 1], '↖': [-1, -1], '↗': [-1, 1], '↙': [1, -1], '↘': [1, 1] };
  var byRow = {};
  (trucks || []).forEach(function (t, ti) { if (t.row != null) byRow[t.row] = ti; });
  var incoming = {};   // 'ti|di' → refs
  (trucks || []).forEach(function (t, ti) {
    ds.forEach(function (d, di) {
      var c = t.cells[d.col];
      if (!c || !dgrid_isOrderNoOnly_(c.text) || !/[←→↖↗↙↘]/.test(c.text)) return;
      var first = (/[←→↖↗↙↘]/.exec(c.text) || [''])[0];
      String(c.text).split(/\n/).forEach(function (line) {
        var a = (/[←→↖↗↙↘]/.exec(line) || [first])[0], off = DIR[a];
        var rs = dgrid_refs_(line);
        if (!off || !rs.length) return;
        var tj = off[0] === 0 ? ti : (t.row != null && byRow[t.row + off[0]] != null ? byRow[t.row + off[0]] : -1);
        var dj = di + off[1];
        if (tj < 0 || dj < 0 || dj >= ds.length) return;
        var k = tj + '|' + dj;
        incoming[k] = (incoming[k] || []).concat(rs);
      });
    });
  });
  (trucks || []).forEach(function (t, ti) {
    ds.forEach(function (d, i) {
      var c = t.cells[d.col];
      if (!c || c.kind !== '出荷' || !String(c.text || '').trim()) return;
      var own = dgrid_isOrderNoOnly_(c.text);
      if (own && /[←→↖↗↙↘]/.test(c.text)) return;           // 矢印だけのマスは、矢印の先の行き先の注文
      var refs = (own ? dgrid_refs_(c.text) : []).concat(incoming[ti + '|' + i] || []);
      if (!refs.length) return;
      var lo = dgrid_shiftDate_(d.date, -7), hi = dgrid_shiftDate_(d.date, 7);
      /* ★ 12/16 実データ：「(1)」は版ではなく分納の1回目のことが多い（③「20474,→ 20488(1)」の 200本は 20474 の150＋20488 の版2 の50、
           野村「30821(1)」の 100本は版3〜5 の 1＋33＋66）。「(n)」付きはその注文の全部の版を足し、配車表の本数がそれ以下なら合う（分納）とする */
      var s20 = 0, s50 = 0, h20 = 0, h50 = 0, dates = {}, missing = [], seen = {}, uniq = {}, partial = false, odd = { '20kg': [], '50kg': [] };
      refs.forEach(function (r) {
        if (r.ver != null) partial = true;
        var k = r.no;
        if (seen[k]) return; seen[k] = true;
        var os = (byNo[r.no] || []).filter(function (o) { return o.date >= lo && o.date <= hi; });
        if (!os.length) { missing.push(r.no + (r.ver != null ? '(' + r.ver + ')' : '')); return; }
        os.forEach(function (o) {
          var z = shpd_size_(o.size), qp = dgrid_qtyPair_(o), q = qp.lo;
          if (z === '20kg') { s20 += q; h20 += qp.hi; } else if (z === '50kg' || z === '30kg') { s50 += q; h50 += qp.hi; }
          // 検算が合わない指図書（数量と容器番号の本数がちがう）は、配車表と合ったほうを覚える候補
          if (qp.lo !== qp.hi && o.key) odd[z === '20kg' ? '20kg' : '50kg'].push({ o: o, qp: qp });
          dates[o.date] = true;
          uniq[o.no + '|' + (o.eda || 0) + '|' + z] = { no: o.no, eda: o.eda, size: z };
        });
      });
      var issues = [], pending = [], learn = [];
      if (missing.length) {
        if (today && d.date > today) pending = missing;   // 先の日：指図書はまだ来ていない
        else issues.push('指図書が無い：' + missing.join('・'));
      }
      var other = Object.keys(dates).filter(function (x) { return x !== d.date; }).sort();
      if (other.length) issues.push('指図書の出荷日は ' + other.map(md).join('・') + '（配車表は ' + md(d.date) + '）');
      // ★ 12/16 配車表に本数が書いていない便（福安 12/16「↑61120,61134,…」）は本数を比べない（小口などで本数は別の欄）
      /* ★ 12/23 佐伯・寺脇 12/25：行き先は「12/26着」の列、本数 200 は隣の「12/28着」の列（依頼No「←61179…」のマス）に入っている。
           同じ日に出る隣の列が、この行き先を指す依頼Noだけのマスなら、そこの本数をこの便の本数とする */
      var cq20 = c.q20 || 0, cq50 = c.q50 || 0;
      if (!cq20 && !cq50) [[i + 1, '←'], [i - 1, '→']].forEach(function (nb) {
        var nd = ds[nb[0]], nc = nd && nd.date === d.date ? t.cells[nd.col] : null;
        if (cq20 || cq50 || !nc || !(nc.q20 || nc.q50) || !dgrid_isOrderNoOnly_(nc.text)) return;
        var ar = String(nc.text).match(/[←→↖↗↙↘]/g) || [];
        if (ar.length && ar.every(function (x) { return x === nb[1]; })) { cq20 = nc.q20 || 0; cq50 = nc.q50 || 0; }
      });
      var hasQty = !!(cq20 || cq50);
      if (!missing.length && hasQty) {
        // 読み違いかもしれない指図書（検算 不一致）は、多いほう（hi）で合えばそちらを採る
        var lo20 = s20, lo50 = s50;
        if (h20 !== s20 && cq20 === h20) s20 = h20;
        if (h50 !== s50 && cq50 === h50) s50 = h50;
        /* ★ 12/22 落合さん「学習して」：配車表の本数と合ったら、そのとき採ったほう（少ないほう／多いほう）を指図書ごとに覚える。
             分納（(n)付き）は1便の本数が注文の全部ではないので覚えない。読み違いの指図書が1枚のときだけ（2枚以上だとどれが違うか決められない） */
        if (!partial) [['20kg', cq20, lo20, h20], ['50kg', cq50, lo50, h50]].forEach(function (x) {
          var list = odd[x[0]];
          if (list.length !== 1 || (x[1] !== x[2] && x[1] !== x[3]) || typeof work_learnKey_ !== 'function') return;
          var it = list[0], pick = x[1] === x[3] && x[1] !== x[2] ? it.qp.hi : it.qp.lo;
          learn.push({ k: work_learnKey_(it.o.key, it.o.qty, it.qp.w), qty: pick, no: it.o.no, from: '配車表 ' + md(d.date) + ' ' + (t.truck || '') });
        });
        var bad = function (q, sx, hx) { return partial ? q > hx : q !== sx; };
        var maybe = function (sx, hx) { return hx !== sx ? '（検算が合わない指図書あり。容器番号などで数えると ' + hx + '本）' : ''; };
        if (bad(cq20, s20, h20)) issues.push('20kg の本数：配車表 ' + cq20 + '本／指図書 ' + s20 + '本' + (partial ? '（分納）' : '') + maybe(s20, h20));
        if (bad(cq50, s50, h50)) issues.push('50kg の本数：配車表 ' + cq50 + '本／指図書 ' + s50 + '本' + (partial ? '（分納）' : '') + maybe(s50, h50));
      }
      var lst = null;
      if (list && list.idx && list.dates && list.dates[d.date] && (!list.today || d.date <= list.today) && !missing.length && (!partial || hasQty)) {
        lst = { s20: 0, s50: 0 };
        Object.keys(uniq).forEach(function (k) {
          var u = uniq[k], q = shpd_onDate_(list.idx, u.no, u.eda, d.date, u.size);
          if (u.size === '20kg') lst.s20 += q; else if (u.size === '50kg' || u.size === '30kg') lst.s50 += q;
        });
        // 分納はその便の本数（配車表）、ほかは指図書の本数が一覧表に載っているはず
        var w20 = partial ? Math.min(cq20, s20) : s20, w50 = partial ? Math.min(cq50, s50) : s50;
        var lbl = partial ? '配車表' : '指図書';
        if (lst.s20 < w20) issues.push('20kg のチェック：作業指示一覧表 ' + lst.s20 + '本／' + lbl + ' ' + w20 + '本');
        if (lst.s50 < w50) issues.push('50kg のチェック：作業指示一覧表 ' + lst.s50 + '本／' + lbl + ' ' + w50 + '本');
      }
      c.check = { learn: learn, refs: refs.map(function (r) { return r.no; }), s20: s20, s50: s50, dates: Object.keys(dates).sort(), issues: issues, list: lst, noQty: !hasQty, partial: partial, pending: pending,
                  // ★ 12/17 「何がないか分かりにくい」：指図書がまだの注文は、受注出荷計画表の出荷先・サイズ・本数・希望日を付ける
                  pendingInfo: pending.map(function (no) { var n5 = String(no).replace(/\(.*$/, ''); return { no: no, plan: plan ? (plan[n5] || []) : null }; /* null＝計画表を読めていない */ }) };
    });
  });
  return trucks;
}

/* トラックに載っていない指図書（純関数）。★ 12/14 落合さん「コンテナ構成がわからない」
   配車表の「コンテナ」「小口」は本数しか書いていない。その日の指図書のうち、週のどのトラックのマスにも
   依頼Noが無く、行き先の住所からも拾えなかったものが、コンテナ・小口（・まだ配車していない分）の中身。
   trucks: 週のトラック（cells[col].text・cells[col].orders）、days: 週の日、sz: work_orders_ の指図書。
   → { 'yyyy-MM-dd': { items: [{ no, eda, size, qty, dest, addr, url }], q20, q50, n } }（本数の多い順） */
function dgrid_loose_(trucks, days, sz) {
  var onTruck = {};
  (trucks || []).forEach(function (t) {
    Object.keys(t.cells || {}).forEach(function (c) {
      var cell = t.cells[c];
      // マスの依頼No（← → 付きも）と、住所から拾った指図書
      String(cell.text || '').replace(/\d{5}/g, function (n) { onTruck[n] = true; return n; });
      (cell.orders || []).forEach(function (o) { onTruck[String(o.no).replace(/^\d{2}-/, '')] = true; });
    });
  });
  var want = {};
  (days || []).forEach(function (d) { want[d.date] = true; });
  var by = {};
  (sz || []).forEach(function (o) {
    if (!want[o.date] || !(o.qty > 0)) return;
    var no5 = String(o.no).replace(/^\d{2}-/, '');
    if (onTruck[no5]) return;
    var size = shpd_size_(o.size) || String(o.size || '');
    var day = by[o.date] = by[o.date] || { items: [], q20: 0, q50: 0, n: 0, _k: {} };
    var k = o.no + '-' + o.eda + '|' + size, it = day._k[k];
    if (!it) {
      it = day._k[k] = { no: o.no, eda: String(o.eda || 0), size: size, qty: 0, dest: o.dest || '', addr: o.addr || '', url: o.url || null };
      day.items.push(it);
    }
    it.qty += o.qty;
    if (size === '20kg') day.q20 += o.qty; else if (size === '50kg') day.q50 += o.qty;
  });
  Object.keys(by).forEach(function (d) {
    var day = by[d];
    delete day._k;
    day.items.sort(function (a, b) { return b.qty - a.qty || (a.no < b.no ? -1 : 1); });
    day.n = day.items.length;
  });
  return by;
}

/* 今日を含むブロック。無ければ今日より後で一番近いブロック。 */
function dgrid_todayBlockIndex_(blocks) {
  var todayStr = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
  for (var i = 0; i < blocks.length; i++) {
    var ds = blocks[i].days;
    if (ds[0].date <= todayStr && todayStr <= ds[ds.length - 1].date) return i;
  }
  for (var j = 0; j < blocks.length; j++) {
    if (blocks[j].days[0].date >= todayStr) return j;
  }
  return blocks.length - 1;
}

/* 読み取り済みの値から1週ぶんを組み立てる（シートには触らない）。 */
function dgrid_buildWeek_(ctx, weekOffset) {
  var data = dgrid_emptyData_(weekOffset, null);
  var src = ctx.src, values = ctx.values, blocks = ctx.blocks;
  data.source = src.source;
  data.editable = src.editable;
  if (src.editable) data.sheetUrl = src.sheet.getParent().getUrl();
  else data.excelName = src.name;

  var idx = Math.min(blocks.length - 1, Math.max(0, ctx.baseIdx + data.weekOffset));
  var block = blocks[idx];
  data.hasPrev = idx > 0;
  data.hasNext = idx < blocks.length - 1;
  data.days = block.days;
  data.weekLabel = block.days[0].label + '〜' + block.days[block.days.length - 1].label;

  var trucks = dgrid_readTrucks_(values, block);
  var pdfCache = {};   // 同じ依頼Noを週のあいだで何度も検索しない
  var shipIndex = ctx.shipIndex;
  /* ★ 12/30 出荷実績の索引に無い依頼No（指図書がまだ・届いたばかり）は、この3日に月フォルダへ入った指図書だけを見る（一覧1回）。
       前は番号ごとに Drive 全体を検索していて、まとめ検索が失敗すると1件3回ずつ・合わせて300秒を超えた（12/30 11:56）。
       それより古い指図書は索引（1時間おき）に入っている */
  try {
    var missing = [];
    trucks.forEach(function (t) {
      block.days.forEach(function (d) {
        var tx = dgrid_cellKind_((values[t.row] || [])[d.col]).text;
        if (!tx || !dgrid_isOrderNoOnly_(tx)) return;
        (yard_extractOrderNumbers_(tx) || []).forEach(function (no) { if (!(shipIndex && shipIndex.byOrder && shipIndex.byOrder[no])) missing.push(no); });
      });
    });
    dgrid_newPdfs_(missing, pdfCache);
  } catch (errF) { Logger.log('配車表：指図書のまとめ検索: ' + String(errF)); }
  data.trucks = trucks.map(function (t) {
    var cells = {};
    block.days.forEach(function (d) {
      var row = values[t.row] || [];
      var k = dgrid_cellKind_(row[d.col]);
      // ★ その便の本数。行き先が空でも本数だけ入っている行があるので、
      //   本数があればマスを作る（画面では本数だけ出る）。
      var q20 = d.q20col == null ? null : dgrid_qty_(row[d.q20col]);
      var q50 = d.q50col == null ? null : dgrid_qty_(row[d.q50col]);
      if (k.text || q20 || q50) {
        var cell = { kind: k.kind, text: k.text, q20: q20, q50: q50 };
        // マスが依頼ナンバーなら、指図書PDFまで引いておく
        var orders = dgrid_cellOrders_(k.text, pdfCache, shipIndex);
        // 行き先が住所だけのマスは、出荷希望日と市区町村から推定する。
        // 引取（←）は出荷の指図書ではないので住所からは引かない。
        if (!orders && k.kind === '出荷') orders = dgrid_destOrders_(k.text, d.date, shipIndex);
        // ★ 50kの指図書はヤードと同じく、枝番ごとにチェック前／済のコピーを開く
        if (orders && ctx.checkEntries && ctx.checkEntries.length) {
          try { orders = ychk_splitOrders_(orders, ctx.checkEntries, d.date); } catch (errC) { /* 元のまま */ }
        }
        if (orders) cell.orders = orders;
        cells[d.col] = cell;
      }
    });
    return { row: t.row, company: t.company, truck: t.truck, cells: cells };
  });

  // その週の本数（既存の日次集計と同じ行を読む）
  data.totals = dgrid_readTotals_(values, block);
  // ★ 12/14 トラックに載っていない指図書（コンテナ・小口の中身）
  if (ctx.sz) { try { data.loose = dgrid_loose_(data.trucks, block.days, ctx.sz); } catch (errL) { Logger.log('配車表：載っていない指図書: ' + String(errL)); } }
  // ★ 12/16 便ごとに、配車表の本数・日と指図書を突き合わせる（設計書 作る順番4「確認」）
  if (ctx.sz) { try { dgrid_check_(data.trucks, block.days, ctx.sz, ctx.list, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'), ctx.plan); } catch (errK) { Logger.log('配車表：突き合わせ: ' + String(errK)); } }
  return data;
}

// ===== 内部：日ごとの合計・小口・コンテナを読む =====
// ★ 本数は「行1に20k/50kが入っている列」に入っている。行き先の列とは別物。
//   同じ日付の見出しが両方に付くので、行1で区別して本数の列だけを読む。
function dgrid_readTotals_(values, block) {
  var out = {};
  var num = dgrid_qty_;

  block.days.forEach(function (d) {
    var t = { 合計20k: null, 合計50k: null, 小口: null, コンテナ: null };
    // 本数の列は dgrid_findBlocks_ で見出しを突き合わせて決めてある
    var c = d.q20col;
    if (c != null) {
      t.合計20k = num((values[DISPATCH_CONFIG.ROW_GOUKEI] || [])[c]);
      t.合計50k = num((values[DISPATCH_CONFIG.ROW_GOUKEI] || [])[d.q50col]);
      var k20 = num((values[DISPATCH_CONFIG.ROW_KOGUCHI] || [])[c]);
      var k50 = num((values[DISPATCH_CONFIG.ROW_KOGUCHI] || [])[d.q50col]);
      t.小口 = (k20 || 0) + (k50 || 0);
      var c20 = num((values[DISPATCH_CONFIG.ROW_KONTENA] || [])[c]);
      var c50 = num((values[DISPATCH_CONFIG.ROW_KONTENA] || [])[d.q50col]);
      t.コンテナ = (c20 || 0) + (c50 || 0);
    }
    out[d.col] = t;
  });
  return out;
}

// ===== 公開関数：セルを1つ書き換える =====
// ★ 配車表の本体を書き換えるので、範囲の検証を厳しくしてある。
//   ・移行済み（Googleスプレッドシート）でなければ書かない
//   ・行はトラックの行、列はそのブロックの「行き先の列」でなければ書かない
//     （本数の列やラベル列に書き込むと表が壊れる）
//   ・誰がいつ何を変えたかを編集ログに残す
function setDispatchCell(req) {
  var out = { ok: false, error: null };
  try {
    var row = Number(req && req.row), col = Number(req && req.col);
    var value = req && req.value != null ? String(req.value) : '';

    var id = PropertiesService.getScriptProperties().getProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
    if (!id) throw new Error('まだスプレッドシートに移していないので編集できません。' +
                             '配車表をスプレッドシートに移す を実行してください。');

    var ss = SpreadsheetApp.openById(id);
    var sheet = ss.getSheetByName(DISP_GRID_CONFIG.SHEET_NAME);
    if (!sheet) throw new Error('シート「' + DISP_GRID_CONFIG.SHEET_NAME + '」がありません');

    var values = dgrid_top_(sheet);
    var blocks = dgrid_findBlocks_(values);

    // 列がどこかのブロックの「行き先の列」であることを確かめる
    var day = null, block = null;
    for (var i = 0; i < blocks.length && !day; i++) {
      for (var j = 0; j < blocks[i].days.length; j++) {
        if (blocks[i].days[j].col === col) { day = blocks[i].days[j]; block = blocks[i]; break; }
      }
    }
    if (!day) throw new Error('その列は行き先の列ではありません（列' + col + '）');

    // 行がトラックの行であることを確かめる
    var trucks = dgrid_readTrucks_(values, block);
    var truck = null;
    for (var k = 0; k < trucks.length; k++) if (trucks[k].row === row) truck = trucks[k];
    if (!truck) throw new Error('その行はトラックの行ではありません（行' + row + '）');

    var before = String((values[row] || [])[col] || '');
    if (before === value) {
      out.ok = true; out.changed = false; out.before = before; out.after = value;
      return out;
    }

    // GASのgetRangeは1始まり。読み取りは0始まりの配列なので +1 する。
    sheet.getRange(row + 1, col + 1).setValue(value);
    DGRID_READ_MEMO_ = null;   // 書き換えたので、読んだ控えは捨てる
    dgrid_appendEditLog_(ss, {
      日付: day.date, トラック: truck.truck, 運送会社: truck.company,
      行: row + 1, 列: col + 1, 前: before, 後: value
    });

    nc_forget_('dispatch');
    nc_forget_('dispatchMonthly');
    dgrid_forgetAll_();

    out.ok = true; out.changed = true; out.before = before; out.after = value;
    out.日付 = day.date; out.トラック = truck.truck;
  } catch (err) {
    out.error = String(err);
    Logger.log('配車表の書き込みでエラー: ' + String(err));
  }
  return out;
}

// ===== 内部：編集ログに1行足す =====
// ★ 配車表そのものを書き換えるので、いつ誰が何をしたかを残しておく。
//   間違えたときに前の値へ戻せるようにするため。
function dgrid_appendEditLog_(ss, e) {
  var HEAD = ['変更日時', '対象日', '運送会社', 'トラック', '行', '列', '変更前', '変更後', '変更者'];
  var sheet = ss.getSheetByName(DISP_GRID_CONFIG.EDIT_LOG_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(DISP_GRID_CONFIG.EDIT_LOG_SHEET);
    sheet.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
    sheet.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  var who = '';
  try { who = Session.getActiveUser().getEmail() || ''; } catch (err) { who = ''; }
  sheet.appendRow([
    Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss'),
    e.日付, e.運送会社, e.トラック, e.行, e.列, e.前, e.後, who
  ]);
}

// ===== 動作確認 =====
function testDispatchGrid() {
  var d = dgrid_buildWeek_(dgrid_context_(), 0);
  Logger.log('出所: ' + d.source + ' / 編集可: ' + d.editable);
  Logger.log('週: ' + d.weekLabel + '  日数' + d.days.length + '  トラック' + d.trucks.length + '台');
  if (d.error) { Logger.log('エラー: ' + d.error); return d; }
  d.trucks.slice(0, 12).forEach(function (t) {
    var line = d.days.map(function (dd) {
      var c = t.cells[dd.col];
      return (c ? c.text : '-').substring(0, 10);
    }).join(' | ');
    Logger.log('  ' + (t.company + ' / ' + t.truck).substring(0, 24) + '  ' + line);
  });
  return d;
}

// ===== 公開関数：アプリがどのファイルを読み書きしているかを確かめる =====
// ★ 移行のときに「本物」と「バックアップ」の2つを作るので、どちらを触れば
//   アプリに反映されるのかが外から見て分からなくなる（名前を付け替えると
//   なおさら）。GASエディタからこれを実行してログのURLを開くこと。
function 配車表のファイルを確認する() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
  var backupId = props.getProperty(DISP_GRID_CONFIG.PROP_BACKUP_ID);
  var url = function (x) { return x ? 'https://docs.google.com/spreadsheets/d/' + x + '/edit' : '(なし)'; };

  Logger.log('■ アプリが読み書きしているファイル');
  if (!id) {
    Logger.log('  まだ移行していません。Excelを読んでいます（編集はできません）。');
  } else {
    try {
      var ss = SpreadsheetApp.openById(id);
      Logger.log('  名前: ' + ss.getName());
      Logger.log('  URL : ' + url(id));
      Logger.log('  ★ 直すならこのファイルです。');
      var sheet = ss.getSheetByName(DISP_GRID_CONFIG.SHEET_NAME);
      Logger.log('  シート「' + DISP_GRID_CONFIG.SHEET_NAME + '」: ' + (sheet ? 'あります' : '★ありません'));
      if (sheet) {
        var v = sheet.getDataRange().getValues();
        var blocks = dgrid_findBlocks_(v);
        var days = blocks.reduce(function (a, b) { return a + b.days.length; }, 0);
        var withQty = 0;
        blocks.forEach(function (b) {
          b.days.forEach(function (d) { if (d.q20col != null) withQty++; });
        });
        Logger.log('  週ブロック' + blocks.length + '個 / 日付' + days + '日ぶん / '
          + 'うち本数の列が見つかった日 ' + withQty + '日');

        // ★ 今の週の列の並びをそのまま出す。「土着」「土積」のように1日が
        //   2列に分かれている場合、どう書かれているかが分からないと
        //   1つにまとめる処理が書けない。
        var todayStr = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
        var bi = -1;
        for (var i2 = 0; i2 < blocks.length; i2++) {
          var ds = blocks[i2].days;
          if (ds[0].date <= todayStr && todayStr <= ds[ds.length - 1].date) { bi = i2; break; }
        }
        if (bi < 0) bi = blocks.length - 1;
        var blk = blocks[bi];
        // ★ 傭車（スポット）を空き台数から外すために、会社名の書かれ方を見たい
        var trucks2 = dgrid_readTrucks_(v, blocks[0]);
        var seen = {};
        trucks2.forEach(function (t) {
          var key = t.company || '(会社名なし)';
          seen[key] = (seen[key] || 0) + 1;
        });
        Logger.log('');
        Logger.log('■ トラックの会社名（' + trucks2.length + '台）');
        Object.keys(seen).forEach(function (k) {
          var spot = /傭車|庸車|用車|スポット/.test(k) ? '  ←傭車として空き台数から外す' : '';
          Logger.log('  ' + seen[k] + '台  ' + k + spot);
        });

        Logger.log('');
        Logger.log('■ 今の週（' + blk.days[0].label + '〜' + blk.days[blk.days.length - 1].label + '）の列');
        var hdr = v[DISP_GRID_CONFIG.ROW_HEADER] || [];
        var sub2 = v[DISP_GRID_CONFIG.ROW_SUB] || [];
        for (var c2 = blk.base; c2 < blk.base + DISP_GRID_CONFIG.BLOCK_WIDTH; c2++) {
          var h2 = String(hdr[c2] == null ? '' : hdr[c2]).replace(/\n/g, ' ⏎ ').trim();
          var s2 = String(sub2[c2] == null ? '' : sub2[c2]).trim();
          if (!h2 && !s2) continue;
          var role = '';
          for (var d2 = 0; d2 < blk.days.length; d2++) {
            if (blk.days[d2].col === c2) role = '←行き先の列(' + blk.days[d2].label + ')';
            else if (blk.days[d2].q20col === c2) role = '←20kの本数(' + blk.days[d2].label + ')';
            else if (blk.days[d2].q50col === c2) role = '←50kの本数(' + blk.days[d2].label + ')';
          }
          Logger.log('  列' + (c2 - blk.base) + ' 行1[' + s2 + '] 行2[' + h2 + '] ' + role);
        }
      }
    } catch (err) {
      Logger.log('  ★開けませんでした: ' + err);
    }
  }
  Logger.log('');
  Logger.log('■ 移行時のバックアップ（触っても画面は変わりません）');
  Logger.log('  URL : ' + url(backupId));
}

// ===== 公開関数：アプリが読み書きするファイルと、バックアップを入れ替える =====
// ★ もう一度実行すると元に戻る（入れ替えるだけなので）。
//   切り替える前に、切り替え先の構造が読めるかを必ず確かめる。読めないものを
//   本物にすると画面が全部止まるため。
//   編集ログの件数も両方出す。アプリから直した内容は編集ログに残っているので、
//   置いていくものがあるかどうかがこれで分かる。
function 配車表の本物を入れ替える() {
  var props = PropertiesService.getScriptProperties();
  var cur = props.getProperty(DISP_GRID_CONFIG.PROP_SHEET_ID);
  var bak = props.getProperty(DISP_GRID_CONFIG.PROP_BACKUP_ID);
  var url = function (x) { return 'https://docs.google.com/spreadsheets/d/' + x + '/edit'; };

  if (!cur || !bak) {
    Logger.log('★ 入れ替えられません。本物かバックアップのIDが入っていません。');
    Logger.log('  本物: ' + (cur || '(なし)') + ' / バックアップ: ' + (bak || '(なし)'));
    return { ok: false, error: 'IDが揃っていません' };
  }

  var target;
  try {
    target = SpreadsheetApp.openById(bak);
  } catch (err) {
    Logger.log('★ 切り替え先を開けませんでした: ' + err);
    return { ok: false, error: String(err) };
  }

  var check = dgrid_validate_(target);
  if (!check.ok) {
    Logger.log('★ 切り替え先の構造が読めません: ' + check.reason);
    Logger.log('  入れ替えをやめました（今のままです）。');
    return { ok: false, error: check.reason };
  }

  // 置いていくものが無いかを見るため、両方の編集ログの件数を出す
  var logCount = function (id) {
    try {
      var sh = SpreadsheetApp.openById(id).getSheetByName(DISP_GRID_CONFIG.EDIT_LOG_SHEET);
      return sh ? Math.max(0, sh.getLastRow() - 1) : 0;
    } catch (e) { return -1; }
  };
  var curLog = logCount(cur), bakLog = logCount(bak);

  props.setProperty(DISP_GRID_CONFIG.PROP_SHEET_ID, bak);
  props.setProperty(DISP_GRID_CONFIG.PROP_BACKUP_ID, cur);
  nc_forget_('dispatch');
  nc_forget_('dispatchMonthly');
  dgrid_forgetAll_();

  Logger.log('入れ替えました。');
  Logger.log('');
  Logger.log('■ これからアプリが読み書きするファイル');
  Logger.log('  名前: ' + target.getName());
  Logger.log('  URL : ' + url(bak));
  Logger.log('  トラック' + check.trucks + '台 / 週ブロック' + check.blocks + '個 / 日付' + check.days + '日ぶん');
  Logger.log('  アプリからの編集ログ: ' + (bakLog < 0 ? '(読めません)' : bakLog + '件'));
  Logger.log('');
  Logger.log('■ これからバックアップ扱いになるファイル（触っても画面は変わりません）');
  Logger.log('  URL : ' + url(cur));
  Logger.log('  アプリからの編集ログ: ' + (curLog < 0 ? '(読めません)' : curLog + '件'));
  if (curLog > bakLog) {
    Logger.log('  ★ こちらにだけ、アプリから直した記録が ' + (curLog - bakLog) + '件あります。');
    Logger.log('    その内容は新しい本物には入っていません。必要なら手で移してください。');
  }
  Logger.log('');
  Logger.log('元に戻したいときは、この関数をもう一度実行してください。');
  return { ok: true, sheetId: bak, backupId: cur };
}
