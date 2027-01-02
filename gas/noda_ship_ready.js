/**
 * 野田組 業務ダッシュボード — 出荷前の準備（在庫が足りるか・指図書の容器は出せるか）
 * ------------------------------------------------------------------
 * ★ 12/4 落合さん：出荷（受注・在庫・出荷システムにする順番の4番目）で「出荷前に在庫が足りるか」。
 *
 * ★ 2つを見る
 *   1. 在庫が足りるか（サイズごと）
 *      受注出荷計画表（いちばん新しいもの）の、出荷希望日が2週間先までの注文のうち、まだ引当していない本数
 *      （数量 − 引当数。希望日を過ぎて表に残っている注文も入れる）を、出荷希望日の順に足していき、
 *      基幹の引当可能な在庫（在庫照会CSV。仕様が空の普通の在庫だけ。底黒・小口用・仮予約・修正待ちは別に出す）を
 *      超える日を「足りなくなる日」とする。
 *      足りない分は、今月の生産計画の残り（月計 − 今月の生産実績）で間に合いそうかを添える（見込み）。
 *   2. 指図書の容器は出せるか（指図書ごと）
 *      出荷希望日が今日〜2週間先の指図書の容器番号を、生産ロットと照らす。
 *      受検済・入庫済なら出せる。未受検は受検が要る。保留（品質不良など）が混ざっていたら差し替えが要る。
 *      ロットが無い番号は、アプリを使い始める前からの在庫など（出せないとは限らない）。
 *
 * 読むだけで、何も書かない。40分キャッシュ（shipReady。先読みが30分おきに作り直す）。
 * 名前の衝突に注意：内部関数はすべて srdy_ 接頭辞。
 */

var SRDY_CONFIG = { DAYS: 14, SIZES: ['20kg', '30kg', '50kg'], LIST_MAX: 30 };

/* 品名 → サイズ（純関数）。「新軽量118L(50kg)ＬＰガス容器」→ 50kg。20/30/50kg 以外は '' */
function srdy_size_(name) {
  var s = String(name || '').replace(/[Ａ-Ｚａ-ｚ０-９（）]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  });
  var m = /(\d+)\s*(?:kg|ｋｇ|K\b|K[^a-zA-Z])/i.exec(s);
  if (!m) return '';
  var size = Number(m[1]) + 'kg';
  return SRDY_CONFIG.SIZES.indexOf(size) >= 0 ? size : '';
}

