/**
 * 野田組 業務ダッシュボード — 出荷実績の収集エンジン (Google Apps Script)
 * ------------------------------------------------------------------
 * 役割：出荷作業指図書PDFを読んで「いつ・どこへ・何を・何本」出したかを
 *       専用スプレッドシートに蓄積し、月次の出荷実績を出せるようにする。
 *
 * ★ なぜ蓄積するのか
 *   指図書PDFはファイル名に本数が入っていないため、本数を知るには中身を読む
 *   しかない。PDF→Googleドキュメント変換は1件2〜4秒かかり、1か月100〜200件、
 *   12か月で1200〜2400件あるので、画面を開くたびに集計するのは不可能。
 *   → 一度読んだ結果をシートに貯め、画面はシートを読むだけにする。
 *
 * ★ 既存の noda_shipping_engine.js との違い
 *   あちらは「今月フォルダの指図書の件数」を数えるだけ（ファイル名のみ）。
 *   こちらはPDFの中身を読んで本数・サイズ・出荷先・容器番号まで取る。
 *   どちらもルート→年→月と辿るので、年が変わっても正しく動く（あちらは 12/23 に直した）。
 *
 * ★ 抽出項目（実データで検証済み）
 *   処理日 / 依頼No / 枝番 / バージョン / 出荷希望日 / 品名 / サイズ /
 *   数量 / GNo（レンジ可） / 容器No開始・終了 / 出荷先コード・名 / 刻印月
 *   数量は「NNN 本」の最頻値を採り、容器Noレンジの本数と照合して検算する。
 *
 * 名前の衝突に注意：GASは全ファイルが同一グローバルスコープなので、
 * このファイルの内部関数はすべて shipact_ 接頭辞にしてある。
 */

var SHIP_ACT_CONFIG = {
  // 出荷作業指図書のルート（この下に「2026年」「2027年」…、その下に「1月」…がある）
  ROOT_FOLDER_ID: '13qWXWwBXgbEO9avO5qlnZ0WHDaMSaYA_',

  SPREADSHEET_TITLE: '出荷実績データ（ダッシュボード自動収集）',
  SHEET_NAME: '実績',

  // ScriptProperties のキー
  PROP_SHEET_ID: 'shipActuals.sheetId',
  PROP_DONE_MONTHS: 'shipActuals.doneMonths',

  // 1回の実行で使う時間の上限。GASの実行上限は6分なので余裕をみて4分で打ち切る。
  TIME_BUDGET_MS: 4 * 60 * 1000,

  // ★ 1件の指図書としてありうる本数の上限。
  //   指図書1件はトラック1台ぶんなので、多くても数百本（実データの最大は200本）。
  //   本数の出どころは2つあり、どちらもテキスト化の失敗で壊れることがある。
  //     ・本文の「NNN 本」   → 実例 8,662本（容器レンジは9本だった / 26-60395）
  //     ・容器Noレンジの本数 → 実例 9,160本（本文の数量は160本だった / 26-30266）
  //   壊れるのが毎回どちらとも限らないので、両方に同じ上限を当てて、
  //   超えたほうを「読めなかった」ものとして捨て、もう一方を使う。
  //   1件混ざるだけで月合計が跳ね上がる（7月の20kgが10,827本と出た。
  //   配車表では6,152本）。
  //   ★ 2つが一致しているときは、独立した出どころが同じ値を示しているので
  //     上限を超えていても信じる（本当に大口の場合に備えて）。
  MAX_PLAUSIBLE_QTY: 1000,

  // 出荷作業指図書_YY.MM.DD_依頼No-枝番(バージョン).pdf
  NAME_PATTERN: /^出荷作業指図書_(\d{2})\.(\d{2})\.(\d{2})_(\d+-\d+)-(\d+)(?:\((\d+)\))?\.pdf$/i,

  HEADERS: ['fileId', 'ファイル名', '処理日', '依頼No', '枝番', 'バージョン',
            '出荷希望日', '年月', '品名', 'サイズ', '数量', 'レンジ本数', '検算',
            'GNo開始', 'GNo終了', '容器接頭辞', '容器No開始', '容器No終了',
            '出荷先コード', '出荷先名', '刻印月', '取込日時',
            // ★ 配車表の行き先（「熊本県山鹿市」のような住所）と指図書を突き合わせる
            //   ために後から足した3列。出荷先コードごとに1回だけ入れれば足りる。
            '住所', '都道府県', '市区町村']
};

// ===== 公開関数：未取込の指図書PDFを時間の許す範囲だけ読んでシートに貯める =====
// 何度呼んでも安全（既に取り込んだfileIdは飛ばす）。トリガーからも画面からも呼べる。
function harvestShippingActuals() {
  var started = Date.now();

  // ★ 古いトリガーからの自動移行。
  //   以前この関数を直接トリガーに登録していた時期があり、その状態のまま
  //   だと在庫推移・受注推移・本数の自動修復がどれも走らない。
  //   実際、落合さんの環境ではトリガーが harvestShippingActuals のままで、
  //   気づくまで在庫推移も受注推移も貯まっていなかった。
  //   「ensureShippingActualsTrigger を実行してください」と毎回お願いする
  //   のは筋が悪いので、古いトリガーを見つけたらこの場で貼り替える。
  //   （harvestDailyData 経由で呼ばれる通常時は古いトリガーが無いので何もしない）
  try {
    var stale = ScriptApp.getProjectTriggers().filter(function (t) {
      return t.getHandlerFunction() === 'harvestShippingActuals';
    });
    if (stale.length > 0) {
      Logger.log('古いトリガーを見つけたので harvestDailyData に貼り替えます。');
      ensureShippingActualsTrigger();
    }
  } catch (err) {
    Logger.log('トリガーの貼り替えに失敗: ' + String(err));
  }

  var result = {
    started: Utilities.formatDate(new Date(started), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss'),
    scannedMonths: [], added: 0, skipped: 0, failed: 0, renamed: [],
    timeUp: false, allDone: false, errors: [], error: null
  };

  try {
    var sheet = shipact_getSheet_();
    var known = shipact_readFileIdSet_(sheet);
    var props = PropertiesService.getScriptProperties();
    var doneMonths = shipact_readDoneMonths_(props);
    var currentMonthKey = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM');

    var buffer = [];
    var months = shipact_listMonthFolders_();   // 古い順（年→月）

    for (var i = 0; i < months.length; i++) {
      var m = months[i];
      // 取り込み済みの月は丸ごと飛ばす（今月だけは毎回見る＝新しいPDFが増えるため）
      if (doneMonths.indexOf(m.key) !== -1 && m.key < currentMonthKey) continue;

      result.scannedMonths.push(m.key);
      var monthComplete = true;
      var files = m.folder.getFiles();

      while (files.hasNext()) {
        if (Date.now() - started > SHIP_ACT_CONFIG.TIME_BUDGET_MS) {
          result.timeUp = true;
          monthComplete = false;
          break;
        }
        var file = files.next();
        var name = file.getName();
        // ★ 12/23 取り込んだあとで名前が変わったもの（出荷日の変更・【取消】）をシートに写す
        var was = known[file.getId()];
        if (was && was.name && was.name !== name && /出荷作業指図書/.test(name)) {
          try { shipact_applyRename_(sheet, was.row, file.getId(), was.name, name); result.renamed.push(was.name + ' → ' + name); was.name = name; }
          catch (eR) { Logger.log('名前の変更を写せない(' + name + '): ' + String(eR)); }
        }
        var nm = SHIP_ACT_CONFIG.NAME_PATTERN.exec(name);
        if (!nm) { continue; }                       // 指図書以外のファイルは対象外
        if (known[file.getId()]) { result.skipped++; continue; }

        var row = shipact_buildRow_(file, nm);
        if (row) {
          buffer.push(row);
          known[file.getId()] = true;
          result.added++;
        } else {
          result.failed++;
          if (result.errors.length < 10) result.errors.push(name);
        }

        // 途中で落ちても取り込み済み分が残るように、ある程度貯まったら書き出す
        if (buffer.length >= 20) { shipact_appendRows_(sheet, buffer); buffer = []; }
      }

      if (buffer.length > 0) { shipact_appendRows_(sheet, buffer); buffer = []; }

      // 過去月を最後まで読み切れたら「完了」に記録して次回から飛ばす
      // ★ 先の月（来月ぶんの指図書）を「完了」にしてはいけない。後から増えるのに
      //   二度と見に行かなくなり、配車表の来週ぶんが紐づかなくなる。
      if (monthComplete && m.key < currentMonthKey && doneMonths.indexOf(m.key) === -1) {
        doneMonths.push(m.key);
        props.setProperty(SHIP_ACT_CONFIG.PROP_DONE_MONTHS, JSON.stringify(doneMonths));
      }

      if (result.timeUp) break;
    }

    if (buffer.length > 0) shipact_appendRows_(sheet, buffer);
    if (result.renamed.length) {
      nc_forget_('shipActuals'); nc_forget_('monthlyCombined');
      Logger.log('名前の変わった指図書 ' + result.renamed.length + '件\n' + result.renamed.join('\n'));
    }
    result.allDone = !result.timeUp;
    result.elapsedSec = Math.round((Date.now() - started) / 1000);
    result.doneMonths = doneMonths.slice().sort();
    Logger.log('出荷実績の取込: 追加' + result.added + '件 / 既存' + result.skipped +
               '件 / 失敗' + result.failed + '件 / ' + result.elapsedSec + '秒' +
               (result.timeUp ? '（時間切れ。次回続きから）' : '（最後まで到達）'));
  } catch (err) {
    result.error = String(err);
    Logger.log('出荷実績の取込でエラー: ' + String(err));
  }
  return result;
}

// ===== 公開関数：蓄積シートから月次実績を組み立てて返す（画面用・キャッシュ付き） =====
function getShippingActualsSummary(force) {
  return nc_cached_('shipActuals', force, 900, getShippingActualsSummary_uncached_);
}

function getShippingActualsSummary_uncached_() {
  var data = {
    updated: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
    sheetUrl: null, rowCount: 0, shipmentCount: 0,
    months: [],        // [{ 年月, 本数, 件数, サイズ別:{...} }] 新しい順
    bySize: {},        // サイズ → 総本数
    topDests: [],      // [{ 名, 本数, 件数 }] 上位
    mismatchCount: 0,     // 数量と容器レンジ本数が食い違った件数
    needsCheckCount: 0,   // どちらも取れずテキストが読めていない件数
    nonCylinderCount: 0,  // LPガス容器以外（バルク貯槽など）の件数
    pending: null,        // 取込済みの月
    error: null
  };

  try {
    var sheet = shipact_getSheet_();
    data.sheetUrl = sheet.getParent().getUrl();
    var all = shipact_values_();
    if (all.length < 2) return data;

    var values = all.slice(1);
    data.rowCount = values.length;

    var H = {};
    SHIP_ACT_CONFIG.HEADERS.forEach(function (h, idx) { H[h] = idx; });

    // 同じ (依頼No, 枝番) はバージョン最大のものだけを正とする
    var best = {};
    values.forEach(function (r) {
      var key = String(r[H['依頼No']]) + '_' + String(r[H['枝番']]);
      var ver = Number(r[H['バージョン']]) || 0;
      if (!best[key] || ver > best[key].__ver) { best[key] = { row: r, __ver: ver }; }
    });

    var monthMap = {}, destMap = {};
    Object.keys(best).forEach(function (k) {
      var r = best[k].row;
      var size = r[H['サイズ']] ? String(r[H['サイズ']]) : '';
      var qty = Number(r[H['数量']]) || 0;
      // ★ シートが '2026-07' を日付として保存してしまうため Date で返ってくる。
      //   nc_dateText_ で 'yyyy-MM' の文字列に直す（詳細は noda_common_cache.js）。
      var ym = nc_dateText_(r[H['年月']], 'yyyy-MM') || '不明';
      var chk = String(r[H['検算']] || '');

      data.shipmentCount++;
      if (chk === '不一致') data.mismatchCount++;
      if (chk === '要確認') data.needsCheckCount++;

      // サイズが取れない行はLPガス容器以外（バルク貯槽・付属品など）。
      // 本数の集計には入れず、件数だけ別に数える。
      if (!size) { data.nonCylinderCount++; return; }

      if (!monthMap[ym]) monthMap[ym] = { 年月: ym, 本数: 0, 件数: 0, サイズ別: {} };
      monthMap[ym].本数 += qty;
      monthMap[ym].件数 += 1;
      monthMap[ym].サイズ別[size] = (monthMap[ym].サイズ別[size] || 0) + qty;

      data.bySize[size] = (data.bySize[size] || 0) + qty;

      // ★ 出荷先名はPDFのテキスト化で文字化けすることが多いので
      //   （「(株)ㄌㄨㄏㄚ北関東」のようになる）、集計キーは数字の出荷先コードにする。
      //   表示名はそのコードで最も多く現れた表記を採用する。
      var code = r[H['出荷先コード']] ? String(r[H['出荷先コード']]) : '不明';
      var nm = r[H['出荷先名']] ? String(r[H['出荷先名']]) : '';
      if (!destMap[code]) destMap[code] = { コード: code, 名: '', 本数: 0, 件数: 0, __names: {} };
      destMap[code].本数 += qty;
      destMap[code].件数 += 1;
      if (nm) destMap[code].__names[nm] = (destMap[code].__names[nm] || 0) + 1;
    });

    data.months = Object.keys(monthMap).sort().reverse().map(function (k) { return monthMap[k]; });
    data.topDests = Object.keys(destMap).map(function (code) {
      var d = destMap[code];
      var bestName = '', bestN = -1;
      Object.keys(d.__names).forEach(function (n) {
        if (d.__names[n] > bestN) { bestN = d.__names[n]; bestName = n; }
      });
      return { コード: d.コード, 名: bestName || ('コード' + d.コード), 本数: d.本数, 件数: d.件数 };
    }).sort(function (a, b) { return b.本数 - a.本数; }).slice(0, 10);

    var doneMonths = shipact_readDoneMonths_(PropertiesService.getScriptProperties());
    data.pending = { 取込済みの月: doneMonths.slice().sort() };
  } catch (err) {
    data.error = String(err);
  }
  return data;
}

// ===== 公開関数：トリガーから呼ばれる「日次データ収集」の入口 =====
// 在庫推移と出荷実績の両方を1回で進める。
// 在庫推移を先にやるのは、こちらが軽い（初回15件・以降1日1件）ため。
// 出荷実績は重いので、残り時間で進むところまで進める。
function harvestDailyData() {
  var dailyStarted = Date.now();
  var out = { inventory: null, orders: null, shipping: null, repair: null };

  // ★ キャッシュの先読み（noda_cache_warm.js）のトリガーが無ければ張る。
  //   GASエディタで何かを実行してもらわなくても、1時間以内に動き出す。
  try { warm_ensureTrigger_(); } catch (errW) { Logger.log('先読みトリガーを張れず: ' + String(errW)); }

  // ★ 古い判定で入った行を直す。シートを読んで判定し直すだけなので軽い
  //   （PDFは読み直さない）。直す行が無ければ何もしない。
  //   毎回「この関数を実行してください」とお願いするのは筋が悪いので、
  //   取込のついでに自動で直るようにしてある。
  try {
    out.repair = repairImplausibleQuantities();
  } catch (err) {
    out.repair = { error: String(err) };
    Logger.log('本数の修復で例外: ' + String(err));
  }

  try {
    out.inventory = harvestInventoryHistory();
  } catch (err) {
    out.inventory = { error: String(err) };
    Logger.log('在庫推移の取込で例外: ' + String(err));
  }
  // 受注推移は在庫より重く出荷より軽い（1日1ファイル・PDF変換2〜4秒）。
  // 初回だけ42件ぶんあるので数回に分かれるが、追いついた後は1日1件で済む。
  try {
    out.orders = harvestOrderHistory();
  } catch (err) {
    out.orders = { error: String(err) };
    Logger.log('受注推移の取込で例外: ' + String(err));
  }
  try {
    out.shipping = harvestShippingActuals();
  } catch (err) {
    out.shipping = { error: String(err) };
    Logger.log('出荷実績の取込で例外: ' + String(err));
  }
  // ★ ここから先は「残り時間があれば」。GASの実行上限は6分なので、
  //   5分を越えないところで打ち切る（途中で切られるより自分で止める）。
  var left = function () { return 5 * 60 * 1000 - (Date.now() - dailyStarted); };

  // ★ 12/22 検算が合わない指図書を、新しいものから75秒ぶんだけ読み直す（あとの処理の時間を残す）
  if (left() > 150 * 1000) {
    try { out.reread = shipact_autoReread_(75 * 1000); }
    catch (err) { out.reread = { error: String(err) }; Logger.log('指図書の読み直しで例外: ' + String(err)); }
  }

  // 容器の機種マスタ（在庫照会CSVは毎朝入る）。CSVを1本読むだけなので軽い。
  try {
    out.cMaster = harvestContainerMaster();
  } catch (err) {
    out.cMaster = { error: String(err) };
    Logger.log('機種マスタの取込で例外: ' + String(err));
  }
  // ★ 12/7 受検予定表をメールの添付から 【生産】>001_容器工場>年>受検予定表 に保存（noda_insp_save.js）
  try { out.inspPlans = saveInspectionPlans(); }
  catch (err) { out.inspPlans = { error: String(err) }; Logger.log('受検予定表の保存で例外: ' + String(err)); }
  /* ★ 12/5 基幹の在庫の出入り（在庫照会CSVを前の日と比べて、消えた番号・増えた番号を貯める）。
       CSVは2週間ほどで消えるので毎晩やる。月ごとの出荷の突き合わせに使う（noda_kikan_flow.js）。 */
  if (left() > 60 * 1000) {
    try { out.kikanFlow = harvestKikanFlow(Math.min(left() - 30 * 1000, 120 * 1000)); }
    catch (err) { out.kikanFlow = { error: String(err) }; Logger.log('基幹の在庫の出入りで例外: ' + String(err)); }
  }

  /* 重量転記アプリで量った容器から、日ごとの生産数と自動ロットを作る（2026/11/01）。
     ★ ロットの照合より先にやる。できたロットをすぐ照合にかけられるように。 */
  try {
    out.weightLog = syncWeightLog();
  } catch (err) {
    out.weightLog = { error: String(err) };
    Logger.log('重量転記アプリの取込で例外: ' + String(err));
  }

  /* 生産ロットを指図書と突き合わせて、出た分を置場から引く。
     ★ 置場の日次記録より先にやる。後にすると、引く前の数字を推移に残してしまう。 */
  try {
    // ★ 11/14 一度だけ：自動で入庫済になったロットを生産・未入庫に戻す（落合さん「入庫ではなく生産・未入庫だよ」）
    try { if (typeof lot_revertAutoStockIn_ === 'function') out.lotRevert = lot_revertAutoStockIn_(); } catch (e0) { out.lotRevert = { error: String(e0) }; }
    out.lotMatch = matchProdLotsWithOrders();
  } catch (err) {
    out.lotMatch = { error: String(err) };
    Logger.log('生産ロットの照合で例外: ' + String(err));
  }

  // 屋内の置場（ヤードマップの区画と連動）の本数を、ヤードマップから書く（11/2）。日次の記録より先に。
  // 11/6〜 ヤードマップはそんなに変わらないので1日1回（朝6時を過ぎて最初の回）
  try {
    out.indoor = syncIndoorFromYardMapDaily();
  } catch (err) {
    out.indoor = { error: String(err) };
    Logger.log('屋内の置場の取込で例外: ' + String(err));
  }

  // 野外置場の今日ぶんの合計を1行だけ貯める（推移グラフ用）。シート1枚読むだけ。
  try {
    out.yardDaily = harvestYardDailyTotals();
  } catch (err) {
    out.yardDaily = { error: String(err) };
    Logger.log('野外置場の日次記録で例外: ' + String(err));
  }

  // アームの月別出荷実績。元の .xlsm が変わったときだけ集計する（週1回程度）。
  // 変わっていなければフォルダを見るだけで終わる。
  try {
    out.armMonthly = harvestArmMonthly(false, left());
  } catch (err) {
    out.armMonthly = { error: String(err) };
    Logger.log('アーム月次の集計で例外: ' + String(err));
  }

  // ★ 配車表の行き先（住所）と指図書を突き合わせるための住所を貯める。
  //   出荷先コード1つにつき1回PDFを読めば足りるので、日を追うごとに揃う。
  try {
    out.destAddr = left() > 20 * 1000
      ? shipact_fillDestAddresses_(Math.min(left(), 60 * 1000))
      : { skipped: true };
  } catch (err) {
    out.destAddr = { error: String(err) };
    Logger.log('出荷先住所の取込で例外: ' + String(err));
  }
  return out;
}

// ===== 公開関数：取込を自動で回すトリガーを用意する（無ければ作る） =====
// ★ 初回バックフィルは実時間で1〜3時間かかるため、1時間ごとに実行して
//   少しずつ進める。追いついた後は、その月の新しいPDFだけを見るので
//   数秒で終わる（完了した月は丸ごと飛ばす）。
// ★ 以前は handler が harvestShippingActuals だった。在庫推移も一緒に
//   回すようにしたので、古いトリガーが残っていたら自動で貼り替える
//   （落合さんの手作業を増やさないため）。
function ensureShippingActualsTrigger() {
  var handler = 'harvestDailyData';
  var oldHandler = 'harvestShippingActuals';
  var migrated = 0, already = false;

  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === oldHandler) { ScriptApp.deleteTrigger(t); migrated++; }
    else if (fn === handler) { already = true; }
  });

  if (already) {
    var msg1 = '既にトリガーが設定されています' +
               (migrated > 0 ? '（古いトリガー' + migrated + '件を削除しました）' : '');
    Logger.log(msg1);
    return { ok: true, created: false, migrated: migrated, message: msg1 };
  }

  ScriptApp.newTrigger(handler).timeBased().everyHours(1).create();
  var msg2 = '1時間ごとの取込トリガーを作成しました（在庫推移＋受注推移＋出荷実績）' +
             (migrated > 0 ? '。古いトリガー' + migrated + '件は貼り替えました' : '');
  Logger.log(msg2);
  return { ok: true, created: true, migrated: migrated, message: msg2 };
}

