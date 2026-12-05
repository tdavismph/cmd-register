/* ---------- KPC survey (Knowledge, Practice and Coverage) ----------
   An independent survey by the census Enumerators, of one adult aged 35 to 79 in each sampled household.
   Questionnaire: "CBIO+ CMD Register KPC: proposed 40-minute questionnaire" (28 Nov 2026), trimmed from the
   Hypertension and Diabetes KPC Draft 1 (WHO STEPS and GPAQ constructs). No blood sugar test (decided 28 Nov 2026).
   Baseline: during the census, by systematic sampling (every nth completed household with an adult aged 35 to 79,
   counted for each census pair from a different starting point). Later rounds: on dates the Administrator sets,
   a simple random sample from the Register, shared among the census pairs.
   Records: "k" = one interview; "ks" = one household chosen for a round. Leader Neighbors, Trainers and the clinic
   never receive them; Enumerators, Promoters and the Administrator do. */
const KPCDEF={base:false,size:5000,n:300,share:.55,rounds:["","","",""],drawn:{}};
const KPC=()=>{const K=Object.assign({},KPCDEF,(CFG.kpc)||{});K.rounds=(K.rounds||[]).concat(["","","",""]).slice(0,4);K.drawn=K.drawn||{};return K;};
const KAGE=[35,79];
const kElig=p=>alive(p)&&conContact(p)&&p.age>=KAGE[0]&&p.age<=KAGE[1];   // build 0.47: a person who chose "Census only" or "No" at the census is not drawn for an interview
const kInt=()=>{const K=KPC();return Math.max(1,Math.floor(K.size*K.share/Math.max(1,K.n)));};
const kHash=s=>{let h=7;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h;};
const KRL=r=>r==="base"?"Baseline":"Round "+r.slice(1);
const KYN=[["1","Yes"],["2","No"]],KYND=[["1","Yes"],["2","No"],["8","Don't know"]],KTFD=[["T","True"],["F","False"],["8","Don't know"]];
const KFREQ=[["1","Always"],["2","Often"],["3","Sometimes"],["4","Rarely"],["5","Never"],["8","Don't know"]];
/* questions: [id, section, text, type, options, asked-if(answers, respondent), note]
   types: ch one choice; mul several (do not read); num a number; tm hours and minutes; tf true/false/don't know */
