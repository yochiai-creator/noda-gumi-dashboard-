// コンテナ・トラック予定表に付いているスクリプト（積み方からの自動入力・変更履歴）のテスト（12/24 落合さん「なるべく入力減らしてプルダウンにして」）
const fs=require('fs'),vm=require('vm');let ng=0;const chk=(n,c,e)=>{console.log((c?'OK   ':'FAIL ')+n+(c?'':' '+JSON.stringify(e)));if(!c)ng++;};
const H=['日付','曜日','行き先','積み方','台数','刻印月','20kg','20kg 3P','50kg','30kg','合計本数','状態','メモ','更新'];
const LIST=[['行き先','','状態','刻印月','','台数','20kg','20kg 3P','50kg','30kg','メモ','','積み方','台数','20kg','20kg 3P','50kg','30kg'],
 [...Array(12).fill('x'),'50k 160',2,'','',160,''],[...Array(12).fill(''),'20k 360',2,360,'','',''],[...Array(12).fill(''),'20k 120＋3P 60＋50k 80',2,120,60,80,'']];
const ctx={console,Utilities:{formatDate:(d)=>d.toISOString().slice(0,10).replace(/-/g,'/')},Session:{getActiveUser:()=>({getEmail:()=>'y.test@example.com'})}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../sheet-scripts/container/Code.js','utf8'),ctx);
function run(row,name,nv,ov,hdr){const h=hdr||H;const g=[h.slice(),row.slice()];const log=[['日時']];const c=h.indexOf(name)+1;g[1][c-1]=nv;
 const mk=(gg)=>({getLastColumn:()=>gg[0].length,getRange:(r,cc,nr=1,nc=1)=>{const get=()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>((gg[r-1+i]||[])[cc-1+j]??'')));return{getValues:get,getDisplayValues:()=>get().map(x=>x.map(String)),setValue:v=>{gg[r-1][cc-1]=v}}}});
 const L=mk(LIST);const ss={getSpreadsheetTimeZone:()=>'Asia/Tokyo',getSheetByName:n=>n==='リスト'?L:{insertRowsBefore:(a,n2)=>{for(let k=0;k<n2;k++)log.splice(1,0,[])},getRange:(r)=>({setValues:v=>v.forEach((x,i)=>log[r-1+i]=x)})}};
 const sh=Object.assign(mk(g),{getName:()=>'予定',getParent:()=>ss});
 ctx.onEdit({oldValue:ov,range:{getSheet:()=>sh,getRow:()=>2,getColumn:()=>c,getNumRows:()=>1,getNumColumns:()=>1,getDisplayValues:()=>[[String(nv)]]}});
 const o={};h.forEach((x,i)=>o[x]=g[1][i]);return{o,log:log.slice(1).map(x=>x.slice(2))};}
