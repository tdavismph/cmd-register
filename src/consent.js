/* ---------- Consent, and "no more visits" (build 0.47) ----------
   Consent is recorded for each person, in two steps. At the census each adult who is home answers: Yes / Census only (no later contact) / No.
   At the first home visit the person answers: Yes, visits and group meetings / Group meetings only, no home visits / Not now / No.
   A Leader Neighbor, a Trainer or anyone above may also record that a person has asked for visits to stop, and later that they resume.
   Every answer is kept on the person's record as a line of p.con: {k:"cz"|"cv"|"stop"|"res", a, d, by, why:[codes], txt, grp, how}.
   Rules: a person is not asked again for 12 months unless the person asks or a referral brings the person back; a warning sign or an
   urgent referral is still acted on; and a person who declined or stopped keeps only a name and a consent status on the tablets of the
   Leader Neighbor and the Trainer (the server withholds the health details from them: server/update-0.47.sql).
   window.CONASK=false turns off the question at the first home visit (used by the training lessons written before this build). */
const CONCZ={y:"Yes",c:"Census only (no later contact)",n:"No"};
const CONCV={y:"Yes, visits and group meetings",g:"Group meetings only, no home visits",l:"Not now (ask again at the next scheduled contact)",n:"No"};
const CONWHY={priv:"Worried about who will see the information",time:"No time, or not at home at visiting hours",well:"Feels well and sees no need",care:"Already receives care elsewhere",fam:"A family member does not agree",worker:"Would prefer a different visitor",belief:"Religious or personal beliefs",ns:"Gave no reason"};
const CONRES={ask:"The person asked",ref:"A referral or the clinic brought the person back",year:"Twelve months have passed and the person agreed"};
const CONYEAR=365;
function conState(p){let cz=null,cv=null,stop=null,since=null,last=null;
  for(const e of p.con||[]){
    if(e.k==="cz"){cz=e.a;if(e.a!=="y"){since=e.d;last=e;}}
    else if(e.k==="cv"){cv=e.a;if(e.a==="g"||e.a==="n"){since=e.d;last=e;}}
    else if(e.k==="stop"){stop=e;since=e.d;last=e;}
    else if(e.k==="res"){stop=null;if(cz==="c"||cz==="n")cz="y";cv="y";since=null;last=null;}}
  const contact=cz!=="c"&&cz!=="n",vis=contact&&cv!=="g"&&cv!=="n"&&!stop,grp=contact&&cv!=="n"&&!(stop&&stop.grp);
  return{cz,cv,stop,since,last,contact,vis,grp};}
const conVis=p=>!p.con?!p.wh:conState(p).vis,conGrp=p=>!p.con?!p.wh:conState(p).grp,conContact=p=>!p.con||conState(p).contact;
const conRole=()=>["ln","lnt"].includes(me().role);                         // the roles from whom the health details are withheld
const conHide=p=>!conVis(p)&&conRole();
const conMay=()=>["ln","lnt","prom","admin"].includes(me().role);             // who may record a stop or a resumption
/* ask at the first home visit: never answered and never visited at home, or answered "Not now" */
function conAsk(p){if(window.CONASK===false)return false;const s=conState(p);if(!s.vis)return false;if(s.cv==="l")return true;return s.cv==null&&!S.v.some(v=>v.p===p.id&&v.kind!=="census");}
/* may the person be asked again? After 12 months, or when a referral made by the clinic or a Promoter came after the answer */
function conReask(p){const s=conState(p);if(s.vis||!s.since)return null;
  if(S.ref.some(r=>r.p===p.id&&r.d>s.since&&IX.w[r.by]&&["clinic","prom"].includes(IX.w[r.by].role)))return"A referral was made after the person's answer.";
  if(diff(TODAY,s.since)>=CONYEAR)return"Twelve months have passed since the person's answer.";return null;}