const kdx=a=>a.G3==="1"||a.H2==="1";
const KQ=[
 ["B3","B","What is the highest level of school you completed?","ch",[["0","None"],["1","Primary"],["2","Junior high (JHS)"],["3","Senior high (SHS)"],["4","Tertiary"]]],
 ["B4","B","Are you currently covered by the National Health Insurance Scheme (NHIS)?","ch",[["1","Yes, card active"],["2","Enrolled, but lapsed"],["3","Never enrolled"],["8","Don't know"]]],
 ["C1","C","Can a person have high blood pressure and still feel completely well, with no symptoms?","ch",KYND],
 ["C2","C","What health problems can high blood pressure cause if it is not treated?","mul",[["A","Stroke"],["B","Heart attack, heart failure or heart disease"],["C","Kidney disease or kidney failure"],["D","Eye damage or loss of sight"],["E","Death (in general)"],["X","Other"],["Z","Don't know"]],null,"Do not read the answers. Tap every one mentioned, then ask: Anything else?"],
 ["C3","C","What things make a person more likely to get diabetes?","mul",[["A","Overweight or obesity"],["B","Too little physical activity"],["C","Unhealthy diet, including sugary food and drinks"],["D","Diabetes in the family"],["E","Older age"],["F","Diabetes during pregnancy"],["X","Other"],["Z","Don't know"]],null,"Do not read the answers. Tap every one mentioned, then ask: Anything else?"],
 ["C5","C","Once a person starts medicine for high blood pressure or diabetes, for how long does he or she usually need to take it?","ch",[["1","For life, or with no fixed end"],["2","Until the blood pressure or sugar is normal"],["3","Until he or she feels well"],["4","Only when there are symptoms"],["7","Other"],["8","Don't know"]],null,"Do not read the answers."],
 ["C6","C","Do you think that eating too much salt or salty sauce can cause a health problem?","ch",KYND],
 ["C7","C","What are the signs that a person may be having a stroke?","mul",[["A","Face drooping on one side"],["B","Weakness or numbness of an arm or leg, especially on one side"],["C","Trouble speaking, or speech that is strange or hard to understand"],["D","Sudden loss of sight or blurred sight"],["E","Sudden very bad headache"],["F","Sudden confusion"],["G","Sudden loss of balance, or trouble walking"],["X","Other"],["Z","Don't know"]],null,"Do not read the answers. Tap every one mentioned, then ask: Anything else?"],
 ["C8","C","If a person in your house suddenly showed signs of a stroke, what should the family do first?","ch",[["1","Take the person to a hospital at once, or call 112"],["2","Wait to see whether it gets better"],["3","Give herbs, or pray, first"],["4","Go to a pharmacy or chemical seller"],["7","Other"],["8","Don't know"]],null,"Do not read the answers."],
 ["C9","C","If signs of a stroke go away after a few minutes, what should the person do?","ch",[["1","Go to a hospital or clinic the same day"],["2","Rest, and go only if the signs come back"],["3","Nothing, because the danger has passed"],["7","Other"],["8","Don't know"]],null,"Do not read the answers."],
 ["CS1","S","High blood pressure comes mainly from worrying or thinking too much.","tf",KTFD],
 ["CS2","S","You can tell your blood pressure is high because you get headaches or feel dizzy.","tf",KTFD],
 ["CS3","S","When the blood pressure reading is normal again, a person can stop the medicine.","tf",KTFD],
 ["CS4","S","Herbal mixtures can safely take the place of blood pressure medicine.","tf",KTFD],
 ["CS5","S","Young and slim people cannot get high blood pressure.","tf",KTFD],
 ["CS6","S","Eating less salt and fewer stock cubes can lower blood pressure.","tf",KTFD],
 ["CS7","S","Eating sugar is the only cause of diabetes.","tf",KTFD],
 ["CS8","S","Diabetes can be cured with bitter leaves or other herbs.","tf",KTFD],
 ["CS9","S","Diabetes can be passed from one person to another, like a cold.","tf",KTFD],
 ["CS10","S","Insulin causes blindness or the loss of a foot.","tf",KTFD],
 ["CS11","S","A person with diabetes must stop eating all starchy foods such as kenkey, banku or rice.","tf",KTFD],
 ["CS12","S","A person can have diabetes for years without knowing it.","tf",KTFD],
 ["D1","D","Do you currently smoke any tobacco product, such as cigarettes, cigars or a pipe?","ch",KYN],
 ["D2","D","Do you currently use any smokeless tobacco, such as snuff or chewing tobacco?","ch",KYN],
 ["D3","D","Have you had any alcoholic drink in the past 30 days?","ch",KYN],
 ["D4","D","In the past 30 days, how many times did you have six or more standard drinks on one occasion?","num",[0,30],a=>a.D3==="1","Show the card of standard drinks. Type 0 if none."],
 ["E1","E","In a typical week, on how many days do you eat fruit?","num",[0,7],null,"Show the card of servings."],
 ["E2","E","On one of those days, how many servings of fruit do you eat?","num",[0,15],a=>+a.E1>0],
 ["E3","E","In a typical week, on how many days do you eat vegetables?","num",[0,7]],
 ["E4","E","On one of those days, how many servings of vegetables do you eat?","num",[0,15],a=>+a.E3>0],
 ["E5","E","How often do you add salt or a salty sauce or seasoning, such as a stock cube, to your food just before you eat it or while you are eating?","ch",KFREQ],
 ["E6","E","How often is salt or a salty sauce or seasoning added when food is cooked or prepared in your household?","ch",KFREQ],
 ["F1","F","Does your work (paid or unpaid, including household work) involve vigorous activity, which makes you breathe much harder, for at least 10 minutes at a time?","ch",KYN,null,"Use the GPAQ showcards."],
 ["F2","F","In a typical week, on how many days do you do vigorous activity as part of your work?","num",[1,7],a=>a.F1==="1"],
 ["F3","F","How much time do you spend on it on a typical day?","tm",null,a=>a.F1==="1"],
 ["F4","F","Does your work involve moderate activity, which makes you breathe a little harder, for at least 10 minutes at a time?","ch",KYN],
 ["F5","F","In a typical week, on how many days?","num",[1,7],a=>a.F4==="1"],
 ["F6","F","How much time on a typical day?","tm",null,a=>a.F4==="1"],
 ["F7","F","Do you walk or use a bicycle for at least 10 minutes at a time to get to and from places?","ch",KYN],
 ["F8","F","In a typical week, on how many days?","num",[1,7],a=>a.F7==="1"],
 ["F9","F","How much time on a typical day?","tm",null,a=>a.F7==="1"],
 ["F10","F","Do you do any vigorous sports, fitness or recreational activities for at least 10 minutes at a time?","ch",KYN],
 ["F11","F","In a typical week, on how many days?","num",[1,7],a=>a.F10==="1"],
 ["F12","F","How much time on a typical day?","tm",null,a=>a.F10==="1"],
 ["F13","F","Do you do any moderate sports, fitness or recreational activities for at least 10 minutes at a time?","ch",KYN],
 ["F14","F","In a typical week, on how many days?","num",[1,7],a=>a.F13==="1"],
 ["F15","F","How much time on a typical day?","tm",null,a=>a.F13==="1"],
 ["G1","G","Have you ever had your blood pressure measured by a doctor or other health worker?","ch",KYN],
 ["G2","G","When was it last measured by a health worker?","ch",[["1","Within the past 12 months"],["2","1 to 5 years ago"],["3","More than 5 years ago"],["8","Don't know"]],a=>a.G1==="1"],
 ["G3","G","Has a doctor or other health worker ever told you that you have raised blood pressure or hypertension?","ch",KYN,a=>a.G1==="1"],
 ["G4","G","In the past two weeks, have you taken any medicine for raised blood pressure that was prescribed by a doctor or other health worker?","ch",KYN,a=>a.G3==="1"],
 ["H1","H","Have you ever had your blood sugar measured by a doctor or other health worker?","ch",KYN],
 ["H2","H","Has a doctor or other health worker ever told you that you have raised blood sugar or diabetes?","ch",[["1","Yes"],["2","No"],["3","Yes, but only during pregnancy"]],a=>a.H1==="1"],
 ["H3","H","In the past two weeks, have you taken any tablets for diabetes that were prescribed by a doctor or other health worker?","ch",KYN,a=>a.H2==="1"],
 ["H4","H","Are you currently taking insulin for diabetes that was prescribed by a doctor or other health worker?","ch",KYN,a=>a.H2==="1"],
 ["I1","I","When did you last visit a health facility or health worker about your [condition]?","ch",[["1","Within the past 3 months"],["2","3 to 6 months ago"],["3","6 to 12 months ago"],["4","More than 12 months ago"],["5","Never since diagnosis"]],kdx],
 ["I2","I","Has a health worker prescribed medicine for your [condition] that you are supposed to be taking now?","ch",KYN,kdx],
 ["I3","I","Do you have any of that medicine at home now? May I see it?","ch",[["1","Yes, seen"],["2","Yes, not seen"],["3","No"]],a=>kdx(a)&&a.I2==="1"],
 ["I4","I","Record what you saw. Tap every kind of medicine seen.","mul",[["A","Blood pressure medicine"],["B","Diabetes tablets or insulin"],["C","Cholesterol medicine (statin)"],["Z","None of these"]],a=>kdx(a)&&a.I3==="1"],
 ["I5","I","In the past 7 days, on how many days did you miss one or more doses of your medicine?","num",[0,7],a=>kdx(a)&&a.I2==="1"],
 ["I6","I","In the past 30 days, was there any day when you had no medicine available to take?","ch",KYN,a=>kdx(a)&&a.I2==="1"],
 ["I7","I","What was the main reason?","ch",[["1","Could not afford it"],["2","Facility or pharmacy out of stock"],["3","Could not travel to collect it"],["4","Forgot or delayed the refill"],["7","Other"]],a=>kdx(a)&&a.I6==="1","Do not read the answers."],
 ["I8","I","During the past 12 months, has a doctor or other health worker advised you to do any of these? Read each one and tap every one advised.","mul",[["A","Stop using tobacco, or not start"],["B","Reduce salt"],["E","Start or do more physical activity"],["F","Keep a healthy weight or lose weight"],["Z","None of these"]],kdx],
 ["I9","I","In the past 12 months, have you seen a traditional healer about your [condition]?","ch",KYN,kdx],
 ["I10","I","Are you currently taking any herbal or traditional remedy for your [condition]?","ch",KYN,kdx]];
const KSEC=[["B","About you"],["C","What people know"],["S","True or false"],["D","Tobacco and alcohol"],["E","Food"],["F","Physical activity"],["G","Blood pressure history"],["H","Blood sugar history"],["I","Care for your condition"],["K","Measurements"]];
const KQX=Object.fromEntries(KQ.map(q=>[q[0],q]));
const kAsked=(q,a)=>!q[5]||q[5](a);
const kCond=a=>[a.G3==="1"?"high blood pressure":"",a.H2==="1"?"diabetes":""].filter(Boolean).join(" or ")||"condition";

