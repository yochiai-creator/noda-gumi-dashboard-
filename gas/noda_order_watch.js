/**
 * 野田組 業務ダッシュボード — 受注：注文の変化・希望日を過ぎた注文
 * ------------------------------------------------------------------
 * ★ 12/5 落合さん：受注（受注・在庫・出荷システムにする順番の5番目）で「注文の変化を知らせる」「希望日を過ぎた注文」。
 *   受注の登録は基幹のまま。アプリは受注出荷計画表（基幹が毎日出すPDF。まだ出荷していない注文の一覧）を読むだけ。
 *
 * ★ 希望日を過ぎた注文：全部の注文のうち、出荷希望日が今日より前で、まだ出荷済みになっていないもの（ordw_late_）。
 *     「今日」の画面と受注の画面は、この同じ数を出す。注文ごとに「なぜ残っているか」を付ける。
 *     指図書あり → 指図書の出荷希望日（先なら「指図書で日がずれた」、過ぎていれば「出荷済のはず」）、容器の保留・未受検
 *     指図書なし → 引当が足りない（数量 − 引当数）か、引当済で指図書待ちか。基幹の引当可能な在庫も添える
 *     計画表から消えた注文 → 指図書は出ているが、出荷の記録（一覧表・入力シート）が無い
 *   ★ 12/29 「処理に無駄やバグはない？」：前は計画表だけを見て、出荷済みの注文も「過ぎた」に数えていた。
 *     画面で使わなくなった 注文の変化・引当済みの一覧（ordw_changes_・ordw_assigned_）はやめた。
 *
 * ★ 12/12 落合さん「大口の注文をなくして全部の注文だして配車済み引当済みわかるよぉにして」：
 *   all … いちばん新しい計画表のLP容器の注文ぜんぶ。引当数と、配車表（トラック運行スケジュール）に依頼Noが書いてあるか。
 *   配車表の行き先の欄は「茨城県筑西市 栃木県佐野市」の次の日に「←30802 30786」のように、その便で運ぶ注文の
 *   依頼No（下5けた）が書いてある（12/14週の実物で計画表と突き合わせて確かめた）。「70472→ 静岡県浜松市」のように前に書くこともある。
 *   ← は左の日（出した日）、→ は右の日、↑↓ はその日として、依頼Noごとに 出す日・トラック を引く（ordw_dispatchNos_）。
 *   住所だけで依頼Noが書いていない便はつながない（同じ市に何件も注文があるので、推定で配車済みにはしない）。
 *
 * 40分キャッシュ（鍵は ORDW_CACHE_KEY。形を変えたら番号を上げる。先読みが30分おきに作り直す）。名前の衝突に注意：内部関数はすべて ordw_ 接頭辞。
 */

var ORDW_CONFIG = { SASHIZU_PAST_DAYS: 14 };

/* 注文の鍵（純関数）。依頼No-枝番とサイズ。
   ★ 12/12 落合さん「これ新しいわけじゃないよな？」：前は品名を丸ごと鍵にしていた。計画表のPDFの並びで
     O.No.（「26-123-0G」）が品名にくっついたり、品名が次の行に回ったりして、同じ注文（26-61117 など）が
     日によって別の鍵になり「新しい」に出ていた。品名からはサイズだけ取る（同じ依頼No・枝番に品名ちがいが
     あるのはサイズちがいのとき） */
function ordw_key_(o) {
  return String(o.orderNo || '') + '-' + String(o.eda == null ? '' : Number(o.eda)) + '|' + (shpd_size_(o.name) || '');
}

/* 出荷先の欄（「ガスワン   柏崎充填所  新潟県柏崎市東長浜町  有 …」）を名前と住所に分ける（純関数）。
   住所は都道府県で始まるか「…市」で始まる最初の語。名前はその前の語を空白1つでつないだもの */
