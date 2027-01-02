// 基幹との突き合わせ（12/2 落合さん「受注・在庫・出荷システムにしたい」→ 在庫から）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 500) : '')); } };

const sb = { Logger: { log() {} }, Object, JSON, Number, String, Math, isFinite };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_hold.js', 'utf8'), sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_stock_recon.js', 'utf8'), sb);

// 12/1 の在庫照会CSV と同じ形（倉庫,営業拠点,O.No.,O.No.,分類,分類,刻印月,容器番号,容器番号,本社出荷日,実在庫数,引当済数,引当可能数,仕様,バルブ,ソート）
const H = ['倉庫', '営業拠点', 'O.No.', 'O.No.', '分類', '分類', '刻印月', '容器 番号', '容器 番号', '本社出荷日', '実在庫数', '引当済数', '引当可能数', '仕様', 'バルブ', '刻印月ソート用'];
const R = (cls, km, a, b, n, sp) => ['本社', '本社', '', '', '', cls, "'" + km, a, b, '', '', '', String(n), sp, '', ''];
const CSV = [H,
  R('２０Ｋ　ＬＰＧ容器（直付）', '26/11', 'HXR14501', 'HXR14700', 200, '底黒'),
  R('２０Ｋ　ＬＰＧ容器（直付）', '26/11', 'HXR15201', 'HXR15211', 11, '小口用'),
  R('２０Ｋ　ＬＰＧ容器（三部）', '26/10', 'HHF96501', 'HHF96600', 100, '仮予約（九州）'),
  R('５０Ｋ　ＬＰＧ容器', '26/11', 'HEP83584', 'HEP83585', 2, '小口用'),
  R('５０Ｋ　ＬＰＧ容器', '26/11', 'HEP83600', 'HEP83600', 1, '小口用'),
  R('３０Ｋ　ＬＰＧ容器', '26/11', 'HBB79867', 'HBB79900', 34, '"−−−"'),
  R('８Ｋ　ＬＰＧ容器', '26/10', 'HXU80395', 'HXU80395', 1, '仮予約（関西）'),
  R('５０Ｋ　ＬＰＧ容器', '26/11', 'HEP84611', 'HEP84611', 0, '')];
console.log('■ CSVを読む');
const k = sb.recon_kikanRows_(CSV);
chk('★20kg・50kg・30kg だけ（8kg と 0本の行は飛ばす）', k.length === 6 && k.every((x) => /^(20|30|50)kg$/.test(x.size)), k);
chk('番号の頭・桁・仕様（「−−−」は空）', k[0].pre === 'HXR' && k[0].a === 14501 && k[0].w === 5 && k[0].仕様 === '底黒' && k[5].仕様 === '' && k[5].刻印月 === '26/11', k[5]);

const L = (id, pre, a, b, st, no, nm, rest, size) => ({ ロットID: id, サイズ: size || (pre === 'HEP' ? '50kg' : pre === 'HBB' ? '30kg' : '20kg'), 容器接頭辞: pre, 容器No開始: a, 容器No終了: b, 状態: st, 置場番号: no || '', 置場名: nm || '', 生産日: '2026-11-21', 残りの番号: rest || '' });
const lots = [
  L('L1', 'HXR', '14501', '14572', '未受検', '15', '風呂場跡'),
  L('L2', 'HXR', '14573', '14600', '未受検', '18', '集会場'),
  L('L3', 'HXR', '09301', '09372', '受検済', '', '', '09301-09360'),
  L('L4', 'HXR', '15201', '15272', '出荷済', '', '', '-'),
  L('L5', 'HEP', '83001', '83600', '入庫済', '12', '事務所', '83584-83600'),
  L('L6', 'HBB', '79801', '79900', '受検済', '1', '駐車場'),
  L('L7', 'HHF', '96501', '96600', '取消')];