function conSet(p,e){const m=p.wh?!!(p.cs&&p.cs.m):!!(inCare(p)||atRisk(p));p.con=(p.con||[]).concat([Object.assign({d:TODAY,by:UI.who,t:Date.now()},e)]);const s=conState(p);p.cs={w:!s.vis,g:s.grp,m};}
const conWhyTxt=e=>((e.why||[]).map(k=>CONWHY[k]||k).concat(e.txt?[e.txt]:[])).join("; ");
function conLabel(p){const s=conState(p);
  if(s.stop)return["Visits stopped on "+fmtD(s.stop.d)+(s.stop.grp?", group meetings too":", still invited to group meetings"),"warn"];
  if(s.cz==="n")return["Declined at the census on "+fmtD(s.since),"warn"];
  if(s.cz==="c")return["Census only, no later contact ("+fmtD(s.since)+")","warn"];
  if(s.cv==="n")return["Declined visits and group meetings on "+fmtD(s.since),"warn"];
  if(s.cv==="g")return["Group meetings only, no home visits ("+fmtD(s.since)+")","warn"];
  if(s.cv==="l")return["Not now: ask again at the next contact",""];
  if(s.cv==="y")return["Agreed to visits","good"];return null;}
const conChip=p=>{const l=p.con&&conLabel(p);return l?chip(l):"";};
function conHist(p){if(!(p.con||[]).length)return"";const K={cz:"Census",cv:"First home visit",stop:"Visits stopped",res:"Visits resumed",msg:"Messages"};
  return '<div class="card"><h3>Consent record</h3>'+tbl(["Date","Step","Answer","Reasons","By"],p.con.map(e=>"<tr><td>"+fmtD(e.d)+"</td><td>"+K[e.k]+"</td><td>"+esc(e.k==="cz"?CONCZ[e.a]:e.k==="cv"?CONCV[e.a]:e.k==="stop"?(e.grp?"Home visits and group meetings":"Home visits only"):e.k==="msg"?(e.a==="y"?"Agreed"+(e.hl==="g"?", general wording only":", may mention blood pressure or sugar"):"Declined"):CONRES[e.how]||"")+"</td><td>"+esc(conWhyTxt(e))+"</td><td>"+esc((IX.w[e.by]||{}).name||"")+"</td></tr>"))+"</div>";}
/* what a Leader Neighbor or a Trainer sees for a person who declined or stopped: the name and the consent status only */
function conCard(p){const re=conReask(p),urg=openRef(p).filter(r=>r.urg<3);
  return '<div class="card"><div class="row"><div class="grow"><h2>'+esc(p.name)+'</h2></div><button data-pid="'+p.id+'">Consent record</button></div><div class="row">'+conChip(p)+"</div>"+
    '<p class="small muted">This person has asked not to be visited, so the health record is not shown here. Do not visit or measure. If the person asks to join, or comes to you with a warning sign, help at once and record it.</p>'+
    (re?'<div class="note">'+esc(re)+" You may ask once whether the person would now like visits.</div>":"")+
    (urg.length&&canFu()?'<div class="row"><button data-act="fu" data-id="'+p.id+'">Follow up the urgent referral</button></div>':"")+"</div>";}
function conPage(p){const h=IX.hh[p.hh];
  let o='<button class="link" data-act="back">‹ Back</button><h1>'+esc(p.name)+"</h1><p class='muted'>Household "+esc(h.no)+" ("+esc(h.head)+").</p>";
  if(UI.note){o+='<div class="note '+(UI.note[1]||"")+'">'+esc(UI.note[0])+"</div>";UI.note=null;}
  o+='<div class="row">'+conChip(p)+"</div>"+'<div class="card"><p>The health record is not shown, because this person has asked not to be visited. A warning sign is still acted on: if the person or the family asks for help, help at once.</p>'+
    (conReask(p)?'<div class="note">'+esc(conReask(p))+" You may ask once whether the person would now like visits.</div>":'<p class="small muted">Do not ask again for 12 months, unless the person asks or a referral brings the person back.</p>')+
    (conMay()?'<div class="row"><button class="pri" data-act="conres" data-id="'+p.id+'">Resume visits</button></div>':"")+"</div>";
  return o+conHist(p);}
