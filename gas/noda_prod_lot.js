/**
 * 野田組 業務ダッシュボード — 生産ロットの流れ（未受検 → 受検済 → 入庫済 → 出荷済）
 * ------------------------------------------------------------------
 * ★ 何をするものか
 *   当日生産した容器を「どの番号から何本作ったか」で登録し、
 *   検査・入庫・出荷の進み具合を追えるようにする。
 *     未受検      … 作ったが検査がまだ
 *     受検済      … 検査は通ったが、まだ置場に入れていない
 *     入庫済      … 置場に入れた（＝野外置場の実績数に入っている）
 *     出荷済      … 指図書が出て、出て行った
 *
 * ★ 出荷は人が押さない
 *   指図書（出荷実績シート）には容器Noの開始・終了が入っている。
 *   入庫済ロットの番号範囲と重なったぶんを自動で「出荷済」にして、
 *   置場の実績数からも引く。押し忘れで数字がずれるのを防ぐため。
 *
 * ★ 二重に引かない
 *   照合は毎時走る（harvestDailyData）。ロットごとに「もう何本引いたか」を持ち、
 *   前回からの差ぶんだけ置場から引く。何度走らせても結果は同じ。
 *
 * ★ 入込場への持ち出しも自動（2026/10/27 落合さん「野外置き場に入れて行くから自動にしたい」）
 *   入込場マップの区画には容器番号の範囲がある。ロットの番号と重なったら、その容器は
 *   野外置場から入込場へ出たので、ロットの置場から引き、作業記録に「持ち出し」を残す。
 *   入込場に入った容器が後で指図書に載っても二重に引かないよう、置場から引いた本数は
 *   「指図書 ∪ 入込場」の重なり（同じ容器は1回）で数え、列「置場から引いた本数」に持つ。
 *   （この列が空の古い行は、出荷済本数ぶんを引いてあるとみなす）
 *   区画は接頭辞を持たないので、サイズ（50k区画↔50kg、20k区画↔20kg）と番号で当てる。
 *   引いた本数は戻さない（区画が出荷で空になっても、置場には戻ってこないため）。
 *
 * ★ 野外置場の数字は「今そこに物理的に何本あるか」
 *   置場に置いた時点（登録時）で足す。受検が済むのを待たない。現場は作って
 *   すぐ置くので、待つと画面の数字と実物がずれる。
 *   つまり野外置場の実績には未受検のものも入っている。「出せる在庫」は
 *   状態（未受検／受検済／入庫済）のほうで見る。
 *
 * ★ 置場の数字は1か所で持つ
 *   増減は yardUpdateLocation() を通す。置場容量シートが正で、変更履歴にも残る。
 *   このシートは「流れ」だけを持ち、在庫数は持たない。
 *
 * ★ 足したか足していないかの決まり
 *   「置場番号が入っている＝その置場に本数ぶん足してある」。この1本の決まりで
 *   二重に足す・引き忘れるを防ぐ。置場番号を書き換えるときは必ず前の置場から
 *   引いてから新しい置場に足す。
 *
 * 名前の衝突に注意：GASは全ファイルが同一グローバルスコープなので、
 * このファイルの内部関数はすべて lot_ 接頭辞にしてある。
 */

var LOT_CONFIG = {
  SHEET: '生産ロット',
  HEADERS: ['ロットID', '生産日', '機種コード', '機種名', 'サイズ',
            '容器接頭辞', '容器No開始', '容器No終了', '本数',
            '状態', '受検日', '入庫日', '置場番号', '置場名', '出荷済本数', '出荷日', '依頼No',
            '備考', '登録者', '登録日時', '更新日時',
            // ★ 後から足した列（2026/10/27）。前の列の並びは変えない（古い行がずれるため）
            '入込場持ち出し本数', '置場から引いた本数',
            // ★ 11/2 落合さん「出荷された番号は在庫から消して」：指図書・入込場に出た番号を除いた、まだ置場にある番号
            //   （例 82101-82230,82300-82500）。空なら全部残っている。照合のたびに書き直す
            '残りの番号',
            // ★ 12/2 引当（指図書は出たが、出荷希望日がまだ先。実物はまだ置場にある）。照合のたびに書き直す
            //   引当本数・引当の番号（例 87301-87400）・引当の依頼（例 26-30797（12/04））
            '引当本数', '引当の番号', '引当の依頼',
            // ★ 12/3 保留（落合さん「品質不良で保留」HEP84701〜87100）。理由と日。空なら保留でない。
            //   実物は置場にあるので置場の本数はそのまま。基幹では在庫（引当可能）から外れる
            '保留', '保留日'],
  // 流れは4つだけ。増やすと現場が迷う。
  STATES: ['未受検', '受検済', '入庫済', '出荷済'],
  /* 「取消」は流れの続きではなく、打ち間違えた行の打ち消し。
     行は消さずに残す。消すと、置場の数字がなぜ動いたのか後から辿れない。 */
  CANCELLED: '取消',
  /* 置場容量シートの実績列。サイズと対応させる。
     ★ 置場容量シートは20/30/50の3列しか無い。2K・5K・8K・10Kはここに無く、
       置場の在庫数には足さない（無い列に足せない）。流れだけ追う。 */
  SIZE_KEY: { '20kg': 'a20', '30kg': 'a30', '50kg': 'a50' },
  MAX_LOT: 5000,  // 1ロットの上限。桁を間違えた入力を弾く
  /* 入込場マップとの照合（自動の持ち出し）を始めた日。これより前に生産したロットは当てない。
     ★ 9/17 に試しに入れたロット（20kg HXP54401〜55000・資材倉庫）があり、マップの番号と
       たまたま重なると、実物と関係なく置場から引いてしまうため。 */
  YARD_FROM: '2026-10-27'
};

// ===== 公開関数：ロット一覧（画面用） =====
function getProdLots(state, limit) {
  var out = {
    updated: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
    lots: [], totals: null, error: null
  };
  try {
    var all = lot_readAll_(), left = nc_peek_(HOLD_CONFIG.CACHE) || {};
    all.forEach(function (l) { if (l.保留 && left[l.ロットID] != null) l.保留残 = left[l.ロットID]; });   // 先読みが数えた、まだ保留の本数（noda_hold.js）
    out.totals = lot_totals_(all);
    var want = String(state || '').trim();
    /* 打ち消した行は既定では出さない。画面に残すと本数を数え間違える。
       「取消」でしぼれば見られる（履歴として消さずに残してある）。 */
    var rows = want ? all.filter(function (r) { return r.状態 === want; })
                    : all.filter(function (r) { return r.状態 !== LOT_CONFIG.CANCELLED; });
    // 新しい順（生産日→ロットID）
    rows.sort(function (a, b) {
      if (a.生産日 !== b.生産日) return a.生産日 < b.生産日 ? 1 : -1;
      return a.ロットID < b.ロットID ? 1 : -1;
    });
    out.lots = limit ? rows.slice(0, limit) : rows;
    // 置場の中身（敷地図・置場の一覧で出す）。件数で切らない（古いロットも置場に残っているため）
    out.inYard = lot_inYard_(all);
    // まだ置いていない 20kg のバラ（件数で切らない。まとめて置くボタン用。11/3）
    out.baraWaiting = lot_baraWaiting_(all);
  } catch (err) {
    out.error = String(err);
    Logger.log('生産ロットの取得でエラー: ' + String(err));
  }
  return out;
}

/* 置場にまだ残っているロット（純関数）。2026/11/01 落合さん「野外置場の所をもっとちゃんと」：
   置場を押したら、どのロット（容器番号）が何本残っているかを見せる。
   ★ 残り＝本数−置場から引いた本数（指図書と入込場マップで引いたぶん）。
     その列が空の古い行は出荷済本数ぶん引いてあるとみなす（matchProdLotsWithOrders と同じ決まり）。
   ★ 取消・置場番号なし・残り0は出さない。サイズが置場容量シートに無いもの（2K等）は
     counted:false（置場の本数には入っていない）を付けて出す。 */
