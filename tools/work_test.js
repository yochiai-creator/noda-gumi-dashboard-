// 作業の記録（出荷済）と出荷の進捗のテスト（サーバ側）。
// ★ 押した記録は消さない・二度押ししない・誰が押したか残る、を押さえる。
const fs = require('fs');
const vm = require('vm');
const GAS = __dirname + '/../gas/';

let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); }
  else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

// ---- 偽のスプレッドシート（値は2次元配列で持つ） ----
function fakeSheet(name, rows) {
  const sh = { name, rows: rows || [], frozen: 0 };
  const ensure = (r, c) => { while (sh.rows.length < r) sh.rows.push([]); sh.rows.forEach((x) => { while (x.length < c) x.push(''); }); };
  sh.getRange = (r, c, nr, nc) => ({
    setValues: (v) => { ensure(r + v.length - 1, c + v[0].length - 1); v.forEach((row, i) => row.forEach((x, j) => { sh.rows[r - 1 + i][c - 1 + j] = x; })); return sh.getRange(r, c, nr, nc); },
    setFontWeight: () => sh.getRange(r, c, nr, nc),
    setNumberFormat: () => sh.getRange(r, c, nr, nc),
  });
  sh.setFrozenRows = (n) => { sh.frozen = n; };
  sh.getMaxRows = () => 1000;
  sh.getLastRow = () => sh.rows.length;
  sh.getDataRange = () => ({ getValues: () => sh.rows.map((r) => r.slice()) });
  return sh;
}
function fakeSS(sheets) {
  return {
    sheets,
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => { sheets[n] = fakeSheet(n); return sheets[n]; },
    getUrl: () => 'https://docs.google.com/spreadsheets/d/YARD/edit',
  };
}

const ACT_H = ['fileId', 'ファイル名', '処理日', '依頼No', '枝番', 'バージョン', '出荷希望日', '年月', '品名', 'サイズ', '数量', 'レンジ本数', '検算',
  'GNo開始', 'GNo終了', '容器接頭辞', '容器No開始', '容器No終了', '出荷先コード', '出荷先名', '刻印月', '取込日時', '住所', '都道府県', '市区町村'];
const act = (o) => ACT_H.map((h) => (o[h] != null ? o[h] : ''));