function removeShippingActualsTrigger() {
  var removed = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === 'harvestDailyData' || fn === 'harvestShippingActuals') {
      ScriptApp.deleteTrigger(t); removed++;
    }
  });
  Logger.log('取込トリガーを' + removed + '件削除しました');
  return { ok: true, removed: removed };
}

// ===== 内部：蓄積用スプレッドシートとシートを用意する =====
// 初回だけ新規作成し、そのIDをScriptPropertiesに覚える（マスタには一切書かない）。
function shipact_getSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(SHIP_ACT_CONFIG.PROP_SHEET_ID);
  var ss = null;

  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create(SHIP_ACT_CONFIG.SPREADSHEET_TITLE);
    props.setProperty(SHIP_ACT_CONFIG.PROP_SHEET_ID, ss.getId());
    Logger.log('出荷実績の蓄積スプレッドシートを作成しました: ' + ss.getUrl());
  }

  var sheet = ss.getSheetByName(SHIP_ACT_CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHIP_ACT_CONFIG.SHEET_NAME);
    // 新規作成時に付いてくる「シート1」は邪魔なので消す
    var first = ss.getSheetByName('シート1') || ss.getSheetByName('Sheet1');
    if (first && ss.getSheets().length > 1) { try { ss.deleteSheet(first); } catch (e) {} }
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, SHIP_ACT_CONFIG.HEADERS.length).setValues([SHIP_ACT_CONFIG.HEADERS]);
    sheet.getRange(1, 1, 1, SHIP_ACT_CONFIG.HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < SHIP_ACT_CONFIG.HEADERS.length) {
    // ★ 列を後から足したとき（住所など）。既存の行はそのまま、見出しだけ書き足す。
    //   足りない列は空欄のまま残り、後から shipact_fillDestAddresses_ が埋める。
    if (sheet.getMaxColumns() < SHIP_ACT_CONFIG.HEADERS.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(),
                               SHIP_ACT_CONFIG.HEADERS.length - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, SHIP_ACT_CONFIG.HEADERS.length).setValues([SHIP_ACT_CONFIG.HEADERS]);
    sheet.getRange(1, 1, 1, SHIP_ACT_CONFIG.HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

/* ★ 12/23 落合さん（配車表 12/23「指図書が無い：70497(2)」。実物は 26-70497(4) 50本で、あった）
   紙に印刷された出荷希望日（12/15）は変わらず、Drive のファイル名だけが 26.12.16 → 26.12.23 と直されていた。
   出し直しで要らなくなった版は、名前の終わりに【取消】が付く（26-70499-0(1)〜(3)【取消】.pdf）。
   取り込みは1度きりで名前を見直していなかったので、どちらにも気づけなかった。 */
/* 名前の変わり方から、シートに書く値を決める（純関数）。→ { ファイル名, 出荷希望日?, 年月? }。日付の部分が変わったときだけ日を直す */
function shipact_renamePatch_(oldName, newName) {
  var day = function (n) { var m = /_(\d{2})\.(\d{2})\.(\d{2})_/.exec(String(n || '')); return m ? '20' + m[1] + '-' + m[2] + '-' + m[3] : ''; };
  var out = { ファイル名: newName }, d = day(newName);
  if (d && d !== day(oldName)) { out.出荷希望日 = d; out.年月 = d.slice(0, 7); }
  return out;
}
function shipact_applyRename_(sheet, row, fileId, oldName, newName) {
  if (String(sheet.getRange(row, 1).getValue()) !== String(fileId)) throw new Error('行がずれている');
  var p = shipact_renamePatch_(oldName, newName);
  Object.keys(p).forEach(function (h) { sheet.getRange(row, SHIP_ACT_CONFIG.HEADERS.indexOf(h) + 1).setValue(p[h]); });
  shipact_forgetMemo_();
}
/* 指図書の発行日（処理日）（純関数）。読めなかった行にはファイル名の日が入っている（取り込みより先の日になる）ので '' にする */
function shipact_procDay_(proc, importedAt) {
  var p = shipact_dateKey_(proc) || '', at = nc_dateText_(importedAt, 'yyyy-MM-dd').slice(0, 10);
  return p && at && p > at ? '' : p;
}

/* 取り消された指図書か（純関数） */
function shipact_isCancelled_(fileName) { return /【\s*取消\s*】/.test(String(fileName || '')); }

// ===== 内部：既に取り込んだ fileId → { row, name } =====
function shipact_readFileIdSet_(sheet) {
  var set = {};
  var last = sheet.getLastRow();
  if (last < 2) return set;
  var ids = sheet.getRange(2, 1, last - 1, 2).getValues();
  for (var i = 0; i < ids.length; i++) {
    var v = ids[i][0];
    if (v) set[String(v)] = { row: i + 2, name: String(ids[i][1] || '') };
  }
  return set;
}

function shipact_readDoneMonths_(props) {
  var raw = props.getProperty(SHIP_ACT_CONFIG.PROP_DONE_MONTHS);
  if (!raw) return [];
  try {
    var arr = JSON.parse(raw);
    return Object.prototype.toString.call(arr) === '[object Array]' ? arr : [];
  } catch (err) {
    return [];
  }
}

function shipact_appendRows_(sheet, rows) {
  if (!rows || rows.length === 0) return;
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, SHIP_ACT_CONFIG.HEADERS.length)
       .setValues(rows);
  shipact_forgetMemo_();
}

// ===== 内部：ルート→年→月 とフォルダを辿り、月フォルダを古い順に並べる =====
// ★ noda_shipping_engine.js は「2026年」フォルダを直に指しているため年をまたぐと
//   壊れる。こちらは年フォルダから辿るので年が変わっても過去年も正しく扱える。
function shipact_listMonthFolders_() {
  var out = [];
  var root = DriveApp.getFolderById(SHIP_ACT_CONFIG.ROOT_FOLDER_ID);
  var years = root.getFolders();
  while (years.hasNext()) {
    var yf = years.next();
    var ym = /^(\d{4})年$/.exec(yf.getName());
    if (!ym) continue;
    var year = Number(ym[1]);
    var months = yf.getFolders();
    while (months.hasNext()) {
      var mf = months.next();
      var mm = /^(\d{1,2})月$/.exec(mf.getName());
      if (!mm) continue;
      var month = Number(mm[1]);
      out.push({
        key: year + '-' + (month < 10 ? '0' + month : String(month)),
        year: year, month: month, folder: mf
      });
    }
  }
  out.sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
  return out;
}

// ===== 内部：1件のPDFを読んでシート1行分の配列にする =====
function shipact_buildRow_(file, nameMatch) {
  var fileName = file.getName();
  try {
    var text = shipact_pdfToText_(file);
    if (!text) return null;
    var f = shipact_parseText_(text);

    // ファイル名は表記が安定しているので、依頼No・枝番・バージョンはこちらを正とする
    var orderNo = nameMatch[4];
    var branch = nameMatch[5];
    var version = nameMatch[6] ? Number(nameMatch[6]) : 0;
    var procDate = '20' + nameMatch[1] + '-' + nameMatch[2] + '-' + nameMatch[3];

    // 集計に使う「年月」は出荷希望日を優先し、無ければファイル名の日付を使う
    var basis = f.shipDate || procDate;
    var ym = basis.substring(0, 7);

    // 数量の決め方（実データを見て決めた）
    //   両方取れた → 一致/不一致を記録（不一致は目視確認したい）
    //   本文の「NNN 本」が取れない → 容器Noレンジの本数を数量として採用
    //   容器Noが無い → バルク貯槽など容器以外。数量はそのまま採用
    //   どちらも無い → テキストが読めていない。要確認として残す
    var picked = shipact_pickQuantity_(f.qty, f.rangeQty);
    var qty = picked.qty;
    var rangeQty = f.rangeQty;
    var check = picked.check;

    return [
      file.getId(), fileName, f.procDate || procDate, orderNo, branch, version,
      f.shipDate || '', ym, f.itemName || '', f.size || '', qty == null ? '' : qty,
      rangeQty == null ? '' : rangeQty, check,
      f.gnoStart == null ? '' : f.gnoStart, f.gnoEnd == null ? '' : f.gnoEnd,
      f.prefix || '', f.cnoStart == null ? '' : f.cnoStart, f.cnoEnd == null ? '' : f.cnoEnd,
      f.destCode || '', f.destName || '', f.stampMonth || '',
      Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss'),
      f.addr || '', f.pref || '', f.city || ''
    ];
  } catch (err) {
    Logger.log('指図書の取込に失敗(' + fileName + '): ' + String(err));
    return null;
  }
}

/**
 * 本数をどちらの出どころから採るかを決める（純関数）。
 * @param {number|null} qty      本文の「NNN 本」から取れた本数
 * @param {number|null} rangeQty 容器Noレンジから数えた本数
 * @return {{qty: (number|null), check: string}}
 * ★ 集計とグラフに直接効くところなので、判定だけを取り出してテストできる形にしてある。
 */
function shipact_pickQuantity_(qty, rangeQty) {
  var MAX = SHIP_ACT_CONFIG.MAX_PLAUSIBLE_QTY;

  // 2つが一致しているなら、上限を超えていても信じる
  if (qty != null && rangeQty != null && qty === rangeQty) {
    return { qty: qty, check: '一致' };
  }

  var qtyOk = (qty != null && qty > 0 && qty <= MAX);
  var rangeOk = (rangeQty != null && rangeQty > 0 && rangeQty <= MAX);

  // どちらもありうる値だが食い違う → 本文を採り、目視確認に回す
  if (qtyOk && rangeOk) return { qty: qty, check: '不一致' };
  // レンジが壊れているか、そもそも無い
  if (qtyOk) return { qty: qty, check: rangeQty == null ? 'レンジ無し' : 'レンジ異常' };
  // 本文の数量が壊れているか、そもそも無い
  if (rangeOk) return { qty: rangeQty, check: qty == null ? 'レンジ採用' : '数量異常' };
  // どちらも使えない。0本と混同しないよう空欄で残す。
  if (qty == null && rangeQty == null) return { qty: null, check: '要確認' };
  return { qty: null, check: '両方異常' };
}

// ===== 内部：PDFをGoogleドキュメントに変換して本文テキストを取り出す =====
// 指図書はテキスト埋め込み型なのでOCRは不要（OCRは重く、誤認識も混ざる）。
// 変換用の一時ファイルは必ず削除する。
function shipact_pdfToText_(file) {
  var tempId = null;
  try {
    var blob = file.getBlob();
    var created = Drive.Files.create(
      { name: file.getName() + '_tmp_text', mimeType: 'application/vnd.google-apps.document' },
      blob
    );
    tempId = created.id;
    return DocumentApp.openById(tempId).getBody().getText();
  } finally {
    if (tempId) {
      try { Drive.Files.remove(tempId); } catch (err) { /* 削除失敗は無視 */ }
    }
  }
}

// ===== 内部：指図書の本文テキストから各項目を抽出する =====
// ★ レイアウトが崩れるため「容器No:」の直後を素直に読む方式は使えない
//   （開始と終了の間に無関係な行が挟まる）。容器番号トークン（接頭辞+数字）を
//   すべて拾って最小・最大を採る方式にしてある。これは本数の検算にもなる。
// ★ グループNOは「615」のように単一のことも「521 ~ 522」のようにレンジのことも
//   あるので両対応。
// ★ 品名の表記は「47L(20kg)」「118L (50kg)」のようにスペースが揺れる。
function shipact_parseText_(text) {
  var out = {
    procDate: null, orderNo: null, shipDate: null, itemName: null, size: null,
    qty: null, rangeQty: null, gnoStart: null, gnoEnd: null,
    prefix: null, cnoStart: null, cnoEnd: null,
    destCode: null, destName: null, stampMonth: null,
    addr: null, pref: null, city: null
  };
  var m;

  m = /処理日\s*(\d{2})\/(\d{2})\/(\d{2})/.exec(text);
  if (m) out.procDate = '20' + m[1] + '-' + m[2] + '-' + m[3];

  m = /依頼\s*No\.?\s*(\d{4})\s*-\s*(\d+)/.exec(text);
  if (m) out.orderNo = m[1].substring(2) + '-' + m[2];

  m = /出荷先:\s*(\d+)\s*(.+)/.exec(text);
  if (m) { out.destCode = m[1]; out.destName = m[2].replace(/\s+$/, ''); }

  m = /名:\s*(.+)/.exec(text);
  if (m) out.itemName = m[1].replace(/\s+$/, '');

  m = /(\d+)\s*L\s*\(\s*(\d+)\s*kg\s*\)/.exec(text);
  if (m) out.size = m[2] + 'kg';

  m = /グループ\s*NO\s*[:：]\s*(\d+)(?:\s*\\?\s*[~〜～]\s*(\d+))?/.exec(text);
  if (m) {
    out.gnoStart = Number(m[1]);
    out.gnoEnd = m[2] ? Number(m[2]) : Number(m[1]);
  }

  out.shipDate = shipact_shipDateOf_(text, out.procDate);

  m = /刻印月[\s\S]{0,20}?(\d{4})\/(\d{2})/.exec(text);
  if (m) out.stampMonth = m[1] + '-' + m[2];

  // 数量：「NNN 本」が表紙・別紙・各ページに繰り返し出るので最頻値を採る
  var qtyCounts = {}, qm, qre = /(\d+)\s*本/g;
  while ((qm = qre.exec(text)) !== null) {
    var v = Number(qm[1]);
    qtyCounts[v] = (qtyCounts[v] || 0) + 1;
  }
  var bestQty = null, bestCount = -1;
  Object.keys(qtyCounts).forEach(function (k) {
    if (qtyCounts[k] > bestCount) { bestCount = qtyCounts[k]; bestQty = Number(k); }
  });
  out.qty = bestQty;

  // 容器番号：接頭辞+5桁の数字を拾い、最も多い接頭辞の最小・最大を採る
  // ★ 桁数を5桁に固定し、直後に数字が続くものは捨てるのが要点。
  //   PDFのテキスト化では「HEP39020|」の縦棒が「1」と誤読されて
  //   「THEP390201」のような壊れたトークンになることがあり、これを
  //   容器番号として拾うと最大値が壊れて本数が異常値になる（実データで発生）。
  // ★ 接頭辞は直前の記号が文字と誤読されて「THEP」のように増えることがあるため、
  //   末尾3文字だけを採る（実データの接頭辞は HXP/HEP/HXU/HRH/HCZ/HHZ と3文字）。
  var prefCounts = {}, nums = {}, cm, cre = /([A-Z]{2,5})(\d{5})(?!\d)/g;
  while ((cm = cre.exec(text)) !== null) {
    var p = cm[1].length > 3 ? cm[1].substring(cm[1].length - 3) : cm[1];
    prefCounts[p] = (prefCounts[p] || 0) + 1;
    if (!nums[p]) nums[p] = [];
    nums[p].push(Number(cm[2]));
  }
  var bestPref = null, bestPrefCount = -1;
  Object.keys(prefCounts).forEach(function (p) {
    if (prefCounts[p] > bestPrefCount) { bestPrefCount = prefCounts[p]; bestPref = p; }
  });
  if (bestPref) {
    var list = nums[bestPref].slice().sort(function (a, b) { return a - b; });
    // ★ 先頭の桁が化けた番号を外す（下の関数の説明を見ること）
    var fixed = shipact_dropDigitShadows_(list, out.qty);
    list = fixed.list;
    if (fixed.dropped.length) out.桁補正 = fixed.dropped;
    out.prefix = bestPref;
    out.cnoStart = list[0];
    out.cnoEnd = list[list.length - 1];
    out.rangeQty = list[list.length - 1] - list[0] + 1;
  }

  // ★ 12/22 数量と範囲が合わないときだけ、指図書の中の3か所を照らし合わせて決め直す
  if (out.qty == null || out.rangeQty == null || out.qty !== out.rangeQty) {
    var rc = shipact_reconcile_(text);
    if (rc) {
      out.qty = rc.qty; out.prefix = rc.prefix;
      out.cnoStart = rc.start; out.cnoEnd = rc.end; out.rangeQty = rc.qty;
      out.照合 = true;
    }
  }

  var ad = shipact_parseAddress_(text);
  if (ad) { out.addr = ad.addr; out.pref = ad.pref; out.city = ad.city; }

  return out;
}

/* 出荷希望日（純関数）。★ 12/23 落合さん（配車表 12/25 金田「指図書の出荷日は 12/22」）：26-11232 の出し直しは表紙の
   「出荷希望日: 2026/12/25」の並びが崩れて読めず、ファイル名の日（＝発行日 12/22）を出荷日にしていた。
   同じ日は対比表・別紙にもあるので、見出しのすぐ後ろで読めなければ、紙の中の日付（年4桁/月/日。発行日・別紙は年2桁で書いてある）を数えて決める。
   処理日の1か月前〜200日後に入らない日（年の読み違い・マークの作成日）は使わない。同じ数の日が2つあれば決めない（null） */
function shipact_shipDateOf_(text, procDate) {
  var t = String(text || ''), m;
  var day = function (s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000; };
  var ok = function (s) {
    if (+s.slice(5, 7) < 1 || +s.slice(5, 7) > 12 || +s.slice(8, 10) < 1 || +s.slice(8, 10) > 31) return false;
    if (!procDate) return true;
    var d = day(s) - day(procDate);
    return d >= -31 && d <= 200;
  };
  m = /出荷希望日\s*[:：]?\s*(\d{4})\/(\d{2})\/(\d{2})/.exec(t);
  var head = m ? m[1] + '-' + m[2] + '-' + m[3] : null;
  if (head && ok(head)) return head;
  var votes = {}, add = function (s) { if (ok(s)) votes[s] = (votes[s] || 0) + 1; };
  var re = /(^|[^\d\/])(20\d{2})\/(\d{2})\/(\d{2})(?![\d\/])/g;
  while ((m = re.exec(t)) !== null) add(m[2] + '-' + m[3] + '-' + m[4]);
  re = /出荷希望日[^\d]{0,40}(\d{2})\/(\d{2})\/(\d{2})(?![\d\/])/g;
  while ((m = re.exec(t)) !== null) add('20' + m[1] + '-' + m[2] + '-' + m[3]);
  var best = null, tie = false;
  Object.keys(votes).forEach(function (k) {
    if (!best || votes[k] > votes[best]) { best = k; tie = false; } else if (votes[k] === votes[best]) tie = true;
  });
  if (best && !tie && (procDate || votes[best] >= 2)) return best;
  return head;   // 決められなければ今までどおり（年だけ違うときは、使うところでファイル名の年に直す）
}

/**
 * 数量と容器番号の範囲を、指図書の中の別々の場所を照らし合わせて決める（純関数）。
 *
 * ★ 12/22 落合さん「処理をもっと精度あげて」。12月の「不一致」30件のうち11枚をPDFと見比べたら、
 *   文字の読み違いより「拾う場所の間違い」が多かった。
 *     26-11108   「ゴムリング1本用」（支給品の注意書き）を数量 1本 と数えていた（本当は 80）
 *     26-50648(8) 最後のページ「出荷依頼書 別紙」の備考にある、ほかの版の分も含む13本の番号まで拾い、
 *                 83856 の1本だけなのに 83821〜83856 にしていた
 *     26-11134(2) 数量「11」が「1 1」と読まれて 1本 になっていた
 *     26-20508   HER09268 の 0 が O と読まれて番号を1つしか拾えていなかった
 * ★ 指図書には同じことが3か所に書いてある
 *     (ア) 数量の欄・「NN 本」  (イ) 容器No「A 〜 B」（表紙と対比表）  (ウ) 対比表の1本ずつの番号
 *   (ア)の数と(イ)の幅が同じで、(ウ)の番号がその範囲をおおむね埋めている組だけを採る。
 *   決め手が足りない・同じ強さの組が2つあるときは null（今までの読みのまま、不一致として残す）。
 * @return {{qty, prefix, start, end}|null}
 */
function shipact_reconcile_(text) {
  var body = String(text || '');
  var cut = body.search(/出荷依[^\n]{1,4}\s*別/);
  if (cut > 100) body = body.substring(0, cut);

  // 容器番号（O は 0 とみなす。6桁以上続くものは縦棒の読み違いなので捨てる）
  var toks = [], m, re = /([A-Z]{2,4}?) ?([0-9O]{5})(?![0-9O])/g;
  while ((m = re.exec(body)) !== null) {
    toks.push({ p: m[1].slice(-3), n: Number(m[2].replace(/O/g, '0')), at: m.index, end: re.lastIndex });
  }
  var pc = {}, prefix = null;
  toks.forEach(function (t) { pc[t.p] = (pc[t.p] || 0) + 1; if (!prefix || pc[t.p] > pc[prefix]) prefix = t.p; });
  toks = toks.filter(function (t) { return t.p === prefix; });
  if (!toks.length) return null;
  var seen = {};
  toks.forEach(function (t) { seen[t.n] = (seen[t.n] || 0) + 1; });

  // (ア) 数量の候補 → 出た回数
  var qv = {};
  var vote = function (v) { if (v > 0 && v <= SHIP_ACT_CONFIG.MAX_PLAUSIBLE_QTY) qv[v] = (qv[v] || 0) + 1; };
  re = /[数數]\s*[量籃][ \t]*[:：]?\s*(?:\(\s*Tel[^)]*\)\s*)?(\d{1,4}(?: \d{1,2})?)(?![\d\-\/.,])/gi;
  while ((m = re.exec(body)) !== null) vote(Number(m[1].replace(/ /g, '')));
  re = /(^|[^\d\-(（])(\d{1,4})[ \t]*本(?![用の分])/g;
  while ((m = re.exec(body)) !== null) vote(Number(m[2]));

  // (イ) 範囲の候補 → 出た回数
  var rv = {};
  for (var i = 0; i + 1 < toks.length; i++) {
    var a = toks[i], b = toks[i + 1], gap = body.substring(a.end, b.at);
    if (b.n < a.n || gap.length > 80) continue;
    if (!/[~〜～]/.test(gap) && !/容器\s*(?:N?\s*[oO0]|№|N[oO0]?)\s*[:：]?\s*$/.test(body.substring(Math.max(0, a.at - 12), a.at))) continue;
    var rk = a.n + '-' + b.n;
    rv[rk] = (rv[rk] || 0) + 1;
  }

  // 「〜」が読み落とされる紙がある（26-11269）ので、対比表に続けて並ぶ番号のかたまり（抜け3つまで）も候補にする
  var ns = Object.keys(seen).map(Number).sort(function (x, y) { return x - y; });
  for (var h = 0, j = 0; h < ns.length; h = j + 1) {
    for (j = h; j + 1 < ns.length && ns[j + 1] - ns[j] <= 4; j++) { /* かたまりの終わりまで */ }
    if (j - h >= 2) { var ck = ns[h] + '-' + ns[j]; rv[ck] = (rv[ck] || 0) + 1; }
  }

  var best = null, tie = false;
  Object.keys(rv).forEach(function (k) {
    var p = k.split('-'), s = Number(p[0]), e = Number(p[1]), w = e - s + 1, n = 0;
    if (w > SHIP_ACT_CONFIG.MAX_PLAUSIBLE_QTY) return;
    for (var x = s; x <= e; x++) if (seen[x]) n++;
    var cover = n / w, votes = qv[w] || 0;
    // 1〜2本は番号の埋まり方では確かめられない（端が2つあれば必ず埋まる）ので、範囲が2か所で同じこと
    var ok = w <= 2 ? (votes >= 1 && rv[k] >= 2)
      : (votes >= 1 && cover >= 0.7) || (votes >= 2 && rv[k] >= 2) || (rv[k] >= 2 && cover >= 0.95);
    if (!ok) return;
    var score = votes + rv[k] + 2 * cover;
    if (!best || score > best.score) { best = { qty: w, prefix: prefix, start: s, end: e, score: score }; tie = false; }
    else if (score === best.score) tie = true;
  });
  if (!best || tie) return null;
  return { qty: best.qty, prefix: best.prefix, start: best.start, end: best.end };
}

/**
 * 先頭の桁が化けた容器番号を外す（純関数）。
 *
 * ★ 何が起きているか
 *   同じ容器番号がPDFの2か所（本文と別紙）に出ていて、片方の先頭の数字だけが
 *   化けて読まれることがある。実データではすべて「5」が「6」になっていた。
 *     26-30459  HEP 55901〜65980（数量80）… 本当の終わりは 55980
 *     26-30458  HEP 53331〜63400（数量70）… 本当の終わりは 53400
 *     26-10579  HRH 52347〜62347（数量5） … 本当は 52347 の1点
 *   最小・最大で範囲を採っているので、1万ぶん広い範囲になってしまう。
 *
 * ★ 見分け方
 *   下4桁が同じで、ちょうど 10000 の倍数だけ離れている番号の組。
 *   ただし本物の容器番号が偶然そうなることもあり得るので、機械的には外さない。
 *
 * ★ 外してよいかの確かめ方
 *   外した結果、範囲から数えた本数が指図書に書かれた数量と一致したときだけ採る。
 *   一致しなければ何もしない（勝手に直さない）。
 *   ＝「直したら辻褄が合った」ときだけ直す、という形にしてある。
 */
function shipact_dropDigitShadows_(list, qty) {
  var out = { list: list, dropped: [] };
  var n = Number(qty);
  if (!list || list.length < 2 || !n || n <= 0) return out;
  var span = function (a) { return a.length ? a[a.length - 1] - a[0] + 1 : 0; };
  if (span(list) === n) return out;   // もともと合っている

  /* 下4桁が同じで10000の倍数だけ離れている番号を集める。
     ★ 組のどちらが化けているかは決められない（55980と65980なら、
       どちらが本物かは番号だけでは分からない）ので、両方を候補にして、
       外したときに数量と合うほうを採る。 */
  /* ★ まず同じ番号を1つにまとめる。
       容器番号は本文と別紙の2か所に出るので、同じ値が必ず2つ入っている。
       まとめずに「下4桁が同じものが2つ以上」で候補にすると、
       すべての番号が候補になってしまい、数量に合うまで端を削るだけの
       処理になる（実際そうなっていた）。それは桁の化けの話ではない。 */
  var uniq = [];
  var seenV = {};
  list.forEach(function (v) { if (!seenV[v]) { seenV[v] = true; uniq.push(v); } });
  var byTail = {};
  uniq.forEach(function (v) {
    var t = v % 10000;
    if (!byTail[t]) byTail[t] = [];
    byTail[t].push(v);
  });
  var cand = {};
  Object.keys(byTail).forEach(function (t) {
    var g = byTail[t];
    if (g.length < 2) return;
    /* ★ 下4桁が同じで、かつ10000の倍数だけ離れている組だけを候補にする。
         同じ値どうしは組にしない（上でまとめてあるので起きないが、念のため）。 */
    for (var i = 0; i < g.length; i++) {
      for (var j = 0; j < g.length; j++) {
        if (g[i] === g[j]) continue;
        var d = Math.abs(g[i] - g[j]);
        if (d > 0 && d % 10000 === 0) { cand[g[i]] = true; break; }
      }
    }
  });
  /* 大きいほうから試す。
     ★ 実データで見つかった化けはすべて先頭の「5」が「6」になるもので、
       化けた値は必ず本物より大きかった。どちらを外しても辻褄が合う
       （52323 と 62323 で数量1、など）ときは、大きいほうを化けと見る。 */
  var cands = Object.keys(cand).map(Number).sort(function (a, b) { return b - a; });
  if (cands.length === 0) return out;

  /* ★ 重複を落とした並びで返す。最小・最大しか使わないので結果は変わらないが、
       何が残ったかをログで見るときに読みやすい。 */
  var without = function (drop) {
    return uniq.filter(function (v) { return drop.indexOf(v) < 0; });
  };
  /* 外す数が少ないほうから試す。1つ外して合うならそれが答え。
     ★ 全部外すのを先に試すと、本物まで落として辻褄だけ合う並びを
       作ってしまうことがある。 */
  for (var i = 0; i < cands.length; i++) {
    var one = without([cands[i]]);
    if (one.length && span(one) === n) return { list: one, dropped: [cands[i]] };
  }
  for (var j = 0; j < cands.length; j++) {
    for (var k = j + 1; k < cands.length; k++) {
      /* ★ 同じ組の2つを両方外さない。組は「同じ番号の片方が化けた」もので、
           片方は本物。両方外すと本物の容器番号を消すことになる。
           （26-60594 で 52335 と 62335 を両方外していた） */
      if (cands[j] % 10000 === cands[k] % 10000) continue;
      var two = without([cands[j], cands[k]]);
      if (two.length && span(two) === n) {
        return { list: two, dropped: [cands[j], cands[k]] };
      }
    }
  }
  return out;   // 辻褄が合わないなら何もしない
}

/**
 * 指図書の本文から出荷先の住所（都道府県＋市区町村）を取り出す（純関数）。
 *
 * ★ なぜ要るのか
 *   配車表の行き先の欄は「熊本県山鹿市」のような住所で、依頼ナンバーが
 *   書いていない便が多い。指図書側も住所を持っているので、
 *   「出荷希望日が同じ」＋「市区町村が一致」で突き合わせられる。
 *
 * ★ 一番最初に出てくる住所を採らない
 *   PDFのテキスト化は行の順番が崩れるうえ、倉吉（自社）の住所が先に
 *   出ることもある。出荷先の住所は表紙と別紙の2か所に出るので、
 *   同じ「都道府県＋市区町村」が何回出たかを数えて最頻のものを採る。
 *
 * ★ 町・村は必ず郡の下にある
 *   「東京都羽村市」を欲張らずに読むと「羽村」で切れてしまう。
 *   郡が付いているときだけ町村で終わらせ、付いていなければ市か区で
 *   終わらせる、という順で見る。
 *
 * @param {string} text 指図書の本文テキスト
 * @return {{addr: string, pref: string, city: string}|null}
 */
var SHIPACT_PREFS = ('北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|' +
  '埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|' +
  '愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|' +
  '山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県');

function shipact_parseAddress_(text) {
  var t = String(text || '');
  if (!t) return null;

  // 市区町村に使えない文字（数字・記号・空白）。ここで切れば番地を巻き込まない。
  var NG = '\\s0-9０-９,，、.。()（）:：;；/／\\-ー–—~〜～&\\[\\]「」『』*＊#＃|｜\\\\';
  var C = '[^' + NG + ']';
  var re = new RegExp('(' + SHIPACT_PREFS + ')(' +
      C + '{1,6}郡' + C + '{1,6}?[町村]' + '|' +   // 郡があるときだけ町村で終わる
      C + '{1,8}?市' + '|' +
      C + '{1,8}?区' + ')', 'g');

  var counts = {}, first = {}, m;
  while ((m = re.exec(t)) !== null) {
    var key = m[1] + '\u0000' + m[2];
    counts[key] = (counts[key] || 0) + 1;
    if (!(key in first)) first[key] = m.index;
  }
  var bestKey = null, bestN = -1;
  Object.keys(counts).forEach(function (k) {
    // 回数が同じなら先に出てきたほうを採る
    if (counts[k] > bestN || (counts[k] === bestN && first[k] < first[bestKey])) {
      bestN = counts[k]; bestKey = k;
    }
  });
  if (!bestKey) return null;
  var parts = bestKey.split('\u0000');
  return { addr: parts[0] + parts[1], pref: parts[0], city: parts[1] };
}

// ===== 公開関数：蓄積を空にして最初から取り直す =====
// ★ パーサを直したときに使う。スプレッドシート自体は作り直さず、
//   データ行と「完了した月」の記録だけ消すので、次回の取込が1月から走り直す。
//   （壊れた値で取り込んでしまった行を捨てるための機能）
function resetShippingActuals() {
  var sheet = shipact_getSheet_();
  var last = sheet.getLastRow();
  var cleared = 0;
  if (last > 1) {
    cleared = last - 1;
    sheet.getRange(2, 1, cleared, SHIP_ACT_CONFIG.HEADERS.length).clearContent();
  }
  PropertiesService.getScriptProperties().deleteProperty(SHIP_ACT_CONFIG.PROP_DONE_MONTHS);
  nc_forget_('shipActuals');
  Logger.log('出荷実績の蓄積をリセットしました（' + cleared + '行を削除）。' +
             '次回の取込で最初から読み直します。');
  return { ok: true, clearedRows: cleared };
}

// ===== 動作確認：実行するとログに結果が出る =====
function testHarvestShippingActuals() {
  Logger.log(JSON.stringify(harvestShippingActuals(), null, 2));
}

function testShippingActualsSummary() {
  Logger.log(JSON.stringify(getShippingActualsSummary(true), null, 2));
}

// ===== 公開関数：既に貯めた行の本数を、今の判定でやり直す =====
// ★ 取込をやり直すと数時間かかるので、シートに残っている「本文の数量」と
//   「レンジ本数」から、判定だけをやり直す。PDFは読み直さない。
//   直すのは本数が変わる行だけ。何をどう変えたかはログに出す。
function repairImplausibleQuantities() {
  var sheet = shipact_getSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return { ok: true, fixed: 0, rows: [] };

  var H = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var values = sheet.getRange(2, 1, last - 1, SHIP_ACT_CONFIG.HEADERS.length).getValues();

  var fixed = [], changed = false;
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var cur = r[H['数量']] === '' || r[H['数量']] == null ? null : Number(r[H['数量']]);
    var rangeQty = r[H['レンジ本数']] === '' || r[H['レンジ本数']] == null ? null : Number(r[H['レンジ本数']]);
    if (cur != null && isNaN(cur)) cur = null;
    if (rangeQty != null && isNaN(rangeQty)) rangeQty = null;

    // シートに残っているのは採用後の数量。これとレンジ本数から判定をやり直す。
    var picked = shipact_pickQuantity_(cur, rangeQty);
    var newQty = picked.qty === null ? '' : picked.qty;
    var oldQty = r[H['数量']] === '' || r[H['数量']] == null ? '' : Number(r[H['数量']]);
    var qtyChanged = (String(newQty) !== String(oldQty));
    var checkChanged = (r[H['検算']] !== picked.check);

    // ★ 直した記録は上書きしない。
    //   数量をレンジの値に直すと2つが同じ値になるので、次に判定し直すと
    //   「一致」になってしまう。それで上書きすると、直した痕跡が消えるうえ
    //   毎回書き換えが起きる。これらの印が付いている行はもう触らない。
    var CORRECTED = { '数量異常': true, '両方異常': true };
    if (!qtyChanged && CORRECTED[String(r[H['検算']])]) continue;
    if (!qtyChanged && !checkChanged) continue;

    fixed.push({
      行: i + 2, 年月: nc_dateText_(r[H['年月']], 'yyyy-MM'), サイズ: r[H['サイズ']],
      依頼No: r[H['依頼No']],
      もとの数量: oldQty, 新しい数量: newQty, レンジ本数: rangeQty,
      もとの検算: r[H['検算']], 新しい検算: picked.check
    });
    if (qtyChanged) r[H['数量']] = newQty;
    r[H['検算']] = picked.check;
    changed = true;
  }

  if (changed) {
    sheet.getRange(2, 1, values.length, SHIP_ACT_CONFIG.HEADERS.length).setValues(values);
    nc_forget_('shipActuals');
    nc_forget_('monthlyCombined');
    shipact_forgetMemo_();
  }
  if (fixed.length > 0) {
    Logger.log('本数の判定をやり直しました。変わった行: ' + fixed.length + '件');
  }
  fixed.filter(function (f) { return String(f.もとの数量) !== String(f.新しい数量); })
    .forEach(function (f) {
      Logger.log('  ' + f.年月 + ' ' + f.サイズ + ' ' + f.依頼No + '  ' +
                 f.もとの数量 + '本 → ' + (f.新しい数量 === '' ? '空欄' : f.新しい数量 + '本') +
                 '  (レンジ' + (f.レンジ本数 == null ? '-' : f.レンジ本数) + ')  ' + f.新しい検算);
    });
  return { ok: true, fixed: fixed.length, rows: fixed };
}

