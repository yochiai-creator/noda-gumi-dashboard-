// 出荷実績：チェック済の作業指示一覧表 → 注文を出荷済みに（12/12 落合さん）のテスト
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 500) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error, parseInt };
vm.createContext(sb);
['noda_orderplan_engine.js', 'noda_hold.js', 'noda_ship_ready.js', 'noda_dispatch_engine.js', 'noda_dispatch_grid.js', 'noda_yard_check.js', 'noda_work.js', 'noda_order_watch.js', 'noda_ship_done.js', 'noda_stock_recon.js', 'noda_alloc_plan.js']
  .forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

// 26.12.08_作業指示一覧表.pdf（◆チェック完了/2026年/12月/作業指示一覧表）を文字にしたものの抜き出し
const TEXT = '作業指示一覧表 出荷日： 26/12/08 指示印 確認印 出荷確認\n\n168 新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器\n\nマ ー ク 名 称 出 荷 先 運送 ｷｬｯﾌﾟ 梱 包 マーク板\n\n有 無\n\n処理日 26/12/05 14:16 1 3/ ページ 作業担当： 2\n\n依頼No 荷札 置 場 ｸﾞﾙｰﾌﾟ No 数量 容 器 番 号\n\n開 始 ～ 終 了 確認 ' +
  '26-30792-0-1 （株）ホームエネルギー関 ＨＥ関東 小山 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 873 1 HEP87298 HEP87298 ' +
  '26-30792-0-2 （株）ホームエネルギー関 ＨＥ関東 小山 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 875 32 HEP87401 HEP87432 ' +
  '26-30792-0-3 （株）ホームエネルギー関 ＨＥ関東 小山 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 875 67 HEP87434 HEP87500 ' +
  '26-70439-0-1 東液供給センター 美濃加茂ガス 倉運 --- ﾛｰﾌﾟ ○ 大型製缶工場 888～889 200 HEP88701 HEP88900 ' +
  '26-11082-0-1 よさこいエルピーガスセン （株）ヒワサキ 物部 岡県 --- 2重ﾀﾞﾝﾎﾞｰﾙ ○ ○ 大型製缶工場 876 30 HEP87564 HEP87593 合計： 1,008\n\n' +
  '作業指示一覧表 出荷日： 26/12/08 指示印 確認印 出荷確認\n\n165 新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器\n\nマ ー ク 名 称 出 荷 先 運送 ｷｬｯﾌﾟ 梱 包 マーク板\n\n有 無\n\n処理日 26/12/05 14:16 2 3/ ページ 作業担当： 3\n\n依頼No 荷札 置 場 ｸﾞﾙｰﾌﾟ No 数量 容 器 番 号\n\n開 始 ～ 終 了 確認 ' +
  '26-30809-0-1 銚子燃料 鳥貨 --- 2重ﾀﾞﾝﾎﾞｰﾙ - - ○ パレット 307 1 HXR15326 HXR15326 ' +
  '26-61088-0-1 ㈱ホームエネルギー九州 ＨＥ九州 五島Ｃ 岡県 --- 2重ﾀﾞﾝﾎﾞｰﾙ ○ ○ パレット 327～328 100 HXR16301 HXR16400 合計： 131\n\n' +
  '作業指示一覧表 出荷日： 26/12/08 指示印 確認印 出荷確認\n\n039 ０．９７ＭＰａ－１０００Ｌ 縦型空気槽\n\n処理日 26/12/05 14:16 3 3/ ページ 作業担当： 5\n\n依頼No 荷札 置 場 ｸﾞﾙｰﾌﾟ No 数量 容 器 番 号\n\n開 始 ～ 終 了 確認 ' +
  '26-039-021-41-1 ＹＫ商会 加西 倉運 2 260239,260240 26-039-021-42-1 ＹＫ商会 加西 倉運 2 260241,260242 合計： 4';

