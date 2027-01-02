/**
 * 野田組 業務ダッシュボード — 基幹との突き合わせ（容器番号ごと）
 * ------------------------------------------------------------------
 * ★ 2026/12/02 落合さん「ダッシュボードアプリを神鋼機器のLPG容器事業の受注・在庫・出荷システムにしたい」
 *   → 在庫から。まず基幹の在庫（毎朝の容器在庫照会CSV。容器番号の範囲ごと）と、アプリの在庫（生産ロットの
 *     残りの番号）を番号で突き合わせて、食い違いを一覧にする。
 *
 *   区分（1本ずつ判定して、続いている番号はまとめる）：
 *     一致          … 両方にある
 *     基幹だけ      … 基幹は在庫。アプリは ロット無し／出荷済／取消
 *     アプリだけ    … アプリは在庫（未受検・受検済・入庫済）。基幹に無い（基幹では出荷済などのはず）
 *     入込場        … アプリでは入込場にあり（指図書では出ていない）、基幹の引当可能に無い。出荷の準備中で基幹では引当済。食い違いに数えない
 *     保留          … アプリで保留（品質不良など）にしたロット。基幹の引当可能から外れるので食い違いに数えない
 *     底黒          … 両方にあるが、基幹では底黒（アプリは底黒をロットにしないので、アプリのロットがちがうかも）
 *   ※ 基幹は生産した時点で在庫に入る（12/1 のCSVで、アプリで未受検の HXR14501〜 が基幹にあった）。
 *   ★ 12/2 アプリの引当（指図書が出て出荷日前。生産ロットの「引当の番号」）は、基幹の引当可能数と同じく比べる在庫から外す。
 *   比べるのは 20kg・30kg・50kg（アプリにロットがあるサイズ）。
 *   基幹のCSVは読むだけ（書き換えない）。
 *
 * 名前の衝突に注意：内部関数はすべて recon_ 接頭辞。
 */

var RECON_CONFIG = {
  SIZES: ['20kg', '50kg', '30kg'],
  LIST_MAX: 80,          // 区分ごとに画面へ出す範囲の数
  IN_STOCK: { '未受検': 1, '受検済': 1, '入庫済': 1 }
};

/* CSVの分類 → アプリのサイズ（純関数）。20kg・30kg・50kg 以外は '' */
function recon_sizeOf_(label) {
  var t = String(label || '').replace(/\s|　/g, '');
  if (/^２０Ｋ|^20K/.test(t)) return '20kg';
  if (/^５０Ｋ|^50K/.test(t)) return '50kg';
  if (/^３０Ｋ|^30K/.test(t)) return '30kg';
  return '';
}

/* 容器番号 "HXR14501" → { pre:'HXR', n:14501, w:5 }（純関数） */
function recon_splitNo_(s) {
  var m = /^([A-Za-z]+)(\d+)$/.exec(String(s || '').trim());
  return m ? { pre: m[1].toUpperCase(), n: Number(m[2]), w: m[2].length } : null;
}

