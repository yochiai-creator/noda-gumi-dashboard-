/**
 * 野田組 業務ダッシュボード — 出荷実績：チェック済の作業指示一覧表 → 注文を「出荷済み」に
 * ------------------------------------------------------------------
 * ★ 12/12 落合さん（受注出荷システムにする流れの「出荷実績」の部分）：
 *   指図書書き込みアプリでチェックされ、チェック完了フォルダに保存された作業指示一覧表をもとに、
 *   受注（全部の注文）と出荷（出荷の進捗）の該当注文を「出荷済み」にする。
 *   受注台帳の一本化・ワンライティングへの集計・納品書／請求書は今回はやらない。
 *
 * ★ どこを見るのか（12/12 Drive で確かめた）
 *     ◆チェック完了 / 2026年 / 12月 / 作業指示一覧表 / 26.12.08_作業指示一覧表.pdf   … チェック済（書き込みアプリが置く）
 *     ◆容器種類別 / 作業指示一覧表 / 26.12.16_作業指示一覧表.pdf                     … チェック前（ここは見ない）
 *     '004_要確認 / 出荷日超過 / 26.12.09_作業指示一覧表.pdf                        … チェックされずに出荷日が過ぎたもの。
 *       12/12 落合さん「出荷済みだよ」で、これも出荷済み（出荷日超過）として数える
 *   名前は「YY.MM.DD_作業指示一覧表.pdf」。出し直しは「…_作業指示一覧表_2.pdf」。
 *   チェックは出荷日の朝（8時ごろ）に付いている（11/20・11/27・12/4・12/8 の作成時刻）＝積み込みの確認。
 *
 * ★ 中身（PDFを文字にしたもの）
 *   ページごとに「作業指示一覧表 出荷日： 26/12/08 … 168 新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器」、
 *   行は「26-30792-0-2 （株）ホームエネルギー関 ＨＥ関東 小山 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 875 32 HEP87401 HEP87432」
 *   ＝ 依頼No-枝番-行番号・マーク名称・出荷先・運送・…・グループNo・数量・容器番号の開始・終了。
 *   出荷確認欄の手書きのチェックは文字にならないので見ない（フォルダにあること＝チェック済）。
 *   空気槽など容器番号が「260239,260240」の行は数えない（LP容器の注文と結びつかない）。
 *
 * ★ 照合の単位は「依頼No-枝番」（既定）。理由：
 *   ・受注出荷計画表の注文の行が依頼No-枝番ごと（容器番号は計画表に無い）
 *   ・一覧表は1つの依頼No-枝番を置場・グループごとに -1 -2 -3 と分けて書くので、行番号は足し合わせる
 *   ・数量の合計が注文の本数以上なら「出荷済み」、足りなければ「一部出荷 x/y」
 *   容器番号の範囲は行ごとに残す（あとで容器単位にしたくなったとき・確かめるとき用）。
 *
 * ★ 12/29 落合さん（受注 12/25「希望日を過ぎた」26件・2,462本「これ出荷できてないの？」。全部出ていた）：
 *   12/25 の作業指示一覧表だけ Drive に無く、その日の注文が全部「未出荷」で残っていた。
 *   集計業務の入力シート（野田組_集計業務ワンライティングフォーマットの「入力用マスター」）に「出荷数」と入力された注文も
 *   出荷済みにする。一覧表に載っている分は数えない（shpd_supplement_）。読むだけで、何も書かない。
 *
 * 30分キャッシュ（SHPD_CONFIG.CACHE。読み終わっていなければ5分）。先読み（30分おき）で作る。PDFを文字にするのは1ファイル数秒かかるので、ファイルごとに
 * id＋更新日時で6時間キャッシュ（shpdF2_…。12/12 名前を足したので鍵を変えた）。名前の衝突に注意：内部関数はすべて shpd_ 接頭辞。
 */

