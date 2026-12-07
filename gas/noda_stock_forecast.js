/**
 * 野田組 業務ダッシュボード — 在庫の見通し（出荷予定と生産予定から、先の在庫と出荷可能本数）
 * ------------------------------------------------------------------
 * ★ 12/7 落合さん「出荷予定と生産予定を見て在庫推移と出荷可能本数がわかる様にしたい」。
 *
 * ★ 何から何を出すか（サイズごと、今日から30日）
 *   今の在庫   … 基幹の在庫照会CSV（いちばん新しいもの）。実在庫数（全部）と引当可能数（仕様が空のものだけ）
 *   出荷予定   … 受注出荷計画表の注文（まだ出荷していないもの）。出荷希望日に出る。希望日を過ぎて残っている注文は今日に出る
 *   生産予定   … 今日は当日計画（処理の本数）。今月の残りは「月計 − 今月の生産実績」を、残りの平日に同じだけ割る。
 *                来月からは、直近の生産実績（作った日の平均）。30kg は月の計画が無いので直近の平均だけ
 *   在庫の見通し … 実在庫 ＋ 生産 − 出荷（注文は全部。引当済も含む）
 *   出荷可能本数 … 引当可能 ＋ 生産（基幹に入るのは作った次の平日）− まだ引当していない注文。
 *                  その日に新しく受けて出せる本数は、その日から先でいちばん少ない日の数（先の注文を食わないように）
 *   ★ どれも見込み。生産は計画どおりとは限らない、土日・休みの日は平日で数えるだけ（祝日は知らない）。
 *
 * 読むだけ。30分キャッシュ（stockForecast）。名前の衝突に注意：内部関数はすべて sfc_ 接頭辞。
 */

var SFC_CONFIG = { DAYS: 30, SIZES: ['50kg', '20kg', '30kg'], RATE_DAYS: 15 };