function ordw_place_(full, fallback) {
  var w = String(full || '').replace(/\u3000/g, ' ').trim().split(/\s+/);
  for (var i = 1; i < w.length; i++) {
    if (/^(北海道|東京都|大阪府|京都府|\S{2,3}県)/.test(w[i]) || /^\S{1,4}市/.test(w[i])) {
      return { name: w.slice(0, i).join(' '), addr: w[i] };
    }
  }
  return { name: fallback || w[0] || '', addr: '' };
}

/* 配車表の依頼No（純関数）。values: シートの値（行×列）、blocks: dgrid_findBlocks_ の週ブロック、
   readTrucks: dgrid_readTrucks_。→ { '30802': [{ 日: '2026-12-14', 車: '10ｔ平 金田' }] }（下5けた → 出す日の早い順） */
function ordw_dispatchNos_(values, blocks, readTrucks) {
  var out = {};
  (blocks || []).forEach(function (b, bi) {
    readTrucks(values, b).forEach(function (t) {
      var row = values[t.row] || [];
      var truck = String(t.truck || '').replace(/\s+/g, ' ').trim();
      b.days.forEach(function (d, i) {
        var text = String(row[d.col] == null ? '' : row[d.col]).trim();
        if (!dgrid_isOrderNoOnly_(text)) return;
        var nos = text.match(/\d{5}/g);
        if (!nos) return;
        // ← は左の日に出した便の注文、→ は右の日に出す便の注文
        var day = d;
        // ★ 週の最初の列の「←」は、前の週の最後の日（金曜）に出した便
        if (text.indexOf('←') !== -1) { if (i > 0) day = b.days[i - 1]; else if (bi > 0 && blocks[bi - 1].days.length) day = blocks[bi - 1].days[blocks[bi - 1].days.length - 1]; }
        else if (text.indexOf('→') !== -1) { if (i < b.days.length - 1) day = b.days[i + 1]; }
        nos.forEach(function (n) {
          var list = out[n] = out[n] || [];
          if (list.some(function (x) { return x.日 === day.date && x.車 === truck; })) return;
          list.push({ 日: day.date, 車: truck });
        });
      });
    });
  });
  Object.keys(out).forEach(function (n) { out[n].sort(function (a, b) { return a.日 < b.日 ? -1 : a.日 > b.日 ? 1 : 0; }); });
  return out;
}

/* 計画表の注文ぜんぶ（純関数）。disp: ordw_dispatchNos_ の結果（読めなければ null）。希望日の早い順。
   prev: 1つ前の計画表の注文（あれば、前に無かった注文に 新しい: true。12/12「新しい注文のタブ増やして」） */
function ordw_all_(cur, disp, prev, shipIdx, after) {
  var P = null;
  if (prev) { P = {}; prev.forEach(function (o) { P[ordw_key_(o)] = true; }); }
  var out = (cur || []).map(function (o) {
    var pl = ordw_place_(o.full, o.dest);
    var no5 = String(o.orderNo || '').split('-').pop();
    var v = { 依頼No: o.orderNo, 枝番: o.eda == null ? '' : String(o.eda), サイズ: shpd_size_(o.name) || '', 機種: alp_orderType_(o.name),
              出荷先: pl.name || o.dest || '', 住所: pl.addr, 本数: Number(o.qty) || 0, 引当数: Number(o.assigned) || 0,
              希望日: srdy_date_(o.date) };
    if (disp && disp[no5]) v.配車 = disp[no5].slice(0, 3);
    if (P && !P[ordw_key_(o)]) v.新しい = true;
    // ★ 12/12 チェック済の作業指示一覧表に載っていれば出荷済み（足りなければ一部）。noda_ship_done.js
    // ★ 12/12 見直し：サイズを合わせ、計画表の日付より後の一覧表だけ数える（計画表に残っている＝その日までは出ていない）
    var sh = shipIdx ? shpd_state_(shipIdx, o.orderNo, o.eda, o.qty, shpd_size_(o.name), after) : null;
    if (sh) v.出荷 = sh;
    return v;
  });
  return out.sort(ordw_byDate_);
}

