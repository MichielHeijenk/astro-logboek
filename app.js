{
const $=s=>document.querySelector(s),el=(t,a={},...k)=>{const e=document.createElement(t);for(const[n,v]of Object.entries(a))if(n.startsWith('on'))e[n]=v;else if(n=='class')e.className=v;else if(v instanceof Promise)v.then(x=>e.setAttribute(n,x)).catch(()=>{});else if(v!=null&&v!==false)e.setAttribute(n,v===true?'':v);e.append(...k.filter(x=>x!=null&&x!==false));return e};
const KORT={g:'sterrenstelsel',b:'bolhoop',o:'open hoop',n:'nevel',p:'planetaire nevel',s:'supernovarest',x:'overig'};
let ops=[],wens=new Set(),doelen=new Map(),plek={naam:'Utrecht',lat:52.09,lon:5.12},db=null,assets=null,geladen=false;
const lokaal=new Map(); // blob-url's zolang er geen opslag is
const url=id=>id?(lokaal.get(id)||(window.fotoUrl?window.fotoUrl(id):'/_blob/'+id)):null;
const nl=(t,o)=>new Intl.DateTimeFormat('nl-NL',o).format(t),pad=n=>String(n).padStart(2,'0'),getal=(n,d=1)=>n.toLocaleString('nl-NL',{maximumFractionDigits:d});
const datum=t=>t?nl(t,{day:'numeric',month:'short',year:'numeric'}):'Datum onbekend';
const uur=t=>nl(t,{hour:'2-digit',minute:'2-digit'});
const duur=s=>!s?'Onbekend':s<60?getal(s)+' s':s<3600?Math.round(s/60)+' min':(m=>Math.floor(m/60)+' u '+(m%60?m%60+' min':''))(Math.round(s/60)).trim();
const info=id=>BYID[id],naam=id=>{const o=info(id);return o?.naam?`${o.naam} (${id})`:id};
const nacht=t=>{const d=new Date(t-432e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const van=id=>ops.filter(o=>o.obj==id).sort((a,b)=>(b.start||0)-(a.start||0));
const beste=id=>{const m=van(id).filter(o=>o.thumb);return m.sort((a,b)=>(b.ster||0)-(a.ster||0)||(b.start||0)-(a.start||0))[0]};
const plaats=id=>{const c=info(id);if(c)return c;const o=ops.find(o=>o.obj==id&&o.ra!=null&&o.dec!=null&&!/^(moon|maan|sun|zon|lunar|solar|jupiter|saturn|mars|venus)/i.test(id));return o?{id,ra:o.ra,dec:o.dec,mag:9,t:'x',naam:''}:null};
// zoeken zonder te letten op spaties, hoofdletters en accenten
const plat=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const zoekObjecten=s=>{const q=plat(s);if(!q)return[];const n=normId(s),id=ALIAS[n]||n,eigen=[...new Set(ops.map(o=>o.obj))];if(BYID[id]||eigen.includes(id))return[id];
 const T=CAT.map(o=>[o.id,plat(o.naam),plat(o.id+o.naam)]),gelijk=T.filter(t=>t[1]==q||t[2]==q);if(gelijk.length)return gelijk.map(t=>t[0]);
 return q.length<3?[]:[...T.filter(t=>t[1].includes(q)).map(t=>t[0]),...eigen.filter(o=>!BYID[o]&&plat(o).includes(q))]};
const herken=s=>{s=s.trim();const l=zoekObjecten(s);if(l.length==1)return l[0];const n=normId(s);return ALIAS[n]||n};

// ---------- melding en ongedaan maken
let tt,naToast;const toast=(tekst,terug,na)=>{clearTimeout(tt);naToast?.();naToast=na;const t=$('#toast');t.firstChild.textContent=tekst;const b=t.querySelector('button');b.hidden=!terug;b.onclick=()=>{naToast=null;t.hidePopover();terug()};try{t.hidePopover()}catch{}([...document.querySelectorAll('dialog[open]')].pop()||document.body).append(t);t.showPopover();tt=setTimeout(()=>{t.hidePopover();naToast?.();naToast=null},terug?8000:4000)};
const melding=s=>{$('#melding').textContent=s||'';$('#melding').hidden=!s};

// ---------- vraag met knoppen; Esc of terug betekent annuleren
const vraagKeuze=(titel,tekst,opties)=>new Promise(ja=>{const d=$('#d-vraag');let k=null;$('#q-titel').textContent=titel;$('#q-tekst').textContent=tekst;$('#q-tekst').hidden=!tekst;
 $('#q-knoppen').replaceChildren(...opties.map(([t,v,c])=>el('button',{class:c||'',onclick:()=>{k=v;d.close()}},t)),el('button',{class:'kaal',onclick:()=>d.close()},'Annuleren'));d.onclose=()=>ja(k);d.showModal()});

// ---------- opslag
const schrijf=async(pad,data)=>{if(db)await db.doc(pad).set(data);else{const[c,id]=pad.split('/');if(c=='opnames'){ops=ops.filter(o=>o.id!=id);ops.push(data)}else if(c=='wensen')wens.add(id);else if(c=='doelen')doelen.set(id,data.uren);else if(id=='locatie')plek=data;teken()}};
const wis=async pad=>{if(db)await db.doc(pad).delete();else{const[c,id]=pad.split('/');if(c=='opnames')ops=ops.filter(o=>o.id!=id);else if(c=='doelen')doelen.delete(id);else wens.delete(id);teken()}};
const bewaarBlob=async b=>{if(assets)return(await assets.upload(b)).id;const id='lokaal-'+Math.random().toString(36).slice(2);lokaal.set(id,URL.createObjectURL(b));return id};
const wisBlob=id=>{if(id&&assets&&!lokaal.has(id))assets.delete(id).catch(()=>{})};
async function verbind(){
 const klok=setTimeout(()=>melding('De opslag reageert nog niet. Je logboek verschijnt zodra de verbinding er is.'),10000);
 const c=window.claude;[db,assets]=c?.use?await Promise.all([c.use('db').catch(()=>null),c.use('assets').catch(()=>null)]):[null,null];
 clearTimeout(klok);
 if(!db){geladen=true;melding('Opslag is hier niet beschikbaar. Je kunt alles proberen, maar opnames verdwijnen als je de pagina sluit.');teken();return}
 melding('');const fout=()=>melding('Het logboek kon niet worden geladen. Herlaad de pagina om het opnieuw te proberen.');
 db.collection('opnames').onSnapshot(s=>{ops=s.docs.map(d=>herstelTijd({...d.data(),id:d.id}));geladen=true;teken()},fout);
 db.collection('wensen').onSnapshot(s=>{wens=new Set(s.docs.map(d=>d.id));teken()},fout);
 db.collection('doelen').onSnapshot(s=>{doelen=new Map(s.docs.map(d=>[d.id,+d.data().uren]).filter(x=>x[1]>0));teken()},fout);
 db.doc('instellingen/horizon').onSnapshot(s=>{HORIZON=s.exists?geldigeHorizon(s.data().graden):null;toonHorizon();teken()},fout);
 db.doc('instellingen/locatie').onSnapshot(s=>{if(s.exists){plek=s.data();vulPlek();teken()}},fout)}

// ---------- belichtingsdoel per object
const belicht=id=>van(id).reduce((x,o)=>x+(o.totaal||0),0);
const doelStand=id=>{const u=doelen.get(id);if(!u)return null;const had=belicht(id),d=u*3600;return{had,doel:d,rest:Math.max(0,d-had),deel:Math.min(1,had/d),klaar:had>=d}};
const doelTekst=S=>S.klaar?`Gehaald: ${duur(S.had)} van ${duur(S.doel)}`:`${S.had?duur(S.had):'Nog niets'} van ${duur(S.doel)}, nog ${duur(S.rest)}`;
const doelBalk=S=>{const i=el('i',{class:'doelbalk'+(S.klaar?' klaar':'')});i.style.setProperty('--w',S.deel*100+'%');return i};
let doelVoor=null;
function kiesDoel(id){doelVoor=id;const k=info(id),S=doelStand(id),basis=k?Math.max(.5,Math.round(advies(k,[],plek,eq).doel/30)/2):2;$('#g-titel').textContent='Belichtingsdoel voor '+(k?.naam||id);$('#g-uren').value=doelen.get(id)||'';
 $('#g-tekst').textContent=(belicht(id)?`Je hebt al ${duur(belicht(id))}. `:'')+'Alle opnames van dit object tellen mee, van alle nachten samen.';
 $('#g-snel').replaceChildren(...[['Goede start',basis],['Mooi detail',basis*2],['Diep',basis*4]].map(([t,u])=>el('button',{type:'button',onclick:()=>$('#g-uren').value=u},`${t}: ${getal(u)} u`)));$('#g-weg').hidden=!S;$('#d-doel').showModal()}
$('#g-form').onsubmit=async e=>{e.preventDefault();const u=+String($('#g-uren').value).replace(',','.');if(!(u>0&&u<=200))return $('#g-uren').focus();try{await schrijf('doelen/'+doelVoor,{uren:u});$('#d-doel').close();toast('Doel bewaard')}catch(x){foutje(x)}};
$('#g-weg').onclick=()=>{const id=doelVoor,u=doelen.get(id);wis('doelen/'+id).then(()=>{$('#d-doel').close();toast('Doel verwijderd',()=>schrijf('doelen/'+id,{uren:u}).catch(foutje))},foutje)};

// ---------- eigen horizon
const geldigeHorizon=g=>Array.isArray(g)&&g.length>=8&&g.length<=360&&g.every(x=>typeof x=='number'&&x>=0&&x<=90)?g:null;
function toonHorizon(){$('#h-leeg').hidden=!!HORIZON;$('#h-vak').hidden=!HORIZON;if(!HORIZON)return;
 const W=720,H=190,y=h=>150-h*2.6,ns='http://www.w3.org/2000/svg',n=(t,o,tx)=>{const e=document.createElementNS(ns,t);for(const k in o)e.setAttribute(k,o[k]);if(tx)e.textContent=tx;return e},v=$('#h-grafiek');v.replaceChildren();
 for(const h of[0,25,50])v.append(n('line',{x1:34,x2:W,y1:y(h),y2:y(h),stroke:'#2b5a62'}),n('text',{x:0,y:y(h)+5,fill:'#a9c9c7','font-size':15},h+'°'));
 const pt=Array.from({length:181},(_,i)=>`${34+i/180*(W-34)},${y(horizonBij(i*2))}`);v.append(n('polygon',{points:`34,150 ${pt.join(' ')} ${W},150`,fill:'#ff7566','fill-opacity':.75}));
 ['Noord','Oost','Zuid','West','Noord'].forEach((t,i)=>v.append(n('text',{x:34+i/4*(W-34),y:176,fill:'#f4f0e4','font-size':16,'text-anchor':i==0?'start':i==4?'end':'middle'},t)))}
$('#h-weg').onclick=()=>{const g=HORIZON;wis('instellingen/horizon').then(()=>toast('Horizon verwijderd',()=>schrijf('instellingen/horizon',{graden:g}).catch(foutje)),foutje)};

// ---------- navigatie
const V=['hemelkaart','nachtplan','logboek','voortgang','beheer'];let view='hemelkaart';
const route=()=>{const h=location.hash.slice(1);const oud=view;view=V.includes(h)?h:'hemelkaart';for(const v of V)$('#v-'+v).hidden=v!=view;document.querySelectorAll('nav a').forEach(a=>a.hash=='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));teken();if(oud!=view)scrollTo(0,0)};history.scrollRestoration='manual';
addEventListener('hashchange',route);

// ---------- hemelkaart: planisfeer met een vaste horizon en een draaiende hemel
const cv=$('#kaart'),cx=cv.getContext('2d');let Z=1,px=0,py=0,S=0,raakpunten=[],zweef=null;const MINDEC=-38,plaatjes=new Map();
const nu=new Date(),start0=new Date(nu-(nu.getHours()<8?864e5:0));$('#t-dag').value=nacht(start0.setHours(18));
{const u=nu.getHours()+nu.getMinutes()/60,s=(u<12?u+24:u)-16;$('#t-uur').value=s>=0&&s<=16&&(u>=17||u<8)?Math.round(s*9):54}
const tijdstip=()=>{const[j,m,d]=($('#t-dag').value||nacht(Date.now())).split('-').map(Number);return+new Date(j,m-1,d,16,Math.round($('#t-uur').value*20/3/5)*5)};
// de gekozen avond (12 uur 's middags), los van de tijdschuif: na middernacht hoort de nacht nog bij deze datum
const avond=()=>{const[j,m,d]=($('#t-dag').value||nacht(Date.now())).split('-').map(Number);return+new Date(j,m-1,d,12)};
const proj=(ra,dec,l)=>{const r=(90-dec)/(90-MINDEC)*S/2*.97,a=(ra-l+90)*R;return[r*Math.cos(a),r*Math.sin(a)]};
const plaatje=id=>{if(!plaatjes.has(id)){const i=new Image();i.onload=()=>vraag();plaatjes.set(id,i);Promise.resolve(url(id)).then(u=>i.src=u).catch(()=>plaatjes.delete(id))}const i=plaatjes.get(id);return i.complete&&i.naturalWidth?i:null};
const MELK=[9,-9,5,-5].map(b=>Array.from({length:73},(_,i)=>{const l=i*5,d=Math.asin(sin(b)*sin(27.13)+cos(b)*cos(27.13)*cos(122.93-l))/R,a=192.86+Math.atan2(cos(b)*sin(122.93-l),sin(b)*cos(27.13)-cos(b)*sin(27.13)*cos(122.93-l))/R;return[mod(a,360),d]}));
let wacht=0;const vraag=()=>{if(!wacht)wacht=requestAnimationFrame(()=>{wacht=0;kaart()})};
function kaart(){if(view!='hemelkaart')return;cv.style.touchAction=Z>1?'none':'pan-y';const w=cv.clientWidth,h=cv.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(!w)return;if(cv.width!=w*dpr||cv.height!=h*dpr){cv.width=w*dpr;cv.height=h*dpr}
 S=Math.min(w,h);const t=tijdstip(),l=lst(t,plek.lon),g=cx;g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.save();
 g.beginPath();g.roundRect(0,0,w,h,12);g.clip();g.translate(w/2+px,h/2+py);const P=(a,d)=>{const[x,y]=proj(a,d,l);return[x*Z,y*Z]};const RR=S/2*.97*Z;
 g.fillStyle='#0a2329';g.beginPath();g.arc(0,0,RR,0,7);g.fill();g.save();g.beginPath();g.arc(0,0,RR,0,7);g.clip();
 // horizon
 const hor=[];for(let az=0;az<360;az+=3){const d=Math.asin(cos(plek.lat)*cos(az))/R,H=Math.atan2(-sin(az),-cos(az)*sin(plek.lat))/R;hor.push(P(l-H,Math.max(d,MINDEC-12)))}
 g.beginPath();hor.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fillStyle='#17464f';g.fill();
 // wat er in de weg staat
 if(HORIZON){const R1=[];for(let az=0;az<360;az+=3){const h=horizonBij(az),d=Math.asin(sin(plek.lat)*sin(h)+cos(plek.lat)*cos(h)*cos(az))/R,H=Math.atan2(-sin(az)*cos(h),cos(plek.lat)*sin(h)-sin(plek.lat)*cos(h)*cos(az))/R;R1.push(P(l-H,Math.max(d,MINDEC-12)))}
  g.beginPath();for(const L of[hor,R1]){L.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath()}g.fillStyle='#0b1a1e';g.fill('evenodd')}
 // melkweg
 g.fillStyle='rgba(169,201,199,.09)';for(const[a,b]of[[0,1],[2,3]]){g.beginPath();MELK[a].forEach((p,i)=>i?g.lineTo(...P(...p)):g.moveTo(...P(...p)));[...MELK[b]].reverse().forEach(p=>g.lineTo(...P(...p)));g.fill()}
 g.strokeStyle='rgba(169,201,199,.16)';g.lineWidth=1;for(const d of[60,30,0]){g.beginPath();g.arc(0,0,(90-d)/(90-MINDEC)*RR,0,7);g.stroke()}
 // sterrenbeelden
 g.strokeStyle='rgba(169,201,199,.45)';g.lineWidth=1;for(const f of FIG)for(const q of f.l){g.beginPath();[...q].forEach((k,i)=>{const s=f.p[k],p=P(s.ra,s.dec);i?g.lineTo(...p):g.moveTo(...p)});g.stroke()}
 g.fillStyle='#f4f0e4';for(const f of FIG)for(const s of Object.values(f.p)){const p=P(s.ra,s.dec);g.beginPath();g.arc(...p,Math.max(.8,(4.9-s.mag)*.85)*Math.min(1.8,.75+S/2600)*Math.sqrt(Z)*.8,0,7);g.fill()}
 g.textAlign='center';g.textBaseline='middle';
 if($('#k-namen').checked){g.font=`500 ${Math.min(17,12+Z*1.4)}px Jost,sans-serif`;g.fillStyle='rgba(169,201,199,.8)';for(const f of FIG){const s=Object.values(f.p);if(Z<1.6&&(s.length<(S<520?7:5)||hoogte({ra:s[0].ra,dec:s[0].dec},t,plek)<5))continue;const pts=s.map(s=>P(s.ra,s.dec)),x=pts.reduce((a,p)=>a+p[0],0)/pts.length,y=pts.reduce((a,p)=>a+p[1],0)/pts.length;g.fillText(f.naam,x,y+(s.length<3?16:0))}}
 // maan
 const mn=maan(t),mp=P(mn.ra,mn.dec),mr=9*Math.sqrt(Z);g.fillStyle='#50737a';g.beginPath();g.arc(...mp,mr,0,7);g.fill();g.fillStyle='#fffbe9';g.beginPath();const k=mn.wassend?1:-1;g.arc(...mp,mr,-Math.PI/2,Math.PI/2,k<0);g.ellipse(...mp,mr*Math.abs(1-2*mn.licht),mr,0,Math.PI/2,-Math.PI/2,(mn.licht>.5)==(k<0));g.fill();
 // objecten
 raakpunten=[{id:'maan',x:mp[0],y:mp[1],r:mr,tekst:`Maan, ${Math.round(mn.licht*100)}% verlicht`}];
 const gedaan=new Set(ops.map(o=>o.obj)),vakken=[],label=(tx,x,y,kl)=>{const b=g.measureText(tx).width/2+3,q=[x-b,y-9,x+b,y+9];if(vakken.some(o=>q[0]<o[2]&&q[2]>o[0]&&q[1]<o[3]&&q[3]>o[1]))return;vakken.push(q);g.fillStyle=kl;g.fillText(tx,x,y)},namen=[];
 if($('#k-leeg').checked)for(const o of CAT){if(gedaan.has(o.id))continue;const p=P(o.ra,o.dec),r=(wens.has(o.id)?5:3)*Math.sqrt(Z),laag=hoogte(o,t,plek)<0;g.globalAlpha=laag?.4:1;g.lineWidth=1.6;g.strokeStyle=wens.has(o.id)?'#ff7566':'#a9c9c7';g.beginPath();g.arc(...p,r,0,7);g.stroke();raakpunten.push({id:o.id,x:p[0],y:p[1],r,tekst:naam(o.id)});g.globalAlpha=1;if(Z>=3&&!laag)namen.push([o.id,p[0],p[1]+r+10])}
 for(const id of gedaan){const o=plaats(id);if(!o)continue;const p=P(o.ra,o.dec),r=Math.min(46,13*Math.pow(Z,.75)),b=beste(id),i=b&&plaatje(b.thumb);g.save();g.beginPath();g.arc(...p,r,0,7);g.fillStyle='#ff7566';g.fill();if(i){g.beginPath();g.arc(...p,r-2,0,7);g.clip();const m=Math.min(i.naturalWidth,i.naturalHeight);g.drawImage(i,(i.naturalWidth-m)/2,(i.naturalHeight-m)/2,m,m,p[0]-r,p[1]-r,2*r,2*r)}g.restore();
  g.font=`600 ${Z>2?15:14}px Jost,sans-serif`;label(id,p[0],p[1]+r+10,'#fff');vakken.push([p[0]-r,p[1]-r,p[0]+r,p[1]+r]);raakpunten.push({id,x:p[0],y:p[1],r,foto:true,tekst:naam(id)})}
 g.font='13px Jost,sans-serif';for(const n of namen)label(...n,'#a9c9c7');
 g.restore();
 // horizonrand en windstreken
 g.strokeStyle='#f4f0e4';g.lineWidth=2;g.beginPath();g.save();g.beginPath();g.arc(0,0,RR,0,7);g.clip();g.beginPath();hor.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.stroke();g.restore();
 g.font='600 15px Jost,sans-serif';g.fillStyle='#f4f0e4';for(const[n,az]of[['Noord',0],['Oost',90],['Zuid',180],['West',270]]){const p=hor[az/3],q=Math.hypot(...p)||1,f=-16;const x=p[0]+p[0]/q*f*(n=='Oost'||n=='West'?1.8:1),y=p[1]+p[1]/q*f;g.fillText(n,x,y)}
 g.restore()}
const raakLijst=(e,ruim)=>{const b=cv.getBoundingClientRect(),x=e.clientX-b.left-b.width/2-px,y=e.clientY-b.top-b.height/2-py;return raakpunten.map(p=>({...p,d:Math.hypot(p.x-x,p.y-y)-p.r})).filter(p=>p.d<ruim).sort((p,q)=>p.d-q.d)};
const raak=(e,ruim=8)=>{const b=cv.getBoundingClientRect(),x=e.clientX-b.left-b.width/2-px,y=e.clientY-b.top-b.height/2-py;let m=null;for(const p of raakpunten){const d=Math.hypot(p.x-x,p.y-y)-p.r;if(d<ruim&&(!m||d<=m.d))m={...p,d}}return m};
const klem=()=>{const m=S*Z/2;px=Math.max(-m,Math.min(m,px));py=Math.max(-m,Math.min(m,py))};
const zoom=(f,x=0,y=0)=>{const n=Math.max(1,Math.min(14,Z*f));f=n/Z;px=x-(x-px)*f;py=y-(y-py)*f;Z=n;if(Z==1)px=py=0;klem();vraag()};
const vingers=new Map();let bewogen=0;
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);vingers.set(e.pointerId,[e.clientX,e.clientY]);if(vingers.size==1)bewogen=0;$('#tip').hidden=true};
cv.onpointermove=e=>{const o=vingers.get(e.pointerId);if(!o){if(e.pointerType=='mouse'){const r=raak(e),t=$('#tip');t.hidden=!r;cv.style.cursor=r?'pointer':'grab';if(r){t.textContent=r.tekst;t.style.left=r.x+cv.clientWidth/2+px+'px';t.style.top=r.y+cv.clientHeight/2+py-r.r+'px'}}return}
 const n=[e.clientX,e.clientY];bewogen+=Math.hypot(n[0]-o[0],n[1]-o[1]);
 if(vingers.size==2){const a=[...vingers].find(([k])=>k!=e.pointerId)[1],b=cv.getBoundingClientRect();bewogen=99;zoom(Math.hypot(n[0]-a[0],n[1]-a[1])/Math.max(1,Math.hypot(o[0]-a[0],o[1]-a[1])),(n[0]+a[0])/2-b.left-b.width/2,(n[1]+a[1])/2-b.top-b.height/2)}
 else if(Z>1){px+=n[0]-o[0];py+=n[1]-o[1];klem();vraag()}vingers.set(e.pointerId,n)};
cv.onpointerup=cv.onpointercancel=e=>{const was=vingers.delete(e.pointerId);if(was&&e.type=='pointerup'&&bewogen<8&&!vingers.size)tikKaart(e)};
// een tik op een groepje geeft een keuzelijst; midden op een eigen foto opent die meteen
async function tikKaart(e){const L=raakLijst(e,e.pointerType=='mouse'?4:14);if(!L.length){const r=raak(e,e.pointerType=='mouse'?8:20);if(r)L.push(r)}if(!L.length)return;
 const eigen=L.find(x=>x.foto&&x.d<-5),b=cv.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;let id=eigen?.id||(L.length==1&&L[0].id);
 if(!id)id=await vraagKeuze('Welk object bedoel je?','',[...L.slice(0,8).map(q=>[q.tekst,q.id]),...(Z<10?[['Hier inzoomen','+zoom','hoofd']]:[])]);
 if(id=='+zoom')zoom(2.5,x,y);else if(id=='maan')toast(L.find(q=>q.id=='maan').tekst);else if(id)open(id)}
cv.onpointerleave=()=>$('#tip').hidden=true;
cv.addEventListener('wheel',e=>{if(Z==1&&e.deltaY>0)return;e.preventDefault();const b=cv.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2)},{passive:false});
$('#z-in').onclick=()=>zoom(1.6);$('#z-uit').onclick=()=>zoom(1/1.6);$('#z-nul').onclick=()=>{Z=1;px=py=0;vraag()};
const kaartRO=new ResizeObserver(vraag);kaartRO.observe(cv);document.fonts?.ready.then(vraag);
const naarObject=id=>{const o=plaats(id);if(!o)return;Z=4;const[x,y]=proj(o.ra,o.dec,lst(tijdstip(),plek.lon));px=-x*Z;py=-y*Z;vraag()};
$('#k-zoek').onchange=async e=>{const s=e.target.value,l=zoekObjecten(s);e.target.value='';if(!s.trim())return;if(!l.length)return toast(`"${s}" staat niet in de catalogus of je logboek`);
 const id=l.length==1?l[0]:await vraagKeuze('Welk object bedoel je?','',l.slice(0,12).map(x=>[naam(x),x]));if(id){naarObject(id);open(id)}};
$('#t-uur').oninput=()=>{$('#t-uit').value=uur(tijdstip());vraag()};$('#t-dag').onchange=()=>teken();$('#k-leeg').onchange=$('#k-namen').onchange=vraag;
// hoogste stand tijdens het donker
const top_=(o,D)=>{let b=[-90,0];if(D)for(let t=D.van;t<=D.tot;t+=6e5){const h=hoogte(o,t,plek);if(h>b[0])b=[h,t]}return b};
function nachtpaneel(){$('#t-uit').value=uur(tijdstip());const dag=avond(),D=donker(dag,plek),mid=D?(D.van+D.tot)/2:dag+432e5,m=maan(mid),M=maanTijden(dag,plek);
 $('#k-titel').textContent='Nacht van '+nl(dag,{weekday:'long',day:'numeric',month:'long'});
 $('#nacht').textContent=(D?.grijs?`Een grijze nacht: het wordt niet helemaal donker. De beste uren zijn van ${uur(D.van)} tot ${uur(D.tot)}. Kies heldere doelen, vooral sterrenhopen. `:D?`Echt donker van ${uur(D.van)} tot ${uur(D.tot)}. `:'Het wordt deze nacht niet volledig donker. ')+`De maan is ${Math.round(m.licht*100)}% verlicht${m.licht>.6?', kies liever sterrenhopen of het LP-filter bij nevels':''}.`+(M.op||M.onder?` Maan ${[M.op&&[M.op,'op om '],M.onder&&[M.onder,'onder om ']].filter(Boolean).sort((x,y)=>x[0]-y[0]).map(x=>x[1]+uur(x[0])).join(', ')}.`:'');
 $('#p-titel').textContent='Nacht van '+nl(dag,{weekday:'long',day:'numeric',month:'long'});$('#p-nacht').textContent=$('#nacht').textContent;vraag()}

// ---------- weer
let weer=null,weerFout=false,weerVoor='';
async function laadWeer(){weerVoor=plek.lat+','+plek.lon;const voor=weerVoor;try{const w=await haalWeer(plek);if(voor!=weerVoor)return;weer=w;weerFout=false}catch{if(voor!=weerVoor)return;weer=null;weerFout=true}teken()}
const startNacht=()=>{const d=new Date(Date.now()-(new Date().getHours()<8?864e5:0));d.setHours(12,0,0,0);return d};
const zin=O=>O.tekst||(O.kan==2?`Helder genoeg van ongeveer ${uur(O.van)} tot ${uur(O.tot)}.`:O.kan==1?`Er is kans op opklaringen tussen ${uur(O.van)} en ${uur(O.tot)}.`:`Fotograferen lukt niet: ${O.reden}.`);
function toonWeer(){if(weerVoor!=plek.lat+','+plek.lon){laadWeer();return}
 const dag=avond(),D=donker(dag,plek),O=weer&&oordeelNacht(weer.uren,D),vandaag=startNacht(),kort=$('#weerkort'),V=weer&&oordeelNacht(weer.uren,donker(vandaag,plek));
 kort.hidden=!V;if(V){kort.className='k'+V.kan;kort.replaceChildren(el('i',{class:'stip'}),el('span',{},el('b',{},`Vannacht: ${V.titel.toLowerCase()}. `),zin(V)))}
 $('#weer-vak').hidden=!O;const st=$('#weer-stand');st.hidden=!!O&&!weer.oud;
 st.textContent=weerFout?'Het weer kon niet worden opgehaald. Controleer je internetverbinding.':!weer?'Het weer wordt opgehaald.':weer.oud?`Geen verbinding. Dit is de verwachting van ${uur(weer.op)}.`:'Voor deze nacht is er geen verwachting. Die gaat tot een week vooruit.';
 if(O){const k=$('#weer-kop');k.className='k'+O.kan;k.replaceChildren(el('b',{},O.titel),el('p',{},zin(O)));
  $('#weer-uren').replaceChildren(...O.uren.map(u=>{const i=el('i');i.style.setProperty('--h',Math.round(u.wolk)+'%');return el('div',{class:'s'+u.staat,role:'img','aria-label':`${uur(u.t)}: ${Math.round(u.wolk)}% bewolking${u.nat?', regen':''}${u.mist?', mist':''}`},el('b',{},Math.round(u.wolk)+'%'),i,nl(u.t,{hour:'2-digit'}).replace(/\D/g,''),el('br'),u.nat?'regen':u.mist?'mist':'')}));
  $('#weer-feiten').replaceChildren(...(O.uren.length?[['Gemiddelde bewolking',Math.round(O.gem)+'%'],['Windstoten',`tot ${Math.round(O.vlaag)} km/u`+(O.vlaag>WIND.STOP?', zware windstoten':'')],['Dauw',O.dauw>=99?null:O.dauw<3?'grote kans, verwarming aan':O.dauw<5?'kans op dauw':'weinig kans'],['Zekerheid',O.modellen>1&&(O.kan||O.reden=='het is te bewolkt')?`${O.eens} van ${O.modellen} weermodellen ${O.eens==1?'verwacht':'verwachten'} dit`:null]]:[]).filter(x=>x[1]).map(([x,y])=>el('div',{},el('dt',{},x),el('dd',{},y))))}
 $('#nachten').replaceChildren(...Array.from({length:7},(_,i)=>{const d=new Date(vandaag);d.setDate(d.getDate()+i);const s=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),DN=donker(d,plek),o=weer&&oordeelNacht(weer.uren,DN),mn=maan(+d+432e5);
  return el('button',{class:o?'k'+o.kan:'','aria-pressed':String($('#t-dag').value==s),onclick:()=>{$('#t-dag').value=s;aantalDoelen=12;toch=false;teken()}},el('span',{},o&&el('i',{class:'stip'}),i?nl(d,{weekday:'short',day:'numeric'}):'Vannacht'),el('small',{},(o?o.titel:'Onbekend')+(DN?.grijs?', grijs':''),el('br'),`maan ${Math.round(mn.licht*100)}%`))}))}
$('#weerkort').onclick=()=>{const d=startNacht();$('#t-dag').value=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());location.hash='nachtplan'};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(!weer||Date.now()-weer.op>18e5))laadWeer()});addEventListener('online',()=>laadWeer());

