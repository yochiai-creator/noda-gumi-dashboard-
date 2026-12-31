// 受注 → 引当 → 指図書（試作。12/30 落合さん「一連で出来る様にしたい」）のテスト
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const mk = require('./flow_env.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-'));
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };
const F = new Function(fs.readFileSync(__dirname + '/../gas/flow_page.html', 'utf8').match(/<script id="flow-core">([\s\S]*?)<\/script>/)[1] + ';return FLOW;')();
const NAME50 = '新軽量２型　１１８Ｌ（５０ｋｇ）ＬＰガス容器';
/* 計画表の1ページの文字（位置は本物の 26.12.28 と同じ） */
const P = (date, orders) => [[465.8, 785.4, '受注出荷計画表（容器）'], [37, 781.4, '出荷希望日：'], [122.5, 781.4, date], [994.6, 783, '26/12/29 07:34']].concat(...orders.map((o, i) => { const y = 720.5 - i * 40, y2 = y - 15.7;
  return [[37.7, y, o.no.slice(0, 2)], [48.2, y, '- ' + o.no.slice(3) + ' -'], [90.9, y, '0'], [113.5, y, o.ono || '26-168'], [181, y, o.name || NAME50], [506.8, y, String(o.qty)], [547.6, y, String(o.asg || 0)], [559, y, o.dest], [671.5, y, o.addr || '京都府亀岡市千代川町'], [784, y, '有'], [829, y, 'ﾊﾞｰｺｰﾄﾞ：自社製'], [1085.5, y, '26/12/10'], [1131.6, y, '●'],
    [55, y2, o.mark || '17192'], [181, y2, o.spec || '－－－'], [293.5, y2, '－－－'], [406, y2, '－－－'], [518.5, y2, '－－－'], [631, y2, o.time || ''], [743.5, y2, '－－－'], [856, y2, '－－－'], [968.5, y2, '整理番号　無し'], [1080, y2, '27/01/08 (金)']]; }));
const HEAD = ['倉庫', '営業拠点', 'O.No.', 'O.No.', '分類', '分類', '刻印月', '容器 番号', '容器 番号', '本社出荷日', '実在庫数', '引当済数', '引当可能数', '仕様', 'バルブ', 'ソート'];
const C = (type, a, b, spec, km) => ['本社', '本社', type, '', '012', '', "'" + (km || '26/12'), a, b, '', '', '', String(Number(b.slice(3)) - Number(a.slice(3)) + 1), spec || '－－－', '浜井', ''];
const CSV = [HEAD, C('168', 'HER14781', 'HER14799'), C('168', 'HER15201', 'HER15283'), C('168', 'HER15285', 'HER15290'), C('168', 'HER15292', 'HER15719'), C('168', 'HER12823', 'HER12876', '底黒'), C('165', 'HXR25201', 'HXR25300')];

console.log('■ 計画表を読む');
{
  const L = F.parsePlan([P('27/01/05', [{ no: '26-11238', qty: 150, dest: 'エネアーク関西　亀岡', time: '1月中　着希望' }, { no: '26-61277', qty: 30, asg: 30, dest: '白石', ono: '26-165-0G', name: '新軽量４７Ｌ（２０ｋｇ）ＬＰガス容器', spec: '底黒' }, { no: '26-20387', qty: 1, dest: '山陰酸素', name: 'バルク貯槽' }])]);
  chk('容器の注文だけ・希望日', L.length === 2 && L.every((o) => o.date === '2027-01-05'), L);
  chk('★2行目のマーク板No・時間指定・整理No・着日を列で分ける', L[0].mark === '17192' && L[0].time === '1月中 着希望' && L[0].seiri === '整理番号 無し' && L[0].arrive === '27/01/08 (金)' && L[0].spec === '', L[0]);
  chk('品目・サイズ・本数・引当・仕様', L[0].type === '168' && L[0].size === '50kg' && L[0].qty === 150 && L[1].type === '165' && L[1].asg === 30 && L[1].spec === '底黒' && L[1].note === 'バーコード:自社製', L[1]);
}

