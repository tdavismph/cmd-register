/* ---------- Phone number, and consent to receive messages (build 0.51) ----------
   Asked of each adult who agrees to the census ("Yes"), and again at the first home visit of a person who has none on record.
   Two separate answers: (1) a phone number, with the person's permission to record it, and whose phone it is;
   (2) whether the person agrees to receive occasional messages from the project (text or recorded voice) and, if so,
   whether the messages may mention blood pressure or sugar disease, or must stay general because others may read them.
   The number is kept on the person's record as p.ph = {st:"own"|"sh"|"none"|"dec", n:"+233…", d, by}.
   The message answer is a consent line in p.con: {k:"msg", a:"y"|"n", hl:"h"|"g", d, t, by}, so that its history is kept with the other consent answers.
   Nothing is sent yet: this build only records the answers. A person who declined or stopped visits keeps no number on the
   tablets of the Leader Neighbor and the Trainer, because the server sends them the name and consent lines only (server/update-0.47.sql).
   window.PHASK=false turns the questions off (used by the training lessons written before this build). */
const PHST={own:"Own phone",sh:"Shared phone (family or neighbour)",none:"No phone",dec:"Prefers not to give a number"};
const MSGA={y:"Yes, send messages",n:"No messages"};
const MSGH={h:"Messages may mention blood pressure or sugar",g:"Keep messages general"};
const PHPREF={t:"Text message",v:"Phone call",e:"Either"};   // build 0.52: how the person prefers to be contacted, and in which language
const PHLANG=["English","Twi","Ga","Ewe","Hausa","Other"];
const PHRULE={cc:"233",n:9,ex:"024 123 4567",txt:"A Ghana mobile number has 10 digits and starts with 0, for example 024 123 4567."};
const phOn=()=>window.PHASK!==false&&CFG.phone!==false;   // build 0.53: Settings → Ask for phone numbers (on unless switched off)
const phMsgQ=()=>typeof msgOn==="function"&&msgOn();      // the questions on messages, contact preference and language are asked only while Messages is on
/* a number typed in any usual way (spaces, dashes, 0…, 233…, +233…) is kept as +233 and nine digits; anything else is refused */
function phNorm(s){const t=String(s||"").replace(/[\s\-().]/g,"");if(!t)return null;const R=PHRULE;
  let m=t.match(new RegExp("^\\+?"+R.cc+"(\\d{"+R.n+"})$"))||t.match(new RegExp("^0(\\d{"+R.n+"})$"));return m?"+"+R.cc+m[1]:null;}