/* ---------- sampling ---------- */
// baseline: is this just-completed census household the nth for this census pair?
function kpcBasePick(h){const K=KPC();if(!K.base||!h||!h.cen||h.cen.st!=="done")return null;
  const el=(IX.hhP[h.id]||[]).filter(kElig);if(!el.length||S.ks.some(x=>x.hh===h.id&&x.r==="base"))return null;
  const k=kInt(),me_=h.cen.by,n=S.hh.filter(x=>x.cen&&x.cen.by===me_&&x.cen.st==="done"&&(IX.hhP[x.id]||[]).some(kElig)).length;
  if((n+kHash(me_))%k!==0)return null;
  const p=el[Math.floor(Math.random()*el.length)];   // one adult chosen at random, never "whoever answers the door"
  const s={id:uid("ks"),r:"base",hh:h.id,p:p.id,enumId:me_,d:TODAY,nm:p.name,no:h.no};/* nm, no: a copy of the name and household number, for the Survey supervisor */S.ks.push(s);return s;}
// later rounds: a simple random sample of households with an adult aged 35 to 79, shared among the census pairs
function kpcDraw(i){const K=KPC(),r="r"+(i+1);if(K.drawn[r])return;
  const ens=S.w.filter(w=>w.role==="enum"&&w.active!==false);if(!ens.length){UI.note=["Add at least one census pair on the Workers page first.","bad"];return;}
  const fr=S.hh.filter(h=>h.cen&&h.cen.st==="done"&&(IX.hhP[h.id]||[]).some(kElig)).slice();
  for(let j=fr.length-1;j>0;j--){const t=Math.floor(Math.random()*(j+1));[fr[j],fr[t]]=[fr[t],fr[j]];}
  const hs=fr.slice(0,Math.min(K.n,fr.length));
  hs.forEach((h,j)=>{const el=(IX.hhP[h.id]||[]).filter(kElig),p=el[Math.floor(Math.random()*el.length)];S.ks.push({id:uid("ks"),r,hh:h.id,p:p.id,enumId:ens[j%ens.length].id,d:TODAY,nm:p.name,no:h.no});});
  CFG.kpc=Object.assign(KPC(),{drawn:Object.assign({},K.drawn,{[r]:TODAY})});
  UI.note=["Sample drawn for round "+(i+1)+": "+hs.length+" households, shared among "+ens.length+" census pair"+(ens.length>1?"s":"")+".","good"];}
const kDone=s=>S.k.some(k=>k.s===s.id&&(k.st==="done"||k.st==="ref"));
const kpcTodo=id=>S.ks.filter(s=>s.enumId===id&&!kDone(s));
const kpcDue=()=>{const K=KPC();return K.rounds.map((d,i)=>d&&!K.drawn["r"+(i+1)]&&d<=addD(TODAY,14)?{i,d}:null).filter(Boolean);};

/* ---------- the interview ---------- */
function kpcStart(s){const p=IX.p[s.p],cz=p.bp.find(b=>b.src==="census"&&b.d===TODAY);
  UI.F={kp:1,s:s.id,step:"intro",a:{},bp:[["",""],["",""],["",""]],useCz:cz?null:"n",waist:"",here:null,tried:false,hist:[]};UI.mode="kpc";}
const kTick=F=>{if(!F.t0)return;const n=Date.now();if(F.step!=="intro")F.ts[F.step]=(F.ts[F.step]||0)+Math.round((n-F.tsec)/1000);F.tsec=n;}; // seconds spent in each section, for the quality check
const kSecs=F=>KSEC.map(x=>x[0]).filter(c=>c==="K"||KQ.some(q=>q[1]===c&&kAsked(q,F.a)));
function kMissing(F){if(F.step==="K"){if(F.useCz==="y")return !(+F.waist>=40);const r=F.bp;return !(r.every(x=>+x[0]>=60&&+x[1]>=30))||!(+F.waist>=40);}
  return KQ.filter(q=>q[1]===F.step&&kAsked(q,F.a)).some(q=>{const v=F.a[q[0]];return q[3]==="mul"?!(v&&v.length):q[3]==="tm"?!(v&&(+v.h>0||+v.m>0)):v==null||v==="";});}
function kQ(Q,F){const id=Q[0],v=F.a[id],miss=F.tried&&(Q[3]==="mul"?!(v&&v.length):Q[3]==="tm"?!(v&&(+v.h>0||+v.m>0)):v==null||v==="");
  const t=Q[2].replace("[condition]",kCond(F.a)),note=Q[6]||"";
  if(Q[3]==="ch"||Q[3]==="tf")return q(t,'<div class="seg">'+Q[4].map(o=>'<button data-ka="'+id+'" data-v="'+o[0]+'" class="'+(v===o[0]?"on":"")+'">'+esc(o[1])+"</button>").join("")+"</div>",miss,note);
  if(Q[3]==="mul")return q(t,'<div class="seg">'+Q[4].map(o=>'<button data-km="'+id+'" data-v="'+o[0]+'" class="'+((v||[]).includes(o[0])?"on":"")+'">'+esc(o[1])+"</button>").join("")+"</div>",miss,note);
  if(Q[3]==="num")return q(t,'<input type="number" inputmode="numeric" data-ki="'+id+'" min="'+Q[4][0]+'" max="'+Q[4][1]+'" value="'+esc(v??"")+'" style="width:110px">',miss,note);
  return q(t,'<input type="number" inputmode="numeric" data-ki="'+id+'.h" value="'+esc((v&&v.h)??"")+'" style="width:80px"> hours <input type="number" inputmode="numeric" data-ki="'+id+'.m" value="'+esc((v&&v.m)??"")+'" style="width:80px"> minutes',miss,note);}
