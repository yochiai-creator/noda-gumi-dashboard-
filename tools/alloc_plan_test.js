// 引当の案（若い番号から・書かない）（12/13 配車・引当アプリ設計書の1番目）のテスト
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 500) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
['noda_hold.js', 'noda_ship_ready.js', 'noda_stock_recon.js', 'noda_ship_done.js', 'noda_alloc_plan.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 機種');
chk('★注文の品名 → 機種（168・123・165・166）', sb.alp_orderType_('新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器') === '168' && sb.alp_orderType_('新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器') === '123'
  && sb.alp_orderType_('新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器') === '165' && sb.alp_orderType_('４７Ｌ（２０ｋｇ）ＬＰガス容器（三部製・新プロテクター）') === '166' && sb.alp_orderType_('１９Ｌ （８ｋｇ） ＬＰガス容器') === '');
chk('★ロット：機種コードがあればそれ、無ければ HEP84701 から後を 168', sb.alp_lotType_({ 機種コード: '123', サイズ: '50kg', 容器接頭辞: 'HEP', 容器No開始: '90001' }) === '123'
  && sb.alp_lotType_({ 機種コード: '', サイズ: '50kg', 容器接頭辞: 'HEP', 容器No開始: '84701' }) === '168' && sb.alp_lotType_({ 機種コード: '', サイズ: '50kg', 容器接頭辞: 'HEP', 容器No開始: '84601' }) === '123'
  && sb.alp_lotType_({ 機種名: '20kg三部制', サイズ: '20kg' }) === '166' && sb.alp_lotType_({ 機種名: '20kg', サイズ: '20kg' }) === '165');

console.log('■ 出せる在庫');
const L = (id, code, pre, a, b, st, extra) => Object.assign({ ロットID: id, 機種コード: code, サイズ: code === '165' ? '20kg' : '50kg', 容器接頭辞: pre, 容器No開始: a, 容器No終了: b, 状態: st, 置場名: '大型製缶' }, extra || {});
const lots = [L('L3', '168', 'HEP', '90101', '90200', '受検済'),
  L('L1', '168', 'HEP', '89901', '90000', '入庫済', { 残りの番号: '89951-90000' }),          // 半分は出た
  L('L2', '168', 'HEP', '90001', '90100', '入庫済', { 引当の番号: '90001-90040' }),          // 40本は指図書で引当済
  L('L4', '168', 'HEP', '90201', '90300', '未受検'), L('L5', '168', 'HEP', '90301', '90400', '入庫済', { 保留: '品質' }),
  L('L6', '123', 'HEP', '82001', '82100', '入庫済'), L('L7', '165', 'HXR', '06001', '06100', '受検済', { 残りの番号: '-' })];
const pool = sb.alp_pool_(lots);
chk('★残りの番号から引当の番号を除く・受検済と入庫済だけ・保留は出さない・若い順', pool.map((p) => p.type + ':' + p.a + '-' + p.b).join() === '123:82001-82100,168:89951-90000,168:90041-90100,168:90101-90200', pool);
chk('範囲を除く', JSON.stringify(sb.alp_minus_([[1, 100]], [[10, 20], [50, 50]])) === JSON.stringify([[1, 9], [21, 49], [51, 100]]));

console.log('■ 案');
const plan = sb.alp_plan_([{ key: 'a', type: '168', size: '50kg', qty: 80 }, { key: 'b', type: '168', size: '50kg', qty: 200 }, { key: 'c', type: '123', size: '50kg', qty: 30 }], pool);
chk('★若い番号から順に、範囲をつないで取る', JSON.stringify(plan.a.番号) === JSON.stringify(['HEP89951〜90000', 'HEP90041〜90070']) && plan.a.本数 === 80 && plan.a.不足 === 0, plan.a);
chk('★次の注文は残りから。足りない分は不足', JSON.stringify(plan.b.番号) === JSON.stringify(['HEP90071〜90100', 'HEP90101〜90200']) && plan.b.本数 === 130 && plan.b.不足 === 70, plan.b);
chk('★機種がちがうロットからは取らない（123 は 123 から）', JSON.stringify(plan.c.番号) === JSON.stringify(['HEP82001〜82030']), plan.c);
chk('頭の0を残す（HXR06001）', sb.alp_plan_([{ key: 'z', type: '165', size: '20kg', qty: 2 }], sb.alp_pool_([L('L8', '165', 'HXR', '06001', '06100', '受検済')])).z.番号[0] === 'HXR06001〜06002');

console.log('■ 全部の注文に付ける');
const all = [{ 依頼No: '26-2', 本数: 100, サイズ: '50kg', 機種: '168', 希望日: '2026-12-18', 配車: [{ 日: '2026-12-16', 車: 'A' }] },
  { 依頼No: '26-1', 本数: 60, サイズ: '50kg', 機種: '168', 希望日: '2026-12-20', 配車: [{ 日: '2026-12-15', 車: 'B' }] },
  { 依頼No: '26-3', 本数: 10, サイズ: '50kg', 機種: '168', 希望日: '2026-12-15' },                                         // 未配車 → 案なし
  { 依頼No: '26-4', 本数: 10, サイズ: '50kg', 機種: '168', 希望日: '2026-12-10', 指図書: true, 配車: [{ 日: '2026-12-09', 車: 'C' }] },   // 指図書あり → 案なし
  { 依頼No: '26-5', 本数: 10, サイズ: '8kg', 機種: '', 希望日: '2026-12-15', 配車: [{ 日: '2026-12-15', 車: 'D' }] }];  // 機種不明 → 案なし
const sum = sb.alp_attach_(all, lots);
chk('★配車の早い順に取る（26-1 が先）・未配車・指図書あり・機種不明には付けない', all[1].引当案.番号[0] === 'HEP89951〜90000' && all[0].引当案.番号[0] === 'HEP90051〜90100' && !all[2].引当案 && !all[3].引当案 && !all[4].引当案, all.map((o) => o.引当案));
chk('まとめ（件数・本数・不足）', sum.注文 === 2 && sum.本数 === 160 && sum.不足 === 0, sum);
const part = [{ 依頼No: '26-9', 本数: 100, サイズ: '50kg', 機種: '168', 希望日: '2026-12-18', 配車: [{ 日: '2026-12-16', 車: 'A' }], 出荷: { 済: false, 本数: 70 } }];
sb.alp_attach_(part, lots);
chk('★一部出荷の注文は残りの本数だけ', part[0].引当案.本数 === 30, part[0].引当案);

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