console.log('■ 番号の候補');
{
  const env = mk({ csv: CSV }), rows = env.c.flow_stockRows_(CSV), rs = F.runs(rows, '168', [''], [['HER', 15201, 15240]]);
  chk('★仕様・品目・指図書の出た番号を除いた続き番号', F.text(rs) === 'HER14781〜14799,HER15241〜15283,HER15285〜15290,HER15292〜15719' && rs[0].valve === '浜井', F.text(rs));
  chk('底黒は別', F.text(F.runs(rows, '168', ['底黒'], [])) === 'HER12823〜12876');
  let c = F.candidates(rs, 50, [{ p: 'HER', b: 15240, no: '26-61282' }]);
  chk('★いちばん上は「すぐ前の引当の続き」。欠番で枚数を分ける', /前の引当（26-61282）の続き・3枚/.test(c[0].why) && F.text(c[0].spans) === 'HER15241〜15283,HER15285〜15290,HER15292' && c[0].n === 50, c[0]);
  chk('★ほかに、続きで取れる候補も出す', c.some((x) => F.text(x.spans) === 'HER15301〜15350') && c.every((x) => x.n === 50), c.map((x) => F.text(x.spans)));
  c = F.candidates(rs, 6, []); chk('少ない本数は半端をちょうど使い切る', F.text(c[0].spans) === 'HER15285〜15290' && /ちょうど/.test(c[0].why), c);
  c = F.candidates(F.runs(rows, '165', [''], []), 130, []); chk('★足りなければ、ある分だけと書く', c.length === 1 && c[0].n === 100 && /30本 足りない/.test(c[0].why), c);
  chk('前の番号がずっと離れていれば「続き」にしない', !F.candidates(rs, 10, [{ p: 'HER', b: 9000, no: 'x' }]).some((x) => /続き・|の続き/.test(x.why)));
  chk('番号を手で入れる（全角でも）・無い番号は断る', F.text(F.fromStart(rs, 'ｈｅｒ15300', 10).spans) === 'HER15300〜15309' && /ありません/.test(F.fromStart(rs, 'HER15284', 1).error) && /入れてください/.test(F.fromStart(rs, '123', 1).error));
  chk('★グループNo（本物：14251→143、82678〜82800→827 〜 828）', F.group(14251) === 143 && F.group(14300) === 143 && F.groupText({ a: 82678, b: 82800 }) === '827 〜 828');
  chk('整理Noの続き', F.seiri('S0911', 19) === 'S0930' && F.seiri('', 3) === '');
  const g = env.c.flow_lasts_([{ prefix: 'HXR', a: 5, b: 9, no: 'A', at: '2026-12-28 12:48:41' }, { prefix: 'HXR', a: 1, b: 4, no: 'A', at: '2026-12-28 12:49:00' }, { prefix: 'HER', a: 1, b: 2, no: 'B', at: '2026-12-28 12:50:00' }, { prefix: 'HER', a: 8, b: 9, no: 'C', at: '2026-12-29 1:02:00' }], 9);
  chk('★前の引当は、処理した順の新しいほうから（同じ束は先に取り込んだものがあと）', g.map((x) => x.no + x.b).join() === 'C9,A9,B2', g);
}

