/**
 * 野田組 業務ダッシュボード — 作業の記録（出荷済・在庫の入出庫）と出荷の進捗
 * ------------------------------------------------------------------
 * ★ 考え方（2026/10/26 落合さん「業務の基幹のアプリとして拡張したい」）
 *   ・作業の記録は「作業記録」シートに**足していくだけ**。消さずに「取消」を付ける。
 *     誰が・いつ・何を・何本・どこから・どこへ、をあとから必ずたどれるようにする。
 *   ・今の状態（出荷済か、どこに何本あるか）は記録から計算して出す。
 *   ・自動で分かるもの（指図書が来た・チェック完了・指図書での在庫の引き当て）は人に押させない。
 *     人が押すのは現場でしか分からないことだけ（出荷済など）。
 *
 * ★ 誰が押したか
 *   野田組の全員がGoogleアカウントを持っているわけではない（2026/10/26 確認）。
 *   amingと同じく、端末で「記録する人」を名前から選んでもらい、その名前で記録する。
 *   名前は「社員」シートから選ぶ（打ち間違いで同じ人が2人にならないように）。
 *   端末でログインしているアカウントも一緒に残す（共用の端末なら共用のアカウントになる）。
 *
 * ★ 置き場所
 *   置場容量のスプレッドシート（生産ロット・機種・変更履歴と同じもの）に
 *   「社員」「作業記録」のシートを作る。入込場のマスタには書かない。
 *
 * ★ 出荷の進捗
 *   指図書（出荷実績データの「実績」シート。1ファイル1行）を出荷希望日ごとに並べ、
 *   チェックの状態（50kのみ。◆チェック完了のコピーから）と、作業記録の「出荷済」を付ける。
 *   段階は「指図書 → マーク → ダブルチェック → チェック完了 → 出荷」（10/26 落合さん）。
 *     マーク        … 指図書の商店名・社章などを現品と照らす（人が押す）
 *     ダブルチェック … 商店名・社章などを対比表と照らす（人が押す。マークが済んでから）
 *     チェック完了   … 書き込みアプリでチェック完了を押したもの（自動。50k。20k・30k は ◆チェック完了 にフォルダがあれば）
 *     出荷           … 出荷希望日の当日で自動（前もって出したときだけ押す）
 *   ★ 出荷希望日の当日（と過ぎた日）は、押さなくても出荷済とみなす（10/26 落合さん「当日は出荷済み扱いで良い」）。
 *     押すのは、出荷希望日より前に出したときだけ。押した記録があればそちら（誰が・いつ）を出す。
 *
 * 名前の衝突に注意：内部関数はすべて work_ 接頭辞。
 */

var WORK_CONFIG = {
  STAFF_SHEET: '社員',
  STAFF_HEADERS: ['名前', '役割', '有効', '登録日時'],
  ROLES: ['事務', '出荷', '現場', '管理'],
  LOG_SHEET: '作業記録',
  LOG_HEADERS: ['記録ID', '日時', '名前', '種類', '対象', '本数', '元', '先', 'メモ', '取消', '取消日時', '取消した人', '端末アカウント'],
  // 記録の種類。マーク・ダブルチェック・出荷済は指図書ごと、それ以外は在庫の動き（次の段で使う）
  KINDS: ['マーク', 'ダブルチェック', '出荷済', '入庫', '移動', '持ち出し', '廃棄', '棚卸'],
  // 出荷の進捗で人が押す段階（この順）
  SHIP_STEPS: ['マーク', 'ダブルチェック', '出荷済'],
  // 出荷の進捗に出す範囲（出荷希望日）。今日から。
  // ★ 過ぎた日は押さなくても出荷済なので出さない（10/26 落合さん「23日になってる」）
  PAST_DAYS: 0,
  NEXT_DAYS: 7,
  BASE_CACHE: 'shipProgBase10',   // 指図書とチェックの状態（重い）。作業記録は毎回読み直す。12/12 作業指示一覧表の出荷済みを足した。12/13 出し直し前の版を外した。12/16 番号ごと変わった出し直しも
  BASE_TTL: 600
};

var WORK_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

// ===== シート =====

function work_sheet_(name, headers) {
  var ss = yardGetSpreadsheet_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // 名前や依頼Noが数や日付に化けないように、全部文字として持つ
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
  }
  return sh;
}

/* シートの値（1行目が見出し）→ [{見出し: 値}]。空の行は飛ばす（純関数） */
function work_table_(values) {
  if (!values || values.length < 2) return [];
  var hdr = values[0].map(function (h) { return String(h).trim(); });
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    if (r.every(function (x) { return x === '' || x == null; })) continue;
    var o = {};
    hdr.forEach(function (h, j) {
      var v = r[j];
      o[h] = (v instanceof Date || (v && typeof v.getTime === 'function'))
        ? Utilities.formatDate(v, 'Asia/Tokyo', 'yyyy-MM-dd HH:mm') : String(v == null ? '' : v).trim();
    });
    o.__row = i + 1;
    out.push(o);
  }
  return out;
}

