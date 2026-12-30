
"use strict";
const APP_VERSION="2026.11.16c";   // 予備（ログインするとサーバーの版 SGHost.me.version を出す。2026-11-16〜 版を上げるのは Code.gs だけ＝依頼者の差し替えを少なく）
const appVer=()=>{try{return(window.SGHost&&SGHost.me&&SGHost.me.version)||APP_VERSION}catch{return APP_VERSION}};
const C=window.TCCore;
const LABELS=[{k:"leave",n:"職員休み"},{k:"late",n:"遅刻"},{k:"early",n:"早退"},{k:"shift",n:"職員時間変更"},{k:"hwork",n:"休日出勤"},{k:"sother",n:"職員その他"},{k:"help",n:"ヘルプ"},{k:"hcancel",n:"ヘルプキャンセル"},{k:"user",n:"利用者休み"},{k:"ride",n:"迎え変更"},{k:"rsend",n:"送り変更"},{k:"extra",n:"利用日外利用"},{k:"monitor",n:"モニタリング"},{k:"shien",n:"支援会議"},{k:"nintei",n:"認定調査"},{k:"idou",n:"ヘルプ（移動支援）"},{k:"mendan",n:"面談"},{k:"liberta",n:"リベルタ利用"},{k:"ikiiki",n:"いきいき"},{k:"uother",n:"利用者その他"},{k:"other",n:"その他予定"},{k:"mevent",n:"ﾏﾝｼｮﾝイベント"}];   // ﾏﾝｼｮﾝイベント＝マンションのタブだけ（2026-11-17）
/* ラベルは2段（2026-11-05 依頼者）：1段目 職員／利用者／その他予定、2段目はその中のラベル（その他予定は2段目なし）。ヘルプは利用者を選んで入れるので利用者の中 */
const GRP=[{k:"staff",n:"職員",ls:[["leave","休み"],["late","遅刻"],["early","早退"],["shift","時間変更"],["hwork","休日出勤"],["sother","その他"]]},{k:"user",n:"利用者",ls:[["help","ヘルプ"],["hcancel","ヘルプキャンセル"],["idou","移動支援"],["user","休み"],["ride","迎え変更"],["rsend","送り変更"],["extra","利用日外利用"],["monitor","モニタリング"],["shien","支援会議"],["nintei","認定調査"],["mendan","面談"],["liberta","リベルタ利用"],["ikiiki","いきいき"],["uother","その他"]]},{k:"other",n:"その他予定",ls:[["other","その他予定"]]}];
const grpOf=k=>(GRP.find(g=>g.ls.some(l=>l[0]===k))||GRP[2]);
const NAME_FIRST=k=>k==="sother"||k==="uother";   // 職員・利用者の「その他」は名前を上に、タイトル・時間・場所はその下（2026-11-07 依頼者）
/* 一覧・月のマスに出す題名：職員・利用者の「その他」は「名前 内容」（以前に入れた「PM検診」も「横田 PM検診」と出す。2026-11-07 依頼者） */
const ttl=e=>{if(e&&e.label==="idou")return idouTitle(e.title);if(!e||!NAME_FIRST(e.label))return(e&&e.title)||"";const nm=(e.label==="sother"?(e.tanto||[])[0]:(e.users||[])[0])||"",t=String(e.title||"").trim();return nm&&!(t===nm||t.startsWith(nm+" ")||t.startsWith(nm+"　"))?`${nm} ${t}`:t};
// 以前の題名「移動支援（森）」は「ヘルプ（移動支援）森」で出す（2026-12-16）
const idouTitle=t=>{t=String(t||"");const m=/^移動支援（(.*)）(.*)$/.exec(t);return m?`ヘルプ（移動支援）${m[1]}${m[2]}`:t};
const isOth=k=>k==="other"||k==="sother"||k==="uother"||k==="mevent";
const TBD_OK=k=>isOth(k)||k==="help"||["monitor","shien","nintei","idou","mendan"].includes(k);   // 「時間未定」を選べるラベル（2026-12-15 依頼者「時間未定ボタンを時間選ぶとこの下に」）   // タイトル・時間・場所を入れる「その他」のラベル
const LMAP=Object.fromEntries(LABELS.map(l=>[l.k,l]));
const HOL={
"2026-01-01":"元日","2026-01-12":"成人の日","2026-02-11":"建国記念の日","2026-02-23":"天皇誕生日","2026-03-20":"春分の日","2026-04-29":"昭和の日","2026-05-03":"憲法記念日","2026-05-04":"みどりの日","2026-05-05":"こどもの日","2026-05-06":"振替休日","2026-07-20":"海の日","2026-08-11":"山の日","2026-09-21":"敬老の日","2026-09-22":"国民の休日","2026-09-23":"秋分の日","2026-10-12":"スポーツの日","2026-11-03":"文化の日","2026-11-23":"勤労感謝の日",
"2027-01-01":"元日","2027-01-11":"成人の日","2027-02-11":"建国記念の日","2027-02-23":"天皇誕生日","2027-03-21":"春分の日","2027-03-22":"振替休日","2027-04-29":"昭和の日","2027-05-03":"憲法記念日","2027-05-04":"みどりの日","2027-05-05":"こどもの日","2027-07-19":"海の日","2027-08-11":"山の日","2027-09-20":"敬老の日","2027-09-23":"秋分の日","2027-10-11":"スポーツの日","2027-11-03":"文化の日","2027-11-23":"勤労感謝の日"};
const WD=["日","月","火","水","木","金","土"];
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[a,b,c]=s.split("-").map(Number);return new Date(a,b-1,c)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lab=k=>LMAP[k]?k:"other";
const $=id=>document.getElementById(id);
const fmtAt=s=>{const d=new Date(s);return isNaN(d)?"":`${d.getMonth()+1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`};

let ls=null;try{ls=window.localStorage}catch{}
const store=C.makeStore(ls||{getItem(){throw 0},setItem(){throw 0},removeItem(){},key(){return null},length:0});
let db=null,user=null,downloads=null,core=null,unsub=null,unsubCm=null;
let TODAY=ymd(new Date());
const S={cursor:new Date(new Date().getFullYear(),new Date().getMonth(),1),sel:TODAY,view:"month",mine:false,label:"all",biz:"all",
  server:{},loaded:false,me:null,canWrite:true,isAdmin:false,dbState:"connecting",online:navigator.onLine!==false};

/* 事業のタブ：全体／生活介護／放課後デイ。これまでの予定（biz なし）は生活介護。選んだタブはこの端末に覚える */
/* マンションのタブ（2026-11-17 依頼者「マンションカレンダー。ﾏﾝｼｮﾝイベントを入れる。入れるのはマンションの勤務の人と管理者だけ」）：
   マンションの予定は「全体」のタブにも送迎表にも出さない。見るのは全員、入れる・直すのはマンションの人（サーバーの mansionOk_）と管理者 */
const BIZ=[{k:"all",n:"全体"},{k:"seikatsu",n:"生活介護"},{k:"houkago",n:"放課後デイ"},{k:"mansion",n:"マンション"}],BIZN={seikatsu:"生活介護",houkago:"放課後デイ",mansion:"マンション"};
const bizOf=e=>e&&(e.biz==="houkago"||e.biz==="mansion")?e.biz:"seikatsu";
const mansionOk=()=>!!(window.SGHost&&window.SGHost.me&&window.SGHost.me.mansionOk);
const canAddHere=()=>S.biz!=="mansion"||mansionOk();   // マンションのタブでは、マンションの人と管理者だけが＋で入れられる
try{const b=ls&&ls.getItem("sg:biz");if(BIZ.some(x=>x.k===b))S.biz=b}catch{}
// 新しい予定の事業：開いているタブ。全体のタブなら、入れる人（ログインした職員）の事業
const newBiz=()=>S.biz==="houkago"||S.biz==="seikatsu"||S.biz==="mansion"?S.biz:(homeBiz()||"seikatsu");
/* 人ごとの事業（2026-10-30 依頼者）：職員は送迎表のどの版にいるか（names.list の staffBiz）、
   利用者は生活介護（現体制版・新体制版）か放課後デイ（りんく・ぷれいす版）か。分からない人は null */
function bizOfPerson(name,kind){
  if(kind==="staff")return (SGN.staffBiz||{})[name]||null;
  const inU=(SGN.users||[]).some(x=>x.name===name),inK=(SGN.kids||[]).some(x=>x.name===name);
  return inU||inK?[...(inU?["seikatsu"]:[]),...(inK?["houkago"]:[])]:null;
}
// 予定の事業と違う事業の人（例：放課後デイの職員の休みが生活介護の予定になっている）
function bizMismatch(e){
  if(!SGN.loaded||!e)return[];const b=bizOf(e),sg=e.sg||{},out=[];
  for(const n of sg.staff||[]){const a=bizOfPerson(n,"staff");if(a&&!a.includes(b))out.push(n)}
  for(const n of sg.users||[]){const a=bizOfPerson(n,"users");if(a&&!a.includes(b))out.push(n)}
  return out;
}
const otherBiz=b=>b==="houkago"?"seikatsu":"houkago";
const misTag=e=>{const m=bizMismatch(e);return m.length?`<span class="tag-mis" title="${esc(m.join("・"))}は${BIZN[otherBiz(bizOf(e))]}の人です">⚠別の事業</span>`:""};
// ログインした職員の事業（どちらか一方だけのとき）。最初に開くタブにする
function homeBiz(){const nm=(window.SGHost&&window.SGHost.me||{}).name;const a=nm&&(SGN.staffBiz||{})[nm];return a&&a.length===1?a[0]:null}
const bizTag=e=>S.biz==="all"&&bizOf(e)==="houkago"?`<span class="tag-biz">放デイ</span>`:"";
function renderBiz(){document.documentElement.dataset.biz=S.biz;   // タブごとに背景の色を少し変える（全体＝薄い青・生活介護＝薄緑・放課後デイ＝薄ピンク）
  $("bizTabs").innerHTML=BIZ.map(b=>`<button role="tab" data-biz="${b.k}" aria-selected="${S.biz===b.k}">${b.n}</button>`).join("")}
// 週は月曜始まり（2026-11-07 依頼者「日曜始まりではなく月曜始まりに」）
const MON0=d=>(d.getDay()+6)%7;
function gridRange(){const s=addDays(S.cursor,-MON0(S.cursor));return{start:s,end:addDays(s,41)}}
/* 外側（暗いところ）を押して閉じるのは、押したところも離したところも外側のときだけ。
   入力欄の文字をマウスでなぞって枠の外で離すと閉じていた（2026-11-06 依頼者「ドラッグして枠からはみ出すとポップアップ画面が落ちる」） */
let PDOWN=null;document.addEventListener("pointerdown",e=>{PDOWN=e.target},true);
function allEvents(){return core?Object.values(core.overlay(S.server)):Object.values(S.server)}
function visible(){return allEvents().filter(e=>!e.deleted&&pass(e))}
function pass(e){if(S.biz!=="all"&&bizOf(e)!==S.biz)return false;if(S.biz==="all"&&bizOf(e)==="mansion")return false;if(S.label!=="all"&&e.label!==S.label)return false;if(S.mine&&!isMine(e))return false;return true}
function isMine(e){const nm=(window.SGHost&&window.SGHost.me||{}).name;return!!((S.me&&e.members.includes(S.me))||(nm&&((e.tanto||[]).includes(nm)||(e.sg&&e.sg.staff||[]).includes(nm))))}
/* 予定の並び：ラベルの順（ヘルプ・送迎・利用者休み…その他予定）→ 何日も続く予定 → 終日 → 開始時刻 → タイトル。予定が入るたびにこの順で並び直る */
const LORDER=Object.fromEntries(LABELS.map((l,i)=>[l.k,i]));
function cmp(a,b){const la=LORDER[lab(a.label)]??99,lb=LORDER[lab(b.label)]??99;if(la!==lb)return la-lb;const sa=a.date!==a.endDate,sb=b.date!==b.endDate;if(sa!==sb)return sa?-1:1;if(a.allDay!==b.allDay)return a.allDay?-1:1;return(a.start||"").localeCompare(b.start||"")||a.title.localeCompare(b.title)}
/* 宿直（休日出勤の泊まり）の次の日（2026-11-27 依頼者「15に宿直なら16は6:00までの場合は16にカレンダー表示しない。6:00以降が終了の場合は16も表示。ただし表記を宿直開け残業として」） */
const shukuNext=(e,day)=>!!(e&&e.sg&&e.sg.type==="hwork"&&e.sg.shuku&&!e.allDay&&day>e.date&&day===e.endDate);
function on(list,day){return list.filter(e=>e.date<=day&&e.endDate>=day&&!(shukuNext(e,day)&&String(e.end||"")<="06:00"))
  .map(e=>shukuNext(e,day)?Object.assign({},e,{title:`${(e.sg.staff||[])[0]||""} 宿直開け残業`,ake:true}):e).sort(cmp)}
function timeText(e){const md=s=>{const d=parse(s);return`${d.getMonth()+1}/${d.getDate()}`};
  if(e.ake)return`〜${e.end}`;   // 宿直開け残業（宿直の次の日）
  if(e.date!==e.endDate)return e.allDay?`${md(e.date)}–${md(e.endDate)}${e.tbd?" 時間未定":""}`:`${md(e.date)} ${e.start}–${md(e.endDate)} ${e.end}`;return e.allDay?(e.tbd?"時間未定":"終日"):`${e.start}–${e.end}`}
async function profiles(ids){if(!user||!ids.length)return{};try{return await user.profiles([...new Set(ids)])}catch{return{}}}
let tt;function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,3200)}

/* ---------- 描画（失敗しても白画面にしない） ---------- */
let seq=0,raf=0;
function render(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;renderSafe()})}
async function renderSafe(){
  const my=++seq;
  mfLoad();   // マンションのタブ：その月の活動計画書の一覧（1分ごとに読み直す）
  try{
    const y=S.cursor.getFullYear(),m=S.cursor.getMonth()+1;
    $("monthLabel").innerHTML=`<span>${y}</span>年<span>${m}</span>月`;
    for(const[id,v]of[["vMonth","month"],["vList","list"],["vTrash","trash"]])$(id).setAttribute("aria-pressed",S.view===v);
    $("monthView").hidden=S.view!=="month";$("listView").hidden=S.view==="month";
    $("addBtn").disabled=!(db&&S.canWrite&&core&&!core.status().paused&&canAddHere());
    renderSync();renderBiz();renderFilters();renderNotices();
    const vis=visible();
    const ps=await profiles(vis.flatMap(e=>e.members));
    if(my!==seq)return;
    if(S.view==="month")renderGrid(vis);else if(S.view==="list")renderList(vis,ps);else renderTrash();
    renderPanel(vis,ps);renderDay(vis);if(SR.open)drawSearchResults();
    if(ed)liveCheck();
  }catch(e){
    $("app").insertAdjacentHTML("afterbegin",`<div class="render-err" style="grid-column:1/-1">画面を表示できませんでした（${esc(e&&e.message)}）。入力済みのデータは端末に保存されています。再読み込みしてください。</div>`);
  }
}
function renderSync(){
  const b=$("syncBtn"),t=$("syncText");let s="ok",txt="保存済み ✓";
  // 送迎表の右側に出ているときは、送り終わったら送迎表に知らせる（すぐ読み直して反映を見せる）
  if(core){const q=core.status().queued;if(S.lastQ>0&&!q&&window.parent!==window){try{window.parent.postMessage({sg:"cal-saved"},"*")}catch{}}S.lastQ=q}
  if(S.dbState==="none"){s="bad";txt="共有に接続できません"}
  else if(!core){s="busy";txt="接続中…"}
  else{const st=core.status();
    if(st.paused){s="bad";txt=st.paused==="outdated_client"?"新しい版があります":"送信を停止中"}
    else if(st.conflicts.length||st.failed.length){s="bad";txt=`要確認 ${st.conflicts.length+st.failed.length}件`}
    else if(st.queued){s=S.online&&!st.lastError?"busy":"warn";txt=S.online&&!st.lastError?`送信中 ${st.queued}件`:`未送信 ${st.queued}件：自動で再送します`}
    else if(!S.loaded){s="busy";txt="読み込み中…"}
    else if(!S.online){s="warn";txt="オフライン"}}
  b.dataset.s=s;t.textContent=txt;
}
function renderFilters(){
  $("filters").innerHTML=[`<button class="chip" data-mine aria-pressed="${S.mine}" ${S.me?"":"disabled"}>自分が参加する予定</button>`,
    `<button class="chip" data-label="all" aria-pressed="${S.label==="all"}">すべて</button>`,
    ...LABELS.filter(l=>(l.k==="mevent")===(S.biz==="mansion")).map(l=>`<button class="chip" data-label="${l.k}" aria-pressed="${S.label===l.k}"><i class="dot" style="background:var(--l-${l.k})"></i>${l.n}</button>`)].join("");
}
function renderNotices(){
  const n=[];
  if(S.dbState==="none")n.push(["bad","共有データに接続できません。claude.ai にサインインした状態で開くと、チームの予定を読み書きできます。",""]);
  if(S.dbState==="error")n.push(["bad","予定の読み込みが止まりました。表示中の予定は直前の内容です。入力は端末に保存されるので消えません。",`<button class="ghost sm" data-reload>再読み込み</button>`]);
  if(core&&core.status().paused==="outdated_client")n.push(["bad","このカレンダーの新しい版が使われています。古い版のまま書き込むとデータを壊すおそれがあるため、送信を止めています。入力した内容は端末に残っています。",`<button class="primary sm" data-reload>最新版を読み込む</button>`]);
  if(!S.canWrite&&S.dbState==="ok")n.push(["","閲覧のみの権限です。予定を追加・編集するには、共有メニューで「投稿者」以上の権限をもらってください。",""]);
  if(!store.persistent)n.push(["warn","このブラウザでは端末への一時保存が使えません（プライベートモードなど）。未送信の予定がある間は画面を閉じないでください。",""]);
  if(!S.online)n.push(["warn","オフラインです。追加・編集した予定は端末に保存され、接続が戻ると自動で送信されます。",""]);
  const d=draftGet();if(d&&!ed)n.push(["warn",`書きかけの予定「${esc(d.form.title||LMAP[d.form.label]?.n||"（無題）")}」が残っています（${fmtAt(d.savedAt)}）。`,`<button class="primary sm" data-draft-open>続きを書く</button><button class="ghost sm" data-draft-drop>破棄</button>`]);
  $("notices").innerHTML=n.map(([c,t,a])=>`<div class="note ${c}"><p>${t}</p>${a}</div>`).join("");
}
function chip(e){const span=e.date!==e.endDate;
  return`<button class="ev-chip${span?" span":""}${e.pending?" pend":""}" data-ev="${esc(e.id)}" style="--c:var(--l-${lab(e.label)})" aria-label="${esc(ttl(e))}">${bizMismatch(e).length?`<i class="mis-dot" title="別の事業の人が入っています">⚠</i>`:""}${bizTag(e)}${!span&&!e.allDay?`<b>${esc(e.start)}</b>`:""}<span>${esc(ttl(e))}</span></button>`}
/* 会社の休み（年末年始・お盆など）と開所日（2026-12-25 依頼者「カレンダーに設定できるように。みんなにわかりやすく見えるように」「開所日のチェックボタンも」）。ブログ当番と同じ設定。
   変えるのは管理者と送迎表の担当者。変更は1つずつ端末に残してから送り（sg:coq）、届かなければ自動で送り直す */
let CO=null,COQ=[],coBusy=false,coTimer=0,coDlg=false;
try{CO=JSON.parse(store.get("sg:co1")||"null")}catch{}try{COQ=JSON.parse(store.get("sg:coq")||"[]")||[]}catch{COQ=[]}
const coCan=()=>{const m=window.SGHost&&window.SGHost.me;return!!(m&&(m.canSougei||m.admin))};
function coNow(){const c=JSON.parse(JSON.stringify(CO||{special:[],open:{}}));
  for(const a of COQ){
    if(a.k==="open"){const m=a.d.slice(0,7),l=((c.open[m]||{}).days||[]).filter(d=>d!==a.d);if(a.on)c.open[m]={days:[...l,a.d].sort()};else if(l.length)c.open[m]={days:l};else if(!(c.open[m]||{}).none)delete c.open[m]}
    else if(a.k==="none")c.open[a.m]={days:[],none:true};
    else if(a.k==="add")c.special=c.special.filter(x=>x.id!==a.s.id).concat([a.s]);
    else c.special=c.special.filter(x=>x.id!==a.id)}
  return c}
let coV=null;const coView=()=>coV||(coV=coNow());
const coOpen=k=>((coView().open[k.slice(0,7)]||{}).days||[]).includes(k),coOff=k=>coView().special.find(s=>s.from<=k&&k<=s.to);
const coDraw=()=>{coV=null;render();if(coDlg)coDialog()};
const coMd=k=>`${+k.slice(5,7)}/${+k.slice(8)}（${WD[parse(k).getDay()]}）`;
async function coLoad(){try{const r=await SGHost.call("co.get");if(!r||coBusy||COQ.length)return;const j=JSON.stringify(r);if(j!==JSON.stringify(CO)){CO=r;try{store.set("sg:co1",j)}catch{}coDraw()}}catch{}}
function coPush(a){COQ.push(a);try{store.set("sg:coq",JSON.stringify(COQ))}catch{}coDraw();coFlush()}
async function coFlush(){if(coBusy||!COQ.length)return;coBusy=true;clearTimeout(coTimer);
  while(COQ.length){const a=COQ[0];
    try{CO=await SGHost.call("co.set",a);try{store.set("sg:co1",JSON.stringify(CO))}catch{}COQ.shift()}
    catch(e){if(e&&(e.code==="permission_denied"||e.code==="invalid_argument")){COQ.shift();toast(e.message||"保存できませんでした")}
      else{coTimer=setTimeout(coFlush,15000);break}}
    try{store.set("sg:coq",JSON.stringify(COQ))}catch{}}
  coBusy=false;coDraw()}
const coBar=k=>coOpen(k)?`<span class="co-bar open" data-co-bar="${k}">開所日</span>`:coOff(k)?`<span class="co-bar off" data-co-bar="${k}">${esc(coOff(k).name||"会社の休み")}</span>`:"";
function coSection(k){
  const o=coOpen(k),s=coOff(k),w=parse(k).getDay(),can=coCan(),rest=o||s||w===0||w===6||HOL[k];if(!o&&!s&&!can)return"";
  return`<div class="co" data-co="${k}">${s?`<div class="co-note off"><b>🏖 ${esc(s.name||"会社の休み")}</b> <span>${coMd(s.from)}${s.to!==s.from?`〜${coMd(s.to)}`:""}</span></div>`:""}${o?`<div class="co-note open"><b>🏢 開所日</b> <span>特別出勤日です</span></div>`:""}
    ${can?`<div class="co-ctl">${rest?`<label class="check"><input type="checkbox" data-co-open="${k}" ${o?"checked":""}>開所日（特別出勤日）</label>`:""}<button type="button" class="ghost sm" data-co-set>会社の休みを設定</button>${COQ.length?`<span class="by" data-co-pend>送信中…（端末に残してあります）</span>`:""}</div>`:""}</div>`}
function coDialog(){
  let r=$("coRoot");if(!r){r=document.createElement("div");r.id="coRoot";document.body.appendChild(r);
    r.addEventListener("click",e=>{const t=e.target;if(t.id==="coOv"&&PDOWN===t||t.closest("[data-co-x]")){coDlg=false;r.innerHTML="";return}
      const del=t.closest("[data-co-del]");if(del)return coPush({k:"del",id:del.dataset.coDel});
      const nn=t.closest("[data-co-none]");if(nn)return coPush({k:"none",m:nn.dataset.coNone});
      if(t.closest("[data-co-add]")){const n=$("co-n").value.trim(),f=$("co-f").value,to=$("co-t").value||f,er=$("co-err");
        if(!f){er.textContent="はじめの日を入れてください。";return}if(to<f){er.textContent="おわりの日が、はじめの日より前です。";return}
        $("co-n").value=$("co-f").value=$("co-t").value="";coPush({k:"add",s:{id:"s"+Math.random().toString(36).slice(2,10),from:f,to,name:n||"会社の休み"}});toast(`${n||"会社の休み"}を入れました`)}});
    r.addEventListener("change",e=>{if(e.target.id==="co-f"&&$("co-t")&&!$("co-t").value)$("co-t").value=e.target.value})}
  const c=coView(),keep=["co-n","co-f","co-t"].map(i=>[i,$(i)?$(i).value:null]),had=document.activeElement&&document.activeElement.id,m=ymd(S.cursor).slice(0,7),o=c.open[m];
  r.innerHTML=`<div class="overlay" id="coOv"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="co-h" data-co-dialog><div class="sheet-head"><h2 id="co-h">会社の休み・開所日</h2><button class="icon-btn" data-co-x aria-label="閉じる">×</button></div><div class="co-body">
    <h3>会社の休み（年末年始・お盆など）</h3><ul class="co-list">${c.special.slice().sort((a,b)=>a.from<b.from?-1:1).map(s=>`<li><span><b>${esc(s.name||"会社の休み")}</b><br>${s.from.slice(0,4)}年 ${coMd(s.from)}${s.to!==s.from?`〜${coMd(s.to)}`:""}</span><button type="button" class="ghost sm" data-co-del="${esc(s.id)}">消す</button></li>`).join("")||`<li class="by">まだ入っていません。</li>`}</ul>
    <div class="co-form"><label>名前<input class="input" id="co-n" list="co-names" placeholder="年末年始休み" maxlength="30" autocomplete="off"><datalist id="co-names"><option>年末年始休み<option>お盆休み</datalist></label><label>はじめの日<input class="input" type="date" id="co-f"></label><label>おわりの日<input class="input" type="date" id="co-t"></label><button type="button" class="primary" data-co-add>この休みを入れる</button></div><p class="err" id="co-err" role="alert"></p>
    <h3>${+m.slice(5)}月の開所日</h3><p data-co-month>${o?(o.days.length?o.days.map(coMd).join("、"):"開所日なし"):"まだ入っていません。"}</p><p class="by">開所日は、カレンダーで土日・祝日・会社の休みの日を押して「開所日」にチェックします。</p>${o&&!o.days.length||o&&o.days.length?"":`<button type="button" class="ghost sm" data-co-none="${m}">${+m.slice(5)}月は開所日なし</button>`}</div></div></div>`;
  keep.forEach(([i,v])=>{if(v)$(i).value=v});if(had&&/^co-/.test(had)&&$(had))$(had).focus()}
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-co-set]")){coDlg=true;coDialog();const k=S.sel;if($("co-f")&&!$("co-f").value){$("co-f").value=k;$("co-t").value=""}}});
document.addEventListener("change",e=>{const t=e.target;if(t.matches&&t.matches("[data-co-open]"))coPush({k:"open",d:t.dataset.coOpen,on:t.checked})});
function renderGrid(vis){
  fitGrid();
  const{start}=gridRange();const tm=S.cursor.getMonth();let html="";
  for(let i=0;i<42;i++){const d=addDays(start,i),k=ymd(d),evs=on(vis,k),hol=HOL[k];
    const cls=["cell",d.getMonth()!==tm&&"out",k===TODAY&&"today",k===S.sel&&"sel",d.getDay()===0&&"su",d.getDay()===6&&"sa",hol&&"hol",coOpen(k)?"co-open":coOff(k)&&"co-off"].filter(Boolean).join(" "),bar=coBar(k);
    html+=`<div class="${cls}" role="button" tabindex="0" data-day="${k}" aria-label="${d.getMonth()+1}月${d.getDate()}日 ${evs.length}件"><div class="cell-head"><span class="num">${d.getDate()}</span>${hol?`<span class="hol-name">${hol}</span>`:""}${S.biz==="mansion"&&mfOn(k).length?`<span class="mf-dot" data-mf-dot="${k}" title="活動計画書 ${mfOn(k).length}件">📄</span>`:""}<button type="button" class="cell-add" data-add-cell="${k}" tabindex="-1" aria-label="${d.getMonth()+1}月${d.getDate()}日に予定を追加" title="この日に予定を追加">＋</button></div>${bar}${(n=>evs.length>n?evs.slice(0,Math.max(1,n-1)).map(chip).join("")+`<span class="more">他${evs.length-Math.max(1,n-1)}件</span>`:evs.map(chip).join(""))(bar?Math.max(1,MAXC()-1):MAXC())}</div>`}
  $("grid").innerHTML=html;
}
/* 予定を種類ごとの枠でまとめて囲む（2026-11-26 依頼者「カレンダーの項目をもう少し直感的に分かりやすく。職員の休みだけで枠を囲むような。3個あれば3個の外側に囲むように」
   →「ヘルプやその他の項目もある程度判断して枠つくって」）。枠はその種類の1つ目の予定の場所に。日の欄（パソコン）・日の一覧（スマホ）・リスト。色は代表のラベルの色 */
const BOXES=[{k:"leave",n:"職員の休み",ic:"🏖",ls:["leave"]},{k:"work",n:"職員の勤務",ic:"🕘",ls:["late","early","shift","hwork"]},{k:"help",n:"ヘルプ",ic:"🆘",ls:["help","idou","hcancel"]},
  {k:"uoff",n:"利用者の休み",ic:"🏠",ls:["user"]},{k:"ride",n:"送迎",ic:"🚐",ls:["ride","rsend","extra"]},{k:"meet",n:"面談・会議",ic:"📝",ls:["monitor","shien","nintei","mendan"]},
  {k:"lib",n:"リベルタ",ic:"🏢",ls:["liberta"]},{k:"stay",n:"いきいき（泊まり）",ic:"🛏",ls:["ikiiki"]},{k:"misc",n:"その他",ic:"📌",ls:["sother","uother","other","mevent"]}];
const BOX_COL={leave:"#e11d48",work:"var(--l-shift)",help:"var(--l-help)",uoff:"var(--l-user)",ride:"var(--l-ride)",meet:"var(--l-monitor)",lib:"var(--l-liberta)",stay:"var(--l-ikiiki)",misc:"var(--l-other)"};
const boxOf=l=>BOXES.find(b=>b.ls.includes(l))||BOXES[BOXES.length-1];
function boxed(evs,row){const by={};for(const e of evs)(by[boxOf(e.label).k]=by[boxOf(e.label).k]||[]).push(e);let out="";const done={};
  for(const e of evs){const b=boxOf(e.label);if(done[b.k])continue;done[b.k]=1;const l=by[b.k];
    out+=`<li class="lv-box" data-box="${b.k}"${b.k==="leave"?` data-leave-box="${l.length}"`:""} style="--bx:${BOX_COL[b.k]}"><div class="lv-head"><span class="lv-ic" aria-hidden="true">${b.ic}</span>${b.n}<span class="lv-n">${l.length}件</span></div><ul class="lv-list">${l.map(row).join("")}</ul></li>`}
  return out}
function evRow(e,ps){
  const av=e.members.slice(0,6).map(id=>ps[id]?`<img src="${esc(ps[id].avatarUrl)}" alt="${esc(ps[id].name||"メンバー")}" title="${esc(ps[id].name||"メンバー")}">`:"").join("");
  return`<li><button class="ev-row g-${grpOf(e.label).k}" data-grp="${grpOf(e.label).k}" data-ev="${esc(e.id)}" style="--c:var(--l-${lab(e.label)})"><span class="stripe"></span><span><div class="t">${misTag(e)}${bizTag(e)}${esc(ttl(e))}</div><div class="meta"><span class="time">${timeText(e)}</span><span>${esc(LMAP[e.label]?.n||"その他")}</span>${e.place?`<span>${esc(e.place)}</span>`:""}${(e.tanto||[]).length?`<span>担当：${esc(e.tanto.join("・"))}</span>`:""}${(e.users||[]).length?`<span>利用者：${esc(e.users.join("・"))}</span>`:""}${e.pending?`<span class="tag-pend">未送信</span>`:""}${e.sg?`<span class="tag-sg">${esc(sgText(e.sg))}</span>`:""}</div>${workTimeHtml(e)}${av?`<div class="avatars">${av}</div>`:""}</span></button></li>`}
/* ---------- マンションの活動計画書（2026-11-17 依頼者「日付を開いて、ワードやエクセルをドロップすると活動計画書ができるように」→「その日に貼り付けて見られる」） ----------
   マンションのタブで日付を開くと「📄 活動計画書」の欄。パソコンはファイルをドロップ、スマホは「ファイルを選ぶ」。サーバー mfile.put（_docs の mfile/）。
   見る：Excel（ExcelJS で表に）・Word .docx（mammoth で文に）・PDF・画像・CSV/文字。古い .xls/.doc は保存して開く。貼る・消すのはマンションの人と管理者 */
const MF={key:"",at:0,items:[],busy:false,msg:""};
const mfOn=k=>S.biz==="mansion"?MF.items.filter(f=>f.date===k):[];
const MF_ACCEPT=".xlsx,.xlsm,.xls,.docx,.doc,.pdf,.png,.jpg,.jpeg,.gif,.csv,.txt";
const mfKb=n=>n>=1048576?(n/1048576).toFixed(1)+"MB":Math.max(1,Math.round(n/1024))+"KB";
function mfLoad(force){
  if(S.biz!=="mansion"||!window.SGHost||!SGHost.me)return;
  const r=gridRange(),key=ymd(r.start)+"|"+ymd(r.end);
  if(!force&&MF.key===key&&Date.now()-MF.at<60000)return;
  MF.key=key;MF.at=Date.now();
  SGHost.call("mfile.list",{from:ymd(r.start),to:ymd(r.end)}).then(x=>{if(MF.key!==key)return;MF.items=(x&&x.items)||[];render()}).catch(()=>{MF.at=0});
}
function mfSection(date){
  if(S.biz!=="mansion")return"";const list=mfOn(date),ok=mansionOk()&&db&&S.canWrite;
  return`<div class="mf" data-mf-zone="${esc(date)}"><div class="mf-h">📄 活動計画書<span class="by">${list.length?list.length+"件":""}</span></div>
    ${list.length?`<ul class="mf-list">${list.map(f=>`<li><button type="button" class="mf-name" data-mf-view="${esc(f.id)}" title="押すと中身を見られます">${esc(f.name)}</button><small>${mfKb(f.size)}${f.by?" ・ "+esc(f.by):""}</small><button type="button" class="ghost sm" data-mf-save="${esc(f.id)}">保存</button>${ok?`<button type="button" class="ghost sm danger" data-mf-del="${esc(f.id)}">消す</button>`:""}</li>`).join("")}</ul>`:`<p class="by">${MF.at?"この日の活動計画書はまだありません。":"読み込んでいます…"}</p>`}
    ${ok?`<div class="mf-add"><label class="primary mf-pick">＋ ファイルを選ぶ<input type="file" data-mf-file="${esc(date)}" accept="${MF_ACCEPT}" multiple hidden></label><span class="by mf-drop">パソコンは、ここにWord・Excelのファイルをドロップしても入ります</span></div>`:`<p class="by">貼る・消すのは、マンションの勤務の人と管理者だけです。</p>`}
    ${MF.busy?`<p class="by" data-mf-busy>送っています…（閉じないでください）</p>`:""}${MF.msg?`<p class="${/できません|大きすぎ|入れてください|失敗/.test(MF.msg)?"err":"by"}" data-mf-msg>${esc(MF.msg)}</p>`:""}
  </div>`;
}
function mfB64(file){return new Promise((ok,ng)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).replace(/^data:[^,]*,/,""));r.onerror=()=>ng(new Error("ファイルを読み込めませんでした"));r.readAsDataURL(file)})}
async function mfUpload(files,date){
  if(!mansionOk()){toast("活動計画書を貼れるのは、マンションの勤務の人と管理者だけです");return}
  const list=[...files];if(!list.length)return;
  for(const f of list){
    if(!/\.(xlsx|xlsm|xls|docx|doc|pdf|png|jpe?g|gif|csv|txt)$/i.test(f.name)){MF.msg=`「${f.name}」は入れられません（Word・Excel・PDF・画像）`;render();continue}
    if(f.size>3*1024*1024){MF.msg=`「${f.name}」は大きすぎます（3MBまで）`;render();continue}
    MF.busy=true;MF.msg="";render();
    try{const data=await mfB64(f),r=await SGHost.call("mfile.put",{date,name:f.name,type:f.type||"",data});MF.items=MF.items.concat([r]);MF.msg=`「${r.name}」を入れました`}
    catch(e){MF.msg=`「${f.name}」を送れませんでした（${(e&&e.message)||"通信"}）。電波のあるところでもう一度入れてください`}
    MF.busy=false;render();
  }
}
const mfBytes=b64=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u};
let mammothP=null;
function loadMammoth(){if(window.mammoth)return Promise.resolve(window.mammoth);
  return mammothP||(mammothP=new Promise((ok,ng)=>{const sc=document.createElement("script");sc.src="https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";sc.onload=()=>ok(window.mammoth);sc.onerror=()=>{mammothP=null;ng(new Error("Wordを開く部品を読み込めませんでした"))};document.head.appendChild(sc)}))}