console.log('■ ファイル名');
chk('★「26.12.08_作業指示一覧表.pdf」「…_2.pdf」→ 出荷日', sb.shpd_fileDate_('26.12.08_作業指示一覧表.pdf') === '2026-12-08' && sb.shpd_fileDate_('26.11.02_作業指示一覧表_2.pdf') === '2026-11-02');
chk('ほかの名前は読まない（元のメールの名前・指図書）', sb.shpd_fileDate_('作業指示一覧表(26.12.15出荷分).PDF') === null && sb.shpd_fileDate_('26.12.08_26-30792-0_ＨＥ関東.pdf') === null);

console.log('■ 一覧表の行');
const rows = sb.shpd_parseText_(TEXT);
chk('★依頼No-枝番-行・数量・容器番号の範囲（グループNo「888～889」も）', rows.length === 7 && JSON.stringify(rows[1]) === JSON.stringify({ no: '26-30792', eda: '0', line: '2', qty: 32, from: 'HEP87401', to: 'HEP87432', item: '新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器', size: '50kg', who: '（株）ホームエネルギー関 ＨＥ関東 小山' }) && rows[3].qty === 200 && rows[3].from === 'HEP88701', rows);
chk('★ページの品名でサイズ（20kg）', rows[5].size === '20kg' && rows[6].no === '26-61088' && rows[6].qty === 100, rows.slice(5));
chk('★空気槽（容器番号が数字だけ）は数えない', !rows.some((r) => r.no.indexOf('039') >= 0), rows.map((r) => r.no));
// Docに変換したときのように1行ずつ改行が入っても同じ
chk('行が改行で分かれていても同じ', JSON.stringify(sb.shpd_parseText_(TEXT.replace(/ (26-\d)/g, '\n$1'))) === JSON.stringify(rows));

// 12/4・12/2 の実物：まとまりが次のページに続くと、ページの最後の行のすぐあとに次のページの見出しが来る
const SPAN = '作業指示一覧表 出荷日： 26/12/04\n\n123 新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器\n\n確認 26-61125-0-4 （株）フォーネストガス フォーネストガス 浅津 --- ﾛｰﾌﾟ ○ 事務所棟東 847 6 HEP84695 HEP84700 ' +
  '26-70479-0-7 ＮＥＴ 東愛知ガス供給ネット 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 692 2 HEP69147 HEP69148\n\n作業指示一覧表 出荷日： 26/12/04 指示印 確認印 出荷確認\n\n123 新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器\n\n処理日 26/12/03 13:53 2 6/ ページ 作業担当： 2\n\n確認 ' +
  '26-70480-0-1 ＮＥＴ 東愛知ガス供給ネット 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 693 10 HEP69301 HEP69310 合計： 18';
const sp = sb.shpd_parseText_(SPAN);
chk('★ページをまたぐまとまり（最後の行のあとの次ページの見出しで切る）', sp.length === 3 && sp[1].no === '26-70479' && sp[1].qty === 2 && sp.reduce((a, r) => a + r.qty, 0) === 18, sp);
// 12/7 の実物：1ページに 123 と 168 の2つのまとまり
const TWO = '作業指示一覧表 出荷日： 26/12/07\n\n123 新軽量１１８Ｌ（５０ｋｇ）ＬＰガス容器\n\n確認 26-61062-0-1 株式会社トスプロ ㈱三愛ガスサービス 岡県 --- 2重ﾀﾞﾝﾎﾞｰﾙ ○ ○ 事務所棟東 842 25 HEP84176 HEP84200 合計： 25\n\n' +
  '168 新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器\n\n確認 26-70444-0-1 （株）あみや商事 あみや商事 新城 岡県 --- 2重ﾀﾞﾝﾎﾞｰﾙ ○ ○ 大型製缶工場 872 20 HEP87103 HEP87122 合計： 20';
const two = sb.shpd_parseText_(TWO);
chk('★1ページに品名のまとまりが2つ（123・168）', two.length === 2 && /１２３|新軽量１１８/.test(two[0].item) && /２型/.test(two[1].item) && two[1].qty === 20, two);

