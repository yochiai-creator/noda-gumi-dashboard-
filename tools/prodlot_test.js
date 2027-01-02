// 生産ロットの流れ（未受検 → 受検済 → 入庫済 → 出荷済）のテスト。
//
// ★ なぜ要るのか
//   置場の実績数を自動で増減させるので、間違えると現場の在庫が狂う。
//   とくに「二重に引かない」ことと「部分的に出たとき」を押さえる。
const fs = require('fs');
const vm = require('vm');
const GAS = __dirname + '/../gas/';

let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); }
  else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e) : '')); } };

const H = ['ロットID', '生産日', '機種コード', '機種名', 'サイズ',
           '容器接頭辞', '容器No開始', '容器No終了', '本数',
           '状態', '受検日', '入庫日', '置場番号', '置場名', '出荷済本数', '出荷日', '依頼No',
           '備考', '登録者', '登録日時', '更新日時', '入込場持ち出し本数', '置場から引いた本数', '残りの番号', '引当本数', '引当の番号', '引当の依頼', '保留', '保留日'];

// 在庫照会CSVから取り込んだ機種マスタ（実ファイルにあったコードを使う）
const TYPES = [
  { コード: '123', 品名: '新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器', 分類: '５０Ｋ ＬＰＧ容器', サイズ: '50kg' },
  { コード: '165', 品名: '８７Ｌ（２０ｋｇ）ＬＰガス容器（直付）', 分類: '２０Ｋ ＬＰＧ容器（直付）', サイズ: '20kg' },
  { コード: '162', 品名: '７０Ｌ（３０ｋｇ）ＬＰガス容器', 分類: '３０Ｋ ＬＰＧ容器', サイズ: '30kg' },
  // ★ 置場容量シートに列が無いサイズ。在庫数には足さない
  { コード: '113', 品名: '２４Ｌ（１０ｋｇ）ＬＰガス容器（ＰＴ直付）', 分類: '１０Ｋ ＬＰＧ容器', サイズ: '' },
];

function build(lotRows, locations, ranges, headRow) {
  const rows = (lotRows || []).map((r) => r.slice());
  const locs = (locations || []).map((r) => Object.assign({}, r));
  // 1行目は見出し。古い並びのまま残っているシートも作れるようにしてある
  const head = (headRow || H).slice();
  const sheet = {
    getLastRow: () => (rows.length === 0 ? 1 : rows.length + 1),
    getLastColumn: () => head.length,
    getMaxColumns: () => head.length,
    insertColumnsAfter: (after, n) => { for (let i = 0; i < n; i++) head.push(''); },
    setFrozenRows: () => {},
    appendRow: (r) => rows.push(r.slice()),
    getRange: (rr, c, nr, nc) => ({
      getValues: () => (rr === 1
        ? [head.slice(c - 1, c - 1 + (nc || H.length))]
        : rows.slice(rr - 2, rr - 2 + nr).map((x) => x.slice(c - 1, c - 1 + (nc || H.length)))),
      setValues: (v) => {
        if (rr === 1) { v[0].forEach((x, i) => { head[c - 1 + i] = x; }); return; }
        v.forEach((row, i) => { rows[rr - 2 + i] = row.slice(); });
      },
      setFontWeight: () => {},
    }),
  };
  sheet.__head = head;
  const ss = { getSheetByName: (n) => (n === '生産ロット' ? sheet : null),
               insertSheet: () => sheet, getUrl: () => 'u' };
  const sb = {
    Logger: { log: (m) => sb.__logs.push(String(m)) },
    Utilities: { formatDate: (d, tz, f) => {
      const p = (n) => String(n).padStart(2, '0');
      const x = new Date(d.getTime() + 9 * 3600000);
      return x.getUTCFullYear() + '-' + p(x.getUTCMonth() + 1) + '-' + p(x.getUTCDate()) +
        (f.indexOf('HH') >= 0 ? ' ' + p(x.getUTCHours()) + ':' + p(x.getUTCMinutes()) : '');
    } },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => 'y@x' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) },
    JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, Boolean, Error,
  };
  sb.__logs = []; sb.__rows = rows; sb.__locs = locs; sb.__yardCalls = []; sb.__sheet = sheet;
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(GAS + 'noda_common_cache.js', 'utf8'), sb);
  vm.runInContext(fs.readFileSync(GAS + 'noda_hold.js', 'utf8'), sb);
  vm.runInContext(fs.readFileSync(GAS + 'noda_prod_lot.js', 'utf8'), sb);
  sb.yardGetSpreadsheet_ = () => ss;
  sb.yardReadAllRecords_ = () => locs.map((r) => Object.assign({}, r));
  sb.yardUpdateLocation = (no, up) => {
    sb.__yardCalls.push([no, Object.assign({}, up)]);
    const loc = locs.filter((l) => String(l.no) === String(no))[0];
    if (loc) Object.keys(up).forEach((k) => { loc[k] = up[k]; });
  };
  sb.shipact_index_ = () => ({ byOrder: {}, byDate: {}, addrByCode: {}, ranges: ranges || [] });
  sb.getContainerTypes = () => ({ types: TYPES, updated: 'x', error: null });
  return sb;
}

const lotRow = (o) => {
  const r = new Array(H.length).fill('');
  const set = (k, v) => { r[H.indexOf(k)] = v; };
  set('ロットID', o.id); set('生産日', o.生産日 || (o.yard ? '2026-10-28' : '2026-09-17')); set('サイズ', o.サイズ === undefined ? '50kg' : o.サイズ);   // '' も渡せる（置場に列が無いサイズ）
  set('機種コード', o.機種コード || '123'); set('機種名', o.機種名 || '新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器');
  set('容器接頭辞', o.pre || 'HEP'); set('容器No開始', o.a); set('容器No終了', o.b);
  set('本数', o.本数); set('状態', o.状態 || '未受検'); set('出荷済本数', o.出荷済 || 0);
  set('置場番号', o.置場番号 == null ? '' : o.置場番号); set('置場名', o.置場名 || '');
  return r;
};
const loc = (o) => Object.assign({ no: 7, name: '大型製缶', position: '北',
  a20: 0, m20: 0, a30: 0, m30: 0, a50: 0, m50: 3000, note: '' }, o);

