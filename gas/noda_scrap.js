/**
 * 廃却・欠番を数える。★ 12/17 落合さん「50キロ2型廃却数」→「1」（本社の書類から月ごと）→「メール」
 * ------------------------------------------------------------------
 * ① 容器課（吉田さん）のメール「永久欠番処理のお願い(50k 工場内廃却)」：本文に「Ｏ．Ｎｏ．－１６８ ５０ｋｇＬＰＧ 3本」と
 *    「HEP ９９５８２ / HER ０９２５７、０９２８８」。O.No. が型（168＝50kg 2型・123＝50kg 1型・165＝20kg・166＝20kg 三部・163＝30kg 把手付）。
 *    【訂正】のメール（誤：８７７００ 正：８８７００）は前の番号を直す。RE:・FW: と引用の部分は数えない（二重になる）。
 * ② Drive の「永久欠番・廃却」フォルダ（容器課が出す書類。PDF・Excel）。読むだけ（書き込まない）。
 * 同じ番号は1本（メールと書類の両方にあっても）。
 *   ファイル名：「261014_50k 塗装後外観検査不合格による欠番.pdf」→ 日 2026-10-14・50kg
 *   中身：「1 HEP 67565 上周溶接ハズレ 2 HEP 67839 …」→ 容器番号を1本ずつ
 * 50kg は1型・2型に分ける。書類に型は書いていないので、近くの番号の指図書の品名（「新軽量２型」）で決める
 * （実績シート：2型は HEP86000番台〜・HER）。
 * 名前の衝突に注意：内部関数はすべて scrap_ 接頭辞。
 */
var SCRAP_CONFIG = {
  FOLDER_ID: '1JZYG3GqIbotL3su95C_0DRbzPCZNEBlx',   // 永久欠番・廃却（読むだけ）
  CACHE: 'scrap2',
  MAIL_QUERY: 'subject:永久欠番処理のお願い newer_than:400d',
  MAIL_RECENT: 'subject:永久欠番処理のお願い newer_than:7d',
  MAIL_MAX: 300,
  MAIL_KEY: 'scrapM1',
  // O.No.（品目コード）→ 表の列
  CODE: { '168': '50kg 2型', '123': '50kg 1型', '165': '20kg', '166': '20kg', '163': 'ほか', '113': 'ほか' },
  TTL: 21600,
  FILE_TTL: 21600,
  NEAR: 3000   // 型を決めるとき、この番号の差までの指図書を見る
};

/* ファイル名 → { date, size, kind }（純関数）。読めなければ null */
function scrap_fileMeta_(name) {
  var n = String(name || '');
  var m = /^(\d{2})(\d{2})(\d{2})[_\s]/.exec(n);
  if (!m) return null;
  var z = /(\d{2})\s*k/i.exec(n.replace(/[０-９ｋＫ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }));
  return { date: '20' + m[1] + '-' + m[2] + '-' + m[3], size: z ? Number(z[1]) + 'kg' : '',
           kind: /廃却/.test(n) ? '廃却' : '欠番' };
}