// ---------- nachtplan met telescoopinstellingen
let eq=false,aantalDoelen=12,toch=false,mijn=false;const openDoelen=new Set();try{eq=localStorage.getItem('stand')=='eq'}catch{}$('#p-stand').value=eq?'eq':'az';
$('#p-soort').append(el('option',{value:''},'Alles'),...Object.entries(TYPEN).filter(([k])=>k!='x').map(([k,v])=>el('option',{value:k},v)));
function schets(A){const s=1.15,W=43*s,H=77*s,rx=Math.max(1.5,A.kl*s/2),ry=Math.max(1.5,A.gr*s/2),n=(t,o)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);for(const k in o)e.setAttribute(k,o[k]);return e},v=n('svg',{viewBox:'0 0 104 130',role:'img','aria-label':`Object van ongeveer ${getal(A.gr)} bij ${getal(A.kl)} boogminuten in een beeld van 43 bij 77`});
 v.append(n('rect',{width:104,height:130,rx:8,fill:'#071c22'}),n('ellipse',{cx:52,cy:65,rx,ry,fill:'#ff7566','fill-opacity':.55}),n('rect',{x:52-W/2,y:65-H/2,width:W,height:H,fill:'none',stroke:'#f4f0e4','stroke-width':2}));return v}
const cijfertekst=A=>A.cijfer.toLocaleString('nl-NL',{minimumFractionDigits:1,maximumFractionDigits:1}),oordeel=c=>c>=8?'uitstekend':c>=6.5?'goed':c>=5?'redelijk':'matig';
const cijferblok=A=>el('span',{class:'cijfer'},el('b',{},cijfertekst(A)),' '+oordeel(A.cijfer));
const delenblok=A=>el('div',{class:'delen'},...A.delen.map(([n,x])=>{const i=el('i');i.style.setProperty('--w',Math.round(x*100)+'%');return el('div',{role:'img','aria-label':`${n}: ${Math.round(x*100)} van 100`},n,i)}));
// alles wat een advies voor de gekozen nacht nodig heeft; bij een 'Nee' telt het weer niet mee, anders blijft er niets over
function nachtgegevens(){const dag=avond(),D=donker(dag,plek),O=weer&&D?oordeelNacht(weer.uren,D):null;return{D,O,N:maakNacht(D,plek,O?.kan?weer.uren:null,Date.now())}}
const tijdvak=b=>b.van<=Date.now()+6e5&&b.tot>Date.now()?`nu tot ${uur(b.tot)}`:`${uur(b.van)} – ${uur(b.tot)}`;
function instellingen(o,A){const b=A.blok,te=A.vrij<A.doel,min=m=>duur(m*60);
 return[el('dl',{class:'inst'},...[['Filter',A.filter,A.filter=='LP aan'?'Lichtvervuilingsfilter aan':'Lichtvervuilingsfilter uit'],['Belichting',A.sec+' s',`per opname, ±${Math.round(A.doel*60/A.sec/10)*10} stuks`],[bezig(o.id)?'Nog nodig':'Totale tijd',min(A.doel),te&&A.vrij?`deze nacht ${min(A.vrij)}, verdeel over meer nachten`:bezig(o.id)?`voor je doel van ${duur(doelStand(o.id).doel)}`:'of langer'],['Kader',A.kader[0],A.kader[1]]].map(([a,c,d])=>el('div',{},el('dt',{},a),el('dd',{},c,el('small',{},d))))),
 el('p',{},b?(b.van<=Date.now()+6e5&&b.tot>Date.now()?`Je kunt nu beginnen, tot ${uur(b.tot)}. `:`Begin om ${uur(b.van)} en ga door tot ${uur(b.tot)}. `):'Staat deze nacht niet vrij en hoog genoeg in de bruikbare uren. ',A.tekst+' '+A.maan+(b?.wolk!=null?` Verwachte bewolking in dit blok: ${Math.round(b.wolk)}%.`:''))]}