function sfc_day_(s) { var p = String(s).split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
function sfc_key_(d) { return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
function sfc_add_(s, n) { var d = sfc_day_(s); d.setUTCDate(d.getUTCDate() + n); return sfc_key_(d); }
function sfc_isWork_(s) { var w = sfc_day_(s).getUTCDay(); return w !== 0 && w !== 6; }
function sfc_nextWork_(s) { var d = sfc_add_(s, 1); while (!sfc_isWork_(d)) d = sfc_add_(d, 1); return d; }

/* 在庫照会CSVの行 → サイズごとの実在庫・引当可能（純関数）。1行目は見出し */
function sfc_kikanStock_(values) {
  var out = {};
  SFC_CONFIG.SIZES.forEach(function (s) { out[s] = { 実在庫: 0, 引当可能: 0, 仕様つき: 0 }; });
  (values || []).forEach(function (r, i) {
    if (i === 0) return;
    var size = recon_sizeOf_(r[5]);
    if (!out[size]) return;
    var num = function (v) { return Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')) || 0; };
    var spec = String(r[13] || '').replace(/^"|"$/g, '').replace(/^[−-]+$/, '').trim();
    out[size].実在庫 += num(r[10]);
    if (spec) out[size].仕様つき += num(r[12]); else out[size].引当可能 += num(r[12]);
  });
  return out;
}

/* 直近の生産の速さ（作った日の平均。純関数）。days: getProdActuals の days */
function sfc_rate_(days, today) {
  var out = {};
  SFC_CONFIG.SIZES.forEach(function (s) {
    var hits = (days || []).filter(function (d) { return d.日付 < today && (Number(d[s]) || 0) > 0; }).slice(-SFC_CONFIG.RATE_DAYS);
    out[s] = hits.length ? Math.round(hits.reduce(function (a, d) { return a + Number(d[s]); }, 0) / hits.length) : 0;
  });
  return out;
}

/* 生産予定（純関数）。{ 'yyyy-MM-dd': { '50kg': n, … } }
   plan: { size: { 月計, 実績, 今日 } }（今日は当日計画。無ければ null）、rate: { size: 1日あたり } */
function sfc_production_(today, days, plan, rate) {
  var dates = [];
  for (var i = 0; i < days; i++) dates.push(sfc_add_(today, i));
  var out = {};
  dates.forEach(function (d) { out[d] = {}; });
  var ym = today.slice(0, 7);
  SFC_CONFIG.SIZES.forEach(function (s) {
    var p = plan && plan[s];
    var monthWork = dates.filter(function (d) { return d.slice(0, 7) === ym && sfc_isWork_(d); });
    if (p && p.月計) {
      var left = Math.max(0, (p.月計 || 0) - (p.実績 || 0));
      var todayQ = sfc_isWork_(today) && p.今日 != null ? Math.min(p.今日, left) : null;
      var rest = monthWork.filter(function (d) { return todayQ == null || d !== today; });
      var remain = left - (todayQ || 0);
      if (todayQ != null) out[today][s] = todayQ;
      rest.forEach(function (d, k) {
        // 割り切れない分は前の日から1本ずつ
        var base = Math.floor(remain / rest.length), extra = k < remain - base * rest.length ? 1 : 0;
        out[d][s] = base + extra;
      });
    } else {
      monthWork.forEach(function (d) { out[d][s] = rate[s] || 0; });
    }
    dates.forEach(function (d) {
      if (d.slice(0, 7) !== ym && sfc_isWork_(d)) out[d][s] = rate[s] || 0;
    });
  });
  return out;
}

/* 見通し（純関数）。
   stock: sfc_kikanStock_、orders: 受注出荷計画表 [{date:'26/12/10', name, qty, assigned}]、prod: sfc_production_ */
function sfc_forecast_(today, days, stock, orders, prod) {
  var dates = [];
  for (var i = 0; i < days; i++) dates.push(sfc_add_(today, i));
  var last = dates[dates.length - 1];
  var ship = {}, free = {};
  (orders || []).forEach(function (o) {
    var size = srdy_size_(o.name), d = srdy_date_(o.date);
    if (SFC_CONFIG.SIZES.indexOf(size) < 0 || !d || d > last) return;
    if (d < today) d = today;   // 希望日を過ぎて残っている注文は今日に出る
    var q = Number(o.qty) || 0, un = Math.max(0, q - (Number(o.assigned) || 0));
    var k = d + '|' + size;
    ship[k] = (ship[k] || 0) + q;
    free[k] = (free[k] || 0) + un;
  });
  return SFC_CONFIG.SIZES.map(function (s) {
    var st = (stock && stock[s]) || { 実在庫: 0, 引当可能: 0, 仕様つき: 0 };
    var inv = st.実在庫, atp = st.引当可能, avail = {};
    // 生産は作った次の平日に基幹に入る（引当できるようになる）
    dates.forEach(function (d) { var q = (prod[d] && prod[d][s]) || 0; if (q) { var a = sfc_nextWork_(d); avail[a] = (avail[a] || 0) + q; } });
    var rows = dates.map(function (d) {
      var p = (prod[d] && prod[d][s]) || 0, out = ship[d + '|' + s] || 0, un = free[d + '|' + s] || 0;
      inv += p - out;
      atp += (avail[d] || 0) - un;
      return { 日付: d, 生産: p, 出荷: out, 未引当: un, 在庫: inv, 引当可能: atp };
    });
    // その日に新しく出せる本数 ＝ その日から先でいちばん少ない引当可能
    var minAhead = Infinity;
    for (var k = rows.length - 1; k >= 0; k--) { minAhead = Math.min(minAhead, rows[k].引当可能); rows[k].出荷可能 = minAhead; }
    var low = rows.reduce(function (a, r) { return r.在庫 < a.在庫 ? r : a; }, rows[0]);
    var short = rows.filter(function (r) { return r.引当可能 < 0; })[0] || null;
    var sum = function (k) { return rows.reduce(function (a, r) { return a + r[k]; }, 0); };
    return { size: s, 実在庫: st.実在庫, 引当可能: st.引当可能, 仕様つき: st.仕様つき,
             今日の出荷可能: rows[0].出荷可能, 最少の日: low.日付, 最少の在庫: low.在庫,
             足りなくなる日: short ? short.日付 : '', 生産計: sum('生産'), 出荷計: sum('出荷'),
             終わりの在庫: rows[rows.length - 1].在庫, rows: rows };
  }).filter(function (x) { return x.実在庫 || x.出荷計 || x.生産計; });
}

/* 画面から */
function getStockForecast(force) {
  return nc_cached_('stockForecast', force, 1800, function () {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    var out = { error: null, today: today, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
                csv: '', planFile: '', rate: {}, plan: {}, sizes: [], notes: [] };
    try {
      var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID);
      out.csv = f.getName();
      var stock = sfc_kikanStock_(inv_readCsv_(f));
      var op = getOrderPlanDashboardData(false) || {};
      out.planFile = op.file || '';
      if (op.error) out.notes.push('受注出荷計画表: ' + op.error);
      var plan = {}, act = null;
      try { act = getProdActuals(40); } catch (e1) { out.notes.push('生産の実績が読めませんでした'); }
      out.rate = sfc_rate_(act && act.days, today);
      try {
        var pp = getProdPlanData(false), mon = (act && act.month) || {};
        ((pp && pp.monthly && pp.monthly.行) || []).forEach(function (r) {
          plan[r.サイズ] = { 月計: Number(r.月計) || 0, 実績: Number(mon[r.サイズ]) || 0, 今日: null };
        });
        var dl = pp && pp.daily;
        if (dl && dl.今日 && dl.工場) dl.工場.forEach(function (p) {
          var s = p.工場 === '50k' ? '50kg' : p.工場 === '20k' ? '20kg' : '';
          if (s && plan[s]) plan[s].今日 = Number(p.計画数) || 0;
        });
      } catch (e2) { out.notes.push('生産計画が読めませんでした（直近の平均で見ます）'); }
      out.plan = plan;
      out.sizes = sfc_forecast_(today, SFC_CONFIG.DAYS, stock, op.orders || [],
                                sfc_production_(today, SFC_CONFIG.DAYS, plan, out.rate));
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
