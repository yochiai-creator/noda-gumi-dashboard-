/**
 * 野田組 業務ダッシュボード — 引当の案の当たり具合（案 と あとで出た指図書の番号を比べる）
 * ------------------------------------------------------------------
 * ★ 12/14 落合さん「開発進めて」：配車・引当アプリ設計書の作る順番1の残り
 *   「配車済みの注文に若い番号からの案を出し、後で出た指図書の番号とどれだけ合うか比べる」。
 *   案は毎日変わる（在庫も配車も動く）ので、注文ごとに「指図書が出る前の最後の案」を記録しておき、
 *   指図書が出たら、その容器番号と何本重なるかを見る。
 *
 * ★ 記録はダッシュボードの置場容量スプレッドシートの「引当案の記録」シート（このアプリ専用。基幹・入込場マスタには書かない）。
 *   1行 = 注文（依頼No-枝番・サイズ）。指図書が出るまでは毎回上書き、出たら止まる（その案で比べる）。60日より古い行は消す。
 *
 * 名前の衝突に注意：内部関数はすべて alc_ 接頭辞。
 */

var ALC_CONFIG = {
  SHEET: '引当案の記録',
  HEADERS: ['依頼No', '枝番', 'サイズ', '機種', '配車日', '本数', '案', '不足', '最初の記録日', '最後の記録日'],
  KEEP_DAYS: 60,
  SHOW: 30      // 画面に出す比べた注文の数（新しい順）
};

/* 'HEP87401〜87432' / 'HXR06001' → { p, a, b }（純関数）。読めなければ null */
function alc_parseSpan_(s) {
  var m = /^([A-Za-z]+)(\d+)(?:〜(\d+))?$/.exec(String(s || '').trim());
  if (!m) return null;
  var a = Number(m[2]), b = m[3] ? Number(m[3]) : a;
  return b >= a ? { p: m[1].toUpperCase(), a: a, b: b } : null;
}

/* 2つの範囲の集まりの重なる本数（純関数）。xs, ys: [{p,a,b}] */
function alc_overlap_(xs, ys) {
  var n = 0;
  (xs || []).forEach(function (x) {
    (ys || []).forEach(function (y) {
      if (x.p !== y.p) return;
      var a = Math.max(x.a, y.a), b = Math.min(x.b, y.b);
      if (b >= a) n += b - a + 1;
    });
  });
  return n;
}

function alc_key_(no, eda, size) { return String(no) + '-' + (Number(eda) || 0) + '|' + size; }

/* 記録を今日の案で更新する（純関数）。
   rows: シートの行（work_table_ の形）、all: 全部の注文（引当案つき）、acts: alc_acts_ の結果（指図書の範囲）。
   → 新しい行の配列（見出しの順の値）。指図書が出た注文の行は変えない。KEEP_DAYS より古い行は捨てる */
function alc_update_(rows, all, acts, today) {
  var cut = dgrid_shiftDate_(today, -ALC_CONFIG.KEEP_DAYS);
  var by = {}, order = [];
  (rows || []).forEach(function (r) {
    if (!r.依頼No || String(r.最後の記録日 || '') < cut) return;
    var k = alc_key_(r.依頼No, r.枝番, r.サイズ);
    if (!by[k]) order.push(k);
    by[k] = r;
  });
  (all || []).forEach(function (o) {
    var p = o.引当案;
    if (!p || !(p.本数 > 0)) return;
    var k = alc_key_(o.依頼No, o.枝番, o.サイズ), old = by[k];
    // 指図書が出たあと（ふつうは計画表から消えるので来ない）は止める。前の分納の指図書（記録より前の日）は数えない
    if (alc_spansAfter_(acts[k], old && old.最初の記録日 ? old.最初の記録日 : today).length) return;
    if (!old) order.push(k);
    by[k] = { 依頼No: o.依頼No, 枝番: String(Number(o.枝番) || 0), サイズ: o.サイズ, 機種: o.機種 || '',
              配車日: o.配車 && o.配車[0] ? o.配車[0].日 : '', 本数: String(p.本数 + p.不足), 案: p.番号.join(','),
              不足: String(p.不足 || 0), 最初の記録日: old && old.最初の記録日 ? old.最初の記録日 : today, 最後の記録日: today };
  });
  return order.map(function (k) { var r = by[k]; return ALC_CONFIG.HEADERS.map(function (h) { return String(r[h] == null ? '' : r[h]); }); });
}