// ★ 12/16 実物（26.12.16_作業指示一覧表.pdf 2ページ目の最後の行 26-30786-0-3 85本）。文字にすると、
//   最後の行のあとに次のページの「出荷日」「作業担当」が先に来たり、チェックの印が字になったりする
const LAST = '168 新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器\n\n確認 26-30786-0-2 足利ガス（株） 田邊工業 佐野工場 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 941 14 HEP94001 HEP94014 ' +
  '26-30786-0-3 足利ガス（株） 田邊工業 佐野工場 浅津 --- ﾛｰﾌﾟ ○ 大型製缶工場 941 85 HEP94016 HEP94100';
const NEXT = '\n\n作業指示一覧表 出荷日： 26/12/16 指示印 確認印 出荷確認\n\n168 新軽量２型 １１８Ｌ（５０ｋｇ）ＬＰガス容器\n\n処理日 26/12/15 17:28 3 / 10 ページ 作業担当： 2\n\n確認 26-30744-0-1 ＩＳ ＩＳＧ，Ｉｎｃ． アイエスジー 八街 倉運 --- ﾛｰﾌﾟ ○ 大型製缶工場 942～943 200 HEP94101 HEP94300 合計： 1,677';
const q85 = (t) => { const r = sb.shpd_parseText_(t).filter((x) => x.no === '26-30786' && x.line === '3'); return r.length === 1 && r[0].qty === 85 && r[0].from === 'HEP94016' && r[0].to === 'HEP94100'; };
chk('ページの最後の行（ふつうの並び）', q85(LAST + NEXT));
chk('★最後の行のあとに「出荷日：」「作業担当：」が先に来ても読む', q85(LAST + '\n出荷日： 26/12/16\n作業担当： 2' + NEXT));
chk('★チェックの印が字になって行の終わりに付いても読む', q85(LAST + ' レ' + NEXT) && q85(LAST + ' ✓ ノ' + NEXT));
chk('次のページの行はそのまま（26-30744 200本）', sb.shpd_parseText_(LAST + '\n出荷日： 26/12/16' + NEXT).some((x) => x.no === '26-30744' && x.qty === 200));
chk('控えの鍵：ファイルと更新日時ごと', sb.shpd_fileKey_({ id: 'F', modifiedTime: '2026-12-16T03:19:00Z' }) === 'shpdF3_F_20261216031900' && sb.shpd_fileKey_({ id: 'F' }, 'shpdF2_') === 'shpdF2_F_');
{
  const keep = {}, cache = { shpdF2_F_1: { rows: [{ no: 'a' }] } };
  const old = [sb.keep_get_, sb.keep_put_, sb.nc_peek_, sb.nc_put_];
  sb.keep_get_ = (k, key) => keep[key] || cache[key] || null; sb.keep_put_ = (k, key, v) => { keep[key] = v; }; sb.nc_peek_ = (key) => cache[key] || null; sb.nc_put_ = (key, v) => { cache[key] = v; };
  chk('★12/30 までの控えは読み直さずに引き継ぎ、シートにも残す', sb.shpd_readFile_({ id: 'F', modifiedTime: '1' }).length === 1 && !!keep.shpdF3_F_1);
  sb.shpd_keepFile_({ id: 'G', modifiedTime: '1' }, []); chk('1行も読めなかった答えはシートに残さない', !keep.shpdF3_G_1 && !!cache.shpdF3_G_1);
  [sb.keep_get_, sb.keep_put_, sb.nc_peek_, sb.nc_put_] = old;
}

console.log('■ 依頼No-枝番ごと');
const idx = sb.shpd_index_([{ date: '2026-12-08', name: '26.12.08_作業指示一覧表.pdf', rows },
  { date: '2026-12-08', name: '26.12.08_作業指示一覧表_2.pdf', rows: rows.slice(0, 2) },        // 出し直し：同じ行は1回
  { date: '2026-12-04', name: '26.12.04_作業指示一覧表.pdf', rows: [{ no: '26-61088', eda: '0', line: '1', qty: 50, from: 'HXR10001', to: 'HXR10050' }] }]);