/* the question at the first home visit */
function conVisitCard(F,p){const a=F.cva,miss=F.tried&&!a;
  let o='<button class="link" data-act="cancel">‹ Cancel</button><h1>Home visit: '+esc(p.name)+'</h1><div class="card"><h3>Before the first visit: ask permission</h3>'+
    say("I am a Leader Neighbor working with a Salvation Army health project. I would like to visit you at home from time to time, to check your blood pressure, to talk about staying healthy, and to invite you to a group meeting each month. It is free. What you tell me is kept private: only the health team sees it. You may say no, and you may stop at any time. Would you like this?")+
    q("The person's answer",seg("cva",Object.entries(CONCV),a),miss,"Record the answer the person gives. Do not press for a yes.")+
    (a==="g"||a==="n"?q("Reasons, if the person gives any",multi("cvwhy",Object.keys(CONWHY),F.cvwhy,true,false,k=>esc(CONWHY[k])))+q("Other reason, in the person's words",'<input data-cn="cvtxt" value="'+esc(F.cvtxt||"")+'" placeholder="Optional">'):"")+
    (a==="g"||a==="n"?todo("Thank the person. Say that they may change their mind at any time by telling you or the clinic. Do not ask again for 12 months unless they ask."):"")+
    (a==="l"?todo("Thank the person. You will be reminded to ask again at the next visit that falls due."):"")+
    phVisit(F,p)+(F.tried&&a&&phVisitNeed(F,p)&&phMiss(F)?'<div class="note bad">Please complete the phone and message items marked with *.</div>':"")+
    (miss?'<div class="note bad">Please record the answer.</div>':"")+
    '<div class="row"><button class="pri tap" data-act="consave">'+(a==="y"?"Continue to the visit":"Save")+"</button></div>"+
    '<p class="small muted">If the person has a warning sign now (chest pain, weakness on one side, a drooping face, trouble speaking), do not wait for this question.</p><div class="row"><button data-act="conskip">A warning sign needs attention now: go to the visit</button></div></div>';
  return o;}
/* stop visits, and resume visits */
function vCon(){const F=UI.F,p=IX.p[F.pid],stop=F.kind==="stop",miss=k=>F.tried&&k;
  let o='<button class="link" data-act="cancel">‹ Cancel</button><h1>'+(stop?"Stop visits: ":"Resume visits: ")+esc(p.name)+"</h1>";
  if(stop)o+='<div class="card">'+todo("Use this when the person tells you that they no longer want home visits. Thank them, and say that they may change their mind at any time.")+
    q("Date the person asked",'<input type="date" data-cn="d" value="'+F.d+'" max="'+TODAY+'">',miss(!F.d||F.d>TODAY))+
    q("What does the person want to stop?",seg("scope",[["v","Home visits only (still invited to group meetings)"],["a","Home visits and group meetings"]],F.scope),miss(!F.scope))+
    q("Reasons, if the person gives any",multi("why",Object.keys(CONWHY),F.why,true,false,k=>esc(CONWHY[k])))+q("Other reason, in the person's words",'<input data-cn="txt" value="'+esc(F.txt||"")+'" placeholder="Optional">')+
    '<p class="small muted">After you save, this person leaves your list of visits. A Leader Neighbor and a Trainer then see the name and this record only. An open urgent referral is still followed up.</p>';
  else o+='<div class="card">'+todo("Use this when the person asks to be visited again, or agrees after a referral or after 12 months.")+
    q("Date",'<input type="date" data-cn="d" value="'+F.d+'" max="'+TODAY+'">',miss(!F.d||F.d>TODAY))+q("How did this come about?",seg("how",Object.entries(CONRES),F.how),miss(!F.how))+q("Note",'<input data-cn="txt" value="'+esc(F.txt||"")+'" placeholder="Optional">');
  o+=(F.tried&&conMissing(F)?'<div class="note bad">Please complete the items marked with *.</div>':"")+'<div class="row"><button class="pri tap" data-act="consv">Save</button></div></div>';return o;}