console.log('■ 生産の登録');
{
  const s = build([], [loc({})], []);
  const r = s.addProdLot({ 生産日: '2026-09-17', 機種コード: '123', 接頭辞: 'hep', 開始: '54401', 終了: '54480' });
  chk('登録できる', r.ok === true, r);
  chk('★本数は番号から数える（人に数えさせない）', r.本数 === 80, r);
  const all = s.getProdLots('', 0).lots;
  chk('未受検で入る', all[0].状態 === '未受検', all[0]);
  chk('記号は大文字にそろえる', all[0].容器接頭辞 === 'HEP', all[0].容器接頭辞);

  chk('★同じ番号は二重に登録できない',
    s.addProdLot({ 生産日: '2026-09-17', 機種コード: '123', 接頭辞: 'HEP', 開始: '54450', 終了: '54500' }).ok === false);
  chk('重ならなければ登録できる',
    s.addProdLot({ 生産日: '2026-09-17', 機種コード: '123', 接頭辞: 'HEP', 開始: '54481', 終了: '54500' }).ok === true);
  chk('記号が違えば重ならない',
    s.addProdLot({ 生産日: '2026-09-17', 機種コード: '165', 接頭辞: 'HXP', 開始: '54401', 終了: '54410' }).ok === true);
}
console.log('■ 置場は作った時点で入れ、その時点で在庫に足す');
{
  const s = build([], [loc({ no: 7, name: '大型製缶' }), loc({ no: 11, name: 'コンテナ' })], []);
  const r = s.addProdLot({ 生産日: '2026-09-18', 機種コード: '123', 接頭辞: 'HEP',
                           開始: '60001', 終了: '60100', 置場: 7 });
  chk('登録のときに置場を入れられる', r.ok === true && r.置場 === '大型製缶', r);
  const l = s.getProdLots('', 0).lots[0];
  chk('★未受検のうちから置場が入る', l.置場番号 === '7' && l.置場名 === '大型製缶', l);
  chk('★置いた時点で野外置場の実績に足す', s.__locs[0].a50 === 100, s.__locs[0]);
  chk('在庫に反映したと返す', r.在庫に反映 === true, r);

  // 受検 → 入庫。もう足してあるので二重に足さない
  chk('受検OK', s.markLotInspected(l.ロットID).ok === true);
  const st = s.stockInLot(l.ロットID);
  chk('置場を選び直さずに入庫できる', st.ok === true && st.置場 === '大型製缶', st);
  chk('★入庫で二重に足さない', s.__locs[0].a50 === 100, s.__locs[0]);

  // 置き場所を変えたら、前の置場から引いて新しい置場に足す
  const s2 = build([], [loc({ no: 7, name: '大型製缶' }), loc({ no: 11, name: 'コンテナ' })], []);
  s2.addProdLot({ 生産日: '2026-09-18', 機種コード: '123', 接頭辞: 'HEP',
                  開始: '60001', 終了: '60010', 置場: 7 });
  const id2 = s2.getProdLots('', 0).lots[0].ロットID;
  chk('登録で7に10本', s2.__locs[0].a50 === 10, s2.__locs[0]);
  s2.markLotInspected(id2);
  chk('入庫で置き場所を変えられる', s2.stockInLot(id2, 11).置場 === 'コンテナ');
  chk('★前の置場から引く', s2.__locs[0].a50 === 0, s2.__locs[0]);
  chk('★新しい置場に足す', s2.__locs[1].a50 === 10, s2.__locs[1]);
  chk('ロットの置場も書き換わる', s2.getProdLots('', 0).lots[0].置場名 === 'コンテナ');

  // 置場なしで登録 → 入庫のときに初めて足す
  const s3 = build([], [loc({ no: 7, name: '大型製缶' })], []);
  chk('置場を入れずに登録できる',
    s3.addProdLot({ 生産日: '2026-09-18', 機種コード: '123', 接頭辞: 'HEP',
                    開始: '1', 終了: '10' }).ok === true);
  chk('置場が無ければ足さない', s3.__locs[0].a50 === 0, s3.__locs[0]);
  const id3 = s3.getProdLots('', 0).lots[0].ロットID;
  s3.markLotInspected(id3);
  chk('その場合は入庫で置場を聞く', s3.stockInLot(id3).ok === false);
  chk('選べば入庫できる', s3.stockInLot(id3, 7).ok === true);
  chk('★そこで初めて足す', s3.__locs[0].a50 === 10, s3.__locs[0]);

  // 未受検のまま取り消しても、置場から引き戻す
  const s4 = build([], [loc({ no: 7, name: '大型製缶' })], []);
  s4.addProdLot({ 生産日: '2026-09-18', 機種コード: '123', 接頭辞: 'HEP',
                  開始: '1', 終了: '10', 置場: 7 });
  const id4 = s4.getProdLots('', 0).lots[0].ロットID;
  chk('未受検でも足してある', s4.__locs[0].a50 === 10, s4.__locs[0]);
  const c4 = s4.cancelProdLot(id4, '番号違い');
  chk('★未受検のまま取り消せる', c4.ok === true, c4);
  chk('★取り消したら置場から引き戻す（残ると数字が合わない）',
    s4.__locs[0].a50 === 0, s4.__locs[0]);
  chk('戻した本数を返す', c4.戻した本数 === 10, c4);

  // 置場容量に列が無いサイズ（10K）は足さない
  const s5 = build([], [loc({ no: 7, name: '大型製缶' })], []);
  const r5 = s5.addProdLot({ 生産日: '2026-09-18', 機種コード: '113', 接頭辞: 'HEP',
                             開始: '1', 終了: '10', 置場: 7 });
  chk('列が無いサイズでも登録できる', r5.ok === true, r5);
  chk('★列が無いサイズは在庫に足さない', s5.__yardCalls.length === 0, s5.__yardCalls);
  chk('足していないと返す', r5.在庫に反映 === false, r5);
  chk('取り消しても置場は触らない',
    s5.cancelProdLot(s5.getProdLots('', 0).lots[0].ロットID).ok === true &&
    s5.__yardCalls.length === 0, s5.__yardCalls);

  // 無い置場は断る
  const s6 = build([], [loc({})], []);
  chk('★無い置場は登録のときに断る',
    s6.addProdLot({ 生産日: '2026-09-18', 機種コード: '123',
      接頭辞: 'HEP', 開始: '1', 終了: '10', 置場: 99 }).ok === false);
  chk('断ったら在庫も動かさない', s6.__yardCalls.length === 0, s6.__yardCalls);
}

