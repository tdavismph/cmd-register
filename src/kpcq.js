/* KPC survey: the questionnaire on screen and on paper, the filled interviews, and a check on each Enumerator pair's work.
   Seen by the Administrator and the Survey supervisor (KPC survey tab). Enumerators see the blank questionnaire (KPC form tab). */

// the skip rules as written on the questionnaire; the tablet applies them through the 6th item of each KQ entry
const KSKIP={D4:"D3 = Yes",E2:"E1 is 1 or more",E4:"E3 is 1 or more",F2:"F1 = Yes",F3:"F1 = Yes",F5:"F4 = Yes",F6:"F4 = Yes",F8:"F7 = Yes",F9:"F7 = Yes",
  F11:"F10 = Yes",F12:"F10 = Yes",F14:"F13 = Yes",F15:"F13 = Yes",G2:"G1 = Yes",G3:"G1 = Yes",G4:"G3 = Yes",H2:"H1 = Yes",H3:"H2 = Yes",H4:"H2 = Yes",
  I3:"I2 = Yes",I4:"I3 = Yes, seen",I5:"I2 = Yes",I6:"I2 = Yes",I7:"I6 = Yes"};
const KSECNOTE={I:"Ask this section only if G3 = Yes or H2 = Yes (the person has been told of high blood pressure or diabetes). Otherwise go to section K.",
  F:"Use the GPAQ showcards. Count only activity lasting at least 10 minutes at a time."};
// thresholds for the quality check
const KQT={mins:15,perQ:4,minQ:4,kSec:240};

/* ---------- the questionnaire ---------- */
function kForm(){const box=o=>'<span class="kopt">☐ '+esc(o[1])+' <span class="muted">('+esc(o[0])+")</span></span>";
  let o='<div class="kform"><div class="row noprint"><button class="pri" data-kprint="1">Print the blank form</button></div>'+
    "<h1>KPC survey questionnaire</h1><p class='muted'>One adult aged "+KAGE[0]+" to "+KAGE[1]+" in each household in the sample, chosen at random by the tablet. About 35 minutes. On the tablet the questions that do not apply are left out by themselves; on paper, follow the words <i>Ask if</i>.</p>"+
    '<table class="kblank"><tr><td>Household number</td><td></td><td>Round</td><td>Baseline · 1 · 2 · 3 · 4</td></tr><tr><td>Respondent</td><td></td><td>Sex and age</td><td>M · F &nbsp;&nbsp; ____ years</td></tr><tr><td>Enumerator pair</td><td></td><td>Date</td><td></td></tr><tr><td>Start time</td><td></td><td>End time</td><td></td></tr></table>'+
    "<h2>Before you start</h2>"+todo("Interview only the person the tablet chose. If he or she is not at home, come back later; do not choose someone else.")+
    say("I am from the same Salvation Army health project. We are asking a few people, chosen by chance, some questions about health and what people do and know. It takes about 35 minutes. At the end we will check your blood pressure and measure your waist. What you say is kept private, and you may skip any question or stop at any time. May we go ahead?")+
    '<p class="small">Result: <span class="kopt">☐ Agrees</span><span class="kopt">☐ Not at home, come back</span><span class="kopt">☐ Refuses</span></p>';
  for(const [c,name] of KSEC){o+='<h2 class="ksec">'+c+". "+esc(name)+"</h2>"+(KSECNOTE[c]?'<p class="small"><i>'+esc(KSECNOTE[c])+"</i></p>":"");
    if(c==="S")o+=say("I will read some sentences. For each, tell me if you think it is true or false. If you are not sure, it is fine to say you don't know.");
    if(c==="K"){o+=todo("The person has been sitting during the interview. Back supported, feet flat, arm resting at the level of the heart, correct cuff size. Take three readings about 3 minutes apart, and do not talk during a reading. At the baseline, if the census team measured this person today, use the census readings and measure only the waist.")+
      '<div class="kq"><b>K1</b> Blood pressure<div class="kline">Reading 1: ______ / ______ &nbsp;&nbsp; Reading 2: ______ / ______ &nbsp;&nbsp; Reading 3: ______ / ______</div><p class="small muted">The tablet uses the average of readings 2 and 3. An average of 180/110 or more is referred promptly; 140/90 or more gets the referral slip.</p></div>'+
      '<div class="kq"><b>K2</b> Waist, over light clothing, level with the navel<div class="kline">______ cm</div><p class="small muted">A woman\'s waist is measured by a woman.</p></div>';continue;}
    for(const Q of KQ.filter(x=>x[1]===c)){const t=Q[2].replace("[condition]","[high blood pressure / diabetes]");
      o+='<div class="kq"><b>'+Q[0]+"</b> "+esc(t)+(KSKIP[Q[0]]?' <span class="kskip">Ask if '+esc(KSKIP[Q[0]])+"</span>":"")+(Q[6]?'<p class="small muted">'+esc(Q[6])+"</p>":"")+
        (Q[3]==="mul"?'<p class="small muted">Tick every one that applies.</p>':"")+
        (Q[3]==="num"?'<div class="kline">______ <span class="muted small">('+Q[4][0]+" to "+Q[4][1]+")</span></div>":Q[3]==="tm"?'<div class="kline">____ hours ____ minutes</div>':'<div class="kline">'+Q[4].map(box).join("")+"</div>")+"</div>";}}
  return o+'<p class="small muted">End: thank the person. Save the interview on the tablet.</p></div>';}