function nachtplan(){$('#p-dag').value=$('#t-dag').value;const{D,O,N}=nachtgegevens(),gedaan=new Set(ops.map(o=>o.obj)),ook=$('#p-ook').checked,so=$('#p-soort').value,nee=!!O&&!O.kan;$('#p-alle').setAttribute('aria-pressed',String(!mijn));$('#p-mijn').setAttribute('aria-pressed',String(mijn));$('#p-mijn').textContent=`Mijn lijst (${wens.size})`;
 const l=CAT.filter(o=>o.t!='x'&&(!so||o.t==so)&&(ook||!gedaan.has(o.id)||bezig(o.id)||mijn&&wens.has(o.id))).map(o=>({o,A:adviesVoor(o,N)})).filter(x=>x.A.blok).sort((a,b)=>b.A.cijfer+voorrang(b.o.id)-a.A.cijfer-voorrang(a.o.id));
 $('#p-toch').hidden=!nee||toch||mijn;$('#p-doelen').hidden=nee&&!toch||mijn;$('#p-lijstvak').hidden=!mijn;planning(nee?[]:maakPlanning(N,l,o=>wens_(o.id)),D,N,nee);
 if(mijn){const nu_=new Map(l.map(x=>[x.o.id,x.A])),L=[...wens].map(id=>info(id)).filter(Boolean).map(o=>({o,A:nee?null:nu_.get(o.id),G:goedeNacht(o)})).sort((x,y)=>(y.A?.cijfer||0)-(x.A?.cijfer||0)||(x.G?.d??9e15)-(y.G?.d??9e15));
  $('#mijn-rijen').replaceChildren(...L.map(({o,A,G})=>el('button',{onclick:()=>open(o.id)},el('span',{class:'cijfer'},el('b',{},A?cijfertekst(A):'–')),el('span',{class:'wie'},el('b',{},o.naam||o.id),el('small',{},(o.naam?o.id+', ':'')+KORT[o.t]),el('small',{},nachtTekst(G))),el('b',{class:'uur'},A?tijdvak(A.blok):nee?'te slecht weer':'niet nu'))));
  if(!L.length)$('#mijn-rijen').append(el('p',{class:'zacht'},'Er staat nog niets op je lijst. Open een object en kies "Op mijn lijst zetten".'));return}
 $('#p-lijst').replaceChildren(...l.slice(0,aantalDoelen).map(({o,A})=>{const had=van(o.id).reduce((a,x)=>a+(x.totaal||0),0),d=el('details',{class:'doel'},
   el('summary',{},el('span',{class:'cijfer'},el('b',{},cijfertekst(A))),el('span',{class:'wie'},el('b',{},o.naam||o.id),el('small',{},[o.naam&&o.id,bezig(o.id)?`doel: nog ${duur(doelStand(o.id).rest)}`:KORT[o.t],wens.has(o.id)&&'op je lijst'].filter(Boolean).join(', '))),el('span',{class:'wat'},el('b',{},tijdvak(A.blok)),el('small',{},`${A.filter}, ${A.sec} s`))));
  const vul=()=>{if(d.children.length>1)return;d.append(el('div',{class:'meer'},schets(A),el('div',{},el('p',{class:'zacht'},[oordeel(A.cijfer)[0].toUpperCase()+oordeel(A.cijfer).slice(1),`tot ${Math.round(A.blok.max)}° hoog`,had&&`al ${duur(had)} belicht`].filter(Boolean).join(', ')),delenblok(A),...instellingen(o,A),el('div',{class:'rij',style:'margin-top:10px'},lijstKnop(o.id),el('button',{class:'kaal',onclick:()=>open(o.id)},'Open objectpagina')))))};
  if(openDoelen.has(o.id)){d.open=true;vul()}d.ontoggle=()=>{d.open?(openDoelen.add(o.id),vul()):openDoelen.delete(o.id)};return d}));
 if(!l.length)$('#p-lijst').append(el('p',{class:'zacht'},!D?'Het wordt deze nacht niet donker genoeg. Kies een andere avond.':N.length?'Geen doelen gevonden met deze keuze.':'Deze nacht is (bijna) voorbij. Kies een andere avond.'));$('#p-meer').hidden=l.length<=aantalDoelen}
