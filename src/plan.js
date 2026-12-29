/* ---------- build 0.66: three small behaviour-change additions to the home visit ----------
   1. A routine-linked medicine plan (Step 5, and the follow-up question in Step 3). Kept on the person: p.mplan={d,n,a:[...],pl,by}.
      The visit that makes or changes it carries v.mp={k:"new"|"adj",n,a,pl}; the visit that asks whether it worked carries v.mpw="y"|"p"|"n".
   2. The person's own blood pressure chart, drawn under the reading: dots, the target line and a grey band for the usual range.
      The Register writes the sentence the Leader Neighbor says. The visit carries v.ch="same"|"down"|"up"|"x" (x: chart shown, no sentence).
   3. One positive line about the Care Group area, shown after the "every day?" answer. The server works out which line applies
      (server/update-0.66.sql, cmd_norm); the example data works it out here. The visit carries v.norm="most"|"more" when the line showed.
   None of the three shows in a visit with a warning sign or an emergency or prompt reading (plQuiet).
   Every threshold and every sentence below is a draft for clinical review. */
const CHART0={band:15},NORM0={on:true,ab:false,abFrom:null};
const CHARTMIN=3,CHARTDOTS=6,CHARTBASE=6;                 // earlier readings needed to draw the band; dots shown; readings kept in the usual range
const NORMR={most:60,rise:5,min:20,days:90};              // the same four numbers are in server/update-0.66.sql
const chartCfg=()=>CFG.chart&&CFG.chart.band>0?CFG.chart:(CFG.chart=Object.assign({},CHART0));
const normCfg=()=>CFG.norm&&typeof CFG.norm==="object"?CFG.norm:(CFG.norm=Object.assign({},NORM0));
const plQuiet=(F,st)=>!st.em&&!wSigns(F).length&&!(st.dec&&(st.dec.urg===1||st.dec.urg===2));
const onMedP=p=>(p.meds||[]).length>0||!!(p.htn.dx&&p.htn.rx)||!!(p.dm.dx&&p.dm.rx);
const onMedF=(p,F)=>onMedP(p)||F.med==="y";
const segT=(f,opts,val)=>'<div class="seg">'+opts.map(o=>'<button data-f="'+f+'" data-v="'+esc(o)+'" class="'+(val===o?"on":"")+'">'+pT(o)+"</button>").join("")+"</div>";

/* ----- 1. the medicine plan ----- */
const MPOTHER="Other";
const MPANCH={m:["After morning prayer","After brushing teeth in the morning","With breakfast"],d:["With the midday meal"],e:["With the evening meal","After evening prayer","Before bed"]};
const MPSLOT={1:[["a","The dose"]],2:[["m","Morning dose"],["e","Evening dose"]],3:[["m","Morning dose"],["d","Midday dose"],["e","Evening dose"]]};
const MPPLACE=["Beside the toothbrush","Beside the bed","Where the family eats","With the prayer book or prayer mat","In a bag carried every day"];
const MPQ=["What do you already do every day at about the time you take your medicine?","Where will the medicine be kept, so that you see it at that time?","Did this work on most days?"];
const mpOpts=k=>(k==="a"?MPANCH.m.concat(MPANCH.d,MPANCH.e):MPANCH[k]).concat([MPOTHER]);
const mpSlots=F=>MPSLOT[F.mpN]||[];
const mpVal=(F,f,o,opts)=>{const v=F[f];if(!v||!opts.includes(v))return null;if(v!==MPOTHER)return v;const t=String(F[o]||"").replace(/\s+/g," ").trim().slice(0,60);return t||null;};
const mpRead=F=>{const S_=mpSlots(F);if(!S_.length)return null;const a=S_.map((s,i)=>mpVal(F,"mpA"+i,"mpO"+i,mpOpts(s[0]))),pl=mpVal(F,"mpP","mpPo",MPPLACE.concat([MPOTHER]));return a.every(Boolean)&&pl?{n:+F.mpN,a,pl}:null;};
const mpTouched=F=>!!(F.mpN||F.mpP||[0,1,2].some(i=>F["mpA"+i]));
const mpShow=(F,st,p)=>F.kind!=="prom"&&st.care&&onMedF(p,F)&&plQuiet(F,st);
const mpOpen=(F,p)=>!p.mplan||F.med==="n"||F.mpw==="p"||F.mpw==="n"||!!F.mpEdit;
const mpMiss=(F,st,p)=>mpShow(F,st,p)&&mpOpen(F,p)&&mpTouched(F)&&!mpRead(F);
const mpSame=(a,b)=>!!a&&!!b&&a.n===b.n&&a.pl===b.pl&&a.a.join("|")===b.a.join("|");
const mpTxt=pl=>(pl.n===1?"Once a day":pl.n===2?"Twice a day":"Three times a day")+": "+pl.a.map(x=>x.charAt(0).toLowerCase()+x.slice(1)).join("; ")+". Kept: "+pl.pl.charAt(0).toLowerCase()+pl.pl.slice(1)+".";
/* the form starts from the saved plan, so that adjusting it takes a few taps */
function mpStart(F,p){Object.assign(F,{mpN:null,mpA0:null,mpA1:null,mpA2:null,mpO0:"",mpO1:"",mpO2:"",mpP:null,mpPo:"",mpw:null,mpEdit:false});const pl=p.mplan;if(!pl)return;
  F.mpN=String(pl.n);(MPSLOT[pl.n]||[]).forEach((s,i)=>{const v=pl.a[i];if(mpOpts(s[0]).includes(v)&&v!==MPOTHER)F["mpA"+i]=v;else{F["mpA"+i]=MPOTHER;F["mpO"+i]=v||"";}});
  if(MPPLACE.includes(pl.pl))F.mpP=pl.pl;else{F.mpP=MPOTHER;F.mpPo=pl.pl||"";}}