function vKform(){return kForm();}

/* ---------- the quality check ---------- */
const kDur=k=>k.t&&k.t.b>k.t.a?(k.t.b-k.t.a)/60000:null;   // minutes
const kNq=(k,c)=>KQ.filter(q=>q[1]===c&&k.a[q[0]]!=null).length;
const kClock=ms=>{const d=new Date(ms);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");};
function kOver(K){const ov=new Set(),by={};K.filter(k=>k.st==="done"&&k.t).forEach(k=>(by[k.by]=by[k.by]||[]).push(k));
  for(const id in by){const L=by[id].sort((x,y)=>x.t.a-y.t.a);for(let i=1;i<L.length;i++)if(L[i].t.a<L[i-1].t.b)ov.add(L[i].id);}return ov;}
function kFlags(k,ov){const f=[];if(k.st!=="done"||!k.t)return f;const m=kDur(k);
  if(m!=null&&m<KQT.mins)f.push("Whole interview in "+Math.round(m)+" min");
  for(const [c] of KSEC){if(c==="K"||k.t.sec[c]==null)continue;const n=kNq(k,c);if(n>=KQT.minQ&&k.t.sec[c]/n<KQT.perQ)f.push("Section "+c+": "+n+" questions in "+k.t.sec[c]+" s");}
  if(!k.bp.cz&&k.t.sec.K!=null&&k.t.sec.K<KQT.kSec)f.push("Three readings and the waist in "+Math.round(k.t.sec.K/60*10)/10+" min");
  const sv=Object.keys(KRIGHT).map(c=>k.a[c]);if(sv.every(v=>v&&v===sv[0]))f.push("Same answer to all 12 statements");
  if(k.bp.raw&&k.bp.raw.every(r=>r[0]===k.bp.raw[0][0]&&r[1]===k.bp.raw[0][1]))f.push("Three identical readings");
  if(ov&&ov.has(k.id))f.push("Started before the pair's previous interview ended");
  return f;}
function kpcQuality(r){const en=S.w.filter(w=>w.role==="enum"),K=S.k.filter(k=>k.r===r),ov=kOver(K),n=x=>"<td class='n'>"+x+"</td>",mm=x=>x==null?"–":Math.round(x);
  const rows=en.map(w=>{const mine=K.filter(k=>k.by===w.id),done=mine.filter(k=>k.st==="done"),du=done.map(kDur).filter(x=>x!=null),fl=done.filter(k=>kFlags(k,ov).length).length,
      todo=S.ks.filter(s=>s.r===r&&s.enumId===w.id&&!kDone(s)).length,raw=done.flatMap(k=>k.bp.raw?k.bp.raw.flat():[]),zero=raw.length>=30?pct(raw.filter(x=>x%10===0).length,raw.length):null,
      days={};done.forEach(k=>days[k.d]=(days[k.d]||0)+1);
    return "<tr><td>"+esc(w.name)+"</td>"+n("<b>"+done.length+"</b>")+n(mine.length-done.length)+n(todo)+n(mm(du.length?Math.min(...du):null))+n(mm(du.length?du.reduce((a,b)=>a+b,0)/du.length:null))+n(mm(du.length?Math.max(...du):null))+
      n(done.length?Math.max(...Object.values(days)):"–")+n(fl?"<b>"+fl+"</b> ("+pct(fl,done.length)+"%)":"0")+n(zero==null?'<span class="muted">too few</span>':zero>30?"<b>"+zero+"%</b>":zero+"%")+"</tr>";});
  return '<div class="card"><h3>By pair, '+esc(KRL(r))+"</h3>"+tbl(["Pair","#Done","#Refused","#To do","#Shortest (min)","#Average (min)","#Longest (min)","#Most in one day","#Flagged interviews","#Readings ending in 0"],rows)+
    '<p class="small muted">Times run from consent to saving. The full interview takes about 30 to 35 minutes. An interview is flagged when it took under '+KQT.mins+" minutes; when a section of "+KQT.minQ+" or more questions averaged under "+KQT.perQ+" seconds a question (too fast to read the question and hear the answer); when the three blood pressure readings and the waist took under "+KQT.kSec/60+" minutes (the readings are 3 minutes apart); when all 12 statements got the same answer; when the three readings were identical; or when an interview started before the same pair's previous one ended. One flag can have an innocent cause, such as a respondent who answers quickly. Several flags on one pair call for a supervised re-interview of a few of its households.</p></div>";}

/* ---------- a filled interview ---------- */
function kAns(Q,v){if(v==null)return"";if(Q[3]==="num")return esc(v);if(Q[3]==="tm")return (+v.h||0)+" h "+(+v.m||0)+" min";
  const lab=c=>{const o=Q[4].find(x=>x[0]===c);return o?o[1]:c;};return esc(Q[3]==="mul"?(v||[]).map(lab).join("; "):lab(v));}
const kWho=k=>{const s=S.ks.find(x=>x.id===k.s)||{};return{name:(IX.p[k.p]||{}).name||s.nm||"(name not on this tablet)",no:(IX.hh[k.hh]||{}).no||s.no||"?"};};
function kView(k){const p=kWho(k),h=p,w=IX.w[k.by]||{name:k.by},f=kFlags(k,kOver(S.k.filter(x=>x.r===k.r)));
  let o='<div class="row noprint"><button class="link" data-kv="">‹ All interviews</button></div><h1>'+esc(p.name)+' <span class="muted small">'+(k.sex==="F"?"woman":"man")+", "+(k.age||"")+" years</span></h1>"+
    '<p class="muted">'+esc(KRL(k.r))+" · household "+esc(h.no)+" · "+esc(w.name)+" · "+fmtD(k.d)+(k.t?" · "+kClock(k.t.a)+" to "+kClock(k.t.b)+" ("+Math.round(kDur(k))+" min)":"")+"</p>";
  if(k.st!=="done")return o+'<div class="note">Refused the interview.</div>';
  o+=f.length?'<div class="note warn"><b>Flags:</b> '+f.map(esc).join("; ")+"</div>":'<div class="note good">No flags.</div>';
  for(const [c,name] of KSEC){const sec=k.t&&k.t.sec[c]!=null?' <span class="muted small">'+(k.t.sec[c]>=60?Math.floor(k.t.sec[c]/60)+" min "+(k.t.sec[c]%60)+" s":k.t.sec[c]+" s")+"</span>":"";
    if(c==="K"){const b=k.bp;o+='<div class="card"><h3>K. Measurements'+sec+"</h3><p>"+(b.cz?"Census readings used: average "+b.s+"/"+b.di:"Readings "+(b.raw||[]).map(r=>r[0]+"/"+r[1]).join(", ")+"; average of 2 and 3: <b>"+b.s+"/"+b.di+"</b>")+". Waist "+(k.waist||"–")+" cm.</p></div>";continue;}
    const L=KQ.filter(Q=>Q[1]===c&&k.a[Q[0]]!=null);if(!L.length)continue;
    o+='<div class="card"><h3>'+c+". "+esc(name)+sec+"</h3>"+tbl(["","Question","Answer"],L.map(Q=>"<tr><td class='muted'>"+Q[0]+"</td><td>"+esc(Q[2].replace("[condition]",kCond(k.a)))+"</td><td><b>"+kAns(Q,k.a[Q[0]])+"</b></td></tr>"))+"</div>";}
  return o;}

/* ---------- the KPC survey tab ---------- */
function vKpcAdmin(){
  if(UI.kv==="form")return '<div class="row noprint"><button class="link" data-kv="">‹ KPC survey</button></div>'+kForm();
  if(UI.kv){const k=S.k.find(x=>x.id===UI.kv);if(k)return kView(k);UI.kv=null;}
  const rs=["base","r1","r2","r3","r4"].filter(r=>S.ks.some(s=>s.r===r));
  let o="<h1>KPC survey</h1><p class='muted'>The interviews done by the Enumerator pairs, and a check on the quality of each pair's work. The Administrator sees the results on the Reports page and sets the sample and the dates in Settings."+(live()?"":" Example data.")+"</p>"+
    '<div class="row"><button data-kv="form">View the questionnaire</button><button data-kv="form" data-kp2="1">Print the blank form</button></div>';
  if(!rs.length)return o+'<div class="note">No interview has been assigned yet.</div>';
  const r=rs.includes(UI.kr)?UI.kr:rs[rs.length-1];
  o+='<div class="seg" style="margin-block:10px">'+rs.map(x=>'<button data-kr="'+x+'" class="'+(x===r?"on":"")+'">'+KRL(x)+"</button>").join("")+"</div>"+kpcQuality(r);
  const K=S.k.filter(k=>k.r===r),ov=kOver(K),en=S.w.filter(w=>w.role==="enum"),pr=UI.kpr||"",fo=UI.kfo!==false;
  let L=K.filter(k=>!pr||k.by===pr).map(k=>({k,f:kFlags(k,ov)}));if(fo)L=L.filter(x=>x.f.length);
  L.sort((x,y)=>(y.k.d>x.k.d?1:y.k.d<x.k.d?-1:0)||((y.k.t||{}).a||0)-((x.k.t||{}).a||0));
  o+='<div class="card"><h3>Interviews</h3><div class="row"><select data-kpr="1"><option value="">All pairs</option>'+en.map(w=>'<option value="'+w.id+'"'+(w.id===pr?" selected":"")+">"+esc(w.name)+"</option>").join("")+"</select>"+
    '<div class="seg"><button data-kfo="1" class="'+(fo?"on":"")+'">Flagged only</button><button data-kfo="0" class="'+(fo?"":"on")+'">All</button></div></div>';
  o+=L.length?tbl(["Date","Time","Pair","Respondent","#Minutes","Flags",""],L.slice(0,200).map(({k,f})=>"<tr><td>"+fmtD(k.d)+"</td><td>"+(k.t?kClock(k.t.a):"")+"</td><td>"+esc((IX.w[k.by]||{}).name||k.by)+"</td><td>"+esc(kWho(k).name)+(k.st==="ref"?' <span class="muted">refused</span>':"")+"</td><td class='n'>"+(kDur(k)!=null?Math.round(kDur(k)):"")+"</td><td class='small'>"+f.map(esc).join("; ")+'</td><td><button class="link" data-kv="'+k.id+'">View</button></td></tr>'))+(L.length>200?'<p class="small muted">The first 200 of '+L.length+". Choose a pair to see fewer.</p>":""):'<p class="muted">'+(fo?"No flagged interview.":"No interview yet.")+"</p>";
  return o+"</div>";}

document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.kprint){window.print();return;}
  if(d.kv!==undefined){UI.kv=d.kv||null;render();if(d.kp2)setTimeout(()=>window.print(),300);return;}
  if(d.kr){UI.kr=d.kr;UI.keep=true;return render();}
  if(d.kfo){UI.kfo=d.kfo==="1";UI.keep=true;return render();}});