// ===== 公開関数：内訳を調べる（数字が合わないときの確認用） =====
// ★ 引数なしで実行できるようにしてある（iPhoneのGASエディタでは関数を選んで
//   「実行」を押すだけなので、引数を渡すのが難しいため）。
//   引数なし … シート全体。月ごとの合計と、本数の多い順トップ15を出す。
//   引数あり … その月だけを詳しく見る。例 diagnoseShippingMonth('2026-07')
function diagnoseShippingMonth(ym) {
  var sheet = shipact_getSheet_();
  var last = sheet.getLastRow();
  var H = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var values = last < 2 ? [] : sheet.getRange(2, 1, last - 1, SHIP_ACT_CONFIG.HEADERS.length).getValues();

  // 集計と同じ重複排除（依頼No＋枝番でバージョン最大のみ）
  var best = {};
  values.forEach(function (r) {
    var m = nc_dateText_(r[H['年月']], 'yyyy-MM');
    if (!m) return;
    if (ym && m !== ym) return;
    var key = String(r[H['依頼No']]) + '_' + String(r[H['枝番']]);
    var ver = Number(r[H['バージョン']]) || 0;
    if (!best[key] || ver > best[key].__ver) best[key] = { row: r, __ver: ver, ym: m };
  });

  var byMonth = {}, byCheck = {}, list = [], needFix = 0;
  Object.keys(best).forEach(function (k) {
    var r = best[k].row, m = best[k].ym;
    var size = r[H['サイズ']] ? String(r[H['サイズ']]) : '';
    var qty = Number(r[H['数量']]) || 0;
    var chk = String(r[H['検算']] || '');
    var rangeQty = Number(r[H['レンジ本数']]);
    byCheck[chk] = (byCheck[chk] || 0) + 1;
    // 今の判定でやり直したら本数が変わる行 ＝ 直すべき行
    var curQty = r[H['数量']] === '' || r[H['数量']] == null ? null : Number(r[H['数量']]);
    var rq = isNaN(rangeQty) ? null : rangeQty;
    var re = shipact_pickQuantity_(curQty, rq);
    if (String(re.qty === null ? '' : re.qty) !== String(curQty === null ? '' : curQty)) needFix++;

    if (!byMonth[m]) byMonth[m] = { 件数: 0, 合計: 0, サイズ別: {} };
    byMonth[m].件数++;
    if (size) {
      byMonth[m].合計 += qty;
      byMonth[m].サイズ別[size] = (byMonth[m].サイズ別[size] || 0) + qty;
    }
    list.push({ 年月: m, 依頼No: r[H['依頼No']], サイズ: size || '(なし)', 数量: qty,
                レンジ本数: r[H['レンジ本数']], 検算: chk, ファイル名: r[H['ファイル名']] });
  });
  list.sort(function (a, b) { return b.数量 - a.数量; });

  // iPhoneでも読めるよう、JSONではなく行で出す
  Logger.log('■ ' + (ym ? ym + ' の内訳' : '全期間の内訳') + '（重複排除ずみ）');
  Object.keys(byMonth).sort().forEach(function (m) {
    var b = byMonth[m];
    var sizes = Object.keys(b.サイズ別).sort().map(function (k) {
      return k + ' ' + b.サイズ別[k];
    }).join(' / ');
    Logger.log('  ' + m + '  合計' + b.合計 + '本 (' + b.件数 + '件)   ' + sizes);
  });
  Logger.log('');
  Logger.log('■ 検算の内訳');
  Object.keys(byCheck).sort().forEach(function (k) { Logger.log('  ' + (k || '(空)') + ': ' + byCheck[k] + '件'); });
  if (needFix > 0) {
    Logger.log('');
    Logger.log('★ 本数がおかしい行が ' + needFix + ' 件あります（本文の数量・容器レンジの');
    Logger.log('  どちらかが桁違い）。repairImplausibleQuantities を実行すると直ります。');
  }
  Logger.log('');
  Logger.log('■ 本数の多い順トップ15（桁違いの行があれば先頭に出ます）');
  list.slice(0, 15).forEach(function (x, i) {
    Logger.log('  ' + (i + 1) + '. ' + x.年月 + ' ' + x.サイズ + ' ' + x.数量 + '本' +
               '  レンジ' + (x.レンジ本数 === '' ? '-' : x.レンジ本数) + '  ' + x.検算 +
               '  ' + x.依頼No);
  });

  return { 対象: ym || '全期間', 月別: byMonth, 検算の内訳: byCheck,
           要修復件数: needFix, 本数の多い順トップ15: list.slice(0, 15) };
}