// Wordの中身（mammoth が作る文）から、動くもの・外へつながるものを除く
function mfClean(html){const doc=new DOMParser().parseFromString(`<div>${html}</div>`,"text/html"),root=doc.body.firstChild;
  root.querySelectorAll("script,style,iframe,object,embed,link,meta,form,input,button").forEach(n=>n.remove());
  root.querySelectorAll("*").forEach(n=>{for(const a of[...n.attributes]){const v=a.value||"";if(/^on/i.test(a.name)||(a.name==="href"&&!/^(https?:|#)/i.test(v))||(a.name==="src"&&!/^data:image\//i.test(v))||a.name==="style")n.removeAttribute(a.name)}
    if(n.tagName==="A"){n.setAttribute("target","_blank");n.setAttribute("rel","noopener noreferrer")}});
  return root.innerHTML}
function mfShow(title,inner){$("mfRoot").innerHTML=`<div class="overlay" id="mfOv"><div class="sheet mf-view" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-mf-close aria-label="閉じる">×</button></div><div class="sheet-body mf-body">${inner}</div></div></div>`}
async function mfView(id){
  const f=MF.items.find(x=>x.id===id);if(!f)return;
  mfShow(f.name,`<p class="by">読み込んでいます…</p>`);
  try{
    const r=await SGHost.call("mfile.get",id),u=mfBytes(r.data),ext=(/\.([a-z0-9]+)$/i.exec(r.name)||[])[1]?.toLowerCase()||"";
    let html="";
    if(ext==="xlsx"||ext==="xlsm"){const EJ=await SGHost.loadExcelJs(),wb=new EJ.Workbook();await wb.xlsx.load(u.buffer);
      wb.eachSheet(ws=>{const rows=[];const nr=Math.min(ws.rowCount,300),nc=Math.min(ws.columnCount,40);
        for(let i=1;i<=nr;i++){const row=ws.getRow(i),cells=[];for(let j=1;j<=nc;j++){let t="";try{t=row.getCell(j).text}catch{}cells.push(`<td>${esc(t)}</td>`)}rows.push(`<tr>${cells.join("")}</tr>`)}
        html+=`<h3>${esc(ws.name)}</h3><div class="mf-tbl"><table>${rows.join("")}</table></div>`});
      if(!html)html=`<p class="by">中身がありません。</p>`}
    else if(ext==="docx"){const M=await loadMammoth(),out=await M.convertToHtml({arrayBuffer:u.buffer});html=`<div class="mf-doc">${mfClean(out.value)}</div>`}
    else if(/^(png|jpe?g|gif)$/.test(ext)){const url=URL.createObjectURL(new Blob([u],{type:r.type||"image/"+ext}));html=`<img class="mf-img" src="${url}" alt="${esc(r.name)}">`}
    else if(ext==="pdf"){const url=URL.createObjectURL(new Blob([u],{type:"application/pdf"}));html=`<iframe class="mf-pdf" src="${url}" title="${esc(r.name)}"></iframe><p class="by">表示されないときは「保存」して開いてください。</p>`}
    else if(ext==="csv"||ext==="txt"){html=`<pre class="mf-txt">${esc(new TextDecoder().decode(u))}</pre>`}
    else html=`<p class="by">この形式（古いExcel・Wordなど）は画面では見られません。「保存」して開いてください。</p>`;
    mfShow(r.name,`<div class="mf-tools"><button type="button" class="ghost sm" data-mf-save="${esc(id)}">保存</button></div>${html}`);
  }catch(e){mfShow(f.name,`<p class="err">開けませんでした（${esc((e&&e.message)||"通信")}）。</p><button type="button" class="ghost sm" data-mf-save="${esc(id)}">保存してみる</button>`)}
}
async function mfSave(id){const f=MF.items.find(x=>x.id===id);if(!f)return;
  try{const r=await SGHost.call("mfile.get",id);if(!downloads)throw new Error("この画面では保存できません");await downloads.save({filename:r.name,data:new Blob([mfBytes(r.data)],{type:r.type||"application/octet-stream"})});toast("保存しました")}
  catch(e){toast("保存できませんでした（"+((e&&e.message)||"通信")+"）")}}
async function mfDel(id){const f=MF.items.find(x=>x.id===id);if(!f)return;
  if(!confirm(`「${f.name}」を消しますか？`))return;
  try{await SGHost.call("mfile.del",id);MF.items=MF.items.filter(x=>x.id!==id);MF.msg=`「${f.name}」を消しました`;render()}catch(e){toast("消せませんでした（"+((e&&e.message)||"通信")+"）")}}
document.addEventListener("dragover",e=>{const z=e.target.closest&&e.target.closest("[data-mf-zone]");if(!z||!mansionOk())return;e.preventDefault();z.classList.add("mf-over")});
document.addEventListener("dragleave",e=>{const z=e.target.closest&&e.target.closest("[data-mf-zone]");if(z&&!z.contains(e.relatedTarget))z.classList.remove("mf-over")});
document.addEventListener("drop",e=>{const z=e.target.closest&&e.target.closest("[data-mf-zone]");if(!z)return;e.preventDefault();z.classList.remove("mf-over");if(e.dataTransfer&&e.dataTransfer.files)mfUpload(e.dataTransfer.files,z.dataset.mfZone)});
document.addEventListener("change",e=>{const i=e.target.closest&&e.target.closest("[data-mf-file]");if(!i)return;const fs=[...(i.files||[])];i.value="";mfUpload(fs,i.dataset.mfFile)});
function renderPanel(vis,ps){
  const d=parse(S.sel),evs=on(vis,S.sel),hol=HOL[S.sel],can=db&&S.canWrite&&core&&canAddHere();
  let body;
  if(!S.loaded&&S.dbState==="connecting")body=`<div class="empty">予定を読み込んでいます…</div>`;
  else if(!evs.length)body=`<div class="empty">この日の予定はまだありません。${can?"<br>「この日に追加」から登録できます。":""}</div>`;
  else body=`<ul class="ev-list">${boxed(evs,e=>evRow(e,ps))}</ul>`;
  $("panel").innerHTML=`<div class="pn-page"><div class="panel-head"><button class="ds-step" data-day-step="-1" aria-label="前の日">‹</button><div class="panel-date">${d.getMonth()+1}月${d.getDate()}日（${WD[d.getDay()]}）<small>${hol?esc(hol)+" · ":""}${evs.length}件の予定</small></div><button class="ds-step" data-day-step="1" aria-label="次の日">›</button><button class="primary" data-add-day ${can?"":"disabled"}>この日に追加</button></div>${coSection(S.sel)}${body}${mfSection(S.sel)}</div>`;
  slideIn($("panel").querySelector(".pn-page"));
}
/* スマホ：日付を押すと、その日の予定の一覧が下から出る（TimeTreeのように）。右上の＋でその日に予定を入れる */
const isMob=()=>matchMedia("(max-width:560px)").matches;
// スマホの月表示はスクロールしなくても1か月が見えるように、マスの高さを画面に合わせ、入るだけの予定を出す
let CELLH=0;
const MAXC=()=>isMob()&&CELLH?Math.max(1,Math.floor((CELLH-20)/15)):isMob()?4:3;
function fitGrid(){
  const g=$("grid");if(!g)return;
  if(!isMob()||S.view!=="month"){CELLH=0;g.style.removeProperty("--cellh");return}
  const vh=window.visualViewport?visualViewport.height:innerHeight;
  const top=g.getBoundingClientRect().top+(window.scrollY||0);   // いちばん上まで戻したときの位置で合わせる
  CELLH=Math.max(48,Math.floor((vh-Math.max(0,top)-10)/6));
  g.style.setProperty("--cellh",CELLH+"px");
}
/* 時間変更・遅刻・早退・休日出勤の、その日の出勤〜退勤（2026-11-23 依頼者「時間変更した場合は、カレンダーのラベルの下部に変更した出勤時間を出して」）。
   変えていない方はいつもの時刻（送迎表の職員のタブ）。予定の一覧の行のラベルの下に出す（data-worktime） */
function workTimeText(e){
  const sg=e&&e.sg;if(!sg||(sg.type!=="shift"&&sg.type!=="hwork"))return"";
  const si=staffInfo((sg.staff||[])[0],e.date,bizOf(e)),u=si.t||[];
  let a,b;if(sg.type==="hwork"){a=e.allDay?u[0]:e.start;b=e.allDay?u[1]:e.end}else{a=sg.wstart||u[0];b=sg.wend||u[1]}
  const t=sg.tbd?`出勤時刻未定${sg.wstart?`（${hm1(sg.wstart)}頃）`:""}${b?`〜${hm1(b)}`:""}`:a||b?`${a?hm1(a):"いつもの出勤"}〜${b?hm1(b):"いつもの退勤"}`:"";
  const x=[t&&`勤務 ${t}`,sg.afrom&&sg.ato&&`中抜け${hm1(sg.afrom)}〜${hm1(sg.ato)}`,(sg.libOnly||sg.noRide)&&"ﾘﾍﾞﾙﾀのみ"].filter(Boolean).join("・");
  return x;
}
/* 「この日は ﾘﾍﾞﾙﾀのみ」（ﾘﾍﾞﾙﾀ＝ﾏﾝｼｮﾝ。2026-11-23 依頼者）。勤務が「早ﾏﾝｼｮﾝのみ」などのときはそれでﾘﾍﾞﾙﾀのみなので出さない */
const libOnlyRow=(w,dis,hint=t=>`<p class="by sghint">${t}</p>`)=>KINMU_NORIDE.has(w.kinmu)?hint("ﾏﾝｼｮﾝ（ﾘﾍﾞﾙﾀ）のみの日です。送迎表の出勤の時刻のマスに「ﾘﾍﾞﾙﾀのみ」のコマが入り、下の部署の職員の欄には出ません。"):`<label class="check"><input type="checkbox" id="w-libonly" data-libonly ${w.libOnly?"checked":""} ${dis}>この日は ﾘﾍﾞﾙﾀ（ﾏﾝｼｮﾝ）のみ</label>`+(w.libOnly?hint("送迎表のこの職員の出勤の時刻のマスに「ﾘﾍﾞﾙﾀのみ」のコマが入り、送迎（便）には入りません（入っている便は保留へ）。下の部署の職員の欄にも出ません。"):"");
const workTimeHtml=(e,cls)=>{const t=workTimeText(e);return t?`<div class="${cls||"wt"}" data-worktime>${esc(t)}</div>`:""};
function dsRow(e){
  const tm=e.allDay||e.date!==e.endDate&&!(e.date===S.sel&&e.start)?`<span class="ds-time">${e.tbd?"未定":"終日"}</span>`:`<span class="ds-time">${esc(e.start)}<small>${esc(e.end)}</small></span>`;
  const sub=[LMAP[e.label]?.n||"その他",e.place,(e.tanto||[]).length?"担当："+e.tanto.join("・"):"",(e.users||[]).length?"利用者："+e.users.join("・"):""].filter(Boolean).map(esc).join(" ・ ");
  return`<li><button class="ds-row g-${grpOf(e.label).k}" data-grp="${grpOf(e.label).k}" data-ev="${esc(e.id)}" style="--c:var(--l-${lab(e.label)})">${tm}<span class="ds-bar"></span><span class="ds-body"><b>${misTag(e)}${bizTag(e)}${esc(ttl(e))}</b><small>${sub}</small>${workTimeHtml(e,"ds-wt")}</span></button></li>`;
}
/* 日の一覧。作り直すのは中身（.ds-page）だけ（2026-11-17 依頼者「左右のスワイプで目がちかちかする」＝毎回、下から出てくる動きをやり直していた）。
   高さはいつも同じ（日によって予定の数が違っても画面の大きさを変えない。同じ日の依頼者「余白を作って、同じ画面サイズに」） */
function renderDay(vis){
  const root=$("dayRoot");document.documentElement.classList.toggle("dayopen",!!S.dayOpen);   // 開いている間は裏の月の画面を動かさない
  if(!S.dayOpen){if(root.innerHTML)root.innerHTML="";return}
  const d=parse(S.sel),evs=on(vis,S.sel),hol=HOL[S.sel],can=db&&S.canWrite&&core&&canAddHere();
  let sheet=root.querySelector("#dayOv .daysheet");
  if(!sheet){root.innerHTML=`<div class="overlay day-ov" id="dayOv"><div class="sheet daysheet" role="dialog" aria-modal="true"><div class="ds-grip"></div><div class="ds-page"></div></div></div>`;sheet=root.querySelector(".daysheet")}
  sheet.setAttribute("aria-label",`${d.getMonth()+1}月${d.getDate()}日の予定`);
  const pg=sheet.querySelector(".ds-page"),same=pg.dataset.pgDay===S.sel,keep=same?(pg.querySelector(".ds-list")?.scrollTop||0):0;
  pg.dataset.pgDay=S.sel;   // data-day は日のマスの印なので使わない
  pg.innerHTML=`<div class="ds-head"><button class="ds-step" data-day-step="-1" aria-label="前の日">‹</button><h2>${d.getMonth()+1}月${d.getDate()}日 ${WD[d.getDay()]}曜日${hol?`<small>${esc(hol)}</small>`:""}</h2><button class="ds-step" data-day-step="1" aria-label="次の日">›</button>
      <button class="ds-add" data-add-day aria-label="この日に予定を追加" ${can?"":"disabled"}>＋</button><button class="icon-btn" data-day-close aria-label="閉じる">×</button></div>${coSection(S.sel)}
    ${evs.length?`<ul class="ds-list">${boxed(evs,dsRow)}</ul>`:`<div class="empty">${S.loaded?"この日の予定はまだありません。":"予定を読み込んでいます…"}${can&&S.loaded?"<br>右上の＋から入れられます。":""}</div>`}
    ${S.biz==="mansion"?`<div class="ds-mf">${mfSection(S.sel)}</div>`:""}`;
  const l=pg.querySelector(".ds-list");if(l)l.scrollTop=keep;
  slideIn(pg);
}
/* 紙をめくるように：前の日・次の日へ移ったときは、新しい日を横からすべりこませる（左へ送る＝次の日は右から） */
let slT=0;
function slideIn(el,pct=100){
  const dir=S.slideIn;if(!dir||!el)return;clearTimeout(slT);slT=setTimeout(()=>{S.slideIn=0},0);   // 日の一覧（スマホ）と右の日の欄（パソコン）の両方で使う
  if(el.offsetParent===null)return;   // 見えていない（スマホの右の欄など）
  if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
  el.style.transition="none";el.style.transform=`translateX(${dir>0?pct:-pct}%)`;el.style.opacity="0.6";void el.offsetWidth;
  el.style.transition="transform .26s cubic-bezier(.2,.75,.3,1),opacity .26s";el.style.transform="";el.style.opacity="";
}
/* 日の一覧：上の部分（つまみ・日付）を下へ引くと閉じて月の画面に戻る。一覧がいちばん上のときは一覧を引いても閉じる。
   一覧の外をなぞっても裏の月の画面は動かない */
let dsDrag=null;
/* 日の一覧を左右になぞる：指についてページが動き、離すと紙を送るように次の日・前の日へ（2026-11-17 依頼者「紙を送るみたいな画面遷移に」） */
let dsSwipe=null;
document.addEventListener("touchstart",e=>{const ov=e.target.closest&&e.target.closest("#dayOv");if(!ov){dsDrag=null;dsSwipe=null;return}
  const head=e.target.closest(".ds-grip,.ds-head"),list=e.target.closest(".ds-list");
  dsSwipe=e.touches.length===1&&!e.target.closest("input,textarea,select,.mf-tbl")?{x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now(),axis:"",dx:0,page:ov.querySelector(".ds-page")}:null;
  dsDrag=(head&&!e.target.closest("button"))||(list&&list.scrollTop<=0)?{y:e.touches[0].clientY,t:Date.now(),dy:0,sheet:ov.querySelector(".daysheet"),fromList:!head}:null},{passive:true});
document.addEventListener("touchmove",e=>{const ov=e.target.closest&&e.target.closest("#dayOv");if(!ov)return;
  if(dsSwipe){const dx=e.touches[0].clientX-dsSwipe.x,dy=e.touches[0].clientY-dsSwipe.y;
    if(!dsSwipe.axis&&(Math.abs(dx)>10||Math.abs(dy)>10))dsSwipe.axis=Math.abs(dx)>Math.abs(dy)*1.2?"x":"y";
    if(dsSwipe.axis==="x"){if(dsDrag){if(dsDrag.sheet)dsDrag.sheet.style.transform="";dsDrag=null}
      dsSwipe.dx=dx;const p=dsSwipe.page;if(p){p.style.transition="none";p.style.transform=`translateX(${dx}px)`;p.style.opacity=String(1-Math.min(.4,Math.abs(dx)/900))}
      e.preventDefault();return}
    if(dsSwipe.axis==="y")dsSwipe=null}
  if(dsDrag){const dy=e.touches[0].clientY-dsDrag.y;
    if(dsDrag.fromList&&dy<0&&!dsDrag.dy){dsDrag=null;return}            // 一覧を上へ送るのはふつうのスクロール
    if(dsDrag){dsDrag.dy=Math.max(0,dy);if(dsDrag.sheet){dsDrag.sheet.style.transition="none";dsDrag.sheet.style.transform=`translateY(${dsDrag.dy}px)`}e.preventDefault();return}}
  const list=e.target.closest(".ds-list,.ds-mf");if(!list||list.scrollHeight<=list.clientHeight+1)e.preventDefault();
},{passive:false});
document.addEventListener("touchend",()=>{
  if(dsSwipe&&dsSwipe.axis==="x"){const w=dsSwipe,p=w.page;dsSwipe=null;dsDrag=null;if(!p)return;
    const fast=Math.abs(w.dx)>30&&Date.now()-w.t<250;
    if(Math.abs(w.dx)>70||fast){const n=w.dx<0?1:-1;p.style.transition="transform .16s ease-in,opacity .16s";p.style.transform=`translateX(${n>0?-100:100}%)`;p.style.opacity="0.5";
      setTimeout(()=>stepDay(n),150)}
    else{p.style.transition="transform .2s ease-out,opacity .2s";p.style.transform="";p.style.opacity=""}
    return}
  dsSwipe=null;
  if(!dsDrag)return;const d=dsDrag;dsDrag=null;const sh=d.sheet;if(!sh)return;
  sh.style.transition="transform .2s ease-out";
  if(d.dy>90||(d.dy>30&&Date.now()-d.t<250)){sh.style.transform="translateY(100%)";setTimeout(()=>{S.dayOpen=false;render()},180)}
  else sh.style.transform="";
});
/* パソコンの右の日の欄も、紙を送るように左右へめくる（2026-11-17 依頼者「この部分の滑らかな左右スワイプのことでした」）。
   画面に触れる端末は指について動く。トラックパッドの2本指の横なぞり（横の wheel）でも同じ */
function pageGo(p,n){if(!p){stepDay(n);return}p.style.transition="transform .16s ease-in,opacity .16s";p.style.transform=`translateX(${n>0?-100:100}%)`;p.style.opacity="0.5";setTimeout(()=>stepDay(n),150)}
function pageBack(p){if(!p)return;p.style.transition="transform .2s ease-out,opacity .2s";p.style.transform="";p.style.opacity=""}
function pageDrag(p,dx){if(!p)return;p.style.transition="none";p.style.transform=`translateX(${dx}px)`;p.style.opacity=String(1-Math.min(.4,Math.abs(dx)/900))}
let pnSwipe=null;
document.addEventListener("touchstart",e=>{const pn=e.target.closest&&e.target.closest("#panel");pnSwipe=null;
  if(!pn||e.touches.length!==1||ed||$("ov")||$("mfOv")||e.target.closest("input,textarea,select,.mf-tbl"))return;
  pnSwipe={x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now(),axis:"",dx:0,page:pn.querySelector(".pn-page")}},{passive:true});
document.addEventListener("touchmove",e=>{if(!pnSwipe)return;const dx=e.touches[0].clientX-pnSwipe.x,dy=e.touches[0].clientY-pnSwipe.y;
  if(!pnSwipe.axis&&(Math.abs(dx)>10||Math.abs(dy)>10))pnSwipe.axis=Math.abs(dx)>Math.abs(dy)*1.2?"x":"y";
  if(pnSwipe.axis==="y"){pnSwipe=null;return}
  if(pnSwipe.axis==="x"){pnSwipe.dx=dx;pageDrag(pnSwipe.page,dx);e.preventDefault()}},{passive:false});
document.addEventListener("touchend",()=>{if(!pnSwipe)return;const w=pnSwipe;pnSwipe=null;if(w.axis!=="x")return;
  if(Math.abs(w.dx)>70||(Math.abs(w.dx)>30&&Date.now()-w.t<250))pageGo(w.page,w.dx<0?1:-1);else pageBack(w.page)});
let pnWheel=null;
document.addEventListener("wheel",e=>{const pn=e.target.closest&&e.target.closest("#panel");if(!pn||ed||$("ov")||$("mfOv"))return;
  if(Math.abs(e.deltaX)<=Math.abs(e.deltaY)||Math.abs(e.deltaX)<1)return;   // 縦のなぞり（ふつうのスクロール）はそのまま
  e.preventDefault();
  if(!pnWheel)pnWheel={dx:0,page:pn.querySelector(".pn-page"),done:false,t:0};
  const w=pnWheel;if(w.done)return;
  w.dx-=e.deltaX;clearTimeout(w.t);
  if(Math.abs(w.dx)>140){w.done=true;pageGo(w.page,w.dx<0?1:-1);w.t=setTimeout(()=>{pnWheel=null},700);return}
  pageDrag(w.page,w.dx);
  w.t=setTimeout(()=>{pageBack(w.page);pnWheel=null},140)},{passive:false});
/* ---------- 予定の検索（TimeTreeのように）：上の🔍から。1年前〜2年先の予定を、題名・名前・場所・メモなどで探す ----------
   サーバー（cal.search）の結果に、この端末の最新（まだ送っていない変更・削除）を重ねる。いまの事業のタブの予定だけ */
const SR={open:false,q:"",items:[],loading:false,err:"",more:false,seq:0,timer:0};
function openSearch(){SR.open=true;document.documentElement.classList.add("srchopen");renderSearch();setTimeout(()=>{const i=$("sq");if(i)i.focus()},30)}
function closeSearch(){SR.open=false;clearTimeout(SR.timer);SR.seq++;$("searchRoot").innerHTML="";document.documentElement.classList.remove("srchopen")}
const srTerms=()=>SR.q.split(/[\s\u3000]+/).map(kanaNorm).filter(Boolean);
function srMatch(e,terms){const sg=e.sg||{};const hay=kanaNorm([e.title,e.place,e.memo,(e.tanto||[]).join(" "),(e.users||[]).join(" "),(sg.staff||[]).join(" "),(sg.users||[]).join(" "),sg.reason,sg.note,sg.meetPlace,sg.sendPlace,LMAP[e.label]?.n].join(" "));return terms.every(t=>hay.includes(t))}
function srList(){
  const terms=srTerms();if(!terms.length)return[];
  const ok=e=>e&&!e.deleted&&srMatch(e,terms)&&(S.biz==="all"?bizOf(e)!=="mansion":bizOf(e)===S.biz);
  const local=new Map(allEvents().map(e=>[e.id,e])),out=new Map();
  for(const e of SR.items){const l=local.get(e.id)||e;if(ok(l))out.set(l.id,l)}
  for(const e of local.values())if(ok(e))out.set(e.id,e);
  return[...out.values()].sort((a,b)=>a.date.localeCompare(b.date)||cmp(a,b));
}
function doSearch(){
  clearTimeout(SR.timer);const q=SR.q.trim();const my=++SR.seq;
  if(!q){SR.items=[];SR.loading=false;SR.more=false;drawSearchResults();return}
  SR.loading=true;drawSearchResults();
  SR.timer=setTimeout(async()=>{let r=null,err="";
    try{if(window.SGHost)r=await window.SGHost.call("cal.search",{q,biz:S.biz==="all"?"":S.biz})}catch(e){err="通信できないため、この端末で読み込んだ月の予定だけから探しています。"}
    if(my!==SR.seq)return;SR.items=r?r.items||[]:[];SR.more=!!(r&&r.more);SR.err=err;SR.loading=false;drawSearchResults()},300);
}
function hl(t){let h=esc(t);for(const w of SR.q.split(/[\s\u3000]+/).filter(Boolean)){const ew=esc(w);if(ew&&!/[&;]/.test(ew))h=h.split(ew).join(`<b>${ew}</b>`)}return h}   // 題名の中の言葉を太字に
function drawSearchResults(){
  const box=$("sres");if(!box)return;
  const clr=document.querySelector("[data-sr-clear]");if(clr)clr.hidden=!SR.q;
  if(!SR.q.trim()){box.innerHTML=`<div class="empty">名前・題名・場所などで探せます（1年前〜2年先の予定）。<br>空白で区切ると、すべての言葉を含む予定だけ出ます。</div>`;return}
  const list=srList(),g=new Map();for(const e of list){if(!g.has(e.date))g.set(e.date,[]);g.get(e.date).push(e)}
  let h="";for(const[d,evs]of g){const x=parse(d);
    h+=`<div class="sr-day"><div class="sr-date"><b>${x.getFullYear()}年${x.getMonth()+1}月${x.getDate()}日(${WD[x.getDay()]})</b><span>${evs.length}件の予定</span></div>${evs.map(e=>`<button class="sr-row" data-srev="${esc(e.id)}" style="--c:var(--l-${lab(e.label)})"><span class="ds-bar"></span><span class="ds-body"><span class="sr-t">${bizTag(e)}${hl(ttl(e))}</span><small>${esc(timeText(e))}${e.place?" ・ "+esc(e.place):""}</small></span></button>`).join("")}</div>`}
  box.innerHTML=(SR.err?`<p class="sr-note">${esc(SR.err)}</p>`:"")+(h||`<div class="empty">${SR.loading?"探しています…":"見つかりませんでした"}</div>`)+(SR.loading&&h?`<p class="sr-note">ほかの月も探しています…</p>`:"")+(SR.more?`<p class="sr-note">300件より多く見つかりました。言葉を足してしぼってください。</p>`:"");
}
function renderSearch(){
  if(!SR.open)return;
  if(!$("sq"))$("searchRoot").innerHTML=`<div class="overlay sr-ov" id="srOv"><div class="sheet srsheet" role="dialog" aria-modal="true" aria-label="予定を検索">
    <div class="sr-head"><button class="icon-btn" data-sr-close aria-label="閉じる">×</button><h2>予定を検索</h2><span class="sr-sp"></span></div>
    <div class="sr-bar"><span class="sr-ico" aria-hidden="true">🔍</span><input id="sq" class="input" type="search" enterkeyhint="search" placeholder="名前・題名・場所など" autocomplete="off" value="${esc(SR.q)}"><button type="button" class="sr-clear" data-sr-clear aria-label="消す" hidden>×</button></div>
    <div class="sr-res" id="sres"></div></div></div>`;
  drawSearchResults();
}
function renderList(vis,ps){
  const{start}=gridRange();const tm=S.cursor.getMonth();let html="";
  for(let i=0;i<42;i++){const d=addDays(start,i);if(d.getMonth()!==tm)continue;const k=ymd(d),evs=on(vis,k);if(!evs.length&&!coBar(k))continue;
    const c=[d.getDay()===0&&"su",d.getDay()===6&&"sa",HOL[k]&&"hol"].filter(Boolean).join(" ");
    html+=`<div class="ag-day"><div class="ag-date ${c}">${d.getMonth()+1}/${d.getDate()}<small>${WD[d.getDay()]}曜${HOL[k]?" · "+HOL[k]:""}</small>${coBar(k)}</div><ul class="ev-list">${boxed(evs,e=>evRow(e,ps))}</ul></div>`}
  $("listView").innerHTML=html||`<div class="empty" style="margin-top:8px">${S.loaded?"この月の予定はありません。":"予定を読み込んでいます…"}</div>`;
}
function renderTrash(){
  const tm=S.cursor.getMonth(),y=S.cursor.getFullYear();
  const del=allEvents().filter(e=>e.deleted&&parse(e.date).getMonth()===tm&&parse(e.date).getFullYear()===y).sort((a,b)=>(b.deletedAt||"").localeCompare(a.deletedAt||""));
  const can=db&&S.canWrite&&core;
  $("listView").innerHTML=`<h2>ゴミ箱（${y}年${tm+1}月の予定）</h2><p class="sub">削除した予定は30日間ここに残り、元に戻せます。</p>${del.length?`<div class="ev-list">${del.map(e=>`<div class="trash-row"><div class="grow"><div class="t" style="font-weight:700">${esc(ttl(e))}</div><div class="meta"><span class="time">${parse(e.date).getMonth()+1}/${parse(e.date).getDate()} ${timeText(e)}</span><span>削除：${fmtAt(e.deletedAt)}</span>${e.pending?`<span class="tag-pend">未送信</span>`:""}</div></div><button class="ghost sm" data-restore="${esc(e.id)}" ${can?"":"disabled"}>元に戻す</button></div>`).join("")}</div>`:`<div class="empty">この月に削除された予定はありません。</div>`}`;
}

/* ---------- 受信（読込）：読めなかったときは何も書かない ---------- */
/* 早く出すために：
   ・読んだ月はメモリに覚え（MC）、月を変えたらまずそれを出してから読み直す。前後の月も先に読んでおく
   ・最後に見た月は端末にも覚え（tc:mc1）、開いた直後に出す（表示だけ。読み込みが終わるまで「読み込み中」）
   ・保存したら、サーバーが返した「その日の文書」で表を直す（PATCH。月の読み直しを待たない）。
     読み直しと行き違っても、予定ごとに新しい版（rev）が勝つので、古い表示に戻らない */
const MC=new Map(),PATCH=new Map(),MCKEY="tc:mc1";let SNAP=[];
const rangeOf=c=>{const s=addDays(c,-MON0(c));return{start:s,end:addDays(s,41)}};
const keyOfRange=r=>ymd(r.start)+"|"+ymd(r.end);
function setDocs(docs){SNAP=docs;const t=Date.now();for(const[k,v]of PATCH)if(t-v.at>120000)PATCH.delete(k);S.server=C.mergeDays(docs.concat([...PATCH.values()].map(v=>v.d)))}
function mcPut(k,docs){MC.delete(k);MC.set(k,{docs,at:Date.now()});while(MC.size>8)MC.delete(MC.keys().next().value)}
function bootCache(k){try{const v=JSON.parse(store.get(MCKEY)||"null");return v&&v.k===k&&Array.isArray(v.docs)?v.docs:null}catch{return null}}
function bootSave(k,docs){try{const t=JSON.stringify({k,docs});if(t.length<1500000)store.set(MCKEY,t)}catch{}}
window.__calPatch=docs=>{const at=Date.now();let n=0;
  for(const d of docs){if(!d||!d.date)continue;const key=d.date+"_"+d.shard;PATCH.set(key,{d,at});n++;
    for(const v of MC.values()){const i=v.docs.findIndex(x=>x&&x.date+"_"+x.shard===key);if(i>=0)v.docs[i]=d;else if(d.maxEnd>=v.docs.from&&d.date<=v.docs.to)v.docs.push(d)}}
  if(!n)return false;setDocs(SNAP);render();return true};
function prefetch(){
  if(!db||document.visibilityState==="hidden")return;
  for(const dl of[1,-1]){const r=rangeOf(new Date(S.cursor.getFullYear(),S.cursor.getMonth()+dl,1)),k=keyOfRange(r),c=MC.get(k);
    if(c&&Date.now()-c.at<60000)continue;
    try{db.collection("days").where("maxEnd",">=",ymd(r.start)).where("date","<=",ymd(r.end)).limit(1000).get().then(snap=>{const docs=snap.docs.map(d=>d.data());docs.from=ymd(r.start);docs.to=ymd(r.end);if(!MC.has(k)||MC.get(k).at<Date.now()-1000)mcPut(k,docs);offlineSnap()}).catch(()=>{})}catch{}}
}
/* シフト表から入った予定（ID sh[m|f]年月日_）が以前の書き方（職員その他・①②③つき・送迎表への反映なし）のままなら、
   サーバーに書き直してもらう（2026-11-26 依頼者「変わってない」。シフト表を開かなくても、カレンダーを見ただけで直る）。1つの月は1回だけ頼む */
const SHFIX=new Set();
function shFixCheck(){const H=window.SGHost;if(!H||!H.call||!S.server)return;const want=new Set();
  for(const e of Object.values(S.server)){if(!e||e.deleted)continue;const m=/^sh([mf])(\d{4})(\d{2})\d{2}_/.exec(String(e.id||""));if(!m)continue;
    want.add(`${m[1]}|${m[2]}-${m[3]}`)}   // 書き方や時刻（日勤の時刻など）が変わったときも直るよう、シフト表の予定がある月は1回聞く（書くことが無ければサーバーは何もしない。2026-11-27）
  for(const k of want){if(SHFIX.has(k))continue;SHFIX.add(k);const[g,ym]=k.split("|");
    (async()=>{try{for(let i=0;i<10;i++){const r=await H.call("shift.calFix",{group:g,ym});if(!r||!(r.left>0))break}if(H.pollOnce)H.pollOnce()}catch(e){}})()}}
let pfT;
function subscribe(){
  if(!db)return;unsub?.();S.loaded=false;
  const r=gridRange(),{start,end}=r,k=keyOfRange(r);
  const c=MC.get(k),boot=c?null:bootCache(k);
  if(c)setDocs(c.docs);else if(boot)setDocs(boot);   // 覚えていた分をすぐ出す（表示だけ）
  try{
    unsub=db.collection("days").where("maxEnd",">=",ymd(start)).where("date","<=",ymd(end)).limit(1000)
      .onSnapshot(snap=>{const docs=snap.docs.map(d=>d.data());docs.from=ymd(start);docs.to=ymd(end);mcPut(k,docs);setDocs(docs);S.loaded=true;if(S.dbState==="error")S.dbState="ok";render();appReady();
          bootSave(k,docs);clearTimeout(pfT);pfT=setTimeout(prefetch,800);offlineSnap();shFixCheck()},
        ()=>{S.dbState="error";render()});
  }catch{S.dbState="error";render()}
}
/* 電波がないときに見る「最後に見た予定」（2026-11-17 依頼者「オフラインでも最終みたカレンダーみれるように。電波ないところでも」）。
   入口のページ（なないろのアイコン）の中で開いているときだけ、読んだ月（前後の月も）の予定を入口のページに渡す → 入口がスマホに覚え、電波がないときはそれを出す（見るだけ）。
   ログアウトすると消す（gashost）。送るのは題名・日付・時刻・ラベル・場所だけ */
let osT=0;
/* 入口のページに「最新の予定を出した」と知らせる（入口が開いてすぐ出していた「前に見た予定」を消す。2026-12-15） */
let readySent=false;function appReady(){const H=window.SGHost;if(readySent||!H||!H.wrap||!window.top||window.top===window)return;readySent=true;try{window.top.postMessage({sg:"app-ready"},H.wrap)}catch(x){}}
function offlineSnap(){const H=window.SGHost;if(!H||!H.wrap||!window.top||window.top===window)return;clearTimeout(osT);osT=setTimeout(()=>{try{
  const all=[];let from="",to="";for(const v of MC.values()){if(!v.docs)continue;all.push(...v.docs);if(v.docs.from&&(!from||v.docs.from<from))from=v.docs.from;if(v.docs.to&&v.docs.to>to)to=v.docs.to}
  if(!all.length)return;const m=C.mergeDays(all.concat([...PATCH.values()].map(v=>v.d))),evs=Object.values(core?core.overlay(m):m).filter(e=>e&&!e.deleted&&e.date&&e.endDate>=from&&e.date<=to);
  const LN=Object.fromEntries(LABELS.map(l=>[l.k,l.n])),ev=evs.slice(0,3000).map(e=>({d:e.date,e:e.endDate,a:e.allDay?1:0,s:e.start||"",n:e.end||"",t:String(ttl(e)||"(題名なし)").slice(0,80),l:LN[e.label]||"",g:grpOf(e.label).k,p:String(e.place||"").slice(0,40),b:e.biz==="houkago"?1:e.biz==="mansion"?2:0}));
  const me=H.me||{};window.top.postMessage({sg:"cal-snap",v:1,at:Date.now(),who:String(me.name||""),from,to,ev},H.wrap)}catch(x){}},1500)}
function go(delta){S.cursor=new Date(S.cursor.getFullYear(),S.cursor.getMonth()+delta,1);subscribe();render()}
/* 月の画面・リストを左右になぞると月が変わる（左へ＝次の月、右へ＝前の月） */
let sw=null;
/* 日の一覧（スマホの日の一覧・パソコンの右の日の欄）を左右になぞると前の日・次の日（2026-11-17 依頼者「スマホのこの画面、左右スワイプで日付が変わるように」）。左へ＝次の日 */
function stepDay(n){const nd=addDays(parse(S.sel),n);S.sel=ymd(nd);S.slideIn=n;
  if(nd.getFullYear()!==S.cursor.getFullYear()||nd.getMonth()!==S.cursor.getMonth()){S.cursor=new Date(nd.getFullYear(),nd.getMonth(),1);subscribe()}
  render()}
document.addEventListener("touchstart",e=>{sw=null;
  if(e.touches.length!==1||ed||SR.open||$("ov")||$("mfOv")||!e.target.closest)return;
  if(e.target.closest("input,select,textarea,.mf-tbl"))return;
  if(e.target.closest("#dayOv,#panel"))return;   // 日の一覧・右の日の欄は指についてめくる（dsSwipe・pnSwipe）
  if(S.dayOpen||!e.target.closest("#app")||e.target.closest(".panel"))return;
  sw={x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now()}},{passive:true});
document.addEventListener("touchend",e=>{if(!sw)return;const s=sw;sw=null;const p=e.changedTouches&&e.changedTouches[0];if(!p)return;
  const dx=p.clientX-s.x,dy=p.clientY-s.y;
  if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5||Date.now()-s.t>800)return;
  if(s.day){stepDay(dx<0?1:-1);return}
  go(dx<0?1:-1);const a=$("app");if(a){a.classList.remove("sw-l","sw-r");void a.offsetWidth;a.classList.add(dx<0?"sw-l":"sw-r")}},{passive:true});

/* ---------- 書きかけ（端末に自動保存） ---------- */
const DKEY="tc:draft";
function draftGet(){try{const v=store.get(DKEY);return v?JSON.parse(v):null}catch{return null}}
// 書きかけは入口のページ（端末に残る）にも控える（2026-11-24 依頼者「絶対消えないように」。iPhoneのホーム画面から開くと、この画面の端末の保存は閉じるたびに消えることがある）
const draftMirror=v=>{try{if(window.SGHost&&window.SGHost.wrap)window.top.postMessage({sg:"keep-draft",draft:v||null},window.SGHost.wrap)}catch{}};
function draftWrite(){if(!ed||ed.ro)return;try{readForm(false);const v={id:ed.id,base:ed.base,form:ed.d,savedAt:new Date().toISOString()};store.set(DKEY,JSON.stringify(v));ed.dirty=true;draftMirror(v)}catch{}}
let dT=null;function draftSave(){clearTimeout(dT);dT=setTimeout(()=>{dT=null;draftWrite()},500)}
function draftFlush(){clearTimeout(dT);dT=null;draftWrite()}   // 閉じる前に、書きかけをすぐ残す
function draftDrop(){clearTimeout(dT);dT=null;store.del(DKEY);draftMirror(null)}

/* ---------- ラベルごとの入力項目と、送迎表への反映 ----------
   ラベルを選ぶと、そのラベルで入力する項目が出る。入力内容から「送迎表に反映」(sg) を組み立てる。
   ・ヘルプ … 担当職員・開始時刻・行き先 → 送迎表の【ヘルプ】（担当未定は保留欄）
   ・送迎 … 利用者・迎え（いつもどおり/時間変更/家族送り/受診後送り）・送り（いつもどおり/時間変更/家族迎え）・迎え先・送り先の変更
   ・職員休み … 職員・1日/AM休/PM休/時間 → 休み・半休・不在
   ・利用者休み … 利用者・理由（任意） → 欠席
   ・その他予定 … 時間・場所・担当（職員の予定として送迎表に載せることもできる）
   ・休日出勤 … 職員・時間・その日の部署 → 送迎表の出勤者に入る
   ・勤務時間変更 … 職員・出勤／退勤（いつもどおり or 時刻を変える）・その日の部署・理由 → その日の勤務時間
   ・モニタリング／支援会議 … 利用者・時間・場所・対応者 → 対応者の予定（その時間は送迎と重なると注意が出る） */
const HALF={am:"AM休み",pm:"PM休み"};
/* 職員時間変更の勤務（2026-10-31 依頼者）。ﾏﾝｼｮﾝは送迎表には載るが送迎はしない（noRide）。
   ﾏﾝｼｮﾝの時間は9時間の職員（余村慎・森・窪田）が早6:00〜15:00・遅13:00〜22:00、ほかの職員は早6:00〜14:00・遅14:00〜22:00。早番・遅番は時刻を入れる */
const KINMU=["中抜け","早番","遅番","日勤","早遅ﾏﾝｼｮﾝのみ","早ﾏﾝｼｮﾝのみ","遅ﾏﾝｼｮﾝのみ"];   // 中抜け＝新見さん・野津さん・橋本さんなど（2026-11-05 依頼者）
const KINMU_NORIDE=new Set(["早遅ﾏﾝｼｮﾝのみ","早ﾏﾝｼｮﾝのみ","遅ﾏﾝｼｮﾝのみ"]);
/* 勤務の時刻（2026-11-12 依頼者「ﾏﾝｼｮﾝの出勤で早番は6:00〜14:00、遅番は14:00〜22:00、早遅は6:00〜9:00と17:00〜22:00（中抜け9:00〜17:00）」。
   以前の9時間の職員（余村慎・森・窪田）の 6:00〜15:00／13:00〜22:00 はやめた。押したあと時刻は直せる） */
const KINMU_AWAY={"早遅ﾏﾝｼｮﾝのみ":["09:00","17:00"]};
// 9時間の職員（余村慎・森・窪田）は早 6:00〜15:00・遅 13:00〜22:00（2026-11-12 依頼者「この3人は早6:00〜15:00、遅13:00〜22:00」。余村和さんは8時間）
const MANSION9=n=>/^(余村慎|森|窪田)$/.test(n||"");
function kinmuTimes(k,name){const n9=MANSION9(name),e=["06:00",n9?"15:00":"14:00"],l=[n9?"13:00":"14:00","22:00"];
  return{"日勤":["08:30","17:30"],"早番":e,"遅番":l,"早遅ﾏﾝｼｮﾝのみ":["06:00","22:00"],"早ﾏﾝｼｮﾝのみ":e,"遅ﾏﾝｼｮﾝのみ":l}[k]||null}
/* 理由の欄に「勤務・理由」として持つ（例：早ﾏﾝｼｮﾝのみ・送迎の応援） */
const splitKinmu=r=>{const k=KINMU.find(x=>r===x||String(r||"").startsWith(x+"・"));return k?[k,String(r).slice(k.length+1)]:["",r||""]};
function applyKinmu(w,d){if(!w.kinmu)return;
  if(w.kinmu==="中抜け"){const si=staffInfo((w.staff||[])[0],d&&d.date,d&&bizOf(d));   // いつもの勤務時間と中抜けを最初から入れる（直せる）
    w.wsM="time";w.weM="time";w.wstart=si.t?hm2(si.t[0]):"";w.wend=si.t?hm2(si.t[1]):"";w.awM="time";w.afrom=si.a?hm2(si.a[0]):"";w.ato=si.a?hm2(si.a[1]):"";return}
  const t=kinmuTimes(w.kinmu,(w.staff||[])[0]);w.wsM="time";w.weM="time";if(t){w.wstart=t[0];w.wend=t[1]}else{w.wstart="";w.wend=""}
  const a=KINMU_AWAY[w.kinmu];if(a){w.awM="time";w.afrom=a[0];w.ato=a[1]}else if(w.awM==="time"&&KINMU_AWAY["早遅ﾏﾝｼｮﾝのみ"][0]===w.afrom&&KINMU_AWAY["早遅ﾏﾝｼｮﾝのみ"][1]===w.ato){w.awM="same";w.afrom="";w.ato=""}}
/* 中抜けの日の勤務：「09:30〜14:00 と 16:00〜19:00」 */
function awayTwo(d,w){if((w.awM||"same")!=="time"||!w.afrom||!w.ato)return"";if(d.label==="hwork")return d.start&&d.end?`勤務は ${d.start}〜${w.afrom} と ${w.ato}〜${d.end} になります。`:"";const si=staffInfo((w.staff||[])[0],d.date,bizOf(d));
  const st=w.wsM==="time"&&w.wstart?w.wstart:si.t?hm2(si.t[0]):"",en=w.weM==="time"&&w.wend?w.wend:si.t?hm2(si.t[1]):"";
  return st&&en?`勤務は ${st}〜${w.afrom} と ${w.ato}〜${en} になります。`:""}
const hm1=t=>String(t||"").replace(/^0(\d:)/,"$1");   // 09:30 → 9:30
const hm2=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||""));return m?`${pad(Number(m[1]))}:${m[2]}`:""};
/* 職員のいつもの勤務時間（t、曜日ごとはその曜日）と中抜け（a）。送迎表の職員のタブから（names.list の staffDept） */
function staffInfo(name,date,biz){if(!name)return{};const sd=SGN.staffDept||{};
  const eds=biz==="houkago"?["v3","v2","v1"]:String(date)>="2026-11-01"?["v2","v1","v3"]:["v1","v2","v3"];
  for(const e of eds){const x=(sd[e]||{})[name];if(x){const wd=date?String(parse(date).getDay()):"";return{t:(x.sb&&x.sb[wd])||x.t||null,a:x.a||null}}}return{}}