const conMissing=F=>!F.d||F.d>TODAY||(F.kind==="stop"?!F.scope:!F.how);
document.addEventListener("click",e=>{const el=e.target.closest("button");if(!el)return;const A=el.dataset.act,d=el.dataset,F=UI.F;
  if(A==="constop"||A==="conres"){UI.pid=d.id;UI.F={pid:d.id,kind:A==="constop"?"stop":"res",d:TODAY,scope:null,how:null,why:[],txt:"",tried:false};UI.mode="con";return render();}
  if(A==="consv"){if(conMissing(F)){F.tried=true;UI.keep=true;return render();}const p=IX.p[F.pid];
    if(F.kind==="stop")conSet(p,{k:"stop",d:F.d,grp:F.scope==="a",why:F.why.slice(),txt:(F.txt||"").trim()});else conSet(p,{k:"res",d:F.d,how:F.how,txt:(F.txt||"").trim()});
    UI.note=[F.kind==="stop"?"Recorded. "+p.name+" will not be visited"+(F.scope==="a"?", and is no longer invited to group meetings.":", and is still invited to group meetings."):"Recorded. "+p.name+" is on the list of visits again."+(live()&&p.wh?" The health record returns to this tablet at the next connection.":""),"good"];
    if(F.kind!=="stop"&&p.wh&&!live())delete p.wh;UI.F=null;UI.mode=conHide(p)?"hh":"person";UI.hh=p.hh;return render();}
  if(A==="conskip"){F.cvAsk=false;UI.keep=false;return render();}
  if(A==="consave"){if(!F.cva||(phVisitNeed(F,IX.p[F.pid])&&phMiss(F))){F.tried=true;UI.keep=true;return render();}const p=IX.p[F.pid];if(phVisitNeed(F,p))phSave(p,F);
    conSet(p,Object.assign({k:"cv",a:F.cva},F.cva==="g"||F.cva==="n"?{why:F.cvwhy.slice(),txt:(F.cvtxt||"").trim()}:{}));
    if(F.cva==="y"){F.cvAsk=false;F.tried=false;return render();}
    UI.note=[F.cva==="l"?"Recorded. You will be reminded to ask "+p.name+" again at the next visit.":"Recorded. "+p.name+" will not be visited"+(F.cva==="g"?", and is invited to group meetings.":"."),"good"];UI.F=null;UI.mode="hh";UI.hh=p.hh;return render();}});
/* reports: answers at the two steps, visits stopped, and the reasons given */
function conRep(ids){const P=S.p.filter(p=>ids.has((IX.hh[p.hh]||{}).ln)&&!p.death&&(p.con||[]).some(e=>e.k!=="msg"));if(!P.length)return"";
  const c={},why={};let asked=0;const add=(k,e)=>{c[k]=(c[k]||0)+1;for(const w of e.why||[])why[w]=(why[w]||0)+1;if(e.txt)why.other=(why.other||0)+1;};
  for(const p of P){const s=conState(p);if(p.con.some(e=>e.k==="cz"))asked++;
    if(s.stop)add(s.stop.grp?"Visits and group meetings stopped":"Home visits stopped, group meetings kept",s.stop);else if(s.cz==="n")add("Declined at the census",s.last);else if(s.cz==="c")add("Census only, no later contact",s.last);
    else if(s.cv==="n")add("Declined visits and group meetings at the first visit",s.last);else if(s.cv==="g")add("Group meetings only, no home visits",s.last);else if(s.cv==="l")c["Not now: to be asked again"]=(c["Not now: to be asked again"]||0)+1;else if(s.cv==="y")c["Agreed to visits and group meetings"]=(c["Agreed to visits and group meetings"]||0)+1;}
  const res=P.filter(p=>p.con.some(e=>e.k==="res")).length,rows=Object.entries(c).sort((a,b)=>b[1]-a[1]),W=Object.entries(why).sort((a,b)=>b[1]-a[1]);
  return '<div class="card"><h3>Consent, and visits stopped</h3><p class="small muted">Each person is counted once, by the latest answer. '+asked+" adults have a census answer on record"+(res?"; "+res+" resumed visits after stopping or declining":"")+".</p>"+tbl(["Latest answer","#People"],rows.map(r=>"<tr><td>"+esc(r[0])+"</td><td class='n'>"+r[1]+"</td></tr>"))+
    (W.length?"<h3>Reasons given by those who declined or stopped</h3>"+tbl(["Reason","#Times given"],W.map(r=>"<tr><td>"+esc(r[0]==="other"?"Another reason, written in":CONWHY[r[0]]||r[0])+"</td><td class='n'>"+r[1]+"</td></tr>")):"")+"</div>";}