function lot_inYard_(list) {
  var out = [];
  (list || []).forEach(function (r) {
    if (r.状態 === LOT_CONFIG.CANCELLED || r.置場番号 === '' || r.置場番号 == null) return;
    var used = r.置場から引いた本数 == null ? r.出荷済本数 : r.置場から引いた本数;
    var left = r.本数 - (Number(used) || 0);
    if (left <= 0) return;
    out.push({ id: r.ロットID, no: String(r.置場番号), size: r.サイズ, name: r.機種名, day: r.生産日,
               state: r.状態, pre: r.容器接頭辞, from: r.容器No開始, to: r.容器No終了,
               n: r.本数, left: left, counted: !!LOT_CONFIG.SIZE_KEY[r.サイズ], rest: r.残りの番号 || '' });
  });
  // 古い順（先に出すべきものが上）
  out.sort(function (a, b) {
    if (a.day !== b.day) return a.day < b.day ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return out;
}

/* まだ置場に置いていない 20kg のバラ（重量転記から自動でできた28本の側）（純関数）。古い順 */
function lot_baraWaiting_(list) {
  return (list || []).filter(function (r) {
    return (r.状態 === '未受検' || r.状態 === '受検済') && !r.置場番号 && /バラ/.test(String(r.備考 || ''));
  }).map(function (r) {
    return { id: r.ロットID, day: r.生産日, pre: r.容器接頭辞, from: r.容器No開始, to: r.容器No終了, n: r.本数, state: r.状態 };
  }).sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : (a.id < b.id ? -1 : 1); });
}

// ===== 公開関数：まだ置いていない 20kg のバラをまとめて置く（11/3 落合さん「20kgバラの入力が細かくてダルい」） =====
/* ids … ロットID の配列（空ならまだ置いていないバラ全部）、locationNo … 置場番号。1件ずつ placeProdLot と同じに置く */
function placeBaraLots(ids, locationNo) {
  var out = { ok: true, 置いた: 0, 本数: 0, error: null };
  try {
    var want = (ids || []).map(String);
    var list = lot_baraWaiting_(lot_readAll_()).filter(function (x) { return !want.length || want.indexOf(String(x.id)) >= 0; });
    for (var i = 0; i < list.length; i++) {
      // ★ 11/14〜 置くだけ（未受検・受検済のまま）。入庫済は受検のあと「◯◯ に入庫」で（落合さんの流れ：生産・未受検（置き場に置く）→ 受検済・未入庫 → 入庫済）
      var r = placeProdLot(list[i].id, locationNo);
      if (r && r.ok === false) { out.ok = false; out.error = r.error; break; }
      out.置いた++; out.本数 += Number(r && r.本数) || 0;
    }
  } catch (err) {
    out.ok = false; out.error = String(err);
  }
  return out;
}

/* 状態ごとの本数をまとめる（純関数）。
   ★ 出荷済は「今もある数」ではないので、本数ではなく件数と当月ぶんを出す。 */
function lot_totals_(list) {
  var t = { 未受検: 0, 受検済: 0, 入庫済: 0, 出荷済今月: 0, 件数: 0 };
  var thisMonth = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM');
  list.forEach(function (r) {
    if (r.状態 === LOT_CONFIG.CANCELLED) return;   // 打ち消した行は数えない
    t.件数++;
    var nokori = r.本数 - r.出荷済本数;
    if (r.状態 === '未受検') t.未受検 += nokori;
    else if (r.状態 === '受検済') t.受検済 += nokori;
    else if (r.状態 === '入庫済') t.入庫済 += nokori;
    if (r.出荷済本数 > 0 && String(r.出荷日).substring(0, 7) === thisMonth) {
      t.出荷済今月 += r.出荷済本数;
    }
  });
  return t;
}

// ===== 公開関数：当日生産分を登録する =====
/**
 * @param {Object} lot { 生産日, 機種コード, 接頭辞, 開始, 終了, 備考 }
 *   ★ 本数は開始〜終了から出す。人に数えさせると必ずずれる。
 *   ★ 品名とサイズは機種マスタから引く。手で打たせると表記がぶれて集計が合わない。
 */
function addProdLot(lot) {
  try {
    var v = lot_validate_(lot || {}, lot_typeMap_());
    if (v.error) return { ok: false, error: v.error };

    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var sheet = lot_sheet_();
      // 番号の重なりを見る。同じ容器を二重に登録すると在庫が二重になる。
      var dup = lot_findOverlap_(lot_readAll_(), v.接頭辞, v.開始, v.終了);
      if (dup) {
        return { ok: false, error: '容器番号が既に登録されています（' + dup.ロットID + ' / ' +
                 dup.容器接頭辞 + dup.容器No開始 + '〜' + dup.容器No終了 + '）' };
      }
      /* ★ 置場は作った時点で入れる。現場は作ってすぐ置場に置くので、
           受検が済むまで置場が分からない状態にすると、実物と帳簿がずれる。
           ただし野外置場の実績数に足すのは入庫のときのまま。
           未受検のものを在庫に混ぜるとダブるため。 */
      var loc = null;
      if (v.置場番号) {
        loc = lot_findLocation_(v.置場番号);
        if (!loc) return { ok: false, error: '置場「' + v.置場番号 + '」が見つかりません' };
      }
      var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      var id = lot_newId_(sheet);
      sheet.appendRow([id, v.生産日, v.機種コード, v.機種名, v.サイズ,
                       v.接頭辞, v.開始, v.終了, v.本数,
                       '未受検', '', '', loc ? loc.no : '', loc ? loc.name : '',
                       0, '', '', v.備考,
                       lot_user_(), now, now]);

      /* ★ 置いた時点で野外置場の実績に足す。受検を待たない。
           先に行を作ってから足す。足せなかったときは置場だけ消して、
           「置場番号が入っている＝足してある」を崩さない。 */
      var 反映 = false;
      if (loc) {
        var mv = lot_yardMove_(loc.no, v.サイズ, v.本数);
        if (mv.error) {
          var found = lot_findRow_(id);
          if (found) {
            lot_writeRow_(found.rowNo, function (row, H) {
              row[H['置場番号']] = ''; row[H['置場名']] = '';
            });
          }
          return { ok: false, error: mv.error };
        }
        反映 = mv.反映;
        // ★ 作業記録にも「入庫」として残す（在庫の入出庫の一覧に出す。2026/10/26）
        if (反映 && typeof wstock_logFromLot_ === 'function') {
          wstock_logFromLot_('入庫', { サイズ: v.サイズ, ロットID: id }, null, loc, v.本数, 'ロット ' + id + ' を置いた（生産の流れ）');
        }
      }
      return { ok: true, error: null, id: id, 本数: v.本数, 機種名: v.機種名,
               置場: loc ? loc.name : '', 在庫に反映: 反映 };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('生産ロットの登録でエラー: ' + String(err));
    return { ok: false, error: String(err) };
  }
}

/* 入力を確かめて、数えた本数を返す（純関数）。
   @param types 機種コード → { 品名, サイズ } のマップ */