/* 休みの形：1日・AM休み・PM休み・中抜け・時間休み。中抜け・時間休みは時刻で（理由の欄に種類を持つ） */
const LEAVE_T={naka:"中抜け",hours:"時間休み"};
const hoursText=d=>{const m=minOf(d.end)-minOf(d.start);if(!(m>0))return"時間休み";const h=Math.floor(m/60),r=m%60;return`${h?h+"時間":""}${r===30&&h?"半":r?r+"分":""}休み`};
const SGT_SHORT={staff_off:"職員の休み",staff_plan:"職員の予定",user_absent:"欠席",user_time:"送迎の変更",user_extra:"利用日外利用",help:"ヘルプ",hwork:"休日出勤",shift:"職員時間変更",help_cancel:"ヘルプキャンセル",liberta:"リベルタ"};
const PICK={user:["体調不良","受診","家族の用事","ショートステイ"],shift:["早出","早出残業","遅出","残業","遅刻・早退"]};
const NO_MEET={fam:"家族送り",clinic:"受診後送り"},NO_SEND={fam:"家族迎え"};   // 以前の選び方（fam/clinic）。今は送迎表のルールの「家族送り・家族迎えなど」（names.list の noRide）から選ぶ
/* 迎え・送りの「送迎なし」の理由（2026-11-05 依頼者「家族送りなどもルールで追加・変更・削除できるように」）。選んだ値は "r:理由"。送迎表の「迎えなし・送りなし」の理由としてそのまま出る */
/* 家族迎え16:30 のように、送迎なしの理由に時刻を付ける（2026-11-06 依頼者「森 家族迎え16:30」）。送迎表には理由の文字のまま入る */
const nrSplit=v=>{const m=/^(.*?)(\d{1,2}:\d{2})$/.exec(String(v||""));return m&&m[1]?[m[1],m[2]]:[String(v||""),""]};
const nrWithT=(r,t)=>{const m=/^(\d{1,2}):(\d{2})$/.exec(t||"");return r&&m?`${r}${Number(m[1])}:${m[2]}`:r};
// 「その他」（2026-11-12 依頼者「送迎なしの理由にその他を送り・迎えそれぞれに」）：理由は打った文字（w.nrmo/w.nrso）
const nrOther=k=>{const w=ed&&ed.d&&ed.d.w;return String((w&&(k==="meet"?w.nrmo:w.nrso))||"").trim()};
const nrReason=(k,m)=>!m||m==="same"||m==="time"||m==="go"?"":m==="other"?(nrOther(k)||"その他"):String(m).startsWith("r:")?String(m).slice(2):(k==="meet"?NO_MEET:NO_SEND)[m]||"";
// 選択肢：ルールの理由（今の予定が以前の理由ならそれも残す＝開いて保存しても消えない）
/* いつもは家族送り・家族迎え（送迎なし）の利用者（馬場・猪原など。names.list の fm/fs）：送迎変更で「こちらから迎える／送る」（2026-11-11 依頼者） */
/* ヘルプキャンセル：その人のいつものヘルプ（names.list の helps＝週間パターン、放課後デイは kidHelps）と、選んだ時刻（2026-11-27） */
const defHelps=(w,d)=>{const nm=(w.users||[])[0];if(!nm||!d||!d.date)return[];const src=bizOf(d)==="houkago"?(SGN.kidHelps||{}):(SGN.helps||{});return(src[nm]||{})[String(parse(d.date).getDay())]||[]};
const hcTimes=w=>w.hcM==="pick"||w.hcM==="time"?[...new Set([...(w.hcSel||[]),w.hct].map(hm2).filter(Boolean))].sort():[];
const famOf=(w,k)=>{const u=(SGN.users||[]).find(x=>x.name===(w.users||[])[0]);return u?(k==="meet"?u.fm:u.fs)||"":""};
/* その利用者のその日のいつもの迎え・送りの時刻（names.list の tm・tb）。「時間・場所変更」の時刻に薄い灰色で入れる（2026-11-12 依頼者） */
const defTimeOf=(k,w,d)=>{const nm=(w.users||[])[0];if(!nm||!d)return"";const src=bizOf(d)==="houkago"?(SGN.kids||[]):(SGN.users||[]);const u=src.find(x=>x.name===nm);if(!u)return"";
  const wd=parse(d.date).getDay(),i=k==="meet"?0:1,b=(u.tb||{})[wd];const v=(b&&b[i])||(u.tm||[])[i]||"";const m=/^(\d{1,2}):(\d{2})$/.exec(v);return m?`${m[1].padStart(2,"0")}:${m[2]}`:""};
const goOpt=(L,k,w)=>(L==="ride"||L==="rsend")&&(famOf(w,k)||w[k+"M"]==="go")?[["go",k==="meet"?"こちらから迎える":"こちらから送る"]]:[];
const goHint=(L,k,w)=>{if(L!=="ride"&&L!=="rsend")return"";const f=famOf(w,k);if(w[k+"M"]==="go")return`<p class="by sghint" data-go-hint="${k}">いつもは「${esc(f||"家族")}」の人です。この日だけ${k==="meet"?"迎え":"送り"}に行きます（送迎表の${k==="meet"?"迎え":"送り"}の未割当に出ます。担当は送迎表で決めます）。</p>`;
  return f?`<p class="by sghint" data-go-hint="${k}">いつもは「${esc(f)}」です。こちらから${k==="meet"?"迎えに行く":"送る"}日は「${k==="meet"?"こちらから迎える":"こちらから送る"}」を選んでください。</p>`:""};
const nrOpts=(k,cur)=>{const l=nrList(k).slice(),c=nrReason(k,cur);if(c&&!l.includes(c))l.push(c);return l.map(t=>["r:"+t,t])};
const nrList=k=>{const d=k==="meet"?["家族送り","受診後送り"]:["家族迎え"];const l=SGN.noRide&&Array.isArray(SGN.noRide[k])?SGN.noRide[k]:d;return l.length?l:d};
const LABEL_OF_SG={staff_off:"leave",user_absent:"user",user_time:"ride",user_extra:"extra",help:"help",hwork:"hwork",shift:"shift",staff_plan:"other",help_cancel:"hcancel",liberta:"liberta"};
const PLAN_LABELS=["monitor","shien","nintei","idou","mendan"];   // 面談（2026-12-11 依頼者のツリー「ﾓﾆﾀﾘﾝｸﾞ等」）もモニタリングと同じ入れ方
   // 移動支援（2026-12-10 依頼者「利用者のラベルに移動支援」）も同じ入れ方   // 認定調査（2026-11-12 依頼者）もモニタリング・支援会議と同じ入れ方
const LE_LABELS=["late","early"];   // 遅刻（○時出勤）・早退（○時早退）＝中身は職員時間変更（2026-11-06 依頼者）             // モニタリング・支援会議：利用者・時間・場所・対応者。対応者の予定として送迎表に入る
let SGN={staff:[],users:[],depts:[],places:[],yomi:{},staffDept:{},noRide:null,loaded:false};
/* 職員のその日のいつもの部署（送迎表の版：放課後デイ＝りんく・ぷれいす版、生活介護は11/1から新体制版）。曜日で違う人はその曜日の部署 */
function usualDept(name,date,biz){if(!name)return"";const sd=SGN.staffDept||{};
  const eds=biz==="houkago"?["v3","v2","v1"]:String(date)>="2026-11-01"?["v2","v1","v3"]:["v1","v2","v3"];
  for(const e of eds){const x=(sd[e]||{})[name];if(x){const wd=date?String(parse(date).getDay()):"";return(x.w&&x.w[wd])||x.d||""}}return""}
/* 名前の一覧（利用者など）。2026-11-23 依頼者「ヘルプで利用者が選択できない。候補が出ない」：以前は読めなかったとき利用者を空のまま「見つかりません」と出していた。
   → 3回まで読み直す。読めた一覧は端末にも覚え（sg:names1）、読めないときはそれを使う。それも無ければ理由と「もう一度読む」を出す（namesErr） */
