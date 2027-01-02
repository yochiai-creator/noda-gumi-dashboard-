/**
 * 野田組 業務ダッシュボード — 番号で調べる（トレーサビリティ）
 * ------------------------------------------------------------------
 * ★ 12/4 落合さん：出荷（受注・在庫・出荷システムにする順番の4番目）で「番号で出荷先を調べる」。
 *   容器番号を1つ入れると、
 *     ・どのロットか（生産日・機種・状態・置場・保留・引当）
 *     ・どの指図書で出たか／出る予定か（依頼No・出荷希望日・出荷先・住所）
 *     ・基幹の在庫照会CSV（いちばん新しいもの）に在庫として載っているか
 *   を1画面で出す。読むだけで、何も書かない。
 *
 * ★ 番号は「HEP85123」「hep 85123」「ＨＥＰ８５１２３」でよい。接頭辞を省いた「85123」は、
 *   どの接頭辞でも当たるものを全部出す（20kg と 50kg で同じ数字があるため、接頭辞も出す）。
 *
 * 名前の衝突に注意：内部関数はすべて trace_ 接頭辞。
 */

/* 入れた文字 → { pre, n }（純関数）。読めなければ null */
function trace_parse_(text) {
  var s = String(text == null ? '' : text).replace(/[Ａ-Ｚａ-ｚ０-９]/g, function (c) {
    return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
  }).replace(/[\s　\-－‐_]/g, '').toUpperCase();
  var m = /^([A-Z]*)(\d{1,7})$/.exec(s);
  if (!m) return null;
  return { pre: m[1], n: Number(m[2]), text: m[1] + m[2] };
}

/* 範囲 [[a,b],…] に n が入るか（純関数） */
function trace_inSpans_(spans, n) {
  return (spans || []).some(function (sp) { return sp[0] <= n && n <= sp[1]; });
}

/* 「100-150,170」→ [[100,150],[170,170]]（純関数） */
function trace_spansOf_(text) {
  var t = String(text || '').trim();
  if (!t || t === '-') return [];
  return t.split(',').map(function (p) {
    var q = p.split('-');
    return [Number(q[0]), Number(q[1] == null || q[1] === '' ? q[0] : q[1])];
  }).filter(function (sp) { return isFinite(sp[0]) && isFinite(sp[1]); });
}

/* 調べる本体（純関数）。
   lots: lot_readAll_()、ranges: shipact_index_().ranges、kikan: recon_kikanRows_()（無ければ null）、today: 'yyyy-MM-dd' */
