/**
 * 野田組 業務ダッシュボード — キャッシュの先読み（開く前に作っておく）
 * ------------------------------------------------------------------
 * ★ なぜ要るのか
 *   画面を開くと11本の集計を呼ぶ。どれもキャッシュ（5〜15分）があれば一瞬だが、
 *   期限が切れていると Drive・CSV・PDF・スプレッドシートを読み直すので数秒〜
 *   十数秒かかる。しかも画面は全部そろうまで出さないので、一番遅いものを待つ。
 *   開くのは数十分おきなので、ほぼ毎回「期限切れ」から作り直していた。
 *   → 10分おきに、人が開く前に作っておく。人は作り置きを受け取るだけになる。
 *
 * ★ どれを、どのくらいの間隔で作り直すか
 *   ・すぐ変わるもの（指図書の数・当日の配車・配車表・ヤードマップ・アーム予定）
 *     … 毎回（10分おき）。キャッシュの期限は25分。
 *   ・1日1回しか変わらないもの（在庫CSV・計画表・推移・月次・生産計画）
 *     … 30分おき。キャッシュの期限は60分。
 *   期限を作り直しの間隔より長くしてあるので、動いている時間帯は切れ目が無い。
 *   画面から直したもの（配車・ヤード）は今までどおり直した時点で捨てて作り直す。
 *
 * ★ 動かす時間帯は 6時〜21時。夜は回さない（実行時間の節約）。
 *   そのかわり20時台に作る控えは6時間近くもたせる（夜に開いても待たされないように。2026/10/25）。
 *
 * ★ トリガーは自分で張る。1時間ごとの harvestDailyData の頭で
 *   warm_ensureTrigger_() を呼ぶので、GASエディタで何かを実行する必要はない。
 *
 * 名前の衝突に注意：内部関数はすべて warm_ 接頭辞。
 */

var WARM_CONFIG = {
  HANDLER: 'warmDashboardCaches',
  EVERY_MIN: 10,
  FROM_HOUR: 6,     // この時から
  TO_HOUR: 21,      // この時の前まで
  SLOW_AGE_MIN: 25, // 1日1回しか変わらないものは、作ってからこれだけ経ったら作り直す
  BUDGET_MS: 4.5 * 60 * 1000,
  /* 夜の最後の回（TO_HOUR の前の1時間）に作る控えは、これだけもたせる（CacheServiceの上限は6時間）。
     20時台に作ったものが夜中の2〜3時ごろまで残るので、夜に開いても待たされない。
     そのあと朝6時までは誰も見ないので空いてよい（開けば作り直す）。 */
  NIGHT_TTL_SEC: 21000,
  LAST_RUN_MINUTE: 50,  // 20時50分より後の回は、1日1回のものも含めて全部作り直して長くもたせる
  PROP: 'warm.builtAt'
};

