/* ---------- where visits are recorded (build 0.49) ----------
   A Leader Neighbor, Trainer or Promoter could enter visits without going to the household. To make that harder to do and easier to find:
   - while a visit form is open the tablet reads its location; the best reading is kept on the visit when it is saved (v.gps: lat, lon, acc);
   - the visit also keeps v.gl: d (metres from the household's census location), t0 and t1 (form opened, visit saved), n (why there is no reading),
     and, when the worker was asked, a (h = "I am at the home", e = met elsewhere, l = entering a visit made earlier), w (where), ld (the day of the visit),
     note / notes (the worker's words), ab (attempts not saved after being asked: [household, day]);
   - when Save is touched more than LOCX() metres from the household, beyond what the two readings' own accuracy could explain, the worker is asked;
     a visit with a warning sign that needs emergency care is never held up by the question;
   - Trainers, Promoters and the Administrator see counts by worker and a list of households for spot checks on the Reports page.
   Nothing is recorded between visits.
   Limits: a location can be faked on an Android device, and a worker standing at the house can still invent answers. This is one signal among several. */
const LOCX=()=>+(CFG&&CFG.locX)||100,LOCPOOR=50,LOCFAST=60000;
const locM=(a,b)=>{const p=bdM(a.lat,a.lon,b.lat,b.lon);return Math.hypot(p[0],p[1]);};
const hhGps=h=>(h&&h.cen&&h.cen.gps&&!h.cen.gps.map&&h.cen.gps)||(h&&h.cen&&h.cen.gps)||null;
const LOCWHERE={mkt:"Market or shop",fac:"Health facility",grp:"Neighbor Group or other meeting",wrk:"Place of work",oth:"Somewhere else"};
const locRole=r=>r==="ln"||r==="lnt"||r==="prom";
let LOCW=null;
/* With the example data the device's own location is not read (no permission is asked, and a learner far from the example households is not questioned at every visit):
   a reading 12 m from the house is assumed, or window.LOCSIM metres from it, which the training lesson on this subject sets. */
const locDemo=()=>!LIVE;
const locSim=h=>{if(!h)return null;const m=+window.LOCSIM>0?+window.LOCSIM:12;return {lat:+(h.lat+m/111320).toFixed(6),lon:h.lon,acc:8,t:Date.now()};};
const locFix=h=>LOCW?(LOCW.sim?locSim(h):LOCW.fix):null;
function locStop(){if(LOCW&&LOCW.id!=null&&navigator.geolocation){try{navigator.geolocation.clearWatch(LOCW.id);}catch(e){}}LOCW=null;}
function locStart(F){const key=F.pid+"|"+(F.kind||"");if(LOCW&&LOCW.key===key)return;locStop();
  const W=LOCW={key,t0:Date.now(),fix:null,err:"",id:null};if(!locRole(me().role))return;if(locDemo()){W.sim=true;return;}
  if(!navigator.geolocation){W.err="none";return;}
  try{W.id=navigator.geolocation.watchPosition(p=>{const g={lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),acc:Math.round(p.coords.accuracy),t:Date.now()};
      if(!W.fix||g.acc<=W.fix.acc||g.t-W.fix.t>60000)W.fix=g;},e=>{W.err=e&&e.code===1?"denied":"none";},{enableHighAccuracy:true,maximumAge:0,timeout:30000});}catch(e){W.err="none";}}
const locFar=(g,h)=>!!(g&&h)&&g.acc<=LOCPOOR&&locM(g,h)>LOCX()+g.acc+(h.acc||0);
const locAnsOk=F=>F.la==="h"||(F.la==="e"&&!!F.lw&&(F.lw!=="oth"||!!(F.lt||"").trim()))||(F.la==="l"&&!!F.ld&&F.ld<=TODAY&&!!(F.ly||"").trim());
/* called by saveVisit before anything is changed: true when the worker must answer first */
function locAsk(F,h){if(!locRole(me().role))return false;const hg=hhGps(h),g=locFix(hg);if(!locFar(g,hg)){F.lq=null;return false;}
  const had=!!F.lq;F.lq={d:Math.round(locM(g,hg))};if(locAnsOk(F))return false;F.ltry=had;return true;}