console.log('■ 入力の確かめ');
{
  const s = build([], [], []);
  const bad = (o) => s.addProdLot(Object.assign({ 生産日: '2026-09-17', 機種コード: '123',
    接頭辞: 'HEP', 開始: '1', 終了: '10' }, o));
  chk('生産日が無ければ断る', bad({ 生産日: '' }).ok === false);
  chk('★機種を選ばなければ断る', bad({ 機種コード: '' }).ok === false);
  chk('マスタに無い機種は断る', bad({ 機種コード: '999' }).ok === false);
  chk('記号が無ければ断る', bad({ 接頭辞: '' }).ok === false);
  chk('★終わりが始まりより小さければ断る', bad({ 開始: '100', 終了: '10' }).ok === false);
  chk('★桁を間違えた大量入力を断る', bad({ 開始: '1', 終了: '99999' }).ok === false);
  chk('1本でも登録できる', bad({ 開始: '5', 終了: '5' }).ok === true);
}

console.log('■ 機種はマスタから引く');
{
  const s = build([], [loc({})], []);
  s.addProdLot({ 生産日: '2026-09-17', 機種コード: '165', 接頭辞: 'HXP', 開始: '1', 終了: '50' });
  const l = s.getProdLots('', 0).lots[0];
  chk('★機種名はマスタから入る（手打ちさせない）',
    l.機種名 === '８７Ｌ（２０ｋｇ）ＬＰガス容器（直付）', l.機種名);
  chk('★サイズも分類から決まる', l.サイズ === '20kg', l.サイズ);
  chk('機種コードを持つ', l.機種コード === '165', l.機種コード);
}
{
  // 置場容量シートに列が無いサイズ（10K）は在庫数に足さない
  const s = build([], [loc({})], []);
  s.addProdLot({ 生産日: '2026-09-17', 機種コード: '113', 接頭辞: 'HCZ', 開始: '1', 終了: '100' });
  const id = s.getProdLots('', 0).lots[0].ロットID;
  s.markLotInspected(id);
  const r = s.stockInLot(id, 7);
  chk('入庫はできる', r.ok === true, r);
  chk('★置場の列が無いサイズは在庫数に足さない', s.__yardCalls.length === 0, s.__yardCalls);
  chk('足していないことを返す', r.在庫に反映 === false, r);
  chk('置場は記録される', s.getProdLots('', 0).lots[0].置場名 === '大型製缶');
}

console.log('■ 受検と入庫');
{
  const s = build([lotRow({ id: 'L1', a: '54401', b: '54480', 本数: 80 })], [loc({})], []);
  chk('★受検前は入庫できない', s.stockInLot('L1', 7).ok === false, s.stockInLot('L1', 7));
  chk('受検OK', s.markLotInspected('L1').ok === true);
  chk('2回目の受検は断る', s.markLotInspected('L1').ok === false);

  const r = s.stockInLot('L1', 7);
  chk('入庫できる', r.ok === true, r);
  chk('★置場の実績数に足す（yardUpdateLocationを通す）',
    s.__yardCalls.length === 1 && s.__yardCalls[0][0] === 7 && s.__yardCalls[0][1].a50 === 80,
    s.__yardCalls);
  const lot = s.getProdLots('', 0).lots[0];
  chk('状態が入庫済になる', lot.状態 === '入庫済', lot.状態);
  chk('置場を覚える', lot.置場番号 === '7' && lot.置場名 === '大型製缶', lot);
  chk('無い置場は断る', s.stockInLot('L1', 99).ok === false);
}

console.log('■ 指図書と自動で照合する');
{
  // ロット HEP54401〜54480（80本）に、指図書が 54401〜54480 まるごと出た
  const s = build([lotRow({ id: 'L1', a: '54401', b: '54480', 本数: 80, 状態: '入庫済',
    置場番号: 7, 置場名: '大型製缶' })], [loc({ a50: 80 })],
    [{ no: '26-10660', prefix: 'HEP', a: 54401, b: 54480, date: '2026-09-14' }]);
  const r = s.matchProdLotsWithOrders();
  chk('★人が押さなくても引かれる', r.引いた本数 === 80, r);
  chk('出荷済になる', r.出荷済 === 1, r);
  chk('★置場の実績数から引く', s.__locs[0].a50 === 0, s.__locs[0]);
  const lot = s.getProdLots('', 0).lots[0];
  chk('依頼Noを覚える', lot.依頼No === '26-10660', lot.依頼No);
  chk('出荷日を覚える', lot.出荷日 === '2026-09-14', lot.出荷日);

  // もう一度走らせても二重に引かない
  const again = s.matchProdLotsWithOrders();
  chk('★2回目は何も引かない（二重に引かない）', again.引いた本数 === 0, again);
  chk('置場の数字も動かない', s.__locs[0].a50 === 0, s.__locs[0]);
}
{
  // 部分的に出た（80本のうち30本だけ指図書に載った）
  const s = build([lotRow({ id: 'L1', a: '54401', b: '54480', 本数: 80, 状態: '入庫済',
    置場番号: 7, 置場名: '大型製缶' })], [loc({ a50: 80 })],
    [{ no: '26-1', prefix: 'HEP', a: 54401, b: 54430, date: '2026-09-14' }]);
  const r = s.matchProdLotsWithOrders();
  chk('★重なったぶんだけ引く', r.引いた本数 === 30, r);
  chk('まだ出荷済にしない', r.出荷済 === 0 && s.getProdLots('', 0).lots[0].状態 === '入庫済', r);
  chk('置場は50本になる', s.__locs[0].a50 === 50, s.__locs[0]);

  // 残りが後から出た
  s.shipact_index_ = () => ({ ranges: [
    { no: '26-1', prefix: 'HEP', a: 54401, b: 54430, date: '2026-09-14' },
    { no: '26-2', prefix: 'HEP', a: 54431, b: 54480, date: '2026-09-15' },
  ] });
  const r2 = s.matchProdLotsWithOrders();
  chk('★残りぶんだけ引く', r2.引いた本数 === 50, r2);
  chk('全部出たら出荷済', s.getProdLots('', 0).lots[0].状態 === '出荷済');
  chk('置場は0本', s.__locs[0].a50 === 0, s.__locs[0]);
  chk('依頼Noは両方残る', /26-1/.test(s.getProdLots('', 0).lots[0].依頼No) &&
    /26-2/.test(s.getProdLots('', 0).lots[0].依頼No), s.getProdLots('', 0).lots[0].依頼No);
}
{
  // 記号が違えば当たらない／入庫していないロットは照合しない
  const s = build([
    lotRow({ id: 'L1', pre: 'HXP', a: '54401', b: '54480', 本数: 80, 状態: '入庫済', 置場番号: 7, 置場名: 'x' }),
    lotRow({ id: 'L2', pre: 'HEP', a: '54401', b: '54480', 本数: 80, 状態: '受検済' }),
  ], [loc({ a50: 80 })], [{ no: '26-1', prefix: 'HEP', a: 54401, b: 54480, date: '2026-09-14' }]);
  const r = s.matchProdLotsWithOrders();
  chk('★容器の記号が違えば引かない', r.引いた本数 === 0, r);
  // ★ 11/14〜 生産・未入庫（受検済）のまま出荷されることもあるので照合する。置場に置いていないので置場からは引かない
  chk('★生産・未入庫（受検済）も指図書と照合して出荷済にする（置場からは引かない）', r.照合 === 2 && r.出荷済 === 1 && r.引いた本数 === 0 && s.getProdLots('', 0).lots.find((l) => l.ロットID === 'L2').状態 === '出荷済', r);
}
console.log('■ 12/3 保留（品質不良）');
{
  const s = build([lotRow({ id: 'L1', a: '84701', b: '84800', 本数: 100, 状態: '受検済', 置場番号: 7, 置場名: '大型製缶' })], [loc({ a50: 100 })], []);
  const r = s.setLotHold('L1', '品質不良');
  const lot = s.getProdLots('', 0).lots[0];
  chk('★保留にできる（理由と日・備考に残る）', r.ok && lot.保留 === '品質不良' && /^\d{4}-\d{2}-\d{2}$/.test(lot.保留日) && /【保留 .*品質不良/.test(lot.備考), lot);
  chk('★置場の本数は変えない', s.__locs[0].a50 === 100 && lot.状態 === '受検済');
  const r2 = s.setLotHold('L1', '');
  const lot2 = s.getProdLots('', 0).lots[0];
  chk('★空で保留を解く', r2.ok && lot2.保留 === '' && lot2.保留日 === '' && /【保留を解く/.test(lot2.備考), lot2);
  chk('無いロットは断る', s.setLotHold('ZZ', 'x').ok === false);
}