const phShow=n=>{if(!n)return"";const s=n.replace("+"+PHRULE.cc,"0");return s.slice(0,3)+" "+s.slice(3,6)+" "+s.slice(6);};
function msgState(p){let m=null;for(const e of p.con||[])if(e.k==="msg")m=e;return m;}
const phHas=p=>!!(p.ph&&p.ph.st);
/* may the project send this person a message now? A number, a Yes to messages, and still in contact (not declined, not stopped) */
function msgOk(p){const m=msgState(p),s=p.con?conState(p):null;return !!(p.ph&&p.ph.n&&m&&m.a==="y"&&alive(p)&&(!s||(s.contact&&!s.stop)));}
const phTxt=p=>{if(!phHas(p))return"Not asked yet";const x=p.ph;return x.n?phShow(x.n)+" ("+(x.st==="sh"?"shared":"own")+(x.pref?", prefers "+PHPREF[x.pref].toLowerCase():"")+(x.lang?", "+x.lang:"")+")":PHST[x.st];};
const msgTxt=p=>{const m=msgState(p);return !m?"Not asked yet":m.a==="y"?"Agreed"+(m.hl==="g"?", general wording only":", may mention blood pressure or sugar"):"Declined";};
/* what is missing in one set of answers: {phs, phn, msg, mh} */
function phMiss(a){if(!a.phs)return true;if(a.phs==="own"||a.phs==="sh"){if(!phNorm(a.phn))return true;if(!phMsgQ())return false;if(!a.pref||!a.plang)return true;if(!a.msg)return true;if(a.msg==="y"&&!a.mh)return true;}return false;}
/* the questions. seg and inp build the controls for the form at hand (the census form and the visit form keep their answers differently) */
function phQs(a,miss,seg2,inp){const num=a.phs==="own"||a.phs==="sh",bad=num&&a.phn&&!phNorm(a.phn);
  let o='<h3>Phone number</h3>'+say("May we write down a phone number where the project can reach you? It is kept private, with your health record. You may say no.")+
    q("The person's answer",seg2("phs",Object.entries(PHST),a.phs),miss(!a.phs),"Shared: a phone that a husband, wife, child or neighbour also uses.")+
    (num?q("Phone number",inp("phn",a.phn||"",PHRULE.ex),miss(!phNorm(a.phn)),PHRULE.txt)+(bad?'<p class="small" style="color:#a33">This does not look like a Ghana mobile number. Read it back to the person and check it.</p>':""):"");
  if(num&&phMsgQ())o+=q("How does the person prefer to be contacted?",seg2("pref",Object.entries(PHPREF),a.pref),miss(!a.pref))+q("Language for calls and messages",seg2("plang",PHLANG.map(x=>[x,x]),a.plang),miss(!a.plang));
  if(num&&phMsgQ()){o+='<h3>Messages</h3>'+say("From time to time the project may send a short text or a recorded voice message to this phone, for example to remind you of something you agreed with your volunteer, or of a visit to the clinic. It is free to receive. You may ask us to stop at any time. Would you like to receive these messages?")+
      q("The person's answer",seg2("msg",Object.entries(MSGA),a.msg),miss(!a.msg));
    if(a.msg==="y")o+=(a.phs==="sh"?'<div class="note">This phone is shared. Others may read the messages.</div>':"")+
      say("Other people sometimes read the messages on a phone. May the messages mention blood pressure or sugar disease, or should they be general, such as: \"Remember what you agreed with your neighbour\"?")+
      q("The person's answer",seg2("mh",Object.entries(MSGH),a.mh),miss(!a.mh),"If the person is unsure, choose Keep messages general.");}
  return o;}
/* saving: the number on the person's record, and the message answer as a consent line (only when it has changed) */
function phSave(p,a){if(!a||!a.phs)return;const num=a.phs==="own"||a.phs==="sh";
  p.ph=Object.assign({st:a.phs,n:num?phNorm(a.phn):null,d:TODAY,by:UI.who},num?{pref:a.pref,lang:a.plang}:{});
  if(!phMsgQ())return;
  const m=msgState(p),na=num?a.msg:"n",nh=na==="y"?a.mh:undefined;
  if(num||m){if(!m||m.a!==na||(m.hl||null)!==(nh||null))conSet(p,Object.assign({k:"msg",a:na},nh?{hl:nh}:{}));}}
/* the census: the questions inside the census form, kept on the adult's answers (path "ad.<i>.") */
function phCensus(F,a){if(!phOn()||a.cz!=="y")return"";const P="ad."+F.i+".";
  return '<div class="card" style="margin:12px 0">'+phQs(a,k=>F.tried&&k,(f,o,v)=>cseg(P+f,o,v),(f,v,ph)=>'<input data-ci="'+P+f+'" value="'+esc(v)+'" placeholder="'+esc(ph)+'" inputmode="tel" style="width:220px">')+"</div>";}