/* 作り直すものの一覧。名前は記録用。slow:true は30分おきでよいもの。 */
function warm_jobs_() {
  return [
    { name: '在庫',           slow: true,  run: function () { return getInventoryDashboardData(true); } },
    { name: '指図書',         slow: false, run: function () { return getShippingDashboardData(true); } },
    { name: '受注出荷計画',   slow: true,  run: function () { return getOrderPlanDashboardData(true); } },
    { name: '当日の配車',     slow: false, run: function () { return getDispatchTodayData(true); } },
    { name: '在庫推移',       slow: true,  run: function () { return getInventoryTrendData(true); } },
    { name: '月次',           slow: true,  run: function () { return getMonthlyCombinedData(true); } },
    { name: '配車表',         slow: false, run: function () { return getDispatchGridData(true, 0); } },
    { name: 'アーム予定',     slow: false, run: function () { return getArmShipPlan(true); } },
    { name: 'アーム月別',     slow: true,  run: function () { return getArmMonthlyData(true); } },
    { name: 'ヤードマップ',   slow: false, run: function () {
        var q = warm_yardQueries_();
        return getYardMapUpdatesBothWithOrderText(q['50k'], q['20k'], true);
      } },
    { name: '生産計画',       slow: true,  run: function () { return getProdPlanData(true); } },
    // ★ 12/12 チェック済の作業指示一覧表（出荷実績）。出荷の進捗・全部の注文より先に作る
    { name: '出荷実績',       slow: true,  run: function () { return getShipDone(true); } },
    { name: '出荷の進捗',     slow: false, run: function () { return getShipProgressBase(true); } },
    // ★ 12/5 「今日」の画面がすぐ出るように。重い2つ（計画表を2つ読む・CSVとロットを照らす）は30分おき
    { name: '出荷前の準備',   slow: true,  run: function () { return getShipReady(true); } },
    { name: '注文の動き',     slow: true,  run: function () { return getOrderWatch(true); } },
    // ★ 受検予定表のメールが来たら30分以内に保存してから、在庫の見通しを作り直す
    { name: '受検予定表の保存', slow: true, run: function () { return saveInspectionPlans(); } },
    { name: '在庫の見通し',   slow: true,  run: function () { return getStockForecast(true); } },
    { name: '今日',           slow: false, run: function () { return getHomeSummary(true); } },
    // ★ 12/16 落合さん「コンテナ予定表毎回読み込みダルい」
    { name: 'コンテナ予定',   slow: true,  run: function () { return getContainerPlan(true); } },
    // ★ 12/17 落合さん「50キロ2型廃却数」（書類は月に数回。ファイルごとに6時間覚える）
    { name: '廃却・欠番',     slow: true,  run: function () { return getScrapStats(true); } }
  ];
}

/* 画面は静的な区画の一覧（位置ラベル）を渡してくる。サーバ側では入込場マスタの
   索引（更新用一覧）にある位置を全部渡す。画面の区画は全部ここに載っているので、
   画面が必要なぶんは必ず含まれる（結果は位置ラベルで引かれる）。 */
function warm_yardQueries_() {
  var out = {};
  ['50k', '20k'].forEach(function (k) {
    out[k] = yard_readRefRows_(k).map(function (r) { return { pos: String(r.pos) }; });
  });
  return out;
}

// ===== トリガーから呼ばれる =====
function warmDashboardCaches() {
  var h = Number(Utilities.formatDate(new Date(), 'Asia/Tokyo', 'H'));
  if (h < WARM_CONFIG.FROM_HOUR || h >= WARM_CONFIG.TO_HOUR) return { skipped: '時間外' };
  if (h === WARM_CONFIG.TO_HOUR - 1) {
    // 夜の最後の1時間：控えを長くもたせる。最後の回は全部作り直す（1日1回のものも長い期限で置き直す）
    NC_TTL_FLOOR_SEC = WARM_CONFIG.NIGHT_TTL_SEC;
    var m = Number(Utilities.formatDate(new Date(), 'Asia/Tokyo', 'm'));
    return warm_run_(m >= WARM_CONFIG.LAST_RUN_MINUTE);
  }
  return warm_run_(false);
}

/* 作り直す。all=true なら間隔に関係なく全部。結果は1件ずつの所要時間と大きさ。 */
function warm_run_(all) {
  var started = Date.now();
  var props = PropertiesService.getScriptProperties();
  var builtAt = {};
  try { builtAt = JSON.parse(props.getProperty(WARM_CONFIG.PROP) || '{}'); } catch (e) { builtAt = {}; }

  var report = [];
  // 実績シートは最初に1度だけ読み、下の処理で使い回す（shipact_values_）。何秒かかるかも残す
  var tr = Date.now();
  try { var sv = shipact_values_(); report.push({ name: '実績シートを1回読む', ms: Date.now() - tr, size: sv.length * 1000 }); }
  catch (eV) { report.push({ name: '実績シートを1回読む', ms: Date.now() - tr, error: String(eV) }); }
  warm_jobs_().forEach(function (job) {
    if (Date.now() - started > WARM_CONFIG.BUDGET_MS) {
      report.push({ name: job.name, skipped: '時間切れ' });
      return;
    }
    var age = builtAt[job.name] ? (started - builtAt[job.name]) / 60000 : Infinity;
    if (!all && job.slow && age < WARM_CONFIG.SLOW_AGE_MIN) {
      report.push({ name: job.name, skipped: 'まだ新しい' });
      return;
    }
    var t0 = Date.now();
    try {
      var d = job.run();
      var err = d && typeof d === 'object' ? d.error : null;
      var size = 0;
      try { size = JSON.stringify(d).length; } catch (e2) { size = -1; }
      report.push({ name: job.name, ms: Date.now() - t0, size: size, error: err || null });
      if (!err) builtAt[job.name] = Date.now();
    } catch (e) {
      report.push({ name: job.name, ms: Date.now() - t0, error: String(e) });
    }
  });

  try { props.setProperty(WARM_CONFIG.PROP, JSON.stringify(builtAt)); } catch (e3) { /* 記録だけなので無視 */ }
  try { warm_saveTiming_(report, Date.now() - started); } catch (e4) { Logger.log('処理時間の記録: ' + String(e4)); }
  return { ms: Date.now() - started, items: report };
}