chk('★行番号（-1 -2 -3）は足し合わせる・出し直しは2回数えない', idx['26-30792-0'].本数 === 100 && idx['26-30792-0'].日.join() === '2026-12-08' && idx['26-30792-0'].範囲.length === 3, idx['26-30792-0']);
chk('★別の日に分けて出したものも足す（日・サイズごとの明細も残す）', idx['26-61088-0'].本数 === 150 && idx['26-61088-0'].日.join() === '2026-12-04,2026-12-08' && JSON.stringify(idx['26-61088-0'].明細) === JSON.stringify([{ 日: '2026-12-04', サイズ: '', 本数: 50 }, { 日: '2026-12-08', サイズ: '20kg', 本数: 100 }]), idx['26-61088-0']);
chk('★サイズは8kg・10kg・5kgも読む（全角も）', sb.shpd_size_('１９Ｌ （８ｋｇ） ＬＰガス容器（ＰＴ軽量）') === '8kg' && sb.shpd_size_('２４Ｌ（１０ｋｇ）ＬＰガス容器') === '10kg' && sb.shpd_size_('新軽量１１８Ｌ（５０ｋｇ）') === '50kg' && sb.shpd_size_('5kg') === '5kg' && sb.shpd_size_('縦型空気槽') === '');
chk('★本数がそろえば出荷済み、足りなければ一部', JSON.stringify(sb.shpd_state_(idx, '26-30792', '0', 100, '50kg')) === JSON.stringify({ 済: true, 本数: 100, 日: '2026-12-08' })
  && sb.shpd_state_(idx, '26-70439', 0, 400).済 === false && sb.shpd_state_(idx, '26-70439', '0', 400).本数 === 200 && sb.shpd_state_(idx, '26-99999', '0', 10) === null);
chk('その日の一覧表に載った本数', sb.shpd_onDate_(idx, '26-61088', 0, '2026-12-04') === 50 && sb.shpd_onDate_(idx, '26-61088', 0, '2026-12-05') === 0 && sb.shpd_onDate_(idx, '26-61088', 0, '2026-12-08', '20kg') === 100 && sb.shpd_onDate_(idx, '26-61088', 0, '2026-12-08', '50kg') === 0);
// レビューで見つかった3つ（12/12）
const ix3 = sb.shpd_index_([{ date: '2026-11-25', name: 'x', rows: [{ no: '26-70439', eda: '0', line: '1', qty: 200, from: 'HEP1', to: 'HEP200', item: '新軽量（５０ｋｇ）ＬＰガス容器' }] },
  { date: '2026-12-08', name: 'y', rows: [{ no: '26-30792', eda: '0', line: '1', qty: 100, from: 'HEP9', to: 'HEP108', item: '新軽量（５０ｋｇ）ＬＰガス容器' }] }]);
chk('★① 同じ依頼No-枝番の50kgだけ出したとき、20kgの行は出荷済みにしない', sb.shpd_state_(ix3, '26-30792', 0, 100, '50kg').済 === true && sb.shpd_state_(ix3, '26-30792', 0, 50, '20kg') === null);
chk('★② 計画表の注文は計画表の日付より後の一覧表だけ数える', sb.shpd_state_(ix3, '26-70439', 0, 200, '50kg', '2026-12-01') === null && sb.shpd_state_(ix3, '26-70439', 0, 200, '50kg', '2026-11-20').済 === true);
const al = sb.shpd_allocate_([{ date: '2026-11-25', qty: 200 }, { date: '2026-12-20', qty: 200 }], [{ 日: '2026-11-25', サイズ: '50kg', 本数: 200 }]);
chk('★② 分納：11/25 の一覧表は 11/25 の指図書だけ。12/20 の分は出荷にしない', al[0].本数 === 200 && al[1].本数 === 0, al);
const al2 = sb.shpd_allocate_([{ date: '2026-12-03', qty: 100 }], [{ 日: '2026-12-07', サイズ: '20kg', 本数: 100 }]);
const al3 = sb.shpd_allocate_([{ date: '2026-10-01', qty: 100 }], [{ 日: '2026-12-07', サイズ: '20kg', 本数: 100 }]);
chk('★日がずれて出した分は前後30日以内だけ', al2[0].本数 === 100 && al2[0].日 === '2026-12-07' && al3[0].本数 === 0, [al2, al3]);