// ===== 公開関数：出荷本数を直して、結果をその場で表示する =====
// ★ 関数名を日本語にしてある。GASエディタの関数選択欄には英語名が数十個
//   並ぶので、iPhoneの画面では目当てのものを見つけにくい。
//   「実行」を押すだけで、直す → 直った結果を出す、まで一度に終わる。
function 出荷本数を直す() {
  Logger.log('■ 直す前');
  var before = shipact_monthTotals_();
  shipact_logMonthTotals_(before);

  var r = repairImplausibleQuantities();

  Logger.log('');
  Logger.log('■ 直した行: ' + r.fixed + '件');
  if (r.fixed === 0) {
    Logger.log('  直すところはありませんでした。');
  }

  Logger.log('');
  Logger.log('■ 直した後');
  var after = shipact_monthTotals_();
  shipact_logMonthTotals_(after);

  // 変わった月だけを並べて出す
  var moved = [];
  Object.keys(after).forEach(function (m) {
    var b = before[m] ? before[m].合計 : 0;
    if (after[m].合計 !== b) moved.push('  ' + m + '  ' + b + '本 → ' + after[m].合計 + '本');
  });
  if (moved.length > 0) {
    Logger.log('');
    Logger.log('■ 変わった月');
    moved.forEach(function (l) { Logger.log(l); });
  }

  // トリガーが正しい関数を呼んでいるかも見ておく
  Logger.log('');
  Logger.log('■ 自動取込のトリガー');
  try {
    var ts = ScriptApp.getProjectTriggers().filter(function (t) {
      return t.getEventType() === ScriptApp.EventType.CLOCK;
    });
    if (ts.length === 0) {
      Logger.log('  ★ ありません。ensureShippingActualsTrigger を実行してください。');
    } else {
      ts.forEach(function (t) { Logger.log('  ' + t.getHandlerFunction() + ' を定期実行'); });
    }
  } catch (err) {
    Logger.log('  確認できませんでした: ' + String(err));
  }
  return { 直した行: r.fixed, 直す前: before, 直した後: after };
}