const bezig=id=>{const S=doelStand(id);return!!S&&!S.klaar};
// objecten met een open doel krijgen voorrang, het meest als ze bijna klaar zijn; het cijfer zelf verandert niet
const voorrang=id=>bezig(id)?.6+.9*doelStand(id).deel:0;
const adviesVoor=(o,N)=>advies(o,N,plek,eq,bezig(o.id)?doelStand(o.id).rest/60:0);
// eerstvolgende goede nacht: de komende week met het weer erbij, daarna alsof het helder is
let komend={sleutel:''};
function komendeNachten(){const st=startNacht(),sl=[+st,plek.lat,plek.lon,weer?.op,HORIZON?.join()].join('|');if(komend.sleutel==sl)return komend.l;const l=[];
 for(let i=0;i<=360;i+=i<45?1:6){const d=new Date(st);d.setDate(d.getDate()+i);const D=donker(d,plek),O=weer&&D&&i<8?oordeelNacht(weer.uren,D):null;if(!D||O&&!O.kan)continue;l.push({d:+d,O,N:maakNacht(D,plek,O?weer.uren:null,Date.now())})}
 komend={sleutel:sl,l};return l}
function goedeNacht(o){let top=null;for(const n of komendeNachten()){const A=adviesVoor(o,n.N);if(!A.blok)continue;if(A.cijfer>=6.5)return{...n,A,goed:true};if(!top||A.cijfer>top.A.cijfer)top={...n,A}}return top}
const nachtTekst=G=>!G?'Komt vanaf jouw plek niet vrij en hoog genoeg':G.goed&&G.d==+startNacht()?'Vannacht is al een goede nacht'+(G.O?G.O.kan==2?', helder voorspeld':', misschien helder':', als het helder is'):`${G.goed?'Volgende goede nacht':'Beste kans'}: ${nl(G.d,{weekday:'short',day:'numeric',month:'short'})}, ${uur(G.A.blok.van)} – ${uur(G.A.blok.tot)}`+(G.O?G.O.kan==2?', helder voorspeld':', misschien helder':', als het helder is');
const lijstKnop=id=>el('button',{onclick:()=>(wens.has(id)?wis('wensen/'+id):schrijf('wensen/'+id,{sinds:Date.now()})).catch(foutje)},wens.has(id)?'Van mijn lijst halen':'Op mijn lijst zetten');
const wens_=id=>(wens.has(id)?1.25:1)*(bezig(id)?1.2+.3*doelStand(id).deel:1);
// avondplanning als tijdlijn
function planning(L,D,N,nee){const v=$('#p-planning');v.hidden=nee||!D||!L.length;if(v.hidden)return;const van_=L[0].van,tot=L.at(-1).tot,b=t=>(t-van_)/(tot-van_)*100;
 $('#pl-balk').replaceChildren(...L.map((x,i)=>{const d=el('span',{},String(i+1));d.style.left=b(x.van)+'%';d.style.width=b(x.tot)-b(x.van)+'%';return d}));
 $('#pl-lijst').replaceChildren(...L.map((x,i)=>el('li',{},el('button',{onclick:()=>open(x.o.id)},el('span',{class:'nr'},String(i+1)),el('span',{class:'wie'},el('b',{},x.o.naam||x.o.id),el('small',{},`${x.o.naam?x.o.id+', ':''}${x.A.filter}, ${x.A.sec} s, ${duur((x.tot-x.van)/1000)}`)),el('b',{class:'uur'},tijdvak(x))))))}
$('#p-dag').onchange=e=>{if(e.target.value){$('#t-dag').value=e.target.value;aantalDoelen=12;toch=false;teken()}};$('#p-stand').onchange=e=>{eq=e.target.value=='eq';try{localStorage.setItem('stand',e.target.value)}catch{}nachtplan()};$('#p-soort').onchange=$('#p-ook').onchange=()=>{aantalDoelen=12;nachtplan()};$('#p-meer').onclick=()=>{aantalDoelen+=12;nachtplan()};$('#p-toch').onclick=()=>{toch=true;nachtplan()};$('#p-alle').onclick=()=>{mijn=false;nachtplan()};$('#p-mijn').onclick=()=>{mijn=true;nachtplan()};setInterval(()=>{if(view=='nachtplan'&&!document.hidden)nachtplan()},6e5);$('#b-plan').onclick=()=>location.hash='nachtplan';