function lot_validate_(lot, types) {
  var d = String(lot.生産日 || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { error: '生産日を入れてください（2026-09-17の形）' };

  var code = String(lot.機種コード || '').trim();
  var t = types && types[code];
  if (!t) return { error: '機種を選んでください' };

  var pre = String(lot.接頭辞 || '').trim().toUpperCase();
  if (!/^[A-Z]{2,4}$/.test(pre)) return { error: '容器番号の記号（HEPなど）を入れてください' };

  var a = String(lot.開始 || '').trim(), b = String(lot.終了 || '').trim();
  if (!/^\d{1,6}$/.test(a) || !/^\d{1,6}$/.test(b)) {
    return { error: '容器番号は数字で入れてください（HEP54401 なら 54401）' };
  }
  var na = Number(a), nb = Number(b);
  if (nb < na) return { error: '終わりの番号が始まりより小さくなっています' };
  var n = nb - na + 1;
  if (n > LOT_CONFIG.MAX_LOT) {
    return { error: '本数が ' + n + ' 本になります。番号の桁を確かめてください' };
  }
  // 桁数は入力に合わせて揃える（HEP54401 と HEP054401 を混ぜない）
  var keta = Math.max(a.length, b.length);
  var pad = function (x) { var s = String(x); while (s.length < keta) s = '0' + s; return s; };
  return { 生産日: d, 機種コード: code, 機種名: t.品名, サイズ: t.サイズ || '',
           接頭辞: pre, 開始: pad(na), 終了: pad(nb), 本数: n,
           置場番号: String(lot.置場 == null ? '' : lot.置場).trim(),
           備考: String(lot.備考 || '').trim(), error: null };
}

/* 機種マスタを「コード → {品名, サイズ}」の形で引く。 */
function lot_typeMap_() {
  var map = {};
  var r = getContainerTypes();
  (r.types || []).forEach(function (t) {
    map[String(t.コード)] = { 品名: t.品名, サイズ: t.サイズ, 分類: t.分類 };
  });
  return map;
}

/* 番号が重なっているロットを探す（純関数）。接頭辞が同じものだけ見る。 */
function lot_findOverlap_(list, pre, a, b) {
  var na = Number(a), nb = Number(b);
  for (var i = 0; i < list.length; i++) {
    var r = list[i];
    if (r.状態 === LOT_CONFIG.CANCELLED) continue;   // 打ち消した番号は空きに戻す
    if (r.容器接頭辞 !== pre) continue;
    var ra = Number(r.容器No開始), rb = Number(r.容器No終了);
    if (na <= rb && ra <= nb) return r;
  }
  return null;
}

// ===== 公開関数：検査が通った =====
function markLotInspected(id) {
  return lot_setState_(id, '未受検', '受検済', function (row, H, now) {
    row[H['受検日']] = now.substring(0, 10);
  });
}

// ===== 公開関数：置場に入れた（入庫） =====
/**
 * ★ ここで置場の実績数に足す。足すのは yardUpdateLocation() を通すので、
 *   置場容量シートが正のまま、変更履歴にも残る。
 */
function stockInLot(id, locationNo) {
  try {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var found = lot_findRow_(id);
      if (!found) return { ok: false, error: 'ロット「' + id + '」が見つかりません' };
      if (found.lot.状態 !== '受検済') {
        return { ok: false, error: '受検済のロットだけ入庫できます（今は「' + found.lot.状態 + '」）' };
      }
      /* ★ 置場は登録のときに入っているのが普通。入庫で選び直すのは
           置き場所を変えたときだけ。毎回選ばせると押し間違いが増える。 */
      var no = String(locationNo || '').trim() || String(found.lot.置場番号 || '').trim();
      if (!no) return { ok: false, error: '置場を選んでください' };
      var loc = lot_findLocation_(no);
      if (!loc) return { ok: false, error: '置場「' + no + '」が見つかりません' };
      /* ★ 置場に置いた時点で既に足してある。入庫でもう一度足すと二重になる。
           ここで動かすのは置き場所が変わったときだけ。 */
      var prev = String(found.lot.置場番号 || '').trim();
      var qty = found.lot.本数 - found.lot.出荷済本数;
      var 反映 = false;
      if (prev !== String(loc.no)) {
        if (prev) {
          var back = lot_yardMove_(prev, found.lot.サイズ, -qty);
          if (back.error) return { ok: false, error: back.error };
        }
        var fwd = lot_yardMove_(loc.no, found.lot.サイズ, qty);
        if (fwd.error) {
          // 新しい置場に足せなかったら、元の置場に戻してから断る
          if (prev) lot_yardMove_(prev, found.lot.サイズ, qty);
          return { ok: false, error: fwd.error };
        }
        反映 = fwd.反映;
        // ★ 作業記録にも残す。前の置場があれば「移動」、無ければここで初めて置いたので「入庫」
        if (反映 && typeof wstock_logFromLot_ === 'function') {
          wstock_logFromLot_(prev ? '移動' : '入庫', found.lot, prev ? lot_findLocation_(prev) : null, loc, qty,
            'ロット ' + id + (prev ? ' の置き場所を変えた' : ' を置いた') + '（生産の流れ）');
        }
      } else {
        反映 = !!LOT_CONFIG.SIZE_KEY[found.lot.サイズ];
      }
      var add = qty;

      var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      lot_writeRow_(found.rowNo, function (row, H) {
        row[H['状態']] = '入庫済';
        row[H['入庫日']] = now.substring(0, 10);
        row[H['置場番号']] = loc.no;
        row[H['置場名']] = loc.name;
        row[H['更新日時']] = now;
      });
      return { ok: true, error: null, 置場: loc.name, 本数: add, 在庫に反映: 反映 };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('入庫でエラー: ' + String(err));
    return { ok: false, error: String(err) };
  }
}

// ===== 公開関数：置場に置く（受検の前でも） =====
/**
 * ★ 2026/11/01〜 重量転記アプリで量った容器は、ロットが自動で（置場なしの未受検で）できる。
 *   現場は置場を選ぶだけ。選んだ時点でその置場の本数に足す（登録のときに置場を選んだのと同じ）。
 *   もう置場があるロットなら、前の置場から引いて新しい置場に足す（置き場所を変えた）。
 *   入庫済・出荷済・取消は、ここでは動かさない（入庫済の置き場所は在庫の動きの「移動」で）。
 */
function placeProdLot(id, locationNo) {
  try {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var found = lot_findRow_(id);
      if (!found) return { ok: false, error: 'ロット「' + id + '」が見つかりません' };
      var lot = found.lot;
      if (lot.状態 !== '未受検' && lot.状態 !== '受検済') {
        return { ok: false, error: '未受検・受検済のロットだけ置けます（今は「' + lot.状態 + '」）' };
      }
      var loc = lot_findLocation_(String(locationNo || '').trim());
      if (!loc) return { ok: false, error: '置場を選んでください' };
      var prev = String(lot.置場番号 || '').trim();
      if (prev === String(loc.no)) return { ok: true, error: null, 置場: loc.name, 本数: 0, 在庫に反映: false };
      var qty = lot.本数 - (lot.置場から引いた本数 == null ? lot.出荷済本数 : lot.置場から引いた本数);
      if (prev) {
        var back = lot_yardMove_(prev, lot.サイズ, -qty);
        if (back.error) return { ok: false, error: back.error };
      }
      var fwd = lot_yardMove_(loc.no, lot.サイズ, qty);
      if (fwd.error) {
        if (prev) lot_yardMove_(prev, lot.サイズ, qty);
        return { ok: false, error: fwd.error };
      }
      if (fwd.反映 && typeof wstock_logFromLot_ === 'function') {
        wstock_logFromLot_(prev ? '移動' : '入庫', lot, prev ? lot_findLocation_(prev) : null, loc, qty,
          'ロット ' + id + (prev ? ' の置き場所を変えた' : ' を置いた') + '（生産の流れ）');
      }
      var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      lot_writeRow_(found.rowNo, function (row, H) {
        row[H['置場番号']] = loc.no;
        row[H['置場名']] = loc.name;
        row[H['更新日時']] = now;
      });
      return { ok: true, error: null, 置場: loc.name, 本数: qty, 在庫に反映: fwd.反映 };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('置場に置くでエラー: ' + String(err));
    return { ok: false, error: String(err) };
  }
}

// ===== 公開関数：打ち間違えたロットを取り消す =====
/**
 * ★ なぜ要るのか
 *   番号や本数を打ち間違えたロットを直す手段が無いと、置場の実績数が
 *   間違ったまま残り、現場が画面を信じなくなる。
 * ★ 行は消さない
 *   状態を「取消」にするだけ。消すと、置場の数字がなぜ動いたのか辿れない。
 * ★ 入庫済なら置場から引き戻す
 *   入庫のときに足したぶんをそのまま戻す。yardUpdateLocation() を通すので
 *   変更履歴にも残る。
 * ★ 指図書に当たったロットは取り消さない
 *   既に出荷された容器を「無かったこと」にはできない。理由を返して断る。
 */
/* 画面から：ロットを保留にする／保留を解く。reason が空なら解く。
   ★ 12/3 落合さん「品質不良で保留」。置場の本数は変えない（実物は置場にある） */
function setLotHold(id, reason) {
  try {
    var why = String(reason == null ? '' : reason).trim().slice(0, 40);
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var found = lot_findRow_(id);
      if (!found) return { ok: false, error: 'ロット「' + id + '」が見つかりません' };
      if (found.lot.状態 === LOT_CONFIG.CANCELLED) return { ok: false, error: '取り消したロットです' };
      var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      var who = (typeof lot_user_ === 'function' ? lot_user_() : '') || '';
      lot_writeRow_(found.rowNo, function (row, H) {
        row[H['保留']] = why;
        row[H['保留日']] = why ? now.slice(0, 10) : '';
        row[H['備考']] = (String(row[H['備考']] || '') + ' ').trim() + (why ? '【保留 ' + now + ' ' + why + (who ? ' ' + who : '') + '】' : '【保留を解く ' + now + (who ? ' ' + who : '') + '】');
        row[H['更新日時']] = now;
      });
      return { ok: true, error: null, 保留: why };
    } finally {
      lock.releaseLock();
    }
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function cancelProdLot(id, reason) {
  try {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var found = lot_findRow_(id);
      if (!found) return { ok: false, error: 'ロット「' + id + '」が見つかりません' };
      var lot = found.lot;
      if (lot.状態 === LOT_CONFIG.CANCELLED) {
        return { ok: false, error: 'このロットは既に取り消してあります' };
      }
      if (lot.出荷済本数 > 0) {
        return { ok: false, error: '指図書（' + lot.依頼No + '）で ' + lot.出荷済本数 +
                 '本が出荷済です。出た容器は取り消せません。' };
      }

      /* ★ 置場番号が入っていれば、状態によらず足してある（置いた時点で足すため）。
           未受検のまま取り消す場合も引き戻さないと置場の数字が残ってしまう。 */
      var 戻し = 0, 置場 = '';
      if (lot.置場番号) {
        var mv = lot_yardMove_(lot.置場番号, lot.サイズ, -lot.本数);
        if (mv.error) return { ok: false, error: mv.error };
        if (mv.反映) { 戻し = lot.本数; 置場 = mv.name; }
      }

      var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      var why = String(reason || '').trim();
      lot_writeRow_(found.rowNo, function (row, H) {
        row[H['状態']] = LOT_CONFIG.CANCELLED;
        row[H['備考']] = (String(row[H['備考']] || '') + ' ').trim() +
                         '【取消 ' + now + (why ? ' ' + why : '') + '】';
        row[H['更新日時']] = now;
      });
      return { ok: true, error: null, 戻した本数: 戻し, 置場: 置場 };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('ロットの取消でエラー: ' + String(err));
    return { ok: false, error: String(err) };
  }
}

// ===== 公開関数：指図書と突き合わせて出荷済にする（夜間の取込から） =====
/**
 * ★ 人が押さない。指図書の容器No範囲と、入庫済ロットの番号範囲が重なったぶんを
 *   自動で引く。押し忘れで数字がずれるのを防ぐため。
 * ★ 何度走らせても同じ結果になる（ロットごとに「もう何本引いたか」を持つ）。
 */
/* ★ 2026/11/14 落合さん「入庫ではなく生産・未入庫だよ」「出荷していない分を全部」：
     自動ロット（重量転記から）で、まだ出荷していない入庫済を、生産・未受検／受検済・未入庫に戻す（作った日から2営業日で分ける）。
   置場（置き場に置いた所）と置場の本数はそのまま。
     一度だけ（スクリプトプロパティ LOT_REVERT_PROP）。毎時の取込（harvestDailyData）から呼ぶ。
   どれをどれだけ戻すか（純関数）→ [{ id, no, size, sub }] */
var LOT_REVERT_PROP = 'lot.revert1114.done';
function lot_planRevert_(lots, autoWho) {
  return (lots || []).filter(function (l) {
    return l.状態 === '入庫済' && String(l.登録者 || '') === autoWho;
  }).map(function (l) {
    var out = l.置場から引いた本数 == null ? (Number(l.出荷済本数) || 0) : (Number(l.置場から引いた本数) || 0);
    return { id: l.ロットID, no: String(l.置場番号 || ''), size: l.サイズ, sub: Math.max(0, (Number(l.本数) || 0) - out) };
  });
}
function lot_revertAutoStockIn_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(LOT_REVERT_PROP)) return { skipped: 'もう戻した' };
  var who = (typeof WLOG_CONFIG !== 'undefined' && WLOG_CONFIG.AUTO_WHO) || '（自動：重量転記）';
  var plan = lot_planRevert_(lot_readAll_(), who);
  var out = { 戻した: 0, 引いた本数: 0, error: null, 明細: [] };
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    plan.forEach(function (p) {
      try {
        var found = lot_findRow_(p.id);
        if (!found || found.lot.状態 !== '入庫済') return;
        // ★ 11/14「成績表メール → 生産・未受検（置き場に置く）→（2営業日後）受検済・未入庫 → 入庫済」：
        //   置場には置いてある（置き場に置くのは受検の前）ので、置場と置場の本数はそのまま。状態だけ戻す
        var 引いた = 0;
        // 11/14「２営業日後に受検を受けるから受検済になる」：作った日から2営業日たっていなければ生産・未受検に
        var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
        var due = typeof wlog_addBizDays_ === 'function' ? wlog_addBizDays_(String(found.lot.生産日 || ''), 2) : '';   // 生産日から2営業日
        var st = due && due > today ? '未受検' : '受検済';
        lot_writeRow_(found.rowNo, function (row, H) {
          row[H['状態']] = st;
          if (st === '未受検') row[H['受検日']] = '';
          row[H['入庫日']] = '';
          row[H['備考']] = String(row[H['備考']] || '') + '。11/14 入庫を取り消して' + (st === '未受検' ? '生産・未受検' : '受検済・未入庫') + 'に戻した（置場 ' + (p.no || 'なし') + ' はそのまま）';
          row[H['更新日時']] = now;
        });
        out.戻した++; out.引いた本数 += 引いた;
        out.明細.push({ id: p.id, 置場: p.no, 引いた: 引いた });
      } catch (e) { out.error = String(e && e.message || e); }
    });
  } finally {
    lock.releaseLock();
  }
  if (!out.error) props.setProperty(LOT_REVERT_PROP, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm') + ' ' + out.戻した + '件');
  Logger.log('自動ロットの入庫を戻した: ' + JSON.stringify(out));
  return out;
}