/* Step 3: the saved plan, and whether it worked */
function mpAsk(F,st,p,self){const pl=p.mplan;if(!pl||pl.d>=TODAY||!mpShow(F,st,p))return"";
  return q(self?"My routine for the medicine, agreed on "+fmtD(pl.d)+". Did this work on most days?":"The routine agreed on "+fmtD(pl.d)+". Ask: \""+MPQ[2]+"\"",'<p style="margin:2px 0 8px">'+esc(mpTxt(pl))+"</p>"+(self?"":'<p class="small" style="margin:0 0 6px">'+pT(MPQ[2])+"</p>")+seg("mpw",[["y","Yes"],["p","Partly"],["n","No"]],F.mpw),false,"");}
/* Step 5 (or its own card in a Leader Neighbor's own check): make the plan, or change it */
function mpCard(F,st,p,self){if(!mpShow(F,st,p))return"";const pl=p.mplan,open=mpOpen(F,p),bad=F.tried&&mpMiss(F,st,p);
  let o='<div id="mpcard" class="q'+(bad?" miss":"")+'" style="border-top:1px solid var(--line,#d9e1e5);margin-top:12px;padding-top:10px"><label class="t">'+(self?"My routine for the medicine":"A routine for the medicine")+' <span class="small muted" style="font-weight:400">Draft for clinical review.</span></label>';
  if(!open)return o+'<p style="margin:4px 0 8px">'+esc(mpTxt(pl))+' <span class="small muted">Agreed on '+fmtD(pl.d)+'.</span></p><div class="row"><button data-f="mpEdit" data-v="1">Change the routine</button></div></div>';
  o+='<p class="small muted">'+(self?"Link each dose to something I already do every day, and keep the medicine where I will see it then.":(pl?(F.med==="n"?"Doses are being missed, so go through the routine again. ":"The routine did not work well, so adjust it together. "):"")+"Link each dose to something the person already does every day, and keep the medicine where it will be seen then.")+" Keep to the times the clinic gave. If the label says to take it with food, choose a meal. "+(self?"Optional.":"Optional: leave it empty if the person does not want to plan today.")+"</p>"+
     (self?"":'<p class="small" style="margin:0 0 4px"><b>Ask:</b> '+pT(MPQ[0])+"</p>")+
     '<p class="small" style="margin:6px 0 2px">How many times a day is the medicine taken?</p>'+seg("mpN",[["1","Once"],["2","Twice"],["3","Three times"]],F.mpN);
  mpSlots(F).forEach((s,i)=>{o+='<p class="small" style="margin:10px 0 2px"><b>'+s[1]+"</b></p>"+segT("mpA"+i,mpOpts(s[0]),F["mpA"+i])+(F["mpA"+i]===MPOTHER?'<input data-t="mpO'+i+'" maxlength="60" value="'+esc(F["mpO"+i]||"")+'" placeholder="In the person\'s words" style="width:100%;margin-top:6px">':"");});
  if(F.mpN)o+='<p class="small" style="margin:10px 0 2px">'+(self?"<b>Where I keep the medicine</b>":"<b>Ask:</b> "+pT(MPQ[1]))+"</p>"+segT("mpP",MPPLACE.concat([MPOTHER]),F.mpP)+(F.mpP===MPOTHER?'<input data-t="mpPo" maxlength="60" value="'+esc(F.mpPo||"")+'" placeholder="The place, in the person\'s words" style="width:100%;margin-top:6px">':"");
  if(bad)o+='<p class="small" style="color:var(--bad,#b3261e);margin-top:8px">* Finish the routine, or tap the number of doses again to clear it.</p>';
  return o+"</div>";}