console.log('■ 全部の注文に付ける');
const O = (no, eda, size, qty, asg, date) => ({ orderNo: no, eda, name: '新軽量（' + size + 'ｋｇ）ＬＰガス容器', qty, assigned: asg, date, dest: '商店' + no, full: '商店' + no + ' 鳥取県倉吉市 有' });
const all = sb.ordw_all_([O('26-30792', '0', '５０', 100, 100, '26/12/08'), O('26-70439', '0', '５０', 400, 400, '26/12/08'), O('26-30900', '0', '５０', 50, 0, '26/12/15')], null, null, idx);
chk('★出荷済み・一部出荷・まだ', all[0].出荷.済 === true && all[1].出荷.済 === false && all[1].出荷.本数 === 200 && !all[2].出荷, all);
chk('一覧表が読めないときは付けない', sb.ordw_all_([O('26-30792', '0', '５０', 100, 100, '26/12/08')], null, null, null).every((o) => !o.出荷));

console.log('■ 計画表から消えた注文（指図書）も全部の注文に');
const sz = [{ no: '26-30792', eda: 0, ver: 1, date: '2026-12-08', size: '50kg', qty: 60, dest: 'ＨＥ関東 小山', addr: '栃木県小山市' },
  { no: '26-30792', eda: 0, ver: 2, date: '2026-12-08', size: '50kg', qty: 40, dest: 'ＨＥ関東 小山', addr: '栃木県小山市' },   // 同じ日の版は足す
  { no: '26-11094', eda: 0, ver: 1, date: '2026-12-03', size: '20kg', qty: 100, dest: 'イワタニ四国' },                         // 12/3 の指図書を 12/7 に出した
  { no: '26-70439', eda: 0, ver: 1, date: '2026-12-08', size: '50kg', qty: 400, dest: '美濃加茂ガス' },                         // 一覧表は 200 だけ
  { no: '26-50000', eda: 0, ver: 1, date: '2026-12-20', size: '50kg', qty: 100, dest: 'まだ出していない' },
  { no: '26-30900', eda: 0, ver: 1, date: '2026-12-15', size: '50kg', qty: 50, dest: '計画表にもある' },
  { no: '26-AIR', eda: 0, ver: 1, date: '2026-12-15', size: '', qty: 2, dest: '空気槽（サイズ無し）' }];