const locAbKey=()=>"cmd_locab_"+(UI.who||"");
const locAbGet=()=>{try{return JSON.parse(localStorage.getItem(locAbKey())||"[]");}catch(e){return [];}};
function locAbAdd(hh){try{const a=locAbGet();a.push([hh,TODAY]);localStorage.setItem(locAbKey(),JSON.stringify(a.slice(-50)));}catch(e){}}
/* called by saveVisit once the visit record exists */
function locStamp(v,F,h){if(!locRole(me().role))return;const W=LOCW,hg=hhGps(h),g=locFix(hg),o={t0:W?W.t0:null,t1:Date.now()};
  if(g){v.gps={lat:g.lat,lon:g.lon,acc:g.acc};if(hg)o.d=Math.round(locM(g,hg));else o.n="nohh";}else o.n=(W&&W.err)||"none";
  if(F.lq&&locAnsOk(F)){o.a=F.la;if(F.la==="e"){o.w=F.lw;if((F.lt||"").trim())o.note=F.lt.trim();}if(F.la==="l"){o.ld=F.ld;o.notes=(F.ly||"").trim();}}
  const ab=locAbGet();if(ab.length){o.ab=ab;try{localStorage.removeItem(locAbKey());}catch(e){}}
  v.gl=o;locStop();}
/* the question, shown over the visit form */
function locCard(F){const note='<p class="small muted">The tablet records where it is when a visit is saved.</p>';if(!F.lq)return note;
  const b=(v,s)=>'<button data-act="loca" data-v="'+v+'" class="'+(F.la===v?"on":"")+'" style="display:block;width:100%;text-align:left;margin:6px 0">'+s+"</button>";
  let h='<div style="position:fixed;inset:0;background:rgba(20,30,28,.55);z-index:60;overflow:auto;padding:16px"><div class="card" style="max-width:560px;margin:24px auto"><h2>Where are you?</h2><p>The tablet is about '+
    (F.lq.d>=1000?(F.lq.d/1000).toFixed(1)+" km":Math.round(F.lq.d/10)*10+" m")+" from this household's house. Choose what is true. Your answer is kept with the visit, and a supervisor may check.</p>"+
    b("h","I am at the home. The tablet's location is wrong.")+b("e","I met this person somewhere else.");
  if(F.la==="e")h+='<div class="q" style="margin-left:14px"><label>Where?</label><div class="seg">'+Object.keys(LOCWHERE).map(k=>'<button data-act="locw" data-v="'+k+'" class="'+(F.lw===k?"on":"")+'">'+LOCWHERE[k]+"</button>").join("")+"</div>"+
    (F.lw==="oth"?'<input type="text" data-loc="lt" value="'+esc(F.lt||"")+'" placeholder="Where?">':"")+"</div>";
  h+=b("l","I am entering a visit that I made earlier.");
  if(F.la==="l")h+='<div class="q" style="margin-left:14px"><label>Day of the visit</label><input type="date" data-loc="ld" max="'+TODAY+'" value="'+esc(F.ld||"")+'"><label style="margin-top:8px;display:block">Why was it not entered at the visit?</label><input type="text" data-loc="ly" value="'+esc(F.ly||"")+'"></div>';
  if(F.ltry&&!locAnsOk(F))h+='<div class="note bad">Please choose an answer and complete it.</div>';
  h+='<div class="row"><button class="pri" data-act="save">Save the visit</button><button data-act="locback">Go back, do not save</button></div><p class="small muted">If the person has a warning sign, record it on the form: an emergency visit saves without this question.</p><div class="row"><button data-act="locform">Return to the form</button></div></div></div>';
  return note+h;}
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||UI.mode!=="visit"||!UI.F)return;const A=b.dataset.act,F=UI.F;
  if(A==="loca"){F.la=b.dataset.v;F.ltry=false;UI.keep=true;return render();}
  if(A==="locw"){F.lw=b.dataset.v;UI.keep=true;return render();}
  if(A==="locform"){F.lq=null;F.ltry=false;UI.keep=true;return render();}
  if(A==="locback"){const p=IX.p[F.pid];if(p)locAbAdd(p.hh);locStop();const c=document.querySelector('[data-act="cancel"]');if(c)c.click();}});
document.addEventListener("input",e=>{const el=e.target,k=el.dataset&&el.dataset.loc;if(k&&UI.F)UI.F[k]=el.value;});

/* ----- report ----- */
const locHas=v=>!!v.gl;
function locCls(v){const g=v.gl,p=v.gps;if(g.a==="e")return "else";if(g.a==="l")return "late";if(g.a==="h")return "dis";
  if(!p||g.d==null)return "no";if(p.acc>LOCPOOR)return "unc";const h=hhGps(IX.hh[v.hh]);return g.d>LOCX()+p.acc+((h&&h.acc)||0)?"far":"home";}