// ===== 内部：月ごとの合計とサイズ別（集計と同じ重複排除をする） =====
function shipact_monthTotals_() {
  var sheet = shipact_getSheet_();
  var last = sheet.getLastRow();
  var H = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var values = last < 2 ? [] : sheet.getRange(2, 1, last - 1, SHIP_ACT_CONFIG.HEADERS.length).getValues();

  var best = {};
  values.forEach(function (r) {
    var m = nc_dateText_(r[H['年月']], 'yyyy-MM');
    if (!m) return;
    var key = String(r[H['依頼No']]) + '_' + String(r[H['枝番']]);
    var ver = Number(r[H['バージョン']]) || 0;
    if (!best[key] || ver > best[key].__ver) best[key] = { row: r, __ver: ver, ym: m };
  });

  var byMonth = {};
  Object.keys(best).forEach(function (k) {
    var r = best[k].row, m = best[k].ym;
    if (!byMonth[m]) byMonth[m] = { 件数: 0, 合計: 0, サイズ別: {} };
    byMonth[m].件数++;
    var size = r[H['サイズ']] ? String(r[H['サイズ']]) : '';
    if (!size) return;
    var qty = Number(r[H['数量']]) || 0;
    byMonth[m].合計 += qty;
    byMonth[m].サイズ別[size] = (byMonth[m].サイズ別[size] || 0) + qty;
  });
  return byMonth;
}

function shipact_logMonthTotals_(byMonth) {
  Object.keys(byMonth).sort().forEach(function (m) {
    var b = byMonth[m];
    var sizes = Object.keys(b.サイズ別).sort().map(function (k) { return k + ' ' + b.サイズ別[k]; }).join(' / ');
    Logger.log('  ' + m + '  合計' + b.合計 + '本 (' + b.件数 + '件)   ' + sizes);
  });
}

// ===== 公開関数：自動取込を直す（トリガーの貼り替え） =====
// ★ 日本語名にしてある理由は「出荷本数を直す」と同じ。
//   実行すると、今どの関数が定期実行されているかを直す前後で出す。
function 自動取込を直す() {
  Logger.log('■ 直す前のトリガー');
  shipact_logTriggers_();

  var r = ensureShippingActualsTrigger();

  Logger.log('');
  Logger.log('■ 直した後のトリガー');
  shipact_logTriggers_();
  Logger.log('');
  Logger.log(r.message);
  Logger.log('');
  Logger.log('これで1時間ごとに、在庫推移・受注推移・出荷実績の取込と');
  Logger.log('本数の自動修復がまとめて走ります。');
  return r;
}