const idx2 = sb.shpd_index_([{ date: '2026-12-08', name: 'a', rows }, { date: '2026-12-07', name: 'b', rows: [{ no: '26-11094', eda: '0', line: '1', qty: 100, from: 'HXR13601', to: 'HXR13700', item: '新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器' }] }]);
const ins = sb.ordw_instructed_(sz, [O('26-30900', '0', '５０', 50, 0, '26/12/15')], { '30792': [{ 日: '2026-12-07', 車: '10ｔ平 金田' }] }, idx2);
const ib = {}; ins.forEach((o) => { ib[o.依頼No] = o; });
chk('★計画表に無い指図書だけ・同じ日の版は足す・サイズの無いものは出さない', ins.length === 4 && !ib['26-30900'] && !ib['26-AIR'] && ib['26-30792'].本数 === 100 && ib['26-30792'].引当数 === 100 && ib['26-30792'].指図書 === true && ib['26-30792'].住所 === '栃木県小山市', ins);
chk('★その日の一覧表に載れば出荷済み・配車も付く', ib['26-30792'].出荷.済 === true && ib['26-30792'].出荷.日 === '2026-12-08' && ib['26-30792'].配車[0].車 === '10ｔ平 金田', ib['26-30792']);
chk('★日がずれて出したもの（12/3 の指図書を 12/7 の一覧表で）も出荷済み', ib['26-11094'].出荷.済 === true && ib['26-11094'].出荷.日 === '2026-12-07', ib['26-11094']);
chk('★出荷済みは一覧表の名前と本数（指図書の出荷先名は空・化けがある）', ib['26-30792'].出荷先 === '（株）ホームエネルギー関 ＨＥ関東 小山' && ib['26-30792'].本数 === 100 && ib['26-11094'].出荷先 === 'イワタニ四国', [ib['26-30792'], ib['26-11094']]);
chk('★一覧表が足りなければ一部出荷・まだのものは出荷なし', ib['26-70439'].出荷.済 === false && ib['26-70439'].出荷.本数 === 200 && !ib['26-50000'].出荷, [ib['26-70439'], ib['26-50000']]);
{
  // ★ 12/17「文字化けしてる」：読めない名前は前の日の計画表 → 作業指示一覧表の名前
  const U = (no) => ({ no, eda: 0, ver: 1, date: '2026-12-18', size: '50kg', qty: 200, dest: '（名前が読めません）' });
  const prevPlan = [{ orderNo: '26-30745', eda: '0', name: '新軽量２型 １１８Ｌ（５０ｋｇ）', qty: 200, assigned: 200, dest: 'イエヌー(株)', full: '' }];
  const ixN = sb.shpd_index_([{ date: '2026-12-10', name: 'x', rows: [{ no: '26-11216', eda: '0', line: '1', qty: 1, from: 'HEP1', to: 'HEP1', item: '５０ｋｇ', who: 'エコ株式会社 イワタニ四国 松山' }] }]);
  const r = sb.ordw_instructed_([U('26-30745'), U('26-11216'), U('26-30999')], [], null, ixN, null, prevPlan);
  const nm = (no) => r.find((v) => v.依頼No === no).出荷先;
  chk('★読めない名前は前の日の計画表の出荷先', nm('26-30745') === 'イエヌー(株)', nm('26-30745'));
  chk('★計画表に無ければ作業指示一覧表の「マーク名称 出荷先」', nm('26-11216') === 'エコ株式会社 イワタニ四国 松山', nm('26-11216'));
  chk('どちらにも無ければ「（名前が読めません）」', nm('26-30999') === '（名前が読めません）', nm('26-30999'));
}
chk('一覧表が読めないときは出荷を付けない', sb.ordw_instructed_(sz, [], null, null).every((o) => !o.出荷));
const mix = sb.ordw_instructed_([{ no: '26-90001', eda: 0, ver: 1, date: '2026-12-15', size: '50kg', qty: 30, dest: 'A' }, { no: '26-90001', eda: 0, ver: 2, date: '2026-12-15', size: '20kg', qty: 10, dest: 'A' }], [], null, null);
chk('★③ 同じ日の50kgと20kgの指図書は別の行（本数を足さない）', mix.length === 2 && mix.map((o) => o.サイズ + ':' + o.本数).sort().join() === '20kg:10,50kg:30', mix);
const win = sb.ordw_instructed_([{ no: '26-70439', eda: 0, ver: 1, date: '2026-11-25', size: '50kg', qty: 200, dest: 'B' }, { no: '26-70439', eda: 0, ver: 2, date: '2026-12-20', size: '50kg', qty: 200, dest: 'B' }], [], null, ix3, '2026-11-28');
chk('★② 2週間より前の指図書は出さないが割り当てには使う（12/20 の分納は未出荷のまま）', win.length === 1 && win[0].希望日 === '2026-12-20' && !win[0].出荷, win);
chk('★数量0の指図書（12/7 26-80039）で落ちない・注文として出さない（12/13）', (() => { try { const z = sb.ordw_instructed_([{ no: '26-80039', eda: 0, ver: 1, date: '2026-12-07', size: '50kg', qty: 0, dest: '' }], [], null, idx2); return z.length === 0; } catch (e) { return false; } })());

