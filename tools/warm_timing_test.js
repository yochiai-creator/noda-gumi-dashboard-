// 「処理時間」タブの重ね方のテスト（12/22）
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + ' -> ' + JSON.stringify(e)); } };
const s = {}; vm.createContext(s);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_cache_warm.js', 'utf8'), s);
const a = s.warm_mergeTiming_([], [{ name: '在庫', ms: 2340, size: 12000 }, { name: '配車表', ms: 5000, size: 90000 }], 8000, 'T1');
chk('1行＝1つの処理・最後に合計', a.length === 3 && a[0].join() === '在庫,2.3,12,T1,' && a[2][0] === '1回の合計' && a[2][1] === 8, a);
const b = s.warm_mergeTiming_(a, [{ name: '在庫', skipped: 'まだ新しい' }, { name: '配車表', ms: 3000, size: 90000, error: 'x' }], 3100, 'T2');
chk('飛ばした処理は前の回の秒数を残す・行は増えない', b.length === 3 && b[0][3] === 'T1' && b[1].join() === '配車表,3,90,T2,x' && b[2][2] === 1, b);
console.log('===== ' + pass + ' PASS / ' + fail + ' FAIL ====='); process.exit(fail ? 1 : 0);