function shipact_logTriggers_() {
  var ts = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getEventType() === ScriptApp.EventType.CLOCK;
  });
  if (ts.length === 0) { Logger.log('  （定期実行はありません）'); return; }
  ts.forEach(function (t) { Logger.log('  ' + t.getHandlerFunction() + ' を定期実行'); });
}

// ===== 内部：住所がまだ入っていない出荷先コードを、PDFを読んで埋める =====
/**
 * ★ 出荷先コードと住所は1対1なので、コード1つにつき1件だけPDFを読めば足りる。
 *   全行を読み直すと1000件超×3秒で何日もかかるが、コード単位なら数十件で済む。
 * ★ 読めなかったコードは印を付けて二度と読み直さない。毎晩同じPDFを読み続けて
 *   後ろのコードに永久に順番が回らなくなるのを防ぐ。
 * @param {number} budgetMs この呼び出しで使ってよい時間
 */
function shipact_fillDestAddresses_(budgetMs) {
  var started = Date.now();
  var out = { filled: 0, failed: 0, remaining: 0, done: false };
  var sheet = shipact_getSheet_();
  var last = sheet.getLastRow();
  if (last < 2) { out.done = true; return out; }

  var H = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var values = sheet.getRange(2, 1, last - 1, SHIP_ACT_CONFIG.HEADERS.length).getValues();

  // すでに住所が分かっているコードと、読んでも取れなかったコード
  var known = {};
  var giveUp = shipact_readGiveUpCodes_();
  var todo = {};   // コード → 最初に見つかった行（1始まり・シート上の行番号）
  for (var i = 0; i < values.length; i++) {
    var code = values[i][H['出荷先コード']];
    if (!code) continue;
    code = String(code);
    if (String(values[i][H['市区町村']] || '').trim() !== '') { known[code] = true; continue; }
    if (!(code in todo)) todo[code] = i + 2;
  }

  var codes = Object.keys(todo).filter(function (c) { return !known[c] && !giveUp[c]; });
  out.remaining = codes.length;

  for (var j = 0; j < codes.length; j++) {
    if (Date.now() - started > budgetMs) return out;
    var rowNo = todo[codes[j]];
    var fileId = String(values[rowNo - 2][H['fileId']] || '');
    if (!fileId) { out.failed++; giveUp[codes[j]] = true; continue; }
    var ad = null;
    try {
      var text = shipact_pdfToText_(DriveApp.getFileById(fileId));
      ad = text ? shipact_parseAddress_(text) : null;
    } catch (err) {
      Logger.log('出荷先住所の読み取りに失敗(' + fileId + '): ' + String(err));
    }
    if (ad) {
      sheet.getRange(rowNo, H['住所'] + 1, 1, 3).setValues([[ad.addr, ad.pref, ad.city]]);
      SHIPACT_VALUES_MEMO_ = null; SHIPACT_LIVE_MEMO_ = null;
      out.filled++;
    } else {
      out.failed++;
      giveUp[codes[j]] = true;
    }
    out.remaining--;
  }
  shipact_writeGiveUpCodes_(giveUp);
  out.done = out.remaining === 0;
  return out;
}

var SHIPACT_PROP_GIVEUP = 'shipActuals.addrGiveUp';

function shipact_readGiveUpCodes_() {
  var raw = PropertiesService.getScriptProperties().getProperty(SHIPACT_PROP_GIVEUP);
  if (!raw) return {};
  try { return JSON.parse(raw) || {}; } catch (err) { return {}; }
}

function shipact_writeGiveUpCodes_(map) {
  try {
    PropertiesService.getScriptProperties().setProperty(SHIPACT_PROP_GIVEUP, JSON.stringify(map));
  } catch (err) { /* 記録できなくても動作に支障はない */ }
}

// ===== 公開関数：出荷先の住所を今すぐ貯める（手動用） =====
// 夜間の取込でも少しずつ進むが、配車の紐づけを早く効かせたいときに使う。
function 出荷先の住所を集める() {
  var r = shipact_fillDestAddresses_(4 * 60 * 1000);
  Logger.log('出荷先の住所: 追加' + r.filled + '件 / 読めず' + r.failed + '件 / 残り' +
             r.remaining + '件' + (r.done ? '（全部そろいました）' : '（続きは次回）'));
  return r;
}

// ===== 内部：日付を 'yyyy-MM-dd' に揃える =====
// シートは '2026-09-14' の文字列で返すことも Date で返すこともある。
function shipact_dateKey_(v) {
  var t = nc_dateText_(v, 'yyyy-MM-dd');
  if (!t) return '';
  var m = String(t).match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (!m) return '';
  var p = function (n) { return Number(n) < 10 ? '0' + Number(n) : String(Number(n)); };
  return m[1] + '-' + p(m[2]) + '-' + p(m[3]);
}

/**
 * 蓄積シートから「依頼No→指図書」「出荷希望日→指図書」「出荷先コード→住所」の
 * 索引を作る。配車表と指図書を突き合わせるために使う。
 *
 * ★ 1回の実行の中では作り直さない（配車グリッドは週ごとに何度も呼ばれる）。
 * ★ 同じ依頼No・枝番でバージョン違いがあるときは、番号の大きいものが正。
 */
var SHIPACT_INDEX_MEMO_ = null;

/* ★ 12/17 落合さん（配車表 12/18 4t④ の 11113 が「指図書まだ」なのに指図書がある）：出荷希望日の年が読み違えられていた（26-11113 が 2016-12-18）。
   ファイル名「出荷作業指図書_26.12.18_…」の日（10月からは出荷希望日と同じ）と年がちがう・日が空なら、ファイル名の日にする（純関数。noda_work.js の work_fixDate_ と同じ） */
function shipact_fixDate_(date, fileName) {
  var m = /_(\d{2})\.(\d{1,2})\.(\d{1,2})_/.exec(String(fileName || ''));
  if (!m) return date;
  var f = '20' + m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return !date || String(date).slice(0, 4) !== f.slice(0, 4) ? f : date;
}

/* ★ 12/22 落合さん「処理をもっと軽く」：実績シート（約4,000行×26列）を、10分おきの先読み1回の中で
     索引・月次・配車表・進捗・注文の動き・コンテナ予定がそれぞれ丸ごと読んでいた（6回）。
     1回の実行の中では1度だけ読んで使い回す。シートに書いたら shipact_forgetMemo_ で捨てる。
     ★ 返した配列は共有なので、書き換えないこと（直して書き戻す関数は自分で読む）。 */
var SHIPACT_VALUES_MEMO_ = null;
var SHIPACT_LIVE_MEMO_ = null;
/* 依頼Noを読み違えて保存された写しを除く（純関数。1行目は見出し）。
   ★ 12/29 落合さん（受注の赤い枠に 26-70496 の2本・12/16）：中身は 26-70495-0-2 の「容器No・整理No対比表」だけの紙で、
     振り分けが依頼Noを1字読み違えて別の注文として保存していた。本物は 12/17 に出荷済み。
   品名も出荷先名も無く、同じ出荷希望日・同じ容器番号（頭・開始・終了）の、品名のある指図書がほかにあるときだけ除く
   （12/29 の実物 4,279行で10件。うち別の注文の番号になっていたもの7件・345本。残り3件は同じ注文の同じ紙） */
function shipact_dropMisread_(values) {
  var H = {}, named = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var t = function (r, h) { return String(r[H[h]] == null ? '' : r[H[h]]).trim(); };
  var key = function (r) { return t(r, '容器No開始') ? [t(r, '出荷希望日'), t(r, '容器接頭辞'), t(r, '容器No開始'), t(r, '容器No終了')].join('|') : ''; };
  values.forEach(function (r, i) { if (i && t(r, '品名')) named[key(r)] = true; });
  return values.filter(function (r, i) { return i === 0 || !!t(r, '品名') || !!t(r, '出荷先名') || !key(r) || !named[key(r)]; });
}

/* 取り消された指図書（【取消】）と、依頼Noの読み違いの写しを除いたもの。数えるときはこちら（行の位置はシートとずれる） */
function shipact_values_() {
  if (!SHIPACT_LIVE_MEMO_) {
    var c = SHIP_ACT_CONFIG.HEADERS.indexOf('ファイル名');
    SHIPACT_LIVE_MEMO_ = shipact_dropMisread_(shipact_allValues_().filter(function (r, i) { return i === 0 || !shipact_isCancelled_(r[c]); }));
  }
  return SHIPACT_LIVE_MEMO_;
}
/* シートそのまま（添字＋1 が行番号）。行に書き戻すときはこちら */
function shipact_allValues_() {
  if (!SHIPACT_VALUES_MEMO_) SHIPACT_VALUES_MEMO_ = shipact_getSheet_().getDataRange().getValues();
  return SHIPACT_VALUES_MEMO_;
}
function shipact_forgetMemo_() { SHIPACT_VALUES_MEMO_ = null; SHIPACT_LIVE_MEMO_ = null; SHIPACT_INDEX_MEMO_ = null; }

function shipact_index_() {
  if (SHIPACT_INDEX_MEMO_) return SHIPACT_INDEX_MEMO_;
  /* ★ ranges は「依頼No_枝番」ごとに1件。byOrder は依頼Noで1件にまとめるので、
       枝番が複数ある指図書の容器Noレンジが落ちてしまう。
       生産ロットとの突き合わせは全レンジが要るので、別に持つ。 */
  var idx = { byOrder: {}, byDate: {}, addrByCode: {}, ranges: [], rows: 0, error: null };
  try {
    var all = shipact_values_();
    if (all.length >= 2) {
      var H = {};
      SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
      var values = all.slice(1);
      var best = {};   // 依頼No_枝番 → 最新バージョンの1件
      /* ★ 容器番号の範囲は、版でまとめずに全部の行から持つ。
           同じ依頼No・同じ枝番でも、別の容器を載せた指図書が何枚もあることがある。
           26-60619 は 54839〜54900（62本）と 54901〜54957（57本）の2枚があり、
           最新の版だけ残すと前の1枚（入込場 50k#16 の容器）が消えていた。
           26-60602 は同じ番号の行が13行ある。
           ★ 全く同じ範囲は1つにまとめる（同じ指図書の版違いで二重にしないため）。 */
      var rangeSeen = {};
      values.forEach(function (r) {
        var fileId = String(r[H['fileId']] || '');
        if (!fileId) return;
        var no = String(r[H['依頼No']] || '').trim();
        if (!no) return;
        var rp = String(r[H['容器接頭辞']] || '').toUpperCase();
        var ra = r[H['容器No開始']] === '' ? null : Number(r[H['容器No開始']]);
        var rb = r[H['容器No終了']] === '' ? null : Number(r[H['容器No終了']]);
        if (rp && ra != null && rb != null && !isNaN(ra) && !isNaN(rb)) {
          var rk = no + '|' + rp + '|' + ra + '|' + rb;
          /* ★ 12/16 取込日時も持つ。出し直しで別の番号に変わった古い版を見分けるため（ycno_latest_）。
               同じ範囲がもう一度取り込まれたら（出し直しで番号は同じ）、新しいほうの取込日時・出荷希望日・PDFにする */
          var rAt = nc_dateText_(r[H['取込日時']], 'yyyy-MM-dd HH:mm:ss');
          var rDate = shipact_fixDate_(shipact_dateKey_(r[H['出荷希望日']]), r[H['ファイル名']]);
          var prevR = rangeSeen[rk];
          if (prevR) {
            if (rAt && String(rAt) >= String(prevR.at || '')) {
              prevR.at = rAt; prevR.fileId = fileId; prevR.proc = shipact_procDay_(r[H['処理日']], rAt);
              if (rDate) prevR.date = rDate;
            }
          } else {
            rangeSeen[rk] = { no: no, prefix: rp, a: ra, b: rb, at: rAt, proc: shipact_procDay_(r[H['処理日']], rAt),
                              date: rDate,
                              size: String(r[H['サイズ']] || ''),
                              qty: Number(r[H['数量']]) || 0,
                              check: String(r[H['検算']] || ''),
                              // ★ 12/4 番号で出荷先を調べる（トレーサビリティ）ために出荷先も持つ
                              eda: String(r[H['枝番']] == null ? '' : r[H['枝番']]),
                              ver: Number(r[H['バージョン']]) || 0,
                              code: r[H['出荷先コード']] ? String(r[H['出荷先コード']]) : '',
                              name: String(r[H['出荷先名']] || '').trim(),
                              addr: String(r[H['住所']] || '').trim(),
                              item: String(r[H['品名']] || '').trim(),
                              fileId: fileId };
            idx.ranges.push(rangeSeen[rk]);
          }
        }
        var key = no + '_' + String(r[H['枝番']]);
        var ver = Number(r[H['バージョン']]) || 0;
        if (best[key] && best[key].ver >= ver) return;
        best[key] = {
          no: no, ver: ver, fileId: fileId,
          date: shipact_fixDate_(shipact_dateKey_(r[H['出荷希望日']]), r[H['ファイル名']]),
          code: r[H['出荷先コード']] ? String(r[H['出荷先コード']]) : '',
          size: String(r[H['サイズ']] || ''),
          qty: Number(r[H['数量']]) || 0,
          // 生産ロットとの突き合わせに使う容器Noのレンジ
          check: String(r[H['検算']] || ''),
          prefix: String(r[H['容器接頭辞']] || '').toUpperCase(),
          cnoStart: r[H['容器No開始']] === '' ? null : Number(r[H['容器No開始']]),
          cnoEnd: r[H['容器No終了']] === '' ? null : Number(r[H['容器No終了']])
        };
        var code = best[key].code;
        var city = String(r[H['市区町村']] || '').trim();
        if (code && city && !idx.addrByCode[code]) {
          idx.addrByCode[code] = { pref: String(r[H['都道府県']] || '').trim(), city: city };
        }
      });
      Object.keys(best).forEach(function (k) {
        var e = best[k];
        idx.rows++;
        // ★ 容器番号の範囲は上で全部の行から集めている（版でまとめると消えるため）
        // 依頼Noは年度付き（26-10660）で入っている。年度を外した形でも引けるようにする。
        shipact_putOrder_(idx.byOrder, e.no, e);
        var bare = e.no.replace(/^\d{2}-/, '');
        if (bare !== e.no) shipact_putOrder_(idx.byOrder, bare, e);
        if (e.date) {
          if (!idx.byDate[e.date]) idx.byDate[e.date] = [];
          idx.byDate[e.date].push(e);
        }
      });
    }
  } catch (err) {
    idx.error = String(err);
    Logger.log('出荷実績の索引づくりでエラー: ' + String(err));
  }
  SHIPACT_INDEX_MEMO_ = idx;
  return idx;
}