function work_readTable_(name, headers) {
  return work_table_(work_sheet_(name, headers).getDataRange().getValues());
}

function work_now_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'); }

function work_account_() {
  try { return Session.getActiveUser().getEmail() || ''; } catch (e) { return ''; }
}

// ===== 社員 =====

function work_staffList_(rows) {
  return rows.filter(function (r) { return r.名前 && r.有効 !== '0' && r.有効 !== 'いいえ'; })
    .map(function (r) { return { 名前: r.名前, 役割: r.役割 || '' }; });
}

/* 画面用：記録する人を選ぶための名前の一覧 */
function getWorkStaff() {
  var data = { staff: [], roles: WORK_CONFIG.ROLES, account: work_account_(), sheetUrl: null, error: null };
  try {
    data.staff = work_staffList_(work_readTable_(WORK_CONFIG.STAFF_SHEET, WORK_CONFIG.STAFF_HEADERS));
    data.sheetUrl = yardGetSpreadsheet_().getUrl();
  } catch (e) {
    data.error = String(e && e.message || e);
  }
  return data;
}

/* 名前を足す（画面から）。同じ名前（空白の違いは同じとみなす）は足さない */
function addWorkStaff(name, role) {
  var nm = work_normName_(name);
  if (!nm) throw new Error('名前を入れてください');
  if (nm.length > 20) throw new Error('名前が長すぎます');
  if (role && WORK_CONFIG.ROLES.indexOf(role) < 0) throw new Error('役割が不明です: ' + role);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var rows = work_readTable_(WORK_CONFIG.STAFF_SHEET, WORK_CONFIG.STAFF_HEADERS);
    var same = rows.filter(function (r) { return work_normName_(r.名前) === nm; })[0];
    if (!same) {
      var sh = work_sheet_(WORK_CONFIG.STAFF_SHEET, WORK_CONFIG.STAFF_HEADERS);
      sh.getRange(sh.getLastRow() + 1, 1, 1, WORK_CONFIG.STAFF_HEADERS.length)
        .setValues([[nm, role || '現場', '1', work_now_()]]);
    }
  } finally { lock.releaseLock(); }
  return getWorkStaff();
}

function work_normName_(s) {
  return String(s || '').replace(/[\s　]+/g, ' ').trim();
}

function work_requireStaff_(name) {
  var nm = work_normName_(name);
  var ok = work_staffList_(work_readTable_(WORK_CONFIG.STAFF_SHEET, WORK_CONFIG.STAFF_HEADERS))
    .some(function (s) { return work_normName_(s.名前) === nm; });
  if (!ok) throw new Error('「記録する人」を選んでください（社員の一覧に無い名前です: ' + nm + '）');
  return nm;
}

// ===== 作業記録 =====

/* 取消されていない記録だけ（純関数） */
function work_live_(rows) {
  return rows.filter(function (r) { return r.記録ID && r.取消 !== '1'; });
}

/* 指図書ごとの段階（種類 → 対象 → 最新の記録）（純関数） */
function work_stepIndex_(rows) {
  var m = {};
  WORK_CONFIG.SHIP_STEPS.forEach(function (s) { m[s] = {}; });
  work_live_(rows).forEach(function (r) {
    if (m[r.種類]) m[r.種類][r.対象] = { id: r.記録ID, at: r.日時, by: r.名前 };
  });
  return m;
}

/* 指図書ごとの出荷済（対象 → 最新の出荷済の記録）（純関数） */
function work_shippedIndex_(rows) {
  return work_stepIndex_(rows)['出荷済'];
}

/* 記録を1行足す（ロックの中で呼ぶ） */
function work_append_(rec) {
  var sh = work_sheet_(WORK_CONFIG.LOG_SHEET, WORK_CONFIG.LOG_HEADERS);
  var id = Utilities.getUuid().slice(0, 8);
  var row = WORK_CONFIG.LOG_HEADERS.map(function (h) {
    if (h === '記録ID') return id;
    if (h === '日時') return work_now_();
    if (h === '端末アカウント') return work_account_();
    if (h === '取消' || h === '取消日時' || h === '取消した人') return '';
    var v = rec[h];
    return v == null ? '' : String(v);
  });
  sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  return id;
}

/* 指図書の段階（マーク・ダブルチェック・出荷済）を付ける（画面から）。
   同じ指図書・同じ段階に取消されていない記録があれば足さない（二度押し・ほかの端末で押されていた）。
   ダブルチェックはマークが済んでから。 */