console.log('■ 12/2 引当と出荷を分ける（出荷希望日が先の指図書は引当。置場からは引かない）');
{
  const FUT = '2099-01-09', PAST = '2026-09-14';
  // 80本のうち 30本は出荷済（過去の日付）、50本は先の日付の指図書（引当）
  const s = build([lotRow({ id: 'L1', a: '54401', b: '54480', 本数: 80, 状態: '受検済', 置場番号: 7, 置場名: '大型製缶' })], [loc({ a50: 80 })],
    [{ no: '26-1', prefix: 'HEP', a: 54401, b: 54430, date: PAST }, { no: '26-2', prefix: 'HEP', a: 54431, b: 54480, date: FUT }]);
  const r = s.matchProdLotsWithOrders();
  const lot = s.getProdLots('', 0).lots[0];
  chk('★出荷日が過ぎた30本だけ置場から引く（引当の50本はまだ置場にある）', r.引いた本数 === 30 && s.__locs[0].a50 === 50, { r, loc: s.__locs[0] });
  chk('★引当本数・引当の番号・引当の依頼（26-2（01/09））', lot.引当本数 === 50 && lot.引当の番号 === '54431-54480' && lot.引当の依頼 === '26-2（01/09）', lot);
  chk('出荷済にしない・出荷済本数は30・残りの番号は出た番号だけ除く', lot.状態 === '受検済' && lot.出荷済本数 === 30 && lot.残りの番号 === '54431-54480', lot);
  // 出荷日が来たら出荷
  s.shipact_index_ = () => ({ ranges: [{ no: '26-1', prefix: 'HEP', a: 54401, b: 54430, date: PAST }, { no: '26-2', prefix: 'HEP', a: 54431, b: 54480, date: PAST }] });
  const r2 = s.matchProdLotsWithOrders();
  const lot2 = s.getProdLots('', 0).lots[0];
  chk('★出荷日が来たら残り50本を引いて出荷済・引当は消える', r2.引いた本数 === 50 && s.__locs[0].a50 === 0 && lot2.状態 === '出荷済' && lot2.引当本数 === 0 && lot2.引当の番号 === '', { r2, lot2 });
}
{
  // ★ 未受検も照合する（基幹は受検前から引き当てる）。置場なしなので引くものは無い
  const s = build([lotRow({ id: 'L1', a: '89201', b: '89300', 本数: 100, 状態: '未受検' })], [loc({})],
    [{ no: '26-30757', prefix: 'HEP', a: 89201, b: 89300, date: '2099-12-09' }]);
  s.matchProdLotsWithOrders();
  const lot = s.getProdLots('', 0).lots[0];
  chk('★未受検のロットも引当になる（状態は未受検のまま）', lot.状態 === '未受検' && lot.引当本数 === 100 && /26-30757（12\/09）/.test(lot.引当の依頼), lot);
}
{
  // ★ 一度だけの直し：前のやり方で、先の日付の指図書まで出荷済にして置場から引いていたロット
  const row = lotRow({ id: 'L1', a: '14401', b: '14472', pre: 'HXR', サイズ: '20kg', 本数: 72, 状態: '出荷済', 置場番号: 7, 置場名: '風呂場跡', 出荷済: 72 });
  row[H.indexOf('置場から引いた本数')] = 72; row[H.indexOf('受検日')] = '2026-11-25'; row[H.indexOf('出荷日')] = '2099-12-04'; row[H.indexOf('依頼No')] = '26-30797';
  const row2 = lotRow({ id: 'L2', a: '14473', b: '14500', pre: 'HXR', サイズ: '20kg', 本数: 28, 状態: '受検済', 置場番号: 7, 置場名: '風呂場跡', 出荷済: 28 });
  row2[H.indexOf('置場から引いた本数')] = 28; row2[H.indexOf('受検日')] = '2026-11-25';
  const row3 = lotRow({ id: 'L3', a: '14701', b: '14772', pre: 'HXR', サイズ: '20kg', 本数: 72, 状態: '出荷済', 置場番号: 7, 置場名: '風呂場跡', 出荷済: 72 });
  row3[H.indexOf('置場から引いた本数')] = 72; row3[H.indexOf('出荷日')] = '2026-09-14';
  const s = build([row, row2, row3], [loc({ a20: 0 })],
    [{ no: '26-30797', prefix: 'HXR', a: 14401, b: 14500, date: '2099-12-04' }, { no: '26-9', prefix: 'HXR', a: 14701, b: 14772, date: '2026-09-14' }]);
  const r = s.matchProdLotsWithOrders();
  const L = (id) => s.getProdLots('', 0).lots.find((l) => l.ロットID === id);
  chk('★先の日付で引いていた100本を置場に戻す', r.戻した === 100 && s.__locs[0].a20 === 100, { r, loc: s.__locs[0] });
  chk('★出荷済だったロットは受検済に戻す・出荷日と依頼Noは消して引当に書く', L('L1').状態 === '受検済' && L('L1').出荷日 === '' && L('L1').出荷済本数 === 0 && L('L1').置場から引いた本数 === 0 && L('L1').引当本数 === 72 && /26-30797/.test(L('L1').引当の依頼), L('L1'));
  chk('受検済のままのロットも引いたぶんを戻す', L('L2').状態 === '受検済' && L('L2').置場から引いた本数 === 0 && L('L2').引当本数 === 28, L('L2'));
  chk('過去の日付で出荷したロットはそのまま', L('L3').状態 === '出荷済' && L('L3').置場から引いた本数 === 72, L('L3'));
  const again = s.matchProdLotsWithOrders();
  chk('★2回目は何もしない', again.戻した === 0 && again.引いた本数 === 0 && s.__locs[0].a20 === 100, again);
}
chk('引当の計算（純関数）：出た番号は引当にしない', (() => { const s = build([], [], []); const lot = { 容器接頭辞: 'HEP', 容器No開始: '100', 容器No終了: '199', 本数: 100 };
  const x = s.lot_reserveOf_(lot, [{ no: 'A', prefix: 'HEP', a: 100, b: 199, date: '2099-01-02' }], [[100, 149]]); return x.本数 === 50 && x.番号 === '150-199' && x.依頼 === 'A（01/02）'; })());