console.log('■ 突き合わせ');
const r = sb.recon_compare_(k, lots);
const S = (s) => r.find((x) => x.size === s);
const s20 = S('20kg'), s50 = S('50kg'), s30 = S('30kg');
chk('★20kg：基幹 311・アプリ 160・一致 100（HXR14501〜14600）', s20.基幹 === 311 && s20.アプリ === 160 && s20.一致 === 100, s20);
chk('★基幹だけ：HXR14601〜14700（ロット無し）・HXR15201〜15211（出荷済）・HHF96501〜96600（取消）', JSON.stringify(s20.lists.基幹だけ.map((x) => x.pre + x.a + '-' + x.b + ':' + x.アプリ)) === JSON.stringify(['HHF96501-96600:取消（L7）', 'HXR14601-14700:ロット無し', 'HXR15201-15211:出荷済（L4）']), s20.lists.基幹だけ);
chk('★アプリだけ：残りの番号で比べる（HXR09301〜09360 60本・置場なし）', s20.アプリだけ === 60 && s20.lists.アプリだけ[0].a === '09301' && s20.lists.アプリだけ[0].b === '09360' && s20.lists.アプリだけ[0].置場 === '置場なし', s20.lists.アプリだけ);
chk('★底黒：両方にあるが基幹では底黒（満タンのL1は 15、バラのL2は 18 に分かれる）', s20.底黒 === 100 && s20.lists.底黒.length === 2 && s20.lists.底黒[0].置場 === '15 風呂場跡' && s20.lists.底黒[1].ロットID === 'L2', s20.lists.底黒);
chk('★50kg：残りの番号 83584〜83600 のうち基幹にあるのは3本、アプリだけ14本', s50.一致 === 3 && s50.アプリだけ === 14 && s50.lists.アプリだけ.map((x) => x.a + '-' + x.b).join() === '83586-83599', s50.lists.アプリだけ);
chk('30kg：HBB79867〜79900 一致、79801〜79866 はアプリだけ', s30.一致 === 34 && s30.アプリだけ === 66);
{
  // ★ 12/2 引当（指図書が出て出荷日前）は基幹の引当可能数に入らないので、アプリも外す
  const lr = Object.assign(L('R1', 'HXR', '14501', '14600', '受検済', '15', '風呂場跡'), { 引当本数: 60, 引当の番号: '14501-14560', 引当の依頼: '26-30797（12/04）' });
  const rr = sb.recon_compare_(sb.recon_kikanRows_(CSV), [lr]).find((x) => x.size === '20kg');
  chk('★引当の番号は比べる在庫から外す（アプリ 40本・引当 60本）', rr.アプリ === 40 && rr.引当 === 60 && rr.一致 === 40, rr);
  chk('★基幹にあってアプリは引当なら、基幹だけに「引当（依頼）」', rr.lists.基幹だけ.some((x) => x.a === '14501' && x.b === '14560' && x.アプリ === '引当（26-30797（12/04））'), rr.lists.基幹だけ);
}
{
  // ★ 12/3 入込場に入っただけ（指図書では出ていない）の番号は在庫として比べる。CSVの日以降の生産は「新しい」
  const ly = Object.assign(L('Y1', 'HXR', '15201', '15272', '受検済', '15', '風呂場跡', '-'), {});
  const ln = Object.assign(L('N1', 'HEP', '90001', '90100', '未受検', '8', '大型製缶'), { 生産日: '2026-12-02' });
  const ry = sb.recon_compare_(sb.recon_kikanRows_(CSV), [ly, ln], { shipped: [{ prefix: 'HXR', a: 15201, b: 15205 }], csvDay: '2026-12-02' });
  const y20 = ry.find((x) => x.size === '20kg'), y50 = ry.find((x) => x.size === '50kg');
  chk('★入込場の番号（HXR15206〜15211）は一致、指図書で出た 15201〜15205 は基幹だけ（指図書で出荷）', y20.一致 === 6 && y20.lists.基幹だけ.some((x) => x.a === '15201' && x.b === '15205' && /指図書で出荷/.test(x.アプリ)), y20.lists.基幹だけ);
  chk('★入込場にあって基幹に無い番号は「入込場」（食い違いに数えない）', y20.アプリだけ === 0 && y20.入込場 === 61 && y20.lists.入込場.some((x) => x.a === '15212' && x.置場 === '入込場'), y20);
  chk('★CSVの日以降に生産したロットは「新しい」（食い違いに数えない）', y50.新しい === 100 && y50.アプリだけ === 0 && y50.lists.新しい[0].ロットID === 'N1', y50);
}
{
  // ★ 12/3 保留（品質不良）は食い違いに数えず「保留」に出す
  const lh = Object.assign(L('H1', 'HEP', '84701', '84800', '受検済', '12', '事務所'), { 保留: '品質不良' });
  const rh = sb.recon_compare_(sb.recon_kikanRows_(CSV), [lh]).find((x) => x.size === '50kg');
  chk('★保留のロットは「保留」100本（アプリだけに数えない）', rh.保留 === 100 && rh.アプリだけ === 0 && rh.アプリ === 0 && rh.lists.保留[0].保留 === '品質不良' && rh.lists.保留[0].置場 === '12 事務所', rh);
}
{
  // 1/2 50kg「基幹だけ 811本」：CSVのあとに出た指図書・基幹で解けた保留・もう指図書が出た保留 を分ける
  const row = (a, b) => ['本社', '本社', '168', '', '012', '５０Ｋ　ＬＰＧ容器', "'26/11", a, b, '', '', '', String(+b.slice(3) - +a.slice(3) + 1), '－－－', '浜井', ''];
  const K = sb.recon_kikanRows_([[], row('HEP85601', 'HEP85610'), row('HER14801', 'HER14850')]);
  const L = [{ ロットID: 'H', サイズ: '50kg', 容器接頭辞: 'HEP', 容器No開始: '85501', 容器No終了: '85650', 状態: '受検済', 保留: '品質不良', 生産日: '2026-11-19' },
             { ロットID: 'N', サイズ: '50kg', 容器接頭辞: 'HER', 容器No開始: '14801', 容器No終了: '14900', 状態: '受検済', 引当の番号: '14801-14850', 引当の依頼: '26-1', 生産日: '2026-12-22' }];
  const iss = [{ prefix: 'HER', a: 14801, b: 14850, no: '26-11273', date: '2027-01-08', proc: '2026-12-29' }, { prefix: 'HEP', a: 85501, b: 85540, no: '26-61230', date: '2026-12-28', proc: '2026-12-22' }, { prefix: 'HEP', a: 85541, b: 85550, no: '26-61255', date: '2027-01-05', proc: '2026-12-24' }];
  const z = sb.recon_compare_(K, L, { shipped: [iss[1]], issued: iss, csvDay: '2026-12-28' }).find((x) => x.size === '50kg');
  chk('★CSVのあとに指図書が出た番号は「あとで引当」（食い違いに数えない）', z.あとで引当 === 50 && z.基幹だけ === 0 && /26-11273（出荷 01\/08）/.test(z.lists.あとで引当[0].アプリ), z);
  chk('★基幹で引き当てできる保留は「保留解除」', z.保留解除 === 10 && z.lists.保留解除[0].a === '85601' && /保留（品質不良・H）/.test(z.lists.保留解除[0].アプリ), z.lists.保留解除);
  chk('★保留の本数に、もう指図書が出た番号を入れない（出荷前の10本は引当に）', z.保留 === 90 && z.引当 === 60, [z.保留, z.引当]);
  chk('指図書が読めないときは今までどおり', sb.recon_compare_(K, L, { csvDay: '2026-12-28' }).find((x) => x.size === '50kg').保留 === 140);
}
chk('空でも落ちない', sb.recon_compare_([], []).length === 3 && sb.recon_compare_(null, null)[0].基幹 === 0);

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = { error: null, file: '容器在庫照会(26.12.1E)分.csv', at: '2026-12-02 09:00', sizes: JSON.parse(JSON.stringify(r)) };
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getStockRecon: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/recon_page.html', html);
  await page.goto('file://' + SP + '/recon_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"stock"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="kikan"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.waitForTimeout(800);
  console.log('■ 画面');
  chk('★ヤード・現場に「基幹との突き合わせ」（開くまで読まない）', await page.locator('[data-stock-recon]').count() === 1 && (await page.evaluate(() => window.__calls.length)) === 0);
  await page.locator('[data-stock-recon] button').first().click();
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('[data-stock-recon]').innerText);
  chk('★サイズごとに 基幹・アプリ・一致、食い違いの本数', /20kg\s+基幹 311本・アプリ 160本\s+一致 100本/.test(t) && /基幹だけ 211本/.test(t) && /アプリだけ 60本/.test(t) && /底黒 100本/.test(t), t);
  await page.click('[data-recon-cat="20kg|基幹だけ"]'); await page.waitForTimeout(200);
  const t2 = await page.evaluate(() => document.querySelector('[data-recon-list="20kg|基幹だけ"]').innerText);
  chk('★タップで番号の一覧（HXR14601〜14700 100本 底黒・刻印26/11・アプリ：ロット無し）', /HXR14601〜14700\s+100本\s+底黒・刻印26\/11・アプリ：ロット無し/.test(t2), t2);
  await page.click('[data-recon-cat="50kg|アプリだけ"]'); await page.waitForTimeout(200);
  const t3 = await page.evaluate(() => document.querySelector('[data-recon-list="50kg|アプリだけ"]').innerText);
  chk('アプリだけは 状態・置場・ロット', /HEP83586〜83599\s+14本\s+入庫済・12 事務所・L5/.test(t3), t3);
  await page.click('[data-recon-reload]'); await page.waitForTimeout(200);
  chk('読み直すは force', JSON.stringify(await page.evaluate(() => window.__calls)) === '[false,true]');
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.evaluate(() => document.querySelector('[data-stock-recon]').scrollIntoView());
  await page.screenshot({ path: SP + '/stock_recon.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