// ---------- logboek
const beeld=(id,alt)=>el('div',{class:'beeld'},id?el('img',{src:url(id),alt,loading:'lazy'}):el('small',{class:'zacht'},'Nog geen foto'));
$('#f-soort').append(el('option',{value:''},'Alles'),...Object.entries(TYPEN).map(([k,v])=>el('option',{value:k},v)));
function logboek(){const q=$('#f-zoek').value.trim().toLowerCase(),s=$('#f-soort').value,v=$('#f-sort').value;
 const l=ops.filter(o=>(!s||(info(o.obj)?.t||'x')==s)&&(!q||(t=>t.toLowerCase().includes(q)||plat(q)&&plat(t).includes(plat(q)))([naam(o.obj),o.plek,o.notitie,o.bewerking,o.filter].join(' ')))).sort({nieuw:(a,b)=>(b.start||0)-(a.start||0),oud:(a,b)=>(a.start||0)-(b.start||0),lang:(a,b)=>(b.totaal||0)-(a.totaal||0),ster:(a,b)=>(b.ster||0)-(a.ster||0)}[v]);
 $('#leeg').hidden=!geladen||ops.length>0;$('#filters').hidden=!ops.length;
 $('#galerij').replaceChildren(...l.map(o=>el('button',{class:'foto',onclick:()=>open(o.obj,o.id)},beeld(o.thumb,'Foto van '+naam(o.obj)),el('h3',{},info(o.obj)?.naam||o.obj),el('small',{class:'zacht'},[info(o.obj)?.naam&&o.obj,datum(o.start),o.totaal&&duur(o.totaal)].filter(Boolean).join(', ')))));
 if(!geladen)$('#galerij').append(el('p',{class:'zacht'},'Je logboek wordt geladen.'));else if(ops.length&&!l.length)$('#galerij').append(el('p',{class:'zacht'},'Geen opnames gevonden met deze zoekopdracht.'))}
$('#f-zoek').oninput=$('#f-soort').onchange=$('#f-sort').onchange=logboek;

// ---------- voortgang
const staaf=(n,w,t)=>{const i=el('i');i.style.setProperty('--w',w+'%');return el('div',{class:'staaf'},el('span',{},n),i,el('span',{},t))};
const tegelNaam=s=>s.replace(/(\S{3})(stelsel|nevel|hoop)\b/g,'$1\u00AD$2');
function voortgang(){const D=[...doelen.keys()].map(id=>[id,doelStand(id)]).sort((x,y)=>x[1].klaar-y[1].klaar||y[1].deel-x[1].deel);$('#v-doelen').hidden=!D.length;
 $('#doellijst').replaceChildren(...D.map(([id,S])=>el('button',{onclick:()=>open(id)},el('span',{class:'wie'},el('b',{},info(id)?.naam||id),el('small',{},(info(id)?.naam?id+', ':'')+doelTekst(S))),el('b',{class:'uur'},S.klaar?'Gehaald':Math.round(S.deel*100)+'%'),doelBalk(S))));
 const A=[...new Set(ops.map(o=>o.obj))].filter(id=>!info(id)?.m).map(id=>[id,belicht(id)]).sort((x,y)=>y[1]-x[1]);$('#v-andere').hidden=!A.length;$('#an-titel').textContent=`${A.length} ${A.length==1?'ander object':'andere objecten'}`;
 $('#andere').replaceChildren(...A.map(([id,t])=>{const b=beste(id);return el('button',{class:'ja','aria-label':`${naam(id)}, ${duur(t)}`,onclick:()=>open(id)},b&&el('img',{src:url(b.thumb),alt:'',loading:'lazy'}),el('span',{},el('b',{},info(id)?.naam?tegelNaam(info(id).naam):id),el('small',{},(info(id)?.naam?id+', ':'')+duur(t))))}));
const g=new Set(ops.map(o=>o.obj)),m=CAT.filter(o=>o.m&&g.has(o.id)).length,s=ops.reduce((a,o)=>a+(o.totaal||0),0),n=new Set(ops.filter(o=>o.start).map(o=>nacht(o.start))).size;
 $('#cijfers').replaceChildren(...[[g.size,g.size==1?'object':'objecten'],[getal(s/3600),'uur belicht'],[n,n==1?'nacht':'nachten'],[ops.length,ops.length==1?'opname':'opnames']].map(([a,b])=>el('div',{},el('b',{},String(a)),b)));
 const kan=new Set(CAT.filter(o=>o.m&&haalbaar(o,plek)).map(o=>o.id));$('#m-titel').textContent=`${m} van de 110 Messier-objecten`;
 $('#m-uitleg').textContent=`Vanaf jouw plek zijn er ${kan.size} haalbaar. De gedimde komen nooit ${HORIZON?'vrij van je horizon of boven 25':'boven 30'} graden, net als in het nachtplan.`;
 $('#messier').replaceChildren(...CAT.filter(o=>o.m).map(o=>{const b=beste(o.id);return el('button',{class:(g.has(o.id)?'ja ':'')+(kan.has(o.id)?'':'laag'),title:naam(o.id),'aria-label':naam(o.id)+(g.has(o.id)?', vastgelegd':kan.has(o.id)?', nog niet vastgelegd':', niet haalbaar vanaf jouw plek'),onclick:()=>open(o.id)},b&&el('img',{src:url(b.thumb),alt:'',loading:'lazy'}),el('span',{},el('b',{},o.id),el('small',{},tegelNaam(o.naam||KORT[o.t]))))}));
 const mnd=[];const d=new Date();for(let i=11;i>=0;i--){const x=new Date(d.getFullYear(),d.getMonth()-i,1),y=+new Date(x.getFullYear(),x.getMonth()+1,1);mnd.push([nl(x,{month:'long',year:'2-digit'}).replace(' ',' ’'),ops.filter(o=>o.start>=+x&&o.start<y).reduce((a,o)=>a+(o.totaal||0),0)])}
 const mx=Math.max(1,...mnd.map(x=>x[1]));$('#g-maand').replaceChildren(...mnd.map(([a,b])=>staaf(a,b/mx*100,b?getal(b/3600)+' u':'–')));
 const st=Object.entries(TYPEN).map(([k,v])=>[v,[...g].filter(id=>(info(id)?.t||'x')==k).length]),sx=Math.max(1,...st.map(x=>x[1]));$('#g-soort').replaceChildren(...st.map(([a,b])=>staaf(a.replace('Bolvormige sterrenhoop','Bolhoop'),b/sx*100,String(b))))}

// ---------- objectpagina
let openId=null,openOp=null,versie='nu';
function open(id,op){versie='nu';openId=id;openOp=op||van(id)[0]?.id;objectpagina();const d=$('#d-object');if(!d.open)d.showModal();d.scrollTop=0}
function objectpagina(){const id=openId;if(!id)return;const c=plaats(id),l=van(id),o=l.find(x=>x.id==openOp)||l[0];openOp=o?.id;
 $('#o-titel').textContent=naam(id);const tot=l.reduce((a,x)=>a+(x.totaal||0),0);
 $('#o-sub').textContent=[info(id)&&TYPEN[info(id).t],info(id)&&'magnitude '+getal(info(id).mag),l.length&&`${l.length} ${l.length==1?'opname':'opnames'}, samen ${duur(tot)}`].filter(Boolean).join(', ')||'Nog niet vastgelegd';
 const fo=versie=='ruw'&&o?.ruw||o?.versies?.[versie]?.foto||o?.foto,keuzes=o?[...(o.ruw||o.versies?.length?[[o.bewerkt?'Bewerkt':'Foto','nu']]:[]),...(o.versies||[]).map((x,i)=>['Eerdere versie'+(o.versies.length>1?' '+(o.versies.length-i):''),i]),...(o.ruw?[['Origineel','ruw']]:[])]:[];$('#o-groot').hidden=!fo;if($('#o-groot').dataset.f!=(fo||'')){$('#o-groot').dataset.f=fo||'';$('#o-groot').replaceChildren(...(fo?[el('button',{'aria-label':'Foto op volledig scherm',onclick:()=>toonGroot(openId,openOp)},el('img',{src:url(fo),alt:`${naam(id)}, ${datum(o.start)}`}))]:[]))}
 $('#o-keuze').hidden=!fo;$('#o-keuze').replaceChildren(...keuzes.map(([t,v])=>el('button',{'aria-pressed':String(versie===v),onclick:()=>{versie=v;objectpagina()}},t)),...(fo?[el('button',{onclick:()=>toonGroot(id,o.id)},'Volledig scherm')]:[]),...(keuzes.length>1?[el('button',{onclick:()=>toonGroot(id,o.id,true)},'Vergelijken')]:[]));
 $('#o-strook').hidden=l.length<2;$('#o-strook').replaceChildren(...l.map(x=>el('button',{'aria-pressed':String(x.id==openOp),onclick:()=>{openOp=x.id;versie='nu';objectpagina()}},beeld(x.thumb,''),datum(x.start),el('br'),duur(x.totaal))));
 const I=$('#o-info');I.replaceChildren();if(o){const eind=o.eind||(o.start&&o.start+(o.totaal||0)*1000),half=o.start&&(o.start+eind)/2,m=half&&maan(half),p={lat:o.lat??plek.lat,lon:o.lon??plek.lon},r=[['Vastgelegd',o.start?datum(o.start)+', '+(o.geschat?'ongeveer ':'')+uur(o.start)+(eind-o.start>3e5?' tot '+uur(eind):''):'Onbekend'],['Totale belichting',duur(o.totaal)+(o.aantal&&o.exp?` (${o.aantal} × ${getal(o.exp)} s)`:'')],['Filter',o.filter],['Locatie',o.plek],['Bortle-klasse',o.bortle],m&&['Maan',`${Math.round(m.licht*100)}% verlicht`+(hoogte(m,half,p)<0?', onder de horizon':c?`, op ${Math.round(afstand(m,c))}° afstand`:'')],c&&o.start&&['Hoogte object',Math.round(hoogte(c,half,p))+'° halverwege'],['Sensortemperatuur',o.temp!=null&&getal(o.temp)+' °C'],['Bewerking',o.bewerking],['Waardering',o.ster&&o.ster+' van 5']].filter(x=>x&&x[1]);
  I.append(el('dl',{},...r.map(([a,b])=>el('div',{},el('dt',{},a),el('dd',{},String(b))))));if(o.notitie){const n=el('p',{},o.notitie);n.style.cssText='margin-top:16px;white-space:pre-wrap;max-width:68ch';I.append(n)}}
 const{D,N}=nachtgegevens();let pl='';if(c){const mh=90-Math.abs(plek.lat-c.dec),[h,t]=top_(c,D);pl=mh<5?`Komt vanaf ${plek.naam} nauwelijks boven de horizon.`:D&&h>10?`Staat in de nacht van ${nl(avond(),{day:'numeric',month:'long'})} het hoogst om ${uur(t)}: ${Math.round(h)}°.`:`Staat in de nacht van ${nl(avond(),{day:'numeric',month:'long'})} te laag of het is niet donker genoeg.`;if(mh>=5){
  let b=null;const j=new Date();for(let i=0;i<12;i++){const x=new Date(j.getFullYear(),j.getMonth()+i,15,12),DD=donker(x,plek);if(!DD||DD.grijs)continue;const mid=(DD.van+DD.tot)/2,hh=hoogte(c,mid,plek);if(!b||hh>b[0])b=[hh,x]}if(b)pl+=` De beste maand is ${nl(b[1],{month:'long'})}.`}}
 if(info(id))pl+=' '+nachtTekst(goedeNacht(info(id)))+'.';$('#o-plan').textContent=pl;
 {const S=doelStand(id),mag=/^[\w-]+$/.test(id);$('#o-doel').hidden=!mag;$('#o-doel').replaceChildren(el('div',{class:'rij',style:'justify-content:space-between'},el('div',{},el('h3',{},'Belichtingsdoel'),el('p',{class:'zacht'},S?doelTekst(S):'Stel in hoeveel uur je wilt verzamelen. Het nachtplan houdt er dan rekening mee.')),el('button',{onclick:()=>kiesDoel(id)},S?'Aanpassen':'Doel instellen')),...(S?[doelBalk(S)]:[]))}
 {const k=info(id);$('#o-inst').replaceChildren(...(k&&90-Math.abs(plek.lat-k.dec)>=5?[el('h3',{},'Instellingen voor je Seestar'),...(A=>[A.blok&&el('p',{},'Cijfer voor deze nacht: ',cijferblok(A)),...instellingen(k,A)].filter(Boolean))(adviesVoor(k,N))]:[]))}
 $('#o-knoppen').replaceChildren(...[o&&el('button',{class:'hoofd',onclick:()=>{doel=o;$('#o-file').click()}},o.bewerkt?'Nieuwe bewerking toevoegen':'Bewerkte foto toevoegen'),o&&el('button',{onclick:()=>formulier(o)},'Gegevens aanpassen'),el('button',{class:o?'':'hoofd',onclick:()=>formulier(null,id)},'Opname toevoegen'),info(id)&&lijstKnop(id),c&&view=='hemelkaart'&&el('button',{onclick:()=>{$('#d-object').close();naarObject(id)}},'Toon op kaart'),o&&el('button',{class:'kaal',onclick:()=>verwijder(o)},'Verwijderen')].filter(Boolean))}
