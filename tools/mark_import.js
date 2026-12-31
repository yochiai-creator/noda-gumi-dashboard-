// 落合さんのアーティファクト「容器マーク注文書」を、試作（?page=mark）で使う形に写す。
//   使い方：アーティファクトを読んで保存した HTML を渡す →  node tools/mark_import.js <保存したHTML>
//   元のページは直さない。元を直したら、もう一度これを動かして配備する。
const fs = require('fs');
module.exports = function (html, bridge) {
  const one = (a, b, what) => { if (html.split(a).length !== 2) throw new Error('注文書の形が変わっています（' + what + '）。tools/mark_import.js を直してください'); html = html.replace(a, () => b); };
  html = html.replace(/<meta name="claude:search"[^>]*>\n?/, '');
  one('</head>', '<style>.imp{display:none!important}#orderNo{font-weight:700;margin:6px 0 0}</style>\n</head>', 'head');   // 「指図書から読み込む」は claude.ai の中だけで動く
  one('<p>「内容をコピー」を押して、メールやLINEに貼りつけて送ってください。FAXの場合は、この画面を印刷してお送りください（ブラウザのメニューの「印刷」から）。ロゴの画像は別に添えてください。</p>',
    '<p id="orderNo"></p>\n      <p>「マーク注文として保存する」を押すと、番号が付いて、指図書の画面で図を使えます（試作）。</p>', '送り方の文');
  one('<button type="button" class="go" id="copy">内容をコピー</button>', '<button type="button" class="go" id="orderSave">マーク注文として保存する</button><button type="button" class="re" id="copy">内容をコピー</button>', 'ボタン');
  one('\nload();renderAll();\nif(document.fonts)', '\nload();renderAll();\n' + bridge + '\nif(document.fonts)', '最後の行');
  return html;
};
if (require.main === module) {
  const out = __dirname + '/../gas/mark_page.html';
  fs.writeFileSync(out, module.exports(fs.readFileSync(process.argv[2], 'utf8'), fs.readFileSync(__dirname + '/mark_bridge.js', 'utf8')));
  console.log('gas/mark_page.html を作りました（' + fs.statSync(out).size + ' バイト）');
}