/* ★ 12/2 引当と出荷を分ける（落合さん了承「指図書が出たら、実物は出荷希望日にトラックで出ていく」）：
     指図書は出荷希望日の1週間ほど前に出る。今までは指図書が出た時点で出荷済にして置場から引いていたので、
     置場の本数が実物より先に減っていた。基幹の在庫照会（引当可能数）も指図書が出た分は外れる。
     → 出荷希望日が今日より先の指図書は「引当」：置場からは引かず、引当本数・引当の番号・引当の依頼に書く。
       出荷希望日が今日以前（日付の無いものも）になったら出荷：今までどおり置場から引いて出荷済にする。
     ★ 未受検のロットも指図書と照合する（基幹は受検前から引き当てる。50kg の HEP89201〜 など）。
     ★ 一度だけ、先の日付の指図書で引いてしまっていたぶんを置場に戻す（lot_reserveRepair_。プロパティ LOT_RESERVE_PROP）。 */
var LOT_RESERVE_PROP = 'lot.reserve1202.done';

function matchProdLotsWithOrders() {
  var out = { 照合: 0, 出荷済: 0, 引いた本数: 0, 持ち出し: 0, 引当: 0, 戻した: 0, error: null, 明細: [] };
  try {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    var idx = shipact_index_();
    var split = lot_splitShips_(lot_shipRanges_(idx), today);
    var ships = split.past, future = split.future;
    var yards = [];
    try { yards = lot_yardRanges_(); } catch (e) { Logger.log('入込場マップが読めないので持ち出しは見ない: ' + e); }
    if (ships.length === 0 && future.length === 0 && yards.length === 0) return out;
    var props = PropertiesService.getScriptProperties();
    var repair = !props.getProperty(LOT_RESERVE_PROP);

    /* 照合するのは 未受検・受検済・入庫済。出荷済でも出荷日が今日より先のもの（前のやり方で先に出荷済にしたもの）は見直す */
    var lots = lot_readAll_().filter(function (r) {
      return r.状態 === '入庫済' || r.状態 === '受検済' || r.状態 === '未受検' ||
             (r.状態 === '出荷済' && String(r.出荷日 || '') > today);
    });
    for (var i = 0; i < lots.length; i++) {
      var lot = lots[i];
      out.照合++;
      var yh = String(lot.生産日 || '') >= LOT_CONFIG.YARD_FROM ? lot_yardMatch_(lot, yards) : { spans: [], 累計: 0, pos: [] };
      var outSpans = lot_shipSpans_(lot, ships).concat(yh.spans);
      var res = lot_reserveOf_(lot, future, outSpans);
      var prevOut = lot.置場から引いた本数 == null ? lot.出荷済本数 : lot.置場から引いた本数;
      // ★ 前のやり方で、先の日付の指図書のぶんまで置場から引いていたら戻す（一度だけ・出荷済の見直しは毎回）
      if ((repair && res.本数 > 0) || lot.状態 === '出荷済') {
        var rr = lot_reserveRepair_(lot, ships, outSpans, res, prevOut);
        if (rr.error) { out.error = rr.error; continue; }
        if (rr.戻した) { out.戻した += rr.戻した; out.明細.push({ id: lot.ロットID, 戻した: rr.戻した, 置場: lot.置場名 }); }
        lot = rr.lot;
        prevOut = lot.置場から引いた本数 == null ? lot.出荷済本数 : lot.置場から引いた本数;
      }
      if (res.本数 !== lot.引当本数 || res.番号 !== lot.引当の番号 || res.依頼 !== lot.引当の依頼) lot_writeReserve_(lot.ロットID, res);
      if (res.本数 > 0) out.引当++;
      var hit = lot_matchOne_(lot, ships);
      var outCov = lot_union_(lot, outSpans);
      // まだ置場にある番号（出た番号を除く。引当はまだ置場にある）。変わったときだけ書く
      var rest = lot_restText_(lot, outSpans);
      if (rest !== lot.残りの番号) lot_writeRest_(lot.ロットID, rest);
      if (hit.本数 <= 0 && outCov <= prevOut && yh.累計 <= lot.入込場持ち出し本数) continue;
      var r = lot_applyOut_(lot, hit, yh, outCov);
      if (r.error) { out.error = r.error; continue; }
      out.引いた本数 += r.引いた;
      if (r.持ち出し) out.持ち出し += r.持ち出し;
      if (r.出荷済) out.出荷済++;
      out.明細.push({ id: lot.ロットID, 本数: r.引いた, 依頼No: hit.依頼No, 入込場: yh.pos.join(','), 置場: lot.置場名 });
    }
    if (repair && !out.error) props.setProperty(LOT_RESERVE_PROP, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm') + ' 戻した' + out.戻した + '本');
  } catch (err) {
    out.error = String(err);
    Logger.log('指図書・入込場との照合でエラー: ' + String(err));
  }
  return out;
}

/* 指図書を、出荷希望日が今日以前（出荷）と今日より先（引当）に分ける（純関数）。日付の無いものは出荷 */
function lot_splitShips_(ships, today) {
  var past = [], future = [];
  (ships || []).forEach(function (s) { (s.date && String(s.date) > today ? future : past).push(s); });
  return { past: past, future: future };
}

/* ロットの番号に切って、重なりをまとめた範囲（純関数） */
function lot_spanList_(lot, spans) {
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  var list = (spans || []).map(function (sp) { return [Math.max(a, sp[0]), Math.min(b, sp[1])]; })
    .filter(function (sp) { return sp[1] >= sp[0]; }).sort(function (x, y) { return x[0] - y[0]; });
  var out = [];
  list.forEach(function (sp) {
    var last = out[out.length - 1];
    if (last && sp[0] <= last[1] + 1) { if (sp[1] > last[1]) last[1] = sp[1]; } else out.push([sp[0], sp[1]]);
  });
  return out;
}
/* A から B を除いた範囲（純関数。どちらもまとめた範囲） */
function lot_spanMinus_(A, B) {
  var out = [];
  (A || []).forEach(function (sp) {
    var cur = [[sp[0], sp[1]]];
    (B || []).forEach(function (x) {
      var next = [];
      cur.forEach(function (c) {
        if (x[1] < c[0] || x[0] > c[1]) { next.push(c); return; }
        if (x[0] > c[0]) next.push([c[0], x[0] - 1]);
        if (x[1] < c[1]) next.push([x[1] + 1, c[1]]);
      });
      cur = next;
    });
    out = out.concat(cur);
  });
  return out;
}
function lot_spanCount_(list) { return (list || []).reduce(function (n, sp) { return n + sp[1] - sp[0] + 1; }, 0); }

/* ロットの引当（純関数）：先の日付の指図書に載っていて、まだ出ていない番号。
   → { 本数, 番号: '87301-87400', 依頼: '26-30797（12/04）,…', spans } */
function lot_reserveOf_(lot, future, outSpans) {
  var pre = String(lot.容器接頭辞).toUpperCase();
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  var mine = (future || []).filter(function (s) { return s.prefix === pre && Math.min(b, s.b) >= Math.max(a, s.a); });
  var spans = lot_spanMinus_(lot_spanList_(lot, mine.map(function (s) { return [s.a, s.b]; })), lot_spanList_(lot, outSpans));
  var n = Math.min(lot_spanCount_(spans), Number(lot.本数) || 0);
  var seen = {}, nos = [];
  mine.slice().sort(function (x, y) { return String(x.date) < String(y.date) ? -1 : 1; }).forEach(function (s) {
    if (seen[s.no]) return;
    // 出ていない番号に重なる指図書だけ
    if (!spans.some(function (sp) { return Math.min(sp[1], s.b) >= Math.max(sp[0], s.a); })) return;
    seen[s.no] = 1;
    var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(s.date || ''));
    nos.push(s.no + (m ? '（' + m[1] + '/' + m[2] + '）' : ''));
  });
  return { 本数: n, 番号: n ? spans.map(function (sp) { return sp[0] + '-' + sp[1]; }).join(',') : '', 依頼: n ? nos.join(',') : '', spans: spans };
}