{
  // ★ 11/14 一度だけ：自動ロットの入庫済（まだ出荷していない）を生産・未入庫に戻す
  const AUTO = '（自動：重量転記）';
  const lots = [
    { ロットID: 'A', 状態: '入庫済', 登録者: AUTO, 本数: 72, 出荷済本数: 0, 置場から引いた本数: null, 置場番号: '15', サイズ: '20kg' },
    { ロットID: 'B', 状態: '入庫済', 登録者: AUTO, 本数: 72, 出荷済本数: 1, 置場から引いた本数: 1, 置場番号: '15', サイズ: '20kg' },
    { ロットID: 'C', 状態: '出荷済', 登録者: AUTO, 本数: 72, 出荷済本数: 72, 置場番号: '15', サイズ: '20kg' },
    { ロットID: 'D', 状態: '入庫済', 登録者: 'y@x', 本数: 422, 出荷済本数: 0, 置場番号: '12', サイズ: '50kg' },
    { ロットID: 'E', 状態: '受検済', 登録者: AUTO, 本数: 28, 出荷済本数: 0, 置場番号: '', サイズ: '20kg' },
  ];
  const s = build([], [loc({})], []);
  const p = s.lot_planRevert_(lots, AUTO);
  chk('★戻すのは自動ロットの入庫済だけ（出荷済・手で登録・未入庫は触らない）', p.map((x) => x.id).join() === 'A,B', p);
  chk('★置場から引くのは、まだ置場にある本数（72本・出荷した1本を除いた71本）', p[0].sub === 72 && p[1].sub === 71 && p[0].no === '15', p);
}
{
  // 指図書のレンジが重なって数えすぎないこと
  const s = build([lotRow({ id: 'L1', a: '1', b: '10', 本数: 10, 状態: '入庫済', 置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 10 })], [
      { no: 'A', prefix: 'HEP', a: 1, b: 10, date: '2026-09-14' },
      { no: 'B', prefix: 'HEP', a: 1, b: 10, date: '2026-09-15' },   // 同じ範囲が2件
    ]);
  const r = s.matchProdLotsWithOrders();
  chk('★重複した指図書で本数を超えて引かない', r.引いた本数 === 10, r);
  chk('置場がマイナスにならない', s.__locs[0].a50 === 0, s.__locs[0]);
}

console.log('■ 状態ごとの本数');
{
  const s = build([
    lotRow({ id: 'L1', a: '1', b: '100', 本数: 100, 状態: '未受検' }),
    lotRow({ id: 'L2', a: '201', b: '250', 本数: 50, 状態: '受検済' }),
    lotRow({ id: 'L3', a: '301', b: '380', 本数: 80, 状態: '入庫済', 置場番号: 7, 置場名: 'x' }),
  ], [loc({})], []);
  const t = s.getProdLots('', 0).totals;
  chk('未受検', t.未受検 === 100, t);
  chk('受検済・未入庫', t.受検済 === 50, t);
  chk('入庫済', t.入庫済 === 80, t);
  chk('★状態でしぼれる', s.getProdLots('入庫済', 0).lots.length === 1);
  chk('しぼっても合計は全部ぶん', s.getProdLots('入庫済', 0).totals.未受検 === 100);
}

console.log('■ 古い見出しのシート');
{
  // 機種マスタを足した回に「機種コード」「機種名」が増えた。それ以前に作られた
  // シートは見出しが2列足りず、人が見ると列がずれて見える。
  const OLD = H.filter((h) => h !== '機種コード' && h !== '機種名');
  const s = build([lotRow({ id: 'L1', a: '1', b: '10', 本数: 10, 状態: '入庫済', 置場番号: 7 })],
    [loc({})], [], OLD);
  chk('古い見出しで始められる', s.__sheet.__head.length === H.length - 2);
  const r = s.getProdLots('', 0);
  chk('★中身は今の並びで読めている（データは壊れていない）',
    r.lots[0].容器接頭辞 === 'HEP' && r.lots[0].本数 === 10, r.lots[0]);
  chk('★見出しを今の並びに直す', s.__sheet.__head.join(',') === H.join(','), s.__sheet.__head);
  chk('直したことをログに残す',
    s.__logs.some((x) => /見出しを今の並びに直しました/.test(x)), s.__logs);

  // 既に正しい見出しなら触らない
  const s2 = build([], [loc({})], []);
  s2.getProdLots('', 0);
  chk('正しい見出しは触らない', !s2.__logs.some((x) => /見出し/.test(x)), s2.__logs);
}