const E=Array(14).fill('');const R=['2026/12/18','金','北海道','20k 120＋3P 60＋50k 80','2','12月刻印','120','60','80','','260','予定','',''];
let t=run(E,'日付','2027/01/08');chk('日付だけで刻印月・状態',t.o.刻印月==='1月刻印'&&t.o.状態==='予定'&&t.log[0][4]==='新しい便'||t.log[0].includes('新しい便'),t);
t=run(['2027/01/08','金','東北','','','1月刻印','','','','','','予定','',''],'積み方','50k 160');chk('積み方で台数・本数',t.o.台数===2&&t.o['50kg']===160&&t.o['20kg']==='',t);chk('履歴は1行',t.log.length===1&&!!t.o.更新,t.log);
t=run(R,'積み方','20k 360','20k 120＋3P 60＋50k 80');chk('積み方を変えると古い本数は消える',t.o['20kg']===360&&t.o['20kg 3P']===''&&t.o['50kg']===''&&t.log[0].join()==='12/18(金) 北海道,積み方,20k 120＋3P 60＋50k 80,20k 360,変更',t);
t=run(R,'50kg','100','80');chk('本数を直すと積み方も合わせる・履歴',t.o.積み方==='20k 120＋3P 60＋50k 100'&&t.log[0].join()==='12/18(金) 北海道,50kg,80,100,変更',t);
let q=R.slice();q[3]='';q[6]='';q[7]='';t=run(q,'50kg','160','80');chk('本数が型と合えば積み方の名前',t.o.積み方==='50k 160',t.o);
t=run(R,'状態','取消','予定');chk('取消',t.log[0].join()==='12/18(金) 北海道,状態,予定,取消,取消',t);
t=run(R,'日付','2026/12/19','46374');chk('日付の変更・刻印月はそのまま',t.log[0].includes('2026/12/18')&&t.o.刻印月==='12月刻印',t);
t=run(R,'50kg','80','80');chk('同じ値は残さない',!t.log.length&&t.o.更新==='');
t=run(R,'日付','','46374');chk('消したときは埋めない',t.log[0].includes('消した'),t);
const h1=H.filter(x=>x!=='積み方');t=run(R.filter((_,i)=>i!==3),'50kg','100','80',h1);chk('積み方の列が無くても動く',t.log[0].join()==='12/18(金) 北海道,50kg,80,100,変更'&&t.o['50kg']==='100',t);
// 12/24 落合さん「もっと簡単で楽に使いやすく出来ない？」：触る欄は日付・行き先・積み方だけ。一覧に無い本数も積み方に打てる
const N9=['2027/01/08','金','東北','','','1月刻印','','','','','','予定','',''];
t=run(N9,'積み方','20ｋ200　50kg 40');chk('★一覧に無い積み方は打った文から本数・台数2・書き方をそろえる',t.o['20kg']===200&&t.o['50kg']===40&&t.o['20kg 3P']===''&&t.o.台数===2&&t.o.積み方==='20k 200＋50k 40'&&t.log[0][3]==='20k 200＋50k 40',t);
t=run(R,'積み方','20kg 3P 90＋50k 1,60','20k 120＋3P 60＋50k 80');chk('★3P・前の本数は消える・台数はそのまま',t.o['20kg 3P']===90&&t.o['20kg']===''&&t.o['50kg']===160&&t.o.台数==='2',t.o);
t=run(R,'積み方','相談中','20k 120＋3P 60＋50k 80');chk('★読めない文なら本数に触らない',t.o['20kg']==='120'&&t.o['50kg']==='80'&&t.o.積み方==='相談中',t.o);
// 12/25 落合さん「もっと入力とか簡素化して分かりやすく簡単にできない？」：カレンダーの日の下で1つ選ぶだけ
{
  const HD=['日付','曜日','行き先','積み方','刻印月','台数','20kg','20kg 3P','50kg','30kg','合計本数','状態','メモ','更新','変更前（自動）'];
  const mk=(name,g)=>({g,getName:()=>name,getLastColumn:()=>g[0].length,getLastRow:()=>g.length,insertRowsBefore:(r,n)=>{for(let k=0;k<n;k++)g.splice(r-1,0,[])},
    getRange:(r,c,nr=1,nc=1)=>{const get=()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>((g[r-1+i]||[])[c-1+j]??'')));const set=(i,j,v)=>{while(g.length<r+i)g.push([]);g[r-1+i][c-1+j]=v};
      return{getValues:get,getValue:()=>get()[0][0],getDisplayValues:()=>get().map(x=>x.map(String)),getDisplayValue:()=>String(get()[0][0]),setValue:v=>set(0,0,v),setValues:v=>v.forEach((x,i)=>x.forEach((y,j)=>set(i,j,y))),clearContent:()=>set(0,0,''),
        getRow:()=>r,getColumn:()=>c,getNumRows:()=>nr,getNumColumns:()=>nc}}});
  ctx.SpreadsheetApp={flush(){}};let locked=0;ctx.LockService={getDocumentLock:()=>({tryLock:()=>{locked++;return true},releaseLock:()=>{locked--}})};
  const LS=[['行き先','','','','','','','','','','','','積み方','台数','20kg','20kg 3P','50kg','30kg'],['北海道',...Array(11).fill(''),'50k 160',2,'','',160,''],['東北',...Array(11).fill(''),'20k 360',2,360,'','','']];
  const P=(d,w,t,p,q,st)=>[d,w,t,p,'12月刻印','2',q[0]||'',q[1]||'',q[2]||'','','',st||'予定','','',''];
  const boot=(rows)=>{const plan=mk('予定',[HD.slice()].concat(rows)),log=mk('変更履歴',[['日時','誰','便','項目','前','後','種類']]),li=mk('リスト',LS);
    const g=Array.from({length:28},()=>Array(7).fill(''));const D=(y,m,d)=>new Date(Date.UTC(y,m-1,d));for(let w=0;w<6;w++)for(let c=0;c<7;c++)g[4+w*4][c]=D(2026,11,30+w*7+c);
    const cal=mk('2026年12月分カレンダー',g),toast=[];const ss={getSpreadsheetTimeZone:()=>'Asia/Tokyo',toast:(m)=>toast.push(m),getSheetByName:n=>({'予定':plan,'変更履歴':log,'リスト':li})[n]};
    cal.getParent=()=>ss;plan.getParent=()=>ss;const w={plan:plan.g,log:log.g,toast,cal:g,pick:(m,d,text)=>{let R=0,C=0;g.forEach((x,i)=>x.forEach((y,j)=>{if(y&&y.getTime&&y.getTime()===D(m===1?2027:2026,m,d).getTime()){R=i+4;C=j+1}}));g[R-1][C-1]=text;const rg=cal.getRange(R,C);rg.getSheet=()=>cal;ctx.onEdit({range:rg});w.left=g[R-1][C-1];return w;}};return w;};
  const base=()=>[P('2026/12/22','火','東北','20k 360',['360']),P('2026/12/25','金','東北','20k 360',['360'])];
  const o=(row)=>{const x={};HD.forEach((h,i)=>x[h]=row[i]);return x;};
  let w=boot(base()).pick(12,28,'北海道 50k 160'),n=o(w.plan[3]);
  chk('★日の下で選ぶと便が入る（日付・行き先・積み方・台数・本数・刻印月・状態）',w.plan.length===4&&n.日付==='2026/12/28'&&n.行き先==='北海道'&&n.積み方==='50k 160'&&n.台数===2&&n['50kg']===160&&n.刻印月==='12月刻印'&&n.状態==='予定'&&!!n.更新,n);
  chk('★選んだ欄は空に戻る・履歴は「新しい便」',w.left===''&&w.log[1][2]==='12/28(月) 北海道'&&w.log[1][6]==='新しい便'&&w.log[2][3]==='積み方'&&locked===0,w.log);
  w=boot(base()).pick(12,25,'東北 20k 180＋50k 80');n=o(w.plan[2]);
  chk('★同じ日・同じ行き先なら直す（足さない）・前と後が履歴に',w.plan.length===3&&n['20kg']===180&&n['50kg']===80&&n.積み方==='20k 180＋50k 80'&&w.log.length===2&&w.log[1].slice(2).join()==='12/25(金) 東北,積み方,20k 360,20k 180＋50k 80,変更',[n,w.log]);
  w.pick(12,25,'北海道 50k 160');chk('★同じ日でも行き先がちがえば足す',w.plan.length===4&&w.plan[3][2]==='北海道'&&w.plan[2][2]==='東北');
  w=boot(base()).pick(12,25,'東北 取消');chk('★取消',w.plan[2][11]==='取消'&&w.plan[2][6]==='360'&&w.log[1].slice(3).join()==='状態,予定,取消,取消',w.log);
  w.pick(12,25,'東北 20k 360');chk('★取消のあとで選び直すと、同じ行が予定に戻る',w.plan.length===3&&w.plan[2][11]==='予定'&&w.log[1][6]==='取消をやめた',w.log);
  w=boot(base()).pick(12,25,'東北 20k 360');chk('同じ内容なら何も残さない',w.log.length===1&&w.left==='');
  w=boot(base()).pick(12,23,'東北 取消');chk('★便が無い日の取消は知らせて字を残す',w.toast.length===1&&w.left==='東北 取消'&&w.plan.length===3,w.toast);
  w=boot(base()).pick(12,23,'50k 160');chk('★行き先が無ければ知らせる',w.toast.length===1&&w.plan.length===3);
  w=boot(base()).pick(12,23,'東北 未定');chk('★本数が読めなければ知らせる',w.toast.length===1&&w.plan.length===3);
  w=boot(base().concat([P('2026/12/25','金','東北','50k 160',['','','160'])])).pick(12,25,'東北 取消');chk('★同じ行き先が2便ある日は触らずに知らせる',/2便/.test(w.toast[0])&&w.plan[2][11]==='予定');
  w=boot(base()).pick(12,29,'東北　20ｋ200　50kg 40');chk('★打ち込みも読む',o(w.plan[3]).積み方==='20k 200＋50k 40'&&o(w.plan[3])['20kg']===200&&o(w.plan[3]).台数===2,w.plan[3]);
  w=boot(base()).pick(1,5,'東北 50k 160');chk('★年をまたいだ日・刻印月は1月',w.plan[3][0]==='2027/01/05'&&o(w.plan[3]).刻印月==='1月刻印'&&w.log[1][2]==='1/5(火) 東北',w.plan[3]);
}
// 12/24 落合さん「pdfの名前がわかりにくい」：PDF の名前は「ファイル名 - タブ名.pdf」。タブの名前に月を入れる
function cal(name,disp,r,c){let n=name;const sh={getName:()=>n,setName:v=>{n=v},getRange:()=>({getDisplayValue:()=>disp})};ctx.onEdit({range:{getSheet:()=>sh,getRow:()=>r,getColumn:()=>c,getNumRows:()=>1,getNumColumns:()=>1}});return n;}
chk('月を選ぶとタブの名前に月',cal('カレンダー','2026年12月',1,2)==='2026年12月分カレンダー'&&cal('2026年12月分カレンダー','2027年1月',1,2)==='2027年1月分カレンダー');
chk('月以外を触っても・月でない値でも変えない',cal('カレンダー','2026年12月',6,3)==='カレンダー'&&cal('カレンダー','',1,2)==='カレンダー'&&cal('集計','2026年12月',1,2)==='集計');
process.exit(ng);