/* on Save: v and p are the visit and the person */
function mpSave(F,st,p,v){if(!mpShow(F,st,p))return;v.onmed=1;if(p.mplan&&p.mplan.d<TODAY&&F.mpw)v.mpw=F.mpw;
  if(!mpOpen(F,p))return;v.mpo=1;const pl=mpRead(F);if(!pl||mpSame(pl,p.mplan))return;
  v.mp={k:p.mplan?"adj":"new",n:pl.n,a:pl.a,pl:pl.pl};p.mplan={d:TODAY,n:pl.n,a:pl.a,pl:pl.pl,by:UI.who};}
const mpPerson=p=>p.mplan?'<div class="card"><h3>Routine for the medicine</h3><p style="margin:0">'+esc(mpTxt(p.mplan))+' <span class="small muted">Agreed on '+fmtD(p.mplan.d)+".</span></p></div>":"";

/* ----- 2. the person's own blood pressure chart ----- */
/* One reading a day (the last of the day), oldest first, before today. */
function chartDays(p,on){const by={};for(const r of p.bp)if(r.d<on&&r.s>0)by[r.d]=r;return Object.keys(by).sort().map(d=>by[d]);}
/* Walks through the readings in order. The usual range is the average of the readings that fell inside it (the last CHARTBASE of them),
   plus or minus the band. A change counts only when two readings in a row fall outside on the same side; the two then start a new usual range.
   Returns null until there are CHARTMIN earlier readings. k: "same", "down" or "up" for today's reading; one: today is outside, for the first time. */
function chartState(p,today,on){on=on||TODAY;const E=chartDays(p,on),B=chartCfg().band;if(E.length<CHARTMIN||!today||!(today.s>0))return null;
  let base=E.slice(0,CHARTMIN).map(r=>r.s),run=null,k="same",one=false,mean=0;const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,seq=E.slice(CHARTMIN).concat([{s:today.s,di:today.di,d:on,t:1}]);
  for(const r of seq){mean=avg(base);const side=r.s>mean+B?1:r.s<mean-B?-1:0;k="same";one=false;
    if(!side){base.push(r.s);if(base.length>CHARTBASE)base.shift();run=null;}
    else if(run&&run.side===side){k=side>0?"up":"down";base=[run.s,r.s];run=null;}
    else{run={side,s:r.s};one=true;}}
  return{k,one,lo:Math.round(mean-B),hi:Math.round(mean+B),pts:E.concat([{s:today.s,di:today.di,d:on,t:1}]).slice(-CHARTDOTS)};}
const CHSAY={same:"Your blood pressure is about the same as it has usually been.",down:"Your blood pressure has come down. It has been lower at two visits in a row.",up:"Your blood pressure has gone up. It has been higher at two visits in a row.",one:"One reading alone does not show a change. We will look again at the next visit."};
const CHSELF={same:"My blood pressure is about the same as it has usually been.",down:"My blood pressure has come down. It has been lower at two checks in a row.",up:"My blood pressure has gone up. It has been higher at two checks in a row.",one:"One reading alone does not show a change. I will look again at my next check."};
const chTgt=()=>CFG.bp.hi;
/* the sentence is left out when the visit refers the person, or today's reading is at or above the target */
const chSay=(st)=>!(st.dec&&st.dec.refer)&&st.a.s<chTgt()[0]&&st.a.di<chTgt()[1];
function chartSvg(c){const W=320,H=168,L=34,R=10,T=20,Bm=30,tg=chTgt()[0],ys=c.pts.map(r=>r.s).concat([c.lo,c.hi,tg]),lo=Math.floor((Math.min(...ys)-8)/10)*10,hi=Math.ceil((Math.max(...ys)+10)/10)*10;
  const y=v=>T+(H-T-Bm)*(hi-v)/(hi-lo),n=c.pts.length,x=i=>L+(W-L-R)*(n===1?.5:(i+.5)/n),mo=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  let o='<svg viewBox="0 0 '+W+" "+H+'" role="img" aria-label="Blood pressure at the last '+n+' readings" style="width:100%;max-width:520px;height:auto;display:block"><rect x="'+L+'" y="'+y(c.hi).toFixed(1)+'" width="'+(W-L-R)+'" height="'+(y(c.lo)-y(c.hi)).toFixed(1)+'" fill="#e3e6e8"/>';
  for(let g=lo;g<=hi;g+=20)o+='<text x="'+(L-5)+'" y="'+(y(g)+4).toFixed(1)+'" font-size="10" text-anchor="end" fill="#5b6b76">'+g+"</text>";
  o+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(tg).toFixed(1)+'" y2="'+y(tg).toFixed(1)+'" stroke="#1d2a33" stroke-width="1" stroke-dasharray="5 4"/><text x="'+(W-R)+'" y="'+(y(tg)-4).toFixed(1)+'" font-size="10" text-anchor="end" fill="#1d2a33">below '+tg+"</text>";
  o+='<polyline fill="none" stroke="#7d8b94" stroke-width="1" points="'+c.pts.map((r,i)=>x(i).toFixed(1)+","+y(r.s).toFixed(1)).join(" ")+'"/>';
  c.pts.forEach((r,i)=>{o+='<circle cx="'+x(i).toFixed(1)+'" cy="'+y(r.s).toFixed(1)+'" r="'+(r.t?6:4.5)+'" fill="'+(r.t?"#1c6aa8":"#1d2a33")+'"/><text x="'+x(i).toFixed(1)+'" y="'+(y(r.s)-9).toFixed(1)+'" font-size="'+(r.t?11:10)+'" font-weight="'+(r.t?700:400)+'" text-anchor="middle" fill="#1d2a33">'+r.s+(r.di?"/"+r.di:"")+'</text><text x="'+x(i).toFixed(1)+'" y="'+(H-12)+'" font-size="10" text-anchor="middle" fill="#5b6b76">'+(r.t?"Today":+r.d.slice(8,10)+" "+mo[+r.d.slice(5,7)-1])+"</text>";});
  return o+"</svg>";}