/* 「26/12/10」→「2026-12-10」（純関数）。読めなければ '' */
function srdy_date_(t) {
  var m = /^(\d{2})\/(\d{1,2})\/(\d{1,2})$/.exec(String(t || '').trim());
  if (!m) return '';
  return '20' + m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

/* 'yyyy-MM-dd' に n 日足す（純関数） */
function srdy_addDays_(day, n) {
  var p = String(day).split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}

/* 1. 在庫が足りるか（純関数）。
   orders: 受注出荷計画表の注文 [{date:'26/12/10', orderNo, name, qty, assigned, dest}]
   kikan: recon_kikanRows_()、plan: {サイズ: {月計, 実績}} */
function srdy_stockCheck_(orders, kikan, plan, today, until) {
  var by = {};
  SRDY_CONFIG.SIZES.forEach(function (s) { by[s] = { size: s, 在庫: 0, 特殊: {}, 未引当: 0, 注文: [] }; });
  (kikan || []).forEach(function (k) {
    var S = by[k.size]; if (!S) return;
    if (k.仕様) S.特殊[k.仕様] = (S.特殊[k.仕様] || 0) + (k.本数 || 0);
    else S.在庫 += k.本数 || 0;
  });
  (orders || []).forEach(function (o) {
    var size = srdy_size_(o.name), day = srdy_date_(o.date);
    var S = by[size]; if (!S || !day || day > until) return;
    var left = Math.max(0, (Number(o.qty) || 0) - (Number(o.assigned) || 0));
    if (!left) return;
    S.注文.push({ 日: day, 依頼No: o.orderNo || '', 出荷先: o.dest || '', 本数: left, 過ぎた: day < today });
  });
  return SRDY_CONFIG.SIZES.map(function (s) {
    var S = by[s];
    S.注文.sort(function (a, b) { return a.日 < b.日 ? -1 : a.日 > b.日 ? 1 : b.本数 - a.本数; });
    var run = 0;
    S.不足の日 = '';
    S.注文.forEach(function (o) {
      run += o.本数; o.累計 = run;
      if (!S.不足の日 && run > S.在庫) S.不足の日 = o.日;
    });
    S.未引当 = run;
    S.不足 = Math.max(0, run - S.在庫);
    var p = plan && plan[s];
    S.計画 = p ? p.月計 : null;
    S.実績 = p ? p.実績 : null;
    S.生産の残り = p ? Math.max(0, (p.月計 || 0) - (p.実績 || 0)) : null;
    S.判定 = !S.不足 ? '足りる' : (S.生産の残り != null && S.生産の残り >= S.不足 ? '生産で間に合う見込み' : '足りない');
    S.注文の数 = S.注文.length;
    S.注文 = S.注文.slice(0, SRDY_CONFIG.LIST_MAX);
    return S;
  });
}

/* 範囲どうしの重なり（純関数） */
function srdy_overlap_(a1, b1, a2, b2) { var lo = Math.max(a1, a2), hi = Math.min(b1, b2); return hi >= lo ? [lo, hi] : null; }

/* 2. 指図書の容器は出せるか（純関数）。ranges: shipact_index_().ranges、lots: lot_readAll_() */
function srdy_orderCheck_(ranges, lots, today, until) {
  var byPre = {};
  (lots || []).forEach(function (l) {
    if (l.状態 === '取消') return;
    var p = String(l.容器接頭辞 || '').toUpperCase();
    (byPre[p] = byPre[p] || []).push(l);
  });
  var groups = {};
  (ranges || []).forEach(function (r) {
    if (!r || !r.date || r.date < today || r.date > until) return;
    var key = r.no + '|' + (r.eda || '');
    var g = groups[key] = groups[key] || { 依頼No: r.no, 枝番: r.eda || '', 出荷希望日: r.date, 出荷先: r.name || '', サイズ: r.size || '',
                                          本数: 0, 出せる: 0, 未受検: 0, 保留: 0, ロット無し: 0, 番号: [], 保留のロット: [], 未受検のロット: [], _seen: {} };
    var rk = r.prefix + r.a + '-' + r.b;
    if (g._seen[rk]) return;
    g._seen[rk] = true;
    g.番号.push(r.prefix + r.a + (r.a === r.b ? '' : '〜' + r.b));
    var n = r.b - r.a + 1, covered = 0;
    g.本数 += n;
    (byPre[String(r.prefix).toUpperCase()] || []).forEach(function (l) {
      var ov = srdy_overlap_(r.a, r.b, Number(l.容器No開始), Number(l.容器No終了));
      if (!ov) return;
      var c = ov[1] - ov[0] + 1;
      covered += c;
      var tag = l.ロットID + '（' + ov[0] + (ov[0] === ov[1] ? '' : '〜' + ov[1]) + '）';
      var h = hold_in_(l, ov[0], ov[1]); c -= h;   // ★ 1/2 保留は番号ごと（基幹で解けた番号は数えない。noda_hold.js）
      if (h) { g.保留 += h; g.保留のロット.push(tag + ' ' + l.保留 + (c ? ' ' + h + '本' : '')); }
      if (!c) return;
      if (l.状態 === '未受検') { g.未受検 += c; g.未受検のロット.push(tag); }
      else g.出せる += c;
    });
    g.ロット無し += Math.max(0, n - covered);
  });
  return Object.keys(groups).map(function (k) { var g = groups[k]; delete g._seen; return g; })
    .sort(function (a, b) {
      var pa = a.保留 ? 0 : a.未受検 ? 1 : 2, pb = b.保留 ? 0 : b.未受検 ? 1 : 2;
      if (pa !== pb) return pa - pb;
      return a.出荷希望日 < b.出荷希望日 ? -1 : a.出荷希望日 > b.出荷希望日 ? 1 : String(a.依頼No).localeCompare(String(b.依頼No));
    });
}

/* 画面から：出荷前の準備 */
function getShipReady(force) {
  return nc_cached_('shipReady', force, 2400, function () {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    var until = srdy_addDays_(today, SRDY_CONFIG.DAYS);
    var out = { error: null, today: today, until: until, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
                sizes: [], orders: [], csv: '', planFile: '', notes: [] };
    try {
      var kikan = [];
      try {
        var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID);
        out.csv = f.getName();
        kikan = recon_kikanRows_(inv_readCsv_(f));
      } catch (e1) { out.notes.push('在庫照会CSVが読めませんでした: ' + String(e1 && e1.message || e1)); }
      var op = getOrderPlanDashboardData(false) || {};
      out.planFile = op.file || '';
      if (op.error) out.notes.push('受注出荷計画表: ' + op.error);
      var plan = {};
      try {
        var pp = getProdPlanData(false), act = getProdActuals(40);
        var mon = (act && act.month) || {};
        ((pp && pp.monthly && pp.monthly.行) || []).forEach(function (r) {
          plan[r.サイズ] = { 月計: Number(r.月計) || 0, 実績: Number(mon[r.サイズ]) || 0 };
        });
      } catch (e2) { out.notes.push('生産計画が読めませんでした: ' + String(e2 && e2.message || e2)); }
      out.sizes = srdy_stockCheck_(op.orders || [], kikan, plan, today, until);
      var ranges = [];
      try { ranges = shipact_index_().ranges || []; } catch (e3) { out.notes.push('指図書が読めませんでした: ' + String(e3 && e3.message || e3)); }
      out.orders = srdy_orderCheck_(ranges, hold_readLots_(), today, until);
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
