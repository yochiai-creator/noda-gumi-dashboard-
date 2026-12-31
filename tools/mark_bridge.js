// ===== 試作（受注→引当→指図書）とつなぐ部分。tools/mark_import.js が注文書のスクリプトの中に差し込む =====
{
const CALL=(fn,...a)=>new Promise((ok,ng)=>{if(typeof google==="undefined"||!google.script){ng(new Error("サーバにつながっていません"));return;}google.script.run.withSuccessHandler(ok).withFailureHandler(ng)[fn](...a);});
const BR={id:"",ver:0,forNo:"",busy:false};
/* 指図書の下半分に入れる図（もとの指図書の 755×576 の場所。2倍で描く）：背面・正面・上から・刷込内容の表・指定の文 */
function markFigure(){
  const K=2,cv=document.createElement("canvas");cv.width=755*K;cv.height=576*K;const g=cv.getContext("2d");g.scale(K,K);g.fillStyle="#fff";g.fillRect(0,0,755,576);
  const F='"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif',T=(s,x,y,z,al,b,mw)=>{g.font=(b?"700 ":"")+z+"px "+F;g.textAlign=al||"left";g.textBaseline="alphabetic";g.fillStyle="#000";g.fillText(s,x,y,mw);},
    L=(a,b,c,d,w,ds)=>{g.lineWidth=w||1;g.strokeStyle="#000";g.setLineDash(ds?[3,2]:[]);g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke();g.setLineDash([]);};
  const sz=SIZES.find(o=>o.k===st.size),D=sz.D,H=sz.H,S=shapeOf(sz),fhm=D*fhR(sz),kn=D*S.kn*.4,base=D*S.skH+kn,body=H-fhm-D*S.dh-base;
  // 模様（胴の展開図）。紙は白いので、白・指定色の字は黒で描く
  const W=2400,TH=Math.round(W*body/(Math.PI*D)),flat=document.createElement("canvas");flat.width=W;flat.height=TH;const ink=st.ink,bt=st.bandTxt;
  if(ink==="spec"||ink==="white")st.ink="black";let res;try{res=paintMarks(flat.getContext("2d"),W,TH,D,H,true,base,body);}finally{st.ink=ink;st.bandTxt=bt;}
  const dia=W/Math.PI,k=Math.min(385/(H+(sz.top==="handle"?D*.5:0)),130/D),gy=536;
  const can=(cx,front)=>{
    const bw=D*k,x0=cx-bw/2,x1=cx+bw/2,bot=gy-base*k,top=bot-body*k,dome=top-D*S.dh*k,sw=bw*S.skW/2;
    if(front){g.drawImage(flat,W-dia/2,0,dia/2,TH,x0,top,bw/2,body*k);g.drawImage(flat,0,0,dia/2,TH,cx,top,bw/2,body*k);}else g.drawImage(flat,W/2-dia/2,0,dia,TH,x0,top,bw,body*k);
    g.lineWidth=1.3;g.strokeStyle="#000";g.beginPath();g.moveTo(x0,top);g.lineTo(x0,bot);g.quadraticCurveTo(x0,bot+kn*k*2,cx-sw,bot+kn*k*2);g.lineTo(cx+sw,bot+kn*k*2);g.quadraticCurveTo(x1,bot+kn*k*2,x1,bot);g.lineTo(x1,top);
    g.bezierCurveTo(x1,top-D*S.dh*k*.6,cx+bw*.26,dome,cx,dome);g.bezierCurveTo(cx-bw*.26,dome,x0,top-D*S.dh*k*.6,x0,top);g.stroke();L(x0,top,x1,top,.6,true);
    g.strokeRect(cx-sw,bot+kn*k*2,sw*2,gy-bot-kn*k*2);if(st.bottom==="black"){g.fillStyle="#222";g.fillRect(cx-sw,bot+kn*k*2,sw*2,gy-bot-kn*k*2);}
    const pw=sz.top==="valve"?D*.09*k:D*.285*k;g.strokeRect(cx-pw,dome-fhm*k,pw*2,fhm*k);if(sz.top!=="valve")g.strokeRect(cx-D*.05*k,dome-fhm*k*.6,D*.1*k,fhm*k*.6);
    if(v("tSeiri")&&((st.seiriPos||"back")==="front")===front)T(v("tSeiri"),cx,dome+D*S.dh*k*.62,Math.min(13,bw*.13),"center",true,bw*.7);
    T(front?"正　面":"背　面",cx,gy+16,11,"center");return{x0,x1,top,bot};
  };
  T("マーク注文書",20,24,14,"left",true);   // 番号は指図書を作るときに右に書く（保存するまで決まらない）
  T("区分："+(KINDS.find(o=>o.k===st.kind)||{l:""}).l,20,42,11);const d=new Date();T("作成日　"+(v("kDate")||d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")),735,24,11,"right");
  // 刷込内容の表
  T("刷込内容",68,64,10,"center");T("チェック",140,64,9,"center");for(let i=0;i<=ITEMS.length+1;i++)L(20,52+i*16.5,160,52+i*16.5,.8);[20,118,160].forEach(x=>L(x,52,x,52+16.5*(ITEMS.length+1),.8));
  const used=k=>(st.items||[]).includes(k)||(k==="logo"&&st.parts.includes("logo"))||(k==="seiri"&&!!v("tSeiri"));   // 実際に入れるものは、印を付け忘れていても出す
  ITEMS.forEach((o,i)=>{T(o.l,24,80.5+i*16.5,9.5,"left",false,92);if(used(o.k))T("✓",139,81+i*16.5,12,"center",true);});
  const b=can(265,false);can(655,true);
  // 寸法（背面の左）：文字・社章・帯の上端
  const A=res.auto,floor=st.base==="floor",mmY=mm=>floor?gy-mm*k:b.top+((S.seams[0][0]==="top"?S.seams[0][1]*D:0)+mm)*k;
  [["社章",v("zLogoTop"),A.logoTop],["帯",v("zBandTop"),A.bandTop],["文字",v("zTop"),A.top]].forEach(r=>{const m=r[1]?+r[1]:r[2];if(m==null||!isFinite(m))return;const y=mmY(m);L(b.x0-26,y,b.x0-3,y,.6);T(r[0]+" "+m,b.x0-29,y+3,9.5,"right");});
  // 上から見た図
  const r0=46,tx=430,ty=108;g.lineWidth=1.2;g.beginPath();g.arc(tx,ty,r0,0,7);g.stroke();g.beginPath();g.arc(tx,ty,11,0,7);g.stroke();T("上から　（上＝背面）",tx,ty+r0+13,9.5,"center");if(v("tSeiri"))T(v("tSeiri"),tx,(st.seiriPos||"back")==="back"?ty-22:ty+32,10,"center",true,r0*1.3);if((st.items||[]).includes("bc"))g.strokeRect(tx+22,ty-6,12,12);
  // 指定の文
  const skip=/^(区分|\([124678]\)|ご担当者|連絡先TEL|メール|本数|ほしい時期|作成|刷込内容チェック|塗装回数)/,rows=summary().filter(r=>!skip.test(r[0]));let y=182;g.font="10px "+F;
  for(const [a,t] of rows){let line=a+"："+t;while(line&&y<546){let n=line.length;g.font="10px "+F;while(n>1&&g.measureText(line.slice(0,n)).width>232)n--;T(line.slice(0,n),350,y,10);line=n<line.length?"　"+line.slice(n):"";y+=12.6;}if(y>=546){T("…",350,556,10);break;}}
  if(res.bad.length)T("※ 容器に収まらない指定があります："+res.bad.join("・"),20,565,10,"left",true,700);
  return cv;
}
window.__markFigure=markFigure;
/* 保存した内容は、次に新しく書くときに残さない（前のお客さんの名前や番号が混ざるため）。保存のあとに直した分は下書きとして残す */
const FLAG=KEY+"saved",flag=on=>{try{if(on)localStorage.setItem(FLAG,"1");else localStorage.removeItem(FLAG);}catch(e){}},fresh=()=>{st=Object.assign({},DEF,{parts:[],opts:[],items:[...DEF.items]});for(const id of TEXT){const el=$(id);if(el.tagName==="SELECT")el.selectedIndex=0;else el.value=el.defaultValue;}};
$("f").addEventListener("input",()=>flag(false));$("f").addEventListener("click",e=>{if(e.target.closest("button"))flag(false);});
try{if(localStorage.getItem(FLAG)){flag(false);fresh();renderAll();}}catch(e){}
const say=(t,ng)=>{$("msg").textContent=t;$("msg").style.color=ng?"#ffb4a2":"";};
const src=im=>im&&/^data:image\//.test(im.src)?im.src:"";
$("orderSave").onclick=async()=>{
  if(BR.busy)return;const need=[["tName","名称",has("name")],["cCo","得意先名",true]].filter(r=>r[2]&&!v(r[0])).map(r=>r[1]);if(need.length){say(need.join("・")+"を書いてください",true);return;}
  if(!BR.id&&has("name")&&v("tName")===$("tName").defaultValue){say("名称が見本のままです。書きかえてください",true);return;}
  BR.busy=true;$("orderSave").disabled=true;say("保存しています…");
  try{if(document.fonts)await document.fonts.ready;const t={};for(const id of TEXT)t[id]=$(id).value;
    const r=await CALL("saveFlowMark",{id:BR.id,forNo:BR.forNo,kind:(KINDS.find(o=>o.k===st.kind)||{}).l,name:has("name")?v("tName"):"マークなし",co:v("cCo"),size:(SIZES.find(o=>o.k===st.size).l.match(/（(\S+?)）/)||["",""])[1],qty:v("cQty"),plate:v("tPlate"),seiri:v("tSeiri"),count:v("kCount"),
      text:summary().map(([k,x])=>k+"："+x).join("\n"),data:JSON.stringify({st,t,logo,sl:[src(slImg[1]),src(slImg[2])]}),fig:markFigure().toDataURL("image/jpeg",.86).split(",")[1]});
    if(!r.ok)throw new Error(r.error);BR.id=r.id;BR.ver=r.ver;label();flag(true);say("保存しました。注文番号は "+r.id+"（"+r.ver+"版）です。"+(BR.forNo?"指図書の画面にもどって「注文書を読み直す」を押してください。":""));
  }catch(e){say("保存できませんでした："+String(e.message||e).replace(/^\w*Error:\s*/,""),true);}
  BR.busy=false;$("orderSave").disabled=false;
};
function label(){$("orderNo").textContent=BR.id?BR.id+"（"+BR.ver+"版）を直しています":BR.forNo?"依頼No "+BR.forNo+" のマーク注文":"新しいマーク注文";$("orderSave").textContent=BR.id?"直した内容で保存する":"マーク注文として保存する";}
const useImg=(u,cb)=>{if(!u)return;const im=new Image();im.onload=()=>renderAll();im.src=u;cb(im);};
function applyData(d){st=Object.assign({},DEF,d.st);for(const id of TEXT)if(d.t&&d.t[id]!=null)$(id).value=d.t[id];
  logo=d.logo||"";logoImg=null;useImg(logo,im=>{logoImg=im;$("logoPrev").style.display="inline-block";$("logoPrev").style.backgroundImage=`url("${logo}")`;$("logoClear").hidden=false;});
  slImg[1]=slImg[2]=null;(d.sl||[]).forEach((u,i)=>useImg(u,im=>{slImg[i+1]=im;}));$("sideLogos").open=!!(d.t&&d.t.sl1n);renderAll();}
const reset0=$("reset").onclick;$("reset").onclick=()=>{const armed=$("reset").dataset.armed;reset0();if(armed){BR.id="";BR.ver=0;BR.forNo="";label();}};   // 消したあとは別の注文（前の番号を上書きしない）
label();
if(typeof google!=="undefined"&&google.script&&google.script.url)google.script.url.getLocation(async loc=>{const p=loc.parameter||{};
  if(/^M-\d{4,}$/.test(p.id||"")){say(p.id+" を読んでいます…");try{const r=await CALL("getFlowMark",p.id);if(!r.ok)throw new Error(r.error);BR.id=p.id;BR.ver=r.ver;BR.forNo=r.forNo||"";applyData(JSON.parse(r.data));label();say("");}catch(e){say("読めませんでした："+String(e.message||e),true);}}
  else if(p.for){BR.forNo=String(p.for).slice(0,20);st=Object.assign({},DEF,{parts:[],opts:[],items:[...DEF.items]});for(const id of TEXT)clearField($(id));$("tName").value="";
    const s=SIZES.find(o=>o.l.includes("（"+p.size+"）"));if(s)st.size=s.k;if(p.plate){st.kind="change";$("tPlate").value=p.plate;}$("cCo").value=p.co||"";$("cQty").value=p.qty||"";$("cWhen").value=p.when||"";$("cPref").value=p.pref||"";if(p.bottom)st.bottom="black";label();renderAll();}
});
}