function chartCard(F,st,p){if(F.kind==="prom"||st.a.s==null||!plQuiet(F,st))return"";const c=chartState(p,st.a);if(!c)return"";const self=!!F.self,say=chSay(st),S_=self?CHSELF:CHSAY;
  return '<div class="card"><h3>'+(self?"My blood pressure over time":"Show the person: blood pressure over time")+"</h3>"+chartSvg(c)+'<p class="small muted" style="margin:2px 0 8px">Each dot is the upper number at one visit. The grey band is the usual range for '+(self?"me":"this person")+" ("+c.lo+" to "+c.hi+"). The dashed line is the target. Draft for clinical review.</p>"+
    (say?'<div class="note'+(c.k==="down"?" good":c.k==="up"?" warn":"")+'">'+(self?"":"<b>Say:</b> ")+(self?esc(S_[c.k]):pT(S_[c.k]))+(c.one?" "+(self?esc(S_.one):pT(S_.one)):"")+"</div>":'<p class="small muted" style="margin:0">'+(self?"Follow what the Register says above about today's reading.":"Say what the Register says above about today's reading. The chart is for showing only.")+"</p>")+"</div>";}
const chartKey=(F,st,p)=>{if(F.kind==="prom"||st.a.s==null||!plQuiet(F,st))return null;const c=chartState(p,st.a);return c?(chSay(st)?c.k:"x"):null;};

/* ----- 3. the line about the area ----- */
const NORMSAY={most:"Most people in this area with high blood pressure or diabetes now take their medicine every day.",more:"More people in this area are taking their medicine every day than a few months ago."};
let NORM={at:null,areas:{}},NORMC={k:"",a:{}};
const normArm=h=>{let x=7;for(const c of String(h.id))x=(x*37+c.charCodeAt(0)+11)>>>0;return (x>>>3)%2?"n":"c";};   // a different split from the one used for messages (msgArm)
const normKeyOf=(n,y,pn,py)=>{if(n<NORMR.min)return null;const s=100*y/n;if(s>=NORMR.most)return"most";if(pn>=NORMR.min&&s-100*py/pn>=NORMR.rise)return"more";return null;};
/* worked out on the tablet: for the example data, and as a stand-in before the server has answered */
function normLocal(lnt){const key=S.v.length+"|"+TODAY;if(NORMC.k!==key)NORMC={k:key,a:{}};if(NORMC.a[lnt])return NORMC.a[lnt];
  const ln=new Set(S.w.filter(w=>w.role==="ln"&&w.lnt===lnt).map(w=>w.id)),calc=(from,to)=>{const last={};for(const v of S.v){if((v.med!=="y"&&v.med!=="n")||v.d<from||v.d>to)continue;const h=IX.hh[v.hh];if(!h||!ln.has(h.ln))continue;const p=IX.p[v.p];if(!p||!(v.onmed||v.med==="y"||onMedP(p)))continue;if(!last[v.p]||last[v.p].d<=v.d)last[v.p]=v;}
    const a=Object.values(last);return[a.length,a.filter(v=>v.med==="y").length];};
  const c=calc(addD(TODAY,-NORMR.days),TODAY),b=calc(addD(TODAY,-2*NORMR.days),addD(TODAY,-NORMR.days-1));
  return NORMC.a[lnt]={k:normKeyOf(c[0],c[1],b[0],b[1]),n:c[0],y:c[1],pn:b[0],py:b[1]};}