/* 全部の注文の並び：希望日 → 依頼No → 枝番 */
function ordw_byDate_(a, b) {
  return a.希望日 < b.希望日 ? -1 : a.希望日 > b.希望日 ? 1 : (a.依頼No < b.依頼No ? -1 : a.依頼No > b.依頼No ? 1 : (Number(a.枝番) || 0) - (Number(b.枝番) || 0));
}

/* ★ 12/12 落合さん「2もやる」：計画表から消えた注文（作業指示が出た＝指図書がある）も全部の注文に残す（純関数）。
   sz: work_orders_ の指図書（1枚ずつ・版ごと）、cur: いまの計画表の注文（同じ依頼No-枝番は計画表のほうを出す）。
   依頼No-枝番＋出荷希望日で1行（同じ日の版は足す）。指図書が出ている＝引当済みとして 引当数＝本数。
   出荷済み：その日の一覧表に本数ぶん載った、または 依頼No-枝番の一覧表の合計が指図書の合計以上（日がずれて出したとき）。
   その日の一覧表に少しだけ載っていれば一部出荷 */
function ordw_instructed_(sz, cur, disp, shipIdx, fromDate, prev) {
  var inPlan = {};
  (cur || []).forEach(function (o) { inPlan[shpd_key_(o.orderNo, o.eda)] = true; });
  /* ★ 12/17 「文字化けしてる」：指図書の名前が読めないとき（work_hideGarbled_）は、前の日の計画表の出荷先、
       作業指示一覧表の「マーク名称 出荷先」の順に使う（どちらも文字の崩れが無い） */
  var planName = {};
  (prev || []).forEach(function (o) { var pl = ordw_place_(o.full, o.dest); if (pl.name || o.dest) planName[shpd_key_(o.orderNo, o.eda)] = pl.name || o.dest; });
  // ★ 12/12 見直し：依頼No-枝番＋サイズ＋日で1行（50kg と 20kg を足さない）
  var g = {}, keys = [];
  (sz || []).forEach(function (o) {
    var size = shpd_size_(o.size);
    if (!size) return;
    if (!(Number(o.qty) > 0)) return;   // ★ 12/13 本数0の指図書（26-61173 など）は注文として出さない
    var k = shpd_key_(o.no, o.eda);
    if (inPlan[k]) return;
    var gk = k + '|' + size + '|' + o.date;
    var v = g[gk];
    if (!v) {
      v = g[gk] = { 依頼No: o.no, 枝番: String(Number(o.eda) || 0), サイズ: size, 出荷先: o.dest || '', 住所: o.addr || '',
                    本数: 0, 引当数: 0, 希望日: o.date, 指図書: true, __k: k };
      keys.push(gk);
      var no5 = String(o.no).split('-').pop();
      if (disp && disp[no5]) v.配車 = disp[no5].slice(0, 3);
    }
    v.本数 += Number(o.qty) || 0;
    v.引当数 = v.本数;
  });
  if (shipIdx) {
    // 同じ依頼No-枝番・サイズの指図書に、一覧表の本数を割り当てる（分納を次の回まで出荷済みにしない）
    var bySz = {};
    keys.forEach(function (gk) { var v = g[gk], kk = v.__k + '|' + v.サイズ; (bySz[kk] = bySz[kk] || []).push(v); });
    Object.keys(bySz).forEach(function (kk) {
      var vs = bySz[kk], e = shipIdx[vs[0].__k];
      if (!e) return;
      var got = shpd_allocate_(vs.map(function (v) { return { date: v.希望日, qty: v.本数 }; }), shpd_rows_(e, vs[0].サイズ, null));
      vs.forEach(function (v, i) {
        var a = got[i];
        if (!(a.本数 > 0)) return;
        if (v.本数 > 0 && a.本数 >= v.本数) {
          v.出荷 = { 済: true, 本数: a.本数, 日: a.日 };
          // ★ 出荷済みは作業指示一覧表を正とする：名前は一覧表の「マーク名称 出荷先」（指図書の出荷先名は空・化けがある）
          if (e.名前) v.出荷先 = e.名前;
        } else {
          v.出荷 = { 済: false, 本数: a.本数, 日: a.日 };
        }
      });
    });
  }
  keys.forEach(function (gk) {
    var v = g[gk];
    if (v.出荷先 && v.出荷先 !== WORK_NAME_UNREAD) return;
    var e = shipIdx && shipIdx[v.__k];
    var nm = planName[v.__k] || (e && e.名前) || '';
    if (nm) v.出荷先 = nm;
  });
  return keys.map(function (gk) { var v = g[gk]; delete v.__k; return v; })
    .filter(function (v) { return !fromDate || v.希望日 >= fromDate; });
}