// ---------- foto op volledig scherm: inzoomen, slepen en twee versies vergelijken
const gz={k:1,x:0,y:0,v:new Map(),lijst:[],a:0,b:-1};
function toonGroot(id,op,vergelijk=false){const o=ops.find(x=>x.id==op);if(!o)return;
 gz.lijst=[[o.bewerkt?'Bewerkt':'Foto',o.foto,'nu'],...(o.versies||[]).map((x,i)=>['Eerdere versie'+(o.versies.length>1?' '+(o.versies.length-i):''),x.foto,i]),...(o.ruw?[['Origineel',o.ruw,'ruw']]:[])].filter(x=>x[1]);
 gz.a=vergelijk?0:Math.max(0,gz.lijst.findIndex(x=>x[2]===versie));gz.b=vergelijk?gz.lijst.length-1:-1;gz.k=1;gz.x=gz.y=0;$('#gr-titel').textContent=info(o.obj)?.naam||o.obj;$('#gr-schuif').value=50;tekenGroot();$('#d-beeld').showModal();plaatsGroot()}
function tekenGroot(){const L=gz.lijst,verg=gz.b>=0,A=$('#gr-a'),B=$('#gr-b');A.src='';$('#gr-let').hidden=true;
 const zet=(img,f)=>Promise.resolve(url(f)).then(u=>{img.src=u;return img.decode()}).catch(()=>{});B.hidden=$('#gr-lijn').hidden=$('#gr-schuif').hidden=$('#gr-namen').hidden=!verg;A.alt=L[gz.a][0];
 const w=[zet(A,L[gz.a][1])];if(verg){w.push(zet(B,L[gz.b][1]));B.alt=L[gz.b][0];$('#gr-links').textContent=L[gz.a][0];$('#gr-rechts').textContent=L[gz.b][0]}
 Promise.all(w).then(()=>{if(gz.b>=0&&A.naturalWidth&&B.naturalWidth)$('#gr-let').hidden=Math.abs(A.naturalWidth/A.naturalHeight/(B.naturalWidth/B.naturalHeight)-1)<.03});
 $('#gr-knoppen').replaceChildren(...L.map(([t],i)=>el('button',{'aria-pressed':String(verg?gz.b==i||gz.a==i:gz.a==i),onclick:()=>{if(verg&&i!=gz.a){gz.b=i}else{gz.a=i;gz.b=-1}tekenGroot();plaatsGroot()}},t)),...(L.length>1?[el('button',{class:verg?'':'hoofd',onclick:()=>{if(verg)gz.b=-1;else{gz.b=gz.a==L.length-1?0:L.length-1;if(gz.a>gz.b)[gz.a,gz.b]=[gz.b,gz.a]}tekenGroot();plaatsGroot()}},verg?'Stop vergelijken':'Vergelijken')]:[]))}
function plaatsGroot(){const V=$('#gr-vak'),w=V.clientWidth,h=V.clientHeight,mx=w*(gz.k-1)/2,my=h*(gz.k-1)/2;gz.x=Math.max(-mx,Math.min(mx,gz.x));gz.y=Math.max(-my,Math.min(my,gz.y));const T=`translate(${gz.x}px,${gz.y}px) scale(${gz.k})`,s=+$('#gr-schuif').value/100;
 $('#gr-a').style.transform=$('#gr-b').style.transform=T;const px=((w*s-w/2-gz.x)/gz.k+w/2)/w*100;$('#gr-b').style.clipPath=`inset(0 0 0 ${Math.max(0,Math.min(100,px))}%)`;$('#gr-lijn').style.left=s*100+'%';V.style.cursor=gz.k>1?'grab':'default'}
const zoomGroot=(f,x=0,y=0)=>{const n=Math.max(1,Math.min(8,gz.k*f));f=n/gz.k;gz.x=x-(x-gz.x)*f;gz.y=y-(y-gz.y)*f;gz.k=n;plaatsGroot()};
{const V=$('#gr-vak'),mid=(x,y)=>{const b=V.getBoundingClientRect();return[x-b.left-b.width/2,y-b.top-b.height/2]};let laatste=0;
 V.onpointerdown=e=>{V.setPointerCapture(e.pointerId);gz.v.set(e.pointerId,[e.clientX,e.clientY]);gz.weg=0};
 V.onpointermove=e=>{const o=gz.v.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY];gz.weg+=Math.hypot(n[0]-o[0],n[1]-o[1]);
  if(gz.v.size==2){const q=[...gz.v].find(([k])=>k!=e.pointerId)[1];zoomGroot(Math.hypot(n[0]-q[0],n[1]-q[1])/Math.max(1,Math.hypot(o[0]-q[0],o[1]-q[1])),...mid((n[0]+q[0])/2,(n[1]+q[1])/2))}
  else if(gz.k>1){gz.x+=n[0]-o[0];gz.y+=n[1]-o[1];plaatsGroot()}else if(gz.b>=0){const b=V.getBoundingClientRect();$('#gr-schuif').value=(n[0]-b.left)/b.width*100;plaatsGroot()}gz.v.set(e.pointerId,n)};
 V.onpointerup=V.onpointercancel=e=>{const was=gz.v.delete(e.pointerId);if(!was||e.type!='pointerup'||gz.weg>8||gz.v.size)return;if(e.timeStamp-laatste<320){gz.k>1?(gz.k=1,gz.x=gz.y=0,plaatsGroot()):zoomGroot(2.5,...mid(e.clientX,e.clientY));laatste=0}else laatste=e.timeStamp};
 V.addEventListener('wheel',e=>{e.preventDefault();zoomGroot(Math.exp(-e.deltaY*.0015),...mid(e.clientX,e.clientY))},{passive:false})}
$('#gr-schuif').oninput=()=>plaatsGroot();$('#gr-in').onclick=()=>zoomGroot(1.6);$('#gr-uit').onclick=()=>zoomGroot(1/1.6);addEventListener('resize',()=>{if($('#d-beeld').open)plaatsGroot()});

const foutje=e=>toast('Dat is niet gelukt: '+(e?.message||'onbekende fout'));
const fotosVan=o=>[o.foto,o.thumb,o.ruw,o.ruwThumb,...(o.versies||[]).flatMap(x=>[x.foto,x.thumb])].filter(Boolean);
async function verwijder(o){try{await wis('opnames/'+o.id);const{id,...rest}=o;if(!van(o.obj).filter(x=>x.id!=o.id).length)$('#d-object').close();toast('Opname verwijderd',()=>schrijf('opnames/'+id,o).catch(foutje),()=>fotosVan(o).forEach(wisBlob))}catch(e){foutje(e)}}