console.log('■ 出荷の進捗に付ける');
const steps = { マーク: {}, ダブルチェック: {}, 出荷済: { '26-1-0': { id: 'r1', at: '2026-12-10 09:00', by: '落合' } } };
const ords = [{ key: '26-1-0', no: '26-1', eda: 0, date: '2026-12-15', qty: 10 },
  { key: '26-30792-0', no: '26-30792', eda: 0, date: '2026-12-15', qty: 100, listShip: { 本数: 100, 日: '2026-12-15' } },
  { key: '26-2-0', no: '26-2', eda: 0, date: '2026-12-12', qty: 10 },
  { key: '26-3-0', no: '26-3', eda: 0, date: '2026-12-16', qty: 10 }];
const days = sb.work_progressDays_(ords, steps, '2026-12-12');
const by = {}; days.forEach((d) => d.items.forEach((o) => { by[o.no] = o.shipped; }));
chk('★押した記録 → 一覧表チェック → 出荷希望日の当日 の順', by['26-1'].id === 'r1' && by['26-30792'].list === true && by['26-30792'].at === '2026-12-15' && by['26-2'].auto === true && by['26-3'] === null, by);

console.log('■ 出荷の進捗：同じ日の版に順に割り当てる');
// work_progressDays_ の前段（getShipProgressBase の中）と同じ割り当てを、純関数の部品で確かめる
const vers = [{ no: '26-30792', eda: 0, ver: 1, date: '2026-12-08', size: '50kg', qty: 60 }, { no: '26-30792', eda: 0, ver: 2, date: '2026-12-08', size: '50kg', qty: 60 }];
let left = sb.shpd_onDate_(ix3, '26-30792', 0, '2026-12-08', '50kg');
const marks = vers.map((o) => { if (left >= o.qty) { left -= o.qty; return true; } return false; });
chk('★一覧表100本・版が60本×2 → 1枚目だけ出荷済み', marks.join() === 'true,false', marks);

console.log('■ 読む一覧表を選ぶ（12/13 ◆容器種類別に残った一覧表も）');
{
  const F = (id, name) => ({ id, name, modifiedTime: '2026-12-12T12:40:27Z' });
  const got = sb.shpd_pickFiles_([
    { src: 'チェック済', files: [F('c8', '26.12.08_作業指示一覧表.pdf'), F('c2', '26.12.02_作業指示一覧表.pdf')] },
    { src: '出荷日超過', files: [F('o2', '26.12.02_作業指示一覧表.pdf'), F('oX', '26.12.11_26-30512-0(1)_味覺糖.pdf')] },
    { src: 'チェック前', pastOnly: true, files: [F('p1', '26.12.01_作業指示一覧表.pdf'), F('p11', '26.12.11_作業指示一覧表.pdf'),
      F('p13', '26.12.13_作業指示一覧表.pdf'), F('p14', '26.12.14_作業指示一覧表.pdf'), F('pOld', '26.09.30_作業指示一覧表.pdf')] },
  ], '2026-10-01', '2026-12-13');
  chk('★チェック前のフォルダの、出荷日が過ぎた一覧表（12/1・12/11）も読む・今日と先の日は読まない',
    got.map((x) => x.f.id).join() === 'p11,c8,c2,p1', got.map((x) => x.f.id));
  chk('★同じ名前はチェック済を優先・一覧表でないPDFと古い月は読まない', got.find((x) => x.date === '2026-12-02').src === 'チェック済' && !got.some((x) => x.f.id === 'oX' || x.f.id === 'pOld'));
}