let namesErr="";
async function loadNames(){
  const H=window.SGHost;if(!H)return;
  let r=null,why="";
  for(let i=0;i<3&&!r;i++){try{r=await H.call("names.list");if(!r||!Array.isArray(r.users)){r=null;why="中身が空でした"}}catch(e){why=(e&&(e.message||e.code))||"通信できませんでした";if(i<2)await new Promise(f=>setTimeout(f,1500*(i+1)))}}
  if(r){try{localStorage.setItem("sg:names1",JSON.stringify(r))}catch{}namesErr=""}
  else{try{const o=JSON.parse(localStorage.getItem("sg:names1")||"null");if(o&&Array.isArray(o.users))r=o}catch{}namesErr=r?"":why||"読み込めませんでした"}
  if(!H.directory().length)await H.loadDirectory();
  SGN={staff:H.directory().filter(d=>d.no!=="000").map(d=>({name:d.name,dept:d.no})),users:r?r.users||[]:SGN.users,kids:r?r.kids||[]:(SGN.kids||[]),staffBiz:r?r.staffBiz||{}:(SGN.staffBiz||{}),staffDept:r?r.staffDept||{}:(SGN.staffDept||{}),depts:r?r.depts||[]:SGN.depts,places:r?r.places||[]:SGN.places,noRide:r&&r.noRide?r.noRide:SGN.noRide,helps:r?r.helps||{}:(SGN.helps||{}),kidHelps:r?r.kidHelps||{}:(SGN.kidHelps||{}),yomi:r?r.yomi||{}:SGN.yomi,loaded:true};
}
const meInfo=()=>window.SGHost&&window.SGHost.me||{};
const canLabel=k=>true;   // すべてのラベルをすべての職員が使える（2026-10-31 依頼者。以前は利用者が関わるラベルは送迎表の担当者だけ）
const selfOnly=()=>false;   // ほかの職員の予定も入れられる（2026-10-31 依頼者。以前は一般職員は自分の分だけ）
function sgText(sg){if(!sg)return"";const who=[...(sg.staff||[]),...(sg.users||[])];const t=sg.half?HALF[sg.half]:SGT_SHORT[sg.type]||"";return`送迎表：${t}（${who.slice(0,4).join("・")}${who.length>4?` 他${who.length-4}名`:""}）`}
/* 予定 → 入力欄の状態(w)。ラベルを切り替えても、選んだ人はそのまま残す */
function workOf(d){
  const sg=d.sg||{};
  const[kinmu,reason]=sg.type==="shift"?splitKinmu(sg.reason):["",sg.reason||""];
  return{staff:[...(sg.staff||d.tanto||[])],users:[...(sg.users||d.users||[])],reason:sg.type==="staff_off"?"":reason,kinmu,dest:sg.type==="help"&&sg.note!==(sg.users||[])[0]?sg.note||"":"",dept:sg.dept||"",
    leave:sg.half||(sg.type==="staff_off"&&!d.allDay?(sg.reason==="時間休み"?"hours":"naka"):"day"),
    meetM:sg.noMeet?"r:"+nrSplit(sg.noMeet)[0]:sg.goMeet?"go":sg.meet||sg.meetPlace||sg.meetTbd?"time":"same",sendM:sg.noSend?"r:"+nrSplit(sg.noSend)[0]:sg.goSend?"go":sg.send||sg.sendPlace||sg.sendTbd?"time":"same",meet:sg.meet||"",send:sg.send||"",mplace:sg.meetPlace||"",splace:sg.sendPlace||"",mtm:sg.meetTbd?"tbd":!sg.meet&&sg.meetPlace?"keep":"time",stm:sg.sendTbd?"tbd":!sg.send&&sg.sendPlace?"keep":"time",
    hcM:(sg.ats||[]).length||sg.at?"pick":"all",hcSel:(sg.ats||[]).length?sg.ats:sg.at?[sg.at]:[],hct:"",lib:sg.lib||"off",lf:sg.lfrom||"am",lto:sg.lto||"pm",
    lt:sg.type==="shift"?sg.wstart||"":"",ltm:sg.type==="shift"&&sg.tbd?"tbd":"time",ltr:sg.type==="shift"&&sg.tbd?sg.note||"":"",et:sg.type==="shift"?sg.wend||"":"",
    nrmt:nrSplit(sg.noMeet)[1],nrst:nrSplit(sg.noSend)[1],
    awM:sg.afrom?"time":sg.noAway?"none":"same",afrom:sg.afrom||"",ato:sg.ato||"",
    plan:sg.type==="staff_plan",koma:!d.noKoma,libOnly:!!sg.libOnly,shuku:!!sg.shuku,toku:sg.type==="staff_off"&&!!sg.toku,tokuK:sg.type==="staff_off"&&sg.toku?sg.note||"":"",wsM:sg.wstart?"time":"same",weM:sg.wend?"time":"same",wstart:sg.wstart||"",wend:sg.wend||"",
    ...helpDurOf(sg,d)};   // ヘルプの時間（分）。決まった長さでなければ「終わりの時刻で」（2026-11-19 依頼者「2時間までしか入れられない。制限とって」）
}
const HELP_DURS=["30","60","90","120","180","240"];
function helpDurOf(sg,d){
  if(!(sg.type==="help"&&d.start&&d.end))return{hdur:"60",hend:""};
  const m=minOf(d.end)-minOf(d.start);
  return m>0&&HELP_DURS.includes(String(m))?{hdur:String(m),hend:""}:{hdur:"end",hend:d.end};
}
// 迎え変更・送り変更（2026-12-03 依頼者「送迎変更を迎え変更と送り変更に」）：迎え変更は迎えだけ、送り変更は送りだけを見る（以前の両方入った予定は rideBoth で両方）
const rideW=(label,w)=>label==="ride"&&!w.rideBoth?Object.assign({},w,{sendM:"same",send:"",splace:""}):label==="rsend"?Object.assign({},w,{meetM:"same",meet:"",mplace:""}):w;
/* 入力欄の状態 → 送迎表に反映する内容 */
function sgOf(label,w,d){
  w=rideW(label,w);
  const dfl=k=>d?defTimeOf(k,w,d):"",tm0=k=>w[k==="meet"?"mtm":"stm"]||"time",tbd=k=>w[k+"M"]==="time"&&tm0(k)==="tbd",tval=k=>{const m=w[k+"M"],v=w[k]||"";if(m==="go")return v;if(m!=="time"||tm0(k)!=="time")return"";return v&&v!==dfl(k)?v:""};
  const base={staff:[...w.staff],users:[...w.users],meet:"",send:"",noMeet:"",noSend:"",half:"",reason:"",note:"",dept:"",wstart:"",wend:"",meetPlace:"",sendPlace:""};
  if(label==="leave")return Object.assign(base,{type:"staff_off",users:[],half:w.leave==="am"||w.leave==="pm"?w.leave:"",reason:LEAVE_T[w.leave]||""},w.toku?{toku:true,note:String(w.tokuK||"").trim().slice(0,40)}:{});   // 特別休暇（忌引・育休など。2026-11-30 依頼者）
  if(label==="user")return Object.assign(base,{type:"user_absent",staff:[],reason:w.reason});
  if(label==="ride"||label==="rsend"||label==="extra")return Object.assign(base,{type:label==="extra"?"user_extra":"user_time",staff:[],meet:tval("meet"),send:tval("send"),...(label!=="extra"&&w.meetM==="go"?{goMeet:true}:{}),...(tbd("meet")?{meetTbd:true}:{}),...(tbd("send")?{sendTbd:true}:{}),...(label!=="extra"&&w.sendM==="go"?{goSend:true}:{}),noMeet:nrWithT(w.meetM==="other"?String(w.nrmo||"").trim():nrReason("meet",w.meetM),w.nrmt),noSend:nrWithT(w.sendM==="other"?String(w.nrso||"").trim():nrReason("send",w.sendM),w.nrst),
    meetPlace:w.meetM==="time"||w.meetM==="go"?w.mplace.trim():"",sendPlace:w.sendM==="time"||w.sendM==="go"?w.splace.trim():""});   // 迎えなし・送りなしのときは行き先なし
  if(label==="help")return Object.assign(base,{type:"help",note:w.dest.trim()});   // 担当職員は選べる（2026-11-30 依頼者）。空なら送迎表の保留欄に入り、担当者が割り当てる
  // 遅刻：時刻未定（用事が済み次第出勤。2026-11-16 依頼者「病院受診後終わり次第出社で正確な時間がわからない」）＝tbd・用事は note・見込みの時刻があれば wstart
  if(label==="late")return Object.assign(base,{type:"shift",users:[],wstart:w.lt||"",reason:"遅刻"},w.ltm==="tbd"?{tbd:true,note:String(w.ltr||"").trim()}:{});
  if(label==="early")return Object.assign(base,{type:"shift",users:[],wend:w.et||"",reason:"早退"});
  if(label==="liberta")return Object.assign(base,{type:"liberta",staff:[],lib:w.lib==="on"?"on":"off",lfrom:w.lf==="pm"?"pm":"am",lto:w.lto==="am"?"am":"pm"});
  if(label==="hcancel"){const ts=hcTimes(w);return Object.assign(base,{type:"help_cancel",staff:[]},ts.length===1?{at:ts[0]}:ts.length?{ats:ts}:{})}
  if(label==="hwork")return Object.assign(base,{type:"hwork",users:[],dept:w.dept},   // 休日出勤の中抜け（2026-11-10 依頼者「6:00〜9:00と17:00〜22:00のときは9:00〜17:00が不在の網掛けに」）
    w.awM==="time"&&w.afrom&&w.ato?{afrom:w.afrom,ato:w.ato}:{},w.awM==="none"?{noAway:true}:{},w.libOnly?{libOnly:true}:{},w.shuku?{shuku:true}:{});
  if(label==="shift")return Object.assign(base,{type:"shift",users:[],dept:w.dept,reason:[w.kinmu,w.reason].filter(Boolean).join("・"),wstart:w.wsM==="time"?w.wstart:"",wend:w.weM==="time"?w.wend:""},KINMU_NORIDE.has(w.kinmu)?{noRide:true}:{},
    w.awM==="time"&&w.afrom&&w.ato?{afrom:w.afrom,ato:w.ato}:{},w.awM==="none"?{noAway:true}:{},w.libOnly&&!KINMU_NORIDE.has(w.kinmu)?{libOnly:true}:{});
  if(PLAN_LABELS.includes(label))return Object.assign(base,{type:"staff_plan"});
  if((label==="other"||label==="sother")&&w.plan)return Object.assign(base,{type:"staff_plan",users:[]});
  return null;
}
const minOf=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(t||"");return m?Number(m[1])*60+Number(m[2]):0};
const addMin=(t,n)=>{const m=/^(\d{1,2}):(\d{2})$/.exec(t||"");if(!m)return"";const x=Math.min(23*60+59,Number(m[1])*60+Number(m[2])+n);return`${pad(Math.floor(x/60))}:${pad(x%60)}`};
/* ラベルによって、終日かどうかは入力欄から決まる */
function fixTimes(d){
  const w=d.w;
  if(d.label==="leave"&&w.leave==="time")w.leave="naka";   // 以前の「時間で」は中抜け
  if(d.label==="leave")d.allDay=!LEAVE_T[w.leave];
  else if(d.label==="hcancel"||d.label==="liberta")d.allDay=true;
  else if(d.label==="ikiiki"){if(d.allDay||!d.start){d.start="17:00";d.end="09:00"}d.allDay=false}   // いきいき：入る日時〜帰る日時（2026-11-27）
  else if(d.label==="user"||d.label==="ride"||d.label==="rsend"||d.label==="extra"||d.label==="shift"||LE_LABELS.includes(d.label))d.allDay=true;
  else if(d.label==="help"){d.allDay=false;d.endDate=d.date;if(d.start)d.end=w.hdur==="end"?(w.hend||""):addMin(d.start,Number(w.hdur)||60)}   // ヘルプは開始時刻と時間（30分・1時間など）か、終わりの時刻
  else if(d.label==="hwork"||PLAN_LABELS.includes(d.label))d.allDay=false;
  if(d.label==="leave"&&w.leave!=="day")d.endDate=d.date;
  if(d.tbd&&TBD_OK(d.label))d.allDay=true;else d.tbd=false;   // 時間未定は時刻なし（終日と同じ持ち方＋tbd）
}
const staffSelf=d=>selfOnly()&&(d.label==="leave"||d.label==="hwork"||d.label==="shift"||LE_LABELS.includes(d.label));
function drawSg(){
  if(!ed)return;const box=$("sgArea");if(!box)return;
  const d=ed.d,w=d.w,ro=ed.ro,me=meInfo(),L=d.label,dis=ro?"disabled":"";
  // 職員休み・休日出勤・職員時間変更の新しい予定は、最初は自分（職員のとき）。×で外してほかの職員を選べる（2026-10-31〜 ほかの人の分も入れられる）
  if(!ro&&!ed.id&&!w.selfDone&&["leave","hwork","shift","late","early"].includes(L)){w.selfDone=true;if(!w.staff.length&&me.name&&SGN.staff.some(x=>x.name===me.name))w.staff=[me.name]}
  const chips=(kind)=>{const list=w[kind];return list.length?`<div class="sgchips">${list.map(n=>`<span class="sgchip">${esc(n)}${ro?"":`<button type="button" data-sgrm="${kind}" data-name="${esc(n)}" aria-label="外す">×</button>`}</span>`).join("")}</div>`:""};
  // 1つの予定に1人（休み・送迎・ヘルプなど）：1人選んだら検索の欄は出さない（変えるときは×で外す）
  const picker=(kind,ph)=>ro?"":oneOnly(L,kind)&&(w[kind]||[]).length?hint("1つの予定に1人です。ほかの人は別の予定で入れてください（変えるときは×で外します）。"):`<input class="input" id="f-sgq-${kind}" placeholder="${ph}" autocomplete="off" value="${esc(w["q_"+kind]||"")}">${w["q_"+kind]?`<p class="by sghint" data-sg-unpicked="${kind}" style="color:var(--warn,#b45309)">「${esc(w["q_"+kind])}」はまだ選ばれていません。下の一覧から名前を押してください。</p>`:""}<div class="sghits" id="sghits-${kind}" hidden></div>`;
  const who=(kind,title,ph,empty)=>`<div class="sgsub"><span class="lbl2">${title}</span>${chips(kind)||`<span class="by">${empty||"まだ選ばれていません"}</span>`}${picker(kind,ph)}</div>`;
  const self=`<div class="sgsub"><span class="lbl2">職員</span><div class="sgchips"><span class="sgchip" style="padding-right:10px">${esc(me.name||"")}（自分）</span></div></div>`;
  const radios=(name,cur,opts)=>`<div class="labels" role="radiogroup">${opts.map(([k,l])=>`<label style="--c:var(--l-${L})"><input type="radio" name="${name}" value="${esc(k)}" ${String(cur)===k?"checked":""} ${dis}><span>${esc(l)}</span></label>`).join("")}</div>`;
  const text=(id,val,ph,list,title)=>`<div class="sgsub"><label class="lbl2" for="${id}">${title}</label>${list?`<div class="fills">${list.map(x=>`<button type="button" class="fill${val===x?" on":""}" data-fill="${id}" data-v="${esc(x)}" ${dis}>${esc(x)}</button>`).join("")}</div>`:""}<input class="input" id="${id}" maxlength="40" value="${esc(val)}" placeholder="${ph}" ${ro?"readonly":""}></div>`;
  // その日の部署：最初からその職員のいつもの部署（嫁島・津田など）を出す。いつもと同じなら変更なしとして持つ（2026-10-31 依頼者）
  const dept=()=>{const u=usualDept((w.staff||[])[0],d.date,bizOf(d)),cur=w.dept||u;
    return`<div class="sgsub"><label class="lbl2" for="w-dept">その日の部署</label><select class="input" id="w-dept" ${dis}>${cur?"":`<option value="">（職員を選ぶと出ます）</option>`}${[...new Set((u?[u]:[]).concat(SGN.depts,w.dept?[w.dept]:[]))].map(v=>`<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(v)}${v===u?"（いつも）":""}</option>`).join("")}</select></div>`};
  // 送迎変更の時刻：まだ入れていなければ、いつもの時刻を薄い灰色で入れておく（data-dflt。直すと黒字。いつもと同じ時刻のままなら時刻は変えない＝sgOf）
  // 「時間・場所変更」の時刻：いつもの時刻のまま（場所だけ変える）／時刻を変える／未定（2026-12-09 依頼者「場所だけ変えて時間未定の場合もある」「時間変わらず、場所だけ変わる場合もある」）
  const tmR=(name,cur,id,tv,lbl,opts,dflt,tk)=>{const v=tv||dflt||"",grey=!!dflt&&v===dflt,tmv=cur==="time"&&tk?(w[tk]||"time"):"time";return`<div class="sgsub"><span class="lbl2">${lbl}</span>${radios(name,cur,opts)}${cur==="time"&&tk?`<div class="sgsub" data-tm="${tk}" style="margin:6px 0 0"><span class="lbl2">${lbl}の時刻</span>${radios("w-"+tk,tmv,[["keep","いつもの時刻のまま"+(dflt?`（${dflt.replace(/^0/,"")}）`:"")],["time","時刻を変える"],["tbd","未定（まだ分からない）"]])}</div>`:""}${tmv==="keep"?`<span class="by sghint" data-keep-note>時刻はそのままで、${lbl}先だけ変えます。下に${lbl}先を入れてください。</span>`:tmv==="tbd"?`<span class="by sghint" data-tbd-note>時刻は送迎表の便のまま（いつもの時刻）です。決まったらこの予定を開いて時刻を入れてください。</span>`:cur==="time"||cur==="go"?`<input class="input${grey?" dflt":""}" type="time" id="${id}" value="${esc(v)}" step="300" aria-label="${lbl}の時刻"${dflt?` data-dflt="${esc(dflt)}"`:""} ${ro?"readonly":""}>${dflt&&cur==="time"?`<span class="by sghint" data-dflt-note>いつもは ${esc(dflt.replace(/^0/,""))}</span>`:""}`:""}</div>`};
  const tm=(name,cur,id,tv,lbl,opts)=>`<div class="sgsub"><span class="lbl2">${lbl}</span>${radios(name,cur,opts)}${cur==="time"||cur==="go"?`<input class="input" type="time" id="${id}" value="${esc(tv)}" step="300" aria-label="${lbl}の時刻" ${ro?"readonly":""}>`:""}</div>`;
  // 中抜け（いない時間）：いつもどおり（送迎表の職員のタブの中抜け）／この日だけ時間を入れる／この日はなし。勤務は「〜」と「〜」の2つになる
  // 家族送り・家族迎えなどを選んだら、時刻も入れられる（わかるときだけ。例：家族迎え 16:30）
  const nrO=(id,cur,val,k)=>cur==="other"?`<div class="sgsub" data-nro="${k}"><label class="lbl2" for="${id}">${k==="meet"?"迎え":"送り"}なしの理由（その他）</label><input class="input" id="${id}" maxlength="30" value="${esc(val||"")}" placeholder="${k==="meet"?"例：祖母送り・施設から直接":"例：ショートへ・祖母迎え"}" autocomplete="off" ${ro?"readonly":""}></div>`:"";
  const nrT=(id,cur,val,k)=>String(cur||"").startsWith("r:")||cur==="other"?`<div class="sgsub" data-nrt="${k}"><label class="lbl2" for="${id}">${esc(cur==="other"?(nrOther(k)||"その他"):String(cur).slice(2))}の時刻（わかれば）</label><input class="input" type="time" id="${id}" value="${esc(val||"")}" step="300" ${ro?"readonly":""}></div>`:"";
  const awayRow=(d,w)=>{const si=staffInfo((w.staff||[])[0],d.date,bizOf(d)),ua=si.a?`${si.a[0]}〜${si.a[1]}`:"";const cur=w.awM||"same";
    const opts=[["same",ua?`いつもどおり（${ua}）`:"なし（いつもどおり）"],["time","時間を入れる"],...(ua?[["none","この日はなし"]]:[])];
    const two=awayTwo(d,w);
    return`<div class="sgsub" data-away-row><span class="lbl2">中抜け（いない時間）</span>${radios("w-aw",cur,opts)}${cur==="time"?`<span class="awt"><input class="input" type="time" id="w-awf" value="${esc(w.afrom||"")}" step="300" aria-label="中抜けの始まり" ${ro?"readonly":""}><span>〜</span><input class="input" type="time" id="w-awt" value="${esc(w.ato||"")}" step="300" aria-label="中抜けの終わり" ${ro?"readonly":""}></span>`:""}</div>`
      +(cur==="time"?`<div data-away-two>${two?hint(two+"中抜けの時間は送迎・ヘルプに入りません（入っている便・予定は保留へ移ります）。"):""}</div>`:"")};
  const hint=t=>`<p class="by sghint">${t}</p>`;
  const place=(id,val,title,ph)=>`<div class="sgsub"><label class="lbl2" for="${id}">${title}</label><input class="input" id="${id}" maxlength="40" list="w-place-list" value="${esc(val)}" placeholder="${ph}" autocomplete="off" ${ro?"readonly":""}></div>`;
  let h="";
  if(!canLabel(L)&&!ro)h=hint("このラベルは送迎表の担当者が入力します。");
  else if(L==="help")h=who("users","利用者","利用者の名前で検索")
    +`<div class="sgsub"><label class="lbl2" for="w-dest">行き先（家以外のときだけ）</label><input class="input" id="w-dest" maxlength="40" value="${esc(w.dest)}" placeholder="例：○○病院" autocomplete="off" ${ro?"readonly":""}></div>`
    +(d.tbd?"":`<div class="sgsub"><span class="lbl2">ヘルプの時間</span>${radios("w-hdur",String(w.hdur||60),[["30","30分"],["60","1時間"],["90","1時間半"],["120","2時間"],["180","3時間"],["240","4時間"],["end","終わりの時刻で"]])}${String(w.hdur)==="end"?`<span class="awt"><span>〜</span><input class="input" type="time" id="w-hend" value="${esc(w.hend||"")}" step="300" aria-label="ヘルプの終わりの時刻" data-help-end ${ro?"readonly":""}></span>`:""}</div>`)
    +who("staff","担当職員（決まっていなければ空けておく）","職員の名前で検索")
    +hint((w.staff||[]).length?"開始時刻に、送迎表の担当職員の欄へ【ヘルプ】として入ります（選んだ時間の長さ）。":"開始時刻に、送迎表の「保留」欄へ【ヘルプ】として入ります（選んだ時間の長さ）。担当職員が決まっていれば上で選んでください。決まっていなければ送迎表で割り当てます。");
  else if(L==="ride"||L==="rsend"||L==="extra")h=who("users","利用者","利用者の名前で検索")
    // 「時間・場所変更」（2026-11-12 依頼者「時間変更を時間場所変更に。時間にはその利用者のその日のいつもの時刻を薄い灰色で」）：時刻の欄と迎え先・送り先の欄はこれを選んだときだけ
    // 迎え変更は迎えだけ・送り変更は送りだけ（2026-12-03。以前の両方入った予定 rideBoth は両方）
    +(L==="rsend"?"":tmR("w-meet",w.meetM,"w-meett",w.meet,"迎え",[["same",L==="extra"?"いつもの時刻":"いつもどおり"],["time","時間・場所変更"],...goOpt(L,"meet",w),...nrOpts("meet",w.meetM),["other","その他"]],defTimeOf("meet",w,d),"mtm")+nrO("w-nrmo",w.meetM,w.nrmo,"meet")+goHint(L,"meet",w)
    +nrT("w-nrmt",w.meetM,w.nrmt,"meet")
    +(w.meetM==="time"||w.meetM==="go"?place("w-mplace",w.mplace,"迎え先の変更（いつもと違うときだけ）","例：実家・ﾘﾍﾞ"):""))
    +(L==="ride"&&!w.rideBoth?"":tmR("w-send",w.sendM,"w-sendt",w.send,"送り",[["same",L==="extra"?"いつもの時刻":"いつもどおり"],["time","時間・場所変更"],...goOpt(L,"send",w),...nrOpts("send",w.sendM),["other","その他"]],defTimeOf("send",w,d),"stm")+nrO("w-nrso",w.sendM,w.nrso,"send")+goHint(L,"send",w)
    +nrT("w-nrst",w.sendM,w.nrst,"send")
    +(w.sendM==="time"||w.sendM==="go"?place("w-splace",w.splace,"送り先の変更（いつもと違うときだけ）","例：実家・病院"):""))
    +`<datalist id="w-place-list">${SGN.places.map(v=>`<option value="${esc(v)}"></option>`).join("")}</datalist>`
    +(L==="extra"?hint("利用日でない日に来る人です。送迎表のその日に「今日だけ利用」として入り、迎え・送りが「未割当」に出るので、送迎表で便を決めてください。何日か続くときは終了日を変えてください。"):"")
    +(L==="extra"?"":hint((L==="ride"&&!w.rideBoth?"迎えの変更です（送りの変更は「送り変更」で入れます。保存のあとに続けて入れられます）。":L==="rsend"?"送りの変更です（迎えの変更は「迎え変更」で入れます）。":"")+"変えるところだけ入れてください。家族送り・受診後送り・家族迎えは、送迎表で「迎えなし・送りなし」として理由つきで入ります。迎え先・送り先は、その日その人が乗る便に「その日だけの行き先」として入ります（まだ便に入っていなければ、入れたときに入ります）。何日も続くときは終了日を変えてください。"));
  else if(L==="late"||L==="early"){const si=staffInfo((w.staff||[])[0],d.date,bizOf(d)),us=si.t?(L==="late"?si.t[0]:si.t[1]):"";
    h=(staffSelf(d)?self:who("staff","職員","職員の名前で検索"))
    +(L==="late"?`<div class="sgsub" data-lt-mode><span class="lbl2">出勤の時刻</span>${radios("w-ltm",w.ltm||"time",[["time","時刻が決まっている"],["tbd","時刻未定（用事が済み次第出勤）"]])}</div>`:"")
    +(L==="late"&&w.ltm==="tbd"
      ?`<div class="sgsub"><label class="lbl2" for="w-ltr">何のあとに出勤しますか</label><input class="input" id="w-ltr" maxlength="30" placeholder="例：病院受診" value="${esc(w.ltr||"")}" ${ro?"readonly":""}></div>`
       +`<div class="sgsub"><label class="lbl2" for="w-lt">出勤の見込み（わかれば）</label><input class="input" type="time" id="w-lt" value="${esc(w.lt)}" step="300" ${ro?"readonly":""}></div>`
       +hint((us?`いつもは${us}出勤です。`:"")+"送迎表の職員の欄に「出勤時刻未定」と出て、Excel出力前の確認でその人の担当の便・予定を知らせます。見込みの時刻を入れると、遅刻と同じようにそれより前が灰色になります（入っている便・予定は保留へ）。時刻が分かったら直してください。")
      :`<div class="sgsub"><label class="lbl2" for="${L==="late"?"w-lt":"w-et"}">${L==="late"?"何時に出勤しますか":"何時に早退しますか"}</label><input class="input" type="time" id="${L==="late"?"w-lt":"w-et"}" value="${esc(L==="late"?w.lt:w.et)}" step="300" ${ro?"readonly":""}></div>`
       +hint((us?`いつもは${L==="late"?us+"出勤":us+"退勤"}です。`:"")+(L==="late"?"送迎表のその日の出勤の時刻が変わり、それより前は灰色になります（入っている便・予定は保留へ）。":"送迎表のその日の退勤の時刻が変わり、それから後は灰色になります（入っている便・予定は保留へ）。")));}
  else if(L==="leave")h=(staffSelf(d)?self:who("staff","休む職員","職員の名前で検索"))
    +`<div class="sgsub"><span class="lbl2">休みの形</span>${radios("w-leave",w.leave==="time"?"naka":w.leave,[["day","1日"],["am","AM休み"],["pm","PM休み"],["naka","中抜け"],["hours","時間休み"]])}</div>`
    +`<label class="check"><input type="checkbox" id="w-toku" data-toku ${w.toku?"checked":""} ${ro?"disabled":""}>特別休暇（忌引・育休など）</label>`
    +(w.toku?`<div class="sgsub"><label class="lbl2" for="w-tokuk">特別休暇の種類（わかれば）</label><input class="input" id="w-tokuk" data-tokuk maxlength="20" list="tokuList" placeholder="例：忌引" value="${esc(w.tokuK||"")}" ${ro?"readonly":""}><datalist id="tokuList"><option value="忌引"><option value="育休"><option value="産休"><option value="介護休暇"><option value="看護休暇"><option value="慶事"></datalist></div>`:"")
    +hint((w.leave==="am"?"勤務時間の真ん中＋30分から出勤として送迎表に入ります（8:30〜17:30なら13:30から）。":w.leave==="pm"?"勤務時間の真ん中−30分で退勤として送迎表に入ります（8:30〜17:30なら12:30まで）。":LEAVE_T[w.leave]||w.leave==="time"?"下の開始〜終了の時刻を、送迎表でその職員の不在として入れます。":"送迎表でその日は休みになります。何日も続く休みは終了日を変えてください。")+"休みの時間にかかる、この職員の担当の便・ヘルプは送迎表の「保留」に移ります（予定を消すと元に戻ります）。");
  else if(L==="ikiiki")h=who("users","利用者","利用者の名前で検索")
    +hint("下の「入る日・何時から」「帰る日・何時まで」を入れてください。例：12/1 17:00〜12/4 9:00 なら、カレンダーには 12/1・2・3 に「いきいき」と出ます（帰る日の 12/4 には出ません）。題名に日時が入ります。送迎表には反映しません。")
  else if(L==="liberta")h=who("users","利用者","利用者の名前で検索")
    +`<div class="sgsub"><span class="lbl2">リベルタに</span>${radios("w-lib",w.lib||"off",[["off","泊まらない（なし）"],["on","泊まる（あり）"]])}</div>`
    +`<div class="sgsub"><span class="lbl2">開始日の</span>${radios("w-lf",w.lf||"am",[["am","朝から"],["pm","夜から"]])}</div>`
    +`<div class="sgsub"><span class="lbl2">終了日の</span>${radios("w-lto",w.lto||"pm",[["am","朝まで"],["pm","夜まで"]])}</div>`
    +hint(`朝＝迎え（リベルタから／自宅から）、夜＝送り（リベルタへ／自宅へ）。例：12日の夜から14日の朝までリベルタにいない → 開始日12日・夜から、終了日14日・朝まで、「泊まらない」。送迎表の「リベルタ泊の調整」に入ります。名前の候補は、送迎表の利用者のタブでリベルタ（朝・夕）にしている人だけです。`)
  else if(L==="hcancel")h=who("users","利用者","利用者の名前で検索")+(()=>{
    /* その人のいつものヘルプ（週間パターンのその曜日）を見せて、なしにするヘルプを選ぶ（2026-11-27 依頼者「1日に2回ヘルプがデフォルトで入っている人のヘルプキャンセルをまとめて」
       「デフォルトのヘルプが入っている人を選択した場合、その人のデフォルトのヘルプが目視できるか選択できるように」）。全部＝その日のこの人のヘルプ全部、選ぶ＝チェックした時刻（いくつでも）＋ほかの時刻 */
    const nm=(w.users||[])[0],dh=defHelps(w,d),wd=d.date?WD[parse(d.date).getDay()]:"",mode=w.hcM==="time"?"pick":(w.hcM||"all");
    let x=`<div class="sgsub" data-hc-def="${dh.length}"><span class="lbl2">いつものヘルプ（${wd}曜日）</span>${!nm?hint("利用者を選ぶと、その人のいつものヘルプ（週間パターン）が出ます。"):dh.length?`<ul class="hc-def">${dh.map(z=>`<li>${esc(hm1(z.t))}　${esc(z.l)}</li>`).join("")}</ul>`:hint(`${esc(nm)}さんの${wd}曜日のいつものヘルプは週間パターンにありません。`)}</div>`;
    x+=`<div class="sgsub"><span class="lbl2">なしにするヘルプ</span>${radios("w-hc",mode,[["all",dh.length>1?`この日のヘルプ全部（いつもは${dh.length}回）`:"その日のこの人のヘルプ全部"],["pick","選ぶ"]])}`;
    if(mode==="pick"){const sel=new Set((w.hcSel||[]).map(hm2).filter(Boolean)),dt=dh.map(z=>hm2(z.t)),extra=[...sel].filter(t=>!dt.includes(t));
      x+=`<div class="hc-picks">`+dh.map(z=>`<label class="check" data-hc-pick="${esc(hm2(z.t))}"><input type="checkbox" name="w-hcs" value="${esc(hm2(z.t))}" ${sel.has(hm2(z.t))?"checked":""} ${dis}>${esc(hm1(z.t))}　${esc(z.l)}</label>`).join("")
        +extra.map(t=>`<label class="check" data-hc-pick="${esc(t)}"><input type="checkbox" name="w-hcs" value="${esc(t)}" checked ${dis}>${esc(hm1(t))}（いつものヘルプにない時刻）</label>`).join("")+`</div>`
        +`<div class="sgsub"><label class="lbl2" for="w-hct">${dh.length?"ほかの時刻（いつもと違うヘルプをなしにするとき）":"なしにするヘルプの時刻"}</label><input class="input" type="time" id="w-hct" value="${esc(w.hct||"")}" ${dis}></div>`}
    return x+`</div>`})()
    +hint("週間パターンから入っている、いつものヘルプをその日だけなしにします（送迎表のその日のヘルプのコマが消えます）。予定を消すと元に戻ります。何日も続くときは終了日を変えてください。")
  else if(L==="user")h=who("users","利用者","利用者の名前で検索")+text("w-reason",w.reason,"例：通院",PICK.user,"理由（任意）")
    +hint("送迎表でその日は欠席になります。何日も続くときは終了日を変えてください。迎え・送りだけ変わるときは「送迎」のラベルを使ってください。");
  else if(L==="hwork")h=(staffSelf(d)?self:who("staff","出勤する職員","職員の名前で検索"))+dept()+awayRow(d,w)+libOnlyRow(w,dis)
    // 宿直（泊まり。2026-11-27 依頼者「職員の休日出勤に宿直のチェックボタン。泊まる日の送迎表には表示するけど翌日には表示しない」）
    +`<label class="check"><input type="checkbox" id="w-shuku" data-shuku ${w.shuku?"checked":""} ${dis}>宿直（泊まり）</label>`
    +(w.shuku?hint("終了日は翌日、退勤は翌朝の時刻を入れてください。送迎表には泊まる日（出勤した日）だけ出て、翌日には出ません。"):"")
    +hint("下の開始・終了の時刻で、送迎表のその日の出勤者に入ります（固定休の日でも）。");
  else if(L==="shift")h=(staffSelf(d)?self:who("staff","職員","職員の名前で検索"))
    +`<div class="sgsub"><span class="lbl2">勤務</span>${radios("w-kinmu",w.kinmu||"",[["","時刻で変える"],...KINMU.map(k=>[k,k])])}</div>`
    +(KINMU_NORIDE.has(w.kinmu)?hint("ﾏﾝｼｮﾝの日は、送迎表には載りますが送迎（便）には入りません。この職員に入っている便は保留へ移ります。"):w.kinmu==="中抜け"?hint((w.staff||[]).length?"いつもの勤務時間と中抜けの時間を入れました。この日だけ違うときは直してください。":"職員を選ぶと、いつもの勤務時間と中抜けの時間が入ります。"):w.kinmu&&!kinmuTimes(w.kinmu)?hint(`${w.kinmu}の出勤・退勤の時刻を入れてください。`):"")
    +tm("w-ws",w.wsM,"w-wst",w.wstart,"出勤",[["same","いつもどおり"],["time","時刻を変える"]])+tm("w-we",w.weM,"w-wet",w.wend,"退勤",[["same","いつもどおり"],["time","時刻を変える"]])
    +awayRow(d,w)
    +dept()+libOnlyRow(w,dis)+text("w-reason",w.reason,"例：送迎の応援",PICK.shift,"理由（任意）")
    +hint("送迎表のその日の勤務時間（出勤・退勤）が変わります。何日も続くときは終了日を変えてください。");
  else if(PLAN_LABELS.includes(L))h=who("users","利用者","利用者の名前で検索")+who("staff","担当職員（決まっていなければ空けておく）","職員の名前で検索")
    +`<div class="sgsub"><label class="lbl2" for="f-place">場所</label><input class="input" id="f-place" maxlength="80" value="${esc(d.place)}" placeholder="例：自宅・事業所・○○病院" ${ro?"readonly":""}></div>`
    +hint("送迎表のその時間に入ります。対応者を選べばその職員の欄（送迎と重なると注意が出ます）、空けておけば「保留」の欄に入るので、送迎表で担当を決めてください。");
  else if(L==="uother")h=who("users","利用者","利用者の名前で検索")
    // 送迎表に載せるかのチェック（2026-12-04 依頼者「送迎表に出すのチェックボックスほしい」）。はじめは載せる（今までどおり）
    +`<label class="check" data-uother-koma><input type="checkbox" id="w-koma" ${w.koma!==false?"checked":""} ${dis}>送迎表にも載せる（保留の欄にコマ。担当は送迎表で決める）</label>`
    +hint(w.koma!==false?"送迎表のその時間の「保留」の欄にコマで入り、特記事項にも出ます（終日の予定は8:30）。要らないときはチェックを外してください。":"カレンダーだけの予定です（送迎表のコマにはなりません。送迎表の特記事項(利用者)に出ます）。");
  else h=who("staff",L==="sother"?"職員":"担当","職員の名前で検索",L==="sother"?"":"なし")
    +`<label class="check"><input type="checkbox" id="w-plan" ${w.plan?"checked":""} ${dis}>担当の職員の予定として送迎表にも載せる（会議・研修・外出など）</label>`
    +(w.plan?hint("その時間の予定として担当の職員の欄に入り、送迎と重なると注意が出ます。"):"");
  box.innerHTML=h+(!SGN.loaded?`<span class="by">名前の一覧を読み込んでいます…</span>`:"");
}
/* 読みをそろえる：カタカナ→ひらがな、半角→全角、空白なし */
/* 1つの予定に1人だけ（2026-10-29 依頼者）。その他予定の担当と、モニタリング・支援会議の対応者だけは何人でも */
const oneOnly=(L,kind)=>!((PLAN_LABELS.includes(L)||L==="help")&&kind==="staff");   // ヘルプの担当職員も何人でも（2名体制。2026-11-30）
//   // 1つの予定に1人（その他予定の担当も1人＝2026-10-31 依頼者）。モニタリング・支援会議の対応者だけ何人でも
function kanaNorm(s){return String(s||"").normalize("NFKC").replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).replace(/\s+/g,"").toLowerCase()}
const DEPT_ORDER=["嫁島","津田","川津","あいのて","リベ","ぷれいす"];
function sgHits(kind,q){
  const h=$("sghits-"+kind);if(!h||!ed)return;const sel=new Set(ed.d.w[kind]||[]);
  // 利用者の候補：放課後デイの予定は送迎表のりんく・ぷれいす版の利用者、生活介護は現体制版・新体制版の利用者
  const kidsMode=kind!=="staff"&&bizOf(ed.d)==="houkago";
  let src=kind==="staff"?SGN.staff:kidsMode?(SGN.kids||[]):SGN.users;const qq=String(q||"").trim();
  if(kind==="users"&&ed.d.label==="liberta"&&libUsers().length)src=libUsers();   // リベルタ利用はリベルタの利用者だけ（2026-11-07 依頼者）
  // 予測：「た」→ 田中・田原（「よみがな」シートの読みの頭）、「田」→ 田中（名前の頭）。頭が合うものを先に
  const qn=kanaNorm(qq),Y=SGN.yomi||{};
  const scored=src.filter(x=>!sel.has(x.name)).map(x=>{const n=kanaNorm(x.name),y=kanaNorm(Y[x.name]||"");
    const s=!qn?2:(n.startsWith(qn)||(y&&y.startsWith(qn)))?0:(n.includes(qn)||(y&&y.includes(qn)))?1:String(x.dept).includes(qq)?2:9;return{x,s,k:y||n}}).filter(o=>o.s<9);
  scored.sort((a,b)=>a.s-b.s||a.k.localeCompare(b.k,"ja"));
  // 部署ごとにまとめて出す（2026-11-04 依頼者「名前選択のときに 嫁島／いがわ／久保田 のように」）。部署は基本の順（嫁島・津田・川津・あいのて・リベ…）
  // 合う名前が無いとき（よみがなが登録されていない人を、ひらがなで打ったときなど）は「見つかりません」だけにせず、全員の一覧を出して選べるようにする（2026-11-11 依頼者「選ばずに終わると名前が消えて、選べなくなる」）
  const noHit=!!qn&&!scored.length&&src.some(x=>!sel.has(x.name));
  const all=noHit?src.filter(x=>!sel.has(x.name)).map(x=>({x,s:2,k:kanaNorm(Y[x.name]||"")||kanaNorm(x.name)})).sort((a,b)=>a.k.localeCompare(b.k,"ja")):scored;
  const list=all.slice(0,qn&&!noHit?20:400).map(o=>o.x);
  const dOf=x=>(kind==="staff"?usualDept(x.name,ed.d.date,bizOf(ed.d)):x.dept)||"そのほか";
  const groups=[];for(const x of list){const d=dOf(x);let g=groups.find(g=>g.d===d);if(!g)groups.push(g={d,xs:[]});g.xs.push(x)}
  const rank=d=>{const i=DEPT_ORDER.findIndex(n=>String(d).includes(n));return i<0?(d==="そのほか"?99:50):i};
  if(!qn||noHit)groups.sort((a,b)=>rank(a.d)-rank(b.d)||String(a.d).localeCompare(String(b.d),"ja"));   // 入力中は合うものが多い部署から（並びは予測の順）
  h.innerHTML=(noHit?`<div class="by" data-sg-nohit style="padding:6px 10px">「${esc(qq)}」に合う名前がありません。漢字で打つか、下の一覧から押してください。</div>`:"")+(list.length?groups.map(g=>`<div class="sghd" data-sghd="${esc(g.d)}">${esc(g.d)}</div>`+g.xs.map(x=>`<button type="button" class="sgin" data-sgpick="${kind}" data-name="${esc(x.name)}"><span>${esc(x.name)}${Y[x.name]?` <small>${esc(Y[x.name])}</small>`:""}</span></button>`).join("")).join(""):`<div class="by" style="padding:6px 10px">${!SGN.loaded?"読み込み中…":kind!=="staff"&&namesErr&&!src.length?`利用者の名前の一覧を読み込めませんでした（${esc(namesErr)}）。<button type="button" class="btn" data-names-retry>もう一度読む</button>`:kidsMode&&!(SGN.kids||[]).length?"放課後デイ（りんく・ぷれいす）の利用者がまだいません。送迎表の「りんく・ぷれいす版」の利用者タブで登録すると、ここに出ます。":"見つかりません"}</div>`);h.hidden=false;
}
/* 名前の欄に打った文字が、候補の名前（またはよみがな）とそのまま同じなら、選ばなくても入れる（2026-11-07 依頼者「打った内容がリストにあるなら選択不要に」）。
   ラベルを変える・保存する・ほかの項目を変えるとき（readSg）に入る。同じよみの人が2人以上いるときは入れない（選んでもらう） */
const libUsers=()=>(SGN.users||[]).filter(u=>u.lib);
function typedPick(kind){
  const inp=$("f-sgq-"+kind);if(!inp||!ed)return;const q=kanaNorm(inp.value);if(!q)return;
  const src=kind==="staff"?SGN.staff:ed.d.label==="liberta"&&libUsers().length?libUsers():(kind!=="staff"&&bizOf(ed.d)==="houkago")?(SGN.kids||[]):SGN.users,Y=SGN.yomi||{};
  let hit=src.filter(x=>kanaNorm(x.name)===q);
  if(!hit.length)hit=src.filter(x=>Y[x.name]&&kanaNorm(Y[x.name])===q);
  const names=[...new Set(hit.map(x=>x.name))];if(names.length!==1)return;
  const w=ed.d.w;if(oneOnly(ed.d.label,kind))w[kind]=[names[0]];else if(!w[kind].includes(names[0]))w[kind].push(names[0]);
  inp.value="";ed.d.w["q_"+kind]="";
}
function readSg(pick){
  if(!ed||!$("sgArea"))return;const w=ed.d.w;
  // 打った名前を選んだことにするのは、作り直す・保存するときだけ（pick）。打っている途中の下書き保存などで勝手に選ぶと、欄から名前が消えて一覧からも消え、選べなくなっていた（2026-11-11 依頼者）
  if(pick){typedPick("staff");typedPick("users")}
  for(const k of["staff","users"]){const i=$("f-sgq-"+k);if(i)w["q_"+k]=i.value.trim()}   // 打っただけで選んでいない名前は、作り直しても欄に残す
  const rv=n=>{const x=document.querySelector(`input[name="${n}"]:checked`);return x?x.value:null};
  const iv=id=>{const x=$(id);return x?x.value.trim():null};
  if(document.querySelector('#sgArea .hc-picks'))w.hcSel=[...document.querySelectorAll('#sgArea input[name="w-hcs"]:checked')].map(x=>x.value);   // ヘルプキャンセルで選んだ時刻
  for(const[n,k]of[["w-kinmu","kinmu"],["w-leave","leave"],["w-meet","meetM"],["w-send","sendM"],["w-ws","wsM"],["w-we","weM"],["w-hdur","hdur"],["w-aw","awM"],["w-hc","hcM"],["w-lib","lib"],["w-lf","lf"],["w-lto","lto"],["w-ltm","ltm"],["w-mtm","mtm"],["w-stm","stm"]]){const v=rv(n);if(v!=null)w[k]=v}
  for(const[id,k]of[["w-dest","dest"],["w-mplace","mplace"],["w-splace","splace"],["w-reason","reason"],["w-meett","meet"],["w-sendt","send"],["w-dept","dept"],["w-wst","wstart"],["w-wet","wend"],["w-awf","afrom"],["w-awt","ato"],["w-lt","lt"],["w-ltr","ltr"],["w-et","et"],["w-nrmt","nrmt"],["w-nrst","nrst"],["w-nrmo","nrmo"],["w-nrso","nrso"],["w-hct","hct"],["w-hend","hend"]]){const v=iv(id);if(v!=null)w[k]=v}
  if($("w-plan"))w.plan=$("w-plan").checked;
  if($("w-koma"))w.koma=$("w-koma").checked;
  if($("w-libonly"))w.libOnly=$("w-libonly").checked;
  if($("w-shuku"))w.shuku=$("w-shuku").checked;
  if($("w-toku"))w.toku=$("w-toku").checked;
  if($("w-tokuk"))w.tokuK=$("w-tokuk").value.trim();
  if($("w-dept")&&w.dept&&w.dept===usualDept((w.staff||[])[0],ed.d.date,bizOf(ed.d)))w.dept="";   // いつもの部署のままなら「変更なし」
  if($("f-place"))ed.d.place=$("f-place").value.trim();   // 場所が項目の中にあるラベル（モニタリング・支援会議）でも書きかけを残す
}
/* ---------- 別の日にコピー（2026-12-09 依頼者「全く同じ内容を別日にコピーできる機能が全体的に欲しい」） ----------
   入力画面の「📋 別の日にコピー」→ 日付を足して（次の日・1週間後・日付を選ぶ）→「N日に入れる」。
   いまの入力の内容のまま、その日の新しい予定として入れる（何日も続く予定は同じ日数だけずらす）。入れ方はふつうの保存と同じ（evFromForm → core.save）。この予定はそのまま */
const cpShift=(ds,k)=>{const t=parse(ds);t.setDate(t.getDate()+k);return ymd(t)};
const cpMd=ds=>`${Number(ds.slice(5,7))}/${Number(ds.slice(8))}(${"日月火水木金土"[parse(ds).getDay()]})`;
// 入れる日：足した日＋「日付を選ぶ」の欄で選んだだけの日（2026-12-30 依頼者「コピーできてない」＝「この日を足す」を押さないと入らなかった）
function copyDates(){const c=ed.copy;if(!c)return[];const v=$("cp-date")&&$("cp-date").value;return[...new Set([...c.dates,...(/^\d{4}-\d{2}-\d{2}$/.test(v||"")?[v]:[])])].filter(x=>x!==ed.d.date).sort()}
// 「次の日」：何日も続く予定は、終わりの次の日から（1日ずらすだけだと元の予定と重なって入らない）
function copyStep(k){const d=ed.d;if(k!==1||(d.label==="hwork"&&d.w.shuku))return k;const n=Math.max(0,Math.round((parse(d.endDate||d.date)-parse(d.date))/864e5));
  return Math.max(1,d.label==="ikiiki"||(d.label==="liberta"&&d.w.lf==="pm"&&d.w.lto==="am")?n:n+1)}