function trace_find_(q, lots, ranges, kikan, today) {
  var out = { q: q ? q.text : '', lots: [], ships: [], kikan: [], kikanRead: !!kikan, 状態: '', 説明: '' };
  if (!q) { out.状態 = '番号が読めません'; return out; }
  var n = q.n;
  var hitPre = function (p) { return !q.pre || String(p || '').toUpperCase() === q.pre; };

  (lots || []).forEach(function (lot) {
    var a = Number(lot.容器No開始), b = Number(lot.容器No終了);
    if (!hitPre(lot.容器接頭辞) || !(a <= n && n <= b)) return;
    var rest = String(lot.残りの番号 || '');
    var inPlace = rest === '' ? true : rest === '-' ? false : trace_inSpans_(trace_spansOf_(rest), n);
    out.lots.push({ ロットID: lot.ロットID, 番号: lot.容器接頭辞 + a + '〜' + b, 接頭辞: lot.容器接頭辞,
                    生産日: lot.生産日, 機種名: lot.機種名 || '', サイズ: lot.サイズ, 状態: lot.状態,
                    受検日: lot.受検日 || '', 入庫日: lot.入庫日 || '',
                    置場: lot.置場番号 ? (lot.置場番号 + ' ' + (lot.置場名 || '')).trim() : '',
                    置場にある: inPlace && lot.状態 !== '取消',
                    保留: hold_in_(lot, n, n) ? lot.保留 : '', 保留日: hold_in_(lot, n, n) ? lot.保留日 || '' : '',
                    引当: trace_inSpans_(trace_spansOf_(lot.引当の番号), n) ? (lot.引当の依頼 || '引当') : '' });
  });

  (ranges || []).forEach(function (r) {
    if (!r || !hitPre(r.prefix) || !(r.a <= n && n <= r.b)) return;
    out.ships.push({ 依頼No: r.no, 枝番: r.eda || '', 版: r.ver || 0, 出荷希望日: r.date || '',
                     出た: !r.date || String(r.date) <= today, 出荷先: r.name || '', 出荷先コード: r.code || '',
                     住所: r.addr || '', 品名: r.item || '', サイズ: r.size || '', 数量: r.qty || 0,
                     番号: r.prefix + r.a + (r.a === r.b ? '' : '〜' + r.b), 接頭辞: r.prefix, 検算: r.check || '',
                     url: r.fileId && typeof shipact_fileUrl_ === 'function' ? shipact_fileUrl_(r.fileId) : '' });
  });
  out.ships.sort(function (x, y) { return String(y.出荷希望日).localeCompare(String(x.出荷希望日)); });

  (kikan || []).forEach(function (k) {
    if (!hitPre(k.pre) || !(k.a <= n && n <= k.b)) return;
    out.kikan.push({ 番号: k.pre + k.a + (k.a === k.b ? '' : '〜' + k.b), 接頭辞: k.pre, サイズ: k.size,
                     本数: k.本数, 仕様: k.仕様 || '', 刻印月: k.刻印月 || '' });
  });

  /* いまどうなっているか（いちばん大事な1行） */
  var gone = out.ships.filter(function (s) { return s.出た; });
  var soon = out.ships.filter(function (s) { return !s.出た; });
  var lot = out.lots[0];
  if (gone.length) {
    out.状態 = '出荷済';
    out.説明 = (gone[0].出荷希望日 || '日付なし') + '　' + (gone[0].出荷先 || '出荷先不明') + '（' + gone[0].依頼No + '）';
  } else if (soon.length) {
    out.状態 = '出荷予定';
    out.説明 = soon[soon.length - 1].出荷希望日 + '　' + (soon[soon.length - 1].出荷先 || '出荷先不明') + '（' + soon[soon.length - 1].依頼No + '）';
  } else if (lot && lot.保留) {
    out.状態 = '保留';
    out.説明 = lot.保留 + (lot.置場 ? '　置場 ' + lot.置場 : '');
  } else if (lot && lot.状態 !== '取消') {
    out.状態 = lot.置場にある ? '在庫' : lot.状態;
    out.説明 = lot.状態 + (lot.置場 ? '　置場 ' + lot.置場 : '');
  } else if (out.kikan.length) {
    out.状態 = '在庫';
    out.説明 = '基幹の在庫に載っている（アプリにロットは無い）';
  } else {
    out.状態 = '見つかりません';
    out.説明 = lot ? 'ロットは取消' : 'ロットにも指図書にも基幹の在庫にも無い番号です';
  }
  return out;
}

/* 画面から：番号で調べる */
function traceContainer(text) {
  var q = trace_parse_(text);
  if (!q) return { error: '番号が読めません（例：HEP85123）', q: String(text || '') };
  var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
  var kikan = null, file = '', notes = [];
  try {
    var f = inv_getLatestCsv_(INV_CONFIG.FOLDER_ID);
    file = f.getName();
    kikan = recon_kikanRows_(inv_readCsv_(f));
  } catch (e) { notes.push('基幹の在庫照会CSVが読めませんでした: ' + String(e && e.message || e)); }
  var ranges = [];
  try { ranges = shipact_index_().ranges || []; } catch (e2) { notes.push('指図書が読めませんでした: ' + String(e2 && e2.message || e2)); }
  var out = trace_find_(q, hold_readLots_(), ranges, kikan, today);
  out.file = file;
  out.notes = notes;
  out.error = null;
  return out;
}