const phCensusMiss=a=>phOn()&&a.cz==="y"&&phMiss(a);
/* the first home visit: asked when the person agrees to visits or to group meetings and has no number on record */
const phVisitNeed=(F,p)=>phOn()&&(F.cva==="y"||F.cva==="g")&&!phHas(p);
function phVisit(F,p){if(!phOn()||!(F.cva==="y"||F.cva==="g"))return"";
  if(phHas(p))return '<p class="small muted">Phone on record: '+esc(phTxt(p))+". Messages: "+esc(msgTxt(p))+". To change these, use Phone and messages on the person's page.</p>";
  return phQs(F,k=>F.tried&&k,(f,o,v)=>seg(f,o,v),(f,v,ph)=>'<input data-cn="'+f+'" value="'+esc(v)+'" placeholder="'+esc(ph)+'" inputmode="tel" style="width:220px">');}
/* the person's page: the answers on record, and a button to change them */
const phMay=()=>["ln","lnt","prom","admin","clinic"].includes(me().role);
function phCard(p){if(!alive(p)||!conContact(p)||CFG.phone===false)return"";
  return '<div class="card"><div class="row"><h3 class="grow" style="margin:0">Phone and messages</h3>'+(phMay()?'<button data-act="phedit" data-id="'+p.id+'">'+(phHas(p)?"Change":"Ask now")+"</button>":"")+"</div>"+
    "<p>Phone: <b>"+esc(phTxt(p))+"</b><br>Messages: <b>"+esc(msgTxt(p))+"</b>"+(p.ph&&p.ph.d?'<br><span class="small muted">Recorded '+fmtD(p.ph.d)+(IX.w[p.ph.by]?" by "+esc(IX.w[p.ph.by].name):"")+"</span>":"")+"</p></div>";}
function vPh(){const F=UI.F,p=IX.p[F.pid];
  return '<button class="link" data-act="cancel">‹ Cancel</button><h1>Phone and messages: '+esc(p.name)+'</h1><div class="card">'+
    todo("Use this when the person gives a new number, has no phone any more, or changes the answer about messages. A person may stop the messages at any time.")+
    phQs(F,k=>F.tried&&k,(f,o,v)=>seg(f,o,v),(f,v,ph)=>'<input data-cn="'+f+'" value="'+esc(v)+'" placeholder="'+esc(ph)+'" inputmode="tel" style="width:220px">')+
    (F.tried&&phMiss(F)?'<div class="note bad">Please complete the items marked with *.</div>':"")+'<div class="row"><button class="pri tap" data-act="phsv">Save</button></div></div>';}
document.addEventListener("click",e=>{const el=e.target.closest("button");if(!el)return;const A=el.dataset.act,d=el.dataset;
  if(A==="phedit"){const p=IX.p[d.id],m=msgState(p);UI.pid=d.id;UI.F={pid:d.id,phs:null,phn:p.ph&&p.ph.n?phShow(p.ph.n):"",pref:null,plang:null,msg:null,mh:null,tried:false};UI.mode="ph";return render();}
  if(A==="phsv"){const F=UI.F;if(phMiss(F)){F.tried=true;UI.keep=true;return render();}const p=IX.p[F.pid];phSave(p,F);
    UI.note=["Saved. Phone: "+phTxt(p)+". Messages: "+msgTxt(p)+".","good"];UI.F=null;UI.mode="person";return render();}});
/* reports: how many people a message could reach */
function phRep(ids){if(CFG.phone===false)return"";const P=S.p.filter(p=>ids.has((IX.hh[p.hh]||{}).ln)&&alive(p)&&conContact(p)&&(inCare(p)||atRisk(p)||phHas(p)));if(!P.length)return"";
  const pat=P.filter(p=>inCare(p)),c=(L,f)=>L.filter(f).length,row=(t,f)=>"<tr><td>"+t+"</td><td class='n'>"+c(pat,f)+"</td><td class='n'>"+c(P,f)+"</td></tr>";
  return '<div class="card"><h3>Phone numbers and messages</h3><p class="small muted">People still in contact with the project. Patients are those with hypertension or diabetes.</p>'+
    tbl(["","Patients","All followed"],[row("Asked about a phone",phHas),row("Number recorded",p=>!!(p.ph&&p.ph.n)),row("of which a shared phone",p=>!!(p.ph&&p.ph.n&&p.ph.st==="sh")),row("No phone",p=>!!(p.ph&&p.ph.st==="none")),row("Preferred not to give a number",p=>!!(p.ph&&p.ph.st==="dec")),
    ].concat(phMsgQ()?[row("Agreed to messages",msgOk),row("of which general wording only",p=>msgOk(p)&&msgState(p).hl==="g"),row("Declined messages",p=>{const m=msgState(p);return !!(m&&m.a==="n"&&p.ph&&p.ph.n);})]:[]))+"</div>";}