/* 案と指図書を比べる（純関数）。
   rows: 記録の行、acts: alc_acts_ の結果。指図書は記録を始めた日から先の出荷希望日のものだけ（前の分納は外す）。
   → { 件数, 本数, 一致本数, 全部: n, 一部: n, 外れ: n, 待ち: n, list: [{依頼No, 枝番, サイズ, 配車日, 案, 指図書, 本数, 一致}] } */
function alc_compare_(rows, acts) {
  var out = { 件数: 0, 本数: 0, 一致本数: 0, 全部: 0, 一部: 0, 外れ: 0, 待ち: 0, list: [] };
  (rows || []).forEach(function (r) {
    var xs = alc_spansAfter_(acts[alc_key_(r.依頼No, r.枝番, r.サイズ)], r.最初の記録日);
    if (!xs.length) { out.待ち++; return; }
    var spans = xs.map(function (x) { return x.s; }), day = xs.reduce(function (d, x) { return x.日 > d ? x.日 : d; }, '');
    var plan = String(r.案 || '').split(',').map(alc_parseSpan_).filter(Boolean);
    var n = spans.reduce(function (t, s) { return t + (s.b - s.a + 1); }, 0);
    if (!n || !plan.length) return;
    var hit = Math.min(n, alc_overlap_(plan, spans));
    out.件数++; out.本数 += n; out.一致本数 += hit;
    if (hit >= n) out.全部++; else if (hit > 0) out.一部++; else out.外れ++;
    out.list.push({ 依頼No: r.依頼No, 枝番: r.枝番, サイズ: r.サイズ, 配車日: r.配車日, 出荷日: day,
                    案: plan.map(alc_spanText_), 指図書: spans.map(alc_spanText_), 本数: n, 一致: hit });
  });
  out.list.sort(function (a, b) { return a.出荷日 < b.出荷日 ? 1 : a.出荷日 > b.出荷日 ? -1 : 0; });
  out.list = out.list.slice(0, ALC_CONFIG.SHOW);
  return out;
}

/* 指図書の範囲を注文ごとに（純関数）。sz = work_orders_ の結果（範囲つき）→ { key: [{ s: {p,a,b}, 日 }] } */
function alc_acts_(sz) {
  var acts = {};
  (sz || []).forEach(function (o) {
    if (!o.範囲) return;
    var k = alc_key_(o.no, o.eda, shpd_size_(o.size));
    (acts[k] = acts[k] || []).push({ s: o.範囲, 日: o.date });
  });
  return acts;
}

/* 記録を始めた日から先の出荷希望日の指図書だけ（前の分納は外す） */
function alc_spansAfter_(xs, from) { return (xs || []).filter(function (x) { return x.日 >= String(from || ''); }); }

function alc_spanText_(s) { return s.p + s.a + (s.b > s.a ? '〜' + s.b : ''); }

/* getOrderWatch から：今日の案を記録し、当たり具合を返す。sz = work_orders_ の指図書（範囲つき） */
function alc_run_(all, sz, today) {
  var sh = work_sheet_(ALC_CONFIG.SHEET, ALC_CONFIG.HEADERS);
  var rows = work_table_(sh.getDataRange().getValues());
  var acts = alc_acts_(sz);
  var next = alc_update_(rows, all, acts, today);
  var lock = LockService.getScriptLock();
  if (lock.tryLock(10000)) {
    try {
      var last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, ALC_CONFIG.HEADERS.length).clearContent();
      if (next.length) sh.getRange(2, 1, next.length, ALC_CONFIG.HEADERS.length).setNumberFormat('@').setValues(next);
    } finally { lock.releaseLock(); }
  }
  var kept = next.map(function (v) { var r = {}; ALC_CONFIG.HEADERS.forEach(function (h, i) { r[h] = v[i]; }); return r; });
  return alc_compare_(kept, acts);
}