// ---------- foto's verkleinen
const naarBlob=(b,max,vierkant,k=.88)=>{const w=b.width,h=b.height,m=Math.min(w,h),f=vierkant?max/m:Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');c.width=vierkant?max:Math.round(w*f);c.height=vierkant?max:Math.round(h*f);const g=c.getContext('2d');g.imageSmoothingQuality='high';vierkant?g.drawImage(b,(w-m)/2,(h-m)/2,m,m,0,0,max,max):g.drawImage(b,0,0,c.width,c.height);return new Promise((ja,nee)=>c.toBlob(x=>x?ja(x):nee(Error('foto kon niet worden omgezet')),'image/jpeg',k))};
const paar=async b=>({groot:await naarBlob(b,2400,false),klein:await naarBlob(b,360,true)});

// ---------- bewerkte foto bij een bestaande opname: de eerste foto blijft bewaard als origineel
let doel=null;
// hoe: 'beide' bewaart de vorige bewerking als eerdere versie, anders wordt die vervangen
const metBewerkt=async(o,p,hoe)=>{const foto=await bewaarBlob(p.groot),thumb=await bewaarBlob(p.klein);if(!o.bewerkt)return{nieuw:{...o,ruw:o.foto??null,ruwThumb:o.thumb??null,foto,thumb,bewerkt:true},weg:[]};
 return hoe=='beide'?{nieuw:{...o,foto,thumb,versies:[{foto:o.foto,thumb:o.thumb,op:Date.now()},...(o.versies||[])]},weg:[]}:{nieuw:{...o,foto,thumb},weg:[o.foto,o.thumb]}};
const vraagHoe=o=>vraagKeuze('Je hebt al een bewerkte foto','Wil je de vorige bewerking bewaren? Je kunt later tussen de versies wisselen.',[['Allebei bewaren','beide','hoofd'],['Vorige vervangen','vervang']]);
const koppel=async(o,p,hoe)=>{const{nieuw,weg}=await metBewerkt(o,p,hoe);await schrijf('opnames/'+o.id,nieuw);return{oud:o,nieuw,weg}};
// melding na het koppelen, met de mogelijkheid om terug te gaan; pas daarna verdwijnt een vervangen foto echt
const meldKoppel=(tekst,l)=>toast(tekst,()=>Promise.all(l.map(async x=>{await schrijf('opnames/'+x.oud.id,x.oud);[x.nieuw.foto,x.nieuw.thumb].forEach(wisBlob)})).catch(foutje),()=>l.forEach(x=>x.weg.forEach(wisBlob)));
$('#o-file').onchange=async e=>{const f=e.target.files[0],o=doel;e.target.value='';if(!f||!o)return;const hoe=o.bewerkt?await vraagHoe(o):'nieuw';if(!hoe)return;toast('Foto wordt verwerkt');try{const x=await koppel(o,await paar(await leesFoto(f)),hoe);versie='nu';if($('#d-object').open)objectpagina();meldKoppel(hoe=='vervang'?'Bewerkte foto vervangen':'Bewerkte foto bewaard',[x])}catch(x){foutje(x)}};

// ---------- importeren
let concepten=[];const isFits=f=>/\.(fits?|fts)$/i.test(f.name),isFoto=f=>/\.(jpe?g|png|webp|tiff?)$/i.test(f.name)&&!/_thn\./i.test(f.name),stam=n=>n.replace(/\.[^.]+$/,'').toLowerCase();
const nieuwId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const dubbel=c=>ops.some(o=>(o.bestand&&o.bestand==c.bestand&&o.start==c.start)||(o.obj==c.obj&&o.start&&c.start&&Math.abs(o.start-c.start)<6e4&&o.aantal==c.aantal));
const voegOpen=()=>{concepten.forEach(c=>c.voorbeeld&&URL.revokeObjectURL(c.voorbeeld));concepten=[];$('#v-stand').hidden=true;$('#v-plek').value=plek.naam;tekenConcepten();$('#d-voeg').showModal()};
$('#b-toevoegen').onclick=voegOpen;document.querySelectorAll('[data-toevoegen]').forEach(b=>b.onclick=voegOpen);
$('#b-files').onclick=()=>$('#in-files').click();$('#b-map').onclick=()=>$('#in-map').click();$('#b-hand').onclick=()=>{$('#d-voeg').close();formulier(null)};
if(!('webkitdirectory'in HTMLInputElement.prototype)||matchMedia('(pointer:coarse)').matches)$('#b-map').hidden=true;
for(const i of['#in-files','#in-map'])$(i).onchange=e=>{const f=[...e.target.files];e.target.value='';lees(f)};
{const d=$('#drop');d.ondragover=e=>{e.preventDefault();d.classList.add('op')};d.ondragleave=()=>d.classList.remove('op');d.ondrop=e=>{e.preventDefault();d.classList.remove('op');lees([...e.dataTransfer.files])}}
async function lees(files){const F=files.filter(isFits),J=new Map(files.filter(isFoto).map(f=>[stam(f.name),f])),st=$('#v-stand'),fouten=[];st.hidden=false;
 if(!F.length&&!J.size){st.textContent='Hier zit geen foto (JPG, PNG, TIFF) of FITS-bestand bij.';return}
 $('#b-files').disabled=$('#b-map').disabled=true;const nieuw=[],groep=new Map();let i=0;
 for(const f of F){st.textContent=`Bestand ${++i} van ${F.length} lezen`;try{const H=await leesHeader(f),u=uitHeader(H,f.name),c={...u,H,file:f,bestand:f.name};
   if(u.los){const k=[u.obj,u.start&&nacht(u.start),u.filter,u.exp].join('|'),g=groep.get(k);if(g){g.aantal++;g.totaal=(g.totaal||0)+(u.exp||0);if(u.start&&u.start<g.start)g.start=u.start;continue}groep.set(k,c)}nieuw.push(c)}catch(e){fouten.push(f.name+': '+e.message)}}
 // foto's met een andere naam dan een FITS zijn bewerkte foto's: koppel ze aan een nieuwe of bestaande opname van hetzelfde object
 const gebruikt=new Set(F.map(f=>stam(f.name)));for(const[k,f]of J)if(!gebruikt.has(k)){try{const obj=uitNaam(f.name),p=await paar(await leesFoto(f)),c=[...nieuw,...concepten].find(c=>obj&&c.obj==obj&&!c.bew&&!c.losFoto);if(c){c.bew=p;continue}
   const kan=ops.filter(o=>o.obj==obj).sort((a,b)=>!!a.bewerkt-!!b.bewerkt||(b.start||0)-(a.start||0))[0];nieuw.push({obj,bestand:f.name,losFoto:true,bew:p,bij:kan?.id||'',start:null,exp:null,aantal:null,totaal:null,filter:'',eind:null,ra:null,dec:null,lat:null,lon:null,temp:null,gain:null,toestel:''})}catch(e){fouten.push(f.name+': '+e.message)}}
 i=0;for(const c of nieuw){st.textContent=`Voorbeeld ${++i} van ${nieuw.length} maken`;await new Promise(r=>setTimeout(r));if(!c.losFoto)try{const j=J.get(stam(c.file.name));c.canvas=j?await leesFoto(j):await fitsBeeld(c.file,c.H);if(c.canvas){c.uitFits=!j;Object.assign(c,await paar(c.canvas));c.voorbeeld=URL.createObjectURL(c.klein)}}catch(e){fouten.push(c.bestand+': geen voorbeeld ('+e.message+')')}delete c.canvas;if(c.bew)c.voorbeeld=URL.createObjectURL(c.bew.klein);c.dubbel=!c.losFoto&&dubbel(c);c.aan=!c.dubbel;concepten.push(c)}
 $('#b-files').disabled=$('#b-map').disabled=false;st.textContent=fouten.length?'Niet gelukt: '+fouten.slice(0,4).join('; ')+(fouten.length>4?` en nog ${fouten.length-4}`:''):'';st.hidden=!fouten.length;st.className='let';tekenConcepten()}
const draai=async c=>{const b=await createImageBitmap(c.groot),k=document.createElement('canvas');k.width=b.width;k.height=b.height;const g=k.getContext('2d');g.translate(0,b.height);g.scale(1,-1);g.drawImage(b,0,0);Object.assign(c,await paar(k));URL.revokeObjectURL(c.voorbeeld);c.voorbeeld=URL.createObjectURL(c.klein);tekenConcepten()};
let doelC=null;$('#c-file').onchange=async e=>{const f=e.target.files[0],c=doelC;e.target.value='';if(!f||!c)return;try{c.bew=await paar(await leesFoto(f));if(c.voorbeeld)URL.revokeObjectURL(c.voorbeeld);c.voorbeeld=URL.createObjectURL(c.bew.klein);c.aan=true;tekenConcepten()}catch(x){foutje(x)}};
const telConcepten=()=>{const n=concepten.filter(c=>c.aan).length;$('#v-voet').hidden=!concepten.length;$('#b-bewaar').disabled=!n;$('#b-bewaar').textContent=n==1?'1 opname bewaren':n+' opnames bewaren'};
function tekenConcepten(){$('#concepten').replaceChildren(...concepten.map((c,i)=>{const inp=el('input',{id:'c-obj-'+i,list:'objecten','aria-label':'Object',value:c.obj,placeholder:'Welk object is dit?'});inp.onchange=()=>{c.obj=herken(inp.value);inp.value=c.obj;c.geraden=false};const aan=el('input',{type:'checkbox',id:'c-aan-'+i});aan.checked=c.aan;aan.onchange=()=>{c.aan=aan.checked;telConcepten()};
 const bij=c.losFoto&&ops.length?el('select',{id:'c-bij-'+i,'aria-label':'Hoort bij',onchange:e=>{c.bij=e.target.value;tekenConcepten()}},el('option',{value:''},'Nieuwe opname'),...[...ops].sort((a,b)=>(b.start||0)-(a.start||0)).map(o=>el('option',{value:o.id},`${o.start?nl(o.start,{day:'numeric',month:'short'}):'Zonder datum'}: ${info(o.obj)?.naam||o.obj}`))):null;if(bij){bij.value=c.bij;bij.style.marginBottom='8px'}
 const gekoppeld=c.losFoto&&c.bij,vorige=gekoppeld&&ops.find(o=>o.id==c.bij)?.bewerkt,hoe=vorige?el('select',{id:'c-hoe-'+i,'aria-label':'Vorige bewerking',onchange:e=>c.hoe=e.target.value},el('option',{value:'beide'},'Vorige bewerking ook bewaren'),el('option',{value:'vervang'},'Vorige bewerking vervangen')):null;if(hoe){c.hoe??='beide';hoe.value=c.hoe}
 return el('div',{class:'concept'},el('div',{class:'beeld'},c.voorbeeld?el('img',{src:c.voorbeeld,alt:'Voorbeeld van '+c.bestand}):el('small',{class:'zacht'},'Geen voorbeeld')),el('div',{},c.losFoto&&ops.length?el('p',{class:'klein zacht'},'Hoort bij'):null,bij,vorige&&el('p',{class:'klein let',style:'margin-bottom:4px'},'Deze opname heeft al een bewerkte foto.'),hoe,!gekoppeld&&inp,!c.losFoto&&el('p',{class:'klein',style:'margin-top:6px'},[c.start?datum(c.start)+' '+uur(c.start):'datum onbekend',c.totaal&&`${duur(c.totaal)} (${c.aantal} × ${getal(c.exp)} s)`,c.filter&&'filter '+c.filter].filter(Boolean).join(', ')),c.geraden&&el('p',{class:'klein let'},'Object afgeleid uit de coördinaten, controleer het even.'),c.dubbel&&el('p',{class:'klein let'},'Deze staat al in je logboek.'),el('p',{class:'klein zacht',style:'overflow-wrap:anywhere'},c.bestand),el('div',{class:'rij'},el('label',{class:'rij'},aan,'Bewaren'),!c.losFoto&&el('button',{onclick:()=>{doelC=c;$('#c-file').click()}},c.bew?'Andere bewerkte foto':'Bewerkte foto erbij'),c.uitFits&&!c.bew&&el('button',{onclick:()=>draai(c)},'Spiegel beeld'))))}));telConcepten()}
$('#b-bewaar').onclick=async e=>{const l=concepten.filter(c=>c.aan);if(l.some(c=>!c.obj&&!c.bij)){const st=$('#v-stand');st.hidden=false;st.textContent='Vul eerst bij elke opname een object in.';st.className='let';st.scrollIntoView();return}
 const b=e.target;b.disabled=true;let n=0;const gekoppeld=[];try{for(const c of l){b.textContent=`${++n} van ${l.length} bewaren`;const best=c.bij&&ops.find(o=>o.id==c.bij);if(best){gekoppeld.push(await koppel(best,c.bew,c.hoe));c.aan=false;c.klaar=true;continue}const foto=c.groot?await bewaarBlob(c.groot):null,thumb=c.klein?await bewaarBlob(c.klein):null,id=nieuwId();
  const basis={foto,thumb},plus=c.bew?(await metBewerkt(basis,c.bew)).nieuw:basis;await schrijf('opnames/'+id,{id,obj:c.obj,ra:c.ra,dec:c.dec,start:c.start,eind:c.eind??null,geschat:!!c.geschat,exp:c.exp,aantal:c.aantal,totaal:c.totaal,filter:c.filter,lat:c.lat,lon:c.lon,temp:c.temp,gain:c.gain,toestel:c.toestel,plek:$('#v-plek').value.trim(),bestand:c.bestand,...plus,gemaakt:Date.now()});c.aan=false;c.klaar=true}
  concepten=[];$('#d-voeg').close();const t=l.length==1?'Opname bewaard':`${l.length} opnames bewaard`;gekoppeld.length==l.length?meldKoppel(l.length==1?'Bewerkte foto bewaard':t,gekoppeld):(gekoppeld.forEach(x=>x.weg.forEach(wisBlob)),toast(t))}catch(x){concepten=concepten.filter(c=>!c.klaar);tekenConcepten();foutje(x)}finally{telConcepten()}};

// ---------- formulier
let bewerk=null;const veld=(id,v)=>$('#w-'+id).value=v??'';
function formulier(o,obj){bewerk=o;$('#f-titel').textContent=o?'Opname bewerken':'Opname toevoegen';$('#w-fout').hidden=true;const d=o?.start?new Date(o.start):null;
 veld('obj',o?.obj||obj);veld('start',d?`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`:'');veld('exp',o?o.exp:10);veld('aantal',o?.aantal);veld('filter',o?.filter);veld('plek',o?o.plek:plek.naam);veld('bortle',o?.bortle);veld('ster',o?.ster);veld('bewerking',o?.bewerking);veld('notitie',o?.notitie);$('#w-foto').value='';beginstand=stand();$('#d-form').showModal()}
let beginstand='';const stand=()=>[...$('#form').querySelectorAll('input,select,textarea')].map(e=>e.value).join('\u0001');
$('#form').onsubmit=async e=>{e.preventDefault();const w=id=>$('#w-'+id).value.trim(),num=id=>w(id)===''?null:+w(id),fout=s=>{$('#w-fout').textContent=s;$('#w-fout').hidden=false};
 const obj=herken(w('obj'));if(!obj)return fout('Vul in welk object dit is.');const b=num('bortle');if(b!=null&&(b<1||b>9))return fout('De Bortle-klasse loopt van 1 tot en met 9.');
 const k=$('#w-klaar');k.disabled=true;try{const f=$('#w-foto').files[0];let basis=bewerk||{foto:null,thumb:null},oud=[];
  if(f){const hoe=basis.bewerkt?await vraagHoe(basis):'nieuw';if(!hoe)return;const m=await metBewerkt(basis,await paar(await leesFoto(f)),hoe);basis=m.nieuw;oud=m.weg}
  const exp=num('exp'),aantal=num('aantal'),gelijk=bewerk&&exp==bewerk.exp&&aantal==bewerk.aantal,s=w('start'),id=bewerk?.id||nieuwId(),t=s?+new Date(s):null,zelfde=bewerk?.start&&t&&Math.abs(t-bewerk.start)<6e4;
  await schrijf('opnames/'+id,{gemaakt:Date.now(),...basis,id,obj,start:zelfde?bewerk.start:t,eind:zelfde?bewerk.eind??null:t&&exp&&aantal?t+exp*aantal*1000:null,geschat:!!(zelfde&&bewerk.geschat),exp,aantal,totaal:gelijk?bewerk.totaal:exp&&aantal?exp*aantal:null,filter:w('filter'),plek:w('plek'),bortle:b,ster:num('ster'),bewerking:w('bewerking'),notitie:w('notitie')});
  oud.forEach(wisBlob);beginstand=stand();$('#d-form').close();if($('#d-object').open){openId=obj;openOp=id;objectpagina()}toast('Opname bewaard')}catch(x){fout('Bewaren is niet gelukt: '+x.message)}finally{k.disabled=false}};
// sluiten met een knop, Esc of de terugknop: eerst vragen als er iets verloren zou gaan
const ongeredde={'d-form':()=>stand()!=beginstand&&'Je hebt iets ingevuld dat nog niet is bewaard.','d-voeg':()=>concepten.some(c=>c.aan)&&'Je gekozen opnames zijn nog niet bewaard.'};
const sluit=async d=>{const t=ongeredde[d.id]?.();if(!t||await vraagKeuze('Wijzigingen weggooien?',t,[['Weggooien','ja'],['Verder bewerken',null,'hoofd']])=='ja'){concepten=d.id=='d-voeg'?[]:concepten;d.close()}};
document.querySelectorAll('[data-dicht]').forEach(b=>b.onclick=()=>sluit(b.closest('dialog')));
for(const id in ongeredde)$('#'+id).addEventListener('cancel',e=>{if(e.target==$('#'+id)&&ongeredde[id]()){e.preventDefault();sluit($('#'+id))}});
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>{if(d.id=='d-object')openId=null;const t=$('#toast');if(d.contains(t)){([...document.querySelectorAll('dialog[open]')].pop()||document.body).append(t);if(!$('#toast button').hidden)t.showPopover()}}));