/* 配車表を読む（今週の2週前〜5週先）。行き先の欄だけ要るので、トラックの行（34行目）まで */
function ordw_readDispatch_() {
  var read = dgrid_read_(), values = read.values;   // ★ 12/30 1回の実行で1度だけ読む
  if (!read.src.sheet) throw new Error('配車表のシートが読めません');
  var blocks = dgrid_findBlocks_(values);
  if (!blocks.length) throw new Error('配車表の週が見つかりません');
  var at = dgrid_todayBlockIndex_(blocks);
  return ordw_dispatchNos_(values, blocks.slice(Math.max(0, at - 2), at + 6), dgrid_readTrucks_);
}

function ordw_md_(d) { var s = String(d || ''); return s ? Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)) : ''; }

/* 希望日を過ぎた注文と理由（純関数）。
   ships: 依頼No → [{date, 番号の範囲…}]、ready: 依頼No → srdy_orderCheck_ の1件、stock: サイズ → 基幹の引当可能 */
function ordw_overdue_(cur, today, ships, ready, stock) {
  var out = [];
  (cur || []).forEach(function (o) {
    var day = srdy_date_(o.date);
    if (!day || day >= today) return;
    var qty = Number(o.qty) || 0, asg = Number(o.assigned) || 0, size = srdy_size_(o.name) || '';
    var v = { 鍵: ordw_key_(o), 依頼No: o.orderNo, 枝番: o.eda == null ? '' : String(o.eda), 品名: o.name, サイズ: size, 出荷先: o.dest || '',
              本数: qty, 引当数: asg, 希望日: day, 遅れ: ordw_days_(day, today), 理由: [], 種類: '' };
    var sd = ships && ships[o.orderNo];
    if (sd) {
      if (sd >= today) { v.種類 = '指図書で日がずれた'; v.理由.push('指図書の出荷希望日 ' + ordw_md_(sd)); }
      else { v.種類 = '出荷済のはず'; v.理由.push('指図書 ' + ordw_md_(sd) + ' で出荷済のはず（計画表に残っている）'); }
      var r = ready && ready[o.orderNo];
      if (r && r.保留) v.理由.push('容器に保留 ' + r.保留 + '本');
      if (r && r.未受検) v.理由.push('容器に未受検 ' + r.未受検 + '本');
    } else if (asg < qty) {
      var left = qty - asg, have = size && stock ? (stock[size] || 0) : null;
      v.種類 = '引当が足りない';
      v.理由.push('未引当 ' + left + '本' + (have != null ? '（基幹の' + size + '引当可能 ' + have + '本' + (have < left ? '・足りない' : '') + '）' : ''));
    } else {
      v.種類 = '指図書待ち';
      v.理由.push('引当済・指図書がまだ');
    }
    out.push(v);
  });
  var rank = { 引当が足りない: 0, 指図書待ち: 1, 指図書で日がずれた: 2, 出荷済のはず: 3 };
  return out.sort(function (a, b) { return (rank[a.種類] - rank[b.種類]) || (a.希望日 < b.希望日 ? -1 : a.希望日 > b.希望日 ? 1 : 0); });
}

/* まだ出していない本数（純関数） */
function ordw_left_(o) { return Math.max(0, (Number(o.本数) || 0) - (o.出荷 ? o.出荷.本数 : 0)); }

/* 全部の注文のうち、希望日を過ぎてまだ出ていないものに 遅れ: { 日数, 種類, 理由 } を付ける（純関数。all を書き換えて件数を返す）。
   overdue: ordw_overdue_ の結果。known: 出荷の記録が全部読めたか。読めていないときは、計画表から消えた注文
   （ふだんは出荷済みになっているはずのもの）まで「過ぎた」に入れない */