console.log('■ 引き当ての記録（試作専用のスプレッドシートだけ）');
{
  const env = mk({ csv: CSV, ranges: [{ prefix: 'HER', a: 15201, b: 15210, no: '26-11111', proc: '2026-12-29', at: '2026-12-29 16:00' }, { prefix: 'HER', a: 14781, b: 14782, no: '26-00001', proc: '2026-12-28', at: '2026-12-28 16:00' }] }), c = env.c;
  const v = (o) => Object.assign({ no: '26-11238', eda: 0, type: '168', qty: 50, dest: '亀岡', date: '2027-01-05', spans: 'HER15301〜15350' }, o);
  chk('開くだけでは何も作らない', c.getFlowBase().error === null && Object.keys(env.books).length === 0 && !env.props.FLOW_SS_ID);
  chk('★CSVの日より後の指図書だけ除く', JSON.stringify(c.flow_stock_().issued) === '[["HER",15201,15210,"26-11111"]]');
  let r = c.saveFlowAlloc(v());
  chk('★引き当てると記録が1行', r.ok && r.recs.length === 1 && r.recs[0].n === 50 && F.text(r.recs[0].spans) === 'HER15301〜15350' && r.recs[0].by === 'test@example.com' && env.books.SS1.s.rows.length === 2, r);
  chk('★同じ注文に2度は引き当てない', /もう引き当ててあります/.test(c.saveFlowAlloc(v({ spans: 'HER15401〜15450' })).error));
  chk('★ほかの注文に当てた番号は断る', /15350 はほかの注文（26-11238）/.test(c.saveFlowAlloc(v({ no: '26-2222', spans: 'HER15350〜15360' })).error));
  chk('★指図書の出た番号・在庫に無い番号・仕様の違う品目・多すぎは断る', /指図書が出ています（26-11111）/.test(c.saveFlowAlloc(v({ no: '26-3333', spans: 'HER15210〜15215' })).error) && /ありません/.test(c.saveFlowAlloc(v({ no: '26-3333', spans: 'HER15283〜15286' })).error)
    && /ありません/.test(c.saveFlowAlloc(v({ no: '26-3333', type: '165', spans: 'HER15401' })).error) && /より多く/.test(c.saveFlowAlloc(v({ no: '26-3333', spans: 'HER15401〜15451' })).error) && /2回/.test(c.saveFlowAlloc(v({ no: '26-3333', spans: 'HER15401〜15402,HER15402' })).error));
  chk('断ったものは残らない', env.books.SS1.s.rows.length === 2);
  env.st.lock = false; chk('ほかの人が書いている間は待ってもらう', /ほかの人/.test(c.saveFlowAlloc(v({ no: '26-4444', spans: 'HER15401' })).error)); env.st.lock = true;
  const id = r.recs[0].id; chk('おかしなPDFは受け取らない', c.saveFlowSheetPdf({ id, b64: 'AAAA' }).ok === false && env.saved.length === 0);
  r = c.cancelFlowAlloc(id); chk('★取り消しは印だけ（行は残る）・番号はまた使える', r.ok && r.recs.length === 0 && env.books.SS1.s.rows.length === 2 && env.books.SS1.s.rows[1][11] === '取消' && c.saveFlowAlloc(v({ no: '26-5555' })).ok);
  chk('★前の指図書：注文ごとに1枚・同じ依頼Noが先・取消は最後', c.flow_pickMarks_([{ id: 1, name: '出荷作業指図書_26.12.01_26-10001-0(1).pdf', modifiedTime: '3' }, { id: 2, name: '出荷作業指図書_26.12.01_26-10001-0(2).pdf', modifiedTime: '4' }, { id: 3, name: '出荷作業指図書_26.12.01_26-10002-0(1)【取消】.pdf', modifiedTime: '9' }, { id: 4, name: '出荷作業指図書_26.12.01_26-10003-0(1).pdf', modifiedTime: '1' }], 4, '26-10003').map((x) => x.id).join() === '4,2,3');
  c.getFlowMarks({ mark: "1' or name contains 'x", no: 'x' }); chk('★検索の言葉は数字だけ通す', env.st.queries.length === 0); c.getFlowMarks({ mark: '17192', no: '26-11238' }); chk('マーク板Noで全文を探す', /fullText contains '17192'/.test(env.st.queries[0]));
}

