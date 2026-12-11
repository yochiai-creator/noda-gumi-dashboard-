/**
 * 野田組 業務ダッシュボード — 受注：注文の変化・希望日を過ぎた注文
 * ------------------------------------------------------------------
 * ★ 12/5 落合さん：受注（受注・在庫・出荷システムにする順番の5番目）で「注文の変化を知らせる」「希望日を過ぎた注文」。
 *   受注の登録は基幹のまま。アプリは受注出荷計画表（基幹が毎日出すPDF。まだ出荷していない注文の一覧）を読むだけ。
 *
 * ★ 注文の変化：いちばん新しい計画表と1つ前の計画表を、依頼No-枝番・品名で比べる。
 *     新しい … 前に無かった
 *     変わった … 本数・出荷希望日・引当数が変わった
 *     消えた … 前にあって今は無い。指図書が出ていれば「出荷」、無ければ「取消か（指図書なし）」
 * ★ 希望日を過ぎた注文：いちばん新しい計画表で、出荷希望日が今日より前なのに残っている注文と、その理由。
 *     指図書あり → 指図書の出荷希望日（先なら「指図書で日がずれた」、過ぎていれば「出荷済のはず」）、容器の保留・未受検
 *     指図書なし → 引当が足りない（数量 − 引当数）か、引当済で指図書待ちか。基幹の引当可能な在庫も添える
 *
 * ★ 12/11 落合さん「注文の動きを新しい注文と引当済みの注文にして」：画面は 新しい注文・引当済みの注文・希望日を過ぎた の3つ。
 *   引当済みの注文 … いちばん新しい計画表で引当数が1本以上の注文ぜんぶ（一部だけ引当も入れて、画面で「引当 x/y」と出す）。
 *   変わった・消えた は画面に出さない（ordw_changes_ は残す。新しい注文に使う）。
 *
 * 40分キャッシュ（orderWatch2。12/11 引当済みを足したので鍵を変えた。先読みが30分おきに作り直す）。名前の衝突に注意：内部関数はすべて ordw_ 接頭辞。
 */

var ORDW_CONFIG = { LIST_MAX: 80, ASSIGNED_MAX: 300 };

/* 注文の鍵（純関数）。依頼No-枝番と品名（同じ依頼No・枝番に品名ちがいがあることがある） */
function ordw_key_(o) {
  return String(o.orderNo || '') + '-' + String(o.eda == null ? '' : o.eda) + '|' + String(o.name || '').replace(/[\s　]+/g, '');
}

/* 前の計画表と今の計画表を比べる（純関数）。shipNos: 指図書が出ている依頼No（年度付き）→ 出荷希望日 */
function ordw_changes_(prev, cur, shipNos) {
  var P = {}, C = {};
  (prev || []).forEach(function (o) { P[ordw_key_(o)] = o; });
  (cur || []).forEach(function (o) { C[ordw_key_(o)] = o; });
  var view = function (o) {
    return { 依頼No: o.orderNo, 枝番: o.eda == null ? '' : String(o.eda), 品名: o.name, サイズ: srdy_size_(o.name) || '',
             出荷先: o.dest || '', 本数: Number(o.qty) || 0, 引当数: Number(o.assigned) || 0, 希望日: srdy_date_(o.date) };
  };
  var added = [], changed = [], gone = [];
  Object.keys(C).forEach(function (k) {
    var c = C[k], p = P[k];
    if (!p) { added.push(view(c)); return; }
    var what = [];
    if ((Number(p.qty) || 0) !== (Number(c.qty) || 0)) what.push('本数 ' + p.qty + '→' + c.qty);
    if (srdy_date_(p.date) !== srdy_date_(c.date)) what.push('希望日 ' + ordw_md_(srdy_date_(p.date)) + '→' + ordw_md_(srdy_date_(c.date)));
    if ((Number(p.assigned) || 0) !== (Number(c.assigned) || 0)) what.push('引当 ' + p.assigned + '→' + c.assigned);
    if (what.length) { var v = view(c); v.変わった = what.join('・'); changed.push(v); }
  });
  Object.keys(P).forEach(function (k) {
    if (C[k]) return;
    var v = view(P[k]);
    var sd = shipNos && shipNos[v.依頼No];
    v.なぜ = sd ? '出荷（指図書 ' + ordw_md_(sd) + '）' : '取消か（指図書なし）';
    v.出荷 = !!sd;
    gone.push(v);
  });
  var byDate = function (a, b) { return a.希望日 < b.希望日 ? -1 : a.希望日 > b.希望日 ? 1 : b.本数 - a.本数; };
  added.sort(byDate); changed.sort(byDate);
  gone.sort(function (a, b) { return (a.出荷 === b.出荷 ? 0 : a.出荷 ? 1 : -1) || byDate(a, b); });
  return { 新しい: added, 変わった: changed, 消えた: gone };
}

