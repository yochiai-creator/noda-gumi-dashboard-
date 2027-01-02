// 保留を番号ごとに見る（1/2 落合さん「品質不良の保留は、基幹に合わせる」→「1」）のテスト
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };
const sb = { Logger: { log() {} }, console }; vm.createContext(sb);
['noda_hold.js', 'noda_ship_ready.js', 'noda_stock_recon.js', 'noda_home.js', 'noda_trace.js', 'noda_ship_done.js', 'noda_alloc_plan.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));
const lot = (o) => Object.assign({ ロットID: 'L1', サイズ: '50kg', 容器接頭辞: 'HEP', 容器No開始: '85601', 容器No終了: '85700', 本数: 100, 状態: '受検済', 保留: '品質不良', 保留日: '2026-12-04', 残りの番号: '-', 引当の番号: '', 置場番号: '', 置場名: '', 生産日: '2026-11-19' }, o);
const K = [{ size: '50kg', pre: 'HEP', a: 85641, b: 85650, 仕様: '' }, { size: '50kg', pre: 'HEP', a: 85651, b: 85652, 仕様: '修正待ち' }];
const R = [{ no: '26-61230', eda: '0', prefix: 'HEP', a: 85601, b: 85620, date: '2026-12-28', proc: '2026-12-22', at: '2026-12-22 15:52' },   // 保留のあと → 解けた
  { no: '26-61255', eda: '0', prefix: 'HEP', a: 85621, b: 85630, date: '2027-01-05', proc: '2025-12-24', at: '2026-12-24 21:00' },             // 処理日の年を読み違い → 取込日で見る
  { no: '26-50000', eda: '0', prefix: 'HEP', a: 85691, b: 85695, date: '2027-01-05', proc: '2026-12-01', at: '2026-12-01 10:00' }];            // 保留の前に出ていた → 保留のまま
const J = (x) => JSON.stringify(x);
console.log('■ 解けた番号');
const L = sb.hold_attach_([lot()], K, '2026-12-28', R)[0];
chk('★後の指図書とCSVの番号は解けた・修正待ちと前からの指図書は保留のまま', J(L.保留の番号) === '[[85631,85640],[85651,85700]]' && J(L.解けた番号) === '[[85641,85650]]', [L.保留の番号, L.解けた番号]);
chk('★保留にした日より前のCSV・指図書では解けない（新しく保留にしたとき）', J(sb.hold_attach_([lot({ 保留日: '2026-12-28' })], K, '2026-12-28', R)[0].保留の番号) === '[[85601,85700]]');
chk('CSVのあとに指図書が出た番号は在庫に数えない', J(sb.hold_attach_([lot()], K, '2026-12-28', [{ prefix: 'HEP', a: 85641, b: 85645, proc: '2026-12-29', at: '2026-12-29 1:00' }])[0].解けた番号) === '[[85646,85650]]');
chk('取り消してCSVに戻った番号は在庫', J(sb.hold_attach_([lot()], K, '2026-12-28', [{ prefix: 'HEP', a: 85641, b: 85645, proc: '2026-12-22', at: '2026-12-22 1:00' }])[0].解けた番号) === '[[85641,85650]]');
chk('保留でないロットには何も付けない・計算できなければロット全部', !('保留の番号' in sb.hold_attach_([lot({ 保留: '' })], K, '2026-12-28', R)[0]) && sb.hold_in_(lot(), 85601, 85610) === 10 && sb.hold_in_(lot({ 保留: '' }), 1, 9) === 0);
console.log('■ 使う所');
let o = sb.srdy_orderCheck_(R, [L], '2026-12-31', '2027-01-31');
chk('★解けた番号の指図書は「差し替え」に出さない・前から出ていた分は出す', o.find((x) => x.依頼No === '26-61255').保留 === 0 && o.find((x) => x.依頼No === '26-61255').出せる === 10 && o.find((x) => x.依頼No === '26-50000').保留 === 5, o);
chk('「今日」の保留の本数は、まだ保留の番号だけ', J(sb.home_lots_([L])) === J({ 保留件数: 1, 保留本数: 60, 未受検本数: 0, 受検済本数: 10 }), sb.home_lots_([L]));
const t = (n) => sb.trace_find_({ pre: 'HEP', n, text: 'HEP' + n }, [L], [], null, '2026-12-31');
chk('番号で調べる：解けた番号は保留と出さない', t(85645).状態 !== '保留' && t(85660).状態 === '保留', [t(85645).状態, t(85660).状態]);
chk('引当の案：解けて在庫にある番号だけ', J(sb.alp_pool_([L]).map((p) => [p.a, p.b])) === '[[85641,85650]]' && sb.alp_pool_([lot()]).length === 0);
const z = sb.recon_compare_(K, [L], { shipped: [R[0]], issued: R, csvDay: '2026-12-28' }).find((x) => x.size === '50kg');
chk('★突き合わせ：解けた番号は一致・「保留が解けた？」は無くなる・残りだけ保留', z.一致 === 10 && z.保留解除 === 2 && z.保留 === 58 && z.引当 === 10, z);
console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL ====='); process.exit(fail ? 1 : 0);
