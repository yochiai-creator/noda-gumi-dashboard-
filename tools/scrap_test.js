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

console.log('■ メール「永久欠番処理のお願い」（12/17 落合さん「メール」）');
{
  const SIG = '\n\n-----------------------------------------\n製造部　容器課\n吉田和矢\nyoshida.kazuya@kobelco.com<http://192.168.1.10/x>\n-----------------------------------------';
  const M1 = '以下の容器が工場内で廃却となり永久欠番となりますので、永久欠番処理をお願いします。\n\nＯ．Ｎｏ． 　　－１６８　５０ｋｇＬＰＧ　3本\nHEP ９９５８２\nHER ０９２５７、０９２８８' + SIG;
  const r = sb.scrap_parseMail_(M1);
  chk('★O.No.－１６８ は 50kg 2型・3本・HEP と HER の番号', r.blocks.length === 1 && r.blocks[0].label === '50kg 2型' && r.blocks[0].said === 3 && r.blocks[0].nums.map((x) => x.p + x.n).join() === 'HEP99582,HER9257,HER9288', r.blocks);
  const M2 = '以下の容器が工場内で廃却となり永久欠番となりますので、永久欠番処理をお願いします。\n(周溶接ビード不良8本、バーナー焼け1本)\n\nＯ．Ｎｏ． 　　－１６８　５０ｋｇＬＰＧ　9本\nHEP ９０１４０、９０２２４、９０２４４、９０２４７、９０２７９、９０４０７、９０４１０、\n９０４８２、９０５１３' + SIG;
  const r2 = sb.scrap_parseMail_(M2);
  chk('★行が折り返しても同じ接頭辞・理由の「8本」は拾わない（9本）', r2.blocks[0].nums.length === 9 && r2.blocks[0].nums[8].n === 90513 && r2.blocks[0].nums[8].p === 'HEP', r2.blocks[0].nums);
  const M3 = 'Ｏ．Ｎｏ． 　　－１２３　５０ｋｇＬＰＧ　2本\nHEP ８３１００、８３２７７' + SIG;
  chk('O.No.－１２３ は 50kg 1型・－１６５ は 20kg', sb.scrap_parseMail_(M3).blocks[0].label === '50kg 1型' && sb.scrap_parseMail_('Ｏ．Ｎｏ．－１６５ ２０ｋｇＬＰＧ 1本\nHXR ２２０６４').blocks[0].label === '20kg');
  const FIX = '関係者各位\n\n11/28のメールで欠番とした番号に誤りがありましたので訂正いたします。\n\n誤：８７７００\n正：８８７００\n\n申し訳ありませんでした。' + SIG +
    '\n\n------------------------------------------------------------------------------------------------------------\n\nＯ．Ｎｏ． 　　－１６８　５０ｋｇＬＰＧ　12本\nHEP ８７４３３、８７７００';
  const rf = sb.scrap_parseMail_(FIX);
  chk('★【訂正】：誤・正を読み、引用（長い線から下）は読まない', rf.fix.length === 1 && rf.fix[0].from === 87700 && rf.fix[0].to === 88700 && rf.blocks.length === 0, rf);
  const n = sb.scrap_mailNotices_([
    { id: 'a', date: '2026-11-28', subject: '永久欠番処理のお願い(50k 工場内廃却)', body: 'Ｏ．Ｎｏ．－１６８ ５０ｋｇＬＰＧ 2本\nHEP ８７４３３、８７７００' + SIG },
    { id: 'b', date: '2026-11-30', subject: '永久欠番処理のお願い(50k 工場内廃却)【訂正】', body: FIX },
    { id: 'c', date: '2026-12-01', subject: 'RE: 永久欠番処理のお願い(50k 口金溶接不良)', body: '本件…\n' + M1 },
    { id: 'd', date: '2026-12-14', subject: '永久欠番処理のお願い(50k 工場内廃却)', body: M1 },
    { id: 'e', date: '2026-11-03', subject: '永久欠番処理のお願い(20k3P 工場内廃却)', body: 'Ｏ．Ｎｏ．－１６６ ２０ｋｇＬＰＧ 1本\nHHF ９６６４０' + SIG }]);
  chk('★RE: は数えない・訂正は前の番号を直す（87700 → 88700）', n.length === 3 && n.find((x) => x.id === 'a').nums.map((x) => x.n).join() === '87433,88700', n.map((x) => x.id + ':' + x.nums.map((y) => y.n)));
  chk('理由は件名の括弧（サイズは外す）', n.find((x) => x.id === 'e').why === '工場内廃却' && n.find((x) => x.id === 'e').label === '20kg', n.find((x) => x.id === 'e'));
  const s2 = sb.scrap_summary2_(n.concat(sb.scrap_docNotices_([{ name: '261214_50k テスト.pdf', nums: [{ p: 'HER', n: 9257 }, { p: 'HER', n: 9300 }] }],
    [{ prefix: 'HER', a: 9101, b: 9253, item: '新軽量2型' }])));
  const mo = (ym) => s2.months.find((x) => x.月 === ym);
  chk('★月ごと：11月 50kg 2型 2・20kg 1、12月 50kg 2型 3＋書類の新しい1（同じ番号はメールと書類で1本）', mo('2026-11')['50kg 2型'] === 2 && mo('2026-11')['20kg'] === 1 && mo('2026-12')['50kg 2型'] === 4, s2.months);
  chk('一覧は新しい順・番号つき', s2.list[0].date === '2026-12-14' && s2.list.some((x) => x.src === '書類' && x.count === 1) && s2.list.find((x) => x.date === '2026-12-14' && x.src === 'メール').nums.join() === 'HEP99582,HER9257,HER9288', s2.list);
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
