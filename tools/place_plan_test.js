// 置場の予定（11/19 落合さん「前もって置場の番号を指定できるようにしたい」）のテスト
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync(__dirname + '/preview.js', 'utf8');
const head = src.slice(0, src.indexOf('(async () => {'));
const { chromium, REPLY, html } = new Function('require', '__dirname', 'process', head + '; return { chromium, REPLY, html };')(require, __dirname, { argv: [] });
const SP = '/tmp/claude-0/-home-user-GAS-/302da6aa-62eb-5fdd-b3ab-d0a545e5e7fd/scratchpad';
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, Boolean, Error, Utilities: { formatDate: () => '2026-11-19 10:00' } };
vm.createContext(sb);
['noda_weight_log.js', 'noda_place_plan.js'].forEach((f) => vm.runInContext(fs.readFileSync(__dirname + '/../gas/' + f, 'utf8'), sb));

console.log('■ 置場の選び方');
const map = sb.plplan_mapFrom_([['いつも|20kg|満タン', "'15"], ['いつも|20kg|バラ', '18'], ['HXR10001|バラ', '11'], ['いつも|50kg|', '12'], ['', '9']]);
chk('シートを読む（頭の「\'」は取る・キーの無い行は飛ばす）', map['いつも|20kg|満タン'] === '15' && Object.keys(map).length === 4, map);
chk('★成績表ごとが先（HXR10001 のバラは 11）', sb.plplan_pick_(map, 'HXR10001', '20kg', 'バラ') === '11');
chk('★成績表ごとが無ければいつもの置場（HXR10001 の満タンは 15）', sb.plplan_pick_(map, 'HXR10001', '20kg', '満タン') === '15');
chk('50kg はいつもの置場 12', sb.plplan_pick_(map, 'HEP86001', '50kg', '') === '12');
chk('決めていなければ空（30kg）', sb.plplan_pick_(map, 'HBB80001', '30kg', '') === '');

console.log('■ 番号で決める（ボードの書き方）');
chk('組の番号：82201〜82300 → 822、07701 → 77、14401 → 144', sb.plplan_group_(82201) === 822 && sb.plplan_group_(82300) === 822 && sb.plplan_group_(82301) === 823 && sb.plplan_group_(7701) === 77 && sb.plplan_group_(14401) === 144);
const m2 = sb.plplan_mapFrom_([['いつも|50kg|', '12'], ['番号|50kg|822-825|', '7'], ['番号|50kg|826-836|', '12'], ['番号|50kg|830-830|', '9'],
  ['番号|20kg|144-146|', '13'], ['番号|20kg|144-146|バラ', '18'], ['HEP82301|', '1'], ['番号|50kg|9-3|', '5']]);
chk('★822〜825 は 7（大型製缶 北）', sb.plplan_pick_(m2, 'HEP82201', '50kg', '', 82201) === '7' && sb.plplan_pick_(m2, 'HEP82501', '50kg', '', 82501) === '7');
chk('★826〜836 は 12（事務所 東）、範囲の外はいつもの置場', sb.plplan_pick_(m2, 'HEP83601', '50kg', '', 83601) === '12' && sb.plplan_pick_(m2, 'HEP83701', '50kg', '', 83701) === '12' && sb.plplan_pick_(m2, '', '50kg', '', 82101) === '12');
chk('★せまい範囲が先（830 は 9）', sb.plplan_pick_(m2, 'HEP83001', '50kg', '', 83001) === '9');
chk('★成績表ごとが番号より先（HEP82301 は 1）', sb.plplan_pick_(m2, 'HEP82301', '50kg', '', 82301) === '1');
chk('★20kg：区分の合う範囲が先（バラ 18、満タン 13）', sb.plplan_pick_(m2, 'HXR14401', '20kg', 'バラ', 14473) === '18' && sb.plplan_pick_(m2, 'HXR14401', '20kg', '満タン', 14401) === '13');
chk('サイズがちがえば使わない（30kg 822）', sb.plplan_pick_(m2, '', '30kg', '', 82201) === '');
const rl = sb.plplan_ranges_(m2);
chk('一覧：おかしい範囲（9-3）は出さない・サイズと番号の順', rl.map((r) => r.size + ':' + r.lo + '-' + r.hi + r.part).join() === '20kg:144-146,20kg:144-146バラ,50kg:822-825,50kg:826-836,50kg:830-830', rl);

