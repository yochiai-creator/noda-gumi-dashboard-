/**
 * 野田組 業務ダッシュボード — 「今日」の画面（開いたら最初に出る）
 * ------------------------------------------------------------------
 * ★ 12/5 落合さん「もっと分かりやすく簡単で完成度の高いアプリにして」。
 *   アプリを開いたら、今日の要点（出荷・気をつけること）が1画面で分かるようにする。
 *   中身はほかのタブと同じ数字を集めるだけ（新しい数え方は作らない。タブとずれないように）。
 *     出荷        … 出荷の進捗（今日・次の出荷日の本数と、まだ済んでいない本数）
 *     気をつけること … 希望日を過ぎた注文（注文の動き）、在庫が足りないサイズ・指図書の容器の保留／未受検（出荷前の準備）、
 *                    保留のロット（生産ロット）
 *     アーム      … 次の出荷日の台数
 *   読めなかったものは飛ばして、ほかは出す。5分キャッシュ（homeSummary）。
 *
 * 名前の衝突に注意：内部関数はすべて home_ 接頭辞。
 */

/* 気をつけることを並べる（純関数）。go は飛び先のタブ */
function home_alerts_(ready, watch, lots) {
  var out = [];
  var c = (watch && watch.counts) || {};
  if (c.過ぎた) {
    var short = c.過ぎた不足 || 0;   // ★ 12/29 出荷済みは数えない（ordw_late_。受注の画面と同じ数）
    out.push({ level: short ? 'red' : 'amber', go: 'orders', key: 'late',
               text: '希望日を過ぎて、まだ出ていない注文 ' + c.過ぎた + '件（' + c.過ぎた本数 + '本）' + (short ? '・うち引当が足りない ' + short + '件' : '') });
  }
  ((ready && ready.sizes) || []).forEach(function (S) {
    if (!S.不足) return;
    var d = String(S.不足の日 || '');
    out.push({ level: S.判定 === '足りない' ? 'red' : 'amber', go: 'ship', key: 'short' + S.size,
               text: S.size + ' の在庫が ' + (d ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) + 'から ' : '') + S.不足 + '本 足りない' +
                     (S.判定 === '生産で間に合う見込み' ? '（生産で間に合う見込み）' : '') });
  });
  var ords = (ready && ready.orders) || [];
  var hold = ords.filter(function (o) { return o.保留; }), unins = ords.filter(function (o) { return o.未受検; });
  if (hold.length) out.push({ level: 'red', go: 'ship', key: 'ordhold',
                             text: '指図書の容器に保留が混ざっている ' + hold.length + '件（差し替えが要る）' });
  if (unins.length) out.push({ level: 'amber', go: 'ship', key: 'orduni',
                              text: '指図書の容器に未受検がある ' + unins.length + '件（受検が要る）' });
  if (lots && lots.保留本数) out.push({ level: 'info', go: 'yardcap', key: 'hold',
                                       text: '保留のロット ' + lots.保留件数 + '件・' + lots.保留本数 + '本' });
  var rank = { red: 0, amber: 1, info: 2 };
  return out.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
}

/* 生産ロットの数（純関数） */
function home_lots_(lots) {
  var o = { 保留件数: 0, 保留本数: 0, 未受検本数: 0, 受検済本数: 0 };
  (lots || []).forEach(function (l) {
    if (l.状態 === '取消' || l.状態 === '出荷済') return;
    if (l.保留) {
      var n = l.保留の番号 ? hold_count_(l.保留の番号) : Number(l.本数) || 0;
      if (n) { o.保留件数++; o.保留本数 += n; }
      o.受検済本数 += l.状態 === '受検済' ? hold_count_(l.解けた番号) : 0;
      return;
    }
    if (l.状態 === '未受検') o.未受検本数 += Number(l.本数) || 0;
    if (l.状態 === '受検済') o.受検済本数 += Number(l.本数) || 0;
  });
  return o;
}

/* 出荷の進捗の日 → 今日と次の出荷日（純関数） */
function home_ship_(prog) {
  var days = (prog && prog.days) || [];
  var pick = function (g) { return g ? { label: g.label, weekday: g.weekday, date: g.date, 本数: g.qty, まだ: g.pendingQty, 件数: g.count } : null; };
  return { today: pick(days.filter(function (d) { return d.today; })[0]),
           next: pick(days.filter(function (d) { return !d.past && !d.today; })[0]) };
}

/* ★ 12/16 同じ容器番号に別の注文の指図書が2つ → 赤い知らせ（純関数）。cf: ycno_conflicts_ の結果 */
function home_conflictAlert_(cf) {
  if (!cf || !cf.length) return null;
  var md = function (d) { return d ? Number(String(d).slice(5, 7)) + '/' + Number(String(d).slice(8, 10)) : '?'; };
  return { level: 'red', go: 'yard', key: 'dupcno',
    text: '同じ容器番号に指図書が2つ ' + cf.length + '件（' + cf.slice(0, 2).map(function (c) {
      return c.prefix + c.a + (c.b > c.a ? '〜' + c.b : '') + '：' + c.orders.map(function (o) { return o.no + '（' + md(o.date) + '）'; }).join('と');
    }).join('、') + (cf.length > 2 ? ' ほか' : '') + '）' };
}

function getHomeSummary(force) {
  return nc_cached_('homeSummary', force, 300, function () {
    var out = { error: null, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
                ship: null, arm: null, lots: null, alerts: [], notes: [] };
    var ready = null, watch = null;
    try { out.ship = home_ship_(getShipProgress(false)); } catch (e1) { out.notes.push('出荷の進捗が読めませんでした'); }
    try { ready = getShipReady(false); } catch (e2) { out.notes.push('出荷前の準備が読めませんでした'); }
    try { watch = getOrderWatch(false); } catch (e3) { out.notes.push('注文の動きが読めませんでした'); }
    try { out.lots = home_lots_(hold_readLots_()); } catch (e4) { out.notes.push('生産ロットが読めませんでした'); }
    try {
      var ap = getArmShipPlan(false), g = ap && ap.days && ap.days[0];
      if (g) out.arm = { label: g.label, weekday: g.weekday, 台数: g.count };
    } catch (e5) { out.notes.push('アームの予定が読めませんでした'); }
    out.alerts = home_alerts_(ready, watch, out.lots);
    // ★ 12/16 同じ容器番号に別の注文の指図書が2つ（二重の引当か番号ちがい）。noda_yard_cno_match.js
    try {
      // 入込場にある 50kg・20kg だけ（10kg の1本どうしは読み違いが多い）
      var cf = ycno_conflicts_(shipact_index_().ranges, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'))
        .filter(function (c) { return c.size === '50kg' || c.size === '20kg'; });
      var al = home_conflictAlert_(cf);
      if (al) out.alerts.unshift(al);
      out.conflicts = cf;
    } catch (e6) { out.notes.push('指図書の容器番号の重なりを調べられませんでした'); }
    return out;
  });
}