console.log('■ 入力シートの「出荷数」で補う（12/29「これ出荷できてないの？」）');
{
  const HEAD = [['入力用マスター'], [''], [''], ['日付', 'O No', '品名（自動表示）', '依頼No', 'マーク板No', '容器記号番号', '作業項目', '数量']];
  const L = (d, no, item, q, name) => [d, '165', name || '新軽量47L(20kg)LPガス容器', no, '1', 'HXR', item, q];
  const vals = HEAD.concat([L('2026/12/25', '26-10905-0-1', '出荷数', '40'), L('2026/12/25', '26-10905-0-1', 'Wチェック', '40'),
    L('2026/12/25', '26-30852-0-1', '出荷数', '1,000'), L('2026/12/25', '26-11138--0-1', '出荷数', '5'), L('2026/12/25', 'No Mark Total', '出荷数', '3'),
    L('2026/12/30', '26-99999-0-1', '出荷数', '9'), L('2026/9/30', '26-88888-0-1', '出荷数', '9')]);
  const rs = sb.shpd_inputRows_(vals, '2026-10-01', '2026-12-29');
  chk('★「出荷数」の行だけ・今日より先と古い月は読まない・「1,000」も読む', rs.map((r) => r.no + ':' + r.qty).join() === '26-10905:40,26-30852:1000,26-11138:5' && rs[0].date === '2026-12-25' && rs[0].size === '20kg', rs);
  let threw = false; try { sb.shpd_inputRows_([['x']], '2026-10-01', '2026-12-29'); } catch (e) { threw = true; }
  chk('見出しが見つからなければエラー（黙って0件にしない）', threw);

  const list = (date, rows2) => ({ date, name: 'x', rows: rows2.map((r, i) => ({ no: r[0], eda: '0', line: String(i + 1), qty: r[1], from: 'HXR' + (i + 1) + '01', to: 'HXR' + (i + 1) + '50', item: '', size: r[2] || '20kg' })) });
  const inp = (date, no, qty, size) => ({ date, no, eda: '0', size: size || '20kg', qty });
  let ix = sb.shpd_index_([]);
  chk('★一覧表が無い日は入力シートで出荷済み', sb.shpd_supplement_(ix, [inp('2026-12-25', '26-10905', 40)], 7) === 40 && sb.shpd_state_(ix, '26-10905', 0, 40, '20kg').済 === true && sb.shpd_state_(ix, '26-10905', 0, 40, '20kg').日 === '2026-12-25');
  ix = sb.shpd_index_([list('2026-12-24', [['26-1', 60], ['26-1', 40]])]);
  chk('★一覧表と入力の両方にあっても二重に数えない（分けて入力していても）', sb.shpd_supplement_(ix, [inp('2026-12-24', '26-1', 30), inp('2026-12-24', '26-1', 70)], 7) === 0 && ix['26-1-0'].本数 === 100);
  ix = sb.shpd_index_([list('2026-12-24', [['26-1', 100]])]);
  chk('★入力の日が1日ずれていても二重に数えない', sb.shpd_supplement_(ix, [inp('2026-12-25', '26-1', 100)], 7) === 0 && ix['26-1-0'].本数 === 100);
  ix = sb.shpd_index_([list('2026-11-25', [['26-1', 200]])]);
  chk('★分納：11/25 は一覧表、12/20 は入力だけ → 12/20 も出荷済み', sb.shpd_supplement_(ix, [inp('2026-12-20', '26-1', 200)], 7) === 200 && ix['26-1-0'].本数 === 400);
  ix = sb.shpd_index_([list('2026-12-24', [['26-1', 60]])]);
  chk('一覧表に60本・入力に100本 → 足りない40本だけ足す', sb.shpd_supplement_(ix, [inp('2026-12-24', '26-1', 100)], 7) === 40 && sb.shpd_state_(ix, '26-1', 0, 100, '20kg').済 === true);
  chk('★その日の一覧表の本数（配車表との突き合わせ）には、入力の分を入れない', sb.shpd_onDate_(ix, '26-1', 0, '2026-12-24', '20kg') === 60);
  ix = sb.shpd_index_([list('2026-12-24', [['26-1', 50, '50kg']])]);
  chk('サイズちがいは別に数える', sb.shpd_supplement_(ix, [inp('2026-12-24', '26-1', 50, '20kg')], 7) === 50);
}

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