/* 書類の文字 → 容器番号 [{ p: 'HEP', n: 67565 }]（純関数）。同じ番号は1つ */
function scrap_parseText_(text) {
  var t = String(text || '').replace(/[Ａ-Ｚ０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  var out = [], seen = {}, re = /(?:^|[^A-Z])([A-Z]{2,4})\s*(\d{3,6})(?!\d)/g, m;
  while ((m = re.exec(t)) !== null) {
    var k = m[1] + m[2];
    if (seen[k]) continue;
    seen[k] = true;
    out.push({ p: m[1], n: Number(m[2]) });
  }
  return out;
}


/* 全角 → 半角（数字・英字・記号の一部）（純関数） */
function scrap_half_(t) {
  return String(t || '').replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/\u3000/g, ' ').replace(/[－−]/g, '-');
}

/* メール本文 → { blocks: [{ code, size, label, said, nums:[{p,n}] }], fix: [{ from, to }] }（純関数）。
   引用（長い「-----」の線から下）は読まない。理由の括弧書き（「周溶接ビード不良8本」）の数字は拾わない（4〜6桁だけ） */
function scrap_parseMail_(body) {
  var t = scrap_half_(body).split(/\n-{60,}/)[0];
  var out = { blocks: [], fix: [] };
  var fx = /誤\s*[:：]\s*([A-Z]{0,4})\s*(\d{4,6})[\s\S]*?正\s*[:：]\s*([A-Z]{0,4})\s*(\d{4,6})/.exec(t);
  if (fx) out.fix.push({ fromP: fx[1] || '', from: Number(fx[2]), toP: fx[3] || '', to: Number(fx[4]) });
  var parts = t.split(/O\.\s*No\.?/i);
  for (var i = 1; i < parts.length; i++) {
    var seg = parts[i].split(/\n-{20,}/)[0];
    var h = /^\s*-?\s*(\d{3})\s*(\d+)\s*kg[^\n]*?(\d+)\s*本/i.exec(seg);
    if (!h) continue;
    var b = { code: h[1], size: Number(h[2]) + 'kg', said: Number(h[3]), nums: [] };
    b.label = SCRAP_CONFIG.CODE[b.code] || (b.size === '50kg' ? '50kg 不明' : b.size === '20kg' ? '20kg' : 'ほか');
    var rest = seg.slice(h.index + h[0].length), cur = '', seen = {}, re = /([A-Z]{2,4})|(\d{4,6})(?!\d)/g, m;
    while ((m = re.exec(rest)) !== null) {
      if (m[1]) { cur = m[1]; continue; }
      if (!cur) continue;
      var k = cur + Number(m[2]);
      if (seen[k]) continue;
      seen[k] = true;
      b.nums.push({ p: cur, n: Number(m[2]) });
    }
    out.blocks.push(b);
  }
  return out;
}

/* 返信・転送か（純関数）。同じ番号が二重になるので数えない */
function scrap_isReply_(subject) { return /^\s*(RE|FW|Fwd)\s*[:：]/i.test(subject || ''); }

/* メール（[{ id, date, subject, body または r（読み取り済み）, url }] 古い順）→ 1通ずつの知らせ（純関数）。訂正は前の知らせの番号を直す */
function scrap_mailNotices_(msgs) {
  var notices = [], where = {};
  (msgs || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (m) {
    if (scrap_isReply_(m.subject)) return;
    var r = m.r || scrap_parseMail_(m.body);
    if (/訂正/.test(m.subject || '') && r.fix.length) {
      r.fix.forEach(function (f) {
        var hit = where[f.from];
        if (hit) { hit.n = f.to; if (f.toP) hit.p = f.toP; hit.fixed = true; }
      });
      return;
    }
    r.blocks.forEach(function (b) {
      var why = ((/\(([^)]*)\)\s*$/.exec(scrap_half_(m.subject).replace(/【[^】]*】/g, '')) || [])[1] || '').replace(/^\d+\s*k\S*\s*/i, '');
      var nt = { date: m.date, src: 'メール', label: b.label, code: b.code, size: b.size, said: b.said, nums: b.nums, why: why, url: m.url || null, id: m.id };
      b.nums.forEach(function (x) { where[x.n] = x; });
      notices.push(nt);
    });
  });
  return notices;
}

/* 50kg の型（純関数）。ranges：指図書の容器番号（shipact_index_().ranges。item＝品名）。
   同じ接頭辞で、番号がいちばん近い指図書の品名に「２型」があれば2型。近くに無ければ '不明' */
function scrap_type_(p, n, ranges) {
  var best = null, bd = Infinity;
  (ranges || []).forEach(function (r) {
    if (!r || r.prefix !== p || r.a == null || r.b == null || !r.item) return;
    var d = n < r.a ? r.a - n : n > r.b ? n - r.b : 0;
    if (d < bd) { bd = d; best = r; }
  });
  if (!best || bd > SCRAP_CONFIG.NEAR) return '不明';
  return /[２2]\s*型/.test(String(best.item)) ? '2型' : '1型';
}

/* 書類（Drive）→ 知らせの形（純関数）。50kg の型は近くの番号の指図書の品名で */
function scrap_docNotices_(docs, ranges) {
  var out = [];
  (docs || []).forEach(function (d) {
    var meta = scrap_fileMeta_(d.name);
    if (!meta) return;
    var groups = {};
    (d.nums || []).forEach(function (x) {
      var lb = meta.size === '50kg' ? '50kg ' + scrap_type_(x.p, x.n, ranges) : meta.size === '20kg' ? '20kg' : 'ほか';
      (groups[lb] = groups[lb] || []).push(x);
    });
    Object.keys(groups).forEach(function (lb) {
      out.push({ date: meta.date, src: '書類', label: lb, size: meta.size, nums: groups[lb], said: null,
                 why: String(d.name).replace(/^\d{6}_?/, '').replace(/^\d{2}\s*k\s*/i, '').replace(/\.(pdf|xlsx?)$/i, ''), url: d.url || null });
    });
  });
  return out;
}