const normArea=lnt=>live()?NORM.areas[lnt]||null:normLocal(lnt);
const normLnt=p=>{const h=IX.hh[p.hh],w=h&&IX.w[h.ln];return w?(w.role==="lnt"?w.id:w.lnt):null;};
function normFor(F,st,p){const c=normCfg();if(!c.on||F.kind==="prom"||!st.care||!F.med||!onMedF(p,F)||!plQuiet(F,st))return null;if(c.ab&&normArm(IX.hh[p.hh])!=="n")return null;const a=normArea(normLnt(p));return a&&a.k?a.k:null;}
function normLine(F,st,p){const k=normFor(F,st,p);return k?'<div class="note good" id="normline">'+(F.self?"":"<b>Say:</b> ")+pT(NORMSAY[k])+' <span class="small muted">Draft for clinical review.</span></div>':"";}
async function normSync(){if(!live()||!L.auth||!L.auth.token)return;try{const r=await rpc("cmd_norm",{p_token:L.auth.token});if(r&&r.areas){NORM={at:r.at||null,areas:r.areas};try{if(IDB.db)IDB.set("norm",NORM);}catch(e){}}}catch(e){if(e.code==="offline"||e.code==="not_signed_in")throw e;}}   // absent until SQL update 0.66 has been run: then no line shows
async function normBoot(){try{const b=IDB.db?await IDB.get("norm"):null;if(b&&b.areas)NORM=b;}catch(e){}}

/* ----- the Translator's page for these lines ----- */
const PLTR=[...MPQ.map(s=>[s,"Question to ask"]),...mpOpts("a").map(s=>[s,"Routine for the medicine: when"]),...MPPLACE.map(s=>[s,"Routine for the medicine: where"]),...Object.values(CHSAY).map(s=>[s,"Blood pressure chart: sentence to say"]),...Object.values(NORMSAY).map(s=>[s,"Line about the area"])];
Object.assign(TRX.ha,{"What do you already do every day at about the time you take your medicine?":"Me kake yi kullum a daidai lokacin da kake shan maganinka?","Where will the medicine be kept, so that you see it at that time?":"A ina za a ajiye maganin, domin ka gan shi a wannan lokacin?","Did this work on most days?":"Shin wannan ya yi aiki a yawancin kwanaki?",
 "After morning prayer":"Bayan sallar asuba","After brushing teeth in the morning":"Bayan goge hakora da safe","With breakfast":"Tare da karin kumallo","With the midday meal":"Tare da abincin rana","With the evening meal":"Tare da abincin dare","After evening prayer":"Bayan sallar magariba","Before bed":"Kafin kwanciya barci","Other":"Wani abu dabam",
 "Beside the toothbrush":"Kusa da buroshin hakori","Beside the bed":"Kusa da gado","Where the family eats":"Inda iyali ke cin abinci","With the prayer book or prayer mat":"Tare da littafin addu'a ko tabarmar sallah","In a bag carried every day":"A cikin jakar da ake ɗauka kullum",
 "Your blood pressure is about the same as it has usually been.":"Hawan jininka kusan daidai yake da yadda ya saba.","Your blood pressure has come down. It has been lower at two visits in a row.":"Hawan jininka ya sauka. Ya yi ƙasa a ziyara biyu a jere.","Your blood pressure has gone up. It has been higher at two visits in a row.":"Hawan jininka ya ƙaru. Ya yi sama a ziyara biyu a jere.","One reading alone does not show a change. We will look again at the next visit.":"Awo ɗaya kaɗai ba ya nuna canji. Za mu sake dubawa a ziyara ta gaba.",
 "Most people in this area with high blood pressure or diabetes now take their medicine every day.":"Yawancin mutanen wannan yanki masu hawan jini ko ciwon sukari yanzu suna shan maganinsu kullum.","More people in this area are taking their medicine every day than a few months ago.":"Mutane da yawa a wannan yanki suna shan maganinsu kullum fiye da 'yan watannin da suka wuce."});