/* CSVの行 → 基幹の在庫の範囲（純関数）。1行目は見出し */
function recon_kikanRows_(values) {
  var out = [];
  (values || []).forEach(function (r, i) {
    if (i === 0) return;
    var size = recon_sizeOf_(r[5]);
    if (!size) return;
    var a = recon_splitNo_(r[7]), b = recon_splitNo_(r[8] || r[7]);
    if (!a || !b || a.pre !== b.pre || b.n < a.n) return;
    var qty = Number(String(r[12] == null ? '' : r[12]).replace(/[^\d.-]/g, '')) || 0;
    if (qty <= 0) return;
    out.push({ size: size, pre: a.pre, a: a.n, b: b.n, w: a.w, 本数: qty,
               仕様: String(r[13] || '').replace(/^"|"$/g, '').replace(/^[−-]+$/, '').trim(),
               刻印月: String(r[6] || '').replace(/^'/, '') });
  });
  return out;
}

/* ロットのいま置場にある番号の範囲（純関数）。残りの番号が '' なら全部、'-' なら無し */
function recon_lotSpans_(lot) {
  var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
  if (!isFinite(a) || !isFinite(b) || b < a) return [];
  var rest = String(lot.残りの番号 || '');
  if (rest === '-') return [];
  if (!rest) return [[a, b]];
  return rest.split(',').map(function (p) {
    var q = p.split('-'); return [Number(q[0]), Number(q[1] == null ? q[0] : q[1])];
  }).filter(function (sp) { return isFinite(sp[0]) && isFinite(sp[1]) && sp[1] >= sp[0]; });
}

/* 突き合わせ（純関数）。kikan = recon_kikanRows_ の結果、lots = lot_readAll_ の結果
 * opt.shipped … 出荷した指図書の範囲 [{prefix,a,b}]（出荷希望日が今日以前）。渡すと、入込場に入っただけの番号も在庫として比べる
 *   ★ 12/3 底黒・小口用の 20kg（HXR14501〜 など）は入込場にあって、基幹では在庫。アプリは入込場に入った番号を「出た」にしていた
 * opt.issued … 指図書ぜんぶの範囲 [{prefix,a,b,no,date,proc}]（proc＝処理日）。
 *   ★ 1/2 50kg「基幹だけ 811本」の中身は、CSVのあとに指図書が出た390本と、基幹では保留が解けた409本だった。「あとで引当」「保留解除」に分ける。
 *     保留のロットでも指図書が出た番号は保留に数えない（12/16 から順に1,399本出ていたのに、保留 1,991本のままだった）
 * opt.csvDay … CSVの日（yyyy-MM-dd）。この日以降に生産したロットは「新しい（まだ基幹に無い）」に分ける */
function recon_compare_(kikan, lots, opt) {
  opt = opt || {};
  var K = {}, A = {}, ALL = {}, W = {}, RES = {}, OUT = {}, HOLD = {}, ISS = {};
  (opt.shipped || []).forEach(function (s) {
    var pre = String(s.prefix || '').toUpperCase();
    if (!pre || !(s.b >= s.a) || s.b - s.a > 5000) return;
    for (var n = Number(s.a); n <= Number(s.b); n++) OUT[pre + ':' + n] = 1;
  });
  (opt.issued || []).forEach(function (s) {
    var pre = String(s.prefix || '').toUpperCase();
    if (!pre || !(s.b >= s.a) || s.b - s.a > 5000) return;
    for (var n = Number(s.a); n <= Number(s.b); n++) { var o = ISS[pre + ':' + n]; if (!o || String(o.proc || '') <= String(s.proc || '')) ISS[pre + ':' + n] = s; }
  });
  (kikan || []).forEach(function (k) {
    W[k.pre] = Math.max(W[k.pre] || 0, k.w);
    for (var n = k.a; n <= k.b; n++) K[k.pre + ':' + n] = k;
  });
  (lots || []).forEach(function (lot) {
    if (RECON_CONFIG.SIZES.indexOf(lot.サイズ) < 0) return;
    var pre = String(lot.容器接頭辞 || '').toUpperCase();
    if (!pre) return;
    var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
    if (!isFinite(a) || !isFinite(b) || b < a || b - a > 5000) return;
    W[pre] = Math.max(W[pre] || 0, String(lot.容器No開始).length);
    // どのロットにも入っている番号（出荷済・取消も）。基幹だけの理由を出すのに使う
    for (var n = a; n <= b; n++) {
      var prev = ALL[pre + ':' + n];
      if (!prev || lot.状態 !== '取消') ALL[pre + ':' + n] = lot;
    }
    if (!RECON_CONFIG.IN_STOCK[lot.状態]) return;
    // ★ 12/3 保留（品質不良など）は基幹の引当可能から外れるので、比べる在庫から外して「保留」に出す
    if (lot.保留 && lot.保留の番号) {
      // ★ 1/2 基幹に合わせる（noda_hold.js）：まだ保留の番号だけ保留、解けて在庫にある番号は在庫、指図書が出た番号は引当・出荷
      lot.保留の番号.forEach(function (sp) { for (var h1 = sp[0]; h1 <= sp[1]; h1++) HOLD[pre + ':' + h1] = lot; });
      (lot.解けた番号 || []).forEach(function (sp) { for (var h2 = sp[0]; h2 <= sp[1]; h2++) A[pre + ':' + h2] = { lot: lot, where: lot.置場番号 ? lot.置場番号 + ' ' + lot.置場名 : '置場なし' }; });
      for (var h3 = a; h3 <= b; h3++) { var k3 = pre + ':' + h3; if (!HOLD[k3] && !A[k3] && !OUT[k3]) RES[k3] = lot; }
      return;
    }
    if (lot.保留) {
      for (var hm = a; hm <= b; hm++) {
        var hk = pre + ':' + hm;
        if (!ISS[hk]) HOLD[hk] = lot; else if (!OUT[hk]) RES[hk] = lot;   // 指図書が出た番号は、出荷の前なら引当・あとなら出た扱い
      }
      return;
    }
    // ★ 12/2 引当（指図書が出て出荷日前）の番号は基幹の引当可能数から外れるので、アプリ側も外す
    recon_spansOf_(lot.引当の番号).forEach(function (sp) {
      for (var m = sp[0]; m <= sp[1]; m++) RES[pre + ':' + m] = lot;
    });
    var here = {};
    recon_lotSpans_(lot).forEach(function (sp) { for (var m = sp[0]; m <= sp[1]; m++) here[m] = 1; });
    var place = lot.置場番号 ? lot.置場番号 + ' ' + lot.置場名 : '置場なし';
    for (var m = a; m <= b; m++) {
      var key = pre + ':' + m;
      if (RES[key]) continue;
      if (here[m]) A[key] = { lot: lot, where: place };
      else if (opt.shipped && !OUT[key]) A[key] = { lot: lot, where: '入込場' };   // 出荷はしていない（入込場に入っただけ）
    }
  });

  var bySize = {};
  RECON_CONFIG.SIZES.forEach(function (s) {
    bySize[s] = { size: s, 基幹: 0, アプリ: 0, 引当: 0, 一致: 0, 基幹だけ: 0, アプリだけ: 0, 底黒: 0, 新しい: 0, 保留: 0, 入込場: 0, あとで引当: 0, 保留解除: 0, lists: { あとで引当: [], 保留解除: [], 基幹だけ: [], アプリだけ: [], 底黒: [], 新しい: [], 保留: [], 入込場: [] } };
  });
  Object.keys(RES).forEach(function (k) { var S0 = bySize[RES[k].サイズ]; if (S0) S0.引当++; });
  var keys = {};
  Object.keys(HOLD).forEach(function (k) { if (!K[k]) keys[k] = 1; });
  Object.keys(K).forEach(function (k) { keys[k] = 1; });
  Object.keys(A).forEach(function (k) { keys[k] = 1; });
  var sorted = Object.keys(keys).map(function (k) { var p = k.split(':'); return { pre: p[0], n: Number(p[1]), k: k }; })
    .sort(function (x, y) { return x.pre < y.pre ? -1 : x.pre > y.pre ? 1 : x.n - y.n; });

  var runs = [];   // 続いている同じ区分・同じ中身の番号をまとめる
  sorted.forEach(function (e) {
    var k = K[e.k], aw = A[e.k], a = aw ? aw.lot : null, hd = HOLD[e.k];
    var size = k ? k.size : a ? a.サイズ : hd.サイズ;
    var S = bySize[size];
    if (!S) return;
    if (k) S.基幹++;
    if (a) S.アプリ++;
    var cat, info;
    if (!k && !a && hd) {
      cat = '保留';
      info = { ロットID: hd.ロットID, 状態: hd.状態, 置場: hd.置場番号 ? hd.置場番号 + ' ' + hd.置場名 : '置場なし', 保留: hd.保留 };
    } else if (k && a) {
      S.一致++;
      if (k.仕様 !== '底黒') return;
      cat = '底黒';
      info = { ロットID: a.ロットID, 状態: a.状態, 置場: aw.where, 刻印月: k.刻印月 };
    } else if (k && ISS[e.k] && opt.csvDay && hold_issueDay_(ISS[e.k]) > opt.csvDay) {
      cat = 'あとで引当';
      info = { 仕様: k.仕様, 刻印月: k.刻印月, アプリ: '指図書 ' + ISS[e.k].no + (ISS[e.k].date ? '（出荷 ' + String(ISS[e.k].date).slice(5).replace('-', '/') + '）' : '') };
    } else if (k && hd) {
      cat = '保留解除';
      info = { 仕様: k.仕様, 刻印月: k.刻印月, アプリ: 'アプリは保留（' + hd.保留 + '・' + hd.ロットID + '）' };
    } else if (k) {
      var any = ALL[e.k], rs = RES[e.k];
      cat = '基幹だけ';
      info = { 仕様: k.仕様, 刻印月: k.刻印月,
               アプリ: rs ? '引当（' + rs.引当の依頼 + '）' : !any ? 'ロット無し' : any.状態 === '出荷済' ? '出荷済（' + any.ロットID + '）' : any.状態 === '取消' ? '取消（' + any.ロットID + '）'
                            : OUT[e.k] ? '指図書で出荷（' + any.ロットID + '）' : '番号は出た扱い（' + any.ロットID + '）' };
    } else {
      // ★ 12/3 落合さん「入込み場にある」（HXR16401〜16900）：入込場は出荷の準備中で、基幹では引当済になっている。食い違いに数えない
      cat = opt.csvDay && String(a.生産日 || '') >= opt.csvDay ? '新しい' : aw.where === '入込場' ? '入込場' : 'アプリだけ';
      info = { ロットID: a.ロットID, 状態: a.状態, 置場: aw.where, 生産日: a.生産日 };
    }
    S[cat]++;
    var sig = cat + '|' + JSON.stringify(info);
    var last = runs.length ? runs[runs.length - 1] : null;
    if (last && last.sig === sig && last.pre === e.pre && last.b === e.n - 1 && last.size === size) { last.b = e.n; last.本数++; return; }
    runs.push({ sig: sig, cat: cat, size: size, pre: e.pre, a: e.n, b: e.n, 本数: 1, info: info });
  });
  runs.forEach(function (r) {
    var L = bySize[r.size].lists[r.cat];
    var w = W[r.pre] || 0;
    L.push(Object.assign({ pre: r.pre, a: recon_pad_(r.a, w), b: recon_pad_(r.b, w), 本数: r.本数 }, r.info));
  });
  RECON_CONFIG.SIZES.forEach(function (s) {
    var S = bySize[s];
    Object.keys(S.lists).forEach(function (c) {
      var L = S.lists[c];
      S.lists[c] = L.slice(0, RECON_CONFIG.LIST_MAX);
      S.lists[c + '_more'] = Math.max(0, L.length - RECON_CONFIG.LIST_MAX);
    });
  });
  return RECON_CONFIG.SIZES.map(function (s) { return bySize[s]; });
}

/* '87301-87400,87450-87460' → [[87301,87400],[87450,87460]]（純関数） */
function recon_spansOf_(text) {
  return String(text || '').split(',').map(function (p) {
    var q = p.trim().split('-'); return [Number(q[0]), Number(q[1] == null ? q[0] : q[1])];
  }).filter(function (sp) { return sp[0] > 0 && isFinite(sp[1]) && sp[1] >= sp[0] && sp[1] - sp[0] <= 5000; });
}

function recon_pad_(n, w) {
  var t = String(n);
  while (t.length < (w || 0)) t = '0' + t;
  return t;
}

/* 画面から：基幹との突き合わせ */
function getStockRecon(force) {
  return nc_cached_('stockRecon3', force, 600, function () {
    var out = { error: null, file: '', sizes: [], at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm') };
    try {
      var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID);
      out.file = f.getName();
      var kikan = recon_kikanRows_(inv_readCsv_(f));
      var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
      var shipped = null, issued = null;
      try { issued = (shipact_index_().ranges || []).filter(function (r) { return r && r.prefix && r.b >= r.a; }); shipped = lot_splitShips_(lot_shipRanges_(shipact_index_()), today).past; } catch (eS) { Logger.log('指図書が読めないので入込場の番号は外したまま: ' + eS); }
      var dk = inv_fileDateKey_(out.file);
      out.csvDay = dk ? String(dk).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') : '';
      out.sizes = recon_compare_(kikan, hold_readLots_(kikan, out.csvDay), { shipped: shipped, issued: issued, csvDay: out.csvDay });
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