function vKpc(){const F=UI.F,s=S.ks.find(x=>x.id===F.s),p=IX.p[s.p],h=IX.hh[s.hh],secs=kSecs(F),pos=secs.indexOf(F.step)+1;
  let o='<div class="row"><button class="link" data-kact="back">‹ Back</button><span class="grow"></span><button class="link" data-kact="quit">Stop without saving</button></div>';
  o+='<div class="note kpcband">KPC survey · '+esc(KRL(s.r))+" · "+esc(h.no)+"</div>";
  if(F.step==="intro"){
    o+="<h1>This household is in the KPC sample</h1><div class='card'>"+todo("The app has chosen one adult aged "+KAGE[0]+" to "+KAGE[1]+" at random. Interview only this person. Do not choose someone else because he or she is the one at home.")+
      "<h2>"+esc(p.name)+' <span class="muted small">'+(p.sex==="F"?"woman":"man")+", "+p.age+" years</span></h2>"+
      q("Is "+p.name.split(" ")[0]+" at home and able to talk now?",'<div class="seg"><button data-kf="here" data-v="y" class="'+(F.here==="y"?"on":"")+'">Yes</button><button data-kf="here" data-v="n" class="'+(F.here==="n"?"on":"")+'">No, come back later</button><button data-kf="here" data-v="r" class="'+(F.here==="r"?"on":"")+'">Refuses the interview</button></div>',F.tried&&!F.here)+
      (F.here==="y"?say("I am from the same Salvation Army health project. We are asking a few people, chosen by chance, some questions about health and what people do and know. It takes about 35 minutes. At the end we will check your blood pressure and measure your waist. What you say is kept private, and you may skip any question or stop at any time. May we go ahead?"):"")+
      (F.here==="n"?todo("Ask when "+p.name.split(" ")[0]+" will be home, and come back then. The household stays on your list of KPC interviews to do."):"")+
      '<div class="row"><button class="pri tap" data-kact="next">'+(F.here==="y"?"The person agrees: start":"Save")+"</button></div></div>";return o;}
  const sec=KSEC.find(x=>x[0]===F.step);
  o+="<h1>"+pos+". "+esc(sec[1])+' <span class="muted small">'+pos+" of "+secs.length+"</span></h1><div class='card'>";
  if(F.step==="S")o+=say("I will read some sentences. For each, tell me if you think it is true or false. If you are not sure, it is fine to say you don't know.");
  if(F.step==="K"){
    o+=todo("The person has been sitting during the interview. Back supported, feet flat, arm resting at the level of the heart, correct cuff size. Take three readings about 3 minutes apart, and do not talk during a reading.");
    if(F.useCz!=="n")o+=q("Blood pressure was taken at the census today. Use those readings?",'<div class="seg"><button data-kf="useCz" data-v="y" class="'+(F.useCz==="y"?"on":"")+'">Yes, use them</button><button data-kf="useCz" data-v="m" class="'+(F.useCz==="m"?"on":"")+'">No, measure again</button></div>',F.tried&&!F.useCz);
    if(F.useCz!=="y")o+=[0,1,2].map(i=>q("Reading "+(i+1),'<div class="row" style="align-items:center;gap:8px"><input type="number" inputmode="numeric" data-kb="'+i+'.0" value="'+esc(F.bp[i][0])+'" placeholder="Upper" style="width:100px"><span>/</span><input type="number" inputmode="numeric" data-kb="'+i+'.1" value="'+esc(F.bp[i][1])+'" placeholder="Lower" style="width:100px"></div>',F.tried&&!(+F.bp[i][0]>=60&&+F.bp[i][1]>=30))).join("");
    o+=q("Waist (cm), over light clothing, level with the navel",'<input type="number" inputmode="decimal" data-kf2="waist" value="'+esc(F.waist)+'" style="width:110px">',F.tried&&!(+F.waist>=40),"A woman's waist is measured by a woman.");
    const m=kMean(F.bp);if(F.useCz!=="y"&&m)o+='<div class="note'+(m[0]>=180||m[1]>=110?" bad":m[0]>=140||m[1]>=90?" warn":"")+'">Average of readings 2 and 3: '+m[0]+"/"+m[1]+(m[0]>=180||m[1]>=110?". Very high: refer promptly. A referral is made when you save, and the Promoter is told.":m[0]>=140||m[1]>=90?". Raised: give the referral slip and advise a check at the clinic.":". Normal.")+"</div>";}
  else o+=KQ.filter(x=>x[1]===F.step&&kAsked(x,F.a)).map(x=>kQ(x,F)).join("");
  o+=(F.tried&&kMissing(F)?'<div class="note bad">Please answer the items marked with *.</div>':"")+'<div class="row"><button class="pri tap" data-kact="next">'+(F.step==="K"?"Save the interview":"Next")+"</button></div></div>";return o;}
const kMean=r=>{const x=r.slice(1).filter(v=>+v[0]>0&&+v[1]>0);return x.length===2?[Math.round((+x[0][0]+ +x[1][0])/2),Math.round((+x[0][1]+ +x[1][1])/2)]:null;};
function kpcSave(st){const F=UI.F,s=S.ks.find(x=>x.id===F.s),p=IX.p[s.p];
  if(st!=="done"){if(st==="ref")S.k.push({id:uid("k"),s:s.id,r:s.r,hh:s.hh,p:s.p,by:UI.who,d:TODAY,st:"ref"});UI.note=[st==="ref"?"Saved as refused.":"Kept on your list for a call-back.",""];UI.F=null;UI.mode=null;UI.tab="census";return render();}
  const cz=p.bp.find(b=>b.src==="census"&&b.d===TODAY),bp=F.useCz==="y"&&cz?{s:cz.s,di:cz.di,cz:true}:(m=>({s:m[0],di:m[1],raw:F.bp.map(x=>[+x[0],+x[1]])}))(kMean(F.bp));
  const a={};for(const q of KQ)if(kAsked(q,F.a)&&F.a[q[0]]!=null)a[q[0]]=F.a[q[0]];
  S.k.push({id:uid("k"),s:s.id,r:s.r,hh:s.hh,p:s.p,by:UI.who,d:TODAY,st:"done",sex:p.sex,age:p.age,a,bp,waist:+F.waist,t:{a:F.t0,b:Date.now(),sec:F.ts}});
  // a very high reading measured now is referred, as at the census; a raised one gets the paper slip
  if(!bp.cz){const d=decide(p,bp.s,bp.di,[],p.preg,false);if(d&&(d.urg===1||d.urg===2)&&!S.ref.some(r=>r.p===p.id&&refOpen(r)))S.ref.push({id:uid("r"),p:p.id,d:TODAY,by:UI.who,code:d.code,urg:d.urg,src:"kpc"});}
  UI.note=["KPC interview saved for "+p.name+".","good"];UI.F=null;UI.mode=null;UI.tab="census";render();}
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset,F=UI.F;
  if(d.kstart){const s=S.ks.find(x=>x.id===d.kstart);if(s){kpcStart(s);render();}return;}
  if(d.kdraw!==undefined){kpcDraw(+d.kdraw);UI.keep=true;return render();}
  if(d.kbase){CFG.kpc=Object.assign(KPC(),{base:d.kbase==="on"});UI.keep=true;return render();}
  if(!F||!F.kp)return;
  if(d.ka){F.a[d.ka]=F.a[d.ka]===d.v?null:d.v;UI.keep=true;return render();}
  if(d.km){const arr=F.a[d.km]=F.a[d.km]||[];if(d.v==="Z"){F.a[d.km]=arr.includes("Z")?[]:["Z"];}else{const z=arr.indexOf("Z");if(z>=0)arr.splice(z,1);const j=arr.indexOf(d.v);if(j>=0)arr.splice(j,1);else arr.push(d.v);}UI.keep=true;return render();}
  if(d.kf){F[d.kf]=F[d.kf]===d.v?null:d.v;UI.keep=true;return render();}
  if(d.kact==="quit"){if(confirm("Stop and lose this interview? The household stays on your list.")){UI.F=null;UI.mode=null;}return render();}
  if(d.kact==="back"){kTick(F);const p=F.hist.pop();if(p==null){UI.F=null;UI.mode=null;}else F.step=p;F.tried=false;return render();}
  if(d.kact==="next"){if(F.step==="intro"){if(!F.here){F.tried=true;UI.keep=true;return render();}if(F.here!=="y")return kpcSave(F.here==="r"?"ref":"cb");F.t0=F.tsec=Date.now();F.ts={};F.hist.push("intro");F.step=kSecs(F)[0];F.tried=false;return render();}
    if(kMissing(F)){F.tried=true;UI.keep=true;return render();}
    kTick(F);if(F.step==="K")return kpcSave("done");
    const sc=kSecs(F);F.hist.push(F.step);F.step=sc[sc.indexOf(F.step)+1];F.tried=false;return render();}});