function copyHtml(){const c=ed.copy,ds=c.dates;
  return`<div class="field copybox" data-copy-box style="scroll-margin-bottom:90px;border:1.5px dashed var(--accent,#2563eb);border-radius:12px;padding:10px 12px;margin-top:8px"><span class="lbl">📋 同じ内容を別の日にも入れる</span>
  ${c.done?`<p data-copy-ok role="status" style="margin:4px 0 8px;font-weight:700;color:#15803d">✓ ${esc(c.done)} に入れました。${ed.base?"":`<br><span style="color:#b45309">${cpMd(ed.d.date)} の分はまだ入っていません。「保存」を押すと入ります。</span>`}</p>`:""}
  <p class="by" style="margin:2px 0 8px">いまの入力の内容のまま、選んだ日に新しい予定として入れます。日付を選んだまま「保存」を押しても、一緒に入ります。</p>
  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><button type="button" class="ghost sm" data-copy-next="1">＋次の日</button><button type="button" class="ghost sm" data-copy-next="7">＋1週間後</button><input class="input" type="date" id="cp-date" aria-label="コピーする日" style="width:auto;min-width:9.5em"><button type="button" class="ghost sm" data-copy-add>ほかの日も足す</button></div>
  <div class="sgchips" data-copy-dates style="margin:8px 0">${ds.length?ds.map(x=>`<span class="sgchip" data-copy-date="${x}">${cpMd(x)}<button type="button" data-copy-del="${x}" aria-label="外す">×</button></span>`).join(""):""}<span class="by" data-copy-picked>${ds.length?"":"まだ日付がありません"}</span></div>
  <div style="display:flex;gap:8px;justify-content:flex-start;margin-bottom:56px"><button type="button" class="primary" data-copy-go ${ds.length?"":"disabled"}>${ds.length}日に入れる</button><button type="button" class="ghost" data-copy-cancel>${c.done&&!ds.length?"閉じる":"やめる"}</button></div></div>`}
function copyTake(){const a=copyDates(),i=$("cp-date");if(i)i.value="";return a}   // 選んだ日を受け取って欄を空に
function copyBtn(){const b=document.querySelector("[data-copy-go]");if(!b||!ed||!ed.copy)return;const n=copyDates().length;b.disabled=!n;b.textContent=`${n}日に入れる`;
  const v=$("cp-date").value,p=document.querySelector("[data-copy-picked]");if(p)p.textContent=v&&copyDates().includes(v)?`${cpMd(v)} を選んでいます`:v===ed.d.date?"この予定と同じ日です":ed.copy.dates.length?"":"まだ日付がありません"}
function copyAdd(ds){if(!/^\d{4}-\d{2}-\d{2}$/.test(ds||""))return;const c=ed.copy;if(ds===ed.d.date)return toast("この予定と同じ日です");if(!c.dates.includes(ds))c.dates.push(ds);c.dates.sort()}
// いまの入力（ed.d）を dates の日に入れる。{ok:[入れた日], ng:[{t,m}]}
function copyRun(dates){const d=ed.d,ok=[],ng=[];
  for(const t of dates){const x=JSON.parse(JSON.stringify(d));x.date=t;x.endDate=cpShift(d.endDate||d.date,Math.round((parse(t)-parse(d.date))/864e5));
    const r=evFromForm(x,!ed.base);if(r.err){ng.push({t,m:r.err});continue}
    if(dupOf(r.ev)){ng.push({t,m:"同じ予定がもう入っています"});continue}
    core.save(r.ev,null);ok.push(t)}
  return{ok,ng,err:ng.length?`入れられなかった日：${ng.map(x=>`${cpMd(x.t)}：${x.m}`).join("／")}`:""}}
function copyGo(){
  readForm();const ds=copyTake();if(!ed.copy||!ds.length)return;
  const r=copyRun(ds);
  ed.copy={dates:r.ng.map(x=>x.t),done:r.ok.map(cpMd).join("・")};ed.err=r.err;
  drawSheet();render();
  const b=document.querySelector(r.ng.length?"#f-err":"[data-copy-box]");b&&b.scrollIntoView({block:"nearest"});
  toast(r.ok.length?`${r.ok.length}日に同じ予定を入れました${r.ng.length?`（${r.ng.length}日は入れられませんでした）`:""}`:"入れられませんでした");
}
/* 自動で付けるタイトル（空欄のとき） */
function autoTitle(label,sg,d){
  const nm=a=>a.slice(0,3).join("・")+(a.length>3?"他":"");
  if(!sg)return"";
  if(label==="idou")return`ヘルプ（移動支援）${nm(sg.users)||"利用者"}`;   // 移動支援はヘルプの一種（2026-12-16 依頼者「ヘルプ（移動支援）名前と表示して」）
  if(PLAN_LABELS.includes(label))return`${LMAP[label].n}（${nm(sg.users)||"利用者"}）`;
  const r=sg.reason?`（${sg.reason}）`:"";
  if(sg.type==="staff_off"&&sg.toku){const k=sg.note?`（${sg.note}）`:"",f=sg.half?HALF[sg.half]:sg.reason==="中抜け"?"中抜け":sg.reason==="時間休み"?hoursText(d||{}):"";return`${nm(sg.staff)} 特別休暇${k}${f?" "+f:""}`}
  if(sg.type==="staff_off")return`${nm(sg.staff)} ${sg.half?HALF[sg.half]:sg.reason==="中抜け"?"中抜け":sg.reason==="時間休み"?hoursText(d||{}):"休み"}`;
  if(sg.type==="user_absent")return`${nm(sg.users)} 欠席${r}`;
  if(sg.type==="user_extra")return`${nm(sg.users)} 利用日外利用${[sg.noMeet,sg.meetTbd&&"迎え時刻未定",sg.meetPlace&&`迎え先${sg.meetPlace}`,sg.noSend,sg.sendTbd&&"送り時刻未定",sg.sendPlace&&`送り先${sg.sendPlace}`].filter(Boolean).map(x=>`・${x}`).join("")}`;
  if(sg.type==="user_time")return`${nm(sg.users)} ${[sg.goMeet&&`こちらから迎え${sg.meet||""}`,sg.goSend&&`こちらから送り${sg.send||""}`,!sg.goMeet&&sg.meet&&`迎え${sg.meet}`,sg.meetTbd&&"迎え時刻未定",sg.noMeet,sg.meetPlace&&`迎え先${sg.meetPlace}`,!sg.goSend&&sg.send&&`送り${sg.send}`,sg.sendTbd&&"送り時刻未定",sg.noSend,sg.sendPlace&&`送り先${sg.sendPlace}`].filter(Boolean).join("・")}`;
  if(sg.type==="help")return`${nm(sg.users)} ヘルプ${sg.note?`（${sg.note}）`:""}`;
  if(sg.type==="hwork")return`${nm(sg.staff)} 休日出勤${sg.shuku?"（宿直）":""}${sg.afrom&&sg.ato?`（中抜け${sg.afrom}〜${sg.ato}）`:""}`;
  if(sg.type==="liberta"){const nd=sg.lib==="on"?"あり":"なし",dd=x=>`${Number(String(x).slice(8))}日`;
    if(!d||d.date===d.endDate){const p=[sg.lfrom==="am"&&"朝",(sg.lfrom==="pm"||sg.lto==="pm")&&"夜"].filter(Boolean);return`${nm(sg.users)} リベルタ${p.map(x=>x+nd).join("・")}`}
    return`${nm(sg.users)} リベルタ${nd}（${dd(d.date)}${sg.lfrom==="pm"?"夜":"朝"}〜${dd(d.endDate)}${sg.lto==="am"?"朝":"夜"}）`}
  if(sg.type==="help_cancel"){const ts=(sg.ats||[]).length?sg.ats:sg.at?[sg.at]:[];return`${nm(sg.users)} ${ts.length?ts.map(hm1).join("・")+"の":""}ヘルプキャンセル`}
  if(sg.type==="shift"&&label==="late"&&sg.tbd)return`${nm(sg.staff)} ${sg.note?sg.note+"後":"用事が済み次第"}出勤（${sg.wstart?hm1(sg.wstart)+"頃・":""}時刻未定）`;
  if(sg.type==="shift"&&label==="late")return`${nm(sg.staff)} ${hm1(sg.wstart)}出勤（遅刻）`;
  if(sg.type==="shift"&&label==="early")return`${nm(sg.staff)} ${hm1(sg.wend)}早退`;
  if(sg.type==="shift"){const[k,rr]=splitKinmu(sg.reason);if(k)return`${nm(sg.staff)} ${k}${rr?`（${rr}）`:""}`;return`${nm(sg.staff)} ${[sg.wstart&&`出勤${sg.wstart}`,sg.wend&&`退勤${sg.wend}`,sg.afrom&&`中抜け${sg.afrom}〜${sg.ato}`,sg.noAway&&"中抜けなし"].filter(Boolean).join("・")||"部署変更"}${r}`}
  return"";
}
/* 入力の確認。問題があれば日本語のメッセージを返す */
function checkSg(d,sg){
  if(!canLabel(d.label))return"このラベルは送迎表の担当者だけが入力できます。";
  if(!sg)return"";
  const w=rideW(d.label,d.w);
  if((sg.type==="staff_off"||sg.type==="hwork"||sg.type==="shift")&&!sg.staff.length)return"職員を選んでください。";
  if(sg.type==="staff_plan"&&PLAN_LABELS.includes(d.label)){
    if(!sg.users.length)return"利用者を選んでください。";}   // 対応者は空でもよい（決まっていなければ送迎表の保留の欄へ。2026-11-05 依頼者）
  if(sg.type==="staff_plan"&&!PLAN_LABELS.includes(d.label)){
    if(!sg.staff.length)return"送迎表に載せるときは、担当の職員を選んでください。";}
  if(sg.type.startsWith("user")&&!sg.users.length)return w.q_users?`「${w.q_users}」はまだ選ばれていません。利用者の欄の一覧から名前を押してください。`:"利用者を選んでください。";
  if(sg.type==="help"&&!sg.users.length)return"利用者を選んでください。";
  if(sg.type==="help"&&w.hdur==="end"&&!d.tbd){if(!w.hend)return"ヘルプの終わりの時刻を入れてください。";if(d.start&&minOf(w.hend)<=minOf(d.start))return"ヘルプの終わりの時刻は、始まりより後にしてください。";}
  if(sg.type==="liberta"){if(!sg.users.length)return"利用者を選んでください。";
    {const L=libUsers();const bad=L.length?sg.users.filter(n=>!L.some(u=>u.name===n)):[];if(bad.length)return`${bad.join("・")}さんはリベルタの利用者ではありません（リベルタ利用は、送迎表の利用者のタブでリベルタ（朝・夕）にしている人だけ入れられます）。`;}if(d.date===d.endDate&&sg.lfrom==="pm"&&sg.lto==="am")return"同じ日のときは「朝から」か「夜まで」にしてください（夜から朝までは、終了日を次の日にしてください）。";}
  if(sg.type==="help_cancel"){if(!sg.users.length)return"利用者を選んでください。";if((w.hcM==="pick"||w.hcM==="time")&&!hcTimes(w).length)return"なしにするヘルプを選んでください（いつものヘルプにチェックするか、時刻を入れてください）。";}
  if(sg.type==="hwork"){   // 休日出勤の中抜け（2026-11-10）
    if(w.awM==="time"&&(!w.afrom||!w.ato))return"中抜け（いない時間）の始まりと終わりを入れてください。";
    if(w.awM==="time"&&minOf(w.ato)<=minOf(w.afrom))return"中抜けの終わりは始まりより後にしてください。";
    if(w.awM==="time"&&d.start&&d.end&&(minOf(w.afrom)<minOf(d.start)||minOf(w.ato)>minOf(d.end)))return"中抜けは出勤〜退勤の時刻の間にしてください。";}
  if(sg.type==="shift"&&LE_LABELS.includes(d.label)){if(!sg.tbd&&!(d.label==="late"?sg.wstart:sg.wend))return d.label==="late"?"何時に出勤するか入れてください。":"何時に早退するか入れてください。";}
  else if(sg.type==="shift"){
    if(w.wsM==="same"&&w.weM==="same"&&!w.dept&&!w.kinmu&&(w.awM||"same")==="same")return"出勤・退勤・中抜けのどれを変えるか（または部署）を選んでください。";
    if(w.awM==="time"&&(!w.afrom||!w.ato))return"中抜け（いない時間）の始まりと終わりを入れてください。";
    if(w.awM==="time"&&minOf(w.ato)<=minOf(w.afrom))return"中抜けの終わりは始まりより後にしてください。";
    if((w.wsM==="time"&&!w.wstart)||(w.weM==="time"&&!w.wend))return"変更後の時刻を入れてください。";}
  if(sg.type==="user_time"){
    if(w.meetM==="same"&&w.sendM==="same"&&!sg.meetPlace&&!sg.sendPlace)return d.label==="rsend"?"送り（時間・送り先・家族迎えなど）をどう変えるか選んでください。":d.label==="ride"&&!d.w.rideBoth?"迎え（時間・迎え先・家族送りなど）をどう変えるか選んでください。":"迎え・送り（時間・迎え先・送り先）のどれを変えるか選んでください。";
    if((w.meetM==="time"&&(w.mtm||"time")==="keep"&&!sg.meetPlace)||(w.sendM==="time"&&(w.stm||"time")==="keep"&&!sg.sendPlace))return"時刻がいつもどおりのときは、迎え先・送り先を入れてください。";
    if((w.meetM==="time"&&(w.mtm||"time")==="time"&&!w.meet)||(w.sendM==="time"&&(w.stm||"time")==="time"&&!w.send))return"変更後の時刻を入れてください（まだ分からないときは「未定」）。";
    if((w.meetM==="time"&&!sg.meet&&!sg.meetPlace&&!sg.meetTbd)||(w.sendM==="time"&&!sg.send&&!sg.sendPlace&&!sg.sendTbd))return"「時間・場所変更」では、いつもと違う時刻か、迎え先・送り先を入れてください（今はいつもと同じです）。";
    if((w.meetM==="go"&&!w.meet)||(w.sendM==="go"&&!w.send))return"迎え・送りに行く時刻を入れてください。";}
  if(sg.type==="user_time"||sg.type==="user_extra"){const w=rideW(d.label,d.w);
    if((w.meetM==="other"&&!String(w.nrmo||"").trim())||(w.sendM==="other"&&!String(w.nrso||"").trim()))return"「その他」を選んだときは、迎えなし・送りなしの理由を入れてください。";}
  return"";
}
/* ---------- 予定の編集 ---------- */
let ed=null;
/* いきいき（泊まり。2026-11-27 依頼者「〇日の何時から〇日の何時までという表記はのこして、カレンダーには泊まる日だけ表示され、翌日の朝の時間は表示されないように。
   例 12/1 17時〜12/4 9:00 なら 12/1・2・3 はいきいきと出るようにして 12/4 は出ない」）。入力は入る日時〜帰る日時、保存する予定は 泊まる日（date〜帰る日の前の日）・終日、
   本当の日時は stay={from,fromT,to,toT}・題名「中村 いきいき（12/1 17:00〜12/4 9:00）」 */
const mdOf=x=>`${Number(String(x).slice(5,7))}/${Number(String(x).slice(8,10))}`;
const dayBefore=x=>{const t=parse(x);t.setDate(t.getDate()-1);return ymd(t)};
const ikTitle=d=>`${(d.w.users||[])[0]||"利用者"} いきいき（${mdOf(d.date)} ${hm1(d.start)}〜${mdOf(d.endDate)} ${hm1(d.end)}）`;
function ikOpen(d){if(d.label==="ikiiki"&&d.stay){d.date=d.stay.from;d.endDate=d.stay.to;d.start=d.stay.fromT||"17:00";d.end=d.stay.toT||"09:00";d.allDay=false}return d}
function ikStore(ev,d){if(d.label!=="ikiiki")return ev;
  return Object.assign(ev,{stay:{from:d.date,fromT:d.start,to:d.endDate,toT:d.end},allDay:true,start:"",end:"",endDate:d.endDate>d.date?dayBefore(d.endDate):d.date,users:[...(d.w.users||[])]})}
function openEditor(ev,day,draft,noChat){
  // 書きかけが残っているときに別の予定を開くと、書きかけが上書きされていた（2026-11-24 依頼者「絶対消えないように」）→ 先に書きかけを開くか聞く
  if(!draft){const od=draftGet();if(od&&od.form&&(!ev||od.id!==ev.id)){
    if(confirm(`書きかけの予定「${od.form.title||(LMAP[od.form.label]||{}).n||"（無題）"}」が残っています。先にそちらを開きますか？\n（「キャンセル」で新しく開きます。新しい方に入力すると、書きかけは置きかわります）`)){const cur=od.id?allEvents().find(x=>x.id===od.id):null;return openEditor(cur||od.base||null,null,od)}}}
  if(!ev&&!draft&&!noChat&&chatOn()&&db&&S.canWrite&&core&&newBiz()!=="mansion")return chatOpen(day);   // 会話で入れる（お試し）を選んだ人は＋で会話の画面（2026-12-11）
  const ro=!(db&&S.canWrite&&core);
  const base=ev||null;
  // 新しい予定は「ヘルプ」から（ヘルプを入れられない一般職員は「職員休み」から）
  const d=draft?draft.form:ev?ikOpen({...ev,members:[...ev.members]}):{title:"",date:day||S.sel,endDate:day||S.sel,allDay:false,start:"10:00",end:"11:00",label:(meInfo().canSougei||meInfo().admin)?"help":"leave",place:"",memo:"",members:S.me?[S.me]:[],sg:null,biz:newBiz()};
  if(!ev&&!draft&&d.biz==="mansion")d.label="mevent";   // マンションのタブの新しい予定は「ﾏﾝｼｮﾝイベント」
  if(d.sg&&LABEL_OF_SG[d.sg.type]&&!(d.sg.type==="staff_plan"&&(PLAN_LABELS.includes(d.label)||d.label==="sother"))&&!(d.sg.type==="shift"&&LE_LABELS.includes(d.label))&&!(d.sg.type==="user_time"&&d.label==="rsend"))d.label=LABEL_OF_SG[d.sg.type];
  if(!d.w)d.w=workOf(d);
  // 送迎の変更（user_time）：迎えを変えていれば「迎え変更」、送りだけなら「送り変更」。以前の両方入った予定は迎え変更の画面で両方を出す（rideBoth）
  if(!draft&&d.sg&&d.sg.type==="user_time"){const s=d.sg,hm=!!(s.meet||s.noMeet||s.meetPlace||s.goMeet),hs=!!(s.send||s.noSend||s.sendPlace||s.goSend);
    d.label=hm?"ride":hs?"rsend":(ev&&ev.label==="rsend"?"rsend":"ride");d.w.rideBoth=hm&&hs;}
  if(!ev&&!draft){fixTimes(d);try{window.SGHost&&window.SGHost.pollOnce&&window.SGHost.pollOnce()}catch{}}   // 新しい予定を入れる前に、ほかの人の分を読み直す   // 最初に選ばれているラベルに合わせて終日・時刻をそろえる
  // 見るだけになる理由（入力できないときに画面に出す）：まだ準備中・権限がない・送迎表の担当者だけのラベル
  const roWhy=!(db&&core)?"loading":!S.canWrite?"perm":(bizOf(d)==="mansion"&&!mansionOk())?"mansion":(!!ev&&!canLabel(d.label))?"label":"";
  ed={id:draft?draft.id:ev?.id||null,base:draft?draft.base:base,d,ro:ro||roWhy==="label"||roWhy==="mansion",roWhy,confirmDel:false,comments:[],err:"",changed:false};
  if(!SGN.loaded)loadNames().then(()=>{if(ed)drawSg()});
  drawSheet();
  unsubCm?.();unsubCm=null;
  if(ed.id&&db&&ed.base){try{unsubCm=db.doc(C.cmPath(ed.base.cmKey||ed.base.date,ed.id)).onSnapshot(s=>{if(!ed)return;const cm=s.exists?C.normCm(s.data()):{};ed.comments=cm[ed.id]||[];drawComments()},()=>{})}catch{}}
  setTimeout(()=>{const c=document.querySelector('input[name="f-label"]:checked');(c||$("f-title")||{focus(){}}).focus()},30);   // 選んであるラベルに合わせる
}
function closeEditor(keepDraft){unsubCm?.();unsubCm=null;if(!keepDraft)draftDrop();ed=null;$("sheetRoot").innerHTML="";render();
  if(IMP&&IMP.editing!=null){IMP.editing=null;drawImport()}}   // 「文字・画像から予定を入れる」の「直す」から開いたときは、読み取った一覧に戻る
function readForm(pick=true){
  if(!$("f-date"))return;const d=ed.d;if($("f-title"))d.title=$("f-title").value.trim();d.allDay=$("f-allday").checked;d.date=$("f-date").value;d.endDate=$("f-enddate").value||d.date;
  d.start=$("f-start").value;d.end=$("f-end").value;d.label=document.querySelector('input[name="f-label"]:checked')?.value||"other";d.biz=document.querySelector('input[name="f-biz"]:checked')?.value||bizOf(d);d.place=$("f-place")?$("f-place").value.trim():d.place;d.memo=$("f-memo").value;d.tbd=!!($("f-tbd")&&$("f-tbd").checked);readSg(pick);fixTimes(d);
}
function liveCheck(){
  if(!ed||!ed.base||!ed.id||!S.loaded)return;const cur=core?core.overlay(S.server)[ed.id]:S.server[ed.id];
  const changed=!cur||cur.deleted||(cur.rev!==ed.base.rev&&!cur.pending);
  if(changed!==ed.changed){ed.changed=changed;const b=$("liveNote");if(b)b.hidden=!changed}
}
function drawSheet(){
  if(ed.copy)ed.copy.dates=copyTake();   // ほかの項目を押して作り直しても、選んだ日を残す
  const keep=document.querySelector("#sheetRoot .sheet")?.scrollTop||0;   // 「時間変更」などを押して作り直しても、見ていた位置のまま
  const d=ed.d,ro=ed.ro,v=x=>ro?"readonly":"";
  // ラベルごとの項目。その他予定は「時間・場所・担当」の順になるよう、場所の下に出す
  const box=`<div class="field sgbox" style="--sc:var(--l-${lab(d.label)})"><span class="lbl">${esc(LMAP[d.label]?.n||"その他予定")}で入力する項目</span><div id="sgArea"></div></div>`;
  $("sheetRoot").innerHTML=`<div class="overlay" id="ov"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t">
  <div class="sheet-head"><h2 id="sh-t">${ed.id?"予定の詳細":"新しい予定"}</h2><button class="icon-btn" data-close aria-label="閉じる">×</button>${ro||ed.confirmDel?"":`<button type="button" class="primary head-save" data-hsave>保存</button>`}</div>
  <form class="sheet-body" id="evForm" novalidate>
    ${ro?`<div class="note warn" data-ro-why><p>${ed.roWhy==="loading"?"まだ読み込み中のため、入力できません。少し待つと入力できるようになります。":ed.roWhy==="mansion"?"マンションの予定は、マンションの勤務の人と管理者だけが入れる・直すことができます。見るだけです。":ed.roWhy==="label"?`この予定（${esc(LMAP[d.label]?.n||"")}）は送迎表の担当者・管理者だけが変更できます。見るだけです。`:"この予定は見るだけです（変更できません）。"}</p></div>`:""}
    ${!ed.id&&!ro&&bizOf(d)!=="mansion"?`<div class="chat-try"><button type="button" class="ghost sm" data-chat-try>💬 会話で入れる（お試し）</button><span class="by">質問に答えて入れる形です</span></div>`:""}
    <div class="note warn" id="liveNote" ${ed.changed?"":"hidden"}><p>この予定は、開いている間に他の人が変更または削除しました。このまま保存すると、どちらを残すか確認する画面が出ます。</p></div>
    ${bizOf(d)==="mansion"?`<div class="field" data-mansion-ev><span class="lbl">カレンダー</span><div class="by"><b>🏢 マンション</b>（送迎表には出ません）</div><input type="radio" name="f-biz" value="mansion" checked hidden><input type="radio" name="f-label" id="f-label-mevent" value="mevent" checked hidden></div>`:`<div class="field"><span class="lbl">事業</span><div class="labels bizpick">${["seikatsu","houkago"].map(k=>`<label style="--c:var(--b-${k})"><input type="radio" name="f-biz" id="f-biz-${k}" value="${k}" ${bizOf(d)===k?"checked":""} ${ro?"disabled":""}><span>${BIZN[k]}</span></label>`).join("")}</div>${(()=>{const mm=bizMismatch({biz:d.biz,sg:sgOf(d.label,d.w)});return mm.length?`<p class="err" data-bizmis>⚠ ${esc(mm.join("・"))}さんは${BIZN[otherBiz(bizOf(d))]}の人です。事業が合っているか確かめてください。</p>`:""})()}</div>
    <div class="field"><span class="lbl">ラベル</span><div class="labels grppick">${GRP.map(g=>`<label style="--c:var(--l-${g.ls[0][0]})"><input type="radio" name="f-grp" id="f-grp-${g.k}" value="${g.k}" ${grpOf(d.label).k===g.k?"checked":""} ${ro?"disabled":""}><span>${g.n}</span></label>`).join("")}</div>
      ${grpOf(d.label).ls.length>1?`<div class="labels lblpick" data-lbl2="${grpOf(d.label).k}">${grpOf(d.label).ls.map(([k,n])=>`<label style="--c:var(--l-${k})"><input type="radio" name="f-label" id="f-label-${k}" value="${k}" ${d.label===k?"checked":""} ${ro||(!canLabel(k)&&d.label!==k)?"disabled":""}><span><i class="dot" style="background:var(--c)"></i>${n}</span></label>`).join("")}</div>`:`<input type="radio" name="f-label" id="f-label-other" value="other" checked hidden>`}</div>`}
    ${isOth(d.label)&&!NAME_FIRST(d.label)||d.label==="mevent"?"":box}
    ${isOth(d.label)?`<div class="field"><label for="f-title">タイトル</label><input class="input title-input" id="f-title" maxlength="80" value="${esc(d.title)}" placeholder="${NAME_FIRST(d.label)?"例：研修（名前は前に自動で付きます）":"例：週次定例"}" ${v()}></div>`:""}
    <label class="check" ${isOth(d.label)&&!d.tbd?"":"hidden"}><input type="checkbox" id="f-allday" ${d.allDay?"checked":""} ${ro?"disabled":""}>終日</label>
    <div class="row">
      <div class="field"><label for="f-date">${d.label==="ikiiki"?"入る日":"開始日"}</label><input class="input" type="date" id="f-date" value="${esc(d.date)}" ${v()}></div>
      <div class="field" ${d.allDay?"hidden":""} id="w-start"><label for="f-start">${d.label==="hwork"?"出勤の時刻":d.label==="ikiiki"?"何時から":"開始時刻"}</label><input class="input" type="time" id="f-start" value="${esc(d.start||"10:00")}" step="300" ${v()}></div>
    </div>
    ${TBD_OK(d.label)?`<label class="check tbd-check"><input type="checkbox" id="f-tbd" data-tbd ${d.tbd?"checked":""} ${ro?"disabled":""}>時間未定（まだ決まっていない）</label>`:""}
    <div class="row">
      <div class="field" ${d.label==="help"?"hidden":""}><label for="f-enddate">${d.label==="ikiiki"?"帰る日":"終了日"}</label><input class="input" type="date" id="f-enddate" value="${esc(d.endDate)}" ${v()}></div>
      <div class="field" ${d.allDay||d.label==="help"?"hidden":""} id="w-end"><label for="f-end">${d.label==="hwork"?"退勤の時刻":d.label==="ikiiki"?"何時まで":"終了時刻"}</label><input class="input" type="time" id="f-end" value="${esc(d.end||"11:00")}" step="300" ${v()}></div>
    </div>
    ${isOth(d.label)?`<div class="field"><label for="f-place">場所</label><input class="input" id="f-place" maxlength="80" value="${esc(d.place)}" placeholder="会議室A / オンライン など" ${v()}></div>`:""}
    ${isOth(d.label)&&!NAME_FIRST(d.label)&&d.label!=="mevent"?box:""}
    <div class="field"><label for="f-memo">メモ</label><textarea class="input" id="f-memo" maxlength="2000" placeholder="${isOth(d.label)?"議題、持ち物、URL など":"伝えたいこと（送迎表のコマ・特記事項にも出ます）"}" ${v()}>${esc(d.memo)}</textarea></div>
    <p class="err" id="f-err" ${ed.err?"":"hidden"}>${esc(ed.err)}</p>
    ${ed.copy&&!ro?copyHtml():""}
    ${ed.base&&ed.base.updatedBy?`<p class="by" id="byline"></p>`:""}
    ${ed.base&&ed.base.prev&&!ro&&!ed.base.pending?`<div><button type="button" class="ghost sm" data-revert>1つ前の内容に戻す</button> <span class="by">「${esc(ed.base.prev.title)}」${timeText(ed.base.prev)}</span></div>`:""}
  </form>
  <div class="sheet-foot">${ro?`<span class="by">閲覧のみ</span><span class="spacer"></span><button class="ghost" data-close>閉じる</button>`:
    ed.confirmDel?`<span class="by">この予定をゴミ箱に移します（30日間は元に戻せます）。</span><span class="spacer"></span><button class="ghost" data-cancel-del>やめる</button><button class="danger solid" data-do-del>削除する</button>`:
    `${ed.base?`<button class="danger" data-del>削除</button>`:""}${ed.copy&&!(ed.copy.done&&!ed.copy.dates.length)?"":`<button type="button" class="ghost" data-copy-open title="同じ内容を別の日にも入れる">📋 別の日にコピー</button>`}<span class="spacer"></span><button class="ghost" data-close>キャンセル</button><button class="primary" data-save>保存</button>`}</div>
  ${ed.base?`<div class="comments"><h3>コメント</h3><div id="cmts"></div>${!ro?`<form class="cmt-form" id="cmtForm"><input class="input" id="f-cmt" maxlength="500" placeholder="コメントを書く" autocomplete="off"><button class="primary">送信</button></form>`:""}</div>`:""}
  </div>${ro||ed.confirmDel?"":`<button type="button" class="primary fab-save" data-fsave aria-label="保存">保存</button>`}</div>`;
  drawMembers();drawComments();drawSg();
  if(keep){const sh=document.querySelector("#sheetRoot .sheet");if(sh)sh.scrollTop=keep}
  if(ed.base&&ed.base.updatedBy)profiles([ed.base.updatedBy]).then(ps=>{const b=$("byline");if(b)b.textContent=`最終更新：${ps[ed.base.updatedBy]?.name||"メンバー"}（${fmtAt(ed.base.updatedAt)}）`});
}
async function drawMembers(){
  if(!ed)return;const ids=ed.d.members,box=$("members");if(!box)return;
  if(!ids.length){box.innerHTML=`<span class="by">まだいません</span>`;return}
  const ps=await profiles(ids);if(!ed)return;
  box.innerHTML=ids.map(id=>`<span class="member"><img src="${esc(ps[id]?.avatarUrl||"")}" alt=""><span>${esc(ps[id]?.name||"メンバー")}${ps[id]?.isMe?"（自分）":""}</span>${ed.ro?"":`<button type="button" data-rm="${esc(id)}" aria-label="参加者から外す">×</button>`}</span>`).join("");
}
async function drawComments(){
  const box=$("cmts");if(!box||!ed)return;
  const pend=core?core.pendingComments(ed.id).filter(p=>!ed.comments.some(c=>c.id===p.id)):[];
  const all=ed.comments.concat(pend);
  if(!all.length){box.innerHTML=`<span class="by">まだコメントはありません</span>`;return}
  const ps=await profiles(all.map(c=>c.by).filter(Boolean));if(!ed)return;
  box.innerHTML=all.map(c=>{const p=ps[c.by]||{};return`<div class="cmt"><img src="${esc(p.avatarUrl||"")}" alt=""><div><div class="who">${esc(p.name||"メンバー")}<small>${fmtAt(c.at)}</small>${c.pending?` <span class="tag-pend">未送信</span>`:""}${c.failed?` <span class="tag-pend">送信できません</span>`:""}</div><p>${esc(c.text)}</p></div></div>`}).join("");
}
function showErr(m){ed.err=m;const e=$("f-err");if(e){e.textContent=m;e.hidden=!m;if(m&&e.scrollIntoView)e.scrollIntoView({block:"center"})}}
/* 同じ予定がもう入っていないか（ほかの人が先に入れた・続けて二度入れたなど）。新しい予定のときだけ見る。
   同じラベル・事業・種類・半休・開始時刻で、日が重なり、同じ職員・利用者（いなければ同じ題名）なら同じとみなす */
