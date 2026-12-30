// 「処理時間」タブの重ね方のテスト（12/22）
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + ' -> ' + JSON.stringify(e)); } };
const s = {}; vm.createContext(s);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_cache_warm.js', 'utf8'), s);
const a = s.warm_mergeTiming_([], [{ name: '在庫', ms: 2340, size: 12000 }, { name: '配車表', ms: 5000, size: 90000 }], 8000, 'T1');
chk('1行＝1つの処理・最後に合計', a.length === 3 && a[0].slice(0, 5).join() === '在庫,2.3,12,T1,' && a[2][0] === '1回の合計' && a[2][1] === 8, a);
const b = s.warm_mergeTiming_(a, [{ name: '在庫', skipped: 'まだ新しい' }, { name: '配車表', ms: 3000, size: 90000, error: 'x' }], 3100, 'T2');
chk('飛ばした処理は前の回の秒数を残す・行は増えない', b.length === 3 && b[0][3] === 'T1' && b[1].slice(0, 5).join() === '配車表,3,90,T2,x' && b[2][2] === 1, b);
const D1 = '2026-12-30 11:00:00', D2 = '2026-12-30 12:00:00', D3 = '2026-12-31 06:00:00';
const j = (ms, parts) => [{ name: '配車表', ms, size: 0, parts }];
const c1 = s.warm_mergeTiming_([['配車表', 25, 1, D1, '']], j(355000, '指図書を探す 300秒'), 1, D1), c2 = s.warm_mergeTiming_(c1, j(20000, ''), 1, D2), c3 = s.warm_mergeTiming_(c2, j(30000, 'x'), 1, D3);
chk('★その日いちばん遅かった回を、内訳ごと残す', c2[0].join() === ['配車表', 20, 0, D2, '', 355, D1, '指図書を探す 300秒'].join(), c2[0]);
chk('日が変わったら数え直す', c3[0].slice(5).join() === [30, D3, 'x'].join(), c3[0]);
chk('合計はいつもいちばん下に1行', s.warm_mergeTiming_(c3, [{ name: '新', ms: 1 }], 1, D3).map((r) => r[0]).join() === '配車表,新,1回の合計');
chk('内訳は1秒以上・長い順に4つ', s.warm_parts_({ a: 900, b: 1000, c: 8240, d: 2000, e: 3000, f: 4000 }) === 'c 8.2秒・f 4秒・e 3秒・d 2秒');
console.log('===== ' + pass + ' PASS / ' + fail + ' FAIL ====='); process.exit(fail ? 1 : 0);
