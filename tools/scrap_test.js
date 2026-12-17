// 廃却・欠番（本社の書類）を月ごとに数えるテスト（12/17 落合さん「50キロ2型廃却数」→「1」）。
// 書類の中身は Drive「永久欠番・廃却」の実物（2026/7/27・10/14 の 50k）。
const fs = require('fs'), vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 500) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, Infinity };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_scrap.js', 'utf8'), sb);

const OCT = '塗装後外観検査不合格による欠番 50k容器 2026/10/14 容器課 吉田 1 HEP 67565 上周溶接ハズレ 2 HEP 67839 上周溶接ハズレ 3 HEP 68120 上周溶接ハズレ 36 HEP 69793 転倒による凹み 37 HEP 69909 上周溶接ハズレ';
const JUL = '50kg容器 焼鈍炉容器詰まりに伴う廃却容器(7/24発生) 2026/7/27 容器課 吉田\n\n1 HEP 45556 欠番 2 HEP 45560 欠番 3 HEP 45561 欠番';

console.log('■ ファイル名');
chk('★「261014_50k 塗装後外観検査不合格による欠番.pdf」→ 10/14・50kg・欠番', JSON.stringify(sb.scrap_fileMeta_('261014_50k 塗装後外観検査不合格による欠番.pdf')) === '{"date":"2026-10-14","size":"50kg","kind":"欠番"}');
chk('「260901_20k焼鈍炉失火に伴う廃却.pdf」→ 20kg・廃却', JSON.stringify(sb.scrap_fileMeta_('260901_20k焼鈍炉失火に伴う廃却.pdf')) === '{"date":"2026-09-01","size":"20kg","kind":"廃却"}');
chk('日の無い名前は読まない', sb.scrap_fileMeta_('メモ.pdf') === null);

console.log('■ 中身');
const o = sb.scrap_parseText_(OCT);
chk('★容器番号を1本ずつ（「1 HEP 67565 上周溶接ハズレ」）', o.length === 5 && o[0].p === 'HEP' && o[0].n === 67565 && o[4].n === 69909, o);
chk('年月日・番号の「No」は拾わない', sb.scrap_parseText_(JUL).length === 3);
chk('同じ番号は1本', sb.scrap_parseText_('1 HEP 100 2 HEP 100 3 HEP 101').length === 2);
chk('全角も読む', sb.scrap_parseText_('１ ＨＥＰ ４５５５６').length === 1);

console.log('■ 50kg の型（近くの番号の指図書の品名）');
const R = [{ prefix: 'HEP', a: 45501, b: 45600, item: '新軽量118L (50kg) LPガス容器' }, { prefix: 'HEP', a: 67501, b: 67600, item: '新軽量118L(50kg)LP力容器' },
  { prefix: 'HEP', a: 87401, b: 87432, item: '新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器' }, { prefix: 'HER', a: 9101, b: 9253, item: '新軽量2型 118L(50kg)' }];
chk('★HEP45556 は1型', sb.scrap_type_('HEP', 45556, R) === '1型');
chk('★HEP87450 は2型（近くの 87401〜87432 が新軽量２型）', sb.scrap_type_('HEP', 87450, R) === '2型');
chk('HER は2型', sb.scrap_type_('HER', 9300, R) === '2型');
chk('近くに指図書が無ければ「不明」', sb.scrap_type_('HEP', 10, R) === '不明' && sb.scrap_type_('HXX', 1, R) === '不明');

console.log('■ 月ごと');
const s = sb.scrap_summary_([{ name: '261014_50k 塗装後外観検査不合格による欠番.pdf', nums: sb.scrap_parseText_(OCT) },
  { name: '260724_50k 焼鈍炉容器詰まりに伴う欠番.pdf', nums: sb.scrap_parseText_(JUL) },
  { name: '261201_50k テスト.pdf', nums: [{ p: 'HEP', n: 87450 }, { p: 'HEP', n: 87451 }] },
  { name: '260901_20k焼鈍炉失火に伴う廃却.pdf', nums: [{ p: 'HXP', n: 1 }, { p: 'HXP', n: 2 }] }, { name: 'メモ.pdf', nums: [] }], R);
chk('★書類は新しい順・本数と型', s.files.length === 4 && s.files[0].date === '2026-12-01' && s.files[0].byType['2型'] === 2 && s.files[1].count === 5 && s.files[1].byType['1型'] === 5, s.files);
const m = (ym) => s.months.find((x) => x.月 === ym);
chk('★月ごと：50kg 2型・1型・20kg', m('2026-12')['50kg 2型'] === 2 && m('2026-10')['50kg 1型'] === 5 && m('2026-07')['50kg 1型'] === 3 && m('2026-09')['20kg'] === 2 && m('2026-10')['50kg 2型'] === 0, s.months);
chk('月は古い順', s.months.map((x) => x.月).join() === '2026-07,2026-09,2026-10,2026-12');

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