function locSame(vs){const cell=new Map(),out=new Set();for(const v of vs){if(!v.gps)continue;const c=locCls(v);if(c!=="dis"&&c!=="far"&&c!=="late")continue;
    const k=v.by+"|"+Math.round(v.gps.lat*3000)+"|"+Math.round(v.gps.lon*3000);(cell.get(k)||cell.set(k,[]).get(k)).push(v);}
  for(const a of cell.values())if(new Set(a.map(v=>v.hh)).size>=3)a.forEach(v=>out.add(v.id));return out;}
const locFast=v=>v.gl.t0&&v.gl.t1&&v.gl.t1-v.gl.t0<LOCFAST&&!v.gl.ld;
const locNight=v=>{if(!v.gl.t1||v.gl.ld)return false;const hr=new Date(v.gl.t1).getHours();return hr>=22||hr<5;};
function locRep(ids){const r=me().role;if(r!=="lnt"&&r!=="prom"&&r!=="admin")return "";const a=addD(TODAY,-90),X=LOCX();
  const vs=S.v.filter(v=>locHas(v)&&v.d>=a&&ids.has((IX.hh[v.hh]||{}).ln));
  let o='<h2 class="rep">Where visits were recorded</h2><div class="card"><p class="small muted">Last 90 days. Since build 0.49 the tablet records where it is when a visit is saved, and asks the worker when it is more than '+X+' m from the household\'s house (beyond what the accuracy of the two readings could explain). "Tablet far from the home" counts visits where the worker answered "I am at the home", and emergency visits, which are never held up by the question. A reading can be wrong, and a person is sometimes met elsewhere: use the list for spot checks with the household, not as proof.</p>';
  if(!vs.length)return o+'<p class="small muted">No visit in this period has a location record yet.</p></div>';
  const same=locSame(vs),by=new Map();for(const v of vs)(by.get(v.by)||by.set(v.by,[]).get(v.by)).push(v);
  const ws=[...by.keys()].map(i=>IX.w[i]||{id:i,name:i,role:""}).sort((x,y)=>(x.role<y.role?1:x.role>y.role?-1:0)||(x.name<y.name?-1:1)),n=(m,c)=>m.filter(v=>locCls(v)===c).length,td=x=>"<td class='n'>"+x+"</td>";
  /* one worker to a row for one Care Group; one Care Group to a row (Leader Neighbors with their Trainer) when there are many workers */
  const grp=ws.length>30,gk=w=>grp&&w.role==="ln"&&w.lnt?w.lnt:w.id,G=new Map();for(const w of ws){const k=gk(w);(G.get(k)||G.set(k,[]).get(k)).push(...by.get(w.id));}
  const gname=k=>{const w=IX.w[k]||{name:k,role:""};return grp&&w.role==="lnt"?"Care Group "+w.cg+" · "+w.name+", and the Leader Neighbors":(ROLE[w.role]||"")+" · "+w.name;};
  o+=tbl(["Worker","#Visits with a location record","#At the home","#Met elsewhere","#Tablet far from the home","#Entered later","#No reading, or an uncertain one","#Not saved after the question","#Same place, 3 or more households","#Form open under 1 minute"],
    [...G.keys()].map(k=>{const m=G.get(k);return "<tr><td>"+esc(gname(k))+"</td>"+td(m.length)+td(n(m,"home"))+td(n(m,"else"))+td(n(m,"dis")+n(m,"far"))+td(n(m,"late"))+td(n(m,"no")+n(m,"unc"))+td(m.reduce((s,v)=>s+((v.gl.ab||[]).length),0))+td(m.filter(v=>same.has(v.id)).length)+td(m.filter(locFast).length)+"</tr>";}))+
    (grp?'<p class="small muted">One row for each Care Group. Choose one Care Group to list each worker.</p>':"");
  const W={mkt:"market or shop",fac:"health facility",grp:"Neighbor Group or other meeting",wrk:"place of work",oth:"somewhere else"},rows=[];
  const row=(v,why)=>{const h=IX.hh[v.hh]||{},p=IX.p[v.p]||{},w=IX.w[v.by]||{};rows.push("<tr><td>"+v.d+"</td><td>"+esc(w.name||"")+"</td><td>"+esc((h.head||"")+(h.no?" · "+h.no:""))+"</td><td>"+esc(p.name||"")+"</td><td>"+esc(why)+"</td><td class='n'>"+(v.gl.d!=null?(v.gl.d>=1000?(v.gl.d/1000).toFixed(1)+" km":v.gl.d+" m"):"–")+"</td></tr>");};
  const pri=v=>same.has(v.id)?0:locCls(v)==="dis"?1:locCls(v)==="far"?2:locCls(v)==="late"?3:locFast(v)||locNight(v)?4:5;
  for(const v of vs.slice().sort((x,y)=>pri(x)-pri(y)||(x.d<y.d?1:-1))){const c=locCls(v),why=[];
    if(same.has(v.id))why.push("Saved from the same place as visits to other households");
    if(c==="dis")why.push("Said: at the home. The tablet was more than "+X+" m away");
    if(c==="far")why.push("Emergency visit saved more than "+X+" m away (not asked)");
    if(c==="late")why.push("Entered later; visit made on "+v.gl.ld+(v.gl.notes?": "+v.gl.notes:""));
    if(c==="else")why.push("Met elsewhere: "+(W[v.gl.w]||"")+(v.gl.note?" ("+v.gl.note+")":""));
    if(locFast(v))why.push("Form open for under 1 minute");if(locNight(v))why.push("Saved between 22:00 and 05:00");
    (v.gl.ab||[]).forEach(x=>{const h=IX.hh[x[0]]||{};why.push("Before this visit, a visit to "+(h.head||"a household")+" was not saved after the question ("+x[1]+")");});
    if(why.length&&rows.length<(grp?20:40))row(v,why.join(". "));}
  for(const w of ws){const ok=by.get(w.id).filter(v=>locCls(v)==="home"&&!locFast(v)&&!same.has(v.id));if(!ok.length)continue;const r2=rng([...(w.id+TODAY.slice(0,7))].reduce((s,c)=>s*31+c.charCodeAt(0)|0,7));
    const pick=new Set();for(let i=0;i<8&&pick.size<Math.min(2,ok.length);i++)pick.add(ok[Math.floor(r2()*ok.length)]);if(!grp)pick.forEach(v=>row(v,"Random check"));}
  return o+"<h3>Households for a spot check</h3>"+tbl(["Recorded","Worker","Household","Person","Why it is listed","#Distance"],rows)+'<p class="small muted">'+(grp?"The 20 visits that most need a check. Choose one Care Group to add visits chosen for a random check.":"Up to 40 listed visits, then two visits recorded at the home for each worker, chosen by a fixed rule each month, so that a check is not a sign of suspicion.")+"</p></div>";}