/* 知らせ → 月ごと・一覧（純関数）。同じ番号は1本（先に来たほう） */
function scrap_summary2_(notices) {
  var seen = {}, months = {}, list = [];
  (notices || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (nt) {
    var nums = (nt.nums || []).filter(function (x) { var k = x.p + x.n; if (seen[k]) return false; seen[k] = true; return true; });
    if (!nums.length) return;
    var ym = String(nt.date).slice(0, 7);
    var mo = months[ym] = months[ym] || { 月: ym, '50kg 2型': 0, '50kg 1型': 0, '50kg 不明': 0, '20kg': 0, ほか: 0 };
    mo[nt.label] = (mo[nt.label] || 0) + nums.length;
    list.push({ date: nt.date, src: nt.src, label: nt.label, count: nums.length, said: nt.said, why: nt.why, url: nt.url,
                nums: nums.slice(0, 40).map(function (x) { return x.p + x.n; }) });
  });
  list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return { months: Object.keys(months).sort().map(function (k) { return months[k]; }), list: list };
}

/* 前の形（書類だけ）。テストのため残す */
function scrap_summary_(docs, ranges) {
  var files = [], months = {};
  (docs || []).forEach(function (d) {
    var meta = scrap_fileMeta_(d.name);
    if (!meta) return;
    var by = {};
    (d.nums || []).forEach(function (x) {
      var t = meta.size === '50kg' ? scrap_type_(x.p, x.n, ranges) : '';
      by[t] = (by[t] || 0) + 1;
    });
    files.push({ date: meta.date, name: d.name, url: d.url || null, size: meta.size, kind: meta.kind, count: (d.nums || []).length, byType: by });
    var ym = meta.date.slice(0, 7), mo = months[ym] = months[ym] || { 月: ym, '50kg 2型': 0, '50kg 1型': 0, '50kg 不明': 0, '20kg': 0, ほか: 0 };
    if (meta.size === '50kg') Object.keys(by).forEach(function (t) { mo['50kg ' + t] = (mo['50kg ' + t] || 0) + by[t]; });
    else if (meta.size === '20kg') mo['20kg'] += (d.nums || []).length;
    else mo.ほか += (d.nums || []).length;
  });
  files.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return { files: files, months: Object.keys(months).sort().map(function (k) { return months[k]; }) };
}

/* 1ファイルを文字にする（控えがあればそれを使う）。PDF は文書に、Excel は表に変えて読む。f: Drive の一覧の1件 { id, name, modifiedTime, mimeType } */
function scrap_readFile_(f) {
  var key = 'scrapF1_' + f.id + '_' + Date.parse(f.modifiedTime);
  var hit = keep_get_('廃却', key);   // ★ 12/30 6時間で消えないよう、シートにも残す（noda_keep.js）
  if (hit && hit.nums) return hit.nums;
  var file = DriveApp.getFileById(f.id), mime = f.mimeType, tmp = null, text = '';
  try {
    if (/pdf/i.test(mime)) {
      tmp = ord_convertToDoc_(file).id;
      text = DocumentApp.openById(tmp).getBody().getText();
    } else if (/sheet|excel/i.test(mime)) {
      tmp = Drive.Files.create({ name: f.name + '_tmp_text', mimeType: 'application/vnd.google-apps.spreadsheet' }, file.getBlob()).id;
      text = SpreadsheetApp.openById(tmp).getSheets().map(function (sh) {
        return sh.getDataRange().getDisplayValues().map(function (r) { return r.join(' '); }).join('\n');
      }).join('\n');
    }
  } finally {
    if (tmp) { try { Drive.Files.remove(tmp); } catch (e) { /* 消せなくても続ける */ } }
  }
  var nums = scrap_parseText_(text);
  // 1つも読めなかった答えは、シートには残さない（変換の失敗をずっと引きずらないため）
  if (nums.length) keep_put_('廃却', key, { nums: nums }); else nc_put_(key, { nums: nums }, SCRAP_CONFIG.FILE_TTL);
  return nums;
}

/* メールを読む（[{ id, date, subject, r（読み取り）, url }]）。
   ★ 12/30 落合さん「廃却・欠番も軽くして」：届いたメールは変わらないので、読み取った番号を控えに残し、初めてのメールだけ開く
     （前は30分おきに400日分を1通ずつ開いて本文を読んでいた。約30秒）。残すのは日付・件名・番号だけで、本文は残さない。
     scrap_parseMail_ を直したら MAIL_KEY を上げること */