Object.assign(TRX.tw,{"What do you already do every day at about the time you take your medicine?":"Dɛn na woyɛ da biara wɔ bere a wonom wo aduru no mu?","Where will the medicine be kept, so that you see it at that time?":"Ɛhe na wode aduru no bɛto, sɛnea ɛbɛyɛ a wubehu wɔ saa bere no?","Did this work on most days?":"So eyi yɛɛ adwuma nna dodow no ara mu?",
 "After morning prayer":"Anɔpa mpaebɔ akyi","After brushing teeth in the morning":"Anɔpa a woatwitwiw wo se akyi","With breakfast":"Anɔpa aduan ho","With the midday meal":"Awia aduan ho","With the evening meal":"Anwummere aduan ho","After evening prayer":"Anwummere mpaebɔ akyi","Before bed":"Ansa na woakɔda","Other":"Foforo",
 "Beside the toothbrush":"Brɔɔs a wɔde twitwiw se no nkyɛn","Beside the bed":"Mpa no nkyɛn","Where the family eats":"Baabi a abusua no didi","With the prayer book or prayer mat":"Mpaebɔ nhoma anaa mpaebɔ kɛtɛ no ho","In a bag carried every day":"Kotoku a wode nam da biara mu",
 "Your blood pressure is about the same as it has usually been.":"Wo mogya mmoroso te sɛnea ɛtaa yɛ no ara.","Your blood pressure has come down. It has been lower at two visits in a row.":"Wo mogya mmoroso no aba fam. Aba fam nsrahwɛ abien a edi ntoatoaso mu.","Your blood pressure has gone up. It has been higher at two visits in a row.":"Wo mogya mmoroso no akɔ soro. Akɔ soro nsrahwɛ abien a edi ntoatoaso mu.","One reading alone does not show a change. We will look again at the next visit.":"Nhwehwɛmu baako nkutoo nkyerɛ sɛ biribi asesa. Yɛbɛsan ahwɛ bio nsrahwɛ a edi hɔ no mu.",
 "Most people in this area with high blood pressure or diabetes now take their medicine every day.":"Nnipa a wɔwɔ mpɔtam yi a wɔwɔ mogya mmoroso anaa asikreyare no mu dodow no ara nom wɔn aduru da biara seesei.","More people in this area are taking their medicine every day than a few months ago.":"Nnipa a wɔwɔ mpɔtam yi a wɔnom wɔn aduru da biara no adɔɔso sen abosome kakra a atwam no."});

/* ----- Settings (Administrator) ----- */
function plSettings(){const c=normCfg(),b=chartCfg().band,sw=(k,on)=>'<div class="seg"><button data-pls="'+k+'" data-v="1" class="'+(on?"on":"")+'">On</button><button data-pls="'+k+'" data-v="0" class="'+(on?"":"on")+'">Off</button></div>';
  return "<div class='card'><h3>Blood pressure chart and the line about the area</h3>"+
    '<div class="q"><label class="t">Usual range on the blood pressure chart: plus or minus (mmHg, upper number) '+inf("Usual range on the chart","After a reading, the home visit shows the person's last "+CHARTDOTS+" readings as dots, with a grey band for that person's usual range: the average of the earlier readings, plus or minus this number. A person's blood pressure differs from one visit to the next, so a single reading outside the band is not treated as a change.","The Register writes the sentence the Leader Neighbor says. It says the pressure has come down or gone up only when two visits in a row fall outside the band on the same side. The chart appears once the person has "+CHARTMIN+" earlier readings.","A narrower band reports changes sooner, and more of them will be chance. The default of 15 is a draft for clinical review.")+'</label><div class="row"><input type="number" inputmode="numeric" min="5" max="30" step="1" data-plband value="'+b+'" style="width:110px"><span class="small muted">5 to 30. The default is 15.</span></div></div>'+
    '<div class="q"><label class="t">Line about the area at the medicine step '+inf("Line about the area","When this is on, a person on medicine may hear one sentence after answering the question about taking the medicine every day. If "+NORMR.most+"% or more of the people on medicine in that Care Group area said yes at their latest visit: \"Most people in this area … now take their medicine every day.\" If fewer, but the share has risen by "+NORMR.rise+" points or more in three months: \"More people in this area are taking their medicine every day than a few months ago.\" Otherwise nothing shows.","No figure is ever shown, and nothing is said about people who do not take their medicine. An area needs "+NORMR.min+" or more people on medicine with a recent answer. The server works the share out, and each tablet uses the result from its last sync.","The shares rest on what people report, and hearing the line may make a person more likely to answer yes. Judge its effect by the readings and the clinic's records. The thresholds are a draft for clinical review.")+"</label>"+sw("on",c.on)+"</div>"+
    (c.on?'<div class="q"><label class="t">Compare: the line to half the households (A/B test) '+inf("A/B test of the line","When this is on, the households of every area are split into two halves by a fixed rule on the household number, so each stays in the same half and family members are together. Only one half hears the line. The split is a different one from the split used for messages, so the two comparisons do not overlap.","Reports then compares the halves on the latest blood pressure reading of the people on medicine. The reported answer about taking the medicine is shown too, but the line itself may change that answer.","If the results may be published, ethics approval is needed first.")+"</label>"+sw("ab",c.ab)+(c.ab&&c.abFrom?"<p class='small muted'>Comparing since "+fmtD(c.abFrom)+".</p>":"")+"</div>":"")+"</div>";}