console.log('■ 打ち間違えたロットの取消');
{
  // 入庫済を取り消すと、置場に足したぶんが戻る
  let s = build([lotRow({ id: 'L1', a: '1', b: '600', 本数: 600, 状態: '入庫済',
                          置場番号: 7, 置場名: '大型製缶' })], [loc({ a50: 600 })], []);
  let r = s.cancelProdLot('L1', '番号の打ち間違い');
  chk('取り消せる', r.ok === true, r);
  chk('★置場から引き戻す', s.__locs[0].a50 === 0, s.__locs[0]);
  chk('戻した本数を返す', r.戻した本数 === 600, r);
  chk('★行は消さずに残す', s.__rows.length === 1);
  chk('状態は取消', s.getProdLots('取消', 0).lots[0].状態 === '取消');
  chk('★既定の一覧には出さない', s.getProdLots('', 0).lots.length === 0);
  chk('合計にも数えない', s.getProdLots('', 0).totals.入庫済 === 0);
  chk('件数にも数えない', s.getProdLots('', 0).totals.件数 === 0);
  chk('理由を備考に残す', s.getProdLots('取消', 0).lots[0].備考.indexOf('番号の打ち間違い') >= 0);
  chk('二度は取り消せない', s.cancelProdLot('L1').ok === false);

  // 取り消した番号はもう一度使える
  chk('★取り消した番号は登録しなおせる',
    s.addProdLot({ 生産日: '2026-09-17', 機種コード: '123', 接頭辞: 'HEP',
                   開始: '1', 終了: '600' }).ok === true);

  // 未受検なら置場には何もしない
  s = build([lotRow({ id: 'L2', a: '1', b: '10', 本数: 10, 状態: '未受検' })], [loc({ a50: 99 })], []);
  chk('未受検でも取り消せる', s.cancelProdLot('L2').ok === true);
  chk('置場は触らない', s.__locs[0].a50 === 99 && s.__yardCalls.length === 0);

  // 出荷済ぶんがあるロットは取り消さない
  s = build([lotRow({ id: 'L3', a: '1', b: '10', 本数: 10, 状態: '入庫済', 出荷済: 4,
                      置場番号: 7, 置場名: 'x' })], [loc({ a50: 6 })], []);
  r = s.cancelProdLot('L3');
  chk('★出荷済ぶんがあれば断る', r.ok === false, r);
  chk('置場は動かさない', s.__locs[0].a50 === 6);

  // 置場に列が無いサイズ（10K）は置場を触らない
  s = build([lotRow({ id: 'L4', a: '1', b: '10', 本数: 10, サイズ: '', 機種コード: '113',
                      状態: '入庫済', 置場番号: 7, 置場名: 'x' })], [loc({ a50: 5 })], []);
  chk('列が無いサイズでも取り消せる', s.cancelProdLot('L4').ok === true);
  chk('置場は触らない', s.__yardCalls.length === 0);

  chk('無いロットは断る', build([], [], []).cancelProdLot('X').ok === false);
}

console.log('■ 見比べ（照合が0本のとき理由を言い分ける）');
{
  const S = [{ no: '26-1', prefix: 'HEP', a: 50000, b: 50100, date: '2026-09-10' },
             { no: '26-2', prefix: 'HXP', a: 70000, b: 70050, date: '2026-09-11' }];
  const d = (rows) => build(rows, [loc({})], S).lot_diagnose_(
    build(rows, [loc({})], S).getProdLots('', 0).lots,
    S.map((x) => Object.assign({}, x, { prefix: x.prefix })));
  const txt = (r) => r.lines.join('\n');

  // まだ指図書が出ていないだけ＝仕組みは動く
  let r = d([lotRow({ id: 'L1', pre: 'HEP', a: '50200', b: '50250', 本数: 51, 状態: '入庫済', 置場番号: 7 })]);
  chk('★出ていないだけなら要確認にしない', r.要確認 === 0, txt(r));
  chk('その旨を書く', txt(r).indexOf('まだ指図書が出ていないだけ') >= 0, txt(r));
  chk('★出荷済より番号が大きいのは正常（作りたてはそうなる）',
      d([lotRow({ id: 'L1b', pre: 'HEP', a: '59900', b: '59950', 本数: 51, 状態: '入庫済', 置場番号: 7 })])
        .要確認 === 0);

  // 接頭辞が指図書側に無い＝永久に当たらない
  r = d([lotRow({ id: 'L2', pre: 'ZZZ', a: '50200', b: '50250', 本数: 51, 状態: '入庫済', 置場番号: 7 })]);
  chk('★接頭辞違いは要確認にする', r.要確認 === 1, txt(r));
  chk('指図書側の接頭辞を出す', txt(r).indexOf('HEP') >= 0, txt(r));

  // 桁違い（接頭辞は合うが範囲外）
  r = d([lotRow({ id: 'L3', pre: 'HEP', a: '5020', b: '5025', 本数: 6, 状態: '入庫済', 置場番号: 7 })]);
  chk('★桁違いは要確認にする', r.要確認 === 1, txt(r));
  chk('桁数が違うと書く', txt(r).indexOf('桁数が違う') >= 0, txt(r));

  // 当たっている
  r = d([lotRow({ id: 'L4', pre: 'HEP', a: '50000', b: '50100', 本数: 101, 状態: '入庫済', 置場番号: 7 })]);
  chk('重なれば本数と依頼Noを出す', txt(r).indexOf('重なった 101本') >= 0 &&
      txt(r).indexOf('26-1') >= 0, txt(r));

  // 状態が入庫済でなければ、当たらなくて当たり前だと書く
  r = d([lotRow({ id: 'L5', pre: 'HEP', a: '50000', b: '50100', 本数: 101, 状態: '未受検' })]);
  chk('★入庫前は対象外だと書く', txt(r).indexOf('照合の対象は入庫済だけ') >= 0, txt(r));
  chk('入庫前は要確認にしない', r.要確認 === 0, txt(r));

  // 指図書側が空
  r = build([], [loc({})], []).lot_diagnose_([], []);
  chk('★指図書側が空なら要確認', r.要確認 === 1, txt(r));
}

console.log('■ 同じ容器が2枚の指図書に載っていても二重に引かない');
{
  /* ★ 索引は全部の行から範囲を持つようにした（26-60619 は2枚ある）。
       同じ容器が2枚に載っていると、足し合わせる数え方では2回引いてしまう。 */
  const s = build([lotRow({ id: 'L1', a: '1', b: '100', 本数: 100, 状態: '入庫済',
                            置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 100 })], [
      { no: 'A', prefix: 'HEP', a: 1, b: 60, date: '2026-09-14' },
      { no: 'A', prefix: 'HEP', a: 41, b: 80, date: '2026-09-15' },   // 41〜60 が重なる
    ]);
  const r = s.matchProdLotsWithOrders();
  chk('★重なる範囲は1回だけ数える（1〜80 の80本。60+40=100 ではない）',
    r.引いた本数 === 80, r);
  chk('置場からも80本だけ引く', s.__locs[0].a50 === 20, s.__locs[0]);

  // 隣り合う範囲はつながって数える
  const s2 = build([lotRow({ id: 'L2', a: '1', b: '100', 本数: 100, 状態: '入庫済',
                             置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 100 })], [
      { no: 'B', prefix: 'HEP', a: 1, b: 50, date: '2026-09-14' },
      { no: 'B', prefix: 'HEP', a: 51, b: 100, date: '2026-09-15' },
    ]);
  chk('隣り合う2枚は合わせて100本', s2.matchProdLotsWithOrders().引いた本数 === 100);
}