document.addEventListener("input",e=>{const el=e.target,d=el.dataset,F=UI.F;
  if(d.kn){const K=KPC();if(d.kn==="n")K.n=Math.max(50,+el.value||300);else if(d.kn==="size")K.size=Math.max(100,+el.value||0);else if(d.kn==="share")K.share=Math.min(1,Math.max(.05,(+el.value||0)/100));else if(d.kn.startsWith("r"))K.rounds[+d.kn.slice(1)]=el.value;CFG.kpc=K;const iv=$("#kint");if(iv)iv.textContent=kInt();const nv=$("#knv");if(nv)nv.textContent=K.n;return;}
  if(!F||!F.kp)return;
  if(d.ki){const [k,part]=d.ki.split(".");if(part){F.a[k]=F.a[k]||{};F.a[k][part]=el.value;}else F.a[k]=el.value;return;}
  if(d.kb){const [i,j]=d.kb.split(".");F.bp[+i][+j]=el.value;return;}
  if(d.kf2){F[d.kf2]=el.value;}});

/* ---------- Enumerators' list ---------- */
function kpcList(){const L=kpcTodo(UI.who);if(!L.length)return"";
  return "<h2>KPC interviews to do <span class='muted small'>"+L.length+"</span></h2>"+L.map(s=>{const h=IX.hh[s.hh],p=IX.p[s.p],g=h.cen&&h.cen.gps;
    return '<div class="card"><div class="row"><div class="grow"><b>'+esc(p.name)+'</b> <span class="muted small">'+esc(h.no)+" · "+esc(KRL(s.r))+"</span><div class='small muted'>"+esc((h.cen&&h.cen.lm)||"")+"</div>"+(g?'<a class="btnlink" href="'+mapsUrl(g)+'" target="_blank" rel="noopener">Open in a maps app</a>':"")+'</div><button class="pri" data-kstart="'+s.id+'">Start</button></div></div>';}).join("");}

/* ---------- Administrator's settings ---------- */
function kpcSettings(){const K=KPC(),n=S.k.filter(k=>k.st==="done"),byR=r=>n.filter(k=>k.r===r).length;
  return "<div class='card'><h3>KPC survey (Knowledge, Practice and Coverage)</h3><p class='small muted'>An independent survey by the census Enumerators of one adult aged "+KAGE[0]+" to "+KAGE[1]+" in each sampled household, chosen at random. About 32 to 36 minutes. Leader Neighbors, Trainers and the clinic never see the answers.</p>"+
   "<div class='q'><label class='t'>Baseline KPC during the census "+inf("Baseline KPC during the census","On: while the census pairs work, the tablet chooses some households by itself. When a pair saves the census form of a chosen household, the KPC interview opens at once, with one adult aged "+KAGE[0]+" to "+KAGE[1]+" picked by chance.","Off: the census runs with no interviews. Turn it off if the baseline is to be done at another time, or not at all.","Decide before the census starts. Switching it part-way gives a sample from only part of the area.")+"</label><div class='seg'><button data-kbase='on' class='"+(K.base?"on":"")+"'>On</button><button data-kbase='off' class='"+(K.base?"":"on")+"'>Off</button></div></div>"+
   "<div class='row'><label>Interviews wanted in each round: <b id='knv'>"+K.n+"</b><br><input type='range' min='100' max='1000' step='50' data-kn='n' value='"+K.n+"'></label>"+inf("Interviews wanted in each round","The size of the sample. With 300 interviews, a result of 50% is known to within about 6 percentage points either way; with 600, to within about 4.","More interviews give narrower ranges and cost more Enumerator days: each interview takes about 35 minutes.","Set it before the census starts and keep it for every round, so that the rounds can be compared.")+"</div>"+
   "<div class='row'><label>Households expected in the census "+'<input type="number" data-kn="size" value="'+K.size+'" style="width:110px"></label><label>Share of households with an adult aged '+KAGE[0]+" to "+KAGE[1]+' (%) <input type="number" data-kn="share" value="'+Math.round(K.share*100)+'" style="width:80px"></label>'+inf("The two numbers behind the sampling interval","<b>Households expected in the census:</b> your best estimate of how many households the pairs will complete in the whole area.","<b>Share of households with an adult aged "+KAGE[0]+" to "+KAGE[1]+":</b> only these households can be chosen. Use a figure from a recent survey, or from the first days of the census.","From these and the number of interviews wanted, the Register works out the sampling interval: one household in every so many is chosen. If the estimates are too high, there will be fewer interviews than wanted; if too low, more.")+"</div>"+
   "<p class='small'>Sampling interval at the census: one in every <b id='kint'>"+kInt()+"</b> completed households with an adult aged "+KAGE[0]+" to "+KAGE[1]+", counted for each census pair from a different starting point. Baseline interviews so far: "+byR("base")+".</p>"+
   "<h3>Later rounds</h3><p class='small muted'>Up to four dates, for example every two years or once at the end. A date can be changed until its sample is drawn.</p>"+
   K.rounds.map((d,i)=>{const r="r"+(i+1),dn=K.drawn[r];return '<div class="row"><label>Round '+(i+1)+' <input type="date" data-kn="r'+i+'" value="'+esc(d)+'"'+(dn?" disabled":"")+"></label>"+(dn?"<span class='small'>Sample drawn on "+fmtD(dn)+"; "+byR(r)+" interviews done.</span>":d?'<button data-kdraw="'+i+'">Draw the sample</button>'+inf("Draw the sample","The Register chooses the households for this round by chance from every household on the register, chooses one adult aged "+KAGE[0]+" to "+KAGE[1]+" in each, and shares the households among the Enumerator pairs.","Each pair then finds its list on its Census tab, under KPC interviews to do.","A sample can be drawn once. After that its date cannot be changed. Draw it a few days before the pairs start, so that the list is recent."):"")+"</div>";}).join("")+"</div>";}