document.addEventListener("click",e=>{const el=e.target.closest("[data-pls]");if(!el||me().role!=="admin")return;const c=normCfg(),k=el.dataset.pls,v=el.dataset.v==="1";if(k==="ab"&&v&&!c.ab)c.abFrom=TODAY;c[k]=v;UI.keep=true;render();});
document.addEventListener("change",e=>{const el=e.target;if(!el.dataset||el.dataset.plband===undefined||me().role!=="admin")return;const v=Math.round(+el.value);chartCfg().band=v>=5&&v<=30?v:CHART0.band;UI.keep=true;render();});
const plRules=row=>row("Blood pressure chart: the person's usual range (draft for clinical review)","average of the earlier readings, plus or minus "+chartCfg().band+" (upper number); shown from "+CHARTMIN+" earlier readings")+row("Blood pressure chart: a change is said","only when two visits in a row fall outside the usual range on the same side; never with a referral or a reading of "+CFG.bp.hi.join("/")+" or more")+row("Line about the area (draft for clinical review)",NORMR.most+"% or more taking the medicine every day, or a rise of "+NORMR.rise+" points in three months; "+NORMR.min+" or more people")+row("Routine for the medicine","offered when there is none, when doses are missed, and when the last routine worked partly or not at all");

/* ----- Reports ----- */
function plReport(ids){const inS=v=>{const h=IX.hh[v.hh];return h&&ids.has(h.ln);},V=S.v.filter(v=>v.kind!=="prom"&&v.kind!=="census"&&inS(v)),P=S.p.filter(p=>{const h=IX.hh[p.hh];return h&&ids.has(h.ln)&&alive(p)&&isPatient(p)&&onMedP(p);});
  const mp=V.filter(v=>v.mp),nw=mp.filter(v=>v.mp.k==="new").length,w=V.filter(v=>v.mpw),wy=w.filter(v=>v.mpw==="y").length,wp=w.filter(v=>v.mpw==="p").length,ch=V.filter(v=>v.ch),nm=V.filter(v=>v.norm),c=normCfg();
  let o='<div class="card"><h3>Routines for the medicine, the blood pressure chart and the line about the area</h3><div class="tblwrap"><table>'+barHead+bar("People on medicine with a routine agreed",P.filter(p=>p.mplan).length,P.length,0,"A daily routine and a place for the medicine")+bar("Routines reported as working on most days",wy,w.length,0,"Answer at the visit after the routine was agreed or changed. Partly: "+wp+". No: "+(w.length-wy-wp))+"</table></div>"+
    tbl(["Measure","#Count"],[["Routines agreed for the first time",nw],["Routines changed",mp.length-nw],["Visits where the blood pressure chart was shown",ch.length],["… the Register said: about the same",ch.filter(v=>v.ch==="same").length],["… has come down",ch.filter(v=>v.ch==="down").length],["… has gone up",ch.filter(v=>v.ch==="up").length],["… chart shown with no sentence (referral, or reading at or above the target)",ch.filter(v=>v.ch==="x").length],["Visits where the line about the area was said: \"Most people …\"",nm.filter(v=>v.norm==="most").length],["Visits where the line about the area was said: \"More people …\"",nm.filter(v=>v.norm==="more").length]].map(r=>"<tr><td>"+r[0]+"</td><td class='n'>"+r[1]+"</td></tr>"));
  if(["admin","prom","lnt","clinic"].includes(me().role)){const ts=[...new Set([...ids].map(i=>IX.w[i]&&IX.w[i].lnt).filter(Boolean))].map(t=>IX.w[t]).filter(Boolean).sort((a,b)=>(a.cg||0)-(b.cg||0));
    if(ts.length)o+="<h3 style='margin-top:14px'>The line about the area, by Care Group</h3>"+tbl(["Care Group","#On medicine with a recent answer","#Taking it every day","#Three months earlier","Line said now"],ts.map(t=>{const a=normArea(t.id);return "<tr><td>Care Group "+(t.cg||"")+'<div class="small muted">'+esc(t.name)+"</div></td><td class='n'>"+(a&&a.n!=null?a.n:"–")+"</td><td class='n'>"+(a&&a.n?pct(a.y,a.n)+"%":"–")+"</td><td class='n'>"+(a&&a.pn?pct(a.py,a.pn)+"%":"–")+"</td><td>"+(!c.on?"Switched off":a&&a.k?(a.k==="most"?"Most people …":"More people …"):a&&a.n!=null&&a.n<NORMR.min?"None: fewer than "+NORMR.min+" people":a?"None":"No result from the server yet")+"</td></tr>";}))+"<p class='small muted'>These figures are for staff. A person on medicine hears only the sentence, never a figure."+(live()&&NORM.at?" Worked out by the server on "+fmtD(String(NORM.at).slice(0,10))+".":"")+"</p>";}
  if(c.on&&c.ab&&c.abFrom){const arm={n:[],c:[]};for(const p of P)arm[normArm(IX.hh[p.hh])].push(p);const row=(l,A)=>{const rd=A.map(p=>p.bp.filter(r=>r.d>=c.abFrom).pop()).filter(Boolean),ok=rd.filter(r=>!elev(r)).length,lv=A.map(p=>V.filter(v=>v.p===p.id&&v.d>=c.abFrom&&(v.med==="y"||v.med==="n")).pop()).filter(Boolean),y=lv.filter(v=>v.med==="y").length;
      return "<tr><td>"+l+"</td><td class='n'>"+A.length+"</td><td class='n'>"+rd.length+"</td><td class='n'>"+(rd.length?pct(ok,rd.length)+"%":"–")+"</td><td class='n'>"+(lv.length?pct(y,lv.length)+"%":"–")+"</td></tr>";};
    o+="<h3 style='margin-top:14px'>Comparison: households that hear the line, and those that do not, since "+fmtD(c.abFrom)+"</h3>"+tbl(["Half","#People on medicine","#With a reading since then","#Latest reading below "+CFG.bp.hi.join("/"),"#Said: medicine every day"],[row("Hear the line",arm.n),row("Do not hear the line",arm.c)])+"<p class='small muted'>Compare the readings. The answers in the last column are reported by the person, and hearing the line may change them.</p>";}
  return o+"<p class='small muted'>The wording and the thresholds are drafts for clinical review.</p></div>";}