function ordw_late_(all, overdue, today, known) {
  var why = {}, c = { 過ぎた: 0, 過ぎた本数: 0, 過ぎた不足: 0 };
  (overdue || []).forEach(function (v) { why[v.鍵] = v; });
  (all || []).forEach(function (o) {
    if (!o.希望日 || o.希望日 >= today || (o.出荷 && o.出荷.済)) return;
    if (o.指図書 && !known) return;
    var v = why[o.依頼No + '-' + (o.枝番 === '' ? '' : Number(o.枝番)) + '|' + o.サイズ];
    o.遅れ = { 日数: ordw_days_(o.希望日, today), 種類: o.指図書 ? '出荷の記録なし' : v ? v.種類 : '',
               理由: o.指図書 ? '指図書は出ているが、出荷の記録がない' : v ? v.理由.join('・') : '' };
    c.過ぎた++; c.過ぎた本数 += ordw_left_(o);
    if (o.遅れ.種類 === '引当が足りない') c.過ぎた不足++;
  });
  return c;
}

function ordw_days_(from, to) {
  var p = function (s) { var x = String(s).split('-').map(Number); return Date.UTC(x[0], x[1] - 1, x[2]); };
  return Math.round((p(to) - p(from)) / 86400000);
}

/* 画面から */
var ORDW_CACHE_KEY = 'orderWatch17';   // 配車表（noda_dispatch_grid.js）も作り置きを読む
function getOrderWatch(force) {
  if (!force) { var hit = nc_peek_(ORDW_CACHE_KEY); if (hit) return hit; }
  var data = (function () {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    var out = { error: null, today: today, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
                file: '', prevFile: '', all: [], dispatchOk: false, shipDoneOk: false, shipDoneLast: '', counts: {}, notes: [] };
    try {
      var files = nc_lap_('計画表の一覧', function () { return ord_getSortedFiles_(ORDER_CONFIG.FOLDER_ID); });
      if (!files.length) throw new Error('受注出荷計画表が見つかりません');
      out.file = files[0].file.getName();
      var cur = ord_getLpOrdersForFile_(files[0].file);
      // 指図書：依頼No → 出荷希望日（いちばん遅いもの）
      var idx = shipact_index_(), shipNos = {};
      (idx.ranges || []).concat(Object.keys(idx.byOrder || {}).map(function (k) { return idx.byOrder[k]; })).forEach(function (r) {
        if (!r || !r.no || !r.date) return;
        if (!shipNos[r.no] || shipNos[r.no] < r.date) shipNos[r.no] = r.date;
      });
      var prevOrders = null;
      if (files.length >= 2) {
        out.prevFile = files[1].file.getName();
        prevOrders = ord_getLpOrdersForFile_(files[1].file);
      }
      var stock = {};
      try {
        recon_kikanRows_(nc_lap_('在庫CSV', function () { return inv_readCsv_(inv_getLatestCsv_(INV_CONFIG.FOLDER_ID)); })).forEach(function (k) {
          if (!k.仕様) stock[k.size] = (stock[k.size] || 0) + (k.本数 || 0);
        });
      } catch (e1) { stock = null; out.notes.push('在庫照会CSVが読めませんでした'); }
      var ready = {}, lotsAll = null;
      try {
        lotsAll = nc_lap_('生産ロット', function () { return hold_readLots_(); });
        srdy_orderCheck_(idx.ranges || [], lotsAll, '0000-00-00', '9999-12-31').forEach(function (g) {
          var r = ready[g.依頼No] = ready[g.依頼No] || { 保留: 0, 未受検: 0 };
          r.保留 += g.保留; r.未受検 += g.未受検;
        });
      } catch (e2) { out.notes.push('容器の準備が読めませんでした'); }
      var overdue = ordw_overdue_(cur, today, shipNos, ready, stock);
      var disp = null;
      try { disp = ordw_readDispatch_(); out.dispatchOk = true; }
      catch (e4) { out.notes.push('配車表が読めませんでした（配車済みは出せません）'); }
      var shipDone = null, szAll = null;
      try {
        // ★ 12/29 「読み直す」では出荷済みも読み直す（前は最大30分前の控えのままだった）。先読みで作ったばかりなら使う
        shipDone = nc_lap_('出荷の一覧表', function () { return getShipDone(!!force && !shpd_isNew_()); });
        if (shipDone.error) { out.notes.push('作業指示一覧表が読めませんでした（出荷済みは出せません）'); shipDone = null; }
        else { out.shipDoneOk = true; out.shipPartial = !!shipDone.partial; out.shipDoneLast = shipDone.files.length ? shipDone.files[0].date : ''; (shipDone.notes || []).forEach(function (n) { out.notes.push(n); }); }
      } catch (e5) { out.notes.push('作業指示一覧表が読めませんでした（出荷済みは出せません）'); }
      var planDate = (function (m) { return m ? '20' + m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : ''; })(/受注出荷計画表\((\d+)\.(\d+)\.(\d+)受注終了分\)/.exec(out.file));
      out.all = ordw_all_(cur, disp, prevOrders, shipDone && shipDone.index, planDate);
      // ★ 12/12 計画表から消えた注文も（指図書がある・出荷希望日が2週間前から先）
      try {
        // 割り当ては一覧表を読む範囲（今月と前の2か月）の指図書で行い、出すのは2週間前から先
        var sz = szAll = work_orders_(shipact_values_(), shpd_oldest_(new Date()), '9999-12-31');
        try { work_applyCopyNames_(sz, work_copyEntriesAll_()); } catch (eN) { /* 名前は元のまま */ }   // ★ 12/16
        work_hideGarbled_(sz);   // ★ 12/17 「文字化けしてる」
        var ins = ordw_instructed_(sz, cur, disp, shipDone && shipDone.index, dgrid_shiftDate_(today, -ORDW_CONFIG.SASHIZU_PAST_DAYS), prevOrders);
        out.all = out.all.concat(ins).sort(ordw_byDate_);
        out.counts.指図書 = ins.length;
        out.sashizuFrom = dgrid_shiftDate_(today, -ORDW_CONFIG.SASHIZU_PAST_DAYS);
      } catch (e6) { out.notes.push('指図書が読めませんでした（計画表から消えた注文は出せません）'); }
      // ★ 12/13 引当の案（若い番号から・書かない）。配車済みで未出荷の計画表の注文に。noda_alloc_plan.js
      try { if (lotsAll) out.引当案 = alp_attach_(out.all, lotsAll); }
      catch (e7) { out.notes.push('引当の案を作れませんでした'); }
      // ★ 12/14 案を記録し、あとで出た指図書の番号とどれだけ合うか（noda_alloc_check.js）
      try { if (out.引当案 && szAll) out.引当案.当たり = nc_lap_('引当の案の記録', function () { return alc_run_(out.all, szAll, today); }); }
      catch (e8) { out.notes.push('引当の案の当たり具合を出せませんでした'); }
      out.allNew = !!prevOrders;   // 新しい注文の印を付けた版
      out.counts.全部 = out.all.length;
      var late = ordw_late_(out.all, overdue, today, out.shipDoneOk && !out.shipPartial);
      Object.keys(late).forEach(function (k) { out.counts[k] = late[k]; });
      out.form = 17;   // 画面が古い形を覚えていたら読み直す目印（AO_FORM とそろえる）
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  })();
  // ★ 12/12 見直し：作業指示一覧表を読み終わっていないときは5分だけ置く（40分おくと、その間ずっと出荷済みが欠ける）
  var floor = NC_TTL_FLOOR_SEC;
  if (data && data.shipPartial) NC_TTL_FLOOR_SEC = 0;
  try { nc_put_(ORDW_CACHE_KEY, data, data && data.shipPartial ? 300 : 2400); } finally { NC_TTL_FLOOR_SEC = floor; }
  if (data) data.cached = false;
  return data;
}
