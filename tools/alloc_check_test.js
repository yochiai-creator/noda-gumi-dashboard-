// 引当の案の当たり具合（案と、あとで出た指図書の容器番号を比べる）（12/14 設計書 作る順番1の残り）のテスト
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 600) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
['noda_hold.js', 'noda_ship_ready.js', 'noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_ship_done.js', 'noda_alloc_check.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 範囲を読む・重なり');
chk('★「HEP87401〜87432」「HXR06001」を読む', JSON.stringify(sb.alc_parseSpan_('HEP87401〜87432')) === '{"p":"HEP","a":87401,"b":87432}' && JSON.stringify(sb.alc_parseSpan_('HXR06001')) === '{"p":"HXR","a":6001,"b":6001}' && sb.alc_parseSpan_('ほか') === null);
const S = (p, a, b) => ({ p, a, b });
chk('★重なる本数（接頭辞がちがえば数えない）', sb.alc_overlap_([S('HEP', 100, 199), S('HEP', 300, 309)], [S('HEP', 150, 249), S('HEP', 305, 305), S('HXR', 100, 199)]) === 51);

console.log('■ 記録');
const O = (no, size, plan, extra) => Object.assign({ 依頼No: no, 枝番: '0', サイズ: size, 機種: '168', 配車: [{ 日: '2026-12-16', 車: '金田' }], 引当案: plan }, extra || {});
const P = (nums, n, short) => ({ 番号: nums, 本数: n, 不足: short || 0, 置場: [] });
const all = [O('26-1', '50kg', P(['HEP90001〜90100'], 100)), O('26-2', '50kg', P(['HEP90101〜90130'], 30, 20)),
  O('26-3', '20kg', P([], 0, 50)), O('26-4', '50kg', null)];
let rows = sb.alc_update_([], all, {}, '2026-12-14');
const H = sb.ALC_CONFIG.HEADERS;
const obj = (v) => { const r = {}; H.forEach((h, i) => { r[h] = v[i]; }); return r; };
chk('★案がある注文だけ1行ずつ（案の無い・本数0の注文は記録しない）', rows.length === 2 && rows.map((v) => obj(v).依頼No).join() === '26-1,26-2', rows);
chk('★本数は案＋不足・案は範囲をつないだ文字・記録日', obj(rows[1]).本数 === '50' && obj(rows[1]).不足 === '20' && obj(rows[1]).案 === 'HEP90101〜90130' && obj(rows[0]).最初の記録日 === '2026-12-14' && obj(rows[0]).配車日 === '2026-12-16');
// 翌日：案が変わった・指図書が出た
const acts = sb.alc_acts_([{ no: '26-2', eda: 0, size: '50kg', date: '2026-12-16', 範囲: S('HEP', 90101, 90150) },
  { no: '26-1', eda: 0, size: '50kg', date: '2026-12-01', 範囲: S('HEP', 80001, 80010) }]);   // 26-1 の前の分納（記録より前）
const all2 = [O('26-1', '50kg', P(['HEP90011〜90110'], 100)), O('26-2', '50kg', P(['HEP90111〜90160'], 50))];
rows = sb.alc_update_(rows.map(obj), all2, acts, '2026-12-15').map(obj);
chk('★指図書が出るまでは毎回上書き（最初の記録日は残す）・前の分納の指図書では止めない', rows[0].案 === 'HEP90011〜90110' && rows[0].最初の記録日 === '2026-12-14' && rows[0].最後の記録日 === '2026-12-15', rows[0]);
chk('★指図書が出たら案を止める（その前の案で比べる）', rows[1].案 === 'HEP90101〜90130' && rows[1].最後の記録日 === '2026-12-14', rows[1]);
const old = sb.alc_update_([{ 依頼No: '26-9', 枝番: '0', サイズ: '50kg', 案: 'HEP1', 最初の記録日: '2026-09-01', 最後の記録日: '2026-10-01' }], [], {}, '2026-12-15');
chk('60日より古い行は捨てる', old.length === 0);

console.log('■ 比べる');
const cmp = sb.alc_compare_(rows, acts);
chk('★指図書が出た注文だけ比べる（記録より前の分納は外す・まだのものは待ち）', cmp.件数 === 1 && cmp.待ち === 1 && cmp.list[0].依頼No === '26-2', cmp);
chk('★案 HEP90101〜90130（30本＋不足20）と指図書 HEP90101〜90150（50本）→ 30/50本・一部', cmp.list[0].一致 === 30 && cmp.list[0].本数 === 50 && cmp.一部 === 1 && cmp.一致本数 === 30 && cmp.本数 === 50
  && cmp.list[0].案.join() === 'HEP90101〜90130' && cmp.list[0].指図書.join() === 'HEP90101〜90150' && cmp.list[0].出荷日 === '2026-12-16', cmp.list[0]);
const acts3 = sb.alc_acts_([{ no: '26-1', eda: 0, size: '50kg', date: '2026-12-17', 範囲: S('HEP', 90011, 90110) },
  { no: '26-2', eda: 0, size: '50kg', date: '2026-12-16', 範囲: S('HEP', 95001, 95050) }, { no: '26-2', eda: 0, size: '50kg', date: '2026-12-16', 範囲: null }]);
const c3 = sb.alc_compare_(rows, acts3);
chk('★全部同じ・違う を数える（範囲の読めない指図書は使わない）・出荷日の新しい順', c3.全部 === 1 && c3.外れ === 1 && c3.list.map((r) => r.依頼No).join() === '26-1,26-2' && c3.一致本数 === 100 && c3.本数 === 150, c3);

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