function dupOf(ev){
  const key=e=>[lab(e.label),bizOf(e),e.sg?e.sg.type:"",e.sg?e.sg.half||"":"",e.allDay?"":e.start].join("|");
  const who=e=>new Set([...((e.sg&&e.sg.staff)||[]),...((e.sg&&e.sg.users)||[])]);
  const k=key(ev),w=who(ev);
  // 宿直は始まる日がちがえば別の予定（15日の宿直明けの16日の夜にまた宿直、など。2026-11-27 依頼者「2重で登録できるように」）
  const shk=e=>!!(e&&e.sg&&e.sg.type==="hwork"&&e.sg.shuku);
  // リベルタ利用は朝・夜の単位で重なるときだけ（2026-11-30 依頼者「4日夕〜6日朝まで無しと、6日夕からありが併用できない」）
  const lib=e=>!!(e&&e.sg&&e.sg.type==="liberta");
  const libHalf=e=>{const o=new Set(),s=e.sg||{};let d=new Date(e.date+"T00:00:00");const end=new Date((e.endDate||e.date)+"T00:00:00");
    for(let i=0;d<=end&&i<400;i++,d.setDate(d.getDate()+1)){const ds=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
      const first=ds===e.date,last=ds===(e.endDate||e.date);if(!(first&&s.lfrom==="pm"))o.add(ds+"a");if(!(last&&s.lto==="am"))o.add(ds+"p");if(first&&last&&s.lfrom==="am"&&s.lto==="am")o.add(ds+"a");}
    return o;};
  const libClash=e=>{if(!lib(e)||!lib(ev))return true;const a=libHalf(e);return[...libHalf(ev)].some(x=>a.has(x));};
  return allEvents().find(e=>!e.deleted&&e.id!==ev.id&&e.date<=ev.endDate&&e.endDate>=ev.date&&key(e)===k&&!((shk(e)||shk(ev))&&e.date!==ev.date)&&libClash(e)&&(w.size?[...w].some(n=>who(e).has(n)):e.title===ev.title));
}
/* 入力欄の状態 d から保存する予定を作る（保存の画面と「文字・画像から予定を入れる」で同じ。2026-12-04）。{err} か {ev} */
function evFromForm(d,isNew){
  const E=m=>({err:m});
  d.sg=sgOf(d.label,d.w,d);
  const bad=checkSg(d,d.sg);if(bad)return E(bad);
  if(d.label==="sother"&&!d.w.staff.length)return E("職員を選んでください。");
  if(d.label==="uother"&&!d.w.users.length)return E("利用者を選んでください。");
  if(d.label==="ikiiki"){if(!d.w.users.length)return E("利用者を選んでください。");if(!d.start||!d.end)return E("何時から・何時までを入れてください。");if(d.endDate===d.date&&d.end<=d.start)return E("帰る時刻は入る時刻より後にしてください。");d.title=ikTitle(d)}
  if(isNew)for(const k of["staff","users"])if(oneOnly(d.label,k)&&(d.w[k]||[]).length>1)return E("1つの予定に1人です。ほかの人は×で外して、別の予定で入れてください。");
  // その他予定だけタイトルを入れてもらう。ほかのラベルは入力した内容から毎回付け直す（直したときに古い題名が残らない）
  if(!isOth(d.label)&&d.label!=="ikiiki")d.title=autoTitle(d.label,d.sg,d)||LMAP[d.label]?.n||d.title;
  // 職員・利用者の「その他」は、ほかの予定と同じ「名前 内容」の題名にする（2026-11-07 依頼者「名前 〇〇みたいに他の表示と合わせて」）
  if(NAME_FIRST(d.label)){const nm=((d.label==="sother"?d.w.staff:d.w.users)||[])[0]||"",t=String(d.title||"").trim();
    if(nm&&!(t===nm||t.startsWith(nm+" ")||t.startsWith(nm+"　")))d.title=t?`${nm} ${t}`:`${nm} その他`;}
  if(!d.title)return E("タイトルを入力してください。");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date))return E("開始日を選んでください。");
  if(d.endDate<d.date)return E("終了日は開始日以降にしてください。");
  if(!d.allDay&&!d.start)return E("開始時刻を入れてください。");
  if(!d.allDay&&d.endDate===d.date&&d.end<=d.start)return E("終了時刻は開始時刻より後にしてください。");
  const ev={title:d.title,date:d.date,endDate:d.endDate,allDay:d.allDay,start:d.allDay?"":d.start,end:d.allDay?"":d.end,label:lab(d.label),biz:bizOf(d),place:d.place,memo:d.memo,members:d.members,tanto:d.label==="other"||d.label==="sother"?[...d.w.staff]:[],users:d.label==="uother"?[...d.w.users]:[],sg:d.sg||null,...(d.label==="uother"&&d.w.koma===false?{noKoma:true}:{}),...(d.tbd&&d.allDay?{tbd:true}:{})};
  ikStore(ev,d);
  return{ev};
}
function save(){
  readForm();const d=ed.d;
  const r0=evFromForm(d,!ed.base);if(r0.err)return showErr(r0.err);const ev=r0.ev;
  {const mm=bizMismatch(ev),sig=bizOf(ev)+"|"+mm.join(",");   // 事業の取り違えの確認（放課後デイの職員の休みを生活介護に入れる、など）
    if(mm.length&&ed.bizWarned!==sig){ed.bizWarned=sig;return showErr(`この予定は「${BIZN[bizOf(ev)]}」の予定ですが、${mm.join("・")}さんは${BIZN[otherBiz(bizOf(ev))]}の人です。このまま入れるときは、もう一度「保存」を押してください（上の「事業」で変えられます）。`)}}
  if(!ed.base){const dup=dupOf(ev);if(dup&&ed.dupWarned!==dup.id){ed.dupWarned=dup.id;return showErr(`同じ予定がもう入っています（${dup.date.slice(5).replace("-","/")}「${dup.title}」）。それでも入れるときは、もう一度「保存」を押してください。`)}}
  // 「別の日にコピー」の日付を選んだまま保存を押したら、その日にも入れる（以前は選んだ日を捨てていた。2026-12-30）
  const cds=copyTake();let cpn=0;
  if(cds.length){const c=copyRun(cds);cpn=c.ok.length;ed.copy=null;
    if(c.ng.length){ed.err=`${cpn?c.ok.map(cpMd).join("・")+" には入れました。":""}${c.err}。この予定（${cpMd(d.date)}）はまだ保存していません。もう一度「保存」を押してください。`;drawSheet();render();const b=$("f-err");b&&b.scrollIntoView({block:"center"});return}}
  const r=core.save(ev,ed.base);
  if(IMP&&IMP.editing!=null&&IMP.rows&&IMP.rows[IMP.editing])IMP.rows[IMP.editing].saved=true;   // 「直す」から入れた予定
  const askSend=!(IMP&&IMP.editing!=null)&&!ed.base&&d.label==="ride"&&!d.w.rideBoth&&(d.w.users||[]).length?{users:[...d.w.users],date:ev.date,endDate:ev.endDate,biz:ev.biz}:null;
  closeEditor();S.sel=ev.date;
  const dd=parse(ev.date);if(dd.getMonth()!==S.cursor.getMonth()||dd.getFullYear()!==S.cursor.getFullYear()){S.cursor=new Date(dd.getFullYear(),dd.getMonth(),1);subscribe()}
  toast(r.persisted?`保存しました${cpn?`。ほか${cpn}日にも入れました`:""}（送信が終わるまで右上に件数が出ます）`:"保存しました。送信が終わるまでこの画面を閉じないでください");
  render();
  if(askSend)showAskSend(askSend);
}
// 迎え変更を入れたあと「送りも変更しますか？」（2026-12-03 依頼者）。はい＝同じ利用者・日付で「送り変更」の画面を開く
let ASK=null;
function showAskSend(a){ASK=a;
  $("sheetRoot").innerHTML=`<div class="overlay" id="askOv"><div class="sheet ask-sheet" role="dialog" aria-modal="true" aria-labelledby="ask-t" data-ask-send-box style="max-width:360px;margin:auto;padding:20px 18px;height:auto">
  <h2 id="ask-t" style="margin:0 0 8px;font-size:18px">送りも変更しますか？</h2>
  <p class="by" style="margin:0 0 16px">${esc(a.users.join("・"))}さんの迎え変更を保存しました。</p>
  <div style="display:flex;gap:10px;justify-content:flex-end"><button type="button" class="ghost" data-ask-send="no">いいえ</button><button type="button" class="primary" data-ask-send="yes">はい</button></div></div></div>`;
  setTimeout(()=>{const b=document.querySelector('[data-ask-send="yes"]');b&&b.focus()},30);
}
function answerAskSend(yes){const a=ASK;ASK=null;$("sheetRoot").innerHTML="";
  if(!yes||!a)return;
  openEditor(null,a.date,null,true);if(!ed||ed.ro)return;
  const d=ed.d;d.label="rsend";d.date=a.date;d.endDate=a.endDate||a.date;d.biz=a.biz||d.biz;d.w.users=[...a.users];d.w.rideBoth=false;fixTimes(d);drawSheet();
}

/* ---------- 文字・画像から予定を入れる（2026-12-04 依頼者「画像やテキストから文言を読んで、カレンダーに予定を入れる」「名前とかも入るからAIに読み込ませるのは嫌」） ----------
   貼り付けた文字（または画像からこの端末の中で読んだ文字）を SGImport.parse（calimport.js）で予定にして、確かめてから入れる。
   入れ方はふつうの保存と同じ（evFromForm → core.save＝端末に先に残して送る）。画像の文字読み（tesseract.js）は端末の中だけで動き、画像は外へ送らない */
let IMP=null;
const TESS_URL="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
function loadTess(){if(window.Tesseract)return Promise.resolve(window.Tesseract);
  return new Promise((ok,ng)=>{const s=document.createElement("script");s.src=TESS_URL;s.onload=()=>window.Tesseract?ok(window.Tesseract):ng(new Error("部品を読み込めませんでした"));s.onerror=()=>ng(new Error("部品を読み込めませんでした（電波を確かめてください）"));document.head.appendChild(s)})}
function openImport(){
  if(!(db&&S.canWrite&&core))return toast("まだ読み込み中です。少し待ってから開いてください");
  if(!IMP)IMP={text:"",rows:null,busy:"",editing:null};
  IMP.editing=null;
  if(!SGN.loaded)loadNames().then(()=>{if(IMP&&$("impOv")&&IMP.rows)impRead();});
  drawImport();
  setTimeout(()=>{const a=$("imp-text");a&&!IMP.rows&&a.focus()},30);
}
function closeImport(){if(IMP){const a=$("imp-text");if(a)IMP.text=a.value}$("sheetRoot").innerHTML=""}
// 読んだ1件 → 入力欄の状態（新しい予定の画面と同じ形）
function impBiz(it){
  const nb=newBiz()==="mansion"?"seikatsu":newBiz();
  const p=(it.users||[])[0],s=(it.staff||[])[0];
  const a=p?bizOfPerson(p,"users"):s?bizOfPerson(s,"staff"):null;
  const l=Array.isArray(a)?a:a?[a]:[];
  return l.length===1&&(l[0]==="seikatsu"||l[0]==="houkago")?l[0]:l.includes(nb)||!l.length?nb:l[0]==="houkago"?"houkago":"seikatsu";
}
function impForm(it){
  const d={title:it.title||"",date:it.date,endDate:it.endDate||it.date,allDay:!it.start,start:it.start||"10:00",end:it.end||"",label:it.label,place:"",memo:"",members:S.me?[S.me]:[],sg:null,biz:impBiz(it)};
  if(!d.end)d.end=addMin(d.start,60);
  d.w=workOf(d);
  Object.assign(d.w,{staff:[...(it.staff||[])],users:[...(it.users||[])],selfDone:true},JSON.parse(JSON.stringify(it.w||{})));
  fixTimes(d);
  return d;
}
function impEval(it){
  const d=impForm(it);
  if(it.err)return{err:it.err,d};
  const r=evFromForm(d,true);if(r.err)return{err:r.err,d};
  return{d,ev:r.ev,dup:dupOf(r.ev),mm:bizMismatch(r.ev)};
}
function impRead(){
  const a=$("imp-text");if(a)IMP.text=a.value;
  const its=window.SGImport.parse(IMP.text,{base:S.sel||TODAY,staff:SGN.staff.map(x=>x.name),users:(SGN.users||[]).map(x=>x.name),kids:(SGN.kids||[]).map(x=>x.name),noRide:{meet:nrList("meet"),send:nrList("send")}});
  IMP.rows=its.map(it=>{const r=impEval(it);return{it,r,chk:!r.err&&!r.dup,saved:false}});
  drawImport();
}
const impDay=s=>{const d=parse(s);return`${d.getMonth()+1}/${d.getDate()}(${WD[d.getDay()]})`};
function drawImport(){
  if(!IMP)return;
  const rows=IMP.rows,nChk=rows?rows.filter(x=>x.chk&&!x.saved&&!x.r.err).length:0;
  const rowHtml=(x,i)=>{const r=x.r,it=x.it,ev=r.ev,L=it.label;
    const when=ev?`${impDay(ev.date)}${ev.endDate&&ev.endDate!==ev.date?"〜"+impDay(ev.endDate):""}${ev.allDay?"":` ${ev.start}${ev.end?"–"+ev.end:""}`}`:impDay(it.date);
    const msgs=[r.err&&`<p class="imp-err" data-imp-err>⚠ ${esc(r.err)}（「直す」で入れられます）</p>`,
      !r.err&&r.dup&&`<p class="imp-warn" data-imp-dup>同じ予定がもう入っています（${esc(impDay(r.dup.date))}「${esc(r.dup.title)}」）。入れるときはチェックしてください</p>`,
      !r.err&&it.guessDate&&`<p class="imp-warn" data-imp-guess>日付が書いていないので ${esc(impDay(it.date))} にしました</p>`,
      !r.err&&it.warn&&`<p class="imp-warn">${esc(it.warn)}</p>`,
      !r.err&&(r.mm||[]).length&&`<p class="imp-warn">${esc(r.mm.join("・"))}さんは${esc(BIZN[otherBiz(bizOf(ev))])}の人です（${esc(BIZN[bizOf(ev)])}の予定として入ります）</p>`].filter(Boolean).join("");
    return`<div class="imp-row${r.err?" bad":""}${x.saved?" done":""}" data-imp-row="${i}">
      <label class="imp-main">${x.saved?`<span class="imp-ok">✓</span>`:`<input type="checkbox" data-imp-chk="${i}" ${x.chk&&!r.err?"checked":""} ${r.err?"disabled":""}>`}
        <span><b>${esc(when)}</b> <span class="imp-lbl" style="--c:var(--l-${lab(L)})">${esc(LMAP[L]?.n||"その他予定")}</span> <span data-imp-title>${esc(ev?ttl(ev):(it.staff.concat(it.users).join("・")||"（名前なし）"))}</span>${ev&&ev.place?` <span class="by">＠${esc(ev.place)}</span>`:""}</span></label>
      <div class="imp-src">元の文：${esc(it.line)}</div>${msgs}
      ${x.saved?`<div class="by">入れました</div>`:`<button type="button" class="ghost sm" data-imp-edit="${i}">直す</button>`}</div>`};
  $("sheetRoot").innerHTML=`<div class="overlay" id="impOv"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="imp-t" data-imp-box>
  <div class="sheet-head"><h2 id="imp-t">文字・画像から予定を入れる</h2><button class="icon-btn" data-imp-close aria-label="閉じる">×</button></div>
  <div class="sheet-body">
    <p class="by" style="margin:0 0 6px">予定を書いた文字を貼り付けて「読み取る」を押してください。1行に1つの予定です（日付だけの行は、その下の行の日付になります）。</p>
    <p class="by imp-ex" style="margin:0 0 8px">例）12/5(金)<br>八壁 休み ／ 白戸 AM休 ／ 中村 欠席<br>黒田 ヘルプ 8:00〜9:00 ／ 馬場 迎え9:30<br>森井 家族迎え16:30 ／ 日野 10時出勤</p>
    <textarea class="input" id="imp-text" data-imp-text rows="7" placeholder="ここに貼り付け（LINEの文など）">${esc(IMP.text)}</textarea>
    <div class="imp-acts"><button type="button" class="ghost" data-imp-img>🖼 画像から文字を読む</button><input type="file" id="imp-file" accept="image/*" hidden>
      <button type="button" class="primary" data-imp-parse>読み取る</button></div>
    <p class="by" style="margin:4px 0 0;font-size:11.5px">🔒 画像の文字は、このスマホ・パソコンの中だけで読みます（画像や名前を外の会社・AIへ送りません）。手書きは読めません。</p>
    <p class="imp-busy" id="imp-busy" data-imp-busy ${IMP.busy?"":"hidden"}>${esc(IMP.busy)}</p>
    ${rows?`<h3 class="imp-h">読み取った予定 ${rows.length}件${rows.length?"（チェックしたものを入れます）":""}</h3>
      ${rows.length?`<div class="imp-list" data-imp-list>${rows.map(rowHtml).join("")}</div>`:`<p class="by" data-imp-none>予定を読み取れませんでした。日付・名前・「休み」「ヘルプ」などの言葉が入っているか確かめてください。</p>`}`:""}
  </div>
  <div class="sheet-foot"><span class="spacer"></span><button class="ghost" data-imp-close>閉じる</button>${rows&&rows.length?`<button class="primary" data-imp-save ${nChk?"":"disabled"}>チェックした ${nChk}件を入れる</button>`:""}</div>
  </div></div>`;
}
function impBusy(m){if(!IMP)return;IMP.busy=m;const b=$("imp-busy");if(b){b.textContent=m;b.hidden=!m}}
async function impOcr(file){
  if(!file||!IMP)return;
  const a=$("imp-text");if(a)IMP.text=a.value;
  impBusy("画像の文字を読む準備をしています…（はじめてのときは1分ほどかかります）");
  let w=null;
  try{
    const T=await loadTess();
    w=await T.createWorker("jpn",1,{logger:m=>{if(m&&m.status==="recognizing text")impBusy(`画像の文字を読んでいます… ${Math.round((m.progress||0)*100)}%`)}});
    const r=await w.recognize(file);
    const txt=window.SGImport.norm(String(r&&r.data&&r.data.text||""),true).split(/\r?\n/).map(x=>x.trim()).filter(Boolean).join("\n");
    if(!IMP)return;
    if(!txt){impBusy("画像から文字を読めませんでした。文字がはっきり写った画像にするか、文字を貼り付けてください");return}
    IMP.text=(IMP.text.trim()?IMP.text.replace(/\s+$/,"")+"\n":"")+txt;
    {const a2=$("imp-text");if(a2)a2.value=IMP.text}   // impRead は欄から読むので、先に欄へ入れる
    IMP.busy="";impRead();
    impBusy("画像の文字を下の欄に入れました。読み違いがあれば欄を直して、もう一度「読み取る」を押してください");
  }catch(e){impBusy(`画像の文字を読めませんでした（${(e&&e.message)||e}）。文字を貼り付けてください`)}
  finally{try{w&&w.terminate()}catch{}}
}
function impSave(){
  if(!IMP||!IMP.rows||!core)return;
  let n=0,first="",bad=0;
  for(const x of IMP.rows){if(!x.chk||x.saved||x.r.err)continue;
    const r=impEval(x.it);if(r.err){x.r=r;x.chk=false;bad++;continue}
    core.save(r.ev,null);x.saved=true;n++;if(!first||r.ev.date<first)first=r.ev.date}
  if(first){S.sel=first;const dd=parse(first);if(dd.getMonth()!==S.cursor.getMonth()||dd.getFullYear()!==S.cursor.getFullYear()){S.cursor=new Date(dd.getFullYear(),dd.getMonth(),1);subscribe()}}
  render();drawImport();
  toast(n?`${n}件の予定を入れました${bad?`（${bad}件は入れられませんでした）`:""}`:"入れる予定がありません");
}
function impEdit(i){
  const x=IMP&&IMP.rows&&IMP.rows[i];if(!x)return;
  const a=$("imp-text");if(a)IMP.text=a.value;
  const d=impForm(x.it);
  $("sheetRoot").innerHTML="";
  openEditor(null,null,{id:null,base:null,form:d});
  IMP.editing=i;
}

/* ---------- 同期状況の画面（競合・失敗の解決） ---------- */
function openSync(){
  const st=core?core.status():null;
  const sum=e=>e?`<b>${esc(ttl(e))}</b>${e.deleted?"（削除済み）":""}<br>${esc(e.date)} ${esc(timeText(e))}${e.place?"<br>"+esc(e.place):""}`:"<b>見つかりません</b>（削除または日付変更）";
  const kindName={upsert:"予定の保存",delete:"予定の削除",restore:"予定の復元",comment:"コメント"};
  const reason={changed:"あなたが開いた後に、他の人がこの予定を変更しました。",deleted:"他の人がこの予定を削除しました。",missing:"予定が見つかりません（他の人が削除または日付を変更しました）。",exists:"同じ予定がすでにあります。"};
  const code={invalid_argument:"権限がないため保存できませんでした。",permission_denied:"この予定を入れる権限がありません（マンションの予定はマンションの勤務の人と管理者だけ）。",quota_exceeded:"保存できる量の上限に達しました。管理者に連絡してください。",full:"この日またはこの予定の保存量が上限です（コメントは1件の予定につき100件まで）。",outdated_client:"新しい版のデータのため、この版からは書き込めません。最新版を読み込んでから再送してください。",failed:"データの形が正しくないため保存できませんでした。"};
  const opHtml=op=>{const mine=op.kind==="upsert"?op.ev:op.kind==="comment"?null:null;const theirs=op.info&&op.info.theirs?C.normEvent(op.info.theirs,op.info.theirs.id||"xxxxxxxx",0):null;
    const body=op.kind==="comment"?`<div class="cmp"><div><b>あなたのコメント</b>${esc(op.comment.text)}</div></div>`:op.kind==="upsert"?`<div class="cmp"><div><b>あなたの入力</b>${sum(C.normEvent(op.ev,op.id,0))}</div><div><b>現在の内容</b>${sum(theirs)}</div></div>`:`<div class="cmp"><div><b>操作</b>${kindName[op.kind]}</div><div><b>現在の内容</b>${sum(theirs)}</div></div>`;
    const conflict=op.state==="conflict";
    return`<div class="op"><h4>${kindName[op.kind]||"操作"}（${fmtAt(op.at)}）</h4><p class="by" style="font-size:12px;margin:0">${conflict?reason[op.info?.reason]||"他の人の変更と重なりました。":code[op.info?.code]||"送信できませんでした。"}</p>${body}
    <div class="acts">${conflict?`<button class="primary sm" data-force="${esc(op.opId)}">自分の内容で上書き</button><button class="ghost sm" data-discard-ask="${esc(op.opId)}">現在の内容を残す（自分の操作を取り消す）</button>`:`<button class="primary sm" data-retry="${esc(op.opId)}">もう一度送る</button><button class="ghost sm" data-copy="${esc(op.opId)}">内容をコピー</button><button class="ghost sm" data-discard-ask="${esc(op.opId)}">破棄</button>`}</div><div data-confirm-slot="${esc(op.opId)}"></div></div>`};
  const issues=st?st.conflicts.concat(st.failed):[];
  const bkKeep=$("sy-t")&&$("bkSlot")?$("bkSlot").innerHTML:"";   // 読み直しで開き直しても、バックアップ・復元の欄（「復元する」ボタン）は消さない
  $("sheetRoot").innerHTML=`<div class="overlay" id="ov"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sy-t">
  <div class="sheet-head"><h2 id="sy-t">保存と同期の状況</h2><button class="icon-btn" data-close aria-label="閉じる">×</button></div>
  <div class="sheet-body">
    <dl class="kv"><dt>共有データ</dt><dd>${S.dbState==="ok"?(S.loaded?"接続中・最新":"読み込み中"):S.dbState==="error"?"読み込み停止中":S.dbState==="none"?"接続できません":"接続中…"}</dd>
    <dt>通信</dt><dd>${S.online?"オンライン":"オフライン"}</dd>
    <dt>未送信</dt><dd>${st?st.queued:0}件${st&&st.queued?(st.lastError?`（${Math.round(st.retryDelay/1000)}秒ごとに自動で再送）`:"（送信中）"):""}</dd>
    <dt>端末への一時保存</dt><dd>${store.persistent?"有効（画面を閉じても未送信は消えません）":"使えません（画面を閉じると未送信が消えます）"}</dd>
    <dt>アプリの版</dt><dd><span class="time">${appVer()}</span>（データ形式 ${C.SCHEMA}）</dd></dl>
    <div class="row"><button class="ghost sm" data-resend ${st&&st.queued?"":"disabled"}>今すぐ再送</button><button class="ghost sm" data-reload>最新版を読み込み直す</button></div>
    ${issues.length?`<h3 style="margin:6px 0 0;font-size:14px">確認が必要な操作 ${issues.length}件</h3>${issues.map(opHtml).join("")}`:`<p class="by" style="font-size:13px;margin:0">確認が必要な操作はありません。</p>`}
    ${S.isAdmin?`<div class="op"><h4>バックアップ（編集者のみ）</h4><p class="by" style="font-size:12px;margin:0">全期間の予定とコメントを端末に保存します。月末に1回保存しておくと、万一のときに戻せます。復元は「サーバーにない予定」と「削除された予定」だけを戻し、今ある予定は上書きしません。</p><div class="acts"><button class="primary sm" data-export="json">バックアップを保存（JSON）</button><button class="ghost sm" data-export="csv">一覧をCSVで保存</button><button class="ghost sm" data-restore-file>バックアップから復元</button><button class="ghost sm" data-ttfix>TimeTreeの「○○休み」を職員休みにする</button></div><div id="bkSlot"></div></div>`:""}
  </div></div></div>`;
  if(bkKeep&&$("bkSlot"))$("bkSlot").innerHTML=bkKeep;
}

/* ---------- バックアップ・復元（編集者のみ） ---------- */
/* range：復元のときはファイルの予定がある期間だけ読む（2026-11-03 実機：全期間を読むと16回の往復で数十秒かかり、件数が出なかった）。noCm：コメントは読まない */
async function fetchAll(range,noCm){
  const days=[],cms=[];const y0=2026,y1=new Date().getFullYear()+3;
  for(let y=y0;y<=y1;y++)for(const[a,b]of[["01-01","06-30"],["07-01","12-31"]]){
    if(range&&(`${y}-${b}`<range[0]||`${y}-${a}`>range[1]))continue;
    const s1=await db.collection("days").where("date",">=",`${y}-${a}`).where("date","<=",`${y}-${b}`).limit(1000).get();days.push(...s1.docs.map(d=>d.data()));
    if(noCm)continue;
    const s2=await db.collection("cm").where("date",">=",`${y}-${a}`).where("date","<=",`${y}-${b}`).limit(1000).get();cms.push(...s2.docs.map(d=>d.data()));
  }
  return{days,cms};
}
async function doExport(kind){
  const slot=$("bkSlot");slot.innerHTML=`<p class="by">データを集めています…</p>`;
  try{
    const{days,cms}=await fetchAll();const events=Object.values(C.mergeDays(days));
    const stamp=ymd(new Date());let data,filename;
    if(kind==="json"){const comments={};for(const c of cms){const m=C.normCm(c);for(const k in m)comments[k]=(comments[k]||[]).concat(m[k])}
      data=JSON.stringify({app:"team-calendar",schema:C.SCHEMA,version:appVer(),exportedAt:new Date().toISOString(),events,comments},null,1);filename=`チームカレンダー_バックアップ_${stamp}.json`}
    else{const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;const ps=await profiles(events.flatMap(e=>e.members));
      const rows=[["開始日","終了日","終日","開始","終了","タイトル","事業","ラベル","場所","担当","参加者","メモ","状態","更新日時"]].concat(events.sort((a,b)=>a.date.localeCompare(b.date)||cmp(a,b)).map(e=>[e.date,e.endDate,e.allDay?"終日":"",e.start,e.end,e.title,BIZN[bizOf(e)],LMAP[e.label].n,e.place,(e.tanto||[]).join("、"),e.members.map(id=>ps[id]?.name||"メンバー").join("、"),e.memo,e.deleted?"削除済み":"",fmtAt(e.updatedAt)]));
      data="﻿"+rows.map(r=>r.map(q).join(",")).join("\r\n");filename=`チームカレンダー_一覧_${stamp}.csv`}
    if(!downloads){slot.innerHTML=`<p class="err">この画面では保存機能が使えません。</p>`;return}
    await downloads.save({filename,data});slot.innerHTML=`<p class="by">保存しました（予定 ${events.length}件）。</p>`;
  }catch(e){slot.innerHTML=`<p class="err">${e&&e.code==="declined"?"保存を取りやめました。":"保存できませんでした。通信状況を確認してもう一度お試しください。"}</p>`}
}
let restorePlan=null;
async function planRestore(file){
  const slot=$("bkSlot");if(!slot)return;slot.innerHTML=`<p class="by">バックアップを確認しています…</p>`;
  try{
    const j=JSON.parse(await file.text());if(!j||j.app!=="team-calendar"||!Array.isArray(j.events))throw new Error("format");
    if(Number(j.schema)>C.SCHEMA){slot.innerHTML=`<p class="err">新しい版で作られたバックアップです。最新版を読み込んでから復元してください。</p>`;return}
    const ds=j.events.map(e=>e&&e.date).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||"")).sort(),des=j.events.map(e=>e&&(e.endDate||e.date)).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||"")).sort();
    slot.innerHTML=`<p class="by">ファイルの予定 ${j.events.length}件。サーバーの予定と見比べています…（少しかかります）</p>`;
    let days;try{({days}=await fetchAll(ds.length?[ds[0],des[des.length-1]]:null,true))}catch(e){slot.innerHTML=`<p class="err">サーバーの予定を読めませんでした。通信状況を確認して、もう一度ファイルを選んでください。</p>`;return}
    const cur=C.mergeDays(days);
    const add=[],undel=[];
    for(const raw of j.events){const e=C.normEvent(raw,raw&&raw.id,0);if(!e||e.deleted)continue;const c=cur[e.id];if(!c)add.push(e);else if(c.deleted)undel.push(c)}
    restorePlan={add,undel};
    slot.innerHTML=`<p style="font-size:13px;margin:8px 0">戻す予定：サーバーにない予定 ${add.length}件、ゴミ箱から戻す予定 ${undel.length}件。今ある予定は変更しません。</p><div class="acts"><button class="primary sm" data-restore-go ${add.length+undel.length?"":"disabled"}>復元する</button><button class="ghost sm" data-restore-cancel>やめる</button></div>`;
  }catch{slot.innerHTML=`<p class="err">このファイルはバックアップとして読み込めませんでした。チームカレンダーで保存したJSONファイルを選んでください。</p>`}
}


/* ---------- 就業規則などのチャットボット（2026-12-10 依頼者「就業規則などのチャットボットをカレンダーから」→ AIを使わない・中身はスプレッドシートのシート） ----------
   💬（#faqBtn）→ 質問を打つと「就業規則Q&A」シート（A=質問・B=答え・C=言いかえ・D=分類）から近い答えを出す（SGFaq.search＝faqcore.js、この端末の中で探す）。
   開くたびにシートを読み直す（管理者がシートを直せばすぐ反映）。読めないときは前に読めた分（端末の sg:faq1） */
let FAQ=null;
function faqOpen(){
  if(!FAQ)FAQ={items:null,err:"",log:[],busy:true};
  faqDraw();faqLoad();
  setTimeout(()=>{const i=$("faq-in");i&&i.focus()},40);
}
async function faqLoad(){
  FAQ.busy=true;FAQ.err="";faqDraw();
  try{const r=await SGHost.call("faq.list");FAQ.items=(r&&r.items)||[];try{ls&&ls.setItem("sg:faq1",JSON.stringify(FAQ.items))}catch{}}
  catch(e){let old=null;try{old=JSON.parse((ls&&ls.getItem("sg:faq1"))||"null")}catch{}
    if(old){FAQ.items=old}else FAQ.err=(e&&e.message)||"通信"}
  FAQ.busy=false;faqDraw();
}
function faqClose(){$("faqRoot").innerHTML=""}
function faqTop(){   // はじめに出す質問（分類ごと）
  const it=FAQ.items||[];if(!it.length)return"";
  const by=new Map();it.forEach((x,i)=>{const c=x.c||"よくある質問";if(!by.has(c))by.set(c,[]);by.get(c).push(i)});
  let h="";by.forEach((l,c)=>{h+=`<div class="faq-cat">${esc(c)}</div>`+l.map(i=>`<button type="button" data-faq-pick="${i}">${esc(it[i].q)}</button>`).join("")});
  return`<div class="faq-sug" data-faq-list>${h}</div>`;
}
function faqAsk(text){
  text=String(text||"").trim();if(!text)return;
  FAQ.log.push({me:true,t:text});
  const it=FAQ.items||[],r=window.SGFaq?SGFaq.search(it,text):[];
  if(r.length){FAQ.log.push({i:r[0].i,more:r.slice(1,4).map(x=>x.i)})}
  else FAQ.log.push({none:true});
  faqDraw(true);
}
function faqPick(i){const x=(FAQ.items||[])[i];if(!x)return;FAQ.log.push({me:true,t:x.q},{i,more:[]});faqDraw(true)}
function faqDraw(toEnd){
  const root=$("faqRoot");if(!root||!FAQ)return;
  const it=FAQ.items||[],keep=$("faq-in")?$("faq-in").value:"";
  const sug=l=>l.length?`<div class="faq-sug">${l.map(i=>`<button type="button" data-faq-pick="${i}">${esc(it[i].q)}</button>`).join("")}</div>`:"";
  const msg=m=>m.me?`<div class="faq-msg me" data-faq-me>${esc(m.t)}</div>`
    :m.none?`<div class="faq-msg bot" data-faq-none>見つかりませんでした。ちがう言い方で打つか、下の一覧から選んでください。わからないときは管理者に聞いてください。${faqTop()}</div>`
    :`<div class="faq-msg bot" data-faq-ans><span class="faq-q">Q. ${esc((it[m.i]||{}).q)}</span>${esc((it[m.i]||{}).a)}${m.more&&m.more.length?`<div class="faq-cat">ほかに近い質問</div>${sug(m.more)}`:""}</div>`;
  const hello=FAQ.busy&&!FAQ.items?`<div class="faq-msg bot">読み込み中…</div>`
    :FAQ.err?`<div class="faq-msg bot" data-faq-err>質問と答えを読み込めませんでした（${esc(FAQ.err)}）。<div class="faq-sug"><button type="button" data-faq-retry>もう一度読む</button></div></div>`
    :!it.length?`<div class="faq-msg bot" data-faq-empty>まだ質問と答えが入っていません。${S.isAdmin?"スプレッドシートの「就業規則Q&A」シートに入れてください（A列＝質問・B列＝答え・C列＝言いかえの言葉）。":"管理者が入れるまでお待ちください。"}</div>`
    :`<div class="faq-msg bot" data-faq-hello>就業規則などの質問に答えます。下の欄に打つか、質問を押してください。${faqTop()}</div>`;
  root.innerHTML=`<div class="overlay" id="faqOv"><div class="faq-box" role="dialog" aria-modal="true" aria-labelledby="faq-t" data-faq-box>
    <div class="sheet-head"><h2 id="faq-t">💬 就業規則などの質問</h2><button class="icon-btn" data-faq-close aria-label="閉じる">×</button></div>
    <div class="faq-log" id="faq-log">${hello}${FAQ.log.map(msg).join("")}</div>
    <p class="faq-note">答えは「就業規則Q&A」シートの内容です（AIは使っていません）。${S.isAdmin?"中身はスプレッドシートのそのシートで直せます。":""}</p>
    <form class="faq-form" data-faq-form><input class="input" id="faq-in" data-faq-in placeholder="例：有給はいつから？" autocomplete="off" enterkeyhint="send"><button class="primary" type="submit" data-faq-send>送る</button></form>
  </div></div>`;
  const i=$("faq-in");if(i){i.value=keep}
  const lg=$("faq-log");if(lg&&toEnd)lg.scrollTop=lg.scrollHeight;
}
$("faqBtn").onclick=faqOpen;
$("faqRoot").addEventListener("submit",e=>{if(e.target.closest("[data-faq-form]")){e.preventDefault();const i=$("faq-in");const v=i?i.value:"";if(i)i.value="";faqAsk(v);setTimeout(()=>{const j=$("faq-in");j&&j.focus()},20)}});
$("faqRoot").addEventListener("click",e=>{const t=e.target;
  if(t.closest("[data-faq-close]")||(t.id==="faqOv"&&PDOWN===t)){faqClose();return}
  if(t.closest("[data-faq-retry]")){faqLoad();return}
  const p=t.closest("[data-faq-pick]");if(p){faqPick(Number(p.dataset.faqPick));return}});

/* ---------- 会話で入れる（お試し。2026-12-11 依頼者「カレンダーの予定を入れるときに会話形式に。このツリーで」「テスト環境でできるように」→「今のアプリに切替を付ける」） ----------
   ＋で開く入力画面の上の「💬 会話で入れる（お試し）」を押した人だけ（端末に sg:chatIn）、＋で会話の画面（chatOpen）が開く。「📝 いつもの入力画面にする」で戻る。
   ツリー（CTREE）：職員（休み・早退・遅刻・ここにはない→時間変更・休日出勤・その他）／利用者（ヘルプ→居宅・移動支援・定期ヘルプキャンセル・いきいき利用、
   生活介護→休み・迎え変更・送り変更・利用日外利用・その他、リベルタ）／ﾓﾆﾀﾘﾝｸﾞ等（支援会議・ﾓﾆﾀﾘﾝｸﾞ・認定調査・面談）／その他（その他予定）。
   えらんだラベルの項目を1つずつ聞き（CQ）、いつもの入力画面と同じ形（d・d.w）に入れて、保存はふつうの保存と同じ（evFromForm → core.save）。保存先は本番と同じ */