// 年度を外した番号は年をまたぐと重なる。新しい出荷希望日のほうを残す。
function shipact_putOrder_(map, key, e) {
  var prev = map[key];
  if (!prev || String(e.date) > String(prev.date)) map[key] = e;
}

function shipact_fileUrl_(fileId) {
  return 'https://drive.google.com/file/d/' + fileId + '/view';
}

// 'yyyy-MM-dd' → 'M/D'（画面に出す短い形）
function shipact_shortDate_(key) {
  var m = String(key || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Number(m[2]) + '/' + Number(m[3]) : null;
}

// ===== 公開関数：容器Noの範囲が壊れている行だけPDFを読み直す =====
/**
 * ★ なぜ要るのか
 *   桁の化けを外す直しは「これから取り込むぶん」にしか効かない。
 *   シートに入っている値は取込時のものなので、読み直さないと直らない。
 *
 * ★ 全部は読み直さない
 *   1,000件をやると6分の実行上限に掛かるし、ほとんどは直す必要が無い。
 *   容器Noの範囲が数量と合っていない行だけを読み直す。
 *
 * ★ 良くなったときだけ書き換える（ここが要点）
 *   PDFを文字にする変換は、同じPDFでも実行するたびに結果が変わることが分かった。
 *   （26-60612 が 27253〜27263 と 27253〜27253 を行ったり来たりした）
 *   読み直すたびに書き換えると、何度やっても落ち着かない。
 *   検算が「一致／レンジ採用」になる読みが出たときだけ書き換える。悪い読みでは
 *   上書きしない。こうすると、実行を重ねるほど良い読みだけが残っていく。
 *
 * ★ 続きから読む
 *   前回どこまで読んだかを覚えておき、次はそこから始める。覚えておかないと、
 *   直せない行が先頭に溜まったとき、毎回そこで時間切れになって後ろに届かない。
 *
 * @param 依頼Noの一覧  渡すと、その行だけを検算によらず読み直し、良し悪しに
 *                      かかわらず今の読み方の結果を書く（直し間違いを戻すとき用）。
 */
var SHIPACT_RECHECK_PROP = 'shipActuals.cnoRecheckCursor';
var SHIPACT_BAD_CHECK = { '不一致': true, 'レンジ異常': true, '数量異常': true,
                          '要確認': true, '両方異常': true };
var SHIPACT_GOOD_CHECK = { '一致': true, 'レンジ採用': true };

/* 読み直した結果を書くかどうか（純関数）。
   @return { write: bool, 理由: string } */
function shipact_recheckDecision_(old, fresh, named) {
  if (String(old.開始) === String(fresh.開始) && String(old.終了) === String(fresh.終了)) {
    // ★ 12/22 範囲は合っていて数量だけ読み違えていた行（26-11108：1→80本）。合うようになったなら書く
    if (!named && SHIPACT_BAD_CHECK[old.検算] && SHIPACT_GOOD_CHECK[fresh.検算]) return { write: true, 理由: '良くなった' };
    return { write: false, 理由: '変わらず' };
  }
  if (named) return { write: true, 理由: '名指し' };
  // ★ 良くなったときだけ。悪い読み・変わらない悪さでは上書きしない
  if (SHIPACT_GOOD_CHECK[fresh.検算]) return { write: true, 理由: '良くなった' };
  return { write: false, 理由: '良くならない' };
}

/* 読み直したときの数量と検算を決める（純関数）。
   ★ 本文の「◯本」も読むたびに取れたり取れなかったりする。取れなかった回に
     範囲から数えた本数で数量を上書きすると、直したかったのは範囲だけなのに
     出荷本数まで変わる（524行目 26-60602 で 2本→1本 になった）。
     本文の数量が取れなかったときは、今シートにある数量を使う。 */
function shipact_recheckQty_(oldQty, f) {
  var q = (f && f.qty != null) ? f.qty
        : (oldQty === '' || oldQty == null || isNaN(Number(oldQty)) ? null : Number(oldQty));
  return shipact_pickQuantity_(q, f ? f.rangeQty : null);
}

/* 2回の読みが同じ範囲になったか（純関数）。 */
function shipact_readsAgree_(a, b) {
  if (!a || !b) return false;
  if (a.cnoStart == null || a.cnoEnd == null || b.cnoStart == null || b.cnoEnd == null) return false;
  return String(a.cnoStart) === String(b.cnoStart) && String(a.cnoEnd) === String(b.cnoEnd);
}

/* ===== 人がPDFを見て確かめた容器番号 =====
   ★ PDFの読み取りは実行のたびに結果が変わる。人が確かめた値は、
     どの読み直しでも上書きしない。ここに載っている依頼Noの行は読み直しから外す。
   ★ 増やすときは、PDFを目で見て確かめた値だけを書くこと。 */
var SHIPACT_HUMAN_CONFIRMED = {
  // 読むたびに 27253 と 27263 で揺れた。2026-09-23 落合さんがPDFで 27253 と確認
  '60612': { 開始: 27253, 終了: 27253 }
};

/* 人が確かめた依頼Noか（純関数）。年度の有無は問わない。 */
function shipact_isHumanConfirmed_(依頼No) {
  return !!SHIPACT_HUMAN_CONFIRMED[String(依頼No || '').replace(/^\d{2}-/, '')];
}

/* ===== 検算が合わない行を、取込のついでに少しずつ読み直す（12/22） =====
   ★ 「容器Noの範囲を読み直す」は手で実行しないと動かず、不一致の行はずっと残っていた。
     1時間おきの取込の最後に、新しい出荷希望日のものから、時間のある分だけ読み直す。
   ★ 書くのは「良くなった」ときだけ、しかも2回の読みが同じ（範囲も本数も）ときだけ。
   ★ 1つのPDFは SHIPACT_REREAD_MAX 回まで。読み方を直したら PROP の名前の番号を上げると、また全部を見る。
   ★ 書くのはその行の6マスだけ（シート全体を書き戻すと、読んでいる間に入った変更を消してしまう）。 */
var SHIPACT_REREAD_PROP = 'shipActuals.reread1';
var SHIPACT_REREAD_MAX = 2;
/* 読み直す行を選ぶ（純関数）。→ [{ i（values の添字）, id, only日 }]（出荷希望日の新しい順）。
   検算が合わない行と、出荷希望日が読めなかった行（since 'yyyy-MM-dd' からあとに取り込んだもの。only日＝日だけ直す） */
function shipact_rereadTargets_(values, H, tries, since) {
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i], id = String(r[H['fileId']] || '');
    if (!id || shipact_isCancelled_(r[H['ファイル名']])) continue;
    var bad = !!SHIPACT_BAD_CHECK[String(r[H['検算']] || '')], day = shipact_dateKey_(r[H['出荷希望日']]);
    var noDay = !day && !!since && nc_dateText_(r[H['取込日時']], 'yyyy-MM-dd').slice(0, 10) >= since;
    if (!bad && !noDay) continue;
    if ((bad && !noDay && shipact_isHumanConfirmed_(r[H['依頼No']])) || (tries[id] || 0) >= SHIPACT_REREAD_MAX) continue;
    out.push({ i: i, id: id, only日: noDay, d: day || shipact_fixDate_('', r[H['ファイル名']]) || nc_dateText_(r[H['年月']], 'yyyy-MM') });
  }
  return out.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : a.i - b.i; });
}
function shipact_autoReread_(budgetMs) {
  var t0 = Date.now(), out = { 見た: 0, 直した: 0, 残り: 0, 明細: [] };
  var props = PropertiesService.getScriptProperties(), tries = {}, H = {};
  try { tries = JSON.parse(props.getProperty(SHIPACT_REREAD_PROP) || '{}') || {}; } catch (e) { tries = {}; }
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var sheet = shipact_getSheet_(), values = shipact_allValues_();   // 行番号に使うので、取消も抜かない
  var since = Utilities.formatDate(new Date(Date.now() - 40 * 864e5), 'Asia/Tokyo', 'yyyy-MM-dd');
  var list = shipact_rereadTargets_(values, H, tries, since);
  var read = function (id) { return shipact_parseText_(shipact_pdfToText_(DriveApp.getFileById(id))); };
  for (var n = 0; n < list.length; n++) {
    if (Date.now() - t0 > budgetMs) break;
    var id = list[n].id, r = values[list[n].i], row = list[n].i + 1, f = null, p = null, f2 = null, p2 = null;
    out.見た++;
    tries[id] = (tries[id] || 0) + 1;
    try {
      f = read(id);
      if (list[n].only日) {
        if (!f.shipDate || shipact_fixDate_(f.shipDate, r[H['ファイル名']]) !== f.shipDate) continue;
        f2 = read(id);
        if (f2.shipDate !== f.shipDate || String(sheet.getRange(row, H['fileId'] + 1).getValue()) !== id) continue;
        sheet.getRange(row, H['出荷希望日'] + 1, 1, 2).setValues([[f.shipDate, f.shipDate.slice(0, 7)]]);
        out.直した++;
        out.明細.push(r[H['依頼No']] + '(' + r[H['バージョン']] + ') 出荷希望日 空 → ' + f.shipDate);
        continue;
      }
      if (f.cnoStart == null || f.cnoEnd == null) continue;
      p = shipact_recheckQty_(r[H['数量']], f);
      var d = shipact_recheckDecision_({ 開始: r[H['容器No開始']], 終了: r[H['容器No終了']], 検算: String(r[H['検算']]) },
        { 開始: f.cnoStart, 終了: f.cnoEnd, 検算: p.check }, false);
      if (!d.write) continue;
      f2 = read(id);
      p2 = shipact_recheckQty_(r[H['数量']], f2);
      if (!shipact_readsAgree_(f, f2) || p.qty !== p2.qty) continue;
      if (String(sheet.getRange(row, H['fileId'] + 1).getValue()) !== id) continue;   // 行がずれていたら書かない
      sheet.getRange(row, H['数量'] + 1, 1, 3).setValues([[p.qty, f.rangeQty, p.check]]);
      sheet.getRange(row, H['容器接頭辞'] + 1, 1, 3).setValues([[f.prefix, f.cnoStart, f.cnoEnd]]);
      out.直した++;
      out.明細.push(r[H['依頼No']] + '(' + r[H['バージョン']] + ') ' + r[H['数量']] + '本 ' + r[H['容器No開始']] + '〜' + r[H['容器No終了']] +
        ' → ' + p.qty + '本 ' + f.cnoStart + '〜' + f.cnoEnd);
    } catch (e1) { Logger.log('読み直しに失敗(' + r[H['依頼No']] + '): ' + String(e1)); }
  }
  out.残り = Math.max(0, list.length - out.見た);
  // もう合っている（一覧に無い）PDFの回数は捨てる
  var keep = {};
  shipact_rereadTargets_(values, H, {}, since).forEach(function (x) { if (tries[x.id]) keep[x.id] = tries[x.id]; });
  if (out.見た) props.setProperty(SHIPACT_REREAD_PROP, JSON.stringify(keep));
  if (out.直した) { shipact_forgetMemo_(); nc_forget_('shipActuals'); nc_forget_('monthlyCombined'); }
  Logger.log('検算が合わない指図書の読み直し：見た ' + out.見た + ' / 直した ' + out.直した + ' / 残り ' + out.残り + '\n' + out.明細.join('\n'));
  return out;
}

