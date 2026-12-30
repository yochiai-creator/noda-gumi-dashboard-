/**
 * 野田組 業務ダッシュボード — 在庫の見通し（出荷予定と生産予定から、先の在庫と出荷可能本数）
 * ------------------------------------------------------------------
 * ★ 12/7 落合さん「出荷予定と生産予定を見て在庫推移と出荷可能本数がわかる様にしたい」。
 *
 * ★ 12/7 2回目（落合さん「違う」→ 出荷予定は配車表、生産予定は容器班別日程計画の日別、日ごとの表で）。
 *   サイズは配車表と日程計画にある 50kg・20kg。今日から配車表に日付がある最後の日まで（30日まで）。
 *   今の在庫   … アプリの置場の本数（野外置場の屋外・屋内＋入込場のそのほかの区画）。★ 在庫照会CSVの実在庫数は空だった
 *   出荷       … 配車表のその日の合計（20k・50k の本数の列の「合計」の行）
 *   生産       … 容器班別日程計画（その月のPDF。Rev の大きいもの）の日別。工程は「品」（加工より後）の行。
 *                その月のPDFが無い・日別が読めない日は「計画なし」（0で数える）
 *   在庫       … 受検が済んだ容器だけ：置場の本数 − 未受検 ＋ 受検（無い月は作った日の翌々日）− 出荷（毎日つみ上げる）
 *                ★ 12/8 落合さん「在庫は未受検引いて」（前は 置場＋生産−出荷 で未受検も入っていた）
 *   出荷可能   … その日の出せる在庫（受検が済んだ在庫 − その日までの出荷）− 引当済（指図書で、その日より後に出荷するもの）。
 *                ★ 12/8 落合さん「その日の出せる在庫を見たい」「引き当て済みは引いて」
 *                ★ 12/7 落合さん「生産の日の翌々日が出荷可能になる」：出せる在庫は、作った日の2日後に増える。
 *                  昨日つくった分（日程計画の昨日の日別）は実在庫には入っているが、出せるのは明日から。
 *                ★ 12/7 受検予定表（「２６年１２月受検予定表 Rev1.xls」）があれば、出せる在庫は受検の日に受検本数だけ増える。
 *                  今日の出せる在庫は 実在庫 − 生産ロットの未受検。受検予定表が無い月は翌々日のまま。
 *   ★ どれも見込み。生産が計画どおりとは限らない。
 *
 * 読むだけ。30分キャッシュ（stockForecast）。名前の衝突に注意：内部関数はすべて sfc_ 接頭辞。
 */

var SFC_CONFIG = {
  DAYS: 30, SIZES: ['50kg', '20kg'],
  /* ★ 12/8 落合さん「出荷数配車が書けてない週は予算の日割り入れて在庫シュミレーションの理論値出したい」
       出荷の予算（月の本数）。元：下期予算（2026/08/12、【生産】の共有ドライブ「下期予算2026/08/12 21:42:25.pdf」）。
       50kg ＝ 50kg ＋ 50kg-S、20kg ＝ 20kg ＋ 20kg三部（受検予定表と同じ分け方） */
  BUDGET_SRC: '下期予算（8/12）',
  BUDGET: {
    '2026-10': { '50kg': 14322 + 23, '20kg': 11052 + 625 },
    '2026-11': { '50kg': 20058 + 50, '20kg': 12789 + 730 },
    '2026-12': { '50kg': 18961 + 70, '20kg': 14737 + 720 },
    '2027-01': { '50kg': 13866 + 57, '20kg': 8972 + 435 },
    '2027-02': { '50kg': 11801 + 19, '20kg': 9070 + 190 },
    '2027-03': { '50kg': 14155 + 27, '20kg': 9414 + 140 }
  },
  // 日割りする出荷日：月〜金。年末年始と祝日は出さない
  NO_SHIP: ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-22']
};