console.log('■ 入力中の成績表');
const W = (id, pre, a, b, kind, state, spec) => ({ id, pre, a, b, width: 5, kind, state, sent: '', spec: spec || '' });
const rows = sb.plplan_pendingWlots_([W('HXR10001', 'HXR', 10001, 10100, '20kg', '入力中'), W('HXR09901', 'HXR', 9901, 10000, '20kg', '完了'),
  W('HEP86001', 'HEP', 86001, 86100, '50kg', '入力中'), W('HXU81001', 'HXU', 81001, 81100, '8kg', '入力中'), W('HEP71201-底黒', 'HEP', 71201, 71300, '50kg', '入力中', '底黒'),
  W('HXR10101', 'HXR', 10101, 10200, '20kg', '入力中')], map);
chk('★入力中だけ（完了・8kg・底黒は出さない）、新しい番号が上', rows.map((r) => r.id).join() === 'HEP86001,HXR10101,HXR10001', rows.map((r) => r.id));
const r1 = rows.find((r) => r.id === 'HXR10001');
chk('★20kg は満タン・バラの2つ、決めた置場といつもの置場', r1.parts.length === 2 && r1.parts[1].no === '11' && r1.parts[0].no === '' && r1.parts[0].def === '15', r1.parts);

(async () => {
  const data = {}; Object.keys(REPLY).forEach((k) => { data[k] = REPLY[k](); });
  const locs = [{ no: '15', name: '風呂場跡', position: '' }, { no: '18', name: '集会場', position: '東' }, { no: '12', name: '事務所', position: '東' }];
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.addInitScript(({ d, locs }) => {
    const st = { map: { 'いつも|20kg|満タン': '15' }, calls: [] }; window.__st = st;
    const plan = () => ({ error: null, map: st.map,
      ranges: Object.keys(st.map).filter((k) => /^番号/.test(k)).map((k) => { const p = k.split('|'); const [lo, hi] = p[2].split('-').map(Number); return { key: k, size: p[1], lo, hi, part: p[3], no: st.map[k] }; }),
      defaults: [['20kg', '満タン'], ['20kg', 'バラ'], ['50kg', ''], ['30kg', '']].map(([s, p]) => ({ size: s, part: p, key: 'いつも|' + s + '|' + p, no: st.map['いつも|' + s + '|' + p] || '' })),
      wlots: [{ id: 'HXR10001', pre: 'HXR', a: 10001, b: 10100, width: 5, kind: '20kg', size: '20kg',
        parts: ['満タン', 'バラ'].map((p) => ({ part: p, key: 'HXR10001|' + p, no: st.map['HXR10001|' + p] || '', def: st.map['いつも|20kg|' + p] || '' })) }] });
    const H = { getPlacePlan: () => plan(), setPlacePlan: (req) => { st.calls.push(req); if (req.no) st.map[req.key] = req.no; else delete st.map[req.key]; return plan(); },
      getYardTabData: () => Object.assign({}, d.getYardTabData || {}, { locations: locs.map((l) => Object.assign({ a20: 0, m20: 0, a30: 0, m30: 0, a50: 0, m50: 0, sizes: [], 率: null, 状態: '' }, l)), totals: {}, site: { overrides: {}, zones: [] } }) };
    function mk() { let ok = null; const px = new Proxy({}, { get(t, fn) {
      if (fn === 'withSuccessHandler') return (f) => { ok = f; return px; }; if (fn === 'withFailureHandler') return () => px;
      if (H[fn]) return (...a) => { const r = JSON.parse(JSON.stringify(H[fn](...a))); setTimeout(() => { if (ok) ok(r); }, 20); return px; };
      if (!(fn in d)) return undefined; return () => { setTimeout(() => { if (ok) ok(d[fn]); }, 0); return px; }; } }); return px; }
    window.google = { script: { get run() { return mk(); }, host: {} } };
  }, { d: data, locs });
  fs.writeFileSync(SP + '/plan_page.html', html);
  await page.goto('file://' + SP + '/plan_page.html');
  await page.waitForTimeout(1500);
  await page.click('[data-tab=\"stock"]');
  await page.waitForTimeout(300); await page.$eval('[data-sub="yard"]', (e) => e.click()); // 12/8 タブの中の切り替え
  await page.$eval('[data-jump="lots"]', (e) => e.click()); await page.waitForTimeout(300); // 12/8 野外置場の切り替え
  await page.waitForTimeout(1200);
  console.log('■ 画面');
  chk('★生産の流れに「置場の予定」', await page.locator('[data-place-plan]').count() === 1);
  await page.locator('[data-place-plan] button').first().click();
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('[data-place-plan]').innerText);
  chk('★いつもの置場（20kg満タンは15）と、入力中の成績表（HXR10001〜10100、いつもの置場 15 を出す）', /いつもの置場[\s\S]*20kg 満タン/.test(t) && /HXR10001〜10100/.test(t) && /いつもの置場（15 風呂場跡）/.test(t), t);
  await page.selectOption('[data-plan-key="いつも|20kg|バラ"]', '18'); await page.waitForTimeout(300);
  await page.selectOption('[data-plan-key="HXR10001|満タン"]', '12'); await page.waitForTimeout(300);
  const calls = await page.evaluate(() => window.__st.calls);
  chk('★選ぶとすぐ保存（いつものバラ→18、HXR10001 の満タン→12）', JSON.stringify(calls) === JSON.stringify([{ key: 'いつも|20kg|バラ', no: '18' }, { key: 'HXR10001|満タン', no: '12' }]), calls);
  chk('保存しましたと出る', /保存しました/.test(await page.evaluate(() => document.querySelector('[data-place-plan]').innerText)));
  await page.selectOption('[data-plan-key="HXR10001|満タン"]', ''); await page.waitForTimeout(300);
  chk('「いつもの置場」に戻すと消す', (await page.evaluate(() => window.__st.calls)).slice(-1)[0].no === '' && !(await page.evaluate(() => window.__st.map['HXR10001|満タン'])));
  // ★ 番号で決める（ボード「822.823.824.825 → 大型工北ス」）
  await page.fill('[data-plan-range-lo]', '822'); await page.fill('[data-plan-range-hi]', '825');
  await page.selectOption('[data-plan-range-no]', '12'); await page.click('[data-plan-range-add]'); await page.waitForTimeout(300);
  await page.fill('[data-plan-range-lo]', '830');
  await page.click('[data-plan-range-add]'); await page.waitForTimeout(300);
  await page.selectOption('[data-plan-range-size]', '20kg'); await page.waitForTimeout(100);
  await page.selectOption('[data-plan-range-part]', 'バラ'); await page.fill('[data-plan-range-lo]', '144'); await page.fill('[data-plan-range-hi]', '146');
  await page.selectOption('[data-plan-range-no]', '18'); await page.click('[data-plan-range-add]'); await page.waitForTimeout(300);
  const c2 = (await page.evaluate(() => window.__st.calls)).slice(-3);
  chk('★番号の範囲で決める（50kg 822〜825、1つだけの 830、20kg バラ 144〜146）', JSON.stringify(c2) === JSON.stringify([{ key: '番号|50kg|822-825|', no: '12' }, { key: '番号|50kg|830-830|', no: '12' }, { key: '番号|20kg|144-146|バラ', no: '18' }]), c2);
  const t2 = await page.evaluate(() => document.querySelector('[data-plan-ranges]').innerText);
  chk('★決めた範囲が並ぶ（822〜825 → 12 事務所）', /50kg\s+822〜825\s*→ 12 事務所/.test(t2) && /20kg バラ\s+144〜146\s*→ 18 集会場/.test(t2), t2);
  await page.fill('[data-plan-range-lo]', '9'); await page.fill('[data-plan-range-hi]', '3'); await page.click('[data-plan-range-add]'); await page.waitForTimeout(200);
  chk("はじめ＞おわりは決めない", /はじめ ≦ おわり/.test(await page.evaluate(() => document.querySelector('[data-place-plan]').innerText)));
  await page.click('[data-plan-range-del="番号|50kg|830-830|"]'); await page.waitForTimeout(300);
  chk('★消す', !(await page.evaluate(() => window.__st.map['番号|50kg|830-830|'])) && await page.locator('[data-plan-range]').count() === 2);
  const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  chk('390pxからはみ出さない', w.doc <= w.win, w);
  await page.evaluate(() => document.querySelector('[data-plan-ranges]').scrollIntoView());
  await page.screenshot({ path: SP + '/place_plan.png' });
  chk('画面のエラーなし', errs.length === 0, errs);
  await b.close();
  console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
  process.exit(fail ? 1 : 0);
})();