// ---------- beheer
const vulPlek=()=>{if(document.activeElement?.closest('#instel'))return;$('#i-naam').value=plek.naam;$('#i-lat').value=plek.lat;$('#i-lon').value=plek.lon};
$('#instel').onsubmit=e=>{e.preventDefault();schrijf('instellingen/locatie',{naam:$('#i-naam').value.trim(),lat:+$('#i-lat').value,lon:+$('#i-lon').value}).then(()=>toast('Locatie bewaard'),foutje)};
const lever=async(filename,data)=>{const d=await window.claude?.use?.('downloads').catch(()=>null);if(!d)return toast('Downloaden kan hier niet');try{await d.save({filename,data})}catch(e){if(!/declin|cancel|abort/i.test(e?.code+e?.message))foutje(e)}};
$('#e-json').onclick=()=>lever('astro-logboek.json',JSON.stringify({versie:1,opnames:ops,wensen:[...wens],locatie:plek,horizon:HORIZON,doelen:Object.fromEntries(doelen)},null,1));
// volledige reservekopie: alle gegevens plus de foto's in een bestand
const dataUrl=b=>new Promise((ja,nee)=>{const f=new FileReader();f.onload=()=>ja(f.result);f.onerror=()=>nee(Error('foto is niet leesbaar'));f.readAsDataURL(b)});
const fotoData=async id=>{const u=await url(id);try{const a=await fetch(u);if(!a.ok)throw 0;return await dataUrl(await a.blob())}catch{const i=new Image();i.src=u;await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);return c.toDataURL('image/jpeg',.95)}};
$('#e-vol').onclick=async e=>{const b=e.target,t=b.textContent,ids=[...new Set(ops.flatMap(fotosVan))],fotos={};let mis=0;b.disabled=true;for(const[i,id]of ids.entries()){b.textContent=`Foto ${i+1} van ${ids.length}`;try{fotos[id]=await fotoData(id)}catch{mis++}}
 b.disabled=false;b.textContent=t;if(mis)toast(`Let op: ${mis} foto's konden niet worden meegenomen`);await lever('astro-reservekopie.json',JSON.stringify({versie:2,opnames:ops,wensen:[...wens],locatie:plek,horizon:HORIZON,doelen:Object.fromEntries(doelen),fotos}))};
$('#e-csv').onclick=()=>{const k=['obj','start','totaal','aantal','exp','filter','plek','bortle','ra','dec','temp','gain','ster','bewerking','notitie','bestand'],q=v=>{let s=String(v??'');if(typeof v=='string'&&/^[=+\-@]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"'};lever('astro-logboek.csv','\ufeff'+[k.join(';'),...ops.map(o=>k.map(x=>q(x=='start'&&o.start?new Date(o.start).toISOString():typeof o[x]=='number'?String(o[x]).replace('.',','):o[x])).join(';'))].join('\r\n'))};
$('#i-json').onclick=()=>$('#i-file').click();
$('#i-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const d=JSON.parse(await f.text());const hz=geldigeHorizon(d.horizon);if(hz){await schrijf('instellingen/horizon',{graden:hz});if(!d.opnames)return toast('Horizon bewaard')}if(!Array.isArray(d.opnames))throw Error('dit bestand bevat geen opnames');const ids=new Set(ops.map(o=>o.id)),T=v=>typeof v=='string'?v.slice(0,5000):'',N=v=>typeof v=='number'&&isFinite(v)?v:null;let n=0,s=0;
  for(const r of d.opnames){const id=/^[\w-]{4,40}$/.test(r.id||'')?r.id:nieuwId(),g=normId(r.obj),o={id,obj:ALIAS[g]||g,bestand:T(r.bestand),filter:T(r.filter),plek:T(r.plek)||plek.naam,bewerking:T(r.bewerking),notitie:T(r.notitie),toestel:T(r.toestel),foto:/^[\w-]+$/.test(r.foto||'')?r.foto:null,thumb:/^[\w-]+$/.test(r.thumb||'')?r.thumb:null,ruw:/^[\w-]+$/.test(r.ruw||'')?r.ruw:null,ruwThumb:/^[\w-]+$/.test(r.ruwThumb||'')?r.ruwThumb:null,bewerkt:r.bewerkt===true,gemaakt:N(r.gemaakt)||Date.now()};o.geschat=r.geschat===true;for(const k of['ra','dec','start','eind','exp','aantal','totaal','lat','lon','temp','gain','bortle','ster'])o[k]=N(r[k]);
 if(!o.obj)o.obj=raad(o.ra,o.dec);Object.assign(o,herstelTijd(o));if(!o.obj||ids.has(id)||dubbel(o)){s++;continue}toast(`${++n} opnames geïmporteerd`);ids.add(id);
   for(const k of['foto','thumb','ruw','ruwThumb']){const b=o[k]&&d.fotos?.[o[k]];if(typeof b=='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(b)){const s=atob(b.split(',')[1]),u=Uint8Array.from(s,c=>c.charCodeAt(0));o[k]=await bewaarBlob(new Blob([u],{type:b.slice(5,b.indexOf(';'))}))}else if(o[k]&&window.fotoUrl)o[k]=null}if(Array.isArray(r.versies)&&d.fotos){o.versies=[];for(const x of r.versies.slice(0,20)){const y={op:N(x?.op)};for(const k of['foto','thumb']){const b=d.fotos[x?.[k]];if(typeof b=='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(b))y[k]=await bewaarBlob(new Blob([Uint8Array.from(atob(b.split(',')[1]),c=>c.charCodeAt(0))],{type:b.slice(5,b.indexOf(';'))}))}if(y.foto)o.versies.push(y)}}
   await schrijf('opnames/'+id,o)}
  const L=d.locatie;if(window.fotoUrl&&L&&N(L.lat)!=null&&N(L.lon)!=null&&T(L.naam))await schrijf('instellingen/locatie',{naam:T(L.naam),lat:L.lat,lon:L.lon});
  for(const[x,u]of Object.entries(d.doelen||{}))if(/^[\w-]{1,40}$/.test(x)&&u>0&&u<=200&&!doelen.has(x))await schrijf('doelen/'+x,{uren:+u});
  for(const w of d.wensen||[])if(BYID[w]&&!wens.has(w))await schrijf('wensen/'+w,{sinds:Date.now()});toast(`${n} geïmporteerd, ${s} overgeslagen`)}catch(x){foutje(x)}};

// ---------- tekenen
function teken(){if(view=='hemelkaart'||view=='nachtplan'){nachtpaneel();toonWeer()}if(view=='nachtplan')nachtplan();if(view=='logboek')logboek();if(view=='voortgang')voortgang();if($('#d-object').open)objectpagina();$('#plekken').replaceChildren(...[...new Set([plek.naam,...ops.map(o=>o.plek)])].filter(Boolean).map(p=>el('option',{value:p})))}
$('#objecten').append(...CAT.map(o=>el('option',{value:o.naam?`${o.id} ${o.naam}`:o.id})));
const W=['obj','start','exp','aantal','filter','plek','bortle','ster','bewerking','notitie'],hot=window.claude?.hot;
hot?.snapshot?.(()=>$('#d-form').open?{op:bewerk,w:W.map(k=>$('#w-'+k).value)}:{});
const begin=(s={})=>{vulPlek();route();verbind();if(s?.w){formulier(s.op);W.forEach((k,i)=>veld(k,s.w[i]))}};
hot?.ready?hot.ready(begin):begin(hot?.data??{});
}