function sfc_day_(s) { var p = String(s).split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
function sfc_key_(d) { return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
function sfc_add_(s, n) { var d = sfc_day_(s); d.setUTCDate(d.getUTCDate() + n); return sfc_key_(d); }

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

/* 置場の本数 → サイズごとの在庫（純関数）。recs: yardReadAllRecords_()、other: yardin_readOther_() */
function sfc_yardStock_(recs, other) {
  var out = { '50kg': { 実在庫: 0 }, '20kg': { 実在庫: 0 } };
  (recs || []).forEach(function (r) {
    out['50kg'].実在庫 += Number(r.a50) || 0;
    out['20kg'].実在庫 += Number(r.a20) || 0;
  });
  if (other) { out['50kg'].実在庫 += Number(other.a50) || 0; out['20kg'].実在庫 += Number(other.a20) || 0; }
  return out;
}

/* 容器班別日程計画の本文 → サイズごとの日別（純関数）。dim はその月の日数。
   ★ 「【50k品】」の後ろにある「50kg ＋」の行を読む（加工の行より後の工程）。無ければ最初の行。
     日別の合計が月計と合うときだけ使う（pplan_readPlanRow_ と同じ）。日別[0] が1日。 */
function sfc_planDays_(text, dim) {
  var t = String(text || '').replace(/[\r\n]+/g, ' ');
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  var out = {};
  SFC_CONFIG.SIZES.forEach(function (size) {
    var mk = new RegExp('【\\s*' + size.replace('kg', 'k') + '\\s*品\\s*】').exec(t);
    var from = function (pos) {
      var re = new RegExp(size + '[^＋+]{0,12}[＋+]', 'g');
      re.lastIndex = pos;
      var m;
      while ((m = re.exec(t)) !== null) {
        var hit = pplan_readPlanRow_(t.substring(m.index + m[0].length), dim, sum);
        if (hit && hit.日別) return hit;
      }
      return null;
    };
    var hit = (mk ? from(mk.index) : null), step = '品';
    if (!hit) { hit = from(0); step = '加工'; }
    out[size] = hit ? { 月計: hit.月計, 日別: hit.日別.slice(0, dim), 工程: step } : null;
  });
  return out;
}

/* 配車表の値 → 日ごとの出荷（純関数）。{ 'yyyy-MM-dd': { '20kg': n, '50kg': n } }。blocks は dgrid_findBlocks_ */
function sfc_dispatch_(values, blocks, from, to) {
  var out = {}, row = values[DISPATCH_CONFIG.ROW_GOUKEI] || [];
  (blocks || []).forEach(function (b) {
    (b.days || []).forEach(function (d) {
      if (!d.date || d.date < from || d.date > to || d.q20col == null) return;
      out[d.date] = { '20kg': dgrid_qty_(row[d.q20col]) || 0, '50kg': dgrid_qty_(row[d.q50col]) || 0 };
    });
  });
  return out;
}

/* 予算の日割りの出荷日か（月〜金で、年末年始・祝日でない） */
function sfc_budgetShipDay_(dt) {
  var w = sfc_day_(dt).getUTCDay();
  return w >= 1 && w <= 5 && SFC_CONFIG.NO_SHIP.indexOf(dt) < 0;
}

/* ★ 12/8 落合さん「予算達成する為の理論値入れて」「28日に全部入ってる。空いた日に日割りにして」
     サイズごとに、配車表が空いた平日（その日のそのサイズが0か無い。明日から月末。月〜金・年末年始と祝日を除く）に、
     月の予算を達成する本数を日割りで入れる（純関数）。
     残り ＝ 予算 − 出荷済（今月の今日より前。配車表の合計）− 配車表（今日から月末までに書いてある分）
     1日 ＝ 残り ÷ 空いた日の数。月は今日から until まで（until の月は月末まで数える）。done: { 'yyyy-MM': { '50kg': n, '20kg': n } }
   → { 'yyyy-MM': { '50kg': { 予算, 出荷済, 配車表, 残り, 日数, 一日, 日: ['yyyy-MM-dd', …] }, … } } */
function sfc_emptyDay_(ship, dt, s, today) {
  var x = ship && ship[dt];
  return dt > today && sfc_budgetShipDay_(dt) && !(x && (x[s] || 0) > 0);
}
function sfc_budgetCalc_(ship, today, until, budget, done) {
  var out = {}, months = [];
  for (var d = today.slice(0, 7) + '-01'; d.slice(0, 7) <= until.slice(0, 7); d = sfc_add_(d, 32).slice(0, 7) + '-01') months.push(d.slice(0, 7));
  months.forEach(function (ym) {
    var b = budget && budget[ym];
    if (!b) return;
    var last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
    out[ym] = {};
    SFC_CONFIG.SIZES.forEach(function (s) {
      if (b[s] == null) return;
      var booked = 0, days = [];
      for (var i = 1; i <= last; i++) {
        var dt = ym + '-' + ('0' + i).slice(-2);
        if (dt < today) continue;
        booked += (ship && ship[dt] && ship[dt][s]) || 0;
        if (sfc_emptyDay_(ship, dt, s, today)) days.push(dt);
      }
      var sent = (done && done[ym] && done[ym][s]) || 0;
      var rest = Math.max(0, b[s] - sent - booked);
      out[ym][s] = { 予算: b[s], 出荷済: sent, 配車表: booked, 残り: rest, 日数: days.length, 一日: days.length ? Math.round(rest / days.length) : 0, 日: days };
    });
  });
  return out;
}

/* 空いた日に理論値を入れる（純関数）。入れた日・サイズは 予算: { '50kg': true } のように印。ship を書き換えずに新しいものを返す */
function sfc_fillBudget_(ship, today, until, budget, done) {
  var out = {}, made = {};
  Object.keys(ship || {}).forEach(function (k) { out[k] = ship[k]; });
  var calc = sfc_budgetCalc_(ship, today, until, budget, done);
  Object.keys(calc).forEach(function (ym) {
    SFC_CONFIG.SIZES.forEach(function (s) {
      var c = calc[ym][s];
      if (!c || !c.一日) return;
      c.日.forEach(function (dt) {
        if (dt > until) return;
        if (!made[dt]) { out[dt] = copy(out[dt]); made[dt] = true; }
        var o = out[dt];
        o[s] = c.一日;
        o.予算 = o.予算 || {};
        o.予算[s] = true;
      });
    });
  });
  function copy(x) { var y = { '50kg': 0, '20kg': 0 }; if (x) { y['50kg'] = x['50kg'] || 0; y['20kg'] = x['20kg'] || 0; } return y; }
  return out;
}

/* 指図書（shipact_index_().byDate）→ 月ごと・サイズごとの出荷済（今日より前）（純関数） */
function sfc_shipped_(byDate, today) {
  var out = {};
  Object.keys(byDate || {}).forEach(function (dt) {
    if (dt >= today || dt < sfc_add_(today, -40)) return;
    (byDate[dt] || []).forEach(function (e) {
      if (SFC_CONFIG.SIZES.indexOf(String(e.size || '')) < 0) return;
      var m = out[dt.slice(0, 7)] = out[dt.slice(0, 7)] || {};
      m[e.size] = (m[e.size] || 0) + (Number(e.qty) || 0);
    });
  });
  return out;
}

/* 日ごとの表（純関数）。stock: sfc_kikanStock_、ship: sfc_dispatch_、plans: { 'yyyy-MM': sfc_planDays_ } */
/* 受検予定表（シートの値）→ サイズごと・日ごとの受検本数（純関数）。
   ★ 12/7 落合さん：「２６年１２月受検予定表 Rev1.xls」。見出しの行に「1日」「2日」…（稼働日だけ）と「合計」。
     器種の名前がある行が受検予定（名前の無い行は別の数なので使わない）。50kg は「50kg」の行（軽量・S付）、
     20kg は「20kg」の行（直付・3部式）を足す。行の合計の欄と日の和が合わない行は使わない。
   { '50kg': { 1: 1900, 2: 900, … }, '20kg': {…}, 行: [{名前, サイズ, 合計, 合う}] } */
function sfc_inspParse_(values) {
  var norm = function (v) {
    return String(v == null ? '' : v).replace(/[０-９Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[\s　]+/g, '');
  };
  var num = function (v) { var t = String(v == null ? '' : v).replace(/[,，\s　]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
  var out = { '50kg': {}, '20kg': {}, 行: [] };
  var head = -1, dayCol = {}, totalCol = -1, firstDay = 99;
  for (var i = 0; i < values.length && head < 0; i++) {
    var cols = {};
    values[i].forEach(function (v, j) { var m = /^(\d{1,2})日$/.exec(norm(v)); if (m) cols[j] = Number(m[1]); });
    if (Object.keys(cols).length >= 5) {
      head = i; dayCol = cols;
      values[i].forEach(function (v, j) { if (/^合計$/.test(norm(v))) totalCol = j; });
      firstDay = Math.min.apply(null, Object.keys(cols).map(Number));
    }
  }
  if (head < 0) return null;
  for (var r = head + 1; r < values.length; r++) {
    var row = values[r], name = '';
    for (var c = 0; c < firstDay; c++) { var t = norm(row[c]); if (/kg|L/i.test(t) && /[^\d,.-]/.test(t) && !/^\d{2}-\d+$/.test(t)) { name = t; break; } }
    if (!name || /アンモニア/.test(name)) continue;
    var size = /50kg/i.test(name) ? '50kg' : /20kg/i.test(name) ? '20kg' : '';
    if (!size) continue;
    var sum = 0, per = {};
    Object.keys(dayCol).forEach(function (j) { var q = num(row[j]); if (q) { per[dayCol[j]] = q; sum += q; } });
    var total = totalCol >= 0 ? num(row[totalCol]) : null;
    var ok = total == null || total === sum;
    out.行.push({ 名前: name, サイズ: size, 合計: total == null ? sum : total, 合う: ok });
    if (!ok) continue;
    Object.keys(per).forEach(function (d) { out[size][d] = (out[size][d] || 0) + per[d]; });
  }
  return out;
}

/* 指図書の引当（純関数）。ranges: shipact_index_().ranges → { 'yyyy-MM-dd': { '50kg': n, '20kg': n } }。
   出荷希望日が今日より後のものだけ。同じ容器番号が何枚にも載っていたら早い日に1回だけ数える */
function sfc_alloc_(ranges, today, skipped) {
  var first = {};
  (ranges || []).forEach(function (r) {
    if (!r || !r.prefix || r.a == null || r.b == null || !r.date || r.date <= today) return;
    var size = String(r.size || '');
    if (SFC_CONFIG.SIZES.indexOf(size) < 0) return;
    /* ★ 12/8 落合さん（20kg 12/8 の出荷可能が −6,199）：指図書の番号の範囲がおかしく読まれたもの
         （26-61012 は 10本なのに HXR 391〜9400）は、範囲でなく指図書の本数で数える */
    var qty = Number(r.qty) || 0;
    /* ★ 12/9 落合さん（グラフが意味わからん。12/9 の出荷可能が −6,000）：26-61173 は数量が読めず、範囲 HEP 76757〜84618（7,862本・検算「両方異常」）。
         数量が無いのに範囲が大きすぎる（500本超）・検算が両方異常のものは、引当に入れない（画面に書く） */
    if (qty <= 0 && (r.check === '両方異常' || r.b - r.a + 1 > 500)) {
      if (skipped) skipped.push({ no: r.no, date: r.date, size: size, n: r.b - r.a + 1 });
      return;
    }
    if (qty > 0 && r.b - r.a + 1 > qty) {
      first['本数|' + r.no + '|' + r.prefix + '|' + r.a + '|' + r.b] = { date: r.date, size: size, n: qty };
      return;
    }
    for (var n = r.a; n <= r.b; n++) {
      var k = String(r.prefix).toUpperCase() + '|' + n;
      if (!first[k] || first[k].date > r.date) first[k] = { date: r.date, size: size };
    }
  });
  var out = {};
  Object.keys(first).forEach(function (k) {
    var e = first[k], o = out[e.date] = out[e.date] || {};
    o[e.size] = (o[e.size] || 0) + (e.n || 1);
  });
  return out;
}

/* 受注出荷計画表の引当数のうち、指図書がまだの分（純関数）。★ 12/16 落合さん「出荷可能が多く見える」
   all: getOrderWatch().all（計画表の注文と、計画表から消えた指図書の注文「指図書: true」）。ranges: 指図書の容器番号（依頼No-枝番に指図書があるか）。
   指図書がある注文・出荷済みは数えない（一部出荷は残り）。希望日が今日か過ぎたものは明日の分にする（今日の出荷可能から引く）。
   → { byDate: { 'yyyy-MM-dd': { '50kg': n } }, totals: { '50kg': n, '20kg': n } } */
function sfc_planAlloc_(all, ranges, today) {
  var has = {};
  (ranges || []).forEach(function (r) { if (r && r.no) has[String(r.no).replace(/^\d{2}-/, '') + '-' + (Number(r.eda) || 0)] = true; });
  var byDate = {}, totals = {}, tomorrow = sfc_add_(today, 1);
  SFC_CONFIG.SIZES.forEach(function (z) { totals[z] = 0; });
  (all || []).forEach(function (v) {
    if (!v || v.指図書) return;
    var z = v.サイズ, n = Number(v.引当数) || 0;
    if (SFC_CONFIG.SIZES.indexOf(z) < 0 || n <= 0) return;
    if (has[String(v.依頼No || '').replace(/^\d{2}-/, '') + '-' + (Number(v.枝番) || 0)]) return;
    if (v.出荷) { if (v.出荷.済) return; n = Math.max(0, n - (Number(v.出荷.本数) || 0)); }
    if (!n) return;
    var d = v.希望日 && v.希望日 > today ? v.希望日 : tomorrow;
    var o = byDate[d] = byDate[d] || {};
    o[z] = (o[z] || 0) + n;
    totals[z] += n;
  });
  return { byDate: byDate, totals: totals };
}

function sfc_table_(today, until, stock, ship, plans, insp, unins, alloc) {
  var dates = [];
  for (var d = today; d <= until; d = sfc_add_(d, 1)) dates.push(d);
  return SFC_CONFIG.SIZES.map(function (s) {
    var dayP = function (dt) {
      var pm = plans && plans[dt.slice(0, 7)], ps = pm && pm[s];
      return ps ? (ps.日別[Number(dt.slice(8, 10)) - 1] || 0) : null;
    };
    var inv = (stock && stock[s] && stock[s].実在庫) || 0, start = inv;
    /* ★ 出せるようになる日
         ・受検予定表があれば受検の日（12/7 落合さん：受検予定表）。今日の出せる在庫は 実在庫 − 未受検（生産ロット）
         ・無い月は作った日の翌々日（12/7 落合さん「生産の日の翌々日が出荷可能になる」）。昨日つくった分は明日から */
    var dayI = function (dt) {
      var im = insp && insp[dt.slice(0, 7)], is = im && im[s];
      return is ? (is[Number(dt.slice(8, 10))] || 0) : null;
    };
    var useInsp = !!(insp && insp[today.slice(0, 7)] && insp[today.slice(0, 7)][s]);
    var yest = sfc_add_(today, -1), pend = useInsp ? ((unins && unins[s]) || 0) : (dayP(yest) || 0);
    /* ★ 12/8 落合さん「在庫は未受検引いて」：在庫の列も受検が済んだ容器だけ。
         始まり＝置場の本数 − 未受検（受検待ち）。毎日 ＋受検（受検予定表が無い月は作った日の翌々日）− 出荷。
         （前は 在庫＝置場＋生産−出荷 で、未受検も入っていた）。出せる在庫は在庫と同じ */
    inv = start - pend;
    var rows = dates.map(function (dt) {
      var p = dayP(dt);
      var sh = ship[dt] ? (ship[dt][s] || 0) : null;
      var made = sfc_add_(dt, -2), iq = dayI(dt);
      var come = useInsp && iq != null ? iq : (made >= today ? (dayP(made) || 0) : (!useInsp && made === yest) ? pend : 0);
      inv += come - (sh || 0);
      return { 日付: dt, 生産: p, 出荷: sh, 予算: !!(ship[dt] && ship[dt].予算 && ship[dt].予算[s]), 在庫: inv, 出せる在庫: inv, 出せるようになる: come, 受検: iq };
    });
    /* ★ 12/8 落合さん「出荷可能本数がおかしい」→「その日の出せる在庫を見たい」：
         出荷可能＝その日の出せる在庫（受検が済んだ在庫から、その日までの出荷を引いたもの）。先の出荷は引かない。
         （前は「その日から先でいちばん少ない出せる在庫」だった。先に不足する日があると前の日も全部その数になっていた） */
    rows.forEach(function (r) { r.出荷可能 = r.出せる在庫; });
    /* ★ 12/8 落合さん「引き当て済みは引いて」：指図書で引当済みで、その日より後に出荷するぶんを引く。
         その日までに出荷するぶんは配車表の出荷で在庫から出ているので引かない（二重に引かない） */
    var allocDays = Object.keys(alloc || {}).sort();
    rows.forEach(function (r) {
      r.引当済 = allocDays.reduce(function (a, d) { return d > r.日付 ? a + ((alloc[d] && alloc[d][s]) || 0) : a; }, 0);
      r.出荷可能 = r.出せる在庫 - r.引当済;
    });
    var low = rows.reduce(function (a, r) { return r.在庫 < a.在庫 ? r : a; }, rows[0]);
    var short = rows.filter(function (r) { return r.在庫 < 0; })[0] || null;
    var sum = function (k) { return rows.reduce(function (a, r) { return a + (r[k] || 0); }, 0); };
    return { size: s, 実在庫: start, 受検待ち: pend, 引当済: rows[0].引当済, 受検予定表: useInsp, 今日の出荷可能: rows[0].出荷可能, 最少の日: low.日付, 最少の在庫: low.在庫,
             足りなくなる日: short ? short.日付 : '', 生産計: sum('生産'), 出荷計: sum('出荷'), 予算の出荷計: rows.reduce(function (x, r) { return r.予算 ? x + (r.出荷 || 0) : x; }, 0),
             終わりの日: rows[rows.length - 1].日付, 終わりの在庫: rows[rows.length - 1].在庫,
             計画なし: rows.some(function (r) { return r.生産 == null; }), rows: rows };
  });
}

/* その月の受検予定表（ファイル名に「２６年１２月」と「受検予定表」。Rev の大きいもの）。マイドライブも共有ドライブも探す */
function sfc_inspFile_(year, month) {
  var want = pplan_kanjiMonth_(year, month), best = null, bestScore = -1;
  var it = DriveApp.searchFiles("title contains '受検予定表' and trashed = false");
  while (it.hasNext()) {
    var f = it.next(), name = f.getName();
    if (name.indexOf(want) < 0 || !/\.xlsx?$/i.test(name)) continue;
    var rev = /Rev\s*(\d+)/i.exec(name), score = (rev ? 100 + Number(rev[1]) : 0) * 1e13 + f.getLastUpdated().getTime() / 1000;
    if (score > bestScore) { bestScore = score; best = f; }
  }
  return best;
}

/* 受検予定表を読む（Excel をスプレッドシートに変えて1枚目を読む。一時ファイルは必ず消す）。同じファイルなら6時間は読み直さない */
function sfc_inspRead_(file) {
  var key = 'inspPlan_' + file.getId() + '_' + file.getLastUpdated().getTime();
  var hit = nc_peek_(key);
  if (hit) return hit;
  var conv = Drive.Files.create({ name: 'tmp_受検予定表', mimeType: MimeType.GOOGLE_SHEETS }, file.getBlob(), { supportsAllDrives: true });
  try {
    var values = SpreadsheetApp.openById(conv.id).getSheets()[0].getDataRange().getDisplayValues();
    var p = sfc_inspParse_(values);
    if (p) nc_put_(key, p, 21600);
    return p;
  } finally {
    try { Drive.Files.remove(conv.id); } catch (e) { /* 消せなくても読めている */ }
  }
}

/* 日別が読めなかったとき、PDFから起こした本文をシート「診断_日程計画」に残す（読み方を直すため。上書き） */
function sfc_diag_(name, text) {
  try {
    var ss = yardGetSpreadsheet_(), sh = ss.getSheetByName('診断_日程計画') || ss.insertSheet('診断_日程計画');
    sh.clear();
    var t = String(text || ''), rows = [[name, Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm')]];
    for (var i = 0; i < t.length && rows.length < 60; i += 1500) rows.push([t.substring(i, i + 1500), '']);
    var rg = sh.getRange(1, 1, rows.length, 2);
    rg.setNumberFormat('@');
    rg.setValues(rows);
  } catch (e) { Logger.log('診断を残せませんでした: ' + e); }
}

/* 画面から */
var SFC_CACHE_KEY = 'stockForecast15';   // 在庫推移の予測線（noda_inventory_history.js）も作り置きを読む
function getStockForecast(force) {
  return nc_cached_(SFC_CACHE_KEY, force, 1800, function () {
    var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
    var out = { error: null, today: today, until: '', at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'),
                csv: '', csvDay: '', plans: [], sizes: [], notes: [] };
    try {
      var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID);
      out.csv = f.getName();
      var dk = inv_fileDateKey_(out.csv);
      out.csvDay = dk ? String(dk).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') : '';
      /* ★ 12/7 在庫照会CSVは実在庫数が空（引当可能数だけ）だったので、始まりの在庫はアプリの置場の本数にする
           （野外置場の全部の置場＝屋外・屋内（入込場と連動）＋ヤードマップのそのほかの区画）。 */
      var stock = sfc_yardStock_(yardReadAllRecords_(), typeof yardin_readOther_ === 'function' ? yardin_readOther_() : null);
      out.在庫の元 = '野外置場（屋外・屋内）＋入込場のそのほかの区画';
      // 出荷：配車表
      var read = dgrid_read_(), src = read.src;   // ★ 12/30 1回の実行で1度だけ読む
      if (!src.sheet) throw new Error('配車表が読めません');
      var values = read.values;
      var ship = sfc_dispatch_(values, dgrid_findBlocks_(values), today, sfc_add_(today, SFC_CONFIG.DAYS - 1));
      var shipDays = Object.keys(ship).sort();
      if (!shipDays.length) out.notes.push('配車表に今日から先の日がありません');
      // ★ 12/8 配車表が空いた平日は予算達成の日割り（理論値）。表は30日先まで
      out.until = sfc_add_(today, SFC_CONFIG.DAYS - 1);
      /* ★ 12/8 落合さん「配車の出荷済み本数引いたら？」：今月の出荷済は配車表の今日より前の日の合計（前は指図書の出荷希望日） */
      var done = {}, past = sfc_dispatch_(values, dgrid_findBlocks_(values), today.slice(0, 7) + '-01', sfc_add_(today, -1));
      Object.keys(past).forEach(function (dt) {
        var m = done[dt.slice(0, 7)] = done[dt.slice(0, 7)] || {};
        SFC_CONFIG.SIZES.forEach(function (s) { m[s] = (m[s] || 0) + (past[dt][s] || 0); });
      });
      out.配車表まで = shipDays.filter(function (d) { return ((ship[d]['50kg'] || 0) + (ship[d]['20kg'] || 0)) > 0; }).pop() || '';
      out.予算の計算 = sfc_budgetCalc_(ship, today, out.until, SFC_CONFIG.BUDGET, done);
      ship = sfc_fillBudget_(ship, today, out.until, SFC_CONFIG.BUDGET, done);
      out.予算の元 = SFC_CONFIG.BUDGET_SRC;
      // 生産：容器班別日程計画（今日の月と、表の最後の日の月）
      var plans = {};
      // 昨日の月も（昨日つくった分は明日から出せる。月初めの日は前の月のPDF）
      [sfc_add_(today, -1).slice(0, 7), today.slice(0, 7), out.until.slice(0, 7)].forEach(function (ym) {
        if (plans[ym] !== undefined) return;
        var y = Number(ym.slice(0, 4)), mo = Number(ym.slice(5, 7));
        var pf = pplan_latestMonthly_(y, mo);
        if (!pf) { plans[ym] = null; out.notes.push(mo + '月の容器班別日程計画がまだありません（その月の生産は「計画なし」）'); return; }
        var ptext = pplan_monthlyText_(pf.file);
        plans[ym] = sfc_planDays_(ptext, new Date(y, mo, 0).getDate());
        if (!plans[ym]['50kg'] || !plans[ym]['20kg']) sfc_diag_(pf.name, ptext);
        out.plans.push({ 月: ym, ファイル: pf.name,
                         読めた: SFC_CONFIG.SIZES.filter(function (s) { return plans[ym][s]; }),
                         // ★ 12/8 落合さん「50キロ生産2万だよ」：表の「生産」は今日から先だけなので、月の計も出す（日別の合計）
                         月計: SFC_CONFIG.SIZES.reduce(function (o, s) { var ps = plans[ym][s]; o[s] = ps ? ps.日別.reduce(function (x, y) { return x + (y || 0); }, 0) : null; return o; }, {}) });
        SFC_CONFIG.SIZES.forEach(function (s) { if (!plans[ym][s]) out.notes.push(pf.name + ' の ' + s + ' の日別が読めませんでした'); });
      });
      // 受検予定表（今日の月と、表の最後の日の月）と、生産ロットの未受検の本数
      var insp = {}, unins = { '50kg': 0, '20kg': 0 };
      out.insp = [];
      [today.slice(0, 7), out.until.slice(0, 7)].forEach(function (ym) {
        if (insp[ym] !== undefined) return;
        insp[ym] = null;
        try {
          var jf = sfc_inspFile_(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)));
          if (!jf) { out.notes.push(Number(ym.slice(5, 7)) + '月の受検予定表が見つかりません（その月は作った日の翌々日で数えます）'); return; }
          var pj = sfc_inspRead_(jf);
          if (!pj) { out.notes.push(jf.getName() + ' の日付の見出しが読めませんでした'); return; }
          insp[ym] = pj;
          out.insp.push({ 月: ym, ファイル: jf.getName(), 行: pj.行 });
          pj.行.forEach(function (r) { if (!r.合う) out.notes.push(jf.getName() + ' の「' + r.名前 + '」は日の和が合計と合わないので使っていません'); });
        } catch (eJ) { out.notes.push('受検予定表が読めませんでした: ' + String(eJ && eJ.message || eJ)); }
      });
      try {
        lot_readAll_().forEach(function (l) {
          if (l.状態 !== '未受検' || !unins.hasOwnProperty(l.サイズ)) return;
          var n = recon_lotSpans_(l).reduce(function (a, sp) { return a + sp[1] - sp[0] + 1; }, 0);
          unins[l.サイズ] += n;
        });
      } catch (eL) { out.notes.push('生産ロットが読めませんでした（未受検を引けません）'); }
      out.未受検 = unins;
      var alloc = {};
      var skipped = [];
      var ranges = [];
      try {
        ranges = shipact_index_().ranges || [];
        // ★ 12/16 出し直し前の古い版（番号ごと変わったもの）は数えない（noda_yard_cno_match.js）
        try { ranges = ycno_latest_(ranges); } catch (eR) { /* そのまま */ }
        alloc = sfc_alloc_(ranges, today, skipped);
      } catch (eA) { out.notes.push('指図書が読めませんでした（引当済を引けません）'); }
      /* ★ 12/16 落合さん「出荷可能が多く見える」：基幹は指図書の前（受注出荷計画表の「引当数」）から引当している。
           計画表の注文は作業指示が出ると消えるので、計画表の引当数（指図書がまだの分）も引当済として引く */
      try {
        var ow = getOrderWatch(false);
        if (ow && !ow.error) {
          var pa = sfc_planAlloc_(ow.all || [], ranges, today);
          out.計画表の引当 = pa.totals;
          Object.keys(pa.byDate).forEach(function (d) {
            var o = alloc[d] = alloc[d] || {};
            Object.keys(pa.byDate[d]).forEach(function (z) { o[z] = (o[z] || 0) + pa.byDate[d][z]; });
          });
        } else out.notes.push('受注出荷計画表が読めませんでした（指図書がまだの引当を引けません）');
      } catch (eP) { out.notes.push('受注出荷計画表が読めませんでした（指図書がまだの引当を引けません）'); }
      skipped.forEach(function (k) {
        out.notes.push('指図書 ' + k.no + '（' + k.size + '・' + Number(k.date.slice(5, 7)) + '/' + Number(k.date.slice(8, 10)) + '）は本数が読めず、容器番号の範囲（' + k.n.toLocaleString() + '本分）もおかしいので、引当済に入れていません');
      });
      out.sizes = sfc_table_(today, out.until, stock, ship, plans, insp, unins, alloc);
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