/* ----- example data: routines already agreed, as if these steps had been in use for some months. Uses its own numbers, so the other example data stays as it was. ----- */
function plExample(){CFG.norm=Object.assign({},NORM0);CFG.chart=Object.assign({},CHART0);const B=rng(6607),all=mpOpts("a").filter(x=>x!==MPOTHER);
  for(const p of S.p){if(!alive(p)||!isPatient(p)||!onMedP(p))continue;const vs=S.v.filter(v=>v.p===p.id&&v.kind==="home"&&(v.med==="y"||v.med==="n")&&!(v.warn&&v.warn.length));if(vs.length<3||B()<.3)continue;
    const i=Math.max(0,vs.length-2-Math.floor(B()*3)),v0=vs[i],n=B()<.7?1:2,a=n===1?[all[Math.floor(B()*all.length)]]:[MPANCH.m[Math.floor(B()*3)],MPANCH.e[Math.floor(B()*3)]],pl=MPPLACE[Math.floor(B()*MPPLACE.length)];
    v0.mp={k:"new",n,a,pl};v0.mpo=1;v0.onmed=1;p.mplan={d:v0.d,n,a,pl,by:v0.by};
    for(const v of vs.slice(i+1)){v.onmed=1;if(B()<.8)v.mpw=v.med==="y"?(B()<.85?"y":"p"):(B()<.5?"p":"n");}}
  for(const v of S.v){if(v.kind!=="home"||!(v.s>0)||(v.warn&&v.warn.length)||v.act==="emergency")continue;const p=IX.p[v.p];if(!p||!isPatient(p))continue;const c=chartState(p,{s:v.s,di:v.di},v.d);if(!c||diff(TODAY,v.d)>150)continue;v.ch=(v.act==="relink"||v.s>=CFG.bp.hi[0]||v.di>=CFG.bp.hi[1])?"x":c.k;}
  for(const v of S.v){if(v.kind!=="home"||(v.med!=="y"&&v.med!=="n")||diff(TODAY,v.d)>75||(v.warn&&v.warn.length))continue;const p=IX.p[v.p];if(!p||!onMedP(p))continue;const a=normLocal(normLnt(p));if(a&&a.k)v.norm=a.k;}}