/* ---------- report ---------- */
function wilson(n,d){if(!d)return null;const z=1.96,p=n/d,den=1+z*z/d,c=(p+z*z/(2*d))/den,h=z*Math.sqrt(p*(1-p)/d+z*z/(4*d*d))/den;return [Math.max(0,c-h),Math.min(1,c+h)];}
const kHTN=k=>k.bp.s>=140||k.bp.di>=90||k.a.G4==="1",kCTRL=k=>k.bp.s<140&&k.bp.di<90,kDXD=k=>k.a.H2==="1",kDX=k=>k.a.G3==="1"||k.a.H2==="1",kRX=k=>kDX(k)&&k.a.I2==="1";
const kMin=v=>v?(+v.h||0)*60+(+v.m||0):0,kMET=a=>8*((+a.F2||0)*kMin(a.F3)+(+a.F11||0)*kMin(a.F12))+4*((+a.F5||0)*kMin(a.F6)+(+a.F8||0)*kMin(a.F9)+(+a.F14||0)*kMin(a.F15));
const kHas=(v,c)=>(v||[]).includes(c),kCount=(v,cs)=>cs.filter(c=>kHas(v,c)).length;
const KRIGHT={CS1:"F",CS2:"F",CS3:"F",CS4:"F",CS5:"F",CS6:"T",CS7:"F",CS8:"F",CS9:"F",CS10:"F",CS11:"F",CS12:"T"};
// [no, group, label, denominator filter, numerator test, home-visit comparison key]
const KIND=[
 ["1","Hypertension","Ever had blood pressure measured by a health worker",k=>1,k=>k.a.G1==="1"],
 ["2","Hypertension","Blood pressure measured in the past 12 months",k=>1,k=>k.a.G1==="1"&&k.a.G2==="1","bp12"],
 ["3","Hypertension","Hypertension (measured 140/90 or more, or on medicine)",k=>1,kHTN],
 ["4","Hypertension","Of those with hypertension: previously diagnosed",kHTN,k=>k.a.G3==="1"],
 ["5","Hypertension","Of those with hypertension: on treatment",kHTN,k=>k.a.G4==="1"],
 ["6","Hypertension","Of those with hypertension: blood pressure controlled",kHTN,kCTRL],
 ["7","Hypertension","Of those on treatment: blood pressure controlled",k=>k.a.G4==="1",kCTRL,"ctrl"],
 ["8","Diabetes","Ever had blood sugar measured by a health worker",k=>1,k=>k.a.H1==="1"],
 ["11","Diabetes","Of those with diagnosed diabetes: on medication",kDXD,k=>k.a.H3==="1"||k.a.H4==="1"],
 ["13","Diabetes","Of those with diagnosed diabetes: blood pressure controlled",kDXD,kCTRL],
 ["15","Care","Of those diagnosed: clinic visit for the condition in the past 3 months",kDX,k=>k.a.I1==="1"],
 ["16","Care","Of those prescribed medicine: medicine seen at home",kRX,k=>k.a.I3==="1"],
 ["17","Care","Of those prescribed medicine: missed no doses in the past 7 days",kRX,k=>+k.a.I5===0,"adh"],
 ["18","Care","Of those prescribed medicine: without medicine in the past 30 days because of cost or stock-out (lower is better)",kRX,k=>k.a.I6==="1"&&(k.a.I7==="1"||k.a.I7==="2")],
 ["19","Care","Of those diagnosed: advised on at least three of four lifestyle topics",kDX,k=>kCount(k.a.I8,["A","B","E","F"])>=3],
 ["23","Care","Of those diagnosed: traditional healer or herbal remedy (lower is better)",kDX,k=>k.a.I9==="1"||k.a.I10==="1"],
 ["24","Knowledge","Knows high blood pressure can be present with no symptoms",k=>1,k=>k.a.C1==="1"],
 ["25","Knowledge","Names at least two complications of high blood pressure",k=>1,k=>kCount(k.a.C2,["A","B","C","D"])>=2],
 ["26","Knowledge","Names at least two risk factors for diabetes",k=>1,k=>kCount(k.a.C3,["A","B","C","D","E","F"])>=2],
 ["26b","Knowledge","At least 10 of the 12 true-or-false statements correct",k=>1,k=>Object.keys(KRIGHT).filter(c=>k.a[c]===KRIGHT[c]).length>=10],
 ["27","Knowledge","Knows treatment is usually for life",k=>1,k=>k.a.C5==="1"],
 ["28","Knowledge","Knows too much salt can cause health problems",k=>1,k=>k.a.C6==="1"],
 ["28b","Knowledge","Names at least two signs of a stroke",k=>1,k=>kCount(k.a.C7,["A","B","C","D","E","F","G"])>=2],
 ["28c","Knowledge","Would take a person with signs of a stroke to hospital at once",k=>1,k=>k.a.C8==="1"],
 ["28d","Knowledge","Knows that stroke signs that pass still need care the same day",k=>1,k=>k.a.C9==="1"],
 ["29","Practices","Always or often adds salt at the table or in cooking (lower is better)",k=>1,k=>["1","2"].includes(k.a.E5)||["1","2"].includes(k.a.E6)],
 ["30","Practices","Fewer than five servings of fruit and vegetables a day (lower is better)",k=>1,k=>((+k.a.E1||0)*(+k.a.E2||0)+(+k.a.E3||0)*(+k.a.E4||0))/7<5],
 ["31","Practices","Insufficient physical activity, under 600 MET-minutes a week (lower is better)",k=>1,k=>kMET(k.a)<600],
 ["32","Practices","Currently uses tobacco (lower is better)",k=>1,k=>k.a.D1==="1"||k.a.D2==="1"],
 ["33","Practices","Six or more drinks on one occasion in the past 30 days (lower is better)",k=>1,k=>+k.a.D4>=1],
 ["34","Practices","Raised waist ("+CFG.waist.M+" cm or more for men, "+CFG.waist.F+" for women; lower is better)",k=>k.waist>0,k=>k.waist>=CFG.waist[k.sex]]];