console.log('■ マーク注文の記録（12/31 落合さんの「容器マーク注文書」とつなぐ）');
{
  const env = mk({ csv: CSV }), c = env.c, J = JSON.stringify({ st: { size: '50' }, t: { tName: 'テスト' } }), v = (o) => Object.assign({ kind: '新規', name: 'テスト商店', co: 'テストガス', size: '50kg', forNo: '26-11238', data: J, fig: '/9j/AAAA' }, o);
  chk('開くだけでは何も作らない', c.getFlowMarkList().marks.length === 0 && Object.keys(env.books).length === 0);
  let r = c.saveFlowMark(v()), r2 = c.saveFlowMark(v({ name: '=HYPERLINK("x")', forNo: '' }));
  chk('★番号が順に付く・図とデータをフォルダに', r.ok && r.id === 'M-0001' && r2.id === 'M-0002' && env.saved.map((x) => x.n).join() === 'M-0001_1版_図.jpg,M-0001_1版.json,M-0002_1版_図.jpg,M-0002_1版.json', [r, r2]);
  chk('「=」で始まる名前を式にしない', env.books.SS1.all[0].rows[2][5].slice(0, 2) === "'=");
  r = c.saveFlowMark(v({ id: 'M-0001', name: 'テスト商店 本店', forNo: 'x' }));
  const L = c.getFlowMarkList().marks; chk('★直すと2版・前の版の行は残る・一覧は新しい版だけ・依頼Noは変わらない', r.ver === 2 && env.books.SS1.all[0].rows.length === 4 && L.length === 2 && L.find((m) => m.id === 'M-0001').name === 'テスト商店 本店' && L.find((m) => m.id === 'M-0001').no === '26-11238', L);
  chk('開き直せる・図を渡せる', JSON.parse(c.getFlowMark('M-0001').data).t.tName === 'テスト' && c.getFlowMarkFig('M-0001').ver === 2 && c.getFlowMark('M-0009').ok === false);
  chk('図やデータがおかしければ断る', !c.saveFlowMark(v({ fig: 'xx' })).ok && !c.saveFlowMark(v({ data: '{}' })).ok && !c.saveFlowMark(v({ id: 'M-0009' })).ok && env.books.SS1.all[0].rows.length === 4);
  chk('★引当の記録とは別のタブ（どちらが先でも）', c.saveFlowAlloc({ no: '26-7777', eda: 0, type: '168', qty: 1, spans: 'HER15301' }).ok && env.books.SS1.all.map((x) => x.nm).join() === 'マーク注文,引当');
  const pg = fs.readFileSync(__dirname + '/../gas/mark_page.html', 'utf8'), br = fs.readFileSync(__dirname + '/mark_bridge.js', 'utf8');
  chk('★写しは今のつなぎ部分で作ってある・GAS が読めない書き方が無い', pg.includes(br) && !/<!--/.test(pg) && (pg.match(/<\/script>/g) || []).length === 2);
}