const CHAT_KEY="sg:chatIn";
const chatOn=()=>{try{return localStorage.getItem(CHAT_KEY)==="1"}catch{return false}};
const chatSet=v=>{try{localStorage.setItem(CHAT_KEY,v?"1":"0")}catch{}};
const CTREE={q:"何の予定ですか？",ch:[
  {n:"職員",q:"職員の何ですか？",ch:[{n:"休み",L:"leave"},{n:"早退",L:"early"},{n:"遅刻",L:"late"},{n:"ここにはない",q:"どれですか？",ch:[{n:"時間変更",L:"shift"},{n:"休日出勤",L:"hwork"},{n:"ここにはない（その他）",L:"sother"}]}]},
  {n:"利用者",q:"利用者の何ですか？",ch:[
    {n:"ヘルプ",q:"ヘルプのどれですか？",ch:[{n:"居宅",L:"help"},{n:"移動支援",L:"idou"},{n:"定期ヘルプキャンセル",L:"hcancel"},{n:"いきいき利用",L:"ikiiki"}]},
    {n:"生活介護",q:"生活介護のどれですか？",ch:[{n:"休み",L:"user"},{n:"迎え変更",L:"ride"},{n:"送り変更",L:"rsend"},{n:"利用日外利用",L:"extra"}]},
    {n:"リベルタ",L:"liberta"},{n:"その他",L:"uother"}]},
  {n:"ﾓﾆﾀﾘﾝｸﾞ等",q:"どれですか？",ch:[{n:"支援会議",L:"shien"},{n:"ﾓﾆﾀﾘﾝｸﾞ",L:"monitor"},{n:"認定調査",L:"nintei"},{n:"面談",L:"mendan"}]},
  {n:"その他",q:"どれですか？",ch:[{n:"その他予定",L:"other"}]}]};
/* 聞くこと。t：name（職員・利用者）／date／time／pick（ボタン）／text。when が false なら聞かない。v は今の値（入力欄に入れておく） */
const cMd=ds=>ds?`${Number(ds.slice(5,7))}/${Number(ds.slice(8,10))}(${"日月火水木金土"[parse(ds).getDay()]})`:"";
const CQ=(()=>{
  const who=(k,ask,o={})=>Object.assign({t:"name",k,ask},o);
  const date={t:"date",ask:"何日ですか？",set:(d,v)=>{d.date=v;d.endDate=v}};
  const until=(ask)=>({t:"date",ask:ask||"何日までですか？",until:true,set:(d,v)=>{d.endDate=v<d.date?d.date:v}});
  const tm=(ask,f,o={})=>Object.assign({t:"time",ask,v:d=>d[f]||"",set:(d,v)=>{d[f]=v}},o);
  const wt=(ask,f,o={})=>Object.assign({t:"time",ask,v:d=>d.w[f]||"",set:(d,v)=>{d.w[f]=v}},o);
  const pick=(ask,opts,set,o={})=>Object.assign({t:"pick",ask,opts,set},o);
  const text=(ask,get,set,o={})=>Object.assign({t:"text",ask,v:get,set},o);
  const place=text("場所はどこですか？",d=>d.place,(d,v)=>{d.place=v},{skip:"なし・わからない",ph:"例：自宅・事業所・○○病院"});
  const allDay=pick("時間は決まっていますか？",()=>[["t","時刻を入れる"],["a","終日（時間なし）"],["u","時間未定（まだ決まっていない）"]],(d,v)=>{d.allDay=v!=="t";d.tbd=v==="u"});
  const tmTbd=(ask)=>({t:"time",ask,v:d=>d.tbd?"":d.start||"",skip:"時間未定（まだ決まっていない）",set:(d,v)=>{if(v){d.start=v;d.tbd=false;d.allDay=false}else{d.tbd=true;d.allDay=true}}});   // 時刻の下に「時間未定」（2026-12-15）
  const tt=[tm("何時からですか？","start",{when:d=>!d.allDay}),tm("何時までですか？","end",{when:d=>!d.allDay,after:"start"})];
  const tanto=(ask)=>who("staff",ask||"担当職員はだれですか？",{opt:"まだ決まっていない"});
  const plan=[who("users","利用者はだれですか？"),date,...[tmTbd("何時からですか？"),tm("何時までですか？","end",{when:d=>!d.tbd,after:"start"})],place,tanto()];
  // 迎え変更・送り変更（k＝meet／send）
  // 利用日外利用（ex）は「いつもの時刻（変えない）」も（2026-12-16 依頼者「会話で予定入れるやつもこれらの入力の変更に対応して」）
  const rideQ=(k,ex)=>{const nm=k==="meet"?"迎え":"送り",M=k+"M",TM=k==="meet"?"mtm":"stm",PL=k==="meet"?"mplace":"splace",NT=k==="meet"?"nrmt":"nrst",NO=k==="meet"?"nrmo":"nrso";
    return[
      pick(ex?`${nm}はどうしますか？`:`${nm}をどう変えますか？`,d=>[...(ex?[["same",`いつもの時刻（変えない）`]]:[]),["time:time",`時刻を変える`],["time:keep",`時刻はいつものまま、${nm}先だけ変える`],["time:tbd",`時刻は未定`],...goOpt(d.label,k,d.w).map(([v,l])=>["go",l]),...nrOpts(k,d.w[M]).map(([v,l])=>[v,l+`（${nm}なし）`]),["other",`その他の理由で${nm}なし`]],
        (d,v)=>{if(v.startsWith("time:")){d.w[M]="time";d.w[TM]=v.slice(5)}else d.w[M]=v}),
      wt(`${nm}の時刻は何時ですか？`,k,{when:d=>d.w[M]==="go"||(d.w[M]==="time"&&d.w[TM]==="time"),dflt:d=>d.w[M]==="time"?defTimeOf(k,d.w,d):""}),
      text(`${nm}先はどこですか？`,d=>d.w[PL],(d,v)=>{d.w[PL]=v},{when:d=>d.w[M]==="time"&&d.w[TM]==="keep",ph:"例：実家・病院"}),
      text(`${nm}先は変わりますか？`,d=>d.w[PL],(d,v)=>{d.w[PL]=v},{when:d=>d.w[M]==="go"||(d.w[M]==="time"&&d.w[TM]!=="keep"),skip:"変わらない",ph:"例：実家・病院"}),
      text(`${nm}なしの理由は何ですか？`,d=>d.w[NO],(d,v)=>{d.w[NO]=v},{when:d=>d.w[M]==="other",ph:k==="meet"?"例：祖母送り":"例：祖母迎え"}),
      wt(`時刻はわかりますか？`,NT,{when:d=>String(d.w[M]).startsWith("r:")||d.w[M]==="other",skip:"わからない"})]};
  const ride=k=>[who("users","利用者はだれですか？"),date,...rideQ(k)];
  // 複数えらぶ（t:"multi"）：ボタンを押して印を付け、「次へ」
  const multi=(ask,opts,set,o={})=>Object.assign({t:"multi",ask,opts,set},o);
  const has=(x)=>d=>(d.w._ex||[]).includes(x)||(x==="away"&&d.label==="shift"&&d.w.kinmu==="中抜け");   // 勤務「中抜け」は中抜けの時間をいつも聞く
  // 中抜け・その日の部署・ﾘﾍﾞﾙﾀのみ・理由（時間変更・休日出勤。いつもの入力画面と同じ。2026-12-16）
  const awayQ=[pick("中抜け（いない時間）はどうしますか？",d=>{const si=staffInfo((d.w.staff||[])[0],d.date,bizOf(d));return[["time","時間を入れる"],...(si.a?[["none",`この日はなし（いつもは${si.a[0]}〜${si.a[1]}）`]]:[])]},(d,v)=>{d.w.awM=v},{when:d=>has("away")(d)&&!(d.label==="shift"&&d.w.kinmu==="中抜け")}),
    wt("中抜けは何時からですか？","afrom",{when:d=>has("away")(d)&&d.w.awM==="time",dflt:d=>{const si=staffInfo((d.w.staff||[])[0],d.date,bizOf(d));return si.a?hm2(si.a[0]):""}}),
    wt("中抜けは何時までですか？","ato",{when:d=>has("away")(d)&&d.w.awM==="time",dflt:d=>{const si=staffInfo((d.w.staff||[])[0],d.date,bizOf(d));return si.a?hm2(si.a[1]):""}})];
  const deptQ=pick("その日の部署はどこですか？",d=>{const u=usualDept((d.w.staff||[])[0],d.date,bizOf(d));return[["",u?`${u}（いつも）`:"いつもどおり"],...SGN.depts.filter(x=>x!==u).map(x=>[x,x])]},(d,v)=>{d.w.dept=v},{when:has("dept")});
  const libQ=pick("この日は ﾘﾍﾞﾙﾀ（ﾏﾝｼｮﾝ）のみですか？",()=>[["y","はい（送迎には入らない）"],["n","いいえ"]],(d,v)=>{d.w.libOnly=v==="y"},{when:d=>has("lib")(d)&&!KINMU_NORIDE.has(d.w.kinmu)});
  const exQ=(hw)=>multi("ほかに入れることはありますか？（あれば押してから「次へ」）",d=>[...(hw&&d.w.shuku||d.w.kinmu==="中抜け"?[]:[["away",KINMU_AWAY[d.w.kinmu]?"中抜けの時間を直す":"中抜け（いない時間）"]]),["dept","部署がいつもと違う"],...(KINMU_NORIDE.has(d.w.kinmu)?[]:[["lib","ﾘﾍﾞﾙﾀ（ﾏﾝｼｮﾝ）のみ"]]),...(hw?[]:[["reason","理由を書く"]])],(d,v)=>{d.w._ex=v},{none:"ない（次へ）"});
  return{
    leave:[who("staff","休むのはだれですか？"),date,pick("休みの形は？",()=>[["day","1日"],["am","AM休み"],["pm","PM休み"],["naka","中抜け"],["hours","時間休み"]],(d,v)=>{d.w.leave=v}),
      tm("何時からですか？","start",{when:d=>!!LEAVE_T[d.w.leave]}),tm("何時までですか？","end",{when:d=>!!LEAVE_T[d.w.leave],after:"start"}),until("何日まで休みますか？"),
      pick("特別休暇（忌引・育休など）ですか？",()=>[["n","いいえ"],["忌引","忌引"],["育休","育休"],["産休","産休"],["y","ほかの特別休暇"]],(d,v)=>{d.w.toku=v!=="n";d.w.tokuK=v==="n"||v==="y"?"":v;d.w._tokuY=v==="y"}),
      text("特別休暇の種類は？",d=>d.w.tokuK,(d,v)=>{d.w.tokuK=v},{when:d=>!!d.w._tokuY,skip:"書かない",ph:"例：介護休暇・慶事"})].map(q=>q.until?Object.assign({},q,{when:d=>d.w.leave==="day"}):q),
    early:[who("staff","早退するのはだれですか？"),date,wt("何時に早退しますか？","et",{info:d=>{const si=staffInfo((d.w.staff||[])[0],d.date,bizOf(d));return si.t?`いつもは${hm1(si.t[1])}退勤です。`:""}})],
    late:[who("staff","遅刻するのはだれですか？"),date,
      pick("出勤の時刻は決まっていますか？",()=>[["time","決まっている"],["tbd","時刻未定（用事が済み次第）"]],(d,v)=>{d.w.ltm=v}),
      wt("何時に出勤しますか？","lt",{when:d=>d.w.ltm!=="tbd",info:d=>{const si=staffInfo((d.w.staff||[])[0],d.date,bizOf(d));return si.t?`いつもは${hm1(si.t[0])}出勤です。`:""}}),
      text("何のあとに出勤しますか？",d=>d.w.ltr,(d,v)=>{d.w.ltr=v},{when:d=>d.w.ltm==="tbd",ph:"例：病院受診"}),
      wt("出勤の見込みの時刻は？",  "lt",{when:d=>d.w.ltm==="tbd",skip:"わからない"})],
    shift:[who("staff","だれの勤務ですか？"),date,
      pick("どの勤務にしますか？",()=>[...KINMU.map(k=>[k,k]),["","時刻で変える"]],(d,v)=>{d.w.kinmu=v;if(v)applyKinmu(d.w,d);else{d.w.wsM="same";d.w.weM="same"}}),
      pick("出勤の時刻は？",()=>[["same","いつもどおり"],["time","変える"]],(d,v)=>{d.w.wsM=v},{when:d=>!d.w.kinmu}),
      wt("何時に出勤しますか？","wstart",{when:d=>!d.w.kinmu&&d.w.wsM==="time"}),
      pick("退勤の時刻は？",()=>[["same","いつもどおり"],["time","変える"]],(d,v)=>{d.w.weM=v},{when:d=>!d.w.kinmu}),
      wt("何時に退勤しますか？","wend",{when:d=>!d.w.kinmu&&d.w.weM==="time"}),
      wt("何時に出勤しますか？","wstart",{when:d=>d.w.kinmu==="中抜け"}),wt("何時に退勤しますか？","wend",{when:d=>d.w.kinmu==="中抜け"}),
      until("何日までですか？"),exQ(false),...awayQ,deptQ,libQ,
      text("理由は？",d=>d.w.reason,(d,v)=>{d.w.reason=v},{when:has("reason"),skip:"書かない",fills:PICK.shift})],
    hwork:[who("staff","休日出勤するのはだれですか？"),date,
      pick("宿直（泊まり）ですか？",()=>[["n","いいえ"],["y","宿直（泊まり）"]],(d,v)=>{d.w.shuku=v==="y";if(d.w.shuku){d.endDate=cpShift(d.date,1);d.start="17:00";d.end="09:00"}else d.endDate=d.date}),
      tm("出勤の時刻は？","start"),tm("退勤の時刻は？","end",{after:"start",info:d=>d.w.shuku?`退勤は次の日（${cMd(d.endDate)}）の朝の時刻です。`:""}),
      exQ(true),...awayQ,deptQ,libQ],
    sother:[who("staff","だれの予定ですか？"),text("何の予定ですか？",d=>d.title,(d,v)=>{d.title=v},{ph:"例：研修（名前は前に付きます）"}),date,allDay,...tt,place,
      pick("送迎表のその職員の欄にも載せますか？",()=>[["y","載せる"],["n","載せない"]],(d,v)=>{d.w.plan=v==="y"})],
    help:[who("users","利用者はだれですか？"),date,tmTbd("何時からですか？"),
      pick("ヘルプの時間は？",()=>[["30","30分"],["60","1時間"],["90","1時間半"],["120","2時間"],["180","3時間"],["240","4時間"],["end","終わりの時刻で"]],(d,v)=>{d.w.hdur=v},{when:d=>!d.tbd}),
      wt("何時までですか？","hend",{when:d=>!d.tbd&&d.w.hdur==="end",after:"start"}),
      text("行き先はどこですか？",d=>d.w.dest,(d,v)=>{d.w.dest=v},{skip:"家（行き先なし）",ph:"例：○○病院"}),tanto()],
    idou:plan,monitor:plan,shien:plan,nintei:plan,mendan:plan,
    hcancel:[who("users","利用者はだれですか？"),date,
      pick("どのヘルプをなしにしますか？",d=>{const dh=defHelps(d.w,d);return[["all","この日のヘルプ全部"],...dh.map(h=>["t:"+hm2(h.t),`${hm1(h.t)}　${h.l||"ヘルプ"}`]),...(dh.length>1?[["m","いくつか選ぶ"]]:[]),["x","時刻を入れる"]]},
        (d,v)=>{d.w._hcm=v==="m";if(v==="all"){d.w.hcM="all";d.w.hcSel=[];d.w.hct=""}else if(v==="x"||v==="m"){d.w.hcM="pick";d.w.hcSel=[];d.w.hct="";d.w._hcx=v==="x"}else{d.w.hcM="pick";d.w.hcSel=[v.slice(2)];d.w.hct="";d.w._hcx=false}},
        {info:d=>{const h=defHelps(d.w,d);return h.length?`いつものヘルプ：${h.map(x=>hm1(x.t)).join("・")}`:"いつものヘルプは見つかりませんでした。"}}),
      multi("なしにするヘルプを押してください（いくつでも）",d=>defHelps(d.w,d).map(h=>[hm2(h.t),`${hm1(h.t)}　${h.l||"ヘルプ"}`]),(d,v)=>{d.w.hcSel=v},{when:d=>!!d.w._hcm,need:1}),
      wt("何時のヘルプですか？","hct",{when:d=>!!d.w._hcx})],
    ikiiki:[who("users","利用者はだれですか？"),Object.assign({},date,{ask:"入る日は何日ですか？"}),tm("何時からですか？","start",{dflt:()=>"17:00"}),
      {t:"date",ask:"帰る日は何日ですか？",set:(d,v)=>{d.endDate=v<d.date?d.date:v},nextDay:true},tm("何時までですか？","end",{dflt:()=>"09:00"})],
    user:[who("users","休むのはだれですか？"),date,until("何日まで休みますか？"),text("理由は？",d=>d.w.reason,(d,v)=>{d.w.reason=v},{skip:"書かない",fills:PICK.user})],
    ride:ride("meet"),rsend:ride("send"),
    extra:[who("users","来るのはだれですか？"),date,until("何日までですか？"),...rideQ("meet",true),...rideQ("send",true)],
    uother:[who("users","だれの予定ですか？"),text("何の予定ですか？",d=>d.title,(d,v)=>{d.title=v},{ph:"例：入浴（名前は前に付きます）"}),date,allDay,...tt,place,
      pick("送迎表にも載せますか？（保留の欄にコマ）",()=>[["y","載せる"],["n","載せない"]],(d,v)=>{d.w.koma=v==="y"})],
    liberta:[who("users","リベルタの利用者はだれですか？"),pick("リベルタに泊まりますか？",()=>[["off","泊まらない（なし）"],["on","泊まる（あり）"]],(d,v)=>{d.w.lib=v}),
      Object.assign({},date,{ask:"はじめの日は何日ですか？"}),pick("はじめの日は？",()=>[["am","朝から"],["pm","夜から"]],(d,v)=>{d.w.lf=v}),
      until("おわりの日は何日ですか？"),pick("おわりの日は？",()=>[["am","朝まで"],["pm","夜まで"]],(d,v)=>{d.w.lto=v})],
    other:[text("何の予定ですか？",d=>d.title,(d,v)=>{d.title=v},{ph:"例：週次定例"}),date,allDay,...tt,place,tanto("担当の職員はいますか？"),
      pick("送迎表のその職員の欄にも載せますか？（会議・研修・外出など）",()=>[["n","載せない"],["y","載せる"]],(d,v)=>{d.w.plan=v==="y"},{when:d=>(d.w.staff||[]).length>0})]};
})();
let CH=null;
function chatNewD(day){const d={title:"",date:day||S.sel,endDate:day||S.sel,allDay:false,start:"10:00",end:"11:00",label:"other",place:"",memo:"",members:S.me?[S.me]:[],sg:null,biz:newBiz()};d.w=workOf(d);return d}
function chatOpen(day,pre){
  CH={node:CTREE,qi:-1,d:chatNewD(day),hist:[],warn:"",done:null};
  if(pre){Object.assign(CH.d,pre.d);CH.d.w=Object.assign(CH.d.w,pre.w);CH.pre=pre.skip||{};chatLeaf(pre.L)}
  if(!SGN.loaded)loadNames().then(()=>{if(CH)chatDraw()});
  chatDraw();
}
function chatLeaf(L){const d=CH.d;d.label=L;d.allDay=false;d.tbd=false;d.start="10:00";d.end="11:00";if(L==="ikiiki"){d.start="17:00";d.end="09:00"}fixTimes(d);CH.node=null;CH.qi=-1;chatNext()}
const chatQs=()=>CQ[CH.d.label]||[];
function chatNext(){const qs=chatQs();let i=CH.qi+1;
  for(;i<qs.length;i++){const q=qs[i];if(q.when&&!q.when(CH.d))continue;if(CH.pre&&((q.t==="name"&&CH.pre[q.k])||(q.t==="date"&&!q.until&&!q.nextDay&&CH.pre.date)))continue;break}
  CH.qi=i;CH.warn="";
}
const chatQ=()=>CH.node?null:chatQs()[CH.qi]||null;
/* 答えを入れる（me＝会話に出す答えの文） */
function chatAnswer(me,fn){
  CH.hist.push({node:CH.node,qi:CH.qi,d:JSON.parse(JSON.stringify(CH.d)),bot:chatAsk(),me});
  fn();chatDraw(true);
}
function chatAsk(){if(CH.node)return CH.node.q;const q=chatQ();return q?q.ask:"これで入れますか？"}
function chatBack(){const h=CH.hist.pop();if(!h)return;CH.node=h.node;CH.qi=h.qi;CH.d=h.d;CH.warn="";CH.done=null;CH.dupOk=null;chatDraw(true)}
function chatClose(){
  // 途中まで入れた内容は書きかけとして残す（いつもの入力画面の「続きを書く」から開ける）
  if(CH&&!CH.done&&!CH.node&&CH.hist.length>1){try{const v={id:null,base:null,form:CH.d,savedAt:new Date().toISOString()};store.set(DKEY,JSON.stringify(v));draftMirror(v);toast("書きかけを残しました（上の「続きを書く」から戻せます）")}catch{}}
  CH=null;$("chatRoot").innerHTML="";render();
}
function chatPreview(){const d=JSON.parse(JSON.stringify(CH.d));fixTimes(d);return{d,r:evFromForm(d,true)}}
function chatTimeText(ev){if(!ev)return"";const dd=ev.endDate&&ev.endDate!==ev.date?`${cMd(ev.date)}〜${cMd(ev.endDate)}`:cMd(ev.date);
  if(ev.stay)return`${cMd(ev.stay.from)} ${hm1(ev.stay.fromT)}〜${cMd(ev.stay.to)} ${hm1(ev.stay.toT)}`;return ev.allDay?`${dd}（${ev.tbd?"時間未定":"終日"}）`:`${dd} ${hm1(ev.start)}〜${hm1(ev.end)}`}
function chatSave(){
  const{d,r}=chatPreview();if(r.err){CH.warn=r.err;chatDraw();return}const ev=r.ev;
  {const mm=bizMismatch(ev);if(mm.length&&CH.bizOk!==mm.join()){CH.bizOk=mm.join();CH.warn=`この予定は「${BIZN[bizOf(ev)]}」の予定ですが、${mm.join("・")}さんは${BIZN[otherBiz(bizOf(ev))]}の人です。このまま入れるときは、もう一度「保存する」を押してください。`;chatDraw();return}}
  {const dup=dupOf(ev);if(dup&&CH.dupOk!==dup.id){CH.dupOk=dup.id;CH.warn=`同じ予定がもう入っています（${cMd(dup.date)}「${dup.title}」）。それでも入れるときは、もう一度「保存する」を押してください。`;chatDraw();return}}
  const res=core.save(ev,null);
  CH.done={ev,ride:d.label==="ride"&&(d.w.users||[]).length?{users:[...d.w.users],date:ev.date,endDate:ev.endDate,biz:ev.biz}:null};CH.warn="";
  S.sel=ev.date;const dd=parse(ev.date);if(dd.getMonth()!==S.cursor.getMonth()||dd.getFullYear()!==S.cursor.getFullYear()){S.cursor=new Date(dd.getFullYear(),dd.getMonth(),1);subscribe()}
  render();toast(res.persisted?"保存しました（送信が終わるまで右上に件数が出ます）":"保存しました。送信が終わるまでこの画面を閉じないでください");chatDraw(true);
}
function chatToForm(){const d=JSON.parse(JSON.stringify(CH.d));fixTimes(d);CH=null;$("chatRoot").innerHTML="";openEditor(null,null,{id:null,base:null,form:d})}
function chatNames(k,q){const d=CH.d,L=d.label;let src=k==="staff"?SGN.staff:bizOf(d)==="houkago"?(SGN.kids||[]):SGN.users;if(k==="users"&&L==="liberta"&&libUsers().length)src=libUsers();
  const Y=SGN.yomi||{},qn=kanaNorm(q);const sc=src.map(x=>{const n=kanaNorm(x.name),y=kanaNorm(Y[x.name]||"");return{x,s:!qn?1:(n.startsWith(qn)||(y&&y.startsWith(qn)))?0:(n.includes(qn)||(y&&y.includes(qn)))?1:9,k:y||n}}).filter(o=>o.s<9);
  sc.sort((a,b)=>a.s-b.s||a.k.localeCompare(b.k,"ja"));return[...new Set(sc.map(o=>o.x.name))]}
/* 名前の一覧は部署ごとに分ける（2026-12-25 依頼者「まとまりすぎてて選びにくい。部署ごとにわかりやすく分けて」）。上の部署のボタンを押すとその部署だけ。文字を打ったら全部の部署から探す */
const DEPT_CLS={"嫁島":"d0","津田":"d1","川津":"d2","あいのて":"d3","リベ":"d4","ぷれいす":"d5"};
const deptRank=x=>{const i=DEPT_ORDER.findIndex(n=>String(x).includes(n));return i<0?(x==="そのほか"?99:50):i};
const deptCls=x=>DEPT_CLS[DEPT_ORDER.find(n=>String(x).includes(n))]||"d9";
function chatNamesHtml(k,qq){
  const d=CH.d,src=[...SGN.users,...(SGN.kids||[])],pool=bizOf(d)==="houkago"?(SGN.kids||[]):SGN.users;
  const dOf=n=>(k==="staff"?usualDept(n,d.date,bizOf(d)):((pool.find(x=>x.name===n)||src.find(x=>x.name===n)||{}).dept))||"そのほか";
  const names=chatNames(k,qq).slice(0,qq?30:400);if(!names.length)return `<span class="by">${qq?`「${esc(qq)}」に合う名前がありません。`:SGN.loaded?"名前がありません。":"読み込み中…"}</span>`;
  const gs=[];for(const n of names){const x=dOf(n);let g=gs.find(g=>g.x===x);if(!g)gs.push(g={x,l:[]});g.l.push(n)}
  gs.sort((a,b)=>deptRank(a.x)-deptRank(b.x)||String(a.x).localeCompare(String(b.x),"ja"));
  const cur=!qq&&gs.some(g=>g.x===CH.dept)?CH.dept:"",tabs=!qq&&gs.length>1?`<div class="chat-depts" role="group" aria-label="部署">${["",...gs.map(g=>g.x)].map(x=>`<button type="button" class="chat-dept ${x?deptCls(x):""}" data-chat-dept="${esc(x)}" aria-pressed="${x===cur}">${esc(x||"すべて")}</button>`).join("")}</div>`:"";
  return tabs+gs.filter(g=>!cur||g.x===cur).map(g=>`<section class="chat-grp ${deptCls(g.x)}" data-chat-grp="${esc(g.x)}"><h3>${esc(g.x)} <small>${g.l.length}人</small></h3><div>${g.l.map(n=>`<button type="button" class="chat-opt" data-chat-nm="${esc(n)}">${esc(n)}</button>`).join("")}</div></section>`).join("")}
function chatDraw(toEnd){
  const root=$("chatRoot");if(!root)return;if(!CH){root.innerHTML="";return}
  const d=CH.d,q=chatQ(),L=d.label;
  const bot=t=>`<div class="faq-msg bot" data-chat-bot>${t}</div>`,me=t=>`<div class="faq-msg me" data-chat-me>${esc(t)}</div>`;
  let log=CH.hist.map(h=>bot(esc(h.bot))+me(h.me)).join("");
  let ctl="";
  if(CH.done){const ev=CH.done.ev;
    log+=bot(`✅ 保存しました：<b>${esc(ev.title)}</b><br><span class="by">${esc(chatTimeText(ev))}</span>`+(CH.done.ride?"<br>送りも変更しますか？":""));
    ctl=`<div class="chat-opts">${CH.done.ride?`<button type="button" class="primary" data-chat-send="yes">送りも変更する</button>`:""}<button type="button" class="${CH.done.ride?"ghost":"primary"}" data-chat-again>続けてほかの予定を入れる</button><button type="button" class="ghost" data-chat-close>閉じる</button></div>`}
  else if(CH.node){log+=bot(esc(CH.node.q));ctl=`<div class="chat-opts" data-chat-tree>${CH.node.ch.map((c,i)=>`<button type="button" class="chat-opt" data-chat-node="${i}">${esc(c.n)}</button>`).join("")}</div>`}
  else if(!q){const{r}=chatPreview();
    log+=bot(r.err?`入れる前に直すところがあります：<br><b>${esc(r.err)}</b>`:`これで入れますか？<br><b data-chat-title>${esc(r.ev.title)}</b><br><span class="by">${esc(chatTimeText(r.ev))}${r.ev.place?"・"+esc(r.ev.place):""}</span>`);
    ctl=`<div class="chat-opts" data-chat-confirm>${r.err?"":`<button type="button" class="primary" data-chat-save>保存する</button>`}<button type="button" class="ghost" data-chat-toform>入力画面で直す</button></div>`
      +(r.err?"":`<div class="chat-memo"><label class="by" for="chat-memo">メモ（あれば。送迎表のコマ・特記事項にも出ます）</label><textarea class="input" id="chat-memo" maxlength="2000" rows="2">${esc(d.memo||"")}</textarea></div>`)}
  else{const info=q.info?q.info(d):"";log+=bot(esc(q.ask)+(info?`<br><span class="by">${esc(info)}</span>`:""));
    const skip=q.skip||q.opt?`<button type="button" class="ghost" data-chat-skip>${esc(q.skip||q.opt)}</button>`:"";
    if(q.t==="multi"){if(CH.mq!==CH.qi){CH.mq=CH.qi;CH.msel=[]}const sel=new Set(CH.msel);
      ctl=`<div class="chat-opts" data-chat-multi>${q.opts(d).map(([v,l])=>`<button type="button" class="chat-opt${sel.has(v)?" on":""}" data-chat-mt="${esc(v)}" aria-pressed="${sel.has(v)}">${sel.has(v)?"✓ ":""}${esc(l)}</button>`).join("")}</div>`
        +`<div class="chat-opts"><button type="button" class="primary" data-chat-mdone>${esc(sel.size||!q.none?"次へ":q.none)}</button></div>`}
    else if(q.t==="pick")ctl=`<div class="chat-opts">${q.opts(d).map(([v,l])=>`<button type="button" class="chat-opt" data-chat-pick="${esc(v)}">${esc(l)}</button>`).join("")}</div>`;
    else if(q.t==="name"){const qq=CH.nq||"";
      ctl=`<form class="faq-form" data-chat-form><input class="input" id="chat-in" data-chat-name="${q.k}" placeholder="名前で探す（ひらがなでも）" autocomplete="off" value="${esc(qq)}"></form>`
        +`<div class="chat-names" data-chat-names>${chatNamesHtml(q.k,qq)}</div>`
        +(skip?`<div class="chat-opts">${skip}</div>`:"")}
    else if(q.t==="date"){const t0=ymd(new Date()),t1=(()=>{const x=new Date();x.setDate(x.getDate()+1);return ymd(x)})(),base=q.until||q.nextDay?d.date:"";
      const btns=q.until?[[d.date,"この日だけ"]]:q.nextDay?[[cpShift(d.date,1),`次の日 ${cMd(cpShift(d.date,1))}`],[cpShift(d.date,2),cMd(cpShift(d.date,2))],[cpShift(d.date,3),cMd(cpShift(d.date,3))]]:[[t0,`今日 ${cMd(t0)}`],[t1,`明日 ${cMd(t1)}`],...(S.sel&&S.sel!==t0&&S.sel!==t1?[[S.sel,cMd(S.sel)]]:[])];
      ctl=`<div class="chat-opts">${btns.map(([v,l])=>`<button type="button" class="chat-opt" data-chat-date="${v}">${esc(l)}</button>`).join("")}</div>`
        +`<form class="faq-form" data-chat-form><input class="input" type="date" id="chat-in" data-chat-din value="${esc(q.until?d.endDate:q.nextDay?d.endDate:d.date)}" ${base?`min="${base}"`:""}><button class="primary" type="submit" data-chat-next>この日</button></form>`}
    else if(q.t==="time"){const v=q.v(d)||(q.dflt?q.dflt(d):"");
      ctl=`<form class="faq-form" data-chat-form><input class="input" type="time" id="chat-in" data-chat-tin value="${esc(v)}" step="300"><button class="primary" type="submit" data-chat-next>次へ</button></form>`+(skip?`<div class="chat-opts">${skip}</div>`:"")}
    else if(q.t==="text"){ctl=(q.fills?`<div class="chat-opts">${q.fills.map(x=>`<button type="button" class="chat-opt" data-chat-fill="${esc(x)}">${esc(x)}</button>`).join("")}</div>`:"")
      +`<form class="faq-form" data-chat-form><input class="input" id="chat-in" data-chat-txt maxlength="80" placeholder="${esc(q.ph||"")}" value="${esc(q.v(d)||"")}" autocomplete="off" enterkeyhint="done"><button class="primary" type="submit" data-chat-next>次へ</button></form>`+(skip?`<div class="chat-opts">${skip}</div>`:"")}}
  if(CH.warn)ctl=`<p class="err" data-chat-warn>${esc(CH.warn)}</p>`+ctl;
  const back=CH.hist.length&&!CH.done?`<button type="button" class="ghost sm" data-chat-back>← 1つ戻る</button>`:"";
  root.innerHTML=`<div class="overlay" id="chatOv"><div class="sheet faq-box chat-box" role="dialog" aria-modal="true" aria-labelledby="chat-t" data-chat-box>
    <div class="sheet-head"><h2 id="chat-t">💬 会話で予定を入れる <small class="by">（お試し）</small></h2><button class="icon-btn" data-chat-close aria-label="閉じる">×</button></div>
    <div class="faq-log" id="chat-log">${bot(`${esc(cMd(d.date))}${bizOf(d)==="houkago"?"（放課後デイ）":""}の予定を入れます。質問に答えてください。`)}${log}</div>
    <div class="chat-ctl" data-chat-ctl>${ctl}</div>
    <div class="chat-foot">${back}<span class="spacer"></span><button type="button" class="ghost sm" data-chat-classic>📝 いつもの入力画面にする</button></div>
  </div></div>`;
  const lg=$("chat-log");if(lg)lg.scrollTop=lg.scrollHeight;
  const inp=$("chat-in");if(inp&&!isMob()&&inp.type!=="date")setTimeout(()=>{try{inp.focus();if(inp.dataset.chatName!=null){const n=inp.value.length;inp.setSelectionRange(n,n)}}catch{}},20);
}
function chatSubmit(){const q=chatQ(),i=$("chat-in");if(!q||!i)return;const v=i.value.trim();CH.warn="";
  if(q.t==="name"){const names=chatNames(q.k,v);if(v&&names.length===1)return chatPickName(names[0]);CH.nq=v;CH.warn=v?(names.length?"下の一覧から名前を押してください。":`「${v}」に合う名前がありません。`):"名前を押してください。";return chatDraw()}
  if(q.t==="date"){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)){CH.warn="日付を選んでください。";return chatDraw()}return chatAnswer(cMd(v),()=>{q.set(CH.d,v);chatNext()})}
  if(q.t==="time"){const t=hm2(v);if(!t){CH.warn="時刻を入れてください。";return chatDraw()}if(q.after&&CH.d.endDate===CH.d.date&&minOf(t)<=minOf(CH.d[q.after]||"")){CH.warn=`${hm1(CH.d[q.after])}より後の時刻にしてください。`;return chatDraw()}return chatAnswer(hm1(t),()=>{q.set(CH.d,t);chatNext()})}
  if(q.t==="text"){if(!v&&!q.skip){CH.warn="入れてください。";return chatDraw()}return chatAnswer(v||q.skip,()=>{q.set(CH.d,v);chatNext()})}
}
function chatPickName(n){const q=chatQ();CH.nq="";CH.dept="";chatAnswer(n,()=>{CH.d.w[q.k]=[n];if(q.k==="staff"&&["leave","late","early","shift","hwork"].includes(CH.d.label))CH.d.w.selfDone=true;chatNext()})}
$("chatRoot").addEventListener("submit",e=>{if(e.target.closest("[data-chat-form]")){e.preventDefault();chatSubmit()}});
$("chatRoot").addEventListener("input",e=>{const t=e.target;if(t.dataset&&t.dataset.chatName!=null){CH.nq=t.value;const q=chatQ();const box=document.querySelector("[data-chat-names]");if(!box||!q)return;
  box.innerHTML=chatNamesHtml(q.k,t.value.trim())}});