var SHPD_CONFIG = {
  FOLDER_NAME: '作業指示一覧表',
  // ★ 12/12 落合さん「出荷済みだよ」：チェックされないまま出荷日が過ぎた一覧表は、振り分けが次の朝に
  //   '004_要確認 / 出荷日超過 に移す（12/1・12/9・12/10・12/11 がそうだった）。これも出荷済みとして数える
  OVERDUE_FOLDER: '1-r5wN5162_n3cXa6iHh8b9d1l-KRIeSN',
  // ★ 12/13 落合さん「受注がおかしい」：12/12 の夜から、出荷日が過ぎた一覧表は ◆容器種類別/作業指示一覧表 に
  //   残る（印 keepAfterShip）ようになった（12/1・12/9〜11 が戻された）。ここの一覧表も、出荷日が今日より前なら出荷済みとして数える
  PENDING_FOLDER: '1ZmLvraff3wjf8Uj3acVCjFfTMpmIHmXU',
  MONTHS_BACK: 2,      // 今月と、その前の2か月（計画表に残っている古い注文のため）
  // ★ 12/29 集計業務の入力シート（読むだけ）。日付・依頼No・作業項目・数量の列は見出しの名前で探す
  INPUT_SS: '1UpZBgsY2ue0L0bm2GRryn6YLNJjP59vCS-BxObO1vfw',
  INPUT_SHEET: '入力用マスター',
  INPUT_TAIL: 20000,   // 末尾から読む行数（12月は25日までで約5,000行）
  INPUT_NEAR: 7,       // 一覧表の日と入力の日がこの日数までずれていても、同じ出荷とみなす
  CACHE: 'shipDone5',   // 12/29 入力シートの「出荷数」も足した。 12/12 出荷日超過も足した。12/13 ◆容器種類別の出荷日が過ぎた一覧表も
  TTL: 1800,
  NEW_MIN: 2,          // 作ってからこの分数以内なら「読み直す」でも読み直さない
  FILE_TTL: 21600,
  BUDGET_MS: 90000     // 1回で文字にする時間の上限。超えたら残りは次の回（先読みが30分おき）。12/12 先読み全体が6分を超えないよう150→90秒
};

// ===== 純関数 =====

/* 「26.12.08_作業指示一覧表.pdf」「26.11.02_作業指示一覧表_2.pdf」→ '2026-12-08'。違う名前は null */
function shpd_fileDate_(name) {
  var m = /^(\d{2})\.(\d{1,2})\.(\d{1,2})_作業指示一覧表/.exec(String(name || ''));
  if (!m) return null;
  var p2 = function (x) { return (Number(x) < 10 ? '0' : '') + Number(x); };
  return '20' + m[1] + '-' + p2(m[2]) + '-' + p2(m[3]);
}

/* 一覧表の文字 → 行 [{ no:'26-30792', eda:'0', line:'2', qty:32, from:'HEP87401', to:'HEP87432', item, size }]
   ★ 1ページに品名のまとまりが2つ以上あることがある（12/7：123 の下に 168）。「合計：」で区切って、
     まとまりごとに見出しの品名（「168 新軽量２型 …ＬＰガス容器」）をその行のサイズにする */
function shpd_parseText_(text) {
  var t = String(text || '').replace(/\u3000/g, ' ');
  var out = [];
  t.split(/合計[：:]\s*[\d,]*/).forEach(function (seg) {
    var im = /\d{3}\s+([^\n]*?ＬＰガス容器[^\s]*)/.exec(seg);
    var item = im ? im[1].trim() : '';
    var size = item ? srdy_size_(item) : '';
    // 行の頭（依頼No-枝番-行番号）で切る
    var heads = [], re = /(\d{2})-(\d{3,6})-(\d+)-(\d+)\s/g, m;
    while ((m = re.exec(seg)) !== null) heads.push({ at: m.index, end: re.lastIndex, m: m });
    heads.forEach(function (h, i) {
      // ★ まとまりが次のページに続くと、ページの最後の行のあとに次のページの見出しが来る。そこで切る
      /* ★ 12/16 落合さん（佐伯 26-30786「一覧表に15本」）：ページのいちばん下の行（26-30786-0-3 85本）を読み落としていた。
           文字にしたときに、そのあとへ次のページの「出荷日：」「作業担当：」が先に来たり、チェックの印が字になって付いたりすると、
           行の終わりに容器番号が来ないため。見出しの字でも切り、行の中で最後の「数量 容器番号 容器番号」を取る */
      var chunk = seg.slice(h.end, i + 1 < heads.length ? heads[i + 1].at : seg.length)
        .split(/作業指示一覧表|出荷日\s*[：:]|処理日|作業担当|指示印/)[0].replace(/\s+/g, ' ');
      var all = (' ' + chunk.trim()).match(/\s\d{1,4}\s+[A-Z]{2,4}\d{3,7}\s+[A-Z]{2,4}\d{3,7}(?![0-9])/g);
      var r = all ? /\s(\d{1,4})\s+([A-Z]{2,4}\d{3,7})\s+([A-Z]{2,4}\d{3,7})/.exec(all[all.length - 1]) : null;
      if (!r) return;   // 容器番号の無い行（空気槽・アームなど）
      // ★ 12/12「注文おかし」：指図書の出荷先名は空いていたり化けていたりする。一覧表の「マーク名称 出荷先」（運送の前まで）も持つ
      var wm = /^(.*?)\s+\S+\s+---\s/.exec(chunk.trim());
      out.push({ no: h.m[1] + '-' + h.m[2], eda: String(Number(h.m[3])), line: h.m[4], qty: Number(r[1]),
                 from: r[2], to: r[3], item: item, size: size, who: wm ? wm[1].trim() : '' });
    });
  });
  return out;
}