(async () => {
  console.log('■ 画面（iPhoneの幅で、注文 → 引当 → 指図書まで通す）');
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const maker = await ctx.newPage(), esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pdfOf = async (w, h, items) => { await maker.setContent('<style>@page{margin:0}body{margin:0}span{position:absolute;white-space:pre;font:9px sans-serif;line-height:10px}</style>' + items.map((i) => `<span style="left:${i[0]}pt;top:${h - i[1]}pt">${esc(i[2])}</span>`).join('')); return maker.pdf({ width: w / 72 + 'in', height: h / 72 + 'in', printBackground: true }); };
  const plan = await pdfOf(1190, 842, P('27/01/05', [{ no: '26-11238', qty: 60, dest: 'エネアーク関西　亀岡' }, { no: '26-61277', qty: 30, asg: 30, dest: '白石', ono: '26-168-0G', spec: '底黒' }]));
  // 前の指図書：1枚目・対比表（縦の線がある）・別紙
  await maker.setContent('<style>@page{margin:0}body{margin:0}div{height:842pt;position:relative;page-break-after:always;overflow:hidden}div:last-child{page-break-after:auto}span,i{position:absolute}i{background:#000;width:1pt;top:160pt;height:600pt}</style><div><span style="left:100pt;top:500pt">マークの図</span></div><div><i style="left:35pt"></i><i style="left:97pt"></i><span style="left:40pt;top:200pt">HEP82678</span></div><div><span style="left:48pt;top:352pt;font:11pt sans-serif">・箱車は電気配線にひっかかる</span></div>');
  const old = await maker.pdf({ width: 595 / 72 + 'in', height: 842 / 72 + 'in', printBackground: true });
  const env = mk({ csv: CSV, plan, now: '2026-12-30T10:00:00+09:00', lots: [{ 状態: '受検済', 置場名: '集会場', 容器接頭辞: 'HER', 容器No開始: '15201', 容器No終了: '15400' }],
    ranges: [{ prefix: 'HER', a: 15201, b: 15240, no: '26-61282', proc: '2026-12-29', at: '2026-12-29 16:51:58' }], files: [{ id: 'OLD', name: '出荷作業指図書_26.11.25_26-10848-0(4).pdf', modifiedTime: '2026-11-17', buf: old }],
    ow: { all: [{ 依頼No: '26-11238', 枝番: '0', 新しい: true, 配車: [{ 日: '2027-01-05', 車: '10ｔ平 金田' }] }] } });
  const { page, errs } = await mk.open(ctx, env, TMP + '/flow.html');
  const text = () => page.evaluate(() => document.body.innerText);
  await page.waitForSelector('[data-order]', { timeout: 20000 });
  let t = await text();
  chk('★注文が希望日ごとに並ぶ（新しい・配車・基幹で引当済み）', /これから\s*2件/.test(t) && /1\/5（火）\s*2件・90本/.test(t) && /新しい/.test(t) && /配車 1\/5 10ｔ平 金田/.test(t) && /基幹で引当済み/.test(t), t);
  chk('試作で、今の仕事に影響しないと書く', /試作です。/.test(t));
  await page.fill('input[type=search]', '白石'); chk('探せる', await page.locator('[data-order]').count() === 1); await page.fill('input[type=search]', '');
  await page.click('[data-order="26-61277-0"]'); chk('★底黒の注文は、底黒の在庫から', /HER12823〜12852/.test(await text()), await text()); await page.click('[data-back]');
  await page.click('[data-order="26-11238-0"]'); t = await text();
  chk('★候補のいちばん上は前の引当の続き・置場つき', /HER15241〜15283、HER15285〜15290、HER15292〜15302\s+前の引当（26-61282）の続き・3枚に分ける/.test(t) && /集会場/.test(t), t);
  await page.fill('[data-manual]', 'HER15301'); await page.locator('[data-manual]').blur(); await page.waitForSelector('[data-manual-out]'); chk('番号を手で決められる', /HER15301〜15360（60本）/.test(await text()));
  await page.fill('[data-manual]', ''); await page.locator('[data-manual]').blur(); await page.click('[data-cand="0"]'); await page.click('[data-save]');
  await page.waitForSelector('[data-mark="26-10848"] canvas', { timeout: 15000 }); await page.waitForTimeout(300);
  chk('★前の指図書を選んだだけでは作れない（見比べた印がいる）', await page.locator('[data-make]').isDisabled());
  chk('★出荷先は前の指図書から写さない（同じマーク板でも行き先は違う）', !(await page.locator('[data-chk="copyTo"]').isChecked()) && await page.locator('[data-f="dest"]').inputValue() === 'エネアーク関西 亀岡');
  chk('★続き番号ごとに1枚＋対比表・別紙（3枚ずつ＝9ページ。12/31「別紙が付かない」）', /できあがり（9ページ/.test(await text()));
  t = await text();
  chk('★別紙は計画表の印から付く・中身が無いことを知らせる', await page.locator('[data-chk="annex"]').isChecked() && /別紙の内容は、計画表には載っていません/.test(t) && await page.locator('canvas.paper').count() === 3, t);
  chk('★前の別紙を見せるが、はじめから写しはしない（行き先が違うことがある）', await page.locator('[data-old-annex]').count() === 1 && !(await page.locator('[data-chk="copyNote"]').isChecked()));
  const ink = (n) => page.evaluate((k) => { const c = document.querySelectorAll('canvas.paper')[k], x = c.getContext('2d').getImageData(120, 975, 1300, 56).data; let d = 0; for (let i = 0; i < x.length; i += 4) if (x[i] < 110 && x[i + 1] < 110) d++; return d; }, n);
  const i0 = await ink(2); await page.click('[data-chk="copyNote"]'); const i1 = await ink(2); chk('★印を付けると前の内容が写り、知らせは消える', i1 > i0 + 300 && await page.locator('[data-annex-warn]').count() === 0, [i0, i1]);
  await page.click('[data-chk="copyNote"]'); await page.fill('[data-f="notes"]', '土曜日着OK'); await page.locator('[data-f="notes"]').blur(); await page.waitForTimeout(100); chk('手でも入れられる', await ink(2) > i0 + 100);
  await page.click('[data-chk="annex"]'); chk('別紙は外せる', /できあがり（6ページ/.test(await text())); await page.click('[data-chk="annex"]');
  await page.click('[data-chk="same"]'); await page.click('[data-make]'); await page.waitForSelector('[data-pdf]', { timeout: 20000 });
  chk('★PDFを専用フォルダに・記録にリンク', env.saved.length === 1 && env.saved[0].n === '【下書き】出荷作業指図書_27.01.05_26-11238-0.pdf' && env.st.folder === '指図書の下書き（試作）' && /SAVED1/.test(env.books.SS1.s.rows[1][14]), env.books.SS1.s.rows[1]);
  const lib = await page.evaluate(async (b64) => { const d = await window.pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) }).promise, p = await d.getPage(9), v = p.getViewport({ scale: .2 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < x.length; i += 4) if (x[i] < 200) dark++; return [d.numPages, Math.round(v.width / .2), Math.round(v.height / .2), dark]; }, env.saved[0].b.toString('base64'));
  chk('★できたPDFが開ける（A4・9ページ・中身あり）', lib[0] === 9 && lib[1] === 595 && lib[2] === 842 && lib[3] > 200, lib);
  await page.click('[data-back]'); chk('「指図書できた」に移る', /指図書できた\s*1件/.test(await text()) && /これから\s*1件/.test(await text()));
  await page.click('[data-tab="done"]'); await page.click('[data-order="26-11238-0"]'); await page.click('[data-cancel]'); chk('取り消しは2回押す', env.books.SS1.s.rows[1][11] === ''); await page.click('[data-cancel]'); await page.waitForSelector('[data-save]'); chk('取り消すと引当からやり直せる', env.books.SS1.s.rows[1][11] === '取消');
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); chk('390pxからはみ出さない', w[0] <= w[1], w);
  chk('画面のエラーなし', errs.length === 0, errs);
  console.log('■ マーク注文書 → 指図書');
  await ctx.route(/^https?:/, (x) => x.abort());
  const q = { for: '26-11238', size: '50kg', co: 'エネアーク関西 亀岡', qty: '60', plate: '17192' }, W = (pg, re) => pg.waitForFunction((s) => new RegExp(s).test(document.getElementById('msg').textContent), re, { timeout: 15000 });
  const mo = await mk.open(ctx, env, TMP + '/mark.html', 'mark_page.html', q), m = mo.page; await m.waitForFunction(() => /26-11238/.test(document.getElementById('orderNo').textContent));
  chk('★計画表の注文の内容が入る・見本の名前は入らない', await m.inputValue('#cCo') === 'エネアーク関西 亀岡' && await m.inputValue('#cQty') === '60' && await m.inputValue('#tPlate') === '17192' && await m.inputValue('#tName') === '');
  chk('claude.ai の中だけで動く「指図書から読み込む」は出さない', !(await m.locator('#imp').isVisible()));
  await m.click('#orderSave'); chk('名称が無ければ保存しない', /名称を書いてください/.test(await m.textContent('#msg')));
  await m.fill('#tName', '亀岡ガス'); await m.fill('#tSeiri', '506789'); await m.click('#orderSave'); await W(m, '保存しました');
  chk('★番号が付く', /M-0001（1版）/.test(await m.textContent('#msg')) && /直しています/.test(await m.textContent('#orderNo')), await m.textContent('#msg'));
  const dark = await m.evaluate(() => { const c = window.__markFigure(), g = c.getContext('2d'), n = (x, y, w, h) => { const d = g.getImageData(x, y, w, h).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 90) k++; return k; }; return [c.width, c.height, n(440, 460, 180, 520), n(1220, 700, 180, 280)]; });
  chk('★図：背面に字（指定色は黒で）・正面にはマークが無い', dark[0] === 1510 && dark[1] === 1152 && dark[2] > 1000 && dark[3] < 200, dark);
  await page.click('[data-mark-reload]').catch(() => {}); if (!(await page.locator('[data-save]').count())) chk('引当の画面', false); await page.click('[data-save]');
  await page.waitForFunction(() => window.__flow.marks !== 'load' && window.__flow.marks, null, { timeout: 15000 }); await page.waitForTimeout(400); await page.click('[data-mark-reload]');
  await page.waitForFunction(() => window.__flow.mark && window.__flow.mark.fig, null, { timeout: 15000 }); t = await text();
  chk('★この注文の注文書が選ばれ、商店名が入る・確かめるまで作れない', await page.inputValue('[data-f="shop"]') === '亀岡ガス' && await page.inputValue('[data-order-sel]') === 'M-0001' && await page.locator('[data-make]').isDisabled() && /マーク注文書の内容が、この注文の/.test(t));
  chk('★計画表と食い違う整理番号を知らせる', await page.locator('[data-seiri-ng]').count() === 1);
  chk('直すリンクはその注文書へ', /page=mark&id=M-0001$/.test(await page.getAttribute('[data-mark-for]', 'href')));
  await page.click('[data-chk="same"]'); await page.click('[data-make]'); await page.waitForSelector('[data-pdf]', { timeout: 20000 }); chk('★注文書の図で指図書ができる', /マーク注文書 M-0001（1版）/.test(env.books.SS1.s.rows[env.books.SS1.s.rows.length - 1][16]));
  const m2 = await mk.open(ctx, env, TMP + '/mark2.html', 'mark_page.html', { id: 'M-0001' }); await m2.page.waitForFunction(() => document.getElementById('tName').value === '亀岡ガス'); await m2.page.fill('#tName', '亀岡ガス 本店'); await m2.page.click('#orderSave'); await W(m2.page, '2版'); chk('開き直して直せる', /M-0001（2版）/.test(await m2.page.textContent('#msg')));
  await m2.page.click('#reset'); await m2.page.click('#reset'); chk('★最初から書いたら別の注文になる', /新しいマーク注文/.test(await m2.page.textContent('#orderNo')));
  chk('注文書の画面のエラーなし', mo.errs.length === 0 && m2.errs.length === 0 && errs.length === 0, [mo.errs, m2.errs, errs]);
  console.log('■ 点検で見つけた所（12/31「バグない？」）');
  const m3 = await mk.open(ctx, env, TMP + '/mark2.html', 'mark_page.html'); await m3.page.waitForTimeout(300);
  await m3.page.fill('#tName', '次のお客'); await m3.page.fill('#cCo', '次の得意先'); await m3.page.click('#orderSave'); await W(m3.page, '保存しました');
  await m3.page.reload(); await m3.page.waitForTimeout(400); chk('★保存したあと新しく開くと、前のお客さんの内容は残っていない', await m3.page.inputValue('#cCo') === '' && await m3.page.inputValue('#tName') !== '次のお客' && /新しいマーク注文/.test(await m3.page.textContent('#orderNo')), await m3.page.inputValue('#cCo'));
  await m3.page.fill('#tName', '書きかけ'); await m3.page.reload(); await m3.page.waitForTimeout(400); chk('★書きかけは残る', await m3.page.inputValue('#tName') === '書きかけ');
  const e3 = mk({ csv: CSV, plan, ranges: [{ prefix: 'HER', a: 15401, b: 15410, no: '26-99999', proc: '2026-12-29', at: '2026-12-29 16:00' }] });
  const put = (no, qty, spans, date) => e3.c.flow_sheet_(true).appendRow(['F' + no, '2026-12-28 10:00', 'a@b', no, '0', '168', 'ガス店', String(qty), date || '2027-01-05', spans, String(qty), '', '', '', '', '', '']);
  put('26-11238', 50, 'HER15401〜15450'); put('26-88888', 5, 'HER15501〜15505');
  const g = await mk.open(ctx, e3, TMP + '/gone.html'); await g.page.waitForSelector('[data-order]'); await g.page.click('[data-tab="alloc"]'); let gt = await g.page.evaluate(() => document.body.innerText);
  chk('★計画表から消えた注文の引当も出る', /計画表から消えました/.test(gt) && /26-88888/.test(gt) && await g.page.locator('[data-changed]').count() === 2, gt);
  await g.page.click('[data-order="26-11238-0"]'); gt = await g.page.evaluate(() => document.body.innerText); chk('★本数が変わった・番号が別の指図書に使われた、を知らせる', /50本 から 60本/.test(gt) && /別の指図書（26-99999）/.test(gt), gt.slice(0, 600)); await g.page.click('[data-back]');
  await g.page.click('[data-order="26-88888-0"]'); await g.page.click('[data-cancel]'); await g.page.click('[data-cancel]'); await g.page.waitForSelector('[data-tab]'); gt = await g.page.evaluate(() => document.body.innerText); chk('★取り消すと番号が空き、一覧に戻る', /引当を取り消しました/.test(gt) && !/26-88888/.test(gt) && e3.c.flow_readRecs_().length === 1 && g.errs.length === 0, [gt.slice(0, 200), g.errs]);
  const bad = await mk.open(ctx, mk({ csvErr: 'CSVが見つかりません', plan }), TMP + '/bad.html'); await bad.page.waitForSelector('[role=alert]'); chk('読めないときは理由と「もう一度読む」', /CSVが見つかりません/.test(await bad.page.evaluate(() => document.body.innerText)) && await bad.page.locator('button').count() === 1);
  await b.close(); fs.rmSync(TMP, { recursive: true });
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL ====='); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