function recordShipStep(req) {
  req = req || {};
  var key = String(req.key || '').trim();
  var step = String(req.step || '').trim();
  if (!/^\d{2}-\d+-\d+(\(\d+\))?$/.test(key)) throw new Error('指図書が不明です: ' + key);
  if (WORK_CONFIG.SHIP_STEPS.indexOf(step) < 0) throw new Error('段階が不明です: ' + step);
  var name = work_requireStaff_(req.name);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var dup = false;
  try {
    var idx = work_stepIndex_(work_readTable_(WORK_CONFIG.LOG_SHEET, WORK_CONFIG.LOG_HEADERS));
    if (step === 'ダブルチェック' && !idx['マーク'][key]) throw new Error('先にマークを済ませてください');
    if (idx[step][key]) dup = true;
    else work_append_({ 名前: name, 種類: step, 対象: key, 本数: req.qty || '', メモ: req.memo || '' });
  } finally { lock.releaseLock(); }
  var d = getShipProgress();
  d.dupSkipped = dup;
  return d;
}

/* 出荷済を付ける（画面から）。前もって出したときだけ押す */
function markShipped(req) {
  var r = {};
  Object.keys(req || {}).forEach(function (k) { r[k] = req[k]; });
  r.step = '出荷済';
  return recordShipStep(r);
}

/* 記録を取り消す（行は消さない） */
function cancelWorkRecord(req) {
  req = req || {};
  var id = String(req.id || '').trim();
  if (!id) throw new Error('記録が不明です');
  var name = work_requireStaff_(req.name);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = work_sheet_(WORK_CONFIG.LOG_SHEET, WORK_CONFIG.LOG_HEADERS);
    var rows = work_table_(sh.getDataRange().getValues());
    var r = rows.filter(function (x) { return x.記録ID === id; })[0];
    if (!r) throw new Error('記録が見つかりません');
    // ダブルチェックが付いたままマークだけ外すと、順番が崩れる
    if (r.種類 === 'マーク' && r.取消 !== '1' && work_stepIndex_(rows)['ダブルチェック'][r.対象]) {
      throw new Error('先にダブルチェックを取り消してください');
    }
    if (r.取消 !== '1') {
      var c = WORK_CONFIG.LOG_HEADERS.indexOf('取消') + 1;
      sh.getRange(r.__row, c, 1, 3).setValues([['1', work_now_(), name]]);
    }
  } finally { lock.releaseLock(); }
  return getShipProgress();
}

// ===== 出荷の進捗 =====

/* 「実績」シートの行 → 指図書1枚ずつ（純関数）。
   同じファイル名の指図書（依頼No-枝番(版)）が何行もあれば、取り込みの新しいほうを採る。
   from〜to は出荷希望日（'yyyy-MM-dd'）。 */
/* ★ 12/17 落合さん（配車表 12/18 4t④ の 11113 が「指図書まだ」なのに指図書がある）：出荷希望日の年が読み違えられていた（26-11113 が 2016-12-18）。
   ファイル名「出荷作業指図書_26.12.18_…」の日（10月からは出荷希望日と同じ）と年がちがう・日が空なら、ファイル名の日にする（純関数） */