/* example data: a few adults who declined, stopped or resumed, so that the lists and the report have something to show */
function conExample(){const A=S.p.filter(p=>alive(p)&&p.age>=35),pick=(m,r)=>A.filter((p,i)=>i%m===r),W=Object.keys(CONWHY),lnOf=p=>IX.hh[p.hh].ln;
  pick(97,13).forEach((p,i)=>{p.con=[{k:"cz",a:"y",d:CFG.census,by:lnOf(p)},{k:"stop",d:addD(TODAY,-40-i*9),by:lnOf(p),grp:i%3===0,why:[W[i%W.length]],txt:""}];});
  pick(131,29).forEach((p,i)=>{p.con=[{k:"cz",a:"y",d:CFG.census,by:lnOf(p)},{k:"cv",a:i%2?"g":"n",d:addD(TODAY,-70-i*5),by:lnOf(p),why:[W[(i+3)%W.length]],txt:""}];});
  pick(173,41).forEach((p,i)=>{p.con=[{k:"cz",a:"c",d:CFG.census,by:lnOf(p),why:[W[(i+1)%W.length]],txt:""}];});
  pick(211,57).forEach((p,i)=>{p.con=[{k:"cz",a:"y",d:CFG.census,by:lnOf(p)},{k:"stop",d:addD(TODAY,-200),by:lnOf(p),grp:false,why:["time"],txt:""},{k:"res",d:addD(TODAY,-30),by:lnOf(p),how:"ask",txt:""}];});
  for(const p of S.p)if(p.con){const s=conState(p);p.cs={w:!s.vis,g:s.grp,m:!!(inCare(p)||atRisk(p))};}}
document.addEventListener("input",e=>{const d=e.target.dataset;if(d.cn&&UI.F)UI.F[d.cn]=e.target.value;});
/* the group lesson cohort: patients and adults at risk who are still invited to group meetings (a person who stopped home visits only stays on it) */
function conCohort(hs){return hs.flatMap(h=>(IX.hhP[h.id]||[]).filter(p=>alive(p)&&conGrp(p)&&(p.wh?!!(p.cs&&p.cs.m):(inCare(p)||atRisk(p)))));}
/* live mode: the server sends a Leader Neighbor and a Trainer a reduced record (wh:true) for a person who declined or stopped: the name, the household and the
   consent lines. The record is given its empty lists so that every screen can read it, and this tablet drops what it held about the person, except an open urgent referral. */
function conStub(b){b.bp=[];b.glu=[];b.meds=[];b.htn={};b.dm={};b.age=b.age||0;b.sex=b.sex||"";
  for(const ty of ["v","ev","hv","ref"])for(let i=S[ty].length-1;i>=0;i--){const r=S[ty][i],k=rk(ty,r.id);if(r.p!==b.id||L.dirty[k])continue;if(ty==="ref"&&refOpen(r)&&r.urg<3)continue;SNAP.delete(k);delete L.meta[k];S[ty].splice(i,1);}}
