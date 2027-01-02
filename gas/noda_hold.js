/**
 * 野田組 業務ダッシュボード — 保留（品質不良など）を番号ごとに見る
 * ------------------------------------------------------------------
 * ★ 1/2 落合さん「品質不良の保留は、基幹に合わせる」→「1」。
 *   保留はロット（100本）ごとに付けるが、基幹では若い番号から順に解けて使われていく。
 *   HEP84701〜87100 の2,400本は、12/16 から1,399本に指図書が出て、409本が引き当てできるようになっていたのに、
 *   アプリは全部を保留に数え、「指図書の容器に保留が混ざっている（差し替えが要る）」も出していた。
 *
 * ★ 解けたとみなす番号（ロットの「保留」の印は変えない。読むときに計算するだけ）
 *   1. 保留にした日より後に作られた指図書に載っている
 *   2. 保留にした日より後の在庫照会CSVで、引き当てできる（仕様が「修正待ち」「その他」のものは除く）
 *   ★ 保留にした日までに出ていた指図書の番号は保留のまま（差し替えの知らせを出すため）。
 *   ロットごと保留を解かないこと：基幹にも無いとびとびの番号（392本）まで在庫に戻ってしまう。
 *
 * 名前の衝突に注意：内部関数はすべて hold_ 接頭辞。
 */
var HOLD_CONFIG = { NG_SPEC: /修正待ち|その他/, CACHE: 'holdLeft1' };

/* 指図書がいつ出たか（純関数）。処理日は読み違い（2025年・2020年）があるので、取込日と30日より離れていたら取込日 */
function hold_issueDay_(r) {
  var p = String((r && r.proc) || '').slice(0, 10), a = String((r && r.at) || '').slice(0, 10), t = function (d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) : null; };
  if (t(p) == null) return a;
  return t(a) != null && Math.abs(t(a) - t(p)) > 30 * 86400000 ? a : p;
}

/* 保留のロットに、まだ保留の番号（保留の番号）と、解けて在庫にある番号（解けた番号）を付ける（純関数。lots を書き換えて返す）。
   kikan: recon_kikanRows_（読めなければ null）、csvDay: CSVの日、issued: shipact_index_().ranges */
function hold_attach_(lots, kikan, csvDay, issued) {
  var held = (lots || []).filter(function (l) { return l.保留; });
  if (!held.length) return lots;
  held.forEach(function (l) {
    var pre = String(l.容器接頭辞 || '').toUpperCase(), a = Number(l.容器No開始), b = Number(l.容器No終了), day = String(l.保留日 || '');
    if (!(b >= a) || b - a > 5000) return;
    var S = {};   // 番号 → 'i'（後の指図書）/ 'f'（CSVで引き当てできる）
    if (kikan && csvDay && csvDay > day) kikan.forEach(function (k) {
      if (k.pre !== pre || k.b < a || k.a > b || HOLD_CONFIG.NG_SPEC.test(k.仕様 || '')) return;
      for (var n = Math.max(a, k.a); n <= Math.min(b, k.b); n++) S[n] = 'f';
    });
    (issued || []).forEach(function (r) {
      if (!r || String(r.prefix || '').toUpperCase() !== pre || r.b < a || r.a > b || r.b - r.a > 5000) return;
      if (hold_issueDay_(r) <= day) return;
      for (var n = Math.max(a, Number(r.a)); n <= Math.min(b, Number(r.b)); n++) if (S[n] !== 'f' || hold_issueDay_(r) > String(csvDay || '')) S[n] = 'i';
    });
    var pick = function (fn) { var out = []; for (var n = a; n <= b; n++) { if (!fn(S[n])) continue; var l2 = out[out.length - 1]; if (l2 && l2[1] === n - 1) l2[1] = n; else out.push([n, n]); } return out; };
    l.保留の番号 = pick(function (x) { return !x; });
    l.解けた番号 = pick(function (x) { return x === 'f'; });
  });
  return lots;
}
function hold_count_(spans) { return (spans || []).reduce(function (t, s) { return t + s[1] - s[0] + 1; }, 0); }
/* ロットの lo〜hi のうち保留の本数（純関数）。番号が付いていなければ（計算できなかった）ロット全部が保留 */
function hold_in_(lot, lo, hi) {
  if (!lot || !lot.保留) return 0;
  if (!lot.保留の番号) return hi - lo + 1;
  return lot.保留の番号.reduce(function (t, s) { return t + Math.max(0, Math.min(hi, s[1]) - Math.max(lo, s[0]) + 1); }, 0);
}

/* 生産ロットを読み、保留を番号ごとにして返す。CSVや指図書が読めなければ、今までどおりロット全部を保留に */
function hold_readLots_(kikan, csvDay) {
  var lots = lot_readAll_();
  if (!lots.some(function (l) { return l.保留; })) return lots;
  try {
    if (!kikan) {
      var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID), k = String(inv_fileDateKey_(f.getName()) || '');
      kikan = recon_kikanRows_(inv_readCsv_(f));
      csvDay = k.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    }
    var idx = shipact_index_();
    if (idx.error) throw new Error(idx.error);
    hold_attach_(lots, kikan, csvDay, idx.ranges || []);
    var left = {}; lots.forEach(function (l) { if (l.保留の番号) left[l.ロットID] = hold_count_(l.保留の番号); });
    nc_put_(HOLD_CONFIG.CACHE, left, 21600);   // 生産ロットの一覧の「残り n本」に使う
  } catch (e) { Logger.log('保留を番号ごとに見られない（ロット全部を保留に）: ' + String(e)); }
  return lots;
}