// the same measure from the Register's home-visit records, for the 12 months to the end of the round
function kHV(key,end){const from=addD(end,-365),ps=S.p.filter(p=>kElig(p)&&IX.hh[p.hh]&&IX.hh[p.hh].cen&&IX.hh[p.hh].cen.st==="done");
  if(key==="bp12"){const d=ps.length;return d?[ps.filter(p=>p.bp.some(b=>b.d>from&&b.d<=end)).length,d]:null;}
  if(key==="ctrl"){const on=ps.filter(p=>p.htn.rx&&p.htn.rxStart&&p.htn.rxStart<=end);let n=0,d=0;for(const p of on){const r=p.bp.filter(b=>b.d<=end&&b.d>from).slice(-1)[0];if(!r)continue;d++;if(r.s<140&&r.di<90)n++;}return d?[n,d]:null;}
  if(key==="adh"){let n=0,d=0;for(const p of ps){if(!(p.htn.rx||p.dm.rx))continue;const v=S.v.filter(v=>v.p===p.id&&v.med&&v.d>from&&v.d<=end).pop();if(!v)continue;d++;if(v.med==="y")n++;}return d?[n,d]:null;}
  return null;}
function kpcReport(){const all=S.k.filter(k=>k.st==="done");
  let o='<h2 class="rep">KPC survey and home-visit records</h2>';
  if(!all.length)return o+'<div class="card"><p class="muted">No KPC interviews yet. The Administrator sets up the KPC survey in Settings.</p></div>';
  const RD=[...new Set(all.map(k=>k.r))].sort((x,y)=>x==="base"?-1:y==="base"?1:x.localeCompare(y)).map(r=>{const L=all.filter(k=>k.r===r),ds=L.map(k=>k.d).sort();return {r,L,end:ds[ds.length-1],from:ds[0]};});
  o+='<div class="card"><p class="small">'+RD.map(x=>"<b>"+KRL(x.r)+"</b>: "+x.L.length+" interviews, "+fmtD(x.from)+" to "+fmtD(x.end)).join(". ")+'. Each bar shows the KPC estimate with its 95% confidence interval (Wilson method). The red diamond is the figure from home-visit records for the 12 months to the end of that round, where the Register records the same measure; the row is flagged when it falls outside the interval.</p>';
  const rows=[];let grp="";const last=RD[RD.length-1];
  for(const ind of KIND){if(ind[1]!==grp){grp=ind[1];rows.push('<tr><td colspan="5"><b>'+esc(grp)+"</b></td></tr>");}
    RD.forEach((x,i)=>{const den=x.L.filter(ind[3]),n=den.filter(ind[4]).length,d=den.length,ci=wilson(n,d),hv=ind[5]&&x===last?kHV(ind[5],x.end):null,hvp=hv?hv[0]/hv[1]:null,out=ci&&hvp!=null&&(hvp<ci[0]||hvp>ci[1]);
      const barH=ci?'<div class="kbar"><span class="kci" style="left:'+(ci[0]*100)+"%;width:"+((ci[1]-ci[0])*100)+'%"></span><span class="kpt" style="left:'+(n/d*100)+'%"></span>'+(hvp!=null?'<span class="khv" style="left:'+(hvp*100)+'%"></span>':"")+"</div>":"";
      rows.push("<tr"+(i?"":' class="ktop"')+"><td>"+(i?"":'<span class="muted small">'+ind[0]+"</span> "+esc(ind[2]))+'</td><td class="small">'+KRL(x.r)+'</td><td class="n">'+n+" / "+d+'</td><td class="n"><b>'+(d?pct(n,d)+"%":"")+"</b>"+(ci?'<div class="small muted">'+Math.round(ci[0]*100)+"–"+Math.round(ci[1]*100)+"</div>":"")+"</td><td>"+barH+(hv?'<div class="small'+(out?" bad":" muted")+'">Home visits: '+pct(hv[0],hv[1])+"% ("+hv[0]+" / "+hv[1]+")"+(out?" · outside the interval":"")+"</div>":"")+"</td></tr>");});}
  o+='<div class="tblwrap"><table><tr><th>Indicator</th><th>Round</th><th class="n">Number</th><th class="n">%</th><th style="min-width:180px">Estimate and 95% interval</th></tr>'+rows.join("")+"</table></div>";
  o+="<p class='small muted'>Systematic and simple random samples are treated as simple random samples; no design effect is applied. People with diagnosed diabetes are few, so rows 11 and 13 rest on small numbers. Blood pressure at the baseline was measured once at the census visit, using the census readings; later rounds use three readings and the average of the second and third. \"Don't know\" counts as not correct.</p></div>";
  const st=Object.keys(KRIGHT).map(c=>{const q=KQX[c];return "<tr><td>"+esc(q[2])+'</td><td class="n">'+(KRIGHT[c]==="T"?"True":"False")+"</td>"+RD.map(x=>{const L=x.L,ok=L.filter(k=>k.a[c]===KRIGHT[c]).length,dk=L.filter(k=>k.a[c]==="8").length;return '<td class="n">'+pct(ok,L.length)+'%<div class="small muted">'+pct(dk,L.length)+"% don't know</div></td>";}).join("")+"</tr>";});
  o+='<div class="card"><h3>True-or-false statements, correct answers by round</h3>'+tbl(["Statement","#Correct answer"].concat(RD.map(x=>"#"+KRL(x.r))),st)+"</div>";
  return o;}