function lot_writeReserve_(id, res) {
  try {
    var found = lot_findRow_(id);
    if (!found) return;
    lot_writeRow_(found.rowNo, function (row, H) { row[H['引当本数']] = res.本数 || ''; row[H['引当の番号']] = res.番号 || ''; row[H['引当の依頼']] = res.依頼 || ''; });
  } catch (e) { Logger.log('引当を書けませんでした（' + id + '）: ' + e); }
}

/* 前のやり方で、先の日付の指図書のぶんまで出荷済にして置場から引いていたロットを直す。
   置場から引いた本数のうち、引当（まだ出ていない）のぶんを置場に戻す。出荷済本数は出荷した指図書だけで数え直す。
   出荷済にしていたが、まだ全部は出ていなければ、状態を戻す（受検日があれば受検済、入庫日もあれば入庫済、無ければ未受検）。 */
function lot_reserveRepair_(lot, ships, outSpans, res, prevOut) {
  var plan = lot_reservePlan_(lot, lot_matchOne_(Object.assign({}, lot, { 出荷済本数: 0 }), ships).累計, lot_union_(lot, outSpans), res, prevOut);
  if (!plan.change) return { error: null, 戻した: 0, lot: lot };
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var found = lot_findRow_(lot.ロットID);
    if (!found) return { error: 'ロット「' + lot.ロットID + '」が見つかりません' };
    var cur = found.lot;
    var 戻した = 0;
    var key = LOT_CONFIG.SIZE_KEY[cur.サイズ];
    if (plan.戻す > 0 && key && cur.置場番号) {
      var loc = lot_findLocation_(cur.置場番号);
      if (loc) {
        var r = lot_moveYard_(loc, key, plan.戻す);
        if (r.error) return { error: r.error };
        戻した = plan.戻す;
        if (typeof wstock_logFromLot_ === 'function') {
          try { wstock_logFromLot_('戻し', cur, null, loc, 戻した, 'ロット ' + cur.ロットID + ' は指図書（' + res.依頼 + '）の出荷日がまだ先なので置場に戻した（12/2 引当と出荷を分けた）', '（自動：引当の見直し）'); } catch (eLog) {}
        }
      }
    }
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    lot_writeRow_(found.rowNo, function (row, H) {
      row[H['置場から引いた本数']] = plan.引いた本数;
      row[H['出荷済本数']] = plan.出荷済本数;
      if (plan.状態) { row[H['状態']] = plan.状態; row[H['出荷日']] = ''; row[H['依頼No']] = ''; }
      row[H['更新日時']] = now;
    });
    var next = Object.assign({}, cur, { 置場から引いた本数: plan.引いた本数, 出荷済本数: plan.出荷済本数 });
    if (plan.状態) { next.状態 = plan.状態; next.出荷日 = ''; next.依頼No = ''; }
    return { error: null, 戻した: 戻した, lot: next };
  } finally {
    lock.releaseLock();
  }
}