function sb(opt) {
  const o = opt || {};
  const today = o.today || '2026-10-28';
  const yardSS = fakeSS(o.yardSheets || {});
  const actSheet = fakeSheet('実績', [ACT_H].concat(o.actRows || []));
  const store = {};
  let uuid = 0;
  const s = {
    Logger: { log() {} }, JSON, Object, Number, String, Math, Date, Array, RegExp, Error, isNaN,
    Utilities: {
      formatDate: (d, tz, f) => {
        const p = (n) => String(n).padStart(2, '0');
        // 今日は固定（テストの日付）。日付の足し引きは Date.now をずらして作るので、差だけ使う
        const base = new Date(today + 'T12:00:00Z').getTime();
        const x = new Date(base + (d.getTime() - s.__now));
        const ymd = x.getUTCFullYear() + '-' + p(x.getUTCMonth() + 1) + '-' + p(x.getUTCDate());
        return f === 'yyyy-MM-dd' ? ymd : ymd + ' ' + p(x.getUTCHours()) + ':' + p(x.getUTCMinutes());
      },
      getUuid: () => 'id' + String(++uuid).padStart(6, '0') + '-x',
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => o.email || 'genba@nodagumi40.com' }) },
    CacheService: { getScriptCache: () => ({ get: (k) => store[k] || null, put: (k, v) => { store[k] = v; }, remove: (k) => { delete store[k]; }, getAll: (ks) => { const r = {}; ks.forEach((k) => { if (store[k]) r[k] = store[k]; }); return r; }, putAll: (m) => Object.assign(store, m) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  };
  s.__now = Date.now();
  vm.createContext(s);
  for (const f of ['noda_common_cache.js', 'noda_work.js']) vm.runInContext(fs.readFileSync(GAS + f, 'utf8'), s);
  s.yardGetSpreadsheet_ = () => yardSS;
  s.shipact_getSheet_ = () => actSheet;
  s.shipact_values_ = () => actSheet.getDataRange().getValues();
  s.YCHK_CONFIG = { STATE_BEFORE: 'チェック前', STATE_DONE: 'チェック済' };
  s.ychk_entries_ = () => o.entries || [];
  s.ychk_entriesUsed_ = (k) => (o.used && o.used[k]) || [];
  s.ychk_collect_ = (k) => ({ entries: (o.used && o.used[k]) || [], used: !!(o.used && o.used[k]) });
  s.__yard = yardSS;
  // 過ぎた日の扱い（auto）も確かめたいので、テストでは3日前から出す。ふだん（0＝今日から）は下で別に確かめる
  if (o.pastDays !== undefined) s.WORK_CONFIG.PAST_DAYS = o.pastDays; else s.WORK_CONFIG.PAST_DAYS = 3;
  return s;
}

const ROWS = [
  act({ fileId: 'F1', 依頼No: '26-60846', 枝番: '0', バージョン: '1', 出荷希望日: '2026-10-28', サイズ: '50kg', 数量: '2', 出荷先名: '西日本液化 萩', 取込日時: '2026-10-23 1:00' }),
  act({ fileId: 'F2', 依頼No: '26-30575', 枝番: '0', バージョン: '2', 出荷希望日: '2026-10-30', サイズ: '50kg', 数量: '3', 出荷先名: 'ミツウロコ', 取込日時: '2026-10-23 1:00' }),
  act({ fileId: 'F3', 依頼No: '26-10335', 枝番: '0', バージョン: '1', 出荷希望日: '2026-10-27', サイズ: '20kg', 数量: '5', 出荷先名: 'イワタニ四国', 取込日時: '2026-10-22 1:00' }),
  // 範囲の外（古い・先すぎる）は出さない
  act({ fileId: 'F4', 依頼No: '26-10001', 枝番: '0', バージョン: '1', 出荷希望日: '2026-10-01', サイズ: '20kg', 数量: '5', 取込日時: '2026-09-30 1:00' }),
  act({ fileId: 'F5', 依頼No: '26-10002', 枝番: '0', バージョン: '1', 出荷希望日: '2026-12-01', サイズ: '20kg', 数量: '5', 取込日時: '2026-10-20 1:00' }),
  // ファイル名に (N) が無い指図書（版が 0 で入っている）
  act({ fileId: 'F6', 依頼No: '26-30608', 枝番: '0', バージョン: '0', 出荷希望日: '2026-10-30', サイズ: '20kg', 数量: '200', 取込日時: '2026-10-24 1:00' }),
  // 同じ指図書を取り込み直した行（新しいほうを採る）
  act({ fileId: 'F2b', 依頼No: '26-30575', 枝番: '0', バージョン: '2', 出荷希望日: '2026-10-30', サイズ: '50kg', 数量: '3', 出荷先名: 'ミツウロコ東関東', 取込日時: '2026-10-24 1:00' }),
];
const ENTRIES = [
  { orderNo: '26-60846', eda: 0, ver: 1, state: 'チェック前', url: 'https://copy/60846', fileId: 'COPY1' },
  { orderNo: '26-30575', eda: 0, ver: 2, state: 'チェック済', url: 'https://done/30575', fileId: 'DONE2' },
];

const it0 = (dd, k) => dd.days.reduce((a, g) => a.concat(g.items), []).find((o) => o.key === k);
console.log('■ 指図書の一覧（実績シートから）');
{
  const s = sb({ actRows: ROWS, entries: ENTRIES });
  const d = s.getShipProgress();
  chk('エラーなし', !d.error, d.error);
  const keys = d.days.map((g) => g.date + ':' + g.items.map((o) => o.key).join(','));
  chk('★出荷希望日ごと（範囲の外は出さない）', JSON.stringify(keys) === JSON.stringify(['2026-10-27:26-10335-0(1)', '2026-10-28:26-60846-0(1)', '2026-10-30:26-30608-0,26-30575-0(2)']), keys);
  chk('★版が 0 の指図書は「(0)」を付けない', it0(d, '26-30608-0') && it0(d, '26-30608-0').ver === null, keys);
  const it = (k) => d.days.reduce((a, g) => a.concat(g.items), []).find((o) => o.key === k);
  chk('★取り込み直した行は新しいほう（出荷先名）', it('26-30575-0(2)').dest === 'ミツウロコ東関東', it('26-30575-0(2)'));
  chk('★チェック前・チェック済を付ける', it('26-60846-0(1)').check === 'チェック前' && it('26-30575-0(2)').check === 'チェック済');
  chk('★チェック前は書き込みアプリで開くファイルID', it('26-60846-0(1)').fileId === 'COPY1' && it('26-30575-0(2)').fileId === null);
  chk('20kgはチェックの状態なし', it('26-10335-0(1)').check === null);
  chk('指図書のPDFのURL', it('26-10335-0(1)').url === 'https://drive.google.com/file/d/F3/view');
  const g27 = d.days[0], g28 = d.days[1];
  chk('★過ぎた日・今日の印', g27.past === true && g28.today === true && !g28.past, [g27.past, g28.today]);
  chk('日ごとの枚数と本数', g28.count === 1 && g28.qty === 2);
  chk('★出荷希望日の当日・過ぎた日は押さなくても出荷済（auto）', it('26-60846-0(1)').shipped && it('26-60846-0(1)').shipped.auto === true &&
    it('26-10335-0(1)').shipped && it('26-10335-0(1)').shipped.auto === true && g28.shippedN === 1 && g27.shippedN === 1, [it('26-60846-0(1)').shipped, g28.shippedN]);
  chk('★先の日はまだ出荷済でない', it('26-30575-0(2)').shipped === null && d.days[2].shippedN === 0);
}

console.log('■ 20kg のチェック（12/4：◆チェック完了 に 20Ｋ のフォルダが出てきたら）');
{
  const s = sb({ actRows: ROWS, entries: ENTRIES, used: { '20k': [{ orderNo: '26-30608', eda: 0, ver: null, state: 'チェック前', url: 'https://copy/30608', fileId: 'C20' }] } });
  const d = s.getShipProgress();
  chk('★20kg の指図書にもチェック前を付ける・まだのものに数える', it0(d, '26-30608-0').check === 'チェック前' && it0(d, '26-30608-0').fileId === 'C20' && it0(d, '26-30608-0').pending === true, it0(d, '26-30608-0'));
  chk('50kg はそのまま', it0(d, '26-60846-0(1)').check === 'チェック前' && it0(d, '26-30575-0(2)').check === 'チェック済');
}

console.log('■ ふだんは今日から（過ぎた日は出さない）');
{
  const s = sb({ actRows: ROWS, entries: ENTRIES, pastDays: null });
  delete s.WORK_CONFIG.PAST_DAYS;
  vm.runInContext("WORK_CONFIG.PAST_DAYS = " + JSON.stringify(require('vm').runInNewContext(fs.readFileSync(GAS + 'noda_work.js', 'utf8') + ';WORK_CONFIG.PAST_DAYS', { Utilities: {} })), s);
  const d = s.getShipProgress();
  chk('★既定の範囲は今日から（23日などの過ぎた日は出さない）', s.WORK_CONFIG.PAST_DAYS === 0 && d.days[0].date === '2026-10-28', d.days.map((g) => g.date));
  chk('★日ごとの本数：出荷済の本数とチェック前の本数', d.days[0].shippedQty === 2 && d.days[0].checkBeforeQty === 2 && d.days[1].shippedQty === 0 && d.days[1].qty === 203, d.days.map((g) => [g.qty, g.shippedQty, g.checkBeforeQty]));
}

console.log('■ 記録する人（社員）');
{
  const s = sb({ actRows: ROWS });
  let st = s.getWorkStaff();
  chk('★社員のシートが無ければ作る（見出しだけ）', s.__yard.sheets['社員'] && s.__yard.sheets['社員'].rows.length === 1 && st.staff.length === 0, s.__yard.sheets['社員'] && s.__yard.sheets['社員'].rows);
  st = s.addWorkStaff('  野田　太郎 ', '出荷');
  chk('★名前を足す（空白はそろえる）', st.staff.length === 1 && st.staff[0].名前 === '野田 太郎' && st.staff[0].役割 === '出荷', st.staff);
  st = s.addWorkStaff('野田 太郎', '現場');
  chk('★同じ名前は足さない', st.staff.length === 1);
  let threw = null; try { s.addWorkStaff('', '現場'); } catch (e) { threw = e.message; }
  chk('空の名前は足さない', /名前/.test(threw || ''), threw);
  threw = null; try { s.addWorkStaff('a', '社長'); } catch (e) { threw = e.message; }
  chk('知らない役割は足さない', /役割/.test(threw || ''), threw);
  chk('端末のアカウントも返す', st.account === 'genba@nodagumi40.com');
}

console.log('■ 出荷済を押す・取り消す');
{
  const s = sb({ actRows: ROWS, entries: ENTRIES });
  s.addWorkStaff('野田 太郎', '出荷');
  let threw = null; try { s.markShipped({ key: '26-60846-0(1)', name: '知らない人' }); } catch (e) { threw = e.message; }
  chk('★社員に無い名前では押せない', /記録する人/.test(threw || ''), threw);
  threw = null; try { s.markShipped({ key: 'あいう', name: '野田 太郎' }); } catch (e) { threw = e.message; }
  chk('指図書が変なら押せない', /指図書/.test(threw || ''), threw);

  const K = '26-30575-0(2)';   // 先の日（10/30）の指図書。前もって出したときに押す
  let d = s.markShipped({ key: K, name: '野田 太郎', qty: 3 });
  const it = (dd, k) => dd.days.reduce((a, g) => a.concat(g.items), []).find((o) => o.key === k);
  chk('★押すと出荷済（誰が・いつ）', it(d, K).shipped && it(d, K).shipped.by === '野田 太郎' && !it(d, K).shipped.auto, it(d, K));
  chk('日の出荷済の数が増える', d.days[2].shippedN === 1 && d.days[2].count === 2);
  const log = s.__yard.sheets['作業記録'].rows;
  chk('★作業記録に1行（種類・対象・本数・端末アカウント）', log.length === 2 && log[1][3] === '出荷済' && log[1][4] === K && log[1][5] === '3' && log[1][12] === 'genba@nodagumi40.com', log[1]);

  d = s.markShipped({ key: K, name: '野田 太郎' });
  chk('★二度押ししても1行のまま（ほかの端末で押されていたら知らせる）', s.__yard.sheets['作業記録'].rows.length === 2 && d.dupSkipped === true);

  const id = it(d, K).shipped.id;
  d = s.cancelWorkRecord({ id, name: '野田 太郎' });
  chk('★取り消すと出荷済が外れる（先の日なので）', it(d, K).shipped === null);
  const row = s.__yard.sheets['作業記録'].rows[1];
  chk('★行は消さずに「取消」の印と、取り消した人', s.__yard.sheets['作業記録'].rows.length === 2 && row[9] === '1' && row[11] === '野田 太郎', row);

  d = s.markShipped({ key: K, name: '野田 太郎' });
  chk('取り消したあとはもう一度押せる', it(d, K).shipped && s.__yard.sheets['作業記録'].rows.length === 3);

  d = s.markShipped({ key: '26-60846-0(1)', name: '野田 太郎' });
  chk('当日の指図書も押せば押した人が出る（記録が自動より優先）', it(d, '26-60846-0(1)').shipped.by === '野田 太郎' && !it(d, '26-60846-0(1)').shipped.auto);
}

console.log('■ マーク → ダブルチェック');
{
  const s = sb({ actRows: ROWS, entries: ENTRIES, pastDays: 0 });
  s.addWorkStaff('野田 太郎', '出荷');
  s.addWorkStaff('森 花子', '出荷');
  const K = '26-60846-0(1)';
  const it = (dd, k) => dd.days.reduce((a, g) => a.concat(g.items), []).find((o) => o.key === k);
  let d = s.getShipProgress();
  chk('★はじめはマーク・ダブルチェックがまだ（まだの印）', it(d, K).mark === null && it(d, K).dcheck === null && it(d, K).pending === true);
  let threw = null; try { s.recordShipStep({ key: K, step: 'ダブルチェック', name: '森 花子' }); } catch (e) { threw = e.message; }
  chk('★ダブルチェックはマークが済んでから', /先にマーク/.test(threw || ''), threw);
  threw = null; try { s.recordShipStep({ key: K, step: '積込', name: '森 花子' }); } catch (e) { threw = e.message; }
  chk('知らない段階は押せない', /段階/.test(threw || ''), threw);
  d = s.recordShipStep({ key: K, step: 'マーク', name: '野田 太郎', qty: 2 });
  chk('★マークを押すと押した人が付く', it(d, K).mark && it(d, K).mark.by === '野田 太郎' && it(d, K).dcheck === null);
  chk('日のマークの本数', d.days[0].markQty === 2 && d.days[0].dcheckQty === 0);
  d = s.recordShipStep({ key: K, step: 'ダブルチェック', name: '森 花子', qty: 2 });
  chk('★ダブルチェックを押すと押した人が付く', it(d, K).dcheck && it(d, K).dcheck.by === '森 花子');
  chk('★チェック前が残っていれば、まだの印は消えない（チェック完了がまだ）', it(d, K).pending === true && d.days[0].pendingQty === 2);
  d = s.recordShipStep({ key: K, step: 'マーク', name: '森 花子' });
  chk('★マークの二度押しは足さない', d.dupSkipped === true && s.__yard.sheets['作業記録'].rows.length === 3);
  const kinds = s.__yard.sheets['作業記録'].rows.slice(1).map((r) => r[3]);
  chk('作業記録の種類', kinds.join(',') === 'マーク,ダブルチェック', kinds);
  threw = null; try { s.cancelWorkRecord({ id: it(d, K).mark.id, name: '野田 太郎' }); } catch (e) { threw = e.message; }
  chk('★ダブルチェックが付いたままマークは取り消せない', /先にダブルチェック/.test(threw || ''), threw);
  d = s.cancelWorkRecord({ id: it(d, K).dcheck.id, name: '野田 太郎' });
  d = s.cancelWorkRecord({ id: it(d, K).mark.id, name: '野田 太郎' });
  chk('ダブルチェック → マークの順なら取り消せる', it(d, K).mark === null && it(d, K).dcheck === null);
  // チェック済の指図書は、マーク・ダブルチェックが済めばまだの印が消える
  const K2 = '26-30575-0(2)';
  s.recordShipStep({ key: K2, step: 'マーク', name: '野田 太郎' });
  d = s.recordShipStep({ key: K2, step: 'ダブルチェック', name: '野田 太郎' });
  chk('★全部済めばまだの印が消える（同じ人でも押せる）', it(d, K2).pending === false && it(d, K2).dcheck.by === '野田 太郎');
  const K3 = '26-30608-0';
  s.recordShipStep({ key: K3, step: 'マーク', name: '野田 太郎' });
  d = s.recordShipStep({ key: K3, step: 'ダブルチェック', name: '森 花子' });
  chk('20kg（チェックの運用なし）はマーク・ダブルチェックで済み', it(d, K3).pending === false);
}

console.log('■ チェックの実績（記録の一覧）');
{
  const s = sb({ actRows: ROWS, entries: ENTRIES, pastDays: 0 });
  s.addWorkStaff('野田 太郎', '出荷');
  s.recordShipStep({ key: '26-60846-0(1)', step: 'マーク', name: '野田 太郎', qty: 2 });
  let d = s.recordShipStep({ key: '26-60846-0(1)', step: 'ダブルチェック', name: '野田 太郎', qty: 2 });
  const dc = d.days[0].items[0].dcheck.id;
  s.cancelWorkRecord({ id: dc, name: '野田 太郎' });
  const L = s.getWorkLog({});
  chk('エラーなし・既定は直近7日', !L.error && L.from === '2026-10-22' && L.to === '2026-10-28', [L.error, L.from, L.to]);
  chk('★押した記録が全部残る（取り消したものも）', L.rows.length === 2 && L.rows.some((r) => r.kind === 'ダブルチェック' && r.canceled && r.canceledBy === '野田 太郎'), L.rows);
  chk('記録の中身（名前・段階・指図書・本数）', L.rows.some((r) => r.kind === 'マーク' && r.name === '野田 太郎' && r.target === '26-60846-0(1)' && r.qty === 2 && !r.canceled));
  chk('範囲の外は出さない', s.getWorkLog({ from: '2026-10-01', to: '2026-10-02' }).rows.length === 0);
  chk('表のURLも返す', /docs\.google\.com/.test(L.sheetUrl));
}

console.log('■ 出荷済の索引（純関数）');
{
  const s = sb({});
  const rows = s.work_table_([['記録ID', '日時', '名前', '種類', '対象', '取消'],
    ['a', '2026-10-28 09:00', 'A', '出荷済', 'K1', ''],
    ['b', '2026-10-28 09:05', 'B', '出荷済', 'K2', '1'],
    ['c', '2026-10-28 09:10', 'C', '移動', 'K3', ''],
    ['', '', '', '', '', '']]);
  const idx = s.work_shippedIndex_(rows);
  chk('★取消は数えない・出荷済だけ・空の行は飛ばす', Object.keys(idx).join(',') === 'K1' && idx.K1.by === 'A', idx);
}

console.log('■ 出し直した指図書（12/13 落合さん「受注がおかしい」）');
{
  const s = sb({});
  const H = ['依頼No', '枝番', 'バージョン', '出荷希望日', 'サイズ', '数量', '容器接頭辞', '容器No開始', '容器No終了', '取込日時'];
  const R = (no, v, q, pre, a, b, at, date) => [no, '0', String(v), date || '2026-12-09', '50kg', String(q), pre, String(a), String(b), at];
  const vals = [H,
    // 26-30758 の実物：12/3 に版1〜3、12/7 に同じ容器番号で版9〜13（出し直し）
    R('26-30758', 3, 45, 'HEP', 90056, 90100, '2026-12-03 19:48:41'), R('26-30758', 2, 154, 'HEP', 89901, 90054, '2026-12-03 19:48:53'), R('26-30758', 1, 1, 'HEP', 87299, 87299, '2026-12-03 19:49:01'),
    R('26-30758', 13, 45, 'HEP', 90056, 90100, '2026-12-07 11:48:26'), R('26-30758', 12, 1, 'HEP', 87299, 87299, '2026-12-07 11:48:32'), R('26-30758', 11, 11, 'HEP', 90044, 90054, '2026-12-07 11:48:37'),
    R('26-30758', 10, 1, 'HEP', 88676, 88676, '2026-12-07 11:48:42'), R('26-30758', 9, 142, 'HEP', 89901, 90042, '2026-12-07 11:48:50'),
    // 26-61155：版1 のあとに (N) の無い指図書（版0）が同じ容器番号で来た
    R('26-61155', 1, 10, 'HCZ', 22222, 22231, '2026-12-05 10:48:40', '2026-12-10'), R('26-61155', 0, 10, 'HCZ', 22222, 22231, '2026-12-07 16:49:32', '2026-12-10'),
    // あとから足した分（容器番号が重ならない・本数がちがう）は両方残す
    // （★12/16 本数も出荷日も同じ版があとから来たら出し直し：26-30811 は番号ごと変わって 400本に見えていた）
    R('26-50001', 1, 50, 'HEP', 1001, 1050, '2026-12-01 10:00'), R('26-50001', 2, 30, 'HEP', 1051, 1080, '2026-12-05 10:00'),
    // 同じ回（20分以内）に重なる行（読み違い）は外さない
    R('26-50002', 1, 3, 'HXP', 83860, 83862, '2026-12-08 16:48:28'), R('26-50002', 2, 4, 'HXP', 83860, 83863, '2026-12-08 16:48:44'),
    // 読み違いで範囲が本数より広すぎる版は比べない
    R('26-50003', 1, 10, 'HEP', 500, 509, '2026-12-01 10:00'), R('26-50003', 2, 10, 'HEP', 100, 9000, '2026-12-05 10:00'),
    // 同じ版を取り込み直し：9:48 と 16:52（文字で比べると逆になる）→ あと（16:52）を採る
    R('26-50004', 1, 7, 'HEP', 2001, 2007, '2026-12-09 16:52:00'), R('26-50004', 1, 8, 'HEP', 2001, 2008, '2026-12-09 9:48:00')];
  const os = s.work_orders_(vals, '2026-12-01', '2026-12-31');
  const ks = (no) => os.filter((o) => o.no === no).map((o) => o.ver).sort((a, b) => (a || 0) - (b || 0)).join(',');
  const sum = (no) => os.filter((o) => o.no === no).reduce((a, o) => a + o.qty, 0);
  chk('★出し直し：前の版1〜3を外し、版9〜13の200本だけ', ks('26-30758') === '9,10,11,12,13' && sum('26-30758') === 200, [ks('26-30758'), sum('26-30758')]);
  chk('★版1のあとに来た版0（(N)なし）を採る', ks('26-61155') === '' && sum('26-61155') === 10, [ks('26-61155'), sum('26-61155')]);
  chk('★あとから足した分（容器番号が別・本数がちがう）は両方', ks('26-50001') === '1,2' && sum('26-50001') === 80);
  chk('同じ回の重なり（読み違い）は外さない', ks('26-50002') === '1,2');
  // ★12/16 本数・出荷日が同じ版があとから来れば、範囲が読めなくても出し直し（重なりでは比べない）
  chk('範囲が広すぎる版とは重なりで比べない（本数・出荷日が同じなので出し直しとして新しい版だけ）', ks('26-50003') === '2', ks('26-50003'));
  chk('★取り込み直しは時刻で新しいほう（9:48 より 16:52）', sum('26-50004') === 7, sum('26-50004'));
  chk('中の印（容器番号・取込日時）は返さない', os.every((o) => o.__at === undefined && o.__pre === undefined && o.__s === undefined));
}

console.log('■ 覚えた本数（12/22 落合さん「学習して」）');
{
  const s = sb({});
  const H = ['依頼No', '枝番', 'バージョン', '出荷希望日', 'サイズ', '数量', '検算', '容器接頭辞', '容器No開始', '容器No終了', '取込日時'];
  // 26-11108 の実物：数量「1」（読み違い）・容器番号 HER10201〜10280（80本）・検算 不一致
  const vals = [H, ['26-11108', '0', '1', '2026-12-24', '50kg', '1', '不一致', 'HER', '10201', '10280', '2026-12-17 13:49:28'],
    ['26-11109', '0', '1', '2026-12-24', '50kg', '5', '不一致', 'HER', '20001', '20010', '2026-12-17 13:49:28']];
  s.work_learnMemo_ = { '26-11108-0(1)|1|80': { qty: 80, at: '2026-12-22 17:00', from: '配車表 12/24 4ｔ平ﾜｲﾄﾞ②' } };
  const os = s.work_orders_(vals, '2026-12-01', '2026-12-31');
  const a = os.find((o) => o.no === '26-11108'), b = os.find((o) => o.no === '26-11109');
  chk('★覚えた本数を使う（1→80・検算 学習済・読んだ数は 読み に残す）', a.qty === 80 && a.検算 === '学習済' && a.読み === 1 && a.学習.qty === 80, a);
  chk('★本数が直ったので容器番号の範囲も付く（引当・置場の突き合わせに使える）', a.範囲 && a.範囲.a === 10201 && a.範囲.b === 10280, a.範囲);
  chk('覚えていない指図書はそのまま', b.qty === 5 && b.検算 === '不一致' && !b.学習, b);
  s.work_learnMemo_ = { '26-11108-0(1)|2|80': { qty: 80 } };
  const os2 = s.work_orders_(vals, '2026-12-01', '2026-12-31');
  chk('読んだ数量がちがえば（読み直しなど）覚えは使わない', os2.find((o) => o.no === '26-11108').qty === 1);
  s.work_learnMemo_ = null;
}

console.log('■ 同じ日に出た分納は、出し直しと見なさない（12/23 佐伯「指図書 50k 193」）');
{
  const s = sb({});
  const H = ['依頼No', '枝番', 'バージョン', '処理日', '出荷希望日', 'サイズ', '数量', '容器接頭辞', '容器No開始', '容器No終了', '取込日時'];
  const R = (no, v, p, q, a, at) => [no, '0', String(v), p, '2026-12-25', '50kg', String(q), 'HEP', String(a), String(a + q - 1), at];
  // 実物：26-61180 の (11)〜(14) は 13:52、(1)〜(10) は 15:51 に取り込まれた。どちらも発行は 12/18
  const vals = [H, R('26-61180', 1, '2026-12-18', 1, 84757, '2026-12-18 15:51:33'), R('26-61180', 3, '2026-12-18', 4, 84762, '2026-12-18 15:51:16'),
    R('26-61180', 13, '2026-12-18', 4, 84817, '2026-12-18 13:52:03'), R('26-61180', 14, '2026-12-18', 1, 84822, '2026-12-18 13:51:56'),
    R('26-70523', 1, '2026-12-14', 100, 20401, '2026-12-14 17:49:33'), R('26-70523', 2, '2026-12-16', 100, 20901, '2026-12-16 10:48:51'),
    // 処理日が読めない行（ファイル名の日が入る＝取り込みより先）は、今までどおり取込日時で見る
    R('26-70600', 1, '2026-12-25', 100, 30401, '2026-12-14 17:49:33'), R('26-70600', 2, '2026-12-16', 100, 30901, '2026-12-16 10:48:51')];
  const os = s.work_orders_(vals, '2026-12-01', '2026-12-31'), v = (no) => os.filter((o) => o.no === no).map((o) => o.ver).join();
  chk('★61180 は1枚も外さない（1＋4＋4＋1＝10本）', v('26-61180') === '1,3,13,14', v('26-61180'));
  chk('★発行日が後の出し直しは、前の版を外す', v('26-70523') === '2', v('26-70523'));
  chk('処理日が読めなければ今までどおり', v('26-70600') === '2', v('26-70600'));
  chk('中の印は返さない', os.every((o) => o.__proc === undefined));
}

console.log('■ 出し直しで容器番号ごと変わった指図書（12/16 配車表 野村「20k 配車表 200・指図書 400」）');
{
  const s = sb({});
  const H = ['依頼No', '枝番', 'バージョン', '出荷希望日', 'サイズ', '数量', '容器接頭辞', '容器No開始', '容器No終了', '取込日時'];
  const R = (no, v, date, size, q, pre, a, b, at) => [no, '0', String(v), date, size, String(q), pre, String(a), String(b), at];
  const vals = [H,
    // 実物：26-30811 は 12/10 に HXR18201〜18400、12/11 に HXR19101〜19300（どちらも 12/16・200本）
    R('26-30811', 1, '2026-12-16', '20kg', 200, 'HXR', 18201, 18400, '2026-12-10 18:49:03'), R('26-30811', 2, '2026-12-16', '20kg', 200, 'HXR', 19101, 19300, '2026-12-11 12:48:54'),
    // 26-61156：出し直しで出荷希望日も 12/16 → 12/18
    R('26-61156', 1, '2026-12-16', '20kg', 150, 'HXR', 18451, 18600, '2026-12-10 18:48:42'), R('26-61156', 2, '2026-12-18', '20kg', 150, 'HXR', 19351, 19500, '2026-12-15 19:49:06'),
    // 26-70499：版1〜3（12/11）→ 版4・5（12/14）。版3 の HEP97434〜97450 は 26-70555 に移った
    R('26-70499', 1, '2026-12-18', '50kg', 1, 'HEP', 90792, 90792, '2026-12-11 20:50:37'), R('26-70499', 2, '2026-12-18', '50kg', 132, 'HEP', 97301, 97432, '2026-12-11 20:50:31'),
    R('26-70499', 3, '2026-12-18', '50kg', 17, 'HEP', 97434, 97450, '2026-12-11 20:50:22'),
    R('26-70499', 4, '2026-12-18', '50kg', 1, 'HEP', 90792, 90792, '2026-12-14 10:48:56'), R('26-70499', 5, '2026-12-18', '50kg', 99, 'HEP', 97301, 97399, '2026-12-14 10:48:49'),
    R('26-70555', 2, '2026-12-21', '50kg', 17, 'HEP', 97434, 97450, '2026-12-14 10:48:35'),
    // 26-70409：あとから版4（14本）が足された。前の版は外さない
    R('26-70409', 0, '2026-12-11', '50kg', 85, 'HEP', 73301, 73385, '2026-12-07 10:49:53'), R('26-70409', 1, '2026-12-11', '50kg', 10, 'HEP', 72703, 72712, '2026-12-07 10:50:08'),
    R('26-70409', 4, '2026-12-11', '50kg', 14, 'HEP', 73387, 73400, '2026-12-09 14:48:27'),
    // 出荷日が過ぎてから来た版では外さない（別の回の出荷）
    R('26-70600', 1, '2026-12-05', '50kg', 50, 'HEP', 1, 50, '2026-12-01 10:00'), R('26-70600', 2, '2026-12-20', '50kg', 50, 'HEP', 51, 100, '2026-12-10 10:00'),
    // 1回の取込の何枚か（数秒ずつずれる）は外さない
    R('26-30786', 1, '2026-12-16', '50kg', 1, 'HEP', 93292, 93292, '2026-12-09 19:51:07'), R('26-30786', 2, '2026-12-16', '50kg', 14, 'HEP', 94001, 94014, '2026-12-09 19:51:01'),
    R('26-30786', 3, '2026-12-16', '50kg', 85, 'HEP', 94016, 94100, '2026-12-09 19:50:54'),
    // 26-70555：版1 の出荷希望日が読めなかった（空）。版2 の日（12/21）にする
    R('26-70555', 2, '2026-12-21', '50kg', 17, 'HEP', 97434, 97450, '2026-12-14 10:48:35'), R('26-70555', 1, '', '50kg', 33, 'HEP', 97400, 97432, '2026-12-14 10:48:42')];
  const os = s.work_orders_(vals, '2026-12-01', '2026-12-31');
  const ks = (no) => os.filter((o) => o.no === no).map((o) => o.ver).sort((a, b) => (a || 0) - (b || 0)).join(',');
  const sum = (no) => os.filter((o) => o.no === no).reduce((a, o) => a + o.qty, 0);
  chk('★26-30811 は新しい版の200本だけ（400本にしない）', ks('26-30811') === '2' && sum('26-30811') === 200, [ks('26-30811'), sum('26-30811')]);
  chk('★出荷日が延びた出し直し（26-61156 12/16 → 12/18）も前の版を外す', ks('26-61156') === '2', ks('26-61156'));
  chk('★容器番号が別の注文に移った版（26-70499 版3）を外す・版4・5の100本', ks('26-70499') === '4,5' && sum('26-70499') === 100, [ks('26-70499'), sum('26-70499')]);
  chk('★あとから足された版（26-70409 版4）では前の版を外さない', ks('26-70409') === '1,4' || ks('26-70409') === ',1,4', ks('26-70409'));
  chk('出荷日が過ぎてから来た版では外さない', ks('26-70600') === '1,2', ks('26-70600'));
  chk('1回の取込の何枚かは全部残す（26-30786 100本）', sum('26-30786') === 100, sum('26-30786'));
  chk('★出荷希望日が読めなかった版は同じ注文の日にする（26-70555 33＋17＝50本・12/21）', sum('26-70555') === 50 && os.filter((o) => o.no === '26-70555').every((o) => o.date === '2026-12-21'), os.filter((o) => o.no === '26-70555'));
  chk('検算を持つ', os.find((o) => o.no === '26-30811').検算 === '', os.find((o) => o.no === '26-30811'));
}

console.log('■ 出荷先名をきれいな名前にそろえる（12/13 落合さん「もっと細かいところの作りをしっかりして」）');
{
  const s = sb({});
  const N = (c, n) => ({ 出荷先コード: c, 出荷先名: n });
  const m = s.work_destNames_([
    N('5908', '(株)ホームエネルギー近畿 姫路センター'), N('5908', '(株)一厶工儿一近畿 姫路七夕一'), N('5908', '(株)ホームエネルギー近畿 姫路センタ'),
    N('820', 'ひかり工機株式会社'), N('820', 'ひかり工機株式会社'), N('820', 'ひかり工機株式会社'), N('820', '(小小)工機株式会社'), N('820', '加工機株式会社'),
    N('1680', 'ナ株式会社 三和基地'), N('1680', 'ナ株式会社 三和基地'), N('1680', 'シナネン株式会社 三和基地'),
    N('190', 'エア・ウォーター物流(株) 石狩流通センター'), N('190', 'エア・ウォーター物流(株)石狩流通センター'), N('190', 'エア・ウォーター物流(株) 石狩流通センター--'),
    N('1542', 'ㄨㄥㄦ株式会社 吉川事業所'), N('1542', 'ガスクル株式会社 吉川事業所'),
    N('9999', '(株)小一厶工儿半一北陸 富山七夕一'), N('', 'コード無し')]);
  const g = (c, a) => s.work_destName_(m, c, a || '');
  chk('★崩れた名前でなく「(株)ホームエネルギー近畿 姫路センター」（「センタ」より「センター」）', g('5908') === '(株)ホームエネルギー近畿 姫路センター', g('5908'));
  chk('★多い名前を採る（「(小小)工機」「加工機」でなく「ひかり工機株式会社」）', g('820') === 'ひかり工機株式会社', g('820'));
  chk('★頭が欠けた名前（ナ株式会社）より「シナネン株式会社 三和基地」', g('1680') === 'シナネン株式会社 三和基地', g('1680'));
  chk('空白のちがいは同じ名前・終わりの「--」は取る', g('190') === 'エア・ウォーター物流(株) 石狩流通センター', g('190'));
  chk('注音記号の入った名前は採らない', g('1542') === 'ガスクル株式会社 吉川事業所', g('1542'));
  chk('きれいな名前が無いコード・コードの無い行は何もしない', g('9999') === null && g('') === null);

  // ★ 12/17 落合さん（受注 26-11216 が「ガスワン北関東 日光配送センター・愛媛県松山市」）：同じコードでも都道府県がちがえば別の出荷先
  const R = (c, n, a) => ({ 出荷先コード: c, 出荷先名: n, 住所: a });
  const m2 = s.work_destNames_([R('1774', '株式会社ガスワン北関東 日光配送センター', '栃木県日光市'), R('1774', '株式会社ㄡㄇ 北関東 日光配送七夕一', '栃木県日光市'),
    R('1774', '工口株式会社', '愛媛県松山市'), R('1774', '工口株式会社', '愛媛県松山市'),
    R('2058', '(株)ホームエネルギー関東 岩槻センター', ''), R('2058', '(株)一厶工ㄦ半一関東 岩槻七夕一', '埼玉県さいたま市岩槻区'),
    R('4929', '北日本物產(株)', '滋賀県東近江市'), R('4929', '北日本物産(株)', '滋賀県東近江市')]);
  const g2 = (c, a) => s.work_destName_(m2, c, a);
  chk('★コード 1774 でも愛媛県松山市の指図書に「日光配送センター」を付けない（崩れた名前しか無ければ付けない）', g2('1774', '愛媛県松山市') === null && g2('1774', '栃木県日光市') === '株式会社ガスワン北関東 日光配送センター', [g2('1774', '愛媛県松山市'), g2('1774', '栃木県日光市')]);
  chk('住所の無い指図書：都道府県が2つあるコードは付けない', g2('1774', '') === null);
  chk('★住所の無い行のきれいな名前も、コードの都道府県が1つなら使う（26-30753 岩槻）', g2('2058', '埼玉県さいたま市岩槻区') === '(株)ホームエネルギー関東 岩槻センター' && g2('2058', '') === '(株)ホームエネルギー関東 岩槻センター', g2('2058', '埼玉県さいたま市岩槻区'));
  chk('「產」は「産」にそろえる（北日本物産）', g2('4929', '滋賀県東近江市') === '北日本物産(株)', g2('4929', '滋賀県東近江市'));
  chk('★崩れた名前の字（工口・亻工又一）', s.WORK_NAME_SUSPECT.test('工口株式会社') && s.WORK_NAME_SUSPECT.test('亻工又一(株)') && !s.WORK_NAME_SUSPECT.test('エコ株式会社'));
  chk('都道府県の読み方', s.work_pref_('愛媛県松山市') === '愛媛県' && s.work_pref_('東京都江東区') === '東京都' && s.work_pref_('京都府京都市') === '京都府' && s.work_pref_('神奈川県横浜市') === '神奈川県' && s.work_pref_('北海道札幌市') === '北海道' && s.work_pref_('') === '');
  const H = ['依頼No', '枝番', 'バージョン', '出荷希望日', 'サイズ', '数量', '出荷先コード', '出荷先名', '取込日時'];
  const os = s.work_orders_([H, ['26-1', '0', '1', '2026-11-01', '50kg', '5', '5908', '(株)ホームエネルギー近畿 姫路センター', '2026-11-01 10:00'],
    ['26-2', '0', '1', '2026-12-14', '50kg', '10', '5908', '(株)一ムエルル半一近畿 姫路セター', '2026-12-10 10:00']], '2026-12-01', '2026-12-31');
  chk('★指図書の一覧の出荷先名もそろう（範囲の外の指図書の名前も使う）', os.length === 1 && os[0].dest === '(株)ホームエネルギー近畿 姫路センター', os);
}

console.log('■ 出荷希望日の年の読み違い（12/17 26-11113 が 2016-12-18）');
{
  const s = sb({});
  chk('★年がファイル名とちがえばファイル名の日', s.work_fixDate_('2016-12-18', '出荷作業指図書_26.12.18_26-11113-0(1).pdf') === '2026-12-18');
  chk('★日が空ならファイル名の日', s.work_fixDate_('', '出荷作業指図書_26.12.21_26-70555-0(1).pdf') === '2026-12-21');
  chk('年が同じなら指図書の日のまま（ファイル名の日とちがっても）', s.work_fixDate_('2026-12-18', '出荷作業指図書_26.12.11_26-70499-0(2).pdf') === '2026-12-18');
  chk('ファイル名に日が無ければそのまま', s.work_fixDate_('2016-12-18', 'x.pdf') === '2016-12-18');
  const H = ['ファイル名', '依頼No', '枝番', 'バージョン', '出荷希望日', 'サイズ', '数量', '取込日時'];
  const os = s.work_orders_([H, ['出荷作業指図書_26.12.18_26-11113-0(1).pdf', '26-11113', '0', '1', '2016-12-18', '20kg', '100', '2026-12-14 17:48:41']], '2026-12-01', '2026-12-31');
  chk('★指図書の一覧にも 12/18 で出る', os.length === 1 && os[0].date === '2026-12-18', os);
}

console.log('■ 崩れた名前は出さない（12/17 落合さん「文字化けしてる」）');
{
  const s = sb({});
  const os = [{ no: '26-30745', dest: '亻工又一(株)' }, { no: '26-11216', dest: '工口株式会社' }, { no: '26-1', dest: 'ひかり工機株式会社' },
    { no: '26-2', dest: '大崎産業 貴志川', destCopy: true }, { no: '26-3', dest: '(株)ホームエネルギー近畿 姫路センター', destClean: true }, { no: '26-4', dest: '' }];
  const n = s.work_hideGarbled_(os);
  chk('★崩れた名前は「（名前が読めません）」・元の字は destRaw', n === 2 && os[0].dest === '（名前が読めません）' && os[0].destRaw === '亻工又一(株)' && os[0].destUnread === true && os[1].dest === '（名前が読めません）', os.slice(0, 2));
  chk('崩れていない名前・写しの名前・きれいな名前・空はそのまま', os[2].dest === 'ひかり工機株式会社' && os[3].dest === '大崎産業 貴志川' && os[4].dest === '(株)ホームエネルギー近畿 姫路センター' && os[5].dest === '');
}

console.log('■ 写しのファイル名の出荷先を使う（12/16 落合さん「名前がおかしいのがある」）');
{
  const s = sb({});
  const H = ['依頼No', '枝番', 'バージョン', '出荷希望日', 'サイズ', '数量', '出荷先コード', '出荷先名', '住所', '取込日時'];
  const os = s.work_orders_([H,
    ['26-11162', '0', '1', '2026-12-16', '20kg', '25', '', '', '和歌山県紀の川市', '2026-12-09 15:54'],                    // コードも名前も読めない
    ['26-61148', '0', '1', '2026-12-16', '50kg', '10', '8919', 'ㄕㄡ一夕(株)九州第一刀一八二一', '宮崎県都城市', '2026-12-09 19:48'],  // 崩れた名前しか無い
    ['26-1', '0', '1', '2026-12-16', '50kg', '5', '5908', '(株)ホームエネルギー近畿 姫路センター', '', '2026-12-09 10:00'],
    ['26-2', '0', '1', '2026-12-16', '50kg', '5', '5908', '(株)一ムエルル半一近畿 姫路セター', '', '2026-12-09 10:00']], '2026-12-01', '2026-12-31');
  const E = (no, eda, dest) => ({ orderNo: no, eda, ver: 1, dest });
  const n = s.work_applyCopyNames_(os, [E('26-11162', 0, '大崎産業 貴志川'), E('26-61148', 0, 'アストモス都城'), E('26-2', 0, 'HE近畿 姫路')]);
  const d = (no) => os.find((o) => o.no === no).dest;
  chk('★住所しか無い・崩れた名前しか無い指図書は写しの名前（大崎産業 貴志川・アストモス都城）', d('26-11162') === '大崎産業 貴志川' && d('26-61148') === 'アストモス都城' && n === 2, os.map((o) => o.dest));
  chk('★出荷先コードのきれいな名前がある指図書はそのまま（長い正式の名前）', d('26-2') === '(株)ホームエネルギー近畿 姫路センター');
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
