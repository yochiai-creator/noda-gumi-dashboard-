// 指図書の数量・容器番号を、紙面の3か所で照らし合わせる処理のテスト（12/22 落合さん「精度あげて」）。
// 文は12月に「不一致」だった実物の指図書の読み取り結果から（名前は省き、効くところの並びはそのまま）。
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e) : '')); } };
const s = { Logger: { log() {} }, console };
vm.createContext(s);
['noda_common_cache.js', 'noda_ship_actuals_engine.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), s));
const list = (p, a, b, o) => { const r = []; for (let n = a; n <= b; n++) r.push((o || ((x) => '|' + p + x + '|'))(String(n).padStart(5, '0')) + '\n\n容器番号参考'); return r.join('\n\n'); };
const P = (t) => { const o = s.shipact_parseText_(t); return [o.qty, o.cnoStart, o.cnoEnd, o.rangeQty].join(','); };

console.log('■ 実物（12月の不一致）');
chk('★26-11108：「ゴムリング1本用」は数量ではない → 80本',
  P('数量:\n\n80\n\nトラック\n\nマーク板保有枚数: 2\n\n(ゴムリング1本用)\n\n容器No:\n\nHER10201\n\n\\~\n\nHER10280\n\n図\n\n数量\n\n80\\*\n\n容器o\n\nHER10201 \\~ HER10280\n\n' + list('HER', 10201, 10280)) === '80,10201,10280,80');
const beshi = '\n\n出荷依頼書 別纸\n\n数量\n\n13\n\n内容\n\n容器番号:HXP83821, 83822,83823 83825 83853.83856 (13本)';
chk('★26-50648(8)：別紙の備考の番号（ほかの版の分）は見ない → 83856 の1本',
  P('数量:\n\n1\n\n品名:\n\n容器No:\n\nHXP83856\n\n\\~ HXP83856\n\n整理No:\n\nF20036\n\n' + 'マーク'.repeat(20) + '\n\n容器No\n\nHXP83856\n\nM\n\nHXP83856\n\n容器No 整理o\n\nTHXP83856|' + beshi) === '1,83856,83856,1');
chk('★26-50648(7)：版ごとに1本。「~」の前に整理Noが挟まっても読む',
  P('数量:\n\n(Tel. 017-739-9431 )\n\n1\n\n品名:\n\n容器No:\n\nHXP83853 整理No: F20033\n\n\\~\n\nHXP83853\n\n' + 'マーク'.repeat(20) + '\n\n容器No\n\nHXP83853\n\nHXP83853\n\n出荷希望日' + beshi.replace('依頼書', '依賴盡')) === '1,83853,83853,1');
chk('★26-11134(2)：数量「1 1」は 11本',
  P('数量:\n\n(Tel. 076-467-2200 )\n\n1 1\n\n品名:\n\n容器No:\n\nHEP94590\n\n整理No:\n\n\\~ HEP94600\n\n数量\n\n11 \\*\n\n容器No\n\nHEP94590 \\~ HEP94600\n\n' + list('HEP', 94590, 94600)) === '11,94590,94600,11');
chk('★26-11134(1)：1つだけ化けた番号 94689 があっても 94501〜94589',
  P('数量:\n\n89\n\n容器No\n\nHEP94501 \\~ HEP94589\n\n数量\n\n89本\n\n' + list('HEP', 94501, 94589) + '\n\nHEP94689') === '89,94501,94589,89');
chk('★26-20508：HER09268 の 0 が O と読まれても 20本',
  P('数量:\n\n20\n\n容器No:\n\nHER09268\n\n\\~ HER09287\n\n数量\n\n20本\n\nHERO9268 \\~ HER09287\n\n' + list('HER', 9268, 9287, (x) => 'HERO' + x.slice(1))) === '20,9268,9287,20');
chk('★26-11269：10001 と読まれた番号があっても 10601〜10650',
  P('数量:\n\n(Tel. 0848-44-0011 )\n\n50\n\n容器No:\n\n(名称)\n\nHER10601\n\nHER10650\n\n50 本\n\n容器o\n\nHER10650\n\nHER10601\n\nHER10001\n\n' + list('HER', 10601, 10650)) === '50,10601,10650,50');
chk('26-30818(16)：数量 7',
  P('8:00\n\n1本用\n\n數量:\n\n(Tel. 0246-23-2705 )\n\n7\n\n\\~\n\nHEP85591\n\n容器No:\n\nHEP85585\n\n本\n\n容器No\n\nHEP85585 \\~ HEP85591\n\n' + list('HEP', 85585, 85591)) === '7,85585,85591,7');

console.log('■ 決め手が足りなければ直さない');
chk('範囲も一覧も無い（番号1つ）なら null', s.shipact_reconcile_('数量:\n\n5\n\nHEP90001') === null);
chk('数量と幅が合わず、一覧も歯抜けなら null', s.shipact_reconcile_('数量:\n\n5\n\n容器No: HEP90001 ~ HEP90020') === null);
chk('1本は、範囲が1か所だけでは決めない', s.shipact_reconcile_('数量:\n\n1\n\n容器No: HEP90001 ~ HEP90001') === null);
chk('化けた端（65980）の範囲は、数量とも一覧とも合わないので採らない', (() => { const r = s.shipact_reconcile_('数量:\n\n80\n\nHEP55901 ~ HEP65980\n\nHEP55901 ~ HEP55980\n\n' + list('HEP', 55901, 55980)); return r && r.end === 55980; })());
chk('数量と範囲が合っている指図書には手を出さない', s.shipact_parseText_('数量 3 本\nHEP90001\nHEP90003').照合 === undefined);

console.log('■ 出荷希望日（12/23 金田「指図書の出荷日は 12/22」）');
const D = (t, p) => s.shipact_shipDateOf_(t, p);
chk('見出しのすぐ後ろ', D('出荷希望日: 2026/12/25', '2026-12-22') === '2026-12-25');
chk('★26-11232：表紙の並びが崩れても対比表・別紙から読む', D('処理日 26/12/22 14:38\n刻印月\n2026/12\n伊-ZNO: 393 出荷希望日: 冖一夕板:19766\n2026/12/25\n出荷希望日\n\n2026/12/25\n自社製', '2026-12-22') === '2026-12-25');
chk('別紙の年2桁も読む', D('出荷希望日 26/12/25\n作成日 2018/09/14', '2026-12-22') === '2026-12-25');
chk('★年の読み違い（2016）は、ほかの場所の日を採る', D('出荷希望日: 2016/12/18\n出荷希望日\n2026/12/18', '2026-12-14') === '2026-12-18');
chk('ほかに無ければ今までどおり', D('出荷希望日: 2016/12/18', '2026-12-14') === '2016-12-18');
chk('処理日だけ・マークの作成日だけなら読めない', D('処理日 26/12/22 14:38 作成日 2018/09/14', '2026-12-22') === null);
chk('違う日が同じ数なら決めない', D('2026/12/25 と 2026/12/28', '2026-12-22') === null);

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