document.addEventListener("change",e=>{const d=e.target.dataset;if(d.kpr){UI.kpr=e.target.value;UI.keep=true;render();}});

/* ---------- example timings ---------- */
function kpcSeedT(){const R=rng(1128),per={B:30,C:70,S:15,D:25,E:35,F:30,G:25,H:25,I:40},slot={},pace={e1:1.05,e2:1.15,e3:.95};
  const L=S.k.filter(k=>k.st==="done").sort((x,y)=>x.d<y.d?-1:x.d>y.d?1:0);let nf=0;   // nf counts the hurried interviews, so that their faults differ: not every one has the same three
  for(const k of L){const fast=k.by==="e3"&&R()<.11,sec={},n=fast?nf++:0,ident=fast&&[1,0,1,0,0,1,1,0][n%8]===1,measFast=fast&&(ident||n%3!==1);
    for(const [c] of KSEC){if(c==="K")continue;const n=kNq(k,c);if(!n)continue;
      sec[c]=Math.round(n*(fast?(c==="S"?2.5+R():7+R()*7):per[c]*(pace[k.by]||1)*(.75+R()*.5)));}
    sec.K=k.bp.cz?Math.round(fast?40:70+R()*40):Math.round(measFast?150+R()*60:400+R()*120);
    if(fast&&R()<.5)for(const c in KRIGHT)k.a[c]="T";
    if(ident&&k.bp.raw){const s0=Math.round(k.bp.s/10)*10,d0=Math.round(k.bp.di/10)*10;k.bp.raw=[[s0,d0],[s0,d0],[s0,d0]];k.bp.s=s0;k.bp.di=d0;}
    const key=k.by+k.d,dur=Object.values(sec).reduce((a,b)=>a+b,0)*1000,a=slot[key]||Date.parse(k.d+"T09:00:00")+Math.floor(R()*40)*60000;
    k.t={a,b:a+dur,sec};slot[key]=a+dur+(10+Math.floor(R()*20))*60000;}
  // one interview logged while the pair's previous one was still under way
  const e3=L.filter(k=>k.by==="e3"&&k.r==="r1");for(let i=1;i<e3.length;i++)if(e3[i].d===e3[i-1].d){const dur=e3[i].t.b-e3[i].t.a;e3[i].t.a=e3[i-1].t.b-8*60000;e3[i].t.b=e3[i].t.a+dur;break;}}
