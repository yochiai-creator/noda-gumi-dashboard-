// 受注〜指図書（試作）のテスト用：gas/noda_flow.js を本物のまま動かし、シート・Drive だけ手元の作り物にする
const fs = require('fs'), vm = require('vm');
const G = __dirname + '/../gas/';
function sheet() {
  const rows = [];
  const get = (r, c, n, w) => Array.from({ length: n }, (_, i) => Array.from({ length: w }, (_, j) => (rows[r - 1 + i] || [])[c - 1 + j] ?? ''));
  const sh = { rows, setName: (n) => { sh.nm = n; return sh; }, getLastRow: () => rows.length, setFrozenRows() {}, getMaxRows: () => 1000, appendRow: (r) => rows.push(r.slice()), getDataRange: () => ({ getValues: () => get(1, 1, rows.length, 17) }),
    getRange: (r, c, n = 1, w = 1) => { const R = { getValues: () => get(r, c, n, w), setNumberFormat: () => R, setFontWeight: () => R, setValues: (v) => { v.forEach((x, i) => { const q = rows[r - 1 + i] = rows[r - 1 + i] || []; x.forEach((y, j) => { q[c - 1 + j] = y; }); }); return R; } }; return R; } };
  return sh;
}
/* opt: { csv: 値の表, csvName, ranges, lots, plan: Buffer, files: [{id,name,modifiedTime,buf}], ow } */
module.exports = function (opt) {
  const props = {}, books = {}, saved = [], st = { lock: true, queries: [] };
  const c = { console, Logger: { log() {} }, Date: opt.now ? class extends Date { constructor(...a) { if (a.length) super(...a); else super(opt.now); } } : Date,
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => st.lock, releaseLock() {} }) }, Session: { getActiveUser: () => ({ getEmail: () => 'test@example.com' }) },
    SpreadsheetApp: { flush() {}, create: (n) => { const id = 'SS' + (Object.keys(books).length + 1), s = sheet(), all = [s]; books[id] = { name: n, s, all, getId: () => id, getSheetByName: (x) => all.find((q) => q.nm === x) || null, getSheets: () => all, insertSheet: (x) => { const q = sheet(); q.nm = x; all.push(q); return q; } }; return books[id]; }, openById: (id) => books[id] },
    Utilities: { base64Encode: (b) => Buffer.from(b).toString('base64'), base64Decode: (b) => Buffer.from(b, 'base64'), newBlob: (b, t, n) => ({ b, t, n }), formatDate: () => { throw new Error('formatDate'); } },
    DriveApp: { createFolder: (n) => { st.folder = n; return { getId: () => 'DIR' }; }, getFolderById: () => ({ createFile: (b) => { const n = saved.push(b); return { getId: () => 'FILE' + n, getUrl: () => 'https://drive.google.com/file/d/SAVED' + n + '/view' }; } }),
      getFileById: (id) => ({ getBlob: () => { const b = saved[Number(id.slice(4)) - 1].b; return { getBytes: () => b, getDataAsString: () => String(b) }; } }) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/x/exec' }) },
    HtmlService: {}, INV_CONFIG: { FOLDER_ID: 'inv' }, ORDER_CONFIG: { FOLDER_ID: 'ord' }, ORDW_CACHE_KEY: 'ow',
    inv_getLatestCsv_: () => ({ getName: () => opt.csvName || '容器在庫照会(26.12.28E)分.csv' }), inv_fileDateKey_: (n) => { const m = n.match(/\((\d+)\.(\d+)\.(\d+)/); return (2000 + +m[1]) * 10000 + +m[2] * 100 + +m[3]; }, inv_readCsv_: () => { if (opt.csvErr) throw new Error(opt.csvErr); return opt.csv; },
    ord_getLatestFile_: () => ({ getName: () => '受注出荷計画表(26.12.28受注終了分).PDF', getBlob: () => ({ getBytes: () => opt.plan }) }),
    shipact_index_: () => ({ ranges: opt.ranges || [] }), lot_readAll_: () => opt.lots || [], nc_peek_: () => opt.ow || null,
    ychk_list_: (q) => { st.queries.push(q); return (opt.files || []).map((f) => ({ id: f.id, name: f.name, modifiedTime: f.modifiedTime })); } };
  c.DriveApp.createFolder = (n) => { st.folder = n; return Object.assign(c.DriveApp.getFolderById(), { getId: () => 'DIR' }); };
  vm.createContext(c);
  const pick = (file, names) => names.forEach((n) => { const src = fs.readFileSync(G + file, 'utf8'), i = src.indexOf('function ' + n + '('); let d = 0, j = src.indexOf('{', i); for (; ; j++) { if (src[j] === '{') d++; if (src[j] === '}' && --d === 0) break; } vm.runInContext(src.slice(i, j + 1), c); });
  pick('noda_common_cache.js', ['nc_jst_']); pick('noda_stock_recon.js', ['recon_splitNo_']);
  pick('noda_work.js', ['work_table_']); vm.runInContext(fs.readFileSync(G + 'noda_flow.js', 'utf8'), c);
  const b64 = (n) => fs.readFileSync(G + n + '.html', 'utf8').match(/<script[^>]*>([\sA-Za-z0-9+\/=]+)<\/script>/)[1].replace(/\s+/g, '');
  c.getPdfViewerLib = () => ({ lib64: b64('pdfjs_lib'), worker64: b64('pdfjs_worker') });
  c.getShipPdf = (id) => { const f = (opt.files || []).find((x) => x.id === id); return f ? { ok: true, name: f.name, b64: f.buf.toString('base64') } : { ok: false, error: '無い' }; };
  return { c, props, books, saved, st };
};
/* 画面を開く（サーバの代わりに env.c の関数を呼ぶ） */
module.exports.open = async function (ctx, env, file, html, param) {
  const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.exposeFunction('__srv', (fn, a) => { env.st.calls = (env.st.calls || []).concat(fn); try { return { v: JSON.parse(JSON.stringify(env.c[fn](...a))) }; } catch (e) { return { e: String(e.message) }; } });
  await page.addInitScript((prm) => { window.google = { script: { url: { getLocation: (f) => setTimeout(() => f({ parameter: prm || {} }), 0) }, get run() { let ok, ng; const px = new Proxy({}, { get: (t, k) => k === 'withSuccessHandler' ? (f) => { ok = f; return px; } : k === 'withFailureHandler' ? (f) => { ng = f; return px; } : (...a) => { window.__srv(k, a).then((r) => { if (r.e) ng(new Error(r.e)); else ok(r.v); }); } }); return px; } } }; }, param || null);
  fs.writeFileSync(file, fs.readFileSync(G + (html || 'flow_page.html'), 'utf8')); await page.goto('file://' + file);
  return { page, errs };
};
