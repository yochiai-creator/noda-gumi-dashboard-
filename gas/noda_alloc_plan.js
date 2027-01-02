/**
 * 野田組 業務ダッシュボード — 引当の案（若い番号から）
 * ------------------------------------------------------------------
 * ★ 12/13 落合さん「開発進めて」：配車・引当アプリ設計書（12/12）の「作る順番」1番目。
 *   配車済みで未出荷の注文に、出せる在庫から「若い番号から」の容器番号の案を出す。**書かない**（見るだけ）。
 *   案があとで出た指図書の番号とどれだけ合うかを見てから、2番目以降（配車ボード・引当を書く）に進む。
 *
 * ★ 出せる在庫 = 生産ロットの「残りの番号」から「引当の番号」（指図書が出て出荷日前のもの）を除いた番号。
 *   状態が 受検済・入庫済 で、保留の無いロットだけ（未受検・保留・出荷済・取消は出さない）。
 *
 * ★ 機種を合わせる（50kg に 123 と 168、20kg に 165 と 166 がある）。
 *   注文：品名から（「２型」＋50kg → 168、新軽量の 50kg → 123、三部製の 20kg → 166、ほかの 20kg → 165）。
 *   ロット：機種コードがあればそれ。無い古いロットは 50kg の HEP 84701 から後を 168（11/6 の切り替え）、
 *   機種名に「三部」があれば 166。分からない機種の注文には案を出さない。
 *
 * 名前の衝突に注意：内部関数はすべて alp_ 接頭辞。
 */

var ALP_CONFIG = { HEP_168_FROM: 84701, SIZES: ['50kg', '20kg'] };

function alp_norm_(s) {
  return String(s || '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[\s　]/g, '');
}

/* 注文の品名 → 機種コード（純関数）。分からなければ '' */
function alp_orderType_(name) {
  var t = alp_norm_(name), size = shpd_size_(name);
  if (size === '50kg') return /2型/.test(t) ? '168' : /新軽量/.test(t) ? '123' : '';
  if (size === '20kg') return /三部/.test(t) ? '166' : /新軽量/.test(t) ? '165' : '';
  return '';
}

/* ロット → 機種コード（純関数）。機種コードが空の古いロットは番号・機種名から */
function alp_lotType_(lot) {
  var code = String(lot.機種コード || '').trim();
  if (code) return code;
  var size = String(lot.サイズ || ''), name = alp_norm_(lot.機種名);
  if (size === '50kg') return String(lot.容器接頭辞 || '').toUpperCase() === 'HEP' && Number(lot.容器No開始) >= ALP_CONFIG.HEP_168_FROM ? '168' : '123';
  if (size === '20kg') return /三部/.test(name) ? '166' : '165';
  return '';
}

/* 番号の範囲から別の範囲を除く（純関数）。spans, minus: [[a,b],…] */
function alp_minus_(spans, minus) {
  var out = spans.map(function (s) { return [s[0], s[1]]; });
  (minus || []).forEach(function (m) {
    var next = [];
    out.forEach(function (s) {
      if (m[1] < s[0] || m[0] > s[1]) { next.push(s); return; }
      if (m[0] > s[0]) next.push([s[0], m[0] - 1]);
      if (m[1] < s[1]) next.push([m[1] + 1, s[1]]);
    });
    out = next;
  });
  return out;
}

/* 出せる在庫（純関数）。→ [{ type, size, prefix, a, b, lot, 置場 }]（接頭辞・番号の若い順） */
function alp_pool_(lots) {
  var out = [];
  (lots || []).forEach(function (l) {
    if (!(l.状態 === '受検済' || l.状態 === '入庫済') || (l.保留 && !(l.解けた番号 || []).length)) return;
    var size = String(l.サイズ || '');
    if (ALP_CONFIG.SIZES.indexOf(size) < 0) return;
    var type = alp_lotType_(l), prefix = String(l.容器接頭辞 || '').toUpperCase();
    alp_minus_(l.保留 ? l.解けた番号 : recon_lotSpans_(l), recon_spansOf_(l.引当の番号)).forEach(function (s) {
      out.push({ type: type, size: size, prefix: prefix, a: s[0], b: s[1], lot: l.ロットID, 置場: l.置場名 || '', w: String(l.容器No開始 || '').length });
    });
  });
  return out.sort(function (x, y) { return x.prefix < y.prefix ? -1 : x.prefix > y.prefix ? 1 : x.a - y.a; });
}

/* 注文に若い番号から割り当てる（純関数）。orders: [{ key, type, size, qty }]（この順に取る）。
   → { <key>: { 番号: ['HEP87401〜87432', …], 本数, 不足, 置場: [...] } } */
function alp_plan_(orders, pool) {
  var left = pool.map(function (p) { return Object.assign({}, p); });
  var pad = function (n, w) { var t = String(n); while (t.length < (w || 0)) t = '0' + t; return t; };
  var res = {};
  (orders || []).forEach(function (o) {
    var need = Number(o.qty) || 0, r = { 番号: [], 本数: 0, 不足: 0, 置場: [] };
    left.forEach(function (p) {
      if (need <= 0 || p.type !== o.type || p.size !== o.size || p.a > p.b) return;
      var n = Math.min(need, p.b - p.a + 1), from = p.a, to = p.a + n - 1;
      r.番号.push(p.prefix + pad(from, p.w) + (from === to ? '' : '〜' + pad(to, p.w)));
      if (p.置場 && r.置場.indexOf(p.置場) < 0) r.置場.push(p.置場);
      r.本数 += n; need -= n; p.a = to + 1;
    });
    r.不足 = Math.max(0, need);
    res[o.key] = r;
  });
  return res;
}

/* 全部の注文（ordw_all_ の行）に引当の案を付ける（純関数）。配車済みで未出荷の計画表の注文だけ。
   取る順は 配車の日 → 希望日 → 依頼No */
function alp_attach_(all, lots) {
  var pool = alp_pool_(lots);
  var want = (all || []).filter(function (o) { return o.配車 && !o.指図書 && !(o.出荷 && o.出荷.済) && o.機種; })
    .sort(function (a, b) {
      var da = a.配車[0].日, db = b.配車[0].日;
      return da < db ? -1 : da > db ? 1 : (a.希望日 < b.希望日 ? -1 : a.希望日 > b.希望日 ? 1 : (a.依頼No < b.依頼No ? -1 : 1));
    });
  // 一部出荷の注文は残りの本数だけ
  var need = function (o) { return Math.max(0, (Number(o.本数) || 0) - (o.出荷 ? Number(o.出荷.本数) || 0 : 0)); };
  var plan = alp_plan_(want.map(function (o, i) { return { key: i, type: o.機種, size: o.サイズ, qty: need(o) }; }), pool);
  want.forEach(function (o, i) { o.引当案 = plan[i]; });
  return { 注文: want.length, 本数: want.reduce(function (t, o) { return t + need(o); }, 0),
           不足: want.reduce(function (t, o) { return t + o.引当案.不足; }, 0) };
}