/* example data: numbers and answers for most adults already followed, so that the person pages and the report have something to show */
function phExample(){let i=0;for(const p of S.p){if(!alive(p)||!(inCare(p)||atRisk(p))||!conContact(p))continue;i++;const r=(i*37)%100,d=(p.bp[0]&&p.bp[0].d)||CFG.census||TODAY,by=(IX.hh[p.hh]||{}).ln;
  if(r<9){p.ph={st:"none",n:null,d,by};continue;}if(r<13){p.ph={st:"dec",n:null,d,by};continue;}
  const n="+233"+["24","54","55","20","50","27","57","26"][i%8]+String(1000000+((i*7919)%9000000)).slice(-7);p.ph={st:r<36?"sh":"own",n,d,by,pref:["t","v","e"][i%3],lang:PHLANG[[0,1,1,1,2,3,4][i%7]]};
  p.con=(p.con||[]).concat([{k:"msg",a:r<84?"y":"n",hl:r<84?(r<36||r%3===0?"g":"h"):undefined,d,by,t:2}].map(e=>{if(!e.hl)delete e.hl;return e;}));}}
/* build 0.54: catching up. A person who gave a number while Messages was off was never asked about messages. Once Messages is on, the next
   home visit (not an emergency) shows a short card asking it. The answers are optional: left empty, the card comes back at the next visit. */
const phCatch=p=>phOn()&&phMsgQ()&&!!(p.ph&&p.ph.n)&&!msgState(p)&&conContact(p)&&alive(p);
function phCatchCard(F,p){if(!phCatch(p))return"";const pr=!p.ph.pref,lg=!p.ph.lang;
  return '<div class="card"><h3>Messages: not asked yet</h3><p class="small muted">'+esc(p.name)+' gave a phone number before the project began sending messages, so was never asked about them. Ask now. If there is no time today, leave these empty: they will come back at the next visit.</p>'+
    say("From time to time the project may send a short text or a recorded voice message to your phone, for example to remind you of something you agreed with me, or of a visit to the clinic. It is free to receive. You may ask us to stop at any time. Would you like to receive these messages?")+
    q("The person's answer",seg("msg",Object.entries(MSGA),F.msg))+
    (F.msg==="y"?(p.ph.st==="sh"?'<div class="note">This phone is shared. Others may read the messages.</div>':"")+say("Other people sometimes read the messages on a phone. May the messages mention blood pressure or sugar disease, or should they be general?")+q("The person's answer",seg("mh",Object.entries(MSGH),F.mh),F.tried&&!F.mh,"If the person is unsure, choose Keep messages general."):"")+
    (F.msg&&pr?q("How does the person prefer to be contacted?",seg("pref",Object.entries(PHPREF),F.pref)):"")+(F.msg&&lg?q("Language for calls and messages",seg("plang",PHLANG.map(x=>[x,x]),F.plang)):"")+"</div>";}
function phCatchSave(F,p){if(!phCatch(p)||!F.msg||(F.msg==="y"&&!F.mh))return;if(F.pref&&!p.ph.pref)p.ph.pref=F.pref;if(F.plang&&!p.ph.lang)p.ph.lang=F.plang;
  conSet(p,Object.assign({k:"msg",a:F.msg},F.msg==="y"?{hl:F.mh}:{}));}