/* ---------- example data: a baseline during the census and a first follow-up round last month ---------- */
function kpcSeed(){const R=rng(20261128),pick=a=>a[Math.floor(R()*a.length)],ens=S.w.filter(w=>w.role==="enum").map(w=>w.id);
  CFG.kpc=Object.assign({},KPCDEF,{base:true,size:1300,n:300,share:.6,rounds:[addD(TODAY,-40),"","",""],drawn:{r1:addD(TODAY,-40)}});
  const fr=S.hh.filter(h=>h.cen&&h.cen.st==="done"&&!/^hc/.test(h.id)&&(IX.hhP[h.id]||[]).some(kElig));
  const bern=p=>R()<p?"1":"2";
  const ans=(p,rnd)=>{const t=p._t||{},late=rnd!=="base",kn=late?.22:0,H=t.H||p.htn.dx,D=t.D||p.dm.dx,a={};
    const dxH=late?!!p.htn.dx:!!p.htn.base,dxD=late?!!p.dm.dx:!!p.dm.base,rxH=late?!!(p.htn.rx&&p.htn.rxStart<=TODAY):!!(p.htn.base&&(p.htn.rxPre||R()<.55));
    a.B3=pick(["0","1","1","2","2","2","3","3","4"]);a.B4=pick(["1","1","1","2","2","3","8"]);
    a.C1=R()<.42+kn?"1":pick(["2","8"]);a.C2=[];for(const [c,pr] of [["A",.45],["B",.3],["C",.12],["D",.08],["E",.35]])if(R()<pr+kn)a.C2.push(c);if(!a.C2.length)a.C2=["Z"];
    a.C3=[];for(const [c,pr] of [["A",.25],["B",.15],["C",.45],["D",.2],["E",.12]])if(R()<pr+kn)a.C3.push(c);if(!a.C3.length)a.C3=["Z"];
    a.C5=R()<.33+kn?"1":pick(["2","3","4","8"]);a.C6=R()<.62+kn*.6?"1":pick(["2","8"]);
    {const R2=rng(kHash(String(p.id)+"stroke"));a.C7=[];for(const [c,pr] of [["A",.32],["B",.38],["C",.25],["D",.05],["E",.12],["F",.06],["G",.05]])if(R2()<pr+kn*.5)a.C7.push(c);if(!a.C7.length)a.C7=["Z"];
     a.C8=R2()<.55+kn?"1":["2","3","3","4","8"][Math.floor(R2()*5)];a.C9=R2()<.18+kn?"1":["2","2","3","8"][Math.floor(R2()*4)];}
    for(const c in KRIGHT){const pr=(c==="CS6"||c==="CS12"?.66:c==="CS1"||c==="CS2"?.3:.55)+kn;a[c]=R()<pr?KRIGHT[c]:R()<.5?"8":(KRIGHT[c]==="T"?"F":"T");}
    a.D1=p.sex==="M"&&R()<.09?"1":"2";a.D2=R()<.02?"1":"2";a.D3=R()<(p.sex==="M"?.38:.15)?"1":"2";if(a.D3==="1")a.D4=String(R()<.3?1+Math.floor(R()*4):0);
    a.E1=String(Math.floor(R()*5));if(+a.E1)a.E2=String(1+Math.floor(R()*2));a.E3=String(2+Math.floor(R()*6));if(+a.E3)a.E4=String(1+Math.floor(R()*2.4));
    a.E5=pick(late?["2","3","4","4","5","5"]:["1","2","2","3","4","5"]);a.E6=pick(late?["1","2","2","3","3"]:["1","1","2","2","3"]);
    a.F1=bern(.18);if(a.F1==="1"){a.F2=String(2+Math.floor(R()*4));a.F3={h:1+Math.floor(R()*3),m:0};}
    a.F4=bern(.48);if(a.F4==="1"){a.F5=String(2+Math.floor(R()*5));a.F6={h:Math.floor(R()*3),m:30};}
    a.F7=bern(.72+(late?.06:0));if(a.F7==="1"){a.F8=String(3+Math.floor(R()*5));a.F9={h:0,m:10+10*Math.floor(R()*4)};}
    a.F10=bern(.04);if(a.F10==="1"){a.F11="2";a.F12={h:1,m:0};}a.F13=bern(.1+(late?.05:0));if(a.F13==="1"){a.F14="3";a.F15={h:0,m:30};}
    a.G1=dxH||R()<(late?.9:.62)?"1":"2";if(a.G1==="1"){a.G2=late?(R()<.9?"1":"2"):pick(["1","1","2","2","3","8"]);a.G3=dxH?"1":"2";if(dxH)a.G4=rxH&&R()<.9?"1":"2";}
    a.H1=dxD||R()<(late?.82:.3)?"1":"2";if(a.H1==="1"){a.H2=dxD?"1":R()<.01?"3":"2";if(dxD){a.H3=R()<.8?"1":"2";a.H4=R()<.1?"1":"2";}}
    if(kdx(a)){a.I1=pick(late?["1","1","1","2","3"]:["1","2","3","4","5"]);a.I2=(a.G4==="1"||a.H3==="1"||a.H4==="1")?"1":R()<.3?"1":"2";
      if(a.I2==="1"){a.I3=pick(late?["1","1","1","2","3"]:["1","2","2","3"]);if(a.I3==="1"){a.I4=[];if(a.G3==="1")a.I4.push("A");if(a.H2==="1")a.I4.push("B");if(R()<.04)a.I4.push("C");if(!a.I4.length)a.I4=["Z"];}
        a.I5=String(R()<(late?.68:.45)?0:1+Math.floor(R()*4));a.I6=R()<(late?.2:.35)?"1":"2";if(a.I6==="1")a.I7=pick(["1","1","2","3","4"]);}
      a.I8=[];for(const c of ["A","B","E","F"])if(R()<(late?.62:.35))a.I8.push(c);if(!a.I8.length)a.I8=["Z"];a.I9=R()<(late?.06:.12)?"1":"2";a.I10=R()<(late?.1:.24)?"1":"2";}
    return a;};
  const mk=(rnd,d0,hs)=>hs.forEach((h,j)=>{const d=addD(d0,j%(rnd==="base"?45:20));const el=(IX.hhP[h.id]||[]).filter(kElig),p=el[Math.floor(R()*el.length)],en=ens[j%ens.length],s={id:"ks"+rnd+j,r:rnd,hh:h.id,p:p.id,enumId:en,d};S.ks.push(s);
    if(R()<.04){S.k.push({id:"k"+rnd+j,s:s.id,r:rnd,hh:h.id,p:p.id,by:en,d,st:"ref"});return;}
    const a=ans(p,rnd),cz=p.bp.find(b=>b.src==="census"),lt=p.bp.filter(b=>b.d<=d).slice(-1)[0];
    let bp;if(rnd==="base")bp=cz?{s:cz.s,di:cz.di,cz:true}:{s:122,di:78,cz:true};
    else{const base=lt||cz||{s:126,di:80},s0=Math.round(base.s+(R()-.5)*8),d0=Math.round(base.di+(R()-.5)*6);bp={s:s0,di:d0,raw:[[s0+4,d0+2],[s0+1,d0+1],[s0-1,d0-1]]};}
    if(rnd==="base"&&kHTN({a,bp})===false&&a.G4==="1")a.G4="2";
    S.k.push({id:"k"+rnd+j,s:s.id,r:rnd,hh:h.id,p:p.id,by:en,d,st:"done",sex:p.sex,age:p.age,a,bp,waist:p.waist||Math.round(84+R()*20)});});
  const k=Math.max(1,Math.floor(fr.length/300)),st=Math.floor(R()*k),base=fr.filter((h,i)=>(i-st)%k===0).slice(0,300);
  mk("base",CFG.census,base);
  const sh=fr.slice();for(let j=sh.length-1;j>0;j--){const t=Math.floor(R()*(j+1));[sh[j],sh[t]]=[sh[t],sh[j]];}
  mk("r1",addD(TODAY,-40),sh.slice(0,300));   // round 1 took about three weeks
  // two interviews of the new round are still to do, so the example census pair has a list
  S.ks.push({id:"ksx1",r:"r1",hh:"hce12",p:(IX.hhP.hce12||[{id:""}])[0].id,enumId:"e1",d:addD(TODAY,-40)});}