$("chatRoot").addEventListener("click",e=>{const t=e.target;if(!CH)return;
  if(t.closest("[data-chat-close]")){chatClose();return}
  if(t.closest("[data-chat-classic]")){const day=CH.d.date,keep=!CH.done&&!CH.node&&CH.hist.length>1;chatSet(false);if(keep)return chatToForm();CH=null;$("chatRoot").innerHTML="";openEditor(null,day,null,true);return}
  if(t.closest("[data-chat-back]")){chatBack();return}
  const nd=t.closest("[data-chat-node]");if(nd){const c=CH.node.ch[Number(nd.dataset.chatNode)];if(!c)return;chatAnswer(c.n,()=>{if(c.L)chatLeaf(c.L);else CH.node=c});return}
  const mt=t.closest("[data-chat-mt]");if(mt){const v=mt.dataset.chatMt,s0=new Set(CH.msel||[]);s0.has(v)?s0.delete(v):s0.add(v);CH.msel=[...s0];CH.warn="";chatDraw();return}
  if(t.closest("[data-chat-mdone]")){const q=chatQ();if(!q)return;const o=q.opts(CH.d),v=o.map(x=>x[0]).filter(x=>(CH.msel||[]).includes(x));
    if(q.need&&v.length<q.need){CH.warn="押して選んでください。";chatDraw();return}
    chatAnswer(v.length?o.filter(x=>v.includes(x[0])).map(x=>x[1]).join("・"):q.none||"なし",()=>{q.set(CH.d,v);CH.mq=null;chatNext()});return}
  const pk=t.closest("[data-chat-pick]");if(pk){const q=chatQ();if(!q)return;chatAnswer(pk.textContent,()=>{q.set(CH.d,pk.dataset.chatPick);chatNext()});return}
  const dep=t.closest("[data-chat-dept]");if(dep){const q=chatQ(),box=document.querySelector("[data-chat-names]");if(!q||!box)return;CH.dept=dep.dataset.chatDept;box.innerHTML=chatNamesHtml(q.k,"");box.scrollTop=0;return}
  const nm=t.closest("[data-chat-nm]");if(nm){chatPickName(nm.dataset.chatNm);return}
  const dt=t.closest("[data-chat-date]");if(dt){const q=chatQ();if(!q)return;const v=dt.dataset.chatDate;chatAnswer(dt.textContent,()=>{q.set(CH.d,v);chatNext()});return}
  const fl=t.closest("[data-chat-fill]");if(fl){const i=$("chat-in");if(i)i.value=fl.dataset.chatFill;chatSubmit();return}
  if(t.closest("[data-chat-skip]")){const q=chatQ();if(!q)return;chatAnswer(q.skip||q.opt,()=>{if(q.t==="name")CH.d.w[q.k]=[];else q.set(CH.d,"");chatNext()});return}
  if(t.closest("[data-chat-save]")){const m=$("chat-memo");if(m)CH.d.memo=m.value;chatSave();return}
  if(t.closest("[data-chat-toform]")){const m=$("chat-memo");if(m)CH.d.memo=m.value;chatToForm();return}
  if(t.closest("[data-chat-send]")){const a=CH.done.ride;chatOpen(a.date,{L:"rsend",d:{date:a.date,endDate:a.endDate||a.date,biz:a.biz},w:{users:[...a.users]},skip:{users:1,date:1}});return}
  if(t.closest("[data-chat-again]")){chatOpen(S.sel);return}
});

/* ---------- 操作 ---------- */
$("prev").onclick=()=>go(-1);$("next").onclick=()=>go(1);
$("searchBtn").onclick=openSearch;
$("importBtn").onclick=openImport;
document.addEventListener("change",e=>{if(e.target&&e.target.id==="imp-file"){const f=e.target.files&&e.target.files[0];if(f)impOcr(f)}});
/* シフト表へ（使える人＝「職員ID」G列の人・管理者・シフト表に名前がある職員だけに出す。me.shiftOk） */
$("shiftBtn").onclick=()=>{const u=window.SGHost&&window.SGHost.url("?page=shift");if(!u){toast("シフト表を開くには、スプレッドシートの「設定」シートのB2に公開URL（最後が /exec）を貼ってください");return}const a=document.createElement("a");a.href=u;a.target="_top";document.body.appendChild(a);a.click();a.remove()};
function showShiftBtn(){const b=$("shiftBtn");if(b)b.hidden=!(meInfo().shiftOk&&window.SGHost&&window.SGHost.url(""))}
$("todayBtn").onclick=()=>{TODAY=ymd(new Date());S.sel=TODAY;const c=new Date(new Date().getFullYear(),new Date().getMonth(),1);if(+c!==+S.cursor){S.cursor=c;subscribe()}render()};
$("vMonth").onclick=()=>{S.view="month";render()};$("vList").onclick=()=>{S.view="list";render()};$("vTrash").onclick=()=>{S.view="trash";render()};
$("addBtn").onclick=()=>openEditor(null,S.sel);
$("syncBtn").onclick=openSync;
$("bizTabs").addEventListener("click",e=>{const b=e.target.closest("[data-biz]");if(!b)return;S.biz=b.dataset.biz;S.bizTouched=true;try{ls&&ls.setItem("sg:biz",S.biz)}catch{}render()});
$("filters").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-mine"))S.mine=!S.mine;else S.label=b.dataset.label;render()});
$("restoreFile").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];e.target.value="";if(f)planRestore(f)});
document.addEventListener("click",async e=>{
  const t=e.target;
  // 押せないラベル（灰色）を押したら、なぜ押せないかを出す（何も起きないと「反応しない」に見える）
  {const lp=t.closest(".lblpick label"),inp=lp&&lp.querySelector("input");
    if(inp&&inp.disabled&&ed){const n=LMAP[inp.value]?.n||"";
      toast(ed.ro?(ed.roWhy==="loading"?"まだ読み込み中です。少し待つと入力できるようになります":ed.roWhy==="label"?`この予定（${LMAP[ed.d.label]?.n||""}）は送迎表の担当者・管理者だけが変更できます。見るだけです`:"いまは見るだけです（変更できません）")
        :`「${n}」は送迎表の担当者・管理者だけが入れられます。必要なときは担当者に頼んでください`);return}}
  if(t.closest("[data-reload]")){location.reload();return}
  if(t.closest("[data-draft-open]")){const d=draftGet();if(d){const cur=d.id?allEvents().find(x=>x.id===d.id):null;openEditor(cur||d.base||null,null,d)}return}
  if(t.closest("[data-draft-drop]")){draftDrop();render();return}
  // マンションの活動計画書（見る・保存・消す・閉じる）
  {const v=t.closest("[data-mf-view]"),sv=t.closest("[data-mf-save]"),dl=t.closest("[data-mf-del]");
    if(v){mfView(v.dataset.mfView);return}if(sv){mfSave(sv.dataset.mfSave);return}if(dl){mfDel(dl.dataset.mfDel);return}
    if((t.id==="mfOv"&&PDOWN===t)||t.closest("[data-mf-close]")){$("mfRoot").innerHTML="";return}
    if(t.closest("#mfOv"))return}
  // 文字・画像から予定を入れる
  {if(t.closest("[data-imp-close]")||(t.id==="impOv"&&PDOWN===t)){closeImport();return}
    if(t.closest("[data-imp-parse]")){impRead();return}
    if(t.closest("[data-imp-img]")){const f=$("imp-file");if(f){f.value="";f.click()}return}
    if(t.closest("[data-imp-save]")){impSave();return}
    const ie=t.closest("[data-imp-edit]");if(ie){impEdit(Number(ie.dataset.impEdit));return}
    const ic=t.closest("[data-imp-chk]");if(ic&&IMP&&IMP.rows){const x=IMP.rows[Number(ic.dataset.impChk)];if(x){x.chk=ic.checked;const a=$("imp-text");if(a)IMP.text=a.value;drawImport()}return}
    if(t.closest("#impOv"))return}
  {const as=t.closest("[data-ask-send]");if(as){answerAskSend(as.dataset.askSend==="yes");return}
    if(t.id==="askOv"&&PDOWN===t){answerAskSend(false);return}if(t.closest("#askOv"))return}
  if((t.id==="dayOv"&&PDOWN===t)||t.closest("[data-day-close]")){S.dayOpen=false;render();return}
  /* 日の一覧の前の日・次の日（2026-11-17 依頼者「日付を開いたところに前の日、次の日のボタン」）。月をまたいだらその月を読む */
  {const st=t.closest("[data-day-step]");if(st){stepDay(Number(st.dataset.dayStep)||0);return}}
  const ac=t.closest("[data-add-cell]");   // パソコン：日付の右を押すとその日の予定を追加
  if(ac&&!isMob()){if(db&&S.canWrite&&core&&canAddHere()){S.sel=ac.dataset.addCell;openEditor(null,ac.dataset.addCell)}return}
  if(t.closest("[data-sr-close]")){closeSearch();return}
  if(t.closest("[data-sr-clear]")){SR.q="";const i=$("sq");if(i){i.value="";i.focus()}doSearch();return}
  const srEl=t.closest("[data-srev]");
  if(srEl){const e=srList().find(x=>x.id===srEl.dataset.srev);if(e){   // 検索した予定を開く。その月のカレンダーへ移ってから開く（閉じると検索に戻る）
    const d=parse(e.date);S.sel=e.date;if(d.getMonth()!==S.cursor.getMonth()||d.getFullYear()!==S.cursor.getFullYear()){S.cursor=new Date(d.getFullYear(),d.getMonth(),1);subscribe()}
    openEditor((allEvents().find(x=>x.id===e.id))||e)}return}
  const cellEl=t.closest(".cell[data-day]");
  if(cellEl&&matchMedia("(max-width:560px)").matches){S.sel=cellEl.dataset.day;S.dayOpen=true;render();return}   // スマホは日を押すとその日の一覧
  const evEl=t.closest("[data-ev]");
  if(evEl&&!t.closest("#sheetRoot")){const x=allEvents().find(z=>z.id===evEl.dataset.ev);if(x)openEditor(x);return}
  const day=t.closest("[data-day]");if(day){S.sel=day.dataset.day;render();return}
  if(t.closest("[data-add-day]")){if(canAddHere())openEditor(null,S.sel);return}
  const rs=t.closest("[data-restore]");if(rs){const x=allEvents().find(z=>z.id===rs.dataset.restore);if(x&&core){core.restore(x);toast("元に戻しました")}return}
  if(!$("ov"))return;
  // 保存せずに閉じたとき（外を押した・×）：何か入力していたら書きかけとして残す（2026-11-24 依頼者「絶対消えないように」。以前は入力した内容がそのまま消えた）。
  // 上の「書きかけの予定が残っています［続きを書く］［破棄］」から戻せる
  if(t.closest("[data-chat-try]")&&ed){const day=ed.d.date;chatSet(true);closeEditor();chatOpen(day);return}   // 会話で入れる（お試し。2026-12-11）
  if((t.id==="ov"&&PDOWN===t)||t.closest("[data-close]")){if(ed){const keep=!ed.ro&&(ed.dirty||!!dT);if(keep)draftFlush();closeEditor(keep);if(keep)toast("書きかけを残しました（上の「続きを書く」から戻せます）")}else{$("sheetRoot").innerHTML=""}return}
  /* 同期画面 */
  const f=t.closest("[data-force]");if(f){if(!confirm("ほかの人が直した今の内容を、あなたの内容で上書きします。よろしいですか？\n（上書きされた内容も「_予定の控え」に残ります）"))return;core.force(f.dataset.force);openSync();return}   // 1回押しただけで上書きしない（2026-11-24）
  const r=t.closest("[data-retry]");if(r){core.retry(r.dataset.retry);openSync();return}
  const da=t.closest("[data-discard-ask]");if(da){const slot=document.querySelector(`[data-confirm-slot="${CSS.escape(da.dataset.discardAsk)}"]`);slot.innerHTML=`<div class="acts" style="margin-top:4px"><span class="by" style="font-size:12px">この操作を取り消します。元には戻せません。</span><button class="danger solid sm" data-discard="${esc(da.dataset.discardAsk)}">取り消す</button></div>`;return}
  const dd=t.closest("[data-discard]");if(dd){core.discard(dd.dataset.discard);openSync();return}
  const cp=t.closest("[data-copy]");if(cp){const op=core.list().find(o=>o.opId===cp.dataset.copy);const txt=op?(op.kind==="comment"?op.comment.text:op.ev?`${op.ev.title}\n${op.ev.date} ${op.ev.start||""}-${op.ev.end||""}\n${op.ev.place||""}\n${op.ev.memo||""}`:op.kind):"";
    try{await navigator.clipboard.writeText(txt);toast("コピーしました")}catch{toast("コピーできませんでした")}return}
  if(t.closest("[data-resend]")){core.resume();openSync();return}
  const ex=t.closest("[data-export]");if(ex){doExport(ex.dataset.export);return}
  if(t.closest("[data-restore-file]")){$("restoreFile").click();return}
  // TimeTreeから写した「岩田休み」など（その他予定）を、名前が送迎表の職員なら職員休みにする（2026-11-05 依頼者。送迎表のパート欄から消えなかった）
  if(t.closest("[data-ttfix]")||t.closest("[data-ttfix-go]")){const go=!!t.closest("[data-ttfix-go]"),slot=$("bkSlot");if(!slot||!window.SGHost)return;
    slot.innerHTML=`<p class="by">${go?"職員休みにしています…":"調べています…"}</p>`;
    window.SGHost.call("cal.ttLeaveFix",{run:go}).then(r=>{const it=(r&&r.items)||[];
      if(go){slot.innerHTML=`<p class="by" data-ttfix-done>${r.done||0}件を職員休みにしました。送迎表にも反映されます。</p>`;try{window.SGHost.pollOnce()}catch{}return}
      slot.innerHTML=it.length?`<p style="font-size:13px;margin:8px 0">職員休みにする予定 ${it.length}件（名前が送迎表の職員と同じもの）：</p><ul class="by" style="margin:0 0 6px;padding-left:18px">${it.map(x=>`<li>${esc(x.date)} ${esc(x.title)}</li>`).join("")}</ul><div class="acts"><button class="primary sm" data-ttfix-go>職員休みにする</button><button class="ghost sm" data-restore-cancel>やめる</button></div>`:`<p class="by">TimeTreeから写した「○○休み」で、送迎表の職員の名前のものはありません。</p>`;
    }).catch(()=>{slot.innerHTML=`<p class="err">できませんでした。通信状況を確かめて、もう一度押してください。</p>`});return}
  if(t.closest("[data-restore-cancel]")){restorePlan=null;$("bkSlot").innerHTML="";return}
  if(t.closest("[data-restore-go]")&&restorePlan){for(const e of restorePlan.add)core.save(Object.assign({},e),null);for(const e of restorePlan.undel)core.restore(e);
    $("bkSlot").innerHTML=`<p class="by">復元を始めました（${restorePlan.add.length+restorePlan.undel.length}件）。右上の件数が消えたら完了です。</p>`;restorePlan=null;render();return}
  /* 編集画面 */
  if(!ed)return;
  if(t.closest("[data-save]")||t.closest("[data-hsave]")||t.closest("[data-fsave]")){save();return}
  if(t.closest("[data-del]")){readForm();ed.confirmDel=true;drawSheet();return}
  if(t.closest("[data-copy-open]")){readForm();ed.copy={dates:[]};ed.err="";drawSheet();setTimeout(()=>{const b=document.querySelector("[data-copy-box]");b&&b.scrollIntoView({block:"nearest"})},30);return}
  if(t.closest("[data-copy-cancel]")){readForm();ed.copy=null;drawSheet();return}
  {const cn=t.closest("[data-copy-next]");if(cn&&ed.copy){readForm();const ds=ed.copy.dates=copyTake();copyAdd(cpShift(ds.length?ds[ds.length-1]:ed.d.date,copyStep(Number(cn.dataset.copyNext))));drawSheet();return}}
  if(t.closest("[data-copy-add]")&&ed.copy){readForm();const v=$("cp-date")&&$("cp-date").value;if(!v)return toast("先に左の欄で日付を選んでください");copyAdd(v);drawSheet();return}
  {const cd=t.closest("[data-copy-del]");if(cd&&ed.copy){readForm();ed.copy.dates=copyTake().filter(x=>x!==cd.dataset.copyDel);drawSheet();return}}
  if(t.closest("[data-copy-go]")&&ed.copy){copyGo();return}
  if(t.closest("[data-cancel-del]")){ed.confirmDel=false;drawSheet();return}
  if(t.closest("[data-do-del]")){core.remove(ed.base);closeEditor();toast("ゴミ箱に移しました（30日間は元に戻せます）");return}
  if(t.closest("[data-revert]")){const p=ed.base.prev;core.save({title:p.title,date:p.date,endDate:p.endDate,allDay:p.allDay,start:p.start,end:p.end,label:p.label,biz:bizOf(p),place:p.place,memo:p.memo,members:p.members,tanto:p.tanto||[],sg:p.sg||null},ed.base);closeEditor();toast("1つ前の内容に戻しました");return}
  const fl=t.closest("[data-fill]");if(fl){const i=$(fl.dataset.fill);if(i){i.value=i.value===fl.dataset.v?"":fl.dataset.v;readSg();drawSg();draftSave()}return}
  if(t.closest("[data-names-retry]")){const k=$("f-sgq-users")?"users":"staff";$("sghits-"+k).innerHTML=`<div class="by" style="padding:6px 10px">読み込み中…</div>`;loadNames().then(()=>{const i=$("f-sgq-"+k);if(i)sgHits(k,i.value)});return}
  const sgp=t.closest("[data-sgpick]");if(sgp){readSg();const k=sgp.dataset.sgpick;const w=ed.d.w;w["q_"+k]="";if(oneOnly(ed.d.label,k))w[k]=[sgp.dataset.name];else if(!w[k].includes(sgp.dataset.name))w[k].push(sgp.dataset.name);if(ed.d.label==="shift"&&k==="staff"&&w.kinmu)applyKinmu(w,ed.d);drawSg();setTimeout(()=>{const i=$("f-sgq-"+k);if(i){i.focus();sgHits(k,"")}},0);draftSave();return}
  const sgr=t.closest("[data-sgrm]");if(sgr){readSg();const k=sgr.dataset.sgrm;ed.d.w[k]=ed.d.w[k].filter(n=>n!==sgr.dataset.name);drawSg();draftSave();return}
  if(!t.closest(".sgsub")){for(const k of["staff","users"]){const h=$("sghits-"+k);if(h)h.hidden=true}}
  const rm=t.closest("[data-rm]");if(rm){ed.d.members=ed.d.members.filter(i=>i!==rm.dataset.rm);drawMembers();draftSave();return}
  const pk=t.closest("[data-pick]");if(pk){if(!ed.d.members.includes(pk.dataset.pick))ed.d.members.push(pk.dataset.pick);$("f-member").value="";$("hits").hidden=true;drawMembers();draftSave();return}
  if(!t.closest(".picker")){const h=$("hits");if(h)h.hidden=true}
});
document.addEventListener("keydown",e=>{
  if(e.key==="Enter"&&(e.target.id==="f-sgq-staff"||e.target.id==="f-sgq-users")){e.preventDefault();const b=$("sghits-"+e.target.id.slice(6))?.querySelector("[data-sgpick]");if(b)b.click();return}
  if(e.key==="Escape"&&coDlg){coDlg=false;$("coRoot").innerHTML="";return}
  if(e.key==="Escape"&&$("faqOv")){faqClose();return}
  if(e.key==="Escape"&&$("chatOv")){chatClose();return}
  if(e.key==="Escape"&&$("askOv")){answerAskSend(false);return}
  if(e.key==="Escape"&&$("ov")){if(ed){if(!ed.ro&&(ed.dirty||!!dT))draftFlush();closeEditor(true)}else $("sheetRoot").innerHTML="";return}
  if(e.key==="Escape"&&S.dayOpen){S.dayOpen=false;render();return}
  if(e.key==="Escape"&&SR.open){closeSearch();return}
  if(e.key==="Enter"&&e.target.id==="sq"){e.target.blur();return}   // 検索ボタンでキーボードを閉じて結果を見る
  const day=e.target.closest?.("[data-day]");if(day&&(e.key==="Enter"||e.key===" ")){e.preventDefault();S.sel=day.dataset.day;render()}
});
document.addEventListener("change",e=>{if(ed&&e.target.name==="f-biz"){ed.d.biz=e.target.value;["users"].forEach(k=>{const i=$("f-sgq-"+k);if(i&&document.activeElement===i)sgHits(k,i.value)})}

  if(!ed)return;
  if(e.target.id==="cp-date"){copyBtn();return}
  // ラベル・休みの形などを変えたら、入力欄を作り直す（入力済みの値は残す）
  if(e.target.name==="w-kinmu"){readForm();ed.d.w.kinmu=e.target.value;applyKinmu(ed.d.w,ed.d);drawSheet();draftSave();return}   // 勤務を選ぶと出勤・退勤の時刻が入る
  if(e.target.name==="f-grp"){readForm();const g=GRP.find(x=>x.k===e.target.value);if(g&&grpOf(ed.d.label).k!==g.k){ed.lastIn=ed.lastIn||{};ed.lastIn[grpOf(ed.d.label).k]=ed.d.label;ed.d.label=ed.lastIn[g.k]||g.ls[0][0];fixTimes(ed.d)}drawSheet();draftSave();return}   // 1段目：その中で前に選んだラベル（無ければ最初）
  if(e.target.name==="w-mtm"||e.target.name==="w-stm"){readForm();drawSg();draftSave();return}   // 時刻：いつもの時刻のまま／変える／未定
  if(e.target.id==="w-shuku"){readForm();const d=ed.d;if(d.w.shuku&&d.endDate<=d.date){{const t=parse(d.date);t.setDate(t.getDate()+1);d.endDate=ymd(t)}if(!d.end||d.end>"12:00")d.end="09:00"}drawSheet();draftSave();return}   // 宿直：終了日を翌日・退勤を翌朝に
  if(e.target.name==="f-label"||e.target.id==="w-plan"||e.target.id==="w-koma"||e.target.id==="w-libonly"||e.target.id==="w-toku"||["w-leave","w-meet","w-send","w-ws","w-we","w-hdur","w-aw","w-hc","w-lib","w-lf","w-lto","w-ltm"].includes(e.target.name)){
    readForm();drawSheet();draftSave();return}
  if(e.target.id==="f-tbd"){readForm(false);if(!ed.d.tbd)ed.d.allDay=false;fixTimes(ed.d);drawSheet();draftSave();return}   // 時間未定：時刻の欄を隠す／戻す
  if(e.target.id==="f-allday"){$("w-start").hidden=$("w-end").hidden=e.target.checked}
  if(e.target.id==="f-date"){const x=$("f-enddate");if(!x.value||x.value<e.target.value)x.value=e.target.value}
  draftSave()});
async function search(q){const h=$("hits");if(!h||!user)return;let res=[];try{res=await user.search(q)}catch{}if(!ed)return;res=res.filter(p=>!ed.d.members.includes(p.id));
  h.innerHTML=res.length?res.map(p=>`<button type="button" data-pick="${esc(p.id)}"><img src="${esc(p.avatarUrl)}" alt=""><span>${esc(p.name)}${p.isMe?"（自分）":""}</span></button>`).join(""):`<div class="by" style="padding:6px 8px">${q?"見つかりません":"名前を入力してください"}</div>`;h.hidden=false}
document.addEventListener("input",e=>{if(e.target.id==="cp-date"){copyBtn();return}if(e.target.classList&&e.target.classList.contains("dflt")&&e.target.value!==e.target.dataset.dflt)e.target.classList.remove("dflt");if(ed&&["w-awf","w-awt","w-wst","w-wet"].includes(e.target.id)){readSg();const b=document.querySelector("[data-away-two]");if(b){const t=awayTwo(ed.d,ed.d.w);b.innerHTML=t?`<p class="by sghint">${esc(t)}中抜けの時間は送迎・ヘルプに入りません（入っている便・予定は保留へ移ります）。</p>`:""}}if(e.target.id==="sq"){SR.q=e.target.value;doSearch();return}if(e.target.id==="f-sgq-staff"||e.target.id==="f-sgq-users"){sgHits(e.target.id.slice(6),e.target.value);return}if(e.target.id==="f-member")search(e.target.value);else if(ed&&e.target.closest("#evForm"))draftSave()});
// スマホ：キーボードが出たら画面の高さを見えている所に合わせ、打っている欄を上の方へ（TimeTreeのように）
const MOB=()=>matchMedia("(max-width:560px)").matches;
function fitVV(){const vv=window.visualViewport,r=document.documentElement;if(!vv)return;
  r.style.setProperty("--vvh",vv.height+"px");r.style.setProperty("--vvt",vv.offsetTop+"px")}
let rzT=0;window.addEventListener("resize",()=>{clearTimeout(rzT);rzT=setTimeout(()=>{if(S.view==="month")render()},150)});   // 画面の向き・大きさが変わったらマスの高さを合わせ直す
if(window.visualViewport){visualViewport.addEventListener("resize",fitVV);visualViewport.addEventListener("scroll",fitVV);fitVV()}
const TYPING=el=>el&&el.closest&&el.closest("#sheetRoot .sheet")&&(el.tagName==="TEXTAREA"||(el.tagName==="INPUT"&&!/^(checkbox|radio|button|submit)$/.test(el.type)));
function bringUp(el){const sh=el.closest(".sheet"),hd=sh&&sh.querySelector(".sheet-head");if(!sh||!hd)return;
  const top=(el.closest(".sgsub,.field")||el).getBoundingClientRect().top-hd.getBoundingClientRect().bottom-8;
  if(Math.abs(top)>4)sh.scrollTop+=top}
document.addEventListener("focusin",e=>{if(!MOB()||!TYPING(e.target))return;document.documentElement.classList.add("kb");
  if(/^f-sgq-/.test(e.target.id))[60,350].forEach(ms=>setTimeout(()=>{fitVV();if(document.activeElement===e.target)bringUp(e.target)},ms))});
document.addEventListener("focusout",()=>setTimeout(()=>{if(!TYPING(document.activeElement))document.documentElement.classList.remove("kb")},120));
document.addEventListener("focusin",e=>{if(e.target.id==="f-member")search(e.target.value);if(e.target.id==="f-sgq-staff"||e.target.id==="f-sgq-users"){if(!SGN.loaded)loadNames().then(()=>sgHits(e.target.id.slice(6),e.target.value));sgHits(e.target.id.slice(6),e.target.value)}});
document.addEventListener("submit",e=>{e.preventDefault();
  if(e.target.id==="cmtForm"){const i=$("f-cmt");const v=i.value.trim();if(v&&ed&&ed.base&&core){core.comment(ed.base,v);i.value="";drawComments()}}
  else if(e.target.id==="evForm"&&ed&&!ed.ro)save()});
window.addEventListener("online",()=>{S.online=true;core?.resume();render()});
window.addEventListener("offline",()=>{S.online=false;render()});
function wake(){const t=ymd(new Date());if(t!==TODAY){const wasToday=S.sel===TODAY;TODAY=t;if(wasToday){S.sel=t;const c=new Date(new Date().getFullYear(),new Date().getMonth(),1);if(+c!==+S.cursor){S.cursor=c;subscribe()}}}core?.kick();render()}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")wake()});
window.addEventListener("focus",wake);
window.addEventListener("beforeunload",e=>{if(core&&core.status().queued&&!store.persistent){e.preventDefault();e.returnValue=""}});

/* ---------- 送迎表の右に出したカレンダー：送迎表の日付についていく（2026-11-20 依頼者「右に出すボタンを押したときにその日付のカレンダーが開くように。送迎表の日付を変えるとカレンダーの画面もついていくように」） ----------
   送迎表が {sg:"cal-go", d:"YYYY-MM-DD"} を送る。送ってきたのが自分を入れている画面（親・その親…）のときだけ受ける。入力中の画面は動かさない */
function goDate(ds){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(ds||"")))return;
  const d=parse(ds);S.sel=ds;
  const c=new Date(d.getFullYear(),d.getMonth(),1);if(+c!==+S.cursor){S.cursor=c;subscribe()}
  if(isMob())S.dayOpen=true;   // 幅がせまい（スマホと同じ形）ときはその日の一覧を開く
  render();
}
window.addEventListener("message",e=>{
  const m=e.data;if(!m||m.sg!=="cal-go"||!window.__SG_EMBED)return;
  let w=window.parent,ok=false;for(let i=0;i<6&&w;i++){if(e.source===w){ok=true;break}if(w===w.parent)break;w=w.parent}
  if(!ok||ed)return;
  if(m.d===S.sel&&(!isMob()||S.dayOpen))return;
  goDate(m.d);
});
/* ---------- 起動 ---------- */
$("ver").textContent="v"+appVer();try{window.SGHost&&SGHost.onLogin&&SGHost.onLogin(()=>{$("ver").textContent="v"+appVer()})}catch{}
render();
(async()=>{
  if(/^\d{4}-\d{2}-\d{2}$/.test(window.__SG_DATE||"")){S.sel=window.__SG_DATE;const d=parse(S.sel);S.cursor=new Date(d.getFullYear(),d.getMonth(),1)}
  // ログインの確認を待たずに、最初に出す月の予定を読み始める（2026-11-27 依頼者「スマホでの表示時間を早くしてほしい」。subscribe が同じ範囲を先に読んだ分から使う）
  try{const r=gridRange();window.SGHost.prefetchDocs&&window.SGHost.prefetchDocs({col:"days",from:ymd(r.start),to:ymd(r.end)})}catch{}
  await window.SGHost.ready;
  if(/^\d{4}-\d{2}-\d{2}$/.test(window.__SG_DATE||"")){S.sel=window.__SG_DATE;const d=parse(S.sel);S.cursor=new Date(d.getFullYear(),d.getMonth(),1);if(window.__SG_EMBED&&isMob())S.dayOpen=true}   // 送迎表の右では、その日の一覧を開いておく
  try{user=await window.claude.use("user")}catch{user=null}
  try{db=await window.claude.use("db")}catch{db=null}
  try{downloads=await window.claude.use("downloads")}catch{downloads=null}
  if(user){try{S.me=await user.id()}catch{}try{if(await user.can("data.write")===false)S.canWrite=false}catch{}try{S.isAdmin=await user.canEdit()}catch{}}
  if(!db){S.dbState="none";render();return}
  core=C.createCore({db,store,me:S.me,runOp:window.SGHost.runOp});
  loadNames().then(()=>{const hb=homeBiz();if(hb&&!S.bizTouched)S.biz=hb;render()});   // 職員の事業のタブから開く（放課後デイの職員は放課後デイ）
  window.SGHost.startPolling(20000);   // ほかの人が入れた予定が早く出るように（二重に入れるのを防ぐ）
  window.SGHost.onLogin(()=>core.kick());
  core.on(()=>{render();if(ed)drawComments();else if($("ov")&&$("sy-t"))openSync()});
  // まだ送れていない予定を、入口のページ（なないろのアイコン。端末に残る）にも控えておく・開いたときに戻す（2026-11-24 依頼者「カレンダーに入れたデータが絶対消えないように」）。
  // iPhoneのホーム画面から開くと、この画面（Googleの別のアドレス）の端末の保存は閉じるたびに消えることがあり、電波のない所で入れて閉じると消えていた
  if(window.SGHost.wrap){const W=window.SGHost.wrap;
    const keepOps=()=>{try{window.top.postMessage({sg:"keep-ops",ops:core.list().filter(x=>x.state==="queued"||x.state==="conflict"||x.state==="failed")},W)}catch{}};
    core.on(keepOps);
    window.addEventListener("message",e=>{if(e.origin!==W||!e.data||e.data.sg!=="ops")return;const n=core.adopt(Array.isArray(e.data.ops)?e.data.ops:[]);if(n)toast(`前に送れていなかった予定 ${n}件を送ります`);
      const dr=e.data.draft;if(dr&&typeof dr==="object"&&dr.form&&typeof dr.form==="object"&&!draftGet()){try{store.set(DKEY,JSON.stringify(dr));render()}catch{}}});   // 書きかけも戻す
    try{window.top.postMessage({sg:"need-ops"},W)}catch{}}
  S.dbState="ok";subscribe();core.kick();render();coLoad();coFlush();setInterval(coLoad,180000);
  showShiftBtn();setInterval(showShiftBtn,5000);   // ログイン後に権限が届いたら出す
  if(ed&&ed.roWhy==="loading"&&!ed.confirmDel){const mOut=bizOf(ed.d)==="mansion"&&!mansionOk();ed.ro=!S.canWrite||mOut||(!!ed.base&&!canLabel(ed.d.label));ed.roWhy=ed.ro?(!S.canWrite?"perm":mOut?"mansion":"label"):"";drawSheet()}   // 準備中に開いた入力画面を、入力できるように開き直す   // 起動時に未送信を自動で再送（障害D）
  setInterval(()=>{if(core.status().queued&&S.online)core.kick()},30000);
})();
