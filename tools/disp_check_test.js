// 配車表：便ごとに指図書と突き合わせる（12/16 設計書 作る順番4「確認」）のテスト。
// 配車表の形は 12/14 の週の実物（行き先のマスに本数、次の日のマスに「←依頼No」、前の日のマスに「依頼No→」）
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 600) : '')); } };
const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
['noda_hold.js', 'noda_ship_ready.js', 'noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_ship_done.js', 'noda_work.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

const days = [{ col: 2, date: '2026-12-14' }, { col: 3, date: '2026-12-15' }, { col: 4, date: '2026-12-16' }, { col: 5, date: '2026-12-17' },
  { col: 6, date: '2026-12-18' }, { col: 7, date: '2026-12-18' }];
const C = (text, q20, q50) => ({ kind: /^←/.test(text) ? '引取' : '出荷', text, q20: q20 || null, q50: q50 || null });
const T = (name, cells, row) => ({ truck: name, cells, row });
const trucks = [
  T('10ｔ平 金田', { 2: C('熊本市中央区萩原町', 0, 200), 3: C('←61028,\n 61093'), 4: C('栃木県小山市', 400, 0), 5: C('←30828') }),
  T('4ｔ平ﾜｲﾄﾞ 井上', { 2: C('富山県富山市', 0, 96), 3: C('←11163(1)') }),
  T('4ｔ④', { 6: C('11113→'), 7: C('和歌山県御坊市', 0, 100) }),
  T('10ｔ平 ④', { 2: C('岡山県岡山市', 0, 200), 3: C('↖61044,\n 61045') }, 20),
  T('10ｔ平 ③', { 2: C("福岡県福岡市", 50, 100), 3: C('20474,→\n 20488(1)'), 4: C('島根県出雲市', 0, 200) }, 19),
  T('10ｔ平 ⑤', { 2: C('↑20458', 0, 0) }),
  T('住所だけ', { 2: C('鳥取県米子市', 0, 100) }),
];
const O = (no, ver, date, size, qty) => ({ no: '26-' + no, eda: 0, ver, date, size, qty });
const sz = [O('61028', 1, '2026-12-14', '50kg', 100), O('61093', 1, '2026-12-14', '50kg', 100),
  O('30828', 1, '2026-12-16', '20kg', 350),                                          // 本数が配車表（400）とちがう
  O('11163', 1, '2026-12-14', '50kg', 96), O('11163', 2, '2026-12-14', '50kg', 4),    // (1) なので版1の96本だけ
  O('11113', 1, '2026-12-17', '50kg', 100),                                          // 出荷日が便（12/18）とちがう
  O('61044', 1, '2026-12-14', '20kg', 50), O('61045', 1, '2026-12-14', '50kg', 100),
  O('20474', 1, '2026-12-16', '50kg', 100), O('20488', 1, '2026-12-16', '50kg', 100), O('20488', 2, '2026-12-16', '50kg', 50)];
sb.dgrid_check_(trucks, days, sz);
const ck = (ti, col) => trucks[ti].cells[col].check;
chk('★次の日の「←61028, 61093」を前の日の行き先（熊本 50k 200）につなぐ・合っていれば印なし', ck(0, 2) && ck(0, 2).refs.join() === '61028,61093' && ck(0, 2).s50 === 200 && ck(0, 2).issues.length === 0, ck(0, 2));
chk('★本数がちがう（栃木県小山市 20k 配車表 400・指図書 350）', ck(0, 4).issues.join() === '20kg の本数：配車表 400本／指図書 350本', ck(0, 4));
chk('★「(1)」は分納：全部の版（96＋4＝100）以下なら合う（配車表 96）', ck(1, 2).s50 === 100 && ck(1, 2).partial === true && ck(1, 2).issues.length === 0, ck(1, 2));
chk('★前の日の「11113→」を次の行き先（御坊市）につなぐ・指図書の出荷日がちがえば出す', ck(2, 7).refs.join() === '11113' && ck(2, 7).issues.join() === '指図書の出荷日は 12/17（配車表は 12/18）', ck(2, 7));
chk('★「↖」は上の行の前の日（12/17：④ の 12/15「↖61044, 61045」は ③ の 12/14 福岡 20k 50・50k 100）', ck(4, 2) && ck(4, 2).refs.join() === '61044,61045' && ck(4, 2).s20 === 50 && ck(4, 2).s50 === 100 && ck(4, 2).issues.length === 0 && !trucks[3].cells[2].check, [ck(4, 2), trucks[3].cells[2].check]);
chk('★「20474,→ 20488(1)」：→ で次の日の行き先へ・分納なので全部の版（100＋100＋50＝250）以下の 200 で合う', ck(4, 4).s50 === 250 && ck(4, 4).issues.length === 0, ck(4, 4));
chk('★番号だけの行き先（↑20458）で指図書が無ければ「指図書なし」', ck(5, 2).issues.join() === '指図書が無い：20458', ck(5, 2));
chk('住所だけの便・矢印のマスには付けない', !trucks[6].cells[2].check && !trucks[0].cells[3].check && !trucks[2].cells[6].check);
chk('依頼Noの読み方（版つき）', JSON.stringify(sb.dgrid_refs_('←11163(1), 61093')) === '[{"no":"11163","ver":1},{"no":"61093","ver":null}]');

console.log('■ 分納「(1)」で配車表が指図書より多い（12/16 実データの形）');
{
  const t = [T('10ｔ平 野村', { 4: C('茨城県土浦市', 200, 100), 5: C('←30821(1)\n30811') })];
  const z = [O('30821', 1, '2026-12-16', '50kg', 9), O('30821', 3, '2026-12-16', '50kg', 1), O('30821', 4, '2026-12-16', '50kg', 33), O('30821', 5, '2026-12-16', '50kg', 66),
    O('30811', 2, '2026-12-16', '20kg', 200)];
  sb.dgrid_check_(t, days, z);
  chk('★30821(1)：版3〜5で100本になる分納は合う（9本だけと比べない）', t[0].cells[4].check.issues.length === 0, t[0].cells[4].check);
  const t2 = [T('x', { 4: C('茨城県土浦市', 0, 150), 5: C('←30821(1)') })];
  sb.dgrid_check_(t2, days, z);
  chk('分納でも配車表が指図書の合計より多ければ出す', t2[0].cells[4].check.issues.join() === '50kg の本数：配車表 150本／指図書 109本（分納）', t2[0].cells[4].check);
  const idx = sb.shpd_index_([{ date: '2026-12-16', rows: [{ no: '26-30811', eda: 0, line: 1, from: 'a', to: 'b', qty: 200, item: '20kg', who: 'x' },
    { no: '26-30821', eda: 0, line: 1, from: 'a', to: 'b', qty: 100, item: '50kg', who: 'x' }] }]);
  const t3 = [T('10ｔ平 野村', { 4: C('茨城県土浦市', 200, 100), 5: C('←30821(1)\n30811') })];
  sb.dgrid_check_(t3, days, z, { idx, dates: { '2026-12-16': true }, today: '2026-12-16' });
  chk('★分納の便は一覧表を配車表の本数（50k 100）と比べる', t3[0].cells[4].check.issues.length === 0 && t3[0].cells[4].check.list.s50 === 100, t3[0].cells[4].check);
}

console.log('■ 先の日・読み違い・30kg（12/16「指示書と合わないが出まくってる」）');
{
  const t = [T('10ｔ箱 佐伯', { 6: C('福岡県福岡市', 0, 100), 7: C('←61179') }), T('x', { 2: C('↑20458', 0, 0) })];
  sb.dgrid_check_(t, days, [], null, '2026-12-16');
  chk('★今日より先の日の「指図書なし」は合わないに数えず「まだ」', t[0].cells[6].check.issues.length === 0 && t[0].cells[6].check.pending.join() === '61179', t[0].cells[6].check);
  const tp = [T('10ｔ箱 佐伯', { 6: C('福岡県福岡市', 0, 100), 7: C('←61179') })];
  sb.dgrid_check_(tp, days, [], null, '2026-12-16', { '61179': [{ 出荷先: '岩谷産業 福岡', サイズ: '50kg', 本数: 100, 引当数: 100, 希望日: '2026-12-18' }] });
  const pi = tp[0].cells[6].check.pendingInfo;
  chk('★指図書がまだの注文に受注出荷計画表の出荷先・本数・希望日を付ける（12/17「何がないか分かりにくい」）', pi.length === 1 && pi[0].no === '61179' && pi[0].plan[0].出荷先 === '岩谷産業 福岡' && pi[0].plan[0].本数 === 100, pi);
  chk('計画表を読めていなければ plan は null', t[0].cells[6].check.pendingInfo[0].plan === null);
  chk('今日までの日の「指図書なし」は今までどおり', t[1].cells[2].check.issues.join() === '指図書が無い：20458', t[1].cells[2].check);
  // 26-61154 の実物：版1 は数量 400・容器番号 1本（検算 不一致）、版3 は数量 18・容器番号 101本（検算 不一致）
  const M = (ver, qty, a, b, ck) => ({ no: '26-61154', eda: 0, ver, date: '2026-12-18', size: '50kg', qty, 検算: ck, 範囲: b - a + 1 <= Math.max(qty, 1) * 2 ? { p: 'HEP', a, b } : null });
  const t2 = [T('10ｔ平 寺脇', { 6: C('長崎県佐世保市', 0, 200), 7: C('←61154') })];
  sb.dgrid_check_(t2, days, [M(4, 100, 99801, 99900, '一致'), M(3, 18, 99583, 99683, '不一致'), M(2, 81, 99501, 99581, '一致'), M(1, 400, 96237, 96237, '不一致')], null, '2026-12-16');
  chk('★数量の読み違い（400・容器番号1本・検算 不一致）は容器番号の本数にする（1＋18＋81＋100＝200）', t2[0].cells[6].check.s50 === 200 && t2[0].cells[6].check.issues.length === 0, t2[0].cells[6].check);
  // ★ 12/22 26-11108 の実物：数量「1」（読み違い）・容器番号 10201〜10280（80本）・検算 不一致。範囲は本数と合わないので付かず、番号本数だけ
  const k3 = [T('4ｔ平ﾜｲﾄﾞ②', { 6: C('和歌山県紀の川市', 0, 80), 7: C('←11108') })];
  sb.dgrid_check_(k3, days, [{ no: '26-11108', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 1, 検算: '不一致', 範囲: null, 番号本数: 80 }], null, '2026-12-16');
  chk('★数量「1」の読み違い（容器番号 80本・検算 不一致）でも、配車表 80本と合えば合う', k3[0].cells[6].check.issues.length === 0 && k3[0].cells[6].check.s50 === 80, k3[0].cells[6].check);
  const k4 = [T('4ｔ平ﾜｲﾄﾞ②', { 6: C('和歌山県紀の川市', 0, 90), 7: C('←11108') })];
  sb.dgrid_check_(k4, days, [{ no: '26-11108', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 1, 検算: '不一致', 範囲: null, 番号本数: 80 }], null, '2026-12-16');
  chk('どちらとも合わなければ出す（容器番号の本数も添える）', k4[0].cells[6].check.issues.length === 1 && /80本/.test(k4[0].cells[6].check.issues[0]), k4[0].cells[6].check.issues);
  // ★ 12/22 落合さん「学習して」：配車表と合ったほう（80本）を指図書ごとに覚える
  const k5 = [T('4ｔ平ﾜｲﾄﾞ②', { 6: C('和歌山県紀の川市', 0, 80), 7: C('←11108') })];
  sb.dgrid_check_(k5, days, [{ key: '26-11108-0(1)', no: '26-11108', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 1, 検算: '不一致', 範囲: null, 番号本数: 80 }], null, '2026-12-16');
  const lr = k5[0].cells[6].check.learn;
  chk('★合ったほう 80本を覚える（キーは 版・読んだ数量・容器番号の本数）', lr.length === 1 && lr[0].k === '26-11108-0(1)|1|80' && lr[0].qty === 80, lr);
  const k6 = [T('4ｔ平ﾜｲﾄﾞ②', { 6: C('和歌山県紀の川市', 0, 90), 7: C('←11108') })];
  sb.dgrid_check_(k6, days, [{ key: '26-11108-0(1)', no: '26-11108', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 1, 検算: '不一致', 範囲: null, 番号本数: 80 }], null, '2026-12-16');
  chk('合わなければ覚えない', k6[0].cells[6].check.learn.length === 0);
  // ★ 12/23 福安：「70497(2)」＝2回目の分納。前の版は 12/15、版4（50本）は名前が 12/23 に直された
  const V = (ver, qty, date) => ({ key: '26-70497-0(' + ver + ')', no: '26-70497', eda: 0, ver, date, size: '50kg', qty, 検算: '一致', 範囲: null });
  const run = (d4) => { const t = [T('4ｔ平標準 福安', { 6: C('静岡県浜松市', 0, 50), 7: C('←70497(2)') })]; sb.dgrid_check_(t, days, [V(1, 1, '2026-12-05'), V(2, 42, '2026-12-05'), V(4, 50, d4)], null, '2026-12-18'); return t[0].cells[6].check; };
  chk('★日付を直す前は「指図書が無い」（実際に出ていた）', /指図書が無い/.test(run('2026-12-05').issues.join()), run('2026-12-05').issues);
  chk('★直したあとは 50本で合う', run('2026-12-18').issues.length === 0, run('2026-12-18').issues);
  // ★ 12/23 佐伯 12/25：行き先は 12/26着 の列、本数 200 は隣の 12/28着 の列（依頼Noのマス）
  const SP = (q, txt) => { const t = [T('10ｔ箱 佐伯', { 6: C('福岡県福岡市', 0, 0), 7: C(txt || '←61179、61180', 0, q) })];
    sb.dgrid_check_(t, days, [{ key: 'a', no: '26-61179', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 100, 検算: '一致' }, { key: 'b', no: '26-61180', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 100, 検算: '一致' }], null, '2026-12-16'); return t[0].cells[6].check; };
  chk('★隣の列の 200本とつなげて「合う」', SP(200).noQty === false && SP(200).issues.length === 0 && SP(200).s50 === 200, SP(200));
  chk('★隣の列の本数とちがえば出す', /配車表 150本／指図書 200本/.test(SP(150).issues.join()), SP(150).issues);
  const k7 = [T('4ｔ平ﾜｲﾄﾞ②', { 6: C('和歌山県紀の川市', 0, 90), 7: C('←11108,11109') })];
  sb.dgrid_check_(k7, days, [{ key: '26-11108-0(1)', no: '26-11108', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 1, 検算: '不一致', 範囲: null, 番号本数: 80 },
    { key: '26-11109-0(1)', no: '26-11109', eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 10, 検算: '不一致', 範囲: null, 番号本数: 1 }], null, '2026-12-16');
  chk('読み違いの指図書が2枚あれば、どれが違うか決められないので覚えない', k7[0].cells[6].check.learn.length === 0, k7[0].cells[6].check);
  const t3 = [T('10ｔ平 ①', { 6: C('愛知県稲沢市', 0, 182), 7: C('←70502,70503') })];
  sb.dgrid_check_(t3, days, [O('70502', 1, '2026-12-18', '50kg', 153), O('70503', 1, '2026-12-18', '30kg', 29)], null, '2026-12-16');
  chk('★30kg は配車表の 50k の欄に入る（153＋29＝182）', t3[0].cells[6].check.s50 === 182 && t3[0].cells[6].check.issues.length === 0, t3[0].cells[6].check);
}

console.log('■ 配車表に本数が無い便（12/16 福安「↑61120,61134,…」）');
{
  const t = [T('4ｔ平標準 福安', { 4: C('↑61120,61134') })];
  sb.dgrid_check_(t, days, [O('61120', 2, '2026-12-16', '50kg', 30), O('61134', 1, '2026-12-16', '20kg', 17)]);
  const c = t[0].cells[4].check;
  chk('★本数は比べない（指図書の本数だけ持つ）', c && c.issues.length === 0 && c.noQty === true && c.s50 === 30 && c.s20 === 17, c);
}

console.log('■ 作業指示一覧表とも比べる（12/16 作る順番4の残り）');
{
  const tr = () => [
    T('10ｔ平 金田', { 2: C('熊本市中央区萩原町', 0, 200), 3: C('←61028,\n 61093') }),   // 12/14：一覧表に 61028 だけ
    T('4ｔ平ﾜｲﾄﾞ 井上', { 2: C('富山県富山市', 0, 96), 3: C('←11163(1)') }),           // 12/14：一覧表に載っている
    T('10ｔ平 ③', { 3: C('20474,→\n 20488(1)'), 4: C('島根県出雲市', 0, 200) }),       // 12/16（今日）：一覧表はまだ
  ];
  const R = (no, qty, item) => ({ no: '26-' + no, eda: 0, line: 1, from: 'HEP1', to: 'HEP' + qty, qty, item: item || 'LPガス容器 50kg', who: 'x' });
  const idx = sb.shpd_index_([{ date: '2026-12-14', rows: [R('61028', 100), R('11163', 96)] }]);
  const t2 = tr();
  sb.dgrid_check_(t2, days, sz, { idx, dates: { '2026-12-14': true }, today: '2026-12-16' });
  const c0 = t2[0].cells[2].check, c1 = t2[1].cells[2].check, c2 = t2[2].cells[4].check;
  chk('★一覧表に足りない便は「作業指示一覧表 50k 100・指図書 200」', c0.issues.join() === '50kg のチェック：作業指示一覧表 100本／指図書 200本' && c0.list.s50 === 100, c0);
  chk('一覧表に全部載っていれば印なし（list に本数）', c1.issues.length === 0 && c1.list && c1.list.s50 === 96, c1);
  chk('★一覧表がまだ無い日（今日）は比べない', c2.issues.length === 0 && c2.list === null, c2);
  const t3 = tr();
  sb.dgrid_check_(t3, days, sz, { idx, dates: { '2026-12-14': true }, today: '2026-12-13' });
  chk('明日より先の便は一覧表と比べない', t3[0].cells[2].check.list === null && t3[0].cells[2].check.issues.length === 0, t3[0].cells[2].check);
  const t4 = tr();
  sb.dgrid_check_(t4, days, sz);
  chk('一覧表を渡さなければ今までどおり', t4[0].cells[2].check.list === null && t4[0].cells[2].check.issues.length === 0);
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