function 容器Noの範囲を読み直す(依頼Noの一覧) {
  var out = { 見た行: 0, 直した行: 0, 変わらず: 0, 良くならない: 0, 揺れた: 0, 読めず: 0,
              一巡した: false, error: null, 明細: [], 揺れ明細: [] };
  var only = null;
  if (依頼Noの一覧 && 依頼Noの一覧.length) {
    only = {};
    [].concat(依頼Noの一覧).forEach(function (x) {
      only[String(x).replace(/^\d{2}-/, '')] = true;
    });
  }
  var props = PropertiesService.getScriptProperties();
  try {
    var sheet = shipact_getSheet_();
    var last = sheet.getLastRow();
    if (last < 2) return out;
    var H = {};
    SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
    var values = sheet.getRange(2, 1, last - 1, SHIP_ACT_CONFIG.HEADERS.length).getValues();

    // 名指しのときは頭から全部。そうでなければ前回の続きから
    var start = only ? 0 : (Number(props.getProperty(SHIPACT_RECHECK_PROP)) || 0);
    if (start >= values.length) start = 0;
    var started = new Date().getTime();
    var changed = false, i = start;
    for (; i < values.length; i++) {
      if (new Date().getTime() - started > 4 * 60 * 1000) {
        out.error = '時間切れ。もう一度実行すると ' + (i + 2) + '行目から続きをやります';
        break;
      }
      var r = values[i];
      var chk = String(r[H['検算']] || '');
      // ★ 人が確かめた行は読み直さない（名指しされても）
      if (shipact_isHumanConfirmed_(r[H['依頼No']])) continue;
      if (only) {
        if (!only[String(r[H['依頼No']] || '').replace(/^\d{2}-/, '')]) continue;
      } else if (!SHIPACT_BAD_CHECK[chk]) {
        continue;   // 範囲が怪しい行だけ
      }
      var fileId = String(r[H['fileId']] || '');
      if (!fileId) continue;
      out.見た行++;

      var f;
      try {
        f = shipact_parseText_(shipact_pdfToText_(DriveApp.getFileById(fileId)));
      } catch (err) {
        out.読めず++;
        continue;
      }
      if (!f || f.cnoStart == null || f.cnoEnd == null) { out.読めず++; continue; }

      var picked = shipact_recheckQty_(r[H['数量']], f);
      var d = shipact_recheckDecision_(
        { 開始: r[H['容器No開始']], 終了: r[H['容器No終了']], 検算: chk },
        { 開始: f.cnoStart, 終了: f.cnoEnd, 検算: picked.check }, !!only);
      if (!d.write) {
        if (d.理由 === '変わらず') out.変わらず++; else out.良くならない++;
        continue;
      }
      /* ★ 書く前にもう一度読んで、同じ読みになるかを確かめる。
           同じPDFでも読むたびに結果が変わる。数量が1本だと、化けた番号1つ
           だけの読みも数量と「一致」してしまう（26-50336：20044 と 20644 の
           どちらを1本とした読みでも一致する）。1回の読みでは選べない。
           2回とも同じ読みになったときだけ書く。名指しのときは確かめない
           （直し間違いを戻すのが目的なので）。
           ★ 書く候補になった行だけ読み直すので、増える時間はわずか。 */
      if (!only) {
        var f2 = null;
        try { f2 = shipact_parseText_(shipact_pdfToText_(DriveApp.getFileById(fileId))); }
        catch (e2) { f2 = null; }
        if (!shipact_readsAgree_(f, f2)) {
          out.揺れた++;
          out.揺れ明細.push({ 行: i + 2, 依頼No: r[H['依頼No']], 枝番: r[H['枝番']],
            一回目: f.cnoStart + '〜' + f.cnoEnd,
            二回目: f2 ? (f2.cnoStart + '〜' + f2.cnoEnd) : '読めず' });
          continue;
        }
      }
      out.明細.push({
        行: i + 2, 依頼No: r[H['依頼No']], 枝番: r[H['枝番']],
        前: r[H['容器No開始']] + '〜' + r[H['容器No終了']], 後: f.cnoStart + '〜' + f.cnoEnd,
        数量: picked.qty, 検算: chk + '→' + picked.check,
        外した番号: (f.桁補正 || []).join(',')
      });
      r[H['容器No開始']] = f.cnoStart;
      r[H['容器No終了']] = f.cnoEnd;
      r[H['レンジ本数']] = f.rangeQty == null ? '' : f.rangeQty;
      r[H['数量']] = picked.qty == null ? '' : picked.qty;
      r[H['検算']] = picked.check;
      out.直した行++;
      changed = true;
    }
    if (!only) {
      if (i >= values.length) { out.一巡した = true; props.setProperty(SHIPACT_RECHECK_PROP, '0'); }
      else props.setProperty(SHIPACT_RECHECK_PROP, String(i));
    }
    if (changed) {
      sheet.getRange(2, 1, values.length, SHIP_ACT_CONFIG.HEADERS.length).setValues(values);
      nc_forget_('shipActuals');
      shipact_forgetMemo_();
    }
  } catch (err2) {
    out.error = String(err2);
  }

  Logger.log('読み直した行 ' + out.見た行 + ' / 直した ' + out.直した行 +
             ' / 変わらず ' + out.変わらず + ' / 良くならないので書かず ' + out.良くならない +
             ' / 2回で読みが違うので書かず ' + out.揺れた +
             ' / 読めず ' + out.読めず + (out.一巡した ? ' / 最後まで一巡した' : ''));
  out.揺れ明細.slice(0, 20).forEach(function (m) {
    Logger.log('  揺れ ' + m.行 + '行目 ' + m.依頼No + '-' + m.枝番 +
               '  1回目 ' + m.一回目 + ' / 2回目 ' + m.二回目 + '（人がPDFを見て決める）');
  });
  out.明細.slice(0, 40).forEach(function (m) {
    Logger.log('  ' + m.行 + '行目 ' + m.依頼No + '-' + m.枝番 + '  ' + m.前 + ' → ' + m.後 +
               '（数量 ' + m.数量 + ' / 検算 ' + m.検算 +
               (m.外した番号 ? ' / 外した ' + m.外した番号 : '') + '）');
  });
  if (out.error) Logger.log('★ ' + out.error);
  return out;
}

// ★ 「緩い判定で直した行を見直す」「組の両方を外した行を戻す」は役目を終えたので消した。
//   どちらも名指しで1回読んで書く関数で、もう一度実行すると読みの揺れで値を動かしてしまう。

// ===== 公開関数：本数の少ない行の直しが本当に安定しているかを確かめる =====
/**
 * ★ なぜ要るのか
 *   1〜2本の指図書は、化けた番号1つだけの読みでも数量と「一致」してしまう。
 *   「2回読んで同じなら書く」を入れる前に、1回の読みで書いた行がある。
 *   それらを2回ずつ読み直して、今シートに入っている値と同じになるかを見る。
 *
 * ★ 「揺れない」と「正しい」は別
 *   2回の読みが同じでも、範囲の本数が数量と合っていなければ正しいとは言えない
 *   （521行目 48914〜48914 は数量5）。両方を分けて出す。
 *
 * @param 揃える  true のとき、2回の読みが一致していて今の値と違う行だけ、
 *               その読みに書き換える。1回きりの化けた読みで書いた値を戻すため。
 *               何も渡さなければ見るだけ。
 */
var SHIPACT_SMALL_TARGETS = ['60612', '50336', '60602', '60581'];

/* 2回読んだ結果をどう扱うか（純関数）。 */
function shipact_smallVerdict_(now, reads, qty) {
  var a = reads[0], b = reads[1];
  var agree = a && b && a.範囲 === b.範囲 && a.範囲 !== '読めず';
  var spanOk = !!(a && a.本数 != null && Number(qty) > 0 && a.本数 === Number(qty));
  if (!agree) return { 判定: '揺れる（人がPDFを見て決める）', 書く: false };
  if (a.範囲 === now) {
    return { 判定: spanOk ? '安定・数量とも合う' : '安定だが数量と合わない（不一致のまま）',
             書く: false };
  }
  return { 判定: '2回とも今と別の値（今の値は1回きりの化けた読み）', 書く: true };
}

function 本数の少ない直しを確かめる(揃える) {
  var want = {};
  SHIPACT_SMALL_TARGETS.forEach(function (x) { want[x] = true; });
  var sheet = shipact_getSheet_();
  var last = sheet.getLastRow();
  var H = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var values = sheet.getRange(2, 1, last - 1, SHIP_ACT_CONFIG.HEADERS.length).getValues();
  var res = [], changed = false;
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    var no = String(r[H['依頼No']] || '').replace(/^\d{2}-/, '');
    if (!want[no]) continue;
    if (shipact_isHumanConfirmed_(no)) {
      Logger.log((i + 2) + '行目 ' + r[H['依頼No']] + '  人がPDFで確かめた値なので読み直さない（' +
                 r[H['容器No開始']] + '〜' + r[H['容器No終了']] + '）');
      continue;
    }
    var fileId = String(r[H['fileId']] || '');
    if (!fileId) continue;
    var now = r[H['容器No開始']] + '〜' + r[H['容器No終了']];
    var reads = [], parsed = [];
    for (var k = 0; k < 2; k++) {
      try {
        var f = shipact_parseText_(shipact_pdfToText_(DriveApp.getFileById(fileId)));
        parsed.push(f);
        reads.push(f && f.cnoStart != null
          ? { 範囲: f.cnoStart + '〜' + f.cnoEnd, 本数: f.cnoEnd - f.cnoStart + 1 }
          : { 範囲: '読めず', 本数: null });
      } catch (e) { parsed.push(null); reads.push({ 範囲: '読めず', 本数: null }); }
    }
    var v = shipact_smallVerdict_(now, reads, r[H['数量']]);
    var wrote = false;
    if (揃える === true && v.書く) {
      var f0 = parsed[0];
      var picked = shipact_recheckQty_(r[H['数量']], f0);
      r[H['容器No開始']] = f0.cnoStart;
      r[H['容器No終了']] = f0.cnoEnd;
      r[H['レンジ本数']] = f0.rangeQty == null ? '' : f0.rangeQty;
      r[H['数量']] = picked.qty == null ? '' : picked.qty;
      r[H['検算']] = picked.check;
      wrote = changed = true;
    }
    res.push({ 行: i + 2, 依頼No: r[H['依頼No']], 今: now, 読み: reads, 判定: v.判定, 書いた: wrote });
    Logger.log((i + 2) + '行目 ' + r[H['依頼No']] + '-' + r[H['枝番']] + '（数量 ' + r[H['数量']] +
               '）今 ' + now + '  1回目 ' + reads[0].範囲 + ' / 2回目 ' + reads[1].範囲 +
               '  → ' + v.判定 + (wrote ? '  ★書き換えた' : ''));
  }
  if (changed) {
    sheet.getRange(2, 1, values.length, SHIP_ACT_CONFIG.HEADERS.length).setValues(values);
    nc_forget_('shipActuals');
    shipact_forgetMemo_();
  }
  return res;
}

// ===== 公開関数：1回きりの化けた読みで書いた値を戻す =====
// 2回の読みが一致していて、今の値と違う行だけを書き換える。
// ★ 名前を「書き換える」で始める。見るだけの「本数の少ない直しを確かめる」と
//   先頭が同じだと、関数の一覧で取り違える（実際に取り違えた）。
function 書き換える_化けた読みを戻す() {
  return 本数の少ない直しを確かめる(true);
}

// ===== 公開関数：今夜変えてしまった数量を、変える前の値にそのまま戻す =====
/**
 * ★ 何があったか
 *   「数量を戻す_直しで変わった行」を作ったが、本文の「◯本」の読みも実行の
 *   たびに変わるので、1回の読みで書き換えると数量を壊す。実際に、数量と範囲が
 *   合っていた行を「不一致」に崩し、出荷本数の合計を10本ぶん狂わせた。
 *   その関数は消した。
 *
 * ★ ここでやること
 *   変える前の値はログに出ている。PDFは読まず、その値にそのまま戻す。
 *   ★ 今の値が「変えたあとの値」と同じ行だけを戻す。ほかで直された行や、
 *     すでに戻した行は触らない（何度実行しても同じ結果になる）。
 *   524行目は範囲（25025〜25025、2回の読みで確かめた）はそのままにして、
 *   数量だけを変える前の2に戻す。範囲と合わないので検算は「不一致」になる。
 */
var SHIPACT_REVERT_TONIGHT = [
  // 行, 依頼No, 今の数量（変えたあと）, 戻す数量, 戻す検算
  [517, '60602', 7, 1, '一致'],
  [518, '60602', 2, 1, '一致'],
  [519, '60602', 5, 2, '一致'],
  [520, '60602', 1, 2, '不一致'],
  [521, '60602', 2, 5, '不一致'],
  [523, '60602', 2, 1, '一致'],
  [524, '60602', 1, 2, '不一致'],
  [525, '60602', 1, 2, '不一致'],
  [526, '60602', 5, 1, '一致']
];

/* 1行を戻すかどうか（純関数）。 */
function shipact_revertDecision_(row, 依頼No, 今の数量, 期待) {
  if (String(依頼No).replace(/^\d{2}-/, '') !== 期待[1]) return { 書く: false, 理由: '依頼Noが違う行' };
  if (Number(今の数量) === 期待[3]) return { 書く: false, 理由: 'もう戻っている' };
  if (Number(今の数量) !== 期待[2]) return { 書く: false, 理由: 'ほかで変わっている（触らない）' };
  return { 書く: true, 理由: '戻す' };
}

function 数量を元に戻す_今夜の変更() {
  var sheet = shipact_getSheet_();
  var H = {};
  SHIP_ACT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  var n = SHIP_ACT_CONFIG.HEADERS.length;
  var 戻した = 0;
  SHIPACT_REVERT_TONIGHT.forEach(function (e) {
    var row = e[0];
    var vals = sheet.getRange(row, 1, 1, n).getValues()[0];
    var d = shipact_revertDecision_(row, vals[H['依頼No']], vals[H['数量']], e);
    if (!d.書く) {
      Logger.log(row + '行目 ' + vals[H['依頼No']] + '  数量 ' + vals[H['数量']] + '  → ' + d.理由);
      return;
    }
    Logger.log(row + '行目 ' + vals[H['依頼No']] + '  数量 ' + vals[H['数量']] + ' → ' + e[3] +
               '  検算 ' + vals[H['検算']] + ' → ' + e[4] + '  ★戻した');
    vals[H['数量']] = e[3];
    vals[H['検算']] = e[4];
    sheet.getRange(row, 1, 1, n).setValues([vals]);
    戻した++;
  });
  if (戻した) {
    nc_forget_('shipActuals');
    shipact_forgetMemo_();
  }
  Logger.log('戻した行 ' + 戻した + ' / ' + SHIPACT_REVERT_TONIGHT.length);
}
