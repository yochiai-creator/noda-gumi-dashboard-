// 「今日」の画面（12/5 落合さん「もっと分かりやすく簡単で完成度の高いアプリにして」）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, isFinite, Boolean, Error };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_hold.js', 'utf8'), sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_home.js', 'utf8'), sb);

console.log('■ 気をつけること');
const ready = { sizes: [{ size: '50kg', 不足: 300, 不足の日: '2026-12-12', 判定: '生産で間に合う見込み' }, { size: '20kg', 不足: 0 }, { size: '30kg', 不足: 40, 不足の日: '2026-12-08', 判定: '足りない' }],
  orders: [{ 依頼No: '26-1', 保留: 50, 未受検: 0 }, { 依頼No: '26-2', 保留: 0, 未受検: 30 }, { 依頼No: '26-3', 保留: 0, 未受検: 0 }] };
const watch = { counts: { 過ぎた: 3, 過ぎた本数: 260, 過ぎた不足: 1 } };
const lots = sb.home_lots_([{ 状態: '受検済', 本数: 100, 保留: '品質不良' }, { 状態: '受検済', 本数: 99, 保留: '品質不良' }, { 状態: '未受検', 本数: 100 }, { 状態: '受検済', 本数: 80 }, { 状態: '出荷済', 本数: 100, 保留: 'x' }]);
chk('ロットの数（保留・未受検・受検済。出荷済は数えない）', lots.保留件数 === 2 && lots.保留本数 === 199 && lots.未受検本数 === 100 && lots.受検済本数 === 80, lots);
const al = sb.home_alerts_(ready, watch, lots);
chk('★赤（急ぐもの）が先、飛び先のタブ付き', al.map((a) => a.level + ':' + a.go).join() === 'red:orders,red:ship,red:ship,amber:ship,amber:ship,info:yardcap', al.map((a) => a.level + ':' + a.go));
chk('★文：希望日を過ぎた注文・在庫が足りない・保留・未受検', al[0].text === '希望日を過ぎて、まだ出ていない注文 3件（260本）・うち引当が足りない 1件' && al[1].text === '30kg の在庫が 12/8から 40本 足りない' &&
  al[2].text === '指図書の容器に保留が混ざっている 1件（差し替えが要る）' && al[3].text === '50kg の在庫が 12/12から 300本 足りない（生産で間に合う見込み）' &&
  al[4].text === '指図書の容器に未受検がある 1件（受検が要る）' && al[5].text === '保留のロット 2件・199本', al.map((a) => a.text));
chk('何も無ければ空', sb.home_alerts_({ sizes: [], orders: [] }, { counts: {} }, { 保留本数: 0 }).length === 0 && sb.home_alerts_(null, null, null).length === 0);
const sh = sb.home_ship_({ days: [{ past: true, label: '12/4' }, { today: true, label: '12/5', weekday: '金', date: '2026-12-05', qty: 300, pendingQty: 100, count: 3 }, { label: '12/8', weekday: '月', qty: 500, pendingQty: 0, count: 4 }] });
chk('出荷：今日と次の出荷日', sh.today.本数 === 300 && sh.today.まだ === 100 && sh.next.label === '12/8' && sh.next.本数 === 500, sh);

console.log('■ 同じ容器番号に指図書が2つ（12/16）');
{
  const cf = [{ prefix: 'HEP', size: '50kg', a: 93293, b: 93294, 本数: 2, orders: [{ no: '26-70496', date: '2026-12-16' }, { no: '26-70495', date: '2026-12-17' }] }];
  const a = sb.home_conflictAlert_(cf);
  chk('★赤で入込場へ飛ぶ', a && a.level === 'red' && a.go === 'yard' && a.key === 'dupcno', a);
  chk('★文：番号と2つの依頼No・出荷日', a && a.text === '同じ容器番号に指図書が2つ 1件（HEP93293〜93294：26-70496（12/16）と26-70495（12/17））', a && a.text);
  const many = sb.home_conflictAlert_([cf[0], cf[0], Object.assign({}, cf[0], { a: 1, b: 1 })]);
  chk('3件以上は2件まで出して「ほか」', /ほか）$/.test(many.text) && many.text.indexOf('3件') > 0, many.text);
  chk('1本だけなら「〜」なし', sb.home_conflictAlert_([Object.assign({}, cf[0], { b: 93293 })]).text.indexOf('HEP93293：') > 0);
  chk('無ければ null', sb.home_conflictAlert_([]) === null && sb.home_conflictAlert_(null) === null);
}