function work_fixDate_(date, fileName) {
  var m = /_(\d{2})\.(\d{1,2})\.(\d{1,2})_/.exec(String(fileName || ''));
  if (!m) return date;
  var f = '20' + m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return !date || String(date).slice(0, 4) !== f.slice(0, 4) ? f : date;
}
function work_orders_(values, from, to) {
  var rows = work_table_(values);
  var by = {};
  /* ★ 12/16 出荷希望日が読めなかった版（26-70555 の版1 33本）は、同じ依頼No-枝番のいちばん新しく取り込んだ版の日にする
       （日が無いと数えず、配車表の 200本が 167本に見えていた） */
  var dayOf = {};
  rows.forEach(function (r) {
    var d = work_fixDate_(String(r.出荷希望日 || '').slice(0, 10), r.ファイル名);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !r.依頼No) return;
    var k = r.依頼No + '-' + (r.枝番 || '0'), at = work_minutes_(r.取込日時);
    if (!dayOf[k] || at >= dayOf[k].at) dayOf[k] = { d: d, at: at };
  });
  rows.forEach(function (r) {
    var date = work_fixDate_(String(r.出荷希望日 || '').slice(0, 10), r.ファイル名);
    if (!date && r.依頼No && dayOf[r.依頼No + '-' + (r.枝番 || '0')]) date = dayOf[r.依頼No + '-' + (r.枝番 || '0')].d;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < from || date > to) return;
    if (!r.依頼No) return;
    // ★ ファイル名に「(N)」が無い指図書は、版が 0 で入っている。名前と同じく「(0)」は付けない
    //   （付けるとチェックのコピーの名前「…-0_出荷先.pdf」と突き合わなくなる）
    var ver = Number(r.バージョン) || null;
    var key = r.依頼No + '-' + (r.枝番 || '0') + (ver ? '(' + ver + ')' : '');
    var cur = by[key];
    var at = work_minutes_(r.取込日時);
    // ★ 12/13 時が1桁（9:48）と2桁（16:52）を文字で比べると逆になるので、分にして比べる
    if (cur && cur.__at > at) return;
    by[key] = {
      key: key, no: r.依頼No, eda: Number(r.枝番) || 0, ver: ver,
      date: date, size: r.サイズ || '', qty: Number(r.数量) || 0, __raw: Number(r.数量) || 0,
      dest: r.出荷先名 || '', destCode: r.出荷先コード || '', addr: r.住所 || '',
      url: r.fileId ? 'https://drive.google.com/file/d/' + r.fileId + '/view' : null,
      pdfId: r.fileId || null,   // 元の指図書PDF（マークの写真照合の見本に使う）
      検算: String(r.検算 || ''),   // ★ 12/16 数量と容器番号の本数が合うか（不一致なら数量の読み違いのことがある：配車表の確認）
      __proc: work_procDay_(r.処理日, r.取込日時),
      __at: at, __pre: String(r.容器接頭辞 || '').trim(), __s: Number(r.容器No開始), __e: Number(r.容器No終了)
    };
  });
  var list = work_dropReissued_(Object.keys(by).map(function (k) { return by[k]; }));
  // ★ 12/13 出荷先名は、同じ出荷先コードのいちばんきれいな名前にそろえる（指図書の読み取りで崩れた名前を出さない）
  var names = work_destNames_(rows);
  var learned = work_learned_();
  list.forEach(function (o) {
    // ★ 12/14 容器番号の範囲（引当の案の当たり具合で使う）。読めない・本数と合わないものは付けない
    var w = o.__e - o.__s + 1;
    // ★ 12/22 落合さん「学習して」：検算が合わない指図書で、配車表と合って本数が分かったもの（26-11108 の 1→80）は、覚えた本数にする
    o.学習キー = work_learnKey_(o.key, o.__raw, o.__pre && o.__s > 0 && w >= 1 && w <= 2000 ? w : null);
    var L = o.検算 === '不一致' ? learned[o.学習キー] : null;
    if (L && L.qty > 0) { o.読み = o.qty; o.qty = L.qty; o.検算 = '学習済'; o.学習 = { qty: L.qty, at: L.at || '', from: L.from || '配車表' }; }
    delete o.__raw;
    o.範囲 = o.__pre && o.__s > 0 && w >= 1 && w <= Math.max(o.qty, 1) * 2 ? { p: o.__pre.toUpperCase(), a: o.__s, b: o.__e } : null;
    // ★ 12/22 容器番号の本数そのもの（数量の読み違い 26-11108「1」・容器番号 10201〜10280＝80本 を配車表の突き合わせで見分ける）
    o.番号本数 = o.__pre && o.__s > 0 && w >= 1 && w <= 2000 ? w : null;
    delete o.__at; delete o.__proc; delete o.__pre; delete o.__s; delete o.__e;
    var nm = work_destName_(names, o.destCode, o.addr);
    if (nm) { o.dest = nm; o.destClean = true; }
  });
  return list;
}

/* ★ 12/22 落合さん「学習して」：指図書の本数の覚え（スクリプトの設定に残す）。
   キーは 依頼No-枝番(版)・読んだ数量・容器番号の本数。指図書を読み直して数量が変われば、別のキーになって覚えは使われない。 */
var WORK_LEARN_PROP = 'qtyLearn1';
var WORK_LEARN_MAX = 500;
function work_learnKey_(key, rawQty, width) { return String(key) + '|' + (Number(rawQty) || 0) + '|' + (width == null ? '' : Number(width)); }
var work_learnMemo_ = null;
function work_learned_() {
  if (work_learnMemo_) return work_learnMemo_;
  var m = {};
  try { m = JSON.parse(PropertiesService.getScriptProperties().getProperty(WORK_LEARN_PROP) || '{}') || {}; } catch (e) { m = {}; }
  work_learnMemo_ = m;
  return m;
}
/* 覚えを足す（items: [{ k, qty, no, from }]）。同じキーで同じ本数なら何もしない。多すぎたら古いものから捨てる。→ 足した数 */
function work_saveLearned_(items) {
  var add = (items || []).filter(function (x) { return x && x.k && x.qty > 0; });
  if (!add.length) return 0;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 0;
  try {
    var props = PropertiesService.getScriptProperties(), m = {};
    try { m = JSON.parse(props.getProperty(WORK_LEARN_PROP) || '{}') || {}; } catch (e) { m = {}; }
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), n = 0;
    add.forEach(function (x) {
      if (m[x.k] && m[x.k].qty === x.qty) return;
      m[x.k] = { qty: x.qty, no: x.no || '', from: x.from || '配車表', at: now };
      n++;
    });
    if (!n) return 0;
    var ks = Object.keys(m);
    if (ks.length > WORK_LEARN_MAX) {
      ks.sort(function (a, b) { return String(m[a].at) < String(m[b].at) ? -1 : 1; });
      ks.slice(0, ks.length - WORK_LEARN_MAX).forEach(function (k) { delete m[k]; });
    }
    props.setProperty(WORK_LEARN_PROP, JSON.stringify(m));
    work_learnMemo_ = m;
    return n;
  } finally { lock.releaseLock(); }
}
/* ★ 12/16 落合さん「名前がおかしいのがある」：出荷先コードからきれいな名前が取れなかった指図書（コードも名前も読めず住所だけ、
   コードはあるが崩れた名前しか無い）は、振り分けが付けた写しのファイル名の出荷先（「大崎産業 貴志川」「アストモス都城」）を使う（純関数）。
   entries: ychk_entry_ の配列（dest つき）。orders: work_orders_ の結果（dest・destClean）。→ 直した数 */