/* 品名・サイズの字 → '50kg' '8kg' など（純関数）。全角も読む。
   ★ 12/12 見直し：srdy_size_ は 20/30/50kg しか返さないので、8kg・10kg・5kg・2kg の一覧表・指図書・計画表が
     ちがうサイズとして突き合わなかった。照合はすべてこれで（同じ依頼No-枝番に 50kg と 20kg が載ることがある） */
function shpd_size_(name) {
  var t = String(name || '').replace(/[０-９．Ａ-Ｚａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  var m = /(\d+(?:\.\d+)?)\s*kg/i.exec(t);
  return m ? Number(m[1]) + 'kg' : '';
}

function shpd_key_(no, eda) { return String(no) + '-' + String(eda == null || eda === '' ? 0 : Number(eda)); }

/* 一覧表ごとの行 → 依頼No-枝番ごと（純関数）。lists: [{ date, name, rows }]
   明細 = [{ 日, サイズ, 本数 }]（サイズは一覧表の品名の見出しから）。同じ日の同じ行（依頼No-枝番-行番号・容器番号の頭）は1回だけ数える */
function shpd_index_(lists) {
  var idx = {}, seen = {};
  (lists || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (L) {
    (L.rows || []).forEach(function (r) {
      var k = shpd_key_(r.no, r.eda);
      var once = L.date + '|' + k + '-' + r.line + '|' + r.from;
      if (seen[once]) return;
      seen[once] = true;
      var size = shpd_size_(r.item) || r.size || '';
      var e = idx[k] = idx[k] || { 本数: 0, 日: [], 明細: [], 範囲: [], 名前: '', サイズ: '' };
      if (!e.名前 && r.who) e.名前 = r.who;
      if (!e.サイズ && size) e.サイズ = size;
      e.本数 += r.qty;
      var m = e.明細.filter(function (x) { return x.日 === L.date && x.サイズ === size; })[0];
      if (m) m.本数 += r.qty; else e.明細.push({ 日: L.date, サイズ: size, 本数: r.qty });
      if (e.日.indexOf(L.date) === -1) e.日.push(L.date);
      if (e.範囲.length < 20) e.範囲.push(r.from === r.to ? r.from : r.from + '〜' + r.to);
    });
  });
  return idx;
}

/* 明細のうち、サイズが合い（size が null ならサイズを問わない）、日が after より後のもの（純関数） */
function shpd_rows_(e, size, after) {
  return ((e && e.明細) || []).filter(function (m) {
    return (size == null || m.サイズ === size) && (!after || m.日 > after);
  });
}

/* 注文（本数）に出荷の状態を付ける（純関数）。→ null / { 済, 本数, 日 }
   size：注文のサイズ（shpd_size_ の形）。after：計画表の日付など、それより後の一覧表だけ数えるとき */
function shpd_state_(idx, no, eda, qty, size, after) {
  var rows = shpd_rows_(idx && idx[shpd_key_(no, eda)], size, after);
  if (!rows.length) return null;
  var q = rows.reduce(function (a, m) { return a + m.本数; }, 0);
  var last = rows.reduce(function (a, m) { return m.日 > a ? m.日 : a; }, '');
  return { 済: q > 0 && q >= (Number(qty) || 0), 本数: q, 日: last };
}

/* その日の一覧表に載った本数（純関数）。入力シートから足した分（元: '入力'）は数えない
   （配車表との突き合わせと「出荷（一覧表チェック）」は一覧表だけで見る） */
function shpd_onDate_(idx, no, eda, date, size) {
  return shpd_rows_(idx && idx[shpd_key_(no, eda)], size, null)
    .filter(function (m) { return m.日 === date && m.元 !== '入力'; })
    .reduce(function (a, m) { return a + m.本数; }, 0);
}

/* 指図書（同じ依頼No-枝番・サイズの何枚か）に一覧表の本数を割り当てる（純関数）。
   ★ 12/12 見直し：分納（11/25 に 200本出して、12/20 にもう 200本）のとき、前の回の一覧表で次の回まで
     出荷済みにしていた。① 同じ日の一覧表をその日の指図書に ② 残りを日の近い順に、前後30日以内の指図書に（希望日より
     早く・遅く出したもの）。items: [{ date, qty }] → 同じ並びで [{ 本数, 日 }] */
function shpd_allocate_(items, rows) {
  var DAY = 864e5, t = function (d) { var x = String(d).split('-').map(Number); return Date.UTC(x[0], x[1] - 1, x[2]); };
  var avail = {};
  (rows || []).forEach(function (m) { avail[m.日] = (avail[m.日] || 0) + m.本数; });
  var out = items.map(function () { return { 本数: 0, 日: '' }; });
  items.forEach(function (it, i) {
    var q = Math.min(avail[it.date] || 0, it.qty);
    if (q > 0) { out[i].本数 = q; out[i].日 = it.date; avail[it.date] -= q; }
  });
  var order = items.map(function (it, i) { return i; }).sort(function (a, b) { return items[a].date < items[b].date ? -1 : items[a].date > items[b].date ? 1 : 0; });
  order.forEach(function (i) {
    var it = items[i];
    Object.keys(avail).sort(function (a, b) {
      return Math.abs(t(a) - t(it.date)) - Math.abs(t(b) - t(it.date)) || (a < b ? -1 : 1);
    }).forEach(function (d) {
      var need = it.qty - out[i].本数;
      if (need <= 0 || !(avail[d] > 0) || Math.abs(t(d) - t(it.date)) > 30 * DAY) return;
      var q = Math.min(avail[d], need);
      out[i].本数 += q; avail[d] -= q;
      if (d > out[i].日) out[i].日 = d;
    });
  });
  return out;
}

/* 入力シートの値 → 出荷の行 [{ date, no, eda, size, qty, item }]（純関数）。oldest〜today だけ。
   依頼Noは「26-30515-0-1」（依頼No-枝番-行）。「26-11138--0-1」のような打ち間違いも読む。「No Mark Total」などは読まない */
function shpd_inputRows_(values, oldest, today) {
  var H = null, out = [];
  (values || []).forEach(function (r) {
    if (!H) {
      var t = r.map(function (x) { return String(x).trim(); });
      if (t.indexOf('依頼No') >= 0 && t.indexOf('作業項目') >= 0) {
        H = { 日: t.indexOf('日付'), 依頼: t.indexOf('依頼No'), 項目: t.indexOf('作業項目'), 数: t.indexOf('数量'), 品: -1 };
        t.forEach(function (x, i) { if (/^品名/.test(x)) H.品 = i; });
      }
      return;
    }
    if (String(r[H.項目]).trim() !== '出荷数') return;
    var d = /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/.exec(String(r[H.日]));
    var m = /^(\d{2}-\d{3,6})-+(\d+)(?:-\d+)?$/.exec(String(r[H.依頼]).trim());
    var q = Number(String(r[H.数]).replace(/,/g, ''));
    if (!d || !m || !(q > 0)) return;
    var date = d[1] + '-' + ('0' + d[2]).slice(-2) + '-' + ('0' + d[3]).slice(-2);
    if (date < oldest || date > today) return;
    var item = H.品 >= 0 ? String(r[H.品]) : '';
    out.push({ date: date, no: m[1], eda: String(Number(m[2])), size: shpd_size_(item), qty: q });
  });
  if (!H) throw new Error('入力シートの見出し（依頼No・作業項目）が見つかりません');
  return out;
}

/* 一覧表に載っていない出荷を、入力シートから idx に足す（純関数。idx を書き換えて、足した本数を返す）。
   依頼No-枝番・サイズごとに ① 同じ日の一覧表の本数を引く ② 残りから、前後 near 日の一覧表の余り（日がずれて入力した分）を引く。
   それでも残った本数だけを、元: '入力' の明細として足す。だから一覧表と入力の両方にあっても二重にならない */
function shpd_supplement_(idx, rows, near) {
  var t = function (d) { var x = String(d).split('-').map(Number); return Date.UTC(x[0], x[1] - 1, x[2]) / 864e5; };
  var g = {}, added = 0;
  (rows || []).forEach(function (r) {
    var k = shpd_key_(r.no, r.eda), gk = k + '|' + r.size;
    var x = g[gk] = g[gk] || { k: k, size: r.size, days: {} };
    x.days[r.date] = (x.days[r.date] || 0) + r.qty;
  });
  Object.keys(g).forEach(function (gk) {
    var x = g[gk], e = idx[x.k], left = {};
    shpd_rows_(e, x.size, null).forEach(function (m) { left[m.日] = (left[m.日] || 0) + m.本数; });
    var days = Object.keys(x.days).sort();
    var take = function (d, from) {
      var q = Math.min(x.days[d], left[from] || 0);
      if (q > 0) { x.days[d] -= q; left[from] -= q; }
    };
    days.forEach(function (d) { take(d, d); });
    days.forEach(function (d) {
      Object.keys(left).sort(function (a, b) { return Math.abs(t(a) - t(d)) - Math.abs(t(b) - t(d)) || (a < b ? -1 : 1); })
        .forEach(function (f) { if (Math.abs(t(f) - t(d)) <= near) take(d, f); });
    });
    days.forEach(function (d) {
      var q = x.days[d];
      if (!(q > 0)) return;
      e = idx[x.k] = idx[x.k] || { 本数: 0, 日: [], 明細: [], 範囲: [], 名前: '', サイズ: x.size };
      e.本数 += q;
      e.明細.push({ 日: d, サイズ: x.size, 本数: q, 元: '入力' });
      if (e.日.indexOf(d) === -1) e.日.push(d);
      added += q;
    });
  });
  return added;
}

// ===== Drive =====

/* 集計業務の入力シートの末尾を読む（読むだけ） */
function shpd_readInput_(oldest, today) {
  var sh = SpreadsheetApp.openById(SHPD_CONFIG.INPUT_SS).getSheetByName(SHPD_CONFIG.INPUT_SHEET);
  if (!sh) throw new Error('「' + SHPD_CONFIG.INPUT_SHEET + '」が見つかりません');
  var last = sh.getLastRow(), W = Math.min(sh.getLastColumn(), 12), HEAD = 6;
  var head = sh.getRange(1, 1, Math.min(HEAD, last), W).getDisplayValues();
  var from = Math.max(HEAD + 1, last - SHPD_CONFIG.INPUT_TAIL + 1);
  var body = last >= from ? sh.getRange(from, 1, last - from + 1, W).getDisplayValues() : [];
  return shpd_inputRows_(head.concat(body), oldest, today);
}

/* 読む一番古い日（今月と前の2か月の1日） */
function shpd_oldest_(now) {
  var y = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy')), m = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'M')) - SHPD_CONFIG.MONTHS_BACK;
  while (m < 1) { m += 12; y -= 1; }
  return y + '-' + (m < 10 ? '0' : '') + m + '-01';
}

function shpd_checkedFolders_(now) {
  var y = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy'));
  var m = Number(Utilities.formatDate(now, 'Asia/Tokyo', 'M'));
  var out = [];
  for (var d = -SHPD_CONFIG.MONTHS_BACK; d <= 0; d++) {
    var mm = m + d, yy = y;
    while (mm < 1) { mm += 12; yy -= 1; }
    var yf = ychk_subFolder_(YCHK_CONFIG.CHECKED_ROOT, yy + '年');
    var mf = yf ? ychk_subFolder_(yf, mm + '月') : null;
    var wf = mf ? ychk_subFolder_(mf, SHPD_CONFIG.FOLDER_NAME) : null;
    if (wf) out.push(wf);
  }
  return out;
}

/* 読む一覧表を選ぶ（純関数）。groups: [{src, pastOnly, files:[{id,name,modifiedTime}]}]（先のほうが優先）。
   ★ 12/12 見直し：時間切れのとき抜けるのが新しい日にならないよう、全部のファイルを集めて新しい日から読む。
   同じ名前が2つのフォルダにあれば先のほう（チェック済 → 出荷日超過 → チェック前）だけ。
   pastOnly（チェック前のフォルダ）は出荷日が今日より前のものだけ（今日・先の日はまだ出ていない） */
function shpd_pickFiles_(groups, oldest, today) {
  var files = [], byName = {};
  (groups || []).forEach(function (g) {
    (g.files || []).forEach(function (f) {
      var date = shpd_fileDate_(f.name);
      if (!date || date < oldest || byName[f.name]) return;
      if (g.pastOnly && !(date < today)) return;
      byName[f.name] = true;
      files.push({ f: f, date: date, src: g.src });
    });
  });
  return files.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
}

/* ファイルごとの控えの鍵（純関数）。読み取り方を直したら頭（shpdF3_）を変える（全部読み直す）。
   ★ 12/30 前は6時間で消えるキャッシュだけで、変わっていない約50枚を6時間おきに読み直していた（最大90秒）。
     いまはシートにも残す（noda_keep.js）。shpdF2_ は 12/30 までの古い鍵（同じ読み取り方）で、残っていれば引き継ぐ */
function shpd_fileKey_(f, head) { return (head || 'shpdF3_') + f.id + '_' + String(f.modifiedTime || '').replace(/\D/g, ''); }
function shpd_peekFile_(f) {
  var hit = keep_get_('一覧表', shpd_fileKey_(f));
  if (hit && hit.rows) return hit.rows;
  var old = nc_peek_(shpd_fileKey_(f, 'shpdF2_'));
  if (!old || !old.rows) return null;
  shpd_keepFile_(f, old.rows);
  return old.rows;
}
/* 1行も読めなかった答えは、シートには残さない（変換の失敗をずっと引きずらないため） */
function shpd_keepFile_(f, rows) {
  if (rows.length) keep_put_('一覧表', shpd_fileKey_(f), { rows: rows });
  else nc_put_(shpd_fileKey_(f), { rows: rows }, SHPD_CONFIG.FILE_TTL);
}

/* 1ファイルを文字にして行を読む（控えがあればそれを使う） */
function shpd_readFile_(f) {
  var hit = shpd_peekFile_(f);
  if (hit) return hit;
  var file = DriveApp.getFileById(f.id), tmp = null, rows = [];
  try {
    var conv = ord_convertToDoc_(file);
    tmp = conv.id;
    rows = shpd_parseText_(DocumentApp.openById(conv.id).getBody().getText());
  } finally {
    if (tmp) { try { Drive.Files.remove(tmp); } catch (e) { /* 削除失敗は無視 */ } }
  }
  shpd_keepFile_(f, rows);
  return rows;
}

// ===== 画面・ほかの部品から =====

/* 控えがいま（NEW_MIN 分以内に）作ったものか。先読みは 出荷実績 → 注文の動き の順に作るので、2度読まないため */
function shpd_isNew_() {
  var hit = nc_peek_(SHPD_CONFIG.CACHE);
  return !!(hit && !hit.error && !hit.partial && hit.at >= Utilities.formatDate(new Date(Date.now() - SHPD_CONFIG.NEW_MIN * 60000), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'));
}

/* チェック済の作業指示一覧表 → 依頼No-枝番ごとの出荷本数。
   ★ 初めての回は30ファイルほどを文字にするので時間がかかる。BUDGET_MS を超えたら残りは読まずに
     partial: true で返し、短く（5分）キャッシュする。読めたファイルは個別にキャッシュしてあるので次の回で進む */
function getShipDone(force) {
  if (!force) { var hit = nc_peek_(SHPD_CONFIG.CACHE); if (hit) return hit; }
  var out = { error: null, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), files: [], index: {}, notes: [], partial: false };
  var start = Date.now();
  try {
    var lists = [];
    var now = new Date();
    var oldest = shpd_oldest_(now);
    var folders = shpd_checkedFolders_(now).map(function (id) { return { id: id, src: 'チェック済' }; });
    folders.push({ id: SHPD_CONFIG.OVERDUE_FOLDER, src: '出荷日超過' });
    folders.push({ id: SHPD_CONFIG.PENDING_FOLDER, src: 'チェック前', pastOnly: true });
    var today = Utilities.formatDate(now, 'Asia/Tokyo', 'yyyy-MM-dd');
    var files = shpd_pickFiles_(folders.map(function (fo) {
      return { src: fo.src, pastOnly: !!fo.pastOnly,
               files: ychk_list_("'" + fo.id + "' in parents and mimeType = 'application/pdf' and trashed = false", 'id, name, modifiedTime') };
    }), oldest, today);
    files.forEach(function (x) {
      var fo = { src: x.src }, f = x.f, date = x.date;
      (function () {
          var cached = shpd_peekFile_(f);
          if (!cached && Date.now() - start > SHPD_CONFIG.BUDGET_MS) { out.partial = true; return; }
          try {
            var rows = cached || shpd_readFile_(f);
            lists.push({ date: date, name: f.name, rows: rows });
            out.files.push({ date: date, name: f.name, rows: rows.length, src: fo.src });
          } catch (e1) { out.notes.push(f.name + ' が読めませんでした'); }
      })();
    });
    keep_flush_('一覧表');
    out.files.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    out.index = shpd_index_(lists);
    // ★ 12/29 一覧表に載っていない出荷を入力シートから。読めなくても一覧表の分は出す
    try { out.入力 = shpd_supplement_(out.index, shpd_readInput_(oldest, today), SHPD_CONFIG.INPUT_NEAR); }
    catch (e2) { out.入力 = 0; out.notes.push('集計業務の入力シートが読めませんでした（一覧表が無い日の出荷は出せません）'); Logger.log('入力シートが読めない: ' + e2); }
    if (out.partial) out.notes.push('作業指示一覧表をまだ読み終わっていません（次の回で続きを読みます）');
  } catch (e) {
    out.error = String(e && e.message || e);
  }
  // ★ 読み終わっていない答えは夜の長い期限（NC_TTL_FLOOR_SEC）でも5分だけ置く（すぐ続きを読む）
  var floor = NC_TTL_FLOOR_SEC;
  if (out.partial) NC_TTL_FLOOR_SEC = 0;
  try { nc_put_(SHPD_CONFIG.CACHE, out, out.partial ? 300 : SHPD_CONFIG.TTL); } finally { NC_TTL_FLOOR_SEC = floor; }
  return out;
}

/* 手で確かめる（何も書き換えない）：何日分読めて、何件の注文が出荷済みになるか */
function 出荷済みを確かめる() {
  var d = getShipDone(true);
  Logger.log('作業指示一覧表 ' + d.files.length + '日分: ' + d.files.map(function (f) { return f.date.slice(5) + '(' + f.rows + '行)'; }).join(' '));
  Logger.log('依頼No-枝番 ' + Object.keys(d.index).length + '件');
  var w = getOrderWatch(true);
  var all = w.all || [];
  var done = all.filter(function (o) { return o.出荷 && o.出荷.済; }), part = all.filter(function (o) { return o.出荷 && !o.出荷.済; });
  Logger.log('計画表の注文 ' + all.length + '件のうち 出荷済み ' + done.length + '件・一部出荷 ' + part.length + '件');
  done.concat(part).forEach(function (o) { Logger.log('  ' + o.依頼No + '-' + o.枝番 + ' ' + o.出荷先 + ' ' + o.出荷.本数 + '/' + o.本数 + ' ' + o.出荷.日); });
  return { files: d.files.length, done: done.length, part: part.length };
}