console.log('■ 入込場マップに入ったら、置場から自動で引く（持ち出し）');
{
  const blk = (pos, a, b, size) => ({ size: size || '50k', b: { found: true, kind: 'fill', pos, rangeStart: a, rangeEnd: b } });
  const yardRaw = (list) => { const o = { '50k': [], '20k': [] }; list.forEach((x) => o[x.size].push(x.b)); return o; };
  const setup = (lots, locs, ranges, blocks) => {
    const s = build(lots, locs, ranges);
    s.warm_yardQueries_ = () => ({ '50k': [], '20k': [] });
    s.__blocks = blocks;
    s.getYardMapUpdatesBothWithOrderText = () => JSON.stringify(yardRaw(s.__blocks));
    s.__moves = [];
    s.wstock_logFromLot_ = (kind, lot, from, to, qty, memo, who) => s.__moves.push({ kind, id: lot.ロットID, from: from && from.no, to: to && to.no, qty, memo, who });
    return s;
  };
  // 受検済で置場7に置いたロット（80本）。40本ぶんが50kの区画 <3> に入った
  let s = setup([lotRow({ yard: true, id: 'L1', a: '54401', b: '54480', 本数: 80, 状態: '受検済', 置場番号: 7, 置場名: '大型製缶' })],
    [loc({ a50: 80 })], [], [blk('3', 54401, 54440)]);
  let r = s.matchProdLotsWithOrders();
  chk('★入込場の区画と番号が重なったぶん（40本）を置場から引く', r.引いた本数 === 40 && s.__locs[0].a50 === 40, [r, s.__locs[0].a50]);
  chk('★作業記録に「持ち出し」（自動・置場7 → 50k入込場・区画）', s.__moves.length === 1 && s.__moves[0].kind === '持ち出し' && s.__moves[0].from === 7 && s.__moves[0].to === '50k入込場' && s.__moves[0].qty === 40 && /<3>/.test(s.__moves[0].memo) && /自動/.test(s.__moves[0].who), s.__moves);
  let lot = s.getProdLots('', 0).lots[0];
  chk('ロットに入込場持ち出し本数・置場から引いた本数を覚える', lot.入込場持ち出し本数 === 40 && lot.置場から引いた本数 === 40, lot);
  r = s.matchProdLotsWithOrders();
  chk('★もう一度走らせても二重に引かない', r.引いた本数 === 0 && s.__locs[0].a50 === 40 && s.__moves.length === 1, [r, s.__locs[0].a50]);

  // 入庫を押して、指図書が80本ぶん出た。入込場に入っていた40本は二重に引かない
  s.__rows[0][H.indexOf('状態')] = '入庫済';
  s.shipact_index_ = () => ({ ranges: [{ no: '26-1', prefix: 'HEP', a: 54401, b: 54480, date: '2026-10-28' }] });
  r = s.matchProdLotsWithOrders();
  chk('★指図書で残りの40本だけ引く（入込場ぶんと二重にしない）', r.引いた本数 === 40 && s.__locs[0].a50 === 0, [r, s.__locs[0].a50]);
  lot = s.getProdLots('', 0).lots[0];
  chk('出荷済になる', lot.状態 === '出荷済' && lot.出荷済本数 === 80 && lot.置場から引いた本数 === 80, lot);
  // 出荷で区画が空いても、置場には戻さない
  s.__blocks = [];
  r = s.matchProdLotsWithOrders();
  chk('★区画が空いても置場に戻さない', s.__locs[0].a50 === 0 && r.引いた本数 === 0);

  // 20kの区画は50kgのロットに当てない
  s = setup([lotRow({ yard: true, id: 'L2', a: '54401', b: '54480', 本数: 80, 状態: '入庫済', 置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 80 })], [], [blk('5', 54401, 54480, '20k')]);
  r = s.matchProdLotsWithOrders();
  chk('★サイズが違う区画（20k）には当てない', r.引いた本数 === 0 && s.__locs[0].a50 === 80, r);

  // 空き区画（-99〜0）や幅がありえない範囲は使わない
  s = setup([lotRow({ yard: true, id: 'L3', a: '1', b: '80', 本数: 80, 状態: '入庫済', 置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 80 })], [], [blk('6', -99, 0), blk('7', 1, 5000)]);
  r = s.matchProdLotsWithOrders();
  chk('空き・幅がありえない区画は使わない', r.引いた本数 === 0, r);

  // 古い行（置場から引いた本数が空）：出荷済本数ぶんは引いてあるとみなす
  s = setup([lotRow({ yard: true, id: 'L4', a: '54401', b: '54480', 本数: 80, 状態: '入庫済', 出荷済: 40, 置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 40 })], [{ no: '26-1', prefix: 'HEP', a: 54401, b: 54440, date: '2026-10-01' }], [blk('3', 54401, 54440)]);
  r = s.matchProdLotsWithOrders();
  chk('★古い行：もう引いた40本と同じ容器が入込場にあっても引かない', r.引いた本数 === 0 && s.__locs[0].a50 === 40, [r, s.__locs[0].a50]);

  // 置場の数字が手で減らされていても、あるぶんだけ引いて止まらない
  s = setup([lotRow({ yard: true, id: 'L5', a: '1', b: '80', 本数: 80, 状態: '受検済', 置場番号: 7, 置場名: 'x' })],
    [loc({ a50: 10 })], [], [blk('3', 1, 40)]);
  r = s.matchProdLotsWithOrders();
  chk('置場に10本しかなければ10本だけ引く（エラーで止まらない）', !r.error && r.引いた本数 === 10 && s.__locs[0].a50 === 0, r);

  // 置場に置いていない未受検ロットは見ない
  s = setup([lotRow({ yard: true, id: 'L6', a: '1', b: '80', 本数: 80, 状態: '未受検' })], [loc({ a50: 80 })], [], [blk('3', 1, 40)]);
  r = s.matchProdLotsWithOrders();
  chk('置場に置いていないロットは見ない', r.引いた本数 === 0 && s.__locs[0].a50 === 80, r);

  // ★ 照合を始める前（10/27より前）に生産したロットは当てない（9/17の試しのロットなど）
  s = setup([lotRow({ id: 'L7', 生産日: '2026-09-17', pre: 'HXP', サイズ: '20kg', a: '54401', b: '55000', 本数: 600, 状態: '入庫済', 置場番号: 14, 置場名: '資材倉庫' })],
    [loc({ no: 14, name: '資材倉庫', a20: 600, m20: 0 })], [], [blk('2', 54401, 54500, '20k')]);
  r = s.matchProdLotsWithOrders();
  chk('★始める前に生産したロットは入込場に当てない（試しのロットを引かない）', r.引いた本数 === 0 && s.__locs[0].a20 === 600, r);
}