/* example data: most visits at the home; some met elsewhere or entered later; one Leader Neighbor with visits to several households saved from one place */
function locExample(){const B=rng(4107),a=addD(TODAY,-120),wk=Object.keys(LOCWHERE),day=d=>new Date(d+"T00:00:00").getTime();let bad=null;
  for(const v of S.v){if(v.d<a||v.gl)continue;const w=IX.w[v.by];if(!w||!locRole(w.role))continue;const h=hhGps(IX.hh[v.hh]);if(!h)continue;
    const r=B(),t1=Math.round(day(v.d)+(8+B()*9)*3600000),o={t0:Math.round(t1-(6+B()*14)*60000),t1},off=m=>{const an=B()*6.283,k=m/111320;return {lat:+(h.lat+k*Math.cos(an)).toFixed(6),lon:+(h.lon+k*Math.sin(an)/Math.cos(h.lat*Math.PI/180)).toFixed(6),acc:5+Math.floor(B()*14)};};
    if(w.role==="ln"&&!bad&&v.d>=addD(TODAY,-40))bad=v.by;
    if(bad&&v.by===bad&&v.d>=addD(TODAY,-40)&&B()<.55){const h0=hhGps(S.hh.find(x=>x.ln===bad&&hhGps(x)));v.gps={lat:+(h0.lat+0.0062).toFixed(6),lon:+(h0.lon+0.0041).toFixed(6),acc:9};o.d=Math.round(locM(v.gps,h));if(o.d>LOCX()+9+(h.acc||0))o.a="h";o.t0=Math.round(t1-(25+B()*30)*1000);v.gl=o;continue;}
    if(r<.88){v.gps=off(3+B()*40);o.d=Math.round(locM(v.gps,h));}
    else if(r<.93){v.gps=off(300+B()*1500);o.d=Math.round(locM(v.gps,h));o.a="e";o.w=wk[Math.floor(B()*4)];}
    else if(r<.95){v.gps=off(250+B()*600);o.d=Math.round(locM(v.gps,h));o.a="h";}
    else if(r<.97){v.gps=off(400+B()*2500);o.d=Math.round(locM(v.gps,h));o.a="l";o.ld=addD(v.d,-(1+Math.floor(B()*3)));o.notes="The tablet had no charge";}
    else if(r<.99){o.n=B()<.5?"none":"denied";}
    else{v.gps=off(20+B()*60);v.gps.acc=60+Math.floor(B()*90);o.d=Math.round(locM(v.gps,h));}
    v.gl=o;}}
