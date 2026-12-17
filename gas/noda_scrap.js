/**
 * 廃却・欠番（本社の書類）を数える。★ 12/17 落合さん「50キロ2型廃却数」→「1」（本社の書類から月ごと）
 * ------------------------------------------------------------------
 * Drive の「永久欠番・廃却」フォルダ（容器課が出す書類。PDF・Excel）を読む。読むだけ（書き込まない）。
 *   ファイル名：「261014_50k 塗装後外観検査不合格による欠番.pdf」→ 日 2026-10-14・50kg
 *   中身：「1 HEP 67565 上周溶接ハズレ 2 HEP 67839 …」→ 容器番号を1本ずつ
 * 50kg は1型・2型に分ける。書類に型は書いていないので、近くの番号の指図書の品名（「新軽量２型」）で決める
 * （実績シート：2型は HEP86000番台〜・HER）。
 * 名前の衝突に注意：内部関数はすべて scrap_ 接頭辞。
 */
var SCRAP_CONFIG = {
  FOLDER_ID: '1JZYG3GqIbotL3su95C_0DRbzPCZNEBlx',   // 永久欠番・廃却（読むだけ）
  CACHE: 'scrap1',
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

/* ファイルごと・月ごとにまとめる（純関数）。docs: [{ name, url, nums }] */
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
    var f = { date: meta.date, name: d.name, url: d.url || null, size: meta.size, kind: meta.kind, count: (d.nums || []).length, byType: by,
              first: d.nums && d.nums.length ? d.nums[0].p + d.nums[0].n : '' };
    files.push(f);
    var ym = meta.date.slice(0, 7), mo = months[ym] = months[ym] || { 月: ym, '50kg 2型': 0, '50kg 1型': 0, '50kg 不明': 0, '20kg': 0, ほか: 0 };
    if (meta.size === '50kg') Object.keys(by).forEach(function (t) { mo['50kg ' + t] = (mo['50kg ' + t] || 0) + by[t]; });
    else if (meta.size === '20kg') mo['20kg'] += f.count;
    else mo.ほか += f.count;
  });
  files.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return { files: files, months: Object.keys(months).sort().map(function (k) { return months[k]; }) };
}

/* 1ファイルを文字にする（ファイルごとにキャッシュ）。PDF は文書に、Excel は表に変えて読む */
function scrap_readFile_(file) {
  var key = 'scrapF1_' + file.getId() + '_' + file.getLastUpdated().getTime();
  var hit = nc_peek_(key);
  if (hit && hit.nums) return hit.nums;
  var mime = file.getMimeType(), tmp = null, text = '';
  try {
    if (/pdf/i.test(mime)) {
      tmp = ord_convertToDoc_(file).id;
      text = DocumentApp.openById(tmp).getBody().getText();
    } else if (/sheet|excel/i.test(mime)) {
      tmp = Drive.Files.create({ name: file.getName() + '_tmp_text', mimeType: 'application/vnd.google-apps.spreadsheet' }, file.getBlob()).id;
      text = SpreadsheetApp.openById(tmp).getSheets().map(function (sh) {
        return sh.getDataRange().getDisplayValues().map(function (r) { return r.join(' '); }).join('\n');
      }).join('\n');
    }
  } finally {
    if (tmp) { try { Drive.Files.remove(tmp); } catch (e) { /* 消せなくても続ける */ } }
  }
  var nums = scrap_parseText_(text);
  nc_put_(key, { nums: nums }, SCRAP_CONFIG.FILE_TTL);
  return nums;
}

/* 画面用：廃却・欠番の書類を月ごとに */
function getScrapStats(force) {
  return nc_cached_(SCRAP_CONFIG.CACHE, force === true, SCRAP_CONFIG.TTL, function () {
    var out = { error: null, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'), files: [], months: [], notes: [],
                folderUrl: 'https://drive.google.com/drive/folders/' + SCRAP_CONFIG.FOLDER_ID };
    try {
      var it = DriveApp.getFolderById(SCRAP_CONFIG.FOLDER_ID).getFiles(), docs = [];
      while (it.hasNext()) {
        var f = it.next();
        if (!scrap_fileMeta_(f.getName())) continue;
        try { docs.push({ name: f.getName(), url: f.getUrl(), nums: scrap_readFile_(f) }); }
        catch (e1) { out.notes.push(f.getName() + ' が読めませんでした'); }
      }
      var ranges = [];
      try { ranges = shipact_index_().ranges || []; } catch (e2) { out.notes.push('指図書が読めませんでした（50kg の型を決められません）'); }
      var s = scrap_summary_(docs, ranges);
      out.files = s.files; out.months = s.months;
    } catch (e) {
      out.error = String(e && e.message || e);
    }
    return out;
  });
}