/* 直し方を決める（純関数）。shipCov = 出荷した指図書の重なり、outCov = 出荷＋入込場の重なり */
function lot_reservePlan_(lot, shipCov, outCov, res, prevOut) {
  var 戻す = Math.max(0, Math.min(res.本数, prevOut - outCov));
  var 引いた本数 = prevOut - 戻す;
  var 出荷済本数 = Math.min(lot.出荷済本数, shipCov);
  var 状態 = '';
  if (lot.状態 === '出荷済' && Math.max(出荷済本数, outCov) < lot.本数) {
    状態 = lot.受検日 ? (lot.入庫日 ? '入庫済' : '受検済') : '未受検';
  }
  var change = 戻す > 0 || 出荷済本数 !== lot.出荷済本数 || !!状態;
  return { change: change, 戻す: 戻す, 引いた本数: 引いた本数, 出荷済本数: 出荷済本数, 状態: 状態 };
}

/* 入込場マップの区画の容器番号の範囲（純関数）。raw は getYardMapUpdatesBothWithOrderText の結果。
   埋まっている区画だけ。空き（-99〜0 など）や幅がありえない範囲は使わない。 */
function lot_yardRangesFrom_(raw) {
  var out = [];
  var SIZE = { '50k': '50kg', '20k': '20kg' };
  Object.keys(SIZE).forEach(function (k) {
    ((raw && raw[k]) || []).forEach(function (b) {
      if (!b || !b.found || b.kind !== 'fill') return;
      var a = Number(b.rangeStart), z = Number(b.rangeEnd);
      if (!(a > 0) || !(z >= a) || z - a + 1 > 1000) return;
      out.push({ size: SIZE[k], a: a, b: z, pos: String(b.pos) });
    });
  });
  return out;
}

function lot_yardRanges_() {
  if (typeof getYardMapUpdatesBothWithOrderText !== 'function' || typeof warm_yardQueries_ !== 'function') return [];
  var q = warm_yardQueries_();
  var raw = getYardMapUpdatesBothWithOrderText(q['50k'], q['20k'], false);
  return lot_yardRangesFrom_(typeof raw === 'string' ? JSON.parse(raw) : raw);
}

/* ロットと指図書が重なる範囲（純関数） */
function lot_shipSpans_(lot, ships) {
  var pre = String(lot.容器接頭辞).toUpperCase();
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  var out = [];
  (ships || []).forEach(function (s) {
    if (s.prefix !== pre) return;
    var lo = Math.max(a, s.a), hi = Math.min(b, s.b);
    if (hi >= lo) out.push([lo, hi]);
  });
  return out;
}

/* ロットと入込場の区画が重なる範囲（純関数）。サイズと番号で当てる（区画は接頭辞を持たない） */
function lot_yardMatch_(lot, yards) {
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  var spans = [], pos = [];
  (yards || []).forEach(function (y) {
    if (y.size !== lot.サイズ) return;
    var lo = Math.max(a, y.a), hi = Math.min(b, y.b);
    if (hi < lo) return;
    spans.push([lo, hi]);
    if (pos.indexOf(y.pos) < 0) pos.push(y.pos);
  });
  return { spans: spans, 累計: lot_union_(lot, spans), pos: pos };
}

/* ロットの番号から、出た範囲を除いた残り（純関数）。何も出ていなければ ''、全部出たら '-'。
   例 lot 82101〜82500、出た [[82231,82299]] → '82101-82230,82300-82500' */
function lot_restText_(lot, spans) {
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  var list = (spans || []).map(function (sp) { return [Math.max(a, sp[0]), Math.min(b, sp[1])]; })
    .filter(function (sp) { return sp[1] >= sp[0]; }).sort(function (x, y) { return x[0] - y[0]; });
  if (!list.length) return '';
  var out = [], cur = a;
  list.forEach(function (sp) {
    if (sp[0] > cur) out.push(cur + '-' + (sp[0] - 1));
    if (sp[1] + 1 > cur) cur = sp[1] + 1;
  });
  if (cur <= b) out.push(cur + '-' + b);
  return out.length ? out.join(',') : '-';
}
function lot_writeRest_(id, rest) {
  try {
    var found = lot_findRow_(id);
    if (!found) return;
    lot_writeRow_(found.rowNo, function (row, H) { row[H['残りの番号']] = rest; });
  } catch (e) { Logger.log('残りの番号を書けませんでした（' + id + '）: ' + e); }
}

/* 範囲を重ねて数える（同じ容器は1回）。ロットの本数は超えない（純関数） */
function lot_union_(lot, spans) {
  var list = (spans || []).slice().sort(function (x, y) { return x[0] - y[0]; });
  var covered = 0, lo = null, hi = null;
  list.forEach(function (sp) {
    if (hi === null || sp[0] > hi + 1) {
      if (hi !== null) covered += hi - lo + 1;
      lo = sp[0]; hi = sp[1];
    } else if (sp[1] > hi) {
      hi = sp[1];
    }
  });
  if (hi !== null) covered += hi - lo + 1;
  return covered > lot.本数 ? lot.本数 : covered;
}

/* 置場から出たぶんを引いて、ロットを書き直す。
   hit … 指図書（入庫済のときだけ）、yh … 入込場、outCov … 指図書∪入込場の重なり */
function lot_applyOut_(lot, hit, yh, outCov) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var found = lot_findRow_(lot.ロットID);
    if (!found) return { error: 'ロット「' + lot.ロットID + '」が見つかりません' };
    var cur = found.lot;
    var prevOut = cur.置場から引いた本数 == null ? cur.出荷済本数 : cur.置場から引いた本数;
    var sub = outCov - prevOut;
    var key = LOT_CONFIG.SIZE_KEY[cur.サイズ];
    var loc = (key && cur.置場番号) ? lot_findLocation_(cur.置場番号) : null;
    var 引いた = 0;
    if (sub > 0 && loc) {
      // ★ 置場の数字が手で直されて少なくなっていたら、あるぶんだけ引く（毎時エラーで止まり続けないように）
      var have = Number(loc[key]) || 0;
      引いた = Math.min(sub, have);
      if (引いた > 0) {
        var r = lot_moveYard_(loc, key, -引いた);
        if (r.error) return { error: r.error };
      }
    }
    var shipCov = hit ? Math.max(cur.出荷済本数, hit.累計) : cur.出荷済本数;
    var yardCov = Math.max(cur.入込場持ち出し本数, yh.累計);
    var done = shipCov >= cur.本数;
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    lot_writeRow_(found.rowNo, function (row, H) {
      row[H['出荷済本数']] = shipCov;
      if (hit && hit.依頼No) { row[H['依頼No']] = hit.依頼No; row[H['出荷日']] = hit.出荷日; }
      if (done) row[H['状態']] = '出荷済';
      row[H['入込場持ち出し本数']] = yardCov;
      row[H['置場から引いた本数']] = Math.max(prevOut, outCov);
      row[H['更新日時']] = now;
    });
    // 入込場に入ったぶんで置場から引いたら、作業記録に「持ち出し」（自動）を残す
    var 持ち出し = 0;
    if (引いた > 0 && yardCov > cur.入込場持ち出し本数 && typeof wstock_logFromLot_ === 'function') {
      持ち出し = 引いた;
      wstock_logFromLot_('持ち出し', cur, loc, { no: cur.サイズ === '20kg' ? '20k入込場' : '50k入込場', name: '' }, 引いた,
        'ロット ' + cur.ロットID + ' の容器が入込場の区画 <' + yh.pos.join('>,<') + '> に入った（マップから自動）', '（自動：入込場マップ）');
    }
    return { error: null, 引いた: 引いた, 持ち出し: 持ち出し, 出荷済: done && cur.状態 !== '出荷済' };
  } finally {
    lock.releaseLock();
  }
}

/* 指図書の容器番号レンジを取り出す（純関数）。
   ★ byOrder ではなく ranges を使う。byOrder は依頼Noで1件にまとめるので、
     枝番が複数ある指図書のレンジが落ちる。 */
function lot_shipRanges_(idx) {
  var out = [];
  ((idx && idx.ranges) || []).forEach(function (e) {
    if (!e || !e.prefix || e.a == null || e.b == null) return;
    out.push({ prefix: String(e.prefix).toUpperCase(), a: Number(e.a), b: Number(e.b),
               no: e.no, date: e.date });
  });
  return out;
}