function work_applyCopyNames_(orders, entries) {
  var m = {};
  (entries || []).forEach(function (e) { if (e && e.dest) m[e.orderNo + '-' + (Number(e.eda) || 0)] = e.dest; });
  var n = 0;
  (orders || []).forEach(function (o) {
    if (o.destClean) return;
    var d = m[o.no + '-' + (Number(o.eda) || 0)];
    if (d) { o.dest = d; o.destCopy = true; n++; }
  });
  return n;
}

/* ★ 12/17 落合さん「文字化けしてる」：きれいな名前も写しの名前も無く、指図書の読み取りで崩れた名前（「亻工又一(株)」「工口株式会社」）は
   出さずに「（名前が読めません）」にする（純関数）。元の字は destRaw に残す。住所はそのまま出る */
var WORK_NAME_UNREAD = '（名前が読めません）';
function work_hideGarbled_(orders) {
  var n = 0;
  (orders || []).forEach(function (o) {
    if (!o || o.destClean || o.destCopy || !o.dest) return;
    if (!WORK_NAME_SUSPECT.test(String(o.dest).replace(/\s+/g, ' ').trim())) return;
    o.destRaw = o.dest; o.dest = WORK_NAME_UNREAD; o.destUnread = true; n++;
  });
  return n;
}

/* 写しの一覧（50k・20k・30k、チェック前もチェック済も）。名前を引くためだけ。読めなければ [] */
function work_copyEntriesAll_() {
  var out = [];
  Object.keys(YCHK_CONFIG.SIZE_FOLDER).forEach(function (k) {
    try { out = out.concat(ychk_collect_(k).entries); } catch (e) { Logger.log('写しの一覧が読めない(' + k + '): ' + e); }
  });
  return out;
}

/* 指図書の読み取りで崩れやすい字（注音記号・部首・カタカナに似た漢字）。
   例「(株)小一厶工儿半一近畿 姫路七夕一」＝(株)ホームエネルギー近畿 姫路センター */