/* いま引当済みの注文（純関数）。引当数が1本以上。希望日の早い順 */
function ordw_assigned_(cur) {
  var out = [];
  (cur || []).forEach(function (o) {
    var asg = Number(o.assigned) || 0;
    if (asg <= 0) return;
    out.push({ 依頼No: o.orderNo, 枝番: o.eda == null ? '' : String(o.eda), 品名: o.name, サイズ: srdy_size_(o.name) || '',
               出荷先: o.dest || '', 本数: Number(o.qty) || 0, 引当数: asg, 希望日: srdy_date_(o.date) });
  });
  return out.sort(function (a, b) { return a.希望日 < b.希望日 ? -1 : a.希望日 > b.希望日 ? 1 : b.本数 - a.本数; });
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
    var v = { 依頼No: o.orderNo, 枝番: o.eda == null ? '' : String(o.eda), 品名: o.name, サイズ: size, 出荷先: o.dest || '',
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

function ordw_days_(from, to) {
  var p = function (s) { var x = String(s).split('-').map(Number); return Date.UTC(x[0], x[1] - 1, x[2]); };
  return Math.round((p(to) - p(from)) / 86400000);
}

/* 画面から */
function getOrderWatch(force) {
  return nc_cached_('orderWatch2', force, 2400, function () {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    var out = { error: null, today: today, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
                file: '', prevFile: '', changes: null, assigned: [], overdue: [], counts: {}, notes: [] };
    try {
      var files = ord_getSortedFiles_(ORDER_CONFIG.FOLDER_ID);
      if (!files.length) throw new Error('受注出荷計画表が見つかりません');
      out.file = files[0].file.getName();
      var cur = ord_getLpOrdersForFile_(files[0].file);
      // 指図書：依頼No → 出荷希望日（いちばん遅いもの）
      var idx = shipact_index_(), shipNos = {};
      (idx.ranges || []).concat(Object.keys(idx.byOrder || {}).map(function (k) { return idx.byOrder[k]; })).forEach(function (r) {
        if (!r || !r.no || !r.date) return;
        if (!shipNos[r.no] || shipNos[r.no] < r.date) shipNos[r.no] = r.date;
      });
      if (files.length >= 2) {
        out.prevFile = files[1].file.getName();
        out.changes = ordw_changes_(ord_getLpOrdersForFile_(files[1].file), cur, shipNos);
      } else {
        out.notes.push('前の計画表が無いので、注文の変化は出せません');
      }
      var stock = {};
      try {
        recon_kikanRows_(inv_readCsv_(inv_getLatestCsv_(INV_CONFIG.FOLDER_ID))).forEach(function (k) {
          if (!k.仕様) stock[k.size] = (stock[k.size] || 0) + (k.本数 || 0);
        });
      } catch (e1) { stock = null; out.notes.push('在庫照会CSVが読めませんでした'); }
      var ready = {};
      try {
        srdy_orderCheck_(idx.ranges || [], lot_readAll_(), '0000-00-00', '9999-12-31').forEach(function (g) {
          var r = ready[g.依頼No] = ready[g.依頼No] || { 保留: 0, 未受検: 0 };
          r.保留 += g.保留; r.未受検 += g.未受検;
        });
      } catch (e2) { out.notes.push('容器の準備が読めませんでした'); }
      out.overdue = ordw_overdue_(cur, today, shipNos, ready, stock);
      var asgList = ordw_assigned_(cur);
      out.counts.引当済 = asgList.length;
      out.counts.引当済本数 = asgList.reduce(function (a, o) { return a + o.引当数; }, 0);
      out.counts.引当済サイズ = {};
      asgList.forEach(function (o) { var z = o.サイズ || 'その他'; out.counts.引当済サイズ[z] = (out.counts.引当済サイズ[z] || 0) + o.引当数; });
      out.assigned = asgList.slice(0, ORDW_CONFIG.ASSIGNED_MAX);
      var cut = function (a) { return a.slice(0, ORDW_CONFIG.LIST_MAX); };
      if (out.changes) {
        out.counts.新しい = out.changes.新しい.length;
        out.counts.変わった = out.changes.変わった.length;
        out.counts.消えた = out.changes.消えた.length;
        out.counts.新しい本数 = out.changes.新しい.reduce(function (a, o) { return a + o.本数; }, 0);
        out.changes = { 新しい: cut(out.changes.新しい) };   // 変わった・消えたは画面に出さない（件数だけ残す）
      }
      out.counts.過ぎた = out.overdue.length;
      out.counts.過ぎた本数 = out.overdue.reduce(function (a, o) { return a + o.本数; }, 0);
      out.overdue = cut(out.overdue);
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
