/**
 * 野田組 業務ダッシュボード — 受検予定表をメールから自動で保存する
 * ------------------------------------------------------------------
 * ★ 12/7 落合さん「生産→容器工場の中にフォルダ作って自動保存して」。
 *   受検予定表（「２６年１２月受検予定表 Rev1.xls」など）は神鋼機器の佐本さんのメールの添付で届く。
 *   Gmail を「受検予定表」で探し、添付の Excel を
 *     【生産】 > 001_容器工場 > 2026年 > 受検予定表
 *   （容器班別日程計画と同じ並び。年のフォルダはファイル名の「２６年」から）に保存する。同じ名前のファイルがあれば保存しない。
 *   在庫の見通し（noda_stock_forecast.js の sfc_inspFile_）は Drive を名前で探すので、ここに入れば読まれる。
 *
 * ★ Gmail を読むので、入れたときに持ち主（落合さん）の許可が1回要る。
 *   毎晩の取込（dailyHarvest）と先読み（30分おき）から呼ぶ。読めなくても、ほかは止めない（呼ぶ側で囲む）。
 *
 * 名前の衝突に注意：内部関数はすべて insps_ 接頭辞。
 */

var INSPS_CONFIG = {
  FACTORY_FOLDER: '1CwSyYft1sFVx3V0qDFLnFVKiT46J0TkI',   // 【生産】 > 001_容器工場
  FOLDER_NAME: '受検予定表',
  QUERY: 'subject:受検予定表 has:attachment newer_than:120d'
};

/* 添付の名前 → 保存してよいか・何年のものか（純関数）。「２６年１２月受検予定表  Rev2.xls」→ { year: 2026 } */
function insps_pick_(name) {
  var n = String(name || '').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  if (!/受検予定表/.test(n) || !/\.xlsx?$/i.test(n)) return null;
  var m = /(\d{2})年\s*(\d{1,2})月/.exec(n);
  return { year: m ? 2000 + Number(m[1]) : null };
}

/* 年のフォルダの中の「受検予定表」フォルダ（無ければ作る） */
function insps_folder_(year) {
  var root = DriveApp.getFolderById(INSPS_CONFIG.FACTORY_FOLDER);
  var yit = root.getFoldersByName(year + '年');
  var yf = yit.hasNext() ? yit.next() : root.createFolder(year + '年');
  var it = yf.getFoldersByName(INSPS_CONFIG.FOLDER_NAME);
  return it.hasNext() ? it.next() : yf.createFolder(INSPS_CONFIG.FOLDER_NAME);
}

/* メールの添付を保存する。何度呼んでも同じ（同じ名前があれば飛ばす） */
function saveInspectionPlans() {
  var out = { saved: [], skipped: 0, error: null };
  try {
    var now = new Date(), thisYear = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy'));
    var threads = GmailApp.search(INSPS_CONFIG.QUERY, 0, 30);
    var folders = {};
    threads.forEach(function (th) {
      th.getMessages().forEach(function (msg) {
        msg.getAttachments().forEach(function (a) {
          var name = a.getName(), p = insps_pick_(name);
          if (!p) return;
          var year = p.year || thisYear;
          var f = folders[year] = folders[year] || insps_folder_(year);
          if (f.getFilesByName(name).hasNext()) { out.skipped++; return; }
          f.createFile(a.copyBlob().setName(name));
          out.saved.push(name);
        });
      });
    });
    if (out.saved.length) Logger.log('受検予定表を保存: ' + out.saved.join('、'));
  } catch (e) {
    out.error = String(e && e.message || e);
    Logger.log('受検予定表の保存でエラー: ' + out.error);
  }
  return out;
}

/* エディタから：今すぐ保存する（許可もここで出る） */
function 受検予定表をメールから保存する() {
  var r = saveInspectionPlans();
  Logger.log(JSON.stringify(r));
  return r;
}