(async () => {
  const data = {}; Object.keys(REPLY).forEach((kk) => { data[kk] = REPLY[kk](); });
  const reply = JSON.parse(JSON.stringify({ error: null, at: '2026-12-05 08:40', ship: sh, arm: { label: '12/7', weekday: '月', 台数: 21 }, lots, alerts: al, notes: [] }));
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, reply }) => {
    window.__calls = [];
    const H = { getHomeSummary: (f) => { window.__calls.push(f); return reply; } };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const res = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(res); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, reply });
  fs.writeFileSync(SP + '/home_page.html', html);
  await page.goto('file://' + SP + '/home_page.html');
  await page.waitForTimeout(1800);
  console.log('■ 画面');
  const t = await page.evaluate(() => document.body.innerText);
  chk('★開いたら「今日」（見出しと最初のタブ）', /^今日/.test(await page.evaluate(() => document.querySelector('h1').textContent)) && await page.locator('[data-home]').count() === 1, t.slice(0, 120));
  chk('★KPI：今日の出荷・まだ・次の出荷日・気をつけること', /今日の出荷\s+300\s+本/.test(t) && /今日でまだのもの\s+100\s+本/.test(t) && /次の出荷日 12\/8\s+500\s+本/.test(t) && /気をつけること\s+6\s+件/.test(t), t.slice(0, 400));
  chk('★気をつけることの行', /希望日を過ぎて、まだ出ていない注文 3件（260本）・うち引当が足りない 1件\s+受注で見る/.test(t) && /30kg の在庫が 12\/8から 40本 足りない/.test(t), t);
  chk('出荷：今日 300本（まだ100本）・次の出荷日・アーム・生産', /今日　12\/5\(金\)\s+300\s+本\s+まだ 100本/.test(t) && /次の出荷日　12\/8\(月\)\s+500\s+本\s+準備できています/.test(t) && /次の出荷 12\/7\(月\) 21台/.test(t) && /未受検 100本・受検済 80本/.test(t), t);
  chk('番号で調べるもある', await page.locator('[data-home] [data-trace]').count() === 1);
  chk('開発者向けの注意書きは出さない', !/GAS環境で開くと/.test(t));
  await page.click('[data-home-go="orders"]');
  await page.waitForTimeout(500);
  chk('★タップでくわしいタブへ', /^受注/.test(await page.evaluate(() => document.querySelector('h1').textContent)));
  await page.locator('button', { hasText: '今日' }).first().click();
  await page.waitForTimeout(300);
  // 12/8 タブの中の切り替え：「今日」から飛ぶと、その切り替えが開く
  if (await page.locator('[data-home-go="arm"]').count()) {
    await page.click('[data-home-go="arm"]'); await page.waitForTimeout(400);
    chk('★アームの行 → 出荷タブの「アーム」', /^出荷/.test(await page.evaluate(() => document.querySelector('h1').textContent)) && await page.locator('[data-sub="arm"][aria-pressed="true"]').count() === 1);
    await page.locator('[data-tab="home"]').click(); await page.waitForTimeout(300);
  } else chk('★アームの行がある', false);
  await page.locator('[data-tab="ship"]').click(); await page.waitForTimeout(300);
  await page.locator('[data-tab="home"]').click(); await page.waitForTimeout(300);
  await page.locator('[data-tab="ship"]').click(); await page.waitForTimeout(300);
  chk('★切り替えは覚えておく（出荷に戻ってもアームのまま）', await page.locator('[data-sub="arm"][aria-pressed="true"]').count() === 1);
  await page.locator('[data-tab="home"]').click(); await page.waitForTimeout(300);
  await page.click('[data-home-reload]'); await page.waitForTimeout(200);
  const calls = await page.evaluate(() => window.__calls);
  chk('読み直すは force', calls[calls.length - 1] === true, calls);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.screenshot({ path: SP + '/home.png', fullPage: true });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