console.log('■ 出た番号を除いた「残りの番号」（11/2）');
{
  const s0 = build([], [loc({})], []);
  const L = { 容器No開始: '82101', 容器No終了: '82500' };
  chk('★何も出ていなければ空', s0.lot_restText_(L, []) === '');
  chk('★真ん中が出たら前後が残る', s0.lot_restText_(L, [[82231, 82299]]) === '82101-82230,82300-82500');
  chk('★重なった出荷・入込場は1回（同じ容器）', s0.lot_restText_(L, [[82101, 82150], [82140, 82200], [82451, 82600]]) === '82201-82450');
  chk('全部出たら -', s0.lot_restText_(L, [[82001, 82600]]) === '-');
  // 照合で書く
  const s = build([lotRow({ yard: true, id: 'R1', a: '82101', b: '82200', 本数: 100, 状態: '入庫済', 置場番号: 7, 置場名: '大型製缶' })],
    [loc({ a50: 100 })], [{ no: '26-1', prefix: 'HEP', a: 82101, b: 82130, date: '2026-11-03' }]);
  s.matchProdLotsWithOrders();
  const g = s.getProdLots('', 0);
  chk('★照合のあと、ロットに残りの番号が入る', g.lots[0].残りの番号 === '82131-82200', g.lots[0]);
  chk('★置場の中身にも残りの番号を渡す', g.inYard[0].rest === '82131-82200' && g.inYard[0].left === 70, g.inYard[0]);
}

console.log('■ 20kg のバラをまとめて置く（11/3）');
{
  const B = (id, a, b, n) => { const r = lotRow({ id, サイズ: '20kg', pre: 'HXR', a, b, 本数: n, 状態: '未受検' }); r[H.indexOf('備考')] = '重量転記アプリで量った容器から自動・バラ（11・19・18のどれかに置く）'; return r; };
  const s = build([B('B1', '4473', '4500', 28), B('B2', '4573', '4600', 27), lotRow({ id: 'F1', サイズ: '20kg', pre: 'HXR', a: '4401', b: '4472', 本数: 72, 状態: '未受検' })],
    [loc({ no: 11, name: 'コンテナ', a20: 0, m20: 1988, m50: 0 })], []);
  const bw = s.getProdLots('', 0).baraWaiting;
  chk('★まだ置いていないバラだけ（満タンや印の無いロットは入れない）', bw.length === 2 && bw[0].id === 'B1', bw);
  const r = s.placeBaraLots([], 11);
  chk('★1回でまとめて置く（2件・55本）', r.ok && r.置いた === 2 && r.本数 === 55 && s.__locs[0].a20 === 55, [r, s.__locs[0].a20]);
  chk('置いたあとはもう出ない', s.getProdLots('', 0).baraWaiting.length === 0);
}
{
  const r0 = lotRow({ id: 'B9', サイズ: '20kg', pre: 'HXR', a: '6073', b: '6100', 本数: 28, 状態: '受検済' }); r0[H.indexOf('備考')] = '自動・バラ';
  const s = build([r0], [loc({ no: 19, name: '臨時', a20: 0, m20: 0, m50: 1200 })], []);
  const r = s.placeBaraLots([], 19);
  const l = s.getProdLots('', 0).lots[0];
  // ★ 11/14〜 置くだけ。受検済のまま（入庫済は「◯◯ に入庫」で）
  chk('★受検済のバラも、まとめて置くと置場に入るだけで受検済のまま', r.ok && l.状態 === '受検済' && l.置場番号 === '19' && s.__locs[0].a20 === 28, [r, l.状態, s.__locs[0].a20]);
}

console.log('■ 置場の中身（置場に残っているロット）');
{
  const withOut = (r, n) => { r[H.indexOf('置場から引いた本数')] = n; return r; };
  const s = build([
    lotRow({ id: 'L2', 生産日: '2026-10-29', a: '201', b: '300', 本数: 100, 状態: '入庫済', 置場番号: 7, 置場名: '大型製缶' }),
    lotRow({ id: 'L1', 生産日: '2026-10-28', a: '1', b: '200', 本数: 200, 状態: '受検済', 置場番号: 7, 置場名: '大型製缶' }),
    withOut(lotRow({ id: 'L3', 生産日: '2026-10-28', a: '301', b: '400', 本数: 100, 状態: '入庫済', 置場番号: 7, 置場名: '大型製缶' }), 40),
    lotRow({ id: 'L4', a: '401', b: '500', 本数: 100, 状態: '出荷済', 出荷済: 100, 置場番号: 7, 置場名: '大型製缶' }),
    lotRow({ id: 'L5', a: '501', b: '600', 本数: 100, 状態: '取消', 置場番号: 7, 置場名: '大型製缶' }),
    lotRow({ id: 'L6', a: '601', b: '700', 本数: 100, 状態: '受検済' }),
    lotRow({ id: 'L7', サイズ: '', a: '701', b: '710', 本数: 10, 状態: '受検済', 置場番号: 12, 置場名: '事務所' }),
  ], [loc({})], []);
  const g = s.getProdLots('', 1);
  const iy = g.inYard || [];
  const ids = iy.map((x) => x.id);
  chk('★件数で切らない（一覧は1件でも、置場の中身は全部）', g.lots.length === 1 && iy.length === 4, ids);
  chk('★古い順（生産日→ロットID）', JSON.stringify(ids) === JSON.stringify(['L7', 'L1', 'L3', 'L2']), ids);
  chk('★残り＝本数−置場から引いた本数（L3は100−40＝60）', iy.find((x) => x.id === 'L3').left === 60);
  chk('★出し切った・取消・置場なしは出さない', ids.indexOf('L4') < 0 && ids.indexOf('L5') < 0 && ids.indexOf('L6') < 0);
  const l1 = iy.find((x) => x.id === 'L1');
  chk('容器番号・置場番号・状態を持つ', l1.pre === 'HEP' && l1.from === '1' && l1.to === '200' && l1.no === '7' && l1.state === '受検済' && l1.counted === true, l1);
  chk('★置場の本数に入らないサイズは counted:false', iy.find((x) => x.id === 'L7').counted === false);
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