function scrap_readMails_() {
  var KEY = SCRAP_CONFIG.MAIL_KEY, known = keep_get_('廃却', KEY) || {}, kept = {}, added = 0, out = [];
  // ★ 12/30 開かなくても、400日分のメールの束を取り寄せるだけで約16秒かかる。ふだんは直近1週間だけ探し、
  //   1日1回だけ全部を見直す（消したメール・400日を過ぎたメールはここで外れる）。_full＝全部を見た日
  var today = nc_jst_(new Date(), 'yyyy-MM-dd'), full = known._full !== today;
  var threads = GmailApp.search(full ? SCRAP_CONFIG.MAIL_QUERY : SCRAP_CONFIG.MAIL_RECENT, 0, SCRAP_CONFIG.MAIL_MAX);
  for (var i = 0; i < threads.length; i += 100) {
    GmailApp.getMessagesForThreads(threads.slice(i, i + 100)).forEach(function (msgs) {
      msgs.forEach(function (m) {
        var id = m.getId(), v = known[id];
        if (!v) { v = scrap_mailEntry_(m); added++; }
        kept[id] = v;
      });
    });
  }
  // 控えの分は後ろに足す（検索と同じ、新しいものが先の並びにする）
  if (!full) Object.keys(known).forEach(function (id) { if (!kept[id]) kept[id] = known[id]; });
  kept._full = today;
  if (added || full) keep_put_('廃却', KEY, kept);
  Object.keys(kept).forEach(function (id) {
    var v = kept[id];
    if (v.date) out.push({ id: id, date: v.date, subject: v.subject, r: v.r, url: 'https://mail.google.com/mail/u/0/#all/' + id });
  });
  return out;
}
/* メール1通 → 控えに残す形。ほかの件名は {}（次から開かない）、返信・転送は本文を読まない（数えないため） */
function scrap_mailEntry_(m) {
  var subj = m.getSubject() || '';
  if (subj.indexOf('永久欠番処理のお願い') < 0) return {};
  return { date: nc_jst_(m.getDate(), 'yyyy-MM-dd'), subject: subj,
           r: scrap_isReply_(subj) ? { blocks: [], fix: [] } : scrap_parseMail_(m.getPlainBody()) };
}

/* 画面用：廃却・欠番を月ごとに（メール＋書類） */
function getScrapStats(force) {
  return nc_cached_(SCRAP_CONFIG.CACHE, force === true, SCRAP_CONFIG.TTL, function () {
    var out = { error: null, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), list: [], months: [], notes: [],
                folderUrl: 'https://drive.google.com/drive/folders/' + SCRAP_CONFIG.FOLDER_ID, mails: 0, docs: 0 };
    try {
      var notices = [];
      try {
        var mails = nc_lap_('メール', scrap_readMails_);
        out.mails = mails.length;
        notices = notices.concat(scrap_mailNotices_(mails));
      } catch (eM) { out.notes.push('メールが読めませんでした（' + String(eM && eM.message || eM) + '）'); }
      var docs = [];
      try {
        nc_lap_('書類', function () {
          ychk_list_("'" + SCRAP_CONFIG.FOLDER_ID + "' in parents and trashed = false", 'id, name, webViewLink, modifiedTime, mimeType').forEach(function (f) {
            if (!scrap_fileMeta_(f.name)) return;
            try { docs.push({ name: f.name, url: f.webViewLink, nums: scrap_readFile_(f) }); }
            catch (e1) { out.notes.push(f.name + ' が読めませんでした'); }
          });
        });
      } catch (eD) { out.notes.push('「永久欠番・廃却」フォルダが読めませんでした'); }
      keep_flush_('廃却');
      out.docs = docs.length;
      var ranges = [];
      if (docs.length) { try { ranges = shipact_index_().ranges || []; } catch (e2) { out.notes.push('指図書が読めませんでした（書類の 50kg の型を決められません）'); } }
      notices = notices.concat(scrap_docNotices_(docs, ranges));
      var s = scrap_summary2_(notices);
      out.months = s.months; out.list = s.list;
      var bad = notices.filter(function (x) { return x.said != null && x.said !== (x.nums || []).length; });
      if (bad.length) out.notes.push('本文の本数と読めた番号の数が合わないメール ' + bad.length + '通（' + bad.slice(0, 3).map(function (x) { return x.date.slice(5) + ' ' + x.said + '本→' + (x.nums || []).length + '本'; }).join('、') + '）');
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
