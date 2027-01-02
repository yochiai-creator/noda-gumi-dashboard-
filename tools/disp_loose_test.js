// 配車表：トラックに載っていない指図書（コンテナ・小口の中身）（12/14 落合さん「コンテナ構成がわからない」）のテスト
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 600) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
['noda_hold.js', 'noda_ship_ready.js', 'noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_ship_done.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

const days = [{ col: 2, date: '2026-12-14' }, { col: 3, date: '2026-12-15' }];
const trucks = [
  { cells: { 2: { text: '↑11224' }, 3: { text: '←61028,\n 61093' } } },                                  // 依頼Noのマス（矢印つきも）
  { cells: { 2: { text: '熊本市中央区萩原町', orders: [{ no: '61092', guess: true }] } } },             // 住所から拾った
  { cells: { 3: { text: '70472→' } } },
];
const O = (no, eda, date, size, qty, dest, extra) => Object.assign({ no, eda, ver: 1, date, size, qty, dest, addr: '', url: 'https://drive/' + no }, extra || {});
const sz = [
  O('26-11224', 0, '2026-12-14', '50kg', 97, 'A'), O('26-61092', 0, '2026-12-14', '50kg', 200, 'B'),
  O('26-40488', 0, '2026-12-14', '50kg', 80, 'ひかり工機株式会社', { ver: 1 }), O('26-40488', 0, '2026-12-14', '50kg', 75, 'ひかり工機株式会社', { ver: 2 }), O('26-40488', 0, '2026-12-14', '50kg', 4, 'ひかり工機株式会社', { ver: 3 }),
  O('26-61150', 0, '2026-12-14', '20kg', 5, '小口の店'), O('26-61054', 0, '2026-12-14', '20kg', 0, '本数0'),
  O('26-61028', 0, '2026-12-14', '50kg', 100, 'C'), O('26-61093', 0, '2026-12-14', '50kg', 100, 'D'),
  O('26-70472', 0, '2026-12-15', '50kg', 100, 'E'), O('26-50632', 0, '2026-12-15', '50kg', 80, 'F'),
  O('26-99999', 0, '2026-12-20', '50kg', 10, '週の外'),
];
const L = sb.dgrid_loose_(trucks, days, sz);
chk('★トラックのマスの依頼No（↑・←・→つき）と住所から拾った指図書は出さない', !JSON.stringify(L).match(/26-(11224|61092|61028|61093|70472)/), L);
chk('★12/14：載っていないのは 26-40488（版を足して159本）と 小口の5本（本数の多い順）', L['2026-12-14'].items.map((o) => o.no + ':' + o.qty).join() === '26-40488:159,26-61150:5' && L['2026-12-14'].n === 2, L['2026-12-14']);
chk('★サイズ別の本数（20k・50k）', L['2026-12-14'].q50 === 159 && L['2026-12-14'].q20 === 5);
chk('12/15 は 26-50632 だけ・週の外の日は出さない・本数0は出さない', L['2026-12-15'].items.map((o) => o.no).join() === '26-50632' && !L['2026-12-20'] && !/本数0/.test(JSON.stringify(L)));
chk('名前・PDFのURLも持つ', L['2026-12-14'].items[0].dest === 'ひかり工機株式会社' && /drive/.test(L['2026-12-14'].items[0].url));
chk('指図書が読めなければ何も出さない', JSON.stringify(sb.dgrid_loose_(trucks, days, null)) === '{}');

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
