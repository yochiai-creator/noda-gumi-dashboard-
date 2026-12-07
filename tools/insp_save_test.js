// 受検予定表をメールから自動で保存する（12/7 落合さん「生産→容器工場の中にフォルダ作って自動保存して」）のテスト
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
const chk = (n, c, e) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (e !== undefined ? '  -> ' + JSON.stringify(e).slice(0, 400) : '')); } };

const sb = { Logger: { log() {} }, JSON, Object, Number, String, Math, Date, RegExp, Array, isNaN, Boolean, Error,
  Utilities: { formatDate: () => '2026' } };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/noda_insp_save.js', 'utf8'), sb);

console.log('■ 添付の名前');
chk('受検予定表の Excel だけ・年', JSON.stringify(sb.insps_pick_('２６年１２月受検予定表  Rev2.xls')) === '{"year":2026}' && sb.insps_pick_('２７年１月受検予定表.xlsx').year === 2027);
chk('ほかの添付は保存しない', sb.insps_pick_('２６年１２月容器班別日程計画 Rev1.pdf') === null && sb.insps_pick_('受検予定表.pdf') === null && sb.insps_pick_('') === null);

console.log('■ 保存');
// にせの Drive（フォルダの木）と Gmail
const mkFolder = (name) => ({ name, files: [], folders: [],
  getFoldersByName(n) { const hit = this.folders.filter((f) => f.name === n); let i = 0; return { hasNext: () => i < hit.length, next: () => hit[i++] }; },
  createFolder(n) { const f = mkFolder(n); this.folders.push(f); return f; },
  getFilesByName(n) { const hit = this.files.filter((f) => f === n); return { hasNext: () => hit.length > 0 }; },
  createFile(blob) { this.files.push(blob.name); return {}; } });
const factory = mkFolder('001_容器工場'); factory.createFolder('2026年');
sb.DriveApp = { getFolderById: (id) => { if (id !== sb.INSPS_CONFIG.FACTORY_FOLDER) throw new Error('id'); return factory; } };
const att = (name) => ({ getName: () => name, copyBlob: () => ({ name: '', setName(n) { this.name = n; return this; } }) });
let query = '';
sb.GmailApp = { search: (q) => { query = q; return [
  { getMessages: () => [{ getAttachments: () => [att('２６年１２月受検予定表  Rev2.xls'), att('署名.png')] }] },
  { getMessages: () => [{ getAttachments: () => [att('２６年１２月受検予定表  Rev1.xls')] }, { getAttachments: () => [att('２７年１月受検予定表 Rev0.xls')] }] }]; } };
let r = sb.saveInspectionPlans();
const y26 = factory.folders.find((f) => f.name === '2026年'), y27 = factory.folders.find((f) => f.name === '2027年');
const jk26 = y26.folders.find((f) => f.name === '受検予定表');
chk('★Gmail を「受検予定表」の添付で探す', /subject:受検予定表/.test(query) && /has:attachment/.test(query), query);
chk('★001_容器工場 > 2026年 > 受検予定表 を作って保存（ほかの添付は保存しない）', jk26 && JSON.stringify(jk26.files) === '["２６年１２月受検予定表  Rev2.xls","２６年１２月受検予定表  Rev1.xls"]', jk26 && jk26.files);
chk('★年が変われば 2027年 のフォルダ（無ければ作る）', y27 && y27.folders[0].name === '受検予定表' && y27.folders[0].files[0] === '２７年１月受検予定表 Rev0.xls');
chk('保存した名前を返す', r.saved.length === 3 && !r.error, r);
r = sb.saveInspectionPlans();
chk('★2回目は同じ名前を保存しない', r.saved.length === 0 && r.skipped === 3 && jk26.files.length === 2, r);
sb.GmailApp = { search: () => { throw new Error('Authorization is required'); } };
r = sb.saveInspectionPlans();
chk('Gmail が読めなくても落ちない（エラーを返す）', /Authorization/.test(r.error), r);

console.log('\n===== ' + pass + ' PASS / ' + fail + ' FAIL =====');
process.exit(fail ? 1 : 0);