/* ★ 12/22 落合さん「処理をもっと軽く」：どれが何秒かかっているかを、実績スプレッドシートの「処理時間」タブに残す。
     1行＝1つの処理の、いちばん新しい1回（増えていかない）。いちばん下に、その回の合計。 */
var WARM_TIMING_SHEET = '処理時間';
/* 前の表に今回ぶんを重ねる（純関数）。skipped は前の行を残す */
function warm_mergeTiming_(old, report, totalMs, at) {
  var by = {}, order = [];
  var put = function (r) { if (!by[r[0]]) order.push(r[0]); by[r[0]] = r; };
  (old || []).forEach(function (r) { if (r[0] && r[0] !== '1回の合計') put(r); });
  var n = 0;
  (report || []).forEach(function (x) {
    if (x.skipped) return;
    n++;
    put([x.name, Math.round((x.ms || 0) / 100) / 10, Math.round((x.size || 0) / 1000), at, x.error || '']);
  });
  put(['1回の合計', Math.round(totalMs / 100) / 10, n, at, '3列目はこの回に動いた処理の数']);
  return order.map(function (k) { return by[k]; });
}
function warm_saveTiming_(report, totalMs) {
  var ss = shipact_getSheet_().getParent();
  var sh = ss.getSheetByName(WARM_TIMING_SHEET) || ss.insertSheet(WARM_TIMING_SHEET, ss.getSheets().length);
  var last = sh.getLastRow();
  var old = last > 1 ? sh.getRange(2, 1, last - 1, 5).getValues() : [];
  var rows = [['処理', '秒', '大きさ（千文字）', '測った時刻', 'メモ']]
    .concat(warm_mergeTiming_(old, report, totalMs, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss')));
  sh.getRange(1, 1, rows.length, 5).setValues(rows);
}

/* トリガーが無ければ張る。harvestDailyData の頭で毎時呼ばれる。 */
function warm_ensureTrigger_() {
  var has = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === WARM_CONFIG.HANDLER;
  });
  if (has) return false;
  ScriptApp.newTrigger(WARM_CONFIG.HANDLER).timeBased().everyMinutes(WARM_CONFIG.EVERY_MIN).create();
  Logger.log('キャッシュの先読みトリガーを張りました（' + WARM_CONFIG.EVERY_MIN + '分おき）');
  return true;
}

// ===== 公開関数：手で確かめる =====
/* 全部を作り直して、1つずつ何秒かかったか・どのくらいの大きさかを出す。
   「どれが遅いのか」を見るため。作り直すだけで、データは何も書き換えない。 */
function 表示の速さを測る() {
  warm_ensureTrigger_();
  var r = warm_run_(true);
  Logger.log('全部で ' + (r.ms / 1000).toFixed(1) + '秒');
  r.items.slice().sort(function (a, b) { return (b.ms || 0) - (a.ms || 0); }).forEach(function (x) {
    Logger.log('  ' + x.name + '  ' +
      (x.skipped ? x.skipped : (x.ms / 1000).toFixed(1) + '秒  ' + Math.round((x.size || 0) / 1000) + '千文字') +
      (x.error ? '  エラー: ' + x.error : ''));
  });
  return r;
}