/* 1ロットが指図書とどれだけ重なるかを数える（純関数）。
   ★ 部分的に重なることがある（100本のうち80本だけ指図書に載る）。
     重なった本数を足し、まだ引いていないぶんだけを返す。 */
function lot_matchOne_(lot, ships) {
  var pre = String(lot.容器接頭辞).toUpperCase();
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  var spans = [], nos = [], dates = [];
  ships.forEach(function (s) {
    if (s.prefix !== pre) return;
    var lo = Math.max(a, s.a), hi = Math.min(b, s.b);
    if (hi < lo) return;
    spans.push([lo, hi]);
    if (nos.indexOf(s.no) < 0) nos.push(s.no);
    if (s.date) dates.push(s.date);
  });
  /* ★ 重なっている範囲は1回だけ数える。足し合わせると、同じ容器が2枚の指図書に
       載っていたときに2回引いてしまう（置場の数字が実物より減る）。
       同じ依頼Noの版違いや、指図書を全部の行から持つようにしたことで起きうる。 */
  spans.sort(function (x, y) { return x[0] - y[0]; });
  var covered = 0, curLo = null, curHi = null;
  spans.forEach(function (sp) {
    if (curHi === null || sp[0] > curHi + 1) {
      if (curHi !== null) covered += curHi - curLo + 1;
      curLo = sp[0]; curHi = sp[1];
    } else if (sp[1] > curHi) {
      curHi = sp[1];
    }
  });
  if (curHi !== null) covered += curHi - curLo + 1;
  if (covered > lot.本数) covered = lot.本数;     // 念のため本数は超えない
  var nokori = covered - lot.出荷済本数;
  dates.sort();
  return { 本数: nokori > 0 ? nokori : 0, 累計: covered,
           依頼No: nos.join(','), 出荷日: dates.length ? dates[dates.length - 1] : '' };
}

/* 出荷ぶんを置場から引いて、ロットの状態を進める。 */
function lot_applyShipped_(lot, hit) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var found = lot_findRow_(lot.ロットID);
    if (!found) return { error: 'ロット「' + lot.ロットID + '」が見つかりません' };
    // 読み直したら既に引かれていた（別の実行とぶつかった）
    if (found.lot.出荷済本数 >= hit.累計) return { error: null, 出荷済: false };

    var sub = hit.累計 - found.lot.出荷済本数;
    var key = LOT_CONFIG.SIZE_KEY[found.lot.サイズ];
    if (key && found.lot.置場番号) {
      var loc = lot_findLocation_(found.lot.置場番号);
      if (loc) {
        var r = lot_moveYard_(loc, key, -sub);
        if (r.error) return { error: r.error };
      }
    }
    var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
    var done = hit.累計 >= found.lot.本数;
    lot_writeRow_(found.rowNo, function (row, H) {
      row[H['出荷済本数']] = hit.累計;
      row[H['依頼No']] = hit.依頼No;
      row[H['出荷日']] = hit.出荷日;
      if (done) row[H['状態']] = '出荷済';
      row[H['更新日時']] = now;
    });
    return { error: null, 出荷済: done };
  } finally {
    lock.releaseLock();
  }
}

// ===== 内部：置場の実績数を増減する =====
// ★ 直接シートに書かず yardUpdateLocation() を通す。置場容量シートが正で、
//   変更履歴にも残るようにするため。
function lot_moveYard_(loc, key, delta) {
  if (!key) return { error: 'サイズが置場の列と対応していません' };
  var cur = Number(loc[key]) || 0;
  var next = cur + delta;
  if (next < 0) {
    return { error: '置場「' + loc.name + '」の' + key + 'が' + next + '本になってしまいます' };
  }
  var up = {};
  up[key] = next;
  yardUpdateLocation(loc.no, up);
  return { error: null, before: cur, after: next };
}

/* ロット1本ぶんを、指定の置場で増減する。
   ★ 置場容量シートに列が無いサイズ（2K・5K・8K・10K）は何もしない。
     無い列に足すと数字が壊れるため。流れだけ追う。 */
function lot_yardMove_(locationNo, size, delta) {
  var key = LOT_CONFIG.SIZE_KEY[size];
  var no = String(locationNo == null ? '' : locationNo).trim();
  if (!key || !no || !delta) return { error: null, 反映: false, name: '' };
  var loc = lot_findLocation_(no);
  if (!loc) return { error: '置場「' + no + '」が見つかりません' };
  var r = lot_moveYard_(loc, key, delta);
  if (r.error) return { error: r.error };
  return { error: null, 反映: true, name: loc.name };
}

function lot_findLocation_(no) {
  var want = String(no).trim();
  var recs = yardReadAllRecords_();
  for (var i = 0; i < recs.length; i++) {
    if (String(recs[i].no).trim() === want) return recs[i];
  }
  return null;
}

// ===== 内部：状態を1つ進める（汎用） =====
function lot_setState_(id, from, to, fill) {
  try {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      var found = lot_findRow_(id);
      if (!found) return { ok: false, error: 'ロット「' + id + '」が見つかりません' };
      if (found.lot.状態 !== from) {
        return { ok: false, error: '「' + from + '」のロットだけです（今は「' + found.lot.状態 + '」）' };
      }
      var now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm');
      lot_writeRow_(found.rowNo, function (row, H) {
        row[H['状態']] = to;
        row[H['更新日時']] = now;
        if (fill) fill(row, H, now);
      });
      return { ok: true, error: null };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    Logger.log('状態の更新でエラー: ' + String(err));
    return { ok: false, error: String(err) };
  }
}

// ===== 内部：シート =====
function lot_sheet_() {
  var ss = yardGetSpreadsheet_();
  var sheet = ss.getSheetByName(LOT_CONFIG.SHEET);
  if (!sheet) sheet = ss.insertSheet(LOT_CONFIG.SHEET);
  var n = LOT_CONFIG.HEADERS.length;
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, n).setValues([LOT_CONFIG.HEADERS]);
    sheet.getRange(1, 1, 1, n).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }
  /* ★ 見出しが古いままだと、シートを人が見たときに列がずれて見える。
       （機種マスタを足した回に「機種コード」「機種名」の2列が増えており、
         それ以前に作られたシートの見出しは2列足りない。）
       中身は LOT_CONFIG.HEADERS の並びで読み書きしているのでデータは正しい。
       見出しだけ現在の並びに直す。 */
  var head = sheet.getRange(1, 1, 1, Math.max(n, sheet.getLastColumn())).getValues()[0];
  var same = true;
  for (var i = 0; i < n; i++) {
    if (String(head[i] == null ? '' : head[i]).trim() !== LOT_CONFIG.HEADERS[i]) { same = false; break; }
  }
  if (!same) {
    if (sheet.getMaxColumns() < n) sheet.insertColumnsAfter(sheet.getMaxColumns(), n - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, n).setValues([LOT_CONFIG.HEADERS]);
    sheet.getRange(1, 1, 1, n).setFontWeight('bold');
    Logger.log('生産ロットの見出しを今の並びに直しました');
  }
  return sheet;
}

function lot_headerIndex_() {
  var H = {};
  LOT_CONFIG.HEADERS.forEach(function (h, i) { H[h] = i; });
  return H;
}

function lot_readAll_() {
  var sheet = lot_sheet_();
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var values = sheet.getRange(2, 1, last - 1, LOT_CONFIG.HEADERS.length).getValues();
  return lot_shapeRows_(values);
}