var WORK_NAME_SUSPECT = /[\u3100-\u312F\u2E80-\u2FDF厶夕书半乜礻弋艹廿仗玫几▽门艺术卜汁>”亻]|^工口|又一|七夕|七七|一ム|小一|本一|一工|工十一|二ク|少八|\(\(|\)\)|^\((?!株|有|同)|^.(\(株|株式会社)|^[^(（株有A-Za-zァ-ヶぁ-ん一-龠]/;

/* 出荷先コード → 名前（純関数）。rows は work_table_ の行（出荷先コード・出荷先名）。
   ★ 12/13 落合さん「もっと細かいところの作りをしっかりして」：受注に「(株)一ムエルル半一近畿 姫路セター」のような
     崩れた名前が出ていた。同じコードの名前のうち、崩れやすい字の無いものから選ぶ。
     点数＝字数＋2×log2(回数)。ほかの名前を含む長い名前は、その回数も足す
     （「ナ株式会社 三和基地」×6 より「シナネン株式会社 三和基地」、「…センタ」より「…センター」）。
     空白のちがいは同じ名前として数え、いちばん多い書き方で出す。きれいな名前が1つも無いコードは何もしない */
/* ★ 12/17 落合さん（受注：26-11216 が「ガスワン北関東 日光配送センター・愛媛県松山市」）：出荷先コードが同じでも別の出荷先のことがある
     （1774 は「エコ株式会社」愛媛県松山市 と「ガスワン北関東 日光配送センター」栃木県日光市）。コード＋都道府県ごとに名前を選ぶ。
     住所の無い指図書は、そのコードの都道府県が1つだけならその名前 */
function work_pref_(addr) {
  var m = /^\s*(東京都|北海道|(?:京都|大阪)府|.{2,3}?県)/.exec(String(addr || ''));
  return m ? m[1] : '';
}
function work_destName_(names, code, addr) {
  var c = String(code || '').trim(), p = work_pref_(addr);
  if (!c) return null;
  return names[c + '|' + p] || (!p ? names[c + '|*'] : null) || null;
}
function work_destNames_(rows) {
  var by = {}, prefs = {};
  (rows || []).forEach(function (r) {
    var c0 = String(r.出荷先コード || '').trim();
    var p = String(r.都道府県 || '').trim() || work_pref_(r.住所);
    if (c0 && p) { prefs[c0] = prefs[c0] || {}; prefs[c0][p] = true; }
  });
  (rows || []).forEach(function (r) {
    var c0 = String(r.出荷先コード || '').trim();
    var p = String(r.都道府県 || '').trim() || work_pref_(r.住所);
    // 住所の無い行は、そのコードの都道府県が1つだけならその都道府県の名前に入れる（きれいな名前は住所の無い行にもある）
    if (!p && c0 && prefs[c0]) { var ps0 = Object.keys(prefs[c0]); if (ps0.length === 1) p = ps0[0]; }
    var c = c0 ? c0 + '|' + p : '';
    var n = String(r.出荷先名 || '').replace(/產/g, '産').replace(/\s+/g, ' ').replace(/[\s\-－.．…・,、]+$/, '').trim();
    if (!c || !n || WORK_NAME_SUSPECT.test(n)) return;
    var k = n.replace(/\s+/g, '');
    var m = by[c] = by[c] || {};
    var e = m[k] = m[k] || { n: 0, forms: {} };
    e.n++; e.forms[n] = (e.forms[n] || 0) + 1;
  });
  var out = {};
  Object.keys(by).forEach(function (c) {
    var m = by[c], ks = Object.keys(m), best = null, bestScore = -1;
    ks.forEach(function (k) {
      var cnt = m[k].n;
      ks.forEach(function (j) { if (j !== k && k.indexOf(j) !== -1) cnt += m[j].n; });
      var score = k.length + 2 * Math.log(cnt) / Math.LN2;
      if (score > bestScore) { bestScore = score; best = k; }
    });
    var forms = m[best].forms, form = null;
    Object.keys(forms).forEach(function (f) { if (!form || forms[f] > forms[form]) form = f; });
    out[c] = form;
  });
  // 住所の無い指図書用：都道府県が1つ（空を除く）だけのコードはその名前
  Object.keys(out).forEach(function (k) {
    var c = k.split('|')[0], ps = Object.keys(prefs[c] || {});
    if (ps.length <= 1 && !out[c + '|*']) out[c + '|*'] = out[c + '|' + (ps[0] || '')] || out[k];
  });
  return out;
}

/* 発行日（処理日）。読めなかった行にはファイル名の日（取り込みより先の日）が入っているので '' にする（純関数。shipact_procDay_ と同じ） */
function work_procDay_(proc, importedAt) {
  var p = String(proc || '').slice(0, 10), at = String(importedAt || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(p) && !(at && p > at) ? p : '';
}

/* 取込日時 → 分（比べる用）。'2026-12-09 9:48:43' も '2026-12-09 16:52' も読む。読めなければ 0 */
function work_minutes_(s) {
  var m = /(\d{4})-(\d{1,2})-(\d{1,2})[ T]+(\d{1,2}):(\d{2})/.exec(String(s || ''));
  if (!m) return 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
}

/* ★ 12/13 落合さん「受注がおかしい」：指図書を出し直すと、同じ容器番号で新しい版（(9)(10)…）が来る。
   前の版も残っていて、本数が倍になり「一部出荷」のまま残っていた（例 26-30758：版1〜3 と 版9〜13 が同じ HEP89901〜90100）。
   同じ依頼No-枝番で、容器番号が重なる版があとから（20分より後に）取り込まれたら、前の版は出し直し前として外す（純関数）。
   容器番号が読めない・本数と合わない（読み違い）版は比べない */
function work_dropReissued_(orders) {
  var GAP = 20;
  var ok = function (o) {
    var w = o.__e - o.__s + 1;
    return o.__pre && isFinite(o.__s) && isFinite(o.__e) && o.__s > 0 && w >= 1 && w <= Math.max(o.qty, 1) * 2;
  };
  var g = {};
  orders.forEach(function (o) { var k = o.no + '-' + o.eda; (g[k] = g[k] || []).push(o); });
  var drop = {};
  Object.keys(g).forEach(function (k) {
    var os = g[k].filter(ok);
    os.forEach(function (o) {
      if (os.some(function (p) { return p !== o && p.__pre === o.__pre && p.__at - o.__at >= GAP && p.__s <= o.__e && o.__s <= p.__e; })) drop[o.key] = true;
    });
    /* ★ 12/16 落合さん（配車表 12/16 野村「20k 配車表 200・指図書 400」）：出し直しで容器番号ごと変わることもある。
         26-30811 は 12/10 に HXR18201〜18400、12/11 に HXR19101〜19300（どちらも 12/16・200本）で、両方を足して 400本になっていた。
         同じ依頼No-枝番・同じサイズで、あとから（20分より後に）・前の版の出荷日までに取り込まれた版があるとき、前の版は
           ・あとの版と本数が同じ（出荷希望日は同じか先に延びた。26-61156 は 12/16 → 12/18）か、
           ・前の版の容器番号を、あとから取り込まれた別の注文が使っている（26-70499 の HEP97434〜 は 26-70555 に移った）
         なら出し直し前として外す。あとから足された分（26-70409 の版4・14本）では前の版を外さない。 */
    g[k].forEach(function (o) {
      if (drop[o.key]) return;
      var end = work_minutes_(o.date + ' 23:59');
      /* ★ 12/23 落合さん（配車表 12/25 佐伯「指図書 50k 193」。本当は 200）：同じ日に出た分納 26-61180(1)〜(14) が2時間に分かれて取り込まれ、
           先に入った (11)〜(14) を、あとの 1本・4本 の版と「本数が同じ」で出し直し前と見なして外していた。
           出し直しなら発行日（処理日）が後になるので、どちらも読めていて後でなければ出し直しとは見ない */
      var later = g[k].filter(function (p) { return p !== o && p.__at - o.__at >= GAP && (!end || p.__at <= end) && String(p.size) === String(o.size) && !(o.__proc && p.__proc && p.__proc <= o.__proc); });
      if (!later.length) return;
      if (later.some(function (p) { return p.qty === o.qty && p.date >= o.date; })) { drop[o.key] = true; return; }
      if (ok(o) && orders.some(function (q) {
        return q.no !== o.no && ok(q) && q.__pre === o.__pre && q.__at - o.__at >= GAP && q.date >= o.date && q.__s <= o.__e && o.__s <= q.__e;
      })) drop[o.key] = true;
    });
  });
  return orders.filter(function (o) { return !drop[o.key]; });
}

/* チェックのコピー（ychk_entries_）を指図書に付ける（純関数） */
function work_attachCheck_(orders, entries) {
  var m = {};
  (entries || []).forEach(function (e) {
    m[e.orderNo + '-' + e.eda + (e.ver != null ? '(' + e.ver + ')' : '')] = e;
  });
  orders.forEach(function (o) {
    var e = m[o.key];
    o.check = e ? e.state : null;          // チェック前／チェック済／null（20kなどチェックの運用が無い）
    o.copyUrl = e ? e.url : null;
    o.fileId = e && e.state === YCHK_CONFIG.STATE_BEFORE ? e.fileId : null;  // 書き込みアプリで開く
  });
  return orders;
}

/* 段階を付けて日ごとにまとめる（純関数）。steps は work_stepIndex_ の結果。
   出荷希望日が今日か過ぎていれば、押した記録が無くても出荷済（auto）。 */
function work_progressDays_(orders, steps, todayKey) {
  var byDate = {};
  var rec = function (s) { return s ? { id: s.id, at: s.at, by: s.by } : null; };
  orders.forEach(function (o) {
    var s = steps['出荷済'][o.key];
    o.mark = rec(steps['マーク'][o.key]);
    o.dcheck = rec(steps['ダブルチェック'][o.key]);
    // 押した記録 → チェック済の作業指示一覧表（12/12）→ 出荷希望日の当日、の順
    o.shipped = s ? rec(s) : o.listShip ? { list: true, at: o.listShip.日 } : (o.date <= todayKey ? { auto: true, at: o.date } : null);
    // まだ済んでいないもの（マーク・ダブルチェック・チェック完了のどれか）
    o.pending = !o.mark || !o.dcheck || o.check === YCHK_CONFIG.STATE_BEFORE;
    (byDate[o.date] = byDate[o.date] || []).push(o);
  });
  return Object.keys(byDate).sort().map(function (date) {
    var items = byDate[date].sort(function (a, b) {
      return (a.size || '').localeCompare(b.size || '') || a.no.localeCompare(b.no) ||
        (a.eda - b.eda) || ((a.ver || 0) - (b.ver || 0));
    });
    var d = new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
    return {
      date: date, label: (d.getMonth() + 1) + '/' + d.getDate(), weekday: WORK_WEEKDAYS[d.getDay()],
      past: date < todayKey, today: date === todayKey,
      count: items.length, shippedN: items.filter(function (o) { return o.shipped; }).length,
      qty: items.reduce(function (a, o) { return a + o.qty; }, 0),
      // ★ 画面は本数で出す（10/26 落合さん：枚数ではなく本数）
      shippedQty: items.reduce(function (a, o) { return a + (o.shipped ? o.qty : 0); }, 0),
      checkBeforeQty: items.reduce(function (a, o) { return a + (o.check === YCHK_CONFIG.STATE_BEFORE ? o.qty : 0); }, 0),
      markQty: items.reduce(function (a, o) { return a + (o.mark ? o.qty : 0); }, 0),
      dcheckQty: items.reduce(function (a, o) { return a + (o.dcheck ? o.qty : 0); }, 0),
      pendingQty: items.reduce(function (a, o) { return a + (o.pending ? o.qty : 0); }, 0),
      items: items
    };
  });
}

function work_dayKey_(offset) {
  var d = new Date(Date.now() + (offset || 0) * 86400000);
  return Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy-MM-dd');
}

/* 重いほう（指図書の一覧とチェックの状態）。先読みで作っておく */
function getShipProgressBase(force) {
  return nc_cached_(WORK_CONFIG.BASE_CACHE, force === true, WORK_CONFIG.BASE_TTL, function () {
    var from = work_dayKey_(-WORK_CONFIG.PAST_DAYS), to = work_dayKey_(WORK_CONFIG.NEXT_DAYS);
    var orders = work_orders_(shipact_values_(), from, to);
    var entries = [];
    try { entries = ychk_entries_('50k'); } catch (e) { Logger.log('チェックの状態が読めない: ' + e); }
    /* ★ 12/4 落合さん「20kgのチェックも進捗に」：20kg・30kg は ◆チェック完了 にフォルダがあるときだけ
         （運用が無いのに付けると、全部「チェック前」で残る） */
    var nameEntries = entries.slice();
    ['20k', '30k'].forEach(function (k) {
      try { var c = ychk_collect_(k); nameEntries = nameEntries.concat(c.entries); if (c.used) entries = entries.concat(c.entries); }
      catch (e2) { Logger.log('チェックの状態が読めない(' + k + '): ' + e2); }
    });
    work_attachCheck_(orders, entries);
    work_applyCopyNames_(orders, nameEntries);   // ★ 12/16 崩れた・無い出荷先名は写しのファイル名から
    work_hideGarbled_(orders);   // ★ 12/17 それでも崩れた名前は出さない
    /* ★ 12/12 出荷実績：チェック済の作業指示一覧表で、その指図書の出荷希望日の一覧表に載っていれば出荷済み
         （指図書は版ごとに分かれるので、依頼No-枝番だけでなく日も合わせる） */
    try {
      var sd = getShipDone(false);
      // ★ 12/12 見直し：同じ日の版（(1)(2)…）に、その日の一覧表の本数を版の順に割り当てる（少しでも載ったら全部の版、をやめた）
      if (sd && !sd.error) {
        var grp = {};
        orders.forEach(function (o) { var kk = shpd_key_(o.no, o.eda) + '|' + shpd_size_(o.size) + '|' + o.date; (grp[kk] = grp[kk] || []).push(o); });
        Object.keys(grp).forEach(function (kk) {
          var os = grp[kk].sort(function (a, b) { return (a.ver || 0) - (b.ver || 0); });
          var left = shpd_onDate_(sd.index, os[0].no, os[0].eda, os[0].date, shpd_size_(os[0].size));
          os.forEach(function (o) {
            if (o.qty > 0 && left >= o.qty) { o.listShip = { 本数: o.qty, 日: o.date }; left -= o.qty; }
          });
        });
      }
    } catch (e3) { Logger.log('作業指示一覧表が読めない: ' + e3); }
    return { updated: work_now_(), from: from, to: to, orders: orders, error: null };
  });
}

/* 画面用：出荷の進捗。作業記録は毎回読み直す（押した直後に必ず反映されるように） */
function getShipProgress(force) {
  var data = { updated: work_now_(), today: work_dayKey_(0), days: [], error: null };
  try {
    var base = getShipProgressBase(force === true);
    if (base.error) { data.error = base.error; return data; }
    var orders = JSON.parse(JSON.stringify(base.orders || []));
    var steps = work_stepIndex_(work_readTable_(WORK_CONFIG.LOG_SHEET, WORK_CONFIG.LOG_HEADERS));
    data.days = work_progressDays_(orders, steps, data.today);
    data.from = base.from; data.to = base.to;
  } catch (e) {
    data.error = String(e && e.message || e);
    Logger.log('出荷の進捗でエラー: ' + data.error);
  }
  return data;
}

// ===== チェックの実績（記録の一覧） =====

/* 作業記録 → 画面に出す形（新しい順）（純関数）。from〜to は 'yyyy-MM-dd'（日時の日付で見る）。
   ★ 取り消した記録も消さずに「取消」として出す（いつ誰が押して、誰が取り消したかを残す）。 */
function work_logRows_(rows, from, to, kinds) {
  return rows.filter(function (r) {
    var day = String(r.日時 || '').slice(0, 10);
    return r.記録ID && day >= from && day <= to && (!kinds || kinds.indexOf(r.種類) >= 0);
  }).map(function (r) {
    return { id: r.記録ID, at: r.日時, name: r.名前, kind: r.種類, target: r.対象, qty: Number(r.本数) || 0,
             canceled: r.取消 === '1', canceledAt: r.取消日時 || '', canceledBy: r.取消した人 || '' };
  }).sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
}

/* 画面用：チェックの実績（10/26 落合さん「チェック実績を残したい」）。
   記録は作業記録シートにずっと残る（消さない）。ここは見るための一覧。既定は直近7日。 */
function getWorkLog(q) {
  q = q || {};
  var data = { from: q.from || work_dayKey_(-6), to: q.to || work_dayKey_(0), rows: [], sheetUrl: null, error: null };
  try {
    var rows = work_readTable_(WORK_CONFIG.LOG_SHEET, WORK_CONFIG.LOG_HEADERS);
    data.rows = work_logRows_(rows, data.from, data.to, q.all ? null : WORK_CONFIG.SHIP_STEPS);
    data.sheetUrl = yardGetSpreadsheet_().getUrl();
  } catch (e) {
    data.error = String(e && e.message || e);
  }
  return data;
}