/* シートの行を画面で使う形にする（純関数）。 */
function lot_shapeRows_(values) {
  var H = lot_headerIndex_();
  var out = [];
  values.forEach(function (r) {
    var id = String(r[H['ロットID']] || '').trim();
    if (!id) return;
    out.push({
      ロットID: id,
      生産日: lot_dateText_(r[H['生産日']]),
      機種コード: String(r[H['機種コード']] == null ? '' : r[H['機種コード']]).trim(),
      機種名: String(r[H['機種名']] || ''),
      サイズ: String(r[H['サイズ']] || ''),
      容器接頭辞: String(r[H['容器接頭辞']] || '').toUpperCase(),
      容器No開始: String(r[H['容器No開始']] || '').replace(/^'/, ''),
      容器No終了: String(r[H['容器No終了']] || '').replace(/^'/, ''),
      本数: Number(r[H['本数']]) || 0,
      状態: String(r[H['状態']] || '未受検'),
      受検日: lot_dateText_(r[H['受検日']]),
      入庫日: lot_dateText_(r[H['入庫日']]),
      置場番号: r[H['置場番号']] === '' || r[H['置場番号']] == null ? '' : String(r[H['置場番号']]),
      置場名: String(r[H['置場名']] || ''),
      出荷済本数: Number(r[H['出荷済本数']]) || 0,
      出荷日: lot_dateText_(r[H['出荷日']]),
      依頼No: String(r[H['依頼No']] || ''),
      備考: String(r[H['備考']] || ''),
      登録者: String(r[H['登録者']] || ''),
      入込場持ち出し本数: Number(r[H['入込場持ち出し本数']]) || 0,
      // 空なら null（古い行。出荷済本数ぶんを引いてあるとみなす）
      置場から引いた本数: r[H['置場から引いた本数']] === '' || r[H['置場から引いた本数']] == null ? null : Number(r[H['置場から引いた本数']]) || 0,
      残りの番号: String(r[H['残りの番号']] == null ? '' : r[H['残りの番号']]).trim().replace(/^'/, ''),
      引当本数: Number(r[H['引当本数']]) || 0,
      引当の番号: String(r[H['引当の番号']] == null ? '' : r[H['引当の番号']]).trim().replace(/^'/, ''),
      引当の依頼: String(r[H['引当の依頼']] == null ? '' : r[H['引当の依頼']]).trim(),
      保留: String(r[H['保留']] == null ? '' : r[H['保留']]).trim(),
      保留日: lot_dateText_(r[H['保留日']])
    });
  });
  return out;
}

function lot_dateText_(v) {
  var t = nc_dateText_(v, 'yyyy-MM-dd');
  return String(t || '').substring(0, 10);
}

function lot_findRow_(id) {
  var want = String(id || '').trim();
  if (!want) return null;
  var sheet = lot_sheet_();
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var values = sheet.getRange(2, 1, last - 1, LOT_CONFIG.HEADERS.length).getValues();
  var H = lot_headerIndex_();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][H['ロットID']]).trim() === want) {
      return { rowNo: i + 2, lot: lot_shapeRows_([values[i]])[0] };
    }
  }
  return null;
}

function lot_writeRow_(rowNo, fill) {
  var sheet = lot_sheet_();
  var row = sheet.getRange(rowNo, 1, 1, LOT_CONFIG.HEADERS.length).getValues()[0];
  var H = lot_headerIndex_();
  fill(row, H);
  /* ★ 番号の頭の0（HXR04401）が数字に変わって消えないよう、文字のまま書く。残りの番号も日付などに化けないよう文字で */
  ['容器No開始', '容器No終了', '残りの番号', '引当の番号'].forEach(function (h) {
    var v = row[H[h]];
    if (typeof v === 'string' && v !== '' && v.charAt(0) !== "'" && (/^0/.test(v) || h === '残りの番号' || h === '引当の番号')) row[H[h]] = "'" + v;
  });
  sheet.getRange(rowNo, 1, 1, LOT_CONFIG.HEADERS.length).setValues([row]);
}

/* ロットIDは「生産日＋連番」。人が見て何日のものか分かるようにする。 */
function lot_newId_(sheet) {
  var last = sheet.getLastRow();
  var n = last < 2 ? 0 : last - 1;
  return 'L' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd') + '-' +
         ('000' + (n + 1)).slice(-3);
}

function lot_user_() {
  try { return Session.getActiveUser().getEmail() || ''; } catch (e) { return ''; }
}

// ===== 公開関数：今すぐ照合する（手動用・確認用） =====
function 生産ロットを指図書と照合する() {
  var r = matchProdLotsWithOrders();
  if (r.error) { Logger.log('エラー: ' + r.error); return r; }
  Logger.log('照合したロット ' + r.照合 + '件 / 引いた本数 ' + r.引いた本数 +
             ' / 出荷済になった ' + r.出荷済 + '件');
  r.明細.forEach(function (m) {
    Logger.log('  ' + m.id + '  ' + m.本数 + '本  依頼No ' + m.依頼No + '  ' + m.置場);
  });
  return r;
}

// ===== 診断：ロットと指図書の容器Noが噛み合っているか見る =====
/**
 * ★ なぜ要るのか
 *   照合が「0本」で終わったとき、理由が2つあって見分けが付かない。
 *     (1) まだ指図書が出ていないだけ（正常）
 *     (2) 接頭辞や桁が食い違っていて、永久に当たらない（不具合）
 *   この関数は両者を分けて言い切る。数字を動かさない、見るだけの関数。
 */
function lot_diagnose_(lots, ships) {
  var lines = [], warn = 0;
  var byPre = {};
  (ships || []).forEach(function (s) {
    var p = String(s.prefix || '').toUpperCase();
    if (!byPre[p]) byPre[p] = { n: 0, lo: s.a, hi: s.b };
    byPre[p].n++;
    if (s.a < byPre[p].lo) byPre[p].lo = s.a;
    if (s.b > byPre[p].hi) byPre[p].hi = s.b;
  });
  var pres = Object.keys(byPre).sort(function (a, b) { return byPre[b].n - byPre[a].n; });

  lines.push('指図書の容器Noレンジ ' + (ships || []).length + '件 / 接頭辞 ' + pres.length + '種類');
  pres.slice(0, 12).forEach(function (p) {
    lines.push('  ' + p + '  ' + byPre[p].n + '件  ' + byPre[p].lo + '〜' + byPre[p].hi);
  });
  if (pres.length > 12) lines.push('  …ほか ' + (pres.length - 12) + '種類');
  if (!(ships || []).length) {
    lines.push('★ 指図書側に容器Noのレンジが1件も無い。PDFの読み取りを先に直す必要がある。');
    warn++;
  }

  lines.push('ロット ' + (lots || []).length + '件');
  (lots || []).forEach(function (lot) {
    var pre = String(lot.容器接頭辞 || '').toUpperCase();
    var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
    lines.push('  ' + lot.ロットID + '  ' + (pre || '(接頭辞なし)') + ' ' + a + '〜' + b +
               '  ' + lot.本数 + '本  ' + lot.状態 +
               (lot.出荷済本数 ? '  引き済 ' + lot.出荷済本数 + '本' : ''));
    var hit = lot_matchOne_(lot, ships || []);
    var same = byPre[pre];
    if (!pre) {
      lines.push('    ★ ロットに接頭辞が入っていない。登録しなおしが要る。');
      warn++;
    } else if (!same) {
      lines.push('    ★ この接頭辞「' + pre + '」は指図書側に1件も無い。' +
                 (pres.length ? '指図書側は ' + pres.slice(0, 5).join(' / ') + ' を使っている。'
                              : ''));
      warn++;
    } else if (hit.累計 > 0) {
      lines.push('    重なった ' + hit.累計 + '本  依頼No ' + hit.依頼No);
    } else if (String(a).length !== String(same.hi).length) {
      /* ★「番号が範囲の外」では判定にしない。作ったばかりのロットは
           出荷済のどれより番号が大きくて当たり前で、それは正常。
           本当に危ないのは桁数そのものが違うとき。 */
      lines.push('    ★ 接頭辞は合うが桁数が違う（ロット ' + String(a).length +
                 '桁 / 指図書 ' + String(same.hi).length + '桁）。入力の取り違えかもしれない。');
      warn++;
    } else {
      lines.push('    重なり無し。桁は指図書(' + same.lo + '〜' + same.hi +
                 ')と同じ → まだ指図書が出ていないだけ。仕組みは動く。');
    }
    if (lot.状態 !== '入庫済' && lot.状態 !== '出荷済') {
      lines.push('    ※ 状態が「' + lot.状態 + '」。照合の対象は入庫済だけ。');
    }
  });
  return { lines: lines, 要確認: warn };
}

// ===== 公開関数：見比べるだけ（数字は動かさない） =====
function ロットと指図書の番号を見比べる() {
  var r;
  try {
    r = lot_diagnose_(lot_readAll_(), lot_shipRanges_(shipact_index_()));
  } catch (err) {
    Logger.log('見比べでエラー: ' + String(err));
    return { error: String(err) };
  }
  r.lines.forEach(function (s) { Logger.log(s); });
  Logger.log(r.要確認 ? '★ 要確認 ' + r.要確認 + '件' : '食い違いは見つからなかった');
  return r;
}
